/* The action bar: click one of your tokens and what it can do comes up along the bottom of the map.
 *  - Attacks: the weapons on its sheet, one click to roll (through the sheet's own button where it has one)
 *  - Spells: cantrips and prepared spells as cards; click to cast from the sheet, right-click to read the card
 *  - Features: its class features and racial traits (SRD 5.1, by class, subclass, level and race on the sheet)
 *    plus the actions and traits written on the sheet itself; click to show one in the chat
 *  - Actions: what anyone can do on their turn (Dash, Disengage, Dodge, Help, Hide…), to show in the chat
 *  - the bag: hover for its item cards, click for the inventory
 * GMs get it for any token linked to a character; players for their own. */
'use strict';
(function () {
const { $, h, state, on } = V;

// ───────── the sheet behind the token: attributes, fetched once and kept up to date ─────────
const attrs = new Map();          // char id → { attrs }
const asked = new Set();
function want(cid) {
  if (attrs.has(cid) || asked.has(cid)) return;
  asked.add(cid);
  V.send({ t: 'charOpen', char: cid }).catch(() => asked.delete(cid));
}
on('charState', c => { if (!c || !c.id) return; attrs.set(c.id, Object.assign({}, c.attrs || {})); for (const B of bars.values()) if (B.cur && B.cur.char === c.id) draw(B); });
on('charAttrs', m => {
  const a = attrs.get(m.char); if (!a) return;
  Object.assign(a, m.set || {}); for (const k of m.remove || []) delete a[k];
  if ([...bars.values()].some(B => B.cur && B.cur.char === m.char)) { clearTimeout(on._hb); on._hb = setTimeout(() => { for (const B of bars.values()) if (B.cur && B.cur.char === m.char) draw(B); }, 250); }
});

// ───────── what's on the sheet ─────────
const charOf = id => (state.camp.characters || []).find(c => c.id === id);
// (text brought in from 5etools keeps its tags' bones: "Short Rest|XPHB|Short or Long Rest|XPHB" → "Short or Long Rest")
const clean = s => String(s == null ? '' : s).replace(/(?:[\w'][\w']*\s?){1,2}\|[A-Z]{2,6}\|/g, '').replace(/\|[A-Z]{2,6}\b/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
// repeating rows: { section: { rowid: { field: value } } }
function rows(a, re) {
  const out = new Map();
  for (const k in a) {
    const m = /^repeating_([^_]+)_(-[^_]+)_(.+)$/.exec(k); if (!m || !re.test(m[1])) continue;
    const key = m[1] + '|' + m[2]; if (!out.has(key)) out.set(key, { sec: m[1], id: m[2] });
    out.get(key)[m[3]] = a[k];
  }
  return [...out.values()];
}
const dmgDice = s => (/^\s*([0-9d+\-\s]+)/i.exec(String(s || '')) || [])[1];
// a versatile weapon's damage in two hands: what its row says, else its card's "Versatile (1d10)" (a longsword, a spear…)
const VERS = /versatile\s*\((\d+d\d+)\)/i;
function versOf(name, extra) {
  const m = VERS.exec(extra || ''); if (m) return m[1];
  const all = V.allItems ? V.allItems() : [], n = String(name || '').toLowerCase().replace(/\s*[+]\d\b|\b[+]\d\s*/g, '').replace(/,.*$/, '').trim();
  const it = all.find(i => i.name.toLowerCase() === n) || all.find(i => i.kind === 'weapon' && n.includes(i.name.toLowerCase()));
  const mm = it && VERS.exec([].concat(it.props || []).join(' ') + ' ' + (it.text || ''));
  return mm ? mm[1] : '';
}
// in two hands: the 1H dice swapped for the 2H ("1d8+1" → "1d10+1")
const twoHanded = (one, dice) => String(one || '').replace(/^\s*\d+d\d+/, dice) || dice;
// a character's sheet as its game system describes it, and its saving throw buttons (if it has them)
const sheetReg = ch => (state.camp && state.camp.sheets || {})[ch && ch.sheet] || null;
const savesOf = ch => { const r = sheetReg(ch); return r && r.saves && r.saves.button ? r.saves : null; };
function attacksOf(ch, a) {
  const out = [];
  if (ch.sheet === 'dnd5e') {      // the community sheet: six melee and six ranged slots
    for (const kind of ['melee', 'ranged']) for (let i = 1; i <= 6; i++) {
      const n = clean(a[kind + 'weaponname' + i]); if (!n) continue;
      const at = { name: n, kind, hit: a[kind + 'tohit' + i], dmg: [a[kind + 'dmg' + i], a[kind + 'dmgtype' + i]].filter(Boolean).join(' '),
        ref: (kind === 'melee' ? 'MeleeAttack' : 'RangedAttack') + i };
      if (kind === 'melee') {   // its tickbox for two hands, and the damage there
        const on2 = a['meleetwohand' + i] === '1', one = on2 ? (a['meleedmg1h' + i] || '') : (a[kind + 'dmg' + i] || ''), own = clean(a['meleedmg2h' + i]), v = own || versOf(n);
        if (v) at.two = { grip: 'meleetwohand' + i, field: 'meleedmg2h' + i, fill: own ? null : twoHanded(one, v), dmg: own || twoHanded(one, v), on: on2, one, cur: a[kind + 'dmg' + i] };
      }
      out.push(at);
    }
  }
  if (!out.length) {   // the legacy sheet's attacks (and imported ones)
    const inv = ch.sheet === 'dnd5e_legacy' ? rows(a, /^inventory$/i) : [];
    for (const r of rows(a, /^attack$/i)) {
      const n = clean(r.atkname); if (!n) continue;
      const at = { name: n, kind: /range|bow|sling|dart|javelin|crossbow|blowgun/i.test(n + ' ' + (r.atkrange || '')) ? 'ranged' : 'melee', hit: r.atkbonus, dmg: clean(r.atkdmgtype),
        ref: ch.sheet === 'dnd5e_legacy' ? `repeating_attack_${r.id}_attack` : null, row: r };
      // the inventory row it belongs to: its tickbox for two hands, and its two-handed damage
      // (an item and attack that don't know each other yet, by name: linked on the sheet before its first two-handed roll)
      const linked = inv.find(x => String(x.itemattackid || '').toLowerCase() === r.id.toLowerCase());
      const it = linked || (!r.itemid && inv.find(x => !x.itemattackid && clean(x.itemname).toLowerCase() === n.toLowerCase()));
      if (it && at.kind === 'melee') {
        const alt = ((/Alternate Damage:\s*([^,]+)/i.exec(it.itemmodifiers || '') || [])[1] || '').trim(), own = clean(it.damage2h), v = own || alt || versOf(n, it.itemproperties || '');
        if (v) at.two = { grip: `repeating_inventory_${it.id}_twohanded`, field: `repeating_inventory_${it.id}_damage2h`, fill: own ? null : v, dmg: v, on: it.twohanded === '1',
          cur: r.dmgbase, one: [it.twohanded === '1' ? it.damage1h || r.dmgbase : r.dmgbase, r.dmgtype].filter(Boolean).join(' '), link: linked ? null : { [`repeating_inventory_${it.id}_itemattackid`]: r.id } };
      }
      out.push(at);
    }
  }
  return out;
}
// a creature's own actions (the NPC side of the community sheet: twenty rows, and its multiattack), each a button
function npcActionsOf(ch, a) {
  const out = [];
  if (ch.sheet !== 'dnd5e' || !(+a.is_npc || a.npc_action_name1)) return out;
  if (clean(a.npc_multiattack)) out.push({ name: 'Multiattack', text: clean(a.npc_multiattack), type: 'Action', multi: true });
  for (let i = 1; i <= 20; i++) {
    const n = clean(a['npc_action_name' + i]); if (!n) continue;
    const text = clean(a['npc_action_description' + i]), type = String(a['npc_action_type' + i] || '').replace(/[()]/g, '').replace(/^Normal /, '').trim() || 'Action';
    out.push({ name: n, text, type, ref: 'NPCAction' + i, ranged: /Ranged Attack/i.test(text), attack: /Attack Roll/i.test(text), save: /Saving Throw|\bDC \d+/i.test(text) });
  }
  return out;
}
// its traits (written on the sheet as "Name. What it does." paragraphs): for the Features tray
function npcTraitsOf(ch, a) {
  if (ch.sheet !== 'dnd5e' || !+a.is_npc) return [];
  return String(a.npc_traits || '').split(/\n\s*\n/).map(b => b.trim()).filter(b => b && b !== 'None').map((b, i) => {
    const m = /^([^.\n]{1,80}?(?:\([^)]*\))?)\.\s+([\s\S]*)$/.exec(b);
    return { id: 'npctrait:' + i, kind: 'custom', name: clean(m ? m[1] : b.slice(0, 40)), text: clean(m ? m[2] : b), cls: 'Trait' };
  });
}
function spellsOf(ch, a) {
  const list = [];
  const legacy = ch.sheet === 'dnd5e_legacy';
  for (const r of rows(a, legacy ? /^spell-(cantrip|\d)$/i : /^spellbook(cantrip|level\d)$/i)) {
    const n = clean(r.spellname); if (!n) continue;
    const lvm = /(\d)$/.exec(r.sec), lv = lvm ? +lvm[1] : 0;
    const prep = legacy ? r.spellprepared : r.spellisprepared;
    list.push({ name: n, level: lv, prepared: lv === 0 || prep === 'on' || prep === '1' || prep === 1, prepKnown: prep != null,
      ref: `repeating_${r.sec}_${r.id}_${legacy ? 'spell' : 'SpellCast'}`, row: r });
  }
  // if the sheet keeps track of what's prepared, only those (and cantrips); otherwise all of them
  const tracks = list.some(s => s.level && s.prepKnown);
  return list.filter(s => !tracks || s.prepared).sort((x, y) => x.level - y.level || x.name.localeCompare(y.name));
}
// the features the sheet itself lists (its class actions, traits, or a "Name: what it does" block)
function blocks(text) {   // "Savage Attacker: …\n\nSecond Wind: …" → [{ name, text }]
  const out = [];
  for (const b of String(text || '').split(/\n\s*\n/)) {
    const m = /^\s*([A-Z][^:\n]{1,40}):\s*([\s\S]*)$/.exec(b);
    if (!m) { if (out.length) out[out.length - 1].text += '\n\n' + b.trim(); continue; }
    let name = m[1].trim(), rest = m[2];
    const m2 = /^([A-Z][^:\n]{1,30}):\s*([\s\S]*)$/.exec(rest);   // "Fighting Style: Defense: …"
    if (m2 && out.some(x => x.name === name)) { name += ': ' + m2[1].trim(); rest = m2[2]; }
    out.push({ name, text: rest.trim() });
  }
  return out;
}
function sheetFeatures(ch, a) {
  const out = [];
  const add = f => { f.name = clean(f.name); f.text = clean(f.text); if (f.name && !out.some(x => x.name.toLowerCase() === f.name.toLowerCase())) out.push(f); };
  for (const k in a) {
    const m = /^classactionname(\d+)$/.exec(k); if (!m || !clean(a[k])) continue;
    add({ id: 'sheet:ca' + m[1], kind: 'custom', name: a[k], text: a['classactiondescription' + m[1]] || '', ref: 'classaction' + m[1], cls: 'From the sheet' });
  }
  for (const r of rows(a, /^(traits|classactions|npcaction|npctrait)$/i)) {
    const n = clean(r.name || r.classactionname); if (!n) continue;
    const desc = r.description || r.classactiondescription || r.desc || '', bs = blocks(desc);
    if (bs.length >= 2 || bs.length && /^(class|racial|race) (features|traits)$/i.test(n)) { for (const b of bs) add({ id: 'sheet:' + r.id + ':' + b.name, kind: 'custom', name: b.name, text: b.text, cls: r.source ? r.source + ' feature' : 'From the sheet' }); continue; }
    add({ id: 'sheet:' + r.id, kind: 'custom', name: n, text: desc, cls: [r.source, r.source_type].filter(Boolean).join(' · ') || 'From the sheet' });
  }
  for (const b of blocks(a.class_features)) add({ id: 'sheet:cf:' + b.name, kind: 'custom', name: b.name, text: b.text, cls: 'Class feature' });
  for (const f of out) {
    const t = f.text.toLowerCase();
    f.use = /bonus action/.test(t) ? 'bonus' : /\breaction\b/.test(t) ? 'reaction' : /\b(use|take) (an|your|the|one) (magic |additional )?action|as an action|\baction\b to\b/.test(t) ? 'action' : undefined;
    if (/^action surge/i.test(f.name)) f.use = 'free';
    if (/short rest/.test(t)) f.rest = 'short'; else if (/long rest/.test(t) && /(regain|until you finish|once you use)/.test(t)) f.rest = 'long';
  }
  return out;
}
function featuresOf(ch, a) {
  const own = sheetFeatures(ch, a).concat(npcTraitsOf(ch, a)), srd = +a.is_npc ? [] : V.featuresFor ? V.featuresFor(a) : [];
  const names = new Set(own.map(f => f.name.toLowerCase()));
  // the sheet's own write-up wins over the SRD card of the same name (it may be a newer edition, or homebrew)
  const all = srd.filter(f => !names.has(f.name.toLowerCase())).concat(own.map(f => Object.assign(f, { gi: iconFor(f) })));
  const rank = f => f.use === 'action' ? 0 : f.use === 'bonus' ? 1 : f.use === 'reaction' ? 2 : f.use === 'free' ? 3 : f.rest ? 4 : 5;
  return all.sort((x, y) => rank(x) - rank(y) || (x.level || 0) - (y.level || 0) || x.name.localeCompare(y.name));
}
// a picture for a feature written on the sheet: the SRD card of a similar name, else a guess from its words
function iconFor(f) {
  const all = V.allFeatures ? V.allFeatures() : [];
  const n = f.name.toLowerCase().replace(/\s*\(.*\)$/, '');
  const same = all.find(x => x.name.toLowerCase() === n || V.featureShortName(x).toLowerCase() === n);
  if (same) return same.gi;
  const t = (f.name + ' ' + f.text).toLowerCase();
  for (const [re, gi] of [[/rage/, 'wolf-howl'], [/heal|hit points/, 'healing'], [/spell|magic/, 'magic-swirl'], [/attack|weapon|strike/, 'sword-brandish'], [/move|speed|dash/, 'running-ninja'], [/hide|stealth/, 'hood'], [/resist|save/, 'healing-shield']]) if (re.test(t)) return gi;
  return 'star-swirl';
}

// ───────── doing things ─────────
const speakAs = () => ($('#speakAs') && $('#speakAs').value) || undefined;
// grip: '1' or '2' for a versatile weapon (the sheet's two-handed tickbox set first, its damage filled in if it has none)
function rollAttack(ch, at, grip) {
  if (at.ref && at.two && grip) {
    // (ticked already but the attack still has its one-handed dice — just linked, or set by hand: off and on again)
    const dice = x => (/\d+d\d+/.exec(String(x || '')) || [''])[0];
    const stale = grip === '2' && (at.two.link || (at.two.on && dice(at.two.cur) !== dice(at.two.dmg)));
    const steps = [at.two.link || null].concat(grip === '2' ? [at.two.fill ? { [at.two.field]: at.two.fill } : null, stale ? { [at.two.grip]: '0' } : null, { [at.two.grip]: '1' }] : [{ [at.two.grip]: '0' }]).filter(Boolean);
    return V.runSheetButton(ch.id, at.ref, steps);
  }
  if (at.ref) return V.runSheetButton(ch.id, at.ref);
  // no button for it on this sheet: roll it straight (to hit, then damage)
  const hit = String(at.hit || '+0').replace(/\s/g, ''), as = 'c:' + ch.id;   // (the character speaks: speaker() wants 'c:' and its id)
  V.send({ t: 'roll', formula: '1d20' + (/^[+-]/.test(hit) ? hit : '+' + hit), label: `${at.name} (to hit)`, as })
    .then(() => { const d = dmgDice(at.dmg); if (d) return V.send({ t: 'roll', formula: d.trim(), label: `${at.name} (${(String(at.dmg).replace(d, '').trim() || 'damage')})`, as }); })
    .catch(e => V.toast(e.message, true));
}
function srdSpell(name) {
  const all = V.allSpells ? V.allSpells('all') : [];
  const n = name.toLowerCase();
  return all.find(s => s.name.toLowerCase() === n) || null;
}
function spellCard(sp) { return srdSpell(sp.name) || { name: sp.name, level: sp.level, school: String(sp.row.spellschool || '').toLowerCase().replace(/[^a-z]/g, '') || 'evocation', time: sp.row.spellcasttime, range: sp.row.spellrange, duration: sp.row.spellduration, components: sp.row.spellcomponents, text: clean(sp.row.spelldescription || sp.row.spellcontent || '') }; }
function castSpell(ch, sp) { V.runSheetButton(ch.id, sp.ref); }
function useFeature(ch, f, lv) {
  if (f.ref) return V.runSheetButton(ch.id, f.ref);
  V.featureToChat(f, { level: f.lv || lv, as: 'c:' + ch.id });
}

// ───────── the bars ─────────
// One bar follows the token you pick, along the bottom of the map. Pin it (the pin at its left end) and it stays for
// that token wherever you drag it, picked or not, while the bar along the bottom goes on following the token picked.
// Drag a bar's corner to make it bigger or smaller.
const bars = new Map();   // 'live' (follows the token picked) or a pinned token's id → bar
const pinKey = () => state.camp ? 'vtt-hb-pins-' + state.camp.id : null;
function savePins() { const k = pinKey(); if (k) V.store.set(k, [...bars.values()].filter(B => B.pinned && B.cur).map(B => ({ token: B.cur.token, char: B.cur.char, x: B.x, y: B.y, k: B.k }))); }
function barFor(key) {
  let B = bars.get(key);
  if (B) return B;
  B = { key, pinned: key !== 'live', cur: null, tray: null, x: null, y: null, k: key === 'live' ? (+V.store.get('vtt-hb-scale', 1) || 1) : 1 };
  B.el = h('div', { class: 'hotbar' + (B.pinned ? ' pinned' : ''), hidden: true });
  if (!B.pinned) B.el.id = 'hotbar';
  ($('#app') || document.body).append(B.el);
  bars.set(key, B);
  return B;
}
function dropBar(B) { closeTray(B); B.el.remove(); bars.delete(B.key); savePins(); }
const live = () => barFor('live');
function target() {
  if (!state.scene || !state.camp) return null;
  const sel = V.selectedTokens(); if (sel.length !== 1) return null;
  const t = sel[0]; if (!t.sheet || !V.canControl(t)) return null;
  const ch = charOf(t.sheet); if (!ch || !ch.canEdit && !V.isGM()) return null;
  return { token: t.id, char: ch.id };
}
function warmUp(c) {   // its sheet's attributes, its features and spells; and a hidden copy of the sheet for the first click
  const ch = charOf(c.char); if (ch && ch.canEdit && /^dnd5e/.test(ch.sheet || '') && V.warmSheet) setTimeout(() => V.warmSheet(c.char), 400);
  want(c.char);
  if (V.loadFeatures) V.loadFeatures().then(() => drawAll()).catch(() => {});
  if (V.loadSpells) V.loadSpells().catch(() => {});
  if (V.loadItems) V.loadItems().then(() => drawAll()).catch(() => {});   // (which weapons are versatile)
}
function update() {
  const B = live(), t = target();
  // a token with a pinned bar of its own doesn't need the one along the bottom too
  const pinned = t && [...bars.values()].some(x => x.pinned && x.cur && x.cur.token === t.token);
  if (!t || pinned) { if (B.cur) { B.cur = null; closeTray(B); B.el.hidden = true; } document.body.classList.toggle('hbon', false); document.body.classList.remove('hbtight'); }
  else {
    const changed = !B.cur || B.cur.char !== t.char || B.cur.token !== t.token;
    B.cur = t;
    if (changed) { closeTray(B); warmUp(t); }
    draw(B);
  }
  restorePins();
}
// pinned bars come back with the scene their tokens are on
let pinsFor = null;
function restorePins() {
  const k = pinKey(), sid = state.scene && state.scene.id;
  for (const B of [...bars.values()]) if (B.pinned && (!state.scene || !state.scene.tokens.get(B.cur.token))) { closeTray(B); B.el.hidden = true; }
  if (!k || !sid) return;
  if (pinsFor !== k + sid) {
    pinsFor = k + sid;
    for (const p of V.store.get(k, []) || []) if (!bars.has(p.token)) { const B = barFor(p.token); Object.assign(B, { cur: { token: p.token, char: p.char }, x: p.x, y: p.y, k: p.k || 1 }); warmUp(B.cur); }
  }
  for (const B of bars.values()) if (B.pinned && state.scene.tokens.get(B.cur.token)) draw(B);
}
// the bar sits mid-map; where that would cover the GM's layer switch (bottom left, a narrow screen), it moves right to
// clear it, and if there isn't room for that, the switch moves up over it
function clearDock(B) {
  const bar = B.el, dock = document.getElementById('layerDock');
  bar.style.left = ''; document.body.classList.remove('hbtight');
  if (B.pinned || bar.hidden || !dock || !dock.offsetParent) return;
  const r = bar.getBoundingClientRect(), d = dock.getBoundingClientRect(), side = document.getElementById('side'), right = side && side.offsetParent ? side.getBoundingClientRect().left : innerWidth;
  if (r.left >= d.right + 10 || r.top >= d.bottom || r.bottom <= d.top) return;
  const shift = d.right + 12 - r.left;
  if (r.right + shift <= right - 10) bar.style.left = (parseFloat(getComputedStyle(bar).left) + shift) + 'px';
  else document.body.classList.add('hbtight');
}
addEventListener('resize', () => { for (const B of bars.values()) if (!B.pinned && B.cur && !B.el.hidden) clearDock(B); });
function drawAll() { for (const B of bars.values()) if (B.cur && !B.el.hidden) draw(B); }
on('sel', update);
on('conn', () => { attrs.clear(); asked.clear(); const B = live(); if (B.cur) { B.cur = null; } pinsFor = null; update(); });
on('meta', () => update());
on('scene', () => update());

const levelOf = a => (V.classesOf ? V.classesOf(a) : []).reduce((s, c) => s + c.level, 0) || +a.level || 1;
// each kind of button has its own colours: the icon's gradient (from the item art's palettes) and the button's tint
const HB_KIND = { atk: ['metal', '#c0503a'], spells: ['s-abjuration', '#4f8fd6'], features: ['r-legendary', '#e0a43a'], actions: ['r-uncommon', '#3f9a50'], bag: ['warm', '#b0844a'], init: ['r-rare', '#8a6fd0'] };
function btn(cls, icon, label, title, onclick, extra) {
  const kind = Object.keys(HB_KIND).find(k => cls.split(' ').includes(k)), [pal, tint] = HB_KIND[kind] || HB_KIND.bag;
  const ic = icon ? (V.gameIcon && V.hasGameIcon(icon) ? V.gameIcon(icon, pal, 'hbi gi') : V.uiIcon(icon, 'hbi')) : null;
  return h('button', Object.assign({ class: 'hb ' + cls, title, onclick, style: `--tc:${tint}` }, extra || {}), ic, label ? h('span', { class: 'hbl' }, label) : null);
}
// a little picture from shared/condicons.js (the armour class shield, the pin)
const mark = (ic, cls) => (V.condSvg && V.condSvg(ic, cls)) || h('i', { class: cls });
// a plain shield for the armour class to sit on
function shield() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 26'); s.setAttribute('class', 'acs');
  s.innerHTML = '<path d="M12 1.5 21.5 4.8v7.1c0 6-4.1 10.3-9.5 12.6C6.6 22.2 2.5 17.9 2.5 11.9V4.8z" fill="#e6dccb" stroke="#1b150d" stroke-width="1.6"/><path d="M12 4 19 6.5v5.4c0 4.6-3 8-7 9.9" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1.4"/>';
  return s;
}
const acOf = a => { const v = a && ((+a.is_npc && a.npc_ac) || a.ac || a.npc_ac); return v != null && String(v).trim() !== '' && isFinite(+v) ? +v : null; };
function rollInit(ch, tok) {
  if (ch && ch.canEdit) V.runSheetButton(ch.id, +((attrs.get(ch.id) || {}).is_npc) ? 'npc_init' : 'initiative');   // the sheet's own roll, with its bonuses; it goes into the turn order
  else if (tok) V.send({ t: 'initRoll', scene: state.scene.id, tokens: [tok.id], mod: 0 }).catch(e => V.toast(e.message, true));
}
function draw(B) {
  const bar = B.el, cur = B.cur;
  if (!cur) { bar.hidden = true; return; }
  const ch = charOf(cur.char), tok = state.scene && state.scene.tokens.get(cur.token);
  if (!ch || (B.pinned && !tok)) { bar.hidden = true; return; }
  const a = attrs.get(ch.id);
  bar.hidden = false; if (!B.pinned) document.body.classList.add('hbon');
  bar.style.setProperty('--hbk', B.k); if (!B.pinned) document.body.style.setProperty('--hbk', B.k);   // (the hint over the map keeps above it)
  if (!B.pinned) requestAnimationFrame(() => clearDock(B));
  if (B.pinned) { bar.style.left = (B.x ?? 120) + 'px'; bar.style.top = (B.y ?? 120) + 'px'; }
  const hp = tok && tok.hp && tok.hp.max ? tok.hp : null, ac = acOf(a);
  const who = h('div', { class: 'hbwho', title: 'Open the sheet', onclick: () => V.openSheet(ch.id) },
    h('span', { class: 'av' + ((tok && tok.img) || ch.token ? ' tokface' : ''), style: (tok && tok.img) || V.faceOf(ch) ? `background-image:url("${(tok && tok.img) || V.faceOf(ch)}")` : '' }, (tok && tok.img) || V.faceOf(ch) ? '' : V.initials(ch.name),
      ac != null ? h('span', { class: 'hbac', title: `Armour class ${ac}` }, shield(), h('b', null, String(ac))) : null,
      hp ? h('span', { class: 'hbhp', title: `${hp.v} / ${hp.max} hit points` }, h('i', { style: `width:${Math.max(0, Math.min(100, hp.v / hp.max * 100))}%` }), h('em', null, `${hp.v}/${hp.max}`)) : null),
    // the name and class sit just above the bar, so the bar itself is all buttons
    h('span', { class: 'hbtag', title: B.pinned ? 'Drag to move this bar' : null }, h('b', null, ch.name), a && V.classesOf(a).length ? h('span', null, V.classesOf(a).map(c => `${c.cls} ${c.level}`).join(' / ')) : null));
  // the bar's own handles: pin (or unpin), and the corner that sizes it
  const pin = h('button', { class: 'hbpin' + (B.pinned ? ' on' : ''), title: B.pinned ? 'Unpin: this bar goes when the token isn’t picked' : `Pin this bar: it stays for ${ch.name} (drag it anywhere)`,
    onclick: e => { e.stopPropagation(); B.pinned ? unpin(B) : pinLive(B); } }, mark('pin', 'pic'));
  const grip = h('span', { class: 'hbgrip', title: 'Drag to make the bar bigger or smaller (double-click: back to normal)' });
  grip.addEventListener('pointerdown', e => sizeBar(B, e));
  grip.addEventListener('dblclick', () => { B.k = 1; if (!B.pinned) V.store.set('vtt-hb-scale', 1); else savePins(); draw(B); });
  if (!a) { bar.replaceChildren(pin, who, h('span', { class: 'hbwait' }, 'Opening the sheet…'), grip); wireMove(B); return; }
  const is5e = /^dnd5e/.test(ch.sheet || '');
  const parts = [pin, who];
  if (is5e) {
    const atks = attacksOf(ch, a);
    // a versatile weapon (a longsword) has two: in one hand, and in two (the sheet's tickbox is set to match before it rolls)
    const hitTxt = at => at.hit ? ' · ' + (/^[+-]/.test(at.hit) ? at.hit : '+' + at.hit) + ' to hit' : '';
    if (atks.length) parts.push(h('div', { class: 'hbgrp' }, ...atks.slice(0, 6).flatMap(at => at.two ? [
      btn('atk', 'sword-brandish', at.name, `${at.name}, in one hand${hitTxt(at)} · ${clean(at.two.one || at.dmg) || 'its one-handed damage'}\nClick to roll`, () => rollAttack(ch, at, '1'),
        { oncontextmenu: e => { e.preventDefault(); V.openSheet(ch.id); } }),
      (b => { b.append(h('span', { class: 'hb2h' }, '2H')); return b; })(btn('atk two', 'broadsword', at.name, `${at.name}, in two hands${hitTxt(at)} · ${at.two.dmg}\nClick to roll (its two-handed tickbox on the sheet is ticked to match)`, () => rollAttack(ch, at, '2'),
        { oncontextmenu: e => { e.preventDefault(); V.openSheet(ch.id); } }))] : [
      btn('atk', at.kind === 'ranged' ? 'bow-arrow' : 'sword-brandish', at.name, `${at.name}${hitTxt(at)}${at.dmg ? ' · ' + at.dmg : ''}\nClick to roll`, () => rollAttack(ch, at),
        { oncontextmenu: e => { e.preventDefault(); V.openSheet(ch.id); } })])));
    const npc = npcActionsOf(ch, a);
    if (npc.length) parts.push(h('div', { class: 'hbgrp' }, ...npc.slice(0, 12).map(x =>
      btn('atk', x.multi ? 'crossed-swords' : x.ranged ? 'bow-arrow' : x.attack ? 'sword-brandish' : x.save ? 'magic-swirl' : 'star-swirl', x.name,
        `${x.name}${x.type && x.type !== 'Action' ? ' (' + x.type + ')' : ''}\n${x.text}\n\n${x.ref ? 'Click to use it (from the sheet)' : 'Click to show it in the chat'} · right-click for the sheet`,
        () => x.ref ? V.runSheetButton(ch.id, x.ref) : V.featureToChat({ id: 'npc:multi', kind: 'custom', name: x.name, text: x.text, cls: ch.name }, { as: 'c:' + ch.id }),
        { oncontextmenu: e => { e.preventDefault(); V.openSheet(ch.id); } }))));
    const sps = spellsOf(ch, a), feats = featuresOf(ch, a);
    const grp = [];
    if (sps.length) grp.push(btn('tray spells' + (B.tray && B.tray.kind === 'spells' ? ' on' : ''), 'spell-book', `Spells`, 'Cantrips and prepared spells', () => openTray(B, 'spells'), { 'data-n': sps.length }));
    if (feats.length) grp.push(btn('tray features' + (B.tray && B.tray.kind === 'features' ? ' on' : ''), 'star-swirl', 'Features', 'Class features and traits', () => openTray(B, 'features'), { 'data-n': feats.length }));
    grp.push(btn('tray actions' + (B.tray && B.tray.kind === 'actions' ? ' on' : ''), 'running-ninja', 'Actions', 'Dash, Disengage, Dodge, Help, Hide…', () => openTray(B, 'actions')));
    parts.push(h('div', { class: 'hbgrp' }, ...grp));
  }
  const items = ch.items || [], n = items.length;   // (twenty arrows are one thing in the bag)
  const bag = btn('bag', 'backpack', 'Bag', 'Inventory: hover for the cards, click for the bag', () => V.openInventory(ch.id), { 'data-n': n || null });
  bag.addEventListener('mouseenter', () => showBag(bag, ch));
  bag.addEventListener('mouseleave', () => hideBag(false));
  const init = btn('init', 'dice-twenty-faces-twenty', 'Initiative', 'Roll initiative (into the turn order)', () => rollInit(ch, tok));
  const saves = savesOf(ch) ? btn('tray saves' + (B.tray && B.tray.kind === 'saves' ? ' on' : ''), 'checked-shield', 'Saves', 'Saving throws: pick the ability', () => openTray(B, 'saves')) : null;
  parts.push(h('div', { class: 'hbgrp' }, init, saves, bag), grip);
  bar.replaceChildren(...parts);
  // the keys, as in an MMO: 1 to 9 for the slots from the left (0 still fits the map to the screen); the bar along the bottom only
  if (!B.pinned) [...bar.querySelectorAll('.hb')].slice(0, 9).forEach((b, i) => { const k = String(i + 1); b.dataset.key = k; b.prepend(h('span', { class: 'hbk' }, k)); });
  wireMove(B);
  if (B.tray) fillTray(B);
}
// pin the bar along the bottom: a copy of it stays put for that token; the bottom one goes back to following
function pinLive(B) {
  if (!B.cur) return;
  const r = B.el.getBoundingClientRect(), box = ($('#app') || document.body).getBoundingClientRect();
  const P = barFor(B.cur.token);
  Object.assign(P, { cur: Object.assign({}, B.cur), k: B.k, x: Math.round(r.left - box.left), y: Math.round(Math.max(60, r.top - box.top - 90)) });
  closeTray(B); B.cur = null; B.el.hidden = true; document.body.classList.remove('hbon', 'hbtight');
  savePins(); draw(P);
  V.toast('Pinned: drag it by its name to move it');
}
function unpin(B) { dropBar(B); update(); }
// a pinned bar moves by its name tag (or its edge)
function wireMove(B) {
  if (!B.pinned || B.el._wired) return;
  B.el._wired = true;
  B.el.addEventListener('pointerdown', e => {
    if (!e.target.closest('.hbtag') && e.target !== B.el) return;
    e.preventDefault();
    const box = ($('#app') || document.body).getBoundingClientRect(), r = B.el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    const move = ev => { B.x = Math.round(V.clamp(ev.clientX - box.left - ox, 0, box.width - 80)); B.y = Math.round(V.clamp(ev.clientY - box.top - oy, 30, box.height - 40)); B.el.style.left = B.x + 'px'; B.el.style.top = B.y + 'px'; if (B.tray) placeTray(B); };
    const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); savePins(); };
    document.body.classList.add('dragging');
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
  });
}
// the corner grip: drag out to grow, in to shrink
function sizeBar(B, e) {
  e.preventDefault(); e.stopPropagation();
  const r = B.el.getBoundingClientRect(), k0 = B.k, w0 = r.width / k0, x0 = e.clientX, y0 = e.clientY;
  const move = ev => { const d = ((ev.clientX - x0) - (ev.clientY - y0)) / 2; B.k = Math.round(V.clamp(k0 * (w0 * k0 + d) / (w0 * k0), 0.6, 1.8) * 100) / 100; B.el.style.setProperty('--hbk', B.k); if (!B.pinned) document.body.style.setProperty('--hbk', B.k); if (B.tray) placeTray(B); };
  const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.body.classList.remove('dragging'); if (B.pinned) savePins(); else V.store.set('vtt-hb-scale', B.k); };
  document.body.classList.add('dragging');
  document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
}
document.addEventListener('keydown', e => {
  const B = bars.get('live');
  if (!B || B.el.hidden || !B.cur || e.ctrlKey || e.metaKey || e.altKey || !/^[1-9]$/.test(e.key) || V.isTyping()) return;
  if (document.querySelector('.hpq:not([hidden])')) return;   // (typing hit points: -7, =20…)
  const b = B.el.querySelector(`.hb[data-key="${e.key}"]`); if (!b) return;
  e.preventDefault(); b.classList.add('press'); setTimeout(() => b.classList.remove('press'), 160); b.click();
});
on('tokens', () => { clearTimeout(on._hp); on._hp = setTimeout(() => { for (const B of bars.values()) if (B.cur && !B.el.hidden) draw(B); else if (B.pinned) restorePins(); }, 200); });

// ───────── the tray of cards above a bar ─────────
function closeTray(B) { if (B && B.tray) { B.tray.el.remove(); B.tray = null; B.el.querySelectorAll('.hb.tray.on').forEach(b => b.classList.remove('on')); } }
function openTray(B, kind) {
  if (B.tray && B.tray.kind === kind) return closeTray(B);
  closeTray(B);
  B.tray = { kind, el: h('div', { class: 'hbtray' + (B.pinned ? ' pinned' : '') }) };
  ($('#app') || document.body).append(B.tray.el);
  fillTray(B); draw(B);
}
function placeTray(B) {   // a pinned bar's tray sits just above it
  if (!B.pinned || !B.tray) return;
  const box = ($('#app') || document.body).getBoundingClientRect(), r = B.el.getBoundingClientRect();
  B.tray.el.style.left = Math.round(V.clamp(r.left - box.left, 4, box.width - 300)) + 'px';
  B.tray.el.style.bottom = Math.round(box.bottom - r.top + 8) + 'px';
}
function fillTray(B) {
  const tray = B.tray, ch = charOf(B.cur && B.cur.char), a = ch && attrs.get(ch.id);
  if (!tray || !ch || !a) return;
  const lv = levelOf(a);
  const head = (t, hint) => h('div', { class: 'hbth' }, h('b', null, t), h('span', null, hint), h('button', { class: 'hbx', title: 'Close', onclick: () => closeTray(B) }, '×'));
  const cards = [];
  if (tray.kind === 'spells') {
    const sps = spellsOf(ch, a);
    let last = -1;
    for (const sp of sps) {
      if (sp.level !== last) { last = sp.level; cards.push(h('div', { class: 'hbsep' }, sp.level ? `Level ${sp.level}` : 'Cantrips')); }
      const c = V.spellCardEl(spellCard(sp), { mini: true, onclick: () => castSpell(ch, sp) });
      c.title = `${sp.name}\nClick to cast · right-click to read it`;
      c.addEventListener('contextmenu', e => { e.preventDefault(); V.showSpellCard(spellCard(sp)); });
      cards.push(c);
    }
    tray.el.replaceChildren(head('Spells', 'Click to cast from the sheet · right-click to read'), h('div', { class: 'hbcards' }, ...cards));
  } else if (tray.kind === 'features') {
    const feats = featuresOf(ch, a);
    const LAB = { action: 'Actions', bonus: 'Bonus actions', reaction: 'Reactions', free: 'On your turn' };
    let last = null;
    for (const f of feats) {
      const g = LAB[f.use] || (f.rest ? 'Once per rest' : 'Always on');
      if (g !== last) { last = g; cards.push(h('div', { class: 'hbsep' }, g)); }
      const c = V.featureCardEl(f, { mini: true, level: f.lv || lv, onclick: () => useFeature(ch, f, lv) });
      c.title = `${f.name}\nClick to show it in the chat · right-click to read it`;
      c.addEventListener('contextmenu', e => { e.preventDefault(); V.showFeatureCard(f, { level: f.lv || lv, as: 'c:' + ch.id }); });
      cards.push(c);
    }
    tray.el.replaceChildren(head('Features', 'Click to show in the chat · right-click to read'), h('div', { class: 'hbcards' }, ...cards));
  } else if (tray.kind === 'saves') {
    // the sheet's own saving throw buttons (its proficiency and bonuses), NPC or not: their names are the sheet's,
    // from its game system (system.json: "saves", with {Ability} "Strength", {ability} "strength", {abl} "str")
    const S = savesOf(ch) || {}, npc = +a[S.npc || 'is_npc'];
    const AB = (V.system((sheetReg(ch) || {}).mode).abilities || []).map(([k, n]) => [n, k]);
    const fill = (t, [L, s3]) => String(t || '').replace(/\{Ability\}/g, L).replace(/\{ability\}/g, L.toLowerCase()).replace(/\{abl\}/g, s3);
    const ref = x => fill(npc ? S.npcButton || S.button : S.button, x);
    const bonus = x => { const k = fill(npc ? S.npcBonus : S.bonus, x), v = a[k.toLowerCase()] ?? a[k] ?? a[ref(x).toLowerCase()]; return v != null && String(v).trim() !== '' && isFinite(+v) ? (+v >= 0 ? '+' : '') + (+v) : ''; };
    tray.el.replaceChildren(head('Saving throws', 'Click to roll from the sheet'),
      h('div', { class: 'hbsaves' }, ...AB.map(x => h('button', { class: 'btn', onclick: () => { V.runSheetButton(ch.id, ref(x)); closeTray(B); } }, h('b', null, x[1].toUpperCase()), ' ', x[0], bonus(x) ? h('span', { class: 'muted' }, ' ' + bonus(x)) : null))));
  } else {
    for (const f of V.STANDARD_ACTIONS || []) {
      const c = V.featureCardEl(f, { mini: true, onclick: () => V.featureToChat(f, { as: 'c:' + ch.id }) });
      c.addEventListener('contextmenu', e => { e.preventDefault(); V.showFeatureCard(f, { as: 'c:' + ch.id }); });
      cards.push(c);
    }
    tray.el.replaceChildren(head('Actions', 'Anyone can, on their turn · click to show in the chat'), h('div', { class: 'hbcards' }, ...cards));
  }
  placeTray(B);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('.cardview')) for (const B of bars.values()) if (B.tray) closeTray(B); });

// ───────── the bag: hover to see the cards ─────────
let bagT = null;
function showBag(anchor, ch) {
  clearTimeout(bagT);
  const items = ch.items || [];
  if (!bagPop) {
    bagPop = h('div', { class: 'hbbag', onmouseenter: () => clearTimeout(bagT), onmouseleave: () => hideBag(false) });
    document.body.append(bagPop);
  }
  bagPop.replaceChildren(
    h('div', { class: 'hbth' }, h('b', null, `${ch.name}’s bag`), h('span', null, items.length ? 'Click a card to see it · the bag for everything' : 'Nothing in it yet — drag item cards onto the token')),
    items.length ? h('div', { class: 'hbcards' }, ...items.slice(0, 40).map(e => V.cardEl(e.item, { mini: true, qty: e.qty, onclick: () => { hideBag(true); V.showItemCard(e.item, { char: ch.id, uid: e.uid }); } }))) : '');
  bagPop.hidden = false;
  const r = anchor.getBoundingClientRect();
  bagPop.style.left = Math.max(8, Math.min(innerWidth - 8 - Math.min(640, innerWidth - 16), r.left + r.width / 2 - 320)) + 'px';
  bagPop.style.bottom = (innerHeight - r.top + 8) + 'px';
}
function hideBag(now) { clearTimeout(bagT); bagT = setTimeout(() => { if (bagPop) bagPop.hidden = true; }, now ? 0 : 220); }

V.hotbar = { update, attacksOf, spellsOf, featuresOf, npcActionsOf, attrs };
})();
