export type GameName = "ludo" | "dead-and-wounded";
export type Person = { name: string; here: boolean; covered: boolean; left: boolean };

export type RoomView = {
  kind: "room";
  code: string;
  game: GameName;
  options: Record<string, unknown>;
  seat: number;
  people: Person[];
  fewest: number;
  most: number;
  match: number;
  count: number;
  state?: unknown;
  again: number[];
  waiting: number[];
};

export type FromServer = RoomView | { kind: "event"; count: number; event: unknown; state: unknown; waiting: number[] } | { kind: "said"; by: number; phrase: number } | { kind: "refused"; reason: string; final: boolean };

export type FromClient =
  | { kind: "hello"; token: string; name: string }
  | { kind: "look" }
  | { kind: "start" }
  | { kind: "again" }
  | { kind: "leave" }
  | { kind: "act"; count: number; action: unknown }
  | { kind: "cover"; seat: number }
  | { kind: "say"; phrase: number };

export const phrases = ["Well played!", "Hurry up o!", "Sorry!", "I'm coming for you", "Ah! No way!", "One more game?"];
export const patience = 40_000;
const letters = "ABCDEFGHJKMNPQRSTUVWXYZ";
export const codeLength = 5;

export const newCode = (random: () => number) => Array.from({ length: codeLength }, () => letters[Math.floor(random() * letters.length)]).join("");
export const cleanCode = (text: string) => [...text.toUpperCase()].filter((letter) => letters.includes(letter)).join("").slice(0, codeLength);
export const isRoomCode = (text: string) => text.length === codeLength && cleanCode(text) === text;
export const cleanName = (text: string) => [...text.replace(/[\p{C}\s]+/gu, " ").trim()].slice(0, 14).join("").trim();
export const isGame = (name: unknown): name is GameName => name === "ludo" || name === "dead-and-wounded";
