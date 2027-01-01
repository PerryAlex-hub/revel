import type { Base } from "../play/seated.ts";
import { type Ending, fairDive, fairShot, judge, type Shot, type Spot, spreadOf } from "./flight.ts";

export type Level = "easy" | "normal" | "sharp";
export type Kick = { by: number; shot: Shot; dive: Spot; ending: Ending };
export type State = Base & { level: Level; most: number; first: number; kicker: number; kicks: Kick[]; dive?: Spot; phase: "dive" | "shoot" | "over" };

export const newGame = (players: State["players"], most: number, first = 0, level: Level = "normal"): State => ({ players, level, most, first, kicker: first, kicks: [], turn: 1 - first, phase: "dive" });

export const kicksOf = ({ kicks }: State, player: number) => kicks.filter(({ by }) => by === player);
export const goals = (state: State, player: number) => kicksOf(state, player).filter(({ ending }) => ending === "goal").length;
export const sudden = ({ kicks, most, phase }: State) => phase !== "over" && kicks.length >= most * 2;

export function winner(state: State): number | undefined {
  const counts = [0, 1].map((player) => kicksOf(state, player).length);
  const each = Math.max(state.most, ...counts);
  return [0, 1].find((player) => goals(state, player) > goals(state, 1 - player) + each - counts[1 - player]);
}

export function dive(state: State, spot: Partial<Spot>): State {
  if (state.phase !== "dive") throw new Error("The keeper has already chosen");
  return { ...state, dive: fairDive(spot), phase: "shoot", turn: state.kicker };
}

export function shoot(state: State, aimed: Partial<Shot>, random: () => number): { state: State; kick: Kick } {
  if (state.phase !== "shoot" || !state.dive) throw new Error("The keeper isn't ready");
  const clean = fairShot(aimed);
  const off = () => (random() + random() - 1) * spreadOf(clean);
  const shot = fairShot({ ...clean, x: clean.x + off(), y: clean.y + off() });
  const kick = { by: state.kicker, shot, dive: state.dive, ending: judge(shot, state.dive) };
  const next: State = { ...state, kicks: [...state.kicks, kick], kicker: 1 - state.kicker, turn: state.kicker, phase: "dive", dive: undefined };
  return { state: winner(next) === undefined ? next : { ...next, phase: "over", turn: state.first }, kick };
}
