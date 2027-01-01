import subprocess
import sys

import numpy as np
import soundfile
from scipy.signal import butter, resample_poly, sosfiltfilt

RATE = 44100


def main(raw, out):
    def clip(name, start=0.0, long=None, pitch=1.0):
        sound, rate = soundfile.read(f"{raw}/{name}.wav", always_2d=True)
        sound = resample_poly(sound, round(RATE / pitch), rate, axis=0) if rate != RATE or pitch != 1 else sound
        a = round(start / pitch * RATE)
        sound = sound[a : a + round(long * RATE) if long else None]
        return np.repeat(sound, 2, axis=1) if sound.shape[1] == 1 else sound[:, :2]

    def band(sound, low=None, high=None):
        if low:
            sound = sosfiltfilt(butter(2, low, "high", fs=RATE, output="sos"), sound, axis=0)
        if high:
            sound = sosfiltfilt(butter(2, high, "low", fs=RATE, output="sos"), sound, axis=0)
        return sound

    def level(sound, peak):
        return sound / np.abs(sound).max() * peak

    def fade(sound, start, end):
        sound = sound.copy()
        a, b = round(start * RATE), round(end * RATE)
        sound[:a] *= np.linspace(0, 1, a)[:, None]
        sound[-b:] *= (np.linspace(1, 0, b) ** 2)[:, None]
        return sound

    def mix(*layers):
        out = np.zeros((max(round(at * RATE) + len(sound) for at, sound in layers), 2))
        for at, sound in layers:
            a = round(at * RATE)
            out[a : a + len(sound)] += sound
        return out

    def loop(sound, cross):
        n = round(cross * RATE)
        body, tail = sound[:-n].copy(), sound[-n:]
        t = np.linspace(0, np.pi / 2, n)[:, None]
        body[:n] = body[:n] * np.sin(t) + tail * np.cos(t)
        return np.concatenate([body, body[: RATE // 2]])

    def save(name, sound, peak, rate=44100, quality=3):
        sound = level(sound, peak)
        soundfile.write(f"{out}/{name}.wav", sound, RATE)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"{out}/{name}.wav", "-ar", str(rate), "-c:a", "libmp3lame", "-b:a", f"{quality}k", f"{out}/{name}.mp3"], check=True)

    thump = lambda peak, pitch=1.0: level(fade(band(clip("405705", 0.02, 0.3, pitch), 38), 0.001, 0.15), peak)
    hit = lambda at, long, peak, pitch=1.0: level(fade(band(clip("88499", at - 0.006, long, pitch), 60), 0.001, long * 0.6), peak)

    save("kick", mix((0, hit(14.035, 0.3, 0.9, 0.86)), (0.001, thump(0.75, 1.15)), (0, band(level(fade(clip("386007", 0.652, 0.12), 0.001, 0.1), 0.35), 500))), 0.95, quality=96)
    save("catch", mix((0, hit(18.552, 0.28, 0.9, 0.9)), (0.002, level(fade(band(clip("395357", 0.14, 0.22), 180, 5000), 0.002, 0.15), 0.38)), (0.004, thump(0.4, 1.4))), 0.85, quality=96)
    save("parry", mix((0, hit(14.035, 0.26, 0.8, 1.02)), (0.003, level(fade(band(clip("395357", 0.15, 0.16), 300, 6000), 0.002, 0.12), 0.42))), 0.85, quality=96)
    save("post", mix((0, hit(17.396, 0.2, 0.55, 1.1)), (0, level(fade(clip("369088", 0.045, 1.7, 0.8), 0.001, 0.9), 0.8)), (0, level(fade(clip("369081", 0.035, 1.3, 1.25), 0.001, 0.9), 0.35))), 0.9, quality=96)
    shake = lambda at, long: level(fade(band(clip("189224", at, long), 700, 9000), 0.012, long * 0.75), 0.7)
    flap = level(fade(band(clip("280205", 2.49, 0.5), 90, 3000), 0.004, 0.35), 0.5)
    save("net", mix((0, flap), (0.005, shake(2.48, 0.5)), (0.06, shake(8.2, 0.75) * 0.7), (0, thump(0.25, 1.6))), 0.8, quality=96)
    save("bounce", mix((0, hit(11.927, 0.2, 0.8, 0.95)), (0, thump(0.25, 1.5))), 0.7, quality=64)
    save("land", mix((0, level(fade(band(clip("133282", 0.235, 0.45), 45, 3500), 0.002, 0.3), 0.8)), (0.01, level(fade(band(clip("422751", 0.05, 0.3), 200, 7000), 0.004, 0.2), 0.3))), 0.8, quality=64)
    brush = lambda at: level(fade(band(clip("422751", at, 0.16), 250, 2600), 0.018, 0.13), 0.16)
    save("step", mix((0.004, level(fade(band(clip("405705", 0.02, 0.16, 0.9), 45, 420), 0.004, 0.13), 0.5)), (0, brush(0.06))), 0.5, quality=64)

    crowd = level(clip("369419", 15.0, 11.0), 0.7)
    murmur = level(np.tile(clip("274516", 3.9, 4.2), (3, 1))[: len(crowd)], 0.12)
    save("crowd", loop(band(crowd + murmur, 90, 7000), 1.6), 0.5, 32000, 64)
    roar = fade(clip("113698", 0, 5.1), 0.04, 2.6)
    cheer = fade(clip("397434", 1.2, 6.4), 0.18, 3.4)
    save("goal", band(mix((0, level(roar, 0.75)), (0.05, level(cheer, 0.42)), (0.1, level(fade(clip("369419", 10.6, 4.6), 0.25, 2.2), 0.5))), 90), 0.95, 44100, 96)
    oh = fade(band(clip("25281", 0.18, 1.5, 0.84), 110, 6000), 0.03, 0.7)
    aah = lambda at, long, pitch: fade(band(clip("324890", at, long, pitch), 110, 5500), 0.04, long * 0.55)
    save("miss", mix((0, level(oh, 0.75)), (0.02, level(aah(6.2, 2.9, 0.86), 0.55)), (0.07, level(aah(0.8, 2.8, 0.78), 0.4)), (0, level(fade(clip("369419", 11, 3.2), 0.2, 2.2), 0.28))), 0.85, 44100, 80)


if __name__ == "__main__":
    main(*sys.argv[1:])
