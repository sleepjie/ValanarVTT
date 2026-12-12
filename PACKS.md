# Compendium packs

A compendium pack is a folder of supplements for a world: a setting, a game system, a bestiary, a city full of shops.
You can bring one into any world, take parts of it into others, and make one from your own world to share. Everything
in it is a file you can open, read and change: Markdown for pages, pictures for pictures, and plain JSON for the rest.
There are no databases and no ID-named folders.

Packs are managed in **Admin › Compendium packs**. They live in the packs folder:

- **Desktop app:** one folder shared by every world. Open it from **File › Open the packs folder**.
- **Server:** `vtt-data/packs/`.

To add a pack, drop its folder in the packs folder, or upload it as a `.zip`.

## The folders

Every part is optional. Folder names are written the way you'd say them, and letter case doesn't matter.

```
Fear and Hunger/
├── pack.json              its name, who made it, its version, what it's about
├── cover.jpg              its picture (or cover.png, cover.webp)
├── World map/
│   ├── places.json        the places, the kinds of place, nations, borders, routes and names
│   ├── mapinfo.js         ┐
│   ├── land.js            ├ its picture, cut into tiles as the site does it (optional)
│   ├── tiles/             ┘
│   └── Icons/             the map's icons: PNG, SVG or WebP, named for what they show
├── Wiki/
│   ├── Rondon.md
│   └── Places/
│       └── The Old Town.md
├── Tabletop/
│   ├── Monsters/          one .json file per monster
│   ├── Items/             one .json file per item card
│   ├── Spells/
│   ├── Features/          class features, races, feats, backgrounds
│   ├── Shops/             shop lists
│   ├── Loot/              loot tables
│   ├── Battle maps/
│   │   └── The Dungeon/   scene.json and its picture
│   ├── Art/               pictures for tokens, portraits and props, in folders of your choosing
│   └── Music/             music and sounds; each folder becomes a jukebox folder
└── System/
    ├── Fear and Hunger Sheet/   a character sheet: sheet.html, sheet.css, translation.json, sheet.json
    └── Skill trees/       progression trees (classes and subclasses, talents): one .json file per tree
```

### pack.json

```json
{
  "name": "Fear and Hunger",
  "author": "Someone",
  "version": "1.0",
  "description": "The dungeons of Rondon: monsters, items, maps and the lore to go with them.",
  "system": "fear-and-hunger"
}
```

### Wiki pages

Wiki pages are Markdown files (`.md`), as Obsidian writes them. The file name is the page's title, and the folders it
sits in are its folders in the wiki. Links between pages (`[[The Old Town]]`) work as they do in the wiki. When you
bring a pack in, you can put its pages in a folder named after the pack, so they never mix with your own.

### Monsters, items, spells and features

Each file holds one thing, a list of things, or a book's worth (`{ "monsters": [ … ] }`). Files from 5etools work as
they are. A file that doesn't say its `id` gets one from its name. A monster looks like this:

```json
{
  "name": "Ghoul",
  "size": "Medium", "type": "undead", "alignment": "chaotic evil",
  "ac": 12, "hp": 22, "hpFormula": "5d8", "speed": "30 ft.",
  "str": 13, "dex": 15, "con": 10, "int": 7, "wis": 10, "cha": 6,
  "cr": "1",
  "traits": [{ "name": "Ravenous", "text": "…" }],
  "actions": [{ "name": "Claws", "text": "Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 7 (2d4 + 2) slashing damage." }]
}
```

An item card:

```json
{ "name": "Corpse Lantern", "kind": "gear", "type": "Adventuring Gear", "cost": "5 gp", "weight": 2, "text": "Burns a sickly green." }
```

These go into the world's compendium under the pack's name, and appear in the Bestiary, Items, Spells and Features
tabs. **Take its cards out** puts them back the way they were.

### Shop lists and loot tables

These use the same JSON as the tabletop's own. Save one from a shop or the loot tables editor, then look at it. Items
are referred to by id (`"srd:torch"`) or written out in full (`"item": { … }`).

```json
{ "name": "Bone market stall", "kind": "general", "wealth": "poor", "markup": 0.8, "buys": 0.3, "purse": "1d10",
  "entries": [{ "ref": "srd:torch", "chance": 1, "qty": "2d6" }] }
```

### Battle maps

Each battle map gets a folder holding `scene.json` and its picture. The scene keeps its grid, walls, doors, lights,
sounds and the objects on it (chests, furniture), but not its creatures or the players' tokens.

### Art and music

Put pictures and sounds in folders of your choosing. Their names become their names in the art library and the jukebox.
Music folders whose names say *ambience* or *effects* play on those channels.

### A game system

A whole game: put its `system.json` in `System/` (its name, dice buttons, initiative roll, editions, and its sheets'
hit point and saving throw fields; the format is in `table/systems/README.md`, and `table/systems/5e/system.json` is a
full example). Campaigns in the world can then be set to it.

Each folder in `System/` is a character sheet in Roll20's format: `sheet.html`, `sheet.css` and, if it has them,
`translation.json`. Add a `sheet.json` to name it and say which attributes hold hit points:

```json
{ "name": "Fear and Hunger", "mode": "fear-and-hunger", "hp": "hp", "hpMax": "hp_max",
  "level": "level", "features": { "section": "talents", "name": "name", "text": "effect" } }
```

`level` is the attribute that holds a character's level, and `features` the repeating section (and its name and text
fields) that the level-up wizard and skill trees put new talents into. Both are optional.

### Skill trees

`System/Skill trees/` holds a game's progression as trees, one `.json` file each: a row for each level, a column for
each branch (a class's own features, each subclass, a path). Characters pick from them on their sheet (**Skill tree**)
and when they level up; the rows above their level stay locked. The easiest way to write one is to make it in the
table (**Skill trees** on the Features side) and make a pack of it; the format, for reference:

```json
{
  "name": "Warrior paths", "system": "fear-and-hunger", "levels": 6, "cols": 3,
  "branches": [ { "col": 0, "name": "Warrior" }, { "col": 1, "name": "Paths" } ],
  "groups": [ { "id": "path", "name": "A path", "pick": 1 } ],
  "nodes": [
    { "id": "wall", "name": "Shield Wall", "text": "What it does.", "icon": "shield", "x": 0, "level": 1, "auto": true },
    { "id": "rage", "name": "Berserker", "text": "…", "x": 1, "level": 2, "group": "path" },
    { "id": "guard", "name": "Guardian", "text": "…", "x": 2, "level": 2, "group": "path",
      "options": [ { "name": "Iron Skin", "text": "…" }, { "name": "Bulwark", "text": "…" } ], "pick": 1 },
    { "id": "cry", "name": "Battle Cry", "text": "…", "x": 0, "level": 3, "needs": ["wall"] }
  ]
}
```

A node's `level` is its row (the level it opens at) and `x` its column; `needs` are the nodes it wants first; a
`group` lets a character take only `pick` of its nodes; `options` are picked from inside a node (`pick` of them, or
`pickAt`: `[[level, how many]…]`); `auto` nodes are picked for a character when the level comes. `kind` is `feature`
(the default: it goes on the sheet), `subclass` (D&D 5e: the sheet's subclass), `spell` (with `card.spell`) or `note`
(nothing on the sheet). For D&D 5e, `"system": "5e"` and `"cls": "Fighter"` make the rows open with the character's
Fighter level. The app comes with the SRD's twelve classes as a pack of trees (**SRD class trees**).

## Bringing a pack into a world

When you bring a pack in, you choose which parts to take. Most parts become the world's own, and you can change them
like anything you made yourself:

- wiki pages
- the world map (one you can switch to from the map's tool bar)
- icons
- art and music
- shop lists, loot tables, skill trees and battle maps (these go into the campaign you pick)

Monsters, items, spells and features are the exception: they stay the pack's until you take them out.

## Sharing a pack

**Make a pack from this world** builds a pack from the parts you choose. **Download** gives you its `.zip` to send to
someone, or to upload to the Steam Workshop once the Steam release is out.
