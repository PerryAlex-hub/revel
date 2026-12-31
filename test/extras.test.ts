import assert from "node:assert/strict";
import { test } from "node:test";
import { compose } from "../src/audio/composer.ts";
import { newTally, result } from "../src/ludo/tally.ts";
import { levelOf, newProfile, pointsFor, reward } from "../src/profile.ts";

test("the music loops cleanly and never clips", () => {
  const { rate, base, lively } = compose("ludo");
  for (const track of [base, lively]) {
    for (const side of track) {
      let [peak, power, jump] = [0, 0, 0];
      side.forEach((value, i) => {
        peak = Math.max(peak, Math.abs(value));
        power += value * value;
        if (i > 0) jump = Math.max(jump, Math.abs(value - side[i - 1]));
      });
      assert.ok(peak <= 0.81 && peak > 0.3);
      assert.ok(Math.sqrt(power / side.length) > 0.03);
      assert.ok(Math.abs(side[0] - side.at(-1)!) <= jump);
    }
  }
  assert.ok(Math.abs(base[0].length / rate - 18.46) < 0.01);
  assert.equal(base[0].length, lively[0].length);
});

test("levels need more points each time", () => {
  assert.deepEqual([0, 99, 100, 299, 300, 1000].map(levelOf), [1, 1, 2, 2, 3, 5]);
  assert.equal(levelOf(pointsFor(9)), 9);
});

test("winning gives points, badges and unlocks, once each", () => {
  const first = reward(newProfile(), result({ ...newTally(), knockOuts: 3, home: 8 }, true, 1));
  assert.equal(first.reward.points, 119);
  assert.deepEqual(first.reward.badges, ["first", "hunter", "untouched"]);
  assert.deepEqual(first.reward.unlocked, ["Clay", "Satin"]);
  const second = reward(first.profile, result({ ...newTally(), knockOuts: 3 }, false, 1));
  assert.deepEqual(second.reward.badges, []);
  assert.equal(second.profile.streak, 0);
  assert.equal(second.profile.wins, 1);
});
