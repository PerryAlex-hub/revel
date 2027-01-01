import glob
import re
import subprocess
import sys

import numpy as np
import soundfile
from scipy.signal import butter, fftconvolve, resample_poly, sosfiltfilt

RATE = 44100
TEMPO = 104
STEP = 15 / TEMPO
BARS = 32
NAMES = {name: i for i, name in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}
CHORDS = [[41, 57, 60, 64, 67], [43, 59, 62, 64, 69], [40, 55, 59, 62, 67], [45, 55, 60, 64, 71]]

HOOK = [
    [(0, 3, 69), (3, 3, 72), (6, 3, 72), (10, 2, 69), (12, 3, 67)],
    [(0, 3, 71), (3, 3, 74), (6, 3, 74), (10, 2, 71), (12, 3, 69)],
    [(0, 2, 67), (3, 2, 71), (6, 5, 76), (12, 2, 74), (14, 2, 71)],
    [(0, 5, 72), (6, 2, 71), (8, 6, 69)],
]
CLOSE = [(0, 3, 72), (3, 3, 74), (6, 8, 76)]
UNDER = {67: 64, 69: 65, 71: 67, 72: 69, 74: 71, 76: 72}


def main(library, out):
    dice = np.random.default_rng(7)

    def band(sound, low=None, high=None):
        for edge, kind in ((low, "high"), (high, "low")):
            if edge:
                sound = sosfiltfilt(butter(2, edge, kind, fs=RATE, output="sos"), sound, axis=0)
        return sound

    def load(pattern, long):
        path = sorted(glob.glob(f"{library}/**/{pattern}.wav", recursive=True))[0]
        sound, rate = soundfile.read(path, always_2d=True)
        sound = sound[: round((long + 0.2) * rate)]
        sound = resample_poly(sound, RATE, rate, axis=0) if rate != RATE else sound
        sound = np.repeat(sound, 2, axis=1) if sound.shape[1] == 1 else sound[:, :2]
        loud = np.abs(sound).max(axis=1)
        sound = sound[max(0, np.argmax(loud > 0.06 * loud.max()) - 40) :][: round(long * RATE)].copy()
        fade = min(len(sound) // 3, round(0.08 * RATE))
        sound[-fade:] *= np.linspace(1, 0, fade)[:, None]
        sound[:30] *= np.linspace(0, 1, 30)[:, None]
        return sound / np.abs(sound).max()

    def notes(pattern, octave, long, skip=""):
        found = {}
        for path in glob.glob(f"{library}/**/{pattern}.wav", recursive=True):
            stem = path.split("/")[-1][:-4]
            name, height = re.findall(r"_([A-G]#?)(\d)_", stem)[0]
            if not skip or skip not in stem:
                found[NAMES[name] + 12 * (int(height) + octave)] = load(glob.escape(stem), long)
        return found

    def pitched(found, note):
        near = min(found, key=lambda have: abs(have - note))
        sound, ratio = found[near], 2 ** ((note - near) / 12)
        at = np.arange(0, len(sound) - 1, ratio)
        return np.stack([np.interp(at, np.arange(len(sound)), side) for side in sound.T], axis=1)

    def shaped(sound, steps, release=0.07):
        sound = sound[: round((steps * STEP + release) * RATE)].copy()
        end = min(len(sound), round(release * RATE))
        sound[-end:] *= (np.linspace(1, 0, end) ** 1.5)[:, None]
        return sound

    def both(sound):
        return np.repeat(sound[:, None], 2, axis=1)

    class Track:
        def __init__(self, bars=BARS):
            self.long = round(bars * 16 * STEP * RATE)
            self.sound = np.zeros((self.long + 4 * RATE, 2))

        def put(self, step, sound, loud=1.0, pan=0.0, loose=0.004):
            late = 0.014 if step % 2 == 1 else 0
            at = max(0, round((step * STEP + late + dice.normal(0, loose)) * RATE))
            end = min(len(self.sound), at + len(sound))
            sides = np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * np.sqrt(2)
            self.sound[at:end] += sound[: end - at] * sides * loud * dice.uniform(0.93, 1.05)

        def wrapped(self):
            out = self.sound[: self.long].copy()
            rest = self.sound[self.long :]
            out[: len(rest)] += rest
            return out

    saxes = notes("BrettTenor_NV_Main_*_vl3_rr1", 2, 1.6)
    stabs = notes("BrettTenor_Staccato_Main_*_vl2_rr*", 2, 0.5)
    tops = notes("BrettSaxello_Stcts_*_vl2_rr*", 2, 0.5)
    piano = notes("FMPiano_*_vl3", 1, 1.6)
    guitar = notes("Strumstick_Finger_*_vl3_rr*", 2, 0.9)
    shakers = [load(f"Mid_ShakerLowFaster_{way}_rr{i}", 0.13) for way, i in (("Down", 1), ("Up", 1), ("Down", 2), ("Up", 2))]
    claps = [load(f"Clap_rr{i}", 0.4) for i in (1, 2, 3, 4)]
    snares = [load(f"Snare2_HitSN_v7_rr{i}_Mid", 0.3) for i in (1, 2)]
    sticks = [load(f"Snare2_stick_v1_rr{i}_Mid", 0.16) for i in (1, 2)]
    hats = [load(f"HiHat_HitC_v3_rr{i}_Mid", 0.11) for i in (1, 2)]
    loose = load("HiHat_HitLoose_rr1_Mid", 0.4)
    congas = {"c": load("Conga_HitN_v3_rr1_Sum", 0.5), "q": load("Quinto_HitN_v3_rr1_Sum", 0.45), "t": load("Tumba_HitN_v4_rr1_Sum", 0.6), "s": load("Quinto_HitFM1_v2_rr1_Sum", 0.3)}
    bells = {"h": load("Agogo_High_v3_rr1_Mid", 0.4), "l": load("Agogo_Low_v2_rr1_Mid", 0.5)}
    toms = [load(f"TomH_HitS_v4_rr{i}_Mid", 0.7) for i in (1, 2)]
    crash = load("susCymb1_hit_f1", 3.2)
    swell = load("susCymb1_cresc_2s", 2.3)

    t = np.arange(round(0.32 * RATE)) / RATE
    kick = both(np.sin(2 * np.pi * (47 * t + 105 * (1 - np.exp(-t * 32)) / 32)) * np.exp(-t * 11) * np.minimum(1, t * 900) * np.minimum(1, (0.32 - t) * 30))
    kick[:220] += both(dice.normal(0, 0.12, 220) * np.linspace(1, 0, 220))

    def log(note, steps):
        long = steps * STEP + 0.1
        t = np.arange(round(long * RATE)) / RATE
        pitch = 440 * 2 ** ((note - 69) / 12)
        turn = 2 * np.pi * (pitch * t + pitch * 0.55 * (1 - np.exp(-t * 55)) / 55)
        sound = np.sin(turn + 0.9 * np.exp(-t * 16) * np.sin(turn * 2)) * np.exp(-t * 3.1)
        return both(np.tanh(sound * 1.9) / 0.95 * np.minimum(1, t * 500) * np.minimum(1, (long - t) * 22))

    drums, hands, low, keys, strings, horns, sky = [Track() for _ in range(7)]
    lively = Track(8)

    for bar in range(BARS):
        at, part, chord = bar * 16, bar // 8, CHORDS[bar % 4]
        quiet, last = part == 2, bar % 8 == 7
        if not (quiet and bar % 8 < 4):
            for step in (0, 4, 8, 12):
                drums.put(at + step, kick, 0.95, 0, 0)
            if bar % 2:
                drums.put(at + 15, kick, 0.5, 0, 0)
        for step in (3, 6, 12) if bar % 4 != 3 else (3, 6, 12, 14):
            drums.put(at + step, sticks[step % 2], 0.42, 0.12)
            drums.put(at + step, snares[step % 2], 0.24 if quiet else 0.4, 0)
        for step in range(16):
            if quiet and bar % 8 < 2:
                break
            drums.put(at + step, shakers[step % 4], (0.3, 0.16, 0.38, 0.18)[step % 4], 0.3)
        if part in (1, 3):
            for step in (2, 6, 10, 14):
                drums.put(at + step, hats[step // 4 % 2], 0.2, -0.2)
            drums.put(at + 14, loose, 0.11, -0.2)
            drums.put(at + 4, claps[bar % 4], 0.26, -0.1)
            drums.put(at + 12, claps[(bar + 1) % 4], 0.3, 0.1)
        for step, hit in enumerate("t..q..c.t.qs..cc" if bar % 2 else "t..q..c...qs..q."):
            if hit != ".":
                hands.put(at + step, congas[hit], 0.4 if step % 4 else 0.5, -0.45 if hit in "qs" else 0.4)
        if last:
            for i, step in enumerate((10, 11, 12, 13, 14, 15)):
                hands.put(at + step, toms[i % 2], 0.16 + i * 0.03, -0.3 + i * 0.12)
            sky.put(at + 16 - 1.9 / STEP, swell, 0.2)
        if bar % 8 == 0:
            sky.put(at, crash, 0.2, 0.15)

        root = chord[0]
        line = [(0, 3, 0, 1), (3, 3, 0, 0.8), (6, 2, 12, 0.72), (10, 2, 7, 0.8), (12, 2, 0, 0.9), (14, 2, 12, 0.66)]
        if quiet and bar % 8 < 4:
            line = [(0, 6, 0, 0.85), (6, 4, 12, 0.6)]
        elif bar % 4 == 3:
            line[-2:] = [(11, 1, 10, 0.66), (12, 2, 7, 0.85), (14, 2, -2 if bar % 8 == 3 else -5, 0.8)]
        for step, steps, lift, loud in line:
            low.put(at + step, log(root + lift, steps), loud * 0.62, 0, 0.001)

        beats = [(0, 2), (3, 2), (6, 3), (11, 2), (14, 2)] if not quiet else [(0, 9), (10, 5)]
        for step, steps in beats:
            for i, note in enumerate(chord[1:]):
                keys.put(at + step, shaped(pitched(piano, note), steps, 0.16), 0.2 if step else 0.25, -0.25 + i * 0.17, 0.003)

        if not (part == 1 and bar % 4 == 3):
            tones = [chord[1] + 12, chord[2] + 12, chord[3] + 12, chord[1] + 24]
            figure = [(0, 2), (2, 1), (3, 3), (5, 2), (6, 1), (8, 2), (10, 3), (11, 1), (13, 2), (14, 0)]
            if quiet:
                figure = [(0, 3), (2, 2), (3, 1), (4, 3), (6, 2), (7, 3), (9, 1), (10, 2), (12, 3), (13, 2), (15, 1)]
            for step, tone in figure:
                strings.put(at + step, shaped(pitched(guitar, tones[tone]), 2.5), (0.34 if quiet else 0.24) * (1.15 if step % 4 == 0 else 0.9), -0.5)

        phrase = CLOSE if bar % 8 == 7 else HOOK[bar % 4]
        if part in (1, 3) or (quiet and bar % 8 >= 4):
            soft = 0.62 if quiet else 1
            for step, steps, note in phrase:
                found = stabs if steps <= 2 else saxes
                horns.put(at + step, shaped(pitched(found, note), steps - 0.4), 0.42 * soft, 0.12, 0.006)
                if quiet:
                    continue
                horns.put(at + step, shaped(pitched(found, note - 12), steps - 0.4), 0.26, -0.3, 0.007)
                horns.put(at + step, pitched(tops, note), 0.13, 0.4, 0.006)
                if part == 3:
                    horns.put(at + step, shaped(pitched(found, UNDER[note]), steps - 0.4), 0.28, 0.45, 0.008)
        elif part == 0 and bar % 4 == 3:
            for step, note in ((8, 69), (11, 72), (14, 74)):
                horns.put(at + step, shaped(pitched(stabs, note), 2), 0.3, 0.2)
                horns.put(at + step, shaped(pitched(stabs, note - 12), 2), 0.22, -0.2)

    for bar in range(8):
        at = bar * 16
        for step, hit in enumerate("h..l..h...l.h.l."):
            if hit != ".":
                lively.put(at + step, bells[hit], 0.2, 0.5)
        for step in (4, 12):
            for i in range(4):
                lively.put(at + step, claps[i], 0.3, -0.6 + i * 0.4, 0.012)
        for step, hit in enumerate("..qq.sc...qq.scc"):
            if hit != ".":
                lively.put(at + step, congas[hit], 0.38, 0.55 if hit == "c" else -0.55)
        for step in (0, 3, 6):
            lively.put(at + step, toms[step % 2], 0.34, 0)

    pulse = np.ones(drums.long)
    for bar in range(BARS):
        if bar // 8 == 2 and bar % 8 < 4:
            continue
        for step in (0, 4, 8, 12):
            a = round((bar * 16 + step) * STEP * RATE)
            n = round(0.2 * RATE)
            pulse[a : a + n] = np.minimum(pulse[a : a + n], 0.45 + 0.55 * np.linspace(0, 1, n) ** 0.7)
    duck = lambda sound, much: sound * (1 - much * (1 - pulse))[:, None]

    n = round(1.3 * RATE)
    hall = band(dice.normal(0, 1, (n, 2)) * np.exp(-np.arange(n) / RATE * 5.2)[:, None], 260, 5200)
    hall[: round(0.018 * RATE)] = 0
    hall /= np.sqrt((hall**2).sum(axis=0))

    def around(sound):
        wet = np.stack([fftconvolve(side, tail) for side, tail in zip(sound.T, hall.T)], axis=1)
        out = wet[: len(sound)].copy()
        out[: len(wet) - len(sound)] += wet[len(sound) :]
        return out

    drum, hand, bass = drums.wrapped() + band(drums.wrapped(), 4500) * 0.9, band(hands.wrapped(), 90) * 1.5, band(low.wrapped(), 32, 2600) * 0.56
    key, string = duck(band(keys.wrapped(), 170, 7000), 0.5), band(strings.wrapped(), 230, 9000) * 2.1
    horn, cymbal = band(horns.wrapped(), 150, 8500) * 1.05, band(sky.wrapped(), 500)
    room = around(hand * 0.2 + key * 0.22 + string * 0.3 + horn * 0.34 + band(drum, 300) * 0.12 + cymbal * 0.1)
    mix = drum + hand + duck(bass, 0.7) + key + string + horn + cymbal + room
    extra = lively.wrapped()
    extra = band(extra, 110) + around(extra * 0.18)

    def save(name, sound, drive, kbps):
        sound = np.tanh(sound / np.sqrt((sound**2).mean()) * drive)
        sound *= 0.84 / np.abs(sound).max()
        sound = np.concatenate([sound, sound[: RATE // 2]])
        soundfile.write(f"{out}/{name}.wav", sound, RATE)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{out}/{name}.wav", "-c:a", "libmp3lame", "-b:a", f"{kbps}k", f"{out}/{name}.mp3"], check=True)

    save("song", mix, 0.24, 96)
    save("song-lively", extra, 0.16, 64)
    for name, part in dict(drum=drum, hand=hand, bass=bass, key=key, string=string, horn=horn, room=room).items():
        heard = band(part, 120) + band(part, 1800) * 0.58
        levels = [20 * np.log10(np.sqrt((eight**2).mean()) + 1e-9) for eight in np.array_split(heard, 4)]
        print(f"{name:7}", " ".join(f"{level:6.1f}" for level in levels))
    print("loops at", drums.long / RATE, lively.long / RATE)


if __name__ == "__main__":
    main(*sys.argv[1:])
