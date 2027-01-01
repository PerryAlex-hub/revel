import type { GameName } from "../games.ts";
import type { Song } from "./composer.ts";
import { isRecorded, type Recorded, recordingOf } from "./recorded.ts";

type Channel = "music" | "effects";
let context: AudioContext | undefined;
type Part = { clip: AudioBuffer; from: number; long: number };
type Playing = { name: GameName; lively: GainNode; stop: () => void };
let song: Playing | undefined;
let wanted: GameName | undefined;
let asked: GameName | undefined;
let lifted = false;
let away = true;
const volume: Record<Channel, GainNode | undefined> = { music: undefined, effects: undefined };
const level: Record<Channel, number> = { music: 0.32, effects: 0.8 };
const on: Record<Channel, boolean> = { music: read("music"), effects: read("effects") };

function read(channel: Channel): boolean {
  try {
    return localStorage.getItem(`sound-${channel}`) !== "off";
  } catch {
    return true;
  }
}

export const isOn = (channel: Channel) => on[channel];

export function setOn(channel: Channel, value: boolean) {
  on[channel] = value;
  try {
    localStorage.setItem(`sound-${channel}`, value ? "on" : "off");
  } catch {}
  wake();
  volume[channel]?.gain.setTargetAtTime(value ? level[channel] : 0, context!.currentTime, 0.08);
}

export function wake() {
  away = false;
  if (!context) {
    context = new AudioContext();
    const guard = context.createDynamicsCompressor();
    guard.connect(context.destination);
    for (const channel of ["music", "effects"] as const) {
      const gain = context.createGain();
      gain.gain.value = on[channel] ? level[channel] : 0;
      gain.connect(guard);
      volume[channel] = gain;
    }
    document.addEventListener("visibilitychange", () => void (document.hidden || away ? context!.suspend() : context!.resume()));
  }
  if (context.state === "suspended" && !document.hidden) void context.resume();
  if (on.music && wanted && asked !== wanted) loadMusic(wanted);
}

export function tune(name: GameName) {
  wanted = name;
  if (context && song && song.name !== name) {
    song.stop();
    song = undefined;
  }
}

export function quiet() {
  away = true;
  void context?.suspend();
}

function loadMusic(name: GameName) {
  asked = name;
  if (isRecorded(name)) return void fetchMusic(name);
  const ready = (data: Song) => wanted === name && begin(name, held(data.base, data.rate), held(data.lively, data.rate));
  const here = () => void import("./composer.ts").then(({ compose }) => ready(compose(name)));
  try {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onerror = here;
    worker.onmessage = ({ data }: MessageEvent<Song>) => {
      worker.terminate();
      ready(data);
    };
    worker.postMessage(name);
  } catch {
    here();
  }
}

async function fetchMusic(name: Recorded) {
  const { base, lively, bars, livelyBars, tempo, loud } = recordingOf(name);
  const clips = await loadClips({ base, lively });
  if (!clips.base || !clips.lively) {
    if (asked === name) asked = undefined;
    return;
  }
  const part = (clip: AudioBuffer, bars: number): Part => ({ clip, from: 0.1, long: (bars * 240) / tempo });
  if (wanted === name) begin(name, part(clips.base, bars), part(clips.lively, livelyBars), loud);
}

function held(track: Song["base"], rate: number): Part {
  const clip = context!.createBuffer(2, track[0].length, rate);
  track.forEach((side, i) => clip.copyToChannel(side as Float32Array<ArrayBuffer>, i));
  return { clip, from: 0, long: clip.duration };
}

function begin(name: GameName, base: Part, extra: Part, strength = 1) {
  song?.stop();
  const start = context!.currentTime + 0.1;
  const all = context!.createGain();
  all.gain.value = strength;
  all.connect(volume.music!);
  const sources: AudioBufferSourceNode[] = [];
  const play = ({ clip, from, long }: Part, loud: number) => {
    const source = context!.createBufferSource();
    source.buffer = clip;
    Object.assign(source, { loop: true, loopStart: from, loopEnd: from + long });
    const gain = context!.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(loud, start, 0.8);
    source.connect(gain).connect(all);
    source.start(start);
    sources.push(source);
    return gain;
  };
  play(base, 1);
  const lively = play(extra, lifted ? 0.7 : 0);
  const stop = () => {
    for (const source of sources) source.stop();
    all.disconnect();
    if (asked === name) asked = undefined;
  };
  song = { name, lively, stop };
}

export function liven(value: boolean) {
  lifted = value;
  song?.lively.gain.setTargetAtTime(value ? 0.7 : 0, context!.currentTime, 0.6);
}

function tone(from: number, { to = from, wait = 0, long = 0.25, loud = 0.3, type = "sine" as OscillatorType } = {}) {
  if (!context || !on.effects) return;
  const start = context.currentTime + wait;
  const wave = context.createOscillator();
  wave.type = type;
  wave.frequency.setValueAtTime(from, start);
  wave.frequency.exponentialRampToValueAtTime(to, start + long);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(loud, start + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
  wave.connect(gain).connect(volume.effects!);
  wave.start(start);
  wave.stop(start + long + 0.02);
}

export type Clip = AudioBuffer;

export async function loadClips<Name extends string>(files: Record<Name, URL>): Promise<Partial<Record<Name, Clip>>> {
  const reader = new OfflineAudioContext(2, 1, 44100);
  const loaded = await Promise.all(Object.entries<URL>(files).map(async ([name, { href }]) => {
    try {
      return [[name, await reader.decodeAudioData(await (await fetch(href)).arrayBuffer())]];
    } catch {
      return [];
    }
  }));
  return Object.fromEntries(loaded.flat());
}

export function play(clip: Clip | undefined, { loud = 1, pitch = 1, wait = 0, pan = 0 } = {}) {
  if (!context || !on.effects || !clip) return;
  const source = context.createBufferSource();
  source.buffer = clip;
  source.playbackRate.value = pitch * (0.97 + Math.random() * 0.06);
  const gain = context.createGain();
  gain.gain.value = loud;
  const side = context.createStereoPanner();
  side.pan.value = pan;
  source.connect(gain).connect(side).connect(volume.effects!);
  source.start(context.currentTime + wait);
}

export function surround(clip: Clip | undefined, [from, to]: [number, number], loud: number) {
  if (!context || !clip) return;
  const source = context.createBufferSource();
  source.buffer = clip;
  Object.assign(source, { loop: true, loopStart: from, loopEnd: to });
  const gain = context.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(loud, context.currentTime, 0.8);
  source.connect(gain).connect(volume.effects!);
  source.start(0, from);
  return {
    swell: (to: number, over = 0.5) => gain.gain.setTargetAtTime(to, context!.currentTime, over),
    stop: () => {
      gain.gain.setTargetAtTime(0, context!.currentTime, 0.15);
      source.stop(context!.currentTime + 0.8);
    },
  };
}

export function blow(long: number, wait = 0) {
  if (!context || !on.effects) return;
  const start = context.currentTime + wait;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.11, start + 0.025);
  gain.gain.setValueAtTime(0.11, start + long - 0.05);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + long);
  const pea = context.createOscillator();
  pea.type = "triangle";
  pea.frequency.value = 34;
  const [wobble, flutter] = [context.createGain(), context.createGain()];
  wobble.gain.value = 130;
  flutter.gain.value = 0.35;
  const throb = context.createGain();
  throb.gain.value = 0.65;
  pea.connect(wobble);
  pea.connect(flutter).connect(throb.gain);
  const waves = [[2860, 0.6], [3110, 0.45], [5760, 0.08]].map(([pitch, strong]) => {
    const wave = context!.createOscillator();
    wave.frequency.setValueAtTime(pitch * 0.93, start);
    wave.frequency.exponentialRampToValueAtTime(pitch, start + 0.05);
    wobble.connect(wave.frequency);
    const part = context!.createGain();
    part.gain.value = strong;
    wave.connect(part).connect(throb);
    return wave;
  });
  throb.connect(gain).connect(volume.effects!);
  for (const wave of [pea, ...waves]) {
    wave.start(start);
    wave.stop(start + long + 0.02);
  }
}

export function rumble(long: number) {
  if (!context || !on.effects) return () => {};
  const start = context.currentTime;
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0, low = 0; i < data.length; i++) data[i] = (low = low * 0.96 + (Math.random() * 2 - 1) * 0.04) * 6;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(260, start);
  filter.frequency.linearRampToValueAtTime(620, start + long);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.5, start + 0.12);
  source.connect(filter).connect(gain).connect(volume.effects!);
  source.start();
  const stop = () => {
    gain.gain.setTargetAtTime(0, context!.currentTime, 0.06);
    source.stop(context!.currentTime + 0.4);
  };
  return stop;
}

export function knock(strength: number, bright = 1) {
  if (!context || !on.effects) return;
  const buffer = context.createBuffer(1, Math.round(context.sampleRate * 0.09), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 6;
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = (900 + Math.random() * 500) * bright;
  filter.Q.value = 3;
  const gain = context.createGain();
  gain.gain.value = strength;
  source.connect(filter).connect(gain).connect(volume.effects!);
  source.start();
}

const scale = [392, 440, 493.9, 587.3, 659.3];
const note = (i: number) => scale[i % 5] * 2 ** Math.floor(i / 5);

export const effects = {
  tap: () => tone(620, { to: 760, long: 0.07, loud: 0.12 }),
  hop: (i: number) => {
    tone(note(i), { long: 0.22, loud: 0.26 });
    tone(note(i) * 4, { long: 0.06, loud: 0.06 });
    knock(0.35, 0.5);
  },
  enter: () => [0, 2, 4].forEach((i, at) => tone(note(i), { wait: at * 0.07, long: 0.28, loud: 0.24, type: "triangle" })),
  knockOut: () => {
    knock(1, 0.35);
    tone(170, { to: 45, long: 0.35, loud: 0.7 });
    tone(1150, { to: 190, wait: 0.05, long: 0.6, loud: 0.16, type: "triangle" });
  },
  home: () => [5, 7, 9, 12].forEach((i, at) => tone(note(i), { wait: at * 0.08, long: 0.5, loud: 0.22 })),
  six: () => [4, 5, 7].forEach((i, at) => tone(note(i), { wait: at * 0.06, long: 0.3, loud: 0.2, type: "triangle" })),
  stuck: () => [330, 262].forEach((pitch, at) => tone(pitch, { wait: at * 0.16, long: 0.24, loud: 0.14, type: "triangle" })),
  dead: () => {
    knock(0.9, 0.5);
    tone(523, { long: 0.5, loud: 0.26, type: "triangle" });
    tone(1046, { long: 0.4, loud: 0.1 });
  },
  wounded: () => {
    knock(0.5, 0.9);
    tone(392, { to: 370, long: 0.32, loud: 0.2, type: "triangle" });
  },
  climb: () => [0, 1, 2, 3, 4, 5, 7].forEach((i, at) => tone(note(i), { wait: at * 0.09, long: 0.22, loud: 0.22, type: "triangle" })),
  bite: () => {
    knock(0.8, 2.6);
    tone(740, { to: 110, wait: 0.05, long: 0.95, loud: 0.24, type: "triangle" });
  },
  rattle: () => {
    for (let i = 0; i < 9; i++) setTimeout(() => knock(0.25 + Math.random() * 0.35, 1.1 + Math.random()), i * 62 + Math.random() * 30);
  },
  bid: () => {
    knock(0.5, 0.7);
    tone(494, { long: 0.16, loud: 0.14, type: "triangle" });
  },
  card: () => {
    knock(0.35, 2.4);
    tone(260, { to: 190, long: 0.07, loud: 0.1, type: "triangle" });
  },
  flip: () => {
    knock(0.5, 1.4);
    tone(587, { long: 0.14, loud: 0.14 });
  },
  step: () => knock(0.3, 0.35 + Math.random() * 0.15),
  strike: () => [0, 4, 7, 9, 12].forEach((i, at) => tone(note(i), { wait: at * 0.07, long: at === 4 ? 0.9 : 0.25, loud: 0.26, type: "triangle" })),
  whistle: () => [0, 0.26, 0.52].forEach((wait, i) => blow(i === 2 ? 0.5 : 0.2, wait)),
  turn: () => tone(784, { long: 0.18, loud: 0.1 }),
  win: () => [0, 2, 4, 5, 4, 5, 7, 10].forEach((i, at) => {
    tone(note(i), { wait: at * 0.12, long: at === 7 ? 1.2 : 0.35, loud: 0.26, type: "triangle" });
    tone(note(i) * 1.5, { wait: at * 0.12, long: at === 7 ? 1.2 : 0.3, loud: 0.12 });
  }),
  lose: () => [4, 3, 1, 0].forEach((i, at) => tone(note(i) / 2, { wait: at * 0.17, long: 0.4, loud: 0.2, type: "triangle" })),
};
