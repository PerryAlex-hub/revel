import type { Base, Seated } from "../play/seated.ts";
import { jumps, last } from "./layout.ts";

export type State = Base & { places: number[]; bites: number[]; exact: boolean; streak: number; phase: "roll" | "over" };
export type Turn = { by: number; die: number; path: number[]; jump?: number };

export const newGame = (players: Seated[], exact: boolean, first = 0): State => ({ players, places: players.map(() => 0), bites: players.map(() => 0), exact, streak: 0, turn: first, phase: "roll" });

export function walk(from: number, die: number, exact: boolean): number[] {
  const path: number[] = [];
  let [at, step] = [from, 1];
  for (let i = 0; i < die; i++) {
    if (at === last) {
      if (!exact) break;
      step = -1;
    }
    at += step;
    path.push(at);
  }
  return path;
}

export function roll(state: State, die: number): { state: State; turn: Turn } {
  if (state.phase !== "roll") throw new Error("It isn't time to roll");
  const by = state.turn;
  const path = walk(state.places[by], die, state.exact);
  const stop = path.at(-1)!;
  const jump = jumps.get(stop);
  const end = jump ?? stop;
  const bitten = jump !== undefined && jump < stop;
  const again = die === 6 && state.streak < 2 && end !== last;
  return {
    turn: { by, die, path, jump },
    state: {
      ...state,
      places: state.places.with(by, end),
      bites: bitten ? state.bites.with(by, state.bites[by] + 1) : state.bites,
      streak: again ? state.streak + 1 : 0,
      turn: again || end === last ? by : (by + 1) % state.players.length,
      phase: end === last ? "over" : "roll",
    },
  };
}
