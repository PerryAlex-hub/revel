import type { Dive, Shot, Spot } from "./flight.ts";
import { kicksOf, type State } from "./rules.ts";

const learning = { easy: 0, normal: 0.4, sharp: 0.9 };
const wobble = { easy: 0.8, normal: 0.45, sharp: 0.22 };
const reading = { easy: 0.05, normal: 0.16, sharp: 0.3 };
const hardest = { easy: 0.35, normal: 0.6, sharp: 0.85 };
const sides = [-1, 0, 1];
const sideOf = ({ x }: Spot) => (Math.abs(x) < 1.1 ? 0 : Math.sign(x));

function pick(weights: number[], random: () => number): number {
  let left = random() * weights.reduce((sum, weight) => sum + weight, 0);
  return sides[Math.max(0, weights.findIndex((weight) => (left -= weight) < 0))];
}

export function chooseDive(state: State, random: () => number): Dive {
  const { shot } = state;
  const near = (spread: number) => (random() + random() - 1) * spread;
  if (shot && random() < reading[state.level] * (1.35 - shot.power * 0.7)) return { x: shot.x + near(0.5), y: shot.y + near(0.5), when: 0.2, from: 0 };
  const seen = kicksOf(state, state.kicker).map(({ shot }) => shot);
  const learnt = learning[state.level];
  const side = pick(sides.map((side) => (side === 0 ? 0.35 : 1) + learnt * seen.filter((shot) => sideOf(shot) === side).length), random);
  const high = seen.filter(({ y }) => y > 1.2).length * learnt;
  const low = seen.length * learnt - high;
  return { x: side * (2.1 + random() * 0.7), y: random() * (2 + high + low) < 1 + high ? 1.5 + random() * 0.4 : 0.4 + random() * 0.3, when: 0, from: 0 };
}

export function chooseShot(state: State, random: () => number): Shot {
  const dives = kicksOf(state, state.kicker).map(({ dive }) => dive);
  const learnt = learning[state.level];
  const side = pick(sides.map((side) => (side === 0 ? 0.3 : 1) / (1 + learnt * dives.filter((dive) => sideOf(dive) === side).length)), random);
  const off = () => (random() + random() - 1) * wobble[state.level];
  const wide = state.level === "easy" ? 1.9 : 2.7;
  return { x: side * wide + off(), y: (random() < 0.4 ? 1.7 : 0.45) + off() * 0.6, curve: (random() - 0.5) * 0.8, power: hardest[state.level] * (0.4 + random() * 0.6) };
}
