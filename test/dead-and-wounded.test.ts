import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseGuess, possible } from "../src/dead-and-wounded/bot.ts";
import { answer, guess, isCode, keepSecret, type Level, newGame, nextRound, randomCode } from "../src/dead-and-wounded/rules.ts";
import { matchOver, noLimit } from "../src/play/match.ts";
import { random } from "../src/stage/random.ts";

test("dead means the right place, wounded means the wrong place", () => {
  assert.deepEqual(answer([4, 0, 7, 2], [4, 7, 2, 0]), { dead: 1, wounded: 3 });
  assert.deepEqual(answer([4, 0, 7, 2], [4, 0, 7, 2]), { dead: 4, wounded: 0 });
  assert.deepEqual(answer([4, 0, 7, 2], [1, 3, 5, 6]), { dead: 0, wounded: 0 });
  assert.deepEqual(answer([4, 0, 7, 2], [0, 4, 2, 7]), { dead: 0, wounded: 4 });
});

test("a number needs different digits and the right length", () => {
  assert.ok(isCode([0, 1, 2, 3], 4));
  for (const code of [[1, 1, 2, 3], [1, 2, 3], [1, 2, 3, 10], [1, 2, 3, -1], [1, 2, 3, 4.5]]) assert.ok(!isCode(code, 4));
  const next = random(5);
  for (let i = 0; i < 500; i++) assert.ok(isCode(randomCode(4, next), 4));
});

test("two friends hide their numbers, then take turns until one is cracked", () => {
  let state = newGame([{ name: "A" }, { name: "B" }], 4, random(1), 1);
  assert.throws(() => guess(state, [1, 2, 3, 4]));
  state = keepSecret(state, [1, 2, 3, 4]);
  assert.deepEqual([state.phase, state.turn], ["secret", 1]);
  assert.throws(() => keepSecret(state, [1, 1, 3, 4]));
  state = keepSecret(state, [5, 6, 7, 8]);
  assert.deepEqual([state.phase, state.turn], ["guess", 1]);
  state = guess(state, [1, 2, 4, 9]);
  assert.deepEqual(state.players[1].guesses, [{ code: [1, 2, 4, 9], dead: 2, wounded: 1 }]);
  assert.equal(state.turn, 0);
  state = guess(state, [5, 6, 7, 8]);
  assert.deepEqual([state.phase, state.turn], ["over", 0]);
  assert.throws(() => guess(state, [1, 2, 3, 4]));
});

test("rounds add up until someone wins the match, then the score starts again", () => {
  const win = (state: ReturnType<typeof newGame>, who: number) => {
    let playing = keepSecret(keepSecret(state, [1, 2, 3]), [4, 5, 6]);
    if (playing.turn !== who) playing = guess(playing, [7, 8, 9]);
    return guess(playing, who === 0 ? [4, 5, 6] : [1, 2, 3]);
  };
  const two = [{ name: "A" }, { name: "B" }];
  const play = (target: number) => [0, 1, 0].reduce((state, who, i) => win(i ? nextRound(state, random(i)) : state, who), newGame(two, 3, random(1), 0, target));
  const near = play(3);
  assert.deepEqual([near.wins, matchOver(near), near.starter], [[2, 1], false, 0]);
  const end = win(nextRound(near, random(4)), 0);
  assert.deepEqual([end.wins, matchOver(end), nextRound(end, random(5)).wins], [[3, 1], true, [0, 0]]);
  const long = win(nextRound(play(noLimit), random(4)), 0);
  assert.deepEqual([long.wins, matchOver(long), nextRound(long, random(5)).wins], [[3, 1], false, [3, 1]]);
});

test("the computer hides its own number and only you are asked for one", () => {
  const state = newGame([{ name: "You" }, { name: "Zainab", bot: "normal" }], 3, random(2));
  assert.ok(isCode(state.players[1].secret, 3));
  assert.equal(keepSecret(state, [1, 2, 3]).phase, "guess");
});

test("the real number is never ruled out", () => {
  const next = random(9);
  for (let round = 0; round < 25; round++) {
    const secret = randomCode(4, next);
    const guesses = Array.from({ length: 4 }, () => randomCode(4, next)).map((code) => ({ code, ...answer(secret, code) }));
    assert.ok(possible(guesses, 4).some((code) => code.join() === secret.join()));
  }
});

test("each level cracks the number, and a higher level needs fewer guesses", () => {
  const average = (level: Level) => {
    const next = random(77);
    let total = 0;
    for (let round = 0; round < 60; round++) {
      const secret = randomCode(4, next);
      const guesses = [];
      while (guesses.at(-1)?.dead !== 4) {
        const code = chooseGuess(guesses, 4, level, next);
        assert.ok(isCode(code, 4));
        guesses.push({ code, ...answer(secret, code) });
        assert.ok(guesses.length < 60);
      }
      total += guesses.length;
    }
    return total / 60;
  };
  const [easy, normal, sharp] = [average("easy"), average("normal"), average("sharp")];
  console.log({ easy, normal, sharp });
  assert.ok(easy > normal + 1 && normal > sharp);
});
