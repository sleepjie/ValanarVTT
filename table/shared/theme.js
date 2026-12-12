/* The site's colours, chosen by each person (the palette button in the top bar, on the map and the tabletop):
 *  - a theme: the colour of the bars, panels and text (dark ones, and two light ones), kept as "valanar-base";
 *  - an accent: set on every page as --gold, with a darker and a lighter shade, kept as "valanar-accent".
 * Both live in this browser (localStorage). Loaded in <head> so a page never flashes the old colours.
 * A theme sets --k0 (the deepest background) and --k1 (the most raised), which the stylesheets mix between,
 * --fg (text), --hi (the light used for hovers and edges) and --fg-hi (text at its brightest).
 * Fonts too: one for headings and names (--serif), one for everything else (--sans), from the fonts every Windows, Mac
 * and Linux computer has, kept as "valanar-serif" and "valanar-sans".
 * And the frame round the page, the same on the website, the tabletop and the desktop app: the tool bar down the left
 * folds away (kept as "valanar-rail"), and in full screen the top bar slides out of the way until the pointer goes up
 * to the top edge. */
'use strict';
(function () {
  const KEY = 'valanar-accent', DEF = '#c9a45c', BKEY = 'valanar-base', BDEF = 'night';
  const PRESETS = [['#c9a45c', 'Gold'], ['#d08a5a', 'Copper'], ['#d98a8a', 'Rose'], ['#b39ddb', 'Lavender'], ['#7fb2dc', 'Sky'], ['#6fc2b5', 'Teal'], ['#8fbf8a', 'Sage'], ['#b8bcc4', 'Silver']];
  const BASES = {
    night:     { name: 'Night',     k0: '#090b0e', k1: '#2f343c', fg: '#e8e2d0' },
    midnight:  { name: 'Midnight',  k0: '#060915', k1: '#27324f', fg: '#e2e6f2' },
    forest:    { name: 'Forest',    k0: '#070c09', k1: '#29382e', fg: '#e2e8d8' },
    wine:      { name: 'Wine',      k0: '#0f080b', k1: '#3c2832', fg: '#f0e2e4' },
    umber:     { name: 'Umber',     k0: '#0d0a07', k1: '#3b3127', fg: '#eee2cc' },
    ash:       { name: 'Ash',       k0: '#0a0a0a', k1: '#363636', fg: '#e6e6e6' },
    parchment: { name: 'Parchment', k0: '#d6c9ad', k1: '#fdf9f0', fg: '#2b2217', hi: '#3b2a14', fgHi: '#000000', light: true },
    linen:     { name: 'Linen',     k0: '#cdd2d9', k1: '#fcfdfe', fg: '#1d232b', hi: '#1d2a3c', fgHi: '#000000', light: true }
  };
  // fonts: [id, name, the CSS list (installed fonts first, then a fallback that every computer has)]
  const SERIFS = [['classic', 'Palatino', '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif'], ['georgia', 'Georgia', 'Georgia, "Times New Roman", serif'],
    ['garamond', 'Garamond', 'Garamond, "EB Garamond", "Palatino Linotype", Georgia, serif'], ['cambria', 'Cambria', 'Cambria, Georgia, serif'],
    ['constantia', 'Constantia', 'Constantia, Georgia, serif'], ['times', 'Times', '"Times New Roman", Times, serif'],
    ['trebuchet', 'Trebuchet', '"Trebuchet MS", "Segoe UI", sans-serif'], ['plain', 'Same as text', 'var(--sans)']];
  const SANSES = [['segoe', 'Segoe UI', '"Segoe UI", system-ui, sans-serif'], ['system', 'System', 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'],
    ['verdana', 'Verdana', 'Verdana, Geneva, sans-serif'], ['tahoma', 'Tahoma', 'Tahoma, Verdana, sans-serif'], ['trebuchet', 'Trebuchet', '"Trebuchet MS", sans-serif'],
    ['calibri', 'Calibri', 'Calibri, Carlito, "Segoe UI", sans-serif'], ['arial', 'Arial', 'Arial, Helvetica, sans-serif'], ['georgia', 'Georgia', 'Georgia, serif'],
    ['mono', 'Typewriter', '"Courier New", Courier, monospace']];
  const SKEY = 'valanar-serif', TKEY = 'valanar-sans';
  // the pointer: the computer's own, or one of these, drawn in the accent colour (A) with a dark edge. Each is
  // [id, name, the arrow's SVG body, its hot spot]; over something to click it gains a glint at its corner.
  const CKEY = 'valanar-cursor', INK = '#17110a';
  const CURSORS = [
    ['system', 'Your computer’s own', '', [0, 0]],
    ['gilded', 'Gilded arrow', `<path d="M3 2.5v22l5.6-5.1 4 9 4.2-1.8-3.9-8.8 7.5-.2z" fill="A" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="M5 7v12.5l3.8-3.3" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round"/>`, [3, 3]],
    ['quill', 'Quill', `<path d="M8 8Q22 9 28.5 28.5Q12 22 8 8z" fill="#f3ead6" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M8 8l20 20" stroke="A" stroke-width="1.5" stroke-linecap="round"/><path d="M2.6 2.6l6.6 3.6-3 3z" fill="${INK}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`, [3, 3]],
    ['sword', 'Sword', `<path d="M2.8 2.8l3.8.7 12.4 12.6-2.9 2.9L3.5 6.6z" fill="#e6e9ee" stroke="${INK}" stroke-width="1.3" stroke-linejoin="round"/><path d="M13.6 21.8l8.2-8.2" stroke="${INK}" stroke-width="4.6" stroke-linecap="round"/><path d="M13.6 21.8l8.2-8.2" stroke="A" stroke-width="2.6" stroke-linecap="round"/><path d="M19.2 19.2l6 6" stroke="#4a3018" stroke-width="3.2" stroke-linecap="round"/><circle cx="26.6" cy="26.6" r="2.7" fill="A" stroke="${INK}" stroke-width="1.2"/>`, [3, 3]],
    ['wand', 'Wand', `<path d="M10 10l18 18" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/><path d="M10 10l18 18" stroke="#7a4f2a" stroke-width="2.4" stroke-linecap="round"/><path d="M6 .6l1.5 3.9 3.9 1.5-3.9 1.5L6 11.4 4.5 7.5.6 6l3.9-1.5z" fill="A" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`, [6, 6]],
    ['gem', 'Crystal', `<path d="M3 3l18.5 6.2-7.2 5.1-5.1 7.2z" fill="A" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/><path d="M3 3l11.3 11.3M21.5 9.2L9.2 21.5" stroke="${INK}" stroke-opacity=".45" stroke-width="1"/><path d="M5.6 5.6l6.4 2.3" stroke="#fff" stroke-opacity=".7" stroke-width="1.2" stroke-linecap="round"/>`, [3, 3]]
  ];
  const GLINT = `<path d="M25.5 1.5l1.3 4 4 1.3-4 1.3-1.3 4-1.3-4-4-1.3 4-1.3z" fill="A" stroke="${INK}" stroke-width=".8" stroke-linejoin="round"/>`;
  let shownAccent = DEF;
  const curOf = () => { const id = load(CKEY, 'system'); return CURSORS.find(c => c[0] === id) || CURSORS[0]; };
  const curUrl = (c, glint) => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${(c[2] + (glint ? GLINT : '')).replace(/"A"/g, `"${shownAccent}"`)}</svg>`) + `") ${c[3][0]} ${c[3][1]}`;
  // the CSS cursor for a kind ('default' or 'pointer' become the chosen ones; the rest stay as they are)
  function cursorFor(kind) {
    const c = curOf(); if (c[0] === 'system') return kind;
    if (kind === '' || kind === 'default' || kind === 'auto' || kind === 'inherit' || kind == null) return curUrl(c, false) + ', default';
    if (kind === 'pointer') return curUrl(c, true) + ', pointer';
    return kind;
  }
  function applyCursor() {
    let st = document.getElementById('cursorCss');
    const c = curOf();
    if (c[0] === 'system') { if (st) st.remove(); window.dispatchEvent(new Event('valanar-cursor')); return; }
    if (!st) { st = document.createElement('style'); st.id = 'cursorCss'; (document.head || document.documentElement).append(st); }
    const A = cursorFor('default'), P = cursorFor('pointer');
    // the page's own arrow everywhere; the glinting one over anything to click (but not what can't be clicked now);
    // text boxes keep their I-beam, and the maps their own cursors for dragging and drawing
    st.textContent = `html, body { cursor: ${A}; }
:is(a[href], button, select, summary, label, [role=button], [role=tab], [onclick], .btn, .tool, input:is([type=checkbox], [type=radio], [type=range], [type=color], [type=button], [type=submit], [type=file])):not(:disabled):not([aria-disabled=true]) { cursor: ${P} !important; }
:is(input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=button]):not([type=submit]):not([type=file]), textarea, [contenteditable=""], [contenteditable=true]) { cursor: text; }
html .leaflet-container, html .leaflet-grab { cursor: ${A}; }
html .leaflet-interactive, html .leaflet-marker-icon { cursor: ${P}; }
html:root { --cur-ring: ${A}; --cur-ringhot: ${P}; }`;   /* (the world map's own: its ring becomes the chosen pointer; its pencil, I-beam and hands stay) */
    window.dispatchEvent(new Event('valanar-cursor'));
  }
  // for canvases that set their own (the tabletop's): style.cursor = 'pointer' and the like become the chosen ones.
  // (Watched rather than intercepted: a browser's style object can't be wrapped everywhere.)
  window.ValanarCursor = { of: cursorFor, hook(el) {
    let kind = null, made = null;
    const fix = () => {
      const v = el.style.cursor;
      if (made && v === made) return;   // (ours)
      kind = v; const w = cursorFor(v || 'default');
      if (w !== v && !(v === '' && w === 'default')) { el.style.cursor = w; made = el.style.cursor; } else made = null;   // (as the browser writes it back)
    };
    new MutationObserver(fix).observe(el, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener('valanar-cursor', () => { if (made && el.style.cursor === made) { made = null; el.style.cursor = kind || ''; } fix(); });
    fix();
  } };
  const store = (k, v, def) => { try { if (!v || v === def) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* not kept */ } };
  const load = (k, def) => { try { return localStorage.getItem(k) || def; } catch (e) { return def; } };
  const get = () => load(KEY, DEF);
  const getBase = () => (BASES[load(BKEY, BDEF)] ? load(BKEY, BDEF) : BDEF);
  const rgb = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const hex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
  const lum = c => { const [r, g, b] = rgb(c); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; };
  // dark text sits on the accent, and the accent is text on the bars: on a dark theme a colour picked too dark is
  // lightened until it reads, on a light theme one too light is darkened
  function readable(c) {
    if (!/^#[0-9a-f]{6}$/i.test(c)) c = DEF;
    let t = 0;
    if (BASES[getBase()].light) { while (lum(mix(c, '#000000', t)) > 0.46 && t < 0.9) t += 0.05; return mix(c, '#000000', t); }
    while (lum(mix(c, '#ffffff', t)) < 0.5 && t < 0.9) t += 0.05; return mix(c, '#ffffff', t);
  }
  function applyBase(id) {
    const b = BASES[id] || BASES[BDEF], s = document.documentElement.style;
    s.setProperty('--k0', b.k0); s.setProperty('--k1', b.k1); s.setProperty('--fg', b.fg);
    s.setProperty('--hi', b.hi || '#ffffff'); s.setProperty('--fg-hi', b.fgHi || '#ffffff');
    document.documentElement.dataset.base = b.light ? 'light' : 'dark';
    s.colorScheme = b.light ? 'light' : 'dark';
  }
  function apply(c) {
    c = readable(c);
    const s = document.documentElement.style;
    s.setProperty('--gold', c); s.setProperty('--gold-dark', mix(c, '#000000', 0.25)); s.setProperty('--gold-light', mix(c, '#ffffff', 0.4));
    if (c !== shownAccent) { shownAccent = c; if (curOf()[0] !== 'system') applyCursor(); }
    return c;
  }
  function set(c) {
    store(KEY, c, DEF); const shown = apply(c || DEF);
    // the accent you pick is also your colour at the table: your token highlight, chat, pings and rulers
    try { fetch('/api/me/color', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ color: shown }) }).catch(() => {}); } catch (e) { /* offline */ }
  }
  function setBase(id) { store(BKEY, id, BDEF); applyBase(id); apply(get()); }
  const fontOf = (list, id) => (list.find(f => f[0] === id) || list[0]);
  function applyFonts() {
    const s = document.documentElement.style, se = load(SKEY, 'classic'), sa = load(TKEY, 'segoe');
    // (the defaults stay the stylesheets' own: nothing set)
    if (se === 'classic') s.removeProperty('--serif'); else s.setProperty('--serif', fontOf(SERIFS, se)[2]);
    if (sa === 'segoe') s.removeProperty('--sans'); else s.setProperty('--sans', fontOf(SANSES, sa)[2]);
  }
  const setFont = (which, id) => { store(which === 'serif' ? SKEY : TKEY, id, which === 'serif' ? 'classic' : 'segoe'); applyFonts(); };
  applyBase(getBase()); apply(get()); applyFonts(); applyCursor();
  window.addEventListener('storage', e => { if (e.key === KEY || e.key === BKEY) { applyBase(getBase()); apply(get()); } if (e.key === SKEY || e.key === TKEY) applyFonts(); if (e.key === CKEY) applyCursor(); if (e.key === RKEY) rail(); });   // another tab changed it

  // the palette button, next to the full-screen one in the top bar
  function button() {
    if (!document.getElementById('accentCss')) {
      const st = document.createElement('style'); st.id = 'accentCss';
      st.textContent = `.accentpop { position: fixed; z-index: 10000; width: 232px; padding: 10px 12px 12px; background: color-mix(in srgb, var(--k1) 50%, var(--k0)); color: var(--fg); border: 1px solid color-mix(in srgb, var(--fg) 18%, transparent); border-radius: 6px; box-shadow: 0 6px 20px rgba(0,0,0,.45); font: 13px 'Segoe UI', system-ui, sans-serif; }
.accentpop b { display: block; font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: color-mix(in srgb, var(--fg) 65%, transparent); margin: 0 0 8px; }
.accentpop b + .sw + b { margin-top: 14px; }
.accentpop .sw { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.accentpop .sw button { width: 30px; height: 30px; justify-self: center; border-radius: 50%; border: 2px solid rgba(0,0,0,.35); cursor: pointer; padding: 0; }
.accentpop .sw.bases button { width: auto; justify-self: stretch; border-radius: 6px; height: 34px; font: 600 9.5px/1 'Segoe UI', system-ui, sans-serif; letter-spacing: .02em; display: flex; align-items: flex-end; justify-content: center; padding-bottom: 4px; }
.accentpop .sw button.on { box-shadow: 0 0 0 2px var(--fg); }
.accentpop b.curb { margin-top: 14px; }
.accentpop .sw.curs { grid-template-columns: repeat(6, 1fr); gap: 5px; }
.accentpop .sw.curs button { width: 32px; height: 32px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--fg) 20%, transparent); background: color-mix(in srgb, var(--k0) 70%, #000); display: grid; place-items: center; }
.accentpop label { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; }
.accentpop .fonts { display: grid; grid-template-columns: auto 1fr; gap: 6px 10px; align-items: center; margin-top: 14px; }
.accentpop .fonts span { color: color-mix(in srgb, var(--fg) 65%, transparent); }
.accentpop .fonts select { width: 100%; padding: 4px 6px; border-radius: 4px; border: 1px solid color-mix(in srgb, var(--fg) 22%, transparent); background: var(--k0); color: var(--fg); font: 13px var(--sans); }
.accentpop input { width: 44px; height: 26px; border: 0; padding: 0; background: none; cursor: pointer; }`;
      document.head.append(st);
    }
    const fs = document.getElementById('fsBtn');
    if (!fs || document.getElementById('accentBtn')) return;
    const b = document.createElement('button');
    b.id = 'accentBtn'; b.className = 'fsbtn'; b.title = 'How it looks for you: theme, accent colour and fonts';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.8 1.6-1.6 0-.5-.2-.8-.5-1.2-.3-.4-.5-.7-.5-1.2 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5c0-4-4-7.4-9-7.4z"/><circle cx="7.5" cy="11" r="1" fill="currentColor"/><circle cx="10" cy="7" r="1" fill="currentColor"/><circle cx="15" cy="7" r="1" fill="currentColor"/></svg>';
    fs.parentNode.insertBefore(b, fs);
    let pop = null;
    const close = () => { if (pop) { pop.remove(); pop = null; document.removeEventListener('pointerdown', away, true); } };
    const away = e => { if (pop && !pop.contains(e.target) && e.target !== b && !b.contains(e.target)) close(); };
    b.addEventListener('click', () => {
      if (pop) return close();
      pop = document.createElement('div'); pop.className = 'accentpop';
      const draw = () => {
        const now = get().toLowerCase(), base = getBase();
        pop.innerHTML = '<b>Theme</b><div class="sw bases"></div><b>Accent colour</b><div class="sw acc"></div><label>Your own <input type="color"></label><div class="fonts"><span>Headings</span><select class="fse"></select><span>Text</span><select class="fsa"></select></div><b class="curb">Pointer</b><div class="sw curs"></div>';
        const fillF = (sel, list, cur, which) => { for (const [id, name, css] of list) { const o = document.createElement('option'); o.value = id; o.textContent = name; o.style.fontFamily = css.startsWith('var(') ? '' : css; if (id === cur) o.selected = true; sel.append(o); } sel.onchange = () => setFont(which, sel.value); };
        fillF(pop.querySelector('.fse'), SERIFS, load(SKEY, 'classic'), 'serif'); fillF(pop.querySelector('.fsa'), SANSES, load(TKEY, 'segoe'), 'sans');
        const bs = pop.querySelector('.bases');
        for (const [id, t] of Object.entries(BASES)) {
          const x = document.createElement('button'); x.title = t.name + (t.light ? ' (light)' : ''); x.textContent = t.name;
          x.style.background = `linear-gradient(160deg, ${t.k1} 0 45%, ${mix(t.k0, t.k1, 0.25)} 45%)`; x.style.color = t.fg;
          if (id === base) x.className = 'on';
          x.onclick = () => { setBase(id); draw(); }; bs.append(x);
        }
        const sw = pop.querySelector('.acc');
        for (const [c, name] of PRESETS) {
          const x = document.createElement('button'); x.title = name; x.style.background = readable(c); if (c === now) x.className = 'on';
          x.onclick = () => { set(c); draw(); }; sw.append(x);
        }
        const cs = pop.querySelector('.curs'), curNow = curOf()[0];
        for (const c of CURSORS) {
          const x = document.createElement('button'); x.title = c[1]; if (c[0] === curNow) x.className = 'on';
          x.innerHTML = c[0] === 'system' ? '<svg viewBox="0 0 32 32" width="26" height="26"><path d="M8 5v20l5-4.6 3.4 7.6 3.4-1.5-3.3-7.5h6.6z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>'
            : `<svg viewBox="0 0 32 32" width="26" height="26">${c[2].replace(/"A"/g, `"${shownAccent}"`)}</svg>`;
          x.onclick = () => { store(CKEY, c[0], 'system'); applyCursor(); draw(); }; cs.append(x);
        }
        const inp = pop.querySelector('input'); inp.value = readable(now);
        inp.oninput = () => apply(inp.value); inp.onchange = () => { set(inp.value); draw(); };
      };
      draw();
      const r = b.getBoundingClientRect();
      pop.style.top = (r.bottom + 6) + 'px'; pop.style.right = Math.max(8, innerWidth - r.right) + 'px';
      document.body.append(pop);
      document.addEventListener('pointerdown', away, true);
    });
  }
  // ───── the frame: the tool bar down the left, and the top bar in full screen
  const RKEY = 'valanar-rail';
  const CHEV = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  function rail() { document.documentElement.classList.toggle('railclosed', load(RKEY, '') === 'closed'); }
  rail();
  // (a page shown inside another — the world map as the tabletop's scene — folds and unfolds with it: one set of buttons)
  let framed = false; try { framed = window.top !== window; } catch (e) { framed = true; }
  window.addEventListener('storage', e => { if (e.key == null || String(e.key).endsWith(RKEY)) { rail(); setTimeout(() => window.dispatchEvent(new Event('resize')), 260); } });
  function railButtons() {
    if (framed || document.getElementById('railFold')) return;
    const bar = document.getElementById('tools') || document.getElementById('hotbar');   // (the tabletop's, or the map's)
    if (!bar) return;
    bar.classList.add('siderail');
    const st = document.createElement('style'); st.id = 'frameCss';
    st.textContent = `#railFold { margin-top: auto !important; margin-bottom: 8px !important; opacity: .55; }
#railFold:hover { opacity: 1; }
#railOpen { position: fixed; z-index: 2049; left: 0; top: calc(var(--bar) + 50%); transform: translateY(-50%); width: 16px; height: 56px; padding: 0; border: 1px solid var(--chrome-line, rgba(255,255,255,.15)); border-left: 0; border-radius: 0 8px 8px 0;
  background: color-mix(in srgb, var(--k1) 19.5%, var(--k0)); color: var(--fg); cursor: pointer; display: none; align-items: center; justify-content: center; opacity: .7; box-shadow: 2px 0 8px rgba(0,0,0,.35); }
#railOpen:hover { opacity: 1; width: 20px; }
#railOpen svg { width: 14px; height: 14px; }
html.railclosed #railOpen { display: flex; }
html.railclosed .siderail { visibility: hidden; }`;
    document.head.append(st);
    const fold = document.createElement('button'); fold.id = 'railFold'; fold.type = 'button'; fold.title = 'Fold the tool bar away'; fold.innerHTML = CHEV('M15 6l-6 6 6 6');
    fold.onclick = () => { store(RKEY, 'closed', ''); rail(); setTimeout(() => window.dispatchEvent(new Event('resize')), 260); };
    bar.append(fold);
    const open = document.createElement('button'); open.id = 'railOpen'; open.type = 'button'; open.title = 'Show the tool bar'; open.innerHTML = CHEV('M9 6l6 6-6 6');
    open.onclick = () => { store(RKEY, '', ''); rail(); setTimeout(() => window.dispatchEvent(new Event('resize')), 260); };
    document.body.append(open);
  }
  // full screen: the top bar out of the way; the pointer at the top edge brings it back while it's over it
  function fullscreenBar() {
    const html = document.documentElement;
    const on = () => { const fs = !!document.fullscreenElement; html.classList.toggle('fsauto', fs); if (!fs) html.classList.remove('barpeek'); setTimeout(() => window.dispatchEvent(new Event('resize')), 260); };
    document.addEventListener('fullscreenchange', on);
    document.addEventListener('pointermove', e => {
      if (!html.classList.contains('fsauto')) return;
      const bar = document.getElementById('topbar'), h = bar ? bar.offsetHeight : 48;
      if (e.clientY <= 4) html.classList.add('barpeek');
      else if (e.clientY > h + 24 && !(document.querySelector('.accentpop'))) html.classList.remove('barpeek');
    }, { passive: true });
  }
  // in the desktop app (desktop/preload.js): a way back to its main menu, at the left of the top bar's buttons
  function menuButton() {
    const D = window.desktop, fs = document.getElementById('accentBtn') || document.getElementById('fsBtn');
    if (!D || !D.mainMenu || !fs || document.getElementById('mainMenuBtn')) return;
    const b = document.createElement('button');
    b.id = 'mainMenuBtn'; b.className = 'fsbtn'; b.title = 'Main menu: other worlds, and where this one opens (Ctrl+Shift+M)';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h5v-6h4v6h5V10"/></svg>';
    b.onclick = () => D.mainMenu();
    fs.parentNode.insertBefore(b, fs);
  }
  const ready = () => { button(); menuButton(); railButtons(); fullscreenBar(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
  window.ValanarTheme = { set, get, apply, setBase, getBase, bases: BASES, setFont, serifs: SERIFS, sanses: SANSES };
})();
