import assert from "node:assert/strict";
import { test } from "node:test";
import { bakeoffFromEvents, parseImageDataUrl } from "./logoStudio/bakeoff";

test("bake-off: uploaded pictures and the latest score per entry", () => {
  const at = (n: number) => new Date(Date.UTC(2026, 11, 15, 12, n));
  const { outside, scores } = bakeoffFromEvents([
    { kind: "outside_added", details: { id: "a", key: "jobs/j/outside/a.png", source: "artlist", label: "Artlist 1" }, at: at(1) },
    { kind: "outside_added", details: { id: "b", key: "jobs/j/outside/b.png", source: "logo_maker", label: "Maker" }, at: at(2) },
    { kind: "bakeoff_scored", details: { entry: "nano", stars: 5, note: "also right" }, at: at(3) },
    { kind: "bakeoff_scored", details: { entry: "a", stars: 2 }, at: at(4) },
    { kind: "bakeoff_scored", details: { entry: "nano", stars: 4 }, at: at(5) },
    { kind: "outside_removed", details: { id: "a" }, at: at(6) },
  ]);
  assert.deepEqual(outside.map(o => o.id), ["b"]);
  assert.equal(scores.nano.stars, 4);
  assert.equal(scores.a, undefined);
});

test("bake-off: only picture uploads are accepted", () => {
  const png = parseImageDataUrl(`data:image/png;base64,${Buffer.from("x").toString("base64")}`);
  assert.equal(typeof png, "object");
  assert.equal(typeof parseImageDataUrl("data:text/html;base64,PGI+"), "string");
  assert.equal(typeof parseImageDataUrl("not a data url"), "string");
});
