/* The character creator: a new D&D 5e character, step by step, by this table's rules.
 *   - ability scores rolled by the server and shown in the chat: 3d6+2 per score (a set averaging under 12 is
 *     rolled again), or 4d6 dropping the lowest
 *   - the most hit points at 1st level (the hit die plus Constitution); after that the average
 *   - a free feat at level 0 (an origin feat, if the GM has brought in a book with them)
 *   - any starting level: each Ability Score Improvement on the way (4, 8, 12, 16, 19; Fighters and Rogues get more) is
 *     +2 to one score, +1 to two, or a feat, chosen on the Choices step
 *   - what each feature and trait asks them to pick (a fighting style, Expertise, languages, a Half-Elf’s two +1s…: picks.js),
 *     on the Species and Choices steps, goes onto the sheet as what it is (a skill, Expertise, a language, a spell, a score)
 * Species, classes, subclasses and feats come from the Features side (the SRD and whatever books the GM has brought
 * in); the class and racial features the character has at their level go straight onto the new sheet.
 * V.openCreator() */
'use strict';
(function () {
const { $, h, state } = V;

const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const AB_NAME = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const DIE = { Barbarian: 12, Fighter: 10, Paladin: 10, Ranger: 10, Sorcerer: 6, Wizard: 6 };
const SAVES = { Artificer: ['con', 'int'], Barbarian: ['str', 'con'], Bard: ['dex', 'cha'], Cleric: ['wis', 'cha'], Druid: ['int', 'wis'], Fighter: ['str', 'con'],
  Monk: ['str', 'dex'], Paladin: ['wis', 'cha'], Ranger: ['str', 'dex'], Rogue: ['dex', 'int'], Sorcerer: ['con', 'cha'], Warlock: ['wis', 'cha'], Wizard: ['int', 'wis'] };
// the order the scores usually go in, best first
const PRIORITY = { Artificer: 'int con dex wis cha str', Barbarian: 'str con dex wis cha int', Bard: 'cha dex con wis int str', Cleric: 'wis con str dex cha int',
  Druid: 'wis con dex int cha str', Fighter: 'str con dex wis cha int', Monk: 'dex wis con str int cha', Paladin: 'str cha con wis dex int',
  Ranger: 'dex wis con str int cha', Rogue: 'dex con int wis cha str', Sorcerer: 'cha con dex wis int str', Warlock: 'cha con dex wis int str', Wizard: 'int con dex wis cha str' };
const SKILL_NAME = { acrobatics: 'Acrobatics', animal_handling: 'Animal Handling', arcana: 'Arcana', athletics: 'Athletics', deception: 'Deception', history: 'History',
  insight: 'Insight', intimidation: 'Intimidation', investigation: 'Investigation', medicine: 'Medicine', nature: 'Nature', perception: 'Perception',
  performance: 'Performance', persuasion: 'Persuasion', religion: 'Religion', sleight_of_hand: 'Sleight of Hand', stealth: 'Stealth', survival: 'Survival' };
const ALL_SKILLS = Object.keys(SKILL_NAME);
// [how many, from which] (the 2024 Player's Handbook)
const CLASS_SKILLS_OLD = {
  Artificer: [2, 'arcana history investigation medicine nature perception sleight_of_hand'], Barbarian: [2, 'animal_handling athletics intimidation nature perception survival'],
  Bard: [3, ALL_SKILLS.join(' ')], Cleric: [2, 'history insight medicine persuasion religion'], Druid: [2, 'arcana animal_handling insight medicine nature perception religion survival'],
  Fighter: [2, 'acrobatics animal_handling athletics history insight intimidation persuasion perception survival'], Monk: [2, 'acrobatics athletics history insight religion stealth'],
  Paladin: [2, 'athletics insight intimidation medicine persuasion religion'], Ranger: [3, 'animal_handling athletics insight investigation nature perception stealth survival'],
  Rogue: [4, 'acrobatics athletics deception insight intimidation investigation perception persuasion sleight_of_hand stealth'],
  Sorcerer: [2, 'arcana deception insight intimidation persuasion religion'], Warlock: [2, 'arcana deception history intimidation investigation nature religion'],
  Wizard: [2, 'arcana history insight investigation medicine nature religion'] };
const CLASS_SKILLS = V.CLASS_SKILLS || CLASS_SKILLS_OLD;
const BACKGROUND_SKILLS = 2;
// the levels a class gets an Ability Score Improvement (2024: 19 is the Epic Boon, a feat)
const asiLevels = (cls, lv) => V.asiLevels(cls, lv);
const sheetName = f => f.name.replace(/^Spellcasting: \w+$/, 'Spellcasting');   // (the SRD's "Spellcasting: Bard")
const mod = v => Math.floor((v - 10) / 2);
const sg = n => (n >= 0 ? '+' : '') + n;
const md = t => { const d = h('div', { class: 'cc-text' }); d.innerHTML = V.itemTextHTML ? V.itemTextHTML(t || '') : String(t || ''); return d; };
const shortName = f => (f.name.includes(': ') ? f.name.slice(f.name.indexOf(': ') + 2) : f.name);

V.openCreator = async function () {
  const modal = $('#modal'), close = () => { modal.hidden = true; modal.replaceChildren(); };
  const sheets = Object.entries(state.camp.sheets || {}).filter(([k]) => /^dnd5e/.test(k));
  if (!sheets.length) return V.toast('The character creator makes D&D 5e characters, and this campaign has no 5e sheet', true);
  try { await Promise.all([V.loadFeatures(), V.loadSpells ? V.loadSpells().catch(() => null) : null]); } catch (e) { return V.toast('Couldn’t load the features: ' + e.message, true); }
  // the rules: the campaign's — 2014 or 2024 only, or both: then the player picks their class's rules on the first step,
  // and the species, backgrounds, feats and spells on offer are both editions' (each marked with its year)
  const mode = V.editionMode ? V.editionMode() : '2014', both = mode === 'both';
  let ed = V.edition ? V.edition() : '2014';
  let all, pool, races, classes, feats, bgs;
  const useEdition = () => {
    all = V.allFeatures(ed);
    pool = both ? V.allFeatures('both') : all;
    // a species is a name and the rules it's from ("Dwarf" 2014 and "Dwarf" 2024 are two)
    const rs = new Map();
    for (const f of pool) if (f.kind === 'race') for (const r of f.races || []) { const e = (V.editionOf && V.editionOf(f)) || ed, k = r + '|' + e; if (!rs.has(k)) rs.set(k, { name: r, ed: e }); }
    races = [...rs.values()].sort((a, b) => a.name.localeCompare(b.name) || a.ed.localeCompare(b.ed));
    classes = [...new Set(all.filter(f => f.kind === 'class' && f.cls).map(f => f.cls))].sort();
    feats = pool.filter(f => f.kind === 'feat' && !f.parent);
    bgs = pool.filter(f => f.kind === 'background').sort((a, b) => a.name.localeCompare(b.name));
  };
  const dupName = (list, x) => both && list.filter(y => y.name === x.name).length > 1;
  const raceLabel = r => r.name + (both && races.filter(x => x.name === r.name).length > 1 ? ` (${r.ed})` : '');
  const bgNow = () => bgs.find(b => b.id === c.bgId) || bgs.find(b => b.name === c.background && !c.bgId);
  useEdition();
  const subsOf = cls => {
    const m = new Map();
    for (const f of all) if (f.kind === 'class' && f.cls === cls && f.sub && !f.parent) m.set(f.sub, Math.min(m.get(f.sub) || 99, f.level || 3));
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  };
  // a background's feat ("Magic Initiate (Cleric)" is the Magic Initiate card)
  const bgFeat = bg => { const n = String(bg.feat || '').toLowerCase(); return feats.find(f => f.name.toLowerCase() === n) || feats.find(f => f.name.toLowerCase() === n.replace(/\s*\(.*\)\s*$/, '')); };
  const pickBg = id => {
    const bg = bgs.find(b => b.id === id); c.bgId = bg ? bg.id : ''; c.background = bg ? bg.name : ''; if (!bg) return;
    c.bgSkills = (bg.skills || []).filter(k => SKILL_NAME[k]).slice(0, BACKGROUND_SKILLS);
    c.classSkills = c.classSkills.filter(k => !c.bgSkills.includes(k));
    // the 2024 way: +2 to one of its three abilities and +1 to another
    c.bonusEdited = false; applyBonus();
  };
  const isOrigin = f => /^\*?origin feat/i.test(String(f.text || '').trim());

  const c = { name: '', sheet: (sheets.find(([, v]) => v.mode === state.camp.mode) || sheets[0])[0], level: 1, race: '', cls: classes.includes('Fighter') ? 'Fighter' : classes[0] || '',
    sub: '', method: '3d6', scores: null, assign: {}, bonus: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, classSkills: [], bgSkills: [], feat: '', background: '', allFeats: false,
    asi: {}, hpRolls: null, picks: {}, spells: null, bonusEdited: false };   // asi: level → { type: 'asi', a, b } (+2 to a, or +1 to a and b) | { type: 'feat', feat: id, plus: ability or '' }
  // hpRolls: the hit die rolled for each level after the first (null: the average); picks: what each feature asks to be
  // picked (V.featurePicks: options, skills, Expertise, languages…), by V.pickKey; spells: the spells chosen (null: none yet)
  const pickGet = k => c.picks[k], pickSet = (k, v) => { c.picks[k] = v; };
  const raceEd = () => c.raceEd || ed;
  const raceFeats = () => c.race ? V.featuresFor({ race: c.race }, raceEd()).filter(f => f.kind === 'race') : [];
  const picksOf = fs => fs.map(f => ({ f, picks: V.featurePicks(f, c.level, ed) })).filter(x => x.picks.length);
  const racePicks = () => picksOf(raceFeats());
  // the scores the species gives (2014: its Ability Score Increase, with any it lets you choose), or the background (2024)
  const autoBonus = () => {
    const bg = bgNow(), out = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    if (bg && bg.abilities && bg.abilities.length) { out[bg.abilities[0]] = 2; if (bg.abilities[1]) out[bg.abilities[1]] = 1; return out; }
    return V.raceBonus(c.race, raceEd(), V.picksResult(racePicks(), pickGet).abilities);
  };
  function applyBonus() { if (!c.bonusEdited) c.bonus = autoBonus(); }
  // the skills they're proficient in: the class's and background's, and any their species and features give
  const pickedSkills = () => V.picksResult(racePicks().concat(classPicks()), pickGet).skills;
  const proficient = () => [...new Set(c.classSkills.concat(c.bgSkills, pickedSkills()))];
  const ctx = { proficient, cls: '' };
  const STEPS = ['Who', 'Species', 'Class', 'Abilities', 'Skills', 'Feat', 'Choices', 'Spells', 'Done'];
  let step = 0, rolling = false;

  const base = k => (c.scores && c.assign[k] != null ? c.scores[c.assign[k]] : 10) + (+c.bonus[k] || 0);
  // what the improvements add, in level order, none taking a score past 20
  const raised = upTo => {
    const v = {}; for (const k of AB) v[k] = base(k);
    for (const l of asiLevels(c.cls, c.level)) if (upTo == null || l < upTo) V.asiAdd(v, c.asi[l]);
    return v;
  };
  const final = k => raised()[k];
  // each improvement not yet chosen: +2 to the class's best score that's under 20, else +1 to two
  const fillAsi = () => V.fillAsi(c.asi, asiLevels(c.cls, c.level), c.cls, l => raised(l));
  const die = () => DIE[c.cls] || 8;
  // hit points: the most at 1st level, then each level's hit die (the average, or as rolled), with Constitution each level
  const hp = () => {
    const cm = mod(final('con'));
    let t = Math.max(1, die() + cm);   // the most at 1st level
    for (let l = 2; l <= c.level; l++) t += Math.max(1, (c.hpRolls && c.hpRolls[l - 2] != null ? c.hpRolls[l - 2] : Math.floor(die() / 2) + 1) + cm);
    return t;
  };
  const rollHp = () => { c.hpRolls = Array.from({ length: Math.max(0, c.level - 1) }, () => 1 + Math.floor(Math.random() * die())); };
  const hpLine = () => h('p', { class: 'cc-hp' }, `Hit points at level ${c.level}: `, h('b', null, String(hp())),
    h('span', { class: 'muted small' }, c.level > 1 ? (c.hpRolls ? `  (rolled: ${c.hpRolls.join(', ')} on d${die()}, each with ${sg(mod(final('con')))} Constitution) ` : `  (d${die()}: the most at 1st, the average after, with ${sg(mod(final('con')))} Constitution each level) `) : `  (d${die()} ${sg(mod(final('con')))})`),
    c.level > 1 ? h('button', { class: 'btn sm', onclick: () => { rollHp(); draw(); }, title: 'Roll the hit die for each level after the first (with Constitution, at least 1 a level)' }, c.hpRolls ? '🎲 Roll again' : '🎲 Roll them') : null,
    c.level > 1 && c.hpRolls ? h('button', { class: 'btn sm', onclick: () => { c.hpRolls = null; draw(); } }, 'Average') : null);
  const subLevel = () => { const s = subsOf(c.cls).find(([n]) => n === c.sub); return s ? s[1] : 3; };
  // their features: the class's (with its subclass's once picked: "Primal Path: Path of the Berserker") and the species'
  const gained = () => {
    const sub = c.sub && c.level >= subLevel() ? c.sub : '';
    const fs = V.featuresFor({ class: c.cls, base_level: c.level, subclass: sub }, ed).filter(f => f.kind !== 'race').concat(raceFeats());
    const seen = new Map();
    for (let f of fs) {
      if (/^(ability score improvements?|epic boon)$/i.test(f.name)) continue;
      if (V.isSubclassChoice(f, all)) { if (!sub) continue; f = V.subclassCard(f, sub, all); }
      // Indomitable at 9, 13 and 17: the latest; two that each ask for picks (Expertise at 1st and 6th) both
      const k = f.kind + '|' + shortName(f).toLowerCase() + (V.featurePicks(f, c.level, ed).length ? '|' + (f.level || 0) : '');
      if (!seen.has(k) || (f.level || 0) > (seen.get(k).level || 0)) seen.set(k, f);
    }
    return [...seen.values()];
  };
  function classPicks() { return picksOf(gained().filter(f => f.kind !== 'race').sort((a, b) => (a.level || 0) - (b.level || 0) || (a.sub ? 1 : 0) - (b.sub ? 1 : 0))); }
  const result = () => V.picksResult(gained().map(f => ({ f, picks: V.featurePicks(f, c.level, ed) })), pickGet);
  const unpicked = items => { for (const { f, picks } of items) for (const p of picks) { const n = (pickGet(V.pickKey(f, p)) || []).filter(x => p.options.some(o => o.name === x)).length; if (n < p.count) return `${shortName(f)}${p.label ? ' (' + p.label + ')' : ''}: pick ${p.count - n} more`; } return ''; };
  const autoAssign = () => {
    if (!c.scores) return;
    const order = (PRIORITY[c.cls] || 'str dex con int wis cha').split(' ');
    const idx = c.scores.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    c.assign = {}; order.forEach((k, i) => { c.assign[k] = idx[i]; });
  };

  const body = h('div', { class: 'db cc-body' });
  const nav = h('div', { class: 'cc-steps' });
  const back = h('button', { class: 'btn', onclick: () => go(step - 1) }, 'Back');
  const next = h('button', { class: 'btn primary', onclick: () => go(step + 1) }, 'Next');
  const why = h('span', { class: 'muted small cc-why' });
  modal.replaceChildren(h('div', { class: 'dialog cc' },
    h('div', { class: 'dh' }, h('h2', null, 'New character'), h('button', { onclick: close }, '×')),
    nav, body,
    h('div', { class: 'df' }, back, why, h('div', { class: 'grow' }), next)));
  modal.hidden = false;

  // what stops the next step
  const blocker = s => {
    if (s === 0 && !c.name.trim()) return 'Give them a name';
    if (s === 1 && !c.race) return 'Pick a species';
    if (s === 1) { const u = unpicked(racePicks()); if (u) return u; }
    if (s === 2 && !c.cls) return 'Pick a class';
    if (s === 3 && !c.scores) return 'Roll the ability scores';
    if (s === 4) { const need = (CLASS_SKILLS[c.cls] || [2])[0]; if (c.classSkills.length < need) return `Pick ${need - c.classSkills.length} more class skill${need - c.classSkills.length === 1 ? '' : 's'}`; }
    if (s === 5 && !c.feat && feats.length) return 'Pick a feat';
    if (s === 6) for (const l of asiLevels(c.cls, c.level)) if (!V.asiDone(c.asi[l])) return `Choose the level ${l} improvement`;
    if (s === 6) { const u = unpicked(classPicks()); if (u) return u; }
    return '';
  };
  function go(s) {
    if (s > step) for (let i = step; i < s; i++) { const b = blocker(i); if (b) { step = i; draw(); why.textContent = b; return; } }
    if (s >= STEPS.length) return make();
    step = Math.max(0, s); draw();
  }
  function draw() {
    nav.replaceChildren(...STEPS.map((n, i) => h('button', { class: 'cc-step' + (i === step ? ' on' : '') + (i < step ? ' done' : ''), onclick: () => go(i) }, `${i + 1}. ${n}`)));
    back.disabled = step === 0;
    next.textContent = step === STEPS.length - 1 ? 'Make the character' : 'Next';
    why.textContent = '';
    ctx.cls = c.cls; applyBonus();
    if (step === 6) fillAsi();
    body.replaceChildren(...[who, species, klass, abilities, skills, feat, levelups, spells, done][step]());
  }

  // ── 1. who ──
  function who() {
    const nm = h('input', { value: c.name, placeholder: 'Their name', style: 'width:100%', oninput: e => { c.name = e.target.value; } });
    setTimeout(() => nm.focus(), 0);
    const lv = h('select', { class: 'cc-level', onchange: e => { c.level = +e.target.value; c.spells = null; c.hpRolls = null; fillAsi(); draw(); } }, ...Array.from({ length: 20 }, (_, i) => h('option', { value: i + 1, selected: c.level === i + 1 || null }, `Level ${i + 1}`)));
    const edSeg = both ? h('div', { class: 'seg cc-ed', title: 'Their class’s rules. 2014: the SRD 5.1 and its books (PHB 2014, Xanathar’s, Tasha’s…). 2024: the 2024 Player’s Handbook and the books since. The species, background, feats and spells can be either edition’s.' },
      ...['2014', '2024'].map(k => h('button', { class: ed === k ? 'on' : null, onclick: () => {
        if (ed === k) return; ed = k; useEdition();
        // what this edition hasn't got goes
        if (!races.some(r => r.name === c.race && r.ed === raceEd())) { c.race = ''; c.raceEd = ''; }
        if (!classes.includes(c.cls)) { c.cls = classes.includes('Fighter') ? 'Fighter' : classes[0] || ''; c.sub = ''; }
        if (c.sub && !subsOf(c.cls).some(([n]) => n === c.sub)) c.sub = '';
        if (c.feat && !feats.some(f => f.id === c.feat)) c.feat = '';
        if (c.background && !bgNow()) { c.background = ''; c.bgId = ''; }
        c.bonusEdited = false;
        for (const l of Object.keys(c.asi)) if (c.asi[l].type === 'feat' && !feats.some(f => f.id === c.asi[l].feat)) delete c.asi[l];
        draw(); } }, k + ' rules'))) : null;
    return [h('label', null, both ? 'Their class’s rules' : 'Rules'), edSeg || h('p', { class: 'muted small', style: 'margin:2px 0 0' }, `The ${ed} rules (the campaign’s).`),
      h('div', { class: 'row', style: 'gap:12px;align-items:end;margin-top:12px' }, h('div', { style: 'flex:1' }, h('label', null, 'Name'), nm), h('div', null, h('label', null, 'Starting level'), lv)),
      c.level > 1 ? h('p', { class: 'muted small' }, `Starting at level ${c.level}: their class features up to ${c.level} go on the sheet, and you choose each Ability Score Improvement (or feat), and what their features ask for, on the Choices step.`) : null,
      h('label', null, 'Background'), bgs.length
        ? h('select', { style: 'width:100%', onchange: e => { pickBg(e.target.value); draw(); } }, h('option', { value: '' }, '(none)'),
          ...bgs.map(b => h('option', { value: b.id, selected: b === bgNow() || null }, `${b.name}${dupName(bgs, b) ? ` (${V.editionOf(b)})` : ''}${b.feat ? ' · ' + b.feat : ''}${b.skills ? ' · ' + b.skills.map(k => SKILL_NAME[k] || k).join(', ') : ''}`)))
        : h('input', { value: c.background, placeholder: 'Soldier, Sage, Acolyte…', style: 'width:100%', oninput: e => { c.background = e.target.value; } }),
      bgNow() ? h('p', { class: 'muted small' }, 'The background gives its two skills, its own feat (on top of your free level 0 feat) and +2/+1 to its ability scores; change the skills and bonuses on the later steps.') : null,
      sheets.length > 1 ? h('div', { class: 'row', style: 'gap:12px;margin-top:10px' },
        h('label', null, 'Sheet ', h('select', { onchange: e => { c.sheet = e.target.value; } }, ...sheets.map(([k, v]) => h('option', { value: k, selected: k === c.sheet || null }, v.name))))) : null,
      h('p', { class: 'muted small' }, 'Hit points: the most at 1st level (the whole hit die plus Constitution), then the average for each level after, or rolled (on the Abilities step).')];
  }
  // ── 2. species ──
  function species() {
    const traits = h('div', { class: 'cc-preview' });
    const show = () => {
      // a subrace's traits and its race's ("Hill Dwarf": the dwarf's and the hill dwarf's), as the sheet will have them;
      // what they choose (a Half-Elf's two +1s and two skills, a High Elf's cantrip) at the top
      const fs = raceFeats(), items = racePicks(), b = autoBonus();
      const plus = AB.filter(k => b[k]).map(k => `${sg(b[k])} ${AB_NAME[k]}`).join(', ');
      traits.replaceChildren(...(c.race ? [h('h3', null, raceLabel({ name: c.race, ed: raceEd() })),
        plus ? h('p', { class: 'cc-hp' }, 'Ability scores: ', h('b', null, plus)) : null,
        items.length ? h('div', { class: 'cc-choices' }, h('h3', null, 'Choose'), V.picksBox({ items, get: pickGet, set: pickSet, ctx, onchange: () => { applyBonus(); show(); } })) : null,
        ...fs.map(f => h('details', { class: 'cc-feat' }, h('summary', null, h('b', null, f.name)), md(f.text)))] : [h('p', { class: 'muted' }, 'Pick one to see their traits.')]));
    };
    const list = h('div', { class: 'cc-list' }, ...races.map(r => h('button', { class: 'cc-pick' + (r.name === c.race && r.ed === raceEd() ? ' on' : ''), onclick: e => {
      c.race = r.name; c.raceEd = r.ed; c.bonusEdited = false; applyBonus(); for (const b of list.children) b.classList.toggle('on', b === e.currentTarget); show();
    } }, raceLabel(r))));
    show();
    return [h('div', { class: 'cc-split' }, list, traits)];
  }
  // ── 3. class ──
  function klass() {
    const preview = h('div', { class: 'cc-preview' });
    const subSel = h('select', { style: 'width:100%' });
    const fill = () => {
      const subs = subsOf(c.cls);
      if (!subs.some(([n]) => n === c.sub)) c.sub = '';
      subSel.replaceChildren(h('option', { value: '' }, subs.length ? '(choose later)' : '(none brought in)'), ...subs.map(([n, lv]) => h('option', { value: n, selected: n === c.sub || null }, `${n} (level ${lv})`)));
      const fs = gained().filter(f => f.kind === 'class').sort((a, b) => (a.level || 0) - (b.level || 0));
      preview.replaceChildren(h('h3', null, `${c.cls} ${c.level}`), h('p', { class: 'muted small' }, `Hit die d${die()} · saving throws ${(SAVES[c.cls] || []).map(k => AB_NAME[k]).join(' and ')}`),
        ...fs.map(f => h('details', { class: 'cc-feat' }, h('summary', null, h('b', null, shortName(f)), h('span', { class: 'muted small' }, ` level ${f.level}${f.sub ? ' · ' + f.sub : ''}`)), md(f.text))));
    };
    subSel.onchange = e => { c.sub = e.target.value; fill(); };
    const list = h('div', { class: 'cc-list' }, ...classes.map(k => h('button', { class: 'cc-pick' + (k === c.cls ? ' on' : ''), onclick: e => {
      c.cls = k; c.classSkills = []; c.asi = {}; c.spells = null; c.hpRolls = null; if (c.scores) autoAssign(); for (const b of list.children) b.classList.toggle('on', b === e.currentTarget); fill();
    } }, k)));
    fill();
    const lvSel = h('select', { onchange: e => { c.level = +e.target.value; c.spells = null; c.hpRolls = null; fillAsi(); fill(); } }, ...Array.from({ length: 20 }, (_, i) => h('option', { value: i + 1, selected: c.level === i + 1 || null }, String(i + 1))));
    return [h('div', { class: 'cc-split' }, list, h('div', null, h('div', { class: 'row', style: 'gap:10px;align-items:end' }, h('div', { style: 'flex:1' }, h('label', null, 'Subclass'), subSel), h('div', null, h('label', null, 'Level'), lvSel)), preview))];
  }
  // ── 4. abilities ──
  function abilities() {
    const out = h('div');
    const redraw = () => out.replaceChildren(...inner());
    const roll = async () => {
      if (rolling) return; rolling = true;
      try {
        const r = await V.send({ t: 'statRoll', method: c.method, name: c.name.trim() });
        c.scores = r.scores; autoAssign(); redraw();
      } catch (e) { V.toast(e.message, true); }
      rolling = false;
    };
    const inner = () => {
      const methods = h('div', { class: 'cc-methods' },
        ...[['3d6', '3d6+2 each', 'A set that averages under 12 is rolled again'], ['4d6', '4d6, drop the lowest', 'Each score: four dice, the best three']].map(([k, n, d]) =>
          h('label', { class: 'cc-method' + (c.method === k ? ' on' : '') }, h('input', { type: 'radio', name: 'ccm', checked: c.method === k || null, disabled: !!c.scores || null, onchange: () => { c.method = k; redraw(); } }),
            h('b', null, n), h('span', { class: 'muted small' }, d))));
      if (!c.scores) return [methods, h('button', { class: 'btn primary', style: 'margin-top:10px', onclick: roll }, '🎲 Roll the ability scores'),
        h('p', { class: 'muted small' }, 'The server rolls them and they go in the chat for everyone to see.')];
      const used = Object.values(c.assign);
      const rows = AB.map(k => {
        const sel = h('select', { onchange: e => {
          const v = +e.target.value, other = AB.find(x => x !== k && c.assign[x] === v);
          if (other) c.assign[other] = c.assign[k];   // swap with whoever had that score
          c.assign[k] = v; redraw();
        } }, ...c.scores.map((s, i) => h('option', { value: i, selected: c.assign[k] === i || null }, String(s))));
        const bonus = h('select', { onchange: e => { c.bonus[k] = +e.target.value; c.bonusEdited = true; redraw(); } }, ...[-2, -1, 0, 1, 2].map(b => h('option', { value: b, selected: (+c.bonus[k] || 0) === b || null }, b ? sg(b) : '—')));
        const v = base(k);
        return h('tr', { class: (SAVES[c.cls] || []).includes(k) ? 'cc-save' : '' }, h('th', null, AB_NAME[k]), h('td', null, sel), h('td', null, bonus), h('td', { class: 'cc-total' }, String(v)), h('td', { class: 'cc-mod' }, sg(mod(v))));
      });
      const sum = c.scores.reduce((a, b) => a + b, 0), extra = AB.reduce((a, k) => a + (+c.bonus[k] || 0), 0);
      return [h('p', null, 'Rolled: ', h('b', null, c.scores.slice().sort((a, b) => b - a).join(', ')), h('span', { class: 'muted small' }, `  (average ${(sum / 6).toFixed(1)})`)),
        h('table', { class: 'cc-abil' }, h('tr', null, h('th'), h('th', null, 'Score'), h('th', { title: 'From the background or species: usually +2 and +1, or +1 three times' }, 'Bonus'), h('th', null, 'Total'), h('th', null, 'Mod')), ...rows),
        h('p', { class: 'muted small' }, `Pick which score goes where (two the same: they swap). The bonuses are ${(bgNow() || {}).abilities ? 'the background’s' : 'the species’'} (${sg(extra)} in all)${c.bonusEdited ? ', changed by hand' : ''}. `,
          h('a', { href: '#', onclick: e => { e.preventDefault(); autoAssign(); redraw(); } }, `Arrange them for a ${c.cls}`), '.',
          c.bonusEdited ? [' ', h('a', { href: '#', onclick: e => { e.preventDefault(); c.bonusEdited = false; applyBonus(); redraw(); } }, 'Bonuses back to the ' + ((bgNow() || {}).abilities ? 'background’s' : 'species’')), '.'] : null),
        V.isGM() ? h('p', { class: 'muted small' }, h('a', { href: '#', onclick: e => { e.preventDefault(); c.scores = null; c.assign = {}; redraw(); } }, 'Roll again'), ' (you’re the GM)') : null,
        asiLevels(c.cls, c.level).length ? h('p', { class: 'muted small' }, `Totals here are before the Ability Score Improvements from levels ${asiLevels(c.cls, c.level).join(', ')} (the Choices step).`) : null,
        hpLine()];
    };
    redraw();
    return [out];
  }
  // ── 5. skills ──
  function skills() {
    const [n, from] = CLASS_SKILLS[c.cls] || [2, ALL_SKILLS.join(' ')];
    const pool = from.split(' ');
    const out = h('div');
    const redraw = () => {
      const other = pickedSkills();
      const box = (list, k, max, allowed) => {
        const on = list.includes(k), taken = (list === c.classSkills ? c.bgSkills : c.classSkills).includes(k) || other.includes(k);
        return h('label', { class: 'cc-skill' + (on ? ' on' : '') + (taken ? ' taken' : ''), title: other.includes(k) ? 'From their species or a feature' : null }, h('input', { type: 'checkbox', checked: on || null, disabled: taken || (!on && list.length >= max) || !allowed || null,
          onchange: e => { if (e.target.checked) list.push(k); else list.splice(list.indexOf(k), 1); redraw(); } }), SKILL_NAME[k]);
      };
      out.replaceChildren(
        h('h3', null, `${c.cls}: choose ${n}`), h('div', { class: 'cc-skills' }, ...pool.map(k => box(c.classSkills, k, n, true))),
        h('h3', null, `Background: any ${BACKGROUND_SKILLS}`), h('div', { class: 'cc-skills' }, ...ALL_SKILLS.map(k => box(c.bgSkills, k, BACKGROUND_SKILLS, true))),
        other.length ? h('p', { class: 'muted small' }, `Also proficient from their species or features: ${other.map(k => SKILL_NAME[k]).join(', ')}.`) : null,
        h('p', { class: 'muted small' }, `Saving throws: ${(SAVES[c.cls] || []).map(k => AB_NAME[k]).join(' and ')} (from the class).`));
    };
    redraw();
    return [out];
  }
  // ── 6. the level 0 feat ──
  function feat() {
    if (!feats.length) return [h('p', { class: 'muted' }, 'There are no feats to pick from yet: the GM can bring in a book with them (Spells tab › Import). Skip this for now and add one later by dragging it onto the sheet.')];
    const origin = feats.filter(isOrigin);
    const list = h('div', { class: 'cc-list' }), preview = h('div', { class: 'cc-preview' });
    const show = () => { const f = feats.find(x => x.id === c.feat); preview.replaceChildren(...(f ? [h('h3', null, f.name), f.prereq ? h('p', { class: 'muted small' }, 'Prerequisite: ' + f.prereq) : null, md(f.text)] : [h('p', { class: 'muted' }, 'Your free feat at level 0. Pick one to read it.')])); };
    const fill = () => {
      const shown = (origin.length && !c.allFeats ? origin : feats).slice().sort((a, b) => a.name.localeCompare(b.name));
      list.replaceChildren(...shown.map(f => h('button', { class: 'cc-pick' + (f.id === c.feat ? ' on' : ''), title: f.prereq ? 'Prerequisite: ' + f.prereq : '', onclick: e => {
        c.feat = f.id; for (const b of list.children) b.classList.toggle('on', b === e.currentTarget); show();
      } }, f.name + (dupName(feats, f) ? ` (${V.editionOf(f)})` : ''), f.prereq ? h('span', { class: 'muted small' }, ' *') : null)));
    };
    fill(); show();
    return [origin.length ? h('label', { class: 'row', style: 'gap:6px;margin-bottom:6px' }, h('input', { type: 'checkbox', checked: c.allFeats || null, onchange: e => { c.allFeats = e.target.checked; fill(); } }),
      `Show every feat, not just the ${origin.length} origin feats`) : null, h('div', { class: 'cc-split' }, list, preview)];
  }
  // ── 7. level-ups: what their features ask them to pick (a fighting style, Expertise, invocations, languages…), and
  // each Ability Score Improvement on the way to their level ──
  function levelups() {
    const ls = asiLevels(c.cls, c.level), items = classPicks();
    const cb = items.length ? h('div', { class: 'cc-choices' }, h('h3', null, 'Choices'), V.picksBox({ items, get: pickGet, set: pickSet, ctx })) : null;
    if (!ls.length) return [cb, h('p', { class: 'muted' }, `No improvements to choose: a ${c.cls}'s first Ability Score Improvement is at level ${V.asiLevels(c.cls, 20)[0]}.`)];
    const general = V.asiFeats(pool);
    const out = h('div');
    const redraw = () => {
      const v = raised();
      out.replaceChildren(h('h3', null, 'Ability Score Improvements'),
        h('p', { class: 'muted small' }, 'At each, +2 to one score, +1 to two different ones, or a feat instead (most 2024 feats also give +1 to a score). None can take a score past 20. Picked for them to start with: change them as you like.'),
        ...ls.map(l => V.asiEditor({ level: l, a: c.asi[l], feats: general.length ? general : feats, set: x => { c.asi[l] = x; redraw(); } })),
        h('p', null, 'Scores now: ', h('b', null, AB.map(k => `${k.toUpperCase()} ${v[k]}`).join(' · ')), h('span', { class: 'muted small' }, `  · ${hp()} hit points`)));
    };
    redraw();
    return [cb, out];
  }
  // ── 8. spells: a caster's cantrips and spells, from their class's list ──
  const castPlan = () => { const ab = V.CASTING_ABILITY && V.CASTING_ABILITY[c.cls]; return V.spellPlanFor ? V.spellPlanFor(c.cls, c.level, ab ? mod(final(ab)) : 0) : null; };
  function spells() {
    const plan = castPlan();
    if (!plan || !(plan.cantrips || plan.total)) return [h('p', { class: 'muted' }, plan ? `A ${c.cls} has no spells yet at level ${c.level}.` : `A ${c.cls} doesn’t cast spells.`)];
    const box = h('div', null, h('p', { class: 'muted small' }, 'Loading the spells…'));
    V.loadSpells().then(() => {
      if (!c.spells) c.spells = V.autoSpells(c.cls, plan, both ? 'both' : ed);
      box.replaceChildren(h('p', { class: 'muted small' }, `${plan.cantrips ? plan.cantrips + ' cantrips, and ' : ''}${plan.total} spells ${plan.prepares ? 'prepared' : 'known'} (up to level ${plan.top})${plan.book ? `; a wizard’s spellbook holds ${plan.book} to prepare from` : ''}. Some are picked to start with: change them as you like.`),
        V.spellPicker({ cls: c.cls, plan, ed: both ? 'both' : ed, picked: c.spells, onchange: list => { c.spells = list; } }));
    }).catch(e => box.replaceChildren(h('p', { class: 'muted' }, 'Couldn’t load the spells: ' + e.message)));
    return [box];
  }
  // ── 8. done ──
  // everything that goes on the sheet: the features (their picks as cards of their own, or written on them), feats,
  // skills and Expertise, languages and tools, spells
  const sheetPlan = () => {
    const R = result(), f = feats.find(x => x.id === c.feat), bg = bgNow();
    const bgf = bg && bg.feat ? (bgFeat(bg) ? { name: bg.feat, text: bgFeat(bg).text } : { name: bg.feat, text: `From the ${bg.name} background.` }) : null;
    const featCards = (f ? [f] : []).concat(bgf && (!f || f.name.toLowerCase() !== bgf.name.toLowerCase()) ? [bgf] : [])
      .concat(asiLevels(c.cls, c.level).map(l => c.asi[l]).filter(a => a && a.type === 'feat').map(a => feats.find(x => x.id === a.feat)).filter(Boolean), R.feats);
    const features = R.cards.map(x => ({ name: sheetName(x), text: x.text, kind: x.kind })).concat(featCards.map(x => ({ name: x.name, text: x.text, kind: 'feat' })));
    const skills = [...new Set(c.classSkills.concat(c.bgSkills, R.skills))];
    const languages = [...new Set(V.raceLanguages(raceFeats()).concat(R.languages))], tools = (bg && bg.tool ? [bg.tool] : []).concat(R.tools);
    const spells = []; for (const sp of (c.spells && castPlan() ? c.spells : []).concat(R.spells)) if (!spells.some(x => x.name === sp.name)) spells.push(sp);
    return { features, featCards, skills, expertise: R.expertise, languages, tools, spells, profs: V.profsFor({ cls: c.cls, languages, tools }) };
  };
  function done() {
    const P = sheetPlan(), bg = bgNow(), bf = bg && bg.feat ? bg.feat : '', f = feats.find(x => x.id === c.feat);
    const line = (label, v) => v ? h('p', null, h('span', { class: 'muted' }, label + ': '), v) : null;
    return [h('div', { class: 'cc-sum' },
      h('h3', null, c.name || 'Unnamed'),
      h('p', null, [c.race ? raceLabel({ name: c.race, ed: raceEd() }) : '', `${c.cls} ${c.level}${both ? ` (${ed} rules)` : ''}`, c.sub && c.level >= subLevel() ? c.sub : '', c.background].filter(Boolean).join(' · ')),
      h('p', null, AB.map(k => `${k.toUpperCase()} ${final(k)} (${sg(mod(final(k)))})`).join(' · ')),
      h('p', null, `${hp()} hit points · d${die()} hit dice · saves ${(SAVES[c.cls] || []).map(k => k.toUpperCase()).join(', ')}`),
      line('Skills', P.skills.map(k => SKILL_NAME[k] + (P.expertise.includes(k) ? ' (Expertise)' : '')).join(', ') || 'none'),
      line('Languages', P.languages.join(', ')),
      line('Tools', P.profs.tools),
      line('Feats', [f ? f.name : '', bf ? `${bf} (background)` : ''].concat(P.featCards.slice((f ? 1 : 0) + (bf && (!f || f.name.toLowerCase() !== bf.toLowerCase()) ? 1 : 0)).map(x => x.name)).filter(Boolean).join(', ') || 'none'),
      asiLevels(c.cls, c.level).length ? line('Improvements', asiLevels(c.cls, c.level).map(l => { const a = c.asi[l] || {}; return `${l}: ` + (a.type === 'feat' ? ((feats.find(x => x.id === a.feat) || {}).name || '?') + (a.plus ? ` (+1 ${a.plus.toUpperCase()})` : '') : a.b ? `+1 ${String(a.a).toUpperCase()}, +1 ${a.b.toUpperCase()}` : `+2 ${String(a.a).toUpperCase()}`); }).join(' · ')) : null,
      P.spells.length ? line('Spells', P.spells.map(x => x.name).join(', ')) : null,
      h('p', { class: 'muted small' }, `Onto the sheet: ${P.features.length} features and traits (${P.features.map(x => x.name).join(', ')}).`),
      c.level >= subLevel() && !c.sub && subsOf(c.cls).length ? h('p', { class: 'muted small' }, 'No subclass picked: add its features later by dragging them onto the sheet.') : null,
      h('p', { class: 'muted small' }, 'Equipment and anything else go on the sheet afterwards: drag item cards (and more spells) onto it.'))];
  }

  async function make() {
    for (let i = 0; i < STEPS.length - 1; i++) { const b = blocker(i); if (b) { step = i; draw(); why.textContent = b; return; } }
    next.disabled = true;
    const P = sheetPlan();
    const abilitiesOut = {}; for (const k of AB) abilitiesOut[k] = final(k);
    try {
      const r = await V.send({ t: 'createChar5e', char: { name: c.name.trim(), sheet: c.sheet, level: c.level, cls: c.cls, sub: c.level >= subLevel() ? c.sub : '', race: c.race,
        background: c.background.trim(), edition: ed, abilities: abilitiesOut, saves: SAVES[c.cls] || [], skills: P.skills, expertise: P.expertise, profs: P.profs, hp: hp(), features: P.features } });
      close();
      V.toast(`${c.name.trim()} is ready`);
      // open their sheet once they're in the Journal (their spells first)
      for (let i = 0; i < 40 && !(state.camp.characters || []).some(x => x.id === r.id); i++) await new Promise(res => setTimeout(res, 100));
      for (const sp of P.spells) await V.op({ t: 'spell.learn', char: r.id, spell: sp }).catch(() => null);
      if (V.openSheet) V.openSheet(r.id);
    } catch (e) { V.toast(e.message, true); next.disabled = false; }
  }
  draw();
};
})();
