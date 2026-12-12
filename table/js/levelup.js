/* The level-up wizard: one level more for a character, onto their sheet (either 5e sheet, or another game's).
 * D&D 5e, step by step:
 *   1. Class: the class to go up in, or a new one (multiclassing: the scores it asks for are shown)
 *   2. Features: what the new level brings. From the class's skill tree when the GM has made one (the new level's
 *      nodes picked for you, a subclass to choose, options to pick); else from the Features side, with their choices
 *   3. Improvement: at an Ability Score Improvement's level, +2 to a score, +1 to two, or a feat
 *   4. Spells: a caster's new cantrips and spells, from their class's list
 *   5. Hit points: the average, or rolled (by the server, in the chat), with Constitution
 * Level up puts it all on the sheet at once (and says so in the chat); Ctrl+Z takes it back.
 * Other games: the new level, the hit points it brings, and the skill tree's picks.
 * V.openLevelUp(charId) */
'use strict';
(function () {
const { $, h, state } = V;
const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const AB_NAME = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const ASI_LEVELS = { fighter: [4, 6, 8, 12, 14, 16, 19], rogue: [4, 8, 10, 12, 16, 19] };
// what multiclassing into a class asks for (the Player's Handbook): 13 in these (all of them; "or" for the Fighter)
const MULTI = { barbarian: [['str']], bard: [['cha']], cleric: [['wis']], druid: [['wis']], fighter: [['str', 'dex']], monk: [['dex'], ['wis']], paladin: [['str'], ['cha']],
  ranger: [['dex'], ['wis']], rogue: [['dex']], sorcerer: [['cha']], warlock: [['cha']], wizard: [['int']], artificer: [['int']] };
const mod = v => Math.floor((v - 10) / 2);
const sg = n => (n >= 0 ? '+' : '') + n;
const cap = s => String(s || '').replace(/\b\w/g, x => x.toUpperCase());
const norm = s => String(s || '').trim().toLowerCase();
const shortName = f => (V.featureShortName ? V.featureShortName(f) : f.name);
const md = t => { const d = h('div', { class: 'cc-text' }); d.innerHTML = V.itemTextHTML ? V.itemTextHTML(t || '') : String(t || ''); return d; };
const charOf = id => ((state.camp && state.camp.characters) || []).find(c => c.id === id) || null;
const modal = () => $('#modal');
const close = () => { modal().hidden = true; modal().replaceChildren(); };

V.openLevelUp = async function (cid) {
  const ch = charOf(cid); if (!ch) return;
  if (!ch.canEdit) return V.toast('That isn’t your character', true);
  const attrs = V.fetchCharAttrs ? await V.fetchCharAttrs(cid) : {};
  const five = /^dnd5e/.test(ch.sheet || '');
  if (five && (String(attrs.npc) === '1' || String(attrs.is_npc) === '1')) return V.toast('NPCs don’t level up: change their numbers on the sheet', true);
  if (!five) return otherGame(ch, attrs);
  try { await V.loadFeatures(); } catch (e) { return V.toast('Couldn’t load the features: ' + e.message, true); }
  // the rules they're levelled by: the campaign's; under both, the ones they were made by (or the newer, if not known)
  const ed = V.editionMode && V.editionMode() === 'both' ? (ch.edition || V.edition()) : V.edition ? V.edition() : '2014';
  const all = V.allFeatures(ed);
  const classes = [...new Set(all.filter(f => f.kind === 'class' && f.cls).map(f => f.cls))].sort();
  const have = Sheet5e.classLevels(ch.sheet, attrs);   // { fighter: 3 }
  const haveList = Object.entries(have).filter(([, l]) => l > 0);
  const score = k => Sheet5e.scoreOf(ch.sheet, attrs, k);
  const feats = all.filter(f => f.kind === 'feat' && !f.parent);
  const isOrigin = f => /^\*?origin feat/i.test(String(f.text || '').trim());
  const generalFeats = feats.filter(f => !isOrigin(f) && !/^ability score improvement$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));

  const c = { cls: haveList.length ? cap(haveList.sort((a, b) => b[1] - a[1])[0][0]) : (classes.includes('Fighter') ? 'Fighter' : classes[0]), sub: '', choices: {},
    asi: null, spells: null, hp: 'avg', hpExtra: 0, mode: null, tree: { add: [], known: [] } };
  const lvNow = () => (have[norm(c.cls)] || 0) + 1;
  const isNew = () => !have[norm(c.cls)];
  const subsOf = cls => { const m = new Map(); for (const f of all) if (f.kind === 'class' && f.cls === cls && f.sub && !f.parent) m.set(f.sub, Math.min(m.get(f.sub) || 99, f.level || 3)); return [...m].sort((a, b) => a[0].localeCompare(b[0])); };
  const subLevel = () => { const s = subsOf(c.cls); return s.length ? Math.min(...s.map(x => x[1])) : 99; };
  // their subclass now: the sheet's (Legacy keeps one for each of its classes)
  const subNow = () => {
    const k = norm(c.cls);
    if (ch.sheet === 'dnd5e_legacy') {
      if (norm(attrs.class) === k) return attrs.subclass || '';
      for (let i = 1; i <= 3; i++) if (norm(attrs['multiclass' + i]) === k) return attrs['multiclass' + i + '_subclass'] || '';
      return '';
    }
    return haveList.length <= 1 ? attrs.subclass || '' : '';
  };
  const subFor = () => c.sub || subNow();
  const treeOf = () => (V.treesFor ? V.treesFor(ch, c.cls) : []).filter(t => t.system === '5e' && norm(t.cls) === norm(c.cls)).sort((a, b) => (b.edition === ed) - (a.edition === ed))[0] || null;
  const asiHere = () => (ASI_LEVELS[norm(c.cls)] || [4, 8, 12, 16, 19]).includes(lvNow());
  // the scores after the improvement (none past 20)
  const scores = () => {
    const v = {}; for (const k of AB) v[k] = score(k);
    const a = c.asi; if (!a) return v;
    const add = (k, n) => { if (k && v[k] != null) v[k] = Math.max(v[k], Math.min(20, v[k] + n)); };
    if (a.type === 'feat') add(a.plus, 1); else if (a.b && a.b !== a.a) { add(a.a, 1); add(a.b, 1); } else add(a.a, 2);
    return v;
  };
  // the features the new level brings (from the Features side), and any choices in them
  const gained = () => {
    const lv = lvNow(), sub = subFor();
    const fs = V.featuresFor({ class: c.cls, base_level: lv, subclass: lv >= subLevel() ? sub : '' }, ed).filter(f => f.kind === 'class');
    const seen = new Set();
    // (the feature where the subclass is picked: the subclass, once picked — "Primal Path: Path of the Berserker")
    return fs.filter(f => (f.level || 0) === lv && !/^(ability score improvements?|epic boon)$/i.test(f.name))
      .flatMap(f => V.isSubclassChoice(f, all) ? (c.sub ? [V.subclassCard(f, c.sub, all)] : []) : [f])
      .filter(f => { const k = shortName(f).toLowerCase(); return !seen.has(k) && seen.add(k); });
  };
  // the sheet's feature names (to tell what they have already)
  const onSheet = new Set(Object.entries(attrs).filter(([k, v]) => /^repeating_traits_[^_]+_name$/i.test(k) && v).map(([, v]) => norm(v)));
  // what to pick: everything the new features ask for (a fighting style, Expertise, a language…), and more of an older
  // feature's (two more maneuvers at 7th, two more Expertise at 10th): { f, picks, more }
  const choosy = () => {
    const lv = lvNow(), out = [];
    for (const f of gained()) { const ps = V.featurePicks(f, lv, ed); if (ps.length) out.push({ f, picks: ps }); }
    if (!isNew()) {
      const older = V.featuresFor({ class: c.cls, base_level: lv - 1, subclass: subFor() }, ed).filter(f => f.kind === 'class' && (f.level || 0) < lv);
      for (const f of older) {
        const was = V.featurePicks(f, lv - 1, ed), now = V.featurePicks(f, lv, ed), more = [];
        for (const p of now) {
          const q = was.find(x => x.key === p.key), extra = p.count - (q ? q.count : 0);
          if (extra <= 0) continue;
          const left = p.type === 'option' ? p.options.filter(o => !onSheet.has(norm(`${shortName(f)}: ${o.name}`)) && !onSheet.has(norm(o.name))) : p.options;
          more.push(Object.assign({}, p, { key: p.key + '+' + lv, count: Math.min(extra, left.length), options: left, label: (p.label ? p.label + ': ' : '') + `${extra} more` }));
        }
        if (more.length) out.push({ f, picks: more, more: true });
      }
    }
    return out;
  };
  const pickGet = k => c.choices[k], pickSet = (k, v) => { c.choices[k] = v; };
  const sheetSkills = () => { try { const m = Sheet5e.toModel(ch.sheet, attrs).skills || {}; return Object.keys(m).filter(k => m[k] === 'p' || m[k] === 'e'); } catch (e) { return []; } };
  const ctx = { proficient: () => [...new Set(sheetSkills().concat(V.picksResult(choosy(), pickGet).skills))], get cls() { return c.cls; } };
  // what the picks add up to: the new features' cards (an older feature's: just its new options), skills, languages…
  const picked = () => {
    const L = choosy(), R = V.picksResult(L.filter(x => !x.more), pickGet);
    for (const x of L.filter(y => y.more)) { const r = V.picksResult([x], pickGet); R.cards.push(...r.cards.slice(1)); for (const k of ['skills', 'expertise', 'languages', 'tools', 'spells', 'feats']) R[k].push(...r[k]); }
    return R;
  };
  const castAb = () => V.CASTING_ABILITY && V.CASTING_ABILITY[c.cls];
  const plans = () => {
    if (!castAb() || !V.spellPlanFor) return null;
    const m = mod(scores()[castAb()]);
    const now = V.spellPlanFor(c.cls, lvNow(), m), was = isNew() ? null : V.spellPlanFor(c.cls, lvNow() - 1, m);
    return now && (now.cantrips || now.total) ? { now, was } : null;
  };
  const known = () => { try { return Sheet5e.toModel(ch.sheet, attrs).spells || []; } catch (e) { return []; } };
  const die = () => Sheet5e.HIT_DIE[norm(c.cls)] || 8;

  const STEPS = () => ['Class', 'Features', asiHere() ? 'Improvement' : null, plans() ? 'Spells' : null, 'Hit points', 'Level up'].filter(Boolean);
  let step = 0;
  const body = h('div', { class: 'db cc-body lu-body' }), nav = h('div', { class: 'cc-steps' }), why = h('span', { class: 'muted small cc-why' });
  const back = h('button', { class: 'btn', onclick: () => go(step - 1) }, 'Back'), next = h('button', { class: 'btn primary', onclick: () => go(step + 1) }, 'Next');
  modal().replaceChildren(h('div', { class: 'dialog cc lu' }, h('div', { class: 'dh' }, h('h2', null, `Level up: ${ch.name}`), h('button', { onclick: close }, '×')),
    nav, body, h('div', { class: 'df' }, back, why, h('div', { class: 'grow' }), next)));
  modal().hidden = false;

  const blocker = name => {
    if (name === 'Class' && lvNow() > 20) return `${ch.name} is a level 20 ${c.cls} already`;
    if (name === 'Features') {
      if (c.mode === 'tree') return '';
      if (lvNow() === subLevel() && !subNow() && subsOf(c.cls).length && !c.sub) return 'Choose a subclass';
      for (const { f, picks } of choosy()) for (const p of picks) { const k = (pickGet(V.pickKey(f, p)) || []).filter(n => p.options.some(o => o.name === n)).length; if (k < p.count) return `${shortName(f)}${p.label ? ' (' + p.label + ')' : ''}: pick ${p.count - k} more`; }
    }
    if (name === 'Improvement') { const a = c.asi; if (!a || (a.type === 'feat' ? !a.feat : !a.a || (a.two && (!a.b || a.b === a.a)))) return 'Choose the improvement'; }
    return '';
  };
  function go(s) {
    const list = STEPS();
    if (s > step) for (let i = step; i < s && i < list.length; i++) { const b = blocker(list[i]); if (b) { step = i; draw(); why.textContent = b; return; } }
    if (s >= list.length) return make();
    step = Math.max(0, s); draw();
  }
  function draw() {
    const list = STEPS(); step = Math.min(step, list.length - 1);
    nav.replaceChildren(...list.map((n, i) => h('button', { class: 'cc-step' + (i === step ? ' on' : '') + (i < step ? ' done' : ''), onclick: () => go(i) }, `${i + 1}. ${n}`)));
    back.disabled = step === 0;
    next.textContent = list[step] === 'Level up' ? `Level up to ${c.cls} ${lvNow()}` : 'Next';
    why.textContent = '';
    body.replaceChildren(...({ Class: klass, Features: features, Improvement: improvement, Spells: spells, 'Hit points': hitPoints, 'Level up': done })[list[step]]());
  }

  // ── 1. the class ──
  function klass() {
    const mine = haveList.map(([k, l]) => h('button', { class: 'cc-pick' + (norm(c.cls) === k ? ' on' : ''), onclick: () => pick(cap(k)) },
      h('b', null, cap(k)), h('span', { class: 'muted small' }, `  ${l} → ${l + 1}`)));
    const others = classes.filter(k => !have[norm(k)]);
    const sel = h('select', { onchange: e => { if (e.target.value) pick(e.target.value); } }, h('option', { value: '' }, 'A new class (multiclassing)…'),
      ...others.map(k => h('option', { value: k, selected: k === c.cls && isNew() || null }, k)));
    const req = MULTI[norm(c.cls)];
    const meets = rq => rq.every(any => any.some(k => score(k) >= 13));
    const reqText = rq => rq.map(any => any.map(k => `${AB_NAME[k]} 13`).join(' or ')).join(' and ');
    const fromReq = haveList.length && isNew() ? haveList.map(([k]) => MULTI[k]).filter(Boolean) : [];
    return [h('p', { class: 'muted small' }, haveList.length ? `${ch.name} is ${haveList.map(([k, l]) => `${cap(k)} ${l}`).join(' / ')}. Which class goes up?` : 'Which class do they take?'),
      h('div', { class: 'cc-list lu-classes' }, ...mine), h('div', { style: 'margin-top:10px' }, sel),
      isNew() && haveList.length && req ? h('p', { class: 'small ' + (meets(req) && fromReq.every(meets) ? 'muted' : 'lu-warn') },
        `Multiclassing into ${c.cls} asks for ${reqText(req)}${fromReq.length ? `, and leaving their class ${fromReq.map(reqText).join('; ')}` : ''}.`,
        meets(req) && fromReq.every(meets) ? ' They have it.' : ' They don’t have it yet (the GM may allow it).') : null,
      h('p', { class: 'lu-big' }, `${c.cls} ${lvNow()}`, h('span', { class: 'muted small' }, `  · hit die d${die()}${lvNow() >= subLevel() && subsOf(c.cls).length ? ' · ' + (subFor() || 'a subclass at ' + subLevel()) : ''}`))];
    function pick(k) { c.cls = k; c.sub = ''; c.choices = {}; c.asi = null; c.spells = null; c.mode = null; c.tree = { add: [], known: [] }; draw(); }
  }
  // ── 2. what the level brings ──
  function features() {
    const t = treeOf();
    if (c.mode == null) c.mode = t ? 'tree' : 'list';
    const seg = t ? h('div', { class: 'seg lu-mode' }, h('button', { class: c.mode === 'tree' ? 'on' : null, onclick: () => { c.mode = 'tree'; draw(); } }, 'Skill tree'),
      h('button', { class: c.mode === 'list' ? 'on' : null, onclick: () => { c.mode = 'list'; c.tree = { add: [], known: [] }; draw(); } }, 'List')) : null;
    if (c.mode === 'tree' && t) {
      const el = V.treePicker({ t, ch, attrs, lv: lvNow(), onchange: k => { c.tree = Object.assign({ id: t.id }, k); } });
      return [h('div', { class: 'row', style: 'gap:10px;align-items:center;margin-bottom:6px' }, seg,
        h('span', { class: 'muted small' }, `${t.name}: level ${lvNow()}’s nodes are picked for you; click one to read it, again to take it or leave it. A subclass and options are yours to choose.`)), el];
    }
    const fs = gained(), lv = lvNow(), subs = subsOf(c.cls);
    const subPick = lv === subLevel() && !subNow() && subs.length
      ? h('div', { class: 'lu-sub' }, h('label', null, 'Subclass'), h('select', { onchange: e => { c.sub = e.target.value; c.choices = {}; draw(); } }, h('option', { value: '' }, '(choose one)'),
          ...subs.map(([n]) => h('option', { value: n, selected: n === c.sub || null }, n))))
      : null;
    const list = h('div', { class: 'cc-preview lu-feats' },
      fs.length ? fs.map(f => h('details', { class: 'cc-feat' }, h('summary', null, h('b', null, shortName(f)), h('span', { class: 'muted small' }, ` level ${f.level}${f.sub ? ' · ' + f.sub : ''}${onSheet.has(norm(shortName(f))) ? ' · on the sheet already' : ''}`)), md(f.text)))
        : h('p', { class: 'muted' }, `Nothing new at ${c.cls} ${lv}${lv === subLevel() && !subFor() ? ' until a subclass is chosen' : ''}.`));
    const cb = choicesBox();
    return [seg ? h('div', { style: 'margin-bottom:8px' }, seg) : null, subPick, list, cb];
  }
  function choicesBox() {
    const L = choosy(); if (!L.length) return null;
    return h('div', { class: 'cc-choices' }, h('h3', null, 'Choices'), V.picksBox({ items: L, get: pickGet, set: pickSet, ctx }));
  }
  // ── 3. an Ability Score Improvement ──
  function improvement() {
    const out = h('div');
    const redraw = () => {
      const a = c.asi || (c.asi = { type: 'asi', a: '', b: '' });
      const mode = a.type === 'feat' ? 'feat' : a.two || a.b ? 'two' : 'one';
      const set = o => { c.asi = Object.assign({}, a, o); redraw(); };
      const abSel = (val, f, blank) => h('select', { onchange: e => f(e.target.value) }, blank ? h('option', { value: '' }, blank) : null,
        ...AB.map(k => h('option', { value: k, selected: k === val || null, disabled: score(k) >= 20 || null }, `${AB_NAME[k]} (${score(k)})`)));
      const kind = h('div', { class: 'seg' }, ...[['one', '+2 to one score'], ['two', '+1 to two'], ['feat', lvNow() === 19 ? 'A feat (Epic Boon)' : 'A feat']].map(([k, l]) =>
        h('button', { class: mode === k ? 'on' : null, onclick: () => set(k === 'feat' ? { type: 'feat', feat: a.feat || '', plus: a.plus || '' } : { type: 'asi', a: a.a || '', b: k === 'two' ? (a.b || '') : '', two: k === 'two' }) }, l)));
      let what;
      if (mode === 'feat') {
        const f = feats.find(x => x.id === a.feat);
        what = [h('select', { style: 'max-width:280px', onchange: e => set({ feat: e.target.value }) }, h('option', { value: '' }, '(pick a feat)'),
            ...(generalFeats.length ? generalFeats : feats).map(x => h('option', { value: x.id, selected: x.id === a.feat || null }, x.name + (x.prereq ? ' *' : '')))),
          abSel(a.plus, k => set({ plus: k }), 'and no +1 (most 2024 feats give one)'),
          f ? h('div', { class: 'cc-feat' }, h('b', null, f.name), f.prereq ? h('span', { class: 'muted small' }, ' · needs ' + f.prereq) : null, md(f.text)) : null];
      } else what = [abSel(a.a, k => set({ a: k }), '(a score)'), mode === 'two' ? abSel(a.b, k => set({ b: k }), '(another)') : null];
      const v = scores();
      out.replaceChildren(h('p', { class: 'muted small' }, `${c.cls} ${lvNow()} brings an Ability Score Improvement: +2 to one score, +1 to two, or a feat instead. None can go past 20.`),
        kind, h('div', { class: 'row lu-asi', style: 'gap:8px;flex-wrap:wrap;margin-top:8px' }, ...what),
        h('p', null, 'Scores: ', h('b', null, AB.map(k => `${k.toUpperCase()} ${v[k]}${v[k] !== score(k) ? ` (${sg(v[k] - score(k))})` : ''}`).join(' · '))));
    };
    redraw();
    return [out];
  }
  // ── 4. spells ──
  function spells() {
    const p = plans(); if (!p) return [h('p', { class: 'muted' }, 'No spells at this level.')];
    const box = h('div', null, h('p', { class: 'muted small' }, 'Loading the spells…'));
    V.loadSpells().then(() => {
      const have_ = known(), pool = V.allSpells ? V.allSpells(ed) : [];
      const asCards = have_.map(x => pool.find(y => norm(y.name) === norm(x.name)) || { name: x.name, level: x.level });
      if (!c.spells) c.spells = asCards.slice();
      const newOnes = () => (c.spells || []).filter(x => !have_.some(y => norm(y.name) === norm(x.name)));
      const line = h('p', { class: 'small' });
      const say = () => { const n = newOnes(); line.replaceChildren(n.length ? h('span', null, 'New: ', h('b', null, n.map(x => x.name).join(', '))) : h('span', { class: 'muted' }, 'No new spells picked yet.')); };
      const w = p.was || { cantrips: 0, total: 0 };
      box.replaceChildren(
        h('p', { class: 'muted small' }, `${c.cls} ${lvNow()}: ${p.now.cantrips ? `${p.now.cantrips} cantrips${p.now.cantrips > w.cantrips ? ` (${p.now.cantrips - w.cantrips} new)` : ''}, ` : ''}${p.now.total} spells ${p.now.prepares ? 'prepared' : 'known'}${p.now.total > w.total ? ` (${p.now.total - w.total} more)` : ''}, up to level ${p.now.top}${p.now.book ? `; a wizard adds two spells to their spellbook each level` : ''}. Ticked: the ones on the sheet, and new ones you pick (to drop one, delete it on the sheet).`),
        V.spellPicker({ cls: c.cls, plan: p.now, ed, picked: c.spells, onchange: list => { c.spells = list; say(); } }), line);
      say();
    }).catch(e => box.replaceChildren(h('p', { class: 'muted' }, 'Couldn’t load the spells: ' + e.message)));
    return [box];
  }
  // ── 5. hit points ──
  function hitPoints() {
    const cm = mod(scores().con), avg = Math.floor(die() / 2) + 1;
    const out = h('div');
    const redraw = () => out.replaceChildren(
      h('p', { class: 'muted small' }, `A ${c.cls}’s hit die is a d${die()}: each level, the average (${avg}) or a roll, plus their Constitution modifier (${sg(cm)}), at least 1.`),
      h('div', { class: 'seg' }, h('button', { class: c.hp === 'avg' ? 'on' : null, onclick: () => { c.hp = 'avg'; redraw(); } }, `The average: ${Math.max(1, avg + cm) + c.hpExtra}`),
        h('button', { class: c.hp === 'roll' ? 'on' : null, onclick: () => { c.hp = 'roll'; redraw(); } }, `Roll 1d${die()}${cm ? ' ' + sg(cm) : ''}${c.hpExtra ? ' +' + c.hpExtra : ''}`)),
      c.hp === 'roll' ? h('p', { class: 'muted small' }, 'The server rolls it when you level up, and it goes in the chat.') : null,
      h('label', { class: 'row', style: 'gap:8px;align-items:center;margin-top:10px' }, 'And more each level ',
        h('input', { type: 'number', min: 0, max: 20, value: c.hpExtra, style: 'width:60px', onchange: e => { c.hpExtra = Math.max(0, Math.min(20, +e.target.value || 0)); redraw(); } }),
        h('span', { class: 'muted small' }, '(the Tough feat: 2; a hill dwarf: 1)')),
      h('p', null, 'Hit points: ', h('b', null, `${+attrs.hp_max || 0} → ${c.hp === 'avg' ? (+attrs.hp_max || 0) + Math.max(1, avg + cm) + c.hpExtra : `${+attrs.hp_max || 0} + the roll`}`)));
    redraw();
    return [out];
  }
  // ── 6. all of it ──
  function done() {
    const feats_ = c.mode === 'tree' ? [] : withChoices(), a = c.asi, v = scores(), t = treeOf(), sp = newSpells();
    const nodeNames = c.mode === 'tree' && t ? (c.tree.add || []).map(k => { const [nid, ...rest] = k.split(':'); const n = t.nodes.find(x => x.id === nid); return n ? (rest.length ? `${n.name}: ${rest.join(':')}` : n.name) : null; }).filter(Boolean) : [];
    return [h('div', { class: 'cc-sum' },
      h('h3', null, `${ch.name}: ${c.cls} ${lvNow()}`),
      isNew() && haveList.length ? h('p', null, `A new class: ${haveList.map(([k, l]) => `${cap(k)} ${l}`).join(' / ')} / ${c.cls} 1`) : null,
      c.sub ? h('p', null, 'Subclass: ' + c.sub) : null,
      h('p', null, `Hit points: ${c.hp === 'avg' ? `+${Math.max(1, Math.floor(die() / 2) + 1 + mod(v.con)) + c.hpExtra}` : `+1d${die()}${mod(v.con) ? ' ' + sg(mod(v.con)) : ''}${c.hpExtra ? ' +' + c.hpExtra : ''} (rolled on Level up)`}`),
      a ? h('p', null, 'Improvement: ' + (a.type === 'feat' ? ((feats.find(x => x.id === a.feat) || {}).name || '?') + (a.plus ? ` (+1 ${AB_NAME[a.plus]})` : '') : a.b && a.b !== a.a ? `+1 ${AB_NAME[a.a]}, +1 ${AB_NAME[a.b]}` : `+2 ${AB_NAME[a.a]}`)) : null,
      feats_.length ? h('p', null, 'New: ' + feats_.map(x => shortName(x)).join(', ')) : null,
      ...(c.mode === 'tree' ? [] : (R => [R.skills.length ? h('p', null, 'Proficient in: ' + R.skills.map(k => cap(k.replace(/_/g, ' '))).join(', ')) : null,
        R.expertise.length ? h('p', null, 'Expertise: ' + R.expertise.map(k => cap(k.replace(/_/g, ' '))).join(', ')) : null,
        R.languages.length ? h('p', null, 'Languages: ' + R.languages.join(', ')) : null,
        R.spells.length ? h('p', null, 'From their features: ' + R.spells.map(x => x.name).join(', ')) : null])(picked())),
      nodeNames.length ? h('p', null, `From ${t.name}: ` + nodeNames.join(', ')) : null,
      sp.length ? h('p', null, 'Spells: ' + sp.map(x => x.name).join(', ')) : null,
      h('p', { class: 'muted small' }, 'It all goes on the sheet at once, and in the chat. Ctrl+Z takes it back.'))];
  }
  const newSpells = () => { const have_ = known(); return (c.spells || []).filter(x => !have_.some(y => norm(y.name) === norm(x.name))); };
  const withChoices = () => c.mode === 'tree' ? [] : picked().cards.concat(picked().feats.map(f => Object.assign({}, f, { kind: 'feat' })));
  async function make() {
    const list = STEPS();
    for (let i = 0; i < list.length - 1; i++) { const b = blocker(list[i]); if (b) { step = i; draw(); why.textContent = b; return; } }
    next.disabled = true;
    const a = c.asi, featCard = a && a.type === 'feat' ? feats.find(x => x.id === a.feat) : null;
    const t = treeOf();
    try {
      await V.op({ t: 'char.levelup', char: ch.id, cls: c.cls, sub: c.mode === 'tree' ? '' : c.sub, hp: c.hp, hpExtra: c.hpExtra,
        asi: a ? Object.assign({}, a, featCard ? { featCard: { name: featCard.name, text: featCard.text } } : {}) : null,
        features: c.mode === 'tree' ? [] : withChoices().map(x => ({ name: x.name.replace(/^Spellcasting: \w+$/, 'Spellcasting'), text: x.text, kind: x.kind === 'feat' ? 'feat' : 'class' })),
        spells: newSpells().concat(c.mode === 'tree' ? [] : picked().spells.filter(x => !known().some(y => norm(y.name) === norm(x.name)) && !(c.spells || []).some(y => norm(y.name) === norm(x.name)))),
        ...(c.mode === 'tree' ? {} : (R => ({ skills: R.skills, expertise: R.expertise, languages: R.languages, tools: R.tools }))(picked())), tree: c.mode === 'tree' && t ? { id: t.id, add: c.tree.add || [], known: c.tree.known || [] } : null });
      close();
      V.toast(`${ch.name} is ${c.cls} ${lvNow()}`);
    } catch (e) { V.toast(e.message, true); next.disabled = false; }
  }
  draw();
};

// ───────── other games: a level, its hit points, and the skill tree ─────────
function otherGame(ch, attrs) {
  const reg = ((state.camp.sheets || {})[ch.sheet]) || {}, key = reg.level || 'level';
  const lv = (parseInt(attrs[key], 10) || (ch.levels && ch.levels.total) || 1) + 1;
  const t = (V.treesFor ? V.treesFor(ch) : [])[0] || null;
  let hp = 0, picks = { add: [], known: [] };
  const go = h('button', { class: 'btn primary', onclick: async () => {
    go.disabled = true;
    try { await V.op({ t: 'char.levelup', char: ch.id, hpGain: hp, tree: t ? Object.assign({ id: t.id }, picks) : null }); close(); V.toast(`${ch.name} is level ${lv}`); }
    catch (e) { V.toast(e.message, true); go.disabled = false; }
  } }, `Level up to ${lv}`);
  const body = h('div', { class: 'db lu-body' },
    h('p', { class: 'lu-big' }, `${ch.name}: level ${lv - 1} → ${lv}`),
    h('label', { class: 'row', style: 'gap:8px;align-items:center' }, 'Hit points gained ', h('input', { type: 'number', min: 0, max: 999, value: 0, style: 'width:70px', oninput: e => { hp = Math.max(0, +e.target.value || 0); } })),
    t ? h('p', { class: 'muted small', style: 'margin-top:10px' }, `${t.name}: level ${lv}’s nodes are picked for you; click one to read it, again to take it or leave it.`) : h('p', { class: 'muted small' }, 'No skill tree for them yet: the GM can make one (Skill trees, on the Features side).'),
    t ? V.treePicker({ t, ch, attrs, lv, onchange: k => { picks = k; } }) : null);
  modal().replaceChildren(h('div', { class: 'dialog cc lu' }, h('div', { class: 'dh' }, h('h2', null, `Level up: ${ch.name}`), h('button', { onclick: close }, '×')), body,
    h('div', { class: 'df' }, h('div', { class: 'grow' }), go)));
  modal().hidden = false;
}
})();
