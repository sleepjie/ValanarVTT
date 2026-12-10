/* The world maps: when a world has more than one map with a picture of its own (a compendium pack can bring one), a
 * button in the map's tool bar switches between them. Each has an address of its own (?atlas=<id>), so a link to the
 * site keeps the map it shows. (Versions of the main map for other times are in Through the ages.) */
'use strict';
window.ValanarWorldMaps = function (ctx) {
  const { h } = ctx;
  const cur = window.VALANAR_ATLAS_ID || '';
  const ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="8.5" cy="9" r="5.5"/><path d="M3 9h11M8.5 3.5c1.6 1.6 2.4 3.4 2.4 5.5s-.8 3.9-2.4 5.5c-1.6-1.6-2.4-3.4-2.4-5.5s.8-3.9 2.4-5.5z"/><circle cx="16.5" cy="15.5" r="4.5"/><path d="M12 15.5h9"/></svg>';
  fetch('/api/site/atlases', { credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).then(j => {
    if (!j || !Array.isArray(j.atlases)) return;
    const maps = [{ id: '', name: ctx.siteName() || 'The world' }, ...j.atlases.filter(a => a.tiles)];
    if (cur && !maps.some(m => m.id === cur)) { const a = j.atlases.find(x => x.id === cur); if (a) maps.push(a); }
    if (maps.length < 2) return;
    const rail = document.getElementById('hotbar'), after = document.getElementById('agesToggle') || document.getElementById('polToggle');
    const btn = h('button', { id: 'worldsToggle', class: cur ? 'on' : null, title: 'World maps: switch to another of this world’s maps', 'aria-label': 'World maps', html: ICON });
    if (after && after.parentNode === rail) after.after(btn); else if (rail) rail.prepend(btn); else return;
    const pop = h('div', { class: 'worldspop', hidden: true, role: 'menu' },
      h('b', null, 'World maps'),
      ...maps.map(m => h('button', { class: m.id === cur ? 'on' : null, role: 'menuitem', onclick: () => {
        if (m.id === cur) return (pop.hidden = true);
        location.href = location.pathname + (m.id ? '?atlas=' + m.id : '') + '#/map';
      } }, h('span', null, m.name), m.id === cur ? h('i', null, 'showing') : null)));
    document.body.append(pop);
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (!pop.hidden) return (pop.hidden = true);
      const r = btn.getBoundingClientRect();
      pop.style.left = (r.right + 8) + 'px'; pop.style.top = Math.max(60, r.top - 6) + 'px'; pop.hidden = false;
    });
    document.addEventListener('pointerdown', e => { if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) pop.hidden = true; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') pop.hidden = true; });
  }).catch(() => {});
};
