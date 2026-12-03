import assert from "node:assert/strict";
import { test } from "node:test";

process.env.SESSION_SECRET ??= "test-session-secret";
const { QUESTIONNAIRE_DAYS, questionnaireToken, readQuestionnaireToken } = await import("./questionnaireLink");

test("a questionnaire link works for its client until it expires", () => {
  const now = Date.UTC(2026, 11, 3);
  const { token, expiresAt } = questionnaireToken("client-1", now);
  assert.deepEqual(readQuestionnaireToken(token, now), { clientId: "client-1" });
  assert.equal(expiresAt.getTime(), now + QUESTIONNAIRE_DAYS * 86400_000);
  assert.deepEqual(readQuestionnaireToken(token, now + (QUESTIONNAIRE_DAYS + 1) * 86400_000), { error: "expired" });
});

test("a changed or made-up link is refused", () => {
  const { token } = questionnaireToken("client-1");
  const [body, sig] = token.split(".");
  const other = Buffer.from(JSON.stringify({ c: "client-2", e: 9999999999 })).toString("base64url");
  assert.deepEqual(readQuestionnaireToken(`${other}.${sig}`), { error: "invalid" });
  assert.deepEqual(readQuestionnaireToken(`${body}.AAAA`), { error: "invalid" });
  assert.deepEqual(readQuestionnaireToken("nonsense"), { error: "invalid" });
});

test("owner-facing wording (Seann, Dec 3)", async () => {
  const { heading, OWNER_INTRO } = await import("./questionnaireLink");
  assert.equal(heading("Sam", "TEST Sample Pizzeria"), "A few quick questions, Sam");
  assert.equal(heading("", "TEST Sample Pizzeria"), "A few quick questions for TEST Sample Pizzeria");
  assert.equal(OWNER_INTRO, "So we can work with the tools you already use, and never ask you to switch. No right or wrong answers, and \"Not sure\" is always fine. About 3 minutes.");
});
