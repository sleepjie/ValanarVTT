/* .zip files, read and written without holding them whole in memory: a compendium pack can carry a world map's tiles.
 *   extract(file, dir, { keep(name), max }) → [names]   unpack a .zip on disk into a folder (safely: nothing outside it)
 *   write(stream, entries) → Promise                   entries: [{ name, file } | { name, data }]; text is deflated,
 *                                                       pictures and sound stored as they are (they're compressed already) */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CRC = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(b, c = -1) { for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return c; }
const crcEnd = c => (c ^ -1) >>> 0;

// a name inside a zip, as a path under the folder: never absolute, never climbing out, never hidden
function safeName(name) {
  const parts = String(name).replace(/\\/g, '/').split('/').filter(p => p && p !== '.');
  if (!parts.length || parts.some(p => p === '..' || /^[a-z]:$/i.test(p) || p.startsWith('.') || p === '__MACOSX')) return null;
  return parts.join('/');
}
function readAt(fd, pos, len) { const b = Buffer.alloc(len); let got = 0; while (got < len) { const n = fs.readSync(fd, b, got, len - got, pos + got); if (!n) break; got += n; } return b.subarray(0, got); }

function list(fd, size) {
  const tailLen = Math.min(size, 65557), tail = readAt(fd, size - tailLen, tailLen);
  let e = tail.length - 22; while (e >= 0 && tail.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('That isn’t a .zip file');
  const count = tail.readUInt16LE(e + 10), cdSize = tail.readUInt32LE(e + 12), cdOff = tail.readUInt32LE(e + 16);
  const cd = readAt(fd, cdOff, cdSize), out = [];
  let p = 0;
  for (let i = 0; i < count && p + 46 <= cd.length; i++) {
    if (cd.readUInt32LE(p) !== 0x02014b50) break;
    const flags = cd.readUInt16LE(p + 8), method = cd.readUInt16LE(p + 10), csize = cd.readUInt32LE(p + 20), usize = cd.readUInt32LE(p + 24);
    const nlen = cd.readUInt16LE(p + 28), xlen = cd.readUInt16LE(p + 30), clen = cd.readUInt16LE(p + 32), off = cd.readUInt32LE(p + 42);
    const raw = cd.subarray(p + 46, p + 46 + nlen), name = flags & 0x800 ? raw.toString('utf8') : raw.toString('latin1');
    out.push({ name, method, csize, usize, off });
    p += 46 + nlen + xlen + clen;
  }
  return out;
}
// unpack into dir; keep(name) says which files to take; max: how many bytes in all (a guard against zip bombs)
function extract(file, dir, opts = {}) {
  const fd = fs.openSync(file, 'r'), size = fs.fstatSync(fd).size, max = opts.max || 4e9, done = [];
  let total = 0;
  try {
    for (const e of list(fd, size)) {
      if (e.name.endsWith('/')) continue;
      const name = safeName(e.name); if (!name || (opts.keep && !opts.keep(name))) continue;
      if (e.method !== 0 && e.method !== 8) throw new Error(`${name} is packed in a way this can’t read`);
      total += e.usize; if (total > max) throw new Error('That .zip unpacks to too much');
      const h = readAt(fd, e.off, 30); if (h.readUInt32LE(0) !== 0x04034b50) throw new Error('That .zip is damaged');
      const start = e.off + 30 + h.readUInt16LE(26) + h.readUInt16LE(28);
      const data = readAt(fd, start, e.csize), body = e.method === 8 ? zlib.inflateRawSync(data) : data;
      const to = path.join(dir, ...name.split('/'));
      if (!path.resolve(to).startsWith(path.resolve(dir) + path.sep)) continue;
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.writeFileSync(to, body);
      done.push(name);
    }
  } finally { fs.closeSync(fd); }
  return done;
}

const STORE = /\.(png|jpe?g|webp|gif|avif|mp3|ogg|oga|m4a|aac|flac|wav|webm|mp4|zip|woff2?)$/i;
const dosTime = (() => { const d = new Date(); return [((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)), (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate())]; })();
// write a zip to a stream (an HTTP answer, a file), file by file
async function write(out, entries) {
  const central = []; let off = 0;
  const put = b => new Promise((ok, bad) => { if (out.write(b)) ok(); else { out.once('drain', ok); out.once('error', bad); } });
  for (const e of entries) {
    const name = safeName(e.name); if (!name) continue;
    const raw = e.data || fs.readFileSync(e.file), nm = Buffer.from(name, 'utf8');
    const crc = crcEnd(crc32(raw)), store = STORE.test(name) || raw.length < 64, body = store ? raw : zlib.deflateRawSync(raw, { level: 6 });
    const method = store ? 0 : 8;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(method, 8);
    h.writeUInt16LE(dosTime[0], 10); h.writeUInt16LE(dosTime[1], 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22);
    h.writeUInt16LE(nm.length, 26); h.writeUInt16LE(0, 28);
    await put(h); await put(nm); await put(body);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(method, 10);
    c.writeUInt16LE(dosTime[0], 12); c.writeUInt16LE(dosTime[1], 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24);
    c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    central.push(Buffer.concat([c, nm]));
    off += 30 + nm.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(central.length, 8); end.writeUInt16LE(central.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  await put(cd); await put(end);
}
module.exports = { extract, write, safeName, list: file => { const fd = fs.openSync(file, 'r'); try { return list(fd, fs.fstatSync(fd).size); } finally { fs.closeSync(fd); } } };
