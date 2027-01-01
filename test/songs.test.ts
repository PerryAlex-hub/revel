import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { test } from "node:test";
import { compose } from "../src/audio/composer.ts";
import { isRecorded, recordingOf } from "../src/audio/recorded.ts";
import { songs } from "../src/audio/songs.ts";
import { games } from "../src/games.ts";

test("every game has its own song, which loops cleanly and never clips", () => {
  const seen = new Set<string>();
  for (const { id } of games) {
    if (isRecorded(id)) {
      const { base, lively, bars, livelyBars, tempo } = recordingOf(id);
      assert.equal(bars % livelyBars, 0);
      for (const [file, long, kbps] of [[base, bars, 96], [lively, livelyBars, 64]] as const) {
        const seconds = (statSync(file).size * 8) / (kbps * 1000);
        assert.ok(seconds > (long * 240) / tempo + 0.3, `${id} is ${seconds} seconds long`);
      }
      seen.add(id);
      continue;
    }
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
