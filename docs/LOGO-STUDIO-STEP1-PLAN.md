# Logo Studio, build step 1: tables, Models settings, provider adapters, "test this model"

Spec: `docs/LOGO-STUDIO-SPEC.md`. Plan written Dec 12, 2026. **Seann OK'd migration 0015 and step 1 on Dec 12.** Storage (question 2 below) is still open.

## What step 1 gives Seann
- A **Logo Studio** item in the CRM menu (admins only), shown only when the Railway variable `ENABLE_LOGO_STUDIO` is exactly `on`.
- A **Models** page inside Logo Studio: one row per image model (name, provider, price per image, on/off, which rounds it's used in), editable, saved in the database.
- A **Test this model** button per row: Seann types a short prompt (or uses the ready-made one for a made-up business, "Fernbrook Dog Grooming"), the cost is shown first, he clicks Run, and the picture comes back on screen with what it cost and how long it took. Nothing is saved to a customer job.
- No customer-facing anything. Nothing public. No email.

## Prices: what the providers' own docs say today (checked Dec 12)
These differ from the spec's estimates, so the cost numbers in A8 need re-checking once real tests run.
- **OpenAI** `gpt-image-2.6-flare` (fast) and `gpt-image-2.6-sunburst` (detail and edits). Billed by tokens, not per picture (image output $30 per million tokens); OpenAI publishes no fixed per-picture price for 2.6. SVG is set with `output_format: "svg"` and costs an extra, variable amount. The adapter records the real cost from the reply's `usage`.
- **Google** `gemini-nano-banana-3`: about **$0.034** per 1K picture, **$0.050** per 2K (paid tier). Google's own docs now document SVG (`svg_layering`), but only one turn at a time, so step 1 tests PNG first and tries SVG as a second option.
- **Recraft**: `recraftv4_1_vector` (returns SVG) is **$0.08** per picture, not $0.01. **$0.01 is the price of Vectorize** (turning a PNG into SVG). Raster `recraftv4_1` is $0.035. Edit-from-a-picture (image-to-image) is $0.08 for vector.
- Rough round 1 cost with these prices (2 concepts × 3 models): about $0.40–$0.60 plus Claude, so the spec's $0.40–$0.90 still holds; re-checked after real tests.

## The adapters (code only, no table change)
One shape for every model, in `server/logoStudio/providers/`:
- In: prompt, optional reference picture (PNG), settings (size, quality, want SVG or PNG).
- Out: the file (bytes + type), model name, cost in dollars, seconds taken, or a plain-English error.
- `openai.ts` (generations for new pictures, edits for rounds 2+), `gemini.ts` (Interactions API), `recraft.ts` (vector generation, image-to-image, Vectorize).
- Keys come only from the `crm` service's Railway variables `OPENAI_API_KEY`, `GEMINI_API_KEY`, `RECRAFT_API_KEY` (already set). Never logged, never sent to the browser. An admin "key check" shows only whether each variable is set.
- Every paid call writes one row to `logo_spend` (below), so the daily spending cap (A8) can be enforced from day one.

## Migration 0015 (Seann approves first; PITR checked before deploy)
**Adds tables only. Nothing removed or changed in any existing table.**

Built in step 1 and used straight away:
- `logo_models`: id, name shown, provider (openai / google / recraft), model id, price per image (dollars, typed by Seann), on/off, round types it's used in (list: round1, edit, final_touch), output (svg / png), settings (jsonb: size, quality…), sort order, created/updated.
  Seeded once when empty: GPT-Image 2.6 Flare, Nano Banana 3, Recraft V4.1 Vector, all on, all rounds; GPT-Image 2.6 Sunburst seeded **off** as a spare.
- `logo_settings`: one row "global": daily spending cap (default $10), automatic "I'm not happy" refunds (default off), free rounds (default 2), and future settings.
- `logo_spend`: one row per paid AI call: when, model, job id (empty for tests), purpose (test / concept / qa / vectorize / prompt), cost, seconds, ok or error.

Created now but empty until steps 2–5 (so there is one database change, not five):
- `logo_jobs`: contact id, deal id (both optional, set null if deleted), source (logo_maker / client / internal / prospect_demo), business name, logo type, stage, questionnaire (jsonb), living brief (jsonb), locked items (jsonb), rounds used, payment status, paid at, Stripe ids, files sent at, refund status, logo stars, experience stars, needs Seann (yes/no + reason), expires at, AI cost total, created/updated.
- `logo_rounds`: job id, round number, kind (round1 / edit / final_touch), picked concept id, lock-in answers (jsonb), comment, created.
- `logo_concepts`: round id, job id, model id, model name, prompt, reference concept id, files per step (jsonb: raw, vector, cleaned, preview; storage keys only), QA result (jsonb), picked, hidden, cost, created.
- `logo_events`: job id, when, kind, details (jsonb). The job page timeline.
- `logo_feedback`: job id, logo stars, experience stars, comment, "why not today" answer, when.

Files themselves are never in the database, only their storage keys (see open question 1).

## Not in step 1
Questionnaire, Claude's prompt writer, rounds, QA, job board, file pack, public page, Stripe, emails: steps 2–9 of the spec.

## Questions for Seann before step 1 starts
1. OK to add migration 0015 as above (9 new tables, nothing removed)?
2. Storage for the pictures (spec open question 1). Step 1 doesn't need it (test pictures are shown, not saved), but step 3 does. Recommended: the private Cloudflare R2 account TownGrid already uses for backups, in a new bucket `towngrid-logos`, since the backup keys and habits already exist.
