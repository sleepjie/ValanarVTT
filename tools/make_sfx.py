# Builds table/shared/sfx/sfx.mp3, the interface sounds, from Kenney's CC0 packs (Interface Sounds, RPG Audio,
# Impact Sounds): every sound mono, trimmed and levelled, the dice built from the light knocks, all in one file.
# Needs ffmpeg and numpy:  python make_sfx.py <folder with the three packs>
# then copy manifest.json (written beside sfx.mp3) into table/shared/sfx.js as SPRITE.
import subprocess, numpy as np, os, sys, random, glob
SR = 44100
SRC = sys.argv[1] if len(sys.argv) > 1 else 'kenney'   # the three packs, side by side
I = SRC + '/kenney-interface-sounds/addons/kenney_interface_sounds/'
R = SRC + '/kenney-rpg-audio-for-godot/addons/kenney rpg audio/'
M = SRC + '/kenney-impact-sounds-for-godot/addons/kenney impact sounds/'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'table', 'shared', 'sfx') + os.sep

def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)

def db(x): return 20 * np.log10(max(x, 1e-9))

def trim(x, lead_db=-45, tail_db=-62):
    a = np.abs(x)
    on = np.where(a > 10 ** (lead_db / 20))[0]
    if not len(on): return x
    s = max(0, on[0] - int(0.002 * SR))
    off = np.where(a > 10 ** (tail_db / 20))[0]
    e = min(len(x), off[-1] + int(0.02 * SR))
    y = x[s:e].copy()
    n = min(len(y), int(0.012 * SR)); y[-n:] *= np.linspace(1, 0, n)   # no click at the end
    return y

def level(x, target_rms_db=-19, peak_db=-1.5):
    a = np.abs(x)
    # loudness of the part that sounds: 10 ms frames above -40 dB
    fr = int(0.01 * SR); k = len(x) // fr
    if k == 0: return x
    frames = x[:k * fr].reshape(k, fr); rms = np.sqrt((frames ** 2).mean(1))
    act = rms[rms > 10 ** (-40 / 20)]
    r = np.sqrt((act ** 2).mean()) if len(act) else np.sqrt((x ** 2).mean())
    g = min(10 ** (target_rms_db / 20) / max(r, 1e-9), 10 ** (peak_db / 20) / max(a.max(), 1e-9))
    return x * g

def save(name, x):
    tmp = OUT + name + '.f32'
    x.astype(np.float32).tofile(tmp)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', tmp, '-codec:a', 'libmp3lame', '-q:a', '5', OUT + name + '.mp3'], check=True)
    os.remove(tmp)

SET = {
    'tap': [I + 'select_001.wav', I + 'select_002.wav', I + 'select_007.wav'],
    'tick': [I + 'tick_002.wav', I + 'tick_004.wav'],
    'toggle': [I + 'toggle_001.wav', I + 'toggle_002.wav', I + 'toggle_003.wav'],
    'open': [I + 'open_001.wav', I + 'open_003.wav'],
    'close': [I + 'close_001.wav', I + 'close_003.wav'],
    'confirm': [I + 'confirmation_001.wav', I + 'confirmation_003.wav'],
    'error': [I + 'error_004.wav', I + 'error_008.wav'],
    'drop': [I + 'drop_002.wav', I + 'drop_003.wav', I + 'drop_004.wav'],
    'pluck': [I + 'pluck_001.wav', I + 'pluck_002.wav'],
    'glass': [I + 'glass_002.wav', I + 'glass_003.wav'],
    'back': [I + 'back_002.wav', I + 'back_004.wav'],
    'unfold': [I + 'maximize_007.wav'],
    'fold': [I + 'minimize_007.wav'],
    'bong': [I + 'bong_001.wav'],
    'book_open': [R + 'book_open.ogg'],
    'book_close': [R + 'book_close.ogg'],
    'page': [R + 'book_flip_1.ogg', R + 'book_flip_2.ogg', R + 'book_flip_3.ogg'],
    'paper': [R + 'book_place_1.ogg', R + 'book_place_2.ogg', R + 'book_place_3.ogg'],
    'coins': [R + 'handle_coins.ogg', R + 'handle_coins_2.ogg'],
    'leather': [R + 'handle_small_leather.ogg', R + 'handle_small_leather_2.ogg', R + 'drop_leather.ogg'],
    'cloth': [R + 'cloth_1.ogg', R + 'cloth_3.ogg'],
    'belt': [R + 'belt_handle_1.ogg', R + 'belt_handle_2.ogg'],
    'door_open': [R + 'door_open_1.ogg', R + 'door_open_2.ogg'],
    'door_close': [R + 'door_close_1.ogg', R + 'door_close_2.ogg', R + 'door_close_4.ogg'],
    'locked': [R + 'metal_latch.ogg', R + 'metal_click.ogg'],
    'blade': [R + 'draw_knife_1.ogg', R + 'draw_knife_2.ogg', R + 'draw_knife_3.ogg'],
    'creak': [R + 'creak_1.ogg', R + 'creak_3.ogg'],
    'place': [M + 'impact_wood_light_000.ogg', M + 'impact_wood_light_002.ogg', M + 'impact_wood_light_003.ogg'],
    'bell': [M + 'impact_bell_heavy_000.ogg', M + 'impact_bell_heavy_002.ogg'],
}
made = {}
for name, files in SET.items():
    for i, f in enumerate(files, 1):
        x = level(trim(load(f)))
        made.setdefault(name, []).append(x)

# ── dice: a die's tumble, built from Kenney's light wood, plate and generic knocks ──
rng = np.random.default_rng(7)
knocks = [trim(load(M + f'impact_wood_light_00{i}.ogg')) for i in range(5)] + [trim(load(M + f'impact_generic_light_00{i}.ogg')) for i in range(5)]
clinks = [trim(load(M + f'impact_plate_light_00{i}.ogg')) for i in range(5)]
def resample(x, rate):   # higher rate: shorter and higher, like a smaller thing hitting
    n = int(len(x) / rate); t = np.arange(n) * rate
    return np.interp(t, np.arange(len(x)), x)
def hit(amp):
    k = resample(knocks[rng.integers(len(knocks))], rng.uniform(1.35, 1.9))
    c = resample(clinks[rng.integers(len(clinks))], rng.uniform(1.8, 2.6))
    n = int(0.07 * SR); env = np.exp(-np.arange(n) / (0.014 * SR))
    k = k[:n] * env[:len(k[:n])]; c = c[:n] * env[:len(c[:n])] * 0.55
    y = np.zeros(n); y[:len(k)] += k / max(np.abs(k).max(), 1e-9); y[:len(c)] += c / max(np.abs(c).max(), 1e-9) * 0.5
    return y * amp
def die(start):
    out = []; t = start; amp = 1.0; gap = rng.uniform(0.085, 0.12)
    for b in range(rng.integers(5, 9)):
        out.append((t, hit(amp * rng.uniform(0.85, 1.0))))
        t += gap; gap *= rng.uniform(0.62, 0.8); amp *= rng.uniform(0.52, 0.7)
        if gap < 0.012: break
    # the last wobble: two or three quick ticks, quiet
    for w in range(rng.integers(2, 4)):
        t += rng.uniform(0.018, 0.035); out.append((t, hit(amp * 0.5)))
        amp *= 0.6
    return out
for nd, label in ((1, 'dice1'), (2, 'dice2'), (4, 'dice3')):
    for v in range(1, 4):
        hits = []
        for d in range(nd): hits += die(rng.uniform(0, 0.03 + 0.03 * nd))
        end = max(t for t, _ in hits) + 0.1
        y = np.zeros(int(end * SR))
        for t, x in hits:
            s = int(t * SR); y[s:s + len(x)] += x[:len(y) - s]
        y = level(trim(y), -17, -1.5)
        made.setdefault(label, []).append(y)
# one file: every sound with a fifth of a second of quiet either side; the map of where each one starts
GAP = int(0.2 * SR)
parts, at, manifest = [np.zeros(GAP)], GAP, {}
for name, xs in made.items():
    for x in xs:
        manifest.setdefault(name, []).append([round(at / SR, 4), round(len(x) / SR, 4)])
        parts += [x, np.zeros(GAP)]; at += len(x) + GAP
save('sfx', np.concatenate(parts))
import json
json.dump(manifest, open(OUT + 'manifest.json', 'w'), separators=(',', ':'))
print(round(at / SR, 2), 's;', sum(len(v) for v in manifest.values()), 'sounds')
