// Outreach email: build the message and send it through Gmail (seann@towngrid.contact).
// Step 6a builds and checks the message; the Gmail connection itself arrives in Step 6b, so until
// then every send is held back with a plain-words reason. Never Brevo (LEAD-FINDER-SPEC Step 6).
import type { Contact, EmailSequence, User } from "@shared/schema";
import { dailyLimit, outreachFooter, sendBlocker } from "@shared/outreach";
import { getAppUrl, isOutreachSendingEnabled } from "../appConfig";
import { replaceTemplateVariables } from "../sendgrid";
import { getOutreachSettings, isSuppressed, unsubscribeUrl } from "./safety";
import { sentToday } from "./routes";

export interface ComposedEmail { to: string; subject: string; body: string; unsubscribeUrl: string }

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
  const subject = replaceTemplateVariables(input.customSubject || sequence.subject, contact, salesperson);
  const body = replaceTemplateVariables(input.customBody || sequence.body, contact, salesperson)
    + outreachFooter(settings.mailingAddress ?? "", link);
  return { to: contact.email, subject, body, unsubscribeUrl: link };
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

/** Sends one email through Gmail. Not connected until Step 6b. */
export async function sendThroughGmail(_email: ComposedEmail): Promise<{ success: boolean; messageId?: string; error?: string }> {
  return { success: false, error: "Gmail isn't connected yet (Step 6b), so nothing was sent." };
}
