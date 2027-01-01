export type Seated = { name: string; bot: boolean };
export type Base = { players: Seated[]; turn: number; phase: string; wins?: number[]; target?: number };
