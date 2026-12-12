/* The world map's tool bar, down the left: the tools you reach for all the time (the ruler, travel, borders, the
 * Underdark) on it; the rest (other world maps, through the ages, tales, filters, map settings) in a
 * "More" menu beside it, each with its name and what it does; sound and music at the foot. The buttons are the
 * same ones (moved, not copied), so whatever they did they still do; one added later goes where it belongs. */
'use strict';
(function () {
const rail = document.getElementById('hotbar');
if (!rail) return;
const MORE = ['worldsToggle', 'agesToggle', 'talesToggle', 'filterToggle', 'lookToggle'];   // (in this order)
const FOOT = ['soundToggle', 'musicToggle'];
const el = (tag, attrs, ...kids) => { const e = document.createElement(tag); for (const k in attrs || {}) { if (k === 'class') e.className = attrs[k]; else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); } e.append(...kids.filter(x => x != null)); return e; };

const btn = el('button', { id: 'moreToggle', type: 'button', title: 'More: other maps, through the ages, tales, filters, map settings', 'aria-haspopup': 'menu', 'aria-expanded': 'false' });
btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5 3.5 8 12 12.5 20.5 8z"/><path d="M3.5 12 12 16.5 20.5 12"/><path d="M3.5 16 12 20.5 20.5 16"/></svg>';
const menu = el('div', { id: 'railMore', role: 'menu', hidden: '' }, el('div', { class: 'rmhead' }, 'More'));
const list = el('div', { class: 'rmlist' });
menu.append(list);
document.body.append(menu);
const foot = el('div', { class: 'railfoot' });

function place() {
  // (after the last of the everyday ones)
  const main = ['rulerToggle', 'polToggle', 'underToggle', 'reachToggle'].map(id => document.getElementById(id)).filter(b => b && b.parentNode === rail);
  const last = main.sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1).pop();
  if (last && btn.previousElementSibling !== last) last.after(btn); else if (!last && btn.parentNode !== rail) rail.prepend(btn);
  // the menu: each button with its name and what it does (from its title: "Name: what it does")
  for (const id of MORE) {
    const b = document.getElementById(id); if (!b) continue;
    if (b.parentNode !== list) {
      const [name, ...rest] = String(b.title || b.getAttribute('aria-label') || id).split(':');
      if (!b.querySelector('.rmtext')) b.append(el('span', { class: 'rmtext' }, el('b', null, name.trim()), rest.length ? el('small', null, rest.join(':').trim().replace(/^./, c => c.toUpperCase())) : null));
      b.setAttribute('role', 'menuitem');
      list.append(b);
    }
  }
  // (their order in the menu, whatever order they came in)
  for (const id of MORE) { const b = document.getElementById(id); if (b && b.parentNode === list) list.append(b); }
  // sound and music at the foot, above the fold
  const fold = document.getElementById('railFold');
  if (foot.parentNode !== rail || (fold && foot.nextSibling !== fold)) { if (fold && fold.parentNode === rail) rail.insertBefore(foot, fold); else rail.append(foot); }
  for (const id of FOOT) { const b = document.getElementById(id); if (b && b.parentNode !== foot) foot.append(b); }
  mark();
}
// the More button lit while something in it is on, and hidden when there's nothing in it
function mark() {
  const items = [...list.children].filter(b => !b.hidden);
  btn.hidden = !items.length;
  btn.classList.toggle('lit', items.some(b => b.classList.contains('on') || b.classList.contains('fxon')));
}
function open(on) {
  on = on == null ? menu.hidden : on;
  if (on) { const r = btn.getBoundingClientRect(); menu.style.left = (rail.getBoundingClientRect().right + 6) + 'px'; menu.style.top = Math.max(56, Math.min(r.top - 8, innerHeight - menu.offsetHeight - 12)) + 'px'; }
  menu.hidden = !on; btn.classList.toggle('on', on); btn.setAttribute('aria-expanded', String(on));
  if (on) { const r = btn.getBoundingClientRect(); menu.style.top = Math.max(56, Math.min(r.top - 8, innerHeight - menu.offsetHeight - 12)) + 'px'; }
}
btn.addEventListener('click', e => { e.stopPropagation(); open(); });
// a choice in it: it does its thing, and the menu gets out of the way (World maps opens its own list beside it)
list.addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.id !== 'worldsToggle') setTimeout(() => open(false), 0); else if (b) { const r = menu.getBoundingClientRect(); setTimeout(() => { const p = document.querySelector('.worldspop'); if (p && !p.hidden) { p.style.left = (r.right + 8) + 'px'; p.style.top = b.getBoundingClientRect().top - 6 + 'px'; } open(false); }, 0); } });
document.addEventListener('pointerdown', e => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) open(false); }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) open(false); });

new MutationObserver(() => place()).observe(rail, { childList: true });
new MutationObserver(() => mark()).observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });
place();
window.addEventListener('load', place);
})();
