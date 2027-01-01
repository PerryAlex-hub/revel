import type { Table } from "../online/table.ts";
import { inRounds } from "../play/match.ts";
import { chooseColumn } from "./bot.ts";
import { drop, newGame, type State, winner } from "./rules.ts";

export type Options = Record<string, never>;
export type Action = { kind: "drop"; column: number };
export type Event = { kind: "drop"; by: number; cell: number };

const round: Table<State, Options, Action, Event> = {
  seats: [2, 2],
  options: () => ({}),
  begin: (names, _, first) => newGame(names.map((name) => ({ name, bot: false })), first),
  act(state, who, { column }) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    const { cell, state: next } = drop(state, column);
    return { state: next, event: { kind: "drop", by: who, cell } };
  },
  auto: (state, _, random) => ({ kind: "drop", column: chooseColumn(state, "normal", random) }),
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state) => state,
};

export const table = inRounds(round, winner);
