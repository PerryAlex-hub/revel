type Track = [left: Float32Array, right: Float32Array];
export type Song = { rate: number; base: Track; lively: Track };

const beat = 60 / 104;
const step = beat / 4;
const steps = 128;
const tail = 2;

const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12);

export function compose(rate = 32000): Song {
  const length = Math.round(steps * step * rate);
  const whole = length + tail * rate;
  const layer = (): Track => [new Float32Array(whole), new Float32Array(whole)];
  let seed = 91;
  const noise = () => ((seed = (seed * 48271) % 2147483647), (seed / 2147483647) * 2 - 1);

  const put = ([left, right]: Track, at: number, sound: Float32Array, volume: number, pan = 0) => {
    const start = Math.round(at * step * rate);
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

  const base = layer();
  const lively = layer();
  const chords = [[55, 59, 62, 67], [52, 55, 59, 64], [48, 52, 55, 60], [50, 54, 57, 62]];
  const picking = [[0, 0], [3, 2], [4, 1], [6, 3], [8, 2], [10, 1], [11, 3], [14, 2]];
  const kick = drum(130, 48, 34, 9);
  const low = drum(190, 150, 20, 15);
  const high = drum(290, 235, 20, 19);
  const block = bell(1080);

  for (let bar = 0; bar < 8; bar++) {
    const chord = chords[bar % 4];
    const at = bar * 16;
    for (const [when, tone] of picking) {
      put(base, at + when, string(chord[tone] + 12, 0.75, 0.42), when % 8 === 0 ? 0.3 : 0.23, -0.35);
      if (when % 4 !== 0) put(base, at + when + 1, string(chord[(tone + 2) % 4] + 12, 0.5, 0.5), 0.12, 0.45);
    }
    for (const [when, note] of [[0, chord[0] - 12], [6, chord[0] - 12], [8, chord[2] - 12], [14, chord[0]]]) put(base, at + when, bass(note), 0.42);
    for (const when of [0, 8]) put(base, at + when, kick, 0.5);
    for (const when of [0, 3, 6, 10, 12]) put(base, at + when, block, 0.07, 0.3);
    for (let i = 0; i < 16; i++) put(base, at + i, hiss(i % 4 === 2 ? 45 : 90), i % 4 === 2 ? 0.1 : 0.045, 0.15);
    for (const [when, sound, volume] of [[2, high, 0.15], [3, high, 0.2], [7, low, 0.25], [10, high, 0.16], [11, high, 0.2], [15, low, 0.2]] as const) put(base, at + when, sound, volume, -0.2);
    for (const when of [0, 3, 4, 7, 8, 10, 12, 14]) put(lively, at + when, bell(when % 4 === 0 ? 620 : 830), 0.13, 0.5);
    for (const [when, from, to] of [[2, 150, 260], [5, 250, 160], [10, 160, 300], [13, 280, 150]]) put(lively, at + when, drum(from, to, 9, 7), 0.3, -0.45);
    put(lively, at + 4, hiss(28), 0.24);
    put(lively, at + 12, hiss(28), 0.24);
  }
  const tune = [
    [0, 79], [3, 78], [6, 74], [10, 71], [14, 74], [18, 76], [22, 74], [26, 71], [32, 72], [35, 76], [38, 79], [42, 76], [46, 74], [50, 74], [52, 76], [54, 78], [58, 74],
    [64, 83], [67, 81], [70, 79], [74, 78], [78, 79], [82, 76], [86, 79], [90, 76], [96, 76], [99, 74], [102, 72], [106, 71], [110, 72], [114, 74], [118, 78], [122, 81], [126, 78],
  ];
  for (const [when, note] of tune) put(base, when, kalimba(note), 0.2, 0.2);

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
