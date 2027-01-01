import assert from "node:assert/strict";
import { test } from "node:test";
import type { GameName } from "../src/games.ts";
import { act, begin, finished, newRoom, sit, tables } from "../src/online/room.ts";
import { matchOver, noLimit, unfinished, winsOf } from "../src/play/match.ts";
import { random } from "../src/stage/random.ts";

type Any = { turn: number; phase: string; players: unknown[]; wins?: number[]; target?: number };

for (const game of ["four-in-a-row", "guess-my-word", "police-and-thief", "dead-and-wounded"] as GameName[]) {
  test(`${game} counts rounds until someone wins the match`, () => {
    const next = random(8);
    const room = newRoom("ABCDE", game, {});
    for (const name of ["a", "b"]) sit(room, name, name);
    assert.equal(room.options.target, 3);
    for (let rounds = 0, before = 0; ; rounds++) {
      begin(room, next, 0);
      assert.equal(winsOf(room.state as Any).reduce((sum, count) => sum + count), before);
      while (!finished(room)) {
        const [who] = tables[game].waiting(room.state);
        act(room, who, room.count, tables[game].auto(room.state, who, next), next, 0);
      }
      const state = room.state as Any;
      const total = winsOf(state).reduce((sum, count) => sum + count);
      assert.ok(total - before <= 1);
      before = total;
      assert.equal(unfinished(state), !matchOver(state));
      if (!matchOver(state)) continue;
      assert.equal(Math.max(...winsOf(state)), 3);
      begin(room, next, 0);
      assert.deepEqual(winsOf(room.state as Any), [0, 0]);
      break;
    }
  });
}

test("a match with no limit never ends, and a game without rounds is not kept when it is over", () => {
  assert.ok(unfinished({ players: [1, 2], phase: "over", wins: [40, 2], target: noLimit }));
  assert.ok(!unfinished({ players: [1, 2], phase: "over" }));
});
