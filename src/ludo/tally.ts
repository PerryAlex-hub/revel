import type { Result } from "../profile.ts";

export type Tally = { knockOuts: number; lost: number; doubles: number; home: number };

export const newTally = (): Tally => ({ knockOuts: 0, lost: 0, doubles: 0, home: 0 });

export function result({ knockOuts, lost, doubles, home }: Tally, won: boolean, rivals: number): Result {
  const earned = { hunter: knockOuts >= 3, untouched: won && lost === 0, lucky: doubles >= 3 };
  return { won, rivals, extra: knockOuts * 5 + home * 3 + doubles * 2, badges: Object.entries(earned).flatMap(([id, yes]) => (yes ? [id] : [])) };
}
