/* Isometric maps on the table: a scene whose map came from the map forge (table/iso/forge.html).
 *
 * The map is kept in the scene (meta.iso: the forge's packed cells) and drawn here from the tile sheets, like the room
 * planner's plans. Its grid is the forge's diamonds (grid type 'iso', table/shared/geom.js).
 *
 * Standing in front of and behind things: the picture has every tree, cliff and house in it already, so a creature
 * simply stands on top of it. Where a creature is BEHIND something (further back than the thing's own cell, and
 * overlapping its picture), a copy of that thing is laid over the creature, faded: the creature shows through it,
 * the way Diablo and Flare do it. Worked out every frame, so it follows a token while it's dragged.
 *
 * The GM's forge button opens the forge over the table; "Use on this scene" puts the map on the current scene.
 */
'use strict';
(function () {
const { $, h, state, on } = V;
const BASE = '/table/iso/';
const SEE = 0.5;    // how much of a thing still shows over a creature behind it

// ───────── the picture ─────────
let cache = { key: null, tex: null, m: null, standing: [], grid: null }, loading = false;
const upgraded = new Set();   // scenes whose older forge map was brought up to date (its lights and house walls)
function maxSide() { try { const gl = V.stage.app.renderer.gl; return Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE)); } catch (e) { return 4096; } }
V.isoTexture = function (iso) {
  if (!window.IsoCore || !iso) return null;
  const key = JSON.stringify(iso);
  if (cache.key === key && cache.tex) { cache.src = iso; return cache.tex; }
  const C = IsoCore;
  if (!C.ready('props') || !C.ready(iso.biome) ) {
    if (!loading) { loading = true; C.load(BASE, [iso.biome]).then(() => { loading = false; V.redrawMap && V.redrawMap(); }, e => { loading = false; V.toast('The map’s tiles could not be loaded: ' + (e.message || e), true); }); }
    return null;
  }
  let m; try { m = C.unpack(iso); } catch (e) { return null; }
  if (!iso.kind && V.isGM() && state.scene && state.scene.meta.iso === iso && !upgraded.has(state.scene.id)) {
    upgraded.add(state.scene.id); const sid = state.scene.id;
    try { const p = C.pack(m); setTimeout(() => V.op({ t: 'scene.update', id: sid, patch: { iso: p } }).catch(() => {}), 0); } catch (e) { /* (left as it is) */ }
  }
  const b = C.bounds(m), k = Math.min(1, maxSide() / Math.max(b.w, b.h));
  const cv = document.createElement('canvas'); cv.width = Math.round(b.w * k); cv.height = Math.round(b.h * k);
  const g = cv.getContext('2d'); g.scale(k, k); C.paint(g, m, { ox: b.ox, oy: b.oy });
  const tex = PIXI.Texture.from(cv, { mipmap: PIXI.MIPMAP_MODES.ON });
  if (cache.tex && cache.tex !== tex) { const old = cache.tex; setTimeout(() => { if (V.stage.L.map.texture !== old) old.destroy(true); }, 3000); }
  cache = { key, tex, m, standing: C.standing(m, { ox: b.ox, oy: b.oy }), bucket: null, src: iso };
  // the scenes list's picture of it: made here, the first time the GM sees the map as it now is
  if (V.isGM() && state.scene && state.scene.meta.iso === iso && V.sceneThumbFrom) {
    const entry = (state.camp.scenes || []).find(x => x.id === state.scene.id);
    if (entry && !entry.hasThumb) { const id = state.scene.id; setTimeout(() => V.sceneThumbFrom(id, cv, '#000000'), 1500); }
  }
  indexStanding();
  setTimeout(() => V.lightingRefresh && V.lightingRefresh(), 0);
  return tex;
};
// what stands up, filed by 256px squares of the picture, to find what a token overlaps quickly
function indexStanding() {
  const B = new Map();
  cache.standing.forEach((o, n) => {
    for (let bx = Math.floor(o.dx / 256); bx <= Math.floor((o.dx + o.w) / 256); bx++)
      for (let by = Math.floor(o.dy / 256); by <= Math.floor((o.dy + o.h) / 256); by++) { const k = bx + ',' + by; if (!B.has(k)) B.set(k, []); B.get(k).push(n); }
  });
  cache.bucket = B;
}

// ───────── seeing creatures behind things ─────────
let over = null, sig = '';
const texOf = new Map();   // sprite key -> PIXI texture
function spriteTex(s) {
  const key = s.img.src + '|' + s.x + ',' + s.y + ',' + s.w + ',' + s.h;
  let t = texOf.get(key);
  if (!t) { t = new PIXI.Texture(PIXI.BaseTexture.from(s.img), new PIXI.Rectangle(s.x, s.y, s.w, s.h)); texOf.set(key, t); }
  return t;
}
function ensureLayer() {
  const L = V.stage && V.stage.L; if (!L || !L.tok || !L.tok.parent) return null;
  if (!over) { over = new PIXI.Container(); over.eventMode = 'none'; }
  if (over.parent !== L.tok.parent) L.tok.parent.addChildAt(over, L.tok.parent.getChildIndex(L.tok) + 1);   // just above the creatures
  return over;
}
function clear() { if (over) for (const c of over.removeChildren()) c.destroy({ children: true }); sig = ''; }
function tick() {
  const sc = state.scene, m = sc && sc.meta;
  if (!m || !m.iso || !cache.bucket || cache.key !== JSON.stringify(m.iso) || !V.stage.nodes) { if (sig) clear(); return; }
  const g = V.grid(); if (g.type !== 'iso') { if (sig) clear(); return; }
  // each creature: where it stands (its cell) and the box its picture covers
  const hits = new Map();   // standing index -> [token boxes]
  for (const [id, n] of V.stage.nodes) {
    if (!n.parent || n.parent !== V.stage.L.tok || !n.visible || n.renderable === false) continue;   // (one the viewer can't see: nothing shows through for it)
    const t = sc.tokens.get(id); if (!t || t.prop) continue;
    const lb = n.getLocalBounds(), x0 = n.x + lb.x, y0 = n.y + lb.y, x1 = x0 + lb.width, y1 = y0 + lb.height;
    const [ti, tj] = Geom.isoAt(g, n.x, n.y), seen = new Set();
    for (let bx = Math.floor(x0 / 256); bx <= Math.floor(x1 / 256); bx++) for (let by = Math.floor(y0 / 256); by <= Math.floor(y1 / 256); by++) {
      for (const k of cache.bucket.get(bx + ',' + by) || []) {
        if (seen.has(k)) continue; seen.add(k);
        const o = cache.standing[k];
        if (!(ti <= o.X && tj <= o.Y && (ti !== o.X || tj !== o.Y))) continue;   // in front of it (or on its own cell)
        if (x1 < o.dx || x0 > o.dx + o.w || y1 < o.dy || y0 > o.dy + o.h) continue;
        if (!hits.has(k)) hits.set(k, []);
        hits.get(k).push([n.x, n.y, Math.max(lb.width, lb.height) / 2 + 2]);
      }
    }
  }
  const dark = sc.meta.darkness || 0, s = [...hits].map(([k, b]) => k + ':' + b.map(q => q.map(Math.round).join(',')).join(';')).join('|') + '|' + dark;
  if (s === sig) return;
  clear(); sig = s;
  const layer = ensureLayer(); if (!layer) return;
  const shade = Math.round(255 * (1 - Math.min(0.85, dark * 0.8)));
  let n = 0;
  for (const [k, boxes] of hits) {
    if (n++ > 80) break;
    const o = cache.standing[k], sp = new PIXI.Sprite(spriteTex(o.s));
    const ks = o.k || 1; if (o.flip) { sp.scale.set(-ks, ks); sp.position.set(o.dx + o.w, o.dy); } else { sp.scale.set(ks, ks); sp.position.set(o.dx, o.dy); }   /* (a piece sized in the forge) */ sp.alpha = SEE; sp.tint = (shade << 16) | (shade << 8) | shade;
    const mask = new PIXI.Graphics(); mask.beginFill(0xffffff);
    for (const [x, y, r] of boxes) mask.drawCircle(x, y, r);
    mask.endFill();
    layer.addChild(mask, sp); sp.mask = mask;
  }
}
function startTicker() { const app = V.stage && V.stage.app; if (!app) return setTimeout(startTicker, 300); app.ticker.add(tick); }
startTicker();
on('scene', () => clear());

// ───────── editing the map on the map layer ─────────
// As with a top-down map: with the map layer in hand (and the select tool), the forge map's pieces can be picked up where
// they stand: drag one to another cell, F flips it, D copies it, Delete takes it away. The bar by the layer switch says
// what's picked up; "+ Pieces" opens the forge on this map to lay new ones.
let eSel = null, eDrag = null, eG = null, eBar = null, eGhost = null;
const isoEdit = {
  on: () => V.isGM() && state.layer === 'map' && state.tool === 'select' && isoScene() && !!(state.scene && state.scene.meta.iso) && !!cache.m && cache.src === state.scene.meta.iso,
  // the piece under a point: the front-most picture drawn there (where it isn't see-through), else whatever's on the cell
  pieceAt(p) {
    const m = cache.m, g = V.grid(); if (!m) return null;
    let best = null;
    for (const o of cache.standing) {
      if (p.x < o.dx || p.x > o.dx + o.w || p.y < o.dy || p.y > o.dy + o.h) continue;
      const i = o.Y * m.w + o.X; if (!m.obj[i]) continue;
      if (best && o.X + o.Y <= best[0] + best[1]) continue;
      if (opaqueAt(o, p)) best = [o.X, o.Y];
    }
    if (best) return best;
    const [x, y] = Geom.isoAt(g, p.x, p.y), own = IsoCore.ownerOf(m, x, y);
    return own && m.obj[own[1] * m.w + own[0]] ? own : null;
  },
  down(p) {
    const at = this.pieceAt(p);
    if (!at) { if (eSel) { eSel = null; eDraw(); } return false; }
    const [x, y] = Geom.isoAt(V.grid(), p.x, p.y);
    eSel = at; eDrag = { from: at, grab: [x - at[0], y - at[1]], to: at, moved: false };
    eDraw(); return true;
  },
  move(p) {
    if (!eDrag) return;
    const m = cache.m, [x, y] = Geom.isoAt(V.grid(), p.x, p.y), to = [x - eDrag.grab[0], y - eDrag.grab[1]];
    if (!IsoCore.inb(m, to[0], to[1]) || (to[0] === eDrag.to[0] && to[1] === eDrag.to[1])) return;
    if (!eDrag.moved) liftIso(eDrag.from);
    eDrag.to = to; eDrag.moved = true; ghostTo(to); eDraw();
  },
  up() {
    const d = eDrag; eDrag = null; if (!d || !d.moved) return eDraw();
    dropGhost();
    if (d.to[0] === d.from[0] && d.to[1] === d.from[1]) { unlift(); return eDraw(); }
    editIso(m => {
      const i = d.from[1] * m.w + d.from[0], j = d.to[1] * m.w + d.to[0];
      if (!fitsAt(m, i, d.to)) return false;   // (something there already, or off the map)
      m.obj[j] = m.obj[i]; m.flip[j] = m.flip[i]; m.sc[j] = m.sc[i]; m.off[j * 2] = m.off[i * 2]; m.off[j * 2 + 1] = m.off[i * 2 + 1];
      m.obj[i] = 0; m.flip[i] = 0; m.sc[i] = 0; m.off[i * 2] = m.off[i * 2 + 1] = 0;
      eSel = d.to; return true;
    }, 'There’s something on that cell already');
  },
  hover(p) { V.stage.app.view.style.cursor = this.pieceAt(p) ? 'grab' : 'default'; },
  key(e) {
    if (!eSel) return false;
    const k = e.key;
    if (k === 'Escape') { eSel = null; eDraw(); return true; }
    if (k === 'f' || k === 'F') { editIso(m => flipIso(m), 'No room to turn it there'); return true; }
    if (k === 'd' || k === 'D') { editIso(m => copyIso(m), 'No room beside it'); return true; }
    if (k === 'Delete' || k === 'Backspace') { editIso(m => { const i = eSel[1] * m.w + eSel[0]; m.obj[i] = 0; m.flip[i] = 0; m.sc[i] = 0; m.off[i * 2] = m.off[i * 2 + 1] = 0; eSel = null; return true; }); return true; }
    return false;
  }
};
// is a standing piece's picture solid at a point of the map (not the clear space round a tree's trunk)?
const dot = document.createElement('canvas'); dot.width = dot.height = 1;
const dotG = dot.getContext('2d', { willReadFrequently: true });
function opaqueAt(o, p) {
  const s = o.s, k = o.k || 1, lx = Math.floor((o.flip ? o.dx + o.w - p.x : p.x - o.dx) / k), ly = Math.floor((p.y - o.dy) / k);
  if (!s.img || lx < 0 || ly < 0 || lx >= s.w || ly >= s.h) return false;
  try { dotG.clearRect(0, 0, 1, 1); dotG.drawImage(s.img, s.x + lx, s.y + ly, 1, 1, 0, 0, 1, 1); return dotG.getImageData(0, 0, 1, 1).data[3] > 40; }
  catch (e) { return true; }   // (a picture that can't be read: its box will do)
}
// would the piece whose front cell is i fit with its front cell at (x, y)? Every cell it would cover on the map, on
// ground, and clear of other pieces (as the forge's own Select tool has it)
function fitsAt(m, i, [x, y], copy) {
  if (!m.occ) IsoCore.compute(m);
  if (copy) i = -2;   // (a copy can't stand on the piece it's copied from)
  const s = IsoCore.spriteAt(m, i, m.vobj[i] || m.obj[i]), fw = s ? s.fw : 1, fh = s ? s.fh : 1;
  for (let j = 0; j < fh; j++) for (let k = 0; k < fw; k++) {
    const a = x - k, b = y - j; if (!IsoCore.inb(m, a, b)) return false;
    const c = b * m.w + a, o = m.occ[c];
    if ((o && o !== i + 1) || (m.obj[c] && c !== i) || IsoCore.tAt(m, a, b) === IsoCore.VOID) return false;
  }
  return true;
}
// the picked piece turned (its twin) or mirrored; a footprint that turns with it must still fit
function flipIso(m) {
  IsoCore.compute(m);
  const i = eSel[1] * m.w + eSel[0], was = [m.obj[i], m.flip[i]];
  if (!IsoCore.flipAt(m, i)) return false;
  m.vobj[i] = m.obj[i];   // (as drawn: fitsAt reads the turned piece)
  if (fitsAt(m, i, eSel)) return true;
  m.obj[i] = was[0]; m.flip[i] = was[1]; return false;
}
// a copy of the picked piece beside it: the nearest spot it fits, a footprint's width away (or a little further)
function copyIso(m) {
  const i = eSel[1] * m.w + eSel[0], s = IsoCore.spriteAt(m, i, m.vobj[i] || m.obj[i]), fw = s ? s.fw : 1, fh = s ? s.fh : 1;
  for (let far = 0; far < 3; far++) for (const [dx, dy] of [[fw + far, 0], [0, fh + far], [-fw - far, 0], [0, -fh - far]]) {
    const at = [eSel[0] + dx, eSel[1] + dy]; if (!fitsAt(m, i, at, true)) continue;
    const j = at[1] * m.w + at[0]; m.obj[j] = m.obj[i]; m.flip[j] = m.flip[i]; m.sc[j] = m.sc[i]; m.off[j * 2] = m.off[i * 2]; m.off[j * 2 + 1] = m.off[i * 2 + 1];
    eSel = at; return true;
  }
  return false;
}
// a change to the map, made on a copy and sent; the table draws it again when the scene comes back changed
function editIso(fn, why) {
  const sc = state.scene; if (!sc || !sc.meta.iso) return;
  let m; try { m = IsoCore.unpack(sc.meta.iso); } catch (e) { return; }
  if (fn(m) === false) { if (why) V.toast(why, true); unlift(); eDraw(); return; }
  IsoCore.compute(m);
  V.op({ t: 'scene.update', id: sc.id, patch: { iso: IsoCore.pack(m) } }).then(() => { unlift(true); eDraw(); }).catch(() => { unlift(); eDraw(); });
}
// lifting a piece: the map drawn once without it, the piece itself riding on a picture of itself until it's put down
function liftIso(at) {
  const m = cache.m, L = V.stage.L, i = at[1] * m.w + at[0], id = m.vobj[i] || m.obj[i];
  const s = IsoCore.spriteAt ? IsoCore.spriteAt(m, i, id) : IsoCore.sprite(m.biome, id); if (!s) return;
  try {
    const was = [m.obj[i], m.vobj[i]]; m.obj[i] = 0; m.vobj[i] = 0;
    const b = IsoCore.bounds(m), k = Math.min(1, maxSide() / Math.max(b.w, b.h)), cv = document.createElement('canvas'); cv.width = Math.round(b.w * k); cv.height = Math.round(b.h * k);
    const g = cv.getContext('2d'); g.scale(k, k); IsoCore.paint(g, m, { ox: b.ox, oy: b.oy });
    m.obj[i] = was[0]; m.vobj[i] = was[1];
    const tex = PIXI.Texture.from(cv); L.map.texture = tex; const sz = V.sceneSize(); L.map.width = sz.w; L.map.height = sz.h; eLift = tex;
  } catch (e) { /* (the map stays as drawn) */ }
  const sp = new PIXI.Sprite(spriteTex(s)), kk = s.k || 1;
  sp.alpha = 0.92; sp.eventMode = 'none';
  eGhost = { sp, s, kk }; L.over.addChildAt(sp, 0);
}
function ghostTo(at) {
  if (!eGhost) return;
  const g = V.grid(), [cx, cy] = Geom.isoCentre(g, at[0], at[1]), { sp, s, kk } = eGhost;
  const ax = cx + (s.dx || 0), ay = cy + (s.dy || 0);   // (a piece's anchor is its cell's centre, nudged as the forge left it)
  if (s.flip) { sp.scale.set(-kk, kk); sp.position.set(ax + s.ox * kk, ay - s.oy * kk); } else { sp.scale.set(kk, kk); sp.position.set(ax - s.ox * kk, ay - s.oy * kk); }
}
function dropGhost() { if (eGhost) { eGhost.sp.destroy(); eGhost = null; } }
// the map as it was (a move refused, or put back where it was): the lifted picture goes
let eLift = null;
function unlift(later) {
  const t = eLift; if (!t) return; eLift = null;
  const L = V.stage.L, back = () => { if (L.map.texture === t && cache.tex) { L.map.texture = cache.tex; const sz = V.sceneSize(); L.map.width = sz.w; L.map.height = sz.h; } t.destroy(true); };
  later ? setTimeout(back, 3000) : back();   // (later: once the changed map has come back and been drawn)
}
function eDraw() {
  const L = V.stage && V.stage.L; if (!L) return;
  if (!eG) { eG = new PIXI.Graphics(); L.over.addChildAt(eG, 0); }
  eG.clear();
  const on_ = isoEdit.on(), at = eDrag && eDrag.moved ? eDrag.to : eSel;
  if (on_ && at) {
    const g = V.grid(), [cx, cy] = Geom.isoCentre(g, at[0], at[1]), hw = g.size / 2, hh = g.size / 4, lw = Math.max(2, 2 / V.stage.scale());
    eG.lineStyle({ width: lw, color: 0x9fc27a, alpha: 1 }).beginFill(0x9fc27a, 0.15).drawPolygon([cx, cy - hh, cx + hw, cy, cx, cy + hh, cx - hw, cy]).endFill();
  }
  if (!eBar) { eBar = h('div', { id: 'isoSelBar', class: 'gm mapselbar' }); $('#app').append(eBar); }
  eBar.hidden = !on_;
  if (!on_) return;
  const m = cache.m, s = eSel && m ? IsoCore.sprite(m.biome, m.obj[eSel[1] * m.w + eSel[0]]) : null;
  const btn = (label, title, fn, cls) => h('button', { class: cls || null, title, onclick: fn }, label);
  eBar.replaceChildren(...(eSel ? [
    h('b', null, (s && s.name) || 'A piece'),
    btn('⇋ Flip', 'Face it the other way (F)', () => isoEdit.key({ key: 'f' })),
    btn('⧉ Copy', 'A copy beside it (D)', () => isoEdit.key({ key: 'd' })),
    btn('✕ Remove', 'Take it away (Delete)', () => isoEdit.key({ key: 'Delete' }), 'danger')
  ] : [
    h('span', { class: 'muted' }, 'Drag the map’s pieces to move them'),
    btn('+ Pieces…', 'Lay new pieces, or change the ground, in the map forge', () => openForge({ view: 'iso' }))
  ]));
}
V.on('scene', () => { eSel = null; eDrag = null; dropGhost(); if (eG) eG.clear(); if (eBar) eBar.hidden = true; });
V.on('layer', () => { eSel = null; eDraw(); });
V.on('tool', () => { if (!isoEdit.on()) eSel = null; if (eBar || isoEdit.on()) eDraw(); });
V.on('sceneMeta', () => { if (eBar && !eBar.hidden) setTimeout(eDraw, 50); });
V.isoEdit = isoEdit;   // (planner.js hands the map layer's clicks here on an isometric map)

// ───────── the forge, over the table ─────────
// o.fresh: the map makes a new scene (o.name its name, o.back: back to the new scene wizard)
// o.mount: an element to put the forge in (the map-making window, planner.js), o.done: called when the forge is finished with
let frame = null, fresh = null, holder = null, opts = null;
function openForge(o) {
  if (!V.isGM()) return;
  o = o || {};
  if (!o.fresh && (!state.scene || state.scene.meta.kind === 'world')) o = Object.assign({}, o, { fresh: true });   // (no scene of its own to go on: a new one)
  if (frame) closeForge(true);
  fresh = o.fresh ? o : null; opts = o;
  // drawn isometric (forge.html) or top-down (topdown.js): as the scene's map is, or as asked, or as last time
  const meta = !fresh && state.scene ? state.scene.meta : {};
  let view = o.view || (meta.iso ? 'iso' : meta.plan ? 'top' : null);
  if (!view) try { view = localStorage.getItem('vtt-forge-view'); } catch (e) { /* none kept */ }
  view = view === 'iso' ? 'iso' : 'top';
  frame = h('iframe', { src: BASE + (view === 'top' ? 'topdown.html' : 'forge.html') + '?embed=1' + (fresh ? '&new=1' : ''), title: 'Map forge' });
  if (o.mount) { holder = null; o.mount.replaceChildren(frame); }
  else { holder = h('div', { class: 'isoforge', role: 'dialog', 'aria-label': 'Map forge' }, frame); document.body.append(holder); }
}
// quiet: taken away without telling whoever opened it (they're closing or changing the window themselves)
function closeForge(quiet) {
  if (!frame) return;
  const o = opts;
  if (holder) holder.remove(); else frame.remove();
  frame = null; fresh = null; holder = null; opts = null;
  if (!quiet && o && o.done) o.done();
}
V.closeForge = closeForge;
addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin || !e.data) return;
  const d = e.data;
  if (d.type === 'iso-ready') frame.contentWindow.postMessage({ type: 'iso-load', map: !fresh && state.scene && state.scene.meta.iso || null }, location.origin);
  else if (d.type === 'plan-ready') frame.contentWindow.postMessage({ type: 'plan-load', plan: !fresh && state.scene && state.scene.meta.plan || null, name: fresh ? (fresh.name && fresh.name !== 'New scene' ? fresh.name : '') : '' }, location.origin);
  else if (d.type === 'forge-view') { try { localStorage.setItem('vtt-forge-view', d.view === 'iso' ? 'iso' : 'top'); } catch (err) { /* not kept */ } }
  else if (d.type === 'plan-use' && d.plan) {
    // a top-down map: a new scene for it, or onto this one (planner.js makes the scene)
    const into = !fresh && !!state.scene;
    if (fresh && fresh.name && fresh.name !== 'New scene') d.name = fresh.name;
    V.planToScene(d, into).then(ok => { if (ok) closeForge(); });
  }
  else if (d.type === 'iso-close') { const o = opts; closeForge(); if (o && o.back) o.back(); }
  else if (d.type === 'iso-use' && d.map && fresh) {
    // a new scene for it: made plain, then the map put on (so its walls go up as for any forge map)
    const b = IsoCore.bounds(d.map), name = fresh.name && fresh.name !== 'New scene' ? fresh.name : forgeName(d.map.biome);
    const grid = { type: 'iso', size: 64, ox: b.ox, oy: b.oy, alpha: 0.15, feet: 5, units: 'ft', diagonal: 'one' };
    const kind = IsoCore.kindOf(d.map.biome), dark = kind === 'under', out = kind === 'out';
    const climate = /snow|ice/.test(d.map.biome) ? 'cold' : /desert/.test(d.map.biome) ? 'desert' : 'temperate';
    (async () => {
      const r = await V.op({ t: 'scene.create', scene: Object.assign({ name, image: null, bg: '#000000', grid, vision: dark || out, darkness: dark ? 1 : 0 }, out ? { clock: true, weather: true, climate } : {}) });
      const sid = r.op && r.op.scene && r.op.scene.id; if (!sid) throw new Error('No scene');
      await V.op({ t: 'scene.update', id: sid, patch: { iso: d.map, grid } });
      try { localStorage.setItem('vtt-forge-view', 'iso'); } catch (err) { /* not kept */ }
      closeForge(); if (V.viewScene) V.viewScene(sid); V.toast('The scene is made');
    })().catch(e => V.toast('Couldn’t make the scene: ' + (e && e.message || e), true));
  }
  else if (d.type === 'iso-use' && d.map && state.scene) {
    const b = IsoCore.bounds(d.map), was = V.grid();
    // the forge's diamonds, a light grid over them (the art is busy), and the void black
    const g = Object.assign({}, was, { type: 'iso', size: 64, ox: b.ox, oy: b.oy, alpha: was.type === 'iso' ? was.alpha : 0.15 });
    if (!(g.feet > 0)) g.feet = 5;
    V.op({ t: 'scene.update', id: state.scene.id, patch: { iso: d.map, grid: g, plan: null, image: null, bg: '#000000' } })
      .then(() => { closeForge(); V.toast('The map is on the scene'); }).catch(() => {});
  }
});
V.openForge = openForge;
// a name for a new forge map, in the spirit of its land: "The Mossy Ford", "Ashen Barrow", "The Crooked Lantern"
function forgeName(biome) {
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const L = {
    grass: [['Mossy', 'Green', 'Quiet', 'Windy', 'Hollow', 'Bramble', 'Old', 'Lonely', 'Golden', 'Thistle'], ['Ford', 'Meadow', 'Crossing', 'Vale', 'Glade', 'Hill', 'Copse', 'Field', 'Bridge', 'Barrow']],
    snow: [['Frozen', 'White', 'Bitter', 'Frostbitten', 'Silent', 'Pale', 'Wolf', 'Iron'], ['Pass', 'Drift', 'Ridge', 'Hollow', 'Waste', 'Crossing', 'Tarn', 'Fell']],
    desert: [['Red', 'Sunken', 'Burning', 'Dry', 'Shifting', 'Bleached', 'Dust'], ['Dunes', 'Oasis', 'Waste', 'Mesa', 'Wells', 'Ruins', 'Road']],
    ruins: [['Forgotten', 'Sunken', 'Black', 'Drowned', 'Silent', 'Broken', 'Old King’s'], ['Vault', 'Halls', 'Catacombs', 'Undercroft', 'Deeps', 'Tombs', 'Warrens']],
    ruins_ice: [['Frozen', 'Rimed', 'Glacial', 'Silent', 'Pale'], ['Vault', 'Halls', 'Crypt', 'Deeps', 'Tombs']],
    cave: [['Dripping', 'Echoing', 'Glowworm', 'Bat', 'Deep', 'Crooked', 'Smugglers’'], ['Caves', 'Grotto', 'Hollow', 'Den', 'Tunnels', 'Lair']],
    keep: [['Grey', 'Broken', 'Raven', 'Iron', 'Old', 'Weeping', 'High'], ['Keep', 'Tower', 'Hold', 'Bastion', 'Citadel', 'Watch']],
    hall: [['Gilded', 'Long', 'Elder', 'Moot', 'Pillared', 'Ashen'], ['Hall', 'Chapter House', 'Mead Hall', 'Temple', 'Court']],
    house: [['Crooked', 'Drunken', 'Golden', 'Prancing', 'Sleeping', 'Rusty', 'Laughing'], ['Lantern', 'Goose', 'Stag', 'Kettle', 'Anchor', 'Boar', 'Fox']]
  };
  const [a, n] = L[biome] || L.grass;
  return (Math.random() < 0.6 ? 'The ' : '') + pick(a) + ' ' + pick(n);
}
V.forgeName = forgeName;
// an isometric map has no use for the room planner (its squares are the forge's): its tool goes while one's up
function planTool() {
  const b = document.querySelector('#tools [data-tool=plan]'); if (!b) return;
  const iso = !!(state.scene && state.scene.meta.grid && state.scene.meta.grid.type === 'iso');
  b.style.display = iso ? 'none' : '';
  if (iso && state.tool === 'plan' && V.setTool) V.setTool('select');
}
const isoScene = () => !!(state.scene && state.scene.meta.grid && state.scene.meta.grid.type === 'iso');
setTimeout(() => { const base = V.setTool; if (base) V.setTool = t => { if (t === 'plan' && isoScene()) return; base(t); }; }, 0);   // (nor its key, P)
on('scene', planTool); on('sceneMeta', planTool);
// how tall this scene's walls stand on the screen (lighting.js shows a wall's face as far as the floor before it is seen)
V.isoWallHeight = function () {
  const m = state.scene && state.scene.meta.iso; if (!m || !window.IsoCore) return 0;
  const d = (IsoCore.data().biomes || {})[m.biome]; if (!d) return 0;
  if (IsoCore.kindOf(m.biome) === 'out') { const v = Object.values(IsoCore.data().cliff || {}).find(Boolean), t = v && d.tiles[v]; return t ? t[5] - 10 : 0; }   // (outdoors: the cliffs)
  const t = d.tiles[d.thin ? d.thin.W[0] : 500];
  return t ? t[5] - 10 : 64;   // (its top above the cell's middle, less a little: the foot is a little below the middle)
};

// (no button of its own: it's the Isometric side of the map-making window, planner.js, from the new scene wizard or the plan tool)

// its look
document.head.append(h('style', null, `
.isoforge{position:fixed;inset:0;z-index:1000;background:rgba(0,0,0,.55);display:flex;padding:24px}
.isoforge iframe{flex:1;border:0;border-radius:10px;background:#111310;box-shadow:0 12px 48px rgba(0,0,0,.5)}
.genforge{height:min(78vh,900px);display:flex}.genforge iframe{flex:1;border:0;border-radius:8px;background:#111310}
@media(max-width:760px){.isoforge{padding:0}.isoforge iframe{border-radius:0}}
`));
})();
