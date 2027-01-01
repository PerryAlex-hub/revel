import assert from "node:assert/strict";
import { test } from "node:test";
import type { State as Codes } from "../src/dead-and-wounded/rules.ts";
import type { State as Board } from "../src/ludo/rules.ts";
import { cleanCode, cleanName, isRoomCode, newCode } from "../src/online/messages.ts";
import { act, askAgain, begin, cover, finished, leave, newRoom, playCovered, seen, sit, tables, view } from "../src/online/room.ts";
import { random } from "../src/stage/random.ts";

test("room codes and names are cleaned", () => {
  const next = random(3);
  for (let i = 0; i < 200; i++) assert.ok(isRoomCode(newCode(next)));
  assert.equal(cleanCode(" ab-c dé9 e"), "ABCDE");
  assert.ok(!isRoomCode("ABCD") && !isRoomCode("ABCDO"));
  assert.equal(cleanName("  Ada\n\u202e  Obi  "), "Ada Obi");
  assert.equal([...cleanName("👑".repeat(40))].length, 14);
});

test("people keep their seat, and a full or started room turns others away", () => {
  const room = newRoom("ABCDE", "dead-and-wounded", { length: 99 });
  assert.deepEqual(room.options, { length: 4, target: 3 });
  assert.equal(sit(room, "a", "Ada"), 0);
  assert.throws(() => begin(room, random(1), 0), /Wait/);
  assert.equal(sit(room, "b", "Ada"), 1);
  assert.equal(room.seats[1].name, "Ada 2");
  assert.equal(sit(room, "a", "Someone else"), 0);
  assert.throws(() => sit(room, "c", "Chidi"), /full/);
  const board = newRoom("ABCDE", "ludo", {});
  sit(board, "a", "Ada");
  sit(board, "b", "Bola");
  begin(board, random(1), 0);
  assert.throws(() => sit(board, "c", "Chidi"), /started/);
});

test("a secret number is never sent to the other player before the end", () => {
  const next = random(4);
  const room = newRoom("ABCDE", "dead-and-wounded", { length: 4 });
  sit(room, "a", "Ada");
  sit(room, "b", "Bola");
  begin(room, next, 0);
  const first = act(room, 1, 0, { kind: "secret", code: [5, 6, 7, 8] }, next, 0);
  assert.ok(!JSON.stringify([seen(room, first.state, 0), first.event, view(room, 0, [true, true])]).includes("5,6,7,8"));
  assert.throws(() => act(room, 1, 1, { kind: "secret", code: [1, 2, 3, 4] }, next, 0));
  act(room, 0, 1, { kind: "secret", code: [1, 2, 3, 4] }, next, 0);
  assert.throws(() => act(room, 1, 2, { kind: "guess", code: [1, 2, 3, 4] }, next, 0), /turn/);
  assert.throws(() => act(room, 0, 0, { kind: "guess", code: [1, 2, 3, 4] }, next, 0), /late/);
  assert.deepEqual((view(room, 0, [true, true]).state as Codes).players[1].secret, [-1, -1, -1, -1]);
  act(room, 0, 2, { kind: "guess", code: [5, 6, 7, 8] }, next, 0);
  assert.ok(finished(room));
  assert.deepEqual((view(room, 1, [true, true]).state as Codes).players[0].secret, [1, 2, 3, 4]);
});

test("the server rolls the dice and ignores numbers sent by a player", () => {
  const next = random(8);
  const room = newRoom("ABCDE", "ludo", { dice: 2 });
  sit(room, "a", "Ada");
  sit(room, "b", "Bola");
  begin(room, next, 0);
  let sixes = 0;
  for (let i = 0; i < 40 && (room.state as Board).phase === "roll"; i++) {
    const { event } = act(room, (room.state as Board).turn, room.count, { kind: "roll", dice: [6, 6] }, next, 0);
    sixes += (event as { dice: number[] }).dice.filter((value) => value === 6).length;
  }
  assert.ok(sixes < 20);
});

test("the computer covers for someone who left, but not for someone still thinking", () => {
  for (const game of ["ludo", "dead-and-wounded"] as const) {
    const next = random(12);
    const room = newRoom("ABCDE", game, {});
    sit(room, "a", "Ada");
    sit(room, "b", "Bola");
    begin(room, next, 1000);
    assert.equal(cover(room, 0, true, 2000), false);
    assert.equal(cover(room, 0, false, 2000), true);
    leave(room, 1);
    assert.ok(view(room, 0, [true, false]).people[1].left && !room.seats[1].covered);
    while (playCovered(room, next, 3000));
    assert.ok(!finished(room));
    assert.equal(cover(room, 1, false, 3000), true);
    let steps = 0;
    while (playCovered(room, next, 3000)) assert.ok(++steps < 5000);
    assert.ok(finished(room));
    assert.equal(sit(room, "a", ""), 0);
    assert.equal(room.seats[0].covered, false);
  }
});

test("a new game starts when everyone still here wants one, and the first player changes", () => {
  const next = random(2);
  const room = newRoom("ABCDE", "dead-and-wounded", {});
  sit(room, "a", "Ada");
  sit(room, "b", "Bola");
  begin(room, next, 0);
  askAgain(room, 0, [true, true], next, 0);
  assert.equal(room.match, 1);
  room.seats.forEach((seat) => (seat.covered = true));
  while (playCovered(room, next, 0));
  askAgain(room, 0, [true, true], next, 0);
  assert.equal(room.match, 1);
  askAgain(room, 1, [true, true], next, 0);
  assert.equal(room.match, 2);
  assert.equal((room.state as Codes).starter, 1);
});

test("three or four people get one house each in Ludo", () => {
  const { begin: deal } = tables.ludo;
  for (const names of [["A", "B", "C"], ["A", "B", "C", "D"]]) {
    const state = deal(names, { dice: 2, twoHouses: true }, 0, random(1)) as Board;
    assert.ok(state.players.every(({ colours }) => colours.length === 1));
  }
});
