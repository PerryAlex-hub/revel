export const kinds = { board: "Board and cards", bluff: "Guessing and bluffing" } as const;

export const games = [
  { id: "ludo", name: "Ludo", kind: "board", about: "Race your seeds home and send rivals back to the start.", seats: [2, 4] },
  { id: "dead-and-wounded", name: "Dead and Wounded", kind: "bluff", about: "Crack your rival's secret number before they crack yours.", seats: [2, 2] },
  { id: "four-in-a-row", name: "Four in a row", kind: "board", about: "Drop your discs and line up four before your rival does.", seats: [2, 2] },
  { id: "snakes-and-ladders", name: "Snakes and ladders", kind: "board", about: "Climb the ladders, dodge the snakes, and get to 100 first.", seats: [2, 4] },
  { id: "liars-dice", name: "Liar's dice", kind: "bluff", about: "Hide your dice, raise the bid, and catch whoever is lying.", seats: [2, 4] },
] as const satisfies readonly { id: string; name: string; kind: keyof typeof kinds; about: string; seats: readonly [number, number] }[];

export type GameName = (typeof games)[number]["id"];
export const isGame = (name: unknown): name is GameName => games.some(({ id }) => id === name);
export const titleOf = (name: GameName) => games.find(({ id }) => id === name)!.name;
