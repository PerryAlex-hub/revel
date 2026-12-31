import type { Player } from "./rules.ts";

const order: Record<number, number[]> = { 2: [3, 1], 3: [3, 0, 1], 4: [3, 0, 1, 2] };

export function seat(people: { name: string; bot: boolean }[], twoHouses: boolean): Player[] {
  if (people.length === 2 && twoHouses) return people.map((one, i) => ({ ...one, colours: i === 0 ? [3, 0] : [1, 2] }));
  return people.map((one, i) => ({ ...one, colours: [order[people.length][i]] }));
}
