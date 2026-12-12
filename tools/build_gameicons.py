"""Pick a game-icons.net picture for every item, spell and feature card, and bundle the pictures the table uses.

    python build_gameicons.py <game-icons/icons checkout> <site>

Writes <site>/table/data/gameicons.js (window.GAME_ICONS: name → [path data], plus the rules that choose a picture
for spells brought in later) and adds a "gi" field to the cards in items-srd.json and spells-srd.json.

The icons are by Lorc, Delapouite and the other game-icons.net authors, CC BY 3.0 (see table/data/ICONS-LICENSE.txt).
Which picture goes with which item or spell is in gameicons_rules.py.
"""
import json, os, re, sys, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gameicons_rules as R

repo, site = sys.argv[1], sys.argv[2]
data = os.path.join(site, 'table', 'data')
# where each icon lives; the same name by two authors: prefer Lorc, then Delapouite
PREF = ['lorc', 'delapouite']
files = {}
for f in sorted(glob.glob(os.path.join(repo, '*', '*.svg')), key=lambda p: (PREF.index(p.split(os.sep)[-2]) if p.split(os.sep)[-2] in PREF else 9, p)):
    files.setdefault(os.path.basename(f)[:-4], f)
authors = {}

# the SRD 5.1's cards and the SRD 5.2's (the 2024 rules), each file given its pictures
def load(n, key):
    p = os.path.join(data, n)
    return (p, json.load(open(p, encoding='utf-8'))) if os.path.exists(p) else (None, {key: []})
ipaths, spaths, fpaths = [load('items-srd.json', 'items'), load('items-srd52.json', 'items')], [load('spells-srd.json', 'spells'), load('spells-srd52.json', 'spells')], \
    [load('features-srd.json', 'features'), load('features-srd52.json', 'features')]
items = {'items': [it for _, d in ipaths for it in d['items']]}
spells = {'spells': [sp for _, d in spaths for sp in d['spells']]}
features = {'features': [f for _, d in fpaths for f in d['features']]}
for it in items['items']: it['gi'] = R.item_icon(it)
for sp in spells['spells']: sp['gi'] = R.spell_icon(sp)
for f in features['features']: f['gi'] = R.feature_icon(f)
want = set(f['gi'] for f in features['features']) | set(R.STANDARD_ICONS) | set(R.CLASS_ICON.values()) | set(it['gi'] for it in items['items']) | set(sp['gi'] for sp in spells['spells']) | set(R.EXTRA) \
    | set(i for _, i in R.SPELL_RULES) | set(i for _, i in R.ITEM_RULES) | set(i for _, i in R.ITEM_WORDS) | set(R.SPELL_DAMAGE.values()) | set(R.SPELL_SCHOOL.values()) | set(R.ITEM_FALLBACK.values())
missing = sorted(w for w in want if w not in files)
if missing: sys.exit('No such icons: ' + ', '.join(missing))

def paths(svg):
    # every path but the black square behind; numbers trimmed to 1 decimal place (the icons are 512 units across)
    ds = []
    for m in re.finditer(r'<path([^>]*)/?>', svg):
        a = m.group(1)
        d = re.search(r'\sd="([^"]+)"', a)
        if not d: continue
        d = d.group(1)
        if d.strip() in ('M0 0h512v512H0z', 'M0 0h512v512H0V0z'): continue
        ds.append(re.sub(r'(\d+\.\d)\d+', r'\1', d))
    return ds

icons = {}
for w in sorted(want):
    icons[w] = paths(open(files[w], encoding='utf-8').read())
    authors.setdefault(files[w].split(os.sep)[-2], []).append(w)

rules = {'spell': [[p, i] for p, i in R.SPELL_RULES], 'damage': R.SPELL_DAMAGE, 'school': R.SPELL_SCHOOL,
         'item': [[p, i] for p, i in R.ITEM_RULES + R.ITEM_WORDS], 'itemKind': R.ITEM_FALLBACK}   # (cards brought in later, or made by hand)
js = ('/* Pictures from game-icons.net (CC BY 3.0, by ' + ', '.join(sorted(authors)) + '). Built by tools/build_gameicons.py. */\n'
      'window.GAME_ICONS=' + json.dumps(icons, separators=(',', ':')) + ';\n'
      'window.GAME_ICON_RULES=' + json.dumps(rules, separators=(',', ':')) + ';\n')
open(os.path.join(data, 'gameicons.js'), 'w', encoding='utf-8').write(js)
for p, d in ipaths + spaths + fpaths:   # (the dicts' cards are the ones given pictures above)
    if p: json.dump(d, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
# every icon of the set, for picking a card's picture (loaded only when the picker opens: a few MB)
every, all_authors = {}, {}
for name, f in sorted(files.items()):
    every[name] = paths(open(f, encoding='utf-8').read())
    all_authors.setdefault(f.split(os.sep)[-2], []).append(name)
open(os.path.join(data, 'gameicons-all.js'), 'w', encoding='utf-8').write(
    '/* Every picture of game-icons.net (CC BY 3.0, see ICONS-LICENSE.txt), for the card editor\'s picture picker. Built by tools/build_gameicons.py. */\n'
    'window.GAME_ICONS_ALL=' + json.dumps(every, separators=(',', ':')) + ';\n')
lic = ('The pictures in gameicons.js and gameicons-all.js come from game-icons.net (https://game-icons.net), by\n'
       + '\n'.join(f'  {a}: {len(v)} icons' for a, v in sorted(all_authors.items())) +
       '\nand are available under the Creative Commons Attribution 3.0 Unported licence\n'
       '(https://creativecommons.org/licenses/by/3.0/). They are used unchanged apart from colour.\n')
open(os.path.join(data, 'ICONS-LICENSE.txt'), 'w', encoding='utf-8').write(lic)
print(f'{len(icons)} icons, {os.path.getsize(os.path.join(data, "gameicons.js")) // 1024} KB')
