import type { Table } from "../online/table.ts";
import { inRounds } from "../play/match.ts";
import { chooseDive, chooseShot } from "./bot.ts";
import type { Dive, Shot } from "./flight.ts";
import { dive, type Kick, newGame, shoot, type State, winner } from "./rules.ts";

export type Options = { most: 3 | 5 };
export type Action = { kind: "shoot"; shot: Shot } | { kind: "dive"; dive: Dive };
export type Event = { kind: "shoot"; by: number; shot: Shot } | ({ kind: "dive" } & Kick);

const round: Table<State, Options, Action, Event> = {
  seats: [2, 2],
  options: ({ most }) => ({ most: most === 3 ? 3 : 5 }),
  begin: (names, { most }, first) => newGame(names.map((name) => ({ name, bot: false })), most, first),
  act(state, who, action, random) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    if (action.kind === "shoot") {
      const { state: next, shot } = shoot(state, action.shot ?? {}, random);
      return { state: next, event: { kind: "shoot", by: who, shot } };
    }
    const { state: next, kick } = dive(state, action.dive ?? {});
    return { state: next, event: { kind: "dive", ...kick } };
  },
  auto: (state, _, random) => (state.phase === "dive" ? { kind: "dive", dive: chooseDive(state, random) } : { kind: "shoot", shot: chooseShot(state, random) }),
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state) => state,
};

export const table = inRounds(round, winner);
