# Game systems

Each folder here is a game the tabletop can run: a `system.json` that says what the game is, and the tabletop asks
it rather than knowing any game itself. A world can bring in more (a pack's `System/` folder; see PACKS.md).

`system.json`:

| Key | What it is |
|---|---|
| `id`, `name`, `short` | Its id (a campaign's "rules"), its name, and a short label (`5E`) |
| `about`, `licence` | One line about it; whose it is and its licence (shown with it) |
| `editions` | Versions of its rules the lists and wizards can be limited to (5e: 2014, 2024); `[]` for none |
| `abilities` | `[["str", "Strength"], …]`: its ability scores, if it has them |
| `initiative` | The dice for an initiative roll (`1d20`, `2d6`) |
| `dice` | The quick-roll buttons over the chat: `{ label, f (formula), preset, title }` |
| `sheets` | Its character sheets, by folder name in `table/sheets/`: `name`, which attributes hold hit points (`hp`, `hpMax`) and level, `credit`; and `saves` for the action bar's saving throws (button and bonus attribute names, with `{Ability}`, `{ability}` and `{abl}` standing for "Strength", "strength" and "str") |
| `data` | Its built-in cards: `features`, `spells`, `items`, `monsters` (JSON files), one set for each edition if it has editions |
| `tools` | The wizards that know it: `creator`, `npc`, `levelup`, `trees`, `bestiary` |
