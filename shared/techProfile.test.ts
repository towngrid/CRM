import assert from "node:assert/strict";
import { test } from "node:test";
import { TECH_QUESTIONS, accessFlags, cleanTechAnswers, clientNeeds, questionApplies } from "./techProfile";

test("16 questions, worded as in docs/TECH-QUESTIONNAIRE.md", () => {
  assert.equal(TECH_QUESTIONS.length, 16);
  assert.deepEqual(TECH_QUESTIONS.map(q => q.n), Array.from({ length: 16 }, (_, i) => i + 1));
  assert.equal(TECH_QUESTIONS[9].label, "Who set up and manages your Google listing, Facebook and Instagram?");
  assert.deepEqual(TECH_QUESTIONS[8].options, ["Me", "My web person", "Not sure"]);
  assert.equal(TECH_QUESTIONS[14].kind, "text");
});

test("access flags: 8–10 answered Not sure, My web person, An employee or Someone else", () => {
  assert.deepEqual(accessFlags({ answers: { siteLogin: "Me", domainOwner: "Me", listingsManager: "Me" } }), []);
  const flags = accessFlags({ answers: { siteLogin: "My web person", domainOwner: "Not sure", listingsManager: "Someone else" } });
  assert.deepEqual(flags.map(f => f.n), [8, 9, 10]);
  assert.deepEqual(accessFlags({ answers: { listingsManager: "An employee" } }).map(f => f.answer), ["An employee"]);
  assert.deepEqual(accessFlags(null), []);
});

test("skips: no website skips 7–9 (and their flags); 14 only when 13 isn't No", () => {
  const noSite = { siteBuiltBy: "No website", siteLogin: "Not sure" };
  assert.equal(questionApplies(TECH_QUESTIONS[7], noSite), false);
  assert.equal(questionApplies(TECH_QUESTIONS[9], noSite), true, "question 10 is always asked");
  assert.deepEqual(accessFlags({ answers: noSite }), []);
  assert.equal(questionApplies(TECH_QUESTIONS[13], { ads: ["No"] }), false);
  assert.equal(questionApplies(TECH_QUESTIONS[13], { ads: ["Google Ads"] }), true);
});

test("only known questions and allowed choices are saved", () => {
  const a = cleanTechAnswers({
    email: "Gmail", documents: "Notepad", aiTools: ["ChatGPT", "Claude", "Bogus"], password: "hunter2", headache: "  My hours are wrong on Google ",
  });
  assert.deepEqual(a, { email: "Gmail", aiTools: ["ChatGPT", "Claude"], headache: "My hours are wrong on Google" });
});

test("client needs come from 15 and 16", () => {
  assert.deepEqual(clientNeeds({ answers: { headache: "Facebook keeps logging me out", wish: "Take bookings online" } }),
    { headache: "Facebook keeps logging me out", wish: "Take bookings online" });
  assert.deepEqual(clientNeeds(null), { headache: "", wish: "" });
});
