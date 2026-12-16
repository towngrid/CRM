# Logo Studio — build spec (Dec 12, 2026; Tagline Writer added Dec 15)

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
- **Final files are kept permanently** (B7), so anyone who paid and loses their files can get them again, any time.
- **Email is asked after round 1, not before** (A2): visitors see their first designs with no sign-up; the email unlocks saving and the free round of changes.
- **Private preview before SEAP approval** (A11): Seann sees the site and the Logo Maker at preview.towngrid.net, locked so only he (and anyone he adds) can open it. Claude Code sets it up in build step 7.
- **Design Session for unhappy customers** (B10): Seann opens the customer's whole file and works one-on-one with Claude and the image models, with no round limits, until the customer is happy.
- **Recraft model: V4.1** (B6), from Recraft's docs that Seann shared Dec 12.
- **Final redraw** (A3, added Dec 15): after round 5, a customer who isn't sure gets one fresh design from each model built from everything they said in all rounds. It's not done through Artlist: Artlist has no public API and mostly runs the same models TownGrid already reaches directly.
- **Tagline Writer** (B11, added Dec 15): three text models suggest taglines for owners who don't have one. Build it after the logo tests settle.

---

# Part A. The public Logo Maker (towngrid.net/logo)

## A1. The landing page
- Exciting and visual, one big button: **Design My Logo**. Sample logos made by the tool for made-up businesses (Fernbrook Dog Grooming and others), never real brands.
- "How it works" in 3 steps; "No sign-up to see your first designs"; the guarantee (A6); "Your files are kept safe forever"; what else TownGrid does, with **"Get Seen members get their logo included."**
- Written for search ("free logo maker for small business", "logo design for [industry]"); industry versions later (/logo/pet-grooming, /logo/landscaping…).

## A2. The questionnaire
Built around three things: **who you are**, **what it should look and feel like**, and **what to avoid**. Mostly picture taps, one question per screen, works on a phone, progress bar, about 3–4 minutes. Every picture choice includes "Not sure, you pick".

**1. About the business**
1. Business name, exactly as it should appear (text)
2. Industry (list + "Other")
3. Who your customers are (taps: families, homeowners, pet owners, businesses, young professionals, seniors, everyone; pick up to 2)

**2. Concept and structure**
4. **Logo type**, shown as pictures: Wordmark (name only), Icon + name, Standalone symbol, Lettermark (initials), Badge/emblem, Mascot. Each with one plain-English line.
5. **"Want a line under your name?"** (each choice explained in plain words with an example, as in B11): **Tagline** / **Descriptor** / **Both** / **No, just the name**. For a tagline or descriptor they can type their own or tap **Help me write one** (opens the Tagline Writer, B11). Small print: "Looking for a slogan for a sale or season? Those change often, so we write them for your posts, not your logo." If they end up with a line, Claude also makes a version without it, since extra lines don't fit on small items.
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

**Then, with no sign-up:** a quick Cloudflare Turnstile check (invisible for most people), the generating screen, and **round 1**.

**The email step comes after round 1** (Seann, Dec 12), when the visitor taps their favorite:
- "Love one? Save your designs and get your free round of changes." First name, email and a 6-digit code, with the unchecked marketing opt-in.
- Without the email they can still look at round 1 for that browser session, but can't save it or go on to round 2.
- Why it works: seeing their own business name on 6 real designs first is the hook; asking for the email at the moment they've picked a favorite gets more emails than asking up front, and the people who give it are warmer leads.

## A3. The rounds
**Claude keeps a "living brief"** for each job: the questionnaire answers, the **locked list** (what the customer has confirmed is right), what's still open, and every pick and comment so far. All history is saved, but each round Claude sends each model **one clean, focused prompt** built from the living brief, plus the latest pick as a reference image. It doesn't paste the whole history: image models get worse with long, stacked instructions, and Claude's job is to turn the history into the clearest possible instruction.

| Round | Who pays | What's made | Customer does |
|---|---|---|---|
| 1 | Free, no sign-up | 6 concepts, 2 from each model | Picks one favorite → email step |
| 2 | Free, email verified | 3 concepts, 1 from each model, built on the pick | Picks one, answers the lock-in check |
| — | **Offer screen** | | $49 or Get Seen |
| 3, 4, 5 | Paid | 3 concepts each, 1 from each model | Picks one, answers the lock-in check |
| Final touch | Paid | Color change only, as needed | "Yes, that's it" or "I'm not happy" |

- **Lock-in check** after every pick from round 2 on (big Yes / Not yet buttons): Are the **colors** right? Is the **lettering** right? Is the **icon/symbol** right? Is the **layout** right? Is the **feel** right? Anything marked Yes is locked and kept identical in later rounds; "Not yet" opens a short follow-up (buttons plus a text box: "What's off?"). Each round only works on what isn't locked yet, so the logo gets closer instead of drifting.
- **Finish early:** once everything is locked, skip straight to "Yes, that's it". Most people shouldn't need all 5 rounds.
- **Go back:** the customer can return to any earlier pick if a round made things worse.
- **Final touch:** after round 5, color changes only (try up to 3 color sets on the final), then "Yes, that's it" or "I'm not happy".
- **Final redraw (added Dec 15):** after round 5, a customer who isn't sure sees **"Not quite sure? See one more fresh design with everything you told us."** Claude writes one **full-history prompt** from the whole job: every pick, comment, lock-in answer, color change, and what the models kept getting wrong. All three models draw it fresh (Recraft uses `recraftv4_1_pro_vector`). QA checks each result against the locked list (a fresh drawing can lose locked details) and drops any that fail. The customer sees the redraws **next to their current pick** and can choose any of them, then goes on to the final touch. One free redraw per paid job; about $0.30–$0.60. Not shown to customers who are already happy (they go straight to "Yes, that's it"), so a surprise option doesn't make them second-guess a good choice. Seann's reasoning: it took 5 rounds to learn what the customer really wants; the models get one last chance with all of it at once.
- **Still not right after that?** Two buttons: "Ask Seann to take a look" (opens a Design Session, B10) or "I'm not happy, refund me" (A6).
- **How each model handles rounds 2+** (details in B6): GPT‑Image 2.6 and Nano Banana 3 edit the picked image and return PNG; Recraft V4.1's vector model can't take a picked image directly, so it gets the pick as a **style reference** plus Claude's prompt and returns SVG. Every PNG is vectorized (Recraft Vectorize) and cleaned by Claude when the final files are made.

## A4. The offer screen (after round 2)
Two choices side by side:
- **$49, one time**: rounds 3–5, the color touch, the full file pack (kept safe forever), and the guarantee.
- **Get Seen, $129/month: logo included** (same rounds and files), plus website, Google profile, social posts and articles.
- "Your designs are saved for 30 days."

## A5. Watermark and previews
- Previews are **PNG only, never SVG**, about 800 px, with a repeating "TownGrid · preview" watermark across the logo itself.
- Clean files are made only after the customer clicks **"Yes, that's it"** (paid or Get Seen) and never reach the browser before that.
- Mockups (sign, card, van, shirt, Instagram profile) shown on the final pick, watermarked until approved.

## A6. Making sure they're happy
**The guarantee: "Love your logo or your money back — you don't pay for a logo you don't approve."**
- It covers the **design process**, not the files. After paying, the customer works through rounds 3–5 and the color touch.
- **Not happy:** they click "I'm not happy" instead of "Yes, that's it" → Seann is alerted and can offer a Design Session (B10) first; if they still want their money back, full refund, **no clean files are ever made or sent**, and their watermarked previews are deleted.
- **Approved:** once they click "Yes, that's it" and the files are sent, **the sale is final**. Seann can still refund anyone he chooses, case by case, from the CRM; it just isn't promised.
- **Paid but never finished:** they can ask for a refund up to **30 days after paying**, as long as no files were sent. After 30 days the job expires (no files, no refund). The 30-day clock **pauses while a Design Session is open**.
- Refunds run through Stripe from the CRM's **Refund** button. "I'm not happy" refunds can be automatic (setting, default off: Seann approves each one, same day).
- The page's small print says all of this in plain English above the pay button.

**Feedback at the end** (after "Yes, that's it", after "I'm not happy", or when someone leaves at the offer screen):
- Stars 1–5 for the logo and 1–5 for the experience, plus "Anything we could do better?"
- **3 stars or less on either, or any "I'm not happy" → alert to Slack #towngrid-message** and the job flagged "Needs Seann" so he can reach out personally the same day.
- Leaving at the offer screen: one tap "Why not today?" (price, not happy with designs yet, just looking, other) — tells Seann whether the problem is price or quality.
- Leaving at the email step: one tap "Why not?" (just looking, didn't like the designs, don't want to give my email, other) — shows whether round 1 quality is the problem.
- Reviews: once TownGrid's Google profile is live, **every** customer is asked for a review, not only happy ones (Google's rules don't allow asking only happy customers).

## A7. Follow-up (the lead part)
Every verified email becomes a **CRM contact** with lead source "Logo Maker", the logo job linked, and their industry. Visitors who leave without an email stay anonymous (counted in the numbers, never contacted).
- Didn't buy: "Your logo designs are saved" the next day; the Get Seen offer at day 5 (opt-in only); "Your designs are deleted in 5 days" at day 25. Sent from TownGrid's Brevo, not the cold-email mailbox.
- Paid but stalled: a reminder at day 7 and day 21 ("Your logo is waiting for you — and if it's not right yet, you're covered").
- Bought the $49: thank-you, files, and a Get Seen invite two weeks later.
- Joined Get Seen: the job becomes a client job in Part B.

## A8. Costs and abuse limits
Because round 1 runs **before** any email, it's open to anyone, so the limits sit in front of round 1:
- **Cloudflare Turnstile** before round 1 is generated (stops bots).
- **2 free round 1s per IP address per day**, and 1 per browser; after that, "Give us your email to keep designing."
- **Daily spending cap** (default $10/day). After it's hit, new visitors are asked for their email first and queued: "We'll email your designs within 24 hours."
- One free round 2 per verified email.
- Estimated AI cost: round 1 (6 concepts + Claude) ≈ **$0.25–$0.60** per visitor, including the ones who leave (Recraft's 2 vector concepts are $0.16 of that); round 2 ≈ $0.15–$0.30 more; a full paid job ≈ **$1.50–$3**. Re-check with current prices at build.
- Dashboard shows **cost per email**, **cost per sale** and **refund rate**. If cost per email gets too high, the setting "ask for email before round 1" can be switched on without a code change.

## A9. Rules
- Claude flags lookalikes of known brands and famous names in the business-name field; flagged jobs go to Seann before anything is shown. Reference uploads are never copied.
- Terms: TownGrid doesn't guarantee a logo can be trademarked; buyers own the final logo they paid for and approved.
- **SEAP:** build and test privately now (A11); the page going public and the first sale wait for approval (AFTER-SEAP-LAUNCH 5.6 and 6.15). Selling needs TownGrid's Stripe account (Phase 5 there).

## A10. Where it's built
The page is part of the towngrid.net site (Cloudflare) and calls the CRM's logo API on Railway, so keys never reach the browser. Flag `ENABLE_PUBLIC_LOGO_MAKER`, off until approval. Before approval it runs only on the private preview (A11).

## A11. Private preview before SEAP approval (Claude Code sets this up in build step 7)
Seann asked (Dec 12) to see the site improvements and the Logo Maker live, as a customer would, before approval, with nothing public.
- **Address:** `preview.towngrid.net`, a deployment of the towngrid.net site (same code, same repo) on Cloudflare, with the Logo Maker at `preview.towngrid.net/logo` and "Lost your files?" handled by the client app's preview at `my-preview.towngrid.net` (same lock). Every future towngrid.net change can be checked here first.
- **The lock: Cloudflare Access** (Cloudflare Zero Trust) on the whole `preview.towngrid.net` hostname. Anyone opening it is asked for their email and gets a one-time code; only emails on the allow list get in. Start the list with **seann@towngrid.net** only; Seann can add others (e.g. Homitch for the bake-off) in the Cloudflare dashboard. Everyone else sees Cloudflare's locked page. Check the current Zero Trust free-plan limits at setup and tell Seann if anything costs money before turning it on.
- **Hidden from search:** `noindex` on every page and a `robots.txt` that blocks everything on the preview hostname, as a second layer behind the lock.
- **Talking to the CRM:** the preview calls the CRM's logo API; the CRM accepts calls from the preview hostname only while `ENABLE_PUBLIC_LOGO_MAKER` is off, and checks the Cloudflare Access token on each call so the API can't be used from outside the preview.
- **Payments on the preview:** Stripe **test mode** only (test cards), so Seann can click through the $49 checkout and a refund without real money.
- **Emails from the preview:** only to emails on the allow list (so tests reach Seann, never a real person).
- **towngrid.net itself stays taken down** (SEAP pause, Nov 17); nothing about the preview changes that. On approval day, the same site is pointed at towngrid.net (AFTER-SEAP-LAUNCH 3.3 and 4.5), and the preview stays as Seann's private test copy for future changes.
- Claude Code reports to Seann when it's ready: the address, how to sign in, and how to add or remove an email from the allow list in plain steps.
- Seann mentions the private preview to the SEAP adviser along with the other private build work (AFTER-SEAP-LAUNCH 0.1).

---

# Part B. Logo Studio in the TownGrid CRM

## B1. Where it lives
A **Logo Studio** section in the CRM menu, using its login, Postgres, contacts and deals. Keys already in the `crm` service (Dec 12): `OPENAI_API_KEY`, `GEMINI_API_KEY`, `RECRAFT_API_KEY`, `ANTHROPIC_API_KEY`; they stay in Railway only. Flag `ENABLE_LOGO_STUDIO` (can be on now). The CRM is already private (its Railway address, email sign-in, `noindex`), so it needs no extra lock.

## B2. The job board
Columns: **Questionnaire** → **Round 1 (anonymous)** → **Email given** → **Round 2** → **At offer** → **Paid / Joined Get Seen** → **Rounds 3–5** (card shows the round) → **Final touch** → **Approved** → **Files sent** → **Feedback in**.
Side states: **Needs Seann** (low rating, "ask Seann", "I'm not happy", flagged lookalike, refund request), **Design Session** (B10), **Left before email**, **Expired**, **Refunded**, **Cancelled**.

Each card: business name, source (Logo Maker / client / internal / prospect demo), job type, round, locked items (e.g. "colors ✓ font ✓ icon …"), days in stage, days since payment (paid jobs), AI cost, thumbnail of the current pick, star ratings. Anonymous jobs show the business name typed in and "no email yet". Jobs made on the preview are tagged **Test** and left out of the top-line numbers.

**Top-line numbers (the funnel):** started, finished questionnaire, saw round 1, **gave email**, reached the offer, $49 sales, Get Seen sign-ups from the Logo Maker, refunds and refund rate, Design Sessions opened and how many ended happy, average rounds to "Yes", average stars, revenue, AI cost, cost per email, cost per sale, and the "Why not?" / "Why not today?" answers.

## B3. The job page (the customer's whole file)
- **Living brief** (left): questionnaire answers, locked list, what's open; Seann can edit for client jobs.
- **Rounds** (center): each round's concepts, which model made each, the pick, the lock-in answers and comments.
- **Timeline** (right): every event with date, including every time the files were sent or downloaded.
- **Proof of purchase**: payment date, amount, Stripe payment ID and receipt link (or "Included with Get Seen" and the sign-up date).
- **Feedback**: stars and comments; **Refund** (Stripe), **Contact them**, **Resend files** and **Open Design Session** (B10) buttons.

## B4. "How it was made"
Per concept: 1) the exact prompt Claude wrote and the model and settings, 2) the raw output, 3) the vectorized SVG (if needed), 4) Claude's clean-up (exact hex colors, the name in a real font, simplified paths), 5) the QA check, 6) the watermarked preview the customer saw. Seann's buttons: **Hide from customer**, **Tweak**, **Pick as final** (client jobs).

## B5. QA check (Claude)
Before any concept is shown: name spelled exactly right; locked items actually kept; readable at 32 and 64 px; works in one color; nothing from the avoid list; brand lookalike check. A concept that fails is remade once by the same model, or dropped if it fails again (the round then shows fewer options, never a broken one).

## B6. Models: swappable by design
- Each model is a **provider adapter** with one shape: prompt, optional reference image and settings in; file, model name and cost out.
- **Models settings page** (database, not code): name, model ID, price, on/off, which round types it's used for. Default: the three image models below in every round. A "test this model" button.
- **Claude** writes prompts, keeps the living brief, cleans up and checks.
- **Which models win** report: how often each model's concepts get picked, locked and bought, by industry. If one model keeps losing, swap it.

**Starting providers** (checked Dec 11–12, 2026; re-check prices and model IDs at build):

- **OpenAI GPT‑Image 2.6**: Flare (fast) and Sunburst (detailed). SVG on new images via `output_format: "svg"` (one image per request); PNG on edits.
- **Google Nano Banana 3** (`gemini-nano-banana-3`): paid API tier. SVG export reported, unproven; test it in step 1, fall back to PNG + Vectorize.
- **Recraft V4.1** (Recraft's current default model, released May 2026; from Recraft's API docs, which Seann shared Dec 12):

  | Model ID | Output | Price per image | Use it for |
  |---|---|---|---|
  | `recraftv4_1_vector` | SVG | $0.08 | **Default for every round** |
  | `recraftv4_1_pro_vector` | SVG, finer detail | $0.30 | Final touch and Design Sessions only (setting) |
  | `recraftv4_1` | Raster 1K | $0.035 | Not used for logos (raster) |
  | Vectorize tool | PNG → SVG | $0.01 | Turning other models' PNGs into SVG for the final files |
  | `recraftv4_1_flash_v2` | PNG only, ~1 second | $0.007 | **Candidate for round 1 only** (added on the Models page Dec 12). No SVG and no image-to-image, so it can't do rounds 2+. Use it in round 1 only if the bake-off shows its concepts are as good as V4.1 Vector's: round 1 is the first impression, and the saving is only about $0.13 per visitor. |

  - **Exact brand colors:** send the job's colors as `controls.colors` (RGB) and a white `controls.background_color`, on top of the prompt. Use this whenever colors are locked.
  - **Rounds 2+:** the vector model doesn't take an image to edit (Recraft's image-to-image only works on the raster model), so send the latest pick as a **style reference** (`style_reference_urls`, with `style_match: "precise"` once the feel is locked) plus Claude's prompt describing what to change.
  - **No negative prompt** on V4.1: the "things to avoid" list goes into the prompt text itself ("no swooshes, no gradients…"), and QA checks it.
  - Use `"size": "1:1"` for icons and symbols; a wide size for horizontal wordmarks.
  - **Recraft deletes its image links after about 24 hours**, so every result is downloaded and saved to the R2 bucket right away, never linked to directly.
  - Consider `zdr: true` (zero data retention) on each request so customers' business names and briefs aren't kept by Recraft; check it doesn't change the price or results in step 1.
  - Recraft V3 is the older model; only use it if a test shows V3's `negative_prompt` or curated styles win for some job types.
  - Recraft's account needs a positive balance of API units; add a low-balance alert to Slack #towngrid-engine-alerts so rounds never fail mid-job. The API is pay-as-you-go: units are bought in advance ($1 = 1,000 units), never expire and aren't refundable; the $10/month Recraft Studio plan is not needed for the API (Claude Code, Dec 12).

**First test result (Dec 12):** Nano Banana 3 made a Fernbrook Dog Grooming logo as PNG, and Recraft Vectorize turned it into a clean SVG: two exact colors (#2B5944 green, #F4E7CD cream), about 40 shapes, name spelled right. The PNG → Vectorize path works.

## B7. Final file pack and permanent storage
**Clean-up before the pack is made** (found in the Dec 12 test SVG; Claude Code noted the first two in the CRM):
1. Remove the solid white background square, so the logo is transparent.
2. Turn the white "hole" shapes (inside o, e, b, a, d, g…) into real cut-out holes, so they don't show as white dots on colored backgrounds.
3. Trim the artboard to the logo itself plus a small margin (the test logo sat in the middle of a 2048×2048 square with mostly empty space), and remove `preserveAspectRatio="none"` so the logo can never be stretched.
4. Merge same-color shapes where it doesn't change the look, and check each file opens correctly in a browser, Figma and Illustrator.

**Contents** (made only after "Yes, that's it"): SVG full color / black / white; transparent PNG at 512, 1024, 2048 px; with and without tagline (if any); horizontal and stacked versions where the design allows; square icon; favicon (.ico, 32, 180, 512 px); PDF; one-page brand sheet (logo, hex/RGB/CMYK, font name). Zipped.

**Storage (decided Dec 12): kept permanently.**
- Every approved job's file pack, its source SVG and the full job record (brief, rounds, payment proof, Design Session) are **kept forever** in the private Cloudflare **R2** bucket TownGrid already planned (private; no public links). R2 has no fees for downloads, and a file pack is a few MB, so storage stays at pennies a month even with thousands of logos.
- Never deleted automatically, even if the customer never comes back or later cancels Get Seen (they keep their logo).
- Download links in emails are **temporary** (expire after 30 days), but the files behind them are not: a new link can always be made.
- **Lost your files?** Two ways to get them again:
  - **Self-serve:** **my.towngrid.net** (decided Dec 13): enter the email used to buy → 6-digit code → download any logo they paid for or got with Get Seen. No need to contact Seann. `towngrid.net/logo/files` just sends people there.
  - **Seann:** the **Resend files** button on the job page (B3), after checking the proof of purchase.
- Every resend and download is logged on the timeline.
- **What gets deleted:** anonymous round 1 previews after 7 days; free (unpaid) jobs' previews after 30 days; refunded jobs' previews at refund. Their records stay (for the numbers), without images. Test jobs from the preview can be deleted in bulk by Seann.
- Backup: the R2 bucket is copied to a second location once a week (a second R2 bucket, or the backup Seann already uses for the engine), so one mistake can't lose paid customers' files.

## B8. Client and prospect jobs
Seann can start a job for a client or a **prospect demo** (for a cold visit) linked to a contact or deal; same rounds. Client review links: `ENABLE_LOGO_CLIENT_LINKS`, off until approval.

## B9. Data (Seann approves the database change first)
`logo_jobs` (contact/deal (empty until the email step), anonymous browser ID, source, type, test flag, stage, questionnaire JSON, living brief JSON, locked items, rounds used, payment status, paid date, Stripe payment and receipt IDs, files-sent date, file pack location, refund status, refund clock paused, ratings, expiry for unpaid jobs only), `logo_rounds`, `logo_concepts` (model, model ID, prompt, reference image, files per step, QA, picked, hidden, cost, made in Design Session), `logo_events` (including every send and download), `logo_feedback`, `logo_sessions` (B10: opened, closed, outcome, Claude chat, cost, lessons), `logo_prompt_lessons` (B10), `logo_models`, `logo_settings` (including "ask for email before round 1", default off), `logo_taglines` (B11: job or contact, inputs used, each suggestion with its model, style and check result, the pick and any edit, cost). Files in the private R2 bucket (B7).

## B10. Design Session: working one-on-one with an unhappy customer (added Dec 12)
For a customer who isn't happy (low stars, "I'm not happy", "Ask Seann to take a look", or anyone Seann chooses). Seann opens their whole file and works with Claude and the image models, without the normal round limits, until the customer is satisfied.

**Opening it:** **Open Design Session** on the job page, or automatically offered in the Slack alert ("Open Design Session" link). The job moves to the **Design Session** side state and the 30-day refund clock pauses.

**The screen** (three panels, built for a laptop, usable on a phone):
1. **The whole file** (left): questionnaire, living brief, locked list, every round's concepts with the picks, every lock-in answer, every comment and rating, and the exact prompt behind each concept. Nothing hidden.
2. **Claude** (center, a chat with Claude using the CRM's Anthropic key, with the whole file already loaded):
   - **Opens with a diagnosis** before Seann types anything: what the customer kept asking for, what kept going wrong and why (e.g. "They rejected the navy three times but picked the teal concept each round; the brief still says navy, so every prompt fought their picks." or "They keep saying 'too busy' but the prompts asked for a detailed mascot."), what's locked and what never got locked, and 2–3 suggested directions. If the customer hasn't had the **Final redraw** (A3) yet, Claude runs it as the session's first step, so Seann starts with three fresh full-history concepts to look at.
   - Seann talks it through in plain English ("she said on the phone she wants it to feel like her grandmother's bakery"). Claude turns that into **new prompts for each model**, shown in full so Seann can read and edit them before anything runs.
   - Claude can also suggest fixing the living brief itself (e.g. change the colors, unlock the icon) with one click to accept.
3. **The workbench** (right): run the prompts on **any model or all of them, any number of images**, try one model several times (including Recraft's Pro vector model), mix in Claude's direct SVG, or have Claude hand-adjust a concept (exact color swap, different font, spacing, remove an element). Every result shows its cost and "How it was made". Seann stars the ones worth showing.

**Showing the customer:**
- **Send to customer**: Seann picks 1–6 starred concepts → they appear on the customer's own logo page as a new round labeled **"Seann's picks"**, with a personal note from Seann, and the customer gets an email ("Seann made you some new designs"). They pick, comment and use the lock-in check as usual; their answers land back in the Design Session.
- **On a phone or Zoom call:** Seann can keep the customer's page open on their side; when he clicks Send, the new picks appear for them right away (live update, no refresh), so they can react while talking.
- When the customer clicks **"Yes, that's it"**, the job goes straight to the final file pack (B7) as normal.

**Limits:** no round limit, but a **cost cap per session** (default $10; Seann can raise it per session) with a running total on screen. Design Sessions are Seann-only; customers can't start one themselves beyond the "Ask Seann" button.

**Closing it:** outcome buttons: **Happy, files sent** / **Refunded** / **Other**. Then Claude writes a short **lesson**: what was wrong, what fixed it (e.g. "Script fonts read as 'cheap' for this contractor; a slab font fixed it"), and suggests changes to the default prompt rules or the questionnaire. Seann approves each suggestion before it's saved to **Prompt lessons**, which Claude reads when writing prompts for future jobs (by industry and style). This is how the tool gets better from each unhappy customer.

**Working with Claude in the Claude app too:** a **Copy file for Claude** button exports the whole job file (brief, rounds, picks, comments, prompts, image links) as one text block, so Seann can also work through it in a TownGrid project chat on any device. Prompts written in that chat can be pasted into the workbench to run.

**Prospect and client jobs** (B8) can use a Design Session too, e.g. to prepare a strong demo logo before a visit.

## B11. Tagline Writer (added Dec 15)
Seann's daughter Shannon (Shannon's Sweets) said she doesn't have a tagline and asked for ideas; Prime Meridian Moving has none either. Many small businesses don't, so the tool helps them write one.

**The choice the owner sees** (Seann, Dec 15: many owners don't know these terms, so every choice is explained in plain words with an example):

> **Want a line under your name?**
> - **Tagline:** a short line that sums up how you want customers to feel about you. It stays for years. *Example: "Sweet moments, made by hand."*
> - **Descriptor:** says plainly what you do, for people who don't know your name yet. *Example: "Custom Cakes & Desserts."*
> - **Both:** the descriptor on signs and cards, the tagline on your website.
> - **No, just the name**
>
> *Looking for a slogan for a sale or season? Those change often, so we write them for your posts, not your logo.*

- **Slogans are explained but not offered here:** a slogan is for one campaign or season ("Fall into savings"), so it would date a logo meant to last years. Posts and ads cover slogans.
- Examples on screen are made up (never a real business's line) and can change by industry.
- Performance Home Care's "Home Care Physical Therapy, P.C." is a real example of a descriptor (for Seann's reference, not shown to customers).

**What it reads** (whatever is available): business name, industry, town, the questionnaire answers (customers, the three feel words, how adventurous), and **the website text** if they have one, read with the same page reader the Website Checkup uses (home and about pages only). For a CRM client, also their brand guide and client notes.

**Who writes:** three text models, each writing **4 taglines** in different styles: warm, clever, plain-spoken and local (town or area named), plus **2 descriptors** each when the owner chose Descriptor or Both.
- **Claude** (CRM's Anthropic key)
- **GPT-6.3 Astra** (OpenAI key, $8/$40 per million tokens)
- **Gemini's current text model** (the same Gemini key; Nano Banana 3 is Gemini's *image* model and can't be used for this)

Models are rows on the Models page (B6), so any of them can be swapped or turned off like the image models. Estimated cost: a few cents per run for all three; re-check at build.

**Checks (Claude, before anything is shown):**
- 8 words or fewer, and readable under a logo.
- No claims the business can't back up ("best on Long Island", "#1", "guaranteed"), following the TownGrid brand-voice honesty rules.
- Not a famous brand's tagline or a close copy of one; not a competitor's (from question 14 or the website).
- No repeats across the three models; the business name isn't repeated in the tagline.
- A suggestion that fails is dropped, not rewritten.

**What the owner sees:** up to 12 taglines grouped by style (and up to 6 descriptors, shown separately) (not by model; models show only in HQ). They can **pick one**, **edit one** (Claude re-checks the edited version), **"More like this"** on any one (one free extra run in the Logo Maker), or skip. The picked tagline goes into the living brief and the logo rounds as usual, with a version without it (A2 question 5).

**Where it appears:**
- **Logo Maker** (A2 question 5, "Help me write one"): runs before round 1 and counts toward the daily spending cap (A8). The free taglines are part of the lead magnet.
- **Logo Studio in HQ:** a **Write taglines** button on any job, client or prospect, e.g. for Shannon's Sweets or Prime Meridian before a visit.
- Later: My TownGrid and the client's website settings ("Update your tagline").

**Rules:** TownGrid doesn't promise a tagline can be trademarked (same as logos, A9). Pitch line once live: "No tagline? We'll help you write one." Included free with the Logo Maker and Get Seen.

---

## Build order
1. Tables, Models settings, provider adapters (with Recraft V4.1 as in B6), "test this model", the R2 bucket
2. The questionnaire (as a CRM screen first) and Claude's living brief + prompt writer
3. Rounds, lock-in check, "How it was made", QA, **Final redraw** (A3)
4. **Bake-off:** Prime Meridian Moving through the full 5 rounds and the Final redraw, as the customer would see them. Seann decided Dec 15 to compare the three models only (no Artlist or logo-maker uploads, no Artlist API).
5. Job board, top-line numbers, feedback and Slack alert, **Design Session (B10)**
6. Final file pack, permanent storage, Resend files, weekly backup
7. **The private preview first (A11): `preview.towngrid.net` with the Cloudflare Access lock (seann@towngrid.net only), `noindex`, test-mode Stripe.** Then, on the preview: the public page with Turnstile, watermarked previews, the email step after round 1, offer screen (Stripe test mode), guarantee and refunds, "Lost your files?" page, and the "Seann's picks" round with live updates. Report the address and sign-in steps to Seann.
8. Follow-up emails and CRM contacts (on the preview, sending only to allow-listed emails)
9. After SEAP approval and Stripe: public launch at towngrid.net/logo, real checkout, industry landing pages
10. **Tagline Writer (B11)**, after Seann's extra test logos are done and any changes from them are made: the HQ button first, then question 5 in the Logo Maker on the preview.

## Open questions for Seann
- **Changes from the Fernbrook test (Dec 15), on hold until more test logos are made:** QA checking that the requested change was actually made; updating the brief when a color is locked so every model (including Recraft's `controls.colors`) gets the locked value; and skipping Recraft generation in small-edit rounds. Also (Seann, Dec 15): in Fernbrook round 5, GPT-Image 2.6 and Nano Banana 3 both made the change correctly, a tie, but only one could be picked. So QA should record "made the requested change: yes/no" on every concept, and the "Which models win" report (B6) should count both **picked** and **did the job right**, so a model isn't marked as losing just because the customer picked another good one. Seann is testing Prime Meridian, a wordmark and a logo with a tagline first.
- Re-check model prices and IDs (including Astra and Gemini's text model for B11), the Nano Banana 3 SVG claim (step 1) and Cloudflare Zero Trust's free-plan limits (step 7) at build.
