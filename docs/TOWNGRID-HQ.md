# TownGrid HQ — renaming the CRM into TownGrid's internal platform (Dec 12, 2026)

**Decided by Seann, Dec 12:** the internal software is now called **TownGrid HQ**. The CRM becomes one part of it. Reason: it has grown from a CRM into a real software platform (lead finder, outreach, clients, Logo Studio, Site Studio, more to come), and anyone Seann hires later should log into "TownGrid HQ", not "the CRM".

## What changes (what people see)
- **Name everywhere a person sees it:** sign-in page, page titles, header, emails the system sends to Seann or staff ("TownGrid HQ"). Replaces "TownGrid CRM" (which replaced "ESyCRM" in LEAD-FINDER-SPEC step 0).
- **Menu organized into areas:**
  - **Sales**: today's CRM: leads, lead finder, pipeline and deals, outreach and email sequences, inbox, pre-visit briefs, Snap a Lead.
  - **Clients**: onboarding and questionnaires, First 30 days, client records, accounts, change requests, Quo texts and voicemails.
  - **Studios**: Logo Studio (LOGO-STUDIO-SPEC), Site Studio (SITE-STUDIO-SPEC), and future studios.
  - **Marketing**: TownGrid's own marketing (link to the marketing engine and its status; the engine stays a separate service).
  - **Settings**: AI models, costs and caps, users and roles, outreach settings, integrations.
- **Home screen**: one overview across areas (today's tasks, jobs needing Seann such as "Needs Seann" logo jobs, new leads, alerts).
- **Roles by area**: Admin (Seann: everything). The existing salesperson role becomes a role that sees **Sales** only (their own leads, as today's data isolation). Add roles later as people are hired (e.g. a designer who sees Studios only). Settings, costs and money are Admin-only. Every action keeps its "who did it" in the timelines.
- **Address (optional, any time):** a clean custom address such as `hq.towngrid.net` (Railway custom domain + Cloudflare DNS record), still behind the email sign-in and `noindex`, and not linked from anywhere public. Until then, the Railway address keeps working.

## What does NOT change
- The Railway service name `crm`, the GitHub repo, the database and table names, Railway variable names and all webhook/callback URLs (e.g. the Gmail callback). Renaming those risks breaking things and gains nothing. Code and docs may keep saying "crm" internally; only what people see changes.
- The client-facing owner dashboard stays separate (**My TownGrid at `my.towngrid.net`**, decided Dec 13; MY-TOWNGRID-SPEC). Clients never see TownGrid HQ.

## Specs to read with this in mind
LOGO-STUDIO-SPEC and SITE-STUDIO-SPEC say "the CRM" in places: read that as **TownGrid HQ** (Studios area). Logo Studio's "Lost your files?" and client logo files belong to the client side, not HQ.

## For Claude Code
1. Rename the visible name and reorganize the menu into the five areas above, without moving any page's address unless needed (keep old links working with redirects if any move).
2. Roles by area as above; test that a salesperson account sees Sales only.
3. Update the repo's CLAUDE.md to say the app is TownGrid HQ (service `crm`).
4. Report to Seann with a screenshot of the new menu.
