/* Shops: the Shops tab, a shop's own window (buy, sell, and for the GM its stock and terms), and the GM's shop lists.
 *
 * The GM sets a shop up from a list ("Poor blacksmith", "Rich apothecary": the presets, or lists of their own), or
 * stocks it by hand (drag item cards onto it), then opens it to the players. Players buy with their character's coins
 * (the sheet's cp, sp, ep, gp, pp) and sell from their inventory for what the shop pays. Each sale goes in the chat.
 * The server keeps the books (server/shops.js, the shop.* ops). */
'use strict';
(function () {
const { $, h, state, on } = V;
const clone = o => JSON.parse(JSON.stringify(o));
const shops = () => (state.camp && state.camp.shops) || [];
const shopOf = id => shops().find(x => x.id === id) || null;

// the presets, the kinds of shop and the levels of wealth (from the server, once)
let P = null, PP = null;
const presets = () => PP || (PP = V.send({ t: 'shopPresets' }).then(r => (P = r)).catch(e => { PP = null; throw e; }));
const KIND = k => (P && (P.kinds.find(x => x[0] === k) || [])[1]) || k;
const WEALTH = w => (P && (P.wealth.find(x => x[0] === w) || [])[1]) || w;
const kindLine = sh => `${WEALTH(sh.wealth)} ${String(KIND(sh.kind)).toLowerCase()}`;

// money: gp as "4 gp 5 sp"
function money(gp) {
  let cp = Math.round((+gp || 0) * 100); if (cp <= 0) return 'free';
  const out = [];
  for (const [k, v] of [['gp', 100], ['sp', 10], ['cp', 1]]) { const n = Math.floor(cp / v); if (n) { out.push(`${n.toLocaleString()} ${k}`); cp -= n * v; } }
  return out.join(' ');
}
const RARITY_GP = { common: 75, uncommon: 400, rare: 4000, 'very rare': 30000, legendary: 150000, varies: 400 };
function gpOf(it) {
  const m = /([\d,.]+)\s*(cp|sp|ep|gp|pp)/i.exec(String(it && it.cost || ''));
  if (m) return parseFloat(m[1].replace(/,/g, '')) * { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 }[m[2].toLowerCase()];
  if (it && /^Potion of Healing$/i.test(it.name)) return 50;
  return it && it.rarity && it.rarity !== 'mundane' ? (RARITY_GP[it.rarity] || 0) : 0;
}
const r2 = x => Math.round(x * 100) / 100;
// a character's coins, from the sheet (5e sheets only), in gp
function purseOf(ch) {
  const a = ch && ch.coins;   // (the server's reading of the sheet's coins)
  if (!a) return null;
  return ['cp', 'sp', 'ep', 'gp', 'pp'].reduce((s, k) => s + (Math.max(0, Math.floor(+a[k] || 0)) * { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 }[k]), 0);
}

// ───────── the tab ─────────
function renderTab() {
  const box = $('#tab-shops'); if (!box || !state.camp) return;
  const gm = V.isGM(), list = gm ? shops() : shops().filter(s => s.open);
  const row = sh => h('div', { class: 'shoprow' + (sh.open ? ' open' : ''), onclick: () => V.openShop(sh.id), title: 'Open the shop' },
    h('span', { class: 'shopic' }, V.uiIcon ? V.uiIcon(ICON[sh.kind] || 'shop') : null),
    h('span', { class: 'shopnm' }, h('b', null, sh.name), h('span', { class: 'muted small' }, [kindLine(sh), sh.keeper].filter(Boolean).join(' · '))),
    gm ? h('button', { class: 'shopopen' + (sh.open ? ' on' : ''), title: sh.open ? 'Open to the players: click to close it' : 'Closed: click to open it to the players',
      onclick: e => { e.stopPropagation(); V.op({ t: 'shop.update', id: sh.id, patch: { open: !sh.open } }).catch(() => {}); } }, sh.open ? 'Open' : 'Closed') : null);
  box.replaceChildren(
    gm ? h('div', { class: 'tabhead' },
      V.ib('plus', 'New shop', { class: 'btn sm primary', title: 'Set up a shop: a blacksmith, an apothecary, a stable…', onclick: newShop }),
      V.ib('list', 'Shop lists', { class: 'btn sm', title: 'What each kind of shop sells, at each level of wealth; and your own lists', onclick: () => V.openShopLists() })) : null,
    list.length ? h('div', { class: 'shoplist' }, ...list.map(row))
      : h('p', { class: 'muted', style: 'padding:12px' }, gm ? 'No shops yet. Set one up, stock it from a list (a poor blacksmith, a rich apothecary) or by hand, and open it when the players walk in.' : 'No shops are open just now.'));
  if (gm && !P) presets().then(renderTab).catch(() => {});
}
const ICON = { general: 'shop', blacksmith: 'anvil', armourer: 'breastplate', bowyer: 'bow-arrow', apothecary: 'potion-ball', alchemist: 'fizzing-flask',
  outfitter: 'backpack', stables: 'horse-head', shipwright: 'sailboat', arcane: 'crystal-ball', temple: 'church', jeweller: 'gem-pendant', scribe: 'book-cover',
  tools: 'hammer-nails', tavern: 'beer-stein' };
let wasOpen = null;
on('meta', () => {
  if ($('#tab-shops') && $('#tab-shops').classList.contains('on')) renderTab();
  for (const [id, p] of open) fill(p, id);
  // a player told when a shop opens its doors (and the tab marked till they look)
  if (!V.isGM()) {
    const now = new Set(shops().filter(s => s.open).map(s => s.id));
    if (wasOpen) for (const id of now) if (!wasOpen.has(id)) {
      const sh = shopOf(id); V.toast(`${sh.name} is open: see the Shops tab`);
      const b = $('#side .tabs [data-tab=shops]'); if (b && !b.classList.contains('on')) b.classList.add('news');
    }
    wasOpen = now;
  }
});
{ const b = $('#side .tabs [data-tab=shops]'); if (b) b.addEventListener('click', () => b.classList.remove('news')); }
on('tab', name => { if (name === 'shops') renderTab(); });
V.renderShopsTab = renderTab;

// a new shop: its name, kind and wealth (its stock from the matching list), or empty
async function newShop() {
  try { await presets(); } catch (e) { return V.toast(e.message, true); }
  const modal = $('#modal'), close = () => { modal.hidden = true; modal.replaceChildren(); };
  const own = state.camp.shopLists || [];
  let kind = 'blacksmith', wealth = 'modest';
  const name = h('input', { type: 'text', placeholder: 'The Gilded Anvil', style: 'width:100%' });
  const keeper = h('input', { type: 'text', placeholder: 'Who keeps it (optional)', style: 'width:100%' });
  const kinds = h('div', { class: 'shopkinds' }), wealths = h('div', { class: 'seg' });
  const from = h('select', { style: 'width:100%' });
  const draw = () => {
    kinds.replaceChildren(...P.kinds.map(([k, n]) => h('button', { type: 'button', class: k === kind ? 'on' : null, onclick: () => { kind = k; draw(); } }, V.uiIcon ? V.uiIcon(ICON[k] || 'shop') : null, h('span', null, n))));
    wealths.replaceChildren(...P.wealth.map(([k, n]) => h('button', { type: 'button', class: k === wealth ? 'on' : null, onclick: () => { wealth = k; draw(); } }, n)));
    const pid = `preset:${kind}:${wealth}`, has = P.presets.some(x => x.id === pid);
    from.replaceChildren(
      has ? h('option', { value: pid }, `${P.presets.find(x => x.id === pid).name} (the usual stock)`) : null,
      own.length ? h('optgroup', { label: 'Your lists' }, ...own.map(x => h('option', { value: x.id }, x.name))) : null,
      h('option', { value: '' }, 'Nothing: I’ll stock it by hand'));
    name.placeholder = SAMPLE[kind] || 'The shop’s name';
  };
  draw();
  modal.replaceChildren(h('div', { class: 'dialog shopnew' },
    h('div', { class: 'dh' }, h('h2', null, 'A new shop'), h('button', { onclick: close }, '×')),
    h('div', { class: 'db' },
    h('label', null, 'What kind of shop'), kinds,
    h('label', null, 'How well-to-do'), wealths,
    h('p', { class: 'muted small' }, 'A poor shop has little, cheap and a little cheaper; a rich one has nearly everything (magic, too, for an apothecary, an alchemist or an arcane emporium), at a price.'),
    h('label', null, 'Its name'), name,
    h('label', null, 'Its keeper'), keeper,
    h('label', null, 'Stock it from'), from),
    h('div', { class: 'df' }, h('div', { class: 'grow' }),
      h('button', { class: 'btn', onclick: close }, 'Cancel'),
      h('button', { class: 'btn primary', onclick: async () => {
        const nm = name.value.trim() || name.placeholder;
        try {
          const r = await V.op({ t: 'shop.create', shop: { name: nm, keeper: keeper.value.trim(), kind, wealth, list: from.value || null } });
          close();
          const sh = shops().find(x => x.name === nm && !x.open) || shops()[shops().length - 1];
          if (sh) V.openShop(sh.id);
        } catch (e) { /* (said) */ }
      } }, 'Set it up'))));
  modal.hidden = false;
  name.focus();
}
const SAMPLE = { general: 'The Crossroads Store', blacksmith: 'The Gilded Anvil', armourer: 'Steel and Scale', bowyer: 'The Grey Goose', apothecary: 'Bitterroot Remedies',
  alchemist: 'The Smoking Retort', outfitter: 'Needle and Pack', stables: 'The Old Post Stables', shipwright: 'Saltwater Yard', arcane: 'The Ninth Sigil',
  temple: 'The Shrine Shop', jeweller: 'The Silver Setting', scribe: 'Quill and Vellum', tools: 'The Tinker’s Bench', tavern: 'The Drowned Lantern' };

// ───────── a shop's window ─────────
const open = new Map();   // shop id → panel
const ui = new Map();     // shop id → { tab, char, q }
V.openShop = function (id) {
  if (!shopOf(id)) return;
  let p = open.get(id);
  if (!p) {
    p = h('div', { class: 'panel shoppanel' });
    $('#panels').append(p); open.set(id, p);
    const r = $('#panels').getBoundingClientRect();
    p.style.left = Math.max(10, r.width - 560 - open.size * 24) + 'px'; p.style.top = (60 + open.size * 20) + 'px';
    // item cards dropped on it: into its stock (the GM)
    p.addEventListener('dragover', e => { if (V.isGM() && e.dataTransfer.types.includes(V.itemDragType)) { e.preventDefault(); p.classList.add('itemdrop'); } });
    p.addEventListener('dragleave', e => { if (!p.contains(e.relatedTarget)) p.classList.remove('itemdrop'); });
    p.addEventListener('drop', e => {
      p.classList.remove('itemdrop');
      let d = null; try { d = JSON.parse(e.dataTransfer.getData(V.itemDragType)); } catch (err) { /* not a card */ }
      if (!d || !d.item || !V.isGM()) return;
      e.preventDefault(); e.stopPropagation(); addStock(id, d.item);
    });
  }
  if (!presets.done) presets().then(() => { presets.done = true; const q = open.get(id); if (q) fill(q, id); }).catch(() => {});
  fill(p, id);
};
const closeShop = id => { const p = open.get(id); if (p) { p.remove(); open.delete(id); } };
function addStock(id, item, qty) {
  const sh = shopOf(id); if (!sh) return;
  const stock = clone(sh.stock), same = stock.find(r => r.item.id === item.id && r.item.name === item.name);
  if (same) { if (same.qty != null) same.qty += qty || 1; } else stock.push({ uid: 'w' + Math.random().toString(36).slice(2, 12), item, qty: qty || 1, price: r2(gpOf(item) * (sh.markup || 1)) });
  return V.op({ t: 'shop.update', id, patch: { stock } }).catch(() => {});
}
function fill(p, id) {
  const sh = shopOf(id); if (!sh) return closeShop(id);
  const gm = V.isGM(), u = ui.get(id) || { tab: 'buy', char: null, q: '', edit: false };
  ui.set(id, u);
  const chars = V.myChars ? V.myChars() : [];
  if (!u.char || !chars.some(c => c.id === u.char)) u.char = (chars.find(c => /^dnd5e/.test(c.sheet || '')) || chars[0] || {}).id || null;
  const ch = u.char && (state.camp.characters || []).find(c => c.id === u.char);
  const purse = purseOf(ch);
  const redraw = () => fill(p, id);
  const head = h('div', { class: 'ph' },
    h('span', { class: 'shopic' }, V.uiIcon ? V.uiIcon(ICON[sh.kind] || 'shop') : null),
    h('b', null, sh.name), h('span', { class: 'muted small' }, [kindLine(sh), sh.keeper].filter(Boolean).join(' · ')),
    h('button', { title: 'Close', onclick: () => closeShop(id) }, '×'));
  V.dragPanel && V.dragPanel(p, head);
  // who's buying: their purse
  const who = chars.length ? h('div', { class: 'shopwho' },
    h('span', { class: 'muted small' }, gm ? 'For' : 'Buying as'),
    chars.length > 1 ? h('select', { onchange: e => { u.char = e.target.value; redraw(); } }, ...chars.map(c => h('option', { value: c.id, selected: c.id === u.char || null }, c.name))) : h('b', null, ch ? ch.name : ''),
    h('span', { class: 'shoppurse', title: 'Their coins, from the sheet' }, purse == null ? (ch ? 'coins kept by hand' : '') : money(purse) === 'free' ? 'Purse: empty' : 'Purse: ' + money(purse)))
    : h('div', { class: 'shopwho muted small' }, gm ? 'Players buy with their characters’ coins.' : 'You have no character to buy with.');
  const tabs = h('div', { class: 'seg shoptabs' },
    h('button', { class: u.tab === 'buy' ? 'on' : null, onclick: () => { u.tab = 'buy'; redraw(); } }, 'Buy'),
    h('button', { class: u.tab === 'sell' ? 'on' : null, onclick: () => { u.tab = 'sell'; redraw(); } }, 'Sell'),
    gm ? h('button', { class: u.tab === 'terms' ? 'on' : null, onclick: () => { u.tab = 'terms'; redraw(); } }, 'The shop') : null);
  let body;
  if (u.tab === 'sell') body = sellList(sh, ch, purse);
  else if (u.tab === 'terms' && gm) body = terms(sh, redraw);
  else body = buyList(sh, ch, purse, u, redraw);
  p.replaceChildren(head, h('div', { class: 'pb' }, gm ? gmBar(sh) : null, who, tabs, body));
}
function gmBar(sh) {
  return h('div', { class: 'shopgm' },
    h('button', { class: 'btn sm' + (sh.open ? ' on' : ''), title: sh.open ? 'The players can see it and buy: click to close it' : 'Closed to the players: click to open it',
      onclick: () => V.op({ t: 'shop.update', id: sh.id, patch: { open: !sh.open } }).catch(() => {}) }, sh.open ? '● Open to the players' : '○ Closed'),
    sh.list ? h('button', { class: 'btn sm', title: 'A new day: roll its stock (and what’s in the till) again from its list', onclick: () => {
      if (sh.stock.length && !confirm('Restock it from its list? What it has now goes.')) return;
      V.op({ t: 'shop.restock', id: sh.id }).then(() => V.toast('Restocked')).catch(() => {});
    } }, '↻ Restock') : null,
    sh.purse != null ? h('span', { class: 'muted small', title: 'What the shop has to buy things with' }, 'Till: ' + money(sh.purse)) : null);
}
function buyList(sh, ch, purse, u, redraw) {
  const gm = V.isGM();
  const q = u.q.trim().toLowerCase();
  const rows = sh.stock.filter(r => !q || r.item.name.toLowerCase().includes(q))
    .sort((a, b) => String(a.item.kind).localeCompare(String(b.item.kind)) || a.item.name.localeCompare(b.item.name));
  const search = sh.stock.length > 10 ? h('input', { type: 'search', class: 'shopq', placeholder: `Search ${sh.stock.length} things…`, value: u.q,
    oninput: e => { u.q = e.target.value; clearTimeout(u.t); u.t = setTimeout(() => { redraw(); const i = document.querySelector('.shoppanel .shopq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 200); } }) : null;
  const buy = (r, n) => {
    if (!ch) return V.toast(gm ? 'Pick a character to buy for' : 'You have no character to buy with', true);
    V.op({ t: 'shop.buy', shop: sh.id, uid: r.uid, char: ch.id, qty: n }).then(() => V.toast(`${n > 1 ? n + ' × ' : ''}${r.item.name} → ${ch.name}`)).catch(() => {});
  };
  const set = (r, patch) => { const stock = clone(sh.stock), x = stock.find(y => y.uid === r.uid); if (!x) return; Object.assign(x, patch); V.op({ t: 'shop.update', id: sh.id, patch: { stock } }).catch(() => {}); };
  const list = h('div', { class: 'shoprows' + (gm ? ' gm' : '') }, ...rows.map(r => {
    const afford = purse == null || purse + 1e-9 >= r.price;
    const qtyIn = h('input', { type: 'number', min: 1, max: r.qty == null ? 999 : r.qty, value: 1, class: 'shopn', title: 'How many to buy' });
    return h('div', { class: 'shopitem' + (afford ? '' : ' dear') },
      h('span', { class: 'sipic', onclick: () => V.showItemCard(r.item) }, V.itemPic(r.item)),
      h('span', { class: 'siname', onclick: () => V.showItemCard(r.item), title: 'See its card' }, r.item.name,
        h('span', { class: 'muted small' }, [r.item.type, r.item.rarity && r.item.rarity !== 'mundane' ? r.item.rarity : null].filter(Boolean).join(' · '))),
      gm ? h('input', { type: 'number', class: 'shopqty', min: 0, step: 1, value: r.qty == null ? '' : r.qty, placeholder: '∞', title: 'How many it has (empty: as many as wanted)',
        onchange: e => set(r, { qty: e.target.value === '' ? null : Math.max(0, Math.round(+e.target.value)) }) })
        : h('span', { class: 'siqty muted small', title: 'In stock' }, r.qty == null ? '' : '×' + r.qty),
      gm ? h('input', { type: 'text', class: 'shopprice', value: String(r.price), title: 'Its price in gold pieces (0.5 is 5 sp)', onchange: e => set(r, { price: Math.max(0, +e.target.value || 0) }) })
        : h('span', { class: 'siprice' }, money(r.price)),
      gm ? null : r.qty == null || r.qty > 1 ? qtyIn : h('span'),   // (the GM buys one at a time, for whoever's picked above)
      h('button', { class: 'btn sm primary', disabled: !ch || !afford || null, title: !ch ? 'No character to buy for' : !afford ? 'Not enough money' : `Buy for ${money(r.price)}${gm ? ', for ' + ch.name : ' each'}`,
        onclick: () => buy(r, gm ? 1 : Math.max(1, Math.round(+qtyIn.value || 1))) }, 'Buy'),
      gm ? h('button', { class: 'sirm', title: 'Take it off the shelf', onclick: () => V.op({ t: 'shop.update', id: sh.id, patch: { stock: sh.stock.filter(x => x.uid !== r.uid) } }).catch(() => {}) }, '×') : null);
  }));
  if (gm && rows.length) list.prepend(h('div', { class: 'shopitem shophead' }, h('span'), h('span'), h('span', { title: 'How many it has (empty: as many as wanted)' }, 'Stock'), h('span', { title: 'Gold pieces (0.5 is 5 sp)' }, 'Price gp'), h('span'), h('span')));
  return h('div', null, search,
    rows.length ? list : h('p', { class: 'muted', style: 'padding:10px 4px' }, sh.stock.length ? 'Nothing by that name.' : gm ? 'Nothing on the shelves. Restock it from a list, or drag item cards here from the Items tab.' : 'Nothing for sale just now.'),
    gm ? h('div', { style: 'margin-top:8px' }, V.itemPicker(it => addStock(sh.id, it), 'Put something on the shelf… (or drop a card here)')) : null);
}
function sellList(sh, ch, purse) {
  if (!ch) return h('p', { class: 'muted', style: 'padding:10px 4px' }, 'Pick a character to sell for.');
  const items = (ch.items || []).filter(e => !/^coin:/.test(e.item.id || ''));
  if (!items.length) return h('p', { class: 'muted', style: 'padding:10px 4px' }, `${ch.name} has nothing to sell.`);
  const offer = e => r2(gpOf(e.item) * (sh.buys == null ? 0.5 : sh.buys));
  return h('div', null,
    h('p', { class: 'muted small', style: 'margin:2px 0 6px' }, `${sh.keeper || 'The shopkeeper'} pays ${Math.round((sh.buys == null ? 0.5 : sh.buys) * 100)}% of what a thing is worth.`),
    h('div', { class: 'shoprows sell' }, ...items.map(e => {
      const each = offer(e), n = h('input', { type: 'number', min: 1, max: e.qty, value: e.qty > 1 ? 1 : 1, class: 'shopn', title: 'How many' });
      return h('div', { class: 'shopitem' },
        h('span', { class: 'sipic', onclick: () => V.showItemCard(e.item) }, V.itemPic(e.item)),
        h('span', { class: 'siname', onclick: () => V.showItemCard(e.item) }, e.item.name, h('span', { class: 'muted small' }, e.qty > 1 ? `×${e.qty}` : '')),
        h('span', { class: 'siprice' }, each > 0 ? money(each) : 'worthless'),
        e.qty > 1 ? n : h('span'),
        h('button', { class: 'btn sm', disabled: each <= 0 || null, title: each > 0 ? `Sell for ${money(each)} each` : 'The shop won’t pay anything for it',
          onclick: () => V.op({ t: 'shop.sell', shop: sh.id, char: ch.id, uid: e.uid, qty: Math.max(1, Math.min(e.qty, Math.round(+n.value || 1))) }).then(() => V.toast(`Sold: ${e.item.name}`)).catch(() => {}) }, 'Sell'));
    })));
}
// the GM's side: its name, keeper, kind, wealth, how dear it is, what it pays, its till, its notes; save as a list; delete
function terms(sh, redraw) {
  const set = patch => V.op({ t: 'shop.update', id: sh.id, patch }).catch(() => {});
  const pct = (v, f) => h('input', { type: 'number', min: 0, max: 500, step: 5, value: Math.round(v * 100), onchange: e => f(Math.max(0, +e.target.value || 0) / 100) });
  return h('div', { class: 'shopterms' },
    h('label', null, 'Name'), h('input', { type: 'text', value: sh.name, onchange: e => set({ name: e.target.value.trim() || sh.name }) }),
    h('label', null, 'Keeper'), h('input', { type: 'text', value: sh.keeper || '', placeholder: 'Who keeps it', onchange: e => set({ keeper: e.target.value.trim() }) }),
    h('div', { class: 'two' },
      h('div', null, h('label', null, 'Kind'), h('select', { onchange: e => set({ kind: e.target.value }) }, ...(P ? P.kinds : [[sh.kind, sh.kind]]).map(([k, n]) => h('option', { value: k, selected: k === sh.kind || null }, n)))),
      h('div', null, h('label', null, 'Wealth'), h('select', { onchange: e => set({ wealth: e.target.value }) }, ...(P ? P.wealth : [[sh.wealth, sh.wealth]]).map(([k, n]) => h('option', { value: k, selected: k === sh.wealth || null }, n))))),
    h('div', { class: 'two' },
      h('div', null, h('label', { title: 'Its prices against what things are worth (100% is the book price)' }, 'Prices (%)'), pct(sh.markup || 1, v => {
        // the prices on the shelf follow, by the same amount
        const k = v / (sh.markup || 1), stock = sh.stock.map(r => Object.assign({}, r, { price: r2(r.price * k) }));
        set({ markup: v, stock });
      })),
      h('div', null, h('label', { title: 'What it pays for things players sell it, against what they’re worth' }, 'Pays (%)'), pct(sh.buys == null ? 0.5 : sh.buys, v => set({ buys: v })))),
    h('label', { title: 'Gold pieces it has to buy with; empty for no limit' }, 'In the till (gp)'),
    h('input', { type: 'number', min: 0, step: 1, value: sh.purse == null ? '' : sh.purse, placeholder: 'No limit', onchange: e => set({ purse: e.target.value === '' ? null : Math.max(0, +e.target.value || 0) }) }),
    h('label', null, 'Notes (yours alone)'), h('textarea', { rows: 3, placeholder: 'Rumours, haggling, what the keeper wants…', onchange: e => set({ notes: e.target.value }) }, sh.notes || ''),
    h('div', { class: 'row', style: 'margin-top:10px; flex-wrap:wrap; gap:6px' },
      h('button', { class: 'btn sm', title: 'Its stock as a list of your own, to stock other shops from (and to share in a compendium pack)', onclick: () => saveAsList(sh) }, 'Save as a list…'),
      sh.list ? h('span', { class: 'muted small grow' }, 'Stocked from: ' + listName(sh.list)) : h('span', { class: 'grow' }),
      h('button', { class: 'btn sm danger', onclick: () => { if (confirm(`Delete ${sh.name}?`)) V.op({ t: 'shop.delete', id: sh.id }).then(() => closeShop(sh.id)).catch(() => {}); } }, 'Delete the shop')));
}
const listName = id => { const l = (state.camp.shopLists || []).find(x => x.id === id) || (P && P.presets.find(x => x.id === id)); return l ? l.name : 'a list that’s gone'; };
function saveAsList(sh) {
  const name = prompt('A name for the list', `${WEALTH(sh.wealth)} ${String(KIND(sh.kind)).toLowerCase()} (${sh.name})`); if (!name) return;
  const lists = clone(state.camp.shopLists || []);
  lists.push({ name: name.trim(), kind: sh.kind, wealth: sh.wealth, markup: sh.markup || 1, buys: sh.buys == null ? 0.5 : sh.buys, purse: sh.purse != null ? String(Math.round(sh.purse)) : '',
    entries: sh.stock.map(r => Object.assign(/^srd:/.test(r.item.id || '') ? { ref: r.item.id } : { item: r.item }, { chance: 1, qty: r.qty == null ? 'any' : String(r.qty) })) });
  V.op({ t: 'shopList.set', lists }).then(() => V.toast('Saved as a list: find it in Shop lists')).catch(() => {});
}

// ───────── shop lists (the GM's): the presets to look through, and their own to make and change ─────────
V.openShopLists = async function (pick) {
  const modal = $('#modal'), close = () => { if (dirty && !confirm('Close without saving your changes?')) return; modal.hidden = true; modal.replaceChildren(); };
  try { await presets(); } catch (e) { return V.toast(e.message, true); }
  await (V.loadItems ? V.loadItems().catch(() => {}) : null);
  let lists = clone(state.camp.shopLists || []), cur = pick || (lists[0] && lists[0].id) || P.presets[0].id, dirty = false, openKind = null;
  const find = id => lists.find(x => x.id === id) || P.presets.find(x => x.id === id);
  const itemOf = e => e.item || V.itemById(e.ref) || (P.fare || []).find(x => x.id === e.ref) || { name: e.ref, id: e.ref };
  const side = h('div', { class: 'ltside' }), main = h('div', { class: 'ltmain' }), status = h('span', { class: 'muted small' });
  const touch = () => { dirty = true; status.textContent = 'Not saved yet.'; };
  const save = async () => { try { await V.op({ t: 'shopList.set', lists }); dirty = false; status.textContent = 'Saved.'; lists = clone(state.camp.shopLists || lists); drawSide(); } catch (e) { /* (said) */ } };
  function drawSide() {
    const b = x => h('button', { class: x.id === cur ? 'on' : null, onclick: () => { cur = x.id; drawSide(); drawMain(); } }, x.name);
    const groups = P.kinds.map(([k, n]) => {
      const mine = P.presets.filter(x => x.kind === k); if (!mine.length) return null;
      const opened = openKind === k || mine.some(x => x.id === cur);
      return h('div', { class: 'ltgroup' }, h('button', { class: 'ltkind' + (opened ? ' open' : ''), onclick: () => { openKind = opened ? null : k; drawSide(); } }, n), opened ? mine.map(b) : null);
    });
    side.replaceChildren(
      h('div', { class: 'lthead' }, 'Yours'), ...lists.map(b),
      h('button', { class: 'ltnew', onclick: () => { const t = { id: 'k' + Math.random().toString(36).slice(2, 10), name: 'New shop list', kind: 'general', wealth: 'modest', markup: 1, buys: 0.5, purse: '10d10', entries: [] }; lists.push(t); cur = t.id; touch(); drawSide(); drawMain(); } }, '+ New list'),
      h('div', { class: 'lthead' }, 'Presets'), ...groups.filter(Boolean));
  }
  function drawMain() {
    const tb = find(cur);
    if (!tb) return main.replaceChildren(h('p', { class: 'muted' }, 'Pick a list, or make one.'));
    const ro = !!tb.preset;
    const sorted = (tb.entries || []).map((e, i) => ({ e, i, it: itemOf(e) })).sort((a, b) => a.it.name.localeCompare(b.it.name));
    const field = (label, input) => h('label', { class: 'ltf' }, h('span', null, label), input);
    const top = h('div', { class: 'ltterms' },
      ro ? h('h3', null, tb.name) : h('input', { type: 'text', class: 'ltname', value: tb.name, onchange: e => { tb.name = e.target.value.trim() || tb.name; touch(); drawSide(); } }),
      h('div', { class: 'row', style: 'gap:10px; flex-wrap:wrap' },
        field('Kind', h('select', { disabled: ro || null, onchange: e => { tb.kind = e.target.value; touch(); } }, ...P.kinds.map(([k, n]) => h('option', { value: k, selected: k === tb.kind || null }, n)))),
        field('Wealth', h('select', { disabled: ro || null, onchange: e => { tb.wealth = e.target.value; touch(); } }, ...P.wealth.map(([k, n]) => h('option', { value: k, selected: k === tb.wealth || null }, n)))),
        field('Prices %', h('input', { type: 'number', min: 5, max: 500, step: 5, value: Math.round((tb.markup || 1) * 100), disabled: ro || null, onchange: e => { tb.markup = Math.max(0.05, +e.target.value / 100 || 1); touch(); } })),
        field('Pays %', h('input', { type: 'number', min: 0, max: 500, step: 5, value: Math.round((tb.buys == null ? 0.5 : tb.buys) * 100), disabled: ro || null, onchange: e => { tb.buys = Math.max(0, +e.target.value / 100 || 0); touch(); } })),
        field('Till (gp)', h('input', { type: 'text', value: tb.purse || '', placeholder: '10d10', disabled: ro || null, title: 'Gold in the till when it’s stocked: a number or dice', onchange: e => { tb.purse = e.target.value.trim(); touch(); } }))),
      ro ? h('div', { class: 'row', style: 'gap:8px; margin-top:6px' },
        h('span', { class: 'muted small grow' }, 'A preset: copy it to change it.'),
        h('button', { class: 'btn sm', onclick: () => { const c = Object.assign(clone(tb), { id: 'k' + Math.random().toString(36).slice(2, 10), name: tb.name + ' (mine)' }); delete c.preset; lists.push(c); cur = c.id; touch(); drawSide(); drawMain(); } }, 'Copy to my lists'))
        : null);
    const rows = h('div', { class: 'ltrows shopltrows' },
      h('div', { class: 'ltrowh' }, h('span', null, 'Item'), h('span', { title: 'The chance it’s in stock when the shop is stocked' }, 'In stock'), h('span', { title: 'How many: a number, dice (1d4), or “any” for as many as wanted' }, 'How many'), h('span', null, 'Price')),
      ...sorted.map(({ e, i, it }) => h('div', { class: 'ltrow' },
        h('span', { class: 'cname', onclick: () => V.showItemCard(it) }, it.name),
        ro ? h('span', null, Math.round((e.chance == null ? 1 : e.chance) * 100) + '%') : h('input', { type: 'number', min: 0, max: 100, step: 5, value: Math.round((e.chance == null ? 1 : e.chance) * 100), onchange: ev => { e.chance = Math.max(0, Math.min(1, +ev.target.value / 100)); touch(); } }),
        ro ? h('span', null, e.qty) : h('input', { type: 'text', value: e.qty, onchange: ev => { e.qty = ev.target.value.trim() || '1'; touch(); } }),
        h('span', { class: 'muted small' }, money(gpOf(it) * (tb.markup || 1))),
        ro ? null : h('button', { class: 'cx', title: 'Take it off the list', onclick: () => { tb.entries.splice(i, 1); touch(); drawMain(); } }, '×'))));
    main.replaceChildren(top, sorted.length ? rows : h('p', { class: 'muted' }, 'Nothing on it yet.'),
      ro ? null : V.itemPicker(it => { tb.entries.push(/^srd:/.test(it.id || '') ? { ref: it.id, chance: 1, qty: '1d4' } : { item: it, chance: 1, qty: '1d4' }); touch(); drawMain(); }, 'Add an item to the list…'),
      ro ? null : h('div', { class: 'row', style: 'margin-top:10px' }, h('span', { class: 'grow' }),
        h('button', { class: 'btn sm danger', onclick: () => { if (!confirm(`Delete the list “${tb.name}”?`)) return; lists = lists.filter(x => x !== tb); cur = (lists[0] && lists[0].id) || P.presets[0].id; touch(); drawSide(); drawMain(); } }, 'Delete the list')));
  }
  modal.replaceChildren(h('div', { class: 'dialog lootdlg shopltdlg', style: 'width:min(900px,100%)' },
    h('div', { class: 'dh' }, h('h2', null, 'Shop lists'), h('button', { title: 'Close', onclick: close }, '×')),
    h('p', { class: 'muted small', style: 'margin:0 16px 8px' }, 'What a kind of shop sells, and how likely each thing is to be on the shelf. The presets come at four levels of wealth; copy one to make it your own, or save a shop’s stock as a list from the shop itself.'),
    h('div', { class: 'db ltwrap' }, side, main),
    h('div', { class: 'df' }, status, h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: close }, 'Close'), h('button', { class: 'btn primary', onclick: save }, 'Save'))));
  modal.hidden = false;
  drawSide(); drawMain();
};
})();
