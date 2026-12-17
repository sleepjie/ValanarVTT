/* Characters: the journal tab, sheet panels (and pop-outs), token links, and sheet rolls in the chat. */
'use strict';
(function () {
const { $, h, state, on } = V;

// ───────────────────────── roll templates in the chat ─────────────────────────
//
// A sheet's roll template is drawn inside its own shadow root with the sheet's CSS, so the sheet's styles
// can't leak into the table and the table's can't spoil the template.

const sheetCache = new Map();   // sheet id -> Promise<{ templates: Map, css: CSSStyleSheet }>
const BASE_CSS = new CSSStyleSheet();
BASE_CSS.replaceSync(`
  :host { display: block; }
  .wrap { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 13px; line-height: 18px; color: #333; }
  .inlinerollresult { display: inline-block; min-width: 1.4em; text-align: center; padding: 0 3px; font-weight: bold; cursor: help;
    background: #fef68e; color: #000; border: 2px solid #fef68e; border-radius: 3px; }
  .inlinerollresult.fullcrit { border-color: #3fb315; }
  .inlinerollresult.fullfail { border-color: #b31515; }
  .inlinerollresult.importantroll { border-color: #4a57ed; }
  .plain { color: #e8e2d0; padding: 2px 2px; white-space: pre-wrap; }
  .sheet-pictos, .sheet-pictos-three, .sheet-pictos-custom, .sheet-d6-font, .sheet-d20-font { display: none !important; }
  table.sheet-rolltemplate-default { width: 100%; border-collapse: collapse; background: #fff; color: #333; border: 1px solid #999; }
  table.sheet-rolltemplate-default caption { background: #5c5c5c; color: #fff; font-weight: bold; padding: 4px; caption-side: top; }
  table.sheet-rolltemplate-default td { padding: 3px 6px; border-top: 1px solid #ddd; vertical-align: top; }
  table.sheet-rolltemplate-default td:first-child { font-weight: bold; width: 40%; }
`);
// ── one look for 5e rolls: the Legacy sheet's cards (atk, dmg, simple…) are redrawn as the Community sheet's
// banner card, and every banner is in the colour of the player who rolled
const THEME_CSS = new CSSStyleSheet();
THEME_CSS.replaceSync(`
  .sheet-rolltemplate-5eDefault .sheet-rt-header[class] { background-color: color-mix(in srgb, var(--c, #5c5c5c) 72%, #1b1b1b); text-shadow: 0 1px 2px rgba(0,0,0,.55); }
  .sheet-rolltemplate-5eDefault .sheet-rt-header[class]::before { border-right-color: color-mix(in srgb, var(--c, #5c5c5c) 40%, #000); }
  .sheet-rolltemplate-5eDefault .sheet-rt-header[class]::after { border-left-color: color-mix(in srgb, var(--c, #5c5c5c) 40%, #000); }
`);
const LEGACY_CARDS = new Set(['simple', 'atk', 'atkdmg', 'dmg', 'npc', 'npcatk', 'npcdmg', 'npcaction', 'spell', 'traits', 'desc']);
function fromLegacy(m) {
  const rolls = m.rolls || [];
  // a value: its links to other buttons made plain ("[Glaive](~…_dmg)" → "Glaive"), and nothing for a roll of a bare 0 (the sheet's empty bonuses)
  const plain = v => v == null ? v : String(v).replace(/\[([^\]]*)\]\(~[^)]*\)/g, '$1');
  const zero = v => { const mm = /^\s*\u0001(\d+)\u0002\s*$/.exec(v || ''), r = mm && rolls[+mm[1]]; return !!(r && +(r.computed != null ? r.computed : r.total) === 0 && !/d/i.test(r.expr || '')); };
  const P = new Map((m.props || []).map(([k, v]) => [k, zero(v) ? '' : plain(v)])), g = k => P.get(k), has = k => { const v = g(k); return v != null && String(v).trim() !== ''; };
  const out = [], put = (k, v) => { if (v != null && String(v).trim() !== '') out.push([k, String(v)]); };
  const T = m.template, attack = ['atk', 'atkdmg', 'npcatk', 'npcaction'].includes(T);
  const join = (...xs) => xs.filter(x => x && String(x).trim()).join(' ');
  const dmgOf = (a, b, c, d, e, f) => [join(g(a), g(b)), join(g(c), g(d)), join(g(e), g(f))].filter(Boolean).join(' + ');
  put('title', g('rname') || g('name') || (T === 'desc' ? m.from : ''));
  // under the title: who, and what kind of roll (as the Community sheet has it: "Patch • Ranged attack")
  const range = String(g('range') || ''), feet = Math.max(0, ...(range.match(/\d+/g) || ['0']).map(Number));
  const kind = has('spelllevel') && String(g('spelllevel')) !== '' && !/^(0|)$/.test(String(g('spelllevel')).trim()) || has('innate') ? 'Spell attack'
    : /\//.test(range) || feet > 10 ? 'Ranged attack' : 'Melee attack';
  const who = g('charname') || (T.startsWith('npc') ? g('name') && g('rname') ? g('name') : '' : '') || m.from || '';
  if (T === 'spell') put('subheader', g('level'));
  else if (['atk', 'atkdmg', 'dmg', 'npcatk', 'npcaction', 'npcdmg'].includes(T)) { put('subheader', who); put('subheaderright', T === 'dmg' || T === 'npcdmg' ? (has('crit') ? 'Critical damage' : 'Damage') : kind); put('subheader2', range); }
  else put('subheader', who || g('source') || (T.startsWith('npc') ? g('type') : ''));
  if (['simple', 'npc', 'atk', 'atkdmg', 'npcatk', 'npcaction'].includes(T) && has('r1')) {
    put('simple', '1'); put('rollname', attack ? 'Attack' : 'Result'); put('roll1', g('r1')); put('roll2', g('r2'));
    if (has('advantage')) put('rollhasadv', '1'); else if (has('disadvantage')) put('rollhasdisadv', '1');
    else if (has('always') && has('r2')) put('showadvroll', '1'); else put('noadvroll', '1');
    if (attack) put('weapon', '1');
    if (T === 'npcatk' || T === 'npcaction') { if (g('rname')) out.find(p => p[0] === 'title')[1] = plain(g('rname')); }
  } else if (T === 'spell') put('spell', '1'); else put('ability', '1');
  const dmg = dmgOf('dmg1', 'dmg1type', 'dmg2', 'dmg2type', 'globaldamage', 'globaldamagetype'), crit = [g('crit1'), g('crit2'), g('globaldamagecrit')].filter(x => x && String(x).trim()).join(' + ');
  if (dmg && attack && has('r1')) { put('weapondamage', dmg); put('weaponcritdamage', crit); }
  else if (dmg) { put('damage', dmg); if (has('crit') && crit) { put('roll', crit); put('rollname', 'Crit damage'); } }
  if (has('hldmg')) { put('freetextname', 'At higher levels'); put('freetext', g('hldmg')); }
  if (has('savedc')) { put('spellshowsavethrow', '1'); put('spellsavedc', g('savedc')); put('spellsavestat', g('saveattr')); put('spellsavesuccess', g('savedesc')); }
  if (T === 'spell') {
    put('spellshowinfoblock', '1'); put('spellcasttime', join(g('castingtime'), has('ritual') ? '(ritual)' : '')); put('spellduration', join(has('concentration') ? 'Concentration,' : '', g('duration')));
    put('spelltarget', g('target')); put('spellrange', g('range')); put('spellgainedfrom', has('innate') ? 'Innate' : '—');
    put('spellcomponents', [has('v') && 'V', has('s') && 'S', has('m') && 'M'].filter(Boolean).join(' ') + (has('material') ? ` (${g('material')})` : ''));
    if (has('description')) { put('spellshowdesc', '1'); put('spelldescription', g('description')); }
    if (has('athigherlevels')) { put('spellshowhigherlvl', '1'); put('spellhigherlevel', g('athigherlevels')); }
  } else {
    const text = g('desc') || g('description');
    if (text && String(text).trim() && !out.some(p => p[0] === 'freetext')) { put('freetextname', T === 'traits' || T === 'desc' ? '' : 'Description'); put('freetext', text); }
  }
  return Object.assign({}, m, { sheet: 'dnd5e', template: '5eDefault', props: out });
}
const DEFAULT_TEMPLATE = '<table class="sheet-rolltemplate-default"><caption>{{name}}</caption>{{#allprops() name}}<tr><td>{{key}}</td><td>{{value}}</td></tr>{{/allprops() name}}</table>';
function loadSheet(id) {
  if (!sheetCache.has(id)) sheetCache.set(id, (async () => {
    const [tpl, css] = await Promise.all([
      fetch(`/table/sheets/${id}/templates.html`).then(r => r.ok ? r.text() : ''),
      fetch(`/table/sheets/${id}/sheet.css`).then(r => r.ok ? r.text() : '')]);
    const templates = new Map();
    tpl.replace(/<rolltemplate\s+class="sheet-rolltemplate-([^"]+)"\s*>([\s\S]*?)<\/rolltemplate>/gi, (m, name, body) => { templates.set(name, body); return m; });
    const sheet = new CSSStyleSheet();
    try { sheet.replaceSync(css); } catch (e) { /* a broken rule shouldn't stop the template */ }
    return { templates, css: sheet };
  })());
  return sheetCache.get(id);
}
V.r20MsgEl = function (m) {
  if (m.sheet === 'dnd5e_legacy' && LEGACY_CARDS.has(m.template)) m = fromLegacy(m);
  const priv = m.gmOnly;
  const body = h('div', { class: 'r20body' });
  const shadow = body.attachShadow({ mode: 'open' });
  const el = h('div', { class: 'msg r20' + (priv ? ' private' : ''), style: `--c:${m.color || '#c9a45c'}` },
    h('div', { class: 'who' }, m.from, priv ? h('span', { class: 'tag' }, 'GM only') : null), body);
  const draw = (pack) => {
    shadow.adoptedStyleSheets = pack ? [BASE_CSS, pack.css, THEME_CSS] : [BASE_CSS, THEME_CSS];
    const wrap = document.createElement('div');
    wrap.className = 'wrap';
    if (m.template) {
      const tpl = (pack && pack.templates.get(m.template)) || DEFAULT_TEMPLATE;
      const holder = document.createElement('div');
      holder.className = 'sheet-rolltemplate-' + m.template + (pack && pack.templates.has(m.template) ? '' : ' sheet-rolltemplate-default');
      holder.innerHTML = R20.renderTemplate(tpl, m.props || [], m.rolls || []);
      wrap.append(holder);
    } else {
      const p = document.createElement('div');
      p.className = 'plain';
      p.innerHTML = (m.emote ? '<i>' : '') + R20.valueHTML(m.text || '', m.rolls || []) + (m.emote ? '</i>' : '');
      wrap.append(p);
    }
    shadow.replaceChildren(wrap);
  };
  draw(null);
  if (m.sheet) loadSheet(m.sheet).then(draw, () => {});
  shadow.addEventListener('click', e => {   // [Longsword](~attack_dmg): roll that button of the same character
    const a = e.target.closest && e.target.closest('[data-ab]'); if (!a) return;
    e.preventDefault();
    if (m.char) V.runSheetButton(m.char, a.dataset.ab);
  });
  return el;
};

// ───────────────────────── the Characters tab ─────────────────────────

let folderOpen = {}, dragFolder = null;
try { folderOpen = JSON.parse(localStorage.getItem('vtt-char-folders') || '{}'); } catch (e) { folderOpen = {}; }
function bagIcon() { return V.icon ? V.icon('bag') : '🎒'; }
function saveFolderOpen() { try { localStorage.setItem('vtt-char-folders', JSON.stringify(folderOpen)); } catch (e) { /* not kept */ } }
const FOLDER_TYPE = 'application/x-vtt-folder';
const DRAG_TYPE = 'text/x-vtt-char', HO_TYPE = 'text/x-vtt-handout';
// who plays a character: everyone in the campaign, the GMs marked; ticking one gives it to them
const everyone = () => (state.camp.members || []).slice().sort((a, b) => (b.role === 'gm') - (a.role === 'gm') || a.name.localeCompare(b.name));
const setOwners = (ch, owners) => V.op({ t: 'char.update', id: ch.id, patch: { owners } });
function ownerPicker(ch, after) {
  const me = state.me && state.me.id;
  return h('div', { class: 'ownlist' }, ...everyone().map(u => h('label', { class: 'ownopt' + ((ch.owners || []).includes(u.id) ? ' on' : ''), style: `--c:${u.color || '#8a8f98'}` },
    h('input', { type: 'checkbox', checked: (ch.owners || []).includes(u.id), onchange: e => {
      const o = new Set(ch.owners || []); e.target.checked ? o.add(u.id) : o.delete(u.id); ch.owners = [...o];
      setOwners(ch, ch.owners).then(() => after && after());
    } }),
    h('span', { class: 'odot' }, V.initials(u.name)), h('span', null, u.name + (u.id === me ? ' (you)' : '')), u.role === 'gm' ? h('span', { class: 'muted small' }, 'GM') : null)));
}
let ownPop = null;
function closeOwnPop() { if (ownPop) { ownPop.remove(); ownPop = null; } }
document.addEventListener('pointerdown', e => { if (ownPop && !ownPop.contains(e.target) && !e.target.closest('.ownchip')) closeOwnPop(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeOwnPop(); });
function playedBy(ch) {
  const os = (ch.owners || []).map(V.member).filter(Boolean);
  // whoever else owns it plays it; mine alone is "Yours"; nobody's is "Unowned"
  const me = state.me && state.me.id, players = os.filter(u => u.id !== me);
  const label = !os.length ? 'Unowned' : players.length ? 'Played by ' + players.map(u => u.name).join(', ') : 'Yours';
  return h('button', { class: 'ownchip' + (players.length ? ' has' : ''), title: 'Who plays this character: click to choose', onclick: e => {
    e.stopPropagation();
    if (ownPop && ownPop._cid === ch.id) return closeOwnPop();
    closeOwnPop();
    const r = e.currentTarget.getBoundingClientRect();
    ownPop = h('div', { class: 'ownpop' }, h('div', { class: 'small muted', style: 'margin-bottom:4px' }, `Who plays ${ch.name}?`), ownerPicker(ch),
      ch.shared ? null : h('label', { class: 'inline small', style: 'margin-top:6px' }, h('input', { type: 'checkbox', onchange: e2 => V.op({ t: 'char.update', id: ch.id, patch: { shared: e2.target.checked } }) }), 'Everyone can view the sheet'));
    ownPop._cid = ch.id;
    ownPop.style.left = Math.min(r.left, innerWidth - 250) + 'px'; ownPop.style.top = (r.bottom + 4) + 'px';
    document.body.append(ownPop);
  } },
    ...os.slice(0, 4).map(u => h('span', { class: 'odot', style: `--c:${u.color || '#8a8f98'}` }, V.initials(u.name))),
    h('span', { class: 'olab' }, label), ch.shared ? h('span', { class: 'muted' }, ' · everyone can view') : null);
}
// ───── your characters in your other campaigns: a folder at the bottom, a sub-folder each ─────
let elsewhere = null, elseFor = null, elseBusy = false;
function loadElsewhere(force) {
  const cid = state.camp && state.camp.id; if (!cid || V.isGuest() || elseBusy) return;
  if (!force && elseFor === cid) return;
  elseBusy = true; elseFor = cid;
  V.send({ t: 'elsewhere' }).then(r => { elsewhere = r.campaigns || []; }).catch(() => { elsewhere = []; }).finally(() => { elseBusy = false; renderChars(); });
}
function otherCampaigns() {
  loadElsewhere();
  if (!elsewhere || !elsewhere.length) return null;
  const n = elsewhere.reduce((s, c) => s + c.chars.length, 0), open = !!folderOpen['oc'];
  const sub = oc => {
    const k = 'oc:' + oc.id, o = !!folderOpen[k];
    return h('div', { class: 'cfold sub' + (o ? ' open' : '') },
      h('div', { class: 'cfh' }, h('button', { class: 'nm', onclick: () => { folderOpen[k] = !o; saveFolderOpen(); renderChars(); } },
        h('span', { class: 'tw' }, VUI.chev(o)), VUI.folder(null, 'fi'), h('b', null, oc.name), h('span', { class: 'muted small' }, ` ${oc.chars.length}`))),
      o ? h('div', { class: 'cfb' }, ...oc.chars.map(ch => h('div', { class: 'crow2 elsewhere' },
        V.faceEl(ch),
        h('div', { class: 'nmwrap' }, h('button', { class: 'nm', title: `Open the sheet (in ${oc.name})`, onclick: () => framePanel('x:' + ch.id, `/table/sheet.html?c=${oc.id}&ch=${ch.id}&embed=1`, `${ch.name} · ${oc.name}`, { night: true }) }, h('b', null, ch.name)),
          h('span', { class: 'muted small' }, 'in ' + oc.name)),
        h('button', { class: 'btn sm', title: `A copy of ${ch.name} in this campaign (the one in ${oc.name} stays as it is)`, onclick: async e => {
          e.currentTarget.disabled = true;
          const r = await V.op({ t: 'char.copy', from: oc.id, id: ch.id }).catch(() => null);
          if (r) V.toast(`${ch.name} copied into this campaign`);
        } }, 'Copy here')))) : null);
  };
  return h('div', { class: 'cfold elsefold' + (open ? ' open' : '') },
    h('div', { class: 'cfh' },
      h('button', { class: 'nm', onclick: () => { folderOpen['oc'] = !open; saveFolderOpen(); renderChars(); } },
        h('span', { class: 'tw' }, VUI.chev(open)), VUI.folder('#7d8794', 'fi'), h('b', null, 'Other Campaigns'), h('span', { class: 'muted small' }, ` ${n}`)),
      h('button', { class: 'btn sm', title: 'Look again', onclick: () => loadElsewhere(true) }, '↻')),
    open ? h('div', { class: 'cfb' }, ...elsewhere.map(sub)) : null);
}
function renderChars() {
  const box = $('#tab-chars'), c = state.camp;
  if (!c) return;
  const gm = V.isGM();
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
  // (creatures dragged onto the map from the Bestiary: their sheets open from their tokens, not listed here)
  const allCh = (c.characters || []).filter(ch => ch.folder !== 'onmap').slice().sort(byName), allHo = (c.handouts || []).slice().sort(byName);
  const list = allCh.filter(ch => !ch.archived), hos = allHo.filter(ho => !ho.archived);   // archived: on their own shelf at the bottom
  const archCh = allCh.filter(ch => ch.archived), archHo = allHo.filter(ho => ho.archived);
  const folders = (c.charFolders || []).filter(f => f.id !== 'onmap');
  const sheets = Object.entries(c.sheets || {});
  const defSheet = (sheets.find(([, v]) => v.mode === c.mode) || sheets[0] || ['dnd5e'])[0];
  const ownerNames = ch => ch.owners.map(V.member).filter(u => u && u.role !== 'gm').map(u => u.name).join(', ');
  const bagIcon2 = ch => (ch.items || []).length ? h('button', { class: 'btn sm bagbtn', title: 'Inventory: their item cards', onclick: () => V.openInventory(ch.id) }, bagIcon(), h('span', null, (ch.items || []).length)) : null;
  const mineCh = ch => (ch.owners || []).includes(state.me.id);
  const row = ch => (V.itemDropTarget ? V.itemDropTarget : x => x)(h('div', Object.assign({ draggable: gm || mineCh(ch) ? 'true' : null,
      title: [playerOf(ch) ? 'Played by ' + playerNames(ch) : '', gm ? 'Drag onto the map for a token, or onto a folder' : mineCh(ch) ? 'Drag onto the map to place your token' : ''].filter(Boolean).join('\n') || null,
      ondragstart: e => { e.dataTransfer.setData(DRAG_TYPE, ch.id); e.dataTransfer.setData('text/plain', ch.name); e.dataTransfer.effectAllowed = 'copyMove'; } }, rowLook(ch)),
    V.faceEl(ch),
    h('div', { class: 'nmwrap' },
      h('button', { class: 'nm', title: 'Open the sheet', onclick: () => V.openSheet(ch.id) }, h('b', null, ch.name)),
      h('span', { class: 'csum' }, ch.summary || (ch.sheet && /^dnd5e/.test(ch.sheet) ? 'No race or class yet' : ''))),
    bagIcon2(ch),
    ch.canEdit ? h('button', { class: 'btn sm', title: 'Settings', onclick: () => charSettings(ch.id) }, '⋯') : null), ch.id);
  const viewers = ho => ho.shared ? 'everyone' : (ho.viewers || []).map(V.member).filter(Boolean).map(u => u.name).join(', ');
  const hrow = ho => h('div', { class: 'crow2 hrow', draggable: gm ? 'true' : null, title: gm ? 'Drag onto a folder' : null,
      ondragstart: e => { e.dataTransfer.setData(HO_TYPE, ho.id); e.dataTransfer.setData('text/plain', ho.name); e.dataTransfer.effectAllowed = 'move'; } },
    h('span', { class: 'av hav', style: ho.img ? `background-image:url("${ho.img}")` : '' }, ho.img ? '' : '📜'),
    h('button', { class: 'nm', title: 'Open the handout', onclick: () => V.openHandout(ho.id) }, h('b', null, ho.name),
      h('span', { class: 'muted small' }, 'Handout' + (gm ? ' · ' + (viewers(ho) ? 'seen by ' + viewers(ho) : 'GM only') : ''))),
    gm ? h('button', { class: 'btn sm', title: 'Show it to everyone now', onclick: () => V.send({ t: 'showHandout', id: ho.id }).then(() => V.toast('Shown to everyone')) }, '👁') : null,
    gm ? (() => { const b = h('button', { class: 'btn sm', title: 'Archive it: off the list, kept whole (the Archived shelf at the bottom brings it back)', onclick: () => V.archiveHandout(ho.id, true) }); b.innerHTML = ARCH_SVG; b.style.cssText = 'padding:2px 5px;display:inline-flex'; b.firstChild.style.cssText = 'width:15px;height:15px'; return b; })() : null);
  // a drop zone that files dragged characters into a folder (null = no folder)
  const dropInto = (el, fid) => {
    if (!gm) return el;
    el.addEventListener('dragover', e => {
      const ty = e.dataTransfer.types;
      if (ty.includes(DRAG_TYPE) || ty.includes(HO_TYPE) || (ty.includes(FOLDER_TYPE) && dragFolder && canNest(dragFolder, fid))) {
        e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move';
        document.querySelectorAll('#tab-chars .dropping').forEach(x => { if (x !== el) x.classList.remove('dropping'); }); el.classList.add('dropping');
      }
    });
    el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('dropping'); });
    el.addEventListener('drop', e => {
      el.classList.remove('dropping');
      const fold = e.dataTransfer.getData(FOLDER_TYPE);
      if (fold) {   // a folder into another (or, dropped on the loose list, back to the top)
        e.preventDefault(); e.stopPropagation(); dragFolder = null;
        if (!canNest(fold, fid)) return;
        if (fid) { folderOpen[fid] = true; saveFolderOpen(); }
        V.op({ t: 'folders.set', folders: (c.charFolders || []).map(f => f.id === fold ? Object.assign({}, f, { parent: fid || null }) : f) });
        return;
      }
      const cid = e.dataTransfer.getData(DRAG_TYPE), hid = e.dataTransfer.getData(HO_TYPE); if (!cid && !hid) return;
      e.preventDefault(); e.stopPropagation();
      if (fid) { folderOpen[fid] = true; saveFolderOpen(); }
      V.op(cid ? { t: 'char.update', id: cid, patch: { folder: fid } } : { t: 'handout.update', id: hid, patch: { folder: fid } });
    });
    return el;
  };
  const inFolder = fid => list.filter(ch => (ch.folder || null) === fid);
  const hoIn = fid => hos.filter(ho => (ho.folder || null) === fid);
  // folders inside folders: a folder's parent, if that folder still exists (and isn't inside it)
  const fids = new Set(folders.map(f => f.id));
  const parentOf = f => (f.parent && fids.has(f.parent) && f.parent !== f.id ? f.parent : null);
  const under = (a, b) => { for (let p = b, n = 0; p && n < 50; n++) { if (p === a) return true; const pf = folders.find(x => x.id === p); p = pf ? parentOf(pf) : null; } return false; };
  const canNest = (fold, into) => fold !== into && !(into && under(fold, into));   // not into itself or anything inside it
  const subOf = fid => folders.filter(f => parentOf(f) === fid);
  const total = fid => inFolder(fid).length + hoIn(fid).length + subOf(fid).reduce((s, f) => s + total(f.id), 0);
  const folderEl = f => {
    const kids = inFolder(f.id), hk = hoIn(f.id), subs = subOf(f.id), open = !!folderOpen[f.id];
    return dropInto(h('div', { class: 'cfold' + (open ? ' open' : '') },
      h('div', { class: 'cfh', draggable: gm ? 'true' : null, title: gm ? 'Drag onto another folder to put it inside · right-click for its colour' : null,
        oncontextmenu: gm ? e => { e.preventDefault(); VUI.colourPop({ x: e.clientX, y: e.clientY }, f.color, c => setFolderColour(f.id, c)); } : null,
        ondragstart: e => { e.stopPropagation(); dragFolder = f.id; e.dataTransfer.setData(FOLDER_TYPE, f.id); e.dataTransfer.setData('text/plain', f.name); e.dataTransfer.effectAllowed = 'move'; },
        ondragend: () => { dragFolder = null; document.querySelectorAll('#tab-chars .dropping').forEach(x => x.classList.remove('dropping')); } },
        h('button', { class: 'nm', onclick: () => { folderOpen[f.id] = !open; saveFolderOpen(); renderChars(); } },
          h('span', { class: 'tw' }, VUI.chev(open)), VUI.folder(f.color, 'fi'), h('b', null, f.name), h('span', { class: 'muted small' }, ` ${total(f.id)}`)),
        gm ? h('button', { class: 'btn sm', title: 'Folder settings', onclick: () => folderSettings(f.id) }, '⋯') : null),
      open ? h('div', { class: 'cfb' }, kids.length || hk.length || subs.length ? [subs.map(folderEl), kids.map(row), hk.map(hrow)] : h('p', { class: 'muted small', style: 'margin:4px 8px' }, gm ? 'Empty. Drag characters or folders here.' : 'Empty.')) : null), f.id);
  };
  const loose = inFolder(null).concat(list.filter(ch => ch.folder && !folders.some(f => f.id === ch.folder)));
  const looseH = hoIn(null).concat(hos.filter(ho => ho.folder && !folders.some(f => f.id === ho.folder)));
  box.replaceChildren(
    h('div', { class: 'jhead' },
      V.isGuest() ? null : h('button', { class: 'btn primary', onclick: () => newChar(defSheet), title: 'A new character with a blank sheet' }, jIcon('char'), 'Character'),
      !V.isGuest() && V.openCreator && sheets.some(([k]) => /^dnd5e/.test(k)) ? h('button', { class: 'btn', onclick: () => V.openCreator(), title: 'Make a 5e character step by step: species, class, rolled ability scores, skills and a free feat' }, jIcon('creator'), 'Creator') : null,
      gm && V.quickNPC ? h('button', { class: 'btn', title: 'A statted NPC in a few clicks: what they are, a name from the Name Forge, a token on the scene', onclick: () => V.quickNPC() }, jIcon('npc'), 'Quick NPC') : null,
      gm ? h('button', { class: 'btn', onclick: newHandout, title: 'A new handout' }, jIcon('handout'), 'Handout') : null,
      gm ? h('button', { class: 'btn wide', onclick: newFolder, title: 'A new folder' }, jIcon('folder'), 'Folder') : null,
      gm && sheets.length > 1 ? h('label', { class: 'jsheet' }, h('span', null, 'New characters get'), h('select', { id: 'newSheet', title: 'Sheet for new characters' }, ...sheets.map(([k, v]) => h('option', { value: k, selected: k === defSheet || null }, v.name)))) : null),
    h('h3', null, `Journal · ${list.length} character${list.length === 1 ? '' : 's'}` + (hos.length ? `, ${hos.length} handout${hos.length === 1 ? '' : 's'}` : '')),
    list.length || folders.length || hos.length || archCh.length || archHo.length ? null : V.emptyState({ icon: 'hood', title: gm ? 'No characters yet' : 'No characters of yours yet',
      text: gm ? 'Make one with the buttons above, then give it to a player in its settings. Quick NPC makes a statted one in a few clicks.' : 'Make one with the buttons above, or ask the GM to give you one.' }),
    ...subOf(null).map(folderEl),
    dropInto(h('div', { class: 'cloose' }, ...loose.map(row), ...looseH.map(hrow), gm && folders.length ? h('p', { class: 'muted small droptip' }, 'Drag a character or folder here to take it out of its folder.') : null), null),
    gm && list.length ? h('p', { class: 'muted small', style: 'margin-top:10px' }, 'Drag a character onto the map to place a token linked to its sheet.') : null,
    archCh.length || archHo.length ? archShelf(archCh, archHo, gm) : null,
    otherCampaigns(),
    !V.isGuest() ? h('div', { class: 'jimport' }, h('span', { class: 'muted small' }, 'Bring in from'),
      V.openDDBImport ? V.ib('import', 'D&D Beyond', { class: 'btn sm', title: 'A character from D&D Beyond, by its link', onclick: () => V.openDDBImport() }) : null,
      gm && V.openRoll20Import ? V.ib('import', 'Roll20', { class: 'btn sm', title: 'Characters, handouts and pages exported from Roll20', onclick: () => V.openRoll20Import() }) : null,
      gm ? V.ib('import', 'Foundry', { class: 'btn sm', title: 'Scenes and characters from Foundry VTT', onclick: () => V.openFoundryImport() }) : null) : null);
}
// Characters and handouts put away: folded shut under the journal, each a click from coming back.
// (A character's owner can archive it too: a player's old characters out of their way.)
let archOpen = false;
const ARCH_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="4.5" rx="1"/><path d="M5 8.5V20h14V8.5M10 12.5h4"/></svg>';
V.archiveChar = (cid, on) => V.op({ t: 'char.update', id: cid, patch: { archived: !!on } }).catch(e => V.toast(e.message, true));
V.archiveHandout = (hid, on) => V.op({ t: 'handout.update', id: hid, patch: { archived: !!on } }).catch(e => V.toast(e.message, true));
function archShelf(chs, hos, gm) {
  const icon = () => { const i = h('span', { class: 'archic' }); i.innerHTML = ARCH_SVG; return i; };
  const back = (title, fn) => h('button', { class: 'btn sm', title, onclick: fn }, 'Restore');
  const crow = ch => h('div', { class: 'crow2 arch' }, V.faceEl(ch),
    h('button', { class: 'nm', title: 'Open the sheet', onclick: () => V.openSheet(ch.id) }, h('b', null, ch.name), h('span', { class: 'csum' }, ch.summary || '')),
    ch.canEdit ? back('Back into the journal' + (ch.folder ? ', in its folder' : ''), () => V.archiveChar(ch.id, false)) : null);
  const hrow = ho => h('div', { class: 'crow2 hrow arch' },
    h('span', { class: 'av hav', style: ho.img ? `background-image:url("${ho.img}")` : '' }, ho.img ? '' : '📜'),
    h('button', { class: 'nm', title: 'Open the handout', onclick: () => V.openHandout(ho.id) }, h('b', null, ho.name), h('span', { class: 'muted small' }, 'Handout')),
    gm ? back('Back into the journal' + (ho.folder ? ', in its folder' : ''), () => V.archiveHandout(ho.id, false)) : null);
  const n = chs.length + hos.length;
  return h('div', { class: 'cfold archshelf' + (archOpen ? ' open' : '') },
    h('div', { class: 'cfh', title: 'Put away: out of the lists, kept whole' },
      h('button', { class: 'nm', onclick: () => { archOpen = !archOpen; renderChars(); } },
        h('span', { class: 'tw' }, VUI.chev(archOpen)), icon(), h('b', null, 'Archived'), h('span', { class: 'muted small' }, ` ${n}`))),
    archOpen ? h('div', { class: 'cfb' }, ...chs.map(crow), ...hos.map(hrow)) : null);
}
async function newHandout() {
  const r = await V.op({ t: 'handout.create', handout: { name: 'New handout' } }).catch(() => null);
  if (r && r.op && r.op.handout) V.openHandout(r.op.handout.id);
}
function newFolder() {
  const fs = (state.camp.charFolders || []).slice();
  let n = 'New folder', i = 2; while (fs.some(f => f.name === n)) n = `New folder ${i++}`;
  const id = 'd' + Math.random().toString(36).slice(2, 12);
  folderOpen[id] = true; saveFolderOpen();
  V.op({ t: 'folders.set', folders: fs.concat([{ id, name: n }]) }).then(() => folderSettings(id));
}
// a folder's colour (the Journal's folders: right-click one, or its ⋯)
function setFolderColour(fid, colour) {
  return V.op({ t: 'folders.set', folders: (state.camp.charFolders || []).map(f => f.id === fid ? Object.assign({}, f, { color: colour || undefined }) : f) }).catch(e => V.toast(e.message, true));
}
function folderSettings(fid) {
  const fs = (state.camp.charFolders || []).slice(), i = fs.findIndex(f => f.id === fid); if (i < 0) return;
  const modal = $('#modal'), close = () => { modal.hidden = true; modal.replaceChildren(); };
  const save = list => V.op({ t: 'folders.set', folders: list });
  const par = f => f.parent || null, sibs = fs.map((f, k) => k).filter(k => par(fs[k]) === par(fs[i])), at = sibs.indexOf(i);
  const move = d => { const j = sibs[at + d]; if (j === undefined) return; const l = fs.slice(); [l[i], l[j]] = [l[j], l[i]]; save(l).then(close); };
  const name = h('input', { value: fs[i].name, style: 'width:100%', onkeydown: e => { if (e.key === 'Enter') done(); } });
  // the colour picked is kept with the name, both saved on Done (picking one doesn't close it, or lose the name typed)
  let colour = fs[i].color || null;
  const sw = h('div'), drawSw = () => sw.replaceChildren(VUI.swatches(colour, c => { colour = c || null; drawSw(); name.focus(); }));
  drawSw();
  const done = () => {
    const v = name.value.trim() || fs[i].name;
    if (v !== fs[i].name || colour !== (fs[i].color || null)) save(fs.map(f => f.id === fid ? Object.assign({}, f, { name: v, color: colour || undefined }) : f));
    close();
  };
  const count = (state.camp.characters || []).filter(c => c.folder === fid).length;
  modal.replaceChildren(h('div', { class: 'dialog' },
    h('div', { class: 'dh' }, h('h2', null, 'Folder'), h('button', { onclick: close }, '×')),
    h('div', { class: 'db' }, h('label', null, 'Name'), name,
      h('label', { style: 'margin-top:12px' }, 'Colour'), sw,
      h('div', { class: 'row', style: 'margin-top:10px' },
        h('button', { class: 'btn sm', disabled: at === 0 || null, onclick: () => move(-1) }, 'Move up'),
        h('button', { class: 'btn sm', disabled: at === sibs.length - 1 || null, onclick: () => move(1) }, 'Move down'),
        fs[i].parent ? h('button', { class: 'btn sm', title: 'Take it out of the folder it is in', onclick: () => save(fs.map(f => f.id === fid ? Object.assign({}, f, { parent: (fs.find(x => x.id === f.parent) || {}).parent || null }) : f)).then(close) }, 'Move out a level') : null)),
    h('div', { class: 'df' },
      h('button', { class: 'btn danger', title: 'What is in it moves up into the folder it was in; nothing in it is deleted', onclick: () => { save(fs.filter(f => f.id !== fid).map(f => f.parent === fid ? Object.assign({}, f, { parent: fs[i].parent || null }) : f)); close(); } }, 'Delete folder'),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn primary', onclick: done }, 'Done'))));
  modal.hidden = false;
  name.focus(); name.select();
}
V.charDragType = DRAG_TYPE;
// small line icons for the journal's buttons
const J_ICONS = {
  char: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20.5c0-4.2 3.4-6.6 7.5-6.6s7.5 2.4 7.5 6.6"/>',
  creator: '<path d="M4 20 15 9"/><path d="m13.5 7.5 3 3"/><path d="M18 3v3.5M16.25 4.75h3.5M20 11v2.5M18.75 12.25h2.5M8 3.5v2.5M6.75 4.75h2.5"/>',
  npc: '<path d="M13 2.5 5.5 13.5h5.5L10 21.5l8-11.5h-5.5z"/>',
  handout: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>',
  folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2h8.5A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/>',
};
function jIcon(k) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'jic'); s.setAttribute('aria-hidden', 'true');
  s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.8'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  s.innerHTML = J_ICONS[k]; return s;
}
// who plays a character (anyone owning it but the GM), and the look of its journal row: outlined in that player's colour
function playerOf(ch) {
  const os = (ch.owners || []).map(V.member).filter(Boolean);
  return os.find(u => u.role !== 'gm' && !(V.isGMUser && V.isGMUser(u.id))) || null;
}
function playerNames(ch) { return (ch.owners || []).map(V.member).filter(Boolean).map(u => u.name).join(', '); }
function rowLook(ch) {
  const p = playerOf(ch);
  return { class: 'crow2' + (p ? ' played' : ''), style: p ? `--pc:${p.color || '#8a8f98'}` : null };
}
// a folder's name with the folders it is inside: "NPCs › Docks"
function folderPath(f) {
  const fs = state.camp.charFolders || [], names = [f.name]; let p = f.parent, n = 0;
  while (p && n++ < 20) { const pf = fs.find(x => x.id === p); if (!pf) break; names.unshift(pf.name); p = pf.parent; }
  return names.join(' › ');
}

// ───── a character's face: their token where they have one, else their portrait ─────
V.faceOf = ch => (ch && (ch.token || ch.avatar)) || null;
// a face for lists, with the full portrait shown beside it while the pointer is over it
V.faceEl = (ch, cls) => {
  const f = V.faceOf(ch);
  const el = h('span', { class: 'av' + (ch.token ? ' tokface' : '') + (cls ? ' ' + cls : ''), style: f ? `background-image:url("${f}")` : '' }, f ? '' : V.initials(ch.name));
  if (ch.avatar) { el.addEventListener('pointerenter', () => artPeek(el, ch.avatar, ch.name)); el.addEventListener('pointerleave', () => artPeek(null)); }
  return el;
};
let peekEl = null, peekT = null;
function artPeek(anchor, src, name) {
  clearTimeout(peekT);
  if (!peekEl) { peekEl = h('div', { id: 'artPeek' }, h('img', { alt: '' }), h('span')); document.body.append(peekEl); }
  if (!anchor) { peekEl.classList.remove('on'); return; }
  peekT = setTimeout(() => {
    const img = peekEl.querySelector('img'); img.src = src; peekEl.querySelector('span').textContent = name || '';
    const r = anchor.getBoundingClientRect(), W = 254, H = 320;
    // just outside the journal's column, level with the face (the journal is at the right, so usually its left)
    const col = (anchor.closest('#tab-chars') || anchor).getBoundingClientRect();
    const left = col.left - W - 10 > 8 ? col.left - W - 10 : col.right + 10;
    peekEl.style.left = left + 'px'; peekEl.style.top = Math.max(8, Math.min(innerHeight - H - 8, r.top + r.height / 2 - H / 2)) + 'px';
    peekEl.classList.add('on');
  }, 120);
}

on('meta', renderChars);
async function newChar(defSheet) {
  const sheet = ($('#newSheet') && $('#newSheet').value) || defSheet;
  const r = await V.op({ t: 'char.create', char: { name: 'New character', sheet } }).catch(() => null);
  if (r && r.op && r.op.char) V.openSheet(r.op.char.id);
}
function charSettings(cid) {
  const ch = (state.camp.characters || []).find(x => x.id === cid); if (!ch) return;
  const gm = V.isGM();
  const modal = $('#modal');
  const set = patch => V.op({ t: 'char.update', id: cid, patch });
  const close = () => { modal.hidden = true; modal.replaceChildren(); };
  const players = state.camp.members.filter(m => m.role !== 'gm');
  modal.replaceChildren(h('div', { class: 'dialog' },
    h('div', { class: 'dh' }, h('h2', null, ch.name), h('button', { onclick: close }, '×')),
    h('div', { class: 'db' },
      h('label', null, 'Name'), h('input', { value: ch.name, style: 'width:100%', onchange: e => set({ name: e.target.value }) }),
      h('label', null, 'Picture'),
      h('div', { class: 'row', title: 'Drop a picture here, or choose one',
          ondragover: e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.currentTarget.classList.add('itemdrop'); } },
          ondragleave: e => e.currentTarget.classList.remove('itemdrop'),
          ondrop: async e => {
            e.preventDefault(); e.currentTarget.classList.remove('itemdrop');
            const f = [...e.dataTransfer.files].find(x => /^image\/(png|jpeg|webp|gif)$/.test(x.type)); if (!f) return V.toast('A PNG, JPG, WebP or GIF', true);
            try { const url = await V.upload(f); await set({ avatar: url, token: null }); charSettings(cid); } catch (err) { V.toast(err.message, true); }
          } },
        h('span', { class: 'av big', style: ch.avatar ? `background-image:url("${ch.avatar}")` : '' }),
        h('button', { class: 'btn sm', onclick: () => V.pickImage(url => set({ avatar: url, token: null }).then(() => charSettings(cid))) }, ch.avatar ? 'Change' : 'Add a picture'),
        ch.avatar ? h('button', { class: 'btn sm', onclick: () => set({ avatar: null }).then(() => charSettings(cid)) }, 'Remove') : null),
      h('label', null, 'Token'),
      h('div', { class: 'row' }, h('span', { class: 'av big tokav', style: (ch.token || ch.avatar) ? `background-image:url("${ch.token || ch.avatar}")` : '' }),
        h('button', { class: 'btn sm', disabled: !(ch.avatar || ch.token) || null, title: 'Frame the portrait as a round token, with a frame', onclick: () => V.stampTokenFor(ch, () => charSettings(cid)) }, ch.token ? 'Adjust the token' : 'Make a token from the picture'),
        ch.token ? null : h('span', { class: 'muted small' }, ch.avatar ? 'One is made for you when you place them.' : '')),
      gm ? [h('label', null, 'Played by'),
        ownerPicker(ch),
        players.length ? null : h('p', { class: 'muted small' }, 'No players in this campaign yet: add them in Admin.'),
        (state.camp.charFolders || []).length ? [h('label', null, 'Folder'), h('select', { onchange: e => set({ folder: e.target.value || null }) },
          h('option', { value: '' }, '(none)'), ...state.camp.charFolders.map(f => h('option', { value: f.id, selected: ch.folder === f.id || null }, folderPath(f))))] : null,
        h('label', { class: 'inline', style: 'margin-top:10px' }, h('input', { type: 'checkbox', checked: ch.shared, onchange: e => set({ shared: e.target.checked }) }), 'Everyone can view this sheet (read only)')] : null),
    h('div', { class: 'df' },
      h('button', { class: 'btn danger', onclick: () => { if (confirm(`Delete ${ch.name}? Ctrl+Z on the table brings them back.`)) { V.op({ t: 'char.delete', id: cid }); close(); } } }, 'Delete'),
      h('button', { class: 'btn', title: ch.archived ? 'Back into the journal' : 'Off the journal list, kept whole: the Archived shelf at the bottom brings them back', onclick: () => { V.archiveChar(cid, !ch.archived); close(); } }, ch.archived ? 'Restore' : 'Archive'),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn primary', onclick: close }, 'Done'))));
  modal.hidden = false;
}

// ───────────────────────── sheet panels ─────────────────────────

const panels = new Map();   // character or handout id -> panel
// A floating panel holding a page (a sheet or a handout) over the map, clear of the side panel; ⧉ tears it off.
function framePanel(key, url, title, opts) {
  if (panels.has(key)) { const p = panels.get(key); p.style.zIndex = ++zTop; p.classList.remove('min'); return p; }
  const box = $('#panels').getBoundingClientRect(), stage = $('#stage').getBoundingClientRect();
  const right = stage.right - box.left, left = stage.left - box.left;
  const w = Math.max(360, Math.min(opts.width || 900, right - left - 20)), hh = Math.min(box.height - 20, opts.height || 900);
  const p = h('div', { class: 'panel sheetpanel', style: `left:${Math.max(left + 10, right - w - 10 - panels.size * 30)}px; top:${10 + panels.size * 30}px; width:${w}px; height:${hh}px; z-index:${++zTop}` });
  const head = h('div', { class: 'ph' }, h('b', null, title), h('span', { class: 'muted small ro', style: 'margin-left:8px', hidden: !opts.readOnly }, 'read only'),
    opts.extra || null,
    // the 5e sheets: the theme's colours or light paper; other sheets: night mode. The sheet itself keeps the setting
    // (other windows hear of it from the storage event; frames on this page may not, so they're told too)
    opts.night ? h('button', { title: opts.themed ? 'A light sheet, like paper, or the theme’s colours' : 'Night mode on or off', onclick: () => {
      const mine = p.querySelector('iframe');
      if (mine && mine.contentWindow) mine.contentWindow.postMessage({ t: 'toggleTone' }, location.origin);
      setTimeout(() => { for (const f of document.querySelectorAll('.sheetpanel iframe')) if (f !== mine && f.contentWindow) f.contentWindow.postMessage({ t: 'night' }, location.origin); }, 50);
    } }, opts.themed ? '◐' : '☾') : null,
    h('button', { title: 'Open in its own window', onclick: () => { window.open(url.replace('&embed=1', ''), 'win-' + key, `width=${opts.popW || 920},height=${opts.popH || 960}`); close(); } }, '⧉'),
    h('button', { title: 'Close', onclick: () => close() }, '×'));
  const frame = h('iframe', { src: url, class: 'sheetframe', title });
  p.append(head, frame);
  $('#panels').append(p);
  V.dragPanel(p, head);
  p.addEventListener('pointerdown', () => { p.style.zIndex = ++zTop; });
  head.addEventListener('dblclick', e => { if (!e.target.closest('button')) p.classList.toggle('min'); });   // fold to the title bar and back
  head.title = 'Double-click to fold away';
  panels.set(key, p);
  function close() { p.remove(); panels.delete(key); }
  return p;
}
// The two 5e sheets: a button in the sheet's title bar flips between them (the character comes along).
function otherSheet(ch) {
  const sheets = state.camp.sheets || {}, mode = sheets[ch.sheet] && sheets[ch.sheet].mode;
  return Object.keys(sheets).find(k => k !== ch.sheet && sheets[k].mode === mode) || null;
}
const shortName = id => ({ dnd5e: 'Community', dnd5e_legacy: 'Legacy' }[id] || ((state.camp.sheets || {})[id] || {}).name || id);
function styleSwitch(ch) {
  if (!ch || !ch.canEdit || !otherSheet(ch)) return null;
  return h('button', { class: 'styleSw', title: 'Switch to the other sheet style; the character comes along',
    onclick: async e => {
      const c = (state.camp.characters || []).find(x => x.id === ch.id), o = c && otherSheet(c); if (!o) return;
      const btn = e.currentTarget; btn.disabled = true;
      // the sheet saves what's still being typed first, so nothing is left behind
      for (const f of document.querySelectorAll('iframe')) {
        if (!(f.src || '').includes('ch=' + ch.id)) continue;
        try { if (f.contentWindow.RS && f.contentWindow.RS.flush) await f.contentWindow.RS.flush(); } catch (err) { /* not loaded */ }
      }
      try { await V.op({ t: 'char.update', id: ch.id, patch: { sheet: o } }); } finally { btn.disabled = false; }
    } },
    '⇄ ' + shortName(otherSheet(ch)));
}
// a character's level-up wizard and skill tree, from their sheet's title bar (for whoever can change the sheet)
function growButtons(ch) {
  if (!ch || !ch.canEdit || /\bCR\b/.test(ch.summary || '')) return [];   // (an NPC: "Large Aberration, CR 10")
  const svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'phic'); s.innerHTML = d; return s; };
  return [
    V.openLevelUp ? h('button', { class: 'lvbtn', title: 'Level up: the new level’s hit points, features, choices and spells', onclick: () => V.openLevelUp(ch.id) },
      svg('<path d="M12 20V7M6.5 12.5L12 7l5.5 5.5"/><path d="M5 4h14"/>')) : null,
    V.openCharTree && V.treesFor && V.treesFor(ch).length ? h('button', { class: 'lvbtn', title: 'Skill tree: what they have, and what they can take next', onclick: () => V.openCharTree(ch.id) },
      svg('<circle cx="12" cy="4.5" r="2"/><circle cx="5.5" cy="12" r="2"/><circle cx="18.5" cy="12" r="2"/><circle cx="5.5" cy="19.5" r="2"/><circle cx="18.5" cy="19.5" r="2"/><path d="M10.6 6l-3.7 4.4M13.4 6l3.7 4.4M5.5 14v3.5M18.5 14v3.5"/>')) : null
  ].filter(Boolean);
}
V.openSheet = function (cid) {
  const ch = (state.camp.characters || []).find(x => x.id === cid);
  const bag = ch && V.openInventory ? h('button', { class: 'bagbtn', title: 'Inventory: their item cards', onclick: () => V.openInventory(cid) }, bagIcon()) : null;
  const p = framePanel(cid, `/table/sheet.html?c=${state.camp.id}&ch=${cid}&embed=1`, ch ? ch.name : 'Character', { readOnly: ch && !ch.canEdit, night: true, themed: ch && /^dnd5e/.test(ch.sheet || ''), extra: [styleSwitch(ch), ...growButtons(ch), bag] });
  if (p && !p._items && V.itemDropTarget) { p._items = true; V.itemDropTarget(p, cid); }   // drop item cards on the sheet: into the inventory
};
window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || !state.camp) return;
  if (e.data.t === 'levelUp' && V.openLevelUp) { window.focus(); V.openLevelUp(String(e.data.ch)); }
  if (e.data.t === 'skillTree' && V.openCharTree) { window.focus(); V.openCharTree(String(e.data.ch)); }
});
V.openHandout = function (hid) {
  const ho = (state.camp.handouts || []).find(x => x.id === hid);
  framePanel(hid, `/table/handout.html?c=${state.camp.id}&h=${hid}&embed=1`, ho ? ho.name : 'Handout', { width: 620, height: 760, popW: 680, popH: 820 });
};
on('handoutShow', id => V.openHandout(id));
let zTop = 30;
// Rolls a sheet button from outside its sheet (a link in the chat): through the open sheet panel, or a hidden one.
// Rolling a sheet's button without its panel open: a hidden copy of the sheet does it. It's kept warm for a while,
// so the next roll from the same character (the action bar, a link in the chat) is instant.
const warm = new Map();   // char id → { fr, ready, queue, t }
const HIDDEN = 'position:absolute;width:10px;height:10px;left:-9999px;top:0;border:0';
function touchWarm(cid, w) { clearTimeout(w.t); w.t = setTimeout(() => { w.fr.remove(); warm.delete(cid); }, 10 * 60 * 1000); }
// steps: changes to make on the sheet first, in turn (V.runSheetButton)
V.warmSheet = function (cid, ref, steps) {
  const ch = (state.camp.characters || []).find(x => x.id === cid);
  if (!ch || !ch.canEdit) return;
  let w = warm.get(cid);
  if (w && document.body.contains(w.fr)) { touchWarm(cid, w); if (ref) { if (w.ready) w.fr.contentWindow.postMessage({ t: 'runButton', ref, steps }, location.origin); else w.queue.push({ ref, steps }); } return; }
  const fr = h('iframe', { src: `/table/sheet.html?c=${state.camp.id}&ch=${cid}&embed=1&` + (ref && !steps ? 'run=' + encodeURIComponent(ref) : 'warm=1'), style: HIDDEN, 'aria-hidden': 'true', class: 'warmsheet' });
  w = { fr, ready: false, queue: ref && steps ? [{ ref, steps }] : [] };
  warm.set(cid, w); touchWarm(cid, w);
  document.body.append(fr);
};
// steps (optional): [{ attr: value }, …] set on the sheet first, each in turn, its workers left to finish before the next
V.runSheetButton = function (cid, ref, steps) {
  const ch = (state.camp.characters || []).find(x => x.id === cid);
  if (!ch) return V.toast('That character is gone', true);
  if (!ch.canEdit) return V.toast('You can only roll for your own characters', true);
  const p = panels.get(cid), fr = p && p.querySelector('iframe');
  if (fr && fr.contentWindow) return fr.contentWindow.postMessage({ t: 'runButton', ref, steps }, location.origin);
  V.warmSheet(cid, ref, steps);
};
window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data) return;
  for (const [cid, w] of warm) if (w.fr.contentWindow === e.source) {
    if (e.data.t === 'ranButton') {
      w.fr.style.cssText = HIDDEN;
      if (!w.ready) { w.ready = true; for (const r of w.queue.splice(0)) w.fr.contentWindow.postMessage({ t: 'runButton', ref: r.ref, steps: r.steps }, location.origin); }
    }
    if (e.data.t === 'runNeedsUI') w.fr.style.cssText = 'position:fixed;left:50%;top:30%;transform:translate(-50%,0);width:440px;height:320px;border:0;z-index:200;border-radius:8px;box-shadow:0 10px 40px rgba(0,0,0,.6);background:transparent';
    void cid;
  }
  if (e.data.t === 'sheetPoppedOut' || e.data.t === 'poppedOut') { const k = e.data.ch || e.data.key, p = panels.get(k); if (p) { p.remove(); panels.delete(k); } }
});
on('meta', () => {   // keep panel titles current; close the panels of deleted (or no longer shared) characters and handouts
  for (const [key, p] of panels) {
    const ch = (state.camp.characters || []).find(c => c.id === key), ho = (state.camp.handouts || []).find(x => x.id === key);
    if (!ch && !ho) { p.remove(); panels.delete(key); continue; }
    p.querySelector('.ph b').textContent = (ch || ho).name;
    p.querySelector('.ph .ro').hidden = !ch || ch.canEdit;
    const sw = p.querySelector('.ph .styleSw'); if (sw && ch && otherSheet(ch)) sw.textContent = '⇄ ' + shortName(otherSheet(ch));
  }
});

// ───────────────────────── token ↔ character ─────────────────────────

V.tokenPanelExtras = function (t, set) {
  const chars = (state.camp && state.camp.characters) || [];
  const ch = t.sheet && chars.find(c => c.id === t.sheet);
  return h('div', { class: 'tokchar' },
    V.isGM() ? h('div', null, h('label', null, 'Character sheet'),
      h('select', { style: 'width:100%', onchange: e => {
        const id = e.target.value || null;
        const c2 = id && chars.find(c => c.id === id);
        set(Object.assign({ sheet: id }, c2 && (!t.name || t.name === 'New token') ? { name: c2.name } : {}, c2 && V.faceOf(c2) && !t.img ? { img: V.faceOf(c2) } : {}));
      } }, h('option', { value: '' }, 'None'), ...chars.map(c => h('option', { value: c.id, selected: c.id === t.sheet || null }, c.name)))) : null,
    ch ? h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'btn', onclick: () => V.openSheet(ch.id) }, `Open ${ch.name}’s sheet`),
      h('span', { class: 'muted small' }, 'Hit points follow the sheet.')) : null);
};
})();
