import type { Base, Seated } from "../play/seated.ts";

export const shapes = ["sun", "moon", "drop", "leaf", "kite"] as const;
export type Card = number;
export type State = Base & { hands: Card[][]; deck: Card[]; pile: Card[]; asked?: number; owed: number; deal: number; phase: "play" | "over" };
export type Drew = { who: number; count: number };
export type Turn = { kind: "play"; by: number; card: Card; asked?: number; drew: Drew[] } | { kind: "draw"; by: number; drew: Drew[] };

export const unknown = -1;
export const each = 10;
export const masks = 4;
export const size = shapes.length * each + masks;
export const isMask = (card: Card) => card >= shapes.length * each;
export const shapeOf = (card: Card) => (isMask(card) ? undefined : Math.floor(card / each));
export const numberOf = (card: Card) => (isMask(card) ? undefined : (card % each) + 1);
export const names: Record<number, string> = { 1: "Hold on", 2: "Pick two", 5: "Skip", 7: "General market" };

export function shuffle(cards: Card[], random: () => number): Card[] {
  const mixed = [...cards];
  for (let i = mixed.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [mixed[i], mixed[k]] = [mixed[k], mixed[i]];
  }
  return mixed;
}

export function newGame(players: Seated[], deal: number, random: () => number, first = 0): State {
  const deck = shuffle(Array.from({ length: size }, (_, i) => i), random);
  const hands = players.map(() => deck.splice(-deal));
  const plain = deck.findIndex((card) => !isMask(card) && !names[numberOf(card)!]);
  const pile = deck.splice(plain, 1);
  return { players, hands, deck, pile, owed: 0, deal, turn: first, phase: "play" };
}

export function canPlay({ pile, asked, owed }: Pick<State, "pile" | "asked" | "owed">, card: Card): boolean {
  if (owed > 0) return numberOf(card) === 2;
  if (isMask(card)) return true;
  if (asked !== undefined) return shapeOf(card) === asked;
  const top = pile.at(-1)!;
  return shapeOf(card) === shapeOf(top) || numberOf(card) === numberOf(top);
}

function pick(state: State, who: number, count: number, random: () => number): { state: State; count: number } {
  let { deck, pile } = state;
  const taken: Card[] = [];
  while (taken.length < count) {
    if (deck.length === 0) {
      if (pile.length < 2) break;
      deck = shuffle(pile.slice(0, -1), random);
      pile = pile.slice(-1);
    }
    taken.push(deck[deck.length - 1]);
    deck = deck.slice(0, -1);
  }
  return { count: taken.length, state: { ...state, deck, pile, hands: state.hands.map((hand, i) => (i === who ? [...hand, ...taken] : hand)) } };
}

const after = ({ turn, players }: State, steps = 1) => (turn + steps) % players.length;

export function play(state: State, card: Card, asked: number | undefined, random: () => number): { state: State; turn: Turn } {
  const { turn: by, hands, players } = state;
  if (state.phase !== "play" || !hands[by].includes(card) || !canPlay(state, card)) throw new Error("That card can't be played");
  if (isMask(card) && !shapes[asked ?? -1]) throw new Error("Ask for a shape");
  const wanted = isMask(card) ? asked : undefined;
  const drew: Drew[] = [];
  let next: State = { ...state, hands: hands.map((hand, i) => (i === by ? hand.filter((other) => other !== card) : hand)), pile: [...state.pile, card], asked: wanted };
  const turn: Turn = { kind: "play", by, card, asked: wanted, drew };
  if (next.hands[by].length === 0) return { turn, state: { ...next, phase: "over" } };
  const number = numberOf(card);
  if (number === 2) next = { ...next, owed: state.owed + 2, turn: after(state) };
  else if (number === 5) next = { ...next, turn: after(state, 2) };
  else if (number === 7) {
    for (let i = 1; i < players.length; i++) {
      const who = (by + i) % players.length;
      const picked = pick(next, who, 1, random);
      next = picked.state;
      drew.push({ who, count: picked.count });
    }
  } else if (number !== 1) next = { ...next, turn: after(state) };
  return { turn, state: next };
}

export function draw(state: State, random: () => number): { state: State; turn: Turn } {
  if (state.phase !== "play") throw new Error("The game is over");
  const { turn: by } = state;
  const { state: next, count } = pick(state, by, state.owed || 1, random);
  return { turn: { kind: "draw", by, drew: [{ who: by, count }] }, state: { ...next, owed: 0, turn: after(state) } };
}
