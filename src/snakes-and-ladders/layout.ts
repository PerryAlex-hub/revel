export const last = 100;
export const ladders: [from: number, to: number][] = [[5, 26], [9, 31], [20, 42], [28, 55], [36, 64], [51, 73], [63, 84], [71, 91]];
export const snakes: [from: number, to: number][] = [[17, 6], [35, 12], [48, 25], [59, 38], [67, 46], [78, 57], [88, 50], [94, 69], [98, 44]];
export const jumps = new Map([...ladders, ...snakes]);

export function cellOf(square: number): [x: number, y: number] {
  const row = Math.floor((square - 1) / 10);
  const along = (square - 1) % 10;
  return [row % 2 === 0 ? along : 9 - along, 9 - row];
}
