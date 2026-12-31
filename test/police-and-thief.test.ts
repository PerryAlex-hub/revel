import assert from "node:assert/strict";
import { test } from "node:test";
import { chances } from "../src/police-and-thief/bot.ts";
import { table } from "../src/police-and-thief/online.ts";
import { distance, move, newGame, search, type State, steps, undone, winner } from "../src/police-and-thief/rules.ts";
import { random } from "../src/stage/random.ts";

const next = random(5);
const two = [{ name: "A", bot: false }, { name: "B", bot: false }];

test("the thief hides anywhere, then moves one house or stays", () => {
  const state = move(newGame(two, 6), 5);
  assert.deepEqual(steps([5]), [1, 4, 5, 6, 9]);
  assert.deepEqual(steps([3]), [2, 3, 7]);
  const later = search(state, 15).state;
  for (const far of [0, 10, 16, -1, 1.5]) assert.throws(() => move(later, far));
  assert.equal(move(later, 5).phase, "search");
});

test("clues give the distance and the age of footprints", () => {
  assert.equal(distance(0, 15), 6);
  let state = search(move(newGame(two, 6), 5), 15);
  assert.deepEqual([state.looked.far, state.looked.ago, state.looked.found], [4, undefined, false]);
  state = search(move(state.state, 6), 5);
  assert.deepEqual([state.looked.far, state.looked.ago], [1, 1]);
});

test("the players swap after a catch or the last night, and more nights free wins", () => {
  let state: State = newGame(two, 6);
  for (let night = 0; night < 6; night++) state = search(move(state, 0), 15).state;
  assert.deepEqual([state.nights, state.thief, state.turn, state.path, state.phase], [[6, undone], 1, 1, [], "move"]);
  const end = search(move(state, 3), 3);
  assert.deepEqual([end.state.nights, end.state.phase, winner(end.state), end.looked.end?.path], [[6, 0], "over", 0, [3]]);
});

test("the police are never told where the thief is", () => {
  const { state, event } = table.act(newGame(two, 6), 0, { kind: "go", house: 7 }, next);
  assert.deepEqual(event, { kind: "move", by: 0, first: true });
  assert.deepEqual([table.hide(state, 1).path, table.hide(state, 0).path], [[-1], [7]]);
});

test("the computer's guess fits every clue", () => {
  let state = search(move(newGame(two, 9), 5), 0).state;
  state = move(state, 6);
  const likely = chances(table.hide(state, 1), next);
  assert.ok(Math.abs(likely.reduce((sum, chance) => sum + chance, 0) - 1) < 1e-9);
  likely.forEach((chance, house) => assert.ok(chance === 0 || Math.abs(distance(0, house) - 2) <= 1));
});

test("the computer finishes every game with fair moves, and neither side always wins", () => {
  let caught = 0;
  for (let i = 0; i < 25; i++) {
    let state = newGame(two, 9, i % 2);
    while (state.phase !== "over") state = table.act(state, state.turn, table.auto(table.hide(state, state.turn), state.turn, next), next).state;
    caught += state.nights.filter((nights) => nights < 9).length;
  }
  assert.ok(caught > 15 && caught < 48, String(caught));
});
