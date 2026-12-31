import assert from "node:assert/strict";
import { test } from "node:test";
import { cellOf, jumps, ladders, last, snakes } from "../src/snakes-and-ladders/layout.ts";
import { newGame, roll, type State, walk } from "../src/snakes-and-ladders/rules.ts";
import { random } from "../src/stage/random.ts";

const game = (places: number[], exact = true): State => ({ ...newGame(places.map((_, i) => ({ name: String(i), bot: false })), exact), places });

test("the board winds upwards, and no jump leads straight into another", () => {
  assert.deepEqual([1, 10, 11, 20, 21, 100].map(cellOf), [[0, 9], [9, 9], [9, 8], [0, 8], [0, 7], [0, 0]]);
  assert.equal(new Set(Array.from({ length: last }, (_, i) => cellOf(i + 1).join())).size, last);
  assert.equal(jumps.size, ladders.length + snakes.length);
  for (const [from, to] of ladders) assert.ok(to > from && !jumps.has(to));
  for (const [from, to] of snakes) assert.ok(to < from && !jumps.has(to));
});

test("ladders lift, snakes bite, and a 6 rolls again at most three times", () => {
  const climbed = roll(game([1, 0]), 4);
  assert.deepEqual([climbed.state.places, climbed.turn.jump, climbed.state.turn], [[26, 0], 26, 1]);
  const bitten = roll(game([15, 0]), 2);
  assert.deepEqual([bitten.state.places, bitten.state.bites], [[6, 0], [1, 0]]);
  let state = game([0, 0]);
  const turns = [6, 6, 6].map((die) => {
    state = roll(state, die).state;
    return state.turn;
  });
  assert.deepEqual(turns, [0, 0, 1]);
});

test("100 must be hit exactly unless the rule is off", () => {
  assert.deepEqual(walk(97, 5, true), [98, 99, 100, 99, 98]);
  assert.deepEqual(walk(97, 5, false), [98, 99, 100]);
  assert.equal(roll(game([97, 0]), 3).state.phase, "over");
  assert.equal(roll(game([97, 0]), 5).state.places[0], 44);
  assert.equal(roll(game([97, 0], false), 5).state.phase, "over");
  assert.throws(() => roll({ ...game([0, 0]), phase: "over" }, 1));
});

test("every game ends", () => {
  const next = random(9);
  for (let i = 0; i < 200; i++) {
    let state = game([0, 0, 0], i % 2 === 0);
    let rolls = 0;
    while (state.phase !== "over") {
      state = roll(state, Math.floor(next() * 6) + 1).state;
      assert.ok(++rolls < 3000);
    }
  }
});
