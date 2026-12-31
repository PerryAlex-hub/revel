import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseMove } from "../src/ludo/bot.ts";
import { cellOf, columns, home, isSafe, track, trackIndex, yard } from "../src/ludo/layout.ts";
import { homeCount, legalMoves, newGame, play, roll, type Rules, type State } from "../src/ludo/rules.ts";

const players = (...colours: number[][]) => colours.map((list, i) => ({ name: `P${i}`, bot: true, colours: list }));
const two: Rules = { dice: 2, captureGoesHome: false };
const one: Rules = { dice: 1, captureGoesHome: false };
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
    assert.ok(isSafe(trackIndex(colour, 0)));
  }
});

test("a seed only leaves the yard with a six", () => {
  const game = newGame(players([0], [2]), one);
  assert.equal(roll(game, [5]).turn, 1);
  const moves = legalMoves(roll(game, [6]));
  assert.equal(moves.length, 4);
  assert.equal(moves[0].to, 0);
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

test("landing on another player sends them back, except on a safe cell", () => {
  const game = newGame(players([0], [1]), one);
  let state = roll(place(game, { 0: [14, yard, yard, yard], 1: [3, yard, yard, yard] }), [2]);
  const [move] = legalMoves(state);
  assert.deepEqual(move.captures, [{ colour: 1, seed: 0 }]);
  state = play(state, move);
  assert.equal(state.seeds[1][0], yard);
  assert.equal(state.seeds[0][0], 16);
  const safe = roll(place(game, { 0: [19, yard, yard, yard], 1: [8, yard, yard, yard] }), [2]);
  assert.deepEqual(legalMoves(safe)[0].captures, []);
});

test("with the house rule, the capturing seed goes straight home", () => {
  const game = newGame(players([0], [1]), { dice: 1, captureGoesHome: true });
  const state = roll(place(game, { 0: [14, yard, yard, yard], 1: [3, yard, yard, yard] }), [2]);
  assert.equal(play(state, legalMoves(state)[0]).seeds[0][0], home);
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
    const rules: Rules = { dice: i % 2 === 0 ? 1 : 2, captureGoesHome: i % 3 === 0 };
    let state = newGame(setups[i % 4], rules);
    for (let steps = 0; state.phase !== "over"; steps++) {
      assert.ok(steps < 5000, "the game never ended");
      state = state.phase === "roll" ? roll(state, Array.from({ length: rules.dice }, next)) : play(state, chooseMove(state));
    }
    assert.equal(homeCount(state, state.players[state.turn]), state.players[state.turn].colours.length * 4);
  }
});
