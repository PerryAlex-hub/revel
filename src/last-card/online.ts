import type { Table } from "../online/table.ts";
import { type Choice, decide } from "./bot.ts";
import { draw, newGame, play, type State, type Turn, unknown } from "./rules.ts";

export type Options = { deal: 4 | 6 };
export type Action = Choice;

export const table: Table<State, Options, Action, Turn> = {
  seats: [2, 4],
  options: ({ deal }) => ({ deal: deal === 4 ? 4 : 6 }),
  begin: (names, { deal }, first, random) => newGame(names.map((name) => ({ name, bot: false })), deal, random, first),
  act(state, who, action, random) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    if (action.kind !== "play" && action.kind !== "draw") throw new Error("That isn't a move");
    const { state: next, turn } = action.kind === "play" ? play(state, action.card, action.asked, random) : draw(state, random);
    return { state: next, event: turn };
  },
  auto: decide,
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state, who) => ({ ...state, deck: state.deck.map(() => unknown), hands: state.hands.map((hand, i) => (i === who || state.phase === "over" ? hand : hand.map(() => unknown))) }),
};
