/* Valanar: the interface's sounds, for the site and the table.
 * Every sound is in one small file, table/shared/sfx/sfx.mp3 (made by tools/make_sfx.py from Kenney's CC0 packs:
 * Interface Sounds, RPG Audio and Impact Sounds; the dice are built from the impact knocks). VSFX.play('page') plays
 * one, a little differently each time; VSFX.dice(n) rolls n dice. Each person turns them down or off in the palette
 * menu by the full-screen button (theme.js); kept in this browser. Nothing plays until they've clicked or pressed a key. */
(function () {
  if (window.VSFX) return;
  // where each sound sits in sfx.mp3: [start, length] in seconds, a few of each to choose between
  const SPRITE = {"tap":[[0.2,0.0624],[0.4624,0.0624],[0.7248,0.0595]],"tick":[[0.9843,0.0232],[1.2075,0.0551]],"toggle":[[1.4627,0.1225],[1.7852,0.1223],[2.1075,0.1227]],"open":[[2.4302,0.1475],[2.7777,0.3149]],"close":[[3.2925,0.148],[3.6406,0.3265]],"confirm":[[4.1671,0.2946],[4.6617,0.3236]],"error":[[5.1853,0.1045],[5.4898,0.1393]],"drop":[[5.8291,0.2017],[6.2309,0.1988],[6.6297,0.2946]],"pluck":[[7.1243,0.1117],[7.436,0.1814]],"glass":[[7.8174,0.1292],[8.1466,0.1263]],"back":[[8.4729,0.0901],[8.763,0.0936]],"unfold":[[9.0565,0.193]],"fold":[[9.4495,0.1779]],"bong":[[9.8275,0.1321]],"book_open":[[10.1595,0.1492]],"book_close":[[10.5087,0.2306]],"page":[[10.9393,0.6934],[11.8327,0.4247],[12.4575,0.2024]],"paper":[[12.8599,0.2767],[13.3366,0.3262],[13.8628,0.2518]],"coins":[[14.3146,0.735],[15.2496,0.32]],"leather":[[15.7696,0.2347],[16.2043,0.2147],[16.619,0.387]],"cloth":[[17.206,0.6255],[18.0315,0.4626]],"belt":[[18.6941,0.2621],[19.1562,0.4374]],"door_open":[[19.7936,0.9147],[20.9083,1.3938]],"door_close":[[22.5021,0.6742],[23.3763,0.6045],[24.1808,0.5967]],"locked":[[24.9776,0.2516],[25.4291,0.4064]],"blade":[[26.0355,0.2587],[26.4942,0.3689],[27.0631,0.3037]],"creak":[[27.5668,0.6031],[28.3699,0.3201]],"place":[[28.89,0.2627],[29.3527,0.2627],[29.8154,0.2627]],"bell":[[30.2781,1.4802],[31.9583,0.6973]],"dice1":[[32.8556,0.5132],[33.5688,0.4585],[34.2273,0.3787]],"dice2":[[34.8059,0.4339],[35.4399,0.4279],[36.0677,0.4949]],"dice3":[[36.7627,0.5779],[37.5406,0.4924],[38.2329,0.4965]]};
  // how loud each is next to the others, and how much its pitch wanders
  const GAIN = { tap: 0.28, tick: 0.25, toggle: 0.35, open: 0.3, close: 0.28, confirm: 0.36, error: 0.4, drop: 0.42, pluck: 0.55, glass: 0.38, back: 0.3,
    unfold: 0.24, fold: 0.24, bong: 0.42, book_open: 0.75, book_close: 0.6, page: 0.6, paper: 0.5, coins: 0.55, leather: 0.6, cloth: 0.5, belt: 0.55,
    door_open: 0.55, door_close: 0.55, locked: 0.6, blade: 0.55, creak: 0.5, place: 0.38, bell: 0.3, dice1: 0.7, dice2: 0.7, dice3: 0.7 };
  const VARY = { bell: 0.015, confirm: 0.02, error: 0.02, pluck: 0.02, dice1: 0.07, dice2: 0.07, dice3: 0.07, place: 0.08 };
  const KEY = 'valanar-sfx';
  const conf = { on: true, vol: 0.6 };
  const read = v => { try { const o = JSON.parse(v || '{}'); if (typeof o.on === 'boolean') conf.on = o.on; if (o.vol >= 0 && o.vol <= 1) conf.vol = +o.vol; } catch (e) { /* the defaults */ } };
  try { read(localStorage.getItem(KEY)); } catch (e) { /* no storage */ }
  const URL_ = '/table/shared/sfx/sfx.mp3';
  let ctx = null, out = null, buf = null, bytes = null, decoding = null;
  // the file comes down while the page is idle; it's made into sound at the first click (browsers want one first)
  const fetchBytes = () => bytes || (bytes = fetch(URL_).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => { bytes = null; return null; }));
  const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
  if (conf.on) window.addEventListener('load', () => idle(fetchBytes), { once: true });
  function unlock() {
    if (!conf.on) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    if (!ctx) { try { ctx = new AC(); } catch (e) { return; } out = ctx.createGain(); out.gain.value = conf.vol; out.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!buf && !decoding) decoding = fetchBytes().then(ab => ab && new Promise((ok, bad) => ctx.decodeAudioData(ab.slice(0), ok, bad)))
      .then(b => { if (b) buf = b; else decoding = null; }).catch(() => { decoding = null; });
  }
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  const last = {}, lastPick = {};
  // o: { gain, rate, vary, delay (s), gap (ms between two of the same), always (even in a hidden tab) }
  function play(name, o) {
    o = o || {};
    if (!conf.on || !conf.vol || !ctx || !buf || ctx.state === 'closed') return;
    if (document.hidden && !o.always) return;
    const list = SPRITE[name]; if (!list) return;
    const t = performance.now(); if (t - (last[name] || 0) < (o.gap != null ? o.gap : 70)) return; last[name] = t;
    let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === lastPick[name]) i = (i + 1) % list.length; lastPick[name] = i;
    const [at, dur] = list[i];
    try {
      const src = ctx.createBufferSource(), g = ctx.createGain(), vary = o.vary != null ? o.vary : (VARY[name] != null ? VARY[name] : 0.035);
      src.buffer = buf; src.playbackRate.value = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * vary);
      g.gain.value = (GAIN[name] != null ? GAIN[name] : 0.4) * (o.gain != null ? o.gain : 1);
      src.connect(g); g.connect(out);
      src.start(ctx.currentTime + (o.delay || 0), Math.max(0, at - 0.01), dur + 0.03);
    } catch (e) { /* no sound this time */ }
  }
  function set(p) {
    if ('on' in p) conf.on = !!p.on;
    if ('vol' in p) conf.vol = Math.max(0, Math.min(1, +p.vol || 0));
    try { localStorage.setItem(KEY, JSON.stringify({ on: conf.on, vol: conf.vol })); } catch (e) { /* this time only */ }
    if (out) out.gain.value = conf.vol;
    if (conf.on) unlock();
  }
  window.addEventListener('storage', e => { if (e.key === KEY) { read(e.newValue); if (out) out.gain.value = conf.vol; } });
  window.VSFX = {
    play, set,
    get on() { return conf.on; }, get vol() { return conf.vol; },
    dice: (n, o) => play(n >= 4 ? 'dice3' : n >= 2 ? 'dice2' : 'dice1', o),
    names: Object.keys(SPRITE)
  };
})();
