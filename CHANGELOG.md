# Changelog

## v0.95.0 — both SRDs, players from anywhere (December 2026)

### Editions and game systems
- Both D&D 5e SRDs are built in: the SRD 5.1 (the 2014 rules) and the SRD 5.2 (the 2024 rules), each with its classes
  and subclasses, species, backgrounds, feats, spells, items and magic items. The 2024 campaign's character creator,
  Quick NPC and level-up work from the SRD 5.2 out of the box (Eldritch Invocations, Metamagic, Divine and Primal
  Orders, Elven Lineages and Draconic Ancestries are picked one by one).
- The Bestiary starts with every creature in both SRDs (325 and 331), and follows the 2014 / 2024 / Both switch.
  Attacks in the SRD 5.1's stat blocks roll from the sheet too.
- A second skill-tree pack: the twelve SRD 5.2 classes.
- A campaign can use 2014 rules only, 2024 rules only, or both. In "both", the Spells, Features, Items and Bestiary
  lists show cards from each book marked with their year, and there's a quick switch at the top of each list.
- The character creator, Quick NPC and level-up follow the same setting; in "both", a character follows their
  class's rules and species, backgrounds and feats come from either book.
- Game systems live in their own folders (`table/systems/<id>/system.json`): abilities, dice, initiative, sheets and
  saves. A world can add its own in `vtt-data/systems/`, and a pack can ship one. See `table/systems/README.md`.

### Tokens and objects
- Conditions show icons (from game-icons.net, CC BY 3.0), and there are more of them: hidden, flying, raging, blessed,
  hexed, hasted, slowed, burning, marked, dodging, surprised.
- A token at 0 HP (or marked dead) shows a skull, and stays solid instead of fading.
- Renaming a character renames its tokens on every scene.
- A character's token remembers its size, picture scale, ring, light and sight, so the next one dragged in matches.
- Objects (chests, barrels, bookshelves) get their own right-click menu and settings: look inside, lock, roll the
  loot, make it a container, blocks movement. No light, sight, sheet or initiative.
- Portraits: ten frame styles in thirteen materials, and a background colour.

### Lights
- Darkvision presets (30 to 120 ft) in a token's light menu.
- Light presets for light sources too, with your own saved per campaign (rename, reorder, delete, reset).
- Copy and paste lights (Ctrl+C, Ctrl+V), and tokens on the board.

### The hotbar
- Armour class on a small shield by the portrait, and an initiative button.
- Drag the corner to scale it; pin a token's bar and move it anywhere, so it stays when you pick another.

### Scenes and the board
- A background colour in the scene settings, black by default.
- The setup wizard shows a few tokens on the map while you size them, has a default token scale, and keeps the grid
  tools for maps made in the Map Forge.
- Players can't scroll far past what they've seen.

### Characters and NPCs
- Quick NPC: choices inside features (Fighting Style, Battle Master manoeuvres, invocations, metamagic) are picked
  one by one instead of pasted whole; more "who they are" ideas; spells for casters, picked from a list or chosen for
  you; hit points from class, level and Constitution (average or rolled).
- The character creator has a Spells step and the same feature choices.
- Inventory counts items, not their quantities.
- Loot tables live in the Items tab; magic items in loot turn up by rarity (a legendary one is a once-in-a-blue-moon
  find).

### The Map Forge
- The tools sit in the map window, each with a key (B paint, W wall, O door, M room, G fill, E erase, V select,
  I pick, H pan).
- Grow a map on any side (the Size button), or just paint past the edge.
- Buildings can come with the outside round them (a yard), isometric and top-down.
- Top-down dungeons: passages of mixed widths, so far fewer single-file corridors.
- On the board's map layer: furniture moves without the whole map redrawing; a chest, barrel, crate or sack painted
  into the map can be made a container; isometric maps' pieces can be moved, flipped, copied and removed there too.

### Compendium packs
- A world's supplements in a folder anyone can read (see [PACKS.md](PACKS.md)): a world map and its icons, wiki pages,
  monsters, items, spells, features, shop lists, loot tables, battle maps, art, music and a game system's character
  sheets, each in a plainly named folder (`Wiki/`, `Tabletop/Monsters/`, `System/`…), with no databases or ID folders.
- Admin › Compendium packs: bring a pack into a world (tick the parts you want), take its cards out again, make a pack
  from your own world, add one from a .zip, download one to share.
- In the desktop app the packs folder is shared by every world (File › Open the packs folder), so a pack added once
  can go into any of them. The Steam Workshop will use the same folders.
- A world with more than one map (a pack's, say) has a World maps button on the map to switch between them.

### Character sheets
- Both D&D 5e sheets wear the site's colours: your theme (dark or light) and accent, and its fonts, in place of the old
  night mode. The ◐ button gives a light, paper-like sheet whatever the theme.
- Features are one list on both sheets: the Community sheet now has the Legacy sheet's Features & Traits (a row for
  each feature, its pencil to change it, its arrow to read all of it), and what it kept as blocks of text has been
  moved into it. Switching a character between the sheets carries nothing, because it's the same list.
- Armour counts: an armour or shield card going into the inventory (from the compendium, a shop, a chest) counts
  towards the Armour Class on both sheets, worn straight away unless they're wearing armour of that sort already.
  Armour that went in before now counts too.
- The sheet's inventory follows the bag: items sold, given away or dropped on the map leave the sheet too.

### Level up
- A level-up wizard (the arrow on a sheet's title bar): which class (or a new one, with what multiclassing asks for),
  what the new level brings (from the class's skill tree, or the Features side with its choices: a fighting style,
  maneuvers, a subclass), an Ability Score Improvement or a feat, new spells for casters, and hit points (the
  average, or rolled by the server in the chat, with Constitution). Level up puts it all on the sheet at once and says
  so in the chat; Ctrl+Z takes it back. Other games' sheets get their level, hit points and skill tree.

### Skill trees
- Skill trees for any game: a row for each level, a column for each branch (a class's own features, each subclass, a
  path), nodes that need others first, choose-one groups, and options to pick inside a node. The GM makes them in a
  builder (double-click for a node, drag feature and spell cards onto it, drag nodes about), or **Make from a class**
  for D&D 5e: a class and every subclass on the Features side, the SRD's and any book's.
- A character's skill tree (the tree on their sheet's title bar): what they have, what they can take, and what's
  locked until a higher level. Nothing changes until **Apply changes**; then it's on the sheet. The GM can take
  anything, and cards can still be dragged onto a sheet from the side panels as ever.
- Skill trees go in compendium packs (`System/Skill trees/`); the app comes with the SRD's twelve classes as one.

### Shops
- A Shops tab: set up a shop as one of fifteen kinds (blacksmith, apothecary, stables, arcane emporium, tavern…) at
  one of four levels of wealth, and it's stocked from the matching list: a poor blacksmith has a few cheap things a
  little cheaper; a rich apothecary has nearly everything, magic potions too, at a price.
- Open it to the players and they buy with their characters' coins (the sheet's cp, sp, ep, gp and pp, with change)
  and sell from their inventories for what the shop pays. Every sale goes in the chat; undo works.
- The GM can change prices and stock by hand, drag item cards onto the shelves, restock from the list (a new day),
  and keep the shop's till.
- Shop lists: look through the presets, copy one to change it, or save a shop's stock as a list of your own.

### The atlas
- Edit map: the drawing tools work from the bar. Borders, Routes, Names, Armies and Weather show their own tools along
  it; the side panel keeps the lists. The kinds of place are opened with the + after their icons.
- A jukebox on the map: the admin picks tunes from the tabletop's sound library, and visitors can play them while
  they look round the map and read the wiki. A tabletop playing in the same browser comes first.
- Pick your own pointer (the palette menu), for the atlas and the tabletop alike.

## v0.93.0 — the first release (December 2026)

The first packaged release: a Windows installer, so you can run your own world and tabletop without installing
Node.js or touching a terminal. Everything in the [README](README.md) is in it; these are the parts that are new since
the code was first published.

### The desktop app (Windows)
- One installer, `Valanar-VTT-Setup-0.93.0.exe`: the atlas, the wiki and the tabletop in their own window, with the
  server built in.
- Opens on a main menu: pick a world (or make a new one), where it opens and the rules for new campaigns (D&D 5e or 2D6); tick
  *Remember* to skip it next time.
- Several worlds side by side, each in its own folder under `%APPDATA%\Valanar VTT`.
- Players on your network join from any browser: tablets and laptops need nothing installed.
- Asks for the faster graphics card.

### A new world
- A first-time setup: how much of a world you already have, its name, keep or clear the example world, your map (cut
  into tiles in the browser), your lore (Word, Markdown, Obsidian, Google Docs) and how your years are written.
- A short Guide afterwards, each step with a *Show me*.
- The example world's map icons are free to use, like the code.

### The Map Forge
- Top-down and isometric maps are now made in the same editor, with the same tools: paint, walls, doors, erase,
  select, pick a piece, pan, undo and redo.
- Generate dungeons, caves, buildings and places outdoors, then keep building on them by hand.
- New painted ground and tree tops for top-down maps (Poly Haven, CC0), following the time of year.
- New isometric pieces: log cabins, ground cover, wooden floors.
- Snow stays where it belongs: snowy pieces only appear on winter maps, never indoors, and never in grassland or
  desert scenes. Snow carts and crates turn into their summer versions outside winter.
- The world map has a button to open a town's own map when it has one. On the table, only the GM changes the scene.

### Look and feel
- Icons on the buttons all through the table and the Map Forge, with fewer words to read.
- More of the site and the table follow your accent colour.
- Change your name and profile picture at any time, from the menu under your name. Your picture shows in the
  players list and at the top of the table.

### Known gaps
- The Windows installer isn't code-signed yet: Windows may warn you the first time (**More info › Run anyway**).
- No Mac or Linux app yet: run it from the source (see the README).
- The Steam version and the Workshop are still to come.
