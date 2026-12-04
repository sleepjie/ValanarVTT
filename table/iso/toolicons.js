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
