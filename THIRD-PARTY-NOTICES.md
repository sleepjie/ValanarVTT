# Third-party notices

This project's own code is under the GNU Affero General Public License v3.0 (see `LICENSE`). It ships these other
works, each under its own licence; their licence files sit beside them.

| What | Where | Licence |
|---|---|---|
| [Leaflet](https://leafletjs.com) 1.9.4 (the world map) | `leaflet/` | BSD 2-Clause, `leaflet/LICENSE` |
| [cloudflared](https://github.com/cloudflare/cloudflared) (the desktop app's "players from anywhere" link; comes with the app, not in this repository) | `bin/cloudflared.exe` in the installed app | Apache-2.0, `bin/cloudflared-LICENSE` |
| [marked](https://github.com/markedjs/marked) 12 (Markdown) | `lib/marked.min.js` | MIT, `lib/marked-LICENSE` |
| [PixiJS](https://pixijs.com) 7 (the table's battle map) | `table/vendor/pixi.min.js` | MIT, `table/vendor/pixi-LICENSE` |
| [Underscore.js](https://underscorejs.org) (character sheet workers) | `table/vendor/underscore-min.js` | MIT, `table/vendor/underscore-LICENSE` |
| [ws](https://github.com/websockets/ws) 8 (live connections) | `server/node_modules/ws` | MIT, `server/node_modules/ws/LICENSE` |
| Icon font made from [DejaVu](https://dejavu-fonts.github.io) glyphs | `table/vendor/vtt-icons.woff2` | Bitstream Vera / DejaVu licence, `table/vendor/vtt-icons-LICENSE` |
| D&D 5e character sheets (Community and Legacy) from the [Roll20 character sheets](https://github.com/Roll20/roll20-character-sheets) repository, adapted to run here | `table/sheets/dnd5e`, `table/sheets/dnd5e_legacy` | MIT, `LICENSE` in each folder |
| Spell cards: text from the System Reference Document 5.1 by Wizards of the Coast LLC, via [5e-database](https://github.com/5e-bits/5e-database) | `table/data/spells-srd.json` | CC-BY-4.0 (SRD 5.1) and MIT (5e-database), `table/data/ITEMS-LICENSE.txt` |
| Feature cards: class features, racial traits and feats from the System Reference Document 5.1 by Wizards of the Coast LLC, via [5e-database](https://github.com/5e-bits/5e-database) | `table/data/features-srd.json` | CC-BY-4.0 (SRD 5.1) and MIT (5e-database), `table/data/ITEMS-LICENSE.txt` |
| Skill trees: the SRD 5.1 classes laid out from the feature cards above (text from the System Reference Document 5.1 by Wizards of the Coast LLC) | `packs/SRD class trees/` | CC-BY-4.0 (SRD 5.1) and MIT (5e-database), `table/data/ITEMS-LICENSE.txt` |
| The SRD 5.2 (the 2024 rules): spell, item and feature cards (classes, species, feats, backgrounds), text from the System Reference Document 5.2 by Wizards of the Coast LLC, via [Open5e](https://github.com/open5e/open5e-api) and [5e-database](https://github.com/5e-bits/5e-database) | `table/data/spells-srd52.json`, `items-srd52.json`, `features-srd52.json` | CC-BY-4.0 (SRD 5.2) and MIT (Open5e, 5e-database), `table/data/ITEMS-LICENSE.txt` |
| Creatures for the Bestiary: the stat blocks of the System Reference Documents 5.1 and 5.2 by Wizards of the Coast LLC, via [Open5e](https://github.com/open5e/open5e-api) (with Open5e's own habitats for the SRD 5.1 creatures) | `table/data/monsters-srd.json`, `monsters-srd52.json` | CC-BY-4.0 (SRD 5.1, SRD 5.2) and MIT (Open5e), `table/data/ITEMS-LICENSE.txt` |
| Skill trees: the SRD 5.2 classes laid out from the feature cards above | `packs/SRD 5.2 class trees/` | CC-BY-4.0 (SRD 5.2), `packs/SRD 5.2 class trees/LICENSE.txt` |
| Charges for coats of arms (beasts, birds, monsters, plants, things) from [game-icons.net](https://game-icons.net) by Lorc, Delapouite and others (authors listed at the top of the file) | `app/heraldry-charges.js` | CC-BY-3.0 |
| Pictures for item, spell and feature cards (where a card has no art of its own), the card editor's picture picker and the side bar, from [game-icons.net](https://game-icons.net) by Lorc, Delapouite and others (authors listed in the licence file) | `table/data/gameicons.js`, `table/data/gameicons-all.js` | CC-BY-3.0, `table/data/ICONS-LICENSE.txt` |
| Floor, wall and material textures for the room planner's painted style, photographs from [ambientCG](https://ambientcg.com) via the [OSM2World default style](https://github.com/tordanik/osm2world-default-style), and ground textures (meadow, forest floor, trail, fallen leaves) from [Poly Haven](https://polyhaven.com) | `table/data/plantex/` | CC0-1.0, `table/data/plantex/LICENSE.txt` |
| Tree tops for the room planner's painted style: "Stylized Textures of Shrubs and Tree Tops" by FabinhoSC, from [OpenGameArt](https://opengameart.org/content/stylized-textures-of-shrubs-and-tree-tops) | `table/data/plantex/trees/` | CC0-1.0, `table/data/plantex/trees/LICENSE.txt` |
| Map Forge tiles and props (tile sheets, houses, trees, furniture, ground cover), from [OpenGameArt](https://opengameart.org) and [Kenney](https://kenney.nl): Flare's tilesets, rubberduck, m7600, Cethiel, Bleed, Hansjörg Malthaner, Lukas Küstenmacher, Screaming Brain Studios and others | `table/iso/` | CC0, CC-BY 3.0/4.0 and CC-BY-SA 3.0, each listed in `table/iso/CREDITS.txt` |
| Container pictures (chest, barrel, crate, sacks), drawn by the room planner's own code with the textures above | `table/data/props/` | CC0-1.0 (the textures), the project's licence (the drawing) |
| Item cards: text from the System Reference Document 5.1 by Wizards of the Coast LLC, via [5e-database](https://github.com/5e-bits/5e-database) | `table/data/items-srd.json` | CC-BY-4.0 (SRD 5.1) and MIT (5e-database), `table/data/ITEMS-LICENSE.txt` |

**Attribution for the SRD 5.1 material:** This work includes material taken from the System Reference Document 5.1
("SRD 5.1") by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document.
The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at
https://creativecommons.org/licenses/by/4.0/legalcode.

**Attribution for the SRD 5.2 material:** This work includes material from the System Reference Document 5.2
("SRD 5.2") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the
Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.

The 2D6 system sheet (`table/sheets/2d6`), the example world, the map icons in `icons/default` and the item card
frames are part of this project and under its licence. The hand-drawn map icons in `icons/1` to `icons/5` are dedicated to the public domain
(CC0 1.0): use them however you like, no credit needed. This project isn't affiliated with Wizards of the Coast,
Roll20 or Foundry Gaming.
