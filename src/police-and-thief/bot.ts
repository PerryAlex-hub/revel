import { clue, houses, type Search, type State, steps } from "./rules.ts";

const crowd = 500;
const pick = <T>(all: T[], random: () => number) => all[Math.floor(random() * all.length)];
const same = (a: Search, b: Search) => a.far === b.far && a.ago === b.ago;

export function chances({ searches, path }: Pick<State, "searches" | "path">, random: () => number): number[] {
  let guesses: number[][] = Array.from({ length: crowd }, () => []);
  for (let night = 0; night < path.length; night++) {
    const next: number[][] = [];
    for (let tries = 0; next.length < crowd && tries < crowd * 12; tries++) {
      const old = pick(guesses, random);
      const walked = [...old, pick(steps(old), random)];
      const seen = searches[night];
      if (!seen || same(clue(walked, seen.house), seen)) next.push(walked);
    }
    if (next.length === 0) return new Array(houses).fill(1 / houses);
    guesses = next;
  }
  const count = new Array<number>(houses).fill(0);
  for (const guess of guesses) if (guess.length > 0) count[guess.at(-1)!] += 1 / guesses.length;
  return count;
}

export function chooseSearch(state: State, random: () => number): number {
  const likely = chances(state, random).map((chance) => chance ** 1.6);
  let ticket = random() * likely.reduce((sum, chance) => sum + chance, 0);
  const house = likely.findIndex((chance) => (ticket -= chance) < 0);
  return house === -1 ? likely.indexOf(Math.max(...likely)) : house;
}

export function chooseMove(state: State, random: () => number): number {
  const options = steps(state.path);
  if (state.path.length === 0) return pick(options, random);
  const likely = chances({ ...state, path: [...state.path, 0] }, random);
  const last = state.searches.at(-1);
  const worth = (house: number) => random() * 0.5 - likely[house] + (steps([house]).length - 4) * 0.012 + (last?.house === house ? 0.03 : 0);
  const scored = options.map((house) => ({ house, value: worth(house) }));
  return scored.reduce((best, option) => (option.value > best.value ? option : best)).house;
}
