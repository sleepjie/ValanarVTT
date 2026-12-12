"""Build the SRD 5.2 cards (the 2024 rules): table/data/spells-srd52.json, items-srd52.json and features-srd52.json.

Sources, both under the MIT licence for their own work:
  - the Open5e project's data (github.com/open5e/open5e-api, data/v2/wizards-of-the-coast/srd-2024): spells, items,
    magic items, class features, feats and species traits;
  - the 5e-bits/5e-database repository (src/2024/en): the backgrounds, the subclasses' descriptions, and the levels of
    a few class features Open5e has none for.
The SRD 5.2 is by Wizards of the Coast LLC under the Creative Commons Attribution 4.0 International licence.

    python build_srd52.py <open5e-api>/data/v2/wizards-of-the-coast/srd-2024 <5e-database>/src/2024/en <site>/table/data

Then run build_gameicons.py again so the pictures the cards use are bundled.
"""
import difflib, json, os, re, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from srd_common import GLOSS, pick, WEAPON_ICONS, WONDROUS, GEAR
import gameicons_rules as R

o5, db, outdir = sys.argv[1], sys.argv[2], sys.argv[3]
O = lambda n: [(x['pk'], x['fields']) for x in json.load(open(os.path.join(o5, n + '.json'), encoding='utf-8'))]
D = lambda n: json.load(open(os.path.join(db, '5e-SRD-' + n + '.json'), encoding='utf-8'))
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', str(s).lower()).strip('-')
dehyph = lambda s: re.sub(r'([A-Za-z])- ([a-z])', r'\1\2', str(s or ''))   # (5e-database's text keeps the PDF's line-end hyphens)
cap = lambda s: s[:1].upper() + s[1:] if s else s
SRC = 'SRD 5.2'
CREDIT = ('This work includes material from the System Reference Document 5.2 ("SRD 5.2") by Wizards of the Coast LLC, available at '
          'https://www.dndbeyond.com/srd. The SRD 5.2 is licensed under the Creative Commons Attribution 4.0 International License, '
          'https://creativecommons.org/licenses/by/4.0/legalcode. Data prepared by the Open5e project and the 5e-bits/5e-database project (MIT).')


def dump(name, key, cards):
    json.dump({'source': SRC, 'credit': CREDIT, key: cards}, open(os.path.join(outdir, name), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(len(cards), key, '→', name)


classes = {pk: f for pk, f in O('CharacterClass')}
cls_name = lambda pk: classes[pk]['name'] if pk in classes else pk.split('_', 1)[-1].title()

# ───────── spells ─────────
CT = {'action': 'Action', 'bonus-action': 'Bonus Action', 'reaction': 'Reaction', '1minute': '1 minute', '1hour': '1 hour', '10minutes': '10 minutes', '8hours': '8 hours', '12hours': '12 hours', '24hours': '24 hours'}
spells = []
for pk, s in O('Spell'):
    sp = {'id': 'srd52:' + slug(s['name']), 'name': s['name'], 'level': s['level'], 'school': s['school'].lower(),
          'time': CT.get(s['casting_time'], s['casting_time']) + (', ' + s['reaction_condition'] if s['casting_time'] == 'reaction' and s.get('reaction_condition') else ''),
          'range': s['range_text'], 'components': ', '.join(c for c, k in [('V', 'verbal'), ('S', 'somatic'), ('M', 'material')] if s.get(k)),
          'duration': ('Concentration, up to ' + s['duration'] if s.get('concentration') else cap(s['duration'])), 'source': SRC,
          'classes': sorted(cls_name(c) for c in s.get('classes', [])), 'text': s['desc']}
    if s.get('material_specified'): sp['material'] = s['material_specified'].rstrip('.')
    if s.get('concentration'): sp['concentration'] = True
    if s.get('ritual'): sp['ritual'] = True
    if s.get('higher_level'): sp['higher'] = s['higher_level']
    if s.get('attack_roll'): sp['attack'] = 'ranged' if re.search(r'ranged (spell )?attack', s['desc'], re.I) else 'melee'
    if s.get('saving_throw_ability'): sp['save'] = s['saving_throw_ability'][:3].upper()
    if s.get('damage_types'):
        sp['damage'] = s['damage_types'][0].lower()
        if s.get('damage_roll'): sp['dice'] = s['damage_roll']
    elif s.get('damage_roll') and re.search(r'\bregains?\b', s['desc']): sp['heal'] = s['damage_roll']
    if s.get('shape_type') and s.get('shape_size'): sp['area'] = f"{s['shape_size']}-foot {s['shape_type']}"
    spells.append(sp)
spells.sort(key=lambda x: (x['level'], x['name']))
dump('spells-srd52.json', 'spells', spells)

# ───────── items ─────────
weapons = dict(O('Weapon')); armors = dict(O('Armor')); props = dict(O('WeaponProperty'))
assign = defaultdict(list)
for _, a in O('WeaponPropertyAssignment'): assign[a['weapon']].append(a)
magic = O('MagicItem'); magic_names = {f['name'].lower() for _, f in magic}
VEH = {'mount': 'Mount', 'land-vehicle': 'Land Vehicle', 'waterborne-vehicle': 'Waterborne Vehicle'}
money = lambda c: '' if not float(c or 0) else (f'{float(c):,.0f} gp' if float(c) >= 1 else f'{round(float(c) * 10):.0f} sp' if float(c) >= .1 else f'{round(float(c) * 100):.0f} cp')
items = []
def add(it): items.append({k: v for k, v in it.items() if v not in (None, '', [], {})})
for pk, f in O('Item'):
    if f['name'].lower() in magic_names or (not float(f['cost'] or 0) and f['category'] in ('potion', 'wondrous-item')): continue
    it = {'id': 'srd52:' + slug(f['name']), 'name': f['name'], 'rarity': 'mundane', 'source': SRC, 'cost': money(f['cost']),
          'weight': (float(f['weight']) if float(f['weight'] or 0) % 1 else int(float(f['weight']))) if float(f['weight'] or 0) else None, 'text': f['desc']}
    cat = f['category']
    if f.get('weapon') and f['weapon'] in weapons:
        w = weapons[f['weapon']]; names, lines, mastery = [], [], None
        rng = ''
        for a in assign[f['weapon']]:
            p = props[a['property']]
            if p['type'] == 'Mastery': mastery = p; continue
            n, d = p['name'], a.get('detail') or ''
            m = re.match(r'Range (\d+/\d+)(?:; (\w+))?', d)
            if m: rng = m.group(1) + ' ft'; n += f" ({m.group(1)} ft{'; ' + m.group(2) if m.group(2) else ''})"
            elif d: n += f' ({d})'
            names.append(n)
            g = GLOSS.get(slug(p['name']))
            if g: lines.append(f'**{n}.** {g}')
        ranged = any(n.startswith('Ammunition') for n in names) or (w['range'] and not any(n.startswith('Thrown') for n in names))
        if mastery: lines.append(f"**Mastery: {mastery['name']}.** {mastery['desc']}")
        it.update(kind='weapon', type=f"{'Simple' if w['is_simple'] else 'Martial'} {'Ranged' if ranged else 'Melee'} Weapon", text='\n\n'.join(lines),
                  icon=pick(f['name'], WEAPON_ICONS, 'sword'), props=names, mastery=mastery['name'] if mastery else None,
                  weapon={'damage': w['damage_dice'] if re.match(r'^\d+d\d+$', w['damage_dice']) else '', 'dtype': w['damage_type'].lower(), 'range': rng,
                          'ranged': bool(ranged), 'finesse': any(n == 'Finesse' for n in names)})
    elif f.get('armor') and f['armor'] in armors:
        a = armors[f['armor']]; shield = 'shield' in f['name'].lower()
        kind = 'Shield' if shield else 'Heavy Armor' if not a['ac_add_dexmod'] else 'Medium Armor' if a.get('ac_cap_dexmod') else 'Light Armor'
        ac = f"+{a['ac_base']}" if shield else str(a['ac_base']) + (' + Dex' + (f" (max {a['ac_cap_dexmod']})" if a.get('ac_cap_dexmod') else '') if a['ac_add_dexmod'] else '')
        lines = []
        if a.get('strength_score_required'): lines.append(f"**Strength {a['strength_score_required']}.** Slower by 10 feet unless your Strength is {a['strength_score_required']} or more.")
        if a.get('grants_stealth_disadvantage'): lines.append('**Noisy.** Disadvantage on Dexterity (Stealth) checks.')
        it.update(kind='armor', type=kind, icon='shield' if shield else 'armor', ac=ac, text='\n\n'.join(lines))
    elif cat == 'tools':
        it['name'] = re.sub(r'\s*\(\d+ GP\)$', '', it['name'])
        it.update(kind='tool', type='Musical Instrument' if re.search(r'bagpipes|drum|dulcimer|flute|horn|lute|lyre|pan flute|shawm|viol', it['name'], re.I) else
                  'Gaming Set' if re.search(r'dice|cards|chess|dragonchess|three-dragon', it['name'], re.I) else
                  "Artisan's Tools" if re.search(r"(supplies|tools|utensils)$", it['name'], re.I) and not re.search(r"thieves|navigator|poisoner", it['name'], re.I) else 'Tool',
                  icon='instrument' if re.search(r'bagpipes|drum|dulcimer|flute|horn|lute|lyre|shawm|viol', it['name'], re.I) else pick(it['name'], [('dice playing', 'cards'), ('kit', 'bag')], 'tool'))
    elif cat in VEH:
        it.update(kind='mount', type=VEH[cat], icon='ship' if cat == 'waterborne-vehicle' else 'horse' if cat == 'mount' else 'cart')
    else:
        gc = {'ammunition': 'Ammunition', 'equipment-pack': 'Equipment Pack', 'spellcasting-focus': 'Spellcasting Focus'}.get(cat, 'Adventuring Gear')
        it.update(kind='gear', type=gc, icon={'Ammunition': 'arrow', 'Equipment Pack': 'bag'}.get(gc) or pick(it['name'], GEAR, 'pack'))
    add(it)

# magic items: Open5e lists one for each weapon or armour it can be ("Frost Brand (Glaive)"…): one card, as the book has
MI_KIND = {'potion': 'potion', 'ring': 'ring', 'wand': 'wand', 'staff': 'staff', 'rod': 'rod', 'scroll': 'scroll'}
RARE = ['common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact']
dbmi = {m['name'].lower(): m for m in D('Magic-Items')}
BASES = sorted({w['name'] for w in weapons.values()} | {a['name'] for a in armors.values()} | {'Shield', 'Armor', 'Sword'}, key=len, reverse=True)
def family(fs):
    """one name for a weapon (or armour) the item can be any of: "Flame Tongue Flail"… → Flame Tongue; "Vicious Dart" → Vicious Weapon"""
    kind = 'Armor' if fs[0]['category'] == 'armor' else 'Weapon'
    rest = set()
    for x in fs:
        n = x['name']
        for b in BASES:
            if re.search(r'\b' + re.escape(b) + r'\b', n): n = re.sub(r'\s*\b' + re.escape(b) + r'\b\s*', ' ', n).strip(); break
        rest.add(n)
    if len(rest) != 1: return None
    r = rest.pop()
    if not r: return None
    if r.startswith('of '): return f'{kind} {r}'
    return r if len(r.split()) >= 2 else f'{r} {kind}'
groups = defaultdict(list)
for pk, f in magic:
    if f['category'] in ('weapon', 'armor'): groups[('~', f['desc'])].append(f)
    else: groups[(f['name'], f['desc'])].append(f)
merged = defaultdict(list)
for (base, desc), fs in groups.items():
    if base != '~': merged[(base, desc)].extend(fs); continue
    plus = re.search(r'\((\+\d)\)$', fs[0]['name'])
    if len(fs) == 1: merged[(fs[0]['name'], desc)].extend(fs); continue
    if plus:   # "Longsword (+1)" and every other weapon (or armour) +1: "Weapon, +1"
        kind = 'Armor' if fs[0]['category'] == 'armor' else 'Ammunition' if 'ammunition' in desc.lower() and 'ammunition' in fs[0]['name'].lower() else 'Weapon'
        merged[(f'{kind}, {plus.group(1)}', desc)].extend(fs); continue
    same = {re.sub(r'\s*\([^)]*\)$', '', x['name']) for x in fs}
    name = same.pop() if len(same) == 1 else family(fs)
    if not name:   # "Ammunition of Beast Slaying"… → Ammunition of Slaying (the words they all share, first and last)
        ws = [x['name'].split() for x in fs]; a = 0
        while all(len(w) > a and w[a] == ws[0][a] for w in ws): a += 1
        z = 0
        while all(len(w) > z + a and w[-1 - z] == ws[0][-1 - z] for w in ws): z += 1
        name = ' '.join(ws[0][:a] + (ws[0][-z:] if z else [])) or fs[0]['name']
    merged[(name, desc)].extend(fs)
for (name, desc), fs in merged.items():
    f = fs[0]; rar = sorted({x['rarity'].replace('-', ' ') for x in fs}, key=lambda r: RARE.index(r) if r in RARE else 9)
    of = sorted({(m.group(1) if m else next((b for b in BASES if re.search(r'\b' + re.escape(b) + r'\b', x['name'])), '')) for x in fs for m in [re.search(r'\(([^)+][^)]*)\)$', x['name'])]} - {''}) if len(fs) > 1 else []
    d = dbmi.get(name.lower()) or dbmi.get(name.lower().replace(',', '')) or {}
    head = dehyph((d.get('desc') or '').split('\n')[0]).strip() if d else ''
    cat = f['category']
    tline = head if head and len(head) < 120 else ({'wondrous-item': 'Wondrous Item'}.get(cat) or cat.title()) + (f" ({', '.join(of)})" if of else '')
    if cat == 'weapon': icon = pick(name + ' ' + tline, WEAPON_ICONS, 'sword')
    elif cat == 'armor': icon = 'shield' if 'shield' in (name + tline).lower() else 'armor'
    elif cat in MI_KIND: icon = MI_KIND[cat]
    else: icon = pick(name, WONDROUS, 'sparkle')
    add({'id': 'srd52:' + slug(name), 'name': name, 'kind': 'magic', 'type': tline, 'rarity': rar[0] if len(rar) == 1 else 'varies', 'source': SRC,
         'attune': True if f.get('requires_attunement') else None, 'text': desc, 'icon': icon})
items.sort(key=lambda x: (['weapon', 'armor', 'gear', 'tool', 'mount', 'magic'].index(x['kind']), x['name']))
seen = set(); items = [x for x in items if not (x['id'] in seen or seen.add(x['id']))]
dump('items-srd52.json', 'items', items)

# ───────── features: class features, species traits, feats, backgrounds ─────────
def use_of(text):
    t = text.lower()
    if re.search(r'use your reaction|as a reaction|you can use a reaction|take a reaction|reaction to', t): return 'reaction'
    if re.search(r'bonus action', t): return 'bonus'
    if re.search(r'use your action|as an action|use an action|take an action|your action to|an action to|magic action|take the magic action', t): return 'action'
    return None
def rest_of(text):
    t = text.lower()
    if re.search(r'finish a short or long rest|finish a short rest|short rest', t): return 'short'
    if re.search(r'finish a long rest', t): return 'long'
    return None

cards = []
cf = dict(O('ClassFeature'))
lv = defaultdict(list)
for _, x in O('ClassFeatureItem'): lv[x['parent']].append(x)
dbf = {(f['class']['name'], f['name']): f['level']['name'].split()[-1] for f in D('Features')}
dbsub = {s['name']: dehyph(s.get('description', '')) for s in D('Subclasses')}
# the class tables' columns, as how a feature grows: [[level, what]…]
COLS = {'bardic-die': 'bardic-inspiration', 'channel-divinity-uses': 'channel-divinity', 'second-wind-uses': 'second-wind', 'focus-points': 'monks-focus',
        'martial-arts-dice': 'martial-arts', 'favored-enemy-uses': 'favored-enemy', 'sneak-attack-column-data': 'sneak-attack', 'sorcery-points': 'font-of-magic',
        'eldritch-invocation-count': 'eldritch-invocations', 'wild-shape-uses': 'wild-shape', 'unarmored-movement': 'unarmored-movement', 'rages': 'rage'}
grow = {}
for pk, f in cf.items():
    c, _, key = pk.split('_', 1)[1].partition('_')
    if key in COLS:
        pts, last = [], None
        for x in sorted(lv[pk], key=lambda x: x['level']):
            v = str(x['column_value'] or '').strip()
            if v and v != 'None' and v != last: pts.append([x['level'], v.lower() if re.match(r'^D\d+$', v) else v]); last = v
        tgt = f"srd-2024_{c}_{COLS[key]}"
        if tgt in cf: grow[tgt] = pts
        else: print('  (no feature for column', pk, ')')
SKIP = re.compile(r'_(core-traits|.*spell-list|proficiency-bonus|cantrips|prepared-spells|slots-\w+|slot-level|spell-slots|weapon-mastery-count|rage-damage|.*-uses|.*-count|.*-column-data|bardic-die|focus-points|martial-arts-dice|sorcery-points|unarmored-movement|rages)$')
ORDER = ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard']
OPTIONS = {'metamagic-options': 'Metamagic', 'eldritch-invocation-options': 'Eldritch Invocations'}
for pk, f in cf.items():
    par = f['parent']; klass = classes.get(par, {})
    base = cls_name(klass['subclass_of']) if klass.get('subclass_of') else cls_name(par)
    sub = klass['name'] if klass.get('subclass_of') else None
    key = pk.split('_', 2)[-1] if not sub else pk.split('_', 1)[1]
    if SKIP.search(pk) and pk not in ('srd-2024_monk_unarmored-movement',): continue
    if pk.endswith('_unarmored-movement'): pass
    tail = pk.rsplit('_', 1)[-1]
    if tail in OPTIONS:   # the options of Metamagic or Eldritch Invocations: a card each
        for part in re.split(r'\n(?=### )', f['desc'])[1:]:
            nm, _, body = part[4:].partition('\n')
            nm = nm.replace('*', '').strip()
            body = body.strip()
            pre = re.match(r'^\*Prerequisite: ([^*]+)\*\s*', body)
            c = {'id': f'srd52f:{slug(base)}:{slug(nm)}', 'name': nm.strip(), 'kind': 'class', 'cls': base, 'parent': OPTIONS[tail], 'text': body}
            lvm = pre and re.search(r'Level (\d+)\+', pre.group(1))
            c['level'] = int(lvm.group(1)) if lvm else 1 if tail.startswith('eldritch') else 2
            if pre: c['prereq'] = pre.group(1).strip()
            cards.append(c)
        continue
    levels = sorted({x['level'] for x in lv[pk]})
    if not levels:
        l = dbf.get((base, f['name']))
        levels = [int(l)] if l and l.isdigit() else [3 if f['name'].endswith('Subclass') else 1]
    name = f['name']
    if (base, name) not in dbf:   # (Open5e's few misspellings: "Studdied Attacks", "Magic Cunning")
        near = difflib.get_close_matches(name, [n for (k, n) in dbf if k == base], 1, 0.8)
        if near: name = near[0]
    c = {'id': f'srd52f:{slug(base)}:{slug(sub) + ":" if sub else ""}{slug(name)}', 'name': name, 'kind': 'class', 'cls': base, 'level': levels[0], 'text': f['desc']}
    if sub: c['sub'] = sub
    st = grow.get(pk) or ([[l, ''] for l in levels] if len(levels) > 1 else None)
    if pk.endswith('_metamagic'): st = [[2, '2'], [10, '4'], [17, '6']]
    if st: c['steps'] = st
    cards.append(c)
# each subclass's own card (what the book says about it), which the creator shows when it's picked
for pk, k in classes.items():
    if k.get('subclass_of'):
        cards.append({'id': f'srd52f:{slug(cls_name(k["subclass_of"]))}:{slug(k["name"])}', 'name': k['name'], 'kind': 'class', 'cls': cls_name(k['subclass_of']), 'sub': k['name'],
                      'text': dbsub.get(k['name']) or f"The {k['name']} subclass."})

# species: their traits (not Size or Speed), and the choices in their tables (Elven Lineage: Drow…) as cards of their own
species = dict(O('Species'))
def table_rows(text):
    rows = [l for l in text.split('\n') if l.strip().startswith('|')]
    if len(rows) < 3: return None, []
    cells = lambda l: [x.strip() for x in l.strip().strip('|').split('|')]
    return cells(rows[0]), [cells(r) for r in rows[2:]]
for pk, t in O('SpeciesTrait'):
    if t['type'] in ('SIZE', 'SPEED'): continue
    sp = species[t['parent']]['name']
    text = t['desc'].strip()
    c = {'id': f'srd52t:{slug(sp)}:{slug(t["name"])}', 'name': t['name'], 'kind': 'race', 'races': [sp], 'text': text}
    cards.append(c)
    if re.search(r'^(draconic ancestry|elven lineage|gnomish lineage|fiendish legacy)$', t['name'], re.I):
        head, rows = table_rows(text)
        for r in rows:
            if not r or not r[0]: continue
            body = ' '.join(f'**{h}.** {v.rstrip(".")}.' for h, v in zip(head[1:], r[1:]) if v)
            cards.append({'id': f'srd52t:{slug(sp)}:{slug(t["name"])}:{slug(r[0])}', 'name': r[0], 'kind': 'race', 'races': [sp], 'parent': t['name'], 'text': body})

# feats
fb = defaultdict(list)
for pk, b in O('FeatBenefit'): fb[b['parent']].append((pk, b))
for pk, f in O('Feat'):
    parts = [f['desc']] if f.get('desc') else []
    for _, b in sorted(fb[pk]): parts.append(f"**{b['name']}.** {b['desc']}" if b.get('name') else b['desc'])
    head = f"*{f['type']} Feat" + (f" (Prerequisite: {f['prerequisite']})" if f.get('prerequisite') else '') + '*'
    c = {'id': 'srd52x:' + slug(f['name']), 'name': f['name'], 'kind': 'feat', 'text': head + '\n\n' + '\n\n'.join(parts)}
    if f.get('prerequisite'): c['prereq'] = f['prerequisite']
    cards.append(c)

# backgrounds: what each gives (from 5e-database), in the SRD's words (from Open5e)
bb = defaultdict(list)
for pk, b in O('BackgroundBenefit'): bb[b['parent']].append(b)
SK = lambda n: slug(n.split(':', 1)[-1]).replace('-', '_')
for b in D('Backgrounds'):
    o = bb.get('srd-2024_' + b['index'], [])
    c = {'id': 'srd52b:' + b['index'], 'name': b['name'], 'kind': 'background',
         'text': '\n\n'.join(f"**{x['name']}:** {x['desc']}" for x in o) or b['name'],
         'abilities': [a['index'] for a in b.get('ability_scores', [])],
         'skills': [SK(p['name']) for p in b.get('proficiencies', []) if p['name'].startswith('Skill:')]}
    if b.get('feat'): c['feat'] = b['feat']['name'] + (f" ({b['feat']['note']})" if b['feat'].get('note') else '')
    tools = [p['name'].split(':', 1)[1].strip() for p in b.get('proficiencies', []) if p['name'].startswith('Tool:')]
    if tools: c['tool'] = ', '.join(tools)
    eq = next((x['desc'] for x in o if 'equip' in x['name'].lower()), '')
    if eq: c['equipment'] = eq
    cards.append(c)

USE_FIX = {'Action Surge': 'free', 'Divine Smite': None, 'Sneak Attack': 'free', 'Stunning Strike': 'free', 'Reckless Attack': 'free', 'Font of Magic': None, "Monk's Focus": None}
for c in cards:
    c['source'] = SRC
    if c['kind'] in ('class', 'race'):
        u, r = use_of(c['text']), rest_of(c['text'])
        if c['name'] in USE_FIX: u = USE_FIX[c['name']]
        if u: c['use'] = u
        if r: c['rest'] = r
    c['gi'] = R.feature_icon(c)
ids = defaultdict(int)
for c in cards: ids[c['id']] += 1
for c in cards:
    if ids[c['id']] > 1: c['id'] += f":{c.get('level', 0)}"
cards.sort(key=lambda c: ({'class': 0, 'race': 1, 'feat': 2, 'background': 3}[c['kind']], ORDER.index(c['cls']) if c.get('cls') in ORDER else 99, c.get('sub') or '', c.get('parent') or '', c.get('level', 0)))
dump('features-srd52.json', 'features', cards)
