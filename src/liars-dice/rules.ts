import type { Base, Seated } from "../play/seated.ts";

export type Bid = { by: number; count: number; face: number };
export type State = Base & { dice: number[][]; bid?: Bid; wild: boolean; each: number; phase: "bid" | "over" };
export type Called = { by: number; bid: Bid; dice: number[][]; found: number; loser: number };

export const hidden = 0;
export const total = ({ dice }: Pick<State, "dice">) => dice.reduce((sum, hand) => sum + hand.length, 0);
export const lowest = ({ wild }: Pick<State, "wild">) => (wild ? 2 : 1);
export const matches = (hand: number[], face: number, wild: boolean) => hand.filter((value) => value === face || (wild && value === 1)).length;

const throwAll = (sizes: number[], random: () => number) => sizes.map((size) => Array.from({ length: size }, () => Math.floor(random() * 6) + 1).sort());

export const newGame = (players: Seated[], { each, wild }: { each: number; wild: boolean }, random: () => number, first = 0): State => ({
  players,
  dice: throwAll(players.map(() => each), random),
  wild,
  each,
  turn: first,
  phase: "bid",
});

export function canBid(state: State, count: number, face: number): boolean {
  const { bid } = state;
  if (state.phase !== "bid" || !Number.isInteger(count) || !Number.isInteger(face)) return false;
  if (count < 1 || count > total(state) || face < lowest(state) || face > 6) return false;
  return !bid || count > bid.count || (count === bid.count && face > bid.face);
}

function next({ dice, players }: State, from: number): number {
  for (let i = 1; i <= players.length; i++) if (dice[(from + i) % players.length].length > 0) return (from + i) % players.length;
  return from;
}

export function raise(state: State, count: number, face: number): State {
  if (!canBid(state, count, face)) throw new Error("That bid isn't high enough");
  return { ...state, bid: { by: state.turn, count, face }, turn: next(state, state.turn) };
}

export function call(state: State, random: () => number): { state: State; called: Called } {
  const { bid, dice, turn, wild } = state;
  if (state.phase !== "bid" || !bid) throw new Error("There is no bid to doubt");
  const found = dice.reduce((sum, hand) => sum + matches(hand, bid.face, wild), 0);
  const loser = found >= bid.count ? turn : bid.by;
  const sizes = dice.map((hand, i) => hand.length - (i === loser ? 1 : 0));
  const fresh = { ...state, dice: throwAll(sizes, random), bid: undefined };
  const alive = sizes.flatMap((size, i) => (size > 0 ? [i] : []));
  const called = { by: turn, bid, dice, found, loser };
  if (alive.length === 1) return { called, state: { ...fresh, turn: alive[0], phase: "over" } };
  return { called, state: { ...fresh, turn: sizes[loser] > 0 ? loser : next(fresh, loser) } };
}
