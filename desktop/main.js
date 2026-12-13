// The desktop app: a main menu (menu.html: which world, where to start, the rules for new campaigns, whether players can
// join from a browser), then the site's own server (../server/server.js, unchanged) started on this computer for that
// world, and the site opened in this window. Each world is a folder of its own in the user's app-data folder, served
// on a port of its own (so what a browser remembers for one world, like the last campaign, stays with it).
// Nothing here is particular to the site's pages: whatever shell the app ends up in (this, or a Unity one later), the
// server, the site and the worlds carry over as they are.
'use strict';
const { app, BrowserWindow, Menu, shell, dialog, clipboard, ipcMain } = require('electron');
const { fork } = require('child_process');
const path = require('path');
const fs = require('fs');
const net = require('net');
const http = require('http');
const os = require('os');
const tunnel = require('./tunnel');

// the site: next to this folder while developing; in the app's resources once installed
const SITE = app.isPackaged ? path.join(process.resourcesPath, 'site') : path.resolve(__dirname, '..');
const USER = app.getPath('userData');
const WORLDS = path.join(USER, 'worlds');             // a folder each: the world's map, wiki, campaigns, uploads
const LOGS = path.join(USER, 'logs');
const PACKS = path.join(USER, 'packs');               // compendium packs, shared by every world (Admin › Compendium packs)
const SETTINGS = path.join(USER, 'desktop.json');     // this app's own settings (window size, the menu's choices)
let DATA = null;                                      // the world being played

// the GPU, whatever the browser's list of known-bad graphics cards says, and the faster one on laptops with two
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('force_high_performance_gpu');

if (!app.requestSingleInstanceLock()) { app.quit(); return; }

const readSettings = () => { try { return JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); } catch (e) { return {}; } };
let settings = readSettings();
const saveSettings = () => { try { fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2)); } catch (e) { /* not saved */ } };

let server = null, port = 0, win = null, quitting = false, logStream = null, current = null;

// ───── worlds
const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 40) || 'world';
function worldName(id) {
  try { const c = JSON.parse(fs.readFileSync(path.join(WORLDS, id, 'config.json'), 'utf8')); if (c.site && c.site.siteName) return c.site.siteName; } catch (e) { /* not started yet */ }
  return id;
}
function listWorlds() {
  fs.mkdirSync(WORLDS, { recursive: true });
  // (from the first version, which kept one world in "data": it becomes a world like any other)
  const old = path.join(USER, 'data');
  if (fs.existsSync(old)) try { fs.renameSync(old, path.join(WORLDS, 'my-world')); } catch (e) { /* in use: next time */ }
  let ids = fs.readdirSync(WORLDS, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
  if (!ids.length) { newWorld('My World'); ids = ['my-world']; }
  return ids.map(id => { let t = 0; try { t = fs.statSync(path.join(WORLDS, id)).mtimeMs; } catch (e) { /* gone */ } return { id, name: worldName(id), modified: t }; })
    .sort((a, b) => (b.id === settings.world) - (a.id === settings.world) || b.modified - a.modified);
}
function newWorld(name) {
  name = String(name || '').trim().slice(0, 60) || 'New world';
  let id = slug(name), n = 2; while (fs.existsSync(path.join(WORLDS, id))) id = slug(name) + '-' + n++;
  fs.mkdirSync(path.join(WORLDS, id), { recursive: true });
  // the site's name, set before it ever starts (the server keeps the rest of its settings beside it)
  fs.writeFileSync(path.join(WORLDS, id, 'config.json'), JSON.stringify({ site: { siteName: name } }, null, 2));
  return id;
}
// A world brought in from a folder: a site's folder (one with vtt-data in it, like the one the website runs from), or a
// world's own folder. Its data is copied, with the site's map (tiles, maps, mapinfo.js) and icons when the folder has
// them, so the world shows its own map here. Nothing in the folder is changed. onCount(files copied so far).
async function importWorld(from, onCount) {
  const has = (...p) => fs.existsSync(path.join(from, ...p));
  const data = has('vtt-data') ? path.join(from, 'vtt-data') : (has('site') || has('campaigns') || has('config.json')) ? from : null;
  if (!data) throw new Error('That folder has no world in it: choose the folder the website runs from (the one with vtt-data in it), or a world’s own folder.');
  let name = path.basename(from);
  try { const c = JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8')); if (c.site && c.site.siteName) name = c.site.siteName; } catch (e) { /* the folder's name */ }
  if (name === 'map-viewer' || name === 'vtt-data') name = 'Imported world';
  const id = newWorld(name), to = path.join(WORLDS, id);
  let n = 0;
  const skip = f => /(^|[\\/])(sessions\.json|.*\.tmp|.*\.rar|.*\.psd)$/i.test(f);
  async function copy(a, b) {
    const st = await fs.promises.stat(a);
    if (st.isDirectory()) { await fs.promises.mkdir(b, { recursive: true }); for (const e of await fs.promises.readdir(a)) if (!e.startsWith('.')) await copy(path.join(a, e), path.join(b, e)); return; }
    if (skip(a)) return;
    await fs.promises.copyFile(a, b);
    if (++n % 200 === 0) onCount(n);
  }
  try {
    await copy(data, to);
    if (data !== from) for (const extra of ['tiles', 'maps', 'icons', 'mapinfo.js']) if (has(extra)) await copy(path.join(from, extra), path.join(to, extra));
  } catch (e) { throw new Error('The copy stopped part way: ' + e.message + '. The half-made world is in ' + to + ': delete it and try again.'); }
  // on this computer the world's GM is logged in without a password, whatever the site it came from did
  const cf = path.join(to, 'config.json');
  let c = {}; try { c = JSON.parse(fs.readFileSync(cf, 'utf8')); } catch (e) { /* none */ }
  Object.assign(c, { localNoLogin: true, publicUrl: '' }); c.site = Object.assign({ siteName: name }, c.site || {});
  fs.writeFileSync(cf, JSON.stringify(c, null, 2));
  onCount(n);
  return { id, files: n };
}
// each world its own port, kept: 8642 for the first, then up from there
function portFor(id) {
  settings.ports = settings.ports || {};
  if (!settings.ports[id]) { const used = new Set(Object.values(settings.ports)); let p = 8642; while (used.has(p)) p++; settings.ports[id] = p; saveSettings(); }
  return settings.ports[id];
}
// where a world opens: the menu's choice to a page of the site
const START = { map: '', wiki: '#/wiki', library: '#/library', table: 'table/', campaigns: 'table/?list' };

// who can join: 'off' (this computer), 'lan' (the same network), 'web' (anywhere: a public link, tunnel.js)
// (settings.share was true/false before 'web')
const shareMode = () => settings.share === true || settings.share === 'lan' ? 'lan' : settings.share === 'web' ? 'web' : 'off';

// ───── the server
// a port: the one used last time if it's free (so links people were sent keep working), else any free one
function freePort(want) {
  const tryPort = p => new Promise(res => { const s = net.createServer(); s.once('error', () => res(null)); s.listen(p, '0.0.0.0', () => { const got = s.address().port; s.close(() => res(got)); }); });
  return (want ? tryPort(want) : Promise.resolve(null)).then(p => p || tryPort(0));
}
// up when it answers
function waitUp(p, ms) {
  const t0 = Date.now();
  return new Promise((res, rej) => {
    const ping = () => {
      const req = http.get({ host: '127.0.0.1', port: p, path: '/api/me', timeout: 2000 }, r => { r.resume(); res(); });
      req.on('error', () => { if (!server) return rej(new Error('The server stopped while starting')); if (Date.now() - t0 > ms) rej(new Error('The server took too long to start')); else setTimeout(ping, 200); });
      req.on('timeout', () => req.destroy());
    };
    ping();
  });
}
async function startServer() {
  fs.mkdirSync(DATA, { recursive: true }); fs.mkdirSync(LOGS, { recursive: true });
  port = await freePort(portFor(current));
  if (port !== settings.ports[current]) { settings.ports[current] = port; saveSettings(); }
  logStream = fs.createWriteStream(path.join(LOGS, 'server.log'), { flags: 'a' });
  logStream.write(`\n──── ${new Date().toISOString()} · port ${port} · ${{ lan: 'shared on the network', web: 'players from anywhere', off: 'this computer only' }[shareMode()]}\n`);
  // Electron's own Node runs the server (no separate Node install needed)
  server = fork(path.join(SITE, 'server', 'server.js'), [], {
    cwd: SITE, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: Object.assign({}, process.env, { ELECTRON_RUN_AS_NODE: '1', VTT_DATA: DATA, VTT_PORT: String(port), VTT_HOST: shareMode() === 'lan' ? '0.0.0.0' : '127.0.0.1', VTT_DESKTOP: '1', VTT_PACKS: PACKS })
  });
  server.stdout.pipe(logStream, { end: false }); server.stderr.pipe(logStream, { end: false });
  server.on('exit', code => {
    server = null;
    if (quitting) return;
    dialog.showMessageBox({ type: 'error', title: 'The server stopped', message: 'The server stopped unexpectedly' + (code != null ? ` (code ${code})` : '') + '.', detail: 'Your work up to the last save is safe. The log is in ' + LOGS, buttons: ['Restart it', 'Open the log folder', 'Quit'] })
      .then(({ response }) => { if (response === 0) restart(); else if (response === 1) { shell.openPath(LOGS); app.quit(); } else app.quit(); });
  });
  await waitUp(port, 60000);
}
// ───── players from anywhere: the public link (tunnel.js), started once the server's up, stopped with it
let link = null;          // { url, stop } while it runs
let linking = false;
async function startLink(quiet) {
  if (link || linking || !server) return link;
  linking = true; buildMenu();
  try {
    let [exe, dest] = tunnel.locate(app.isPackaged ? process.resourcesPath : null, USER);
    if (!exe) {
      if (!tunnel.canDownload()) throw new Error('This needs Cloudflare’s free cloudflared program, which isn’t made for this computer: install it from Cloudflare, then try again.');
      const { response } = await dialog.showMessageBox(win, { type: 'question', title: 'Players from anywhere', buttons: ['Download it', 'Not now'], defaultId: 0, cancelId: 1,
        message: 'This needs Cloudflare’s free cloudflared program (about 60 MB, once).',
        detail: 'It gives your world a public address while you play, with no account or router settings. Download it from Cloudflare’s GitHub page now?' });
      if (response !== 0) throw Object.assign(new Error('cancelled'), { quiet: true });
      exe = await tunnel.download(dest, f => { if (win) win.setProgressBar(f); });
      if (win) win.setProgressBar(-1);
    }
    const logT = fs.createWriteStream(path.join(LOGS, 'link.log'), { flags: 'a' });
    logT.write(`\n──── ${new Date().toISOString()} · port ${port}\n`);
    const p = port;
    link = await tunnel.start({ exe, port: p, log: t => logT.write(t), onExit: () => {
      const was = link; link = null; buildMenu();
      if (was && server && port === p && !quitting) dialog.showMessageBox(win, { type: 'warning', title: 'The link for players stopped', message: 'The link for players stopped working.', detail: 'Players will lose their connection. Start a new link (players will need the new address)?', buttons: ['Start a new link', 'Not now'] })
        .then(({ response }) => { if (response === 0) startLink(); });
    } });
    if (server) server.send({ type: 'publicUrl', url: link.url });
    buildMenu();
    if (!quiet) showLink();
    return link;
  } catch (e) {
    if (win) win.setProgressBar(-1);
    if (!e.quiet) dialog.showMessageBox(win, { type: 'error', title: 'Players from anywhere', message: 'The link for players couldn’t be started.', detail: (e.message || String(e)) + '\n\nThe details are in link.log in ' + LOGS });
    settings.share = 'off'; saveSettings();
    return null;
  } finally { linking = false; buildMenu(); }
}
function stopLink() {
  if (!link) return;
  const l = link; link = null; l.stop();
  if (server) try { server.send({ type: 'publicUrl', url: '' }); } catch (e) { /* gone */ }
  buildMenu();
}
function showLink() {
  if (!link) return;
  dialog.showMessageBox(win, { type: 'info', title: 'Players can join from anywhere', message: 'Your world is online while you play.',
    detail: `Its address for this session:\n${link.url}\n\nTo bring players in, make them invite links on the tabletop (the Players tab in a campaign): the links use this address. It changes each time you start the app, so send new ones next session.\n\nNobody arriving this way is let in as you: they need an invite link or an account.`,
    buttons: ['Copy the address', 'OK'], defaultId: 0 }).then(({ response }) => { if (response === 0) clipboard.writeText(link ? link.url : ''); });
}

// stopped with a save: asked over the message channel (Windows gives a child process no signal to save on), then made to
function stopServer() {
  stopLink();
  return new Promise(res => {
    if (!server) return res();
    const s = server, t = setTimeout(() => { try { s.kill(); } catch (e) { /* gone */ } }, 8000);
    s.once('exit', () => { clearTimeout(t); res(); });
    try { s.send({ type: 'shutdown' }); } catch (e) { s.kill(); }
  });
}
async function restart() {
  quitting = true; await stopServer(); quitting = false;
  try { await startServer(); if (win) win.loadURL(siteURL()); if (shareMode() === 'web') startLink(); } catch (e) { fail(e); }
}
// who can join, changed from the menu: the server again for the network (it listens wider), the link on or off
async function setShare(mode) {
  const was = shareMode();
  settings.share = mode; saveSettings(); buildMenu();
  if (!current) return;
  if ((was === 'lan') !== (mode === 'lan')) { await restart(); if (mode === 'lan') lanDialog(); return; }
  if (mode === 'web') startLink(); else stopLink();
}
function lanDialog() {
  dialog.showMessageBox(win, { type: 'info', title: 'Players can join', message: 'Players on your network can now join.', detail: lanLink() ? 'Send them this link: ' + lanLink() + '\n\nWindows may ask whether to let the app through its firewall: allow it on private networks.' : 'This computer has no network address at the moment.' });
}
// a world, from the menu: its server started, the window on the page chosen
async function play(o) {
  if (server) { quitting = true; await stopServer(); quitting = false; }
  current = o.world; DATA = path.join(WORLDS, current);
  settings.world = current; settings.start = START[o.start] != null ? o.start : 'map'; settings.rules = o.rules === '2d6' ? '2d6' : '5e';
  settings.share = ['lan', 'web'].includes(o.share) ? o.share : o.share === true ? 'lan' : 'off'; settings.skipMenu = !!o.remember; saveSettings(); buildMenu();
  if (win) win.loadFile(path.join(__dirname, 'starting.html'));
  try { await startServer(); if (win) win.loadURL(siteURL() + START[settings.start]); if (shareMode() === 'web') startLink(); } catch (e) { fail(e); }
}
// back to the menu: the world saved and its server stopped
async function toMenu() {
  if (server) { quitting = true; await stopServer(); quitting = false; }
  current = null; buildMenu();
  if (win) win.loadFile(path.join(__dirname, 'menu.html'));
}
const siteURL = () => `http://127.0.0.1:${port}/`;
const onSite = url => !!port && url.startsWith(siteURL());
// this computer's address on the network: for players at the same table (LAN)
function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) return a.address;
  return null;
}

// ───── the window
function createWindow() {
  const b = settings.bounds || { width: 1440, height: 900 };
  win = new BrowserWindow(Object.assign({}, b, {
    minWidth: 960, minHeight: 600, show: false, backgroundColor: '#0e0d0c', title: 'Valanar VTT', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),   // (the window's and the taskbar's)
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false }
  }));
  if (settings.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  // links off the site open in the browser; the site's own stay here
  win.webContents.setWindowOpenHandler(({ url }) => { if (!onSite(url)) { shell.openExternal(url); return { action: 'deny' }; } return { action: 'allow' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!onSite(url) && !url.startsWith('file:')) { e.preventDefault(); shell.openExternal(url); } });
  const keep = () => { if (!win.isMaximized() && !win.isMinimized() && !win.isFullScreen()) settings.bounds = win.getBounds(); settings.maximized = win.isMaximized(); };
  win.on('resize', keep); win.on('move', keep);
  win.on('close', () => { keep(); saveSettings(); });
  win.on('closed', () => { win = null; });
}
function fail(e) {
  dialog.showErrorBox('The world could not be opened', (e && e.message || String(e)) + '\n\nThe server log is in ' + LOGS);
  toMenu();
}

// ───── the menu (Alt shows it)
function buildMenu() {
  const mode = shareMode();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Main menu', accelerator: 'CmdOrCtrl+Shift+M', click: () => toMenu() },
      { label: 'Open this world’s folder', enabled: !!DATA && !!current, click: () => shell.openPath(DATA) },
      { label: 'Open the packs folder', click: () => { fs.mkdirSync(PACKS, { recursive: true }); shell.openPath(PACKS); } },
      { label: 'Open the log folder', click: () => shell.openPath(LOGS) },
      { type: 'separator' },
      { role: 'quit' }] },
    { label: 'Players', submenu: [
      { label: 'Just me (this computer)', type: 'radio', checked: mode === 'off', enabled: !!current, click: () => setShare('off') },
      { label: 'Players on my network', type: 'radio', checked: mode === 'lan', enabled: !!current, click: () => setShare('lan') },
      { label: linking ? 'Players from anywhere (starting…)' : 'Players from anywhere (online)', type: 'radio', checked: mode === 'web', enabled: !!current && !linking, click: () => setShare('web') },
      { type: 'separator' },
      { label: 'Copy the link for players', enabled: !!current && (mode === 'lan' || !!link), click: () => { const l = mode === 'web' ? link && link.url : lanLink(); if (l) clipboard.writeText(l); } },
      { label: 'Show the address…', enabled: !!link, click: () => showLink() }] },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'togglefullscreen' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'toggleDevTools' }] },
    { label: 'Help', submenu: [
      { label: 'The source code (GitHub)', click: () => shell.openExternal('https://github.com/sleepjie/ValanarVTT') },
      { label: 'About', click: () => dialog.showMessageBox(win, { title: 'About', message: 'Valanar VTT ' + app.getVersion(), detail: `Electron ${process.versions.electron} · Chromium ${process.versions.chrome}\nWorlds: ${WORLDS}` }) }] }
  ]));
}
const lanLink = () => { const a = lanAddress(); return a ? `http://${a}:${port}/` : null; };

// ───── start and stop
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
// the menu page's questions and answers (preload.js)
ipcMain.handle('menu:get', () => ({ worlds: listWorlds(), world: settings.world, start: settings.start || 'map', rules: settings.rules || '5e', share: shareMode(), remember: !!settings.skipMenu, version: app.getVersion() }));
ipcMain.handle('menu:play', (e, o) => { play(o); });
ipcMain.handle('menu:new', (e, name) => newWorld(name));
ipcMain.handle('menu:folder', (e, id) => { const d = path.join(WORLDS, slug(id) === id ? id : ''); if (id && fs.existsSync(d)) shell.openPath(d); });
ipcMain.handle('menu:worlds', () => shell.openPath(WORLDS));
ipcMain.handle('menu:import', async e => {
  // (VTT_IMPORT_FROM: a folder chosen in advance, for the automated tests)
  const r = process.env.VTT_IMPORT_FROM ? { filePaths: [process.env.VTT_IMPORT_FROM] } : await dialog.showOpenDialog(win, { title: 'Bring in a world', buttonLabel: 'Bring this world in', properties: ['openDirectory'],
    message: 'Choose the folder the website runs from (the one with vtt-data in it), or a world’s own folder' });
  if (r.canceled || !r.filePaths[0]) return null;
  const send = n => { try { e.sender.send('menu:importCount', n); } catch (x) { /* menu gone */ } };
  try { return await importWorld(r.filePaths[0], send); } catch (err) { return { error: err.message }; }
});
ipcMain.handle('app:toMenu', () => toMenu());
ipcMain.handle('app:quit', () => app.quit());
ipcMain.on('app:info', e => { e.returnValue = { rules: settings.rules || '5e', world: current, version: app.getVersion() }; });
app.whenReady().then(async () => {
  buildMenu(); createWindow();
  // straight into the remembered world, unless that world's gone or the app was started with --menu (the Main menu
  // button in the site, and File › Main menu, get back to it any time)
  if (settings.skipMenu && settings.world && fs.existsSync(path.join(WORLDS, settings.world)) && !process.argv.includes('--menu'))
    play({ world: settings.world, start: settings.start, rules: settings.rules, share: settings.share, remember: true });
  else { listWorlds(); win.loadFile(path.join(__dirname, 'menu.html')); }
});
app.on('before-quit', e => {
  if (quitting || !server) return;
  e.preventDefault(); quitting = true;
  stopServer().then(() => app.quit());
});
app.on('window-all-closed', () => app.quit());
