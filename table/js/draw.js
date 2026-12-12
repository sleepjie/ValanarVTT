/* Drawing on the battle map, for the players and the GM (D): a pen, lines and arrows, boxes and circles, words; a
 * colour and a thickness; moving drawings and rubbing them out. Everyone on the scene sees them as they're made
 * (the GM can also draw just for themselves). Anyone may rub out their own; the GM anyone's. Ctrl+Z undoes.
 * Drawings sit over the floor and under the tokens. Kept with the scene: scene.drawings (server.js: drawing.*). */
'use strict';
(function () {
const { h, state } = V;
const ST = () => V.stage;
const KINDS = [['pen', 'Pen', 'Draw freehand'], ['line', 'Line', 'Drag a straight line (Shift: in steps of 45°)'], ['arrow', 'Arrow', 'Drag an arrow, from its tail to its point'],
  ['rect', 'Box', 'Drag a box (Shift: a square)'], ['ellipse', 'Circle', 'Drag a circle or oval, corner to corner (Shift: a circle)'], ['text', 'Words', 'Type, then click where they go'],
  ['move', 'Move', 'Drag a drawing to move it'], ['erase', 'Rub out', 'Click a drawing, or drag across several, to rub them out']];
const COLOURS = ['#e0b44c', '#e05a4c', '#e08a3c', '#5cc46a', '#4ca3e0', '#b07ce0', '#f2f2f2', '#1a1a1a'];
const WIDTHS = [['Thin', 0.03], ['Medium', 0.07], ['Thick', 0.14]];
const saved = (() => { try { return JSON.parse(localStorage.getItem('valanar-draw')) || {}; } catch (_) { return {}; } })();
const opt = Object.assign({ kind: 'pen', color: COLOURS[0], width: 1, fill: false, gmOnly: false, text: '' }, saved);
const keep = () => { try { localStorage.setItem('valanar-draw', JSON.stringify(Object.assign({}, opt, { text: '' }))); } catch (_) {} };
const hexNum = c => parseInt(String(c).slice(1), 16);
const mineOrGM = d => V.isGM() || d.owner === (state.me && state.me.id);
const unit = () => (V.grid().size || 70);

// ───────── drawing them ─────────
const gfx = new Map();   // id → its display object
function shape(d, g) {
  const c = hexNum(d.color), w = d.width;
  const p = d.pts;
  if (d.k === 'pen') {
    g.lineStyle({ width: w, color: c, alpha: 1, cap: 'round', join: 'round' });
    if (p.length === 4 && p[0] === p[2] && p[1] === p[3]) { g.lineStyle(0).beginFill(c).drawCircle(p[0], p[1], w / 2).endFill(); return; }
    g.moveTo(p[0], p[1]);
    // smoothed: a curve through the midpoints, each point its control
    for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
    g.lineTo(p[p.length - 2], p[p.length - 1]);
  } else if (d.k === 'line' || d.k === 'arrow') {
    g.lineStyle({ width: w, color: c, cap: 'round', join: 'round' }).moveTo(p[0], p[1]).lineTo(p[2], p[3]);
    if (d.k === 'arrow') {
      const a = Math.atan2(p[3] - p[1], p[2] - p[0]), L = Math.max(w * 3.2, 14), s = 0.45;
      g.lineStyle(0).beginFill(c).moveTo(p[2] + Math.cos(a) * w * 0.6, p[3] + Math.sin(a) * w * 0.6)
        .lineTo(p[2] - Math.cos(a - s) * L, p[3] - Math.sin(a - s) * L).lineTo(p[2] - Math.cos(a + s) * L, p[3] - Math.sin(a + s) * L).closePath().endFill();
    }
  } else if (d.k === 'rect' || d.k === 'ellipse') {
    const x = Math.min(p[0], p[2]), y = Math.min(p[1], p[3]), W = Math.abs(p[2] - p[0]), H = Math.abs(p[3] - p[1]);
    g.lineStyle({ width: w, color: c, join: 'round' });
    if (d.fill) g.beginFill(c, 0.25);
    if (d.k === 'rect') g.drawRect(x, y, W, H); else g.drawEllipse(x + W / 2, y + H / 2, W / 2, H / 2);
    if (d.fill) g.endFill();
  }
}
function make(d) {
  if (d.k === 'text') {
    const t = new PIXI.Text(d.text, { fontFamily: 'Georgia, serif', fontSize: d.size, fill: d.color, fontWeight: '600',
      stroke: d.color === '#1a1a1a' ? '#f2f2f2' : '#000000', strokeThickness: Math.max(2, d.size / 8), wordWrap: true, wordWrapWidth: d.size * 18, align: 'center' });
    t.anchor.set(0.5); t.position.set(d.x, d.y); t.resolution = 2;
    return t;
  }
  const g = new PIXI.Graphics(); shape(d, g); return g;
}
function draw(d) {
  const old = gfx.get(d.id); if (old) { old.destroy(); gfx.delete(d.id); }
  const o = make(d);
  if (d.layer === 'gm') o.alpha = 0.6;   // (only the GM sees it: drawn fainter)
  gfx.set(d.id, o);
  ST().L.drawn.addChild(o);
}
V.renderDrawings = function () {
  for (const o of gfx.values()) o.destroy(); gfx.clear();
  ST().L.drawn.removeChildren();
  if (!state.scene || !state.scene.drawings) return;
  for (const d of state.scene.drawings.values()) draw(d);
};
V.on('drawings', ch => {
  for (const id of ch.rm) { const o = gfx.get(id); if (o) { o.destroy(); gfx.delete(id); } }
  for (const d of ch.up) draw(d);
  // (in the order they were made)
  const order = [...state.scene.drawings.values()].sort((a, b) => (a._i || 0) - (b._i || 0));
  order.forEach((d, i) => { const o = gfx.get(d.id); if (o && o.parent) o.parent.setChildIndex(o, Math.min(i, o.parent.children.length - 1)); });
});

// ───────── finding one under the pointer ─────────
const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
function hits(d, x, y) {
  const tol = Math.max(d.width / 2 || 0, 0) + 8 / ST().scale();
  if (d.k === 'text') { const o = gfx.get(d.id); if (!o) return false; const b = o.getBounds(), l = ST().world.toLocal(new PIXI.Point(b.x, b.y)), r = ST().world.toLocal(new PIXI.Point(b.x + b.width, b.y + b.height)); return x >= l.x - 4 && x <= r.x + 4 && y >= l.y - 4 && y <= r.y + 4; }
  const p = d.pts;
  if (d.k === 'pen' || d.k === 'line' || d.k === 'arrow') { for (let i = 0; i + 3 < p.length; i += 2) if (segDist(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= tol) return true; return p.length === 2 ? Math.hypot(x - p[0], y - p[1]) <= tol : false; }
  const x0 = Math.min(p[0], p[2]), y0 = Math.min(p[1], p[3]), x1 = Math.max(p[0], p[2]), y1 = Math.max(p[1], p[3]);
  if (d.k === 'rect') {
    if (d.fill && x >= x0 && x <= x1 && y >= y0 && y <= y1) return true;
    return [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]].some(s => segDist(x, y, ...s) <= tol);
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(1, (x1 - x0) / 2), ry = Math.max(1, (y1 - y0) / 2), k = Math.hypot((x - cx) / rx, (y - cy) / ry);
  return d.fill ? k <= 1 + tol / Math.min(rx, ry) : Math.abs(k - 1) * Math.min(rx, ry) <= tol;
}
const topAt = (x, y, mine) => [...state.scene.drawings.values()].sort((a, b) => (b._i || 0) - (a._i || 0)).find(d => (!mine || mineOrGM(d)) && hits(d, x, y));

// ───────── the tool ─────────
let cur = null;   // what's being drawn: { k, pts } | { move: ids, from } | { erase: Set }
const widthNow = () => Math.max(1, Math.round(unit() * WIDTHS[opt.width][1]));
const preview = () => {
  const g = ST().L.draw; g.clear();
  if (cur && cur.pts && cur.pts.length >= 4) shape({ k: cur.k, pts: cur.pts, color: opt.color, width: widthNow(), fill: opt.fill }, g);
};
const snap = (a, p, e) => {   // Shift: lines in steps of 45°, boxes square
  if (!e || !e.shiftKey) return [p.x, p.y];
  const dx = p.x - a[0], dy = p.y - a[1];
  if (cur.k === 'rect' || cur.k === 'ellipse') { const s = Math.max(Math.abs(dx), Math.abs(dy)); return [a[0] + Math.sign(dx || 1) * s, a[1] + Math.sign(dy || 1) * s]; }
  const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, L = Math.hypot(dx, dy);
  return [a[0] + Math.cos(ang) * L, a[1] + Math.sin(ang) * L];
};
const send = drawing => V.op({ t: 'drawing.add', scene: state.scene.id, drawing: Object.assign(drawing, { color: opt.color, layer: opt.gmOnly && V.isGM() ? 'gm' : 'map' }) }).catch(() => null);
V.toolHandlers.draw = {
  down(p, e) {
    if (!state.scene || V.isGuest()) return false;
    if (opt.kind === 'text') {
      const text = opt.text.trim();
      if (!text) { V.toast('Type the words first (at the top), then click where they go'); const i = document.querySelector('#subtools .drawtext'); if (i) i.focus(); return false; }
      send({ k: 'text', x: p.x, y: p.y, text, size: Math.round(unit() * [0.32, 0.45, 0.7][opt.width]) });
      return false;
    }
    if (opt.kind === 'erase') { cur = { erase: new Set() }; this.rub(p); return true; }
    if (opt.kind === 'move') {
      const d = topAt(p.x, p.y, true); if (!d) return false;
      cur = { move: d.id, from: [p.x, p.y], o: gfx.get(d.id) };
      return true;
    }
    cur = { k: opt.kind, pts: [p.x, p.y, p.x, p.y] };
    return true;
  },
  rub(p) {
    const d = topAt(p.x, p.y, true);
    if (d && !cur.erase.has(d.id)) { cur.erase.add(d.id); const o = gfx.get(d.id); if (o) o.alpha = 0.15; }
  },
  move(p, e, dragging) {
    if (!cur || !dragging) return;
    if (cur.erase) { this.rub(p); return; }
    if (cur.move) { if (cur.o) cur.o.pivot.set(cur.from[0] - p.x, cur.from[1] - p.y); return; }
    if (cur.k === 'pen') {
      const n = cur.pts.length, lx = cur.pts[n - 2], ly = cur.pts[n - 1];
      if (Math.hypot(p.x - lx, p.y - ly) < 2.5 / ST().scale()) return;
      if (n === 4 && cur.pts[0] === cur.pts[2] && cur.pts[1] === cur.pts[3]) cur.pts.length = 2;
      cur.pts.push(p.x, p.y);
    } else { const [x, y] = snap(cur.pts, p, e); cur.pts[2] = x; cur.pts[3] = y; }
    preview();
  },
  up(p) {
    const c = cur; cur = null; ST().L.draw.clear();
    if (!c || !state.scene) return;
    if (c.erase) { if (c.erase.size) V.op({ t: 'drawing.delete', scene: state.scene.id, ids: [...c.erase] }).catch(() => { for (const id of c.erase) { const o = gfx.get(id); if (o) o.alpha = 1; } }); return; }
    if (c.move) {
      if (c.o) c.o.pivot.set(0, 0);
      const dx = p.x - c.from[0], dy = p.y - c.from[1];
      if (Math.hypot(dx, dy) > 1) V.op({ t: 'drawing.move', scene: state.scene.id, ids: [c.move], dx, dy }).catch(() => null);
      return;
    }
    if (c.k !== 'pen' && Math.hypot(c.pts[2] - c.pts[0], c.pts[3] - c.pts[1]) < 4 / ST().scale()) return;   // (a click, not a drag)
    if (c.k === 'pen' && c.pts.length > 6000) c.pts = c.pts.filter((_, i) => Math.floor(i / 2) % Math.ceil(c.pts.length / 6000) === 0);
    send({ k: c.k, pts: c.pts.map(v => Math.round(v * 10) / 10), width: widthNow(), fill: (c.k === 'rect' || c.k === 'ellipse') && opt.fill });
  },
  key(e) { if (e.key === 'Escape' && cur) { if (cur.erase) for (const id of cur.erase) { const o = gfx.get(id); if (o) o.alpha = 1; } if (cur.move && cur.o) cur.o.pivot.set(0, 0); cur = null; ST().L.draw.clear(); return true; } return false; },
  subtools(box) {
    const b = (label, on, fn, title, cls) => h('button', { class: [on ? 'on' : '', cls || ''].join(' ').trim() || null, onclick: fn, title }, label);
    const set = x => { Object.assign(opt, x); keep(); V.renderSubtools(); V.hud(); };
    for (const [k, l, t] of KINDS) box.append(b(l, opt.kind === k, () => set({ kind: k }), t));
    box.append(h('div', { class: 'sep' }));
    if (opt.kind === 'text') box.append(h('input', { class: 'drawtext', placeholder: 'Words to write…', value: opt.text, maxlength: 300, oninput: e => { opt.text = e.target.value; }, onkeydown: e => { if (e.key === 'Enter') e.target.blur(); e.stopPropagation(); } }), h('div', { class: 'sep' }));
    if (opt.kind !== 'move' && opt.kind !== 'erase') {
      for (const c of COLOURS) box.append(h('button', { class: 'drawsw' + (opt.color === c ? ' on' : ''), style: `--sw:${c}`, title: 'Colour', onclick: () => set({ color: c }) }));
      box.append(h('input', { type: 'color', class: 'drawpick', value: opt.color, title: 'Any colour', onchange: e => set({ color: e.target.value }) }), h('div', { class: 'sep' }));
      WIDTHS.forEach(([l], i) => box.append(b(h('span', { class: 'drawwd', style: `--wd:${[2, 4, 7][i]}px` }), opt.width === i, () => set({ width: i }), opt.kind === 'text' ? ['Small', 'Medium', 'Large'][i] + ' words' : l + ' lines')));
      if (opt.kind === 'rect' || opt.kind === 'ellipse') box.append(b('Filled', opt.fill, () => set({ fill: !opt.fill }), 'Fill it in (faintly), as well as its outline'));
      box.append(h('div', { class: 'sep' }));
    }
    if (V.isGM()) box.append(b('GM only', opt.gmOnly, () => set({ gmOnly: !opt.gmOnly }), 'What you draw now, only you see (drawn fainter)'));
    box.append(b(V.isGM() ? 'Rub out all' : 'Rub out mine', false, () => {
      if (!state.scene) return;
      const n = [...state.scene.drawings.values()].filter(mineOrGM).length;
      if (!n) return V.toast('Nothing to rub out');
      if (!confirm(V.isGM() ? `Rub out every drawing on this scene (${n})? Ctrl+Z puts them back.` : `Rub out your drawings on this scene (${n})? Ctrl+Z puts them back.`)) return;
      V.op({ t: 'drawing.delete', scene: state.scene.id, all: true }).catch(() => null);
    }, V.isGM() ? 'Everyone’s drawings on this scene' : 'All your drawings on this scene'));
  },
  hud() {
    const who = V.isGM() && opt.gmOnly ? 'only you see it' : 'everyone sees it';
    return { pen: `Draw freehand · ${who} · Ctrl+Z undoes`, line: `Drag a line (Shift: 45° steps) · ${who}`, arrow: `Drag an arrow, tail to point (Shift: 45° steps) · ${who}`,
      rect: `Drag a box (Shift: square) · ${who}`, ellipse: `Drag a circle corner to corner (Shift: round) · ${who}`, text: `Type the words at the top, then click where they go · ${who}`,
      move: 'Drag a drawing to move it (yours; the GM: anyone’s)', erase: 'Click or drag across drawings to rub them out (yours; the GM: anyone’s) · Ctrl+Z puts them back' }[opt.kind];
  },
};
})();
