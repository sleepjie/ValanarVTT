/* Animated effects on a battle map, drawn as particles (no pictures needed).
 *  - On things: a token or a prop can burn, smoke or shimmer (its settings: Animated effect). The effects tool's
 *    "Place" buttons put down a campfire, a torch, a brazier… where you click: scenery with the effect and its light.
 *  - Spells: pick one in the effects tool (X) and click the map (or drag, for a bolt or missiles: from where it starts
 *    to where it lands; with a token picked it starts at the token). Everyone on the scene sees it play.
 * Effects stay on screen only as long as they play: nothing is stored but a token's own effect. */
'use strict';
(function () {
const { h, state, on } = V;
const ST = () => V.stage;
const R = (a, b) => a + Math.random() * (b - a);
const lerp = (a, b, k) => a + (b - a) * k;
function mix(c1, c2, k) {   // two colours, 0xrrggbb
  const r = lerp(c1 >> 16 & 255, c2 >> 16 & 255, k), g = lerp(c1 >> 8 & 255, c2 >> 8 & 255, k), b = lerp(c1 & 255, c2 & 255, k);
  return (r << 16) | (g << 8) | b;
}
const ramp = (stops, k) => {   // a colour along stops [[at, colour]…]
  for (let i = 1; i < stops.length; i++) if (k <= stops[i][0]) { const a = stops[i - 1], b = stops[i]; return mix(a[1], b[1], (k - a[0]) / ((b[0] - a[0]) || 1)); }
  return stops[stops.length - 1][1];
};
const FLAME = [[0, 0xfff4c2], [0.25, 0xffc24a], [0.55, 0xff6a1a], [0.85, 0xa02a10], [1, 0x2a1008]];
const ARC = [[0, 0xffffff], [0.3, 0xb9a4ff], [0.7, 0x6a4cff], [1, 0x221060]];

// ───────── a little particle engine ─────────
// an emitter: { g (Graphics, additive), parts [], spawn(dt, e), t, done() }
function emitter(layer, add = true) {
  const g = new PIXI.Graphics(); if (add) g.blendMode = PIXI.BLEND_MODES.ADD;
  const soft = new PIXI.Graphics();   // smoke and shade: drawn normally, under the glow
  layer.addChild(soft, g);
  return { g, soft, parts: [], t: 0 };
}
function stepParts(e, dt) {
  const P = e.parts;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i]; p.age += dt;
    if (p.age >= p.life) { P.splice(i, 1); continue; }
    p.vx += (p.ax || 0) * dt; p.vy += (p.ay || 0) * dt;
    if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
    if (p.wob) p.x += Math.sin((e.t + p.seed) * p.wob) * p.wobA * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
}
function drawParts(e) {
  e.g.clear(); e.soft.clear();
  for (const p of e.parts) {
    const k = p.age / p.life;
    const a = (p.fade ? p.fade(k) : 1 - k) * (p.alpha ?? 1);
    if (a <= 0.01) continue;
    const s = p.size * (p.grow ? lerp(1, p.grow, k) : 1);
    const col = p.ramp ? ramp(p.ramp, k) : p.color;
    const g = p.soft ? e.soft : e.g;
    if (p.streak) { g.lineStyle(p.streak, col, a).moveTo(p.x, p.y).lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); g.lineStyle(0); continue; }
    if (p.halo) glow(g, p.x, p.y, s * 2.4, col, a * 0.22);
    glow(g, p.x, p.y, s, col, a * 0.9);
  }
}
// a soft round light: rings, fainter outwards (no hard edge)
function glow(g, x, y, r, col, a) {
  g.beginFill(col, a * 0.3).drawCircle(x, y, r).endFill();
  g.beginFill(col, a * 0.35).drawCircle(x, y, r * 0.7).endFill();
  g.beginFill(col, a * 0.5).drawCircle(x, y, r * 0.42).endFill();
}
V.fxGlow = glow;
const add = (e, p) => { p.age = 0; p.seed = Math.random() * 100; e.parts.push(p); };

// ───────── on things: what each one does, given the size of the thing (u: its radius, in pixels) ─────────
const LIVE = {
  fire: { name: 'Fire', light: 'campfire', rate: 55, spawn(e, u) {
    add(e, { x: R(-0.45, 0.45) * u, y: R(-0.1, 0.25) * u, vx: R(-0.15, 0.15) * u, vy: -R(0.9, 1.6) * u, life: R(0.5, 0.9), size: R(0.12, 0.22) * u, grow: 0.15, ramp: FLAME, alpha: 0.6, wob: 6, wobA: 0.4 * u, halo: true });
    if (Math.random() < 0.08) add(e, { x: R(-0.3, 0.3) * u, y: -0.2 * u, vx: R(-0.4, 0.4) * u, vy: -R(1.6, 2.6) * u, life: R(0.8, 1.6), size: 0.03 * u, color: 0xffb34a, wob: 4, wobA: 0.6 * u });
    if (Math.random() < 0.12) add(e, { soft: true, x: R(-0.2, 0.2) * u, y: -0.7 * u, vx: R(-0.1, 0.1) * u, vy: -R(0.5, 0.8) * u, life: R(1.6, 2.4), size: 0.2 * u, grow: 2.6, color: 0x3a3330, alpha: 0.22, fade: k => Math.sin(k * Math.PI) });
  }, base(e, u) { glow(e.g, 0, 0, u * 1.6, 0xff7a2a, 0.22 + 0.06 * Math.sin(e.t * 9)); } },
  torch: { name: 'Torch flame', light: 'torch', rate: 32, spawn(e, u) {
    add(e, { x: R(-0.12, 0.12) * u, y: R(-0.05, 0.05) * u, vx: R(-0.05, 0.05) * u, vy: -R(0.6, 1) * u, life: R(0.35, 0.6), size: R(0.08, 0.14) * u, grow: 0.2, ramp: FLAME, alpha: 0.65, wob: 7, wobA: 0.25 * u, halo: true });
    if (Math.random() < 0.05) add(e, { x: 0, y: -0.15 * u, vx: R(-0.3, 0.3) * u, vy: -R(1, 1.8) * u, life: R(0.6, 1.1), size: 0.02 * u, color: 0xffb34a });
  }, base(e, u) { glow(e.g, 0, 0, u * 0.9, 0xff8a3a, 0.2 + 0.06 * Math.sin(e.t * 11)); } },
  brazier: { name: 'Brazier', light: 'campfire', rate: 45, spawn(e, u) {
    add(e, { x: R(-0.3, 0.3) * u, y: R(-0.15, 0.05) * u, vx: R(-0.1, 0.1) * u, vy: -R(0.8, 1.3) * u, life: R(0.45, 0.75), size: R(0.1, 0.18) * u, grow: 0.2, ramp: FLAME, alpha: 0.6, wob: 6, wobA: 0.3 * u, halo: true });
    if (Math.random() < 0.1) add(e, { x: R(-0.2, 0.2) * u, y: -0.2 * u, vx: R(-0.5, 0.5) * u, vy: -R(1.4, 2.4) * u, life: R(0.8, 1.4), size: 0.025 * u, color: 0xffc060 });
  }, base(e, u) { e.soft.beginFill(0x1a1412, 0.6).drawCircle(0, 0, u * 0.42).endFill(); glow(e.g, 0, 0, u * 0.9, 0xff6a1a, 0.3 + 0.08 * Math.sin(e.t * 7)); } },
  embers: { name: 'Embers', light: null, rate: 10, spawn(e, u) {
    add(e, { x: R(-0.5, 0.5) * u, y: R(-0.3, 0.3) * u, vx: R(-0.1, 0.1) * u, vy: -R(0.1, 0.4) * u, life: R(1.2, 2.4), size: R(0.025, 0.05) * u, color: 0xff7a2a, halo: true, fade: k => Math.sin(k * Math.PI) * (0.6 + 0.4 * Math.sin(k * 30)) });
  }, base(e, u) { glow(e.g, 0, 0, u * 0.8, 0xff4a10, 0.18 + 0.06 * Math.sin(e.t * 3)); } },
  smoke: { name: 'Smoke', light: null, rate: 9, spawn(e, u) {
    add(e, { soft: true, x: R(-0.3, 0.3) * u, y: R(-0.1, 0.2) * u, vx: R(-0.15, 0.15) * u, vy: -R(0.3, 0.6) * u, life: R(2.5, 4), size: R(0.25, 0.4) * u, grow: 3, color: 0x5a5552, alpha: 0.28, fade: k => Math.sin(k * Math.PI) });
  } },
  arcane: { name: 'Arcane glow', light: null, rate: 22, spawn(e, u) {
    const a = R(0, Math.PI * 2), d = R(0.5, 0.9) * u;
    add(e, { x: Math.cos(a) * d, y: Math.sin(a) * d, vx: -Math.sin(a) * 0.6 * u, vy: Math.cos(a) * 0.6 * u - 0.2 * u, life: R(0.8, 1.5), size: R(0.03, 0.06) * u, ramp: ARC, halo: true, fade: k => Math.sin(k * Math.PI) });
  }, base(e, u) { glow(e.g, 0, 0, u * 1.3, 0x7a5cff, 0.16 + 0.06 * Math.sin(e.t * 2.4)); } },
  sparkle: { name: 'Sparkles', light: null, rate: 14, spawn(e, u) {
    add(e, { x: R(-0.8, 0.8) * u, y: R(-0.8, 0.8) * u, vx: 0, vy: -0.1 * u, life: R(0.5, 1), size: R(0.03, 0.06) * u, color: 0xfff2b0, halo: true, fade: k => Math.sin(k * Math.PI) });
  } },
};
V.FX_LIVE = LIVE;

// ───────── spells: one-shot effects (from a point, or from a to b) ─────────
// each: { name, line (needs a start and an end), dur (seconds), run(e, k, dt, A, B, u) } — u: a square, in pixels
function burst(e, n, A, u, o) { for (let i = 0; i < n; i++) { const a = R(0, Math.PI * 2), v = R(o.v0, o.v1) * u; add(e, Object.assign({ x: A[0], y: A[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v }, typeof o.p === 'function' ? o.p() : o.p)); } }
function bolt(g, A, B, col, w, a, jag) {   // a jagged line from A to B
  const n = 10, dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  g.lineStyle(w, col, a).moveTo(A[0], A[1]);
  for (let i = 1; i < n; i++) { const k = i / n, o = R(-1, 1) * jag; g.lineTo(A[0] + dx * k + nx * o, A[1] + dy * k + ny * o); }
  g.lineTo(B[0], B[1]); g.lineStyle(0);
}
const SPELLS = {
  fireball: { name: 'Fireball', dur: 2.2, run(e, k, dt, A, B, u) {   // a bead of fire, then a 20-foot burst
    if (!e.boom) { e.boom = 1; burst(e, 220, A, u, { v0: 1, v1: 17, p: () => ({ drag: 2.4, life: R(0.7, 1.4), size: R(0.3, 0.6) * u, grow: 0.4, ramp: FLAME, alpha: 0.4, halo: true }) });
      burst(e, 60, A, u, { v0: 6, v1: 20, p: () => ({ drag: 2, life: R(0.8, 1.6), size: 0.05 * u, color: 0xffc060, streak: 0.05 * u }) });
      burst(e, 30, A, u, { v0: 1, v1: 7, p: () => ({ soft: true, drag: 1.6, life: R(1.6, 2.4), size: 0.8 * u, grow: 2.4, color: 0x2e2622, alpha: 0.3, fade: q => Math.sin(q * Math.PI) }) }); }
    const f = Math.max(0, 1 - k * 2.5); if (f) glow(e.g, A[0], A[1], u * 8 * (0.3 + k * 1.8), 0xffb04a, f * 0.5);
  } },
  firebolt: { name: 'Fire bolt', line: true, dur: 1.4, run(e, k, dt, A, B, u) {
    const fly = Math.min(1, k / 0.35), x = lerp(A[0], B[0], fly), y = lerp(A[1], B[1], fly);
    if (fly < 1) { for (let i = 0; i < 4; i++) add(e, { x: x + R(-0.08, 0.08) * u, y: y + R(-0.08, 0.08) * u, vx: R(-0.2, 0.2) * u, vy: R(-0.2, 0.2) * u, life: R(0.2, 0.4), size: R(0.08, 0.15) * u, ramp: FLAME, halo: true }); }
    else if (!e.hit) { e.hit = 1; burst(e, 40, B, u, { v0: 0.4, v1: 2.2, p: () => ({ drag: 2.5, life: R(0.4, 0.8), size: R(0.1, 0.2) * u, ramp: FLAME, halo: true }) }); }
  } },
  lightning: { name: 'Lightning bolt', line: true, dur: 1.1, run(e, k, dt, A, B, u) {
    const a = k < 0.5 ? 1 : (1 - k) * 2, fl = Math.random() < 0.7 ? 1 : 0.35;
    bolt(e.g, A, B, 0x9fd0ff, u * 0.22, 0.35 * a * fl, u * 0.35); bolt(e.g, A, B, 0xe8f4ff, u * 0.07, a * fl, u * 0.3);
    if (Math.random() < 0.5) bolt(e.g, A, [lerp(A[0], B[0], R(0.3, 0.9)) + R(-1, 1) * u, lerp(A[1], B[1], R(0.3, 0.9)) + R(-1, 1) * u], 0xcfe6ff, u * 0.04, a * 0.7, u * 0.25);
    if (!e.s) { e.s = 1; burst(e, 24, B, u, { v0: 1, v1: 3, p: () => ({ drag: 3, life: R(0.3, 0.6), size: 0.04 * u, color: 0xdff0ff, halo: true }) }); }
  } },
  missiles: { name: 'Magic missile', line: true, dur: 1.6, run(e, k, dt, A, B, u) {   // three glowing darts, curving in
    for (let j = 0; j < 3; j++) {
      const kk = Math.min(1, Math.max(0, (k - j * 0.08) / 0.5)); if (kk <= 0 || kk >= 1) { if (kk >= 1 && !e['h' + j]) { e['h' + j] = 1; burst(e, 14, B, u, { v0: 0.5, v1: 1.8, p: () => ({ drag: 3, life: R(0.3, 0.6), size: 0.07 * u, ramp: ARC, halo: true }) }); } continue; }
      const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, bend = (j - 1) * 1.6 * u * Math.sin(kk * Math.PI);
      const x = A[0] + dx * kk - dy / L * bend, y = A[1] + dy * kk + dx / L * bend;
      for (let q = 0; q < 4; q++) add(e, { x: x + R(-0.05, 0.05) * u, y: y + R(-0.05, 0.05) * u, vx: 0, vy: 0, life: R(0.25, 0.5), size: R(0.1, 0.16) * u, ramp: ARC, alpha: 0.8, halo: true });
    }
  } },
  healing: { name: 'Healing', dur: 2, run(e, k, dt, A, B, u) {
    if (k < 0.6) for (let i = 0; i < 3; i++) add(e, { x: A[0] + R(-0.6, 0.6) * u, y: A[1] + R(-0.2, 0.6) * u, vx: 0, vy: -R(0.4, 0.9) * u, life: R(0.8, 1.3), size: R(0.04, 0.08) * u, color: i ? 0x9effa8 : 0xfff6c0, halo: true, fade: q => Math.sin(q * Math.PI), wob: 5, wobA: 0.3 * u });
    e.g.beginFill(0x7dffa0, 0.18 * Math.sin(Math.min(1, k) * Math.PI)).drawCircle(A[0], A[1], u * 0.9).endFill();
  } },
  thunder: { name: 'Thunderwave', dur: 1.2, run(e, k, dt, A, B, u) {   // a 15-foot shockwave
    for (let j = 0; j < 3; j++) { const kk = k * 1.4 - j * 0.15; if (kk <= 0 || kk >= 1) continue; e.g.lineStyle(u * 0.18 * (1 - kk), 0xbfd8ff, (1 - kk) * 0.8).drawCircle(A[0], A[1], u * 3 * kk); }
    e.g.lineStyle(0);
    if (!e.s) { e.s = 1; burst(e, 50, A, u, { v0: 2, v1: 3.5, p: () => ({ drag: 2, life: R(0.4, 0.7), size: 0.05 * u, color: 0xcfe2ff, streak: 0.05 * u }) }); }
  } },
  frost: { name: 'Frost', dur: 1.6, run(e, k, dt, A, B, u) {
    if (!e.s) { e.s = 1; burst(e, 70, A, u, { v0: 0.4, v1: 3, p: () => ({ drag: 2.6, life: R(0.6, 1.3), size: R(0.04, 0.12) * u, ramp: [[0, 0xffffff], [0.5, 0xa8e4ff], [1, 0x3a7ac0]], halo: true }) });
      burst(e, 30, A, u, { v0: 2, v1: 4, p: () => ({ drag: 3, life: R(0.4, 0.8), size: 0.04 * u, color: 0xe8fbff, streak: 0.04 * u }) }); }
    e.g.beginFill(0xbfeaff, 0.25 * (1 - k)).drawCircle(A[0], A[1], u * (0.5 + k * 1.5)).endFill();
  } },
  radiant: { name: 'Radiance', dur: 1.8, run(e, k, dt, A, B, u) {   // a column of light from above
    const a = Math.sin(Math.min(1, k) * Math.PI);
    e.g.beginFill(0xfff2b0, 0.35 * a).drawRect(A[0] - u * 0.45, A[1] - u * 6, u * 0.9, u * 6).endFill();
    e.g.beginFill(0xffffff, 0.5 * a).drawRect(A[0] - u * 0.15, A[1] - u * 6, u * 0.3, u * 6).endFill();
    e.g.beginFill(0xffe68a, 0.3 * a).drawEllipse(A[0], A[1], u * 1.1, u * 0.5).endFill();
    if (k < 0.7) add(e, { x: A[0] + R(-0.5, 0.5) * u, y: A[1] + R(-0.2, 0.2) * u, vx: 0, vy: -R(1, 2) * u, life: R(0.5, 0.9), size: 0.04 * u, color: 0xfff6c8, halo: true });
  } },
  necrotic: { name: 'Necrotic', dur: 2, run(e, k, dt, A, B, u) {   // dark motes drawn in
    if (k < 0.65) for (let i = 0; i < 4; i++) { const a = R(0, Math.PI * 2), d = R(1, 1.8) * u; add(e, { x: A[0] + Math.cos(a) * d, y: A[1] + Math.sin(a) * d, vx: -Math.cos(a) * d * 1.6 - Math.sin(a) * u, vy: -Math.sin(a) * d * 1.6 + Math.cos(a) * u, life: 0.6, size: R(0.06, 0.12) * u, ramp: [[0, 0x6b3aa0], [0.6, 0x3a1060], [1, 0x0a0410]], halo: true }); }
    e.soft.beginFill(0x10061a, 0.35 * Math.sin(Math.min(1, k) * Math.PI)).drawCircle(A[0], A[1], u * 1.1).endFill();
  } },
  acid: { name: 'Acid splash', dur: 1.5, run(e, k, dt, A, B, u) {
    if (!e.s) { e.s = 1; burst(e, 60, A, u, { v0: 0.6, v1: 2.6, p: () => ({ drag: 2, ay: 2.5 * u, life: R(0.5, 1), size: R(0.05, 0.12) * u, ramp: [[0, 0xe8ff9a], [0.5, 0x8be02a], [1, 0x2a5a10]], halo: true }) }); }
    e.g.beginFill(0x9be03a, 0.2 * (1 - k)).drawEllipse(A[0], A[1] + u * 0.2, u * (0.6 + k), u * (0.3 + k * 0.5)).endFill();
  } },
  poison: { name: 'Poison cloud', dur: 3, run(e, k, dt, A, B, u) {
    if (k < 0.5) for (let i = 0; i < 2; i++) add(e, { soft: true, x: A[0] + R(-1.5, 1.5) * u, y: A[1] + R(-1.5, 1.5) * u, vx: R(-0.3, 0.3) * u, vy: R(-0.3, 0.3) * u, life: R(1.5, 2.4), size: R(0.4, 0.7) * u, grow: 1.8, color: 0x6a9a2a, alpha: 0.35, fade: q => Math.sin(q * Math.PI) });
  } },
};
V.FX_SPELLS = SPELLS;

// ───────── the layers, the clock ─────────
let liveLayer = null, shotLayer = null, last = 0;
const live = new Map();   // token id → emitter (with a holder container)
const shots = [];         // spells playing
function layers() {
  const S = ST(); if (!S || !S.app || !S.L || !S.L.over) return false;
  if (liveLayer && liveLayer.parent) return true;
  liveLayer = new PIXI.Container(); liveLayer.eventMode = 'none';
  shotLayer = new PIXI.Container(); shotLayer.eventMode = 'none';
  // flames on scenery: above the darkness (they glow), but under the fog and the line-of-sight mask, so nobody sees
  // a fire burning where their tokens can't see
  const w = S.world, i = w.children.indexOf(S.L.fog);
  w.addChildAt(liveLayer, i < 0 ? w.children.indexOf(S.L.tok) : i);
  w.addChildAt(shotLayer, w.children.indexOf(liveLayer) + 1);   // spells too: a fireball where you can't see stays unseen
  S.app.ticker.add(tick);
  return true;
}
const unit = () => (ST().gs ? ST().gs() : 70);
function tick() {
  const now = performance.now() / 1000, dt = Math.min(0.05, last ? now - last : 0.016); last = now;
  if (document.hidden) return;
  const sc = state.scene, nodes = ST().nodes;
  // on things
  const want = new Set();
  if (sc) for (const t of sc.tokens.values()) if (t.fx && LIVE[t.fx]) want.add(t.id);
  for (const [id, e] of live) if (!want.has(id) || e.kind !== (sc.tokens.get(id) || {}).fx) { e.holder.destroy({ children: true }); live.delete(id); }
  for (const id of want) {
    const t = sc.tokens.get(id), n = nodes.get(id);
    let e = live.get(id);
    if (!e) { const holder = new PIXI.Container(); liveLayer.addChild(holder); e = Object.assign(emitter(holder), { holder, kind: t.fx, acc: 0 }); live.set(id, e); }
    if (!n) { e.holder.visible = false; continue; }
    e.holder.visible = n.visible && n.worldVisible !== false;
    e.holder.alpha = t.layer === 'gm' ? 0.5 : 1;
    e.holder.position.set(n.x, n.y);
    const dims = t.prop ? [(t.w || t.size || 1) * unit(), (t.h || t.size || 1) * unit()] : [(t.size || 1) * unit(), (t.size || 1) * unit()];
    const u = Math.min(dims[0], dims[1]) / 2;
    const L = LIVE[t.fx];
    e.t += dt; e.acc += L.rate * dt * Math.max(0.6, Math.min(3, u / (unit() / 2)));
    while (e.acc >= 1) { e.acc--; L.spawn(e, u); }
    stepParts(e, dt); drawParts(e);
    if (L.base) L.base(e, u);
  }
  // spells
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; s.t += dt;
    const k = s.t / s.def.dur;
    if (k >= 1 && !s.parts.length) { s.g.destroy(); s.soft.destroy(); shots.splice(i, 1); continue; }
    stepParts(s, dt); drawParts(s);
    if (k < 1) s.def.run(s, k, dt, s.A, s.B, unit() / 2);
  }
}
function play(effect, A, B) {
  const def = SPELLS[effect]; if (!def || !layers()) return;
  const e = emitter(shotLayer);
  shots.push(Object.assign(e, { def, A, B: B || A, t: 0 }));
}
on('fx', m => { if (m.kind === 'spell' && state.scene && m.scene === state.scene.id) play(m.effect, [m.x, m.y], m.x2 != null ? [m.x2, m.y2] : null); });
V.playEffect = function (effect, A, B) {   // here and for everyone on the scene
  if (!state.scene) return;
  play(effect, A, B);
  V.fire({ t: 'fx', kind: 'spell', scene: state.scene.id, effect, x: Math.round(A[0]), y: Math.round(A[1]), ...(B ? { x2: Math.round(B[0]), y2: Math.round(B[1]) } : {}) });
};
const boot = setInterval(() => { if (layers()) clearInterval(boot); }, 300);

// ───────── the effects tool (X) ─────────
let pick = (() => { try { return localStorage.getItem('valanar-fx') || 'fireball'; } catch (_) { return 'fireball'; } })();
let placing = null;     // a thing to put down instead (GM): 'fire', 'torch'…
let from = null;        // a bolt's start, while dragging
const PLACE = [['fire', 'Campfire'], ['torch', 'Torch'], ['brazier', 'Brazier'], ['embers', 'Embers'], ['smoke', 'Smoke'], ['arcane', 'Arcane glow'], ['sparkle', 'Sparkles']];
const startAt = p => {   // a bolt starts at the picked token, if there's one
  const id = [...state.sel][0], t = id && state.scene && state.scene.tokens.get(id), n = id && ST().nodes.get(id);
  return t ? [n ? n.x : t.x, n ? n.y : t.y] : null;
};
V.toolHandlers.effects = {
  down(p) {
    if (!state.scene) return false;
    if (placing) { putDown(placing, p); return false; }
    const def = SPELLS[pick];
    if (def.line) { const s = startAt(p); if (s) { V.playEffect(pick, s, [p.x, p.y]); return false; } from = [p.x, p.y]; return true; }
    V.playEffect(pick, [p.x, p.y]); return false;
  },
  move(p, e, dragging) {
    if (!from || !dragging) return;
    const g = ST().L.draw; g.clear(); g.lineStyle(2 / ST().scale(), 0xc9a45c, 0.8).moveTo(from[0], from[1]).lineTo(p.x, p.y);
  },
  up(p) { if (!from) return; const a = from; from = null; ST().L.draw.clear(); if (Math.hypot(p.x - a[0], p.y - a[1]) > 8) V.playEffect(pick, a, [p.x, p.y]); else V.playEffect(pick, a, [a[0] + unit() * 3, a[1]]); },
  key(e) { if (e.key === 'Escape' && placing) { placing = null; V.renderSubtools(); V.hud(); return true; } return false; },
  subtools(box) {
    const b = (label, on_, fn, title) => h('button', { class: on_ ? 'on' : null, onclick: fn, title }, label);
    for (const [k, d] of Object.entries(SPELLS)) box.append(b(d.name, !placing && pick === k, () => { pick = k; placing = null; try { localStorage.setItem('valanar-fx', k); } catch (_) {} V.renderSubtools(); V.hud(); }, d.line ? 'Drag from where it starts to where it lands (or pick a token first: it starts there)' : 'Click where it goes off'));
    if (V.isGM()) {
      box.append(h('div', { class: 'sep' }), h('span', { class: 'muted small', style: 'align-self:center;margin:0 4px' }, 'Place'));
      for (const [k, l] of PLACE) box.append(b(l, placing === k, () => { placing = placing === k ? null : k; V.renderSubtools(); V.hud(); }, `Click the map to put down ${l.toLowerCase()} (scenery: move it, size it or delete it like any other)`));
    }
  },
  hud() {
    if (placing) return `Click to put down ${LIVE[placing].name.toLowerCase()} · Esc to stop · any token or prop can have an effect: its settings, “Animated effect”`;
    const d = SPELLS[pick];
    return d.line ? `${d.name}: drag from where it starts to where it lands (or pick a token: it starts there) · everyone sees it` : `${d.name}: click where it goes off · everyone on the scene sees it`;
  },
};
async function putDown(kind, p) {
  const L = LIVE[kind], light = { campfire: { bright: 20, dim: 40, color: '#ff9a3c', intensity: 0.6 }, torch: { bright: 20, dim: 40, color: '#ffb35c', intensity: 0.5 } }[L.light];
  const size = kind === 'torch' ? 0.5 : kind === 'smoke' ? 2 : 1;
  const tok = { name: L.name, x: Math.round(p.x), y: Math.round(p.y), prop: true, w: size, h: size, layer: 'map', fx: kind, color: '#3a2a1a', snap: false, nameShown: false };
  if (light) tok.light = Object.assign({ angle: 360, dir: 0, anim: 'torch' }, light);
  await V.op({ t: 'token.create', scene: state.scene.id, token: tok }).catch(e => V.toast(e.message, true));
}
})();
