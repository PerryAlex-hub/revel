import { columns, empty, type Level, lines, type State, through } from "./rules.ts";

const order = [3, 2, 4, 1, 5, 0, 6];
const worth = [0, 1, 6, 30, 0];
const win = 10_000;

const flat = Int8Array.from(lines.flat());
const near = through.map((group) => Int8Array.from(group.flat()));

function judge(cells: Int8Array, me: number): number {
  let total = 0;
  for (let at = 0; at < flat.length; at += 4) {
    let [mine, theirs] = [0, 0];
    for (let i = at; i < at + 4; i++) {
      const owner = cells[flat[i]];
      if (owner === me) mine += 1;
      else if (owner !== empty) theirs += 1;
    }
    if (theirs === 0) total += worth[mine];
    else if (mine === 0) total -= worth[theirs];
  }
  return total;
}

function wins(cells: Int8Array, cell: number, me: number): boolean {
  const group = near[cell];
  for (let at = 0; at < group.length; at += 4) if (cells[group[at]] === me && cells[group[at + 1]] === me && cells[group[at + 2]] === me && cells[group[at + 3]] === me) return true;
  return false;
}

function lowest(cells: Int8Array, column: number): number {
  for (let cell = column; cell < 42; cell += columns) if (cells[cell] === empty) return cell;
  return -1;
}

function search(cells: Int8Array, me: number, depth: number, low: number, high: number): number {
  let best = -Infinity;
  for (const column of order) {
    const cell = lowest(cells, column);
    if (cell === -1) continue;
    cells[cell] = me;
    const value = wins(cells, cell, me) ? win + depth : depth === 0 ? judge(cells, me) : -search(cells, 1 - me, depth - 1, -high, -low);
    cells[cell] = empty;
    if (value > best) best = value;
    if (best > low) low = best;
    if (low >= high) break;
  }
  return best === -Infinity ? 0 : best;
}

const depths: Record<Level, number> = { easy: 0, normal: 3, sharp: 6 };

export function chooseColumn({ cells: board, turn }: State, level: Level, random: () => number): number {
  const cells = Int8Array.from(board);
  const open = order.filter((column) => lowest(cells, column) !== -1);
  const slack = level === "easy" ? 14 : 1;
  let least = -Infinity;
  const scored = open.map((column) => {
    const cell = lowest(cells, column);
    cells[cell] = turn;
    const value = wins(cells, cell, turn) ? win * 2 : -search(cells, 1 - turn, depths[level], -Infinity, -least);
    cells[cell] = empty;
    least = Math.max(least, value - slack);
    return { column, value: value + random() * slack };
  });
  if (level === "easy" && random() < 0.18) return open[Math.floor(random() * open.length)];
  return scored.reduce((best, next) => (next.value > best.value ? next : best)).column;
}

