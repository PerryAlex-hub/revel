import type { Table } from "../online/table.ts";
import { chooseMove } from "./bot.ts";
import { legalMoves, type Move, newGame, play, roll, type State } from "./rules.ts";
import { seat } from "./seats.ts";

export type Options = { dice: 1 | 2; twoHouses: boolean };
export type Action = { kind: "roll" } | { kind: "move"; colour: number; seed: number; die: number };
export type Event = { kind: "roll"; dice: number[] } | { kind: "move"; move: Move };

export const table: Table<State, Options, Action, Event> = {
  seats: [2, 4],
  options: (given) => ({ dice: given.dice === 1 ? 1 : 2, twoHouses: given.twoHouses === true }),
  begin: (names, options, first) => newGame(seat(names.map((name) => ({ name, bot: false })), options.twoHouses), { dice: options.dice }, first),
  act(state, who, action, random) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    if (action.kind === "roll") {
      const dice = Array.from({ length: state.rules.dice }, () => Math.floor(random() * 6) + 1);
      return { state: roll(state, dice), event: { kind: "roll", dice } };
    }
    const move = legalMoves(state).find(({ colour, seed, die }) => colour === action.colour && seed === action.seed && die === action.die);
    if (!move) throw new Error("That move isn't allowed");
    return { state: play(state, move), event: { kind: "move", move } };
  },
  auto(state) {
    if (state.phase === "roll") return { kind: "roll" };
    const { colour, seed, die } = chooseMove(state);
    return { kind: "move", colour, seed, die };
  },
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state) => state,
};
