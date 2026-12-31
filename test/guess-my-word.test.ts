import assert from "node:assert/strict";
import { test } from "node:test";
import { table } from "../src/guess-my-word/online.ts";
import { guess, hideWord, isWord, type Level, newGame } from "../src/guess-my-word/rules.ts";
import { lengths, wordsOf } from "../src/guess-my-word/words.ts";
import { random } from "../src/stage/random.ts";

const next = random(4);
const two = [{ name: "A", bot: false }, { name: "B", bot: false }];
const ready = () => hideWord(hideWord(newGame(two, 5, next), "APPLE"), "TIGER");

test("the word list is clean, with plenty of each length", () => {
  for (const length of lengths) assert.ok(wordsOf(length).length > 150 && wordsOf(length).every((word) => isWord(word, length)));
});

test("words must fit, and the game starts when both are hidden", () => {
  const state = newGame(two, 5, next);
  for (const bad of ["CAT", "APPLES", "AP LE", "apple", "APP1E"]) assert.throws(() => hideWord(state, bad));
  assert.deepEqual([ready().phase, ready().turn, ready().words], ["guess", 0, ["APPLE", "TIGER"]]);
});

test("a right letter turns every copy and guesses again, and a wrong one ends the turn", () => {
  const miss = guess(ready(), "Z").state;
  assert.equal(miss.turn, 1);
  const { state, at } = guess(miss, "P");
  assert.deepEqual([at, state.seen[0], state.turn], [[1, 2], "_PP__", 1]);
  assert.throws(() => guess(state, "P"));
  assert.throws(() => guess(state, "PP"));
});

test("turning over the whole word wins", () => {
  const end = [..."TIGER"].reduce((state, letter) => guess(state, letter).state, ready());
  assert.deepEqual([end.phase, end.turn], ["over", 0]);
});

test("a hidden word is never sent to the other player before the end", () => {
  const { event } = table.act(newGame(two, 5, next), 0, { kind: "hide", word: "APPLE" }, next);
  assert.ok(!JSON.stringify(event).includes("APPLE"));
  assert.deepEqual(table.hide(ready(), 0).words, ["APPLE", ""]);
});

test("the computer finishes every game without seeing the word, even an odd one", () => {
  for (const level of ["easy", "normal", "sharp"] as Level[]) {
    for (let i = 0; i < 40; i++) {
      let state = hideWord(hideWord(newGame(two, 5, next, 0, level), i % 4 ? wordsOf(5)[i] : "XQZJK"), wordsOf(5)[i + 50]);
      while (state.phase !== "over") state = table.act(state, state.turn, table.auto(table.hide(state, state.turn), state.turn, next), next).state;
    }
  }
});
