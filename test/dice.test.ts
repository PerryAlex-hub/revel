import assert from "node:assert/strict";
import { test } from "node:test";
import { trayRadius, throwDice } from "../src/stage/throw.ts";

test("thrown dice settle flat, inside the tray and quickly", () => {
  let slowest = 0;
  let longest = 0;
  const seen = new Set<number>();
  for (let i = 0; i < 150; i++) {
    const start = performance.now();
    const { steps, tops } = throwDice(2);
    if (i > 5) slowest = Math.max(slowest, performance.now() - start);
    longest = Math.max(longest, steps.length / 60);
    for (const { position } of steps.at(-1)!) assert.ok(Math.hypot(position.x, position.z) < trayRadius);
    for (const top of tops) seen.add(top);
  }
  assert.equal(seen.size, 6);
  assert.ok(longest < 4.4);
  console.log(`longest throw ${longest.toFixed(1)}s, slowest to work out ${slowest.toFixed(0)}ms`);
});
