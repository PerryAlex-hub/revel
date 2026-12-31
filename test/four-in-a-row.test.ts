import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseColumn } from "../src/four-in-a-row/bot.ts";
import { drop, empty, type Level, lines, newGame, type State, winner } from "../src/four-in-a-row/rules.ts";
import { random } from "../src/stage/random.ts";

const start = () => newGame([{ name: "A", bot: false }, { name: "B", bot: false }]);
const play = (columns: number[], state = start()) => columns.reduce((now, column) => drop(now, column).state, state);

test("discs stack up, and a full or missing column can't be used", () => {
  const state = play([3, 3, 3]);
  assert.deepEqual([3, 10, 17].map((cell) => state.cells[cell]), [0, 1, 0]);
  assert.throws(() => play([0, 0, 0, 0, 0, 0, 0]));
  for (const column of [-1, 7, 1.5, Number.NaN]) assert.throws(() => drop(start(), column));
});

test("four in a row wins in every direction", () => {
  assert.equal(lines.length, 69);
  assert.equal(winner(play([0, 0, 1, 1, 2, 2, 3])), 0);
  assert.equal(winner(play([0, 1, 0, 1, 0, 1, 0])), 0);
  assert.equal(winner(play([0, 1, 1, 2, 2, 3, 2, 3, 3, 6, 3])), 0);
  assert.equal(winner(play([6, 5, 5, 4, 4, 3, 4, 3, 3, 0, 3])), 0);
  assert.throws(() => play([0, 0, 1, 1, 2, 2, 3, 4]));
});

test("a full board with no four is a draw", () => {
  const full = play([0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 2, 3, 2, 3, 2, 3, 3, 2, 3, 2, 3, 2, 4, 5, 4, 5, 4, 5, 5, 4, 5, 4, 5, 4, 6, 6, 6, 6, 6, 6]);
  assert.ok(!full.cells.includes(empty));
  assert.equal(full.phase, "over");
  assert.equal(winner(full), undefined);
});

test("the computer takes a win and blocks one", () => {
  for (const level of ["normal", "sharp"] as const) {
    assert.equal(chooseColumn(play([0, 6, 1, 6, 2, 5]), level, random(3)), 3);
    assert.equal(chooseColumn(play([0, 6, 1, 6, 2]), level, random(3)), 3);
  }
});

test("a stronger computer beats a weaker one", () => {
  const next = random(5);
  const match = (first: Level, second: Level) => {
    let state: State = start();
    while (state.phase !== "over") state = drop(state, chooseColumn(state, [first, second][state.turn], next)).state;
    return winner(state);
  };
  let [normal, sharp] = [0, 0];
  for (let i = 0; i < 6; i++) {
    if (match("normal", "easy") === 0) normal += 1;
    if (match("sharp", "easy") === 0) sharp += 1;
  }
  assert.ok(normal >= 5 && sharp >= 5, `${normal} ${sharp}`);
});
