/* Map Forge, top-down: the room planner's maps (table/shared/plan.js), built the forge's way. The same window as the
 * isometric forge (forge.html; the switch at the top goes between them): paint the ground, drag out rooms, put doors on
 * edges, furnish from the pictures on the left, select and move, generate. The map is drawn by the tabletop's own
 * painter (table/js/planart.js, through window.parent.V), so it looks here just as it will on the table. */
'use strict';
(function () {
const $ = s => document.querySelector(s);
const h = (tag, props, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c)); return e; };
const EMBED = new URLSearchParams(location.search).has('embed') && window.parent !== window;
const NEWSCENE = EMBED && new URLSearchParams(location.search).has('new');
if (EMBED) document.body.classList.add('embed');
let PV = null; try { PV = window.parent.V && window.parent.V.planCanvas ? window.parent.V : null; } catch (e) { PV = null; }
const cv = $('#cv'), ctx = cv.getContext('2d');
const C = 48;   // a square, in the world's units
const { ROCK, FLOOR } = Plan;
const MATI = Plan.MAT;

let work = null;        // the plan, unpacked
let undo = [], redo = [];
let pic = null;         // the map as drawn (a canvas)
let cam = { x: 0, y: 0, z: 1 }, showGrid = true;
let tool = { kind: 'paint', mat: FLOOR };
let brush = 1, doorKind = 'door', featRot = 0, sel = -1;
let gen = null;         // the last generated map's extras: { name, notes, containers }
let mapName = '';

// ───── undo
const snap = () => JSON.stringify(Plan.pack(work));
function push() { undo.push(snap()); if (undo.length > 60) undo.shift(); redo = []; btns(); }
function btns() { $('#undo').disabled = !undo.length; $('#redo').disabled = !redo.length; }
function restore(s) { work = Plan.unpack(JSON.parse(s)); sel = -1; syncLook(); render(); }
$('#undo').onclick = () => { if (!undo.length) return; redo.push(snap()); restore(undo.pop()); btns(); };
$('#redo').onclick = () => { if (!redo.length) return; undo.push(snap()); restore(redo.pop()); btns(); };

// ───── the picture: drawn by the tabletop's painter; quickly (smaller) while a stroke goes on, properly at its end
let want = 0, busy = false;
function render(fast) { want = Math.max(want, fast ? 1 : 2); if (!busy) { busy = true; requestAnimationFrame(paintNow); } }
function paintNow() {
  const fast = want === 1; want = 0;
  try {
    const big = Math.max(work.cols, work.rows);
    const out = PV && PV.planCanvas(Plan.pack(work), fast ? 1400 : Math.min(4096, big * 64), { c: fast ? 32 : 64, labels: true, fast });
    if (out) pic = out;
  } catch (e) { console.error(e); }
  busy = false; draw();
  if (want) { busy = true; requestAnimationFrame(paintNow); }
}

// ───── drawing
let hover = null, hoverF = null;
function draw() {
  const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#0c0b0a'; ctx.fillRect(0, 0, cv.width, cv.height);
  if (!work) return;
  const z = cam.z * dpr; ctx.setTransform(z, 0, 0, z, cv.width / 2 - cam.x * z, cv.height / 2 - cam.y * z);
  const W = work.cols * C, H = work.rows * C;
  if (pic) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(pic, 0, 0, W, H); }
  if (showGrid) {
    ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1 / cam.z; ctx.beginPath();
    for (let x = 1; x < work.cols; x++) { ctx.moveTo(x * C, 0); ctx.lineTo(x * C, H); }
    for (let y = 1; y < work.rows; y++) { ctx.moveTo(0, y * C); ctx.lineTo(W, y * C); }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(166,194,90,.45)'; ctx.lineWidth = 1.5 / cam.z; ctx.strokeRect(0, 0, W, H);
  overlay();
}
const sq = (x, y, w, hh, col, fill) => { ctx.save(); ctx.lineWidth = 2.5 / cam.z; ctx.strokeStyle = col; if (fill) { ctx.fillStyle = fill; ctx.fillRect(x * C, y * C, w * C, hh * C); } ctx.strokeRect(x * C, y * C, w * C, hh * C); ctx.restore(); };
const featSize = f => f.r % 2 ? [f.h, f.w] : [f.w, f.h];
function overlay() {
  if (lifted) drawLifted();
  if (sel >= 0 && work.feats[sel]) { const f = work.feats[sel], [fw, fh] = featSize(f); sq(f.x, f.y, fw, fh, 'rgba(240,195,106,1)', 'rgba(240,195,106,.12)'); }
  if (drag && drag.kind === 'room') {
    const [x0, y0, x1, y1] = box(drag.a, drag.b);
    sq(x0, y0, x1 - x0 + 1, y1 - y0 + 1, drag.erase ? 'rgba(255,122,106,1)' : 'rgba(205,232,138,1)', drag.erase ? 'rgba(255,122,106,.15)' : 'rgba(205,232,138,.15)');
    return;
  }
  if (!hover || !inside(hover[0], hover[1])) return;
  const [x, y] = hover, k = tool.kind;
  if (k === 'paint' || k === 'erase') { for (const [a, b] of brushCells(x, y)) sq(a, b, 1, 1, k === 'erase' ? 'rgba(255,122,106,.8)' : 'rgba(205,232,138,.8)'); return; }
  if (k === 'door') {
    const d = edgeAt(hoverF); if (!d) return;
    ctx.save(); ctx.lineWidth = 6 / cam.z; ctx.strokeStyle = 'rgba(240,195,106,.95)'; ctx.lineCap = 'round'; ctx.beginPath();
    if (d.s === 'n') { ctx.moveTo(d.x * C + 4, d.y * C); ctx.lineTo((d.x + 1) * C - 4, d.y * C); } else { ctx.moveTo(d.x * C, d.y * C + 4); ctx.lineTo(d.x * C, (d.y + 1) * C - 4); }
    ctx.stroke(); ctx.restore(); return;
  }
  if (k === 'furnish') {
    const def = featDef(tool.feat); if (!def) return;
    const f = { k: tool.feat, w: def[2], h: def[3], r: featRot }, [fw, fh] = featSize(f), [px, py] = placeAt(x, y, fw, fh);
    const img = thumbImg(tool.feat);
    if (img && img.complete && img.naturalWidth) {   // its picture, turned as it will be laid
      ctx.save(); ctx.globalAlpha = .75; ctx.translate((px + fw / 2) * C, (py + fh / 2) * C); ctx.rotate(featRot * Math.PI / 2);
      const S = Math.max(def[2], def[3]) * C; ctx.drawImage(img, -S / 2, -S / 2, S, S); ctx.restore();
    }
    sq(px, py, fw, fh, 'rgba(205,232,138,.9)'); return;
  }
  if (k === 'select' || k === 'pipette') { const i = featAt(x, y); if (i >= 0 && i !== sel) { const f = work.feats[i], [fw, fh] = featSize(f); sq(f.x, f.y, fw, fh, k === 'pipette' ? 'rgba(159,208,255,.9)' : 'rgba(240,195,106,.6)'); } else sq(x, y, 1, 1, 'rgba(255,255,255,.35)'); return; }
  sq(x, y, 1, 1, 'rgba(255,255,255,.35)');
}
let raf = 0; const redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw(); }); };

// ───── the plan's squares and pieces
const inside = (x, y) => work && x >= 0 && y >= 0 && x < work.cols && y < work.rows;
const box = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
const featDef = k => Plan.FEATS.find(f => f[0] === k);
function featAt(x, y) { for (let i = work.feats.length - 1; i >= 0; i--) { const f = work.feats[i], [fw, fh] = featSize(f); if (x >= f.x && y >= f.y && x < f.x + fw && y < f.y + fh) return i; } return -1; }
function brushCells(x, y) { const out = [], o = Math.floor((brush - 1) / 2); for (let dy = 0; dy < brush; dy++) for (let dx = 0; dx < brush; dx++) { const a = x + dx - o, b = y + dy - o; if (inside(a, b)) out.push([a, b]); } return out; }
const placeAt = (x, y, fw, fh) => [Math.max(0, Math.min(work.cols - fw, x - Math.floor((fw - 1) / 2))), Math.max(0, Math.min(work.rows - fh, y - Math.floor((fh - 1) / 2)))];
// the edge nearest a point given in squares: { x, y, s } (s: 'n' the top edge of square x, y; 'w' its left edge)
function edgeAt(p) {
  if (!p) return null;
  const x = Math.floor(p[0]), y = Math.floor(p[1]), u = p[0] - x, v = p[1] - y;
  const d = [[v, { x, y, s: 'n' }], [1 - v, { x, y: y + 1, s: 'n' }], [u, { x, y, s: 'w' }], [1 - u, { x: x + 1, y, s: 'w' }]].sort((a, b) => a[0] - b[0])[0][1];
  return d.x >= 0 && d.y >= 0 && d.x <= work.cols && d.y <= work.rows ? d : null;
}
function paintCells(x, y, v) { let any = false; for (const [a, b] of brushCells(x, y)) { const i = b * work.cols + a; if (work.grid[i] !== v) { work.grid[i] = v; any = true; } } return any; }
function eraseCells(x, y) {
  let any = false; const cells = brushCells(x, y), has = (a, b) => cells.some(([p, q]) => p === a && q === b);
  for (let i = work.feats.length - 1; i >= 0; i--) { const f = work.feats[i], [fw, fh] = featSize(f); let hit = false; for (let b = f.y; b < f.y + fh && !hit; b++) for (let a = f.x; a < f.x + fw && !hit; a++) hit = has(a, b); if (hit) { work.feats.splice(i, 1); any = true; if (sel === i) sel = -1; else if (sel > i) sel--; } }
  const n0 = work.doors.length; work.doors = work.doors.filter(d => !(has(d.x, d.y) || (d.s === 'n' && has(d.x, d.y - 1)) || (d.s === 'w' && has(d.x - 1, d.y)))); if (work.doors.length !== n0) any = true;
  return any;
}
// the floor joined to (x, y) and like it, all to v (stopping at doors and inner walls)
function bucket(x, y, v) {
  const from = work.grid[y * work.cols + x]; if (from === v) return false;
  const shut = new Set(work.doors.filter(d => d.k !== 'arch').map(d => d.x + ',' + d.y + d.s)), st = [[x, y]], seen = new Set([y * work.cols + x]);
  while (st.length) {
    const [cx, cy] = st.pop(); work.grid[cy * work.cols + cx] = v;
    for (const [dx, dy, key] of [[1, 0, (cx + 1) + ',' + cy + 'w'], [-1, 0, cx + ',' + cy + 'w'], [0, 1, cx + ',' + (cy + 1) + 'n'], [0, -1, cx + ',' + cy + 'n']]) {
      const nx = cx + dx, ny = cy + dy, k = ny * work.cols + nx;
      if (!inside(nx, ny) || seen.has(k) || work.grid[k] !== from || shut.has(key)) continue;
      seen.add(k); st.push([nx, ny]);
    }
  }
  return true;
}

// ───── the left: ground, tools, pieces
const SWATCH = { water: 'linear-gradient(135deg,#2c6670,#1d4a52)', lava: 'linear-gradient(135deg,#ff8a2a,#7a1c06)', chasm: 'radial-gradient(#000 40%,#3a3632)', rock: 'repeating-linear-gradient(45deg,#1b1a18 0 6px,#26241f 6px 12px)' };
const MAT_TEX = { flagstone: 'flagstone', cobble: 'cobble', planks: 'planks', oldplanks: 'oldplanks', dirt: 'trail', grass: 'meadow', cave: 'rock', gravel: 'gravel', marble: 'marble', tiles: 'tiles', sand: 'sand', snow: 'snow', carpet: 'cloth', mossy: 'mossycobble', earth: 'forest' };
const swatchOf = key => { const k = key === 'floor' ? work.style.floorMat : key, t = MAT_TEX[k]; return h('i', { class: 'tsw', style: SWATCH[k] ? `background:${SWATCH[k]}` : t ? `background-image:url(/table/data/plantex/${t}.jpg)` : 'background:#888' }); };
const TOOLS = [['room', 'Room'], ['fill', 'Bucket'], ['door', 'Door'], ['erase', 'Erase'], ['select', 'Select'], ['pipette', 'Pipette'], ['pan', 'Pan']];
const DOOR_KINDS = [['door', 'Door'], ['locked', 'Locked'], ['secret', 'Secret'], ['arch', 'Archway'], ['bars', 'Portcullis'], ['window', 'Window'], ['wall', 'Inner wall']];
const NOTES = {
  paint: 'Paint the ground square by square (Shift: rock). Caves, earth, grass, sand and water get rounded edges; built floors keep square corners. Walls rise round the floor by themselves.',
  room: 'Drag out a room in the ground picked above (Shift: knock one out).',
  fill: 'Click a floor to change all of it that joins up (a whole room) to the ground picked above.',
  door: 'Click an edge between two squares for a door; click it again to take it away. Pick the sort below.',
  erase: 'Drag over pieces and doors to take them away (the ground stays: paint Rock to take floor away).',
  select: 'Click a piece to pick it up: drag to move it, R turns it, D copies it, Delete removes it.',
  pipette: 'Click the map to pick up what\'s there: a piece, or the ground.',
  pan: 'Drag to move the view.',
  furnish: 'Click to place it; R turns it. Pieces that light (torches, fires, lanterns) light the scene on the table.'
};
function select(t) { tool = t; if (t.kind !== 'select') sel = -1; buildPalette(); redraw(); }
function buildPalette() {
  const tw = $('#terrain'); tw.replaceChildren();
  const mats = Plan.MATS.map((m, i) => [m, i]).filter(([m]) => m[3] !== 'solid').concat([[Plan.MATS[ROCK], ROCK]]);
  for (const [m, i] of mats) {
    const b = h('button', { class: 'sw' + (tool.kind === 'paint' && tool.mat === i || ((tool.kind === 'room' || tool.kind === 'fill') && tool.mat === i) ? ' on' : ''), title: i === FLOOR ? 'The map\'s own floor (set below, under This map)' : m[1] },
      swatchOf(m[0]), h('span', null, i === FLOOR ? 'Floor' : i === ROCK ? 'Rock' : m[1]));
    b.onclick = () => select({ kind: ['room', 'fill'].includes(tool.kind) ? tool.kind : 'paint', mat: i });
    tw.append(b);
  }
  window.forgeToolbar([['paint', 'Paint']].concat(TOOLS), tool.kind, k => select(k === 'paint' || k === 'room' || k === 'fill' ? { kind: k, mat: tool.mat != null ? tool.mat : FLOOR } : { kind: k }));
  const dk = $('#doorkinds'); dk.hidden = tool.kind !== 'door';
  dk.replaceChildren(...DOOR_KINDS.map(([k, l]) => { const b = h('button', { class: 'btn' + (doorKind === k ? ' on' : '') }, l); b.onclick = () => { doorKind = k; buildPalette(); }; return b; }));
  $('#turn').hidden = !(tool.kind === 'furnish' || (tool.kind === 'select' && sel >= 0));
  $('#toolnote').textContent = NOTES[tool.kind] || '';
  cv.classList.toggle('pan', tool.kind === 'pan');
  buildCats();
}
// the pieces, by group; their pictures made by the tabletop's painter (in the map's look), as each group is opened
const thumbs = new Map();
function thumbImg(k) {
  const key = k + '|' + work.style.render; if (thumbs.has(key)) return thumbs.get(key);
  const img = new Image(); try { img.src = PV ? PV.planFeatThumb(k, work.style.render) : ''; } catch (e) { /* none */ }
  thumbs.set(key, img); return img;
}
const openCats = new Set(['Furniture']);
function buildCats() {
  const cats = $('#cats'), q = $('#search').value.trim().toLowerCase(); cats.replaceChildren();
  const groups = {}; for (const f of Plan.FEATS) (groups[f[4]] = groups[f[4]] || []).push(f);
  for (const [name, list] of Object.entries(groups)) {
    const items = list.filter(f => !q || (f[1] + ' ' + name).toLowerCase().includes(q)); if (!items.length) continue;
    const det = h('details', { class: 'cat' }); det.open = openCats.has(name) || !!q;
    const pal = h('div', { class: 'pal' });
    const fill = () => { if (pal.childElementCount) return; for (const f of items) { const b = h('button', { title: `${f[1]} (${f[2]}×${f[3]})`, class: tool.kind === 'furnish' && tool.feat === f[0] ? 'on' : null }); b.append(thumbImg(f[0]).cloneNode()); b.onclick = () => select({ kind: 'furnish', feat: f[0] }); pal.append(b); } };
    det.ontoggle = () => { if (det.open) { openCats.add(name); fill(); } else openCats.delete(name); };
    det.append(h('summary', null, name + ' · ' + items.length), pal); cats.append(det);
    if (det.open) fill();
  }
}
$('#search').oninput = () => buildCats();
$('#bsize').oninput = e => { brush = +e.target.value; $('#bsizev').textContent = brush; redraw(); };
function turn() {
  if (tool.kind === 'select' && sel >= 0 && work.feats[sel]) { push(); const f = work.feats[sel]; f.r = (f.r + 1) % 4; const [fw, fh] = featSize(f); f.x = Math.min(f.x, work.cols - fw); f.y = Math.min(f.y, work.rows - fh); render(); return; }
  if (tool.kind === 'furnish') { featRot = (featRot + 1) % 4; toast('Facing ' + ['north', 'east', 'south', 'west'][featRot]); redraw(); }
}
$('#turn').onclick = turn;

// ───── a bigger (or smaller) map, at its edges
function growBy(l, t, r, b) {
  if (!work || !(l || t || r || b)) return false;
  const was = [work.cols, work.rows];
  work = Plan.resize(work, l, t, r, b);
  if (work.cols === was[0] && work.rows === was[1] && !l && !t) return false;
  const dl = work.cols - was[0] - r, dt = work.rows - was[1] - b;   // (what was actually added on the left and top)
  cam.x += dl * C; cam.y += dt * C; sel = -1;
  if (drag && drag.a) { drag.a = [drag.a[0] + dl, drag.a[1] + dt]; drag.b = [drag.b[0] + dl, drag.b[1] + dt]; }
  $('#cols').value = work.cols; $('#rows').value = work.rows;
  return [dl, dt];
}
// painting past the edge (not too far): the map grows to take it; the square painted, in the grown map's terms
function growTo(x, y) {
  if (inside(x, y)) return [x, y];
  const reach = 24; if (x < -reach || y < -reach || x >= work.cols + reach || y >= work.rows + reach) return null;
  const d = growBy(x < 0 ? -x : 0, y < 0 ? -y : 0, x >= work.cols ? x - work.cols + 1 : 0, y >= work.rows ? y - work.rows + 1 : 0);
  return d ? [x + d[0], y + d[1]] : null;
}
window.forgeGrowControl && window.forgeGrowControl((l, t, r, b) => { push(); if (growBy(l, t, r, b)) { buildPalette(); render(); status(); } else { undo.pop(); btns(); } }, () => work ? `${work.cols} × ${work.rows}` : '');
// a piece picked up and moved: the map drawn once without it, the piece drawn over it where it's going
let lifted = null;   // { i, pic }
const ghosts = new Map();
function lift(i) {
  const f = work.feats[i]; if (!f || !PV) return;
  try { const big = Math.max(work.cols, work.rows), without = Object.assign({}, work, { feats: work.feats.filter((x, j) => j !== i) }); const out = PV.planCanvas(Plan.pack(without), Math.min(4096, big * 64), { c: 64, labels: true }); if (out) pic = out; } catch (e) { /* drawn as it was */ }
  let g = ghosts.get(f.k + '|' + work.style.render);
  if (!g && work.style.render === 'painted' && PV.planFeatCanvas) { g = PV.planFeatCanvas(f.k, 64); if (g) ghosts.set(f.k + '|painted', g); }
  lifted = { i, g };
}
function drawLifted() {
  const f = lifted && work.feats[lifted.i]; if (!f) return;
  const [fw, fh] = featSize(f);
  ctx.save(); ctx.translate((f.x + fw / 2) * C, (f.y + fh / 2) * C); ctx.rotate((f.r || 0) * Math.PI / 2);
  if (lifted.g) { const k = C / 64; ctx.drawImage(lifted.g.canvas, -lifted.g.cx * k, -lifted.g.cy * k, lifted.g.canvas.width * k, lifted.g.canvas.height * k); }
  else { const img = thumbImg(f.k), def = featDef(f.k); if (img && img.complete && def) { const S = Math.max(def[2], def[3]) * C; ctx.globalAlpha = .9; ctx.drawImage(img, -S / 2, -S / 2, S, S); } }
  ctx.restore();
}

// ───── the pointer
const toWorld = (cx, cy) => { const r = cv.getBoundingClientRect(); return [(cx - r.left - r.width / 2) / cam.z + cam.x, (cy - r.top - r.height / 2) / cam.z + cam.y]; };
const toCellF = (cx, cy) => { const [x, y] = toWorld(cx, cy); return [x / C, y / C]; };
const toCell = (cx, cy) => toCellF(cx, cy).map(Math.floor);
let mode = null, drag = null, last = null, spaceDown = false, changedStroke = false;
const pts = new Map(); let pinch = null;
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('pointerdown', e => {
  if (!work) return;
  cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: cam.z }; mode = 'pinch'; return; }
  if (e.button === 2 || e.button === 1 || spaceDown || tool.kind === 'pan') { mode = 'pan'; last = [e.clientX, e.clientY]; cv.classList.add('panning'); return; }
  let [x, y] = toCell(e.clientX, e.clientY); hoverF = toCellF(e.clientX, e.clientY); changedStroke = false;
  const k = tool.kind;
  if (k === 'paint') { push(); mode = 'paint'; drag = { kind: 'paint', v: e.shiftKey ? ROCK : tool.mat }; if (!e.shiftKey && !inside(x, y)) { const g = growTo(x, y); if (g) { [x, y] = g; changedStroke = true; } } if (inside(x, y) && paintCells(x, y, drag.v)) { changedStroke = true; render(true); } else if (changedStroke) render(true); return; }
  if (k === 'erase') { push(); mode = 'paint'; drag = { kind: 'erase' }; if (inside(x, y) && eraseCells(x, y)) { changedStroke = true; render(true); } return; }
  if (k === 'room') { mode = 'paint'; drag = { kind: 'room', a: [x, y], b: [x, y], erase: e.shiftKey }; redraw(); return; }
  if (k === 'fill') { if (!inside(x, y)) return; push(); if (bucket(x, y, e.shiftKey ? ROCK : tool.mat)) render(); else undo.pop(), btns(); return; }
  if (k === 'door') {
    const d = edgeAt(hoverF); if (!d) return; push();
    const i = work.doors.findIndex(q => q.x === d.x && q.y === d.y && q.s === d.s);
    if (i >= 0 && work.doors[i].k === doorKind) work.doors.splice(i, 1); else if (i >= 0) work.doors[i].k = doorKind; else work.doors.push(Object.assign(d, { k: doorKind }));
    render(); return;
  }
  if (k === 'furnish') {
    if (!inside(x, y)) return;
    const def = featDef(tool.feat); if (!def) return;
    const f = { k: tool.feat, w: def[2], h: def[3], r: featRot }, [fw, fh] = featSize(f), [px, py] = placeAt(x, y, fw, fh);
    push(); work.feats.push(Object.assign(f, { x: px, y: py })); render(); return;
  }
  if (k === 'select') {
    const i = inside(x, y) ? featAt(x, y) : -1; sel = i; buildPalette();
    if (i >= 0) { const f = work.feats[i]; push(); mode = 'move'; drag = { kind: 'move', dx: x - f.x, dy: y - f.y, moved: false }; }
    redraw(); return;
  }
  if (k === 'pipette') {
    if (!inside(x, y)) return;
    const i = featAt(x, y);
    if (i >= 0) { featRot = work.feats[i].r || 0; select({ kind: 'furnish', feat: work.feats[i].k }); toast('Picked up: ' + featDef(work.feats[i].k)[1]); }
    else { const v = work.grid[y * work.cols + x]; select({ kind: 'paint', mat: v }); toast('Picked up: ' + Plan.MATS[v][1]); }
  }
});
cv.addEventListener('pointermove', e => {
  if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (mode === 'pinch' && pts.size === 2) { const [a, b] = [...pts.values()]; cam.z = Math.max(.15, Math.min(4, pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.d)); redraw(); return; }
  if (mode === 'pan') { cam.x -= (e.clientX - last[0]) / cam.z; cam.y -= (e.clientY - last[1]) / cam.z; last = [e.clientX, e.clientY]; redraw(); return; }
  if (!work) return;
  let c = toCell(e.clientX, e.clientY); const moved = !hover || c[0] !== hover[0] || c[1] !== hover[1]; hover = c; hoverF = toCellF(e.clientX, e.clientY);
  if (mode === 'paint' && drag && moved && drag.kind === 'paint' && drag.v !== ROCK && !inside(c[0], c[1])) { const g = growTo(c[0], c[1]); if (g) { c = g; hover = c; changedStroke = true; } }
  if (mode === 'paint' && drag && moved && drag.kind === 'room' && !inside(c[0], c[1])) drag.b = c;
  if (mode === 'paint' && drag && moved && inside(c[0], c[1])) {
    if (drag.kind === 'paint' && paintCells(c[0], c[1], drag.v)) { changedStroke = true; render(true); }
    else if (drag.kind === 'erase' && eraseCells(c[0], c[1])) { changedStroke = true; render(true); }
    else if (drag.kind === 'room') drag.b = c;
  }
  if (mode === 'move' && drag && sel >= 0 && moved) {
    const f = work.feats[sel], [fw, fh] = featSize(f), nx = Math.max(0, Math.min(work.cols - fw, c[0] - drag.dx)), ny = Math.max(0, Math.min(work.rows - fh, c[1] - drag.dy));
    if (nx !== f.x || ny !== f.y) { if (!drag.moved) lift(sel); f.x = nx; f.y = ny; drag.moved = true; redraw(); }
  }
  status(); redraw();
});
function end(e) {
  pts.delete(e.pointerId);
  if (mode === 'paint' && drag) {
    if (drag.kind === 'room') {
      push();
      if (!drag.erase) { const [a0, b0, a1, b1] = box(drag.a, drag.b); growTo(a0, b0); const [c0, d0, c1, d1] = box(drag.a, drag.b); growTo(c1, d1); }   // (a room drawn past the edge: the map grows to hold it)
      const [x0, y0, x1, y1] = box(drag.a, drag.b);
      for (let y = Math.max(0, y0); y <= Math.min(work.rows - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(work.cols - 1, x1); x++) work.grid[y * work.cols + x] = drag.erase ? ROCK : tool.mat;
      render();
    } else if (changedStroke) render(); else { undo.pop(); btns(); }
  }
  if (mode === 'move' && drag) { lifted = null; if (drag.moved) render(); else { undo.pop(); btns(); } }
  drag = null;
  if (pts.size === 0) { mode = null; cv.classList.remove('panning'); }
  redraw();
}
cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
cv.addEventListener('pointerleave', () => { hover = null; redraw(); });
cv.addEventListener('wheel', e => { e.preventDefault(); const before = toWorld(e.clientX, e.clientY); cam.z = Math.max(.15, Math.min(4, cam.z * Math.exp(-e.deltaY * .0015))); const after = toWorld(e.clientX, e.clientY); cam.x += before[0] - after[0]; cam.y += before[1] - after[1]; redraw(); }, { passive: false });
const zoomBy = f => { cam.z = Math.max(.15, Math.min(4, cam.z * f)); redraw(); };
$('#zin').onclick = () => zoomBy(1.25); $('#zout').onclick = () => zoomBy(.8);
function fit() { if (!work) return; const r = cv.getBoundingClientRect(), W = work.cols * C, H = work.rows * C; cam.x = W / 2; cam.y = H / 2; cam.z = Math.max(.15, Math.min(2, Math.min(r.width / W, r.height / H) * .94)); redraw(); }
$('#fit').onclick = fit;
$('#grid').onclick = e => { showGrid = !showGrid; e.currentTarget.classList.toggle('on', showGrid); redraw(); };
addEventListener('keydown', e => {
  if (e.target.matches('input,select')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); (e.shiftKey ? $('#redo') : $('#undo')).click(); }
  else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); $('#redo').click(); }
  else if (e.key === '[' || e.key === ']') { brush = Math.max(1, Math.min(7, brush + (e.key === ']' ? 1 : -1))); $('#bsize').value = brush; $('#bsizev').textContent = brush; redraw(); }
  else if (e.code === 'Space') { spaceDown = true; cv.classList.add('pan'); e.preventDefault(); }
  else if (window.forgeToolKey && window.forgeToolKey(e)) { /* a tool picked by its key */ }
  else if ((k === 'r' || k === 'f') && !e.ctrlKey && !e.metaKey && !e.altKey) turn();
  else if (k === 'd' && !e.ctrlKey && !e.metaKey && tool.kind === 'select' && sel >= 0) { push(); const f = work.feats[sel], c = Object.assign({}, f, { x: Math.min(work.cols - featSize(f)[0], f.x + 1) }); work.feats.push(c); sel = work.feats.length - 1; render(); }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && tool.kind === 'select' && sel >= 0) { e.preventDefault(); push(); work.feats.splice(sel, 1); sel = -1; buildPalette(); render(); }
  else if (e.key === 'Escape' && sel >= 0) { sel = -1; buildPalette(); redraw(); }
  else if (e.key === 'Escape' && EMBED) $('#close').click();
});
addEventListener('keyup', e => { if (e.code === 'Space') { spaceDown = false; cv.classList.toggle('pan', tool.kind === 'pan'); } });
addEventListener('resize', redraw);
function status() {
  if (!work) return;
  let s = `${work.cols}×${work.rows} squares · ${work.style.render === 'ink' ? 'Ink' : 'Painted'}`;
  if (hover && inside(hover[0], hover[1])) { const v = work.grid[hover[1] * work.cols + hover[0]], i = featAt(hover[0], hover[1]); s += ` · square ${hover[0]}, ${hover[1]} · ${v === FLOOR ? 'floor' : Plan.MATS[v][1].toLowerCase()}${i >= 0 ? ' · ' + featDef(work.feats[i].k)[1] : ''}`; }
  $('#status').textContent = s;
}
let toastT = 0; function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); }

// ───── the map's look (top bar) and its settings (Build › This map)
const SEASONS = [['summer', 'Summer'], ['spring', 'Spring'], ['autumn', 'Autumn'], ['winter', 'Winter (bare trees, frost)'], ['snow', 'Winter (snow)']];
function clockSeason() { try { const cal = window.parent.V.state && window.parent.V.state.calendar; return cal && cal.cal ? PV.planSeason({ season: 'clock' }) : null; } catch (e) { return null; } }
function syncLook() {
  if (!work) return;
  const st = work.style;
  document.querySelectorAll('#looks button').forEach(b => b.classList.toggle('on', b.dataset.look === (st.render || 'painted')));
  const cs = clockSeason(), ss = $('#season');
  ss.replaceChildren(...(cs ? [new Option(`Follow the clock (now ${(SEASONS.find(s => s[0] === cs) || [, cs])[1].toLowerCase()})`, 'clock')] : []), ...SEASONS.map(([v, l]) => new Option(l, v)));
  ss.value = st.season && [...ss.options].some(o => o.value === st.season) ? st.season : 'summer'; ss.disabled = st.render === 'ink';
  $('#cols').value = work.cols; $('#rows').value = work.rows;
  $('#floormat').replaceChildren(...Plan.FLOOR_MATS.map(m => new Option((Plan.MATS.find(q => q[0] === m) || [, m])[1], m))); $('#floormat').value = st.floorMat || 'flagstone';
  $('#wallmat').value = st.wallMat || 'stone'; $('#outside').value = st.outside || 'rock'; $('#labels').value = st.labels || 'gm'; $('#pgrid').checked = st.grid !== false;
  buildPalette(); status();
}
const restyle = (fn, quiet) => { push(); fn(work.style); syncLook(); render(); };
document.querySelectorAll('#looks button').forEach(b => b.onclick = () => { if ((work.style.render || 'painted') !== b.dataset.look) restyle(st => { st.render = b.dataset.look; }); });
$('#season').onchange = e => restyle(st => { st.season = e.target.value === 'summer' ? null : e.target.value; });
$('#floormat').onchange = e => restyle(st => { st.floorMat = e.target.value; });
$('#wallmat').onchange = e => restyle(st => { st.wallMat = e.target.value; });
$('#outside').onchange = e => restyle(st => { st.outside = e.target.value; });
$('#labels').onchange = e => restyle(st => { st.labels = e.target.value; });
$('#pgrid').onchange = e => restyle(st => { st.grid = e.target.checked; });
function resize() {
  const nc = Math.max(4, Math.min(200, +$('#cols').value || work.cols)), nr = Math.max(4, Math.min(200, +$('#rows').value || work.rows));
  if (nc === work.cols && nr === work.rows) return;
  push(); const g2 = new Uint8Array(nc * nr);   // (grows or shrinks from the bottom right)
  for (let y = 0; y < Math.min(nr, work.rows); y++) for (let x = 0; x < Math.min(nc, work.cols); x++) g2[y * nc + x] = work.grid[y * work.cols + x];
  work.grid = g2; work.cols = nc; work.rows = nr;
  work.feats = work.feats.filter(f => { const [fw, fh] = featSize(f); return f.x + fw <= nc && f.y + fh <= nr; });
  work.doors = work.doors.filter(d => d.x <= nc && d.y <= nr);
  syncLook(); render(); fit();
}
$('#cols').onchange = resize; $('#rows').onchange = resize;
// rooms numbered: each stretch of floor between doors that's bigger than a corridor (a room keeps its name and notes)
$('#number').onclick = () => {
  const { list } = Plan.regions(work), cols = work.cols;
  const corridor = cells => { const set = new Set(cells); return cells.every(i => !((set.has(i + 1) && (i % cols) + 1 < cols) && set.has(i + cols) && set.has(i + cols + 1))); };
  const rooms = list.filter(cells => cells.length >= 6 && !corridor(cells)).sort((a, b) => (Math.min(...a.map(i => (i / cols) | 0)) - Math.min(...b.map(i => (i / cols) | 0))) || (Math.min(...a.map(i => i % cols)) - Math.min(...b.map(i => i % cols))));
  const covered = new Set(); for (const f of work.feats) { const [fw, fh] = featSize(f); for (let y = f.y; y < f.y + fh; y++) for (let x = f.x; x < f.x + fw; x++) covered.add(y * cols + x); }
  push();
  work.labels = rooms.map((cells, n) => {
    const xs = cells.map(i => i % cols), ys = cells.map(i => (i / cols) | 0), mx = xs.reduce((s, v) => s + v, 0) / xs.length, my = ys.reduce((s, v) => s + v, 0) / ys.length;
    const best = cells.slice().sort((a, b) => (covered.has(a) - covered.has(b)) || (Math.hypot(a % cols - mx, ((a / cols) | 0) - my) - Math.hypot(b % cols - mx, ((b / cols) | 0) - my)))[0];
    const was = (work.labels || []).find(l => cells.includes(Math.floor(l.y) * cols + Math.floor(l.x)));
    return Object.assign({ n: String(n + 1), x: best % cols + 0.5, y: ((best / cols) | 0) + 0.5 }, was && was.t ? { t: was.t } : null, was && was.note ? { note: was.note } : null);
  });
  render(); toast(`${work.labels.length} rooms numbered`);
};

// ───── generate
const KINDS = [['rooms', 'Dungeon', 'sarcophagus'], ['caves', 'Caves', 'stalagmite'], ['mixed', 'Halls & caves', 'column'], ['building', 'Building', 'counter'], ['outdoor', 'Outdoors', 'tree']];
const THEME_NAMES = { road: 'A road', crossroads: 'Crossroads', clearing: 'A clearing', camp: 'A camp', alley: 'An alley', market: 'A market', bridge: 'A bridge', graveyard: 'A churchyard' };
const THEME_ICON = { tomb: 'sarcophagus', temple: 'altar', stronghold: 'weaponrack', lair: 'bones', mine: 'cart', sewer: 'trapdoor', wizard: 'cauldron', prison: 'cage',
  tavern: 'counter', house: 'bed', shop: 'crate', manor: 'fireplace', chapel: 'altar', smithy: 'anvil', guardhouse: 'weaponrack',
  road: 'cart', crossroads: 'signpost', clearing: 'tree', camp: 'tent', alley: 'barrel', market: 'haybale', bridge: 'log', graveyard: 'coffin' };
let gkind = 'rooms', gtheme = 'tomb';
const themesOf = k => k === 'building' ? Plan.BUILDINGS : k === 'outdoor' ? Plan.OUTDOORS : Plan.THEMES;
const iconBtn = (feat, label, on_, fn) => { const b = h('button', { class: 'sw' + (on_ ? ' on' : '') }); const im = thumbImg(feat).cloneNode(); im.style.cssText = 'width:44px;height:34px;object-fit:contain'; b.append(im, h('span', null, label)); b.onclick = fn; return b; };
function buildGen() {
  if (!themesOf(gkind).includes(gtheme)) gtheme = themesOf(gkind)[0];
  $('#gkinds').replaceChildren(...KINDS.map(([k, l, ic]) => iconBtn(ic, l, k === gkind, () => { if (k === gkind) return; gkind = k; const above = k === 'building' || k === 'outdoor'; $('#gdark').checked = !above; $('#gweather').checked = k === 'outdoor'; buildGen(); })));
  $('#themes').replaceChildren(...themesOf(gkind).map(t => iconBtn(THEME_ICON[t] || 'crate', THEME_NAMES[t] || t[0].toUpperCase() + t.slice(1), t === gtheme, () => { gtheme = t; buildGen(); })));
  const above = gkind === 'building' || gkind === 'outdoor';
  $('#gthemeh').textContent = above ? 'What it is' : 'What it was';
  document.querySelectorAll('.k-dun').forEach(e => e.hidden = above);
  document.querySelectorAll('.k-above').forEach(e => e.hidden = !above);
  document.querySelectorAll('.k-bld').forEach(e => e.hidden = gkind !== 'building');
  $('#gdarkl').textContent = above ? 'Night: sight on, lit by its fires and lanterns' : 'Dark: sight on, lit by its torches and fires';
}
const WORDS = ['hollow', 'ford', 'thorn', 'mill', 'raven', 'ash', 'brook', 'hearth', 'stone', 'willow', 'moss', 'barrow', 'elder', 'fen', 'wold', 'grey', 'lantern', 'crow'];
const newSeed = () => WORDS[Math.floor(Math.random() * WORDS.length)] + '-' + WORDS[Math.floor(Math.random() * WORDS.length)] + '-' + Math.floor(Math.random() * 100);
$('#dice').onclick = () => { $('#gseed').value = newSeed(); };
function generate(quiet) {
  if (!$('#gseed').value.trim()) $('#gseed').value = newSeed();
  const above = gkind === 'building' || gkind === 'outdoor';
  const season = work && work.style.season ? work.style.season : clockSeason() ? 'clock' : 'summer';
  const r = Plan.generate({ kind: gkind, theme: gtheme, size: $('#gsize').value, density: +$('#gdens').value / 100, loops: +$('#gloops').value / 100, water: +$('#gwater').value / 100,
    dark: $('#gdark').checked, seed: $('#gseed').value.trim(), style: work ? work.style.render : 'painted', season: above ? season : null, containers: $('#gloot').checked, weather: above && $('#gweather').checked,
    wide: $('#gwide') ? $('#gwide').value : 'mixed', outside: gkind === 'building' ? $('#gyard').checked : undefined });
  if (work) push();
  work = Plan.unpack(r.plan); sel = -1; mapName = r.name;
  gen = { name: r.name, notes: Plan.notes(r), containers: $('#gloot').checked ? r.containers || [] : [], dark: $('#gdark').checked, weather: above && $('#gweather').checked };
  const nl = Plan.lights(r.plan).length, nc = gen.containers.length;
  $('#genfo').textContent = `${r.name} · ${r.rooms.length} ${r.outdoor ? 'places of note' : 'rooms'} · ${r.plan.cols}×${r.plan.rows} squares · ${nl} light${nl === 1 ? '' : 's'}${nc ? ` · ${nc} container${nc === 1 ? '' : 's'}` : ''}`;
  syncLook(); render(); fit();
  if (!quiet) toast('Generated: ' + r.name);
}
$('#gen').onclick = () => generate();
document.querySelectorAll('.tabs .btn').forEach(b => b.onclick = () => { document.querySelectorAll('.tabs .btn').forEach(x => x.classList.toggle('on', x === b)); $('#tab-paint').hidden = b.dataset.tab !== 'paint'; $('#tab-gen').hidden = b.dataset.tab !== 'gen'; });

// ───── new / open / save / export / use
function blank(cols, rows) {
  const p = Plan.unpack(Plan.normalize({ cols, rows, cells: (cols * rows) + '.', seed: Math.random().toString(36).slice(2, 8), style: Object.assign({}, Plan.STYLE, work ? { render: work.style.render, season: work.style.season } : {}) }));
  const rw = Math.max(4, cols >> 2), rh = Math.max(3, rows >> 2), cx = cols >> 1, cy = rows >> 1;   // a room in the middle to start from
  for (let y = cy - rh; y < cy + rh; y++) for (let x = cx - rw; x < cx + rw; x++) p.grid[y * cols + x] = FLOOR;
  return p;
}
$('#newmap').onclick = () => { push(); const n = { small: [24, 18], medium: [32, 24], large: [44, 32] }[$('#gsize').value] || [32, 24]; work = blank(n[0], n[1]); sel = -1; gen = null; mapName = ''; $('#genfo').textContent = ''; select({ kind: 'room', mat: FLOOR }); syncLook(); render(); fit(); };
const packText = () => JSON.stringify({ format: 'map-forge-plan', name: mapName || undefined, plan: Plan.pack(work) });
$('#save').onclick = () => { const a = h('a', { href: URL.createObjectURL(new Blob([packText()], { type: 'application/json' })), download: (mapName || 'map').replace(/[^\w -]+/g, '') + '.json' }); document.body.append(a); a.click(); a.remove(); };
$('#open').onclick = () => $('#file').click();
$('#file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  try { const p = JSON.parse(await f.text()); const plan = p.format === 'map-forge-plan' ? p.plan : p.cols && p.cells ? p : null; if (!plan) throw new Error('Not a top-down map'); push(); work = Plan.unpack(Plan.normalize(plan)); mapName = p.name || ''; gen = null; syncLook(); render(); fit(); toast('Opened ' + f.name); }
  catch (err) { toast('Couldn\'t open that: ' + err.message); }
};
$('#png').onclick = () => {
  const out = PV && PV.planCanvas(Plan.pack(work), 6000, { c: 140, players: true }); if (!out) return;
  out.toBlob(b => { const a = h('a', { href: URL.createObjectURL(b), download: (mapName || 'map').replace(/[^\w -]+/g, '') + '.png' }); document.body.append(a); a.click(); a.remove(); });
};
if (NEWSCENE) { $('#use').textContent = 'Create scene'; $('#close').textContent = '← Back'; }
$('#use').onclick = () => window.parent.postMessage({ type: 'plan-use', plan: Plan.pack(work), name: mapName, notes: gen ? gen.notes : '', containers: gen ? gen.containers : [], dark: gen ? gen.dark : false, weather: gen ? gen.weather : false }, location.origin);
$('#close').onclick = () => window.parent.postMessage({ type: 'iso-close' }, location.origin);
// the other way of drawing it: the isometric forge (a different sort of map, so a new one)
function ask(text, yes) { $('#askText').textContent = text; $('#ask').hidden = false; $('#askYes').onclick = () => { $('#ask').hidden = true; yes(); }; $('#askYes').focus(); }
$('#askNo').onclick = () => { $('#ask').hidden = true; };
document.querySelectorAll('#views button').forEach(b => b.onclick = () => {
  if (b.dataset.view === 'top') return;
  const go = () => { window.parent.postMessage({ type: 'forge-view', view: 'iso' }, location.origin); location.replace('forge.html' + location.search); };
  if (undo.length) ask('An isometric map is made differently, so it\'s a new map: this one isn\'t kept (Use it on the scene first to keep it).', go); else go();
});

// ───── credits (the painter's textures and tree tops)
$('#credits').replaceChildren(...[['Floor, wall and ground textures', 'ambientCG', 'CC0', 'https://ambientcg.com'], ['Ground textures', 'Poly Haven', 'CC0', 'https://polyhaven.com'],
  ['Stylized Textures of Shrubs and Tree Tops', 'FabinhoSC', 'CC0', 'https://opengameart.org/content/stylized-textures-of-shrubs-and-tree-tops']]
  .map(([t, a, l, u]) => h('div', null, h('a', { href: u, target: '_blank', rel: 'noopener' }, t), ` by ${a} · ${l}`)));

// ───── start
async function start(plan, name) {
  if (!PV) { $('#status').textContent = 'The top-down maker works inside the tabletop: open it from a scene (Make a map).'; return; }
  // (the textures: waited for a while; if they're slow, drawn in ink until they come, then again)
  const tex = Promise.resolve(PV.planTexturesReady()).catch(() => {}); let came = false; tex.then(() => { came = true; });
  await Promise.race([tex, new Promise(r => setTimeout(r, 6000))]);
  if (!came) tex.then(() => { thumbs.clear(); if (work) { buildGen(); syncLook(); render(); } });
  $('#gseed').value = newSeed();
  if (plan) { work = Plan.unpack(Plan.normalize(plan)); mapName = name || ''; gkind = work.style.outside && work.style.outside !== 'rock' && work.style.outside !== 'black' ? 'building' : 'rooms'; }
  else { mapName = name || ''; generate(true); if (name) mapName = name; }
  buildGen(); syncLook(); render(); fit(); btns();
}
if (EMBED) {
  addEventListener('message', e => { if (e.origin !== location.origin || !e.data || e.data.type !== 'plan-load') return; start(e.data.plan || null, e.data.name || '').catch(err => { console.error(err); $('#status').textContent = 'Something went wrong: ' + (err && err.message || err); }); });
  window.parent.postMessage({ type: 'plan-ready' }, location.origin);
} else start();
btns();
})();
