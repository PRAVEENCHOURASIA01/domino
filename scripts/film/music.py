"""Makes the film's music and sounds from scratch. No samples: every sound is worked out here.

Run from the project folder: python3 scripts/film/music.py
"""
import json
import os
import wave
import numpy as np

SR = 48000
T = json.load(open("scripts/film/timing.json"))
BEAT = 60 / T["bpm"]
N = int(T["length"] * SR)
rng = np.random.default_rng(7)
dry = np.zeros((N, 2))
wet = np.zeros((N, 2))
duck = np.ones(N)


def put(sound, at, gain=1.0, pan=0.0, send=0.2):
    i = int(round(at * SR))
    if i < 0:
        sound, i = sound[-i:], 0
    n = min(len(sound), N - i)
    if n <= 0:
        return
    both = sound[:n, None] * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * gain
    dry[i:i + n] += both
    wet[i:i + n] += both * send


def t_(d):
    return np.arange(int(d * SR)) / SR


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def band(x, low, high):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    shape = 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4)
    return np.fft.irfft(np.fft.rfft(x) * shape, len(x))


def ends(x, a=0.004, r=0.02):
    n, m = int(a * SR), int(r * SR)
    x = x.copy()
    x[:n] *= np.linspace(0, 1, n)
    x[-m:] *= np.linspace(1, 0, m)
    return x


def pluck(note, d=0.7, bright=1.0):
    t = t_(d)
    f = hz(note)
    x = sum(np.sin(2 * np.pi * f * k * t) * np.exp(-t * (4.5 + 3.2 * k / bright)) / k ** 0.95 for k in range(1, 9))
    return ends(x, 0.002)


def pad(notes, d):
    t = t_(d)
    x = np.zeros(len(t))
    for n in notes:
        for cents in (-6, 0, 7):
            f = hz(n + cents / 100)
            ph = rng.uniform(0, 6.28)
            x += sum(np.sin(2 * np.pi * f * k * t + ph * k) / k ** 2 for k in range(1, 6))
    return ends(x / len(notes) / 3, 0.25, 0.35)


def bass(note, d):
    t = t_(d)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)
    return ends(np.tanh(1.3 * x) * np.exp(-t * 2.2), 0.005, 0.04)


def kick(d=0.32):
    t = t_(d)
    return ends(np.sin(2 * np.pi * (46 * t + 95 * (1 - np.exp(-t * 32)) / 32)) * np.exp(-t * 11), 0.001)


def noise(d, low, high, decay):
    t = t_(d)
    return ends(band(rng.standard_normal(len(t)), low, high) * np.exp(-t * decay), 0.001)


def clack(size=1.0):
    """Two solid tiles knocking together."""
    t = t_(0.25)
    x = sum(a * np.sin(2 * np.pi * f / size * t) * np.exp(-t * q) for f, a, q in ((620, 1, 55), (1480, 0.7, 80), (2710, 0.4, 120), (190, 0.9, 30)))
    return ends(x + 0.7 * noise(0.25, 900, 6000, 130), 0.0006)


def bell(note, d=1.6):
    t = t_(d)
    f = hz(note)
    return ends(sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * q) for m, a, q in ((1, 1, 3), (2.76, 0.45, 5), (5.4, 0.2, 9))), 0.002)


def whoosh(d=0.5):
    t = t_(d)
    x = rng.standard_normal(len(t))
    k = t / d
    low, high = band(x, 250, 1400), band(x, 1200, 7000)
    return ends((low * (1 - k) + high * k) * np.sin(np.pi * k ** 1.6) ** 2, 0.02, 0.05)


def thud():
    t = t_(1.1)
    return ends(np.sin(2 * np.pi * (38 * t + 40 * (1 - np.exp(-t * 14)) / 14)) * np.exp(-t * 4) + 0.15 * noise(1.1, 60, 900, 14), 0.002)


# D minor for the trouble, F major once the fixes arrive. One chord a bar (two seconds).
Dm, Bb, F, C, Gm, Am = [50, 57, 62, 65], [46, 58, 62, 65], [53, 57, 60, 65], [48, 55, 60, 64], [43, 55, 58, 62], [45, 57, 60, 64]
bars = [Dm, Dm, Dm, C, Bb, Dm, Bb, C, Dm, Gm, Bb, Gm, Am, F, C, Bb, C, Dm, Bb, F, F]
BAR = 4 * BEAT
drums = lambda t: 4 <= t < 34 and not 24 <= t < 26

for i, chord in enumerate(bars):
    at = i * BAR
    full = drums(at)
    put(band(pad([n + 12 for n in chord[1:]], BAR + 0.5), 180, 3200), at, 0.17 if full else 0.24, 0, 0.5)
    if full:
        for b, long in ((0, 0.75), (1.5, 0.4), (2.5, 0.4), (3, 0.5)):
            put(bass(chord[0] - 12 if chord[0] > 47 else chord[0], long), at + b * BEAT, 0.23, 0, 0)
    if 4 <= at < 38:
        steps = [0, 2, 1, 3, 2, 1, 3, 2]
        quiet = 1 if full else 0.6
        for s in range(8):
            note = chord[1:][steps[s] % 3] + 12 + (12 if steps[s] == 3 else 0)
            put(pluck(note, 0.6, 2.2), at + s * BEAT / 2, 0.24 * quiet * (1.15 if s % 4 == 0 else 0.85), 0.45 * (-1) ** s, 0.45)

for b in range(int(T["length"] / BEAT)):
    at = b * BEAT
    if not drums(at):
        continue
    put(kick(), at, 0.42, 0, 0.02)
    i = int(at * SR)
    n = int(0.3 * SR)
    duck[i:i + n] = np.minimum(duck[i:i + n], 0.62 + 0.38 * np.linspace(0, 1, n) ** 0.7)
    put(noise(0.09, 6500, 14000, 60), at + BEAT / 2, 0.24, 0.2, 0.1)
    if b % 2:
        put(noise(0.22, 1100, 7000, 26), at, 0.34, -0.05, 0.3)

music_dry, music_wet = dry * duck[:, None], wet * duck[:, None]
dry, wet = np.zeros((N, 2)), np.zeros((N, 2))

# Sounds that belong to the picture.
for i, at in enumerate(T["clacks"]):
    put(clack(1 + 0.1 * i), at, 0.62, -0.4 + 0.27 * i, 0.35)
put(thud(), T["clacks"][-1], 0.5, 0.3, 0.2)
for at in T["clicks"]:
    put(noise(0.03, 1800, 9000, 220), at, 0.55, 0, 0.05)
    put(noise(0.03, 1200, 6000, 240), at + 0.07, 0.3, 0, 0.05)
for i, at in enumerate(T["falls"]):
    put(clack(0.9 + 0.12 * i), at + 0.12, 0.5, (-0.3, 0.3, 0)[i], 0.4)
    put(clack(1.1 + 0.1 * i), at + 0.17, 0.3, (0.4, -0.2, 0.3)[i], 0.4)
    put(thud(), at, 0.3, 0, 0.1)
for i, at in enumerate(T["locks"]):
    put(bell((74, 72, 70, 69)[i]), at + 0.08, 0.24, (-0.4, 0.3, -0.1, 0.1)[i], 0.7)
    put(thud(), at, 0.26, 0, 0.1)
for i, at in enumerate(T["mends"]):
    put(bell(77 + 7 * i), at + 0.05, 0.22, 0.2 - 0.4 * i, 0.7)
for at in T["whips"]:
    put(whoosh(0.55), at - 0.22, 0.3, 0, 0.2)
put(whoosh(0.9), 3.2, 0.3, 0, 0.3)
for at in (4, 14, 22, 30, 38):
    put(thud(), at, 0.42, 0, 0.15)
for i, at in enumerate((34, 34.5, 35, 35.5, 36)):
    put(clack(1.25), at, 0.3, (-0.3, 0.3, -0.3, 0.3, 0)[i], 0.5)
for i, note in enumerate((65, 69, 72, 77, 81)):
    put(bell(note, 3.2), 38 + i * 0.09, 0.12, -0.4 + 0.2 * i, 0.8)
put(clack(1.0), 38.95, 0.3, 0.1, 0.4)

dry, wet = dry + music_dry, wet + music_wet

# A room: noise that dies away, different in each ear.
length = int(1.7 * SR)
t = np.arange(length) / SR
size = 1 << int(np.ceil(np.log2(N + length)))
for ch in range(2):
    room = band(rng.standard_normal(length), 250, 5200) * np.exp(-t * 4.2)
    room[: int(0.012 * SR)] = 0
    room /= np.sqrt(np.sum(room ** 2))
    dry[:, ch] += 0.6 * np.fft.irfft(np.fft.rfft(wet[:, ch], size) * np.fft.rfft(room, size), size)[:N]

mix = np.tanh(dry / np.percentile(np.abs(dry), 99.9) * 0.95)
fade = int(1.6 * SR)
mix[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 1.5
mix *= 0.84 / np.abs(mix).max()

os.makedirs("node_modules/.cache/film", exist_ok=True)
with wave.open("node_modules/.cache/film/music.wav", "wb") as f:
    f.setnchannels(2)
    f.setsampwidth(2)
    f.setframerate(SR)
    f.writeframes((mix * 32767).astype("<i2").tobytes())
