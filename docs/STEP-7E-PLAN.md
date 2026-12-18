# Step 7e plan: client photos and videos (draft for Seann, Dec 18, 2026)

**Goal (spec 7e):** each client's photos and short videos in one place on the client page, with a status and where each is used, following the photo rules: the person in a photo approves it, and an edited photo still shows the real thing.

## Where the files live (**approved by Seann, Dec 18**: private bucket in his Cloudflare R2)
Pictures and videos are too big for the CRM's database, so they need a file store. My recommendation:

- **A new private bucket, `towngrid-client-photos`, in your existing Cloudflare R2.** R2 is already on in your account for `towngrid-backups` and `towngrid-logos`, so this is not a new account or sign-up, and nothing is public: no public link, no custom domain. Only the CRM can read it, and only signed-in users see the pictures.
- **Its own access key**, limited to this one bucket (read and write), so it can't touch your backups or logos. You'd create it in Cloudflare and put it into 4 Railway variables yourself: `R2_ACCOUNT_ID`, `R2_PHOTOS_BUCKET`, `R2_PHOTOS_ACCESS_KEY_ID`, `R2_PHOTOS_SECRET_ACCESS_KEY`. I'd give you the exact clicks, and you'd never paste a key in chat.
- **Cost:** R2's free allowance covers the first 10 GB stored each month, with no download fees. After that it's about 1.5 cents per GB a month (please confirm on Cloudflare's R2 pricing page when you create the bucket). 10 GB is roughly 2,000–3,000 phone photos plus some short videos.
- **SEAP:** this is inside an account you already have and is fully private, but it is a new setting in a business account, so it's your call whether to do it now or after the approval arrives. Either way I can build the screens now. Until the variables are set, the Photos card just says "Photo storage isn't connected yet."

## What you'd see: a Photos card on the client page
- **Add photos or videos:** pick several at once. On your phone it opens the camera roll, so you can add photos while standing in the shop. Photos up to 25 MB each and videos up to **200 MB** (Seann, Dec 18: 200 MB lets a 30-second clip filmed in 4K on a newer phone through; the same limit for the owner upload link; storage stays small because videos are deleted after 90 days).
- **A grid of small previews.** Photos get a small preview made automatically. Videos show a play symbol and open in full when clicked. Every picture opens full size, through a private link that only works for a few minutes.
- **Each photo or video has** (following `docs/PHOTOS-AND-VIDEO.md`, Seann's rules of Nov 24):
  - **Status:** Received → Cleaned up → Waiting for OK → Approved → In use (or Not using). At "Waiting for OK" you record the owner's answer: **Approve**, **Try again** (with their note, e.g. "less bright"; it goes back to Cleaned up) or **Use my original** (the original is approved instead).
  - **Spot or list:** where it's meant to go. Either a named site spot ("Top of the page (hero)", "Come see us", "Our story", "Team: Dana", or any name you type) or one of the lists **Gallery**, **Before and after**, **Menu item** (with the dish name). The full per-section spot checklist with example pictures belongs to the owner dashboard later; this is the CRM's simple version.
  - **Used on:** Website, Google, Facebook/Instagram, Other (tick all that apply).
  - **Where it came from:** the owner took it / from their old menu, website or social **with the owner's written OK** (you tick that the OK was given). The card reminds you: never photos from delivery apps, other businesses or stock sites.
  - **People in it?** Yes/No. If yes:
    - **"The person in it said OK to be on the website"** must be ticked before it can be marked **In use** (the CRM won't allow it otherwise), and
    - the approval must come from **the person in the photo, not only the owner**; their "Try again" or "Use my original" wins.
    - The card shows the light-touch rule: fix light, color, background and crop only; **never change the face, body, skin, teeth, hair or age.**
  - **Edited version:** "Add the cleaned-up version" keeps the original next to the edited one, always, with the honesty rule: *it must still show the real thing (same dish and portion, the actual groom, the actual yard; before and afters never changed).* The AI cleanup itself happens outside the CRM for now.
  - **Caption or note**, and **who sent it** (you, or the owner).
- **Counter toward the checklist:** "7 of 10 photos · 1 of 2 videos received" next to the checklist step "Photos collected: at least 10 photos and a few short videos". You still tick the step yourself. The card also shows the suggested shot list (outside, inside, people, the work, results, before and afters; videos: walk-in, the work, owner saying hello) to send the owner.
- **Delete** asks first, then removes the file from storage for good.

## Videos are deleted after 90 days (Seann, Dec 18)
Videos are big and are usually uploaded for one job (for example a clip for the Google profile), so they don't stay forever. Photos are kept.
- **Video that has done its job** (status **In use**, or marked **Not using**): deleted automatically 90 days after it was added. Its line stays on the Photos card and the timeline ("Video deleted after 90 days"), but the file is gone.
- **Video whose job isn't done yet** (still Received, Cleaned up or Approved by owner): **never deleted without warning you.**
  - At **day 83** it shows a heads-up: "Deletes in 7 days unless you use it".
  - At **day 90** it is held, not deleted, and shows a warning on the client page and the Clients list: "2 videos are 90 days old but haven't been used yet."
  - You then choose: **Use it** (set In use, then it's deleted on the next daily check), **Not using** (deleted), **Keep 30 more days**, or **Delete now**.
- The check runs once a day. Each video shows its dates: "Added Dec 18 · deletes around Mar 18".
- **Timeline lines** (7f): "12 photos added", "Photo approved by owner", "Photo marked In use: Google", "Photo deleted".

## Owner upload link (part 2, after part 1 is checked)
Like the questionnaire link: "Copy photo upload link" gives a private link, valid for 30 days, for one client. The owner opens it on their phone (no login), picks photos and videos, and they arrive as **Received, from the owner**. The page reminds them to only send photos of people who said OK. Sending it to real clients waits for SEAP, the same as the questionnaire.

## Database (additive only, under the Dec 15 rule; backup point checked first)
One new table, **client_photos**: client, storage key, preview key, file name, type (photo/video), size, status, used on, note, has people, person OK, original (for edited versions), sent by, added date, **keep until** (videos: added + 90 days, moved by "Keep 30 more days") and **file deleted on**. Nothing else changes.

New building block: Amazon's standard S3 library, which is how programs talk to R2. It's free and open source, and has no account of its own.

## Questions for Seann (my recommendation in brackets)
1. **Private bucket and its key in Cloudflare R2:** approved by Seann, Dec 18.
2. **Photo rules:** done. Seann pasted `claude/PHOTOS-AND-VIDEO.md` (Dec 18); saved as `docs/PHOTOS-AND-VIDEO.md` and followed above.
3. **Size limit** of 25 MB per photo? (Yes. Videos: 200 MB, decided Dec 18)
4. **Owner upload link** as part 2? (Yes, after part 1 is checked)
5. When a client leaves, add **"Download all photos"** (one zip file) to the Leaving checklist, since the photos belong to the business? (Yes, in part 2)

## Not in 7e
Automatic photo editing, picking photos for posts (later, with Upload-Post), and the assistant (7g).
