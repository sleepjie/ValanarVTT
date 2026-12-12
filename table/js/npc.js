/* Quick NPC (the Journal's button, GM): a named, statted character in a few clicks — the innkeeper, the guard at the
 * gate, a bandit chief — rather than a blank sheet to fill in. Pick what they are (a 5e stat line, or a 2D6 tier), give
 * them a name (or let the Name Forge make one from the world's own lists of names) and a line about who they are; they
 * go in the Journal's NPCs folder, and a token can go straight onto the scene you're looking at.
 * V.quickNPC() */
'use strict';
(function () {
const { $, h, state } = V;

// 5e: the SRD 5.1 stat lines (AC, hit dice, CR, STR DEX CON INT WIS CHA, what they are)
const FIVE = [
  ['Commoner', 10, '1d8', '0', [10, 10, 10, 10, 10, 10], 'Medium humanoid (any race), any alignment'],
  ['Guard', 16, '2d8+2', '1/8', [13, 12, 12, 10, 11, 10], 'Medium humanoid (any race), any alignment'],
  ['Bandit', 12, '2d8+2', '1/8', [11, 12, 12, 10, 10, 10], 'Medium humanoid (any race), any non-lawful alignment'],
  ['Cultist', 12, '2d8', '1/8', [11, 12, 10, 10, 11, 10], 'Medium humanoid (any race), any non-good alignment'],
  ['Noble', 15, '2d8', '1/8', [11, 12, 11, 12, 14, 16], 'Medium humanoid (any race), any alignment'],
  ['Acolyte', 10, '2d8', '1/4', [10, 10, 10, 10, 14, 11], 'Medium humanoid (any race), any alignment'],
  ['Scout', 13, '3d8+3', '1/2', [11, 14, 12, 11, 13, 11], 'Medium humanoid (any race), any alignment'],
  ['Thug', 11, '5d8+10', '1/2', [15, 11, 14, 10, 10, 11], 'Medium humanoid (any race), any non-good alignment'],
  ['Priest', 13, '5d8+5', '2', [10, 10, 12, 13, 16, 13], 'Medium humanoid (any race), any alignment'],
  ['Bandit captain', 15, '10d8+20', '2', [15, 16, 14, 14, 11, 14], 'Medium humanoid (any race), any non-lawful alignment'],
  ['Knight', 18, '8d8+16', '3', [16, 11, 14, 11, 11, 15], 'Medium humanoid (any race), any alignment'],
  ['Veteran', 17, '9d8+18', '3', [16, 13, 14, 10, 11, 10], 'Medium humanoid (any race), any alignment'],
  ['Mage', 12, '9d8', '6', [9, 14, 11, 17, 12, 11], 'Medium humanoid (any race), any alignment'],
  // spellcasters (the SRD's cult fanatic and druid; the rest in the same spirit)
  ['Apprentice mage', 10, '3d8', '1/4', [10, 10, 10, 14, 10, 11], 'Medium humanoid (any race), any alignment'],
  ['Hedge witch', 11, '4d8+4', '1/2', [10, 12, 13, 12, 15, 11], 'Medium humanoid (any race), any alignment'],
  ['Minstrel', 12, '4d8+4', '1/2', [11, 14, 12, 10, 13, 16], 'Medium humanoid (any race), any alignment'],
  ['Wild sorcerer', 12, '5d8', '1', [9, 14, 11, 10, 12, 17], 'Medium humanoid (any race), any alignment'],
  ['Pact-bound', 12, '5d8+5', '1', [9, 14, 13, 11, 12, 16], 'Medium humanoid (any race), any alignment'],
  ['Cult fanatic', 13, '6d8+6', '2', [11, 14, 12, 10, 13, 14], 'Medium humanoid (any race), any non-good alignment'],
  ['Druid', 11, '5d8+5', '2', [10, 12, 13, 12, 15, 11], 'Medium humanoid (any race), any alignment']
];
// each stat line's class (the sheet's class; '' for none) and its level, from the challenge
const ROLE_CLASS = { Commoner: '', Guard: 'Fighter', Bandit: 'Rogue', Cultist: 'Warlock', Noble: '', Acolyte: 'Cleric', Scout: 'Ranger', Thug: 'Barbarian',
  Priest: 'Cleric', 'Bandit captain': 'Fighter', Knight: 'Paladin', Veteran: 'Fighter', Mage: 'Wizard', 'Apprentice mage': 'Wizard', 'Hedge witch': 'Druid',
  Minstrel: 'Bard', 'Wild sorcerer': 'Sorcerer', 'Pact-bound': 'Warlock', 'Cult fanatic': 'Cleric', Druid: 'Druid' };
const CR_LEVEL = { '0': 1, '1/8': 1, '1/4': 2, '1/2': 3, '1': 4, '2': 5, '3': 6, '4': 7, '5': 8, '6': 9 };
const SAVES = { Artificer: ['con', 'int'], Barbarian: ['str', 'con'], Bard: ['dex', 'cha'], Cleric: ['wis', 'cha'], Druid: ['int', 'wis'], Fighter: ['str', 'con'],
  Monk: ['str', 'dex'], Paladin: ['wis', 'cha'], Ranger: ['str', 'dex'], Rogue: ['dex', 'int'], Sorcerer: ['con', 'cha'], Warlock: ['wis', 'cha'], Wizard: ['int', 'wis'] };
// rolled scores go best first in this order
const PRIORITY = { Artificer: 'int con dex wis cha str', Barbarian: 'str con dex wis cha int', Bard: 'cha dex con wis int str', Cleric: 'wis con str dex cha int',
  Druid: 'wis con dex int cha str', Fighter: 'str con dex wis cha int', Monk: 'dex wis con str int cha', Paladin: 'str cha con wis dex int',
  Ranger: 'dex wis con str int cha', Rogue: 'dex con int wis cha str', Sorcerer: 'cha con dex wis int str', Warlock: 'cha con dex wis int str', Wizard: 'int con dex wis cha str', '': 'con str dex wis cha int' };
const SKILLS = { Barbarian: 'athletics intimidation', Bard: 'performance persuasion deception', Cleric: 'insight religion', Druid: 'nature survival', Fighter: 'athletics perception',
  Monk: 'acrobatics stealth', Paladin: 'athletics persuasion', Ranger: 'perception stealth survival', Rogue: 'stealth sleight_of_hand perception deception',
  Sorcerer: 'arcana deception', Warlock: 'arcana intimidation', Wizard: 'arcana history', Artificer: 'arcana investigation', '': 'perception' };
// what each carries (the SRD's cards, by name; ×n: how many)
const KIT = {
  '': ['Club', 'Clothes, common', 'Pouch'],
  Barbarian: ['Greataxe', 'Handaxe×2', 'Javelin×4', "Explorer's Pack"],
  Bard: ['Leather Armor', 'Rapier', 'Dagger', 'Lute', "Entertainer's Pack"],
  Cleric: ['Scale Mail', 'Mace', 'Shield', 'Amulet', "Priest's Pack"],
  Druid: ['Leather Armor', 'Shield', 'Scimitar', 'Sprig of mistletoe', "Explorer's Pack"],
  Fighter: ['Chain Mail', 'Longsword', 'Shield', 'Crossbow, light', 'Crossbow bolt×20', "Dungeoneer's Pack"],
  Monk: ['Shortsword', 'Dart×10', "Explorer's Pack"],
  Paladin: ['Chain Mail', 'Longsword', 'Shield', 'Javelin×5', 'Emblem', "Priest's Pack"],
  Ranger: ['Scale Mail', 'Shortsword×2', 'Longbow', 'Arrow×20', "Explorer's Pack"],
  Rogue: ['Leather Armor', 'Shortsword', 'Dagger×2', 'Shortbow', 'Arrow×20', "Thieves' Tools", "Burglar's Pack"],
  Sorcerer: ['Crossbow, light', 'Crossbow bolt×20', 'Dagger×2', 'Crystal', "Explorer's Pack"],
  Warlock: ['Leather Armor', 'Crossbow, light', 'Crossbow bolt×20', 'Dagger×2', 'Orb', "Scholar's Pack"],
  Wizard: ['Quarterstaff', 'Component pouch', 'Spellbook', 'Dagger', "Scholar's Pack"],
  Artificer: ['Studded Leather Armor', 'Crossbow, light', 'Crossbow bolt×20', "Thieves' Tools", "Dungeoneer's Pack"]
};
const ROLE_KIT = { Noble: ['Clothes, fine', 'Signet ring', 'Rapier'], Guard: ['Spear', 'Chain Shirt', 'Shield'], Knight: ['Plate Armor', 'Greatsword'], Thug: ['Club', 'Leather Armor'], Scout: ['Leather Armor', 'Longbow', 'Arrow×20', 'Shortsword×2'] };
// how each class casts: full, half, pact; and the spells it reaches for first (the SRD's names), the rest from its own list
const CASTER = { Bard: 'full', Cleric: 'full', Druid: 'full', Sorcerer: 'full', Wizard: 'full', Paladin: 'half', Ranger: 'half', Artificer: 'half', Warlock: 'pact' };
const LIKES = {
  Bard: ['Vicious Mockery', 'Minor Illusion', 'Healing Word', 'Charm Person', 'Thunderwave', 'Suggestion', 'Hold Person', 'Hypnotic Pattern', 'Dimension Door', 'Greater Invisibility'],
  Cleric: ['Sacred Flame', 'Guidance', 'Spare the Dying', 'Bless', 'Cure Wounds', 'Guiding Bolt', 'Shield of Faith', 'Hold Person', 'Spiritual Weapon', 'Spirit Guardians', 'Revivify', 'Banishment', 'Guardian of Faith', 'Flame Strike'],
  Druid: ['Produce Flame', 'Shillelagh', 'Druidcraft', 'Entangle', 'Healing Word', 'Thunderwave', 'Moonbeam', 'Barkskin', 'Call Lightning', 'Plant Growth', 'Ice Storm', 'Insect Plague'],
  Sorcerer: ['Fire Bolt', 'Ray of Frost', 'Light', 'Mage Hand', 'Magic Missile', 'Shield', 'Burning Hands', 'Scorching Ray', 'Misty Step', 'Fireball', 'Haste', 'Greater Invisibility', 'Cone of Cold'],
  Wizard: ['Fire Bolt', 'Mage Hand', 'Light', 'Prestidigitation', 'Magic Missile', 'Shield', 'Mage Armor', 'Detect Magic', 'Misty Step', 'Hold Person', 'Fireball', 'Counterspell', 'Fly', 'Greater Invisibility', 'Ice Storm', 'Cone of Cold'],
  Warlock: ['Eldritch Blast', 'Minor Illusion', 'Hex', 'Armor of Agathys', 'Hellish Rebuke', 'Darkness', 'Misty Step', 'Hold Person', 'Counterspell', 'Fear', 'Dimension Door', 'Banishment'],
  Paladin: ['Bless', 'Cure Wounds', 'Shield of Faith', 'Command', 'Find Steed', 'Lesser Restoration', 'Aid', 'Revivify', 'Crusader\u2019s Mantle'],
  Ranger: ['Hunter\u2019s Mark', 'Cure Wounds', 'Fog Cloud', 'Pass without Trace', 'Lesser Restoration', 'Spike Growth', 'Lightning Arrow'],
  Artificer: ['Mending', 'Fire Bolt', 'Cure Wounds', 'Faerie Fire', 'Heat Metal', 'Web', 'Haste']
};
// the highest spell level a caster has at a level, and how many cantrips and spells of each level go on the sheet
function spellPlan(cls, lv) {
  const how = CASTER[cls]; if (!how) return null;
  const top = how === 'full' ? Math.min(9, Math.ceil(lv / 2)) : how === 'pact' ? Math.min(5, Math.ceil(lv / 2)) : lv < 2 ? 0 : Math.min(5, Math.ceil((lv - 1) / 4));
  const cantrips = how === 'half' ? (cls === 'Artificer' ? 2 : 0) : lv >= 10 ? 4 : lv >= 4 ? 3 : 2;
  const per = l => l === top ? 1 : l === 1 ? 3 : 2;
  return { top, cantrips, per };
}
// 2D6: tiers (hit points, armour, the attributes on the 0–6 dots)
const TWO = [
  ['Bystander', 4, 0, 1, 'Someone in the way: a farmer, a clerk, a child.'],
  ['Minion', 6, 0, 1, 'Goes down in a hit or two.'],
  ['Soldier', 12, 1, 2, 'Trained and armed: a guard, a bandit, a sailor.'],
  ['Veteran', 18, 2, 3, 'Has seen fighting and lived.'],
  ['Elite', 24, 3, 4, 'A captain, a duellist, a mage of some power.'],
  ['Boss', 36, 4, 5, 'The one the party came for.']
];
const ABIL = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'];
const HIT_DIE = { Barbarian: 12, Fighter: 10, Paladin: 10, Ranger: 10, Sorcerer: 6, Wizard: 6 };   // the rest d8
// a line about who someone is, for the prompt (and the ✦ button): a different one each time
const WHO = ['Runs the ferry and charges double after dark', 'Lost a brother to the mines and blames the foreman', 'Sells maps that are almost right',
  'Three weeks from paying off a debt to the wrong people', 'Collects teeth, and will explain why if asked', 'Owes the temple a favour they can’t repay',
  'Writes letters for those who can’t, and reads them all twice', 'Was a soldier once; won’t say for which side', 'Keeps bees, and tells them everyone’s secrets',
  'Waters down the ale, but only for strangers', 'Engaged to someone in the next town, and someone in this one', 'Swears the old well is haunted, and is right',
  'Trades rumours for drinks, half of them invented', 'Inherited a shop they don’t want and a rival who does', 'Never sits with their back to a door',
  'Learning to read from a stolen book', 'Pays the watch to look the other way on market days', 'Lost an eye to a wolf and hunts nothing else now',
  'Keeps a ledger of every slight against them', 'Hiding a deserter in the cellar', 'Sings beautifully and won’t do it for coin',
  'Was promised a title by a lord who has since died', 'Feeds the stray dogs and knows each one by name', 'Brews a cough cure that works suspiciously well',
  'The only witness to a crime nobody has reported', 'Smells of smoke however often they wash', 'Speaks four languages and pretends to speak none',
  'Owes a hag a favour, due at midsummer', 'Wants to leave town but can’t sell the house', 'Thinks the party are the people they were warned about',
  'Remembers the flood, and the bargain that ended it', 'Carves little wooden saints and leaves them on doorsteps', 'Keeps a sword they’ve never drawn',
  'The guild’s best forger and its worst gambler', 'Lies about where they were born, badly', 'Wants revenge on the merchant who sold them a cursed ring',
  'Runs the dice game behind the stables', 'Has a sister in the city watch and uses it shamelessly', 'Tells fortunes, and is now and then alarmingly right',
  'Hasn’t slept properly since the comet', 'Jilted at the altar, and still wears the ring', 'Guards a gate nobody remembers the reason for',
  'Collecting names to have the mayor thrown out', 'Hoards salt, sure a siege is coming', 'Took the blame for a friend’s theft and is still owed for it',
  'Grows the best pears in the valley and guards them with a crossbow', 'The last of an old family, and acts like it', 'Lost their nerve when a dragon passed overhead',
  'Pays in old coins from a kingdom that’s gone', 'Quietly in love with the innkeeper’s widow', 'Knows a way through the marsh, for a price',
  'Sends money home to a family who think they’re dead', 'Cured of the plague by a stranger, and wants to find them', 'Keeps the keys to the crypt and wishes they didn’t',
  'Plays both sides of a feud between two families', 'Ran from a monastery with its most precious relic', 'Far more frightened than they look',
  'Brags about a monster they never saw', 'Bought a title and dreads anyone checking', 'Apprenticed to a wizard who vanished mid-sentence',
  'Mends nets by day and smuggles by night', 'Has been banned from every tavern but one', 'Believes the king is an impostor, and has proof (it’s a drawing)'];
const someone = () => WHO[Math.floor(Math.random() * WHO.length)];
const SHORT2 = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const mod = v => Math.floor((v - 10) / 2);
function rollDice(expr) {   // "5d8+10" → a roll; avg when asked
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr); if (!m) return 1;
  let t = +(m[3] || 0); for (let i = 0; i < +m[1]; i++) t += 1 + Math.floor(Math.random() * +m[2]);
  return Math.max(1, t);
}
const average = expr => { const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(expr); return m ? Math.max(1, Math.floor(+m[1] * (+m[2] + 1) / 2) + +(m[3] || 0)) : 1; };

// ───────── names: the Name Forge (the site's, from the wiki's "Common Names of …" pages), or a plain fallback ─────────
let forge = null;
function loadForge() {
  if (forge) return forge;
  forge = (async () => {
    if (!window.ValanarNames) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/app/names.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const j = await fetch('/api/site/wiki', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : { pages: [] });
    const pages = (j.pages || []).map(p => Object.assign({ folders: String(p.folder || '').split('/').filter(Boolean) }, p));
    const N = window.ValanarNames({ h, toast: V.toast, pages: () => pages, data: () => ({ markers: [], nations: [] }), typeOf: () => null, nationOfMarker: () => '', wikiHref: () => '#' });
    return N;
  })().catch(() => null);
  return forge;
}
const SYL = { a: ['Al', 'Bran', 'Cor', 'Da', 'El', 'Fen', 'Gar', 'Hal', 'Is', 'Jor', 'Kel', 'Lu', 'Mar', 'Ned', 'Os', 'Per', 'Ro', 'Sev', 'Tor', 'Ul', 'Var', 'Wil', 'Bo', 'Dre', 'Mi', 'Ta'],
  b: ['ric', 'win', 'a', 'en', 'ar', 'mund', 'is', 'o', 'eth', 'yn', 'ard', 'old', 'ia', 'ek', 'an', 'rad', 'mir', 'na', 'ka', 'helm'] };
const pick = a => a[Math.floor(Math.random() * a.length)];
const plainName = () => pick(SYL.a) + pick(SYL.b) + ' ' + pick(SYL.a) + pick(['wood', 'son', 'ley', 'mere', 'ford', 'ov', 'ek', 'ard', 'holt', 'brook']);

V.quickNPC = async function () {
  if (!V.isGM()) return;
  const c = state.camp, mode = c.mode === '2d6' ? '2d6' : '5e';
  const sheets = Object.entries(c.sheets || {}).filter(([, v]) => v.mode === mode);
  const sheet = (($('#newSheet') && $('#newSheet').value && (c.sheets[$('#newSheet').value] || {}).mode === mode) ? $('#newSheet').value : (sheets[0] || [])[0]) || (mode === '2d6' ? '2d6' : 'dnd5e');
  const kinds = mode === '2d6' ? TWO : FIVE;
  const modal = $('#modal'), close = () => { modal.hidden = true; modal.replaceChildren(); };
  const remembered = V.store.get('vtt-npc-last', {});
  const was = kinds.findIndex(k => k[0] === remembered.kind);
  let kind = was >= 0 ? was : mode === '2d6' ? 2 : 1;
  const name = h('input', { type: 'text', placeholder: 'Their name', style: 'flex:1', value: '' });
  const who = h('textarea', { rows: 3, placeholder: '“' + someone() + '”', style: 'width:100%;resize:vertical' });
  const people = h('select', { title: 'Whose names to forge from (the wiki’s “Common Names of …” pages)', style: 'max-width:46%' }, h('option', { value: '' }, 'Names: anyone'));
  const sex = h('select', { title: 'A man’s or a woman’s name' }, h('option', { value: '' }, 'Either'), h('option', { value: 'm' }, 'Man'), h('option', { value: 'f' }, 'Woman'));
  let PEOPLE = [];
  const roll = async () => {
    const N = await loadForge();
    const p = PEOPLE[+people.value];
    let nm = '';
    try {
      if (N && p) nm = (N.forgePeople(p, sex.value || 'any', 1)[0] || {}).name || '';
      else if (N && PEOPLE.length) { const q = pick(PEOPLE); nm = (N.forgePeople(q, sex.value || 'any', 1)[0] || {}).name || ''; }
    } catch (e) { nm = ''; }
    name.value = nm || plainName();
  };
  loadForge().then(N => {
    if (!N) return;
    try { PEOPLE = N.people(); } catch (e) { PEOPLE = []; }
    PEOPLE.forEach((p, i) => people.append(h('option', { value: i, selected: remembered.people === p.key || null }, `${p.race} · ${p.nation}`)));
    if (!name.value) roll();
  });
  const hpOut = h('b'), statLine = h('div', { class: 'npcstats' });
  // hit points: with a class, its hit die at their level (the most at 1st, then the average or a roll) plus their
  // Constitution each level; without one, the stat line's hit dice with their Constitution
  const hpNow = () => {
    const a = finalAbil(), cm = mod(a[2]), cls = clsSel.value, lv = Math.max(1, Math.min(20, +lvIn.value || 1)), sg = n => n ? (n > 0 ? '+' : '') + n : '';
    if (cls) {
      const d = HIT_DIE[cls] || 8, expr = `${lv}d${d}${sg(cm * lv)}`;
      if (rolled != null) return { v: rolled, expr, how: 'rolled' };
      return { v: Math.max(1, d + cm) + (lv - 1) * Math.max(1, Math.floor(d / 2) + 1 + cm), expr, how: 'avg' };
    }
    const m = /^(\d+)d(\d+)/.exec(kinds[kind][2] || '1d8') || [0, 1, 8], n = +m[1], dd = +m[2], expr = `${n}d${dd}${sg(cm * n)}`;
    if (rolled != null) return { v: rolled, expr, how: 'rolled' };
    return { v: Math.max(1, Math.floor(n * (dd + 1) / 2) + cm * n), expr, how: 'avg' };
  };
  const rollHit = () => {
    const a = finalAbil(), cm = mod(a[2]), cls = clsSel.value, lv = Math.max(1, Math.min(20, +lvIn.value || 1)), r = d => 1 + Math.floor(Math.random() * d);
    if (cls) { const d = HIT_DIE[cls] || 8; let t = Math.max(1, d + cm); for (let l = 2; l <= lv; l++) t += Math.max(1, r(d) + cm); return t; }
    const m = /^(\d+)d(\d+)/.exec(kinds[kind][2] || '1d8') || [0, 1, 8]; let t = 0; for (let i = 0; i < +m[1]; i++) t += r(+m[2]); return Math.max(1, t + cm * +m[1]);
  };
  let rolled = null, scores = null;   // scores: rolled 3d6+2 (in ABIL order), or null for the stat line's own
  // 5e: the race and class (from the Features: the SRD and the GM's books), the level, their kit and spells
  if (mode === '5e') await Promise.all([V.loadFeatures().catch(() => null), V.loadSpells ? V.loadSpells().catch(() => null) : null]);
  // the rules: 2014 or 2024 (the campaign's, unless picked here); races, classes, subclasses, features and spells all from that edition
  let ed = mode === '5e' && V.edition ? V.edition() : '';
  let feats = [], RACES = [], CLASSES = [];
  const raceSel = h('select', { title: 'Their people: the racial traits go on the sheet', style: 'flex:1', onchange: () => draw() });
  const clsSel = h('select', { title: 'The class on their sheet (its features at their level go on too)', style: 'flex:1', onchange: () => { subPicked = null; rolled = null; spellsPicked = null; asi = {}; for (const k of Object.keys(picks)) if (/\|(abil|exp)$/.test(k)) delete picks[k]; if (scores) scores = arrange(scores.slice().sort((a, b) => b - a)); draw(); } });
  const useEdition = () => {
    feats = mode === '5e' && V.allFeatures ? V.allFeatures(ed) : [];
    RACES = [...new Set(feats.filter(f => f.kind === 'race').flatMap(f => f.races || []))].sort();
    CLASSES = [...new Set(feats.filter(f => f.kind === 'class' && f.cls).map(f => f.cls))].sort();
    const r = raceSel.value || remembered.race, c = clsSel.value;
    raceSel.replaceChildren(h('option', { value: '' }, 'Race: none'), ...RACES.map(x => h('option', { value: x, selected: x === r || null }, x)));
    clsSel.replaceChildren(h('option', { value: '' }, 'Class: none'), ...CLASSES.map(x => h('option', { value: x, selected: x === c || null }, x)));
    if (!RACES.includes(r)) raceSel.value = '';
  };
  useEdition();
  // (the switch only when the campaign uses both editions; otherwise its one)
  const edSeg = mode === '5e' && V.editionMode && V.editionMode() === 'both' ? h('div', { class: 'seg npced', title: 'The rules they’re made by: 2014 (the SRD 5.1, PHB 2014, Xanathar’s, Tasha’s…) or 2024 (the 2024 Player’s Handbook and since)' },
    ...['2014', '2024'].map(k => h('button', { class: ed === k ? 'on' : null, onclick: e => {
      ed = k; for (const b of e.currentTarget.parentNode.children) b.classList.toggle('on', b === e.currentTarget);
      subPicked = null; dropped.clear(); added.length = 0; asi = {}; useEdition(); draw(); } }, k + ' rules'))) : null;
  const lvIn = h('input', { type: 'number', min: 1, max: 20, value: 1, style: 'width:64px', title: 'Their level', oninput: () => { rolled = null; spellsPicked = null; draw(); } });
  const level = () => Math.max(1, Math.min(20, +lvIn.value || 1));
  // the subclass, once they're of a level to have one: the SRD's by default, or any the GM's books add (or none)
  const subsOf = cls => [...new Set(feats.filter(f => f.kind === 'class' && f.cls === cls && f.sub).map(f => f.sub))];
  const subLevel = cls => Math.min(...feats.filter(f => f.kind === 'class' && f.cls === cls && f.sub).map(f => f.level || 99), 99);
  const subSel = h('select', { title: 'Their subclass: its features at their level go on too', style: 'flex:1', onchange: () => { subPicked = subSel.value; draw(); } });
  let subPicked = null;   // null: the default (the SRD's); '' none
  const fillSubs = () => {
    const cls = clsSel.value, subs = subsOf(cls), can = cls && subs.length && (+lvIn.value || 1) >= subLevel(cls);
    subSel.hidden = !can;
    if (!can) { subSel.replaceChildren(); return ''; }
    const want = subPicked == null ? (subs.find(x => feats.some(f => f.sub === x && /^srd(52)?f:/.test(String(f.id || '')))) || subs[0]) : subPicked;
    subSel.replaceChildren(h('option', { value: '' }, 'Subclass: none'), ...subs.map(x => h('option', { value: x, selected: x === want || null }, x)));
    subSel.value = subs.includes(want) ? want : '';
    return subSel.value;
  };
  // their features: everything their race, class, subclass and level give, each one ticked; untick to leave one off,
  // or add any other feature from the list
  const dropped = new Set(), added = [];
  const featList = h('div', { class: 'npcfeats' });
  const featKey = f => f.id || f.name;
  const baseFeatures = () => {
    if (!V.featuresFor) return [];
    const lv = Math.max(1, Math.min(20, +lvIn.value || 1)), cls = clsSel.value, sub = subSel.hidden ? '' : subSel.value;
    const key = f => f.id || f.name;
    if (!subCards.has(cls + '|' + sub)) subCards.clear();
    return V.featuresFor({ class: cls, base_level: lv, race: raceSel.value }, ed)
      .concat(sub ? feats.filter(f => f.kind === 'class' && f.cls === cls && f.sub === sub && !f.parent && (f.level || 1) <= lv && !(f.name === f.sub)).sort((a, b) => (a.level || 0) - (b.level || 0)) : [])
      .filter(f => !/^(ability score improvements?|epic boon)$/i.test(f.name))
      // the feature where the subclass is picked: the subclass, once there is one ("Primal Path: Path of the Berserker")
      .flatMap(f => !V.isSubclassChoice(f, feats) ? [f] : sub ? [subCards.get(key(f)) || subCards.set(key(f), V.subclassCard(f, sub, feats)).get(key(f))] : []);
  };
  const subCards = new Map();
  // their Ability Score Improvements (level → +2, +1/+1 or a feat), picked for them to start with
  let asi = {};
  const asiLevels = () => clsSel.value ? V.asiLevels(clsSel.value, level()) : [];
  // the scores: the stat line's (or rolled), with their race's increases (and any it lets them choose), then each improvement
  const picks = {}, pickGet = k => picks[k], pickSet = (k, v) => { picks[k] = v; };
  const raceAdd = () => V.raceBonus(raceSel.value, ed, V.picksResult(baseFeatures().filter(f => f.kind === 'race').map(f => ({ f, picks: V.featurePicks(f, level(), ed) })), pickGet).abilities);
  const scoresAt = upTo => {
    const a = abil(), r = mode === '5e' ? raceAdd() : {}, v = {};
    SHORT2.forEach((k, i) => { v[k] = a[i] + (r[k] || 0); });
    for (const l of asiLevels()) if (upTo == null || l < upTo) V.asiAdd(v, asi[l]);
    return v;
  };
  const finalAbil = () => { if (mode !== '5e') return abil(); const v = scoresAt(); return SHORT2.map(k => v[k]); };
  const fillAsi = () => V.fillAsi(asi, asiLevels(), clsSel.value, l => scoresAt(l));
  const fname = f => V.featureShortName ? V.featureShortName(f) : f.name;
  const addSel = h('select', { title: 'Give them any other feature: a feat, an option, another class’s feature', onchange: e => {
    const f = feats.find(x => featKey(x) === e.target.value); e.target.value = '';
    if (f && !added.includes(f)) { added.push(f); dropped.delete(featKey(f)); drawFeats(); } } });
  const proficient = () => [...new Set((SKILLS[clsSel.value] || SKILLS['']).split(' ').concat(V.picksResult(itemsNow(), pickGet).skills))];
  const ctx = { proficient, get cls() { return clsSel.value; }, likes: [] };
  const itemsNow = () => { const base = baseFeatures(); return base.concat(added.filter(f => !base.includes(f))).filter(f => !dropped.has(featKey(f))).map(f => ({ f, picks: V.featurePicks(f, level(), ed) })); };
  const drawFeats = () => {
    if (mode !== '5e') return;
    const base = baseFeatures(), all = base.concat(added.filter(f => !base.includes(f)));
    const lv = level();
    ctx.likes = LIKES[clsSel.value] || [];
    fillAsi();
    const asiFeats = V.asiFeats(feats);
    const asiBox = asiLevels().length ? h('div', { class: 'npcasi' }, h('div', { class: 'muted small' }, 'Ability Score Improvements'),
      ...asiLevels().map(l => V.asiEditor({ level: l, a: asi[l], feats: asiFeats, compact: true, set: x => { asi[l] = x; rolled = null; draw(); } }))) : null;
    featList.replaceChildren(asiBox || '', ...(all.length ? all.flatMap(f => {
      const off = dropped.has(featKey(f));
      const row = h('label', { class: 'npcfeat', title: (f.text || '').slice(0, 400) },
        h('input', { type: 'checkbox', checked: !off || null, onchange: e => { e.target.checked ? dropped.delete(featKey(f)) : dropped.add(featKey(f)); draw(); } }),
        h('span', null, fname(f)), h('small', null, f.kind === 'race' ? 'race' : f.sub ? f.sub.replace(/\s*\(.*\)$/, '') + ' ' + f.level : f.kind === 'class' ? (f.cls + ' ' + (f.level || '')) : f.kind));
      const ps = off ? [] : V.featurePicks(f, lv, ed);
      if (!ps.length) return [row];
      // what it asks them to pick (a fighting style, Expertise, a language…): picked for them, to change as you like
      return [row, V.picksBox({ items: [{ f, picks: ps, title: ' ' }], get: pickGet, set: pickSet, ctx, auto: true, onchange: () => { if (f.kind === 'race' || ps.some(p => p.type === 'skill')) draw(); } })];
    }) : [h('span', { class: 'muted small' }, 'No features: pick a race or a class.')]));
    const have = new Set(all.map(featKey));
    addSel.replaceChildren(h('option', { value: '' }, '+ Add a feature…'),
      ...['feat', 'option', 'class', 'race'].map(k => { const list = feats.filter(f => (f.kind === k || (k === 'option' && f.parent)) && !have.has(featKey(f))).sort((a, b) => fname(a).localeCompare(fname(b)));
        return list.length ? h('optgroup', { label: { feat: 'Feats', option: 'Options (styles, invocations…)', class: 'Class features', race: 'Racial traits' }[k] }, ...list.slice(0, 400).map(f => h('option', { value: featKey(f) }, fname(f) + (f.cls ? ` (${f.cls}${f.level ? ' ' + f.level : ''})` : '')))) : null; }).filter(Boolean));
  };
  // what goes on the sheet: each feature (its picks as cards of their own, or written on it), and what the picks give
  const sheetPlan = () => V.picksResult(itemsNow(), pickGet);
  const kitBox = h('input', { type: 'checkbox', checked: remembered.kit !== false || null });
  const spellBox = h('input', { type: 'checkbox', checked: remembered.spells !== false || null, onchange: () => drawSpells() });
  // their spells: picked for them (a caster's favourites first), or chosen here from their class's list
  let spellsPicked = null, spellOpen = false;
  const spellArea = h('div', { class: 'npcspells' });
  const castPlan = () => { const a = finalAbil(), ab = V.CASTING_ABILITY && V.CASTING_ABILITY[clsSel.value]; return V.spellPlanFor ? V.spellPlanFor(clsSel.value, +lvIn.value || 1, ab ? mod(a[SHORT2.indexOf(ab)]) : 0) : null; };
  function drawSpells() {
    if (mode !== '5e') return;
    const plan = castPlan();
    if (!spellBox.checked || !plan || !(plan.cantrips || plan.total)) { spellArea.replaceChildren(); return; }
    if (!spellOpen) { spellArea.replaceChildren(h('button', { class: 'btn sm', onclick: async () => { await V.loadSpells().catch(() => null); spellOpen = true; drawSpells(); } },
      spellsPicked ? `${spellsPicked.length} spells chosen: change…` : 'Choose their spells…'), h('span', { class: 'muted small' }, spellsPicked ? '' : '  (or they’re picked for them)')); return; }
    if (!spellsPicked) spellsPicked = V.autoSpells(clsSel.value, plan, ed, LIKES[clsSel.value]);
    spellArea.replaceChildren(V.spellPicker({ cls: clsSel.value, plan, ed, picked: spellsPicked, likes: LIKES[clsSel.value], onchange: list => { spellsPicked = list; } }));
  }
  const fitRole = () => { const k = kinds[kind], c = ROLE_CLASS[k[0]] || ''; clsSel.value = CLASSES.includes(c) ? c : ''; lvIn.value = CR_LEVEL[k[3]] || 1; };
  // rolled scores, best to the class's own: [str, dex, con, int, wis, cha]
  const arrange = sorted => { const order = (PRIORITY[clsSel.value] || PRIORITY['']).split(' '), out = []; order.forEach((a, i) => { out[SHORT2.indexOf(a)] = sorted[i]; }); return out; };
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  const rollScores = () => { let set; do { set = Array.from({ length: 6 }, () => d6() + d6() + d6() + 2); } while (set.reduce((a, b) => a + b, 0) / 6 < 12); scores = arrange(set.sort((a, b) => b - a)); rolled = null; draw(); };
  const abil = () => scores || kinds[kind][4];
  const draw = () => {
    const k = kinds[kind];
    if (mode === '5e') { fillSubs(); drawFeats(); }
    if (mode === '2d6') { statLine.textContent = `${k[1]} HP · armour ${k[2]} · attributes about ${k[3]} · ${k[4]}`; return; }
    const H = hpNow(), hp = H.v, a = finalAbil(), sp = V.spellPlanFor ? V.spellPlanFor(clsSel.value, +lvIn.value || 1, mod(a[ABIL.indexOf(({ int: 'intelligence', wis: 'wisdom', cha: 'charisma' })[V.CASTING_ABILITY[clsSel.value]] || 'charisma')])) : spellPlan(clsSel.value, +lvIn.value || 1);
    const chip = (lab, v, sub) => h('div', { class: 'npcchip' }, h('span', null, lab), h('b', null, v), sub ? h('small', null, sub) : null);
    statLine.replaceChildren(
      h('div', { class: 'npcchips' }, chip('AC', k[1]), chip('HP', hp, (H.how === 'rolled' ? 'rolled ' : 'avg ') + H.expr), chip('CR', k[3]), chip('Level', +lvIn.value || 1, clsSel.value || 'no class')),
      h('div', { class: 'npcabs' + (scores ? ' rolled' : '') }, ...ABIL.map((ab, i) => h('div', { class: 'npcab' }, h('span', null, ab.slice(0, 3).toUpperCase()), h('b', null, a[i]), h('small', null, (mod(a[i]) >= 0 ? '+' : '') + mod(a[i]))))),
      h('div', { class: 'npccast muted small' }, (scores ? 'Rolled 3d6+2, the best to their class’s abilities' : 'The stat line’s own scores') + (raceSel.value || asiLevels().length ? `, with ${[raceSel.value ? 'their race’s increases' : '', asiLevels().length ? 'their improvements' : ''].filter(Boolean).join(' and ')}. ` : '. '),
        sp && (sp.top || sp.cantrips) ? `Casts ${sp.cantrips ? sp.cantrips + ' cantrips and ' : ''}${sp.total ? sp.total + ' spells ' : 'spells '}up to level ${sp.top}.` : clsSel.value ? 'No spells at this level.' : ''));
    drawSpells();
  };
  const kindSel = h('select', { style: 'width:100%', title: 'Their stat line: its AC, hit dice and scores (and a class and level to go with it)', onchange: e => { kind = +e.target.value; rolled = null; scores = null; fitRole(); draw(); } },
    ...kinds.map((k, i) => h('option', { value: i, selected: i === kind || null }, mode === '2d6' ? `${k[0]} (${k[1]} HP, armour ${k[2]})` : `${k[0]} (CR ${k[3]}, AC ${k[1]})`)));
  const rollHP = mode === '5e' ? h('button', { class: 'btn sm', title: 'Roll their hit points rather than taking the average: their hit die each level (the most at 1st), with their Constitution', onclick: () => { rolled = rollHit(); draw(); } }, '🎲 Roll HP') : null;
  const avgHP = mode === '5e' ? h('button', { class: 'btn sm', title: 'The average hit points again', onclick: () => { rolled = null; draw(); } }, 'Average') : null;
  const rollAb = mode === '5e' ? h('button', { class: 'btn sm', title: 'Roll their ability scores, 3d6+2 each (a set averaging under 12 is rolled again), the best to their class’s own', onclick: rollScores }, '🎲 Roll stats') : null;
  const resetAb = mode === '5e' ? h('button', { class: 'btn sm', title: 'Back to the stat line’s own scores', onclick: () => { scores = null; draw(); } }, 'Stat line') : null;
  if (mode === '5e') fitRole();
  const canPlace = !!state.scene;
  const place = h('input', { type: 'checkbox', checked: canPlace && remembered.place !== false || null, disabled: !canPlace || null });
  const hidden = h('input', { type: 'checkbox', checked: remembered.hidden || null, disabled: !canPlace || null });
  const known = h('input', { type: 'checkbox', checked: remembered.known !== false || null, disabled: !canPlace || null });
  const openIt = h('input', { type: 'checkbox', checked: remembered.open || null });
  // their picture: their portrait in the Journal, and their token's face (framed for them) when one is placed
  let portrait = null;
  const pic = h('div', { class: 'npcpic', title: 'Their portrait: click to choose one (or drop a picture here)', tabindex: 0,
    onclick: e => { if (e.target.closest('button')) return; V.pickImage(url => { portrait = url; drawPic(); }); },
    onkeydown: e => { if (e.key === 'Enter') V.pickImage(url => { portrait = url; drawPic(); }); },
    ondragover: e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); pic.classList.add('over'); } },
    ondragleave: () => pic.classList.remove('over'),
    ondrop: async e => {
      e.preventDefault(); pic.classList.remove('over');
      const f = [...e.dataTransfer.files].find(x => /^image\/(png|jpeg|webp|gif)$/.test(x.type)); if (!f) return V.toast('A PNG, JPG, WebP or GIF', true);
      try { portrait = await V.upload(f); drawPic(); } catch (err) { V.toast(err.message, true); }
    } });
  const drawPic = () => {
    pic.classList.toggle('has', !!portrait);
    pic.style.backgroundImage = portrait ? `url("${portrait}")` : '';
    pic.replaceChildren(...(portrait ? [h('button', { class: 'btn sm npcpicx', title: 'No picture', onclick: () => { portrait = null; drawPic(); } }, '×')]
      : [h('span', { class: 'npcpicic', html: '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m4 17.5 5-5 4 4 2.5-2.5 4.5 4.5"/></svg>' }),
        h('b', null, 'Add a portrait'), h('span', null, 'Click to choose one, or drop a picture here')]));
  };
  drawPic();
  const make = async () => {
    const k = kinds[kind], nm = name.value.trim() || plainName();
    V.store.set('vtt-npc-last', { kind: k[0], people: PEOPLE[+people.value] ? PEOPLE[+people.value].key : '', place: place.checked, hidden: hidden.checked, known: known.checked, open: openIt.checked,
      race: raceSel.value, kit: kitBox.checked, spells: spellBox.checked });
    go.disabled = true; go.textContent = 'Making them…';
    try {
      let cid, set = { character_name: nm };
      if (mode === '5e') {
        cid = await make5e(nm, k);
        set = { hp: hpNow().v };
      } else {
      const r = await V.op({ t: 'char.create', char: { name: nm, sheet } });
      cid = r && r.op && r.op.char && r.op.char.id; if (!cid) throw new Error('No character made');
      // the stats on the sheet
      if (mode === '2d6') {
        Object.assign(set, { hp: k[1], hp_max: k[1], armour: k[2], level: Math.max(1, kind), notes: who.value.trim() || k[4] });
        SHORT2.forEach(a => { set[a] = k[3]; });
      } else {
        const hp = rolled == null ? average(k[2]) : rolled;
        Object.assign(set, { is_npc: 1, npc_type: who.value.trim() ? who.value.trim() : k[5], npc_ac: k[1], npc_actype: '', npc_hp: hp, npc_hp_max: hp, npc_hp_hit_dice: k[2], npc_challenge: k[3],
          hp, hp_max: hp, ac: k[1], npc_speed: '30 ft.', npc_languages: 'Common' });
        ABIL.forEach((a, i) => { set[a] = k[4][i]; set['npc_' + a] = k[4][i]; });
        if (who.value.trim()) set.npc_traits = who.value.trim();
      }
      await V.send({ t: 'charAttrs', char: cid, set });
      }
      // in the Journal's NPCs folder
      let f = (c.charFolders || []).find(x => /^npcs?$/i.test(x.name));
      if (!f) { await V.op({ t: 'folders.set', folders: (c.charFolders || []).concat([{ id: 'npcs', name: 'NPCs' }]) }).catch(() => null); f = { id: 'npcs' }; }
      await V.op({ t: 'char.update', id: cid, patch: portrait ? { folder: f.id, avatar: portrait } : { folder: f.id } }).catch(() => null);
      let img = null;
      if (portrait && V.charTokenImg) { const ch = (state.camp.characters || []).find(x => x.id === cid); img = await V.charTokenImg(Object.assign({}, ch, { avatar: portrait })).catch(() => portrait); }
      // a token on the scene, in the middle of the view
      if (place.checked && state.scene) {
        const p = V.viewCenter(), g = V.grid ? V.grid() : null;
        const [x, y] = window.Geom && g ? Geom.snap(g, p.x, p.y, 1) : [p.x, p.y];
        const hpv = +set.hp || 1;
        const tr = await V.op({ t: 'token.create', scene: state.scene.id, token: { name: nm, sheet: cid, img: img || undefined, x, y, size: 1, layer: hidden.checked ? 'gm' : (state.layer === 'gm' ? 'gm' : 'tokens'), known: known.checked, hp: { v: hpv, max: hpv } } }).catch(() => null);
        if (tr && tr.op && tr.op.token && V.setSel) V.setSel([tr.op.token.id]);
      }
      close();
      V.toast(`${nm} is in the Journal (NPCs).`);
      if (openIt.checked) V.openSheet(cid);
    } catch (e) { V.toast('Couldn’t make them: ' + (e.message || e), true); go.disabled = false; go.textContent = 'Make them'; }
  };
  // a 5e character: race, class and level, the scores, hit points and the role's AC; the class's and race's features;
  // then their kit (the SRD's cards, into their inventory) and, for a caster, their spells
  async function make5e(nm, k) {
    const cls = clsSel.value, lv = level(), race = raceSel.value, a = finalAbil();
    const hp = hpNow().v, abilities = {}; SHORT2.forEach((x, i) => { abilities[x] = a[i]; });
    const P = sheetPlan();
    const asiFeatCards = asiLevels().map(l => asi[l]).filter(x => x && x.type === 'feat').map(x => feats.find(f => f.id === x.feat)).filter(Boolean);
    const features = P.cards.map(f => ({ name: f.name.replace(/^Spellcasting: \w+$/, 'Spellcasting'), text: f.text, kind: f.kind })).concat(asiFeatCards.concat(P.feats).map(f => ({ name: f.name, text: f.text, kind: 'feat' })));
    const sub = subSel.hidden ? '' : subSel.value.replace(/\s*\(.*\)$/, '');
    const languages = V.raceLanguages(baseFeatures()).concat(P.languages);
    const r = await V.send({ t: 'createChar5e', char: { name: nm, sheet, level: lv, cls, race, sub, abilities, saves: SAVES[cls] || [], skills: [...new Set((SKILLS[cls] || SKILLS['']).split(' ').concat(P.skills))],
      expertise: P.expertise, profs: V.profsFor({ cls, languages, tools: P.tools }), hp, features } });
    const cid = r && r.id; if (!cid) throw new Error('No character made');
    for (let i = 0; i < 40 && !(state.camp.characters || []).some(x => x.id === cid); i++) await new Promise(res => setTimeout(res, 100));
    const extra = { ac: k[1], npc_ac: k[1] }; if (who.value.trim()) extra.personality_traits = who.value.trim();
    await V.send({ t: 'charAttrs', char: cid, set: extra }).catch(() => null);
    const norm = x => String(x || '').toLowerCase().replace(/[’']/g, "'").trim();
    if (kitBox.checked) {
      await V.loadItems().catch(() => null);
      const all = V.allItems ? V.allItems(ed || undefined) : [], byName = new Map(all.map(i => [norm(i.name), i]));
      const list = (ROLE_KIT[k[0]] && !cls ? ROLE_KIT[k[0]] : []).concat(KIT[cls] || KIT['']);
      const seen = new Set(), ops = [];
      for (const e of list) {
        const [nmI, q] = e.split('×'), it = byName.get(norm(nmI)); if (!it || seen.has(it.name)) continue; seen.add(it.name);
        ops.push(V.op({ t: 'inv.add', char: cid, item: it, qty: +q || 1 }).catch(() => null));   // (all sent at once: the server takes them in turn)
      }
      await Promise.all(ops);
    }
    const plan = spellBox.checked ? castPlan() : null;
    // their class's spells, and any their features gave them (a High Elf's cantrip, Magical Secrets)
    const picked = plan && (plan.cantrips || plan.total) ? (spellsPicked || V.autoSpells(cls, plan, ed, LIKES[cls])).slice() : [];
    for (const sp of P.spells) if (!picked.some(x => x.name === sp.name)) picked.push(sp);
    if (picked.length) {
      for (const sp of picked) await V.op({ t: 'spell.learn', char: cid, spell: sp }).catch(() => null);   // (in turn: each goes in the next free row)
    }
    return cid;
  }
  const go = h('button', { class: 'btn primary', onclick: make }, 'Make them');
  // two columns: who they are (left), what they are (right); the 2D6 dialog keeps one
  const sect = (title, ...kids) => h('section', { class: 'npcsec' }, h('h3', null, title), ...kids);
  const toggle = (box, text, title) => h('label', { class: 'npctog', title: title || '' }, box, h('span', null, text));
  const whoCol = h('div', { class: 'npccol' },
    sect('Who',
      h('div', { class: 'row' }, name, h('button', { class: 'btn', title: 'A name from the Name Forge, in the style of the world’s own names', onclick: roll }, '✦ Forge')),
      h('div', { class: 'row', style: 'margin-top:6px' }, people, sex),
      h('div', { class: 'row', style: 'margin:10px 0 4px;align-items:center' }, h('label', { style: 'margin:0;flex:1' }, 'Who they are'),
        h('button', { class: 'btn sm', title: 'A line to start from (press again for another)', onclick: () => { who.value = someone(); who.placeholder = '“' + someone() + '”'; } }, '✦ Suggest')), who),
    sect('On the table',
      toggle(place, 'Put a token in the middle of the scene', canPlace ? '' : 'Open a scene first'),
      toggle(hidden, 'Hidden from the players (the GM layer)'),
      toggle(known, 'Known to the players', 'Untick and the players see their name as ??? until you make them known (right-click the token)'),
      toggle(openIt, 'Open their sheet afterwards')),
    h('section', { class: 'npcsec npcpicsec' }, h('h3', null, 'Portrait'), pic));
  const whatCol = h('div', { class: 'npccol' },
    sect(mode === '2d6' ? 'What they are (2D6)' : 'What they are',
      edSeg,
      kindSel,
      mode === '5e' ? h('div', { class: 'npcbuild' }, raceSel, clsSel, h('label', { class: 'inline', title: 'Their level' }, 'Lv', lvIn)) : null,
      mode === '5e' ? h('div', { class: 'npcbuild' }, subSel) : null,
      statLine,
      h('div', { class: 'npcrolls' }, rollAb, resetAb, rollHP, avgHP)),
    mode === '5e' ? sect('Features', featList, h('div', { class: 'row', style: 'margin-top:6px' }, addSel)) : null,
    mode === '5e' ? sect('Gear and magic',
      toggle(kitBox, 'Their class’s kit, in their inventory', 'Their class’s starting kit (or the stat line’s gear, with no class)'),
      toggle(spellBox, 'Spells, if they cast', 'A caster’s cantrips and spells, by class and level'), spellArea) : null);
  modal.replaceChildren(h('div', { class: 'dialog npcdlg' + (mode === '5e' ? ' two' : '') },
    h('div', { class: 'dh' }, h('h2', null, 'Quick NPC'), h('button', { onclick: close }, '×')),
    h('div', { class: 'db npcgrid' }, whoCol, whatCol),
    h('div', { class: 'df' }, h('span', { class: 'muted small' }, 'They go in the Journal’s NPCs folder.'), h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: close }, 'Cancel'), go)));
  modal.hidden = false;
  draw();
  name.addEventListener('keydown', e => { if (e.key === 'Enter') make(); });
  setTimeout(() => name.focus(), 30);
};
})();
