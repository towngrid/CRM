# Step 7: Clients and the first 30 days (plan for Seann's OK)

Written Dec 2, 2026, from Seann's answers to the First 30 days checklist review (`docs/FIRST-30-DAYS-CHECKLIST.md`). **Nothing here is built yet.** Building privately is fine during the SEAP pause; using it with real clients waits for the written approval. Every database change is shown to Seann first, with a backup check.

**Goal:** every client gets a clear first 30 days, sees the progress, and feels looked after. Seann sees at a glance where each client stands, and an AI assistant can take routine work off him slowly and safely.

---

## The parts (each built, then checked by Seann, one at a time)

### 7a. Client page and the 30-day checklist
- **When a deal moves to Won,** the business becomes a **Client** with its own page (new "Clients" item in the menu).
- **The client's own copy of the checklist.** The items come from `FIRST-30-DAYS-CHECKLIST.md`, plus these additions (Seann, Dec 2):
  - TownGrid added as a **Manager on their Google profile**
  - **who owns each account** filled in (see 7b)
  - **photo collection**: at least 10 photos and a few short videos (see 7e)
  - **owner editing login** set up
  - **Google Search Console** set up (see the note at the end)
  - privacy policy, refund policy and contact page, from a standard template (not legal advice)
- **Each item shows:**
  - who does it: TownGrid or the owner (the "owner, 2 min" items)
  - its status: to do, waiting on owner, done, or skipped
  - the date it was done
  - a note or proof: a link or a screenshot
- **A progress bar** ("14 of 27 done") and "next up" for both Seann and the owner.
- Items marked **(planned)** stay hidden until they're offered.
- **The checklist list is editable** in Settings, like Plans and Industries. New clients get the current list; existing clients keep theirs.

### 7b. Accounts: who owns what (handled very carefully)
For every client, one list of their online accounts:
- **Website and domain:** registrar
- **Google:** Business Profile, Search Console
- **Social and listings:** Facebook, Instagram, TikTok, Apple Business Connect, Bing Places, Yelp, Nextdoor
- **Payments:** Stripe
- **Others:** anything else as needed

**For each account:**
- **Account name and the login username or email**
- **Owner:** the business, always, with TownGrid added as a manager or helper wherever the platform allows it
- **Who has access**, and since when
- **The 2-step verification method** (whose phone or email gets the codes)
- **Where the password is kept** (see the security note below)
- **Notes**

**Security: passwords are not stored in the CRM.** This is the recommendation:
- Passwords belong in a **password manager** such as 1Password or Bitwarden, with one shared vault per client.
- The CRM stores *which* vault holds the password, never the password itself.
- **Why:**
  - If the CRM were ever broken into, no client password would be in it.
  - A password manager can share a vault with the owner.
  - At the end of a relationship, the vault can be handed to the owner in one click.
  - An AI assistant connected to the CRM never sees a password.
- **A team password-manager plan is a paid account,** so it needs Seann's OK before signing up.

**When a client leaves (the off-boarding checklist):**
- The CRM lists every account and TownGrid's access to each.
- Seann ticks off, item by item:
  - TownGrid removed as manager
  - the password vault handed over or deleted
  - the domain confirmed in the owner's name
- The owner gets a short written summary: "Here's every account, it's all in your name, and TownGrid no longer has access."

### 7c. Before-and-after proof (critical for retention)
- **Day 1 snapshot,** taken automatically when the client is created:
  - **Google profile:** claimed or not, rating and review count, owner replies to the newest reviews, owner photos, last Update post
  - **Website:** working or not, phone-friendly, how old
  - **Social:** Facebook and Instagram found
  - **Listings:** which ones exist

  It uses the same Google profile check Business Search already runs: about 3 SerpAPI credits per client. Most of the "before" may already be saved from when the business was found.
- **Google's own numbers as the "before" (Seann, Dec 2).** Once TownGrid is a Manager on the profile, save Google's past months of **calls, direction requests and website clicks** from the profile's performance figures as the day-1 "before". Then later months compare against the owner's real history, not a guess. These figures come through the profile with the owner's manager invite, not from scraping.
- **Day 30 snapshot** (then monthly): the same checks again.
- **A before-and-after card on the client page,** for example:
  - "Google profile: unclaimed → claimed"
  - "Reviews answered: 0 of 10 → 10 of 10"
  - "Owner photos: 0 → 14"

  Only real, measured changes appear, never a promised result. This feeds the monthly report later.

### 7d. The owner's to-do list, one item at a time, with a coach's voice
- **Only the owner's items**, handed out **one at a time** in a sensible order.
- **The tone is a friendly coach** who's proud of them (Seann, Dec 2):
  - **When asking:** "Quick one when you have 2 minutes: Google is going to send you a code to confirm you own your profile. When it arrives, type it into Google yourself. That's it! (Never send that code to anyone, including me.)"
  - **When it's done:** "Look at you! Your Google profile is officially yours now. That's a big one."
  - **Every few steps, the progress so far:** "You're 9 of 12 into your first month. Since you started, your Google profile went from unclaimed to claimed and all 10 recent reviews have an answer."
- **Keeping it genuine (Seann, Dec 2):**
  - the wording varies, so it never sounds canned
  - **praise uses only facts from this client's before-and-after card or a local check** (for example the Glen Cove findings). No general comparisons like "most businesses never do this".
  - no claims about results
- **Verification codes (Seann, Dec 2):**
  - Owners never text or email a verification code to TownGrid; they always enter codes themselves.
  - Anything that looks like a code in a logged text or email is hidden before it's saved: "[code hidden]". This applies to the CRM Inbox too.
- **The coach messages** are a library Seann approves and edits in Settings, like the cold emails.

### 7e. Photo collection
- **Each client's photos and short videos** in one place on the client page: uploaded by Seann, or later sent by the owner.
- **Each item can carry:**
  - a status (received, cleaned up, approved by owner, in use)
  - where it's used (website, Google, a menu item)
  - the photo rules from `PHOTOS-AND-VIDEO.md`: the person in a photo approves it, and edited photos still show the real thing
- **Storage needs a file store.** TownGrid's Cloudflare R2 is the likely home, as a new private bucket for the CRM, separate from the backups bucket. Confirm with Seann first.

### 7f. Everything in one timeline
Every nudge, reply, text, call, email and checklist change on the client page, with who did it: Seann, the owner, or the assistant. This is also what an AI assistant reads to know where a client stands.

### 7g. The safe door for an AI assistant: ON HOLD until after SEAP approval
**Settled Dec 8 (Seann): the assistant is Claude Duet.** The levels 0-3 below stay as the CRM's own settings. It starts at 0 (watch and summarize) and 1 (draft for Seann's approval); only Seann raises it to 2 or 3, after about 30 drafts in a row sent unchanged. Money and account access are never allowed. Building 7g waits until after SEAP approval.
- **The assistant gets its own key** that Seann can switch off at any time. It never gets Seann's login, the database or any password.
- **The rules live in the CRM**, so the assistant (Claude Duet) has to follow them:
  - one ask at a time per owner
  - several days between nudges
  - quiet hours: no texts in the evening or on Sundays
  - stop for good when an owner says stop
  - never promise results
  - never mark a step done on its own
- **Trust levels, raised only by Seann:**

| Level | The assistant may | Seann's part |
|---|---|---|
| 0 Watch | Read where each client stands; write a daily summary for Seann | — |
| 1 Draft | Draft nudges and replies in Seann's voice | Approves, edits or rejects each one with a click |
| 2 Routine | Send only gentle reminders from the approved library, within the rules | Gets a daily list of what was sent; can pull it back to level 1 |
| 3 Trusted | Answer simple client questions, update notes, prepare the monthly report draft | Spot checks; still approves anything about money, promises or account changes |

- **When to move up a level** (a suggestion): after about 30 drafts in a row that Seann sent without changes, or with only small ones. The CRM counts this, so the decision is based on facts.
- **Tasks to hand the assistant over time:**
  - the morning brief
  - drafting nudges
  - logging texts and calls
  - noticing stuck clients
  - collecting owner photos
  - holiday-hours reminders
  - first drafts of monthly reports and review replies
  - tidying the checklist evidence

  The assistant **never** gets: anything about money, or deleting or changing account access.

---

## Database changes (for Seann's OK, before 7a)
New tables only; nothing removed:
- **clients:** links the contact and the won deal; start date; status
- **checklist items:** the editable list in Settings, plus each client's own copy with status, date and proof
- **client accounts:** platform, username, owner, access, 2-step method, where the password is kept, notes (no passwords)
- **snapshots:** before and after
- **client timeline:** nudges, replies, texts, calls, emails
- **coach messages:** the library
- **assistant keys:** with their trust level
- **photos:** listed in the database; the files themselves go in the file store

## What needs Seann (sign-ups and decisions)
- **Password manager** for the client vaults (paid; his OK). 1Password Teams or Bitwarden Teams are the usual choices.
- **support@towngrid.net as the public contact address.** It's an alias today. For an assistant to help with replies safely, support@ is better as its **own mailbox** (a second Google Workspace seat, a few dollars a month; his OK), so the assistant never reads Seann's personal mail.
- **Quo texting registration** (US carrier registration). Outgoing texts fail until it's approved. It may need the business details that wait for SEAP (for example the EIN). Claude Code walks him through it when he's ready.
- **Which AI assistant:** decided Dec 8: Claude Duet.
- **The photo file store** (Cloudflare R2, new private bucket).

## Note: what Google Search Console is
A free Google tool for website owners. It's different from the Google Business Profile, which is the listing on Maps:
- **It tells Google the website exists.** You submit a list of its pages, so Google finds them sooner.
- **It shows the searches people used to find the site,** with how often it appeared and how often people clicked.
- **It warns about problems,** like pages Google can't read or a site that's hard to use on a phone.

For TownGrid:
- It's set up once per client website, proving ownership with a DNS record or a file. TownGrid can do that when it hosts the site.
- It's free, with no new paid account.
- It's the source of real numbers for the monthly report, such as "Your site appeared in 1,240 Google searches this month (up from 310)". Only measured facts, never promises.

## Suggested order
7a (client page and checklist) → 7b (accounts) → 7c (before-and-after) → 7d (owner to-do coach) → 7f (timeline) → 7e (photos) → 7g (assistant door, held until the AI-ASSISTANT-PLAN). Order changed by Seann, Dec 2.

Quo texting and the assistant sign-up come after SEAP approval and the Quo registration.
