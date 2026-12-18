# Step 7f plan: everything in one timeline (draft for Seann, Dec 18, 2026)

**Goal (spec 7f):** one list on the client page of everything that happened with a client: every nudge, reply, text, call, email and checklist change, with who did it (Seann, the owner, TownGrid's automatic checks, and later the assistant). It's also what an AI assistant will read to know where a client stands (7g, after SEAP).

**Private build only:** nothing is sent, no new accounts, no paid steps.

## What shows on the timeline
Newest first, each line with the date, who, and a short text. Coming from:

| What | Where it comes from | From when |
|---|---|---|
| Coach messages you sent (and ones you skipped) | 7d's history | already saved since Dec 18 |
| Calls, texts, emails, visits and notes you log by hand | new **Log something** box on the card | from now on |
| Checklist changes (done, waiting on owner, skipped, back to to-do) with who changed it | saved automatically when a step changes | from now on; steps done before today show once, from their done date |
| Owner emails that reached the CRM Inbox | the Inbox (replies to seann@towngrid.contact) | already there |
| Calls and notes logged on the deal page | the deal's activity feed | already there |
| Before-and-after checks (the "before", each monthly check) | 7c | already there |
| Setup questionnaire filled in or changed by the owner | the tech profile | already there |
| Client status and website-path changes, account access added or removed | saved automatically | from now on |

Things from **before** they became a client (sales calls, site visit, deal notes) sit under a folded "Before they were a client" line at the bottom, so the client story stays clean but nothing is lost.

## Logging something by hand
A small form on the card: **type** (call, text, email, in person, note), **with the owner** or **just a note**, **direction** (from the owner / to the owner), **when** (now by default; you can pick an earlier time), and a **short summary**.
- Code-like numbers are hidden before saving ("[code hidden]"), the same as the Inbox and the coach. The box reminds you: never paste a code or a password.
- Your own hand-logged lines can be edited or deleted. Automatic lines (coach messages, checklist changes, checks, Inbox emails) can't, so the history stays honest.

Why hand logging matters: texts from your phone and emails to your normal mailbox don't reach the CRM by themselves. Texting through Quo (after its registration) and the assistant (7g) can add lines automatically later.

## Filters and extras
- Filter buttons: **Everything**, **Talking with the owner** (messages, calls, texts, emails, visits), **Checklist**, **Checks**.
- Shows the latest 50, with **Show more**.
- **Copy as text** button: the whole timeline as plain text, handy to paste into ChatGPT or Claude when you want help with a client. It's also the format 7g's assistant will read.
- The Clients list gets a **Last contact** column (the newest call, text, email, visit or coach message), so a client nobody has talked to in a while stands out.

## Database (additive only, under the Dec 15 rule; backup point checked first)
New columns on `client_timeline` (from 7d): **actor** (seann, owner, towngrid for automatic, assistant later), **channel** (call, text, email, in_person, note), **direction** (from_owner, to_owner), **happened_at** (when it happened, for back-dated logs). Existing rows are left as they are: an empty value simply shows as Seann, and an empty happened_at uses the time it was saved. No existing data is changed or removed.

No other tables change. The Inbox, deal activity, snapshots and questionnaire stay where they are; the timeline reads them.

## Questions for Seann (my recommendation in brackets)
1. Show deal-page history from before they were a client, folded at the bottom? (yes)
2. Hand-logged lines can be edited or deleted by you, automatic lines can't? (yes)
3. Add the **Last contact** column to the Clients list? (yes)
4. When a coach message is marked sent, should the timeline say it went by text or email? Right now the coach doesn't ask. (Add a small "Sent by: text / email" choice next to **I sent it**, default text.)

## Not in 7f
Automatic texts (Quo, after registration and SEAP), the assistant writing to the timeline (7g), photos (7e).
