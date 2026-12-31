import type { Base, Seated } from "../play/seated.ts";

export type Level = "easy" | "normal" | "sharp";
export type State = Base & { cells: number[]; phase: "play" | "over"; line: number[]; starter: number; level: Level };

export const columns = 7;
export const rows = 6;
export const empty = -1;

export const lines: number[][] = [];
for (let row = 0; row < rows; row++) {
  for (let column = 0; column < columns; column++) {
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
      const [x, y] = [column + dx * 3, row + dy * 3];
      if (x >= 0 && x < columns && y < rows) lines.push([0, 1, 2, 3].map((i) => (row + dy * i) * columns + column + dx * i));
    }
  }
}
export const through: number[][][] = Array.from({ length: rows * columns }, (_, cell) => lines.filter((line) => line.includes(cell)));

export const newGame = (players: Seated[], starter = 0, level: Level = "normal"): State => ({ players, cells: Array(rows * columns).fill(empty), turn: starter, starter, phase: "play", line: [], level });

export function landing(cells: number[], column: number): number | undefined {
  if (!Number.isInteger(column) || column < 0 || column >= columns) return undefined;
  for (let cell = column; cell < cells.length; cell += columns) if (cells[cell] === empty) return cell;
  return undefined;
}

export const winningLine = (cells: number[], cell: number) => through[cell].find((line) => line.every((other) => cells[other] === cells[cell]));

export function drop(state: State, column: number): { state: State; cell: number } {
  const cell = state.phase === "play" ? landing(state.cells, column) : undefined;
  if (cell === undefined) throw new Error("That column can't be used");
  const cells = state.cells.with(cell, state.turn);
  const line = winningLine(cells, cell) ?? [];
  const over = line.length > 0 || !cells.includes(empty);
  return { cell, state: { ...state, cells, line, phase: over ? "over" : "play", turn: over ? state.turn : 1 - state.turn } };
}

export const winner = ({ phase, line, turn }: State) => (phase === "over" && line.length > 0 ? turn : undefined);
