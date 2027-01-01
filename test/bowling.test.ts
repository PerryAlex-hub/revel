import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseThrow } from "../src/bowling/bot.ts";
import { fair, simulate } from "../src/bowling/lane.ts";
import { table } from "../src/bowling/online.ts";
import { bowl, type Level, lines, newGame, rack, score, type State, winner } from "../src/bowling/rules.ts";
import { random } from "../src/stage/random.ts";

const two = [{ name: "A", bot: false }, { name: "B", bot: false }];
const knock = (state: State, count: number) => bowl(state, state.standing.slice(0, count));
const alone = (rolls: number[], most = 10) => rolls.reduce(knock, newGame([two[0]], most));

test("strikes and spares count the next rolls", () => {
  assert.equal(score(alone(Array(12).fill(10)).frames[0]), 300);
  assert.equal(score(alone(Array(21).fill(5)).frames[0]), 150);
  assert.equal(score(alone([10, 3, 4]).frames[0]), 24);
  assert.equal(score(alone([7, 3, 4, 2]).frames[0]), 20);
  assert.deepEqual(alone(Array(12).fill(10)).phase, "over");
  assert.deepEqual(alone(Array(20).fill(4)).phase, "over");
  assert.deepEqual(alone([...Array(18).fill(0), 4, 6]).phase, "play");
});

test("the sheet shows strikes, spares and totals only when they are known", () => {
  assert.deepEqual(lines(alone([10, 7, 3, 0]).frames[0], 10).slice(0, 4), [{ marks: ["X"], total: 20 }, { marks: ["7", "/"], total: 30 }, { marks: ["–"], total: undefined }, { marks: [] }]);
  assert.deepEqual(lines(alone([10, 10]).frames[0], 10)[0].total, undefined);
  assert.deepEqual(lines(alone([...Array(8).fill(0), 0, 10, 10], 5).frames[0], 5)[4], { marks: ["–", "/", "X"], total: 20 });
  assert.deepEqual(lines(alone([...Array(8).fill(0), 10, 10, 10], 5).frames[0], 5)[4].marks, ["X", "X", "X"]);
  assert.deepEqual(lines(alone([...Array(8).fill(0), 10, 4, 6], 5).frames[0], 5)[4].marks, ["X", "4", "/"]);
});

test("turns pass after each frame, and only standing pins can fall", () => {
  let state = knock(newGame(two, 5), 4);
  assert.deepEqual([state.turn, state.standing.length], [0, 6]);
  assert.throws(() => bowl(state, [0]));
  state = knock(state, 6);
  assert.deepEqual([state.turn, state.standing.length], [1, 10]);
  assert.equal(knock(state, 10).turn, 0);
});

test("the same throw always knocks down the same pins, and wild throws are made fair", () => {
  const thrown = fair({ place: 0.31, slope: 0.004, curve: -0.3, power: 0.6 });
  const first = simulate(thrown, rack).down;
  simulate(fair({}), rack);
  assert.deepEqual(simulate(thrown, rack).down, first);
  assert.deepEqual(fair({ place: 99, slope: Number.NaN, curve: -9, power: Infinity }), { place: 1.6, slope: 0, curve: -1, power: 0 });
  assert.deepEqual(simulate(fair({ place: 1.6, slope: 0.1 }), rack).down, []);
  assert.deepEqual(simulate(fair({ place: 1.6, power: 0.5 }), [0]).down, []);
  assert.deepEqual(simulate(fair({ place: 0, power: 0.5 }), [0]).down, [0]);
});

test("a ball in the pocket knocks down more than one on the edge", () => {
  const fall = (place: number) => simulate(fair({ place, power: 0.6 }), rack).down.length;
  assert.ok(fall(0.35) + fall(-0.35) > fall(1.3) + fall(-1.3) + 4);
});

test("the computer finishes every game, and a higher level scores more", () => {
  const next = random(12);
  const average = (level: Level) => {
    let total = 0;
    for (let i = 0; i < 12; i++) {
      let state = newGame(two, 5, 0, level);
      while (state.phase !== "over") state = table.act(state, state.turn, { kind: "bowl", thrown: chooseThrow(state, next) }, next).state;
      total += score(state.frames[0]) + score(state.frames[1]);
      const best = winner(state);
      assert.ok(best === undefined || score(state.frames[best]) > score(state.frames[1 - best]));
    }
    return total / 24;
  };
  const [easy, normal, sharp] = [average("easy"), average("normal"), average("sharp")];
  console.log({ easy, normal, sharp });
  assert.ok(easy < normal && normal < sharp);
});
