// Before building the installer: Cloudflare's cloudflared (for "players from anywhere", tunnel.js) into bin/, so it
// comes with the app. Fetched from Cloudflare's GitHub releases; skipped if it's there already. (Apache-2.0.)
'use strict';
const path = require('path');
const fs = require('fs');
const tunnel = require('./tunnel');
const to = path.join(__dirname, 'bin', 'cloudflared.exe');   // (the installer is built for Windows)
if (fs.existsSync(to)) { console.log('cloudflared: already in bin/'); process.exit(0); }
const plat = Object.getOwnPropertyDescriptor(process, 'platform'), arch = Object.getOwnPropertyDescriptor(process, 'arch');
Object.defineProperty(process, 'platform', { value: 'win32' }); Object.defineProperty(process, 'arch', { value: 'x64' });
const https = require('https');
// (its licence goes with it: Apache-2.0)
const lic = () => new Promise(res => https.get('https://raw.githubusercontent.com/cloudflare/cloudflared/master/LICENSE', r => { if (r.statusCode !== 200) { r.resume(); return res(); } r.pipe(fs.createWriteStream(path.join(__dirname, 'bin', 'cloudflared-LICENSE'))).on('finish', res); }).on('error', () => res()));
tunnel.download(to).then(lic).then(() => { Object.defineProperty(process, 'platform', plat); Object.defineProperty(process, 'arch', arch); console.log('cloudflared: fetched into bin/'); })
  .catch(e => { console.error('cloudflared: ' + e.message); process.exit(1); });
