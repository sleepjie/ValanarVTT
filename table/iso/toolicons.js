/* The map forge's tool buttons (forge.html, topdown.js): an icon over each tool's name. */
'use strict';
window.FORGE_ICONS = {
  bridge: '<path d="M3 15c3-5 15-5 18 0"/><path d="M3 15v4M21 15v4M7.5 11.8V19M12 10.8V19M16.5 11.8V19"/>',
  erase: '<path d="M16.5 4.5l3.8 3.8-9.8 9.8H6.7l-3-3z"/><path d="M10 8.5l6 6M6.7 18.1H20"/>',
  select: '<path d="M5 3.5l13 7-5.6 1.6L10 18z"/><path d="M12.6 12.4l4.6 6"/>',
  pipette: '<path d="M14.5 5.5l4 4M17.5 3.5a2.1 2.1 0 0 1 3 3l-2 2-3-3z"/><path d="M15.5 8.5 7 17l-3 1 1-3 8.5-8.5"/>',
  pan: '<path d="M12 3v18M3 12h18"/><path d="M9.5 5.5 12 3l2.5 2.5M9.5 18.5 12 21l2.5-2.5M5.5 9.5 3 12l2.5 2.5M18.5 9.5 21 12l-2.5 2.5"/>',
  wall: '<path d="M3 6h18v12H3z"/><path d="M3 10h18M3 14h18M8 6v4M15 6v4M11.5 10v4M5 14v4M12 14v4M18 14v4"/>',
  door: '<path d="M6 21V4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21M3.5 21h17"/><circle cx="14.6" cy="12.5" r="1" fill="currentColor"/>',
  room: '<path d="M4 4h16v16H4z" stroke-dasharray="3 2.2"/><path d="M8 8h8v8H8z"/>',
  fill: '<path d="M5 11l7-7 7 7-7 7z"/><path d="M5 11h14"/><path d="M19.5 15.5c0 1.2.8 2.2 1.5 2.2s1.5-1 1.5-2.2-1.5-3-1.5-3-1.5 1.8-1.5 3z" transform="translate(-2 0)"/>'
};
// a tool's button contents: its icon, then its name
window.forgeToolFace = (k, name) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'tic');
  s.innerHTML = window.FORGE_ICONS[k] || ''; const t = document.createElement('span'); t.textContent = name; return [s, t];
};
// the top bar's buttons: an icon before each name
Object.assign(window.FORGE_ICONS, {
  newmap: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14 3v5h5M12.5 11v6M9.5 14h6"/>',
  open: '<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h5l2 2.2h8A1.5 1.5 0 0 1 21 9.7v8.8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/>',
  save: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5"/><path d="M5 17v3h14v-3"/>',
  png: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17.5l5-5 4 4 2.5-2.5 4.5 4.5"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  use: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
});
addEventListener('DOMContentLoaded', () => {
  for (const id of ['newmap', 'open', 'save', 'png', 'close', 'use']) {
    const b = document.getElementById(id); if (!b || b.querySelector('svg') || (id === 'close' && /←/.test(b.textContent))) continue;
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'tic'); s.innerHTML = window.FORGE_ICONS[id];
    b.prepend(s);
  }
});

// ───── the tools on the map itself: a strip down its left side, always there, each with a key ─────
Object.assign(window.FORGE_ICONS, {
  paint: '<path d="M18.5 3.5l2 2-8.8 8.8-2.5.5.5-2.5z"/><path d="M9.2 14.8c-2.2-.3-4 1-4.2 3.2-.1 1.2-.8 2-2 2.5 3 .9 6.5-.2 7-3.2"/>',
  terrain: '<path d="M18.5 3.5l2 2-8.8 8.8-2.5.5.5-2.5z"/><path d="M9.2 14.8c-2.2-.3-4 1-4.2 3.2-.1 1.2-.8 2-2 2.5 3 .9 6.5-.2 7-3.2"/>',
  grow: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><path d="M12 8v8M8 12h8"/>'
});
// which key picks which tool (the same in both forges)
window.FORGE_KEYS = { paint: 'B', terrain: 'B', room: 'M', fill: 'G', door: 'O', wall: 'W', bridge: 'N', erase: 'E', select: 'V', pipette: 'I', pan: 'H' };
// tools: [[kind, name]]; current: the kind in hand; pick(kind)
window.forgeToolbar = function (tools, current, pick) {
  const main = document.querySelector('main'); if (!main) return;
  let bar = main.querySelector('.mtools');
  if (!bar) { bar = document.createElement('div'); bar.className = 'mtools'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Tools'); main.append(bar); }
  bar.replaceChildren(...tools.map(([k, name]) => {
    const key = window.FORGE_KEYS[k], b = document.createElement('button');
    b.className = 'mtool' + (current === k ? ' on' : ''); b.title = name + (key ? ` (${key})` : ''); b.setAttribute('aria-label', b.title);
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'tic'); s.innerHTML = window.FORGE_ICONS[k] || '';
    b.append(s); if (key) { const kb = document.createElement('kbd'); kb.textContent = key; b.append(kb); }
    b.onclick = () => pick(k); return b;
  }));
  bar._tools = tools; bar._pick = pick;
};
// a tool's key pressed (no Ctrl, Alt or typing): true when it picked one
window.forgeToolKey = function (e) {
  if (e.ctrlKey || e.metaKey || e.altKey || (e.target && e.target.matches && e.target.matches('input,select,textarea'))) return false;
  const bar = document.querySelector('main .mtools'); if (!bar || !bar._tools) return false;
  const k = e.key.toUpperCase(), hit = bar._tools.find(([t]) => window.FORGE_KEYS[t] === k);
  if (!hit) return false;
  e.preventDefault(); bar._pick(hit[0]); return true;
};
// growing (or shrinking) the map by its edges: a button in the corner opens four arrows, each adding squares on that side
window.forgeGrowControl = function (grow, sizeText) {
  const hud = document.querySelector('main .hud'); if (!hud || hud.querySelector('.growbtn')) return;
  const btn = document.createElement('button'); btn.className = 'btn growbtn'; btn.title = 'Make the map bigger (or smaller) at its edges';
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'tic'); s.innerHTML = window.FORGE_ICONS.grow;
  btn.append(s, document.createTextNode(' Size'));
  const pop = document.createElement('div'); pop.className = 'growpop'; pop.hidden = true;
  const step = () => +pop.querySelector('select').value;
  const mk = (label, dl, dt, dr, db, title) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = label; b.title = title; b.onclick = () => { const n = step(); grow(dl * n, dt * n, dr * n, db * n); info(); }; return b; };
  const info = () => { pop.querySelector('.gsize').textContent = sizeText(); };
  pop.innerHTML = '<div class="gh">Add squares at an edge (− takes them off)</div>';
  const grid = document.createElement('div'); grid.className = 'ggrid';
  grid.append(document.createElement('span'), mk('▲ +', 0, 1, 0, 0, 'More at the top'), document.createElement('span'),
    mk('◀ +', 1, 0, 0, 0, 'More on the left'), Object.assign(document.createElement('b'), { className: 'gsize' }), mk('+ ▶', 0, 0, 1, 0, 'More on the right'),
    document.createElement('span'), mk('▼ +', 0, 0, 0, 1, 'More at the bottom'), document.createElement('span'));
  const grid2 = document.createElement('div'); grid2.className = 'ggrid small';
  grid2.append(document.createElement('span'), mk('▲ −', 0, -1, 0, 0, 'Less at the top'), document.createElement('span'),
    mk('◀ −', -1, 0, 0, 0, 'Less on the left'), document.createElement('span'), mk('− ▶', 0, 0, -1, 0, 'Less on the right'),
    document.createElement('span'), mk('▼ −', 0, 0, 0, -1, 'Less at the bottom'), document.createElement('span'));
  const sel = document.createElement('select'); sel.innerHTML = '<option value="1">1 square</option><option value="5" selected>5 squares</option><option value="10">10 squares</option>';
  const row = document.createElement('div'); row.className = 'grow-row'; row.append('By ', sel);
  const hint = document.createElement('p'); hint.className = 'note'; hint.textContent = 'Or paint past the edge: the map grows to take it.';
  pop.append(grid, row, grid2, hint);
  btn.onclick = () => { pop.hidden = !pop.hidden; if (!pop.hidden) info(); };
  document.addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && e.target !== btn && !btn.contains(e.target)) pop.hidden = true; });
  hud.append(btn); hud.parentNode.append(pop);
};
