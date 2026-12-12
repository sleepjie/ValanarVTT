// Players from anywhere: a public https address for the world's server, from Cloudflare's free quick tunnels
// (cloudflared, no account needed). The address is new each time it starts. Players open it in a browser and join
// with an invite link as usual; nobody coming through it is treated as being on this computer (the server checks).
// cloudflared comes with the installer (bin/); while developing it's looked for in desktop/bin, on the PATH, or
// fetched once (with the user's say-so) into the app's own folder.
'use strict';
const { spawn, spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const https = require('https');

const EXE = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';
const DOWNLOAD = {
  'win32-x64': 'cloudflared-windows-amd64.exe', 'win32-ia32': 'cloudflared-windows-386.exe', 'win32-arm64': 'cloudflared-windows-amd64.exe',
  'linux-x64': 'cloudflared-linux-amd64', 'linux-arm64': 'cloudflared-linux-arm64', 'darwin-x64': null, 'darwin-arm64': null };

// where cloudflared is: [found path or null, where a download would go]
function locate(resources, userData) {
  const places = [resources && path.join(resources, 'bin', EXE), path.join(__dirname, 'bin', EXE), path.join(userData, 'bin', EXE)].filter(Boolean);
  for (const p of places) if (fs.existsSync(p)) return [p, places[places.length - 1]];
  // (on the PATH)
  const r = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['cloudflared'], { encoding: 'utf8' });
  const onPath = r.status === 0 && String(r.stdout).split(/\r?\n/)[0].trim();
  return [onPath || null, places[places.length - 1]];
}
const canDownload = () => !!DOWNLOAD[process.platform + '-' + process.arch];

// fetch cloudflared's latest release from GitHub (following its redirects), into `to`
function download(to, onProgress) {
  const name = DOWNLOAD[process.platform + '-' + process.arch];
  if (!name) return Promise.reject(new Error('There is no ready-made cloudflared for this computer; install it from Cloudflare'));
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const tmp = to + '.part';
  const get = (url, hops) => new Promise((res, rej) => {
    https.get(url, { headers: { 'User-Agent': 'ValanarVTT' } }, r => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && hops < 6) { r.resume(); return res(get(new URL(r.headers.location, url).toString(), hops + 1)); }
      if (r.statusCode !== 200) { r.resume(); return rej(new Error('The download answered ' + r.statusCode)); }
      const total = +r.headers['content-length'] || 0; let got = 0;
      const out = fs.createWriteStream(tmp);
      r.on('data', c => { got += c.length; if (onProgress && total) onProgress(got / total); });
      r.pipe(out);
      out.on('finish', () => out.close(() => res()));
      out.on('error', rej); r.on('error', rej);
    }).on('error', rej);
  });
  return get('https://github.com/cloudflare/cloudflared/releases/latest/download/' + name, 0).then(() => {
    fs.renameSync(tmp, to);
    if (process.platform !== 'win32') fs.chmodSync(to, 0o755);
    return to;
  });
}

// start a tunnel to the port; resolves with its address. o: { exe, port, log(text), onExit(code) }
function start(o) {
  return new Promise((resolve, reject) => {
    const p = spawn(o.exe, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${o.port}`], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let url = null, done = false;
    const timer = setTimeout(() => { if (!done) { done = true; try { p.kill(); } catch (e) { /* gone */ } reject(new Error('Cloudflare didn’t give an address in time (is this computer online?)')); } }, 45000);
    const read = chunk => {
      const s = String(chunk); if (o.log) o.log(s);
      const m = !url && /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i.exec(s);
      if (m) { url = m[0]; setTimeout(ready, 15000); }   // (the address comes first; it works once a connection's registered)
      if (url && /Registered tunnel connection/i.test(s)) ready();
    };
    const ready = () => { if (!done && url) { done = true; clearTimeout(timer); resolve({ url, stop: () => { try { p.kill(); } catch (e) { /* gone */ } } }); } };
    p.stdout.on('data', read); p.stderr.on('data', read);
    p.on('error', e => { if (!done) { done = true; clearTimeout(timer); reject(e); } });
    p.on('exit', code => { if (!done) { done = true; clearTimeout(timer); reject(new Error('cloudflared stopped' + (code != null ? ` (code ${code})` : ''))); } else if (o.onExit) o.onExit(code); });
  });
}

module.exports = { locate, canDownload, download, start };
