# TownGrid cold email sequences: Get Seen and Ordering (DRAFT for Seann)

Written Nov 28, 2026; Get Seen email 1 rewritten with Seann Dec 1. **Drafts: Seann edits them, then they go to the CRM as `docs/EMAIL-SEQUENCES.md` to replace the placeholder wording in Step 6a.** Nothing sends until the written SEAP approval, the warm-up is finished, and `ENABLE_OUTREACH_SENDING` is on.

## Decisions (Nov 28)
- **Two tracks only: Get Seen and Ordering.** No separate sequence per product. Get Seen Plus, the $49 logo and the $29 customer emails are offered at the visit or after the sample website, not in cold email. One simple offer works best with someone who's never heard of you, and at 30 emails a day, more tracks would split the results too thin to learn from.
- **Email 1 changes by lead type** (the opening paragraph only). Emails 2–5 are shared within each track.
- Ordering-list restaurants get the Ordering track. It mentions Get Seen once (email 4), because restaurants score Get Seen points too.

## Rules for every email (from the spec and SALES-PITCHES.md)
- **From:** Seann Sackett <seann@towngrid.contact> (confirmed Dec 1). Every link points to towngrid.net. **Signature:** Seann Sackett, TownGrid · towngrid.net. **No phone number in the signature for now (Seann, Dec 1):** he wants to be fully comfortable with his answers, pitches and promises first. Revisit later.
- **Greeting:** "Hi {first_name}," only when the owner's name is **Supported**. Otherwise "Hi {business} team,".
- **Footer, every email:** TownGrid's mailing address, plus "Not interested? Reply STOP or unsubscribe here: {unsubscribe_link}". Honor it permanently.
- **Honest subject lines.** Nothing pretends to be a reply ("Re:") or an invoice.
- **No promises** about Google rankings, results or numbers. Savings are always "estimates".
- **No running down other companies.** It's fine to state a fact about the owner's own site ("your Order button goes to {delivery_app}"), but never criticize the app or whoever built their site.
- **Plain text, short** (under about 120 words), one question per email, no images, at most one link.
- **The sequence stops** on any reply, bounce or unsubscribe.

## Fields the CRM fills in
`{first_name}`, `{business}`, `{town}`, `{type}` (e.g. "pizzeria", "dog groomer"), `{finding}` (the "one thing to show" from the Research tab, written as a short phrase, e.g. "your Google profile has 6 reviews nobody has answered"), `{delivery_app}` (the app their own site's Order button goes to, from check 6b), `{review_count}`, `{unsubscribe_link}`.

**If a field is empty, the email doesn't send.** It goes to Seann for a fix instead, so nobody ever gets "Hi ,".

---

## Track 1: Get Seen (every local business)

Timing: email 1 day 0, email 2 day 3, email 3 day 7, email 4 day 12, email 5 day 20. Weekdays only, morning.

### Email 1 (day 0): pick the version by lead type
Rewritten with Seann, Dec 1:
- mention his 20+ years running small businesses on Long Island
- **no price in email 1** (it moves to email 3), and offer the free sample website or website refresh instead
- end with a "quick reply" ask

**Closing line (pick automatically):**
- **[SAMPLE READY]** when the contact has a sample site link saved: "Oh, and I also put together a {site_word} for {business}. I can show you that too if you like."
- **[NO SAMPLE]** otherwise: "Oh, and I can put together a free {site_word} for {business}, so you can see what it could look like. Just say the word."
- `{site_word}` = "website refresh" when they have a website, "sample website" when they don't.
- **Never claim a sample exists when it doesn't.**

**Subject:** {business} on Google

**Version A, "Starting from scratch" (no website, no social):**
> Hi {first_name},
>
> I was looking up {type}s in {town} and found {business}, but no website or social pages. A lot of owners skip that because they figure it costs a fortune and eats their evenings.
>
> I've run small businesses here on Long Island for over 20 years, so I know how little time there is for this stuff. Now I set up and keep up websites, Google profiles and social media for local owners, so customers can find them and get the right information.
>
> A quick reply from you and I'll send you what I found that might help new customers find you more easily. [CLOSING LINE]

**Version B, no website but active on social:**
> Hi {first_name},
>
> I came across {business}'s Facebook page while looking up {type}s in {town}. You clearly have customers who love you, but there's no website for Google to show people who search.
>
> I've run small businesses here on Long Island for over 20 years, so I know how little time there is for this stuff. Now I help local owners keep their website, Google profile and social media up to date, so customers find them and get the right information.
>
> A quick reply from you and I'll send you what I found that might help new customers find you more easily. [CLOSING LINE]

**Version C, website problems (old, broken, not phone-friendly):**
> Hi {first_name},
>
> I was looking up {type}s in {town} and opened {business}'s website on my phone. {finding}.
>
> I've run small businesses here on Long Island for over 20 years, so I know how little time there is for this stuff. Now I help local owners keep their website, Google profile and social media up to date, so customers find them and get the right information.
>
> A quick reply from you and I'll send you what I found that might help new customers find you more easily. [CLOSING LINE]

**Version D, unclaimed Google profile:**
> Hi {first_name},
>
> I was looking up {type}s in {town}, and Google shows a listing for {business} that nobody has claimed. Until someone does, you can't answer your reviews, add photos, or catch it when strangers suggest changes to your hours or phone number.
>
> I've run small businesses here on Long Island for over 20 years, so I know how little time there is for this stuff. Now I help local owners claim their Google profile and keep it up to date, along with their website and social media.
>
> A quick reply from you and I'll send you what I found that might help new customers find you more easily. [CLOSING LINE]

**Version E, claimed but neglected Google profile:**
> Hi {first_name},
>
> I was looking up {type}s in {town} and pulled up {business} on Google. Your customers clearly like you, but {finding}.
>
> I've run small businesses here on Long Island for over 20 years, so I know how little time there is for this stuff. Now I help local owners keep their Google profile, website and social media up to date, so customers find them and get the right information.
>
> A quick reply from you and I'll send you what I found that might help new customers find you more easily. [CLOSING LINE]

**Default (lead type unknown):** use version E with `{finding}`. If there's no finding, send it to Seann, not out.

**Signature (all emails):**
> Seann Sackett
> TownGrid · towngrid.net

### Email 2 (day 3)
Rewritten with Seann, Dec 1.

**Subject:** Quick follow-up for {business}
> Hi {first_name},
>
> Just following up in case my last email got buried. Running a {type} keeps you busy, I know.
>
> The offer still stands: a quick reply and I'll send you what I found about how {business} shows up online, plus a {site_word} you can look at. No cost, just one business owner helping out another!
>
> [VIDEO LINE, switched off until the video exists] Oh, and I made a short video showing what a business like yours looks like before and after TownGrid. Want to see it? Just reply "Send it" and I'll send it right over.

(Decided Dec 1: the video offer goes in email 2, not email 1, so each email has one clear ask. It's a reply, not a link, so the email stays plain text. A reply stops the sequence, so Seann, or later the AI assistant, sends the video link by hand. The script is in `claude/VIDEO-SCRIPT.md`.)

### Email 3 (day 7)
Rewritten with Seann, Dec 1. The first email with the price.

**Subject:** What it costs, plainly
> Hi {first_name},
>
> You might be wondering what this costs, so here it is plainly: $129 a month, no contract, no setup fee. That covers:
>
> - Your new website, built and kept up to date (email or text me a change and it's done)
> - Your Google profile kept current, with every review answered the way you would answer
> - Instagram and Facebook posts three times a week
> - A new article every month about {type} services that people in {town} search for
> - A short report each month so you can see how it's working
>
> You run {business}. I'll take care of the online side. Want me to start with that free {site_word}? I think you might like the new look.

### Email 4 (day 12)
Rewritten with Seann, Dec 1. Statistic source: BrightLocal Small Business Marketing Report 2026 (checked Nov 30; see SALES-PITCHES 1b). Check it again before go-live.

**Subject:** An honest answer about Google
> Hi {first_name},
>
> Owners often ask me, "Can you get me to the top of Google?" My honest answer: nobody can promise that, and I'd be careful of anyone who does.
>
> Here's what I can tell you. A BrightLocal survey found 61% of people start looking for a local business on Google. When they find {business}, I make sure your website makes a great first impression: the right hours, real photos, answered reviews and an easy way to call, book or stop by. That's what turns a search into a customer.
>
> If that sounds useful, a quick reply is all it takes.

### Email 5 (day 20, last)
Written with Seann, Dec 1.

**Subject:** Maybe now isn't the right time
> Hi {first_name},
>
> I haven't heard back, so maybe now isn't the right time, and I won't keep filling your inbox.
>
> When you're ready, I can show you that free {site_word} for {business}. And whenever it helps, I can keep your social posts scheduled and your online presence accurate and up to date.
>
> What I'm most excited about is how I've been able to make these services so affordable for small businesses like yours.
>
> Thanks,
> Seann Sackett
> TownGrid · towngrid.net

**Get Seen track: approved by Seann Dec 1, ready for the CRM.** No phone number in the signature for now.

---

## Track 2: Ordering (restaurants, pizzerias, food trucks)

Timing: the same as Get Seen (days 0, 3, 7, 12, 20).

### Email 1 (day 0): pick the version by what Business Search found

**Subject:** Orders from {business}'s own website

**Version A, own website sends customers to a delivery app (check 6b = Yes):**
> Hi {first_name},
>
> I was on {business}'s website, and the Order button takes people to {delivery_app}. That means customers who already found you, on your own site, are ordering through an app that charges you a commission.
>
> I set up direct ordering for local restaurants: your menu, your prices, your own drivers, a flat monthly price and no commission. I'll even pay for each customer's first $5 off.
>
> Worth a quick look? I can show you on your own menu.

**Version B, on delivery apps but no ordering of its own:**
> Hi {first_name},
>
> I noticed {business} takes online orders through the delivery apps but not directly. Those apps are great for finding new customers, but you pay commission on your regulars too.
>
> I help local restaurants add their own ordering: your menu, your prices, your own drivers, a flat monthly price and no commission. The first 2 months are free.
>
> Would you like to see what it would look like for {business}?

**Version C, no online ordering at all:**
> Hi {first_name},
>
> I couldn't find a way to order from {business} online. More people order that way every year, especially for pickup.
>
> I set up simple online ordering for local restaurants, with no commission on your orders. Customers order from your own page, and the order prints in your kitchen automatically. I drop off the tablet and printer at no charge.
>
> Want me to put together a sample with your menu?

### Email 2 (day 3)
**Subject:** Keep the apps, move your regulars
> Hi {first_name},
>
> To be clear, I'm not asking you to drop the delivery apps. They're good for finding new customers.
>
> The idea is to move your regulars to ordering from you directly. You print a small "Order direct next time and save" slip and put one in every app bag. The first direct order gets $5 off, paid by me, not you.
>
> Want me to show you how it works?

### Email 3 (day 7)
**Subject:** How setup works
> Hi {first_name},
>
> Setup takes about a day, and I do it for you:
>
> - I build your online menu from your paper menu
> - I drop off and set up a tablet and kitchen printer, free
> - We place a test order together
> - Your customers pay no service fee on pickup
>
> The first 2 months are free, and there's no contract. Any questions?

### Email 4 (day 12)
**Subject:** More than ordering
> Hi {first_name},
>
> One more thing: ordering can come bundled with your website, Google profile and social posts, so customers who find you on Google can order from you in one tap. Together it's $79 a month.
>
> For the first 10 restaurants on Long Island there's a founding-partner price of $49 a month for life.
>
> Would a quick visit to show you be worth 10 minutes?

### Email 5 (day 20, last)
**Subject:** Should I close your file?
> Hi {first_name},
>
> I haven't heard back, so I'll take it that now isn't the time, and I won't keep emailing.
>
> If you ever want to see direct ordering for {business}, just reply here and I'll stop by.
>
> Thanks, and have a great season.

---

## For Seann to check before these go to the CRM
- **Prices and offers:**
  - $129 Get Seen
  - $79 ordering with Get Seen
  - $49 founding partner for life, first 10
  - 2 months free
  - free tablet and printer
  - TownGrid-paid $5 first order
  - no fee on pickup

  Confirm they're all still current. Email 4 of the Ordering track doesn't mention the $39 listing on purpose, to keep it simple.
- **Delivery app names in Ordering email 1A:** naming the app the owner's own site links to is a fact about their site. If you'd rather never name an app in writing, change it to "a delivery app".
- **Your last name and phone number** in the signature.
- **The mailing address** for the footer.
- **Read each one out loud.** If any line doesn't sound like you, change it.
