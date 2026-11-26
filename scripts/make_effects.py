"""Генерирует звуковые эффекты (wav) в папку sfx/ синтезом, без скачивания."""
import numpy as np
import wave
import os

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "sfx")


def save(name, data, volume=0.9):
    data = np.asarray(data, dtype=np.float64)
    peak = np.max(np.abs(data)) or 1.0
    data = data / peak * volume
    pcm = (data * 32767).astype(np.int16)
    path = os.path.join(OUT, f"{name}.wav")
    with wave.open(path, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f"{path}: {len(data)/SR:.2f}s")


def t(dur):
    return np.linspace(0, dur, int(SR * dur), endpoint=False)


def env(n, attack=0.01, release=0.2):
    e = np.ones(n)
    a = max(1, int(SR * attack))
    r = max(1, int(SR * release))
    e[:a] = np.linspace(0, 1, a)
    e[-r:] *= np.linspace(1, 0, r)
    return e


def rng(seed):
    return np.random.default_rng(seed)


# --- FART: серия пук-импульсов — бурый шум + пилообразный низкий тон с ЛЧМ ---
def fart():
    pieces = []
    r = rng(42)
    for i in range(8):
        dur = r.uniform(0.05, 0.16)
        x = t(dur)
        f0 = r.uniform(55, 110)
        # вниз по частоте — "бррр"
        sweep = f0 * (1 - 0.5 * x / dur)
        lfo = 1 + 0.4 * np.sin(2 * np.pi * r.uniform(18, 35) * x)
        saw = 2 * ((sweep * x * lfo) % 1) - 1
        # бурый шум
        noise = np.cumsum(r.normal(0, 1, len(x)))
        noise /= np.max(np.abs(noise)) or 1
        sig = 0.7 * saw + 0.3 * noise
        e = env(len(x), attack=0.004, release=0.03)
        pieces.append(sig * e)
        pieces.append(np.zeros(int(SR * r.uniform(0.01, 0.05))))
    return np.concatenate(pieces)


# --- AIRHORN ---
def airhorn():
    x = t(1.2)
    sig = np.zeros_like(x)
    for f, amp in [(220, 1.0), (277, 0.8), (330, 0.6), (440, 0.4)]:
        vib = 1 + 0.01 * np.sin(2 * np.pi * 6 * x)
        sig += amp * np.sign(np.sin(2 * np.pi * f * vib * x))
    trill = (np.sin(2 * np.pi * 11 * x) > 0).astype(float) * 0.6 + 0.4
    return sig * trill * env(len(x), 0.01, 0.25)


# --- DRUMROLL ---
def drumroll():
    dur = 1.6
    sig = np.zeros(int(SR * dur))
    r = rng(7)
    n_hits = 44
    for i in range(n_hits):
        start = int(i / n_hits * dur * SR)
        hl = int(0.05 * SR)
        x = t(hl / SR)
        tone = np.sin(2 * np.pi * (150 - 60 * x / (hl / SR)) * x)
        noise = r.normal(0, 0.5, hl)
        hit = (tone + noise) * np.exp(-x * 60)
        end = min(start + hl, len(sig))
        sig[start:end] += hit[: end - start]
    return sig * env(len(sig), 0.001, 0.15)


# --- BOING (пружина) ---
def boing():
    x = t(0.9)
    f = 260 * np.exp(-2.2 * x) * (1 + 0.35 * np.sin(2 * np.pi * 14 * x))
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(phase) * np.exp(-3.2 * x)
    return sig * env(len(x), 0.002, 0.1)


# --- EXPLOSION ---
def explosion():
    x = t(1.4)
    r = rng(99)
    noise = r.normal(0, 1, len(x))
    # низкочастотный грохот
    b = np.convolve(noise, np.ones(220) / 220, mode="same")
    boom = np.sin(2 * np.pi * (90 * np.exp(-1.5 * x)) * x)
    sig = 0.8 * b * np.exp(-3.0 * x) + 0.9 * boom * np.exp(-2.2 * x)
    sig[:80] += r.normal(0, 1, 80) * np.exp(-np.linspace(0, 6, 80))
    return sig


# --- SAD TROMBONE (вак-вак вниз) ---
def sad_trombone():
    notes = [(233, 0.45), (220, 0.45), (208, 0.5), (196, 1.1)]
    pieces = []
    for i, (f, dur) in enumerate(notes):
        x = t(dur)
        vib = 1 + (0.05 if i == 3 else 0.015) * np.sin(2 * np.pi * 5.5 * x)
        fall = 1 - (0.12 if i == 3 else 0.02) * x / dur
        wobble = 1 + (0.12 if i == 3 else 0.04) * np.sin(2 * np.pi * 2.2 * x)
        phase = 2 * np.pi * np.cumsum(f * vib * fall * wobble) / SR
        sig = np.sin(phase) + 0.4 * np.sin(2 * phase) + 0.2 * np.sin(3 * phase)
        pieces.append(sig * env(len(x), 0.03, 0.12))
        pieces.append(np.zeros(int(SR * 0.03)))
    return np.concatenate(pieces)


# --- LAUGH: "хо-хо-хо" — пачки формантного тона ---
def laugh():
    pieces = []
    f0s = [105, 100, 96, 92]
    for f0 in f0s:
        dur = 0.16
        x = t(dur)
        vib = 1 + 0.03 * np.sin(2 * np.pi * 30 * x)
        sig = np.zeros_like(x)
        for f, amp in [(500, 1.0), (1300, 0.5), (2500, 0.25)]:
            mod = 1 + 0.25 * np.sin(2 * np.pi * f0 * x)  # амплитудная модуляция "хо"
            sig += amp * np.sin(2 * np.pi * f * vib * x) * mod
        pieces.append(sig * env(len(x), 0.01, 0.05))
        pieces.append(np.zeros(int(SR * 0.09)))
    return np.concatenate(pieces)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    save("fart", fart())
    save("airhorn", airhorn())
    save("drumroll", drumroll())
    save("boing", boing())
    save("explosion", explosion())
    save("sad_trombone", sad_trombone())
    save("laugh", laugh())
