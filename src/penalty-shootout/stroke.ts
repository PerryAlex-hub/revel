export type Point = { x: number; y: number; time: number };

const straight = 0.06;

export function bendOf(path: Point[]): number {
  const [start, end] = [path[0], path.at(-1)!];
  const [dx, dy] = [end.x - start.x, end.y - start.y];
  const long = dx * dx + dy * dy;
  if (long < 400) return 0;
  const along = path.map(({ x, y }) => ((x - start.x) * dx + (y - start.y) * dy) / long);
  const aside = path.map(({ x, y }) => ((y - start.y) * dx - (x - start.x) * dy) / long);
  let total = 0;
  for (const share of [0.35, 0.5, 0.65]) {
    const i = Math.max(1, along.findIndex((part) => part >= share));
    const part = Math.max(0, Math.min(1, (share - along[i - 1]) / (along[i] - along[i - 1] || 1)));
    total += aside[i - 1] + (aside[i] - aside[i - 1]) * part;
  }
  const bow = total / 3;
  const bent = Math.min(1, Math.max(0, Math.abs(bow) - straight) * 4);
  return bow < 0 && bent > 0 ? -bent : bent;
}
