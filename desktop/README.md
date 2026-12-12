# The desktop app

The whole site (atlas, wiki, tabletop) as one app: it starts the site's own server on this computer and opens the
site in its own window. Nothing about the site changes; the app only launches it.

- **Your data** lives in your app-data folder (`%APPDATA%\Valanar VTT\data` on Windows): *File → Open the data folder*.
- **Players anywhere** can join once the main menu's *Players* is set to *Anywhere* (or *Players → Players from
  anywhere* while playing): the app starts Cloudflare's free `cloudflared` (it comes with the installer) and the world
  gets a public https address for the session. Make invite links on the tabletop (a campaign's Players tab); they use
  that address. Visitors that way are never treated as being on this computer, so they need an invite or an account.
- **Players on your network** can join once you tick *Players → Let players on my network join*; *Copy the link for
  players* gives the address to send them. Windows will ask about its firewall the first time: allow private networks.
- **The GPU**: the app asks for the faster graphics card and ignores the browser's list of cards it distrusts.

## Running it while developing

You need [Node.js](https://nodejs.org) (the LTS version).

```
cd desktop
npm install
npm start
```

## Building the installer

```
npm run dist
```

The installer lands in `desktop/dist` as `Valanar-VTT-Setup-<version>.exe` (the version comes from `package.json`). It carries the site (everything at the top of the repository except
`desktop`, `tools`, `deploy` and any `vtt-data`), so build it from a clean checkout: no world data of yours goes in.
