/* Valanar: small pieces of the interface that the site and the table share.
 *  - folder colours: the twelve a folder can be given (or none: it takes the accent's gold), a picker for them,
 *    and the folder picture that wears the colour (VUI.folder(colour) → an <svg>)
 *  - the arrow that shows whether a folder is open (VUI.chev(open))
 *  - you, in the top bar: your colour, your name and your menu (VUI.userChip)
 * Folders keep their colour where they live: the wiki's and the files' folders on the server (Files › right-click),
 * the table's Journal, scene and sound folders in their campaign. */
(function () {
  if (window.VUI) return;
  const FOLDER_COLOURS = [['#c0503f', 'Red'], ['#d27f37', 'Orange'], ['#c9a43f', 'Gold'], ['#86a046', 'Olive'], ['#4d9b67', 'Green'], ['#3c9a95', 'Teal'],
    ['#4a83c2', 'Blue'], ['#6b67c4', 'Indigo'], ['#9a5cb6', 'Violet'], ['#c45a8a', 'Rose'], ['#8b6a4a', 'Brown'], ['#7d8794', 'Slate']];
  const isColour = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const nameOf = c => { const f = FOLDER_COLOURS.find(([v]) => v === String(c || '').toLowerCase()); return f ? f[1] : c ? 'Own colour' : 'No colour'; };
  const NS = 'http://www.w3.org/2000/svg';
  // a folder: its back a shade darker than its front
  function folder(colour, cls) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'vfold' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<path class="b" d="M2.5 6.2c0-.94.76-1.7 1.7-1.7h4.6c.45 0 .88.18 1.2.5l1.6 1.6h8.2c.94 0 1.7.76 1.7 1.7v10.5c0 .94-.76 1.7-1.7 1.7H4.2c-.94 0-1.7-.76-1.7-1.7z"/>'
      + '<path class="f" d="M2.5 9.7c0-.94.76-1.7 1.7-1.7h15.6c.94 0 1.7.76 1.7 1.7v7.1c0 .94-.76 1.7-1.7 1.7H4.2c-.94 0-1.7-.76-1.7-1.7z"/>';
    if (isColour(colour)) s.style.setProperty('--fc', colour);
    return s;
  }
  // the arrow by a folder's name: pointing right when it's shut, down when it's open
  function chev(open) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 12 12'); s.setAttribute('class', 'vchev' + (open ? ' open' : '')); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<path d="M4.2 2.6 7.6 6 4.2 9.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>';
    return s;
  }
  // the swatches: none, then the twelve; onPick(colour or null)
  function swatches(current, onPick) {
    const cur = isColour(current) ? current.toLowerCase() : null;
    const box = document.createElement('div'); box.className = 'vsw';
    const add = (c, title) => {
      const b = document.createElement('button'); b.type = 'button'; b.title = title;
      if (c) b.style.setProperty('--c', c); else b.className = 'none';
      if ((c || null) === cur) b.classList.add('on');
      b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); onPick(c); });
      box.append(b);
    };
    add(null, 'No colour');
    for (const [c, n] of FOLDER_COLOURS) add(c, n);
    return box;
  }
  // the picker as a little pop-up by what was clicked (an element, or { x, y })
  let pop = null;
  const closePop = () => { if (!pop) return; pop.remove(); pop = null; document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); };
  const away = e => { if (pop && !pop.contains(e.target)) closePop(); };
  const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); closePop(); } };
  function colourPop(at, current, onPick, title) {
    closePop();
    pop = document.createElement('div'); pop.className = 'vupop';
    const t = document.createElement('b'); t.textContent = title || 'Folder colour';
    pop.append(t, swatches(current, c => { closePop(); onPick(c); }));
    document.body.append(pop);
    const r = at && at.getBoundingClientRect ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y };
    const w = pop.offsetWidth, hh = pop.offsetHeight;
    pop.style.left = Math.max(6, Math.min(r.left, innerWidth - w - 6)) + 'px';
    pop.style.top = (r.bottom + 6 + hh > innerHeight ? Math.max(6, r.top - hh - 6) : r.bottom + 6) + 'px';
    setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc, true); }, 0);
  }
  // you, in the top bar (the site's and the table's): your colour and name, and a menu of what's yours to do
  // o: { name, color, tag, title, menu: () => ({ sub, lines: [[icon, text, title]], items: [{ icon, label, title, onClick, danger }] }) }
  const ICON = {
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    swap: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
    out: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 16.5 5.5 12 10 7.5M5.5 12H15"/>',
    key: '<circle cx="8" cy="15" r="3.5"/><path d="m10.5 12.5 8-8M16 7l2.5 2.5M14 9l2 2"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.9-3.8 3.9-5.8 7.5-5.8s6.6 2 7.5 5.8"/>',
    cam: '<path d="M4 8h3l1.6-2.5h6.8L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>'
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  // someone's round badge: their picture, else the first letter of their name on their colour
  const avatar = (name, colour, big, pic) => {
    const a = el('span', 'meav' + (big ? ' big' : '') + (pic ? ' pic' : ''), pic ? '' : (String(name || '?').trim().charAt(0) || '?').toUpperCase());
    a.style.setProperty('--c', colour || '#8a8f98'); if (pic) a.style.backgroundImage = `url("${String(pic).replace(/"/g, '%22')}")`; return a;
  };
  const ico = k => { const i = el('span', 'mei'); i.innerHTML = '<svg viewBox="0 0 24 24">' + (ICON[k] || '') + '</svg>'; return i; };
  let menuEl = null;
  function closeMenu() { if (!menuEl) return; menuEl.remove(); menuEl = null; document.removeEventListener('pointerdown', menuAway, true); document.removeEventListener('keydown', menuEsc, true); }
  const menuAway = e => { if (menuEl && !menuEl.contains(e.target) && !(menuEl.owner && menuEl.owner.contains(e.target))) closeMenu(); };
  const menuEsc = e => { if (e.key === 'Escape') closeMenu(); };
  function userChip(box, o) {
    const name = el('b', null, o.name);
    box.replaceChildren(avatar(o.name, o.color, false, o.pic), name, o.tag ? el('span', 'merole', o.tag) : '', chev(false));
    box.classList.add('mechip'); box.setAttribute('role', 'button'); box.tabIndex = 0; box.title = o.title || 'You';
    box._chip = o;
    if (box.dataset.chip) return;
    box.dataset.chip = '1';
    const open = () => {
      if (menuEl && menuEl.owner === box) return closeMenu();
      closeMenu();
      const c = box._chip, m = (c.menu && c.menu()) || {};
      menuEl = el('div', 'memenu'); menuEl.owner = box;
      const head = el('div', 'mehead'), who = el('div');
      who.append(el('b', null, c.name), el('span', null, m.sub || ''));
      head.append(avatar(c.name, c.color, true, c.pic), who);
      menuEl.append(head);
      for (const [k, text, title] of m.lines || []) { const l = el('div', 'meline'); if (title) l.title = title; l.append(ico(k), text); menuEl.append(l); }
      // (everyone's own: their name and picture, changeable any time)
      const items = [c.profile !== false ? { icon: 'user', label: 'Your name and picture…', title: 'Change the name and picture everyone sees for you', onClick: () => profileDialog(c, u => {
        c.name = u.name; c.pic = u.pic; userChip(box, c); if (c.onProfile) c.onProfile(u);
      }) } : null].concat(m.items || []).filter(Boolean);
      if (items.length) menuEl.append(el('div', 'mesep'));
      for (const it of items) {
        const b = el('button', it.danger ? 'danger' : null); if (it.title) b.title = it.title;
        b.append(ico(it.icon), it.label);
        b.addEventListener('click', () => { closeMenu(); it.onClick(); });
        menuEl.append(b);
      }
      document.body.append(menuEl);
      const r = box.getBoundingClientRect();
      menuEl.style.top = (r.bottom + 8) + 'px'; menuEl.style.right = Math.max(8, innerWidth - r.right) + 'px';
      setTimeout(() => { document.addEventListener('pointerdown', menuAway, true); document.addEventListener('keydown', menuEsc, true); }, 0);
      };
    box.addEventListener('click', e => { if (e.target.closest('a')) return; open(); });
    box.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
  // your name and picture: a small window; the picture is cut square and shrunk here, so what goes up is small
  function profileDialog(c, saved) {
    closeMenu();
    let pic = c.pic || null, changedPic = false;
    const back = el('div', 'vprof'), box = el('div', 'vprofbox');
    const face = el('button', 'vprofface'); face.type = 'button'; face.title = 'Choose a picture';
    const drawFace = () => { face.replaceChildren(avatar(nameIn.value || c.name, c.color, true, pic), (() => { const k = el('span', 'vprofcam'); k.innerHTML = '<svg viewBox="0 0 24 24">' + ICON.cam + '</svg>'; return k; })()); rm.hidden = !pic; };
    const file = el('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true;
    const nameIn = el('input'); nameIn.type = 'text'; nameIn.maxLength = 40; nameIn.value = c.name || ''; nameIn.placeholder = 'Your name';
    const rm = el('button', 'vprofbtn', 'Remove picture'); rm.type = 'button';
    const err = el('p', 'vproferr');
    const cancel = el('button', 'vprofbtn', 'Cancel'), save = el('button', 'vprofbtn main', 'Save');
    const close = () => { back.remove(); document.removeEventListener('keydown', esc, true); };
    const esc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    face.onclick = () => file.click();
    rm.onclick = () => { pic = null; changedPic = true; drawFace(); };
    nameIn.oninput = () => { if (!pic) drawFace(); };
    file.onchange = () => {
      const f = file.files[0]; if (!f) return; file.value = '';
      const img = new Image(), url = URL.createObjectURL(f);
      img.onload = () => {
        const S = 256, k = Math.min(img.naturalWidth, img.naturalHeight), cv = document.createElement('canvas'); cv.width = cv.height = S;
        cv.getContext('2d').drawImage(img, (img.naturalWidth - k) / 2, (img.naturalHeight - k) / 2, k, k, 0, 0, S, S);
        let d = cv.toDataURL('image/webp', 0.86); if (!/^data:image\/webp/.test(d)) d = cv.toDataURL('image/jpeg', 0.88);
        pic = d; changedPic = true; URL.revokeObjectURL(url); drawFace();
      };
      img.onerror = () => { err.textContent = 'That picture couldn’t be read'; URL.revokeObjectURL(url); };
      img.src = url;
    };
    cancel.onclick = close;
    save.onclick = async () => {
      const body = { name: nameIn.value }; if (changedPic) body.pic = pic;
      save.disabled = true; err.textContent = '';
      try {
        const r = await fetch('/api/me/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'Couldn’t save that');
        close(); saved(j.user);
      } catch (e) { err.textContent = e.message; save.disabled = false; }
    };
    back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
    nameIn.addEventListener('keydown', e => { if (e.key === 'Enter') save.click(); });
    const lab = el('label', null, 'Your name'); lab.append(nameIn);
    const row = el('div', 'vprofrow'); row.append(cancel, save);
    box.append(el('b', null, 'You, as everyone sees you'), face, rm, lab, err, row, file);
    back.append(box); document.body.append(back); drawFace(); nameIn.focus(); nameIn.select();
    document.addEventListener('keydown', esc, true);
  }
  const st = document.createElement('style');
  st.textContent = `
.vchev { width: 10px; height: 10px; flex: none; vertical-align: -1px; transition: transform .15s ease; }
.vchev.open { transform: rotate(90deg); }
.vfold { width: 1.2em; height: 1.2em; flex: none; vertical-align: -0.22em; overflow: visible; }
.vfold .b { fill: color-mix(in srgb, var(--fc, var(--folder, #c9a45c)) 66%, #000); }
.vfold .f { fill: var(--fc, var(--folder, #c9a45c)); }
.vupop { position: fixed; z-index: 10001; padding: 10px 12px 12px; border-radius: 10px; background: color-mix(in srgb, var(--k1, #2f343c) 50%, var(--k0, #090b0e)); color: var(--fg, #e8e2d0);
  border: 1px solid color-mix(in srgb, var(--fg, #e8e2d0) 14%, transparent); box-shadow: 0 14px 36px rgba(0,0,0,.5); font: 12px var(--sans, system-ui, sans-serif); animation: vupop .14s ease-out; }
@keyframes vupop { from { opacity: 0; transform: translateY(-4px); } }
.vupop b { display: block; font-size: 10.5px; letter-spacing: .08em; text-transform: uppercase; color: color-mix(in srgb, var(--fg, #e8e2d0) 65%, transparent); margin: 0 0 9px; }
.vsw { display: grid; grid-template-columns: repeat(7, 22px); gap: 7px; --vsw-gap: var(--k0, #111); --vsw-ring: var(--fg, #eee); }
.vsw button { width: 22px; height: 22px; border-radius: 50%; border: 0; padding: 0; cursor: pointer; background: var(--c); box-shadow: inset 0 0 0 1px rgba(0,0,0,.25); transition: transform .12s; }
.vsw button:hover { transform: scale(1.14); }
.vsw button.on { box-shadow: 0 0 0 2px var(--vsw-gap), 0 0 0 3.5px var(--vsw-ring); }
.vsw button.none { position: relative; background: none; box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--vsw-ring) 45%, transparent); }
.vsw button.none.on { box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--vsw-ring) 45%, transparent), 0 0 0 2px var(--vsw-gap), 0 0 0 3.5px var(--vsw-ring); }
.mechip { display: inline-flex; align-items: center; gap: 7px; height: 32px; padding: 0 9px 0 4px; border-radius: 99px; border: 1px solid color-mix(in srgb, var(--fg, #e8e2d0) 16%, transparent);
  cursor: pointer; color: var(--fg, #e8e2d0); user-select: none; flex: none; white-space: nowrap; font: 13px var(--sans, system-ui, sans-serif); }
.mechip:hover, .mechip:focus-visible { border-color: color-mix(in srgb, var(--gold, #c9a45c) 70%, transparent); outline: none; background: color-mix(in srgb, var(--fg, #fff) 5%, transparent); }
.mechip b { max-width: 140px; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
.mechip .vchev { transform: rotate(90deg); opacity: .6; }
.meav { width: 24px; height: 24px; flex: none; border-radius: 50%; display: grid; place-items: center; background: var(--c); color: #fff; font: 700 11px var(--sans, system-ui, sans-serif); text-shadow: 0 1px 1px rgba(0,0,0,.4); box-shadow: inset 0 0 0 1px rgba(0,0,0,.2); }
.meav.big { width: 38px; height: 38px; font-size: 16px; }
.meav.pic { background-size: cover; background-position: center; color: transparent; text-shadow: none; }
.vprof { position: fixed; inset: 0; z-index: 10002; display: grid; place-items: center; background: rgba(0,0,0,.45); animation: vupop .14s ease-out; }
.vprofbox { width: min(340px, 92vw); padding: 18px 20px 16px; border-radius: 14px; background: color-mix(in srgb, var(--k1, #2f343c) 50%, var(--k0, #090b0e)); color: var(--fg, #e8e2d0);
  border: 1px solid color-mix(in srgb, var(--fg, #e8e2d0) 14%, transparent); box-shadow: 0 18px 48px rgba(0,0,0,.55); font: 13px var(--sans, system-ui, sans-serif); display: grid; justify-items: center; gap: 10px; }
.vprofbox > b { font: 600 16px var(--serif, Georgia, serif); }
.vprofface { position: relative; border: 0; padding: 0; background: none; cursor: pointer; border-radius: 50%; }
.vprofface .meav { width: 96px; height: 96px; font-size: 40px; box-shadow: 0 0 0 3px color-mix(in srgb, var(--gold, #c9a45c) 75%, transparent); }
.vprofcam { position: absolute; right: 0; bottom: 2px; width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; background: var(--gold, #c9a45c); color: var(--k0, #111); box-shadow: 0 2px 6px rgba(0,0,0,.4); }
.vprofcam svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.vprofbox label { display: grid; gap: 5px; width: 100%; color: color-mix(in srgb, var(--fg, #e8e2d0) 70%, transparent); font-size: 12px; }
.vprofbox input[type=text] { width: 100%; box-sizing: border-box; padding: 8px 10px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--fg, #e8e2d0) 22%, transparent); background: var(--k0, #111); color: var(--fg, #eee); font: 14px var(--sans, system-ui, sans-serif); }
.vprofbox input[type=text]:focus { outline: none; border-color: var(--gold, #c9a45c); }
.vprofbtn { padding: 7px 14px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--fg, #e8e2d0) 20%, transparent); background: none; color: inherit; font: 13px var(--sans, system-ui, sans-serif); cursor: pointer; }
.vprofbtn:hover { background: color-mix(in srgb, var(--fg, #fff) 8%, transparent); }
.vprofbtn.main { background: var(--gold, #c9a45c); border-color: var(--gold, #c9a45c); color: var(--k0, #111); font-weight: 600; }
.vprofrow { display: flex; gap: 8px; justify-content: flex-end; width: 100%; }
.vproferr { margin: 0; min-height: 1em; color: #e07a6e; font-size: 12px; }
.merole { font: 700 9px/1 var(--sans, system-ui, sans-serif); letter-spacing: .08em; text-transform: uppercase; padding: 3px 5px; border-radius: 4px; color: var(--gold, #c9a45c); background: color-mix(in srgb, var(--gold, #c9a45c) 16%, transparent); }
.memenu { position: fixed; z-index: 10000; min-width: 240px; padding: 6px; border-radius: 12px; background: color-mix(in srgb, var(--k1, #2f343c) 45%, var(--k0, #090b0e)); color: var(--fg, #e8e2d0);
  border: 1px solid color-mix(in srgb, var(--fg, #e8e2d0) 14%, transparent); box-shadow: 0 16px 40px rgba(0,0,0,.55); font: 13px var(--sans, system-ui, sans-serif); animation: vupop .14s ease-out; }
.memenu .mehead { display: flex; align-items: center; gap: 11px; padding: 8px 10px 10px; }
.memenu .mehead b { display: block; font: 600 15px var(--serif, Georgia, serif); }
.memenu .mehead div span { display: block; font-size: 12px; color: color-mix(in srgb, var(--fg, #e8e2d0) 62%, transparent); margin-top: 2px; }
.memenu .meline { display: flex; align-items: center; gap: 10px; padding: 6px 10px; color: color-mix(in srgb, var(--fg, #e8e2d0) 70%, transparent); font-variant-numeric: tabular-nums; }
.memenu .mesep { height: 1px; margin: 4px 6px; background: color-mix(in srgb, var(--fg, #e8e2d0) 12%, transparent); }
.memenu button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; cursor: pointer; text-align: left; }
.memenu button:hover { background: color-mix(in srgb, var(--fg, #fff) 8%, transparent); }
.memenu .mei { display: inline-flex; color: var(--gold, #c9a45c); }
.memenu .mei svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.vsw button.none::after { content: ''; position: absolute; left: 4px; right: 4px; top: calc(50% - .75px); height: 1.5px; background: color-mix(in srgb, var(--vsw-ring) 55%, transparent); transform: rotate(-45deg); }`;
  document.head.append(st);
  window.VUI = { FOLDER_COLOURS, isColour, nameOf, folder, chev, swatches, colourPop, closePop, userChip, closeMenu, avatar, profileDialog };
})();
