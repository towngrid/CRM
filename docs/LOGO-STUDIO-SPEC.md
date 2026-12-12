# Logo Studio — build spec (Dec 12, 2026; updated three times the same day)

Two parts that share one engine:
- **Part A. The public Logo Maker** at towngrid.net/logo: a business owner designs a logo for free (watermarked, no download), then buys it for $49 or gets it included with Get Seen. It's a lead source for Get Seen.
- **Part B. Logo Studio in the TownGrid CRM**: Seann's dashboard for every logo job, with every round, every concept, how each was made, where each job stands, and how happy the customer was.

## Decisions (Seann, Dec 12)
- Use **pay-as-you-go image APIs**, not logo-maker subscriptions. Models will change; the page, dashboard and process stay.
- **Get Seen ($129) includes the logo from now on** (option a). Get Seen Plus already did. Update SALES-PITCHES, TOWNGRID-FAQ, the Business Reference and the CRM plan list to say so.
- **Free = round 1 + one round of changes**, then the offer screen.
- **All three image models work in every round.**
- Claude writes the prompts from the questionnaire.
- The customer must end up happy; collect feedback at the end and catch unhappy customers before they post about it.
- **Guarantee covers the design process, not the files** (A6): no refund promised after the clean files are sent.

---

# Part A. The public Logo Maker (towngrid.net/logo)

## A1. The landing page
- Exciting and visual, one big button: **Design My Logo**. Sample logos made by the tool for made-up businesses (Fernbrook Dog Grooming and others), never real brands.
- "How it works" in 3 steps; the guarantee (A6); what else TownGrid does, with **"Get Seen members get their logo included."**
- Written for search ("free logo maker for small business", "logo design for [industry]"); industry versions later (/logo/pet-grooming, /logo/landscaping…).

## A2. The questionnaire
Built around three things: **who you are**, **what it should look and feel like**, and **what to avoid**. Mostly picture taps, one question per screen, works on a phone, progress bar, about 3–4 minutes. Every picture choice includes "Not sure, you pick".

**1. About the business**
1. Business name, exactly as it should appear (text)
2. Industry (list + "Other")
3. Who your customers are (taps: families, homeowners, pet owners, businesses, young professionals, seniors, everyone; pick up to 2)

**2. Concept and structure**
4. **Logo type**, shown as pictures: Wordmark (name only), Icon + name, Standalone symbol, Lettermark (initials), Badge/emblem, Mascot. Each with one plain-English line.
5. **Tagline**: "Add a tagline?" Yes (type it) / No, just the name. If yes, Claude also makes a version without it, since taglines don't fit on small items.
6. **The one idea the logo should never lose** (text, optional; examples shown: "a truck", "a paw", "the letter M", "speed", "trust").

**3. Personality**
7. **Three words someone should feel in a two-second glance**: pick 3 from tiles (friendly, trustworthy, bold, premium, fun, calm, fast, local, classic, modern, caring, tough).
8. **How adventurous should we be?** Play it safe / Balanced / Stand out.

**4. Visual guardrails**
9. **Colors**: pick up to 3 swatches or "you pick"; then **colors to avoid** (tap to cross out).
10. **Lettering style**, each shown as the business's own name in that style: Clean sans, Rounded/friendly, Bold/strong, Classic serif, Slab (sturdy), Script/handwritten, Hand-lettered. Uppercase / lowercase / mixed / you pick.
11. **Shapes**: soft and rounded / sharp and angular / no preference. Simple / more detailed.
12. **Things to avoid** (text, optional): "anything that looks like a cartoon", "no swooshes", etc.

**5. Real-world use**
13. **Where it'll be used** (multi-tap): website, social profile picture, business cards, storefront sign, vehicle, shirts/embroidery, packaging, flyers. Embroidery or vehicle picks push the designs toward fewer colors and bolder shapes.

**6. Optional extras (collapsed: "Want to help us more?")**
14. **Competitors**: 1–3 names or websites. Claude uses them to avoid looking like them, never to copy them.
15. **Logos you like or dislike**: up to 3 uploads or links, each with "what do you like or dislike about it?" Used only to understand taste; Claude's prompts never say "make it look like this" (prevents copying and over-anchoring).

**Not asked:** which file types they need. Everyone who buys gets the full pack (B7), so the question would only confuse them.

Then: **email + 6-digit code** ("Where should we save your designs?"), with the unchecked marketing opt-in, then the generating screen.

## A3. The rounds
**Claude keeps a "living brief"** for each job: the questionnaire answers, the **locked list** (what the customer has confirmed is right), what's still open, and every pick and comment so far. All history is saved, but each round Claude sends each model **one clean, focused prompt** built from the living brief, plus the latest pick as a reference image. It doesn't paste the whole history: image models get worse with long, stacked instructions, and Claude's job is to turn the history into the clearest possible instruction.

| Round | Who pays | What's made | Customer does |
|---|---|---|---|
| 1 | Free | 6 concepts, 2 from each model | Picks one favorite |
| 2 | Free | 3 concepts, 1 from each model, built on the pick | Picks one, answers the lock-in check |
| — | **Offer screen** | | $49 or Get Seen |
| 3, 4, 5 | Paid | 3 concepts each, 1 from each model | Picks one, answers the lock-in check |
| Final touch | Paid | Color change only, as needed | "Yes, that's it" or "I'm not happy" |

- **Lock-in check** after every pick (big Yes / Not yet buttons): Are the **colors** right? Is the **lettering** right? Is the **icon/symbol** right? Is the **layout** right? Is the **feel** right? Anything marked Yes is locked and kept identical in later rounds; "Not yet" opens a short follow-up (buttons plus a text box: "What's off?"). Each round only works on what isn't locked yet, so the logo gets closer instead of drifting.
- **Finish early:** once everything is locked, skip straight to "Yes, that's it". Most people shouldn't need all 5 rounds.
- **Go back:** the customer can return to any earlier pick if a round made things worse.
- **Final touch:** after round 5, color changes only (try up to 3 color sets on the final), then "Yes, that's it" or "I'm not happy".
- **Still not right after round 5?** Two buttons: "Ask Seann to take a look" (the job goes to Seann's queue, B2, for a personal touch) or "I'm not happy, refund me" (A6).
- Rounds 2+ are edits of a picked image. GPT‑Image 2.6's edit endpoint doesn't return SVG, and Nano Banana's SVG is unproven, so edits come back as PNG and are vectorized (Recraft Vectorize) and cleaned by Claude when the final files are made.

## A4. The offer screen (after round 2)
Two choices side by side:
- **$49, one time**: rounds 3–5, the color touch, the full file pack, and the guarantee.
- **Get Seen, $129/month: logo included** (same rounds and files), plus website, Google profile, social posts and articles.
- "Your designs are saved for 30 days."

## A5. Watermark and previews
- Previews are **PNG only, never SVG**, about 800 px, with a repeating "TownGrid · preview" watermark across the logo itself.
- Clean files are made only after the customer clicks **"Yes, that's it"** (paid or Get Seen) and never reach the browser before that.
- Mockups (sign, card, van, shirt, Instagram profile) shown on the final pick, watermarked until approved.

## A6. Making sure they're happy
**The guarantee: "Love your logo or your money back — you don't pay for a logo you don't approve."**
- It covers the **design process**, not the files. After paying, the customer works through rounds 3–5 and the color touch.
- **Not happy:** they click "I'm not happy" instead of "Yes, that's it" → full refund, **no clean files are ever made or sent**, and their watermarked previews are deleted.
- **Approved:** once they click "Yes, that's it" and the files are sent, **the sale is final**. Seann can still refund anyone he chooses, case by case, from the CRM; it just isn't promised.
- **Paid but never finished:** they can ask for a refund up to **30 days after paying**, as long as no files were sent. After 30 days the job expires (no files, no refund).
- Refunds run through Stripe from the CRM's **Refund** button. "I'm not happy" refunds can be automatic (setting, default off: Seann approves each one, same day).
- The page's small print says all of this in plain English above the pay button.

**Feedback at the end** (after "Yes, that's it", after "I'm not happy", or when someone leaves at the offer screen):
- Stars 1–5 for the logo and 1–5 for the experience, plus "Anything we could do better?"
- **3 stars or less on either, or any "I'm not happy" → alert to Slack #towngrid-message** and the job flagged "Needs Seann" so he can reach out personally the same day.
- Leaving at the offer screen: one tap "Why not today?" (price, not happy with designs yet, just looking, other) — tells Seann whether the problem is price or quality.
- Reviews: once TownGrid's Google profile is live, **every** customer is asked for a review, not only happy ones (Google's rules don't allow asking only happy customers).

## A7. Follow-up (the lead part)
Every verified email becomes a **CRM contact** with lead source "Logo Maker", the logo job linked, and their industry.
- Didn't buy: "Your logo designs are saved" the next day; the Get Seen offer at day 5 (opt-in only); "Your designs are deleted in 5 days" at day 25. Sent from TownGrid's Brevo, not the cold-email mailbox.
- Paid but stalled: a reminder at day 7 and day 21 ("Your logo is waiting for you — and if it's not right yet, you're covered").
- Bought the $49: thank-you, files, and a Get Seen invite two weeks later.
- Joined Get Seen: the job becomes a client job in Part B.

## A8. Costs and abuse limits
- Estimated AI cost: free part (9 concepts + Claude) ≈ **$0.40–$0.90**; a full paid job (all 5 rounds + color touch + file pack) ≈ **$1.50–$3**. Re-check with current prices at build.
- One free logo per verified email; 3 per IP address per day; Cloudflare Turnstile on the email step; a **daily spending cap** (default $10/day), after which new visitors are queued with "We'll email your designs within 24 hours".
- Dashboard shows **cost per lead**, **cost per sale** and **refund rate**.

## A9. Rules
- Claude flags lookalikes of known brands and famous names in the business-name field; flagged jobs go to Seann before anything is shown. Reference uploads are never copied.
- Terms: TownGrid doesn't guarantee a logo can be trademarked; buyers own the final logo they paid for and approved.
- **SEAP:** build and test privately now; the page going public and the first sale wait for approval (add to AFTER-SEAP-LAUNCH). Selling needs TownGrid's Stripe account (Phase 5 there).

## A10. Where it's built
The page is part of towngrid.net (Cloudflare) and calls the CRM's logo API on Railway, so keys never reach the browser. Flag `ENABLE_PUBLIC_LOGO_MAKER`, off until approval; on for Seann's own email for testing.

---

# Part B. Logo Studio in the TownGrid CRM

## B1. Where it lives
A **Logo Studio** section in the CRM menu, using its login, Postgres, contacts and deals. Keys already in the `crm` service (Dec 12): `OPENAI_API_KEY`, `GEMINI_API_KEY`, `RECRAFT_API_KEY`, `ANTHROPIC_API_KEY`; they stay in Railway only. Flag `ENABLE_LOGO_STUDIO` (can be on now).

## B2. The job board
Columns: **Questionnaire** → **Round 1** → **Round 2** → **At offer** → **Paid / Joined Get Seen** → **Rounds 3–5** (card shows the round) → **Final touch** → **Approved** → **Files sent** → **Feedback in**.
Side states: **Needs Seann** (low rating, "ask Seann", "I'm not happy", flagged lookalike, refund request), **Expired**, **Refunded**, **Cancelled**.

Each card: business name, source (Logo Maker / client / internal / prospect demo), job type, round, locked items (e.g. "colors ✓ font ✓ icon …"), days in stage, days since payment (paid jobs), AI cost, thumbnail of the current pick, star ratings.

**Top-line numbers:** started, finished questionnaire, verified email, reached the offer, $49 sales, Get Seen sign-ups from the Logo Maker, refunds and refund rate, average rounds to "Yes", average stars, revenue, AI cost, cost per lead, cost per sale, and the "Why not today?" answers.

## B3. The job page
- **Living brief** (left): questionnaire answers, locked list, what's open; Seann can edit for client jobs.
- **Rounds** (center): each round's concepts, which model made each, the pick, the lock-in answers and comments.
- **Timeline** (right): every event with date.
- **Feedback**: stars and comments; a **Refund** button (Stripe) and a **Contact them** button.

## B4. "How it was made"
Per concept: 1) the exact prompt Claude wrote and the model and settings, 2) the raw output, 3) the vectorized SVG (if needed), 4) Claude's clean-up (exact hex colors, the name in a real font, simplified paths), 5) the QA check, 6) the watermarked preview the customer saw. Seann's buttons: **Hide from customer**, **Tweak**, **Pick as final** (client jobs).

## B5. QA check (Claude)
Before any concept is shown: name spelled exactly right; locked items actually kept; readable at 32 and 64 px; works in one color; nothing from the avoid list; brand lookalike check. A concept that fails is remade once by the same model, or dropped if it fails again (the round then shows 2 options instead of 3, never a broken one).

## B6. Models: swappable by design
- Each model is a **provider adapter** with one shape: prompt, optional reference image and settings in; file, model name and cost out.
- **Models settings page** (database, not code): name, price, on/off, which round types it's used for. Default: the three image models below in every round. A "test this model" button.
- Starting providers (checked Dec 11–12, 2026): **OpenAI GPT‑Image 2.6** (Flare and Sunburst; SVG on new images, PNG on edits); **Google Nano Banana 3** (`gemini-nano-banana-3`, paid tier; SVG reported, unproven); **Recraft** (vector models + Vectorize, $0.01/image). **Claude** writes prompts, keeps the living brief, cleans up and checks.
- **Which models win** report: how often each model's concepts get picked, locked and bought, by industry. If one model keeps losing, swap it.

## B7. Final file pack
Made only after "Yes, that's it". SVG full color / black / white; transparent PNG at 512, 1024, 2048 px; with and without tagline (if any); horizontal and stacked versions where the design allows; square icon; favicon (.ico, 32, 180, 512 px); PDF; one-page brand sheet (logo, hex/RGB/CMYK, font name). Zipped, sent as a private download link (30 days, re-sendable from the CRM), saved to the contact.

## B8. Client and prospect jobs
Seann can start a job for a client or a **prospect demo** (for a cold visit) linked to a contact or deal; same rounds. Client review links: `ENABLE_LOGO_CLIENT_LINKS`, off until approval.

## B9. Data (Seann approves the database change first)
`logo_jobs` (contact/deal, source, type, stage, questionnaire JSON, living brief JSON, locked items, rounds used, payment status, paid date, Stripe IDs, files-sent date, refund status, ratings, expiry), `logo_rounds`, `logo_concepts` (model, prompt, reference image, files per step, QA, picked, hidden, cost), `logo_events`, `logo_feedback`, `logo_models`, `logo_settings`. Files in a private bucket; free-job files deleted after 30 days; refunded jobs' previews deleted at refund.

---

## Build order
1. Tables, Models settings, provider adapters, "test this model"
2. The questionnaire (as a CRM screen first) and Claude's living brief + prompt writer
3. Rounds, lock-in check, "How it was made", QA
4. **Bake-off:** Prime Meridian Moving through the full 5 rounds as the customer would see them; Seann adds his Artlist and logo-maker results to compare
5. Job board, top-line numbers, feedback and Slack alert
6. Final file pack
7. Public page with watermarked previews, email code step, offer screen (Stripe test mode), guarantee and refunds
8. Follow-up emails and CRM contacts
9. After SEAP approval and Stripe: public launch, real checkout, industry landing pages

## Open questions for Seann
1. Storage: Railway bucket or the private Cloudflare R2 bucket?
2. Email before round 1 (proposed: yes, it's the lead and it stops abuse)?
