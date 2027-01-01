import { head, fair, spotAt, spots, type Throw } from "./lane.ts";
import { pins, type State } from "./rules.ts";

const wobble = { easy: 0.85, normal: 0.42, sharp: 0.2 };

export function towards(target: number, slope: number, curve: number, power: number): Throw {
  const { x } = spotAt({ place: 0, slope, curve, power }, -head);
  const place = Math.max(-1.6, Math.min(1.6, target - x));
  return fair({ place, slope: slope + (target - x - place) / -head, curve, power });
}

export function chooseThrow({ standing, level }: Pick<State, "standing" | "level">, random: () => number): Throw {
  const miss = (random() + random() + random() - 1.5) * 1.6 * wobble[level];
  const side = random() < 0.5 ? -1 : 1;
  const front = Math.max(...standing.map((pin) => spots[pin][1]));
  const near = standing.filter((pin) => spots[pin][1] > front - 2.2);
  const centre = near.reduce((sum, pin) => sum + spots[pin][0], 0) / near.length;
  const split = near.every((pin) => Math.abs(spots[pin][0] - centre) > 0.7);
  const target = standing.length === pins ? side * 0.34 : split ? spots[near[0]][0] : centre;
  const curve = level === "easy" ? 0 : -side * random() * 0.8;
  return towards(target + miss, side * 0.02 * random(), curve, 0.3 + random() * 0.6);
}
