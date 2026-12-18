# Step 7d plan: the owner's to-do coach (draft for Seann, Dec 18, 2026)

**Goal:** the owner always has exactly one small thing to do, asked in a friendly coach voice. When they finish it, they hear about it, and every so often they see how far they've come, using only real, measured facts about their own business.

**Private build only (SEAP rule):** nothing is sent to anyone. The CRM writes the message; Seann copies it and sends it himself from his phone or email. Automatic texting waits for Quo's registration; automatic email waits for SEAP. No new accounts, no paid services, no AI cost: the messages come from a library Seann approves, not from an AI.

## How it works on the client page
A new **Owner coach** card replaces today's small "Next for the owner" box:

1. **Ask:** shows the owner's current step (the first open Owner or Both item on the checklist) and a ready-to-send message. Buttons: **Copy**, then **I sent it** (the item turns "Waiting on owner" and the date is saved).
2. **Reminder:** if an item has been waiting 4 days or more, the card offers a gentle reminder message instead. At most one reminder per item until Seann marks it done or resets it.
3. **Done:** when Seann ticks the item done on the checklist, the card offers a "well done" message for that step, and the next step's ask follows.
4. **Progress so far:** after every 2nd owner step done, and on day 14 and day 30, the card offers a progress message. It counts steps done and lists **only improvements measured on the client's own before-and-after card** (for example "Google profile: unclaimed → claimed"). If nothing has been measured yet, it only counts steps, with no other claims.

Every message Seann marks as sent is saved to the client's history (the start of the 7f timeline), with code-like numbers hidden.

## Keeping it genuine (Seann, Dec 2)
- **Wording varies:** each message has 2–3 versions, and the CRM picks one this client hasn't had yet.
- **Praise uses only facts:** from this client's before-and-after card or the checklist itself. No "most businesses never do this", no promised results.
- **Codes:** every ask about a verification step reminds the owner to type the code into Google, Apple or Yelp themselves and never send it to anyone, including TownGrid.
- **Word check:** the library editor warns about words from the brand guide's "avoid" list and promise words (SEO, guarantee, double, more customers, more calls, competitor names).
- Items marked **planned** never appear in owner messages.

## Settings → Coach messages
The library, editable like the cold emails: one row per message (Ask, Reminder or Done for each owner step, plus the general Done, Progress and first-day Welcome messages), each with its versions and an **Approved** switch. Unapproved messages show on the client page with "Not approved yet" and can't be marked sent, the same way unfinished cold emails are held. New checklist items you add for owners use the general Ask and Done messages until you write their own.

Fill-ins: [First_Name] (the owner's first name, only when Supported in Research; otherwise "Hi there"), [Business], [Step], [Questionnaire_Link] (the existing signed link), [Done_Count] / [Owner_Total], [Measured_Facts]. A missing fill-in holds the message, the same as the cold emails.

## Database (additive only, under the Dec 15 rule; backup point checked first)
- **coach_messages:** the library (kind, which checklist item, versions, approved, on/off).
- **client_timeline:** one row per thing that happened with a client (for now: coach messages sent, with the version used). 7f adds calls, texts, emails and notes to the same table.
- **client_checklist.waiting_since** (new column): when the ask was marked sent, for the 4-day reminder.

Nothing removed or changed.

## Draft message library (please edit; these become the starting library)
Signed "– Seann". Short enough for a text, and fine as an email too.

**Welcome (day 1, before the first ask)**
- A: "Hi [First_Name], welcome to TownGrid! Over the next 30 days I'll handle most of the work. Now and then I'll send you one small thing to do, usually 2 minutes. Here's the first one: – Seann"
- B: "Hi [First_Name], so glad to have [Business] with us. I'll do the heavy lifting this month. Every so often I'll ask you for one quick thing, never more than one at a time. – Seann"

**Ask: Setup questionnaire**
- A: "Quick one when you have 5 minutes: tell me about [Business] (your services, towns and how you like to sound) here: [Questionnaire_Link]. No logins, works on your phone. – Seann"
- B: "Hi [First_Name], first step: a short questionnaire so everything I write sounds like you: [Questionnaire_Link]. About 5 minutes. – Seann"

**Ask: TownGrid as Manager on Google**
- A: "Quick one: Google is sending you an email inviting TownGrid to help manage your profile. Just tap Accept. That's it! You stay the owner. – Seann"
- B: "Hi [First_Name], watch for an email from Google about TownGrid managing your Business Profile. One tap on Accept and I can get to work. You keep full ownership. – Seann"

**Ask: Photos**
- A: "When you have a minute, could you send me 10 or so photos from your phone: your work, your place, your team (with their OK)? A few short videos are great too. Real beats perfect. – Seann"
- B: "Hi [First_Name], photos are next. Snap 10 of [Business] as it really is: the work, the place, the people (if they're OK with it). Send them whenever it suits you. – Seann"

**Ask: Facebook admin / Instagram business check**
- A: "Before our setup call, two quick checks: are you an admin on your Facebook Page, and is your Instagram set to a business account? If you're not sure, no problem, we'll look together. – Seann"

**Ask: Upload-Post connect (on the call)**
- A: "On our call we'll connect your Facebook and Instagram so I can post for you. You'll log in yourself on your own screen, so you never need to share a password. About 15 minutes. – Seann"

**Ask: Google profile verification**
- A: "Quick one when you have 2 minutes: Google is going to send you a code to confirm you own your profile. When it arrives, type it into Google yourself. That's it! (Never send that code to anyone, including me.) – Seann"
- B: "Hi [First_Name], Google wants to confirm you're the owner, by video, phone or postcard. When the code comes, you enter it straight into Google. Please never send it to anyone, me included. – Seann"

**Ask: Apple Maps**
- A: "Next up: Apple Maps (iPhones and Siri). Apple will check you're the owner, usually with a call or a code. Type any code into Apple yourself, and never send it to anyone, including me. – Seann"

**Ask: Yelp**
- A: "Quick one: Yelp wants to confirm you own [Business]'s page. If they send a code or call, handle it right there in Yelp, and never send the code to anyone, including me. – Seann"

**Ask: Editor access on your own website (keep-site clients)**
- A: "Could you add TownGrid as an editor or blog writer on your website? I'll send you the exact steps for your site. This way you never have to share your password. – Seann"

**Ask: general (any other owner step)**
- A: "Quick one when you have a couple of minutes: [Step]. Thanks, [First_Name]! – Seann"

**Reminder (any step, after 4 days)**
- A: "No rush, just a gentle nudge on this one: [Step]. If anything's in the way, reply and I'll help. – Seann"
- B: "Hi [First_Name], still on your list when you get a chance: [Step]. Happy to walk you through it if that's easier. – Seann"

**Done: Google profile verified**
- A: "Look at you! Your Google profile is officially yours now. That's a big one. – Seann"

**Done: Manager invite accepted**
- A: "Got it, thank you! I can work on your Google profile now. Nothing else needed from you on this one. – Seann"

**Done: Photos**
- A: "These are great, thank you. Real photos of [Business] make all the difference. I'll take it from here. – Seann"

**Done: general (any step)**
- A: "Done! Thanks, [First_Name]. That one's off your list. – Seann"
- B: "Nice work, that's checked off. I'll take it from here. – Seann"
- C: "Look at you go! [Step]: done. – Seann"

**Progress so far**
- A: "You're [Done_Count] of [Owner_Total] into your first month. Since you started: [Measured_Facts]. – Seann"
- B: "Quick update, [First_Name]: [Done_Count] of your [Owner_Total] steps are done. Here's what's changed so far: [Measured_Facts]. – Seann"
- When nothing is measured yet: "You're [Done_Count] of [Owner_Total] into your first month. Thanks for keeping things moving, [First_Name]. – Seann"

## Questions for Seann
1. **Wording:** edit anything above. Should it start approved, or should each message start unapproved until you switch it on in Settings? (I recommend starting approved, since you're approving it here.)
2. **Reminder after 4 days:** OK, or a different number?
3. **Progress message after every 2nd owner step plus days 14 and 30:** OK?
4. **Sign-off "– Seann"** on every message: OK?

## Not in 7d
Sending by text or email (waits for Quo and SEAP), AI-written messages (7g, Claude Duet, after SEAP), the owner seeing a to-do page of their own (not planned; one message at a time instead).
