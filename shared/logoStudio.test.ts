import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_LOGO_MODELS, LOGO_PROVIDER_KEY_VARS, capAllows, capMessage, logoModelListSchema, logoSettingsSchema, logoStudioSwitchOn,
} from "./logoStudio";

test("the switch is on only for exactly 'on'", () => {
  assert.equal(logoStudioSwitchOn("on"), true);
  assert.equal(logoStudioSwitchOn(" ON "), true);
  for (const v of [undefined, "", "off", "true", "1", "yes"]) assert.equal(logoStudioSwitchOn(v), false, String(v));
});

test("the starting models pass their own rules, with all three providers on in every round", () => {
  const parsed = logoModelListSchema.safeParse(DEFAULT_LOGO_MODELS);
  assert.ok(parsed.success, parsed.success ? "" : parsed.error.message);
  const on = DEFAULT_LOGO_MODELS.filter(m => m.active);
  assert.deepEqual(new Set(on.map(m => m.provider)), new Set(["openai", "google", "recraft"]));
  // Spec: all three providers work in every round (extra models like Pro Vector can cover fewer).
  for (const provider of ["openai", "google", "recraft"]) {
    for (const round of ["round1", "edit", "final_touch"] as const) {
      assert.ok(on.some(m => m.provider === provider && m.roundTypes.includes(round)), `${provider} in ${round}`);
    }
  }
});

test("key variables are the ones already set on the crm service", () => {
  assert.deepEqual(Object.values(LOGO_PROVIDER_KEY_VARS).sort(), ["GEMINI_API_KEY", "OPENAI_API_KEY", "RECRAFT_API_KEY"]);
});

test("model list rules", () => {
  const base = DEFAULT_LOGO_MODELS[0];
  assert.equal(logoModelListSchema.safeParse([base, { ...base, name: "Copy" }]).success, false, "same model id twice");
  assert.equal(logoModelListSchema.safeParse([{ ...base, modelId: "a b" }]).success, false, "spaces in id");
  assert.equal(logoModelListSchema.safeParse([{ ...base, pricePerImage: 9 }]).success, false, "price too high");
  assert.equal(logoModelListSchema.safeParse([{ ...base, settings: { apiKey: "x" } }]).success, false, "unknown setting");
  const dup = logoModelListSchema.parse([{ ...base, roundTypes: ["round1", "round1"] }]);
  assert.deepEqual(dup[0].roundTypes, ["round1"]);
});

test("daily cap", () => {
  assert.equal(capAllows(9.9, 0.08, 10), true);
  assert.equal(capAllows(9.95, 0.08, 10), false);
  assert.equal(capAllows(0, 0.08, 0), false, "a cap of 0 stops everything");
  assert.match(capMessage(9.95, 0.08, 10), /\$10\.00.*\$9\.95.*\$0\.08/);
  assert.equal(logoSettingsSchema.safeParse({ dailyCap: 10, autoRefundUnhappy: false, freeRounds: 2 }).success, true);
  assert.equal(logoSettingsSchema.safeParse({ dailyCap: -1, autoRefundUnhappy: false, freeRounds: 2 }).success, false);
});
