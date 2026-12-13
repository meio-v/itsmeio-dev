import assert from "node:assert/strict";
import test from "node:test";
import { awardSquish, createEngine, decayTick, formatCount } from "./squish-score.ts";

test("rapid taps award combo points, then decay to one point per tap", () => {
  const engine = createEngine();
  assert.deepEqual(Array.from({ length: 4 }, () => awardSquish(engine)), [1, 1, 1, 2]);
  assert.equal(engine.totalSquishes, 5);
  for (let tick = 0; tick < 50; tick++) decayTick(engine);
  assert.equal(awardSquish(engine), 1);
  assert.equal(engine.sessionSquishes, 6);
});

test("restored totals preserve scaling and compact display", () => {
  const engine = createEngine();
  engine.totalSquishes = 9_999;
  assert.equal(formatCount(engine.totalSquishes), "9,999");
  assert.equal(awardSquish(engine), 1);
  assert.equal(awardSquish(engine), 100);
  assert.equal(formatCount(engine.totalSquishes), "10.1K");
});
