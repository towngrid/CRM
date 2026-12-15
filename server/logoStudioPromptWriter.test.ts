import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_LOGO_MODELS } from "@shared/logoStudio";
import { round1Models, withExactName } from "./logoStudio/promptWriter";

test("every prompt carries the exact business name", () => {
  assert.equal(withExactName('Logo for "Fernbrook Dog Grooming", flat.', "Fernbrook Dog Grooming", 900), 'Logo for "Fernbrook Dog Grooming", flat.');
  const fixed = withExactName("Logo for Fernbrook Grooming, flat.", "Fernbrook Dog Grooming", 900);
  assert.ok(fixed.endsWith('The name must be spelled exactly: "Fernbrook Dog Grooming".'));
  const long = withExactName("x".repeat(2000), "Fernbrook Dog Grooming", 900);
  assert.ok(long.length <= 900 && long.includes("Fernbrook Dog Grooming"));
});

test("round 1 uses the models that are on and ticked for Round 1", () => {
  const models = DEFAULT_LOGO_MODELS.map((m, i) => ({ ...m, id: `m${i}`, sortOrder: i }));
  assert.deepEqual(round1Models(models).map(m => m.name), ["GPT-Image 2.6 Flare", "Nano Banana 3", "Recraft V4.1 Vector"]);
});
