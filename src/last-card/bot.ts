import { canPlay, isMask, numberOf, shapeOf, shapes, type State } from "./rules.ts";

export type Choice = { kind: "draw" } | { kind: "play"; card: number; asked?: number };

export function decide(state: State, who: number, random: () => number): Choice {
  const { hands, players } = state;
  const hand = hands[who];
  const held = shapes.map((_, shape) => hand.filter((card) => shapeOf(card) === shape).length);
  const rivals = hands.filter((_, i) => i !== who).map(({ length }) => length);
  const danger = Math.min(...rivals) <= 2;
  const worth = (card: number) => {
    if (hand.length === 1) return 100;
    if (isMask(card)) return danger ? 1.5 : -4;
    const number = numberOf(card)!;
    const extra = { 1: 2, 2: danger ? 6 : 1.5, 5: danger ? 4 : 1.5, 7: 2.5 + players.length * 0.4 }[number] ?? 1;
    return extra + held[shapeOf(card)!] * 0.8 + random();
  };
  const options = hand.filter((card) => canPlay(state, card));
  if (options.length === 0) return { kind: "draw" };
  const card = options.reduce((best, other) => (worth(other) > worth(best) ? other : best));
  return isMask(card) ? { kind: "play", card, asked: held.indexOf(Math.max(...held)) } : { kind: "play", card };
}
