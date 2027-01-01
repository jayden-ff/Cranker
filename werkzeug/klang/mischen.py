#!/usr/bin/env python3
"""Mischt alle Geräusche von Cranker aus freien Aufnahmen (CC0) und eigener Synthese zu einer Datei.

Braucht ffmpeg, numpy und scipy. Quellen (beide CC0, liegen nicht im Repo, weil sie über 300 MB groß sind):
  1. The Free Firearm Sound Library, z. B. aus github.com/petroulacl/fps-asset-kit, Ordner "Prepared SFX Library"
  2. npm-Paket game-sound-effects, Ordner public/sounds

Aufruf: python3 mischen.py <Prepared SFX Library> <public/sounds> [Ordner für einzelne WAVs zum Anhören]
Schreibt src/client/klang/klaenge.mp3, src/client/klang/luft-*.mp3 und src/client/klang/teile.ts.
"""
import pathlib, subprocess, sys
import numpy as np
from scipy.signal import butter, resample_poly, sosfilt, fftconvolve
from scipy.io import wavfile

SR = 44100
GUNS, LIB = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
SOLO = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
OUT = pathlib.Path(__file__).resolve().parents[2] / 'src/client/klang'
R = np.random.default_rng(7)

# ---------- Werkzeug ----------
cache = {}
def load(path):
    if path not in cache:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        cache[path] = np.frombuffer(raw, np.float32).astype(np.float64)
    return cache[path]
def lib(name): return trim(load(LIB / (name + '.mp3')))
def trim(x, db=-45):
    k = np.nonzero(np.abs(x) > np.abs(x).max() * 10 ** (db / 20))[0]
    return x[max(0, k[0] - 40):k[-1] + 1]
def n(t): return int(t * SR)
def tt(len_): return np.arange(n(len_)) / SR
def flt(x, kind, f, order=2): return sosfilt(butter(order, np.array(f) / (SR / 2), kind, output='sos'), x)
def lp(x, f, o=2): return flt(x, 'low', f, o)
def hp(x, f, o=2): return flt(x, 'high', f, o)
def bp(x, a, b, o=2): return flt(x, 'band', [a, b], o)
def bell(x, f, db, q=1.0):
    """Glocke im Equalizer"""
    a, w = 10 ** (db / 40), 2 * np.pi * f / SR; al = np.sin(w) / (2 * q)
    b = np.array([1 + al * a, -2 * np.cos(w), 1 - al * a]); c = np.array([1 + al / a, -2 * np.cos(w), 1 - al / a])
    return sosfilt(np.concatenate([b, c])[None, :] / c[0], x)
def pitch(x, r):
    """r > 1: höher und kürzer"""
    return resample_poly(x, 200, int(round(200 * r)))
def fit(x, len_):
    m = n(len_); return x[:m] if len(x) >= m else np.pad(x, (0, m - len(x)))
def dec(len_, tau, at=0.0005):
    """Hüllkurve: sofort da, klingt ab"""
    t = tt(len_); return np.minimum(1, t / at) * np.exp(-t / tau)
def fade(x, out=0.03, inn=0.0):
    x = x.copy(); m = min(len(x), n(out)); x[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    if inn: k = n(inn); x[:k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    return x
def mix(len_, *parts):
    """Teile als (Klang, Lautstärke, Verzögerung)"""
    out = np.zeros(n(len_))
    for p in parts:
        x, g, d = (*p, 0, 0)[:3] if len(p) > 2 else (p[0], p[1], 0); a = n(d); m = min(len(x), len(out) - a)
        if m > 0: out[a:a + m] += x[:m] * g
    return out
def unit(x): return x / (np.abs(x).max() + 1e-9)
def sweep(len_, f0, f1, tau, curve=0.03, shape='sin'):
    """Ton, der von f0 nach f1 fällt"""
    t = tt(len_); f = f1 + (f0 - f1) * np.exp(-t / curve); p = 2 * np.pi * np.cumsum(f) / SR
    w = np.sin(p) if shape == 'sin' else 2 / np.pi * np.arcsin(np.sin(p)) if shape == 'tri' else 2 / np.pi * np.arctan(np.tan(p / 2)) * 0.8
    return w * np.exp(-t / tau) * np.minimum(1, t / 0.001)
def noise(len_): return R.standard_normal(n(len_)) * 0.3
def glide(len_, f0, f1, q=2.0):
    """Rauschen durch ein wanderndes Filter, stückweise gerechnet und überblendet"""
    x, out, h = noise(len_), np.zeros(n(len_)), 512; win = np.hanning(2 * h)
    for a in range(0, len(x), h):
        f = f0 * (f1 / f0) ** (a / len(x)); s = x[max(0, a - 2048):a + 2 * h]; y = bp(s, max(30, f / (1 + 0.5 / q)), min(SR * 0.45, f * (1 + 0.5 / q)))
        y = y[min(a, 2048):][:2 * h]; m = min(len(y), len(out) - a); out[a:a + m] += (y * win[:len(y)])[:m]
    return out
def dense(x, k=0.5, win=0.004):
    """Leise Teile anheben, laute zurücknehmen: macht aus einem Messfleck-Knall einen Schuss mit Körper"""
    m = n(win); e = np.sqrt(np.convolve(x * x, np.hanning(m) / np.hanning(m).sum(), 'same')) + np.abs(x).max() * 0.004; return unit(x / e ** k)
def drive(x, g): return np.tanh(x * g) / np.tanh(g)
def loud(x):
    """Lautheit ungefähr so, wie das Ohr sie hört: lauteste 60 ms, Höhen betont, Bässe gedämpft"""
    y = hp(bell(x, 3000, 4, 0.7), 90); e = np.convolve(y * y, np.ones(n(0.06)) / n(0.06)); return np.sqrt(e.max()) + 1e-9
def master(x, level, peak=0.96):
    """Auf gleiche Lautheit bringen. Spitzen werden weich abgefangen, nicht abgeschnitten"""
    x = x * level / loud(x)
    for _ in range(3):
        y = np.where(np.abs(x) > 0.6, np.sign(x) * (0.6 + 0.4 * np.tanh((np.abs(x) - 0.6) / 0.4)), x) * 1; x = y * min(1.25, level / loud(y))
    return x * min(1, peak / np.abs(x).max())

# ---------- Schüsse ----------
SHOT = {  # Datei und Zeitpunkte einzelner Schüsse: nah, dann mittlere Entfernung für den Nachhall
    'ak': ('AK-47/C_28P', [0.61, 3.25, 6.02], 'AK-47/C_31P', [0.34, 4.42]), 'ar': ('AR-15/D_32P', [0.70, 5.65], 'AR-15/D_24P', [0.55, 3.91]),
    'm45': ('Carl Gustav M45/G_31P', [0.31, 3.50, 6.73], 'Carl Gustav M45/G_20P', [0.35, 5.26]), 'ppsh': ('PPSh/P_30P', [0.96, 4.38, 8.24], 'PPSh/P_16P', [0.29, 9.04]),
    'mosin': ('Mosin Nagant/M_21P', [1.03, 5.01, 9.15], 'Mosin Nagant/M_26P', [1.14, 6.10]), 'tikka': ('Tikka/W_29P', [0.58, 5.67], 'Tikka/W_24P', [0.76, 5.38]),
    '1917': ('1917/B_24P', [1.30, 6.73], '1917/B_16P', [0.60, 5.97]), 'sks': ('SKS/U_14P', [3.58, 6.75, 10.21], 'SKS/U_19P', [2.61, 8.02]),
    'marlin': ('Marlin 336/I_22P', [0.74, 7.00], 'Marlin 336/I_17P', [0.60, 6.84]), 'nova': ('Nova/O_21P', [0.43, 3.46], 'Nova/O_17P', [0.69, 3.71]),
    'moss': ('Mossberg/N_30P', [1.70, 4.96], 'Mossberg/N_26P', [0.79, 4.57]), 'm12': ('Model 12/K_22P', [0.84, 7.45], 'Model 12/K_17P', [0.91, 7.05]),
    'ppq': ('Walther PPQ/X_39P', [1.41, 6.44, 10.66], 'Walther PPQ/X_31P', [1.08, 5.24]), '1911': ('1911/A_42P', [0.94, 5.00], '1911/A_34P', [1.54, 6.66]),
    'bersa': ('Bersa/F_47P', [0.33, 4.41], 'Bersa/F_41P', [0.43, 4.80]), 'sw': ('Smith & Wesson 642/V_27P', [0.81, 6.21], 'Smith & Wesson 642/V_22P', [0.67, 5.50]),
    '300': ('Savage 10 .300 Blackout/T_27P', [0.95, 4.96], 'Savage 10 .300 Blackout/T_17P', [0.86, 4.25]),
}
def take(src, i, len_, far=False):
    """Ein Schuss, genau ab dem ersten Ausschlag"""
    f, at = SHOT[src][2 if far else 0], SHOT[src][3 if far else 1]; x = load(GUNS / (f + '.wav')); a = n(at[i % len(at)] - 0.03); w = np.abs(x[a:a + n(0.12)])
    s = a + np.argmax(w > w.max() * 0.12) - 12; return fit(x[s:s + n(len_)], len_)
def gun(src, i, len_=0.5, r=1.0, body=0.06, crack=0.5, tail=0.16, sub=(150, 48, 0.05, 0.8), sat=2.2, mech=None, air=3.0, top=15000):
    """Ein Schuss in Schichten: Knall, Körper, Druck im Bauch, Nachhall der echten Aufnahme, Mechanik"""
    raw = unit(take(src, i, len_ * max(1, r) + 0.02)); p = pitch(raw, r)
    snap = fit(unit(hp(raw, 1700)), len_) * dec(len_, 0.018)
    main = fit(dense(bp(p, 120, 6500), .45), len_) * dec(len_, body)
    mids = dense(bp(fit(p, len_), 260, 2600), .55) * dec(len_, body * 2)
    far = lp(dense(fit(take(src, i, len_, True), len_), .5), 5200) * dec(len_, len_ * 0.3) * np.minimum(1, tt(len_) / 0.02)
    low = sweep(len_, sub[0], sub[1], sub[2], 0.018)
    x = mix(len_, (snap, crack), (main, 1.0), (mids, 0.6), (far, tail * 1.3), (low, sub[3] * 0.42))
    x = drive(x * (1 + R.uniform(-.03, .03)), sat)
    x = bell(bell(hp(x, 38), 320, -2.5, 0.9), 3200, air, 0.8)
    if mech: x = x + mix(len_, (unit(hp(lib(mech[0]), 700)), mech[1], mech[2]))
    return fade(lp(x, top), len_ * 0.3)
def ring(len_, fs, tau, g=1.0):
    return sum(np.sin(2 * np.pi * f * tt(len_) + k) * dec(len_, tau / (1 + k * .5)) / (1 + k * .6) for k, f in enumerate(fs)) * g
def fm(len_, f0, f1, ratio, idx, tau, curve=0.05):
    """Frequenzmodulation: der typische Energiewaffen-Klang"""
    t = tt(len_); f = f1 + (f0 - f1) * np.exp(-t / curve); p = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(p + idx * np.exp(-t / (tau * .7)) * np.sin(p * ratio)) * dec(len_, tau, 0.002)
def echo(x, len_, d=0.07, g=0.4, f=3000, k=4):
    y = fit(x, len_)
    for i in range(1, k + 1): y = y + np.pad(lp(fit(x, len_), f / i ** .5), (n(d * i * (1 + .07 * i)), 0))[:n(len_)] * g ** i
    return y
def boomy(i, len_=1.5, sub=0.9, r=0.55, bits=True):
    """Explosion aus einem tief gestimmten Schrotschuss, Druckwelle, Grollen und Trümmern"""
    a = dense(pitch(take(['nova', 'moss', 'm12'][i % 3], i, 1.2), r), .5); g = lp(noise(len_), 700) * dec(len_, 0.38, 0.02) * 2.4; c = unit(lib(f'sci-fi-sounds/explosionCrunch_00{i % 5}'))
    x = mix(len_, (fit(a, len_) * dec(len_, 0.22), 1.0), (hp(unit(take('tikka', i, .2)), 1500) * dec(.2, .03), .5), (sweep(len_, 95, 30, 0.3, 0.07), sub * .6), (unit(g), 0.5), (lp(c, 5000), 0.5, 0.015))
    if bits:
        for _ in range(9): x += mix(len_, (unit(hp(lib(f'impact-sounds/impactMining_00{R.integers(5)}'), 300)), R.uniform(.02, .09), R.uniform(.22, .85)))
    return fade(bell(drive(x, 2.4), 300, -2), len_ * .45)

S = {}   # Name -> (Klang, Lautheit)
def put(name, x, level): S[name] = master(np.asarray(x), level)
def two(w, f, level):
    for k in range(2): put(f's{w}_{k}', f(k), level)
C1, C2, C3 = 'impact-sounds/impactMetal_light_001', 'impact-sounds/impactPlate_light_002', 'rpg-audio/metalLatch'
G = .30  # Lautheit einer normalen Waffe
two(0, lambda k: gun('ak', k, .5, 1.02, .062, .55, .17, (165, 52, .05, .8), 2.3, (C1, .05, .035)), G)
two(1, lambda k: gun('m45', k, .36, 1.14, .042, .55, .12, (190, 70, .032, .5), 2.0, (C1, .06, .025)), G * .86)
two(2, lambda k: gun('mosin', k, 1.25, .84, .12, .75, .30, (130, 34, .15, 1.0), 2.8, None, 3.5), G * 1.32)
two(3, lambda k: gun('nova', k, .8, .88, .10, .45, .22, (120, 38, .10, 1.0), 2.8), G * 1.2)
two(4, lambda k: mix(.9, (gun('m12', k, .9, .7, .07, .2, .1, (110, 40, .09, .9), 2), .7), (unit(glide(.9, 500, 2600, 1.2)) * np.minimum(1, tt(.9) / .05) * np.exp(-tt(.9) / .28), .5, .02)), G * 1.05)
two(5, lambda k: gun('ppq', k, .42, 1.0, .05, .6, .15, (185, 60, .038, .65), 2.1, (C1, .07, .04)), G * .92)
two(6, lambda k: gun('ar', k, .42, 1.0, .05, .62, .14, (175, 58, .04, .7), 2.2, (C1, .05, .03)), G * .95)
two(7, lambda k: gun('sks', k, .5, .9, .065, .42, .16, (145, 46, .055, .95), 2.6, (C2, .05, .03)), G * 1.04)
two(8, lambda k: gun('moss', k, .85, .78, .12, .5, .25, (110, 33, .12, 1.1), 3.1), G * 1.3)
two(9, lambda k: gun('tikka', k, .8, .97, .08, .7, .24, (150, 45, .08, .85), 2.4, (C1, .04, .05)), G * 1.1)
# Flammenwerfer: weiches Fauchen, sechzehnmal pro Sekunde, deshalb ohne harten Anfang
two(10, lambda k: fade(mix(.3, (unit(lp(lib('sci-fi-sounds/thrusterFire_000')[n(.5 + k):][:n(.3)], 2400)) , .8), (unit(glide(.3, 900, 500, .7)), .5)) * np.sin(np.linspace(0, np.pi, n(.3))) ** .7, .12), G * .42)
two(11, lambda k: mix(.4, (gun('bersa', k, .4, 1.2, .03, .4, .1, (240, 90, .05, .6), 1.8), .7), (fm(.4, 1500, 620, 1.41, 2.2, .07), .35), (unit(lib('opengameart/spring-3')), .1, .01)), G * .9)
two(12, lambda k: mix(.5, (gun('m12', k, .5, .8, .05, .12, .08, (210, 62, .07, 1.2), 2.0, None, 0, 6000), 1), (unit(lib('impact-sounds/impactTin_medium_000')), .09, .01)), G * .95)
two(13, lambda k: fade(mix(.8, (sweep(.8, 150, 34, .15, .05), .7), (unit(glide(.8, 2600, 260, .8)) * dec(.8, .13, .004), 1.1), (hp(unit(take('nova', k, .3)), 900) * dec(.3, .03), .35)), .3), G * 1.15)
two(14, lambda k: mix(.45, (gun('ppq', k, .42, 1.1, .045, .6, .13, (190, 64, .035, .55), 2.0), .75), (gun('bersa', k, .42, 1.0, .04, .5, .1, (180, 60, .03, .4), 2.0), .6, .018)), G * .95)
two(15, lambda k: gun('1911', k, .8, .8, .10, .7, .26, (140, 38, .11, 1.05), 2.9), G * 1.22)
two(16, lambda k: fade(echo(mix(1.1, (fm(1.1, 3600, 90, .5, 5, .16, .035), .6), (sweep(1.1, 140, 32, .16, .03), .9), (hp(unit(take('tikka', k, .3)), 2000) * dec(.3, .03), .7), (unit(glide(1.1, 9000, 900, 2)) * dec(1.1, .2), .3), (ring(1.1, [1870, 2790, 4210], .3), .07)), 1.1, .09, .35), .4), G * 1.25)
two(17, lambda k: gun('1917', k, .7, .9, .085, .55, .2, (140, 42, .075, .95), 2.7, (C2, .05, .04)), G * 1.14)
two(18, lambda k: fade(echo(mix(.7, (fm(.7, 240, 560, 2.01, 2.4, .13, .12), .6), (sweep(.7, 330, 70, .09, .03), .9), (unit(glide(.7, 1500, 4200, 1.5)) * dec(.7, .07), .35)), .7, .06, .35), .25), G * .98)
SW = lambda a, b, l, t, br: unit(glide(l, a, b, br)) * np.sin(np.linspace(0, np.pi, n(l))) ** t
two(19, lambda k: mix(.3, (SW(1100 + 200 * k, 3600, .17, 1.6, 1.6), .9), (unit(hp(lib(f'rpg-audio/knifeSlice{"2" if k else ""}'), 900)), .25, .02)), G * .6)
two(20, lambda k: fade(mix(.4, (drive(fm(.4, 2600, 240, 3.7, 7, .05, .02), 3), .5), (hp(unit(noise(.4) * (R.random(n(.4)) > .985) * 5), 1500) * dec(.4, .09), .5), (sweep(.4, 180, 60, .04), .7), (unit(bp(unit(take('bersa', k, .3)), 1500, 9000)) * dec(.3, .02), .6)), .15), G * .92)
two(21, lambda k: fade(mix(.16, (fm(.16, 980, 860, 1.5, 1.5, .06, .05) , .6), (fm(.16, 250, 215, 2, 1.2, .07), .6), (hp(noise(.16), 5000) * dec(.16, .03), .25)), .09, .004), G * .45)
two(22, lambda k: fade(mix(.4, (fm(.4, 5200, 2300, 1.61, 1.8, .05, .03), .4), (unit(hp(lib(f'impact-sounds/impactGlass_light_00{k}'), 1800)), .55), (unit(glide(.4, 8500, 3800, 2)) * dec(.4, .06), .5), (sweep(.4, 210, 90, .03), .45)), .15), G * .72)
two(23, lambda k: fade(mix(.55, *[(mix(.4, (unit(glide(.4, 900, 3600, 1.3)) * dec(.4, .09, .008), .6), (sweep(.4, 240, 80, .035), .6)), .8 - .1 * j, j * .05) for j in range(4)]), .2), G * .95)
two(24, lambda k: fade(echo(mix(1.3, (sweep(1.3, 420, 30, .35, .12), 1), (fm(1.3, 90, 46, 1.5, 4, .35, .2), .5), (unit(glide(1.3, 2400, 130, 1.4)) * dec(1.3, .25, .01), .45)), 1.3, .11, .4), .5), G * 1.1)
two(25, lambda k: fade(echo(mix(1.3, (drive(fm(1.3, 2100, 48, 1.01, 6, .28, .05), 2), .6), (sweep(1.3, 160, 29, .3, .04), 1.1), (hp(unit(take('mosin', k, .3)), 1400) * dec(.3, .04), .7), (unit(glide(1.3, 9000, 500, 1)) * dec(1.3, .18), .45)), 1.3, .1, .4), .5), G * 1.35)
two(26, lambda k: fade(mix(.4, (unit(lib(f'opengameart/squish-{k + 1}')), .8), (SW(500, 1500, .25, 1, 2), .5)), .1), G * .7)
two(27, lambda k: gun('sw', k, .75, .84, .09, .7, .25, (150, 42, .09, .95), 2.7), G * 1.16)
two(28, lambda k: gun('marlin', k, .75, .92, .085, .6, .24, (140, 42, .085, .9), 2.6), G * 1.14)
two(29, lambda k: gun('m12', k, .6, .96, .075, .5, .18, (130, 42, .075, .95), 2.7, (C2, .06, .06)), G * 1.1)
two(30, lambda k: fade(mix(.5, (pitch(unit(lib('opengameart/whip-1'))[:n(.2)], .8), .0), (unit(bp(lib(f'impact-sounds/impactWood_heavy_00{k}'), 120, 4000)), .8), (ring(.5, [196, 292, 588], .07), .35), (SW(1400, 4200, .2, .8, 1.5), .4, .01)), .15), G * .55)
two(31, lambda k: gun('ppsh', k, .3, .86, .038, .45, .1, (150, 54, .036, .85), 2.6, (C2, .05, .02)), G * .9)
two(32, lambda k: gun('ppsh', k, .28, 1.2, .03, .55, .09, (210, 84, .024, .45), 1.9, (C1, .05, .018)), G * .8)
two(33, lambda k: gun('300', k, .42, 1.06, .05, .5, .14, (170, 56, .042, .8), 2.4, (C2, .045, .03)), G * .95)
two(34, lambda k: mix(.5, (SW(800 + 150 * k, 4200, .24, 1.5, 1.4), .9), (unit(hp(lib(f'rpg-audio/drawKnife{k + 1}'), 1500)), .13, .05)), G * .66)
two(35, lambda k: fade(mix(.5, (SW(260 + 50 * k, 1500, .36, 1.5, 1.0), 1), (sweep(.5, 90, 50, .1), .2, .1)), .1), G * .74)
two(36, lambda k: fade(mix(.6, (unit(lib(f'impact-sounds/impactPlate_light_00{k}')), .6), (fm(.6, 900, 2100, 1.33, 1.5, .16, .15), .2), (sweep(.6, 210, 66, .06), .8), (unit(glide(.6, 2200, 6000, 3)) * dec(.6, .12, .01), .4)), .2), G * .92)
two(37, lambda k: mix(.5, (gun('m12', k + 1, .5, .95, .04, .1, .07, (230, 66, .06, 1.1), 1.8, None, 0, 5000), 1), (unit(lib('impact-sounds/impactSoft_medium_000')), .2)), G * .9)
two(38, lambda k: fade(mix(.35, (fm(.35, 2100, 520, 1.5, 2.5, .05, .025), .6), (sweep(.35, 260, 82, .035), .7), (hp(unit(take('bersa', k, .2)), 2200) * dec(.2, .014), .5), (fm(.35, 1400, 1250, 2, .6, .08), .12)), .15), G * .82)

# ---------- Nachhall draußen, echte Aufnahmen aus der Ferne. Zwei verschiedene ergeben links und rechts ----------
for name, src, r, l in (('gewehr', 'ak', 1, 1.2), ('pistole', 'ppq', 1, .9), ('flinte', 'nova', .9, 1.3), ('schwer', 'mosin', .85, 1.7)):
    for k in range(2):
        x = unit(pitch(take(src, k, l * r + .3, True), r))[n(.045):]; x = dense(dense(fit(x, l), .55, .006), .2, .06); put(f'h_{name}_{k}', fade(lp(hp(x, 120), 4200), l * .6, .02), .11)

# ---------- Explosionen und große Dinger ----------
for k in range(3): put(f'knall_{k}', boomy(k), .44)
for k in range(2): put(f'wumms_{k}', fade(mix(.8, (unit(lib(f'opengameart/ground_slam-{k + 1}')), .7), (sweep(.8, 100, 36, .14, .04), .6), (unit(lp(noise(.8), 500)) * dec(.8, .15), .4)), .3), .32)
put('loch', fade(mix(1.25, (fm(1.25, 40, 150, 1.5, 3, 9, 2.0) * np.linspace(.2, 1, n(1.25)) ** 1.5, .7), (unit(glide(1.25, 200, 2800, 1.4)) * np.linspace(0, 1, n(1.25)) ** 2, .6)), .08), .26)
for k in range(2): put(f'blitz_{k}', fade(mix(.35, (hp(unit(noise(.35) * (R.random(n(.35)) > .97) * 4), 1200) * dec(.35, .07), .7), (drive(fm(.35, 1900, 300, 3.3, 6, .05), 3), .4)), .1), .2)
put('tor', fade(mix(2.0, (unit(lib('freesound/gate-2'))[:n(1.8)], .8), (unit(lp(noise(2), 160)), .4), (sweep(.4, 75, 38, .15), 1, 1.55)), .3, .03), .26)
put('strom', fade(mix(1.7, (drive(fm(1.7, 48, 118, 2, 3, 2.5, .5), 2) * np.minimum(1, tt(1.7) / .5), .5), (hp(unit(noise(1.7) * (R.random(n(1.7)) > .995) * 5), 2000) * dec(1.7, .25), .5), (sweep(.5, 120, 40, .12), .9)), .5), .24)

# ---------- Schritte. Kenney hat echte Schuhe auf fünf Böden, dazu Druck im Absatz ----------
heel = lambda x, g, f=130: fade(bell(mix(min(.36, max(.14, len(x) / SR)), (dense(hp(x, 110), .3), 1), (hp(noise(.1), 1800) * dec(.1, .007, .001), .35), (sweep(.14, f, 60, .018), g * .5)), 2600, 7, .6), .05)
for k in range(5):
    st = f'impact-sounds/footstep_{{}}_00{k}'
    put(f'sch_stein_{k}', heel(hp(lib(st.format('concrete')), 90), .45), .2)
    put(f'sch_holz_{k}', heel(lib(st.format('wood')), .4, 170), .2)
    put(f'sch_gras_{k}', heel(bell(lib(st.format('grass'))[:n(.34)], 2500, 3), .3, 100), .17)
    put(f'sch_schnee_{k}', heel(lib(st.format('snow')), .3, 100), .18)
    put(f'sch_metall_{k}', heel(mix(.3, (unit(lib(st.format('concrete'))), .75), (unit(bp(pitch(lib(f'impact-sounds/impactPlate_light_00{k}'), .8), 250, 5200)) * 1, .0), (unit(bp(fit(lib(f'impact-sounds/impactMetal_light_00{k}'), .3), 300, 3800)) * dec(.3, .04), .22)), .5, 150), .2)
    put(f'sch_sand_{k}', heel(mix(.26, (unit(lp(lib(st.format('snow')), 2600)), .5), (unit(bp(noise(.26), 500, 5200)) * np.sin(np.linspace(0, np.pi, n(.26))) ** 2.5, .5)), .35, 95), .17)
for k in range(2):
    put(f'landen_{k}', fade(mix(.34, (dense(hp(lib(f'impact-sounds/impactSoft_heavy_00{k}'), 120), .4), .7), (dense(hp(lib(f'impact-sounds/footstep_concrete_00{k + 2}'), 150), .4), .7), (unit(bp(noise(.34), 500, 5000)) * dec(.34, .03, .002), .35), (sweep(.34, 130, 46, .045), .45)), .1), .22)
    put(f'sprung_{k}', fade(mix(.3, (unit(hp(lib(f'rpg-audio/cloth{k + 2}'), 200)), .8), (SW(350, 1100, .2, 1.2, 1), .45)), .1), .09)
    put(f'dash_{k}', fade(mix(.45, (SW(420 + 80 * k, 2600, .4, 1.3, .9) * dec(.4, .25, .02), 1), (sweep(.45, 170, 60, .07), .45), (unit(lib('rpg-audio/clothBelt')), .12)), .15), .24)
put('rutschen', fade(mix(.6, (unit(bp(noise(.6), 350, 4200)) * np.exp(-tt(.6) / .2), .8), (unit(hp(lib('rpg-audio/clothBelt2'), 200)), .5), (unit(lib('impact-sounds/impactSoft_heavy_002')), .5)), .3, .01), .18)

# ---------- Kugeln: Einschlag je Boden, Querschläger, Vorbeipfeifen, Hülsen ----------
for k in range(3):
    put(f'ein_stein_{k}', fade(mix(.3, (unit(hp(lib(f'impact-sounds/impactMining_00{k}'), 500))[:n(.3)], .7), (unit(bp(noise(.3), 1500, 9000)) * dec(.3, .018), .8), (sweep(.1, 300, 120, .015), .4)), .12), .2)
    put(f'ein_metall_{k}', fade(mix(.4, (unit(lib(f'impact-sounds/impactMetal_medium_00{k}')), .7), (ring(.4, [1450 + 310 * k, 2870 + 190 * k, 4310], .07), .3), (hp(noise(.4), 3000) * dec(.4, .008), 1)), .15), .2)
    put(f'ein_holz_{k}', fade(mix(.28, (unit(lib(f'impact-sounds/impactWood_medium_00{k}')), .8), (unit(hp(noise(.28), 1200)) * dec(.28, .012), .5)), .1), .2)
    put(f'ein_weich_{k}', fade(mix(.22, (unit(lp(lib(f'impact-sounds/impactSoft_medium_00{k}'), 2500)), .8), (unit(bp(noise(.22), 400, 3000)) * dec(.22, .04), .5)), .1), .17)
    put(f'ein_glas_{k}', fade(unit(lib(f'impact-sounds/impactGlass_medium_00{k}'))[:n(.4)], .15), .16)
    t = tt(.5); f = (2600 + 500 * k) * np.exp(-t * 1.4) * (1 + .03 * np.sin(2 * np.pi * (28 + 7 * k) * t)); put(f'quer_{k}', fade(mix(.5, (np.sin(2 * np.pi * np.cumsum(f) / SR) * dec(.5, .14, .004), .5), (unit(glide(.5, 5200, 1700, 4)) * dec(.5, .12, .004), .5), (hp(noise(.5), 2500) * dec(.5, .01), .9)), .2), .15)
for k in range(4):
    # Überschallknall am Ohr, dahinter das Zischen, das mit dem Vorbeifliegen tiefer wird
    t = tt(.26); f0 = 3400 + 500 * k; f = f0 * (1 - .55 / (1 + np.exp(-(t - .055) * 60))); w = np.sin(2 * np.pi * np.cumsum(f) / SR + 2 * lp(noise(.26), 900)) * np.exp(-((t - .05) / .05) ** 2)
    put(f'pfeif_{k}', fade(mix(.26, (unit(hp(noise(.26), 1800)) * dec(.26, .006, .0003), .8), (w, .28), (unit(glide(.26, 6500, 1400, 1.8)) * np.exp(-((t - .05) / .06) ** 2), .8)), .08), .21)
for k in range(3): put(f'huelse_{k}', fade(mix(.55, ((lambda q: unit(q[max(0, np.argmax(np.abs(q)) - 200):][:n(.55)]))(hp(lib(f'freesound/casing-{k + 1}'), 1500)), 1)), .2), .1)
for k in range(2): put(f'patrone_{k}', fade(mix(.35, (unit(pitch(lib(f'impact-sounds/impactTin_medium_00{k}'), 1.2)), .7), (unit(lib(f'impact-sounds/impactGeneric_light_00{k}')), .5, .07)), .1), .09)

# ---------- Treffer und Abschuss: trocken, kurz, sofort verständlich. Der Ton wird im Spiel in der Höhe verstellt ----------
put('treffer', fade(mix(.14, (unit(bp(lib('impact-sounds/impactGeneric_light_001'), 500, 7000)), .6), (sweep(.14, 1700, 1180, .022, .008, 'tri'), .55), (hp(noise(.14), 4500) * dec(.14, .004), .7), (sweep(.14, 260, 110, .016), .5)), .05), .2)
put('kopf', fade(mix(.5, (ring(.5, [2093, 3322, 5274, 6650], .11), .4), (unit(hp(lib('impact-sounds/impactMetal_light_003'), 900)), .5), (sweep(.5, 300, 100, .025), .6), (hp(noise(.5), 5000) * dec(.5, .005), .8)), .2), .24)
put('abschuss', fade(echo(mix(.7, (sweep(.7, 210, 46, .07, .02), .6), (unit(lib('impact-sounds/impactPunch_heavy_001')), .6), (unit(hp(lib('impact-sounds/impactGlass_heavy_002'), 1200)), .22, .012), (hp(noise(.7), 3000) * dec(.7, .02), .6)), .7, .075, .2), .3), .32)
put('klang', fade(ring(.7, [1046.5, 2093 * 1.002, 3139.5, 4186 * 1.004], .16) * np.minimum(1, tt(.7) / .002), .3), .14)
for k in range(3): put(f'aua_{k}', fade(mix(.3, (unit(lp(lib(f'impact-sounds/impactPunch_medium_00{k}'), 3800)), .9), (sweep(.3, 150, 50, .05), .8), (unit(bp(noise(.3), 700, 3500)) * dec(.3, .015), .35)), .1), .25)
put('aus', fade(mix(1.0, (unit(lp(lib('impact-sounds/impactSoft_heavy_003'), 2500)), .8), (sweep(1, 190, 34, .28, .12), .9), (unit(glide(1, 1800, 140, 1)) * dec(1, .3, .01), .4)), .4), .26)
hb = lambda d: sweep(.2, 78, 44, .055, .03); put('herz', fade(mix(.6, (hb(0), 1), (hb(0), .7, .2), (unit(lp(noise(.05), 300)), .1)), .1), .16)

# ---------- Handgriffe ----------
metal = lambda i, a=500, b=9000: unit(bp(lib(f'impact-sounds/impactMetal_light_00{i}'), a, b)); plate = lambda i: unit(hp(lib(f'impact-sounds/impactPlate_light_00{i}'), 400))
latch, mclick = unit(lib('rpg-audio/metalLatch')), unit(lib('rpg-audio/metalClick')); rub = lambda l, a, b: unit(glide(l, a, b, 1.1)) * np.sin(np.linspace(0, np.pi, n(l)))
rl = lambda i: unit(lib(f'opengameart/reload-{i}')); thud = lambda f=190, g=.03: sweep(.12, f, 70, g); tick = lambda i: unit(hp(lib(f'opengameart/lever-{i}'), 300))
H = {
    'out': mix(.3, (latch, .5), (rub(.16, 1700, 900), .35, .03), (tick(1), .4)), 'in': mix(.3, (rl(3), .7), (thud(), .6), (metal(0), .3, .01), (latch, .25, .06)),
    'cell': mix(.5, (rl(3), .5), (thud(), .6), (fm(.45, 320, 980, 2, 1, .2, -.0 + .2), .2, .05)), 'bolt': mix(.36, (rub(.1, 1500, 3200), .4), (latch, .4), (rl(3), .6, .1), (thud(230), .4, .1)),
    'pump': mix(.42, (rub(.12, 1100, 700), .5), (rl(3), .5), (metal(2, 200), .35, .005), (rl(4), .55, .15), (thud(170), .6, .16)), 'shell': mix(.22, (unit(lib('impact-sounds/impactGeneric_light_003')), .5), (tick(2), .5, .02)),
    'open': mix(.32, (latch, .6), (metal(3, 300), .3), (rub(.15, 1500, 800), .25, .03)), 'close': mix(.3, (rl(3), .6), (plate(0)[:n(.2)], .25), (thud(190, .035), .8)),
    'raise': mix(.3, (unit(hp(lib('rpg-audio/cloth1'), 300)), .6), (tick(1), .2, .1)), 'lever': mix(.36, (tick(1), .6), (metal(1, 300), .3), (rl(3), .6, .12), (thud(200), .5, .12)),
    'cock': mix(.34, (tick(2), .5), (tick(1), .5, .06), (latch, .6, .13), (thud(240, .02), .5, .13)), 'spin': fade(mix(.7, (drive(fm(.7, 60, 320, 2.5, 3, 2, .4), 2) * np.linspace(.3, 1, n(.7)), .4), (unit(glide(.7, 400, 2200, 2)), .5)), .1, .05),
    'look': mix(.4, (unit(hp(lib('rpg-audio/cloth4'), 300)), .7)), 'leer': mix(.12, (tick(2), .8), (mclick[:n(.06)], .3)),
}
for k, v in H.items(): put('g_' + k, fade(v, .05), .1 if k in ('raise', 'look') else .17 if k != 'spin' else .14)

# ---------- Zombies ----------
Z = lambda i, r, l: fade(bell(drive(unit(fit(pitch(lib(f'opengameart/zombie-{i}'), r), l)), 1.6), 180, 3), .15)
for k, (i, r, l) in enumerate([(1, .9, 1.5), (2, .85, 1.3), (3, .8, .9), (4, .85, .9), (5, .8, .8)]): put(f'knurr_{k}', Z(i, r, l), .2)
for k, (i, r) in enumerate([(4, .8), (5, .75)]): put(f'bruell_{k}', fade(mix(1.4, (unit(pitch(lib(f'opengameart/roar-{i}'), r)), .8), (unit(pitch(lib(f'opengameart/roar-{i}'), r * .5)), .5)), .4), .3)
put('schrei', fade(unit(drive(unit(pitch(lib('opengameart/scream-1'), .82))[:n(1.3)], 2.5)), .3), .26)
for k in range(4): put(f'matsch_{k}', fade(mix(.4, (unit(lib(f'opengameart/squish-{k + 1}')), .8), (unit(lp(lib(f'impact-sounds/impactPunch_medium_00{k}'), 2000)), .5), (sweep(.3, 150, 50, .05), .6)), .1), .23)

# ---------- Menü und Kleinigkeiten ----------
put('ui_klick', fade(mix(.1, (unit(lib('interface-sounds/click_002' if (LIB / 'interface-sounds/click_002.mp3').exists() else 'ui-audio/click1')), .7), (sweep(.1, 420, 240, .014), .4)), .03), .1)
put('ui_rauf', fade(sweep(.06, 900, 820, .009, .01), .02), .035)
put('klirr', fade(mix(.5, (ring(.5, [3150, 4720, 6930], .09), .5), (unit(hp(lib('impact-sounds/impactMetal_light_004'), 1200)), .5)), .2), .15)
put('tick', fade(mix(.09, (sweep(.09, 1500, 1250, .012, .01, 'tri'), .7), (hp(noise(.09), 3500) * dec(.09, .004), .7)), .03), .15)
for k in range(2): put(f'quak_{k}', fade(unit(drive(bp(mix(.2, (np.sign(np.sin(2 * np.pi * np.cumsum(np.linspace(520 - 30 * k, 330, n(.2))) / SR)) * np.sin(np.linspace(0, np.pi, n(.2))) ** .6, 1)), 600, 2600), 2)), .04), .18)

# ---------- Umgebung: nahtlose Schleifen, eigene Dateien, werden erst bei Bedarf geladen ----------
def loop(x, len_, over=1.5):
    """Ende in den Anfang überblenden. Davor und dahinter läuft die Schleife weiter, damit der Anfangsversatz von MP3 nicht stört"""
    m, o = n(len_), n(over); x = fit(x, len_ + over); w = np.sin(np.linspace(0, np.pi / 2, o)); y = x[:m].copy(); y[:o] = y[:o] * w + x[m:m + o] * w[::-1]; return np.concatenate([y[-n(.2):], y, y[:n(.2)]])
def level(x, rms): x = x / (np.sqrt(np.mean(hp(x, 60) ** 2)) + 1e-9) * rms; return np.tanh(x * 1.2) / 1.2
def wind(len_, f=420, slow=.13):
    t = tt(len_); m = .55 + .45 * np.sin(2 * np.pi * slow * t) * np.sin(2 * np.pi * slow * .37 * t + 1); return lp(unit(noise(len_)), f) * 3 * m + bp(unit(noise(len_)), 500, 1400) * .25 * m ** 3
LUFT = {
    'wind': level(loop(wind(14) + .5 * fit(unit(hp(load(LIB / 'opengameart/wind-4.mp3'), 80)), 14), 12), .09),
    'wald': level(loop(fit(unit(load(LIB / 'opengameart/forest-2.mp3')), 14.5), 12.5) , .07),
    'nacht': level(loop(fit(unit(load(LIB / 'opengameart/crickets-2.mp3')), 14), 12), .05),
    'meer': level(loop(mix(14, (unit(lp(noise(14), 900)) * (.35 + .65 * np.sin(np.pi * tt(14) / 7) ** 4), .8), (unit(bp(noise(14), 900, 5000)) * np.sin(np.pi * tt(14) / 7 + .2) ** 6, .25), (unit(lib('opengameart/seagull-2')), .07, 3.1), (unit(lib('opengameart/seagull-4')), .05, 8.4)), 12), .08),
    'halle': level(loop(mix(14, (unit(lp(noise(14), 140)), .8), (sum(np.sin(2 * np.pi * f * tt(14)) * (.6 + .4 * np.sin(2 * np.pi * tt(14) * s)) * g for f, s, g in ((50, 1 / 7, .5), (100, 1 / 3.5, .25), (150, 2 / 7, .1))), .35), (unit(bp(noise(14), 300, 900)), .06)), 12), .06),
    'hoehle': level(loop(mix(14, (wind(14, 180, .07), .6), *[(echo(unit(sweep(.5, f, f * 1.5, .03, .02)), 1.2, .13, .45), g, a) for f, g, a in ((1250, .10, 1.7), (1620, .07, 4.9), (1100, .09, 7.3), (1900, .05, 10.1))]), 12), .06),
}

# ---------- Alles hintereinander, vorn ein Knacks zum Einmessen ----------
OUT.mkdir(parents=True, exist_ok=True); parts, pos, tab = [np.zeros(n(.1)), np.array([.9, -.9]), np.zeros(n(.3))], 0, {}
pos = sum(map(len, parts))
for k, x in S.items():
    x = np.asarray(x); tab[k] = (round(pos / SR, 5), round(len(x) / SR, 4)); gap = np.zeros(n(.045)); parts += [x, gap]; pos += len(x) + len(gap)
    if SOLO: SOLO.mkdir(parents=True, exist_ok=True); wavfile.write(SOLO / f'{k}.wav', SR, x.astype(np.float32))
def mp3(x, file, *q): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', *q, '-map_metadata', '-1', str(OUT / file)], input=x.astype(np.float32).tobytes(), check=True)
mp3(np.concatenate(parts), 'klaenge.mp3', '-c:a', 'libmp3lame', '-q:a', '2')
for k, x in LUFT.items():
    mp3(x, f'luft-{k}.mp3', '-c:a', 'libmp3lame', '-b:a', '64k')
    if SOLO: wavfile.write(SOLO / f'luft-{k}.wav', SR, x.astype(np.float32))
with open(OUT / 'teile.ts', 'w') as f:
    f.write('// Erzeugt von werkzeug/klang/mischen.py, nicht von Hand ändern.\n/** Sekunde, an der in klaenge.mp3 der Knacks zum Einmessen liegt */\nexport const MARKE = 0.1;\n/** Name: Anfang und Länge in Sekunden */\nexport const TEILE: Record<string, readonly [number, number]> = {\n')
    f.write(''.join(f"  {k}: [{a}, {b}],\n" for k, (a, b) in tab.items())); f.write('};\n/** Schleifen der Umgebung: Länge in Sekunden, davor und dahinter laufen sie 0,2 s weiter */\nexport const LUFT = { ' + ', '.join(f'{k}: {round(len(x) / SR - .4, 4)}' for k, x in LUFT.items()) + ' } as const;\n')
print(f'{len(S)} Klänge, {pos / SR:.0f} s, ' + ', '.join(f'{p.name} {p.stat().st_size // 1024} KB' for p in sorted(OUT.glob('*.mp3'))))
