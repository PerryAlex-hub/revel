import { type Drum, type Lead, songs } from "./songs.ts";
import type { GameName } from "../games.ts";
import type { Recorded } from "./recorded.ts";

type Track = [left: Float32Array, right: Float32Array];
export type Song = { rate: number; base: Track; lively: Track };

const steps = 128;
const tail = 2;

const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function compose(name: Exclude<GameName, Recorded>, rate = 32000): Song {
  const score = songs[name];
  const step = 15 / score.tempo;
  const length = Math.round(steps * step * rate);
  const whole = length + tail * rate;
  const layer = (): Track => [new Float32Array(whole), new Float32Array(whole)];
  let seed = 91;
  const noise = () => ((seed = (seed * 48271) % 2147483647), (seed / 2147483647) * 2 - 1);

  const put = ([left, right]: Track, at: number, sound: Float32Array, volume: number, pan = 0) => {
    const start = Math.round((at + (at % 4 === 2 ? score.swing * 2 : at % 2 === 1 ? score.swing : 0)) * step * rate);
    const [l, r] = [volume * Math.cos(((pan + 1) * Math.PI) / 4), volume * Math.sin(((pan + 1) * Math.PI) / 4)];
    for (let i = 0; i < sound.length && start + i < whole; i++) {
      left[start + i] += sound[i] * l;
      right[start + i] += sound[i] * r;
    }
  };
  const make = (seconds: number, wave: (t: number) => number) => Float32Array.from({ length: Math.round(seconds * rate) }, (_, i) => wave(i / rate));

  const string = (note: number, seconds: number, dull = 0.5) => {
    const size = Math.round(rate / pitch(note));
    const ring = Float32Array.from({ length: size }, noise);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < size; i++) ring[i] = (ring[i] + ring[(i + 1) % size]) * 0.5;
    const out = new Float32Array(Math.round(seconds * rate));
    for (let i = 0; i < out.length; i++) {
      const at = i % size;
      out[i] = ring[at] * Math.min(1, (out.length - i) / 600);
      ring[at] = (ring[at] * (1 - dull) + ring[(at + 1) % size] * dull) * 0.996;
    }
    return out;
  };
  const kalimba = (note: number) => {
    const f = pitch(note) * Math.PI * 2;
    return make(0.9, (t) => (Math.sin(f * t) * Math.exp(-5 * t) + Math.sin(f * 5.4 * t) * 0.22 * Math.exp(-26 * t)) * Math.min(1, t * 400));
  };
  const bass = (note: number) => {
    const f = pitch(note) * Math.PI * 2;
    return make(0.42, (t) => (Math.sin(f * t) + Math.sin(f * 2 * t) * 0.35) * Math.exp(-4.5 * t) * Math.min(1, t * 180) * Math.min(1, (0.42 - t) * 40));
  };
  const drum = (from: number, to: number, fall: number, fade: number) => {
    let turn = 0;
    return make(Math.min(0.6, 5 / fade), (t) => {
      turn += ((to + (from - to) * Math.exp(-fall * t)) * Math.PI * 2) / rate;
      return Math.sin(turn) * Math.exp(-fade * t);
    });
  };
  const hiss = (fade: number) => {
    let before = 0;
    return make(0.09, (t) => {
      const now = noise();
      const bright = now - before;
      before = now;
      return bright * Math.exp(-fade * t) * Math.min(1, t * 300);
    });
  };
  const bell = (f: number) => make(0.25, (t) => (Math.sin(f * 6.283 * t) + Math.sin(f * 1.51 * 6.283 * t) * 0.6) * Math.exp(-19 * t));

  const marimba = (note: number) => {
    const f = pitch(note) * Math.PI * 2;
    return make(0.6, (t) => (Math.sin(f * t) * Math.exp(-9 * t) + Math.sin(f * 4 * t) * 0.3 * Math.exp(-30 * t)) * Math.min(1, t * 500));
  };
  const vibes = (note: number) => {
    const f = pitch(note) * Math.PI * 2;
    return make(1.9, (t) => (Math.sin(f * t) + Math.sin(f * 4 * t) * 0.14 * Math.exp(-9 * t)) * Math.exp(-2.1 * t) * (1 - 0.22 * Math.sin(t * 31)) * Math.min(1, t * 260) * Math.min(1, (1.9 - t) * 8));
  };
  const flute = (note: number) => {
    const f = pitch(note) * Math.PI * 2;
    let breath = 0;
    return make(0.3, (t) => {
      breath += (noise() - breath) * 0.25;
      const bend = f * t + Math.sin(t * 34) * 0.12;
      return (Math.sin(bend) + Math.sin(bend * 2) * 0.24 + breath * 0.16) * Math.min(1, t * 55) * Math.min(1, (0.3 - t) * 11);
    });
  };
  const voices: Record<Lead, (note: number) => Float32Array> = { kalimba, marimba, vibes, flute };

  const base = layer();
  const lively = layer();
  const kit: Record<Drum, [hit: (loud: boolean) => Float32Array, strong: number, soft: number, pan: number]> = {
    kick: [() => drum(130, 48, 34, 9), 0.5, 0.3, 0],
    low: [() => drum(190, 150, 20, 15), 0.24, 0.17, -0.2],
    high: [() => drum(290, 235, 20, 19), 0.2, 0.15, -0.2],
    block: [() => bell(1080), 0.07, 0.05, 0.3],
    shaker: [(loud) => hiss(loud ? 45 : 90), 0.1, 0.045, 0.15],
    clap: [(loud) => hiss(loud ? 28 : 42), 0.24, 0.15, 0.1],
    bell: [(loud) => bell(loud ? 620 : 830), 0.13, 0.1, 0.5],
    squeeze: [(loud) => drum(loud ? 150 : 270, loud ? 270 : 150, 9, 7), 0.3, 0.24, -0.45],
  };
  const beat = (track: Track, parts: Partial<Record<Drum, string>>, at: number) => {
    for (const [name, line] of Object.entries(parts)) {
      const [hit, strong, soft, pan] = kit[name as Drum];
      [...line].forEach((mark, i) => mark !== "." && put(track, at + i, hit(mark === "X"), mark === "X" ? strong : soft, pan));
    }
  };

  const { lift, long, dull, loud } = score.pick;
  for (let bar = 0; bar < 8; bar++) {
    const chord = score.chords[bar % score.chords.length];
    const at = bar * 16;
    for (const [when, tone] of score.picking) {
      put(base, at + when, string(chord[tone] + lift, long, dull), when % 8 === 0 ? loud * 1.2 : loud, -0.35);
      if (when % 4 !== 0) put(base, at + when + 1, string(chord[(tone + 2) % 4] + lift, long * 0.66, dull + 0.08), loud * 0.45, 0.45);
    }
    for (const [when, tone, shift] of score.bass) put(base, at + when, bass(chord[tone] + shift), 0.42);
    beat(base, score.drums, at);
    beat(lively, score.lively, at);
  }
  for (const [when, note] of score.tune) put(base, when, voices[score.lead](note), score.loud, 0.2);

  const finish = (track: Track): Track => {
    const looped = track.map((side) => {
      const out = side.slice(0, length);
      for (let i = 0; i < whole - length; i++) out[i] += side[length + i];
      return out;
    }) as Track;
    let peak = 0;
    for (const side of looped) for (const value of side) peak = Math.max(peak, Math.abs(value));
    for (const side of looped) for (let i = 0; i < length; i++) side[i] *= 0.8 / peak;
    return looped;
  };
  return { rate, base: finish(base), lively: finish(lively) };
}
