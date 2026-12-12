"""What build_items.py and build_srd52.py share: short glosses of the weapon properties, and the icon words."""
import re

# short glosses of the weapon properties (our own wording; the full rules are in the SRD)
GLOSS = {
    'ammunition': 'Needs ammunition to fire; recover half after the fight.',
    'finesse': 'Use Strength or Dexterity to attack and for damage.',
    'heavy': 'Small creatures attack with it at disadvantage.',
    'light': 'Good for fighting with a weapon in each hand.',
    'loading': 'Fires once per action, bonus action or reaction.',
    'reach': 'Adds 5 feet to your reach when you attack with it.',
    'special': 'Has special rules: see below.',
    'thrown': 'Can be thrown for a ranged attack.',
    'two-handed': 'Needs two hands to attack with.',
    'versatile': 'Can be used with one or two hands.',
    'monk': None,
}

def pick(name, rules, default):
    n = name.lower()
    for words, ic in rules:
        if any(re.search(r'\b' + w, n) for w in words.split()): return ic
    return default

WEAPON_ICONS = [('crossbow', 'crossbow'), ('bow', 'bow'), ('sling', 'sling'), ('dart javelin spear pike trident lance halberd glaive', 'spear'),
    ('dagger', 'dagger'), ('axe', 'axe'), ('hammer maul', 'hammer'), ('mace club flail morningstar', 'mace'), ('whip net', 'whip'),
    ('staff quarterstaff', 'staff'), ('sword scimitar rapier sickle blade vorpal', 'sword')]
WONDROUS = [('amulet necklace periapt medallion scarab brooch talisman', 'amulet'), ('cloak robe mantle cape', 'cloak'), ('boots slippers horseshoes', 'boots'),
    ('bag sack pouch quiver haversack', 'bag'), ('glove gauntlet bracer', 'gloves'), ('helm hat circlet headband crown', 'helm'), ('belt girdle', 'belt'),
    ('manual tome libram book', 'book'), ('stone gem pearl ioun jewel crystal', 'gem'), ('horn drum lyre pipes harp chime instrument fochlucan mac-fuirmidh doss canaith cli anstruth ollamh', 'instrument'),
    ('lantern candle lamp', 'lantern'), ('deck', 'cards'), ('figurine', 'figurine'), ('eyes goggles lenses', 'goggles'), ('carpet broom', 'carpet'),
    ('mirror', 'mirror'), ('orb sphere crystal ball', 'orb'), ('chest', 'chest'), ('rope', 'rope'), ('dust oil ointment', 'potion'), ('ring', 'ring'), ('shield', 'shield')]
GEAR = [('arrow bolt bullet needle', 'arrow'), ('torch', 'torch'), ('lantern lamp candle', 'lantern'), ('rope chain', 'rope'),
    ('vial flask potion oil acid antitoxin holy water perfume ink bottle', 'potion'), ('book spellbook', 'book'), ('paper parchment map scroll', 'scroll'),
    ('chest barrel crate case box', 'chest'), ('backpack sack pouch basket bag quiver', 'bag'), ('pack', 'bag'), ('tent bedroll blanket', 'tent'),
    ('manacles lock', 'chain'), ('crystal orb', 'orb'), ('wand', 'wand'), ('staff', 'staff'), ('rod', 'rod'), ('amulet emblem reliquary', 'amulet'),
    ('ring', 'ring'), ('mirror', 'mirror'), ('hammer pick shovel crowbar piton', 'tool'), ('clothes robe', 'cloak'), ('rations', 'food')]

