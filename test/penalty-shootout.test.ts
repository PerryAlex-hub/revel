import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseDive, chooseShot } from "../src/penalty-shootout/bot.ts";
import { ballSize, bar, diveTo, fairDive, fairShot, far, fly, half, judge, type Shot } from "../src/penalty-shootout/flight.ts";
import { table } from "../src/penalty-shootout/online.ts";
import { dive, goals, type Level, newGame, shoot, type State, sudden, winner } from "../src/penalty-shootout/rules.ts";
import { bendOf } from "../src/penalty-shootout/stroke.ts";
import { random } from "../src/stage/random.ts";

const two = [{ name: "A", bot: false }, { name: "B", bot: false }];
const steady = () => 0.5;
const at = (x: number, y: number, power = 0.5): Shot => ({ x, y, curve: 0, power });
const away = { x: 3, y: 0.4, when: 0, from: 0 };
const kick = (state: State, scores: boolean) => dive(shoot(state, at(-2.5, 0.5), steady).state, scores ? away : { x: -2.5, y: 0.5, when: 0, from: 0 }).state;
const play = (marks: string, most = 5) => [...marks].reduce((state, mark) => kick(state, mark === "x"), newGame(two, most));

test("a shot is a goal, a save, off the post or wide", () => {
  assert.equal(judge(at(-2.5, 0.5), away), "goal");
  assert.equal(judge(at(2.6, 0.5), away), "saved");
  assert.equal(judge(at(-half - 0.05, 1), away), "post");
  assert.equal(judge(at(0, bar + 0.05), away), "post");
  assert.equal(judge(at(-half - 0.5, 1), away), "wide");
  assert.equal(judge(at(0, bar + 0.5), { x: 0, y: 2, when: 0, from: 0 }), "wide");
});

test("a faster shot is harder to reach, but lands further from the aim", () => {
  const dived = { x: 2.1, y: 0.5, when: 0, from: 0 };
  assert.equal(judge(at(2.75, 0.5, 0), dived), "saved");
  assert.equal(judge(at(2.75, 0.5, 1), dived), "goal");
  const miss = (power: number) => Math.abs(shoot(newGame(two, 5), at(-2, 1, power), () => 1).shot.x + 2);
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
  assert.equal(play("xoxox").phase, "shoot");
  const early = play("xoxoxo");
  assert.deepEqual([early.phase, winner(early), early.kicks.length], ["over", 0, 6]);
  assert.equal(play("ox", 3).phase, "shoot");
  assert.equal(play("oxox", 3).phase, "over");
});

test("a level shootout goes to sudden death, and both sides always get a kick", () => {
  const level = play("xxxxxx", 3);
  assert.ok(sudden(level));
  assert.equal(level.phase, "shoot");
  const ahead = kick(level, true);
  assert.equal(ahead.phase, "shoot");
  assert.equal(kick(ahead, true).phase, "shoot");
  const over = kick(ahead, false);
  assert.deepEqual([over.phase, winner(over), goals(over, 0), goals(over, 1)], ["over", 0, 4, 3]);
});

test("the kicker shoots, then the keeper dives, and nonsense is made fair", () => {
  const first = newGame(two, 5);
  const { state, event } = table.act(first, 0, { kind: "shoot", shot: at(0, 1) }, steady);
  assert.deepEqual([state.phase, state.turn, event.kind], ["dive", 1, "shoot"]);
  assert.equal(table.act(state, 1, { kind: "dive", dive: { x: 0, y: 1, when: 0, from: 0 } }, steady).state.turn, 1);
  assert.throws(() => table.act(first, 1, { kind: "shoot", shot: at(0, 1) }, steady));
  assert.throws(() => table.act(first, 0, { kind: "dive", dive: away }, steady));
  assert.throws(() => table.act(state, 1, { kind: "shoot", shot: at(0, 1) }, steady));
  assert.deepEqual(fairDive({ x: 99, y: Number.NaN, when: -4, from: 0 }), { x: 3, y: 0.3, when: 0, from: 0 });
  assert.deepEqual(fairShot({ x: -99, y: Infinity, curve: 7 }), { x: -6, y: ballSize, curve: 1, power: 0 });
});

test("a keeper who dives the right way too late doesn't reach the ball", () => {
  const corner = at(2.8, 0.5);
  const dived = (when: number) => judge(corner, { ...diveTo(0), when, from: 0 });
  assert.deepEqual([0, 0.3, 0.9, 1].map(dived), ["saved", "saved", "goal", "goal"]);
  assert.equal(judge(at(-2.8, 0.5), { ...diveTo(0), when: 0, from: 0 }), "goal");
  assert.equal(judge(at(0.2, 1), { x: 0, y: 1, when: 1, from: 0 }), "saved");
});

test("a keeper who has moved reaches that side sooner, but leaves the other side open", () => {
  const dived = (x: number, from: number) => judge(at(x, 0.5), fairDive({ ...diveTo(x > 0 ? 0 : Math.PI, from), when: 0.75, from }));
  assert.deepEqual([dived(3, 0), dived(3, 1.5), dived(-3, 1.5)], ["goal", "saved", "goal"]);
  assert.equal(fairDive({ x: -3.5, y: 1, when: 0, from: 2 }).x, -1);
  assert.equal(fairDive({ x: 0, y: 1, when: 0, from: 50 }).from, 2.8);
});

test("the ball bends the way the finger drew it, and a straight line stays straight", () => {
  const drawn = (bow: number, wobble = 0) => bendOf(Array.from({ length: 13 }, (_, i) => ({ x: 100 + 40 * (i / 12) + Math.sin((i / 12) * Math.PI) * bow + (i % 2) * wobble, y: 600 - i * 20, time: i * 16 })));
  assert.equal(drawn(0), 0);
  assert.equal(drawn(0, 6), 0);
  assert.ok(drawn(50) > 0.3 && drawn(-50) < -0.3);
  assert.ok(Math.abs(drawn(90)) > Math.abs(drawn(50)));
  assert.equal(bendOf([{ x: 1, y: 1, time: 0 }]), 0);
});

test("the computer finishes every game, and the sharp one learns where you shoot", () => {
  const next = random(9);
  const scoring = (level: Level) => {
    let [taken, scored] = [0, 0];
    for (let i = 0; i < 400; i++) {
      let state = newGame(two, 5, 0, level);
      while (state.phase !== "over") {
        const shot = state.turn === 0 ? at(2.8, 0.5) : chooseShot(state, next);
        state = (state.phase === "dive" ? dive(state, chooseDive(state, next)) : shoot(state, shot, next)).state;
      }
      taken += state.kicks.filter(({ by }) => by === 0).length;
      scored += goals(state, 0);
    }
    return scored / taken;
  };
  assert.ok(scoring("easy") > scoring("sharp") + 0.15);
});
