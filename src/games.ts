export const kinds = { board: "Board and cards", bluff: "Guessing and bluffing", sport: "Sports" } as const;

export const games = [
  { id: "ludo", name: "Ludo", kind: "board", about: "Race your seeds home and send rivals back to the start.", seats: [2, 4] },
  { id: "dead-and-wounded", name: "Dead and Wounded", kind: "bluff", about: "Crack your rival's secret number before they crack yours.", seats: [2, 2] },
  { id: "four-in-a-row", name: "Four in a row", kind: "board", about: "Drop your discs and line up four before your rival does.", seats: [2, 2] },
  { id: "snakes-and-ladders", name: "Snakes and ladders", kind: "board", about: "Climb the ladders, dodge the snakes, and get to 100 first.", seats: [2, 4] },
  { id: "liars-dice", name: "Liar's dice", kind: "bluff", about: "Hide your dice, raise the bid, and catch whoever is lying.", seats: [2, 4] },
  { id: "last-card", name: "Last Card", kind: "board", about: "Match the shape or the number, and get rid of your cards first.", seats: [2, 4] },
  { id: "guess-my-word", name: "Guess My Word", kind: "bluff", about: "Hide a word, then find every letter of your rival's.", seats: [2, 2] },
  { id: "police-and-thief", name: "Police and Thief", kind: "bluff", about: "Sneak from house to house at night, or hunt the one who does.", seats: [2, 2] },
  { id: "bowling", name: "Bowling", kind: "sport", about: "Swipe to roll, bend it into the pocket, and knock them all down.", seats: [2, 4] },
  { id: "penalty-shootout", name: "Penalty shootout", kind: "sport", about: "Swipe to shoot past the keeper, then dive to save your rival's shots.", seats: [2, 2] },
] as const satisfies readonly { id: string; name: string; kind: keyof typeof kinds; about: string; seats: readonly [number, number] }[];

export type GameName = (typeof games)[number]["id"];
export const isGame = (name: unknown): name is GameName => games.some(({ id }) => id === name);
export const titleOf = (name: GameName) => games.find(({ id }) => id === name)!.name;
