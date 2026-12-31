import assert from "node:assert/strict";
import { test } from "node:test";
import { compose } from "../src/audio/composer.ts";
import { songs } from "../src/audio/songs.ts";
import { games } from "../src/games.ts";

test("every game has its own song, which loops cleanly and never clips", () => {
  const seen = new Set<string>();
  for (const { id } of games) {
    const { base, lively, rate } = compose(id, 8000);
    for (const track of [base, lively]) {
      for (const side of track) {
        const peak = side.reduce((top, value) => Math.max(top, Math.abs(value)), 0);
        const power = Math.sqrt(side.reduce((sum, value) => sum + value * value, 0) / side.length);
        assert.ok(peak > 0.3 && peak < 0.81 && power > 0.03, `${id} ${peak} ${power}`);
      }
    }
    const seconds = base[0].length / rate;
    assert.ok(seconds > 14 && seconds < 24, `${id} lasts ${seconds}`);
    const { tempo, chords, lead, tune, drums } = songs[id];
    for (const line of Object.values(drums)) assert.equal(line.length, 16);
    assert.ok(tune.every(([when, note]) => when < 128 && note > 60 && note < 95));
    seen.add(JSON.stringify([tempo, chords, lead]));
  }
  assert.equal(seen.size, games.length);
});
