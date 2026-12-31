import { type Bid, canBid, lowest, matches, type State, total } from "./rules.ts";

export type Choice = { kind: "call" } | { kind: "bid"; count: number; face: number };

export function chance(need: number, unknown: number, each: number): number {
  if (need <= 0) return 1;
  let sum = 0;
  let ways = 1;
  for (let k = 0; k <= unknown; k++) {
    if (k >= need) sum += ways * each ** k * (1 - each) ** (unknown - k);
    ways = (ways * (unknown - k)) / (k + 1);
  }
  return sum;
}

export function decide(state: State, who: number, random: () => number): Choice {
  const { bid, wild, dice } = state;
  const hand = dice[who];
  const unknown = total(state) - hand.length;
  const each = wild ? 1 / 3 : 1 / 6;
  const likely = ({ count, face }: Omit<Bid, "by">) => chance(count - matches(hand, face, wild), unknown, each);
  const options: { count: number; face: number; worth: number }[] = [];
  const from = bid?.count ?? Math.max(1, Math.floor(total(state) * each * 0.7));
  for (let count = from; count <= from + 1; count++) {
    for (let face = lowest(state); face <= 6; face++) {
      if (canBid(state, count, face)) options.push({ count, face, worth: likely({ count, face }) + random() * 0.22 + count * 0.01 });
    }
  }
  const best = options.reduce<(typeof options)[number] | undefined>((top, option) => (!top || option.worth > top.worth ? option : top), undefined);
  if (bid) {
    const truth = likely(bid);
    if (!best || truth < 0.12 || (truth < 0.5 && 1 - truth > best.worth + 0.08)) return { kind: "call" };
  }
  return { kind: "bid", count: best!.count, face: best!.face };
}
