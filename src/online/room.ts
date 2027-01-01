import type { GameName } from "../games.ts";
import { table as deadAndWounded } from "../dead-and-wounded/online.ts";
import { table as guessMyWord } from "../guess-my-word/online.ts";
import { table as lastCard } from "../last-card/online.ts";
import { table as penaltyShootout } from "../penalty-shootout/online.ts";
import { table as policeAndThief } from "../police-and-thief/online.ts";
import { table as bowling } from "../bowling/online.ts";
import { table as fourInARow } from "../four-in-a-row/online.ts";
import { table as liarsDice } from "../liars-dice/online.ts";
import { table as ludo } from "../ludo/online.ts";
import { table as snakesAndLadders } from "../snakes-and-ladders/online.ts";
import { cleanName, patience, type RoomView } from "./messages.ts";
import type { Random, Table } from "./table.ts";

type AnyTable = Table<unknown, Record<string, unknown>, unknown, unknown>;
export const tables = {
  ludo,
  "dead-and-wounded": deadAndWounded,
  "four-in-a-row": fourInARow,
  "snakes-and-ladders": snakesAndLadders,
  "liars-dice": liarsDice,
  "last-card": lastCard,
  "guess-my-word": guessMyWord,
  "police-and-thief": policeAndThief,
  bowling,
  "penalty-shootout": penaltyShootout,
} satisfies Record<GameName, unknown> as unknown as Record<GameName, AnyTable>;

export type Seat = { token: string; name: string; covered: boolean; left?: boolean };
export type Room = {
  code: string;
  game: GameName;
  options: Record<string, unknown>;
  seats: Seat[];
  match: number;
  count: number;
  since: number;
  again: number[];
  state?: unknown;
};
export type Played = { count: number; event: unknown; state: unknown; waiting: number[] };

export class Refused extends Error {}

export const newRoom = (code: string, game: GameName, options: Record<string, unknown>): Room => ({ code, game, options: tables[game].options(options), seats: [], match: 0, count: 0, since: 0, again: [] });

export function sit(room: Room, token: string, name: string): number {
  const old = room.seats.findIndex((seat) => seat.token === token);
  if (old !== -1) {
    room.seats[old].covered = room.seats[old].left = false;
    return old;
  }
  if (room.state) throw new Refused("This game has already started.");
  if (room.seats.length >= tables[room.game].seats[1]) throw new Refused("This room is full.");
  const wanted = cleanName(name) || "Player";
  const taken = new Set(room.seats.map((seat) => seat.name));
  let free = wanted;
  for (let i = 2; taken.has(free); i++) free = `${[...wanted].slice(0, 12).join("")} ${i}`;
  return room.seats.push({ token, name: free, covered: false }) - 1;
}

export function begin(room: Room, random: Random, now: number) {
  const table = tables[room.game];
  const last = room.seats.some(({ left }) => left) ? undefined : room.state;
  room.seats = room.seats.filter(({ left }) => !left);
  if (room.seats.length < table.seats[0]) throw new Refused("Wait for someone to join.");
  const names = room.seats.map(({ name }) => name);
  room.state = table.begin(names, room.options, room.match % names.length, random, last);
  for (const seat of room.seats) seat.covered = false;
  Object.assign(room, { match: room.match + 1, count: 0, since: now, again: [] });
}

export const waiting = (room: Room) => (room.state ? tables[room.game].waiting(room.state) : []);
export const finished = (room: Room) => Boolean(room.state) && waiting(room).length === 0;

export function act(room: Room, who: number, count: number, action: unknown, random: Random, now: number): Played {
  const inTime = count === room.count || (count < room.count && tables[room.game].anyOrder?.(room.state, action));
  if (!room.state || !inTime || !action || typeof action !== "object") throw new Refused("That came too late.");
  const { state, event } = tables[room.game].act(room.state, who, action, random);
  Object.assign(room, { state, count: room.count + 1, since: now });
  return { count: room.count, event, state, waiting: waiting(room) };
}

export function cover(room: Room, who: number, here: boolean, now: number) {
  if (!room.state || finished(room)) return false;
  if (here && (!waiting(room).includes(who) || now - room.since < patience)) return false;
  room.seats[who].covered = true;
  return true;
}

export function playCovered(room: Room, random: Random, now: number): Played | undefined {
  if (!room.state) return;
  const table = tables[room.game];
  const who = table.waiting(room.state).find((i) => room.seats[i].covered);
  if (who === undefined) return;
  return act(room, who, room.count, table.auto(room.state, who, random), random, now);
}

export function askAgain(room: Room, who: number, here: boolean[], random: Random, now: number) {
  if (!finished(room)) return;
  if (!room.again.includes(who)) room.again.push(who);
  const staying = room.seats.flatMap((_, i) => (here[i] ? [i] : []));
  if (staying.length < tables[room.game].seats[0] || !staying.every((i) => room.again.includes(i))) return;
  for (const [i, seat] of room.seats.entries()) seat.left ||= !here[i];
  begin(room, random, now);
}

export function leave(room: Room, who: number) {
  if (room.state) room.seats[who].left = true;
  else room.seats.splice(who, 1);
}

export const seen = (room: Room, state: unknown, who: number) => tables[room.game].hide(state, who);

export function view(room: Room, who: number, here: boolean[]): RoomView {
  const { code, game, options, seats, match, count, again } = room;
  const [fewest, most] = tables[game].seats;
  const people = seats.map(({ name, covered, left = false }, i) => ({ name, covered, left, here: here[i] }));
  return { kind: "room", code, game, options, seat: who, people, fewest, most, match, count, again, waiting: waiting(room), state: room.state && seen(room, room.state, who) };
}
