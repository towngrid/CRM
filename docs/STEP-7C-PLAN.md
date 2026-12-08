# Step 7c: before-and-after proof (plan for Seann's OK)

Written Dec 7, 2026. Part of docs/STEP-7-CLIENTS-SPEC.md. **Nothing built yet.**

**Goal:** every client sees real, measured change since they joined: "Google profile: unclaimed → claimed", "Recent reviews answered: 0 of 10 → 10 of 10", "Owner photos: 0 → 14". Only measured facts, never promises. The same facts feed the monthly report and the coach praise in 7d.

Two parts, built and checked one at a time.

---

## 7c-1: snapshots from public Google information (can be built now)

### What a snapshot records
- **Google profile:**
  - claimed or unclaimed
  - rating and review count
  - owner replies to the newest 10 reviews
  - whether a 1–2 star review has no reply
  - date of the last "Update" post
  - number of owner photos
  - date of the newest review
- **Website:**
  - loads or not
  - phone-friendly
  - copyright year
  - whether Google's Website button goes to the right place
- **Social:** Facebook and Instagram found, and whether they're linked from the website.

### The day-1 "before"
- **From Business Search, free:** if the client was approved from Business Search (most will be), its record already holds these checks from when it was found. The CRM copies them as the "before" with their real date: **0 credits**.
- **If those checks are more than 60 days old,** the CRM offers a fresh check instead, at about 3 credits, so the "before" reflects the day they joined.
- **Clients not found through Business Search** (added by hand, or the test business) don't have a Google listing linked yet. A **"Find on Google"** step looks up the business by name and town (1 credit) and you confirm the right listing. Then the check runs (about 3 credits).

### Monthly re-checks
- On the Clients page, a **"Monthly checks due"** line shows which clients are due. One button runs them, with the cost shown first, for example "Check 5 clients: about 15 credits".
- **Nothing ever runs by itself.** Every check is your click, as with every search so far.
- You can also run a single check any time from a client's page.

### The Before-and-after card (client page)
- Three columns: **Before** (with date), **Latest** (with date), **Change**.
- Only rows where something was actually measured. Improvements in green, anything worse shown plainly.
- History is kept, so later months can show the whole trend.

### Database change (needs Seann's OK; backup checked first)
- **New table `client_snapshots`:** client, date taken, kind (before / monthly / one-off), where it came from (Business Search record or fresh check), the measured facts, and credits used.
- **New field `clients.google_place_id`:** the client's Google listing. It's filled automatically from Business Search, or by "Find on Google".
- Nothing removed, nothing else changed.

### Cost
- **The "before":** usually **0 credits**. Otherwise about 3, plus 1 if the listing must be found.
- **Each re-check:** about **3 credits**, at most 4.
- **Example:** 10 clients checked monthly is about **30 credits a month**, out of the 900 monthly limit already set for SerpAPI.

---

## 7c-2: Google's own numbers (later, needs a Google approval)

You asked for these as the "before": the past months of **calls, direction requests and website clicks** (and profile views) for each client's Google profile. These numbers are **private to the profile's owners and managers**, so they can't be read from public search. They come from Google's **Business Profile Performance tools** once TownGrid is a Manager on the profile (already a checklist item).

### What it needs (Seann, step by step when we get there)
1. **A Google Cloud project under towngrid.net** (not the towngrid.contact cold-email one). It's free.
   - The Google account that is Manager on client profiles (e.g. seann@towngrid.net) connects it, the same way Gmail was connected.
2. **An access request to Google** for the Business Profile tools. Google reviews these requests and can take days to weeks. The form asks about the business and how the data is used.
   - Not yet checked: the exact current form and wait time. Check those when we start.
3. **After approval:** a **"Connect Google Business Profile"** button in Settings, like Connect Gmail. The CRM then reads each client's monthly figures once TownGrid is their Manager, saving the months before they joined as the "before" and each new month after.

### Notes
- **Free:** these tools have no per-use charge.
- **Timing:** it can't really be tested until a real client has made TownGrid a Manager, which waits for the SEAP approval.
- **No promises:** the figures are shown exactly as Google reports them.
- **Database:** it stores its figures in the same snapshots table. Its own database change, if any, is shown first.

---

## Suggested order
1. **Seann OKs the 7c-1 database change.** The backup point is checked right before.
2. **Build 7c-1:**
   - the "before" from Business Search
   - "Find on Google"
   - single and monthly checks, each showing the cost first
   - the Before-and-after card
3. **Seann checks it on the test business.** One "Find on Google" plus one check is about 4 credits, with his OK.
4. **7c-2 later:** start the Google access request early, since the wait is out of our hands, and build the connection once approved.

---

## 7c-2 update (Dec 7): Google's access rules, checked on Google's developer pages
Sources: developers.google.com/my-business/content/prereqs and /basic-setup (read Dec 7).
- **Eligibility:** the applicant must "manage a Google Business Profile that is verified and active for 60+ days" (TownGrid's own, or one "belonging to one of the clients they manage") and "have a website representing the business listed on the GBP". The form must come from an email address that is an owner/manager on that profile.
- **So TownGrid can't apply yet:** TownGrid's own profile is disabled ("Business not eligible") until the SEAP approval and the appeal, and there are no clients yet. ESyPet's profile can't be used (separate business, and it's unclaimed).
- **Apply when:** the first real client has added TownGrid as Manager on a profile that's been verified for 60+ days and lists their website, or TownGrid's own profile is restored and has been active 60 days.
- **The form:** support.google.com/business/contact/api_default → "Application for Basic API Access"; it asks for the Google Cloud **project number**. Review time isn't stated; a follow-up email arrives. Approved = 300 QPM quota on the Business Profile APIs in the Cloud console (0 QPM = not yet).
- **After approval:** enable the Business Profile APIs in the Cloud console (the setup page lists seven, starting with "My Business Account Management API" and "My Business Business Information API"; the Performance API that gives calls, directions and website clicks is enabled the same way: confirm its exact name then). OAuth scope: `https://www.googleapis.com/auth/business.manage`.
- **Prep that can be done now (free):** (1) a Google Cloud project under towngrid.net, "TownGrid Business Profile", and note its project number; (2) in the towngrid.net Google Admin console, make sure the Google Business Profile service is on (otherwise Google answers "403 PERMISSION DENIED").
