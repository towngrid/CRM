# TownGrid CRM: what it is and what it does (as of Dec 18, 2026)

This is a plain-English overview to share with another assistant (for example ChatGPT). The screenshots in the attached PDF follow the same order.

## The business in one paragraph
TownGrid (owner: Seann) helps local small businesses on Long Island (restaurants, pizzerias, groomers, salons, trades) look accurate and up to date online. It sells "Get Seen" (Google profile, website, social kept current) and online ordering, plus time back for the owner. It does not sell cheap websites. The CRM is TownGrid's private sales and client tool. It finds local businesses, checks how they look online, scores them as prospects, helps Seann prepare visits and emails, and runs the first 30 days once a business becomes a client. It also includes a Logo Studio for making logos with AI.

## Who uses it
Only Seann (admin) for now. Sign-in is by email: you type your address and get a one-time code. There are no passwords. Business owners never log in. They only open private links (for example the tech questionnaire).

## Where it runs
A web app at crm.towngrid.net, hosted on Railway with its own Postgres database (point-in-time backups). It is built with Node/TypeScript and React.

## Current status and limits
- **Cold email sending is OFF** until TownGrid's written SEAP approval arrives (expected soon). Everything is built and tested privately. Test emails go only to Seann's own addresses.
- Cold email will come from seann@towngrid.contact (a separate Google Workspace being warmed up), never from towngrid.net.
- The CRM never scrapes Facebook, Instagram, Yelp, BBB or delivery-app pages. It only uses Google search results about them, plus the business's own website.
- It stores no passwords for clients. Client logins live in 1Password, one vault per client. The CRM only notes where each one is kept.
- Paid steps (Google searches through SerpAPI, AI calls) always show a cost estimate first and run only when Seann clicks. Monthly budgets are capped.

---

## The screens, in menu order

### 1. Dashboard
**What it shows:** real numbers for this month and last month: businesses approved from searches, new deals, value of deals won, tasks completed. Recent activity appears in readable sentences ("Stage changed to Site Visit Booked for …").
**Used for:** a quick morning look at how sales are moving.

### 2–3. Business Search (the lead finder)
**What it does:** Seann picks a business type and towns or ZIP codes. The CRM finds local businesses on Google Maps, then checks each one automatically:
- **Pass 1 (free):** opens their own website (if any) and checks whether it works and is current. It looks for ordering buttons and which company runs them (Slice, ChowNow, DoorDash, GloriaFood, etc.), social links, emails on the site, and signs of a chain.
- **Opportunity score and tier (A/B/C):** points for what TownGrid can fix or sell (no website, broken or old site, no online ordering, GloriaFood users who must switch by spring 2027), plus "alive" points (recent reviews, activity). Every reason is shown. The point values can be changed in Settings.
- **Pass 2 (paid, about 3 searches per business):** a deeper Google profile check for higher-scoring businesses: is the profile unclaimed, does the owner reply to reviews, are there owner photos, are there posts.
- **Find missing emails:** cheapest method first (website, search snippets, one Google search, then an AI web search as a last resort). An email is kept only if it really belongs to the business.
- Already-found businesses are skipped in new searches for free. Businesses can be set aside (chain, closed, not a fit).
- **Approve** moves a business into Contacts and the Pipeline, carrying all the research with it.

**Used for:** building a ranked list of the best local prospects for a town, then choosing who to visit, call or email.

### 4. Contacts
Every approved business with its List (Get Seen or Ordering), lead type (for example "Starting from scratch", "Social but no website", "Old or broken website"), industry, owner name and email. You can filter and export.

### 5. Pipeline
Deals on a board in 12 stages, from New Lead through Left Message, Site Visit Booked, proposal and so on, to Won or Lost. Each deal holds one plan from TownGrid's price list (editable in Settings). Moving a deal to **Won** creates a Client automatically.

### 6–7. Deal page (activity, email history, sequences, notes, Research tab)
One page per prospect. The **Research** tab holds the pre-visit research: the Google profile state, website state, delivery apps, social accounts, the owner's first name and whether it is confirmed, the best plan, and "the one thing to show" (the single most convincing problem to point at). It is filled automatically from Business Search, and Seann can type in his own findings.

### 8. Pre-visit brief
A one-page printable summary of the Research tab, taken along to an in-person visit: who the owner is, what to show, which plan to offer, and the likely objection with its answer.

### 9–10. Clients (the first 30 days)
Each won deal becomes a client with a number (TG-0001 …). The client page has:
- **Website switch:** TownGrid builds their site, or keeps their existing one. The checklist adapts.
- **30-day checklist:** setup steps marked Owner, TownGrid or Both, with done dates and proof. The master list is editable in Settings.
- **Before-and-after card:** a "before" snapshot of their Google profile and website from the day they signed. Monthly re-checks (paid, on Seann's click) show what improved. This is the proof of value for keeping clients.
- **Accounts card:** every online account (Google, Facebook, domain, ordering…): who owns it, what access TownGrid has, where the password is kept (1Password, never in the CRM). There is a "Leaving" checklist so an ex-client leaves with everything in their own name.
- **Tech profile:** 16 questions about the owner's current setup (website, domain, who has access, what they want help with). Seann copies a private link; the owner fills it in on their phone without logging in. Answers flag "access to sort out" problems.
- The Clients list also shows "monthly checks due" and a combined "what clients need" list.
- Safety rule: owners never send verification codes to TownGrid. The CRM hides anything that looks like a code before saving a text or email.

### 11. Tasks
Seann's to-dos, linked to contacts and deals.

### 12. Outreach (email sequences)
Two cold-email tracks of 5 emails each:
- **Get Seen** (wording approved). Email 1 has five versions picked automatically by lead type; emails are spaced over about 20 days.
- **Ordering** (wording not written yet).

Emails fill in the town, business type and "the one thing to show". Any missing fact holds that email instead of sending something wrong. Safety rules: a slow daily ramp (5, 10, 20, then at most 30 a day), a never-email list (unsubscribes, STOP replies, bounces), automatic pause if bounces pass 3%, an unsubscribe link and mailing address in every email, and a reply stops the sequence. **Sending is switched off until SEAP approval.**

### 13. Inbox
Replies to TownGrid's emails, read from seann@towngrid.contact through the Gmail API every 5 minutes. A reply stops that business's remaining emails; "STOP" adds them to the never-email list.

### 14. Reports
Basic sales reports (more planned once real outreach starts: results by lead type and score).

### 15. Settings
- Plans and prices
- Opportunity score points and tier lines
- Industries list
- 30-day checklist master list
- Outreach (switch status, Gmail connection, daily cap, mailing address, never-email list)
- Test business (a fake "TEST Sample Pizzeria" for safe testing)

### 16. Users
Admin screen to add team members (only Seann today).

### 17. Seq Test
Sends a full 5-email sequence to Seann's own inbox through Gmail, to check wording, the footer and that replies show up in the Inbox. It works while real sending is off.

### 18–20. Logo Studio (admin only, being tested)
An AI logo service for clients:
- **Questionnaire** about the business, style, colors and things to avoid, which becomes a "living brief".
- **Rounds:** up to 5 rounds plus an optional "final redraw". Three AI image models (OpenAI GPT-Image, Google Nano Banana, Recraft) each draw concepts. Claude writes the prompts and checks every logo for quality: exact business name, readable small, works in one color, no brand lookalikes. Seann picks one per round and says what to keep or change.
- **Customer view** hides model names and costs. A **bake-off** card compares which model did best.
- **Spending:** a daily cost cap, with every paid call logged. A full 5-round test logo cost about $2.10.
- Still to come: file pack delivery (final SVG/PNG set), watermarked previews for customers, the Tagline Writer.

---

## What is planned next
- **7d, owner to-do coach:** one friendly next step at a time for the client. Praise uses only real facts from their before-and-after card. Messages are drafted for Seann to approve.
- **7f, client timeline:** everything that happened with a client in one place.
- **7e, photo collection** from clients.
- **7g, AI assistant (Claude Duet):** it starts by watching, summarizing and drafting for approval, and earns more trust over time. It never handles money or account access.
- **Google Business Profile performance numbers** (calls, directions, clicks) once a real client makes TownGrid a Manager on their profile.
- **Before the first real cold email:** SEAP approval, a mailing address (PO box), unsubscribe links on go.towngrid.contact, Gmail warm-up finished, and Ordering email wording.

## How to help Seann with this CRM
Seann is non-technical. Ideas, wording (emails, scripts, questionnaires) and planning are most useful as plain text he can approve. Changes to the CRM itself are made by Claude Code in the project, one checked step at a time.
