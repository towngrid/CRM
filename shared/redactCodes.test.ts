import assert from "node:assert/strict";
import { test } from "node:test";
import { CODE_HIDDEN, redactCodes } from "./redactCodes";

test("verification codes are hidden", () => {
  assert.equal(redactCodes("G-482913 is your Google verification code."), `${CODE_HIDDEN} is your Google verification code.`);
  assert.equal(redactCodes("Here's the code: 482913"), `Here's the code: ${CODE_HIDDEN}`);
  assert.equal(redactCodes("Your verification code is 482 913"), `Your verification code is ${CODE_HIDDEN}`);
  assert.equal(redactCodes("PIN 5521"), `PIN ${CODE_HIDDEN}`);
  assert.match(redactCodes("Google texted me 77310, it says one-time passcode"), /\[code hidden\]/);
});

test("ordinary numbers are left alone", () => {
  for (const s of [
    "We're open till 9, call 516-656-7775",
    "Glen Cove, NY 11542",
    "Since 1998 we've served $129 lunches",
    "Order #48213 was delivered",
  ]) assert.equal(redactCodes(s), s);
});

test("empty input is safe", () => {
  assert.equal(redactCodes(""), "");
  assert.equal(redactCodes(null), "");
});
