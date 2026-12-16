import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_LOGO_MODELS } from "@shared/logoStudio";
import type { LivingBrief } from "@shared/logoQuestionnaire";
import { editModels } from "./logoStudio/promptWriter";
import { qaVerdict, type QaAnswer } from "./logoStudio/qa";
import { briefAfterPick, checkLockIn, estimateConcepts } from "./logoStudio/rounds";
import { hexToRgb, recraftGenerationBody } from "./logoStudio/providers/recraft";

const models = DEFAULT_LOGO_MODELS.map((m, i) => ({ ...m, id: `m${i}`, sortOrder: i }));
const brief: LivingBrief = { version: 1, facts: [], locked: {}, history: [] };
const good: QaAnswer = {
  name_seen: "Fernbrook Dog Grooming", name_exact: true, avoid_ok: true, locked_kept: true, readable_64: true, readable_32: false,
  one_color_ok: true, lookalike: false, problems: [], description: { colors: "green", lettering: "rounded", icon: "dog", layout: "icon left", feel: "friendly" },
};

test("QA: a wrong name fails; hard to read at 32 px is only a warning", () => {
  assert.deepEqual(qaVerdict(good).pass, true);
  assert.equal(qaVerdict(good).warnings.length, 1);
  const bad = qaVerdict({ ...good, name_exact: false, lookalike: true });
  assert.equal(bad.pass, false);
  assert.equal(bad.failed.length, 2);
});

test("lock-in check: needed from round 2 on, only for items not locked yet", () => {
  assert.equal(checkLockIn(1, {}, undefined), null);
  assert.match(checkLockIn(2, {}, { colors: { answer: "yes" } }) ?? "", /Lettering/);
  const all = { colors: { answer: "yes" as const }, lettering: { answer: "yes" as const }, icon: { answer: "not_yet" as const }, layout: { answer: "yes" as const }, feel: { answer: "yes" as const } };
  assert.equal(checkLockIn(2, {}, all), null);
  assert.equal(checkLockIn(3, { colors: "green" }, { ...all, colors: undefined }), null);
});

test("a Yes locks the item with Claude's description; the pick goes into the history", () => {
  const next = briefAfterPick(brief, {
    round: 2, modelName: "Nano Banana 3", direction: "Paw print", description: good.description,
    lockIn: { colors: { answer: "yes" }, icon: { answer: "not_yet", whatsOff: "too busy" } }, comment: "smaller paw",
  });
  assert.equal(next.locked.colors, "green");
  assert.equal(next.locked.icon, undefined);
  assert.match(next.history[0].what, /Locked: Colors.*Not yet: Icon \/ symbol \(what's off: too busy\).*smaller paw/);
});

test("rounds 2–5 use the edit models but never Flash", () => {
  assert.deepEqual(editModels(models).map(m => m.name), ["GPT-Image 2.6 Flare", "Nano Banana 3", "Recraft V4.1 Vector"]);
  const e = estimateConcepts(editModels(models), true);
  assert.ok(e.typical > 0.2 && e.max > e.typical);
});

test("Recraft gets the pick as a style reference and the locked colors", () => {
  const model = models.find(m => m.modelId === "recraftv4_1_vector")!;
  const body = recraftGenerationBody({
    model, prompt: "logo", styleReference: { bytes: Buffer.from("png"), mime: "image/png" }, styleMatch: "precise", colors: ["#2E6B3F"],
  }) as any;
  assert.match(body.style_reference_urls[0], /^data:image\/png;base64,/);
  assert.equal(body.style_match, "precise");
  assert.deepEqual(body.controls, { colors: [{ rgb: [46, 107, 63] }], background_color: { rgb: [255, 255, 255] } });
  assert.deepEqual(hexToRgb("#F3E9D2"), [243, 233, 210]);
  assert.equal(recraftGenerationBody({ model, prompt: "logo" }).controls, undefined);
});

test("Final redraw: when it can start, its models and estimate", async () => {
  const { redrawBlocker, estimateRedraw } = await import("./logoStudio/rounds");
  const { redrawModels, redrawHistoryText } = await import("./logoStudio/promptWriter");
  const done = (n: number, picked: string | null, kind = "edit") => ({ roundNumber: n, kind, status: "done", pickedConceptId: picked });
  const five = [done(1, "a", "round1"), done(2, "b"), done(3, "c"), done(4, "d")];
  assert.match(redrawBlocker("rounds_3_5", five)!, /after round 5/);
  assert.match(redrawBlocker("rounds_3_5", [...five, done(5, null)])!, /Pick a favorite/);
  assert.equal(redrawBlocker("rounds_3_5", [...five, done(5, "e")]), null);
  assert.match(redrawBlocker("approved", [...five, done(5, "e")])!, /already approved/);
  assert.match(redrawBlocker("final_redraw", [...five, done(5, "e"), done(6, null, "redraw")])!, /one per job/);

  const chosen = redrawModels(models);
  assert.deepEqual(chosen.map(m => m.modelId).sort(), ["gemini-nano-banana-3", "gpt-image-2.6-flare", "recraftv4_1_pro_vector"]);
  const est = estimateRedraw(chosen);
  assert.ok(est.typical >= 0.3 && est.typical <= 0.7, `typical ${est.typical}`);
  assert.ok(est.max >= est.typical);

  const text = redrawHistoryText([{ round: 2, pickModel: "Nano Banana 3", pickDirection: "Cream face.", lockIn: { icon: { answer: "not_yet", whatsOff: "ears cream" } }, comment: "fill the D", claudeNote: "green drifted" }]);
  assert.match(text, /Round 2: picked Nano Banana 3 \(Cream face\)\./);
  assert.match(text, /icon: not yet \(what's off: ears cream\)/);
  assert.match(text, /fill the D/);
  assert.match(text, /green drifted/);
});
