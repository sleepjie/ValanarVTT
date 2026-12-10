/* A new world's first-time setup, and the Guide that follows it. For the admin (the GM) only.
 *
 * The setup opens by itself while the server says setup is 'pending' (a brand-new world: a fresh site, or a world made
 * in the desktop app), and again from Admin › Setup and the guide. It asks what the GM already has, and brings it in:
 *   1. how much of a world they have          (shapes what's suggested next)
 *   2. its name and tagline
 *   3. the example world: keep it to learn from, or clear it away
 *   4. the map: their own picture (cut into tiles here in the browser and sent to the server), a blank parchment, or later
 *   5. their lore: Word, Markdown, Obsidian (a .zip), Google Docs
 *   6. how years are written ("312 AR"), so dates in any page land on the Timeline
 *   7. which parts of the site they'll use (the Library, the Observatory, the tabletop)
 * Then the Guide: a short checklist in the corner, each step explaining one part of the format with a "Show me".
 */
'use strict';
(function () {
  const S = window.VALANAR_SERVER || {};
  const api = (url, opts) => fetch('/api/site' + url, Object.assign({ credentials: 'same-origin' }, opts)).then(async r => {
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j;
  });
  const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) put(el, k.nodeType ? k : String(k));
    return el;
  }
  // (adding children: null and false are left out, as in h)
  const put = (el, ...k) => el.append(...k.flat().filter(x => x != null && x !== false));
  const fill = (el, ...k) => { el.replaceChildren(); put(el, ...k); };
  const toast = (msg, bad) => { const t = h('div', { class: 'sg-toast' + (bad ? ' bad' : '') }, msg); document.body.append(t); setTimeout(() => t.remove(), 3600); };
  const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window */ } } };
  const sections = Object.assign({ library: true, observatory: true, tabletop: true }, S.sections || {});

  // the parts of the site a world doesn't use are left out of the top bar (for everyone)
  function applySections() {
    const hide = (sel, off) => { const el = document.querySelector(sel); if (el) el.hidden = !!off; };
    hide('#views [data-view="library"]', !sections.library);
    hide('#views [data-view="observatory"]', !sections.observatory);
    hide('#tableLink', !sections.tabletop);
  }
  applySections();
  if (!S.admin) return;

  const css = `
  .sg-back { position: fixed; inset: 0; z-index: 9000; background: rgba(6,7,9,.72); display: flex; align-items: center; justify-content: center; backdrop-filter: blur(3px); }
  .sg { width: min(880px, 95vw); height: min(640px, 92vh); display: grid; grid-template-columns: 210px 1fr; background: color-mix(in srgb, var(--k1) 38%, var(--k0)); color: var(--fg);
    border: 1px solid var(--chrome-line); border-radius: 10px; box-shadow: 0 24px 80px rgba(0,0,0,.6); overflow: hidden; font: 14px/1.5 var(--sans); }
  .sg.one { grid-template-columns: 1fr; width: min(680px, 95vw); }
  .sg-steps { background: color-mix(in srgb, var(--k1) 18%, var(--k0)); border-right: 1px solid var(--chrome-line); padding: 22px 0; display: flex; flex-direction: column; }
  .sg-steps .ttl { font: 600 19px var(--serif); padding: 0 20px 14px; color: var(--gold-light); }
  .sg-steps button { all: unset; display: flex; gap: 10px; align-items: center; padding: 7px 20px; color: color-mix(in srgb, var(--fg) 55%, transparent); cursor: pointer; }
  .sg-steps button:hover { color: var(--fg); }
  .sg-steps button .n { width: 20px; height: 20px; border-radius: 50%; border: 1px solid currentColor; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; flex: none; }
  .sg-steps button.done .n { background: var(--gold-dark); border-color: var(--gold-dark); color: var(--k0); }
  .sg-steps button.on { color: var(--fg-hi); background: color-mix(in srgb, var(--gold) 12%, transparent); box-shadow: inset 3px 0 var(--gold); }
  .sg-steps .grow { flex: 1; }
  .sg-steps .later { padding: 7px 20px; font-size: 12px; }
  .sg-main { display: flex; flex-direction: column; min-height: 0; }
  .sg-body { flex: 1; overflow: auto; padding: 30px 36px 16px; }
  .sg-body h2 { font: 600 26px/1.2 var(--serif); margin: 0 0 6px; color: var(--fg-hi); }
  .sg-body .lead { color: color-mix(in srgb, var(--fg) 75%, transparent); margin: 0 0 20px; max-width: 56ch; }
  .sg-body h4 { margin: 18px 0 6px; font-size: 13px; letter-spacing: .04em; text-transform: uppercase; color: var(--gold); }
  .sg-body p { margin: 0 0 10px; max-width: 60ch; }
  .sg-body code, .sg-guide code { background: rgba(0,0,0,.3); padding: 1px 5px; border-radius: 3px; font-size: 12.5px; }
  .sg-body pre { background: rgba(0,0,0,.3); padding: 10px 12px; border-radius: 6px; font-size: 12.5px; overflow: auto; margin: 6px 0 12px; }
  .sg-foot { display: flex; gap: 10px; align-items: center; padding: 14px 36px; border-top: 1px solid var(--chrome-line); }
  .sg-foot .grow { flex: 1; }
  .sg a { color: var(--gold-light); }
  .sg-btn { all: unset; box-sizing: border-box; height: 36px; padding: 0 16px; border-radius: 6px; border: 1px solid var(--chrome-line); cursor: pointer; display: inline-flex; align-items: center; gap: 8px; color: var(--fg); }
  .sg-btn:hover { border-color: var(--gold); }
  .sg-btn.go { background: var(--gold); color: #1b1408; border-color: var(--gold); font-weight: 600; }
  .sg-btn.go:hover { background: var(--gold-light); }
  .sg-btn[disabled] { opacity: .45; pointer-events: none; }
  .sg-btn.quiet { border-color: transparent; color: color-mix(in srgb, var(--fg) 65%, transparent); }
  .sg-choices { display: grid; gap: 10px; }
  .sg-choice { all: unset; box-sizing: border-box; display: grid; grid-template-columns: 34px 1fr; gap: 2px 12px; padding: 14px 16px; border: 1px solid var(--chrome-line); border-radius: 8px; cursor: pointer; background: rgba(255,255,255,.025); }
  .sg-choice:hover { border-color: color-mix(in srgb, var(--gold) 60%, transparent); }
  .sg-choice.on { border-color: var(--gold); background: color-mix(in srgb, var(--gold) 10%, transparent); }
  .sg-choice .ic { grid-row: span 2; font-size: 24px; line-height: 1; align-self: center; text-align: center; }
  .sg-choice b { font: 600 16px var(--serif); color: var(--fg-hi); }
  .sg-choice span { color: color-mix(in srgb, var(--fg) 68%, transparent); font-size: 13px; }
  .sg-field { display: grid; gap: 4px; margin: 0 0 14px; max-width: 440px; }
  .sg-field > span { font-size: 12.5px; color: color-mix(in srgb, var(--fg) 70%, transparent); }
  .sg input[type=text], .sg input:not([type]) { height: 36px; padding: 0 10px; border-radius: 6px; border: 1px solid var(--chrome-line); background: rgba(0,0,0,.25); color: var(--fg-hi); font: 15px var(--sans); }
  .sg input.big { font: 600 20px var(--serif); height: 44px; }
  .sg input:focus { outline: none; border-color: var(--gold); }
  .sg-eras { display: grid; grid-template-columns: auto 90px 1fr; gap: 8px 10px; align-items: center; max-width: 560px; }
  .sg-eras input { width: 100%; box-sizing: border-box; }
  .sg-eras .lab { font-size: 13px; color: color-mix(in srgb, var(--fg) 70%, transparent); }
  .sg-preview { margin-top: 14px; padding: 10px 14px; border-left: 3px solid var(--gold); background: rgba(0,0,0,.2); max-width: 540px; }
  .sg-checks label { display: grid; grid-template-columns: 22px 1fr; gap: 2px 10px; padding: 10px 0; border-bottom: 1px solid var(--chrome-line); cursor: pointer; max-width: 560px; }
  .sg-checks label b { color: var(--fg-hi); }
  .sg-checks label span { grid-column: 2; font-size: 13px; color: color-mix(in srgb, var(--fg) 68%, transparent); }
  .sg-checks input { margin-top: 4px; accent-color: var(--gold); }
  .sg-drop { border: 1.5px dashed color-mix(in srgb, var(--gold) 55%, transparent); border-radius: 8px; padding: 22px; text-align: center; cursor: pointer; max-width: 560px; }
  .sg-drop:hover, .sg-drop.over { background: color-mix(in srgb, var(--gold) 8%, transparent); }
  .sg-drop b { display: block; color: var(--fg-hi); font-size: 15px; margin-bottom: 2px; }
  .sg-drop span { font-size: 13px; color: color-mix(in srgb, var(--fg) 65%, transparent); }
  .sg-bar { height: 8px; border-radius: 4px; background: rgba(0,0,0,.35); overflow: hidden; max-width: 560px; margin: 10px 0 4px; }
  .sg-bar i { display: block; height: 100%; width: 0; background: var(--gold); transition: width .2s; }
  .sg-log { list-style: none; padding: 0; margin: 10px 0; max-width: 560px; font-size: 13px; }
  .sg-log li { padding: 3px 0; } .sg-log li.bad { color: #e8907f; } .sg-log li.ok::before { content: '✓ '; color: var(--gold); }
  .sg-thumb { max-width: 260px; max-height: 150px; border-radius: 6px; border: 1px solid var(--chrome-line); display: block; margin: 8px 0; background: repeating-conic-gradient(#555 0 25%, #444 0 50%) 0 0/16px 16px; }
  .sg-note { font-size: 13px; color: color-mix(in srgb, var(--fg) 65%, transparent); }
  .sg-warn { color: #f0c36b; font-size: 13px; }
  .sg-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin: 8px 0; }
  .sg-toast { position: fixed; z-index: 9999; bottom: 24px; left: 50%; transform: translateX(-50%); background: var(--k0); color: var(--fg); border: 1px solid var(--chrome-line); padding: 9px 16px; border-radius: 6px; font: 14px var(--sans); }
  .sg-toast.bad { border-color: #b4483a; }
  /* the Guide */
  .sg-guide { position: fixed; z-index: 8000; right: 62px; bottom: 16px; width: 340px; max-height: min(560px, calc(100vh - 110px)); display: flex; flex-direction: column;
    background: color-mix(in srgb, var(--k1) 38%, var(--k0)); color: var(--fg); border: 1px solid var(--chrome-line); border-radius: 10px; box-shadow: 0 14px 50px rgba(0,0,0,.55); font: 13.5px/1.5 var(--sans); }
  .sg-guide header { display: flex; align-items: center; gap: 8px; padding: 12px 14px 10px; border-bottom: 1px solid var(--chrome-line); }
  .sg-guide header b { font: 600 17px var(--serif); color: var(--gold-light); flex: 1; }
  .sg-guide header button { all: unset; cursor: pointer; padding: 2px 6px; color: color-mix(in srgb, var(--fg) 60%, transparent); }
  .sg-guide header button:hover { color: var(--fg-hi); }
  .sg-guide .meter { height: 3px; background: rgba(0,0,0,.35); } .sg-guide .meter i { display: block; height: 100%; background: var(--gold); }
  .sg-guide ol { list-style: none; margin: 0; padding: 6px 0; overflow: auto; }
  .sg-guide li > .it { all: unset; box-sizing: border-box; width: 100%; display: flex; gap: 10px; align-items: center; padding: 7px 14px; cursor: pointer; }
  .sg-guide li > .it:hover { background: rgba(255,255,255,.04); }
  .sg-guide .tick { width: 18px; height: 18px; border-radius: 50%; border: 1px solid color-mix(in srgb, var(--fg) 45%, transparent); flex: none; display: inline-flex; align-items: center; justify-content: center; font-size: 11px; }
  .sg-guide li.done .tick { background: var(--gold-dark); border-color: var(--gold-dark); color: var(--k0); }
  .sg-guide li.done .nm { color: color-mix(in srgb, var(--fg) 50%, transparent); text-decoration: line-through; }
  .sg-guide .more { padding: 2px 14px 12px 42px; } .sg-guide .more p { margin: 0 0 8px; } .sg-guide .more pre { background: rgba(0,0,0,.3); padding: 8px 10px; border-radius: 6px; font-size: 12px; overflow: auto; margin: 0 0 8px; white-space: pre-wrap; }
  .sg-guide .more .sg-row { margin: 4px 0 0; } .sg-guide .sg-btn { height: 30px; padding: 0 12px; font-size: 13px; }
  .sg-pill { all: unset; position: fixed; z-index: 8000; right: 62px; bottom: 16px; cursor: pointer; padding: 7px 14px; border-radius: 18px; background: color-mix(in srgb, var(--k1) 40%, var(--k0)); color: var(--gold-light);
    border: 1px solid color-mix(in srgb, var(--gold) 50%, transparent); font: 600 13px var(--sans); box-shadow: 0 6px 24px rgba(0,0,0,.4); }
  .sg-spot { outline: 2px solid var(--gold) !important; outline-offset: 3px; animation: sgspot 1s ease-in-out 6; border-radius: 4px; }
  @keyframes sgspot { 50% { outline-color: transparent; } }
  @media (max-width: 640px) { .sg { grid-template-columns: 1fr; } .sg-steps { display: none; } .sg-body { padding: 22px 18px 10px; } .sg-foot { padding: 12px 18px; } .sg-guide { left: 10px; right: 10px; width: auto; } }
  `;
  document.head.append(h('style', null, css));

  // ───────────────────────── cutting a map picture into tiles, here in the browser ─────────────────────────
  // The same layout as tools/make_tiles.py: tiles/<zoom>/<row>/<column>.webp, 256 pixels, the top zoom at full size.
  const TILE = 256;
  // The work itself, written to run either in a worker (off the page's own thread, so the map animating behind the
  // setup doesn't slow it down) or, in browsers without OffscreenCanvas, on the page. o: { base (the site's address),
  // canvas(w, h), blob(canvas, type, quality), progress(fraction) }.
  async function tiler(src, w, hh, o) {
    const TILE = 256;
    const post = (url, body) => fetch(o.base + '/api/site' + url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; });
    const b64 = async blob => { const u = new Uint8Array(await blob.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 0x8000) t += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(t); };
    const pc = o.canvas(2, 2); pc.getContext('2d').fillRect(0, 0, 1, 1);
    const probe = await o.blob(pc, 'image/webp', 0.9);
    const ext = probe && probe.type === 'image/webp' ? '.webp' : '.png', type = ext === '.webp' ? 'image/webp' : 'image/png';   // (.png where .webp can't be made)
    const top = Math.max(0, Math.ceil(Math.log2(Math.max(w, hh) / TILE)));
    let total = 0; for (let z = 0; z <= top; z++) { const k = 2 ** (z - top); total += Math.ceil(Math.max(1, Math.round(w * k)) / TILE) * Math.ceil(Math.max(1, Math.round(hh * k)) / TILE); }
    await post('/admin/map/begin', {});
    let done = 0, batch = [], from = src;
    const send = async () => { if (!batch.length) return; const b = await Promise.all(batch); batch = []; await post('/admin/map/tiles', { ext, tiles: b }); };
    for (let z = top; z >= 0; z--) {
      const k = 2 ** (z - top), lw = Math.max(1, Math.round(w * k)), lh = Math.max(1, Math.round(hh * k));
      // levels small enough get their own picture, halved from the one above (sharper than shrinking the whole map at once)
      if (z < top && lw * lh <= 40e6) {
        const c = o.canvas(lw, lh), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(from, 0, 0, lw, lh);
        if (from !== src) from.width = from.height = 0;
        from = c;
      }
      const per = from === src ? TILE / k : TILE;   // a tile's size in its source's pixels (a level's own picture is at its size)
      const cols = Math.ceil(lw / TILE), rows = Math.ceil(lh / TILE);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const c = o.canvas(TILE, TILE), g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.drawImage(from, x * per, y * per, per, per, 0, 0, TILE, TILE);
        batch.push(o.blob(c, type, 0.9).then(b64).then(d => [z, x, y, d]));
        if (batch.length >= 32) await send();
        o.progress(++done / total);
      }
    }
    await send();
    // the land mask, from the picture's transparency (1 pixel per 8, white = land); none if it has next to no clear pixels
    const m = o.canvas(Math.max(1, Math.floor(w / 8)), Math.max(1, Math.floor(hh / 8))), mg = m.getContext('2d', { willReadFrequently: true });
    mg.imageSmoothingQuality = 'high'; mg.drawImage(src, 0, 0, m.width, m.height);
    const d = mg.getImageData(0, 0, m.width, m.height); let see = 0;
    for (let i = 0; i < d.data.length; i += 4) { const a = d.data[i + 3]; if (a < 250) see++; d.data[i] = d.data[i + 1] = d.data[i + 2] = a; d.data[i + 3] = 255; }
    let land = null;
    if (see > d.data.length / 4 * 0.002) { mg.putImageData(d, 0, 0); land = await b64(await o.blob(m, 'image/png')); }
    return post('/admin/map/finish', { width: w, height: hh, ext, transparent: !!land, land });
  }
  async function cutTiles(src, w, hh, progress) {
    const base = location.origin;
    if (typeof OffscreenCanvas === 'function' && OffscreenCanvas.prototype.convertToBlob && typeof Worker === 'function') {
      const bmp = src instanceof ImageBitmap ? src : await createImageBitmap(src);
      const code = `${tiler.toString()}
        onmessage = async e => { const { bmp, w, h, base } = e.data;
          try { postMessage({ done: await tiler(bmp, w, h, { base, canvas: (a, b) => new OffscreenCanvas(a, b), blob: (c, type, quality) => c.convertToBlob({ type, quality }), progress: f => postMessage({ p: f }) }) }); }
          catch (err) { postMessage({ error: String(err && err.message || err) }); } };`;
      const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      return new Promise((ok, bad) => {
        const wk = new Worker(url);
        const end = () => { wk.terminate(); URL.revokeObjectURL(url); };
        wk.onmessage = e => { if (e.data.p != null) progress(e.data.p); else if (e.data.error) { end(); bad(new Error(e.data.error)); } else { end(); ok(e.data.done); } };
        wk.onerror = e => { end(); bad(new Error(e.message || 'the tiling stopped')); };
        wk.postMessage({ bmp, w, h: hh, base }, [bmp]);
      });
    }
    return tiler(src, w, hh, { base, progress,
      canvas: (a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; },
      blob: (c, type, q) => new Promise(ok => c.toBlob(ok, type, q)) });
  }
  // a blank map: parchment, for a world with no map yet (it can be drawn on with names, borders and places)
  function parchment(w, hh) {
    const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d');
    g.fillStyle = '#eddcb2'; g.fillRect(0, 0, w, hh);
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w, y = rnd() * hh, r = (0.04 + rnd() * 0.22) * Math.max(w, hh), dark = rnd() < 0.55;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, dark ? 'rgba(170,120,50,0.06)' : 'rgba(255,250,232,0.12)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const v = g.createRadialGradient(w / 2, hh / 2, Math.min(w, hh) * 0.3, w / 2, hh / 2, Math.max(w, hh) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(140,95,35,0.28)'); g.fillStyle = v; g.fillRect(0, 0, w, hh);
    // a fine grain, drawn small and laid over the whole sheet
    const n = document.createElement('canvas'); n.width = n.height = 256; const ng = n.getContext('2d'), d = ng.createImageData(256, 256);
    for (let i = 0; i < d.data.length; i += 4) { const t = rnd(); d.data[i] = 120 + t * 135; d.data[i + 1] = 90 + t * 150; d.data[i + 2] = 50 + t * 150; d.data[i + 3] = 9; }
    ng.putImageData(d, 0, 0); g.fillStyle = g.createPattern(n, 'repeat'); g.fillRect(0, 0, w, hh);
    return c;
  }

  // ───────────────────────── the setup ─────────────────────────
  const KEY = 'valanar-setup';
  const eraOf = () => { const E = (S.eras || []).filter(e => e && e.abbr); const down = E.find(e => e.count === 'down'), up = E.find(e => e.count !== 'down');
    return { now: up ? up.abbr : 'AR', nowName: up ? up.name : 'After the Reckoning', before: down ? down.abbr : 'BR', beforeName: down ? down.name : 'Before the Reckoning' }; };
  let back = null;
  function open(only) {
    if (back) back.remove();
    const st = Object.assign({ have: '', name: S.siteName || '', tagline: S.tagline || '', example: '', map: '', mapDone: false, lore: '', imported: [],
      eras: eraOf(), sections: Object.assign({}, sections), at: 0 }, only ? {} : store.get(KEY, {}));
    const save = () => { if (!only) store.set(KEY, st); };
    const busy = { on: false };

    const STEPS = [
      { id: 'have', title: 'Your world', draw: stepHave },
      { id: 'name', title: 'Its name', draw: stepName },
      { id: 'example', title: 'The example', draw: stepExample },
      { id: 'map', title: 'The map', draw: stepMap },
      { id: 'lore', title: 'Your lore', draw: stepLore },
      { id: 'years', title: 'Years and dates', draw: stepYears },
      { id: 'parts', title: 'What you’ll use', draw: stepParts },
      { id: 'done', title: 'Ready', draw: stepDone }
    ];
    const steps = only ? STEPS.filter(s => s.id === only) : STEPS;
    if (st.at >= steps.length) st.at = 0;

    const list = h('div', { class: 'sg-steps' }), body = h('div', { class: 'sg-body' }), foot = h('div', { class: 'sg-foot' });
    const box = h('div', { class: 'sg' + (only ? ' one' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Set up your world' }, only ? null : list, h('div', { class: 'sg-main' }, body, foot));
    back = h('div', { class: 'sg-back' }, box);
    document.body.append(back);

    function close() { if (busy.on && !confirm('The map is still being sent. Stop?')) return; back.remove(); back = null; }
    async function finish() {
      busy.on = true;
      try {
        await api('/admin/settings', json('POST', { siteName: st.name.trim() || S.siteName, tagline: st.tagline.trim(), setup: 'done', sections: st.sections }));
        store.set(KEY, null);
        const g = store.get('valanar-guide', {}); g.open = true; g.hidden = false; g.have = st.have; g.done = Object.assign({}, g.done, st.mapDone ? { map: true } : null, st.imported.length ? { page: true } : null); store.set('valanar-guide', g);
        location.hash = '#/map'; location.reload();
      } catch (e) { busy.on = false; toast(e.message, true); }
    }
    async function later() { try { sessionStorage.setItem('valanar-setup-later', '1'); } catch (e) { /* fine */ } close(); }
    async function skip() {
      if (!confirm('Skip the setup? You can run it again any time from Admin.')) return;
      try { await api('/admin/settings', json('POST', { setup: 'done' })); store.set(KEY, null); back.remove(); back = null; } catch (e) { toast(e.message, true); }
    }

    function go(i) { st.at = Math.max(0, Math.min(steps.length - 1, i)); save(); draw(); }
    function draw() {
      const step = steps[st.at];
      if (!only) fill(list, h('div', { class: 'ttl' }, 'A new world'),
        ...steps.map((s, i) => h('button', { class: (i === st.at ? 'on ' : '') + (i < st.at ? 'done' : ''), onclick: () => { if (!busy.on) go(i); } }, h('span', { class: 'n' }, i < st.at ? '✓' : i + 1), s.title)),
        h('div', { class: 'grow' }),
        h('button', { class: 'later', onclick: later, title: 'Close this; it opens again next time' }, 'Finish later'),
        h('button', { class: 'later', onclick: skip, title: 'I’ll set things up myself' }, 'Skip the setup'));
      fill(body); fill(foot);
      const nav = { next: null, nextLabel: 'Next', canNext: () => true };
      step.draw(body, nav);
      const nextBtn = h('button', { class: 'sg-btn go', onclick: async () => {
        if (busy.on) return;
        if (nav.next) { busy.on = true; nextBtn.setAttribute('disabled', ''); try { if (await nav.next() === false) return; } catch (e) { toast(e.message, true); return; } finally { busy.on = false; nextBtn.removeAttribute('disabled'); } }
        save(); if (only) { if (step.id === 'map' && st.mapDone) { location.reload(); return; } close(); return; }
        if (step.id === 'done') return finish();
        go(st.at + 1);
      } }, only ? (step.id === 'map' && st.mapDone ? 'Show the new map' : 'Close') : nav.nextLabel);
      nav.refresh = () => { if (nav.canNext()) nextBtn.removeAttribute('disabled'); else nextBtn.setAttribute('disabled', ''); if (only && step.id === 'map') nextBtn.textContent = st.mapDone ? 'Show the new map' : 'Close'; };
      put(foot, !only && st.at > 0 ? h('button', { class: 'sg-btn quiet', onclick: () => { if (!busy.on) go(st.at - 1); } }, '‹ Back') : null, h('span', { class: 'grow' }),
        only ? null : h('span', { class: 'sg-note' }, `${st.at + 1} of ${steps.length}`), nextBtn);
      nav.refresh();
      const first = body.querySelector('input.big'); if (first) first.focus();
    }
    const choices = (key, opts, onPick) => {
      const wrap = h('div', { class: 'sg-choices' });
      const paint = () => [...wrap.children].forEach((b, i) => b.classList.toggle('on', st[key] === opts[i][0]));
      for (const [v, ic, t, d] of opts) put(wrap, h('button', { class: 'sg-choice', onclick: () => { st[key] = v; paint(); save(); onPick && onPick(v); } }, h('span', { class: 'ic' }, ic), h('b', null, t), h('span', null, d)));
      paint(); return wrap;
    };

    // 1. how much of a world they have
    function stepHave(el, nav) {
      put(el, h('h2', null, 'Welcome. Let’s set up your world.'),
        h('p', { class: 'lead' }, 'A few questions, then we’ll bring in whatever you already have. Nothing here is final: every answer can be changed later, and you can stop and pick this up again any time.'),
        h('h4', null, 'Do you already have a homebrew world?'),
        choices('have', [
          ['none', '✎', 'Not yet', 'I’m starting from scratch. Show me how everything works and I’ll build as I go.'],
          ['some', '❧', 'Some of one', 'Ideas, notes, maybe a rough map. Help me get what I have in and fill in the rest.'],
          ['lots', '⚜', 'A lot of one', 'A map, pages of lore, histories. I want it all in, in one go.']
        ], v => { if (!st.example) st.example = v === 'lots' ? 'clear' : 'keep'; nav.refresh(); }));
      nav.canNext = () => !!st.have;
    }
    // 2. its name
    function stepName(el, nav) {
      const name = h('input', { class: 'big', value: st.name, placeholder: 'The name of your world', maxlength: 60, oninput: e => { st.name = e.target.value; nav.refresh(); } });
      const tag = h('input', { value: st.tagline, placeholder: 'e.g. A world wiki and atlas', maxlength: 120, oninput: e => { st.tagline = e.target.value; } });
      put(el, h('h2', null, 'What’s it called?'),
        h('p', { class: 'lead' }, st.have === 'none' ? 'A working title is fine. It goes in the top bar and the browser tab, and you can change it in Admin whenever the real name comes to you.' : 'It goes in the top bar and the browser tab, and on the invitations you send your players.'),
        h('label', { class: 'sg-field' }, h('span', null, 'Name'), name),
        h('label', { class: 'sg-field' }, h('span', null, 'A line under it (optional)'), tag));
      nav.canNext = () => !!st.name.trim();
    }
    // 3. the example
    function stepExample(el, nav) {
      put(el, h('h2', null, 'The example world'),
        h('p', { class: 'lead' }, 'Your world starts with a small example in it: a kingdom called Aldmark with a few towns and borders, some wiki pages, books in the Library and stars in the Observatory. It shows how each part of the format looks when it’s filled in.'),
        choices('example', [
          ['keep', '⌂', 'Keep it for now', 'Learn from it, poke at it, then delete pieces as your own world replaces them.'],
          ['clear', '✕', 'Clear it away', 'Start with an empty map and wiki. The help pages stay. (Deleted pages go to the Bin, and the map keeps its history, so nothing is lost for good.)']
        ], () => nav.refresh()));
      nav.canNext = () => !!st.example;
      nav.next = async () => {
        if (st.example !== 'clear' || st.cleared) return;
        const r = await api('/admin/empty-world', json('POST', {}));
        st.cleared = true; toast(`Cleared: the example’s places, ${r.pages} page${r.pages === 1 ? '' : 's'} and its stars`);
      };
    }
    // 4. the map
    function stepMap(el, nav) {
      const info = window.MAP_INFO || {};
      put(el, h('h2', null, only ? 'A new map picture' : 'Do you have a map?'),
        h('p', { class: 'lead' }, 'One picture of your whole world, at the size you want people to zoom into. Anything works: Wonderdraft, Inkarnate, Dungeondraft, Photoshop, or a drawing scanned or photographed. You can swap it for a better one later and your places stay where they are, as long as the new picture is the same size.'));
      const area = h('div');
      put(el, only ? null : choices('map', [
        ['mine', '🗺', 'Yes, I have a picture', 'Upload it here and it’s cut up for zooming.'],
        ['blank', '▭', 'Not yet: give me blank parchment', 'A plain sheet to put names, borders and places on while you work the map out.'],
        ['later', '…', 'Not yet: I’ll add one later', st.example === 'clear' ? 'The example’s map stays underneath for now (Admin › Setup has this step on its own).' : 'Keep the example’s map for now. Admin › Setup has this step on its own.']
      ], () => { drawArea(); nav.refresh(); }), area);
      if (only) st.map = 'mine';
      nav.canNext = () => !busy.on && (only || !!st.map) && (!['mine', 'blank'].includes(st.map) || st.mapDone || only);
      const bar = h('i'), barBox = h('div', { class: 'sg-bar' }, bar), msg = h('p', { class: 'sg-note' });
      const run = async (src, w, hh, label) => {
        area.querySelectorAll('.sg-btn, .sg-drop').forEach(b => b.setAttribute('disabled', ''));
        put(area, barBox, msg); busy.on = true; nav.refresh();
        const t0 = Date.now();
        try {
          await cutTiles(src, w, hh, f => { bar.style.width = (f * 100).toFixed(1) + '%'; const s = (Date.now() - t0) / 1000; msg.textContent = `Cutting ${label} into tiles… ${Math.round(f * 100)}%` + (f > 0.05 ? ` (about ${Math.max(1, Math.round(s / f - s))}s left)` : ''); });
          st.mapDone = true; save(); msg.textContent = 'Done: your map is in. ' + (only ? '' : 'You’ll see it when the setup finishes.');
        } catch (e) { msg.textContent = 'That didn’t work: ' + e.message; area.querySelectorAll('[disabled]').forEach(b => b.removeAttribute('disabled')); }
        finally { busy.on = false; nav.refresh(); if (src.close) src.close(); }
      };
      function drawArea() {
        fill(area);
        if (st.mapDone && st.map !== 'later') { put(area, h('p', { class: 'sg-note' }, '✓ Your map is in. ', h('a', { href: '#', onclick: e => { e.preventDefault(); st.mapDone = false; save(); drawArea(); nav.refresh(); } }, 'Use a different one'))); return; }
        if (st.map === 'blank') {
          const sizes = [['Small', 4096, 3072], ['Large', 8192, 6144]]; let pick = 0;
          const row = h('div', { class: 'sg-row' }, ...sizes.map((s, i) => h('label', { class: 'sg-note' }, h('input', { type: 'radio', name: 'sgsize', checked: i === 0, onchange: () => { pick = i; } }), ` ${s[0]} (${s[1]} × ${s[2]})  `)));
          put(area, h('h4', null, 'Blank parchment'), row,
            h('div', { class: 'sg-row' }, h('button', { class: 'sg-btn', onclick: () => { const [, w, hh] = sizes[pick]; run(parchment(w, hh), w, hh, 'the parchment'); } }, 'Make it')));
        }
        if (st.map === 'mine') {
          const input = h('input', { type: 'file', accept: 'image/png,image/webp,image/jpeg', hidden: true, onchange: e => pickFile(e.target.files[0]) });
          const drop = h('div', { class: 'sg-drop', onclick: () => input.click(),
            ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
            ondrop: e => { e.preventDefault(); drop.classList.remove('over'); pickFile(e.dataTransfer.files[0]); } },
            h('b', null, 'Drop your map picture here, or click to choose it'), h('span', null, 'PNG, WebP or JPEG. Big is fine.'), input);
          put(area, h('h4', null, 'Your picture'), drop,
            h('p', { class: 'sg-note' }, h('b', null, 'Tip: '), 'leave the sea transparent if you can (PNG or WebP). The site then draws a moving sea underneath and finds the coastline by itself, so borders stop at the shore.'),
            S.desktop ? h('p', { class: 'sg-note' }, 'The picture stays on this computer, in this world’s folder.') : null);
          async function pickFile(f) {
            if (!f) return;
            let bmp; try { bmp = await createImageBitmap(f); } catch (e) { toast('That picture couldn’t be opened. It may be too big for the browser: see below.', true); tooBig(); return; }
            const w = bmp.width, hh = bmp.height, url = URL.createObjectURL(f);
            const tiles = (() => { let n = 0; const top = Math.max(0, Math.ceil(Math.log2(Math.max(w, hh) / TILE))); for (let z = 0; z <= top; z++) { const k = 2 ** (z - top); n += Math.ceil(w * k / TILE) * Math.ceil(hh * k / TILE); } return n; })();
            const same = info.width === w && info.height === hh;
            fill(area, h('h4', null, 'Your picture'), h('img', { class: 'sg-thumb', src: url, alt: '' }),
              h('p', null, h('b', null, f.name), ` · ${w.toLocaleString()} × ${hh.toLocaleString()} pixels · ${tiles.toLocaleString()} tiles`),
              Math.max(w, hh) > 16384 ? h('p', { class: 'sg-warn' }, 'This is a very big picture. If the browser runs out of memory part way, use make_tiles (below) instead.') : null,
              !same && info.width && st.example !== 'clear' ? h('p', { class: 'sg-warn' }, 'It’s a different size from the map now, so places already on the map will need moving.') : null,
              h('div', { class: 'sg-row' }, h('button', { class: 'sg-btn go', onclick: () => run(bmp, w, hh, f.name) }, 'Use this map'), h('button', { class: 'sg-btn quiet', onclick: () => { bmp.close(); drawArea(); } }, 'Choose another')));
          }
          function tooBig() {
            put(area, h('p', { class: 'sg-note' }, 'For huge maps (tens of thousands of pixels across) there’s ', h('code', null, 'make_tiles.bat'), ' in the site’s folder: drag the picture onto it and it does the same job outside the browser. Then press “I’ll add one later” here.'));
          }
        }
      }
      drawArea();
    }
    // 5. lore
    function stepLore(el, nav) {
      put(el, h('h2', null, st.have === 'none' ? 'Your lore' : 'Bring in your lore'),
        h('p', { class: 'lead' }, 'The wiki holds everything you write about your world: places, people, histories, gods. Each page is a document written in Markdown, a simple way of marking headings, bold and links in plain text. Whatever you’ve written so far can come in as it is.'));
      const area = h('div'), log = h('ul', { class: 'sg-log' });
      put(el, choices('lore', [
        ['none', '✎', 'Nothing written down yet', 'I’ll write in the wiki as I go (the Guide shows how).'],
        ['docs', '📄', 'Word or Google Docs', '.docx files, or links to Google Docs. Each document becomes a page, pictures and all.'],
        ['md', '#', 'Markdown or Obsidian', '.md files, or a whole vault zipped up. Folders stay folders, and [[links]] keep working.'],
        ['other', '⋯', 'Somewhere else', 'World Anvil, Notion, OneNote, Scrivener, LegendKeeper…']
      ], () => drawArea()), area, log);
      for (const t of st.imported) put(log, h('li', { class: 'ok' }, t));
      const done = t => { st.imported.push(t); save(); put(log, h('li', { class: 'ok' }, t)); };
      const fail = t => put(log, h('li', { class: 'bad' }, t));
      async function bring(files) {
        busy.on = true; nav.refresh();
        for (const f of files) {
          const li = h('li', null, 'Reading ' + f.name + '…'); put(log, li);
          try {
            if (/\.zip$/i.test(f.name)) {
              const r = await fetch('/api/site/wiki/import-zip', { method: 'POST', credentials: 'same-origin', body: f, headers: { 'Content-Type': 'application/zip' } }).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });
              li.remove(); done(`${f.name}: ${r.made} page${r.made === 1 ? '' : 's'}${r.skipped ? ` (${r.skipped} left out: a page with that name was already there)` : ''}`);
            } else {
              const d = await api('/wiki/import?name=' + encodeURIComponent(f.name), { method: 'POST', body: f, headers: { 'Content-Type': 'application/octet-stream' } });
              await api('/wiki', json('POST', { title: d.title, folder: '', md: d.md, summary: 'Imported' }));
              li.remove(); done(`${d.title}` + (d.pictures ? ` (${d.pictures} picture${d.pictures === 1 ? '' : 's'})` : ''));
            }
          } catch (e) { li.remove(); fail(`${f.name}: ${e.message}`); }
        }
        busy.on = false; nav.refresh();
      }
      function drawArea() {
        fill(area);
        const files = (accept, label, hint) => {
          const input = h('input', { type: 'file', multiple: true, accept, hidden: true, onchange: e => { bring([...e.target.files]); e.target.value = ''; } });
          const drop = h('div', { class: 'sg-drop', onclick: () => input.click(), ondragover: e => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
            ondrop: e => { e.preventDefault(); drop.classList.remove('over'); bring([...e.dataTransfer.files]); } }, h('b', null, label), h('span', null, hint), input);
          return drop;
        };
        if (st.lore === 'docs') {
          const link = h('input', { placeholder: 'https://docs.google.com/document/d/…', style: 'flex:1;min-width:240px' });
          put(area, h('h4', null, 'Word files'), files('.docx,.doc,.txt,.md', 'Drop .docx files here, or click to choose them', 'As many as you like at once.'),
            h('h4', null, 'Google Docs'), h('p', { class: 'sg-note' }, 'Share the document as “Anyone with the link can view”, then paste the link.'),
            h('div', { class: 'sg-row' }, link, h('button', { class: 'sg-btn', onclick: async () => {
              const url = link.value.trim(); if (!url) return; busy.on = true;
              try { const d = await api('/wiki/import', json('POST', { url })); await api('/wiki', json('POST', { title: d.title, folder: '', md: d.md, summary: 'Imported', source: d.source })); done(d.title); link.value = ''; }
              catch (e) { fail(e.message); } finally { busy.on = false; }
            } }, 'Bring it in')),
            h('p', { class: 'sg-note' }, 'Headings become the page’s sections, and its first heading or bold line becomes the title.'));
        }
        if (st.lore === 'md') put(area, h('h4', null, 'Markdown files or a zipped vault'), files('.md,.markdown,.txt,.zip', 'Drop .md files or a .zip here, or click to choose', 'For a whole Obsidian vault: right-click the vault folder › Send to › Compressed (zipped) folder, then drop the .zip.'),
          h('p', { class: 'sg-note' }, 'Obsidian’s ', h('code', null, '[[Page name]]'), ' links, headings and tables come across as they are.'));
        if (st.lore === 'other') put(area, h('p', null, 'Most tools can export to Markdown or Word, and both come in here:'),
          h('ul', { class: 'sg-note' }, h('li', null, h('b', null, 'World Anvil: '), 'Export (in your world’s settings) gives Markdown files: zip them.'),
            h('li', null, h('b', null, 'Notion: '), '⋯ › Export › Markdown & CSV gives a .zip you can drop straight in.'),
            h('li', null, h('b', null, 'OneNote, Scrivener, LegendKeeper: '), 'export to Word (.docx) or Markdown.')),
          files('.md,.markdown,.txt,.docx,.zip', 'Drop the exported files here, or click to choose', '.md, .docx or a .zip of them'));
        if (st.lore === 'none') put(area, h('p', { class: 'sg-note' }, 'No problem. When the setup’s done, the Guide walks you through your first page.'));
      }
      drawArea();
      nav.canNext = () => !busy.on;
    }
    // 6. how years are written
    function stepYears(el, nav) {
      const e = st.eras;
      const inp = (k, ph, w) => h('input', { value: e[k] || '', placeholder: ph, maxlength: k.endsWith('Name') ? 60 : 8, style: w ? `width:${w}` : null, oninput: ev => { e[k] = ev.target.value; save(); prev(); nav.refresh(); } });
      const preview = h('div', { class: 'sg-preview' });
      const prev = () => {
        const now = (e.now || '').trim(), before = (e.before || '').trim();
        fill(preview, h('div', { class: 'sg-note' }, 'In any page, a line like this lands on the Timeline:'),
          h('pre', null, `- **${now ? '312 ' + now : '312 ??'}** - *The founding of the capital*\n  What happened, in a sentence or two.`),
          h('div', { class: 'sg-note' }, 'and a year in the middle of a sentence (“the walls fell in ', h('b', null, now ? '847 ' + now : '847 ??'), '”) is picked up too.', before ? ` Years before your calendar count down: “${'1200 ' + before}”.` : ''));
      };
      put(el, h('h2', null, 'How are years written in your world?'),
        h('p', { class: 'lead' }, 'Most worlds count from some great event, like AD and BC: “1247 AR”, “312 BR”. The letters after the number are how the wiki spots a date, and puts it on the Timeline, in the Library and on the clock.'),
        h('div', { class: 'sg-eras' },
          h('span', { class: 'lab' }, 'Years now'), inp('now', 'AR'), inp('nowName', 'After the Reckoning'),
          h('span', { class: 'lab' }, 'Years before that'), inp('before', 'BR'), inp('beforeName', 'Before the Reckoning (optional)')),
        h('p', { class: 'sg-note' }, 'Not sure yet? Keep these: you can rename them in the Calendar (open the clock, then Calendar) and old dates follow.'), preview);
      prev();
      nav.canNext = () => !!(e.now || '').trim();
      nav.next = async () => {
        const c = await api('/calendar');
        const eras = [];
        if ((e.before || '').trim()) eras.push({ abbr: e.before.trim(), name: (e.beforeName || '').trim(), start: null, count: 'down' });
        eras.push({ abbr: e.now.trim(), name: (e.nowName || '').trim(), start: 1, count: 'up' });
        await api('/calendar', json('PUT', { cal: Object.assign({}, c.cal, { eras }) }));
        await api('/admin/settings', json('POST', { eras: 'calendar' }));
      };
    }
    // 7. the parts they'll use
    function stepParts(el, nav) {
      const box = (k, t, d) => h('label', null, h('input', { type: 'checkbox', checked: st.sections[k], onchange: ev => { st.sections[k] = ev.target.checked; save(); } }), h('b', null, t), h('span', null, d));
      put(el, h('h2', null, 'Which parts will you use?'),
        h('p', { class: 'lead' }, 'The map and the wiki are always there. These others are for worlds that want them, and a part you switch off just leaves the top bar (its pages stay). Change your mind any time in Admin.'),
        h('div', { class: 'sg-checks' },
          box('library', 'The Library', 'Books, letters and documents that exist in your world, on shelves you can browse and read: in-world texts, written by its people.'),
          box('observatory', 'The Observatory', 'Your world’s night sky: constellations you draw star by star, each with its story.'),
          box('tabletop', 'The tabletop', 'Play: battle maps with walls, lights and fog, character sheets, dice, and players joining from their own computers or tablets.')));
    }
    // 8. done
    function stepDone(el, nav) {
      const said = [];
      if (st.cleared) said.push('cleared the example'); if (st.mapDone) said.push('put your map in'); if (st.imported.length) said.push(`brought in ${st.imported.length} file${st.imported.length === 1 ? '' : 's'} of lore`);
      put(el, h('h2', null, `${st.name.trim() || 'Your world'} is ready.`),
        h('p', { class: 'lead' }, (said.length ? 'We ' + said.join(', ').replace(/, ([^,]*)$/, ' and $1') + '. ' : '') + 'Next, the Guide: a short checklist in the corner of the screen, one step for each part of the format, each with a “Show me”. Tick them off at your own pace.'),
        h('p', { class: 'sg-note' }, 'It stays in the corner until you’re done or put it away, and Admin › Setup and the guide brings it, and this setup, back.'));
      nav.nextLabel = 'Open my world';
    }
    draw();
  }

  // ───────────────────────── the Guide ─────────────────────────
  function guideItems() {
    const E = (S.eras || []).filter(e => e && e.abbr), now = (E.find(e => e.count !== 'down') || { abbr: 'AR' }).abbr;
    const to = (hash, after) => () => { if (location.hash !== hash) location.hash = hash; if (after) setTimeout(after, 500); };
    const spot = sel => { const el = document.querySelector(sel); if (!el) return; el.classList.add('sg-spot'); el.scrollIntoView({ block: 'nearest' }); setTimeout(() => el.classList.remove('sg-spot'), 6200); };
    const edit = then => to('#/map', () => { const t = document.getElementById('editToggle'); if (t && !t.classList.contains('on')) t.click(); if (then) setTimeout(() => spot(then), 300); });
    const P = (...x) => h('p', null, ...x), C = t => h('code', null, t), B = t => h('b', null, t), PRE = t => h('pre', null, t);
    return [
      { id: 'map', name: 'Put your map in', more: [P('One picture of your whole world. A transparent sea lets the moving sea show through and gives the borders a coastline.')], show: () => open('map'), label: 'Choose a picture' },
      { id: 'places', name: 'Place your towns and landmarks', more: [P('Switch ', B('Edit map'), ' on, pick a kind of place in the palette on the left, and click the map. Click a place to name it and write about it; drag it to move it.'),
        P('The ', B('+'), ' after the icons sets each kind’s icon, size, and the zoom where it and its name appear (and adds new kinds). A place with the same name as a wiki page opens that page when clicked.')], show: edit('#palette') },
      { id: 'borders', name: 'Draw your nations', more: [P('In Edit map, ', B('Borders'), ': add a nation and its colours, then draw its border with the pen, or click inside a region to claim it all. Visitors see them with the Borders button.')], show: edit('#btnBorders') },
      { id: 'scale', name: 'Set the distances', more: [P('So the ruler can tell travel times: with Edit map on, measure a road you know the length of with the ', B('Ruler'), ', then ', B('Set the scale from this route'), '.')], show: edit('#rulerToggle') },
      { id: 'page', name: 'Write your first page', more: [P(B('Wiki › New page'), '. Pages are Markdown: ', C('## Heading'), ', ', C('**bold**'), ', ', C('- lists'), '.'),
        P('Link pages with ', C('[[Port Ysolde]]'), ' or ', C('[[Port Ysolde|the port]]'), '. A link to a page that doesn’t exist yet shows red; click it to write that page. Folders keep things tidy: Places, People, History.')], show: to('#/wiki') },
      { id: 'format', name: 'Infoboxes, quotes and secrets', more: [P('The box of facts at the side of a page:'), PRE('{{Infobox\n| name = Highwater\n| Population = 24,000\n| Ruler = [[Queen Maren]]\n}}'),
        P('GM-only secrets go between ', C('{{gm}}'), ' and ', C('{{/gm}}'), ': players never receive them. ', C('{{Quote|…|who}}'), ' for quotations, ', C('[[Category:People]]'), ' to group pages.')], show: to('#/wiki/Help/Formatting'), label: 'Open the formatting page' },
      { id: 'dates', name: 'Date your history', more: [P('Any page can hold events. Write each as a list item with its year in bold, and what happened on the next line:'),
        PRE(`- **312 ${now}** - *The founding of the capital*\n  The first walls go up on the hill.`), P('They all appear on the ', B('Timeline'), ', in order, linked back to their pages.')], show: to('#/wiki/Special:Timeline'), label: 'Open the Timeline' },
      sections.library && { id: 'library', name: 'Shelve a book in the Library', more: [P('The Library is one wiki page called ', B('The Library'), ', holding a table. Each row is a book:'),
        PRE(`| Shelf | Title | Author | Written | About | Passage |\n|---|---|---|---|---|---|\n| Histories | [[Books/The Fall]] | Brother Ennis | 160 ${now} | How the old kingdom ended | “It was a cold year…” |`),
        P('Link the title to a page and that page is the book’s text, read like a book.')], show: () => libraryPage() },
      sections.observatory && { id: 'stars', name: 'Draw a constellation', more: [P('In the ', B('Observatory'), ', the constellation builder: click to place stars (scroll for brightness), drag between them to join them, and give it a name, a group and its story.')], show: to('#/observatory/build') },
      { id: 'calendar', name: 'Set your calendar', more: [P('Your months, weekdays, eras and the length of the day. The clock (top right of the map) moves the world’s time, and the sky and weather follow it.')], show: to('#/calendar'), label: 'Open the calendar' },
      sections.tabletop && { id: 'table', name: 'Start a campaign', more: [P('The ', B('Tabletop'), ': make a campaign, build a scene (draw a battle map in the Forge, or upload one), add tokens and character sheets.')], show: () => { location.href = 'table/'; }, label: 'Open the tabletop' },
      { id: 'players', name: 'Invite your players', more: [P(B('Admin › People'), ', or the tabletop’s ', B('Players'), ' tab: each invite link works once, and they choose their own name and password. ' + (S.desktop ? 'Players on tablets or without the app join in a browser at the address the app shows.' : ''))], show: to('#/admin'), label: 'Open Admin' }
    ].filter(Boolean);
  }
  async function libraryPage() {
    const has = (window.VALANAR_WIKI && window.VALANAR_WIKI.pages || []).some(p => !p.deleted && (p.path || p.title) === 'The Library');
    if (!has) {
      const now = ((S.eras || []).find(e => e && e.abbr && e.count !== 'down') || { abbr: 'AR' }).abbr;
      try { await api('/wiki', json('POST', { title: 'The Library', folder: '', summary: 'Started by the Guide',
        md: `The books, letters and documents of the world. Each row of the table is a book; link its title to a page and that page is its text.\n\n| Shelf | Title | Author | Written | About | Passage |\n|---|---|---|---|---|---|\n| Histories | [[Books/A First Book]] | Unknown | 1 ${now} | Replace this row with a book of your own | “The opening line goes here.” |\n` })); }
      catch (e) { toast(e.message, true); }
      location.hash = '#/wiki/The%20Library'; location.reload(); return;
    }
    location.hash = '#/wiki/The%20Library';
  }
  let guideEl = null;
  function guide(force) {
    const g = store.get('valanar-guide', null);
    if (guideEl) { guideEl.remove(); guideEl = null; }
    if (!g && !force) return;
    const st = Object.assign({ done: {}, open: true, hidden: false, at: '' }, g || {});
    if (force) { st.hidden = false; st.open = true; }
    const save = () => store.set('valanar-guide', st);
    if (st.hidden) return save();
    const items = guideItems();
    const count = () => items.filter(i => st.done[i.id]).length;
    if (!st.open) {
      guideEl = h('button', { class: 'sg-pill', onclick: () => { st.open = true; save(); guide(); } }, `Guide · ${count()} of ${items.length}`);
      document.body.append(guideEl); return save();
    }
    const ol = h('ol');
    const meter = h('i');
    const paint = () => { meter.style.width = (count() / items.length * 100) + '%'; };
    for (const it of items) {
      const li = h('li', { class: st.done[it.id] ? 'done' : '' });
      const tick = h('span', { class: 'tick', title: 'Done', onclick: e => { e.stopPropagation(); st.done[it.id] = !st.done[it.id]; li.classList.toggle('done', !!st.done[it.id]); tick.textContent = st.done[it.id] ? '✓' : ''; save(); paint();
        if (count() === items.length) toast('That’s the whole tour. Your world is yours.'); } }, st.done[it.id] ? '✓' : '');
      const more = h('div', { class: 'more', hidden: st.at !== it.id }, ...it.more, h('div', { class: 'sg-row' },
        h('button', { class: 'sg-btn go', onclick: () => it.show() }, it.label || 'Show me'),
        h('button', { class: 'sg-btn quiet', onclick: () => { st.done[it.id] = true; li.classList.add('done'); tick.textContent = '✓'; save(); paint(); const nx = items.find(x => !st.done[x.id]); st.at = nx ? nx.id : ''; save(); guide(); } }, 'Done')));
      more.dataset.id = it.id;
      put(li, h('button', { class: 'it', onclick: () => { st.at = st.at === it.id ? '' : it.id; save(); ol.querySelectorAll('.more').forEach(m => { m.hidden = m.dataset.id !== st.at; }); } }, tick, h('span', { class: 'nm' }, it.name)), more);
      put(ol, li);
    }
    guideEl = h('div', { class: 'sg-guide', role: 'complementary', 'aria-label': 'Guide' },
      h('header', null, h('b', null, 'Your world, step by step'),
        h('button', { title: 'Make this small', onclick: () => { st.open = false; save(); guide(); } }, '–'),
        h('button', { title: 'Put the guide away (Admin › Setup and the guide brings it back)', onclick: () => { st.hidden = true; save(); guideEl.remove(); guideEl = null; toast('The guide is in Admin › Setup and the guide whenever you want it.'); } }, '✕')),
      h('div', { class: 'meter' }, meter), ol);
    paint(); document.body.append(guideEl); save();
  }

  window.ValanarSetup = { open, guide: () => guide(true), sections };
  const embedded = /[?&](embed|scene)=/.test(location.search);
  const begin = () => {
    if (embedded) return;
    if (S.setup === 'pending' && !sessionStorage.getItem('valanar-setup-later')) open();
    else guide(false);
  };
  if (window.VALANAR_STARTED) setTimeout(begin, 300); else window.addEventListener('load', () => setTimeout(begin, 300));
})();
