/* The character sheet page: /table/sheet.html?c=<campaign>&ch=<character>[&embed=1]
 * Opened inside the table as a floating panel (embed) or in its own window (pop out). */
'use strict';
(async function () {
  const { $, h } = V;
  const p = new URLSearchParams(location.search);
  const cid = p.get('c'), chid = p.get('ch'), embed = p.has('embed');
  document.body.classList.toggle('embed', embed);
  if (!cid || !chid) { $('#sheet').textContent = 'No character chosen.'; return; }
  let reg;
  try { reg = await fetch('/table/sheets/registry.json').then(r => r.json()); } catch (e) { reg = {}; }
  let built = false, pending = null, builtSheet = null;
  V.on('charSheet', m => { if (m.char === chid && m.sheet !== builtSheet) location.reload(); });   // switched to the other sheet

  V.on('conn', ok => { $('#conn').classList.toggle('bad', !ok); if (ok) open(); });
  V.on('charState', c => {
    if (c.id !== chid) return;
    document.title = c.name + ' · Sheet';
    $('#charName').textContent = c.name;
    $('#sheetKind').textContent = (reg[c.sheet] && reg[c.sheet].name) || c.sheet;
    $('#readonly').hidden = !!c.canEdit;
    $('#avatar').style.backgroundImage = c.avatar ? `url("${c.avatar}")` : '';
    if (!built) { pending = c; builtSheet = c.sheet; build(c.sheet); } else if (c.sheet !== builtSheet) location.reload(); else RS.load(c);
  });
  V.on('charAttrs', m => { if (m.char === chid) { RS.remote(m); if (m.name) { $('#charName').textContent = m.name; document.title = m.name + ' · Sheet'; } } });
  V.on('charGone', id => { if (id === chid) { $('#sheet').replaceChildren(h('p', { class: 'muted', style: 'padding:20px' }, 'This character was deleted.')); } });
  RS.onName = n => { $('#charName').textContent = n; document.title = n + ' · Sheet'; };

  async function build(sheet) {
    built = true;
    document.body.dataset.sheet = sheet; applyTone();
    try {
      const base = `/table/sheets/${sheet}/`;
      const [html, css, us, tr] = await Promise.all([
        fetch(base + 'sheet.html').then(r => { if (!r.ok) throw new Error('Sheet not found: ' + sheet); return r.text(); }),
        fetch(base + 'sheet.css').then(r => r.ok ? r.text() : ''),
        fetch('/table/vendor/underscore-min.js').then(r => r.text()),
        reg[sheet] && reg[sheet].i18n ? fetch(base + 'translation.json').then(r => r.ok ? r.json() : {}).catch(() => ({})) : {}]);
      RS.underscore = us;
      RS.build(html, css, tr);
      RS.load(pending);
      if (p.get('run') || p.get('warm')) {   // opened hidden, to roll its buttons (a link in the chat, the action bar)
        document.body.classList.add('runonly');
        RS.onRolled = () => parent.postMessage({ t: 'ranButton' }, location.origin);
        // a roll that asks a question (?{...}) needs to be seen: the table shows this frame until it's answered
        new MutationObserver(() => { if (!$('#modal').hidden) parent.postMessage({ t: 'runNeedsUI' }, location.origin); else setTimeout(() => parent.postMessage({ t: 'ranButton' }, location.origin), 1500); })
          .observe($('#modal'), { attributes: true, attributeFilter: ['hidden'] });
        setTimeout(() => { if (!p.get('run') || !RS.runButton(p.get('run'))) parent.postMessage({ t: 'ranButton' }, location.origin); }, 300);
      }
    } catch (e) { $('#sheet').replaceChildren(h('p', { class: 'err', style: 'padding:20px' }, e.message)); }
  }
  function open() { V.send({ t: 'charOpen', char: chid }).catch(e => $('#sheet').replaceChildren(h('p', { class: 'err', style: 'padding:20px' }, e.message))); }

  // the level-up wizard and the skill tree live in the table's window: a popped-out sheet asks it to open them
  V.on('charState', c => {
    if (c.id !== chid || embed || !window.opener || !c.canEdit) return;
    const ask = t => () => { try { window.opener.postMessage({ t, ch: chid }, location.origin); } catch (e) { V.toast('Open it from the table', true); } };
    $('#levelBtn').hidden = false; $('#levelBtn').onclick = ask('levelUp');
    $('#treeBtn').hidden = false; $('#treeBtn').onclick = ask('skillTree');
  });
  if (embed) {
    $('#popout').hidden = false;
    $('#popout').onclick = () => {
      const url = location.pathname + '?c=' + cid + '&ch=' + chid;
      window.open(url, 'sheet-' + chid, 'width=920,height=960');
      parent.postMessage({ t: 'sheetPoppedOut', ch: chid }, location.origin);
    };
  }
  // a roll with the sheet set a certain way first (a versatile weapon in two hands: its tickbox, then its attack): each
  // step's changes go in as if typed, the sheet's workers do their work, then the button is pressed
  const settle = async () => { let last = '', same = 0; for (let i = 0; i < 25 && same < 2; i++) { await new Promise(r => setTimeout(r, 120)); const now = JSON.stringify(RS.attrs()); same = now === last ? same + 1 : 0; last = now; } };
  async function runWith(ref, steps) {
    for (const st of steps || []) {
      const diff = Object.entries(st || {}).filter(([k, v]) => String(RS.attrs()[k.toLowerCase()] ?? '') !== String(v));
      if (!diff.length) continue;
      RS.setAttrs(Object.fromEntries(diff)); await settle();
    }
    return RS.runButton(ref);
  }
  window.addEventListener('message', e => {
    if (e.origin === location.origin && e.data && e.data.t === 'runButton' && built) { if (e.data.steps) runWith(e.data.ref, e.data.steps); else RS.runButton(e.data.ref); }
    if (e.origin === location.origin && e.data && e.data.t === 'night') applyTone();
    if (e.origin === location.origin && e.data && e.data.t === 'toggleTone') toggleTone();
  });
  // The 5e sheets wear the site's colours (sheets/theme.css), or "paper": a light sheet whatever the theme. Other sheets
  // have night mode (the page turned negative). Each remembered in this browser; the table's button and this one share it.
  const themed = () => /^dnd5e/.test(document.body.dataset.sheet || '');
  const flag = (k, def) => { let v = null; try { v = localStorage.getItem(k); } catch (e) { /* blocked */ } return v == null ? def : v === '1'; };
  const night = () => flag('vtt-sheet-night', matchMedia('(prefers-color-scheme: dark)').matches);
  const paper = () => flag('vtt-sheet-paper', false);
  function applyTone() {
    document.body.classList.toggle('night', !themed() && night());
    document.body.classList.toggle('paper', themed() && paper());
    const b = $('#nightBtn');
    if (themed()) { b.textContent = '◐'; b.title = paper() ? 'Back to the theme’s colours' : 'A light sheet, like paper'; }
    else { b.textContent = '☾'; b.title = 'Night mode on or off'; }
  }
  function toggleTone() {
    const [k, v] = themed() ? ['vtt-sheet-paper', paper()] : ['vtt-sheet-night', night()];
    try { localStorage.setItem(k, v ? '0' : '1'); } catch (e) { /* blocked */ }
    applyTone();
  }
  applyTone();
  window.addEventListener('storage', e => { if (e.key === 'vtt-sheet-night' || e.key === 'vtt-sheet-paper') applyTone(); });
  $('#nightBtn').onclick = toggleTone;
  V.connect(cid, null, { lite: true });
})();
