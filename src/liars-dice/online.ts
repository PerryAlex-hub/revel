import type { Table } from "../online/table.ts";
import { type Choice, decide } from "./bot.ts";
import { type Bid, call, type Called, hidden, newGame, raise, type State } from "./rules.ts";

export type Options = { each: 3 | 5; wild: boolean };
export type Action = Choice;
export type Event = ({ kind: "bid" } & Bid) | ({ kind: "call" } & Called);

export const table: Table<State, Options, Action, Event> = {
  seats: [2, 4],
  options: ({ each, wild }) => ({ each: each === 3 ? 3 : 5, wild: wild !== false }),
  begin: (names, options, first, random) => newGame(names.map((name) => ({ name, bot: false })), options, random, first),
  act(state, who, action, random) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    if (action.kind === "bid") {
      const next = raise(state, action.count, action.face);
      return { state: next, event: { kind: "bid", ...next.bid! } };
    }
    if (action.kind !== "call") throw new Error("That isn't a move");
    const { state: next, called } = call(state, random);
    return { state: next, event: { kind: "call", ...called } };
  },
  auto: (state, who, random) => decide(state, who, random),
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state, who) => (state.phase === "over" ? state : { ...state, dice: state.dice.map((hand, i) => (i === who ? hand : hand.map(() => hidden))) }),
};
