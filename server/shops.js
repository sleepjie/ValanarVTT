/* Shops: a blacksmith, an apothecary, a stable, stocked from a list and priced by how well-to-do the place is.
 *
 * A shop list (what a kind of shop might have) is
 *   { id, name, kind, wealth, markup, buys, purse: dice (gp), entries: [{ ref: 'srd:…' | 'camp:…', item?: {…}, chance: 0–1, qty: dice }] }
 * The presets are made from the SRD item cards (table/data/items-srd.json), one for each kind of shop at each of four
 * levels of wealth ("Poor blacksmith" … "Rich apothecary"); the GM's own lists live in the campaign (c.shopLists), and
 * can be saved from a shop's stock as it stands. Stocking a shop from a list rolls each entry's chance and quantity.
 *
 * A shop in a campaign (c.shops) is
 *   { id, name, keeper, kind, wealth, list, markup, buys, purse: gp | null (no limit), open, notes,
 *     stock: [{ uid, item, qty: n | null (as many as wanted), price: gp }] }
 * Prices are in gold pieces (a copper piece is 0.01). Magic items have no price in the SRD: they're priced by rarity. */
'use strict';
const fs = require('fs');
const path = require('path');
const Dice = require('../table/shared/dice.js');
const Loot = require('./loot.js');

let srd = null;
function items() {
  if (!srd) { try { srd = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'table', 'data', 'items-srd.json'), 'utf8')).items || []; } catch (e) { srd = []; } }
  return srd;
}
// what a thing is worth, in gp: its cost, or for magic its rarity (the middle of the DMG's ranges, a little under)
const RARITY_GP = { common: 75, uncommon: 400, rare: 4000, 'very rare': 30000, legendary: 150000, artifact: 0, varies: 400 };
function gpOf(item) {
  if (!item) return 0;
  const m = /([\d,.]+)\s*(cp|sp|ep|gp|pp)/i.exec(String(item.cost || ''));
  if (m) return parseFloat(m[1].replace(/,/g, '')) * { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 }[m[2].toLowerCase()];
  if (/^Potion of Healing$/i.test(item.name)) return 50;
  return item.rarity && item.rarity !== 'mundane' ? (RARITY_GP[item.rarity] || 0) : 0;
}
const roundCp = gp => Math.round(gp * 100) / 100;

// food, drink and lodging (SRD 5.1, "Food, Drink, and Lodging"), for taverns and inns
const FARE = [
  ['ale-mug', 'Ale (mug)', '4 cp'], ['ale-gallon', 'Ale (gallon)', '2 sp'], ['bread', 'Bread (loaf)', '2 cp'], ['cheese', 'Cheese (hunk)', '1 sp'],
  ['meat', 'Meat (chunk)', '3 sp'], ['wine-common', 'Wine, common (pitcher)', '2 sp'], ['wine-fine', 'Wine, fine (bottle)', '10 gp'],
  ['meal-poor', 'Meals, poor (a day)', '6 cp'], ['meal-modest', 'Meals, modest (a day)', '3 sp'], ['meal-comfortable', 'Meals, comfortable (a day)', '5 sp'],
  ['meal-wealthy', 'Meals, wealthy (a day)', '8 sp'], ['banquet', 'Banquet (a person)', '10 gp'],
  ['room-poor', 'A night’s lodging, poor', '1 sp'], ['room-modest', 'A night’s lodging, modest', '5 sp'], ['room-comfortable', 'A night’s lodging, comfortable', '8 sp'],
  ['room-wealthy', 'A night’s lodging, wealthy', '2 gp'], ['room-aristocratic', 'A night’s lodging, aristocratic', '4 gp']
].map(([k, name, cost]) => ({ id: 'fare:' + k, name, kind: 'gear', type: /lodging/.test(name) ? 'Lodging' : 'Food and drink', rarity: 'mundane', cost,
  gi: /lodging/.test(name) ? 'bed' : /Ale|Wine/.test(name) ? 'beer-stein' : 'meal', text: /lodging/.test(name) ? 'A bed for the night, and somewhere to wash.' : '' }));

// the kinds of shop: [id, name, the things it sells (a test on an item card), and any of its own]
const KINDS = [
  ['general', 'General store', x => x.kind === 'gear' && !/Foci|Holy Symbols|Ammunition/.test(x.type) && !/^(Poison|Spellbook|Component pouch)/i.test(x.name)],
  ['blacksmith', 'Blacksmith', x => (x.kind === 'weapon' && /Melee/.test(x.type)) || (x.kind === 'armor' && /Medium|Heavy|Shield/.test(x.type))
    || /^(Chain \(|Hammer|Crowbar|Piton|Manacles|Lock$|Pot, iron|Spikes?, iron|Grappling hook|Shovel|Pick, miner's|Ball bearings|Caltrops|Smith's Tools|Bell)/i.test(x.name)],
  ['armourer', 'Armourer', x => x.kind === 'armor'],
  ['bowyer', 'Bowyer and fletcher', x => (x.kind === 'weapon' && /Ranged/.test(x.type)) || /Ammunition/.test(x.type) || /^(Quiver|Case, crossbow bolt|Woodcarver's Tools)/i.test(x.name)],
  ['apothecary', 'Apothecary', x => /^(Healer's Kit|Herbalism Kit|Antitoxin|Potion of Healing|Perfume|Soap|Vial|Bottle, glass|Block of incense|Poison, basic|Poisoner's Kit)/i.test(x.name)
    || (x.kind === 'magic' && /^Potion of (Healing|Greater Healing|Climbing|Animal Friendship|Water Breathing|Resistance)/i.test(x.name))],
  ['alchemist', 'Alchemist', x => /^(Acid \(vial\)|Alchemist's fire|Alchemist's Supplies|Oil \(flask\)|Antitoxin|Vial|Bottle, glass|Flask or tankard|Holy water)/i.test(x.name)
    || (x.kind === 'magic' && /^(Potion|Oil|Philter|Elixir|Dust|Keoghtom|Sovereign glue|Universal solvent)/i.test(x.name) && !/^Potion of (Giant|Storm|Supreme|Invulnerab|Longevity)/i.test(x.name))],
  ['outfitter', 'Outfitter and tailor', x => /^(Clothes|Backpack|Bedroll|Blanket|Tent|Pouch|Sack|Robes|Signet ring|Mess Kit|Waterskin|Rations|Rope|Tinderbox|Torch|Whetstone|Climber's Kit|Weaver's Tools|Leatherworker's Tools|Cobbler's Tools)/i.test(x.name)
    || /Equipment Packs/.test(x.type) || /^(Saddlebags)/i.test(x.name)],
  ['stables', 'Stables', x => x.kind === 'mount' && !/Waterborne/.test(x.type)],
  ['shipwright', 'Shipwright and chandler', x => (x.kind === 'mount' && /Waterborne/.test(x.type)) || /^(Rope|Fishing tackle|Navigator's Tools|Block and tackle|Chain \(|Lantern|Oil \(flask\)|Barrel|Spyglass)/i.test(x.name)],
  ['arcane', 'Arcane emporium', x => /Arcane Foci/.test(x.type) || /^(Component pouch|Spellbook|Ink|Ink pen|Parchment|Crystal|Orb|Wand$|Staff$|Rod$)/i.test(x.name)
    || (x.kind === 'magic' && !/^(Potion|Armor|Plate|Shield|Weapon|Sword|Mace|Axe|Hammer|Dagger|Arrow)/i.test(x.name) && !/^(Armor|Weapon)/i.test(x.type || ''))],
  ['temple', 'Temple', x => /Holy Symbols/.test(x.type) || /^(Holy water|Block of incense|Candle|Censer|Vestments|Alms box|Healer's Kit|Potion of Healing)/i.test(x.name)],
  ['jeweller', 'Jeweller', x => /^(Signet ring|Mirror, steel|Perfume|Jeweler's Tools)/i.test(x.name)],
  ['scribe', 'Bookseller and scribe', x => /^(Book|Ink|Ink pen|Paper|Parchment|Sealing wax|Case, map or scroll|Hourglass|Magnifying glass|Abacus|Calligrapher's Supplies|Cartographer's Tools|Spellbook)/i.test(x.name)
    || (x.kind === 'magic' && /^Spell Scroll/i.test(x.name))],
  ['tools', 'Tools and instruments', x => x.kind === 'tool'],
  ['tavern', 'Tavern and inn', x => false]
];
const KIND_NAME = Object.fromEntries(KINDS.map(([k, n]) => [k, n]));
// how well-to-do a shop is: how much it keeps in stock, how dear it is, how much it pays for what it buys, what's in its
// coffers, and the dearest (or most magic) thing it will have
const WEALTH = {
  poor:     { name: 'Poor', most: 15, magic: [], stock: 0.45, qty: '1d2', markup: 0.9, buys: 0.4, purse: '2d10' },
  modest:   { name: 'Modest', most: 75, magic: ['common'], stock: 0.65, qty: '1d4', markup: 1, buys: 0.5, purse: '10d10' },
  wealthy:  { name: 'Wealthy', most: 600, magic: ['common', 'uncommon'], stock: 0.8, qty: '1d6', markup: 1.1, buys: 0.5, purse: '40d10' },
  rich:     { name: 'Rich', most: 1e9, magic: ['common', 'uncommon', 'rare'], stock: 0.92, qty: '2d4', markup: 1.25, buys: 0.6, purse: '200d10' }
};
const WEALTH_ORDER = ['poor', 'modest', 'wealthy', 'rich'];
// how often a magic item of a rarity is on the shelf, when the shop deals in it at all
const MAGIC_CHANCE = { common: 0.6, uncommon: 0.18, rare: 0.05 };

let cache = null;
function presets() {
  if (cache) return cache;
  const out = [];
  for (const [kind, kname, test] of KINDS) for (const w of WEALTH_ORDER) {
    const W = WEALTH[w];
    const pool = kind === 'tavern' ? FARE.filter(x => w === 'rich' || !/aristocratic|banquet|Wine, fine/i.test(x.name)).filter(x => w !== 'poor' || !/wealthy|comfortable/i.test(x.name))
      : kind === 'jeweller' ? [...items().filter(test), ...Loot.TREASURE.filter(x => x.type === 'Gem' || x.type === 'Art object')] : items().filter(test);
    const entries = [];
    for (const x of pool) {
      const gp = gpOf(x), magic = x.kind === 'magic';
      if (magic ? !W.magic.includes(x.rarity) : gp > W.most || gp <= 0) continue;   // (nothing without a price)
      // the dearer it is (against what the place usually sells), the less likely it's on the shelf today
      const chance = magic ? MAGIC_CHANCE[x.rarity] || 0.02 : Math.max(0.15, Math.min(1, W.stock * (gp <= W.most / 10 ? 1.1 : gp <= W.most / 3 ? 0.85 : 0.6)));
      const cheap = !magic && gp <= 1, staple = kind === 'tavern' || /^(Torch|Rations|Arrow|Crossbow bolt|Candle|Chalk|Paper|Parchment|Oil \(flask\)|Ale)/i.test(x.name);
      const e = { chance: Math.round(chance * 100) / 100, qty: magic ? '1' : staple ? 'any' : cheap ? W.qty.replace(/^(\d+)d/, (m, n) => (n * 2) + 'd') : W.qty };
      if (x.id.startsWith('srd:')) e.ref = x.id; else e.item = x;
      entries.push(e);
    }
    if (!entries.length) continue;
    out.push({ id: `preset:${kind}:${w}`, name: `${W.name} ${kname.toLowerCase().replace(/^([a-z])/, c => c)}`, kind, wealth: w, preset: true,
      markup: W.markup, buys: W.buys, purse: W.purse, entries });
  }
  // names read as names: "Poor blacksmith", "Rich apothecary"
  for (const p of out) p.name = p.name[0].toUpperCase() + p.name.slice(1);
  return (cache = out);
}
const roll = f => { const s = String(f == null ? '' : f).trim(); if (!s || s === '0') return 0; if (/^\d+$/.test(s)) return +s; try { return Math.max(0, Dice.roll(s).total); } catch (e) { return 0; } };
// a shop's stock from a list: each entry its chance, then its quantity ('any': as many as wanted)
function stockFrom(list, find, newId) {
  const out = [], markup = +list.markup > 0 ? +list.markup : 1;
  for (const e of list.entries || []) {
    if (Math.random() >= (e.chance == null ? 1 : +e.chance)) continue;
    const item = e.item || find(e.ref); if (!item) continue;
    const any = String(e.qty).trim() === 'any', qty = any ? null : Math.max(1, roll(e.qty || '1'));
    out.push({ uid: newId(), item, qty, price: roundCp(gpOf(item) * markup) });
  }
  return out;
}
const findItem = ref => items().find(x => x.id === ref) || FARE.find(x => x.id === ref) || Loot.findSrd(ref) || null;

// paying: a purse { cp, sp, ep, gp, pp } loses a price (gp), smallest coins first, with change in gold, silver and copper
const VAL = { cp: 1, sp: 10, ep: 50, gp: 100, pp: 1000 };
function purseCp(p) { return Object.keys(VAL).reduce((s, k) => s + Math.max(0, Math.floor(+p[k] || 0)) * VAL[k], 0); }
function pay(p, gp) {
  let need = Math.round(gp * 100); if (need <= 0) return Object.assign({}, p);
  if (purseCp(p) < need) return null;
  const out = {}; for (const k of Object.keys(VAL)) out[k] = Math.max(0, Math.floor(+p[k] || 0));
  for (const k of ['cp', 'sp', 'ep', 'gp', 'pp']) {
    if (need <= 0) break;
    const take = Math.min(out[k], Math.ceil(need / VAL[k]));
    out[k] -= take; need -= take * VAL[k];
  }
  let change = -need;
  for (const k of ['gp', 'sp', 'cp']) { const c = Math.floor(change / VAL[k]); out[k] += c; change -= c * VAL[k]; }
  return out;
}
// being paid: gold, silver and copper
function receive(p, gp) {
  const out = {}; for (const k of Object.keys(VAL)) out[k] = Math.max(0, Math.floor(+p[k] || 0));
  let cp = Math.round(gp * 100);
  for (const k of ['gp', 'sp', 'cp']) { const c = Math.floor(cp / VAL[k]); out[k] += c; cp -= c * VAL[k]; }
  return out;
}
// "4 gp 5 sp", "3 cp"
function money(gp) {
  let cp = Math.round(gp * 100); if (cp <= 0) return 'nothing';
  const parts = [];
  for (const [k, v] of [['gp', 100], ['sp', 10], ['cp', 1]]) { const n = Math.floor(cp / v); if (n) { parts.push(`${n.toLocaleString('en')} ${k}`); cp -= n * v; } }
  return parts.join(' ');
}
module.exports = { presets, stockFrom, findItem, gpOf, roll, pay, receive, purseCp, money, roundCp, KINDS: KINDS.map(([k, n]) => [k, n]), KIND_NAME, WEALTH, WEALTH_ORDER, FARE };
