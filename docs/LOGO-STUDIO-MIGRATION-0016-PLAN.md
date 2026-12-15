# Logo Studio: database change 0016 (Seann OK'd Dec 15; migrations/0016_logo_studio_b9_b10.sql)

Why: the latest spec (B9 and B10) lists things the step 1 tables don't have yet.
What it does: **adds** 2 new tables and some new columns. Nothing is removed, renamed or changed;
every Logo Studio table is still empty except the model list, settings and spending, which aren't touched.
Before it runs: check point-in-time recovery on the CRM Postgres, as with every change.

## New columns on existing tables

| Table | New column | What it holds |
|---|---|---|
| `logo_jobs` | `browser_id` | Anonymous browser ID for public visitors before they give an email |
| `logo_jobs` | `is_test` | Yes/no, default no: test jobs, left out of the numbers |
| `logo_jobs` | `stripe_receipt_id` | Stripe receipt ID (payment ID columns already exist) |
| `logo_jobs` | `file_pack_key` | Where the final file pack is stored in the R2 bucket `towngrid-logos` |
| `logo_jobs` | `refund_clock_paused_at` | When the 30-day refund clock was paused (a Design Session opened); empty = running |
| `logo_jobs` | `refund_clock_paused_days` | Days already paused, added to the 30 days, default 0 |
| `logo_rounds` | `seann_note` | Seann's personal note on a "Seann's picks" round |
| `logo_concepts` | `session_id` | The Design Session that made it (empty = a normal round); this is the "made in Design Session" flag |
| `logo_concepts` | `starred` | Yes/no, default no: Seann's star on the Design Session workbench |
| `logo_spend` | `session_id` | Which Design Session a paid call belongs to (for the running total and the $10 session cap) |

## New table `logo_sessions` (B10 Design Session)
id, job (deleted with the job), opened at, opened by (user), opened from (button / Slack alert),
closed at, outcome (happy_files_sent / refunded / other), outcome note, cost cap (default $10.00),
diagnosis (Claude's opening text), Claude chat (list of messages), lesson (Claude's short lesson), created/updated.
Running cost is not stored; it's the sum of that session's rows in `logo_spend`.

## New table `logo_prompt_lessons` (B10)
id, session (kept if the session goes), job (kept if the job goes), industry, style, lesson text,
suggested change (to the prompt rules or questionnaire), status (suggested / approved / rejected),
approved at, approved by, active (yes/no, so a lesson can be switched off, never deleted), created at.
Claude reads only approved, active lessons when writing prompts.

## Needs no database change
- "Ask for email before round 1" (default off) and "use Pro Vector in the final touch": stored in
  `logo_settings.extra`, which already exists.
- "Seann's picks" round: `logo_rounds.kind` is free text; it becomes a new kind `seann_picks`.
- "PNG, then SVG with Recraft Vectorize": `logo_models.output` is free text.

## How it's made
Edit `shared/schema.ts`, run `npm run db:generate -- --name logo_studio_b9_b10`, check the SQL
contains only `CREATE TABLE` and `ADD COLUMN`, commit `migrations/0016_…sql`; Railway's pre-deploy applies it.
