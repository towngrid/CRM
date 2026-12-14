# Decisions, Dec 12, 2026 (logo and platform chat)

Pricing and product decisions Seann made on Dec 12. **Docs to update to match:** START-HERE (plans), TownGrid Business Reference, SALES-PITCHES, TOWNGRID-FAQ, WEBSITE-BRIEF (pricing page), and the plan list in TownGrid HQ (`shared/dealPlans.ts`).

## Plans
| Plan | Price | What's in it |
|---|---|---|
| **Website (new)** | **$79/month, no setup fee** | The website built by TownGrid, hosting, the owner editing dashboard (My TownGrid), the catalog, request forms, payment buttons. No Google profile, reviews, social posts, articles or logo. |
| Get Seen | $129/month | Everything in Website, plus Google Business Profile and reviews, social posts, one article a month, and **the logo (included from Dec 12)**. |
| Get Seen Plus | $199/month | Unchanged (Dec 5), includes the logo. |
| Logo | $49 one time | Public Logo Maker (LOGO-STUDIO-SPEC). Included in Get Seen and Plus. |

- **No one-time website option.** Reasons: it would compete with the monthly plans (a one-time site of about $600 is about 5 months of Get Seen), a website keeps costing TownGrid every month (hosting, dashboard, domain, updates, questions), and it attracts owners who never update their site. The logo is one-time because it's truly finished once delivered; a website never is.
- The Website plan follows the same pattern as the $79 restaurant plan (website + ordering, no marketing). Upgrade pitch: "For $50 more a month, we also handle your Google profile, reviews, social posts and articles."
- Why Website at $79 rather than $59: a smaller jump to Get Seen protects it, and it matches the restaurant plan.

## Positioning against Wix, Squarespace and freelancers (Seann)
Seann expects TownGrid to win on **better support** and **less total cost once Wix's piecemeal add-ons are counted**. A search summary Seann found (Dec 12) put the alternatives at: DIY builders about $15–$35/month (owner does all the work), a freelancer about $500–$1,500 up front plus $15–$45/month hosting.
- **⚠ Verify before using in any pitch or on towngrid.net:** check Wix's and Squarespace's current plan and add-on prices on their own pricing pages, and a few real local web designers' prices. Only claim "less cost" for specific comparisons that are checked and dated.
- Lead with time and support, not price alone: TownGrid's $79 is more than Wix's base plan, so the pitch is "we build it, keep it updated, and you have a local person who answers", plus the checked add-on comparison.

## Upgrading Website clients to Get Seen (Seann, Dec 12)
Seann expects many owners to pick the Website plan, and plans to keep offering them the upgrade (discounts, free trial periods, campaigns) until they move to Get Seen.
- Website clients are already paying TownGrid customers, so the upgrade is mostly reached **inside My TownGrid and by email**, which costs nothing, not paid ads.
- **Show what they're missing, from their own numbers:** a "Your Google profile" card in My TownGrid with their Google profile check score (the 60-second audit), unanswered reviews and competitors' activity; each with "Get Seen handles this".
- **Offers:** e.g. 60 days of Get Seen free, or the first 3 months at a lower price. When a trial ends, the client **chooses** to keep Get Seen; no automatic price increase without clear, recorded consent up front (check NY's automatic-renewal rules before running a trial that converts on its own).
- **Don't wear them out:** at most one upgrade offer a quarter, and no steady discounting (it teaches clients to wait for the next deal).
- **Track it in TownGrid HQ:** Website clients, offers sent, trials started, upgrades, and who drops back.

## Catalog (pricing confirmed by Seann, Dec 12)
- **Confirmed:** up to **25 items included** in the Website and Get Seen plans; **$29/month add-on** for a bigger catalog with order requests and delivery quotes. Seann: "if you're the kind of store that has more than 25 items, you can probably afford the extra $29."
- **How catalog payments work (no payment links for owners to manage):** the price lives on the item in the catalog data. When the owner taps **Send total** on an order request, TownGrid creates a one-time Stripe payment page in the owner's own Stripe account for that exact order (the items, their prices, the delivery charge, tax) and texts/emails the customer the link. Owners never create, paste or assign payment links; changing a price in the catalog is the only step. This uses the in-site checkout work in STRIPE-PAYMENTS-SPEC (prices from the owner's data, direct charges on the business's own Stripe account, no TownGrid fee), not per-item Payment Links. Per-item Payment Links (PAYMENT-BUTTONS-SPEC, "start here") stay only for a few fixed items TownGrid sets up early (e.g. a deposit or gift certificate), never for the catalog.

- **When the payment page is made:** when the owner taps **Send total** (after confirming the items and adding any delivery charge), built from the catalog prices at that moment. The price is **locked once sent**: a later catalog price change doesn't affect an order already quoted; new orders get the new price.
- **"Pay right away for pickup" setting (decided Dec 12): off by default.** When an owner turns it on, pickup-only orders skip the request step: the customer pays at checkout, with the payment page built from current catalog prices the moment they tap Pay. Delivery orders still go Request → Send total → Pay. Reason it's off by default: the catalog doesn't count stock, so a customer could pay for something sold out and the owner would have to refund. Seann: a store that knows it won't run out (e.g. thousands of items always in stock) may want it on. The setting screen says this plainly, and the owner can mark items Sold out to stop them being bought.

- **Checkout wording (Seann, Dec 12):** the customer ticks **"Request Local Delivery"**: Request Local Delivery → Send total → Pay. The wording tells customers why the final total comes a little later.
- **Owner alerts must be failproof (Seann, Dec 12)** so customers don't wait and abandon: instant text + email, reply-by-text with the delivery charge, optional saved delivery prices by town (auto-send off by default), a reminder text and phone call at 10 minutes, a backup person at 20, the customer offered pickup at the promised time, and a polite expiry. Details in MY-TOWNGRID-SPEC ("Request Local Delivery").

### Earlier proposal (kept for reference)
- A light catalog in My TownGrid: items with photo, description, sizes or options, price, categories, Sold out / Hide switches, a Featured spot; up to 3 custom questions per item (e.g. "Message on the cake", "Pickup date"). No stock counts, shipping labels or returns system.
- Orders: **Request → Quote → Pay.** Customer requests (pickup or local delivery); owner confirms and adds the delivery charge from their driver's quote; customer gets a text with the exact total and a Pay button. The customer always approves the final amount (no charging a card more after checkout).
- Proposed pricing: up to 25 items included in the Website and Get Seen plans; a bigger catalog (up to ~200 items) with order requests and delivery quotes as a **$29/month add-on**; one-time help loading a big catalog (or included in Plus).
- Sales tax is the owner's responsibility (Stripe can calculate it for a fee, or the owner enters it); say so in the owner terms.

## Also decided Dec 12 (see their own docs)
- Logo Studio and the public Logo Maker: `claude/LOGO-STUDIO-SPEC.md`
- Site Studio (owners choose from 3 homepage options): `claude/SITE-STUDIO-SPEC.md`
- The internal software is renamed **TownGrid HQ**; the client side is **My TownGrid**: `claude/TOWNGRID-HQ.md`

## Added Dec 13
- **Client login address: `my.towngrid.net`** (Seann). My TownGrid lives there, separate from the towngrid.net marketing site; replaces `towngrid.net/dashboard`. Logo files and Site Studio picks for clients are inside it. Private preview: `my-preview.towngrid.net` (Cloudflare Access lock). Internal: TownGrid HQ is at `crm.towngrid.net` today (optionally `hq.towngrid.net` later).
