import assert from "node:assert/strict";
import { test } from "node:test";
import { bakeoffFromEvents } from "./logoStudio/bakeoff";

test("bake-off: the latest score per concept counts", () => {
  const at = (n: number) => new Date(Date.UTC(2026, 11, 15, 12, n));
  const { scores } = bakeoffFromEvents([
    { details: { entry: "nano", stars: 5, note: "also right" }, at: at(1) },
    { details: { entry: "gpt", stars: 5 }, at: at(2) },
    { details: { entry: "nano", stars: 4 }, at: at(3) },
  ]);
  assert.equal(scores.nano.stars, 4);
  assert.equal(scores.nano.note, null);
  assert.equal(scores.gpt.stars, 5);
});
