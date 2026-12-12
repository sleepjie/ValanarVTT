/* Compendium packs: a world's supplements (a setting, a game system, a bestiary, a city of shops) in a folder anyone
 * can open and read, ready to share (a .zip, or, from the Steam release, the Workshop).
 *
 * A pack is a folder. Every part is optional; folder names are as you'd say them (any letter case):
 *
 *   My Pack/
 *     pack.json            { "name", "author", "version", "description", "system" } (all optional)
 *     cover.jpg            its picture (cover.png, cover.webp also do)
 *     World map/           a world map of its own: places.json (the places, kinds of place, nations, borders, routes,
 *                          names), and its picture cut into tiles as the site makes them (mapinfo.js, land.js, tiles/)
 *       Icons/             the map's icons: pictures (PNG, SVG, WebP), their file names their names
 *     Wiki/                pages as Markdown files (.md), in folders as they should appear: Wiki/Places/Highwater.md
 *     Tabletop/
 *       Monsters/          stat blocks: one .json file each (or several in one file), this table's own format
 *       Items/             item cards       Spells/  spells       Features/  class features, races, feats, backgrounds
 *                          (5etools files work in any of these four)
 *       Shops/             shop lists       Loot/    loot tables
 *       Battle maps/       a folder each: scene.json and its picture
 *       Art/               pictures for tokens, portraits and props, in folders as you like
 *       Music/             music and sounds for the jukebox, in folders as you like (each becomes a jukebox folder)
 *     System/              a game system: system.json (the game: table/systems/README.md), and a folder for each character sheet (Roll20's format: sheet.html, sheet.css,
 *                          translation.json; sheet.json for its name and which fields hold hit points)
 *       Skill trees/       progression trees (a class and its subclasses, any game's talents): a .json file each
 *
 * Packs live in the packs folder: vtt-data/packs, or for the desktop app one folder shared by all its worlds
 * (VTT_PACKS; further folders after a ; are read but never written, such as the Steam Workshop's). The app's own
 * examples (its packs/ folder) are read too. Bringing a pack into
 * a world copies what you tick into it: the wiki pages, icons, map, art, music, shop lists and the rest become the
 * world's own, to change as you like. Its monsters, items, spells and features go into the compendium under the pack's
 * name, and taking the pack out of the world takes those out again. A world can be made into a pack the same way.
 *
 *   GET    /api/packs                     the packs, what's in each, and which this world has (admins)
 *   GET    /api/packs/sources             what this world has to put in a pack
 *   POST   /api/packs/upload              a pack as a .zip → into the packs folder
 *   POST   /api/packs/make                this world (the parts asked for) → a new pack
 *   POST   /api/packs/<id>/in             { parts, campaign, wikiFolder } bring it into this world
 *   POST   /api/packs/<id>/out            take its cards out of the compendium again
 *   GET    /api/packs/<id>/zip            the pack as a .zip, to share
 *   GET    /api/packs/<id>/cover          its picture
 *   DELETE /api/packs/<id>                out of the packs folder (moved aside, not destroyed) */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Zip = require('./zip.js');

module.exports = function packs(S) {
  const { DATA, isGM, sendJSON, bodyJSON, readBody, str, now, log, readJSON, writeJSON } = S;
  const roots = (process.env.VTT_PACKS || '').split(path.delimiter).map(s => s.trim()).filter(Boolean);
  if (!roots.length) roots.push(path.join(DATA, 'packs'));
  // the packs that come with the app (examples: the SRD's classes as skill trees), read but never written
  const BUILT_IN = path.join(__dirname, '..', 'packs');
  if (fs.existsSync(BUILT_IN) && !roots.includes(BUILT_IN)) roots.push(BUILT_IN);
  const MINE = roots[0];
  try { fs.mkdirSync(MINE, { recursive: true }); } catch (e) { log('The packs folder: ' + e.message); }
  const IN_FILE = path.join(DATA, 'packs-in-world.json');   // what each pack brought into this world
  const inWorld = () => readJSON(IN_FILE, {});
  const uid = p => p + crypto.randomBytes(6).toString('hex');
  const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'pack';
  // a name as a file or folder name: readable, and safe on Windows too
  const fname = s => String(s || '').replace(/[\\/<>:"|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80) || 'Untitled';
  const okId = id => /^[^\\/<>:"|?*\u0000-\u001f]{1,80}$/.test(id) && !id.startsWith('.') && id !== '..';

  // ───────── reading a pack ─────────
  // a folder by any of its names, any letter case: 'Tabletop/Monsters' finds tabletop/monsters
  function sub(dir, names) {
    for (const n of [].concat(names)) {
      let cur = dir, ok = true;
      for (const part of n.split('/')) {
        let hit = null; try { hit = fs.readdirSync(cur, { withFileTypes: true }).find(d => d.isDirectory() && d.name.toLowerCase() === part.toLowerCase()); } catch (e) { /* none */ }
        if (!hit) { ok = false; break; }
        cur = path.join(cur, hit.name);
      }
      if (ok) return cur;
    }
    return null;
  }
  const walk = (dir, base = '') => { try { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.name.startsWith('.') ? [] : d.isDirectory() ? walk(path.join(dir, d.name), base + d.name + '/') : [{ name: base + d.name, file: path.join(dir, d.name) }]); } catch (e) { return []; } };
  const PARTS = {
    map: ['World map', 'World', 'Map'], wiki: ['Wiki'],
    monsters: ['Tabletop/Monsters', 'Tabletop/Bestiary', 'Monsters', 'Bestiary'], items: ['Tabletop/Items', 'Items'], spells: ['Tabletop/Spells', 'Spells'],
    features: ['Tabletop/Features', 'Features'], shops: ['Tabletop/Shops', 'Tabletop/Shop lists', 'Shops'], loot: ['Tabletop/Loot', 'Tabletop/Loot tables', 'Loot'],
    scenes: ['Tabletop/Battle maps', 'Tabletop/Scenes', 'Battle maps'], art: ['Tabletop/Art', 'Art'], music: ['Tabletop/Music', 'Tabletop/Sounds', 'Music'],
    sheets: ['System', 'Game system'], trees: ['System/Skill trees', 'Tabletop/Skill trees', 'Skill trees']
  };
  const IMG = /\.(png|jpe?g|webp|gif|svg|avif)$/i, SND = /\.(mp3|ogg|oga|m4a|aac|flac|wav|webm)$/i;
  // the JSON files of a folder, each read: [{ name, data }]
  const jsonFiles = dir => dir ? walk(dir).filter(f => /\.json$/i.test(f.name)).map(f => { try { return { name: f.name, data: JSON.parse(fs.readFileSync(f.file, 'utf8').replace(/^﻿/, '')) }; } catch (e) { return null; } }).filter(Boolean) : [];
  // the things in a folder of one kind: a file of one, a list, or { <key>: [...] } (and 5etools files whole)
  // (a file with a book's lists in it, 5etools' or this table's own export, is taken whole)
  const BOOK_KEYS = ['monster', 'monsters', 'item', 'items', 'baseitem', 'magicvariant', 'spell', 'spells', 'feat', 'features', 'race', 'subrace', 'class', 'subclass', 'classFeature', 'subclassFeature', 'optionalfeature', 'background'];
  function things(dir, key) {
    const out = [], whole = [];
    for (const { data } of jsonFiles(dir)) {
      if (Array.isArray(data)) out.push(...data.filter(x => x && typeof x === 'object'));
      else if (data && Array.isArray(data[key])) out.push(...data[key]);
      else if (data && typeof data === 'object' && BOOK_KEYS.some(k => Array.isArray(data[k]))) whole.push(data);
      else if (data && typeof data === 'object' && data.name) out.push(data);
    }
    return { list: out, whole };
  }
  function find(id) {
    if (!okId(id)) return null;
    for (const r of roots) { const d = path.join(r, id); try { if (fs.statSync(d).isDirectory()) return { dir: d, mine: r === MINE }; } catch (e) { /* not here */ } }
    return null;
  }
  const meta = dir => Object.assign({ name: path.basename(dir) }, readJSON(path.join(dir, 'pack.json'), {}) || {});
  const coverOf = dir => ['cover.jpg', 'cover.jpeg', 'cover.png', 'cover.webp'].map(n => path.join(dir, n)).find(f => fs.existsSync(f)) || null;
  // what's in it, counted (kept while the folder doesn't change)
  const countCache = new Map();
  function counts(dir) {
    let stamp = 0; try { stamp = fs.statSync(dir).mtimeMs + walk(dir).length; } catch (e) { /* gone */ }
    const hit = countCache.get(dir); if (hit && hit.stamp === stamp) return hit.c;
    const c = {};
    const map = sub(dir, PARTS.map);
    if (map) {
      const icons = sub(map, ['Icons']);
      c.icons = icons ? walk(icons).filter(f => IMG.test(f.name)).length : 0;
      const places = readJSON(path.join(map, 'places.json'), null);
      c.map = places || fs.existsSync(path.join(map, 'mapinfo.js')) ? { places: places ? (places.markers || []).length : 0, picture: fs.existsSync(path.join(map, 'mapinfo.js')) } : null;
    }
    const wiki = sub(dir, PARTS.wiki); c.wiki = wiki ? walk(wiki).filter(f => /\.md$/i.test(f.name)).length : 0;
    for (const [k, key] of [['monsters', 'monsters'], ['items', 'items'], ['spells', 'spells'], ['features', 'features'], ['shops', 'lists'], ['loot', 'tables'], ['trees', 'trees']]) {
      const d = sub(dir, PARTS[k]); if (!d) { c[k] = 0; continue; }
      const t = things(d, key); c[k] = t.list.length + t.whole.reduce((s, w) => s + Object.values(w).filter(Array.isArray).reduce((a, l) => a + l.length, 0), 0);
    }
    const scenes = sub(dir, PARTS.scenes); c.scenes = scenes ? walk(scenes).filter(f => /(^|\/)scene\.json$/i.test(f.name)).length : 0;
    const art = sub(dir, PARTS.art); c.art = art ? walk(art).filter(f => IMG.test(f.name)).length : 0;
    const music = sub(dir, PARTS.music); c.music = music ? walk(music).filter(f => SND.test(f.name)).length : 0;
    const sys = sub(dir, PARTS.sheets); c.sheets = sys ? fs.readdirSync(sys, { withFileTypes: true }).filter(d => d.isDirectory() && fs.existsSync(path.join(sys, d.name, 'sheet.html'))).length : 0;
    countCache.set(dir, { stamp, c });
    return c;
  }
  function summary(id, dir, mine) {
    const m = meta(dir);
    return { id, name: str(m.name, 80) || id, author: str(m.author, 80), version: str(m.version, 20), description: str(m.description, 2000), system: str(m.system, 40),
      cover: !!coverOf(dir), mine, contents: counts(dir), inWorld: inWorld()[id] || null };
  }
  function listPacks() {
    const out = [], seen = new Set();
    for (const r of roots) {
      let ds = []; try { ds = fs.readdirSync(r, { withFileTypes: true }); } catch (e) { continue; }
      for (const d of ds) if (d.isDirectory() && okId(d.name) && !seen.has(d.name)) { seen.add(d.name); out.push(summary(d.name, path.join(r, d.name), r === MINE)); }
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  // ───────── bringing one into this world ─────────
  const copy = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(from, to); };
  async function bringIn(id, opts, user) {
    const P = find(id); if (!P) throw new Error('No such pack');
    const m = meta(P.dir), name = fname(str(m.name, 60) || id), parts = new Set(opts.parts || []), did = {};
    const rec = Object.assign({ name, ids: { spells: [], items: [], features: [], monsters: [] } }, inWorld()[id] || {});
    const map = sub(P.dir, PARTS.map), icons = map && sub(map, ['Icons']);
    // map icons: into the world's icons/<pack>/
    if (parts.has('icons') && icons) {
      const to = path.join(S.site.iconsDir(), name);
      let n = 0; for (const f of walk(icons)) if (IMG.test(f.name)) { copy(f.file, path.join(to, ...f.name.split('/'))); n++; }
      S.site.rescanIcons(); did.icons = n;
    }
    // the world map: its picture as a map version of the site's, its places over it
    if (parts.has('map') && map) {
      const places = readJSON(path.join(map, 'places.json'), null) || {};
      // icons the places' kinds use, from the pack: where they now are
      if (icons && Array.isArray(places.types)) for (const t of places.types) {
        const rel = String(t.icon || '').replace(/^icons\//i, '');
        if (rel && fs.existsSync(path.join(icons, ...rel.split('/')))) t.icon = `icons/${name}/${rel}`;
      }
      let tiles = '';
      if (fs.existsSync(path.join(map, 'mapinfo.js'))) {
        tiles = slug(name).slice(0, 50);
        const dir = S.site.mapsDir();
        let n = 2; while (fs.existsSync(path.join(dir, tiles))) tiles = slug(name).slice(0, 46) + '-' + n++;
        const to = path.join(dir, tiles);
        for (const f of walk(map)) if (/^(mapinfo\.js|land\.js|tiles\/)/i.test(f.name)) copy(f.file, path.join(to, ...f.name.split('/')));
      }
      did.map = S.site.addAtlas(`${name}${places.markers ? '' : ' (map)'}`, tiles, places, user);
      rec.atlas = did.map.id;
    }
    if (parts.has('wiki')) {
      const wiki = sub(P.dir, PARTS.wiki);
      if (wiki) {
        const list = walk(wiki).filter(f => /\.md$/i.test(f.name)).map(f => {
          const bits = f.name.replace(/\.md$/i, '').split('/'), title = bits.pop();
          return { title, folder: [opts.wikiFolder !== false ? name : null, ...bits].filter(Boolean).join('/'), md: fs.readFileSync(f.file, 'utf8').replace(/^﻿/, '') };
        });
        did.wiki = S.site.addPages(list, user);
      }
    }
    // the compendium's cards: under the pack's name, with ids of their own
    const prefix = 'pk-' + slug(id).slice(0, 20) + ':';
    for (const [k, key] of [['monsters', 'monsters'], ['items', 'items'], ['spells', 'spells'], ['features', 'features']]) {
      if (!parts.has(k)) continue;
      const t = things(sub(P.dir, PARTS[k]), key);
      const got = { added: 0, replaced: 0 };
      // (cards without an id get one from their name)
      const own = t.list.map(x => Object.assign({}, x, { id: x.id || slug(x.name) }));
      for (const j of [own.length ? { [key]: own } : null, ...t.whole].filter(Boolean)) {
        const r = S.comp.importData(j, { source: name, prefix });
        for (const kk of Object.keys(r.ids)) rec.ids[kk] = [...new Set([...(rec.ids[kk] || []), ...r.ids[kk]])];
        for (const v of Object.values(r.out)) if (v && v.added != null) { got.added += v.added; got.replaced += v.replaced; }
      }
      did[k] = got;
    }
    // a campaign's: shop lists, loot tables, battle maps
    const room = opts.campaign ? S.room(opts.campaign) : null;
    if ((parts.has('shops') || parts.has('loot') || parts.has('scenes') || parts.has('trees')) && !room) throw new Error('Pick the campaign for the shop lists, loot tables, skill trees and battle maps');
    if (room) {
      const c = room.c;
      if (parts.has('shops')) { const t = things(sub(P.dir, PARTS.shops), 'lists'); c.shopLists = (c.shopLists || []).concat(t.list.map(x => S.cleanShopList(Object.assign({}, x, { id: null })))).slice(0, 200); did.shops = t.list.length; }
      if (parts.has('loot')) { const t = things(sub(P.dir, PARTS.loot), 'tables'); c.lootTables = (c.lootTables || []).concat(t.list.map(x => S.cleanLootTable(Object.assign({}, x, { id: null })))).slice(0, 100); did.loot = t.list.length; }
      if (parts.has('trees')) { const t = things(sub(P.dir, PARTS.trees), 'trees').list.filter(x => Array.isArray(x.nodes)); c.trees = (c.trees || []).concat(t.map(x => S.cleanTree(Object.assign({}, x, { id: null })))).slice(0, 100); did.trees = t.length; }
      if (parts.has('scenes')) {
        const sd = sub(P.dir, PARTS.scenes); let n = 0;
        for (const f of sd ? walk(sd).filter(x => /(^|\/)scene\.json$/i.test(x.name)) : []) {
          let sc; try { sc = JSON.parse(fs.readFileSync(f.file, 'utf8')); } catch (e) { continue; }
          const here = path.dirname(f.file), pic = sc.image && sc.image.file ? path.join(here, path.basename(sc.image.file)) : walk(here).map(x => x.file).find(x => IMG.test(x) && path.dirname(x) === here);
          if (pic && fs.existsSync(pic)) {
            const fn = `${slug(sc.name || 'map')}-${crypto.randomBytes(4).toString('hex')}${path.extname(pic).toLowerCase()}`;
            copy(pic, path.join(S.campaignDir(c.id), 'assets', fn));
            sc.image = Object.assign({}, sc.image || {}, { url: `/vtt-data/campaigns/${c.id}/assets/${fn}` }); delete sc.image.file;
          } else if (sc.image && !/^(https?:)?\//.test(sc.image.url || '')) sc.image = null;
          sc.folder = sc.folder || name;
          room.apply(S.gmUser, { t: 'scene.create', scene: S.sceneFromPack(sc), restore: true });   // (made here, cleaned: taken as it is)
          n++;
        }
        did.scenes = n;
      }
      room.changed();
      rec.campaign = c.id;
    }
    // art and music: into the libraries every campaign shares, in folders of the pack's name
    if (parts.has('art')) {
      const ad = sub(P.dir, PARTS.art); let n = 0;
      for (const f of ad ? walk(ad).filter(x => IMG.test(x.name)) : []) {
        const fn = `${slug(path.basename(f.name, path.extname(f.name)))}-${crypto.randomBytes(4).toString('hex')}${path.extname(f.name).toLowerCase()}`;
        copy(f.file, path.join(S.LIB_ART, fn));
        const folder = [name, ...f.name.split('/').slice(0, -1)].join(' · ').slice(0, 60);
        S.artLib().art.push({ id: uid('r'), name: path.basename(f.name, path.extname(f.name)).replace(/[-_]+/g, ' ').trim().slice(0, 80) || 'Art', url: `/vtt-data/library/art/${fn}`, folder, pw: 0, ph: 0, added: now() });
        n++;
      }
      if (n) S.saveArt();
      did.art = n;
    }
    if (parts.has('music')) {
      const md = sub(P.dir, PARTS.music), L = S.library(); let n = 0;
      const folders = new Map();
      for (const f of md ? walk(md).filter(x => SND.test(x.name)) : []) {
        const fn = `${slug(path.basename(f.name, path.extname(f.name)))}-${crypto.randomBytes(4).toString('hex')}${path.extname(f.name).toLowerCase()}`;
        copy(f.file, path.join(S.LIB_SOUNDS, fn));
        const sub0 = f.name.split('/').slice(0, -1).join(' · '), kind = /ambien|sound|effect|sfx/i.test(sub0) ? (/effect|sfx/i.test(sub0) ? 'effects' : 'ambience') : 'music';
        const t = { id: uid('a'), name: path.basename(f.name, path.extname(f.name)).replace(/[-_]+/g, ' ').trim().slice(0, 80) || 'Sound', url: `/vtt-data/library/sounds/${fn}`, dur: 0, kind };
        L.tracks.push(t); n++;
        const key = [name, sub0].filter(Boolean).join(' · ').slice(0, 60);
        if (!folders.has(key)) { const pl = { id: uid('p'), name: key, kind, tracks: [] }; L.playlists.push(pl); folders.set(key, pl); }
        folders.get(key).tracks.push(t.id);
      }
      if (n) S.saveLibrary();
      did.music = n;
    }
    // a game system's character sheets: the world's own, beside the ones the table comes with
    if (parts.has('sheets')) {
      const sys = sub(P.dir, PARTS.sheets); let n = 0;
      // the game itself (System/system.json: its name, dice, initiative, sheets…; table/systems/README.md)
      const sjs = sys && path.join(sys, 'system.json');
      let gid = '';
      if (sjs && fs.existsSync(sjs)) { const j = readJSON(sjs, {}) || {}; gid = slug(j.id || name).slice(0, 30); if (gid) { copy(sjs, path.join(DATA, 'systems', gid, 'system.json')); n++; } }
      for (const d of sys ? fs.readdirSync(sys, { withFileTypes: true }).filter(x => x.isDirectory() && fs.existsSync(path.join(sys, x.name, 'sheet.html'))) : []) {
        const sid = slug(d.name).replace(/-/g, '_').slice(0, 30);
        for (const f of walk(path.join(sys, d.name))) copy(f.file, path.join(DATA, 'sheets', sid, ...f.name.split('/')));
        const sj = path.join(DATA, 'sheets', sid, 'sheet.json');
        if (!fs.existsSync(sj)) writeJSON(sj, { name: d.name, mode: gid || sid, hp: 'hp', hpMax: 'hp_max', from: name });
        n++;
      }
      if (n) S.reloadSheets();
      did.sheets = n;
    }
    rec.at = now(); rec.by = user.id; rec.parts = [...new Set([...(rec.parts || []), ...parts])];
    const all = inWorld(); all[id] = rec; writeJSON(IN_FILE, all);
    S.publishAll();
    log(`Pack “${name}” brought into this world by ${user.name}: ${JSON.stringify(did)}`);
    return did;
  }
  function takeOut(id) {
    const all = inWorld(), rec = all[id]; if (!rec) throw new Error('That pack isn’t in this world');
    const gone = S.comp.removeIds(rec.ids || {});
    delete all[id]; writeJSON(IN_FILE, all);
    S.publishAll();
    return gone;
  }

  // ───────── making a pack from this world ─────────
  function sources() {
    const comp = S.comp, by = list => { const m = {}; for (const x of list) m[x.source || 'Homebrew'] = (m[x.source || 'Homebrew'] || 0) + 1; return m; };
    const pages = S.site.pages(), tops = {};
    for (const p of pages) { const t = (p.folder || '').split('/')[0] || '(top level)'; tops[t] = (tops[t] || 0) + 1; }
    const art = {}; for (const a of S.artLib().art) art[a.folder || '(no folder)'] = (art[a.folder || '(no folder)'] || 0) + 1;
    const L = S.library();
    const mapFiles = S.site.mainMapFiles();
    let mapBytes = 0; for (const f of mapFiles) try { mapBytes += fs.statSync(f.file).size; } catch (e) { /* gone */ }
    return {
      wiki: tops, gmOnly: pages.filter(p => p.gmOnly).length,
      map: { places: (S.site.world().markers || []).length, pictureBytes: mapBytes, tiles: mapFiles.length, icons: S.site.ownIcons().length },
      monsters: by(comp.monsters()), items: by(comp.items()), spells: by(comp.spells()), features: by(comp.features()),
      campaigns: S.campaigns().map(c => ({ id: c.id, name: c.name, shops: (c.shopLists || []).length, loot: (c.lootTables || []).length, trees: (c.trees || []).length, items: (c.items || []).length,
        scenes: c.scenes.filter(s => s.kind !== 'world').map(s => ({ id: s.id, name: s.name, folder: s.folder || '' })) })),
      art, music: L.playlists.map(p => ({ id: p.id, name: p.name, n: p.tracks.length })),
      sheets: S.sheetList().filter(x => x.own).map(x => ({ id: x.id, name: x.name }))
    };
  }
  async function make(b, user) {
    const name = fname(str(b.name, 60)); if (!b.name || !String(b.name).trim()) throw new Error('Give the pack a name');
    let id = name, n = 2; while (fs.existsSync(path.join(MINE, id))) id = `${name} (${n++})`;
    const dir = path.join(MINE, id), parts = new Set(b.parts || []), made = {};
    const put = (rel, data) => { const f = path.join(dir, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data, null, 2)); };
    const putFile = (rel, file) => copy(file, path.join(dir, ...rel.split('/')));
    const unique = (used, base, ext) => { let n = fname(base), k = 2; while (used.has(n.toLowerCase())) n = `${fname(base)} (${k++})`; used.add(n.toLowerCase()); return n + ext; };
    fs.mkdirSync(dir, { recursive: true });
    put('pack.json', { name: str(b.name, 60).trim(), author: str(b.author, 80), version: str(b.version, 20) || '1.0', description: str(b.description, 2000), system: str(b.system, 40), made: new Date().toISOString().slice(0, 10) });
    if (parts.has('wiki')) {
      const want = new Set(b.wikiFolders || []), used = new Map();
      let n0 = 0;
      for (const p of S.site.pages()) {
        const top = (p.folder || '').split('/')[0] || '(top level)';
        if ((want.size && !want.has(top)) || (p.gmOnly && !b.gmOnly)) continue;
        const folder = (p.folder || '').split('/').filter(Boolean).map(fname).join('/');
        const u = used.get(folder) || new Set(); used.set(folder, u);
        put(['Wiki', folder, unique(u, p.title, '.md')].filter(Boolean).join('/'), p.md || ''); n0++;
      }
      made.wiki = n0;
    }
    if (parts.has('map') || parts.has('icons')) {
      const icons = S.site.ownIcons();
      if (parts.has('icons') || parts.has('map')) for (const f of icons) putFile('World map/Icons/' + f.name, f.file);
      made.icons = icons.length;
      if (parts.has('map')) {
        const w = S.site.world(); delete w.savedAt; delete w.imports;
        put('World map/places.json', w);
        if (b.mapPicture) { const files = S.site.mainMapFiles(); for (const f of files) putFile('World map/' + f.name, f.file); made.tiles = files.length; }
        made.map = (w.markers || []).length;
      }
    }
    const comp = S.comp, src = new Set(b.sources || []);
    for (const [k, list, folder] of [['monsters', comp.monsters(), 'Monsters'], ['items', comp.items(), 'Items'], ['spells', comp.spells(), 'Spells'], ['features', comp.features(), 'Features']]) {
      if (!parts.has(k)) continue;
      const used = new Set(); let n0 = 0;
      for (const x of list) if (!src.size || src.has(x.source || 'Homebrew')) { const o = Object.assign({}, x); put(`Tabletop/${folder}/${unique(used, x.name, '.json')}`, o); n0++; }
      made[k] = n0;
    }
    const room = b.campaign ? S.room(b.campaign) : null;
    if (room) {
      const c = room.c;
      if (parts.has('items') && (c.items || []).length) { const used = new Set(); for (const x of c.items) put(`Tabletop/Items/${unique(used, x.name + ' (campaign)', '.json')}`, x); made.items = (made.items || 0) + c.items.length; }
      if (parts.has('shops')) { const used = new Set(); for (const x of c.shopLists || []) put(`Tabletop/Shops/${unique(used, x.name, '.json')}`, Object.assign({}, x, { id: undefined })); made.shops = (c.shopLists || []).length; }
      if (parts.has('loot')) { const used = new Set(); for (const x of c.lootTables || []) put(`Tabletop/Loot/${unique(used, x.name, '.json')}`, Object.assign({}, x, { id: undefined })); made.loot = (c.lootTables || []).length; }
      if (parts.has('trees')) { const used = new Set(); for (const x of c.trees || []) put(`System/Skill trees/${unique(used, x.name, '.json')}`, Object.assign({}, x, { id: undefined })); made.trees = (c.trees || []).length; }
      if (parts.has('scenes')) {
        const want = new Set(b.scenes || []), used = new Set(); let n0 = 0;
        for (const s of c.scenes) if (s.kind !== 'world' && (!want.size || want.has(s.id))) {
          const folder = `Tabletop/Battle maps/${unique(used, s.name, '')}`;
          const sc = S.sceneForPack(s);
          const url = sc.image && sc.image.url, local = url && S.localFile(url);
          if (local) { const fn = 'picture' + path.extname(local).toLowerCase(); putFile(`${folder}/${fn}`, local); sc.image = Object.assign({}, sc.image, { url: undefined, file: fn }); }
          put(`${folder}/scene.json`, sc); n0++;
        }
        made.scenes = n0;
      }
    }
    if (parts.has('art')) {
      const want = new Set(b.artFolders || []); let n0 = 0; const used = new Map();
      for (const a of S.artLib().art) {
        if (want.size && !want.has(a.folder || '(no folder)')) continue;
        const f = S.localFile(a.url); if (!f) continue;
        const folder = (a.folder || '').split(/\s*·\s*|\//).filter(Boolean).map(fname).join('/');
        const u = used.get(folder) || new Set(); used.set(folder, u);
        putFile(['Tabletop/Art', folder, unique(u, a.name, path.extname(f).toLowerCase())].filter(Boolean).join('/'), f); n0++;
      }
      made.art = n0;
    }
    if (parts.has('music')) {
      const L = S.library(), want = new Set(b.musicFolders || []); let n0 = 0;
      for (const pl of L.playlists) {
        if (want.size && !want.has(pl.id)) continue;
        const used = new Set();
        for (const tid of pl.tracks) { const t = L.tracks.find(x => x.id === tid), f = t && S.localFile(t.url); if (!f) continue; putFile(`Tabletop/Music/${fname(pl.name)}/${unique(used, t.name, path.extname(f).toLowerCase())}`, f); n0++; }
      }
      made.music = n0;
    }
    if (parts.has('sheets')) {
      let n0 = 0;
      for (const sid of b.sheets || []) { const from = path.join(DATA, 'sheets', slug(sid).replace(/-/g, '_')); if (!fs.existsSync(from)) continue; for (const f of walk(from)) putFile(`System/${fname((readJSON(path.join(from, 'sheet.json'), {}) || {}).name || sid)}/${f.name}`, f.file); n0++; }
      made.sheets = n0;
    }
    log(`Pack “${id}” made by ${user.name}: ${JSON.stringify(made)}`);
    return { id, made };
  }

  // ───────── requests ─────────
  async function handle(req, res, user, p) {
    if (!p.startsWith('/api/packs')) return false;
    const m = req.method;
    if (!user || !isGM(user)) return sendJSON(res, 403, { error: 'Only an admin can do that' }), true;
    let mm;
    try {
      if (p === '/api/packs' && m === 'GET') return sendJSON(res, 200, { packs: listPacks(), folder: MINE, others: roots.slice(1), campaigns: S.campaigns().map(c => ({ id: c.id, name: c.name })) }), true;
      if (p === '/api/packs/sources' && m === 'GET') return sendJSON(res, 200, sources()), true;
      if (p === '/api/packs/make' && m === 'POST') { const b = await bodyJSON(req, 1e6); const r = await make(b, user); return sendJSON(res, 200, { pack: summary(r.id, path.join(MINE, r.id), true), made: r.made }), true; }
      if (p === '/api/packs/upload' && m === 'POST') {
        // the .zip to a file first (a pack can be large), unpacked into a folder of its own, then put in the packs folder
        const tmp = path.join(MINE, `.upload-${uid('')}`), zipFile = tmp + '.zip';
        await new Promise((ok, bad) => { const out = fs.createWriteStream(zipFile); let n = 0; req.on('data', d => { n += d.length; if (n > 3e9) { req.destroy(); bad(new Error('Too big')); } }); req.pipe(out); out.on('finish', ok); out.on('error', bad); req.on('error', bad); });
        try {
          Zip.extract(zipFile, tmp, { max: 6e9 });
          // a zip of one folder: that folder is the pack
          let root = tmp; const top = fs.readdirSync(tmp, { withFileTypes: true }).filter(d => !d.name.startsWith('.'));
          if (top.length === 1 && top[0].isDirectory()) root = path.join(tmp, top[0].name);
          const name0 = fname(str((readJSON(path.join(root, 'pack.json'), {}) || {}).name, 60) || (root !== tmp ? path.basename(root) : str(new URL(req.url, 'http://x').searchParams.get('name'), 60).replace(/\.zip$/i, '')) || 'A pack');
          let id = name0, n = 2; while (fs.existsSync(path.join(MINE, id))) id = `${name0} (${n++})`;
          fs.renameSync(root, path.join(MINE, id));
          return sendJSON(res, 200, { pack: summary(id, path.join(MINE, id), true) }), true;
        } finally { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* left */ } try { fs.unlinkSync(zipFile); } catch (e) { /* gone */ } }
      }
      if ((mm = /^\/api\/packs\/([^/]+)\/(in|out|zip|cover)$/.exec(p))) {
        const id = decodeURIComponent(mm[1]), P = find(id); if (!P) return sendJSON(res, 404, { error: 'No such pack' }), true;
        if (mm[2] === 'in' && m === 'POST') { const b = await bodyJSON(req, 1e5); return sendJSON(res, 200, { did: await bringIn(id, b || {}, user), pack: summary(id, P.dir, P.mine) }), true; }
        if (mm[2] === 'out' && m === 'POST') return sendJSON(res, 200, { gone: takeOut(id), pack: summary(id, P.dir, P.mine) }), true;
        if (mm[2] === 'cover' && m === 'GET') { const f = coverOf(P.dir); if (!f) { res.writeHead(404); res.end(); return true; } S.serveFile(req, res, f); return true; }
        if (mm[2] === 'zip' && m === 'GET') {
          res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(id)}.zip`, 'Cache-Control': 'no-store' });
          await Zip.write(res, walk(P.dir).map(f => ({ name: `${id}/${f.name}`, file: f.file })));
          res.end(); return true;
        }
      }
      if ((mm = /^\/api\/packs\/([^/]+)$/.exec(p)) && m === 'DELETE') {
        const id = decodeURIComponent(mm[1]), P = find(id); if (!P) return sendJSON(res, 404, { error: 'No such pack' }), true;
        if (!P.mine) return sendJSON(res, 400, { error: 'That pack isn’t in your packs folder (unsubscribe from it where it came from)' }), true;
        fs.renameSync(P.dir, path.join(MINE, `.${id}.deleted-${Date.now()}`));
        return sendJSON(res, 200, { packs: listPacks() }), true;
      }
      return sendJSON(res, 404, { error: 'Not found' }), true;
    } catch (e) {
      if (!res.headersSent) sendJSON(res, 400, { error: e.message }); else try { res.end(); } catch (e2) { /* gone */ }
      return true;
    }
  }
  return { handle, listPacks, roots: () => roots.slice() };
};
