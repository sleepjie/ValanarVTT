/* Admin: the site's name and front page, who may see it, people and their roles, backups. Only admins get here.
 * Address: #/admin */
'use strict';
window.ValanarAdmin = function (ctx) {
  const { h, $, toast } = ctx;
  const api = (url, opts) => fetch('/api/site' + url, Object.assign({ credentials: 'same-origin' }, opts)).then(async r => {
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.statusText); return j;
  });
  const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  // if drawing the page goes wrong, say what happened (never a blank page): the error, or a server that doesn't answer
  const problem = (msg) => $('#admin').replaceChildren(h('div', { class: 'adwrap' }, h('h1', null, 'Admin'), h('p', null, msg),
    h('p', { class: 'muted' }, 'Trying again usually fixes this. If it doesn’t, send that message to whoever looks after the site.'),
    h('button', { class: 'btn', onclick: () => show() }, 'Try again'), ' ', h('button', { class: 'btn', onclick: () => location.reload() }, 'Reload the page')));
  let showing = 0;
  async function show() {
    const my = ++showing, root = $('#admin');
    root.replaceChildren(h('div', { class: 'adwrap' }, h('h1', null, 'Admin'), h('p', { class: 'muted adloading' }, 'Loading…')));
    const slow = setTimeout(() => { if (my === showing && root.querySelector('.adloading')) problem('The server hasn’t answered yet (it may be busy, or the connection dropped).'); }, 12000);
    try { await draw(); } catch (e) { console.error(e); if (my === showing) problem('The admin page couldn’t be shown: ' + (e && e.message || e)); }
    finally { clearTimeout(slow); }
    if (my === showing && !root.textContent.trim()) problem('The admin page came out empty.');
  }
  // anything that goes wrong elsewhere while the admin page is empty shows here too
  const caught = e => { const r = $('#admin'); if (r && !r.hidden && !r.textContent.trim()) problem('Something went wrong: ' + ((e.error || e.reason || {}).message || e.message || e.reason || 'unknown error')); };
  window.addEventListener('error', caught); window.addEventListener('unhandledrejection', caught);
  async function draw() {
    const root = $('#admin');
    let st, users;
    try { [st, users] = await Promise.all([api('/admin/settings'), api('/admin/users')]); } catch (e) { root.replaceChildren(h('div', { class: 'adwrap' }, h('h1', null, 'Admin'), h('p', null, e.message))); return; }
    const s = st.settings, me = (window.VALANAR_SERVER || {}).user || {};
    const name = h('input', { value: s.siteName }), tag = h('input', { value: s.tagline });
    const main = h('select', null, h('option', { value: '' }, '(the index page)'), ...ctx.pages().map(p => h('option', { value: p.path, selected: p.path === s.mainPage || null }, p.path)));
    const priv = h('input', { type: 'checkbox', checked: !!s.private });
    const saveSite = () => api('/admin/settings', json('POST', { siteName: name.value.trim(), tagline: tag.value.trim(), mainPage: main.value, private: priv.checked }))
      .then(() => { toast('Saved. Reloading…'); setTimeout(() => location.reload(), 600); }).catch(e => toast(e.message, true));
    // what to send someone: the address, their name and password, in one block to copy
    const loginCard = (title, u, password) => {
      const text = `${s.siteName}: ${location.origin}/\nName: ${u.name}\nPassword: ${password}\n(Log in, then you can change the password in the table's Players tab.)`;
      const box = h('textarea', { class: 'adcopy', rows: 4, readonly: true }, text);
      const card = h('div', { class: 'adcard' }, h('b', null, title), h('p', { class: 'muted' }, 'Send them this. The password isn’t shown again (you can always give them a new one).'), box,
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => { box.select(); try { navigator.clipboard.writeText(text); toast('Copied'); } catch (e) { document.execCommand('copy'); } } }, 'Copy'),
          h('button', { class: 'btn', onclick: () => card.remove() }, 'Done')));
      return card;
    };
    const camps = () => users.campaigns || [];
    const campBoxes = (u, onChange) => camps().length ? h('div', { class: 'adcamps' }, ...camps().map(c => h('label', { class: 'inline', title: u && u.role === 'gm' ? 'Admins see every campaign' : '' },
      h('input', { type: 'checkbox', checked: (u ? c.members.includes(u.id) : false) || null, disabled: u && u.role === 'gm' ? true : null, onchange: e => onChange(c, e.target.checked, e.target) }), c.name))) : h('span', { class: 'muted' }, 'no campaigns yet');
    const peopleRows = () => users.users.map(u => h('tr', null,
      h('td', null, h('span', { class: 'adwho' }, h('span', { class: 'adav', style: `--c:${u.color}` }, (u.name || '?').trim().charAt(0).toUpperCase()), h('b', null, u.name), u.id === me.id ? h('span', { class: 'muted' }, ' (you)') : null)),
      h('td', null, h('select', { onchange: e => api('/admin/users/' + u.id, json('POST', { role: e.target.value })).then(r => { u.role = r.user.role; toast(`${u.name} is now ${u.role === 'gm' ? 'an admin' : 'a player'}`); show(); }).catch(err => { toast(err.message, true); e.target.value = u.role; }) },
        h('option', { value: 'gm', selected: u.role === 'gm' || null }, 'Admin (GM)'), h('option', { value: 'player', selected: u.role === 'player' || null }, 'Player'))),
      h('td', null, u.role === 'gm' ? h('span', { class: 'muted' }, 'all') : campBoxes(u, (c, on, box) => api('/admin/users/' + u.id, json('POST', { campaign: c.id, member: on }))
        .then(r => { users.campaigns = r.campaigns; toast(`${u.name} ${on ? 'joined' : 'left'} ${c.name}`); }).catch(err => { toast(err.message, true); box.checked = !on; }))),
      h('td', null, u.hasPassword ? 'set' : h('span', { class: 'warn' }, 'none')),
      h('td', null, new Date(u.created || 0).toLocaleDateString('en-GB')),
      h('td', null,
        h('button', { class: 'btn sm', onclick: () => { if (!confirm(`Give ${u.name} a new password? Their old one stops working and they're logged out everywhere.`)) return;
          api('/admin/users/' + u.id, json('POST', { resetPassword: true })).then(r => { u.hasPassword = true; $('#adNew').after(loginCard(`New password for ${u.name}`, u, r.password)); }).catch(e => toast(e.message, true)); } }, 'New password'),
        u.id === me.id ? null : h('button', { class: 'btn sm danger', onclick: () => { if (!confirm(`Remove ${u.name}? Their account goes; their characters stay.`)) return;
          api('/admin/users/' + u.id, { method: 'DELETE' }).then(() => { users.users = users.users.filter(x => x !== u); show(); }).catch(e => toast(e.message, true)); } }, 'Remove'))));
    // adding someone: name, role, campaigns → an account with a password to send them
    const nName = h('input', { placeholder: 'Their name, e.g. Sean' }), nRole = h('select', null, h('option', { value: 'player' }, 'Player'), h('option', { value: 'gm' }, 'Admin (GM)'));
    const nPass = h('input', { placeholder: 'Password (blank: one is made up)', type: 'text' });
    const picked = new Set();
    const addForm = h('div', { id: 'adNew', class: 'adnew' },
      h('div', { class: 'adgrid' }, h('label', null, 'Name', nName), h('label', null, 'Role', nRole), h('label', null, 'Password', nPass)),
      camps().length ? h('div', null, h('span', { class: 'muted' }, 'Campaigns they play in: '), campBoxes(null, (c, on) => { on ? picked.add(c.id) : picked.delete(c.id); })) : null,
      h('button', { class: 'btn primary', onclick: () => {
        if (!nName.value.trim()) return toast('Give them a name', true);
        if (nPass.value && nPass.value.length < 6) return toast('Passwords need at least six characters', true);
        api('/admin/users', json('POST', { name: nName.value.trim(), role: nRole.value, password: nPass.value, campaigns: [...picked] })).then(r => {
          users.users.push(r.user); users.campaigns = r.campaigns;
          show().then(() => $('#adNew').after(loginCard(`${r.user.name} can log in now`, r.user, r.password)));
        }).catch(e => toast(e.message, true));
      } }, 'Add person'));
    // each part of the page: its picture, its name, what it's for; the rail down the left goes to them
    const ICONS = {
      packs: '<path d="M4 7.5 12 3.5l8 4v9l-8 4-8-4z"/><path d="M4 7.5l8 4 8-4M12 11.5v9"/><path d="M8 5.5l8 4"/>',
      site: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.4 2.5 3.6 5.3 3.6 8.5s-1.2 6-3.6 8.5c-2.4-2.5-3.6-5.3-3.6-8.5s1.2-6 3.6-8.5z"/>',
      people: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5c0-3.4 2.7-5.5 6-5.5s6 2.1 6 5.5"/><circle cx="16.8" cy="9.5" r="2.6"/><path d="M15.5 14.3c3 .1 5.5 1.9 5.5 5.2"/>',
      setup: '<path d="M4.5 19.5 14 10"/><path d="m12.5 8.5 3 3"/><path d="M17.5 3v3.5M15.75 4.75h3.5M20.5 10v2.5M19.25 11.25h2.5M8.5 3.5V6M7.25 4.75h2.5"/>',
      map: '<path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2z"/><path d="M9 4.5v13M15 6.5v13"/>',
      import: '<path d="M4 7.5 12 3.5l8 4v9l-8 4-8-4z"/><path d="M4 7.5l8 4 8-4M12 11.5v9"/>',
      backup: '<path d="M12 3.5 19.5 6v5.5c0 4.4-3.1 7.6-7.5 9-4.4-1.4-7.5-4.6-7.5-9V6z"/><path d="M12 8.5v6M9.5 12.5 12 15l2.5-2.5"/>'
    };
    const pic = k => h('span', { class: 'adic', html: `<svg viewBox="0 0 24 24">${ICONS[k]}</svg>` });
    const sec = (id, k, title, lead, ...kids) => h('section', { id: 'ad-' + id, class: 'adsec' },
      h('header', null, pic(k), h('div', null, h('h2', null, title), lead ? h('p', { class: 'lead' }, lead) : null)), h('div', { class: 'adbody' }, ...kids));
    const parts = [
      sec('site', 'site', 'The site', 'Its name, its front page, and who can see it.',
        h('div', { class: 'adgrid' },
          h('label', null, 'Name', name), h('label', null, 'Tagline', tag),
          h('label', null, 'Front page of the wiki', main),
          h('label', { class: 'inline adtoggle' }, priv, h('span', null, h('b', null, 'Private'), h('br'), h('span', { class: 'muted' }, 'Only people who are logged in can see anything. Left off, anyone with the address can read the map, the wiki and the files that aren’t GM only, and watch the table (what the players see). Playing, changing things and GM-only pages always need a login.')))),
        h('div', { class: 'adact' }, h('button', { class: 'btn primary', onclick: saveSite }, 'Save'))),
      sec('people', 'people', 'People', 'Admins edit the map, the wiki and the files, and run the table. Players log in to read GM-free pages (if the site isn’t open to visitors) and to play in the campaigns ticked for them. You can also send an invite link from the table’s Players tab.',
        h('h3', null, 'Add someone'), addForm,
        h('h3', null, `Everyone (${users.users.length})`),
        h('div', { class: 'adtablewrap' }, h('table', { class: 'adtable' }, h('tr', null, ...['Name', 'Role', 'Campaigns', 'Password', 'Joined', ''].map(t => h('th', null, t))), peopleRows()))),
      window.ValanarSetup ? sec('setup', 'setup', 'Setup and the guide', 'The first-time setup asks about your world and brings in your map and lore; the Guide walks through each part of the format.',
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => window.ValanarSetup.open() }, 'Run the setup again'),
          h('button', { class: 'btn', onclick: () => window.ValanarSetup.guide() }, 'Show the guide'),
          h('button', { class: 'btn', onclick: () => window.ValanarSetup.open('map') }, 'Put in a new map picture')),
        h('h3', null, 'Parts of the site'),
        h('div', { class: 'adcamps adparts' }, ...[['library', 'The Library', 'The world’s own books and documents'], ['observatory', 'The Observatory', 'The constellations of the night sky'], ['tabletop', 'The tabletop', 'Battle maps, sheets and dice']].map(([k, t, d]) => h('label', { class: 'inline adtoggle' },
          h('input', { type: 'checkbox', checked: s.sections ? s.sections[k] !== false : true, onchange: e => api('/admin/settings', json('POST', { sections: { [k]: e.target.checked } }))
            .then(() => { window.ValanarSetup.sections[k] = e.target.checked; toast(`${t}: ${e.target.checked ? 'shown' : 'hidden from the top bar'}. Reloading…`); setTimeout(() => location.reload(), 700); }).catch(err => toast(err.message, true)) }),
          h('span', null, h('b', null, t), h('br'), h('span', { class: 'muted' }, d)))))) : null,
      sec('map', 'map', 'The map', null,
        h('p', null, 'Map edits (places, borders, icon types, the ruler’s scale) save to the server as you make them, with the last 30 versions kept. Switch Edit map on from the map’s top bar. To add icons, upload pictures into a ',
          h('a', { href: '#/files/' }, 'Files'), ' folder called “Map icons”.'),
        h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/map' }, 'Open the map'), h('a', { class: 'btn', href: '#/files/' }, 'Open Files'))),
      sec('import', 'import', 'Bring in a wiki', 'Got pages already, say an Obsidian vault or another wiki’s Markdown export? Zip the folder and upload it: every .md file becomes a page in the same folders. Pages whose title is already taken in that folder are left out.',
        h('label', { class: 'adfile' }, h('input', { type: 'file', accept: '.zip,application/zip', onchange: e => {
          const f = e.target.files[0]; if (!f) return;
          toast('Importing…');
          fetch('/api/site/wiki/import-zip', { method: 'POST', body: f, headers: { 'Content-Type': 'application/zip' } }).then(async r => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; })
            .then(j => { toast(`Made ${j.made} page${j.made === 1 ? '' : 's'}${j.skipped ? `, left out ${j.skipped}` : ''}.`); return ctx.reload(); }).catch(err => toast(err.message, true));
        } }), pic('import'), h('span', null, h('b', null, 'Choose a .zip'), h('br'), h('span', { class: 'muted' }, 'or drop one here')))),
      window.ValanarPacks ? sec('packs', 'packs', 'Compendium packs', 'Supplements for a world in folders anyone can read: a world map and its icons, wiki pages, monsters, items, spells, shops, battle maps, art, music, a game system. Bring a pack into this world, or make one from it to share (and, with the Steam release, the Workshop).',
        window.ValanarPacks(ctx)) : null,
      sec('backup', 'backup', 'Backups', 'Everything the site keeps (accounts, the map, the wiki and its history, files, campaigns) in one .zip. Keep a copy somewhere safe now and then.',
        h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '/api/site/admin/backup' }, 'Download a full backup'),
          h('a', { class: 'btn', href: '/api/site/wiki/export' }, 'Download the wiki as Markdown files')))
    ].filter(Boolean);
    const NAMES = { site: 'The site', people: 'People', setup: 'Setup and the guide', map: 'The map', import: 'Bring in a wiki', packs: 'Compendium packs', backup: 'Backups' };
    const rail = h('nav', { class: 'adnav' }, h('div', { class: 'adtitle' }, h('h1', null, 'Admin'), h('p', null, s.siteName)),
      ...parts.map(el => { const id = el.id.slice(3); return h('a', { href: '#/admin', 'data-sec': el.id, onclick: e => { e.preventDefault(); el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } },
        pic(id === 'backup' ? 'backup' : id), NAMES[id], id === 'people' ? h('span', { class: 'n' }, String(users.users.length)) : null); }));
    root.replaceChildren(h('div', { class: 'adwrap' }, rail, h('div', { class: 'admain' }, ...parts)));
    // the rail marks the part you're reading
    const mark = () => {
      const top = root.getBoundingClientRect().top + 90; let on = parts[0];
      for (const el of parts) if (el.getBoundingClientRect().top <= top) on = el;
      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 4) on = parts[parts.length - 1];
      for (const a of rail.querySelectorAll('a')) a.classList.toggle('on', a.dataset.sec === on.id);
    };
    root.onscroll = mark; mark();
  }
  return { show };
};
