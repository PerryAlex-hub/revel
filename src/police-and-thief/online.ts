import type { Table } from "../online/table.ts";
import { inRounds } from "../play/match.ts";
import { chooseMove, chooseSearch } from "./bot.ts";
import { type Looked, type Move, move, newGame, search, type State, unknown, winner } from "./rules.ts";

export type Options = { most: 6 | 9 };
export type Action = { kind: "go"; house: number };
export type Event = Move | Looked;

const round: Table<State, Options, Action, Event> = {
  seats: [2, 2],
  options: ({ most }) => ({ most: most === 6 ? 6 : 9 }),
  begin: (names, { most }, first) => newGame(names.map((name) => ({ name, bot: false })), most, first),
  act(state, who, { house }) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    if (state.phase === "move") return { state: move(state, house), event: { kind: "move", by: who, first: state.path.length === 0 } };
    const { state: next, looked } = search(state, house);
    return { state: next, event: looked };
  },
  auto: (state, _, random) => ({ kind: "go", house: state.phase === "move" ? chooseMove(state, random) : chooseSearch(state, random) }),
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state, who) => (who === state.thief || state.phase === "over" ? state : { ...state, path: state.path.map(() => unknown) }),
};

export const table = inRounds(round, winner);
