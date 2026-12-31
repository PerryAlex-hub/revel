import type { Table } from "../online/table.ts";
import { newGame, roll, type State, type Turn } from "./rules.ts";

export type Options = { exact: boolean };
export type Action = { kind: "roll" };

export const table: Table<State, Options, Action, Turn> = {
  seats: [2, 4],
  options: ({ exact }) => ({ exact: exact !== false }),
  begin: (names, { exact }, first) => newGame(names.map((name) => ({ name, bot: false })), exact, first),
  act(state, who, _, random) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    const { state: next, turn } = roll(state, Math.floor(random() * 6) + 1);
    return { state: next, event: turn };
  },
  auto: () => ({ kind: "roll" }),
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state) => state,
};
