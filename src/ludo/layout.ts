export type Cell = readonly [x: number, y: number];

export const size = 15;
export const lastTrack = 50;
export const home = 56;
export const yard = -1;
export const lap = 52;

const run = (from: Cell, to: Cell): Cell[] => {
  const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]));
  return Array.from({ length: steps + 1 }, (_, i) => [
    from[0] + Math.sign(to[0] - from[0]) * i,
    from[1] + Math.sign(to[1] - from[1]) * i,
  ]);
};

export const track: Cell[] = [
  ...run([1, 6], [5, 6]),
  ...run([6, 5], [6, 0]),
  [7, 0],
  ...run([8, 0], [8, 5]),
  ...run([9, 6], [14, 6]),
  [14, 7],
  ...run([14, 8], [9, 8]),
  ...run([8, 9], [8, 14]),
  [7, 14],
  ...run([6, 14], [6, 9]),
  ...run([5, 8], [0, 8]),
  [0, 7],
  [0, 6],
];

export const columns: Cell[][] = [run([1, 7], [5, 7]), run([7, 1], [7, 5]), run([13, 7], [9, 7]), run([7, 13], [7, 9])];
export const yards: Cell[] = [[0, 0], [9, 0], [9, 9], [0, 9]];
const homes: Cell[] = [[6.15, 7], [7, 6.15], [7.85, 7], [7, 7.85]];

export const trackIndex = (colour: number, position: number) => (colour * 13 + position) % lap;
export const isSafe = (index: number) => index % 13 === 0 || index % 13 === 8;

export function cellOf(colour: number, seed: number, position: number): Cell {
  if (position === yard) {
    const [x, y] = yards[colour];
    return [x + (seed % 2 === 0 ? 1.65 : 3.35), y + (seed < 2 ? 1.65 : 3.35)];
  }
  if (position === home) {
    const [x, y] = homes[colour];
    const spread = (seed - 1.5) * 0.5;
    return colour % 2 === 0 ? [x, y + spread] : [x + spread, y];
  }
  return position > lastTrack ? columns[colour][position - lastTrack - 1] : track[trackIndex(colour, position)];
}
