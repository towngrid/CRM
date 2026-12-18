# Photos and video for client websites

Decided by Seann on Nov 24, 2026. This applies to every client website, template or custom, and to Get Seen Plus.

## Why this matters
The photo-style samples on the design canvas (Main St. Brick Oven, Brush & Bark and Good Day Pet Care) look as good as they do because of their photos. A site built from an owner's plain phone photos looks ordinary. So every photo a client sends goes through AI cleanup before it goes on the site.

## What we ask every client for
- **At least 10 photos and a few short videos (2 or 3, about 10 to 30 seconds each), required for every website.** We collect them during onboarding, before we build the site.
- Suggested shot list (adjust per industry):
  - **Outside:** storefront or work vehicle, in daylight.
  - **Inside:** the shop, salon, kitchen or workspace.
  - **People:** the owner, and the team if they agree (see "Photos of people" below).
  - **The work:** the work in progress (stretching dough, brushing a dog, mowing a lawn).
  - **Results:** finished products or results, which should be most of the photos (dishes, groomed dogs, finished yards).
  - **Before and afters,** for groomers, cleaners, detailers and landscapers.
- Suggested videos:
  - a short walk-in through the front door
  - the work being done
  - the owner saying hello to the camera (also useful for the Get Seen Plus avatar)
- If a client can't supply 10 good photos, we help: a list of shots to take with their phone, and later possibly a TownGrid photo visit (idea, not decided).

## One upload spot per photo on the site (decided Nov 24)
Every photo on a client's site has its own named upload spot, matching the section it appears in. That way the owner knows exactly what to take, and every photo stays organized.
- **Name it after the section:** for example "Come see us photo", "Top of the page (hero) photo", "Our story photo", "Team: Dana", "Service: Overnight at your home", "Booking section background".
- **Each spot shows:**
  - what to take, in one plain line, for example "Come see us: the front of your shop from across the street, in daylight, sign readable"
  - an example picture (from the sample sites)
  - the shape it will be cropped to (tall, wide or square)
- Onboarding becomes a checklist of these spots, made from the sections the client's site actually has. A site without a "Come see us" section doesn't ask for that photo. Each spot shows **Needed**, **Uploaded**, **Waiting for your OK** or **Approved**.
- The same spots are used later in the owner dashboard (the Photos screen lists them by section), so replacing a photo always means "replace the Come see us photo", never hunting through a pile.
- Photos that aren't tied to a section (gallery, before and afters, menu dishes) go in their own lists: Gallery, Before and after, Menu items.
- Every upload goes through the same cleanup and approval described below.

## AI cleanup and approval
- Every uploaded photo gets AI cleanup: lighting, color, sharpness, straightening, a tidier background, and cropping to fit the slot on the site. Videos get trimming, color, steady-up and slow motion where it helps.
- **The owner approves every edited photo before it goes live.** On each one they choose **Approve**, **Try again** (with an optional note such as "less bright" or "keep the sign") or **Use my original**. We keep going until the owner is happy.
- We keep the original next to every edited version, so the owner can always go back.

## Photos of people: a lighter touch
- Lesson from the K9 Shop (Nov 2026): Seann made an AI-enhanced photo of an employee. Everyone else thought it looked great, better than in real life, but she hated it and said it didn't look like her. People see things in their own face that nobody else does.
- So for any photo with a person in it:
  - **Light touch only:** fix the light, color, background and crop. **Never change the face, body, skin, teeth, hair or age.**
  - **The person in the photo approves it, not only the owner.** Their "Try again" or "Use my original" always wins.
  - We need their OK to put them on the website at all (an employee or customer can say no).
  - Offer the original next to the edited version every time.
- Pets and food can get the fuller cleanup, with the honesty rule below.

## Honesty rule for edited photos
The cleanup can make a photo look its best, but it must still show the real thing. The dish has the same toppings and the same portion size. The groom is the actual cut. The yard is the actual yard. Before and afters are never "improved" in a way that changes the result. No AI-made people, dishes or results passed off as the client's own.

## Menu photos (restaurants, pizzerias, food trucks)
Two ways to get a photo for every menu item:
1. **From their current menu, with permission.** If the client already has photos on a printed menu, their old website, or their Facebook or Instagram, we use them with the owner's written OK and clean them up. Only photos the client owns or took. Never photos from delivery apps, other businesses or stock sites, unless the client confirms they have the rights.
2. **The owner sends food photos.** As many as the menu needs.

**Keeping photos matched to the right dish** (so nothing gets mixed up):
- **Best way: upload from the menu item itself.** In the dashboard menu editor, each item has its own "Add photo" button. The photo is attached to that item the moment it's uploaded, so no labels are needed. This works on a phone, item by item, right after the dish comes out of the kitchen.
- **For a big batch of photos sent at once:**
  - We give the owner a numbered checklist of their menu, made from their menu data, for example "14 – Chicken parm hero".
  - They name each file or caption each text with that number.
  - The system then matches photos to items by number.
- **AI helper for anything left over:** the AI guesses which dish each photo shows. The owner taps through a quick check screen showing the photo, "Is this the Chicken parm hero?" and the buttons **Yes** / **Pick another**. Nothing is attached until the owner confirms.
- Each photo is stored with the item's id (the same ids the ordering app uses), so the website menu, the ordering app and the tablet always show the same picture.
- An item with no photo yet shows a clean "photo coming soon" tile, or no photo at all (TownGrid picks per layout), never a stock photo.

## Where this connects
- Owner dashboard: photo screens and menu editor (`claude/OWNER-EDITING-SPEC.md`). The named upload spots, the approval step, the "Use my original" option and per-item menu photo upload need adding to that spec when the dashboard is built.
- Menu from a photo of the old menu: `claude/MENU-FROM-PHOTO.md`.
- Get Seen Plus video work: `claude/START-HERE.md`, Get Seen Plus.
