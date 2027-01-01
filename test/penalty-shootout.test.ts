import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseDive, chooseShot } from "../src/penalty-shootout/bot.ts";
import { ballSize, bar, fairDive, fairShot, far, fly, half, judge, type Shot } from "../src/penalty-shootout/flight.ts";
import { table } from "../src/penalty-shootout/online.ts";
import { dive, goals, type Level, newGame, shoot, type State, sudden, winner } from "../src/penalty-shootout/rules.ts";
import { random } from "../src/stage/random.ts";

const two = [{ name: "A", bot: false }, { name: "B", bot: false }];
const steady = () => 0.5;
const at = (x: number, y: number, power = 0.5): Shot => ({ x, y, curve: 0, power });
const away = { x: 3, y: 0.4 };
const kick = (state: State, scores: boolean) => shoot(dive(state, scores ? away : { x: -2.5, y: 0.5 }), at(-2.5, 0.5), steady).state;
const play = (marks: string, most = 5) => [...marks].reduce((state, mark) => kick(state, mark === "x"), newGame(two, most));

test("a shot is a goal, a save, off the post or wide", () => {
  assert.equal(judge(at(-2.5, 0.5), away), "goal");
  assert.equal(judge(at(2.6, 0.5), away), "saved");
  assert.equal(judge(at(-half - 0.05, 1), away), "post");
  assert.equal(judge(at(0, bar + 0.05), away), "post");
  assert.equal(judge(at(-half - 0.5, 1), away), "wide");
  assert.equal(judge(at(0, bar + 0.5), { x: 0, y: 2 }), "wide");
});

test("a faster shot is harder to reach, but lands further from the aim", () => {
  const dived = { x: 1.6, y: 0.5 };
  assert.equal(judge(at(2.75, 0.5, 0), dived), "saved");
  assert.equal(judge(at(2.75, 0.5, 1), dived), "goal");
  const miss = (power: number) => Math.abs(shoot(dive(newGame(two, 5), away), at(-2, 1, power), () => 1).kick.shot.x + 2);
  assert.ok(miss(1) > miss(0.3) + 0.4);
});

test("the ball flies to the goal line and never goes under the grass", () => {
  for (const [shot, dived] of [[at(-2.5, 0.5), away], [at(2.6, 0.5), away], [at(half + 0.05, 1), away], [at(0, 4), away]] as const) {
    const { steps, meets } = fly({ ...shot, curve: 0.8 }, dived, judge(shot, dived));
    const [x, y, z] = steps[meets];
    assert.ok(Math.abs(x - shot.x) + Math.abs(y - shot.y) + Math.abs(z - far) < 1e-9);
    assert.ok(steps.every((place) => place.every(Number.isFinite) && place[1] >= ballSize));
  }
});

test("the shootout stops as soon as one side can't catch up", () => {
  assert.equal(play("xoxox").phase, "dive");
  const early = play("xoxoxo");
  assert.deepEqual([early.phase, winner(early), early.kicks.length], ["over", 0, 6]);
  assert.equal(play("ox", 3).phase, "dive");
  assert.equal(play("oxox", 3).phase, "over");
});

test("a level shootout goes to sudden death, and both sides always get a kick", () => {
  const level = play("xxxxxx", 3);
  assert.ok(sudden(level));
  assert.equal(level.phase, "dive");
  const ahead = kick(level, true);
  assert.equal(ahead.phase, "dive");
  assert.equal(kick(ahead, true).phase, "dive");
  const over = kick(ahead, false);
  assert.deepEqual([over.phase, winner(over), goals(over, 0), goals(over, 1)], ["over", 0, 4, 3]);
});

test("the kicker never receives the keeper's choice, and nonsense is made fair", () => {
  const state = dive(newGame(two, 5), away);
  assert.equal(table.hide(state, 0).dive, undefined);
  assert.deepEqual(table.hide(state, 1).dive, away);
  const { event } = table.act(newGame(two, 5), 1, { kind: "dive", spot: away }, steady);
  assert.deepEqual(event, { kind: "dive", by: 1 });
  assert.throws(() => table.act(newGame(two, 5), 0, { kind: "shoot", shot: at(0, 1) }, steady));
  assert.throws(() => table.act(state, 0, { kind: "dive", spot: away }, steady));
  assert.deepEqual(fairDive({ x: 99, y: Number.NaN }), { x: 3.3, y: 0.3 });
  assert.deepEqual(fairShot({ x: -99, y: Infinity, curve: 7 }), { x: -6, y: ballSize, curve: 1, power: 0 });
});

test("the computer finishes every game, and the sharp one learns where you shoot", () => {
  const next = random(9);
  const scoring = (level: Level) => {
    let [taken, scored] = [0, 0];
    for (let i = 0; i < 400; i++) {
      let state = newGame(two, 5, 0, level);
      while (state.phase !== "over") {
        const shot = state.turn === 0 ? at(2.8, 0.5) : chooseShot(state, next);
        state = state.phase === "dive" ? dive(state, chooseDive(state, next)) : shoot(state, shot, next).state;
      }
      taken += state.kicks.filter(({ by }) => by === 0).length;
      scored += goals(state, 0);
    }
    return scored / taken;
  };
  assert.ok(scoring("easy") > scoring("sharp") + 0.15);
});
