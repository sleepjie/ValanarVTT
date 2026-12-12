/* What a feature asks you to pick, for the character creator, the Quick NPC and the level-up wizard.
 * A feature's own options (a fighting style, maneuvers, invocations: V.featureChoices) and the picks written in its
 * words: skills, Expertise, languages, tools, a favoured enemy or terrain, cantrips and spells (Magical Secrets, Mystic
 * Arcanum), a feat, ability scores (a Half-Elf's two +1s). Each pick goes onto the sheet as what it is: a skill
 * proficiency, Expertise, a language, a spell learned, a feat's card, a score; and the feature's card says what was chosen.
 *  - V.featurePicks(f, lv, ed) → [{ key, type, label, count, options: [{ name, text? }], … }]
 *  - V.picksBox(o): the picks to make, as buttons (or lists, for spells)
 *  - V.picksResult(items, get): what they add up to (the cards for the sheet, skills, Expertise, languages, tools, spells…)
 *  - V.raceBonus(race, ed, chosen): a race's ability score increases (2014)
 *  - V.asiLevels, V.fillAsi, V.asiEditor: Ability Score Improvements (+2, +1/+1, or a feat) */
'use strict';
(function () {
const { h } = V;

const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const AB_NAME = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
const SKILL_NAME = { acrobatics: 'Acrobatics', animal_handling: 'Animal Handling', arcana: 'Arcana', athletics: 'Athletics', deception: 'Deception', history: 'History',
  insight: 'Insight', intimidation: 'Intimidation', investigation: 'Investigation', medicine: 'Medicine', nature: 'Nature', perception: 'Perception',
  performance: 'Performance', persuasion: 'Persuasion', religion: 'Religion', sleight_of_hand: 'Sleight of Hand', stealth: 'Stealth', survival: 'Survival' };
const ALL_SKILLS = Object.keys(SKILL_NAME);
const CLASS_SKILLS = {
  Artificer: [2, 'arcana history investigation medicine nature perception sleight_of_hand'], Barbarian: [2, 'animal_handling athletics intimidation nature perception survival'],
  Bard: [3, ALL_SKILLS.join(' ')], Cleric: [2, 'history insight medicine persuasion religion'], Druid: [2, 'arcana animal_handling insight medicine nature perception religion survival'],
  Fighter: [2, 'acrobatics animal_handling athletics history insight intimidation persuasion perception survival'], Monk: [2, 'acrobatics athletics history insight religion stealth'],
  Paladin: [2, 'athletics insight intimidation medicine persuasion religion'], Ranger: [3, 'animal_handling athletics insight investigation nature perception stealth survival'],
  Rogue: [4, 'acrobatics athletics deception insight intimidation investigation perception persuasion sleight_of_hand stealth'],
  Sorcerer: [2, 'arcana deception insight intimidation persuasion religion'], Warlock: [2, 'arcana deception history intimidation investigation nature religion'],
  Wizard: [2, 'arcana history insight investigation medicine nature religion'] };
// the order a class wants its scores in, best first
const PRIORITY = { Artificer: 'int con dex wis cha str', Barbarian: 'str con dex wis cha int', Bard: 'cha dex con wis int str', Cleric: 'wis con str dex cha int',
  Druid: 'wis con dex int cha str', Fighter: 'str con dex wis cha int', Monk: 'dex wis con str int cha', Paladin: 'str cha con wis dex int',
  Ranger: 'dex wis con str int cha', Rogue: 'dex con int wis cha str', Sorcerer: 'cha con dex wis int str', Warlock: 'cha con dex wis int str', Wizard: 'int con dex wis cha str', '': 'con str dex wis cha int' };
const LANGS = ['Common', 'Dwarvish', 'Elvish', 'Giant', 'Gnomish', 'Goblin', 'Halfling', 'Orc', 'Abyssal', 'Celestial', 'Draconic', 'Deep Speech', 'Infernal', 'Primordial', 'Sylvan', 'Undercommon'];
const ARTISAN = ['Alchemist’s supplies', 'Brewer’s supplies', 'Calligrapher’s supplies', 'Carpenter’s tools', 'Cartographer’s tools', 'Cobbler’s tools', 'Cook’s utensils',
  'Glassblower’s tools', 'Jeweler’s tools', 'Leatherworker’s tools', 'Mason’s tools', 'Painter’s supplies', 'Potter’s tools', 'Smith’s tools', 'Tinker’s tools', 'Weaver’s tools', 'Woodcarver’s tools'];
const INSTRUMENTS = ['Bagpipes', 'Drum', 'Dulcimer', 'Flute', 'Horn', 'Lute', 'Lyre', 'Pan flute', 'Shawm', 'Viol'];
const GAMING = ['Dice set', 'Dragonchess set', 'Playing card set', 'Three-Dragon Ante set'];
// what a class is proficient with from 1st level (besides its saves and skills)
const CLASS_PROFS = {
  Artificer: ['Light armour, medium armour, shields', 'Simple weapons', 'Thieves’ tools, tinker’s tools, one artisan’s tools'],
  Barbarian: ['Light armour, medium armour, shields', 'Simple weapons, martial weapons', ''],
  Bard: ['Light armour', 'Simple weapons, hand crossbows, longswords, rapiers, shortswords', 'Three musical instruments'],
  Cleric: ['Light armour, medium armour, shields', 'Simple weapons', ''],
  Druid: ['Light armour, medium armour, shields (not of metal)', 'Clubs, daggers, darts, javelins, maces, quarterstaffs, scimitars, sickles, slings, spears', 'Herbalism kit'],
  Fighter: ['All armour, shields', 'Simple weapons, martial weapons', ''],
  Monk: ['', 'Simple weapons, shortswords', 'One artisan’s tools or musical instrument'],
  Paladin: ['All armour, shields', 'Simple weapons, martial weapons', ''],
  Ranger: ['Light armour, medium armour, shields', 'Simple weapons, martial weapons', ''],
  Rogue: ['Light armour', 'Simple weapons, hand crossbows, longswords, rapiers, shortswords', 'Thieves’ tools'],
  Sorcerer: ['', 'Daggers, darts, slings, quarterstaffs, light crossbows', ''],
  Warlock: ['Light armour', 'Simple weapons', ''],
  Wizard: ['', 'Daggers, darts, slings, quarterstaffs, light crossbows', ''] };
// a character's proficiencies and languages, as the sheet keeps them: o { cls, languages: [], tools: [] }
V.profsFor = function (o) {
  const p = CLASS_PROFS[o.cls] || ['', '', ''];
  const tools = [p[2]].concat(o.tools || []).filter(Boolean), langs = [...new Set(['Common'].concat(o.languages || []))];
  return { armour: p[0] || undefined, weapons: p[1] || undefined, tools: tools.join(', ') || undefined, languages: langs.join(', ') };
};
const ASI_AT = { Fighter: [4, 6, 8, 12, 14, 16, 19], Rogue: [4, 8, 10, 12, 16, 19] };
Object.assign(V, { SKILL_NAME, ALL_SKILLS, CLASS_SKILLS, CLASS_PRIORITY: PRIORITY, AB_NAME });
V.asiLevels = (cls, lv) => (ASI_AT[cls] || [4, 8, 12, 16, 19]).filter(l => l <= lv);

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, a: 1, an: 1, another: 1, second: 1 };
const nWord = w => WORDS[String(w).toLowerCase()] || parseInt(w, 10) || 0;
const NUM = '(one|two|three|four|five|an?|another|\\d+)';
const plain = t => String(t || '').replace(/\r/g, '').replace(/[*_]+/g, '').replace(/\{@\w+ ([^|}]+)[^}]*\}/g, '$1');
const cap = s => s.replace(/^\w/, c => c.toUpperCase());
// "aberrations, beasts, or undead" → ['Aberrations', 'Beasts', 'Undead']
const splitList = s => String(s).replace(/\(.*?\)/g, '').split(/,|\bor\b|\band\b/).map(x => x.replace(/^\s*(the|an?)\s+/i, '').trim()).filter(x => x && x.length < 40).map(cap);
const skillKey = n => { const k = String(n).toLowerCase().replace(/[’']/g, '').trim().replace(/\s+/g, '_'); return SKILL_NAME[k] ? k : null; };
const SCALE = { 'favored enemy': [[1, 1], [6, 2], [14, 3]], 'natural explorer': [[1, 1], [6, 2], [10, 3]], 'magical secrets': [[10, 2], [14, 4], [18, 6]] };
const scaled = (name, lv, n) => { const s = SCALE[String(name).toLowerCase()]; if (!s) return n; let c = n; for (const [l, k] of s) if (lv >= l) c = k; return c; };
const later = (t, lv) => {   // "At 6th level, you can choose two more…": how many more by this level
  let n = 0;
  for (const x of t.matchAll(/\b(?:at|by|when you reach) (?:(\d+)(?:st|nd|rd|th) level|level (\d+)),?[^.]*?\b(?:another (one|two|three|\d+)|(one|two|three|\d+) more)\b/gi)) if (lv >= +(x[1] || x[2])) n += nWord(x[3] || x[4]);
  return n;
};

// the feature where a class picks its subclass ("Primal Path", "Fighter Subclass"): the subclass is picked on its own
const SUBCHOICE = /^(primal path|bard college|divine domain|druid circle|martial archetype|monastic tradition|sacred oath|ranger archetype|ranger conclave|roguish archetype|sorcerous origin|otherworldly patron|arcane tradition|artificer specialist|.+ subclass)$/i;
V.isSubclassChoice = (f, all) => !!f && f.kind === 'class' && !f.sub && !f.parent && (SUBCHOICE.test(f.name) || (all || []).some(x => x.cls === f.cls && x.sub && x.parent === f.name && x.name === x.sub));
// that feature with the subclass picked: "Primal Path: Path of the Berserker", and what the book says about it
V.subclassCard = (f, sub, all) => {
  const about = (all || []).find(x => x.cls === f.cls && x.sub && V.sameSubclass(x.sub, sub) && (x.name === x.sub || x.parent === f.name) && !x.level);
  const intro = String(f.text || '').split(/\n\s*\n/)[0];
  return Object.assign({}, f, { name: `${f.name.replace(/ Subclass$/, ' subclass')}: ${sub.replace(/\s*\(.*\)$/, '')}`, text: about && about.text ? about.text : intro });
};

let spellsCache = null;
const spellsOf = ed => { if (!V.allSpells) return []; return V.allSpells(ed); };
const classSpells = (ed, cls) => spellsOf(ed).filter(s => !cls || (V.spellClasses ? V.spellClasses(s) : s.classes || []).some(c => String(c).toLowerCase() === cls.toLowerCase()));
const spellOpts = list => list.map(s => ({ name: s.name, text: s.text, spell: s, level: s.level || 0 }));
void spellsCache;

V.featurePicks = function (f, lv, ed) {
  if (!f || f.parent) return [];
  lv = lv || f.lv || f.level || 1;
  ed = (V.editionOf && V.editionOf(f)) || (ed === 'both' || !ed ? (V.edition ? V.edition() : ed) : ed);   // (a feature's picks are its own edition's)
  const all = V.allFeatures ? V.allFeatures(ed) : [];
  if (V.isSubclassChoice(f, all) || /^(ability score improvements?|epic boon)$/i.test(f.name)) return [];
  const t = plain(f.text), name = f.name.replace(/^[^:]+:\s*/, ''), out = [];
  const add = p => { if (p && p.count > 0 && p.options && p.options.length) out.push(Object.assign(p, { count: Math.min(p.count, p.options.length) })); };
  let opt = V.featureChoices ? V.featureChoices(f, lv, ed) : null;
  if (opt && /\bwhen you (?!reach|gain|choose this|join|select this)[^.]{0,80}\bchoose one of the following/i.test(t)) opt = null;   // (a choice each time it's used: the Rock Gnome's devices)
  if (opt) add(Object.assign({ key: 'opt', type: 'option', label: '', effect: 'cards' }, opt));
  if (/^(spellcasting|pact magic)\b/i.test(name) || /^spellcasting/i.test(f.name)) return out;   // (its spells are picked on their own)
  let m;

  // Expertise: two of your skill proficiencies (and more later), or one of a few skills
  if ((m = new RegExp(`\\bchoose ${NUM} of your (?:skill )?proficiencies`, 'i').exec(t) || new RegExp(`\\bexpertise in ${NUM} (?:more )?of your skill proficiencies`, 'i').exec(t)
    || /\bchoose (one) of your skill proficiencies with which you lack expertise/i.exec(t))) {
    const tools = /thieves[’']? ?tools/i.test(t);
    add({ key: 'exp', type: 'expertise', label: 'Expertise', count: nWord(m[1]) + later(t, lv), effect: 'expertise',
      options: ALL_SKILLS.map(k => ({ name: SKILL_NAME[k], skill: k })).concat(tools ? [{ name: 'Thieves’ Tools', tool: true }] : []) });
  } else if ((m = /\bchoose one of the following skills in which you have proficiency:\s*([^.]+)\./i.exec(t))) {
    add({ key: 'exp', type: 'expertise', label: 'Expertise', count: 1, effect: 'expertise', options: splitList(m[1]).map(n => ({ name: n, skill: skillKey(n) })).filter(o => o.skill) });
  }
  // skills: of your choice (any, or the class's list), or one of the following
  const doubled = /proficiency bonus is doubled|gain expertise in (?:it|that skill|the chosen)|you have expertise in/i.test(t);
  if ((m = new RegExp(`\\bproficien\\w* (?:in|with) (?:your choice of )?${NUM} of the following skills(?: of your choice)?:\\s*([^.]+)\\.`, 'i').exec(t))
    || (m = new RegExp(`\\bproficien\\w* in your choice of ${NUM} of the following skills:\\s*([^.]+)\\.`, 'i').exec(t))) {
    add({ key: 'skills', type: 'skill', label: doubled ? 'Skills (with Expertise)' : 'Skills', count: nWord(m[1]), effect: doubled ? 'skills+exp' : 'skills',
      options: splitList(m[2]).map(n => ({ name: n, skill: skillKey(n) })).filter(o => o.skill) });
  } else if ((m = /\bproficiency in the ([A-Z][\w ]+(?:, [A-Z][\w ]+)*),? or ([A-Z][\w ]+?) skill\b/.exec(t))) {   // (the 2024 Elf's Keen Senses: Insight, Perception, or Survival)
    add({ key: 'skills', type: 'skill', label: 'Skill', count: 1, effect: 'skills', options: splitList(m[1] + ', ' + m[2]).map(n => ({ name: n, skill: skillKey(n) })).filter(o => o.skill) });
  } else if ((m = new RegExp(`\\bproficien\\w* (?:in|with) ${NUM} (?:other |additional |more )?skills? of your choice(?: from the skill list available to (\\w+))?`, 'i').exec(t))) {
    const cls = m[2] && Object.keys(CLASS_SKILLS).find(c => m[2].toLowerCase().startsWith(c.toLowerCase()));
    add({ key: 'skills', type: 'skill', label: 'Skills', count: nWord(m[1]), effect: 'skills', options: (cls ? CLASS_SKILLS[cls][1].split(' ') : ALL_SKILLS).map(k => ({ name: SKILL_NAME[k], skill: k })) });
  }
  // languages
  if ((m = new RegExp(`\\b${NUM} (?:extra |additional |other |more )?languages? of your choice`, 'i').exec(t)))
    add({ key: 'langs', type: 'language', label: 'Languages', count: nWord(m[1]), effect: 'languages', options: LANGS.map(n => ({ name: n })) });
  // tools
  if ((m = /\bartisan[’']?s tools of your choice:\s*([^.]+)\./i.exec(t))) add({ key: 'tools', type: 'tool', label: 'Tool', count: 1, effect: 'tools', options: splitList(m[1]).map(n => ({ name: n })) });
  else if (new RegExp(`\\b${NUM} (?:type of |kind of )?artisan[’']?s tools of your choice`, 'i').test(t)) add({ key: 'tools', type: 'tool', label: 'Artisan’s tools', count: 1, effect: 'tools', options: ARTISAN.map(n => ({ name: n })) });
  if ((m = new RegExp(`\\b${NUM} (?:types? of )?musical instruments? of your choice`, 'i').exec(t))) add({ key: 'instr', type: 'tool', label: 'Musical instruments', count: nWord(m[1]), effect: 'tools', options: INSTRUMENTS.map(n => ({ name: n })) });
  if (/\bgaming set of your choice/i.test(t)) add({ key: 'game', type: 'tool', label: 'Gaming set', count: 1, effect: 'tools', options: GAMING.map(n => ({ name: n })) });
  // a choice from a list in its words: a favoured enemy, a favoured terrain
  if (!opt && (m = /\bchoose (?:a|one) (?:type of )?([\w ]{2,30}?):\s*([^.]+)\./i.exec(t))) {
    const list = splitList(m[2]);
    if (list.length >= 3) {
      if (/favou?red enemy/i.test(m[1])) list.push('Two races of humanoid');
      add({ key: 'list', type: 'list', label: cap(m[1].trim()), count: scaled(name, lv, 1), effect: 'note', options: list.map(n => ({ name: n })) });
    }
  }
  // a second fighting style
  if (/\bchoose a second option from the fighting style/i.test(t)) {
    const fs = all.find(x => x.cls === f.cls && !x.sub && !x.parent && /^fighting style$/i.test(x.name));
    const ch = fs && V.featureChoices ? V.featureChoices(fs, lv, ed) : null;
    if (ch) add({ key: 'fs2', type: 'option', label: 'Fighting Style', count: 1, effect: 'cards', options: ch.options, intro: t.split('\n')[0], cardName: 'Fighting Style' });
  }
  // spells: a cantrip from a class's list, Magical Secrets, Mystic Arcanum, Spell Mastery, Signature Spells
  if ((m = new RegExp(`\\b(?:learn|know) ${NUM} (?:additional |extra )?(\\w+) cantrips? of your choice`, 'i').exec(t)) || (m = new RegExp(`\\bknow ${NUM} cantrips? of your choice from the (\\w+) spell list`, 'i').exec(t))) {
    const cls = Object.keys(CLASS_SKILLS).find(c => c.toLowerCase() === m[2].toLowerCase());
    if (cls) add({ key: 'cantrip', type: 'spell', label: `${cls} cantrip`, count: nWord(m[1]), effect: 'spells', options: spellOpts(classSpells(ed, cls).filter(s => !s.level)) });
  }
  if (/\b(?:choose|learn) (two) (?:additional )?spells (?:of your choice )?from any class/i.test(t) || /\blearn two spells of your choice from any class/i.test(t)) {
    const top = V.spellPlanFor ? (V.spellPlanFor(f.cls || 'Bard', lv, 0) || {}).top || 9 : 9;
    add({ key: 'secrets', type: 'spell', label: `Spells from any class (up to level ${top})`, count: scaled(name, lv, 2), effect: 'spells', options: spellOpts(spellsOf(ed).filter(s => (s.level || 0) <= top)) });
  }
  if (/\bmystic arcanum\b/i.test(f.name)) {
    for (const [l, at] of [[6, 11], [7, 13], [8, 15], [9, 17]]) if (lv >= at) add({ key: 'arcanum' + l, type: 'spell', label: `Arcanum (level ${l})`, count: 1, effect: 'spells', options: spellOpts(classSpells(ed, 'Warlock').filter(s => s.level === l)) });
  }
  if (/^spell mastery$/i.test(name)) for (const l of [1, 2]) add({ key: 'mastery' + l, type: 'spell', label: `Level ${l} spell`, count: 1, effect: 'note', options: spellOpts(classSpells(ed, 'Wizard').filter(s => s.level === l)) });
  if (/^signature spells$/i.test(name)) add({ key: 'signature', type: 'spell', label: 'Level 3 spells', count: 2, effect: 'note', options: spellOpts(classSpells(ed, 'Wizard').filter(s => s.level === 3)) });
  // a feat
  const featCards = all.filter(x => x.kind === 'feat' && !x.parent);
  const isOrigin = x => /^\*?origin feat/i.test(String(x.text || '').trim()), isStyle = x => /^\*?fighting style feat/i.test(String(x.text || '').trim());
  if (/\bfighting style feat of your choice/i.test(t)) add({ key: 'feat', type: 'feat', label: 'Fighting Style feat', count: 1, effect: 'feat', options: featCards.filter(isStyle).map(x => ({ name: x.name, text: x.text, card: x })) });
  else if (/\b(?:an?|one) origin feat of your choice/i.test(t)) add({ key: 'feat', type: 'feat', label: 'Origin feat', count: 1, effect: 'feat', options: featCards.filter(isOrigin).map(x => ({ name: x.name, text: x.text, card: x })) });
  else if (/\bgain (?:one|a) feat of your choice/i.test(t)) add({ key: 'feat', type: 'feat', label: 'Feat', count: 1, effect: 'feat', options: featCards.filter(x => !isStyle(x) && !/^ability score improvement$/i.test(x.name)).map(x => ({ name: x.name, text: x.text, card: x })) });
  // ability scores: "two other ability scores of your choice increase by 1"
  if ((m = new RegExp(`\\b${NUM} (other |different )?ability scores? of your choice (?:each )?increases? by (\\d)`, 'i').exec(t))) {
    const fixed = m[2] && /other/i.test(m[2]) ? fixedIncreases(t) : {};
    add({ key: 'abil', type: 'ability', label: `+${m[3]} to ${nWord(m[1]) === 1 ? 'a score' : 'scores'}`, count: nWord(m[1]), amount: +m[3], effect: 'abilities',
      options: AB.filter(k => !fixed[k]).map(k => ({ name: AB_NAME[k], ab: k })) });
  }
  return out;
};
function fixedIncreases(t) {
  const out = {};
  for (const x of String(t).matchAll(/\b(?:your )?(strength|dexterity|constitution|intelligence|wisdom|charisma) score increases? by (\d)/gi)) out[x[1].slice(0, 3).toLowerCase()] = +x[2];
  const each = /\bability scores each increase by (\d)/i.exec(t); if (each) for (const k of AB) out[k] = (out[k] || 0) + +each[1];
  return out;
}

// a race's ability score increases (the 2014 rules): its own and its subrace's, unless the subrace's replace them
// ("Hill Dwarf": +2 Con and +1 Wis; Variant Human: two +1s of your choice, instead); chosen: { ab: n } from its picks
V.raceBonus = function (race, ed, chosen) {
  const out = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  if (!race || !V.allFeatures) return out;
  const r = String(race).toLowerCase();
  const cards = V.allFeatures(ed).filter(f => f.kind === 'race' && !f.parent && /^ability score increase/i.test(f.name) && (f.races || []).some(x => V.raceHas(r, x)));
  const spec = f => Math.max(0, ...(f.races || []).filter(x => V.raceHas(r, x)).map(x => x.length));
  cards.sort((a, b) => spec(b) - spec(a));
  for (const f of cards) {
    const add = fixedIncreases(plain(f.text)); for (const k in add) out[k] += add[k];
    if (/\breplace/i.test(f.text || '')) break;
  }
  for (const k in chosen || {}) if (out[k] != null) out[k] += +chosen[k] || 0;
  return out;
};
// the languages a race speaks ("Common and Dwarvish"), without the ones of their choice
V.raceLanguages = function (feats) {
  const out = [];
  for (const f of feats || []) if (f.kind === 'race' && /^languages?$/i.test(f.name)) {
    const m = /speak, read, and write ([^.]+)\./i.exec(plain(f.text)); if (!m) continue;
    for (const x of m[1].replace(/\b(?:one|two) (?:extra |other |additional )?languages? of your choice/ig, '').split(/,|\band\b/)) { const n = x.trim(); if (n && LANGS.concat([]).some(l => l.toLowerCase() === n.toLowerCase()) && !out.includes(n)) out.push(n); }
  }
  return out;
};

// picks made for them: a random fit, with the scores to the class's own and Expertise to what they're proficient in
V.autoPick = function (p, ctx) {
  ctx = ctx || {};
  let pool = p.options.slice();
  if (p.type === 'expertise') { const prof = ctx.proficient ? ctx.proficient() : []; const mine = pool.filter(o => o.tool || prof.includes(o.skill)); if (mine.length >= p.count) pool = mine; }
  if (p.type === 'skill' && ctx.proficient) { const prof = ctx.proficient(); const fresh = pool.filter(o => !prof.includes(o.skill)); if (fresh.length >= p.count) pool = fresh; }
  if (p.type === 'language' && ctx.languages) { const have = ctx.languages().map(x => x.toLowerCase()); pool = pool.filter(o => !have.includes(o.name.toLowerCase()) && o.name !== 'Common'); }
  if (p.type === 'ability') { const order = (PRIORITY[ctx.cls || ''] || PRIORITY['']).split(' '); return pool.sort((a, b) => order.indexOf(a.ab) - order.indexOf(b.ab)).slice(0, p.count).map(o => o.name); }
  if (p.type === 'spell' && ctx.likes) { const like = ctx.likes.map(x => x.toLowerCase()); const first = pool.filter(o => like.includes(o.name.toLowerCase())); pool = first.concat(pool.filter(o => !first.includes(o)).sort(() => Math.random() - 0.5)); return pool.slice(0, p.count).map(o => o.name); }
  return pool.sort(() => Math.random() - 0.5).slice(0, p.count).map(o => o.name);
};

// ───────── the box of picks ─────────
// o: { items: [{ f, picks, title? }], get(key) → [names], set(key, names), onchange(), ctx: { proficient() }, auto: pick for them where none yet }
V.pickKey = (f, p) => (f.id || f.name) + '|' + p.key;
V.picksBox = function (o) {
  const box = h('div', { class: 'pk' });
  const draw = () => {
    const prof = o.ctx && o.ctx.proficient ? o.ctx.proficient() : null;
    box.replaceChildren(...o.items.flatMap(({ f, picks, title }) => picks.map(p => {
      const key = V.pickKey(f, p);
      let mine = (o.get(key) || []).filter(n => p.options.some(x => x.name === n)).slice(0, p.count);
      if (!o.get(key) && o.auto) { mine = V.autoPick(p, o.ctx); o.set(key, mine); }
      const need = p.count - mine.length;
      const head = h('div', { class: 'pkh' }, h('b', null, title || (V.featureShortName ? V.featureShortName(f) : f.name)),
        p.label && p.label.toLowerCase() !== (title || f.name).toLowerCase() ? h('span', { class: 'pkl' }, p.label) : null,
        h('span', { class: 'pkn' + (need ? ' need' : '') }, need ? (p.count === 1 ? 'pick one' : `pick ${need} more`) : (p.count === 1 ? '✓' : `${p.count} ✓`)));
      const choose = name => {
        let cur = mine.includes(name) ? mine.filter(x => x !== name) : mine.concat(name);
        if (cur.length > p.count) cur = cur.slice(cur.length - p.count);   // (the oldest pick makes way)
        o.set(key, cur); draw(); if (o.onchange) o.onchange();
      };
      let body;
      if (p.options.length <= 40) {
        body = h('div', { class: 'pkopts' }, ...p.options.map(x => {
          const off = p.type === 'expertise' && prof && !x.tool && !prof.includes(x.skill) && !mine.includes(x.name);
          return h('button', { class: 'npcopt' + (mine.includes(x.name) ? ' on' : '') + (off ? ' off' : ''), title: off ? 'They aren’t proficient in it' : String(x.text || '').slice(0, 400),
            onclick: e => { e.preventDefault(); choose(x.name); } }, x.name);
        }));
      } else {
        // a long list (spells): a list to pick from for each one
        const groups = new Map(); for (const x of p.options) { const g = x.level != null ? (x.level ? 'Level ' + x.level : 'Cantrips') : ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(x); }
        const sel = i => h('select', { class: 'pksel', onchange: e => { const cur = mine.slice(); if (e.target.value) cur[i] = e.target.value; else cur.splice(i, 1); o.set(key, [...new Set(cur.filter(Boolean))]); draw(); if (o.onchange) o.onchange(); } },
          h('option', { value: '' }, '(choose)'), ...[...groups].map(([g, xs]) => { const os = xs.map(x => h('option', { value: x.name, selected: mine[i] === x.name || null }, x.name)); return g ? h('optgroup', { label: g }, ...os) : os; }).flat());
        body = h('div', { class: 'pkopts' }, ...Array.from({ length: p.count }, (_, i) => sel(i)));
      }
      return h('div', { class: 'pkrow' }, head, body);
    })));
  };
  draw();
  box.redraw = draw;
  return box;
};

// ───────── what the picks add up to ─────────
// items: [{ f, picks }], get(key) → names. The cards go on the sheet (a feature with options: its opening words, and
// each option its own card; any other: its words, then what was chosen)
V.picksResult = function (items, get) {
  const r = { cards: [], skills: [], expertise: [], languages: [], tools: [], spells: [], feats: [], abilities: {} };
  for (const { f, picks } of items) {
    let cards = [Object.assign({}, f)];
    const notes = [];
    for (const p of picks || []) {
      const names = (get(V.pickKey(f, p)) || []).filter(n => p.options.some(x => x.name === n)), chosen = p.options.filter(x => names.includes(x.name));
      if (!chosen.length) continue;
      if (p.effect === 'cards') {
        if (p.key === 'opt' && V.featureWithChoices) { const [head, ...rest] = V.featureWithChoices(f, names, p); cards[0] = Object.assign(cards[0], { text: head.text }); cards.push(...rest); }
        else cards.push(...chosen.map(x => Object.assign({}, x.card || {}, { name: `${p.cardName || f.name}: ${x.name}`, text: x.text, kind: f.kind, cls: f.cls, level: f.level, sub: f.sub })));
        if (p.key !== 'opt') notes.push(`${p.label}: ${chosen.map(x => x.name).join(', ')}`);
        continue;
      }
      notes.push(`${p.label || 'Chosen'}: ${chosen.map(x => x.name).join(', ')}`);
      if (p.effect === 'skills' || p.effect === 'skills+exp') r.skills.push(...chosen.map(x => x.skill).filter(Boolean));
      if (p.effect === 'skills+exp' || p.effect === 'expertise') { r.expertise.push(...chosen.map(x => x.skill).filter(Boolean)); if (chosen.some(x => x.tool)) r.tools.push('Thieves’ Tools (Expertise)'); }
      if (p.effect === 'languages') r.languages.push(...chosen.map(x => x.name));
      if (p.effect === 'tools') r.tools.push(...chosen.map(x => x.name));
      if (p.effect === 'spells') r.spells.push(...chosen.map(x => x.spell).filter(Boolean));
      if (p.effect === 'feat') r.feats.push(...chosen.map(x => x.card).filter(Boolean));
      if (p.effect === 'abilities') for (const x of chosen) r.abilities[x.ab] = (r.abilities[x.ab] || 0) + (p.amount || 1);
    }
    if (notes.length) cards[0].text = String(cards[0].text || '').trim() + '\n\n**Chosen.** ' + notes.join('. ') + '.';
    r.cards.push(...cards);
  }
  for (const k of ['skills', 'expertise', 'languages', 'tools']) r[k] = [...new Set(r[k])];
  return r;
};

// ───────── Ability Score Improvements ─────────
// asi: level → { type: 'asi', a, b, two } (+2 to a, or +1 to a and b) | { type: 'feat', feat: id, plus: ability or '' }
V.asiAdd = function (v, a) {
  if (!a) return v;
  const add = (k, n) => { if (k && v[k] != null) v[k] = Math.max(v[k], Math.min(20, v[k] + n)); };
  if (a.type === 'feat') add(a.plus, 1);
  else if (a.b && a.b !== a.a) { add(a.a, 1); add(a.b, 1); } else add(a.a, 2);
  return v;
};
// the ones not chosen yet: +2 to the class's best score that's under 19, else +1 to two
V.fillAsi = function (asi, levels, cls, scoresBefore) {
  for (const l of Object.keys(asi)) if (!levels.includes(+l)) delete asi[l];
  for (const l of levels) {
    if (asi[l]) continue;
    const v = scoresBefore(l), order = (PRIORITY[cls] || PRIORITY['']).split(' ');
    const k = order.find(x => v[x] <= 18) || order.find(x => v[x] < 20) || order[0];
    asi[l] = v[k] === 19 ? { type: 'asi', a: k, b: order.find(x => x !== k && v[x] < 20) || '', two: true } : { type: 'asi', a: k, b: '' };
  }
  return asi;
};
V.asiDone = a => !!a && (a.type === 'feat' ? !!a.feat : !!a.a && !(a.two && (!a.b || a.b === a.a)));
// one improvement's controls: o { level, a, feats, set(next), compact }
V.asiEditor = function (o) {
  const a = o.a || { type: 'asi', a: '', b: '' };
  const mode = a.type === 'feat' ? 'feat' : a.two || a.b ? 'two' : 'one';
  const set = x => o.set(Object.assign({}, a, x));
  const abSel = (val, on, blank) => h('select', { onchange: e => on(e.target.value) }, blank ? h('option', { value: '' }, blank) : null,
    ...AB.map(k => h('option', { value: k, selected: k === val || null }, o.compact ? k.toUpperCase() : AB_NAME[k])));
  const kind = h('select', { onchange: e => { const m = e.target.value; o.set(m === 'feat' ? { type: 'feat', feat: a.feat || '', plus: a.plus || '' } : { type: 'asi', a: a.a || '', b: m === 'two' ? (a.b || '') : '', two: m === 'two' }); } },
    h('option', { value: 'one', selected: mode === 'one' || null }, '+2 to one'),
    h('option', { value: 'two', selected: mode === 'two' || null }, '+1 to two'),
    h('option', { value: 'feat', selected: mode === 'feat' || null }, o.level === 19 ? 'A feat (Epic Boon)' : 'A feat'));
  let what;
  if (mode === 'feat') {
    const f = (o.feats || []).find(x => x.id === a.feat);
    what = [h('select', { style: 'max-width:220px', onchange: e => set({ feat: e.target.value }) }, h('option', { value: '' }, '(pick a feat)'),
        ...(o.feats || []).map(x => h('option', { value: x.id, selected: x.id === a.feat || null, title: x.prereq ? 'Prerequisite: ' + x.prereq : '' }, x.name + (x.prereq ? ' *' : '')))),
      abSel(a.plus, k => set({ plus: k }), 'no +1'),
      f && !o.compact ? h('details', { class: 'cc-feat', style: 'flex-basis:100%' }, h('summary', null, h('b', null, f.name), f.prereq ? h('span', { class: 'muted small' }, ' · needs ' + f.prereq) : null), (() => { const d = h('div', { class: 'cc-text' }); d.innerHTML = V.itemTextHTML ? V.itemTextHTML(f.text || '') : ''; return d; })()) : null];
  } else what = [abSel(a.a, k => set({ a: k }), '(score)'), mode === 'two' ? abSel(a.b, k => set({ b: k }), '(second)') : null];
  return h('div', { class: 'cc-asi' }, h('b', { class: 'cc-asil' }, `Level ${o.level}`), kind, ...what);
};
// the feats an improvement can be (not the origin feats, nor "Ability Score Improvement" itself)
V.asiFeats = all => all.filter(f => f.kind === 'feat' && !f.parent && !/^\*?(origin|fighting style) feat/i.test(String(f.text || '').trim()) && !/^ability score improvement$/i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name));
})();
