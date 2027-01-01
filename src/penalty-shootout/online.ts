import type { Table } from "../online/table.ts";
import { inRounds } from "../play/match.ts";
import { chooseDive, chooseShot } from "./bot.ts";
import type { Shot, Spot } from "./flight.ts";
import { dive, type Kick, newGame, shoot, type State, winner } from "./rules.ts";

export type Options = { most: 3 | 5 };
export type Action = { kind: "dive"; spot: Spot } | { kind: "shoot"; shot: Shot };
export type Event = { kind: "dive"; by: number } | ({ kind: "shoot" } & Kick);

const round: Table<State, Options, Action, Event> = {
  seats: [2, 2],
  options: ({ most }) => ({ most: most === 3 ? 3 : 5 }),
  begin: (names, { most }, first) => newGame(names.map((name) => ({ name, bot: false })), most, first),
  act(state, who, action, random) {
    if (who !== state.turn) throw new Error("It isn't your turn");
    if (action.kind === "dive") return { state: dive(state, action.spot ?? {}), event: { kind: "dive", by: who } };
    const { state: next, kick } = shoot(state, action.shot ?? {}, random);
    return { state: next, event: { kind: "shoot", ...kick } };
  },
  auto: (state, _, random) => (state.phase === "dive" ? { kind: "dive", spot: chooseDive(state, random) } : { kind: "shoot", shot: chooseShot(state, random) }),
  waiting: ({ phase, turn }) => (phase === "over" ? [] : [turn]),
  hide: (state, who) => (who === state.kicker ? { ...state, dive: undefined } : state),
};

export const table = inRounds(round, winner);
