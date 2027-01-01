import type { Base, Seated } from "../play/seated.ts";

export type Frame = number[];
export type Level = "easy" | "normal" | "sharp";
export type State = Base & { level: Level; frames: Frame[][]; standing: number[]; most: number; phase: "play" | "over" };
export type Line = { marks: string[]; total?: number };

export const pins = 10;
export const rack = Array.from({ length: pins }, (_, pin) => pin);
const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

export const newGame = (players: Seated[], most: number, first = 0, level: Level = "normal"): State => ({ players, level, frames: players.map(() => []), standing: rack, most, turn: first, phase: "play" });

export const isDone = (frame: Frame, last: boolean) => (last ? frame.length === 3 || (frame.length === 2 && sum(frame) < pins) : frame.length === 2 || frame[0] === pins);
export const current = ({ frames, turn, most }: Pick<State, "frames" | "turn" | "most">): number => {
  const at = frames[turn].length - 1;
  return at >= 0 && !isDone(frames[turn][at], at === most - 1) ? at : at + 1;
};

export function bowl(state: State, down: number[]): State {
  if (state.phase !== "play" || !down.every((pin) => state.standing.includes(pin)) || new Set(down).size !== down.length) throw new Error("Those pins aren't standing");
  const { turn, most, players } = state;
  const at = current(state);
  const frame = [...(state.frames[turn][at] ?? []), down.length];
  const frames = state.frames.map((mine, i) => (i === turn ? [...mine.slice(0, at), frame] : mine));
  const left = state.standing.filter((pin) => !down.includes(pin));
  if (!isDone(frame, at === most - 1)) return { ...state, frames, standing: left.length > 0 ? left : rack };
  const next = (turn + 1) % players.length;
  const over = current({ frames, turn: next, most }) >= most;
  return { ...state, frames, standing: rack, turn: over ? turn : next, phase: over ? "over" : "play" };
}

const mark = (count: number) => (count === pins ? "X" : count === 0 ? "–" : String(count));

export function lines(frames: Frame[], most: number): Line[] {
  const rolls = frames.flat();
  let at = 0;
  let total: number | undefined = 0;
  return Array.from({ length: most }, (_, i) => {
    const frame = frames[i];
    if (!frame) return { marks: [] };
    const last = i === most - 1;
    const needs = !last && (frame[0] === pins || sum(frame) === pins) ? 3 : frame.length;
    const counted = rolls.slice(at, at + needs);
    total = isDone(frame, last) && counted.length === needs && total !== undefined ? total + sum(counted) : undefined;
    at += frame.length;
    let left = pins;
    let fresh = true;
    const marks = frame.map((count) => {
      const spare = !fresh && count === left;
      fresh = count === left;
      left = fresh ? pins : left - count;
      return spare ? "/" : mark(count);
    });
    return { marks, total };
  });
}

export const score = (frames: Frame[]): number => {
  const rolls = frames.flat();
  let at = 0;
  return sum(frames.map((frame, i) => {
    const last = i === frames.length - 1 && frame.length > 2;
    const more = !last && (frame[0] === pins || sum(frame.slice(0, 2)) === pins) ? 3 : frame.length;
    const points = sum(rolls.slice(at, at + Math.max(more, frame.length)));
    at += frame.length;
    return points;
  }));
};

export function winner({ frames }: State): number | undefined {
  const scores = frames.map(score);
  const best = Math.max(...scores);
  return scores.filter((each) => each === best).length === 1 ? scores.indexOf(best) : undefined;
}
