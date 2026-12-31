import assert from "node:assert/strict";
import { test } from "node:test";
import { chance, decide } from "../src/liars-dice/bot.ts";
import { table } from "../src/liars-dice/online.ts";
import { call, canBid, matches, newGame, raise, type State, total } from "../src/liars-dice/rules.ts";
import { random } from "../src/stage/random.ts";

const people = (count: number) => Array.from({ length: count }, (_, i) => ({ name: String(i), bot: true }));
const held = (dice: number[][], more: Partial<State> = {}): State => ({ ...newGame(people(dice.length), { each: 5, wild: true }, random(1)), dice, ...more });

test("each bid must be higher than the last", () => {
  const state = raise(held([[1, 2, 3], [4, 5, 6]]), 2, 4);
  assert.deepEqual([[2, 4], [2, 3], [1, 6], [2, 5], [3, 2], [7, 2], [3, 7], [3, 1], [2.5, 5]].map(([count, face]) => canBid(state, count, face)), [false, false, false, true, true, false, false, false, false]);
  assert.ok(canBid({ ...state, wild: false }, 3, 1));
  assert.equal(state.turn, 1);
  assert.throws(() => raise(state, 1, 2));
  assert.throws(() => call(held([[1], [2]]), random(1)));
});

test("the one who is wrong loses a die and starts the next round", () => {
  assert.equal(matches([1, 4, 4, 5], 4, true), 3);
  assert.equal(matches([1, 4, 4, 5], 4, false), 2);
  const honest = call(raise(held([[1, 4], [4, 2]]), 3, 4), random(2));
  assert.deepEqual([honest.called.found, honest.called.loser, honest.state.dice.map(({ length }) => length), honest.state.turn], [3, 1, [2, 1], 1]);
  const bluff = call(raise(held([[2, 3], [4, 2]]), 3, 4), random(2));
  assert.deepEqual([bluff.called.found, bluff.called.loser, bluff.state.turn, bluff.state.bid], [1, 0, 0, undefined]);
});

test("a player with no dice is skipped, and the last one left wins", () => {
  const out = call(raise(held([[2], [4, 4], [5, 5]]), 2, 6), random(2)).state;
  assert.deepEqual([out.dice[0].length, out.turn, out.phase], [0, 1, "bid"]);
  assert.equal(raise(raise(out, 1, 2), 1, 3).turn, 1);
  const end = call(raise(held([[2], [4, 4]]), 3, 6), random(2)).state;
  assert.deepEqual([end.phase, end.turn], ["over", 1]);
});

test("nobody is sent another player's dice", () => {
  const state = held([[1, 2], [3, 4], [5, 6]]);
  assert.deepEqual(table.hide(state, 1).dice, [[0, 0], [3, 4], [0, 0]]);
});

test("the computer judges the odds, only makes legal moves, and every game ends", () => {
  assert.ok(Math.abs(chance(1, 2, 1 / 6) - 11 / 36) < 1e-9);
  assert.equal(chance(0, 3, 0.5), 1);
  assert.equal(decide(raise(held([[2, 2], [3, 3]]), 4, 6), 1, random(3)).kind, "call");
  const next = random(6);
  for (let i = 0; i < 60; i++) {
    let state = newGame(people(2 + (i % 3)), { each: i % 2 ? 3 : 5, wild: i % 4 < 2 }, next);
    let moves = 0;
    while (state.phase !== "over") {
      const before = total(state);
      const hidden = table.hide(state, state.turn);
      state = table.act(state, state.turn, decide(hidden, state.turn, next), next).state;
      assert.ok(total(state) <= before && ++moves < 2000);
    }
  }
});
