import { type Body, step as advance, type World } from "./physics.ts";

export type Throw = { place: number; slope: number; curve: number; power: number };
export type Run = { down: number[]; steps: Float32Array[]; knocks: { step: number; strength: number }[]; meets: number; gutter?: number };

export const half = 2.1;
export const pit = -1;
export const ballSize = 0.43;
export const gutter = { at: half + 0.5, deep: -0.42 };
export const head = -34;
export const end = head - 4.3;
export const perSecond = 60;
export const spots = [0, 1, 2, 3].flatMap((row) => Array.from({ length: row + 1 }, (_, i): [number, number] => [(i - row / 2) * 1.22, head - row * 1.056]));
export const middle = 0.57;
const parts: [number, number][] = [[0.2, 0.25], [0.215, 0.36], [0.242, 0.48], [0.205, 0.68], [0.12, 0.96], [0.125, 1.16], [0.13, 1.39]];
const [begins, substeps] = [head + 2.2, 3];

const clamp = (value: unknown, least: number, most: number) => Math.round(Math.min(most, Math.max(least, Number.isFinite(value) ? (value as number) : 0)) * 1000) / 1000;
export const fair = (given: Partial<Throw>): Throw => ({ place: clamp(given.place, -1.6, 1.6), slope: clamp(given.slope, -0.11, 0.11), curve: clamp(given.curve, -1, 1), power: clamp(given.power, 0, 1) });

export const speedOf = ({ power }: Throw) => 24 + power * 12;

export function spotAt({ place, slope, curve }: Throw, far: number) {
  const bend = curve * 0.0019;
  return { x: place + slope * far + bend * far * far, drift: slope + 2 * bend * far };
}

function rollTo(thrown: Throw) {
  const speed = speedOf(thrown);
  const step = speed / perSecond;
  const ball: [number, number, number][] = [];
  let gutterAt: number | undefined;
  for (let far = 0; far < -begins; far += step) {
    const { x } = spotAt(thrown, far);
    if (Math.abs(x) > half) {
      gutterAt = ball.length;
      const side = Math.sign(x);
      for (let drop = 0; far < -end + 4; far += step, drop++) ball.push([side * Math.min(gutter.at, half + drop * 0.12), Math.max(gutter.deep, -drop * 0.1) + ballSize, -far]);
      break;
    }
    ball.push([x, ballSize, -far]);
  }
  return { ball, speed, gutterAt };
}

export const simulated = { last: undefined as { key: string; run: Run } | undefined };

export function simulate(thrown: Throw, standing: number[]): Run {
  const key = JSON.stringify([thrown, standing]);
  if (simulated.last?.key === key) return simulated.last.run;
  const run = work(thrown, standing);
  simulated.last = { key, run };
  return run;
}

function work(thrown: Throw, standing: number[]): Run {
  const { ball: way, speed, gutterAt } = rollTo(thrown);
  const size = (standing.length + 1) * 7;
  const still = (place: number[]) => {
    const step = new Float32Array(size);
    step.set([...place, 0, 0, 0, 1]);
    standing.forEach((pin, i) => step.set([spots[pin][0], middle, spots[pin][1], 0, 0, 0, 1], (i + 1) * 7));
    return step;
  };
  const steps = way.map(still);
  if (gutterAt !== undefined) return { down: [], steps, knocks: [], meets: steps.length, gutter: gutterAt };

  const knocks: Run["knocks"] = [];
  const last = -way.at(-1)![2] + speed / perSecond;
  const { x, drift } = spotAt(thrown, last);
  const ball: Body = { at: [x, ballSize, -last], turn: [0, 0, 0, 1], speed: [drift * speed, 0, -speed], spin: [-speed / ballSize, 0, (-drift * speed) / ballSize], up: [0, 1, 0], light: 1 / 4.8, across: 2.8, along: 2.8, parts: [[ballSize, 0]], foot: 0, grip: 0.06, asleep: false, still: 0 };
  const held = standing.map((pin): Body => ({ at: [spots[pin][0], middle, spots[pin][1]], turn: [0, 0, 0, 1], speed: [0, 0, 0], spin: [0, 0, 0], up: [0, 1, 0], light: 1, across: 1 / 0.155, along: 1 / 0.022, parts: parts.map(([radius, high]) => [radius, high - middle]), foot: 0.012 - middle, grip: 0.3, asleep: true, still: 0 }));
  const world: World = { bodies: [ball, ...held], half, end, back: end - 3.2, pit, wall: half + 1, hit: (strength) => knocks.push({ step: steps.length, strength: Math.min(1, strength / 22) }) };
  const meets = steps.length;
  for (let count = 0; count < perSecond * 4; count++) {
    for (let i = 0; i < substeps; i++) advance(world, 1 / (perSecond * substeps));
    const now = new Float32Array(size);
    world.bodies.forEach(({ at, turn }, i) => now.set([...at, ...turn], i * 7));
    steps.push(now);
    if (count > 50 && held.every(({ asleep, at }) => asleep || at[1] < -0.3)) break;
  }
  const down = standing.filter((_, i) => held[i].at[1] < middle - 0.12 || held[i].up[1] < 0.9);
  return { down, steps, knocks, meets };
}
