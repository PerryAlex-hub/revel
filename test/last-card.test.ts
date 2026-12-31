import assert from "node:assert/strict";
import { test } from "node:test";
import { table } from "../src/last-card/online.ts";
import { canPlay, draw, newGame, play, size, type State } from "../src/last-card/rules.ts";
import { random } from "../src/stage/random.ts";

const people = (count: number) => Array.from({ length: count }, (_, i) => ({ name: String(i), bot: true }));
const card = (shape: number, number: number) => shape * 10 + number - 1;
const mask = 50;
const held = (hands: number[][], more: Partial<State> = {}): State => ({ ...newGame(people(hands.length), 4, random(1)), hands, pile: [card(0, 4)], deck: [card(4, 10), card(4, 9), card(4, 8), card(4, 6), card(4, 4)], ...more });
const next = random(3);

test("a card must match the shape or the number, and a mask goes on anything", () => {
  const state = held([[1], [2]]);
  assert.deepEqual([card(0, 9), card(3, 4), card(3, 9), mask].map((one) => canPlay(state, one)), [true, true, false, true]);
  assert.throws(() => play(held([[card(3, 9), 1], [2]]), card(3, 9), undefined, next));
  assert.throws(() => play(held([[1], [card(0, 9)]]), card(0, 9), undefined, next));
});

test("a mask asks for a shape, and only that shape or another mask answers", () => {
  assert.throws(() => play(held([[mask, 1], [2]]), mask, undefined, next));
  const { state } = play(held([[mask, 1], [2]]), mask, 3, next);
  assert.deepEqual([card(3, 1), card(0, 4), mask + 1].map((one) => canPlay(state, one)), [true, false, true]);
});

test("each special card does its job", () => {
  const start = (number: number) => play(held([[card(0, number), 40], [41], [42]]), card(0, number), undefined, next).state;
  assert.equal(start(1).turn, 0);
  assert.equal(start(5).turn, 2);
  const market = start(7);
  assert.deepEqual([market.turn, market.hands.map(({ length }) => length)], [0, [1, 2, 2]]);
  const two = start(2);
  assert.deepEqual([two.turn, two.owed, canPlay(two, card(0, 9)), canPlay(two, mask), canPlay(two, card(3, 2))], [1, 2, false, false, true]);
  const picked = draw(two, next).state;
  assert.deepEqual([picked.hands[1].length, picked.owed, picked.turn], [3, 0, 2]);
  const more = play({ ...two, hands: [[40], [card(3, 2), 41], [42]] }, card(3, 2), undefined, next).state;
  assert.deepEqual([more.owed, more.turn], [4, 2]);
});

test("the played cards are shuffled back when the pack runs out", () => {
  const state = draw(held([[1], [2]], { deck: [], pile: [10, 11, 12, card(0, 4)] }), next).state;
  assert.deepEqual([state.hands[0].length, state.deck.length, state.pile], [2, 2, [card(0, 4)]]);
  assert.equal(draw(held([[1], [2]], { deck: [], pile: [3] }), next).state.hands[0].length, 1);
});

test("nobody is sent the pack or another player's cards", () => {
  const state = held([[1, 2], [3, 4]]);
  const seen = table.hide(state, 1);
  assert.deepEqual(seen.hands, [[-1, -1], [3, 4]]);
  assert.ok(seen.deck.every((one) => one === -1));
  const { event } = table.act(state, 0, { kind: "draw" }, next);
  assert.deepEqual(event, { kind: "draw", by: 0, drew: [{ who: 0, count: 1 }] });
});

test("every game ends, and no card is lost or copied", () => {
  for (let i = 0; i < 90; i++) {
    let state = newGame(people(2 + (i % 3)), i % 2 ? 4 : 6, next);
    let moves = 0;
    while (state.phase !== "over") {
      state = table.act(state, state.turn, table.auto(table.hide(state, state.turn), state.turn, next), next).state;
      assert.equal(new Set([...state.hands.flat(), ...state.deck, ...state.pile]).size, size);
      assert.ok(++moves < 3000);
    }
    assert.equal(state.hands[state.turn].length, 0);
  }
});
