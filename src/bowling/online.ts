import type { Table } from "../online/table.ts";
import { chooseThrow } from "./bot.ts";
import { fair, simulate, type Throw } from "./lane.ts";
import { bowl, newGame, type State } from "./rules.ts";

export type Options = { most: 5 | 10 };
export type Action = { kind: "bowl"; thrown: Throw };
export type Event = { kind: "bowl"; by: number; thrown: Throw; down: number[] };

export const table: Table<State, Options, Action, Event> = {
  seats: [2, 4],
  options: ({ most }) => ({ most: most === 10 ? 10 : 5 }),
  begin: (names, { most }, first) => newGame(names.map((name) => ({ name, bot: false })), most, first),
  act(state, who, { thrown }) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    const clean = fair(thrown ?? {});
    const { down } = simulate(clean, state.standing);
    return { state: bowl(state, down), event: { kind: "bowl", by: who, thrown: clean, down } };
  },
  auto: (state, _, random) => ({ kind: "bowl", thrown: chooseThrow(state, random) }),
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state) => state,
};
