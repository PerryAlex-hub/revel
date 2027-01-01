import type { Base } from "../play/seated.ts";
import { type Dive, type Ending, fairDive, fairShot, judge, type Shot, spreadOf } from "./flight.ts";

export type Level = "easy" | "normal" | "sharp";
export type Kick = { by: number; shot: Shot; dive: Dive; ending: Ending };
export type State = Base & { level: Level; most: number; first: number; kicker: number; kicks: Kick[]; shot?: Shot; phase: "shoot" | "dive" | "over" };

export const newGame = (players: State["players"], most: number, first = 0, level: Level = "normal"): State => ({ players, level, most, first, kicker: first, kicks: [], turn: first, phase: "shoot" });

export const kicksOf = ({ kicks }: State, player: number) => kicks.filter(({ by }) => by === player);
export const goals = (state: State, player: number) => kicksOf(state, player).filter(({ ending }) => ending === "goal").length;
export const sudden = ({ kicks, most, phase }: State) => phase !== "over" && kicks.length >= most * 2;

export function winner(state: State): number | undefined {
  const counts = [0, 1].map((player) => kicksOf(state, player).length);
  const each = Math.max(state.most, ...counts);
  return [0, 1].find((player) => goals(state, player) > goals(state, 1 - player) + each - counts[1 - player]);
}

export function shoot(state: State, aimed: Partial<Shot>, random: () => number): { state: State; shot: Shot } {
  if (state.phase !== "shoot") throw new Error("The ball is already on its way");
  const clean = fairShot(aimed);
  const off = () => (random() + random() - 1) * spreadOf(clean);
  const shot = fairShot({ ...clean, x: clean.x + off(), y: clean.y + off() });
  return { state: { ...state, shot, phase: "dive", turn: 1 - state.kicker }, shot };
}

export function dive(state: State, chosen: Partial<Dive>): { state: State; kick: Kick } {
  const { shot, kicker } = state;
  if (state.phase !== "dive" || !shot) throw new Error("Nobody has shot yet");
  const dived = fairDive(chosen);
  const kick = { by: kicker, shot, dive: dived, ending: judge(shot, dived) };
  const next: State = { ...state, kicks: [...state.kicks, kick], shot: undefined, kicker: 1 - kicker, turn: 1 - kicker, phase: "shoot" };
  return { state: winner(next) === undefined ? next : { ...next, phase: "over", turn: state.first }, kick };
}
