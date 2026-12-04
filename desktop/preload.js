// What the pages can reach of the app.
//  - The site (served by the world's server): that it's in the app, the rules chosen for new campaigns, and the way
//    back to the main menu. A browser has none of this, so the site works the same without it.
//  - The main menu (menu.html): the worlds, and playing one.
'use strict';
const { contextBridge, ipcRenderer } = require('electron');
let info = {};
try { info = ipcRenderer.sendSync('app:info') || {}; } catch (e) { /* (no answer: defaults) */ }
contextBridge.exposeInMainWorld('desktop', {
  app: true, platform: process.platform, rules: info.rules || '5e', world: info.world || null, version: info.version || '',
  mainMenu: () => ipcRenderer.invoke('app:toMenu'),
  quit: () => ipcRenderer.invoke('app:quit'),
  menu: {
    get: () => ipcRenderer.invoke('menu:get'),
    play: o => ipcRenderer.invoke('menu:play', o),
    newWorld: name => ipcRenderer.invoke('menu:new', name),
    openFolder: id => ipcRenderer.invoke('menu:folder', id),
    openWorlds: () => ipcRenderer.invoke('menu:worlds'),
    importWorld: () => ipcRenderer.invoke('menu:import'),
    onImportCount: f => ipcRenderer.on('menu:importCount', (e, n) => f(n))
  }
});
