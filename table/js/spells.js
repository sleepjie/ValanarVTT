/* Spells: every spell as a card, in the Spells tab.
 *  - the compendium: the SRD 5.1 spells (data/spells-srd.json) and the SRD 5.2's (data/spells-srd52.json), plus whatever the GM has brought in (other books,
 *    homebrew), kept by the server (/api/compendium/spells). A spell brought in replaces the SRD one of the same name.
 *  - V.spellCardEl(spell), V.showSpellCard(spell): a card, and a card up close with what you can do with it
 *  - the tab: folders by level, search, a class filter; drag a spell onto a character (Journal, sheet, token)
 *    to put it on their sheet's spell list
 *  - in chat: click a card to show it to everyone
 *  - a switch at the top turns the tab to the feature cards (features.js) */
'use strict';
(function () {
const { $, h, state, on } = V;
const DRAG = 'text/x-vtt-spell';
V.spellDragType = DRAG;

// ───────── the compendium ─────────
let srd = null, srd52 = null, extra = [], loadP = null;
V.loadSpells = (force) => (!force && loadP) || (loadP = Promise.all([
  srd ? Promise.resolve(srd) : fetch('/table/data/spells-srd.json').then(r => r.json()),
  srd52 ? Promise.resolve(srd52) : fetch('/table/data/spells-srd52.json').then(r => r.ok ? r.json() : null).catch(() => null),
  fetch('/api/compendium/spells', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : { spells: [] }).catch(() => ({ spells: [] }))
]).then(([s, s52, x]) => { srd = s; srd52 = s52; extra = x.spells || []; V.emit('spellsLoaded'); }).catch(e => { loadP = null; throw e; }));
// the spells of an edition (the campaign's, V.edition, when none is given): the SRD 5.1's for the 2014 rules, the
// SRD 5.2's for the 2024 rules, both for 'both' (and 'all'); a book's spell takes the place of the SRD's of the same
// name and rules. (No SRD 5.2 here: the SRD 5.1's under the 2024 rules too, unless a 2024 book's spells are in.)
function allSpells(ed) {
  ed = ed || (V.listEdition ? V.listEdition() : '');
  const fits = x => ed === 'all' || !V.fitsEdition || V.fitsEdition(x, ed), mine = extra.filter(fits);   // ('all': every book's, as before)
  const edOf = x => (V.editionOf && V.editionOf(x)) || '';
  const brought = new Set(mine.map(s => s.name.toLowerCase() + '|' + edOf(s)));
  const srdList = [];
  if (srd && (ed !== '2024' || (!srd52 && !mine.some(x => edOf(x) === '2024')))) srdList.push(...srd.spells);
  if (srd52 && ed !== '2014') srdList.push(...srd52.spells);
  const left = srdList.filter(s => !brought.has(s.name.toLowerCase() + '|' + edOf(s)) && !brought.has(s.name.toLowerCase() + '|'));   // (homebrew of the same name: either)
  return mine.concat(left).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}
V.allSpells = allSpells;

const ORD = n => n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : n + 'th';
const SCHOOL = s => s ? s[0].toUpperCase() + s.slice(1) : '';
V.spellTypeLine = sp => sp.level ? `${ORD(sp.level)}-level ${sp.school || ''}${sp.ritual ? ' (ritual)' : ''}` : `${SCHOOL(sp.school)} cantrip`;
const levelName = n => n ? `${ORD(n)} level` : 'Cantrips';

// ───────── a card ─────────
V.spellCardEl = function (sp, o) {
  o = o || {};
  const art = h('div', { class: 'ca' }, V.itemPic(sp));
  const stat = (k, v) => v ? h('div', { class: 'sst' }, h('b', null, k), h('span', null, v)) : null;
  const text = h('div', { class: 'cx' });
  if (!o.mini) {
    text.append(h('div', { class: 'sstats' },
      stat('Casting time', sp.time), stat('Range', sp.range),
      stat('Components', [sp.components, sp.material ? `(${sp.material})` : ''].filter(Boolean).join(' ')),
      stat('Duration', sp.duration)));
    const body = h('div', { class: 'ctext' }); body.innerHTML = V.itemTextHTML(sp.text || '');
    text.append(body);
    if (sp.higher) { const hl = h('div', { class: 'ctext shigher' }); hl.innerHTML = V.itemTextHTML('**At higher levels.** ' + sp.higher); text.append(hl); }
  }
  const tags = [sp.concentration ? h('span', { class: 'stag', title: 'Concentration' }, 'C') : null, sp.ritual ? h('span', { class: 'stag', title: 'Ritual' }, 'R') : null];
  return h('div', { class: `icard spell s-${sp.school || 'evocation'}` + (o.mini ? ' mini' : ''), title: o.mini ? sp.name : null, onclick: o.onclick || null },
    h('div', { class: 'cframe' },
      h('div', { class: 'ct' }, h('span', { class: 'cn' }, sp.name), h('span', { class: 'slv', title: levelName(sp.level) }, sp.level ? String(sp.level) : '✦')),
      art,
      h('div', { class: 'cty' }, h('span', { class: 'cyt' }, V.spellTypeLine(sp)), ...tags, h('span', { class: 'crr', title: SCHOOL(sp.school) })),
      o.mini ? null : text,
      h('div', { class: 'cb' },
        h('span', { class: 'cw' }, [(sp.classes || []).join(', '), sp.source && sp.source !== 'SRD' ? sp.source + (sp.page ? ' p' + sp.page : '') : ''].filter(Boolean).join(' · ')),
        sp.dice ? h('span', { class: 'cs' }, `${sp.dice}${sp.damage ? ' ' + sp.damage : ''}`) : sp.heal ? h('span', { class: 'cs' }, sp.heal.replace(/MOD/, 'mod') + ' healing') : null)));
};

// ───────── a card up close ─────────
let view = null;
const closeView = () => { if (view) { view.remove(); view = null; } };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && view) closeView(); });
const charOf = id => (state.camp.characters || []).find(c => c.id === id);
const casters = () => (state.camp.characters || []).filter(c => c.canEdit && !c.archived && /^dnd5e/.test(c.sheet || 'dnd5e'));
V.learnSpell = function (cid, sp) {
  const ch = charOf(cid); if (!ch || !sp) return;
  return V.op({ t: 'spell.learn', char: cid, spell: sp }).then(() => V.toast(`${sp.name} → ${ch.name}’s spells`)).catch(() => {});
};
function toChat(sp) { V.send({ t: 'showSpell', spell: sp }).then(() => V.toast('Shown in the chat')).catch(e => V.toast(e.message, true)); }
function setDrag(e, sp) {
  e.dataTransfer.setData(DRAG, JSON.stringify(sp));
  e.dataTransfer.setData('text/plain', sp.name);
  e.dataTransfer.effectAllowed = 'copy';
  document.body.classList.add('itemdrag');
}
V.readSpellDrag = e => { try { return JSON.parse(e.dataTransfer.getData(DRAG)); } catch (err) { return null; } };
V.showSpellCard = function (sp) {
  closeView();
  if (!sp) return;
  const card = V.spellCardEl(sp);
  card.classList.add('big');
  card.draggable = true;
  card.title = 'Click: show it in the chat · drag: onto a character to learn it';
  card.addEventListener('dragstart', e => { setDrag(e, sp); requestAnimationFrame(() => view && view.classList.add('away')); });
  card.addEventListener('dragend', closeView);
  card.addEventListener('click', () => toChat(sp));
  const acts = [h('button', { class: 'btn sm', onclick: () => toChat(sp) }, 'Show in chat')];
  const mine = casters();
  if (mine.length === 1) acts.push(h('button', { class: 'btn sm primary', onclick: () => V.learnSpell(mine[0].id, sp) }, `Learn (${mine[0].name})`));
  else if (mine.length) acts.push(h('select', { class: 'btn sm primary', onchange: e => { const id = e.target.value; e.target.value = ''; if (id) V.learnSpell(id, sp); } },
    h('option', { value: '' }, 'Learn…'), ...mine.map(c => h('option', { value: c.id }, c.name))));
  if (V.isGM()) {
    const own = extra.some(x => x.id === sp.id);
    acts.push(h('button', { class: 'btn sm', onclick: () => { closeView(); editSpell(own ? sp : Object.assign({}, sp, { id: null, source: 'Homebrew' })); } }, own ? 'Edit' : 'Copy to edit'));
    if (own) acts.push(h('button', { class: 'btn sm danger', onclick: async () => {
      if (!confirm(`Remove “${sp.name}” from the spells you’ve brought in?`)) return;
      try { await api('/api/compendium/spells?id=' + encodeURIComponent(sp.id), { method: 'DELETE' }); closeView(); await V.loadSpells(true); } catch (e) { V.toast(e.message, true); }
    } }, 'Remove'));
  }
  const credit = V.sourceName ? V.sourceName(sp) : /^srd52:/.test(String(sp.id || '')) ? 'SRD 5.2 · CC-BY-4.0 · Wizards of the Coast' : String(sp.id || '').startsWith('srd:') ? 'SRD 5.1 · CC-BY-4.0 · Wizards of the Coast' : sp.source || 'Homebrew';
  view = h('div', { class: 'cardview', onclick: e => { if (e.target === view) closeView(); } },
    h('div', { class: 'cvwrap' }, card, h('div', { class: 'cvacts' }, ...acts), h('div', { class: 'cvcredit' }, credit)),
    h('button', { class: 'cvx', title: 'Close (Esc)', onclick: closeView }, '×'));
  document.body.append(view);
};

// ───────── chat ─────────
V.spellMsgEl = function (m) {
  const sp = m.spell || {};
  const mini = h('div', { class: `chatcard spellcc s-${sp.school || 'evocation'}`, title: 'Click to see the whole card', draggable: 'true',
      onclick: () => V.showSpellCard(sp), ondragstart: e => setDrag(e, sp) },
    h('div', { class: 'ccart' }, V.itemPic(sp)),
    h('div', { class: 'ccbody' },
      h('div', { class: 'ccname' }, sp.name),
      h('div', { class: 'cctype' }, V.spellTypeLine(sp)),
      h('div', { class: 'ccstats' }, [sp.time, sp.range, sp.duration].filter(Boolean).join(' · ')),
      (() => { const d = h('div', { class: 'cctext' }); d.innerHTML = V.itemTextHTML(sp.text || ''); return d; })()));
  return h('div', { class: 'msg itemmsg' + (m.gmOnly ? ' private' : ''), style: `--c:${m.color || '#c9a45c'}` },
    h('div', { class: 'who' }, m.from, m.gmOnly ? h('span', { class: 'tag' }, 'GM only') : null), mini);
};

// ───────── the Spells tab ─────────
let filt = { q: '', cls: '', open: { 0: true } };
try { Object.assign(filt, JSON.parse(localStorage.getItem('vtt-spells-filter') || '{}')); } catch (e) { /* not kept */ }
const keep = () => { try { localStorage.setItem('vtt-spells-filter', JSON.stringify(filt)); } catch (e) { /* not kept */ } };
const FOLDER = '<svg viewBox="0 0 24 24"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h4.2l2 2.2h8.8A1.5 1.5 0 0 1 21 8.7v9.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z" fill="currentColor"/></svg>';
V.folderIcon = colour => { if (window.VUI) return VUI.folder(colour, 'fic'); const s = h('span', { class: 'fic' }); s.innerHTML = FOLDER; return s; };
function spellRow(sp) {
  return h('div', { class: `irow srow s-${sp.school}`, draggable: 'true', title: 'Click for the card · drag onto a character to learn it',
      onclick: () => V.showSpellCard(sp), ondragstart: e => setDrag(e, sp) },
    h('span', { class: 'iic' }, V.itemPic(sp)),
    h('span', { class: 'inm' }, h('b', null, sp.name + (V.edTag ? V.edTag(sp) : '')), h('span', null, [V.spellTypeLine(sp), sp.source && sp.source !== 'SRD' ? sp.source : ''].filter(Boolean).join(' · '))),
    h('span', { class: 'stags' }, sp.concentration ? h('i', { title: 'Concentration' }, 'C') : null, sp.ritual ? h('i', { title: 'Ritual' }, 'R') : null));
}
function renderSpells() {
  const box = $('#tab-spells'); if (!box || !state.camp) return;
  // the tab holds two decks: spells, and features (classes, races, feats, the actions in combat)
  const side = h('div', { class: 'deckswitch' }, ...[['spells', 'Spells'], ['features', 'Features']].map(([k, l]) =>
    h('button', { class: (filt.view || 'spells') === k ? 'on' : '', onclick: () => { filt.view = k; keep(); renderSpells(); } }, l)));
  if (filt.view === 'features' && V.renderFeatures) return V.renderFeatures(box, side);
  if (!srd) { box.replaceChildren(h('p', { class: 'muted' }, 'Opening the spells…')); V.loadSpells().catch(() => box.replaceChildren(h('p', { class: 'muted' }, 'Couldn’t load the spells.'))); return; }
  const all = allSpells(), gm = V.isGM();
  const classes = [...new Set(all.flatMap(s => s.classes || []))].sort();
  const list = h('div', { class: 'ftree' });
  const draw = () => {
    const q = filt.q.trim().toLowerCase();
    const match = all.filter(s => (!filt.cls || (s.classes || []).includes(filt.cls)) &&
      (!q || s.name.toLowerCase().includes(q) || (s.school || '').includes(q) || (s.source || '').toLowerCase() === q));
    const by = new Map(); for (const s of match) { if (!by.has(s.level)) by.set(s.level, []); by.get(s.level).push(s); }
    list.replaceChildren(...[...by.keys()].sort((a, b) => a - b).map(lv => {
      const open = q ? true : !!filt.open[lv];
      const kids = by.get(lv);
      return h('div', { class: 'fold' + (open ? ' open' : '') },
        h('button', { class: 'fhead', onclick: () => { if (q) return; filt.open[lv] = !filt.open[lv]; keep(); draw(); } },
          h('span', { class: 'tw' }, VUI.chev(open)), V.folderIcon(), h('b', null, levelName(lv)), h('span', { class: 'fn' }, kids.length)),
        open ? h('div', { class: 'fkids' }, ...kids.slice(0, q ? 80 : 400).map(spellRow)) : null);
    }), match.length ? null : h('p', { class: 'muted small', style: 'padding:8px' }, 'No spells match.'));
  };
  const search = h('input', { type: 'search', placeholder: `Search ${all.length} spells…`, value: filt.q, class: 'isearch', oninput: e => { filt.q = e.target.value; keep(); draw(); } });
  const cls = h('select', { class: 'irar', onchange: e => { filt.cls = e.target.value; keep(); draw(); } },
    h('option', { value: '' }, 'Every class'), ...classes.map(c => h('option', { value: c, selected: filt.cls === c || null }, c)));
  const sources = [...new Set(extra.map(s => s.source || 'Homebrew'))];
  draw();
  box.replaceChildren(side,
    h('div', { class: 'ihead' }, search, gm ? V.ib('import', null, { class: 'btn sm', title: 'Bring in spells, items and features from other books (5etools files)', onclick: importDialog }) : null,
      gm ? h('button', { class: 'btn sm primary', onclick: () => editSpell({}) }, 'New') : null),
    h('div', { class: 'row', style: 'margin:6px 0' }, cls, V.edSwitch ? V.edSwitch() : null, h('span', { class: 'muted small' }, sources.length ? 'SRD + ' + sources.join(', ') : 'SRD 5.1')),
    list,
    h('p', { class: 'muted small icredit', title: srd.credit }, 'Spells from the SRD 5.1 and SRD 5.2 by Wizards of the Coast, CC-BY-4.0. Pictures from game-icons.net, CC BY 3.0.'));
}
on('spellsLoaded', () => { if ($('#tab-spells') && $('#tab-spells').classList.contains('on')) renderSpells(); });
on('tab', name => { if (name === 'spells') renderSpells(); });
V.renderSpellsTab = renderSpells;

// ───────── bringing spells in (GM) ─────────
const api = (url, opts) => fetch(url, Object.assign({ credentials: 'same-origin' }, opts)).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; });
// one dialog for every kind: a 5etools file can hold spells, items, a class with its subclasses, races, feats…
function importDialog() { V.compendiumImport('spells'); }
V.compendiumImport = function (focus) {
  const modal = $('#modal'), close = () => { modal.hidden = true; modal.replaceChildren(); };
  const status = h('div', { class: 'muted small', style: 'min-height:1.4em;white-space:pre-line' });
  const KINDS = [['spells', 'spell', () => extra, '/api/compendium/spells'], ['items', 'item', () => (V.importedItems ? V.importedItems() : []), '/api/compendium/items'],
    ['features', 'feature', () => (V.importedFeatures ? V.importedFeatures() : []), '/api/compendium/features'],
    ['monsters', 'monster', () => (V.importedMonsters ? V.importedMonsters() : []), '/api/compendium/monsters']];
  const reload = () => Promise.all([V.loadSpells(true), V.loadItems ? V.loadItems(true) : null, V.loadFeatures ? V.loadFeatures(true) : null, V.loadMonsters ? V.loadMonsters(true) : null].map(p => p && p.catch(() => null)));
  const have = h('div', { class: 'spsrc' });
  const drawHave = () => {
    const rows = [];
    for (const [k, word, list, url] of KINDS) {
      const m = new Map(); for (const x of list()) m.set(x.source || 'Homebrew', (m.get(x.source || 'Homebrew') || 0) + 1);
      for (const [src, n] of [...m].sort()) rows.push(h('div', { class: 'row' }, h('b', null, src), h('span', { class: 'muted' }, `${n} ${word}${n === 1 ? '' : 's'}`), h('div', { class: 'grow' }),
        h('button', { class: 'btn sm danger', onclick: async () => {
          if (!confirm(`Remove all ${n} ${word}s from ${src}?`)) return;
          try { await api(url + '?source=' + encodeURIComponent(src), { method: 'DELETE' }); } catch (e) { V.toast(e.message, true); }
          await reload(); drawHave();
        } }, 'Remove')));
    }
    have.replaceChildren(...(rows.length ? rows : [h('p', { class: 'muted small' }, 'Nothing brought in yet: the table has the SRD 5.1’s spells, items and features.')]));
  };
  drawHave(); reload().then(drawHave);   // the Items and Features lists load when their tabs first open
  const said = r => [r.spells && `${r.spells.added} new spells, ${r.spells.replaced} updated`, r.spellClasses && 'class lists for spells',
    r.items && `${r.items.added} new items, ${r.items.replaced} updated`, r.features && `${r.features.added} new features, ${r.features.replaced} updated`, r.monsters && `${r.monsters.added} new monsters, ${r.monsters.replaced} updated`].filter(Boolean).join(' · ');
  const send = async (body, label) => {
    status.textContent = `Bringing in ${label}…`;
    try { const r = await api('/api/compendium/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }); return `${label}: ${said(r)}`; }
    catch (e) { return `${label}: ${e.message}`; }
  };
  const many = async (jobs) => {
    const out = [];
    for (const [body, label] of jobs) { out.push(await send(await body(), label)); status.textContent = out.join('\n') + (out.length < jobs.length ? '\n…' : ''); }
    await reload(); drawHave();
  };
  const file = h('input', { type: 'file', accept: '.json,application/json', multiple: true, onchange: async () => { const fs = [...file.files]; file.value = ''; await many(fs.map(f => [() => f.text(), f.name])); } });
  const link = h('input', { type: 'url', placeholder: 'https://…/items.json', style: 'flex:1' });
  const own = h('p', { class: 'muted small' }, 'A file of this table’s own item cards (exported from another campaign)? ', h('a', { href: '#', onclick: e => { e.preventDefault(); close(); V.importCards && V.importCards(); } }, 'Add them to this campaign’s homebrew'), '.');
  modal.replaceChildren(h('div', { class: 'dialog' },
    h('div', { class: 'dh' }, h('h2', null, 'Bring in books'), h('button', { onclick: close }, '×')),
    h('div', { class: 'db' },
      h('p', null, 'The table comes with the SRD 5.1’s spells, items and features, which are free to share. The rest of the Player’s Handbook, the Dungeon Master’s Guide, Xanathar’s, Tasha’s and the other books aren’t, so bring in your own copies: they’re kept on this server, for your campaigns only, and never go in the table’s code.'),
      h('p', { class: 'muted small' }, 'It reads 5etools data files, several at once:'),
      h('ul', { class: 'muted small', style: 'margin:0 0 8px 18px;padding:0' },
        h('li', null, h('b', null, 'Spells'), ': spells-phb.json, spells-xge.json, spells-tce.json…, and gendata-spell-source-lookup.json so they know their classes'),
        h('li', null, h('b', null, 'Items'), ': items.json (every book’s magic items), items-base.json (weapons, armour, gear) and magicvariants.json (+1 weapons and the like)'),
        h('li', null, h('b', null, 'Class and subclass features'), ': class-fighter.json, class-wizard.json… (the class folder), class-artificer.json for the artificer'),
        h('li', null, h('b', null, 'Races, feats, options'), ': races.json, feats.json and optionalfeatures.json (invocations, fighting styles, maneuvers, metamagic, infusions)')),
      h('p', { class: 'muted small' }, 'Something brought in replaces the SRD card of the same name. Bringing a file in again updates what came from it. Optional class features (Tasha’s) are listed, but not given to characters on their own.'),
      h('label', null, 'From files on this computer'), file,
      h('label', { style: 'margin-top:10px' }, 'Or from a link'),
      h('div', { class: 'row' }, link, h('button', { class: 'btn primary', onclick: () => link.value.trim() && many([[async () => JSON.stringify({ url: link.value.trim() }), link.value.trim().split('/').pop()]]) }, 'Bring in')),
      status,
      h('h3', { style: 'margin:14px 0 6px' }, 'Brought in'), have,
      focus === 'items' ? own : null,
      focus === 'spells' ? h('p', { class: 'muted small' }, h('a', { href: '#', onclick: e => { e.preventDefault(); exportSpells(); } }, 'Download the spells you’ve brought in'), ' (to move them to another table).') : null),
    h('div', { class: 'df' }, h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: close }, 'Done'))));
  modal.hidden = false;
};
function exportSpells() {
  const blob = new Blob([JSON.stringify({ spells: extra }, null, 1)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: 'spells.json' }); document.body.append(a); a.click(); a.remove();
}

// ───────── the GM's own spells ─────────
const SCHOOLS = ['abjuration', 'conjuration', 'divination', 'enchantment', 'evocation', 'illusion', 'necromancy', 'transmutation'];
function editSpell(src) {
  const own = src && src.id && extra.some(x => x.id === src.id);
  const sp = Object.assign({ name: 'New spell', level: 1, school: 'evocation', time: '1 action', range: '60 feet', components: 'V, S', duration: 'Instantaneous', classes: [], text: '', source: 'Homebrew' }, JSON.parse(JSON.stringify(src || {})));
  delete sp.gi;
  const modal = $('#modal'), close = () => { modal.hidden = true; modal.replaceChildren(); };
  const preview = h('div', { class: 'iepv' });
  const draw = () => { const c = V.spellCardEl(sp); c.classList.add('big'); preview.replaceChildren(c); };
  const field = (label, inp, wide) => h('div', { class: wide ? 'wide' : null }, h('label', null, label), inp);
  const txt = (k, ph) => h('input', { value: sp[k] || '', placeholder: ph || '', oninput: e => { sp[k] = e.target.value; draw(); } });
  const save = async () => {
    try {
      const r = await api('/api/compendium/spells', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ spell: Object.assign({}, sp, { id: own ? sp.id : undefined }) }) });
      close(); await V.loadSpells(true); V.showTab('spells'); V.showSpellCard(r.spell);
    } catch (e) { V.toast(e.message, true); }
  };
  modal.replaceChildren(h('div', { class: 'dialog itemedit' },
    h('div', { class: 'dh' }, h('h2', null, own ? 'Edit spell' : 'New spell'), h('button', { onclick: close }, '×')),
    h('div', { class: 'db' },
      h('div', { class: 'ieform' },
        field('Name', txt('name'), true),
        field('Level', h('select', { onchange: e => { sp.level = +e.target.value; draw(); } }, ...[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => h('option', { value: n, selected: sp.level === n || null }, n ? ORD(n) : 'Cantrip')))),
        field('School', h('select', { onchange: e => { sp.school = e.target.value; draw(); } }, ...SCHOOLS.map(s => h('option', { value: s, selected: sp.school === s || null }, SCHOOL(s))))),
        field('Casting time', txt('time', '1 action')), field('Range', txt('range', '60 feet')),
        field('Components', txt('components', 'V, S, M')), field('Material', txt('material', 'a pinch of sulphur')),
        field('Duration', txt('duration', 'Concentration, up to 1 minute')),
        field('Classes', h('input', { value: (sp.classes || []).join(', '), placeholder: 'Wizard, Sorcerer', oninput: e => { sp.classes = e.target.value.split(',').map(x => x.trim()).filter(Boolean); draw(); } })),
        h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: !!sp.concentration, onchange: e => { sp.concentration = e.target.checked; draw(); } }), 'Concentration'),
        h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: !!sp.ritual, onchange: e => { sp.ritual = e.target.checked; draw(); } }), 'Ritual'),
        field('Damage dice', txt('dice', '8d6')), field('Damage type', txt('damage', 'fire')),
        field('Saving throw', h('select', { onchange: e => { sp.save = e.target.value; } }, ...['', 'STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map(s => h('option', { value: s, selected: (sp.save || '') === s || null }, s || 'None')))),
        field('Spell attack', h('select', { onchange: e => { sp.attack = e.target.value; } }, ...[['', 'None'], ['melee', 'Melee'], ['ranged', 'Ranged']].map(([v, l]) => h('option', { value: v, selected: (sp.attack || '') === v || null }, l)))),
        field('Text (markdown: **bold**, *italic*, blank line between paragraphs)', h('textarea', { rows: 8, oninput: e => { sp.text = e.target.value; draw(); } }, sp.text || ''), true),
        field('At higher levels', h('textarea', { rows: 2, oninput: e => { sp.higher = e.target.value; draw(); } }, sp.higher || ''), true),
        field('Book', txt('source', 'Homebrew'))),
      preview),
    h('div', { class: 'df' }, h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: close }, 'Cancel'), h('button', { class: 'btn primary', onclick: save }, own ? 'Save' : 'Make spell'))));
  modal.hidden = false;
  draw();
}
V.editSpell = editSpell;

// ───────── how many spells a caster has, and a list to pick them from ─────────
// 5e's tables (the 2014 Player's Handbook; the 2024 book's are close): the highest spell level, cantrips, and how many
// spells are known or prepared at a level (castMod: the casting ability's modifier, for the classes that prepare).
const CASTS = { Bard: 'full', Cleric: 'full', Druid: 'full', Sorcerer: 'full', Wizard: 'full', Paladin: 'half', Ranger: 'half', Artificer: 'art', Warlock: 'pact' };
const CANTRIPS = { Bard: [[1, 2], [4, 3], [10, 4]], Cleric: [[1, 3], [4, 4], [10, 5]], Druid: [[1, 2], [4, 3], [10, 4]], Sorcerer: [[1, 4], [4, 5], [10, 6]],
  Warlock: [[1, 2], [4, 3], [10, 4]], Wizard: [[1, 3], [4, 4], [10, 5]], Artificer: [[1, 2], [10, 3], [14, 4]] };
const KNOWN = { Bard: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22], Sorcerer: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15],
  Warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15], Ranger: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11] };
V.CASTING_ABILITY = { Bard: 'cha', Cleric: 'wis', Druid: 'wis', Sorcerer: 'cha', Wizard: 'int', Paladin: 'cha', Ranger: 'wis', Artificer: 'int', Warlock: 'cha' };
V.spellPlanFor = function (cls, lv, castMod) {
  const how = CASTS[cls]; if (!how) return null;
  lv = Math.max(1, Math.min(20, +lv || 1)); castMod = +castMod || 0;
  const top = how === 'full' ? Math.min(9, Math.ceil(lv / 2)) : how === 'pact' ? Math.min(5, Math.ceil(lv / 2))
    : how === 'art' ? Math.min(5, Math.floor((lv - 1) / 4) + 1) : lv < 2 ? 0 : Math.min(5, Math.floor((lv - 1) / 4) + 1);
  let cantrips = 0; for (const [l, n] of CANTRIPS[cls] || []) if (lv >= l) cantrips = n;
  const prepares = cls === 'Cleric' || cls === 'Druid' || cls === 'Wizard' || cls === 'Paladin' || cls === 'Artificer';
  const total = KNOWN[cls] ? KNOWN[cls][lv - 1] : Math.max(1, cls === 'Paladin' || cls === 'Artificer' ? Math.floor(lv / 2) + castMod : lv + castMod);
  return { top, cantrips, total: top ? total : 0, prepares, how, book: cls === 'Wizard' ? 6 + 2 * (lv - 1) : 0 };
};
// which classes a spell is on: its own list, else the SRD's card of the same name (books brought in may not say)
V.spellClasses = function (sp) {
  if (sp && sp.classes && sp.classes.length) return sp.classes;
  const n = String(sp && sp.name || '').toLowerCase(), e = V.editionOf ? V.editionOf(sp) : '';
  const twin = (e === '2024' && srd52 && srd52.spells.find(x => x.name.toLowerCase() === n)) || (srd && srd.spells.find(x => x.name.toLowerCase() === n)) || (srd52 && srd52.spells.find(x => x.name.toLowerCase() === n));
  return twin ? twin.classes || [] : [];
};
// spells a caster would reach for: those first, then the rest of the class's list at random
V.autoSpells = function (cls, plan, ed, likes) {
  const norm = x => String(x || '').toLowerCase().replace(/[’']/g, "'").trim();
  const pool = allSpells(ed).filter(x => V.spellClasses(x).some(c => norm(c) === norm(cls)));
  const like = (likes || []).map(norm), picked = [];
  const take = (l, n) => {
    const at = pool.filter(x => (x.level || 0) === l);
    const first = at.filter(x => like.includes(norm(x.name))).sort((p, q) => like.indexOf(norm(p.name)) - like.indexOf(norm(q.name)));
    picked.push(...first.concat(at.filter(x => !first.includes(x)).sort(() => Math.random() - 0.5)).slice(0, n));
  };
  if (plan.cantrips) take(0, plan.cantrips);
  // the levelled ones spread from the top down: at least one of the highest, more of the lower
  const w = []; for (let l = 1; l <= plan.top; l++) w.push(plan.top - l + 1);
  const sum = w.reduce((a, b) => a + b, 0) || 1; let left = plan.total;
  const per = w.map(x => Math.floor(plan.total * x / sum));
  left -= per.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0 && per.length; i = (i + 1) % per.length, left--) per[i]++;
  if (plan.top && !per[plan.top - 1] && plan.total) { per[plan.top - 1] = 1; const j = per.findIndex(x => x > 1); if (j >= 0) per[j]--; }
  per.forEach((n, i) => { if (n) take(i + 1, n); });
  return picked;
};
// the picker: a class's spells by level, with how many to choose; o { cls, plan, ed, picked: [spell], onchange(list) }
V.spellPicker = function (o) {
  const norm = x => String(x || '').toLowerCase();
  const pool = allSpells(o.ed).filter(x => V.spellClasses(x).some(c => norm(c) === norm(o.cls)) && (x.level || 0) <= o.plan.top);
  let picked = (o.picked || []).slice(), q = '', lvF = -1;
  const box = h('div', { class: 'spk' }), list = h('div', { class: 'spklist' }), counts = h('div', { class: 'spkcount' });
  const search = h('input', { type: 'search', placeholder: 'Find a spell…', oninput: e => { q = e.target.value.toLowerCase(); draw(); } });
  const levels = h('div', { class: 'seg spklv' });
  const has = sp => picked.some(x => x.name === sp.name);
  const nC = () => picked.filter(x => !(x.level || 0)).length, nL = () => picked.filter(x => x.level).length;
  const drawCounts = () => counts.replaceChildren(
    o.plan.cantrips ? h('span', { class: nC() > o.plan.cantrips ? 'over' : nC() === o.plan.cantrips ? 'ok' : '' }, `Cantrips ${nC()} / ${o.plan.cantrips}`) : null,
    o.plan.total ? h('span', { class: nL() > o.plan.total ? 'over' : nL() === o.plan.total ? 'ok' : '' }, `Spells ${nL()} / ${o.plan.total}${o.plan.prepares ? ' prepared' : ' known'}`) : null,
    h('button', { class: 'btn sm', title: 'Pick for me (spells a caster of this kind reaches for, the rest at random)', onclick: () => { picked = V.autoSpells(o.cls, o.plan, o.ed, o.likes); changed(); } }, '✦ Pick for me'),
    picked.length ? h('button', { class: 'btn sm', onclick: () => { picked = []; changed(); } }, 'Clear') : null);
  const changed = () => { drawCounts(); draw(); if (o.onchange) o.onchange(picked.slice()); };
  const draw = () => {
    levels.replaceChildren(...[[-1, 'All']].concat(Array.from({ length: o.plan.top + 1 }, (_, i) => [i, i ? String(i) : 'Cantrips'])).map(([v, l]) =>
      h('button', { class: lvF === v ? 'on' : null, onclick: () => { lvF = v; draw(); } }, l)));
    const shown = pool.filter(x => (lvF < 0 || (x.level || 0) === lvF) && (!q || norm(x.name).includes(q)));
    let last = -1; const rows = [];
    for (const sp of shown) {
      if ((sp.level || 0) !== last) { last = sp.level || 0; rows.push(h('div', { class: 'spksep' }, last ? `Level ${last}` : 'Cantrips')); }
      const on = has(sp);
      rows.push(h('label', { class: 'spkrow' + (on ? ' on' : ''), title: String(sp.text || '').slice(0, 400) },
        h('input', { type: 'checkbox', checked: on || null, onchange: e => { if (e.target.checked) picked.push(sp); else picked = picked.filter(x => x.name !== sp.name); changed(); } }),
        h('span', { class: 'spkn' }, sp.name), h('small', null, [sp.school, sp.concentration ? 'conc.' : '', sp.ritual ? 'ritual' : ''].filter(Boolean).join(' · ')),
        h('button', { class: 'spkread', title: 'Read it', onclick: e => { e.preventDefault(); V.showSpellCard(sp); } }, '?')));
    }
    list.replaceChildren(...(rows.length ? rows : [h('p', { class: 'muted small' }, pool.length ? 'Nothing like that.' : `No ${o.cls} spells to pick from yet.`)]));
  };
  drawCounts(); draw();
  box.append(h('div', { class: 'row spktop' }, search, levels), counts, list);
  box.getPicked = () => picked.slice();
  return box;
};
})();
