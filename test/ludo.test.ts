import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseMove } from "../src/ludo/bot.ts";
import { cellOf, columns, home, track, yard } from "../src/ludo/layout.ts";
import { homeCount, legalMoves, newGame, play, roll, type Rules, type State } from "../src/ludo/rules.ts";

const players = (...colours: number[][]) => colours.map((list, i) => ({ name: `P${i}`, bot: true, colours: list }));
const two: Rules = { dice: 2 };
const one: Rules = { dice: 1 };
const place = (state: State, seeds: Record<number, number[]>): State => ({ ...state, seeds: state.seeds.map((old, i) => seeds[i] ?? old) });

test("the track is one closed loop of 52 different cells", () => {
  assert.equal(new Set(track.map(String)).size, 52);
  track.forEach(([x, y], i) => {
    const [nextX, nextY] = track[(i + 1) % 52];
    assert.ok(Math.max(Math.abs(x - nextX), Math.abs(y - nextY)) === 1);
  });
});

test("every colour walks from its start into its own column", () => {
  for (const colour of [0, 1, 2, 3]) {
    const [x, y] = cellOf(colour, 0, 50);
    const [nextX, nextY] = columns[colour][0];
    assert.equal(Math.abs(x - nextX) + Math.abs(y - nextY), 1);
  }
});

test("a seed only leaves the yard with a six", () => {
  const game = newGame(players([0], [2]), one);
  assert.equal(roll(game, [5]).turn, 1);
  const moves = legalMoves(roll(game, [6]));
  assert.equal(moves.length, 4);
  assert.equal(moves[0].land, 0);
});

test("both dice can be used, on the same seed or on different ones", () => {
  let state = roll(newGame(players([0], [2]), two), [6, 3]);
  state = play(state, legalMoves(state)[0]);
  assert.equal(state.turn, 0);
  state = play(state, legalMoves(state)[0]);
  assert.equal(state.seeds[0][0], 3);
  assert.equal(state.turn, 1);
});

test("a six rolls again, but the third six in a row ends the turn", () => {
  let state = newGame(players([0], [2]), one);
  for (const expected of [0, 0]) {
    state = roll(state, [6]);
    state = play(state, legalMoves(state)[0]);
    assert.equal(state.turn, expected);
  }
  assert.equal(roll(state, [6]).turn, 1);
});

test("landing on another player sends them back on every square of the track", () => {
  const game = newGame(players([0], [1]), one);
  for (let land = 1; land <= 50; land++) {
    const rival = (land - 13 + 52) % 52;
    if (rival > 50) continue;
    const state = roll(place(game, { 0: [land - 1, yard, yard, yard], 1: [rival, yard, yard, yard] }), [1]);
    const after = play(state, legalMoves(state)[0]);
    assert.equal(after.seeds[1][0], yard, `square ${land}`);
    assert.equal(after.seeds[0][0], land);
  }
});

test("landing on two rival seeds sends one of them back", () => {
  const game = newGame(players([0, 1], [2, 3]), one);
  for (const land of [8, 16, 21, 34, 47]) {
    const rival = (land - 26 + 52) % 52;
    const state = roll(place(game, { 0: [land - 2, yard, yard, yard], 2: [rival, rival, yard, yard] }), [2]);
    const after = play(state, legalMoves(state)[0]);
    assert.deepEqual([...after.seeds[2]].sort((a, b) => a - b), [yard, yard, yard, rival], `square ${land}`);
    assert.equal(after.seeds[0][0], land);
  }
});

test("a player with two houses never captures their own seeds", () => {
  const game = newGame(players([0, 1], [2, 3]), one);
  const state = roll(place(game, { 0: [14, yard, yard, yard], 1: [3, yard, yard, yard] }), [2]);
  assert.ok(legalMoves(state).every(({ captures }) => captures.length === 0));
});

test("a seed needs the exact number to get home, and the last one wins", () => {
  const game = place(newGame(players([0], [2]), one), { 0: [54, home, home, home] });
  assert.equal(roll(game, [3]).turn, 1);
  const state = roll(game, [2]);
  assert.equal(play(state, legalMoves(state)[0]).phase, "over");
});

test("a move that isn't allowed is refused", () => {
  const state = roll(newGame(players([0], [2]), two), [6, 1]);
  assert.throws(() => play(state, { ...legalMoves(state)[0], colour: 2 }));
});

test("the computer finishes 400 full games with every kind of setup", () => {
  let seed = 7;
  const next = () => ((seed = (seed * 48271) % 2147483647), 1 + (seed % 6));
  const setups = [players([0], [2]), players([0], [1], [2]), players([0], [1], [2], [3]), players([0, 1], [2, 3])];
  for (let i = 0; i < 400; i++) {
    const rules: Rules = { dice: i % 2 === 0 ? 1 : 2 };
    let state = newGame(setups[i % 4], rules);
    for (let steps = 0; state.phase !== "over"; steps++) {
      assert.ok(steps < 5000, "the game never ended");
      state = state.phase === "roll" ? roll(state, Array.from({ length: rules.dice }, next)) : play(state, chooseMove(state));
    }
    assert.equal(homeCount(state, state.players[state.turn]), state.players[state.turn].colours.length * 4);
  }
});
