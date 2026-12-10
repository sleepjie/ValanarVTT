/* The map's jukebox: music for anyone looking at the world, on the map and on through the wiki.
 *
 *  - The admin picks the tunes from the tabletop's sound library (its folders and tracks); the server keeps the choice
 *    (vtt-data/site/music.json) and lets visitors play just those (/api/site/music).
 *  - Visitors: the note in the map's tool bar opens the player (play, skip, shuffle, volume). It keeps playing on the
 *    wiki, the Library and the rest, where a small player sits in the corner while it does.
 *  - The tabletop comes first: while a table in this browser plays its music or ambience, this one waits, and carries
 *    on when the table's stops (the table says so on the "valanar-music" channel). Inside the table (the world map as
 *    a scene) there is no jukebox at all.
 *  - Each visitor's volume, and whether it was playing, stay in this browser ("valanar-music"). A browser only lets
 *    sound start after a click, so music left playing starts again with the first click on the page.
 *
 * ValanarJukebox(ctx) → { view(name) }. ctx: { h, toast, admin, isMapView } */
'use strict';
window.ValanarJukebox = function (ctx) {
  const { h, toast } = ctx;
  const KEY = 'valanar-music';
  const saved = (() => { try { return Object.assign({ vol: 0.5, on: false, shuffle: null, at: null }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { vol: 0.5, on: false, shuffle: null, at: null }; } })();
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* private window */ } };
  const ICON = {
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M6 5v14l9-7zM16 5h3v14h-3z" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M18 5v14l-9-7zM8 5H5v14h3z" fill="currentColor"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h11M4 12h11M4 18h7"/><path d="M17 11v8"/><circle cx="15" cy="19" r="2"/><path d="M17 11l3-1"/></svg>'
  };
  let tracks = [], shuffleOn = true, order = [], pos = -1, held = false, tableOn = false;
  const el = new Audio(); el.preload = 'none';
  const playing = () => !el.paused && !!el.src;

  // ───────── the tunes ─────────
  function load() {
    return fetch('/api/site/music', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : { tracks: [] }).then(j => {
      const was = cur();
      tracks = Array.isArray(j.tracks) ? j.tracks : [];
      shuffleOn = saved.shuffle == null ? j.shuffle !== false : !!saved.shuffle;
      reorder(was && was.id);
      draw();
    }).catch(() => { tracks = []; draw(); });
  }
  const cur = () => (pos >= 0 && order.length ? tracks[order[pos]] : null);
  // the order they play in: as listed, or shuffled (the one playing stays first)
  function reorder(keepId) {
    order = tracks.map((t, i) => i);
    if (shuffleOn) for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const k = keepId ? order.findIndex(i => tracks[i].id === keepId) : -1;
    if (k > 0) { order.unshift(order.splice(k, 1)[0]); }
    pos = k >= 0 ? 0 : (order.length ? 0 : -1);
  }
  function start(t, at) {
    if (!t) return;
    el.src = t.url; el.volume = vol();
    if (at) el.addEventListener('loadedmetadata', () => { try { el.currentTime = at; } catch (e) { /* not seekable */ } }, { once: true });
    go();
  }
  function go() {
    if (tableOn) { held = true; draw(); return; }   // (the tabletop's music first)
    const p = el.play();
    if (p && p.catch) p.catch(err => { if (err && err.name === 'NotAllowedError') armFirstClick(); });
    saved.on = true; keep(); draw();
  }
  function play() {
    if (!tracks.length) return;
    held = false;
    if (!el.src || !cur()) { if (pos < 0) pos = 0; start(cur()); return; }
    go();
  }
  function pause(byTable) { el.pause(); if (!byTable) { saved.on = false; held = false; keep(); } draw(); }
  function step(d) {
    if (!order.length) return;
    pos = (pos + d + order.length) % order.length;
    if (d > 0 && pos === 0 && shuffleOn) reorder();   // round again in a new order
    start(cur());
  }
  el.addEventListener('ended', () => step(1));
  el.addEventListener('error', () => { if (el.src) { toast('That tune could not be played: skipping it', true); setTimeout(() => step(1), 800); } });
  el.addEventListener('play', () => draw());
  el.addEventListener('pause', () => draw());
  // where it got to, so a reload carries on from there
  setInterval(() => { if (playing() && cur()) { saved.at = { id: cur().id, t: Math.round(el.currentTime) }; keep(); } }, 5000);
  const vol = () => Math.max(0, Math.min(1, saved.vol)) ** 2;   // (a slider that sounds even)
  function armFirstClick() {
    const go1 = () => { document.removeEventListener('pointerdown', go1, true); if (saved.on && !playing()) play(); };
    document.addEventListener('pointerdown', go1, true);
  }

  // ───────── the tabletop comes first ─────────
  let bc = null;
  try { bc = new BroadcastChannel('valanar-music'); } catch (e) { /* an old browser: no waiting for the table */ }
  if (bc) {
    bc.onmessage = e => {
      const m = e.data || {}; if (m.from !== 'table' || m.playing == null) return;
      tableOn = !!m.playing;
      if (tableOn && playing()) { held = true; pause(true); }
      else if (!tableOn && held) { held = false; go(); }
      draw();
    };
    bc.postMessage({ from: 'site', ask: true });
  }

  // ───────── the player ─────────
  const rail = document.getElementById('hotbar'), sound = document.getElementById('soundToggle');
  const btn = h('button', { id: 'musicToggle', hidden: true, title: 'Music: tunes to listen to while you look round the world', 'aria-label': 'Music', html: ICON.note });
  if (rail) { if (sound && sound.parentNode === rail) sound.after(btn); else rail.append(btn); }
  const pop = h('div', { class: 'jukepop', hidden: true, role: 'dialog', 'aria-label': 'Music' });
  const mini = h('div', { class: 'jukemini', hidden: true });
  document.body.append(pop, mini);
  const ib = (icon, title, fn, on) => h('button', { class: 'jib' + (on ? ' on' : ''), title, 'aria-label': title, onclick: fn, html: ICON[icon] });
  function draw() {
    btn.hidden = !(tracks.length || ctx.admin);
    btn.classList.toggle('on', !pop.hidden || playing());
    btn.classList.toggle('playing', playing());
    const t = cur();
    if (!pop.hidden) {
      const rng = h('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round(saved.vol * 100), 'aria-label': 'Music volume',
        oninput: e => { saved.vol = e.target.value / 100; el.volume = vol(); }, onchange: () => keep() });
      pop.replaceChildren(
        h('div', { class: 'jhead' }, h('b', null, 'Music'),
          ctx.admin ? h('button', { class: 'jlink', title: 'Choose the tunes, from the tabletop’s sound library', onclick: choose, html: ICON.list + '<span>Choose…</span>' }) : null),
        ...(tracks.length ? [
          h('div', { class: 'jnow', title: t ? t.name : '' }, held ? 'Waiting: the tabletop’s music is playing' : t && (playing() || el.src) ? t.name : 'Press play'),
          h('div', { class: 'jctl' },
            ib('prev', 'The one before', () => step(-1)),
            playing() ? ib('pause', 'Pause', () => pause()) : ib('play', 'Play', play),
            ib('next', 'Skip to the next', () => step(1)),
            ib('shuffle', shuffleOn ? 'Shuffled (click to play them in order)' : 'In order (click to shuffle)', () => { shuffleOn = !shuffleOn; saved.shuffle = shuffleOn; keep(); reorder(cur() && cur().id); draw(); }, shuffleOn)),
          h('label', { class: 'jvol' }, h('span', null, 'Volume'), rng)
        ] : [h('p', { class: 'jnone' }, ctx.admin ? 'No tunes chosen yet. Choose some from the sound library (the tabletop’s jukebox).' : 'No music yet.')]));
    }
    // the corner player, away from the map while it plays
    const away = !ctx.isMapView();
    mini.hidden = !(away && (playing() || held) && t);
    if (!mini.hidden) mini.replaceChildren(h('span', { class: 'jmic', html: ICON.note }), h('span', { class: 'jmname', title: t.name }, held ? 'Waiting for the tabletop' : t.name),
      playing() ? ib('pause', 'Pause', () => pause()) : ib('play', 'Play', play), ib('next', 'Skip to the next', () => step(1)));
  }
  function place() {
    const r = btn.getBoundingClientRect();
    pop.style.left = (r.right + 8) + 'px';
    pop.style.top = Math.max(60, Math.min(innerHeight - pop.offsetHeight - 10, r.top - 8)) + 'px';
  }
  const open = on => { pop.hidden = !on; draw(); if (on) place(); };
  btn.addEventListener('click', e => { e.stopPropagation(); open(pop.hidden); });
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target) && !e.target.closest('.jukechoose')) open(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) open(false); });

  // ───────── choosing the tunes (admins) ─────────
  function choose() {
    fetch('/api/site/music/library', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : Promise.reject(new Error('Could not read the sound library'))).then(lib => {
      const picked = new Set((lib.chosen && lib.chosen.tracks) || []);
      let shuffle = !lib.chosen || lib.chosen.shuffle !== false;
      const byId = new Map(lib.tracks.map(t => [t.id, t]));
      const inFolder = new Set(lib.folders.flatMap(f => f.tracks));
      const loose = lib.tracks.filter(t => !inFolder.has(t.id));
      const back = h('div', { class: 'jukechoose' });
      const close = () => back.remove();
      const box = h('div', { class: 'jcbox' });
      const row = t => h('label', { class: 'jcrow' }, h('input', { type: 'checkbox', checked: picked.has(t.id), onchange: e => { if (e.target.checked) picked.add(t.id); else picked.delete(t.id); fill(); } }),
        h('span', null, t.name), t.dur ? h('i', null, Math.floor(t.dur / 60) + ':' + String(Math.round(t.dur % 60)).padStart(2, '0')) : null);
      const fold = new Set();
      function fill() {
        const groups = lib.folders.filter(f => f.tracks.some(id => byId.has(id))).map(f => {
          const ids = f.tracks.filter(id => byId.has(id)), all = ids.every(id => picked.has(id)), some = ids.some(id => picked.has(id));
          const cb = h('input', { type: 'checkbox', checked: all, title: 'All of this folder', onchange: e => { for (const id of ids) e.target.checked ? picked.add(id) : picked.delete(id); fill(); } });
          cb.indeterminate = some && !all;
          return h('div', { class: 'jcf' + (fold.has(f.id) ? '' : ' open') },
            h('div', { class: 'jcfh' }, cb, h('button', { class: 'jcft', onclick: () => { fold.has(f.id) ? fold.delete(f.id) : fold.add(f.id); fill(); } }, f.name, h('i', null, ` ${ids.filter(id => picked.has(id)).length}/${ids.length}`), f.kind ? h('em', null, f.kind) : null)),
            fold.has(f.id) ? null : h('div', { class: 'jcft-list' }, ids.map(id => row(byId.get(id)))));
        });
        list.replaceChildren(...[...groups, loose.length ? h('div', { class: 'jcf open' }, h('div', { class: 'jcfh' }, h('span', { class: 'jcft' }, 'Not in a folder')), h('div', { class: 'jcft-list' }, loose.map(row))) : null,
          !lib.tracks.length ? h('p', { class: 'jnone' }, 'The sound library is empty. Upload music in the tabletop’s Jukebox tab first.') : null].filter(Boolean));
        count.textContent = picked.size === 1 ? '1 tune chosen' : `${picked.size} tunes chosen`;
      }
      const list = h('div', { class: 'jclist' }), count = h('span', { class: 'jccount' });
      box.append(
        h('div', { class: 'jchead' }, h('b', null, 'Music for the map'), h('button', { class: 'x', title: 'Close', onclick: close }, '×')),
        h('p', { class: 'jcsub' }, 'Visitors can play these while they look at the map and read the wiki. They come from the tabletop’s sound library: tick whole folders or single tunes.'),
        list,
        h('div', { class: 'jcfoot' }, count,
          h('label', { class: 'jcshuf' }, h('input', { type: 'checkbox', checked: shuffle, onchange: e => { shuffle = e.target.checked; } }), 'Shuffle to begin with'),
          h('button', { class: 'btn', onclick: close }, 'Cancel'),
          h('button', { class: 'btn primary', onclick: () => {
            fetch('/api/site/music', { method: 'PUT', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tracks: [...picked], shuffle }) })
              .then(r => r.ok ? r.json() : Promise.reject(new Error('Not saved'))).then(() => { close(); saved.shuffle = null; keep(); load(); toast(picked.size ? 'The map’s music is chosen' : 'The map has no music now'); })
              .catch(e => toast(e.message, true));
          } }, 'Save')));
      back.append(box); document.body.append(back);
      back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
      fill();
    }).catch(e => toast(e.message, true));
  }

  load().then(() => {
    // carrying on from last time: the same tune, where it got to (once the browser lets it play)
    if (saved.on && tracks.length) {
      const k = saved.at ? order.findIndex(i => tracks[i].id === saved.at.id) : -1;
      if (k >= 0) pos = k;
      start(cur(), k >= 0 ? saved.at.t : 0);
    }
  });
  return { view: () => { if (!ctx.isMapView()) pop.hidden = true; draw(); } };
};
