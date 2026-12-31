import type { Base, Seated } from "../play/seated.ts";

export type Search = { house: number; far: number; ago?: number };
export type State = Base & { thief: number; path: number[]; searches: Search[]; nights: number[]; most: number; phase: "move" | "search" | "over" };
export type Move = { kind: "move"; by: number; first: boolean };
export type Looked = Search & { kind: "search"; by: number; found: boolean; end?: { path: number[]; nights: number } };

export const side = 4;
export const houses = side * side;
export const unknown = -1;
export const undone = -1;
export const distance = (a: number, b: number) => Math.abs((a % side) - (b % side)) + Math.abs(Math.floor(a / side) - Math.floor(b / side));
export const isStep = (a: number, b: number) => distance(a, b) <= 1;
const isHouse = (house: number) => Number.isInteger(house) && house >= 0 && house < houses;

export const newGame = (players: Seated[], most: number, thief = 0): State => ({ players, thief, path: [], searches: [], nights: [undone, undone], most, turn: thief, phase: "move" });
export const steps = (path: number[]) => Array.from({ length: houses }, (_, house) => house).filter((house) => path.length === 0 || isStep(path.at(-1)!, house));
export const clue = (path: number[], house: number): Search => {
  const last = path.lastIndexOf(house);
  return { house, far: distance(path.at(-1)!, house), ago: last === -1 ? undefined : path.length - 1 - last };
};

export function move(state: State, house: number): State {
  if (state.phase !== "move" || !isHouse(house) || !steps(state.path).includes(house)) throw new Error("The thief can't get there");
  return { ...state, path: [...state.path, house], turn: 1 - state.thief, phase: "search" };
}

export function search(state: State, house: number): { state: State; looked: Looked } {
  if (state.phase !== "search" || !isHouse(house)) throw new Error("There is no such house");
  const { path, thief, most, turn } = state;
  const found = path.at(-1) === house;
  const seen = clue(path, house);
  const searches = [...state.searches, seen];
  const looked: Looked = { kind: "search", by: turn, found, ...seen };
  if (!found && searches.length < most) return { looked, state: { ...state, searches, turn: thief, phase: "move" } };
  const lasted = found ? searches.length - 1 : most;
  const nights = state.nights.map((old, i) => (i === thief ? lasted : old));
  looked.end = { path, nights: lasted };
  if (!nights.includes(undone)) return { looked, state: { ...state, searches, nights, phase: "over" } };
  return { looked, state: { ...state, nights, thief: turn, path: [], searches: [], turn, phase: "move" } };
}

export const winner = ({ nights: [a, b] }: State) => (a === b ? undefined : a > b ? 0 : 1);
