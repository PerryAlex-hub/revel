import type { Base, Seated } from "../play/seated.ts";
import { wordsOf } from "./words.ts";

export type Level = "easy" | "normal" | "sharp";
export type State = Base & { words: string[]; seen: string[]; tried: string[]; length: number; starter: number; level: Level; phase: "hide" | "guess" | "over" };

export const gap = "_";
export const alphabet = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
export const isWord = (word: string, length: number) => word.length === length && /^[A-Z]+$/.test(word);
export const randomWord = (length: number, random: () => number) => wordsOf(length)[Math.floor(random() * wordsOf(length).length)];

export function newGame(players: Seated[], length: number, random: () => number, starter = 0, level: Level = "normal"): State {
  const words = players.map(({ bot }) => (bot ? randomWord(length, random) : ""));
  return { players, words, seen: players.map(() => gap.repeat(length)), tried: players.map(() => ""), length, starter, level, turn: words.indexOf(""), phase: "hide" };
}

export function hideWord(state: State, word: string): State {
  if (state.phase !== "hide" || !isWord(word, state.length)) throw new Error("That word can't be used");
  const words = state.words.map((other, i) => (i === state.turn ? word : other));
  const next = words.indexOf("");
  return next === -1 ? { ...state, words, turn: state.starter, phase: "guess" } : { ...state, words, turn: next };
}

export function guess(state: State, letter: string): { state: State; at: number[] } {
  const other = 1 - state.turn;
  if (state.phase !== "guess" || !alphabet.includes(letter) || state.tried[other].includes(letter)) throw new Error("That letter can't be guessed");
  const at = [...state.words[other]].flatMap((held, i) => (held === letter ? [i] : []));
  const swap = (all: string[], value: string) => all.map((old, i) => (i === other ? value : old));
  const seen = [...state.seen[other]].map((held, i) => (at.includes(i) ? letter : held)).join("");
  const next = { ...state, seen: swap(state.seen, seen), tried: swap(state.tried, state.tried[other] + letter) };
  if (!seen.includes(gap)) return { at, state: { ...next, phase: "over" } };
  return { at, state: at.length > 0 ? next : { ...next, turn: other } };
}
