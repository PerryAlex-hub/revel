import type { Table } from "../online/table.ts";
import { chooseGuess } from "./bot.ts";
import { type Guess, guess, keepSecret, matchOver, newGame, randomCode, scored, type State, targets } from "./rules.ts";

export type Options = { length: 3 | 4; target: number };
export type Action = { kind: "secret" | "guess"; code: number[] };
export type Event = { kind: "secret"; by: number } | { kind: "guess"; by: number; guess: Guess };

export const hidden = -1;

export const table: Table<State, Options, Action, Event> = {
  seats: [2, 2],
  options: (given) => ({ length: given.length === 3 ? 3 : 4, target: targets.find((target) => target === given.target) ?? targets[0] }),
  begin(names, { length, target }, first, random, last) {
    const before = last && !matchOver(scored(last)) ? scored(last).wins : undefined;
    return newGame(names.map((name) => ({ name })), length, random, first, target, before);
  },
  act(state, who, { kind, code }) {
    if (!Array.isArray(code)) throw new Error("That number can't be used");
    if (kind === "secret") return { state: keepSecret(state, code, who), event: { kind, by: who } };
    if (who !== state.turn) throw new Error("It isn't your turn");
    const next = guess(state, code);
    return { state: next, event: { kind: "guess", by: who, guess: next.players[who].guesses.at(-1)! } };
  },
  anyOrder: ({ phase }, action) => phase === "secret" && action?.kind === "secret",
  auto: (state, who, random) =>
    state.phase === "secret" ? { kind: "secret", code: randomCode(state.length, random) } : { kind: "guess", code: chooseGuess(state.players[who].guesses, state.length, "normal", random) },
  waiting: ({ phase, turn, players }) => (phase === "over" ? [] : phase === "guess" ? [turn] : players.flatMap(({ secret }, i) => (secret.length === 0 ? [i] : []))),
  hide: (state, who) => (state.phase === "over" ? state : { ...state, players: state.players.map((player, i) => (i === who ? player : { ...player, secret: player.secret.map(() => hidden) })) }),
};
