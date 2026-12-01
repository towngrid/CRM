// Outreach email: build the message and send it through Gmail (seann@towngrid.contact).
// Step 6a builds and checks the message; Step 6b sends it through the Gmail API (gmail.ts).
// Never Brevo (LEAD-FINDER-SPEC Step 6).
import type { Contact, EmailSequence, User } from "@shared/schema";
import { dailyLimit, outreachFooter, sendBlocker } from "@shared/outreach";
import { email1Version, fillOutreachTokens, pickVersionSection } from "@shared/outreachEmails";
import { getAppUrl, isOutreachSendingEnabled } from "../appConfig";
import { replaceTemplateVariables } from "../sendgrid";
import { getOutreachSettings, isSuppressed, unsubscribeUrl } from "./safety";
import { sentToday } from "./routes";

export interface ComposedEmail { to: string; subject: string; body: string; unsubscribeUrl: string; fromName?: string }

/**
 * The email's text for one contact: email 1 picks its version (A–E) by lead type, then the TownGrid
 * values (town, industry, finding, site word, closing line) and the usual ones (greeting, business,
 * your name) are filled in. `missing` lists anything that couldn't be filled; such an email is held.
 */
export function renderSequenceText(input: {
  contact: Contact; salesperson: User; sequence: Pick<EmailSequence, "subject" | "body" | "sequenceNumber">;
  customSubject?: string | null; customBody?: string | null;
}): { subject: string; body: string; missing: string[]; version: string | null } {
  const { contact, salesperson, sequence } = input;
  let body = input.customBody || sequence.body;
  let version: string | null = null;
  if (/^=== [A-Z]\b/m.test(body)) {
    version = email1Version(contact);
    body = pickVersionSection(body, version);
  }
  const subjectFill = fillOutreachTokens(input.customSubject || sequence.subject, contact);
  const bodyFill = fillOutreachTokens(body, contact);
  const missing = Array.from(new Set([...subjectFill.missing, ...bodyFill.missing]));
  if (version && !body.trim()) missing.push(`the text for email 1 version ${version}`);
  return {
    subject: replaceTemplateVariables(subjectFill.text, contact, salesperson),
    body: replaceTemplateVariables(bodyFill.text, contact, salesperson),
    missing,
    version,
  };
}

/** The exact email a contact would get: greeting, placeholders filled, footer with address and unsubscribe. */
export async function composeOutreachEmail(input: {
  contact: Contact; salesperson: User; sequence: EmailSequence; customSubject?: string | null; customBody?: string | null;
}): Promise<ComposedEmail | { error: string }> {
  const { contact, salesperson, sequence } = input;
  if (!contact.email) return { error: "This contact has no email address." };
  const settings = await getOutreachSettings();
  const appUrl = getAppUrl();
  if (!appUrl) return { error: "The CRM's web address isn't known, so the unsubscribe link can't be made." };
  const link = unsubscribeUrl(contact.email, appUrl);
  const text = renderSequenceText(input);
  if (text.missing.length) return { error: `This email is missing ${text.missing.join(", ")}. Fill it in, then it can send.` };
  const subject = text.subject;
  const body = text.body + outreachFooter(settings.mailingAddress ?? "", link);
  const fromName = salesperson.firstName ? `${salesperson.firstName} at TownGrid` : "TownGrid";
  return { to: contact.email, subject, body, unsubscribeUrl: link, fromName };
}

/** null = may send now; otherwise why not (and whether to try again later). */
export async function checkBeforeSending(email: ComposedEmail): Promise<{ reason: string; retryLater: boolean } | null> {
  const settings = await getOutreachSettings();
  const blocker = sendBlocker({
    sendingSwitchOn: isOutreachSendingEnabled(),
    paused: settings.paused,
    pausedReason: settings.pausedReason,
    mailingAddress: settings.mailingAddress,
    suppressed: await isSuppressed(email.to),
    sentToday: await sentToday(),
    dailyLimit: dailyLimit(settings.rampStartDate, new Date(), settings.dailyCapMax),
    subject: email.subject,
    body: email.body,
    recipient: email.to,
  });
  if (!blocker) return null;
  // Switch off, paused, or today's limit reached: the email waits in the queue. Anything else needs a look.
  const retryLater = /Sending is off|paused|Paused|limit|ramp-up/.test(blocker);
  return { reason: blocker, retryLater };
}

/** Sends one email through the connected towngrid.contact Gmail (Step 6b). */
export { sendThroughGmail } from "./gmail";
