"""Build table/data/monsters-srd.json (SRD 5.1) or monsters-srd52.json (SRD 5.2): every creature in a D&D 5e
System Reference Document as a stat block in the Bestiary's own format (server/compendium.js ownMonster).

Source: the Open5e project's data (github.com/open5e/open5e-api, data/v2/wizards-of-the-coast/srd-2014 or srd-2024),
which holds the SRD text. The SRDs are by Wizards of the Coast LLC under the Creative Commons Attribution 4.0
International licence; Open5e's structuring and its habitats for the SRD 5.1 creatures are under its MIT licence.

    python build_monsters.py <open5e-api>/data/v2/wizards-of-the-coast/srd-2014 <site>/table/data/monsters-srd.json
    python build_monsters.py <open5e-api>/data/v2/wizards-of-the-coast/srd-2024 <site>/table/data/monsters-srd52.json
"""
import json, os, re, sys
from collections import defaultdict

src, out = sys.argv[1], sys.argv[2]
# optional: the 5e-bits/5e-database 2024 monsters (MIT), for what Open5e's lack: Gear, and XP in a lair
extra = {m['name'].lower(): m for m in json.load(open(sys.argv[3], encoding='utf-8'))} if len(sys.argv) > 3 else {}
new = src.rstrip('/\\').endswith('2024')
load = lambda n: json.load(open(os.path.join(src, n), encoding='utf-8'))
creatures = load('Creature.json')
acts, traits = defaultdict(list), defaultdict(list)
for a in load('CreatureAction.json'): acts[a['fields']['parent']].append(a['fields'])
for t in load('CreatureTrait.json'): traits[t['fields']['parent']].append(t['fields'])
envs = {e['pk']: e['fields']['name'] for e in load('Environment.json')} if os.path.exists(os.path.join(src, 'Environment.json')) else {}

CR_XP = {'0': 10, '1/8': 25, '1/4': 50, '1/2': 100, '1': 200, '2': 450, '3': 700, '4': 1100, '5': 1800, '6': 2300, '7': 2900, '8': 3900, '9': 5000, '10': 5900,
         '11': 7200, '12': 8400, '13': 10000, '14': 11500, '15': 13000, '16': 15000, '17': 18000, '18': 20000, '19': 22000, '20': 25000, '21': 33000, '22': 41000,
         '23': 50000, '24': 62000, '25': 75000, '26': 90000, '27': 105000, '28': 120000, '29': 135000, '30': 155000}
ABIL = [('str', 'strength'), ('dex', 'dexterity'), ('con', 'constitution'), ('int', 'intelligence'), ('wis', 'wisdom'), ('cha', 'charisma')]
SKILLS = ['acrobatics', 'animal_handling', 'arcana', 'athletics', 'deception', 'history', 'insight', 'intimidation', 'investigation', 'medicine', 'nature',
          'perception', 'performance', 'persuasion', 'religion', 'sleight_of_hand', 'stealth', 'survival']
tcase = lambda s: re.sub(r'\b[a-z]', lambda m: m.group(0).upper(), str(s or '').strip())
mod = lambda v: (v - 10) // 2
sg = lambda n: ('+' if n >= 0 else '') + str(n)
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def cr_of(v):
    f = float(v or 0)
    return {0.125: '1/8', 0.25: '1/4', 0.5: '1/2'}.get(f, str(int(f)))


def pb_of(cr):
    a, _, b = cr.partition('/')
    f = (float(a) / float(b)) if b else float(a)
    return 2 if f < 5 else min(9, 2 + -(-(f - 4) // 4))


def ft(n):
    return f'{int(n)} ft.'


def action_name(a):
    n = a['name']
    if '(' in n: return n
    t, p = a.get('uses_type'), a.get('uses_param')
    if t in ('RECHARGE_ON_ROLL', 'RECHARGE') and p: n += f' (Recharge {p})' if p == 6 else f' (Recharge {p}–6)'
    elif t == 'PER_DAY' and p: n += f' ({p}/Day)'
    elif t == 'RECHARGE_AFTER_REST': n += ' (Recharges after a Short or Long Rest)'
    return n


def tidy(t):
    """the stat block's own text: no Markdown stars (the Bestiary shows it as it is), and "Hit:" where Open5e left it out"""
    t = re.sub(r'\*\*(.+?)\*\*', r'\1', str(t or '')).replace('*', '')
    return re.sub(r'^((?:Melee|Ranged|Melee or Ranged) Attack Roll:.*?\b(?:ft\.|feet\.)) (?!Hit:)(\d+(?: \([^)]*\))? [A-Z]\w+ damage)', r'\1 Hit: \2', t)


res = []
for c in creatures:
    pk, f = c['pk'], c['fields']
    name = f['name']
    cr = cr_of(f['challenge_rating'])
    xp = CR_XP.get(cr, 0)
    pb = int(pb_of(cr))
    kind = tcase(f['type'])
    size = tcase(f['size'])
    swarm = name.lower().startswith('swarm of')
    align = f.get('alignment') or 'unaligned'
    m = {'id': ('srd52m:' if new else 'srdm:') + slug(name), 'name': name, 'source': 'SRD 5.2' if new else 'SRD 5.1',
         'size': size, 'kind': kind, 'type': kind, 'alignment': tcase(align) if new else align}
    kl = kind if new else kind.lower()
    m['typeLine'] = (f'{size} Swarm of Tiny {kl}s' if swarm else f'{size} {kl}') + f', {m["alignment"]}'
    if swarm: m['swarm'] = True
    if f.get('subcategory'): m['group'] = f['subcategory']
    m['ac'] = f['armor_class']
    if f.get('armor_detail'): m['acNote'] = f['armor_detail']
    m['hp'] = f['hit_points']
    if f.get('hit_dice'): m['hpFormula'] = f['hit_dice'].replace(' ', '')
    sp = [ft(f['walk'] or 0)]
    for k in ['burrow', 'climb', 'fly', 'swim']:
        if f.get(k): sp.append(f'{tcase(k) if new else k} {ft(f[k])}' + (' (hover)' if k == 'fly' and f.get('hover') else ''))
    m['speed'] = ', '.join(sp)
    for a, long in ABIL: m[a] = f[f'ability_score_{long}']
    m['init'] = f['initiative_bonus'] if f.get('initiative_bonus') is not None else mod(m['dex'])
    sv = {a: f[f'saving_throw_{long}'] for a, long in ABIL if f.get(f'saving_throw_{long}') is not None}
    if sv: m['saves'] = sv
    sk = [f"{tcase(s.replace('_', ' '))} {sg(f['skill_bonus_' + s])}" for s in SKILLS if f.get('skill_bonus_' + s) is not None]
    if sk: m['skills'] = ', '.join(sk)
    for k, key in [('resist', 'damage_resistances_display'), ('vuln', 'damage_vulnerabilities_display'), ('immune', 'damage_immunities_display'),
                   ('condImmune', 'condition_immunities_display')]:
        if f.get(key): m[k] = f[key]
    se = []
    for k in ['blindsight', 'darkvision', 'tremorsense', 'truesight']:
        if f.get(k + '_range'): se.append(f'{tcase(k) if new else k} {ft(f[k + "_range"])}')
    pp = f.get('passive_perception') or 10 + mod(m['wis'])
    m['senses'] = (', '.join(se) + '; ' if se else '') + f'Passive Perception {pp}' if new else ', '.join(se + [f'passive Perception {pp}'])
    m['languages'] = f.get('languages_desc') or '—'
    m['cr'], m['xp'], m['pb'] = cr, xp, pb
    x = extra.get(name.lower(), {})
    lair = x.get('xp_in_lair')
    m['crText'] = (f'{cr} (XP {xp:,}, or {lair:,} in lair; PB +{pb})' if lair else f'{cr} (XP {xp:,}; PB +{pb})') if new else f'{cr} ({xp:,} XP)'
    if x.get('gear'): m['gear'] = x['gear']
    hab = [envs.get(e, tcase(e.replace('srd_', '').replace('-', ' '))) for e in f.get('environments') or []]
    if hab: m['habitat'] = hab
    tr = [{'name': t['name'], 'text': tidy(t['desc'])} for t in traits[pk]]
    if tr: m['traits'] = tr
    by = defaultdict(list)
    for a in sorted(acts[pk], key=lambda a: a.get('order_in_statblock') or 0):
        k = {'ACTION': 'actions', 'BONUS_ACTION': 'bonus', 'REACTION': 'reactions', 'LEGENDARY_ACTION': 'legendary'}.get(a['action_type'], 'actions')
        nm = action_name(a)
        if k == 'legendary' and (a.get('legendary_action_cost') or 1) > 1: nm += f' (Costs {a["legendary_action_cost"]} Actions)'
        by[k].append({'name': nm, 'text': tidy(a['desc'])})
    for k in ['actions', 'bonus', 'reactions', 'legendary']:
        if by[k]: m[k] = by[k]
    if by['legendary']:
        the = 'the ' + name.lower()
        inlair = ' (4 in Lair)' if any('in Lair' in t['name'] for t in tr) else ''
        m['legendaryIntro'] = (f'Legendary Action Uses: 3{inlair}. Immediately after another creature’s turn, {the} can expend a use to take one of the following '
                               f'actions. {the[0].upper() + the[1:]} regains all expended uses at the start of each of its turns.') if new else \
            (f'{the[0].upper() + the[1:]} can take 3 legendary actions, choosing from the options below. Only one legendary action option can be used at a time '
             f'and only at the end of another creature’s turn. {the[0].upper() + the[1:]} regains spent legendary actions at the start of its turn.')
    res.append(m)

res.sort(key=lambda x: x['name'])
ver = '5.2' if new else '5.1'
credit = (f'This work includes material from the System Reference Document {ver} ("SRD {ver}") by Wizards of the Coast LLC, available at '
          'https://www.dndbeyond.com/srd. The SRD ' + ver + ' is licensed under the Creative Commons Attribution 4.0 International License, '
          'https://creativecommons.org/licenses/by/4.0/legalcode. Data prepared by the Open5e project (MIT).')
json.dump({'source': 'SRD ' + ver, 'credit': credit, 'monsters': res}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(res), 'monsters →', out)
