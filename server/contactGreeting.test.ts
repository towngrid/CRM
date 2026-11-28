import assert from "node:assert/strict";
import test from "node:test";
import type { Contact, User } from "@shared/schema";
import { replaceTemplateVariables } from "./sendgrid";

// TownGrid greeting rule (PRE-VISIT-RESEARCH.md, Step 6a): the owner's first name only when it is
// "Supported" in the contact's research; otherwise "Hi [Business Name] team,". A first name typed
// on the contact alone is not enough.
const salesperson = { firstName: "Sales", lastName: "Person" } as User;
const supported = { ownerFirstName: "Eliud", ownerStatus: "Supported" };
const contact = { firstName: "Eliud", company: "Curly Tails", research: supported } as unknown as Contact;
const render = (template: string, overrides: Partial<Contact> = {}) =>
  replaceTemplateVariables(template, { ...contact, ...overrides } as Contact, salesperson);

test("a mixed group: the owner's name only when Supported, otherwise the business team", () => {
  const recipients: Partial<Contact>[] = [
    {},
    { research: { ownerFirstName: "Eliud", ownerStatus: "Suggested" } } as any,
    { research: { ownerFirstName: "Eliud", ownerStatus: "Not confirmed" } } as any,
    { research: null } as any,
    { research: { ownerFirstName: " ", ownerStatus: "Supported" } } as any,
  ];
  const expected = ["Hi Eliud,", "Hi Curly Tails team,", "Hi Curly Tails team,", "Hi Curly Tails team,", "Hi Curly Tails team,"];
  for (const template of ["[Contact_Greeting]", "Hi [Contact_First_Name],"]) {
    assert.deepEqual(recipients.map(recipient => render(template, recipient)), expected);
  }
});

test("a first name typed on the contact without Supported research is not used", () => {
  assert.equal(render("[Contact_Greeting]", { firstName: "Pat", research: null } as any), "Hi Curly Tails team,");
});

test("saved greetings support leading whitespace, HTML and formatted name tokens", () => {
  for (const template of [
    "\n Hi [Contact_First_Name],\n\nWelcome.",
    "<p>Hi [Contact_First_Name],</p><p>Welcome.</p>",
    "<p>Hi <strong>[Contact_First_Name]</strong>,</p>",
    "<div><p>Hi&nbsp;[Contact_First_Name],</p></div>",
  ]) {
    assert.equal(render(template, { research: null } as any), template.replace("[Contact_First_Name]", "Curly Tails team"));
    assert.equal(render(template), template.replace("[Contact_First_Name]", "Eliud"));
  }
});

test("first-name tokens outside the opening salutation use the business name unless Supported", () => {
  assert.equal(render("A question for [Contact_First_Name] about [Business_Name]", { research: null } as any),
    "A question for Curly Tails about Curly Tails");
  assert.equal(render("Hi [Contact_First_Name],\n[Contact_First_Name] at [Business_Name].", { research: null } as any),
    "Hi Curly Tails team,\nCurly Tails at Curly Tails.");
});

test("subjects that open with the name use the same rule", () => {
  const subject = "[Contact_First_Name], are you on Google Maps yet?";
  const suffix = ", are you on Google Maps yet?";
  assert.equal(render(subject), `Eliud${suffix}`);
  assert.equal(render(subject, { research: null } as any), `Curly Tails team${suffix}`);
  assert.equal(render(subject, { research: null, company: null } as any), `Hello${suffix}`);
});

test("missing business and owner names produce a neutral greeting", () => {
  for (const template of ["[Contact_Greeting]", "Hi [Contact_First_Name],"]) {
    assert.equal(render(template, { research: null, company: null } as any), "Hi there,");
    assert.equal(render(template, { research: null, company: " " } as any), "Hi there,");
  }
});

test("greetings do not change contact records or replace manually written names", () => {
  const before = { ...contact };
  assert.equal(render("Hi Pat,\nYour shop is [Business_Name]."), "Hi Pat,\nYour shop is Curly Tails.");
  assert.equal(render("[Contact_Greeting]"), "Hi Eliud,");
  assert.deepEqual(contact, before);
});
