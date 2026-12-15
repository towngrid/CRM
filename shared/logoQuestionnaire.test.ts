import assert from "node:assert/strict";
import { test } from "node:test";
import { briefAsText, briefFromQuestionnaire, logoQuestionnaireSchema } from "./logoQuestionnaire";

const fernbrook = {
  businessName: "Fernbrook Dog Grooming", industry: "Pet groomers", customers: ["pet_owners", "families"],
  logoType: "icon_name", tagline: "Happy dogs, every visit", feelWords: ["friendly", "caring", "local"],
  colors: ["forest_green", "cream"], colorsAvoid: ["red"], lettering: "rounded", uses: ["website", "embroidery"],
  competitors: ["Paws Plus", ""], references: [{ link: "https://example.com/logo.png", likes: "like", note: "clean lines" }],
};

test("a full Fernbrook answer set is accepted, with defaults filled in", () => {
  const q = logoQuestionnaireSchema.parse(fernbrook);
  assert.equal(q.adventure, "balanced");
  assert.equal(q.shapes, "you_pick");
  assert.deepEqual(q.competitors, ["Paws Plus"]);
});

test("the questionnaire refuses what the screen doesn't allow", () => {
  assert.equal(logoQuestionnaireSchema.safeParse({ ...fernbrook, businessName: "  " }).success, false);
  assert.equal(logoQuestionnaireSchema.safeParse({ ...fernbrook, feelWords: ["fun", "bold", "calm", "fast"] }).success, false);
  assert.equal(logoQuestionnaireSchema.safeParse({ ...fernbrook, colors: ["navy", "teal", "red", "pink"], colorsAvoid: [] }).success, false);
  assert.equal(logoQuestionnaireSchema.safeParse({ ...fernbrook, colors: ["red"], colorsAvoid: ["red"] }).success, false);
  assert.equal(logoQuestionnaireSchema.safeParse({ ...fernbrook, references: [{ link: "javascript:alert(1)", likes: "like" }] }).success, false);
  assert.equal(logoQuestionnaireSchema.safeParse({ ...fernbrook, logoType: "hologram" }).success, false);
});

test("the brief states the exact name, colors with hex, the embroidery rule and never-copy notes", () => {
  const brief = briefFromQuestionnaire(logoQuestionnaireSchema.parse(fernbrook));
  const text = briefAsText(brief);
  assert.match(text, /"Fernbrook Dog Grooming" — spelled exactly like this/);
  assert.match(text, /Forest green \(#2E6B3F\), Cream \(#F3E9D2\)/);
  assert.match(text, /Colors to avoid: Red/);
  assert.match(text, /few colors and bold, simple shapes/);
  assert.match(text, /look different from them, never copy\): Paws Plus/);
  assert.match(text, /for taste only, never copy/);
  assert.match(text, /LOCKED \(keep exactly the same\)\n- nothing yet/);
  assert.match(text, /STILL OPEN: Colors, Lettering, Icon \/ symbol, Layout, Feel/);
});

test("rebuilding the brief after changed answers keeps locks, history and Seann's notes", () => {
  const q = logoQuestionnaireSchema.parse(fernbrook);
  const previous = { ...briefFromQuestionnaire(q), locked: { colors: "green and cream" }, seannNotes: "Owner loves teal", history: [{ at: "x", round: 2, what: "picked B" }] };
  const again = briefFromQuestionnaire({ ...q, tagline: undefined }, previous);
  assert.equal(again.locked.colors, "green and cream");
  assert.equal(again.seannNotes, "Owner loves teal");
  assert.equal(again.history.length, 1);
  assert.match(briefAsText(again), /Tagline: None, just the name/);
});
