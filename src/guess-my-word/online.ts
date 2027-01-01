import type { Table } from "../online/table.ts";
import { inRounds } from "../play/match.ts";
import { chooseLetter } from "./bot.ts";
import { guess, hideWord, newGame, randomWord, type State } from "./rules.ts";
import { lengths } from "./words.ts";

export type Options = { length: number };
export type Action = { kind: "hide"; word: string } | { kind: "guess"; letter: string };
export type Event = { kind: "hide"; by: number } | { kind: "guess"; by: number; letter: string; at: number[] };

const round: Table<State, Options, Action, Event> = {
  seats: [2, 2],
  options: ({ length }) => ({ length: lengths.includes(length as number) ? (length as number) : 5 }),
  begin: (names, { length }, first, random) => newGame(names.map((name) => ({ name, bot: false })), length, random, first),
  act(state, who, action) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    if (action.kind === "hide") return { state: hideWord(state, String(action.word)), event: { kind: "hide", by: who } };
    if (action.kind !== "guess") throw new Error("That isn't a move");
    const { state: next, at } = guess(state, action.letter);
    return { state: next, event: { kind: "guess", by: who, letter: action.letter, at } };
  },
  auto: (state, who, random) => (state.phase === "hide" ? { kind: "hide", word: randomWord(state.length, random) } : { kind: "guess", letter: chooseLetter(state, who, random) }),
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state, who) => (state.phase === "over" ? state : { ...state, words: state.words.map((word, i) => (i === who ? word : "")) }),
};

export const table = inRounds(round, ({ turn }) => turn);
