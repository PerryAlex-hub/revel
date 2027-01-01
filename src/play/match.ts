import type { Table } from "../online/table.ts";

type Counted = { players: unknown[]; phase: string; wins?: number[]; target?: number };

export const noLimit = 0;
export const targets = [3, 5, noLimit];

export const winsOf = ({ players, wins }: Counted) => wins ?? players.map(() => 0);
export const matchOver = (state: Counted) => state.phase === "over" && Boolean(state.target) && Math.max(...winsOf(state)) >= state.target!;
export const unfinished = (state: Counted) => state.phase !== "over" || (state.target !== undefined && !matchOver(state));

export const startRound = <State extends Counted>(state: State, target?: number, last?: State): State => ({
  ...state,
  target: targets.find((each) => each === target) ?? targets[0],
  wins: last && !matchOver(last) ? winsOf(last) : state.players.map(() => 0),
});

export const countRound = <State extends Counted>(state: State, winner?: number): State =>
  state.phase === "over" ? { ...state, target: state.target ?? noLimit, wins: winsOf(state).map((count, i) => count + Number(i === winner)) } : state;

export const inRounds = <State extends Counted, Options, Action, Event>(table: Table<State, Options, Action, Event>, winner: (state: State) => number | undefined): Table<State, Options & { target: number }, Action, Event> => ({
  ...table,
  options: (given) => ({ ...table.options(given), target: targets.find((target) => target === given.target) ?? targets[0] }),
  begin: (names, options, first, random, last) => startRound(table.begin(names, options, first, random, last), options.target, last),
  act(state, who, action, random) {
    const sent = table.act(state, who, action, random);
    return { ...sent, state: sent.state.phase === "over" ? countRound(sent.state, winner(sent.state)) : sent.state };
  },
});
