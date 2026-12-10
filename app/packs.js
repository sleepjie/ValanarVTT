/* Compendium packs, in Admin: the packs in the packs folder, what's in each and what this world has of it; bringing
 * one in (the parts you tick), taking its cards out again, making a pack from this world, adding one from a .zip,
 * downloading one to share. The server does the work (server/packs.js, which also describes a pack's folders). */
'use strict';
window.ValanarPacks = function (ctx) {
  const { h, $, toast } = ctx;
  const api = (url, opts) => fetch('/api/packs' + url, Object.assign({ credentials: 'same-origin' }, opts)).then(async r => {
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j;
  });
  const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
  // the parts of a pack, in the order they're listed: [key, what one is called, several, where it goes]
  const PARTS = [
    ['map', 'world map', 'world maps', 'A world map of its own, to switch to from the map'], ['icons', 'map icon', 'map icons', 'For the kinds of place on the map'],
    ['wiki', 'wiki page', 'wiki pages', 'Into the wiki'], ['monsters', 'monster', 'monsters', 'The bestiary'], ['items', 'item card', 'item cards', 'The Items tab'],
    ['spells', 'spell', 'spells', 'The Spells tab'], ['features', 'feature', 'features', 'Class features, races, feats, backgrounds'],
    ['shops', 'shop list', 'shop lists', 'A campaign’s shops'], ['loot', 'loot table', 'loot tables', 'A campaign’s loot'], ['scenes', 'battle map', 'battle maps', 'A campaign’s scenes'],
    ['art', 'picture', 'pictures', 'The art library: tokens, portraits, props'], ['music', 'sound', 'sounds', 'The jukebox'], ['sheets', 'character sheet', 'character sheets', 'A game system'],
    ['trees', 'skill tree', 'skill trees', 'A campaign’s skill trees (class progression)']
  ];
  const CAMPAIGN_PARTS = new Set(['shops', 'loot', 'scenes', 'trees']);
  const countOf = (c, k) => k === 'map' ? (c.map ? 1 : 0) : (+c[k] || 0);
  // "3 monsters", "1 monster"
  const say = (k, num) => { const p = PARTS.find(x => x[0] === k) || [k, k, k]; return `${num} ${num === 1 ? p[1] : p[2]}`; };
  const chips = c => PARTS.filter(([k]) => countOf(c, k)).map(([k]) => h('span', { class: 'pkchip' },
    k === 'map' ? (c.map.picture ? 'a world map' : `a map’s places (${c.map.places})`) : say(k, countOf(c, k))));
  let state = null;
  const el = h('div', { class: 'packs' });

  async function load() {
    try { state = await api(''); } catch (e) { el.replaceChildren(h('p', { class: 'muted' }, e.message)); return; }
    draw();
  }
  function draw() {
    const desktop = !!window.desktop;
    const up = h('label', { class: 'adfile pkup' }, h('input', { type: 'file', accept: '.zip,application/zip', onchange: e => upload(e.target.files[0]) }),
      h('span', null, h('b', null, 'Add a pack'), h('br'), h('span', { class: 'muted' }, 'a .zip, or drop one here')));
    el.replaceChildren(
      h('div', { class: 'row pktop' }, up,
        h('button', { class: 'btn primary', onclick: makeDialog }, 'Make a pack from this world…')),
      h('p', { class: 'muted small' }, 'Packs folder: ', h('code', null, state.folder),
        desktop ? ' (shared by every world in the app: a pack added once can go into any of them).' : '.',
        state.others.length ? ` Also read from: ${state.others.join(', ')}.` : ''),
      state.packs.length ? h('div', { class: 'pkgrid' }, ...state.packs.map(card))
        : h('p', { class: 'pkempty' }, 'No packs yet. A pack is a folder of supplements for a world (a world map and its icons, wiki pages, monsters, items, spells, shops, battle maps, art, music, a game system’s character sheets). Add one from a .zip, or make one from this world to share.'));
  }
  function card(p) {
    const iw = p.inWorld;
    const when = iw && iw.at ? new Date(iw.at).toLocaleDateString() : '';
    return h('div', { class: 'pkcard' + (iw ? ' in' : '') },
      h('div', { class: 'pkcover' }, p.cover ? h('img', { src: `/api/packs/${encodeURIComponent(p.id)}/cover`, alt: '' }) : h('span', { class: 'pkph' }, p.name.slice(0, 1))),
      h('div', { class: 'pkbody' },
        h('div', { class: 'pkname' }, h('b', null, p.name), p.version ? h('span', { class: 'muted small' }, ' v' + p.version) : null),
        p.author ? h('div', { class: 'muted small' }, 'by ' + p.author) : null,
        p.description ? h('p', { class: 'pkdesc' }, p.description) : null,
        h('div', { class: 'pkchips' }, ...chips(p.contents)),
        h('div', { class: 'pkstate small' }, iw ? `In this world since ${when}: ${(iw.parts || []).map(k => (PARTS.find(x => x[0] === k) || [k, k, k])[2]).join(', ')}` : 'Not in this world'),
        h('div', { class: 'row pkact' },
          h('button', { class: 'btn primary', onclick: () => bringDialog(p) }, iw ? 'Bring in more…' : 'Bring into this world…'),
          iw && iw.ids && Object.values(iw.ids).some(l => l && l.length) ? h('button', { class: 'btn', title: 'Its monsters, items, spells and features out of the compendium again (pages, maps, art and the rest, now this world’s own, stay)', onclick: () => {
            if (!confirm(`Take ${p.name}’s monsters, items, spells and features out of this world’s compendium?`)) return;
            api(`/${encodeURIComponent(p.id)}/out`, { method: 'POST' }).then(r => { toast('Taken out: ' + Object.entries(r.gone).filter(([, v]) => v).map(([k, v]) => `${v} ${k}`).join(', ')); load(); }).catch(e => toast(e.message, true));
          } }, 'Take its cards out') : null,
          h('a', { class: 'btn', href: `/api/packs/${encodeURIComponent(p.id)}/zip`, title: 'The pack as a .zip, to share' }, 'Download'),
          p.mine ? h('button', { class: 'btn danger', title: 'Out of the packs folder (what it brought into worlds stays)', onclick: () => {
            if (!confirm(`Remove ${p.name} from the packs folder? What it brought into worlds stays in them.`)) return;
            api(`/${encodeURIComponent(p.id)}`, { method: 'DELETE' }).then(() => { toast('Removed'); load(); }).catch(e => toast(e.message, true));
          } }, 'Remove') : null)));
  }
  function upload(f) {
    if (!f) return;
    toast('Adding the pack…');
    fetch('/api/packs/upload?name=' + encodeURIComponent(f.name), { method: 'POST', body: f, headers: { 'Content-Type': 'application/zip' } })
      .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j; })
      .then(j => { toast(`Added: ${j.pack.name}`); return load(); }).catch(e => toast(e.message, true));
  }
  const modal = () => $('#modal');
  const close = () => { modal().hidden = true; modal().replaceChildren(); };
  function bringDialog(p) {
    const c = p.contents, have = PARTS.filter(([k]) => countOf(c, k));
    const picked = new Set(have.map(([k]) => k).filter(k => !(p.inWorld && (p.inWorld.parts || []).includes(k))));
    const camp = h('select', null, ...state.campaigns.map(x => h('option', { value: x.id }, x.name)));
    const wikiFolder = h('input', { type: 'checkbox', checked: true });
    const row = ([k, one, many, where]) => h('label', { class: 'pkpick' },
      h('input', { type: 'checkbox', checked: picked.has(k), onchange: e => { e.target.checked ? picked.add(k) : picked.delete(k); campRow.hidden = ![...picked].some(x => CAMPAIGN_PARTS.has(x)); } }),
      h('span', null, h('b', null, k === 'map' ? (c.map.picture ? 'Its world map' : 'Its map’s places') : say(k, countOf(c, k))),
        h('br'), h('span', { class: 'muted small' }, where), p.inWorld && (p.inWorld.parts || []).includes(k) ? h('span', { class: 'pkalready' }, ' already brought in') : null));
    const campRow = h('label', { class: 'pkcamp' }, 'Into the campaign ', camp);
    campRow.hidden = ![...picked].some(x => CAMPAIGN_PARTS.has(x)) || !state.campaigns.length;
    modal().replaceChildren(h('div', { class: 'dialog pkdlg' },
      h('div', { class: 'dh' }, h('h2', null, `Bring ${p.name} into this world`), h('button', { onclick: close }, '×')),
      h('div', { class: 'db' },
        h('p', { class: 'muted small' }, 'Tick what to bring in. Wiki pages, maps, icons, art, music, shop lists and battle maps become this world’s own, to change as you like; monsters, items, spells and features go into the compendium under the pack’s name.'),
        h('div', { class: 'pkpicks' }, ...have.map(row)),
        countOf(c, 'wiki') ? h('label', { class: 'inline' }, wikiFolder, ` Put the wiki pages in a folder called “${p.name}”`) : null,
        state.campaigns.length ? campRow : h('p', { class: 'muted small' }, 'Shop lists, loot tables and battle maps go into a campaign: make one at the table first.')),
      h('div', { class: 'df' }, h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: close }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: async e => {
          if (!picked.size) return toast('Tick something to bring in', true);
          e.target.disabled = true; e.target.textContent = 'Bringing it in…';
          try {
            const r = await api(`/${encodeURIComponent(p.id)}/in`, json('POST', { parts: [...picked], campaign: camp.value || null, wikiFolder: wikiFolder.checked }));
            close(); toast('Brought in: ' + said(r.did)); load();
            if (r.did.wiki && ctx.reload) ctx.reload();
          } catch (err) { e.target.disabled = false; e.target.textContent = 'Bring it in'; toast(err.message, true); }
        } }, 'Bring it in'))));
    modal().hidden = false;
  }
  const said = did => Object.entries(did).map(([k, v]) => {
    if (k === 'map') return 'a world map';
    if (k === 'tiles') return null;
    return say(k, v && typeof v === 'object' ? (v.made != null ? v.made : (v.added || 0) + (v.replaced || 0)) : +v || 0);
  }).filter(Boolean).join(', ');

  // ───────── making a pack from this world ─────────
  async function makeDialog() {
    let src; try { src = await api('/sources'); } catch (e) { return toast(e.message, true); }
    const picked = new Set(), sel = { wiki: new Set(), sources: new Set(), scenes: new Set(), art: new Set(), music: new Set(), sheets: new Set() };
    const name = h('input', { type: 'text', placeholder: 'The name of the pack', style: 'width:100%' }), author = h('input', { type: 'text', placeholder: 'You', style: 'width:100%' });
    const version = h('input', { type: 'text', value: '1.0', style: 'width:90px' }), desc = h('textarea', { rows: 3, placeholder: 'What’s in it, and what it’s for', style: 'width:100%' });
    const mapPic = h('input', { type: 'checkbox' }), gmOnly = h('input', { type: 'checkbox' });
    const camp = h('select', null, h('option', { value: '' }, '(none)'), ...src.campaigns.map(c => h('option', { value: c.id }, c.name)));
    const subList = (title, entries, set) => entries.length ? h('details', { class: 'pksub' }, h('summary', null, title),
      h('div', { class: 'pksubl' }, ...entries.map(([v, label]) => h('label', { class: 'inline' }, h('input', { type: 'checkbox', onchange: e => e.target.checked ? set.add(v) : set.delete(v) }), ' ' + label))),
      h('p', { class: 'muted small' }, 'None ticked: all of them.')) : null;
    const tick = (k, label, extra) => h('div', { class: 'pkpick' }, h('label', { class: 'inline' }, h('input', { type: 'checkbox', onchange: e => e.target.checked ? picked.add(k) : picked.delete(k) }), ' ', h('b', null, label)), extra || null);
    const sum = o => Object.values(o || {}).reduce((s, v) => s + v, 0);
    const books = k => Object.entries(src[k] || {}).map(([b, c]) => [b, `${b} (${c})`]);
    const campBox = h('div', { class: 'pkcampbox' });
    const drawCamp = () => {
      const c = src.campaigns.find(x => x.id === camp.value);
      sel.scenes.clear();
      campBox.replaceChildren(...(c ? [
        tick('shops', `Shop lists (${c.shops})`), tick('loot', `Loot tables (${c.loot})`), tick('trees', `Skill trees (${c.trees || 0})`),
        tick('scenes', `Battle maps (${c.scenes.length})`, subList('Which ones', c.scenes.map(s => [s.id, s.folder ? `${s.folder} › ${s.name}` : s.name]), sel.scenes)),
        c.items ? h('p', { class: 'muted small' }, `Its ${n(c.items, 'homebrew item card')} go with Item cards.`) : null
      ] : [h('p', { class: 'muted small' }, 'Pick a campaign for its shop lists, loot tables, skill trees and battle maps.')]));
    };
    camp.onchange = drawCamp; drawCamp();
    modal().replaceChildren(h('div', { class: 'dialog pkdlg pkmake' },
      h('div', { class: 'dh' }, h('h2', null, 'Make a pack from this world'), h('button', { onclick: close }, '×')),
      h('div', { class: 'db' },
        h('div', { class: 'pkgrid2' }, h('label', null, 'Name', name), h('label', null, 'By', author), h('label', null, 'Version', version)),
        h('label', null, 'Description', desc),
        h('h3', null, 'What goes in'),
        tick('map', `The world map (${src.map.places} places, the kinds of place, nations, borders)`, h('label', { class: 'inline pkindent' }, mapPic, ` With its picture too (${Math.round(src.map.pictureBytes / 1048576)} MB)`)),
        tick('icons', `The map’s own icons (${src.map.icons})`),
        tick('wiki', `Wiki pages (${sum(src.wiki)})`, [subList('Which folders', Object.entries(src.wiki).map(([f, c]) => [f, `${f} (${c})`]), sel.wiki),
          src.gmOnly ? h('label', { class: 'inline pkindent' }, gmOnly, ` The ${n(src.gmOnly, 'GM-only page')} too`) : null]),
        tick('monsters', `Monsters (${sum(src.monsters)})`, subList('From which books', books('monsters'), sel.sources)),
        tick('items', `Item cards (${sum(src.items)}, and a campaign’s homebrew)`, subList('From which books', books('items'), sel.sources)),
        tick('spells', `Spells (${sum(src.spells)})`, subList('From which books', books('spells'), sel.sources)),
        tick('features', `Features (${sum(src.features)})`, subList('From which books', books('features'), sel.sources)),
        h('div', { class: 'pkpick' }, h('label', null, 'From the campaign ', camp), campBox),
        tick('art', `Art (${say('art', sum(src.art))})`, subList('Which folders', Object.entries(src.art).map(([f, c]) => [f, `${f} (${c})`]), sel.art)),
        tick('music', `Music and sounds (${say('music', src.music.reduce((s, x) => s + x.n, 0))})`, subList('Which jukebox folders', src.music.map(x => [x.id, `${x.name} (${x.n})`]), sel.music)),
        src.sheets.length ? tick('sheets', `Character sheets (${src.sheets.length})`, subList('Which', src.sheets.map(x => [x.id, x.name]), sel.sheets)) : null),
      h('div', { class: 'df' }, h('div', { class: 'grow' }), h('button', { class: 'btn', onclick: close }, 'Cancel'),
        h('button', { class: 'btn primary', onclick: async e => {
          if (!name.value.trim()) return toast('Give the pack a name', true);
          if (!picked.size) return toast('Tick something to put in it', true);
          e.target.disabled = true; e.target.textContent = 'Making it…';
          try {
            const r = await api('/make', json('POST', { name: name.value.trim(), author: author.value.trim(), version: version.value.trim(), description: desc.value.trim(),
              parts: [...picked], mapPicture: mapPic.checked, gmOnly: gmOnly.checked, campaign: camp.value || null, wikiFolders: [...sel.wiki], sources: [...sel.sources],
              scenes: [...sel.scenes], artFolders: [...sel.art], musicFolders: [...sel.music], sheets: sel.sheets.size ? [...sel.sheets] : src.sheets.map(x => x.id) }));
            close(); toast(`Made “${r.pack.name}”: ${said(r.made)}`); load();
          } catch (err) { e.target.disabled = false; e.target.textContent = 'Make the pack'; toast(err.message, true); }
        } }, 'Make the pack'))));
    modal().hidden = false;
    name.focus();
  }
  // a .zip dropped anywhere on the section
  el.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); el.classList.add('pkdrop'); } });
  el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('pkdrop'); });
  el.addEventListener('drop', e => { el.classList.remove('pkdrop'); const f = [...e.dataTransfer.files].find(x => /\.zip$/i.test(x.name)); if (f) { e.preventDefault(); upload(f); } });
  load();
  return el;
};
