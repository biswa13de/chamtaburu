# Chamtaburu Eco Village - Package details

## default package rate:

## 20-DEC 2026 to 1st-Jan 2027 - New Celebration Package

All packages are Non-AC Type
Pax - 2 |

# Chamtaburu Eco Resort - Package details

---

# Package Generator — spec (living, updated as decisions land)

_Last updated: 2026-10-31_

## Goal

A manager opens a page, signs in with an SMS code, builds a package for a guest
(property, rooms, dates, pax, meal plan, add-ons, price), and shares it to the
guest on WhatsApp in one tap.

## Known constraints (from the existing repo)

- Site is static on Firebase Hosting — **no backend, no database** ([02-architecture.md](02-architecture.md) §4 cost rules).
- Two builds: Village (`chamtaburu.in`, WhatsApp 9876543210) and Resort
  (`resort.chamtaburu.in`, WhatsApp 9876501234).
- Precedent: `/menu` is a standalone page in `public/menu/` that picks
  Village/Resort data by hostname — the generator can follow the same pattern.
- Rates already in code: Resort room types in `src/content/resort.ts`
  (₹1,600–₹2,700, breakfast included, before GST). Village cottage prices are still `TBD`.

## Decisions

| #   | Topic               | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Date       |
| --- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | Sign-in             | **Phone OTP** (Firebase phone auth): manager enters their mobile number, gets a 6-digit SMS code. _2026-11-01:_ or **number + password** for managers given one (no SMS). Firestore rules only accept quotes from signed-in manager numbers. _Revised 2026-10-31:_ replaced the browser-checked PIN, which kept guests out but let anyone create quotes.                                                                                                             | 2026-10-31 |
| 2   | What guest receives | Short WhatsApp message **+ short link** (`chamtaburu.in/p/R6X6K2`) to a styled package page. _Revised 2026-10-26:_ the first version packed the quote into the link (~700 chars), which looked like spam to guests, so quotes are now saved in Firestore under a 6-character code.                                                                                                                                                                                   | 2026-10-26 |
| 3   | Pricing             | Auto-calculated from a rate card, with manual override / discount by the manager.                                                                                                                                                                                                                                                                                                                                                                                    | 2026-10-26 |
| 4   | Property            | Both. Manager picks **Village / Resort from a dropdown** in one generator; rooms, rates, branding and WhatsApp number switch with it. Dropdown defaults to the site it's opened on.                                                                                                                                                                                                                                                                                  | 2026-10-26 |
| 5   | Sending             | Manager enters the **guest's phone number**; tap opens WhatsApp (`wa.me/<guest>`) straight to that chat with the message pre-filled.                                                                                                                                                                                                                                                                                                                                 | 2026-10-26 |
| 6   | Package contents    | Rooms × nights, **meal plan**, **add-ons**, **extra bed / child charges**, free-text **inclusions / exclusions / notes**.                                                                                                                                                                                                                                                                                                                                            | 2026-10-26 |
| 7   | Terms on package    | **GST line**, **advance amount** to confirm, **UPI / bank details**, **validity date**.                                                                                                                                                                                                                                                                                                                                                                              | 2026-10-26 |
| 8   | Managers            | Each manager signs in with **their own mobile number**. Managers live in **Firestore** (`managers` collection), not in the repo, so their numbers never reach git or a public file. Their name + an approved contact number are shown on the package.                                                                                                                                                                                                                | 2026-10-31 |
| 9   | Quote storage       | **Firestore**, project `chamtaburu-webapp`. Exception to the "no database" rule in 02-architecture.md, accepted for short links + quote history. Firestore ₹0 at this volume; phone sign-in needs the Blaze plan and each SMS is billed.                                                                                                                                                                                                                             | 2026-10-26 |
| 10  | Meal plans          | **Room only** (room rate; extra guests / beds charged as extras), **Package (AC)**, **Package (Non-AC)**: a price **per adult per night with all four meals**, by how many adults share the room; children 5–10 half, under 5 free, a lone adult pays for 2. Packages are offered all year; the manager can type the rate per adult for any room. 20 Dec – 1 Jan uses the Celebration Package rates (Non-AC).                                                        | 2026-10-31 |
| 11  | Rooms & guests      | Each room row has its own **adults / children per room**; guests are totalled from the rows. Guests above what a room's normal rate covers are charged as extras automatically on normal nights.                                                                                                                                                                                                                                                                     | 2026-10-31 |
| 12  | Add-ons             | **Car hire** (pickup / drop Purulia or Barabhum, Day 1–3 tours; 5- or 9-seater) and **bonfire by kg**, at both properties. **No GST on add-ons**, only on the stay. Each add-on's price can be typed over in its row.                                                                                                                                                                                                                                                | 2026-10-31 |
| 13  | Editing & tracking  | Any line's price can be typed over (guest sees "special price"). Every quote records **who made it** and a **status** (Sent / Confirmed / Cancelled) that any manager can change; all managers see all packages. _Revised 2026-11-01:_ **Edit** reopens a sent package in the form; saving updates the same link (who edited is recorded). The form behind each quote is kept in `quoteForms`, readable only by managers. Packages made before this can't be edited. | 2026-10-31 |
| 14  | GST & navigation    | **GST on these prices** dropdown, Exclusive (default) / Inclusive: with Inclusive, GST is shown as included instead of added. After Send / Copy, a bar offers **Start a new package**; Preview shows **Back to Package Generator**.                                                                                                                                                                                                                                  | 2026-10-31 |
| 15  | Check-in / out      | **Village** check-in 12:00 PM, check-out 10:00 AM. **Resort** check-in 11:00 AM, check-out 9:00 AM. Shown in the WhatsApp message and on the guest page (read from `rates.js`, so a change reaches sent quotes).                                                                                                                                                                                                                                                     | 2026-10-31 |
| 16  | Cottage features    | All 7 Village cottages: **private lawn with garden, stunning hill view, dedicated swing** (`features` in `rates.js`). Listed under "Your cottage" on the guest page and in the WhatsApp message; also shown as the cottages' amenities on chamtaburu.in.                                                                                                                                                                                                             | 2026-10-31 |

## Build status — v2: short links (2026-10-26)

| Piece                                                         | What it is                                                                                                                                 |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `/package` → `public/package/index.html`, `generator.js`      | Manager page: SMS sign-in, form, live price, Copy / Preview / Send on WhatsApp                                                             |
| `public/package/auth.js`                                      | Firebase phone sign-in (SDK from gstatic, invisible reCAPTCHA)                                                                             |
| `/p/<code>` → `view.html`, `view.js`                          | Guest page the WhatsApp link opens: breakdown, inclusions, pay + confirm buttons                                                           |
| `/package/menu` → `menu.html`, `menu.js`                      | The package menu to share: Share, Copy menu as text (for WhatsApp), Save as PDF (one A4 page)                                              |
| `/package/calendar` → `calendar.html`, `calendar.js`          | The rate calendar: room rates, availability (rooms left, sold out) and package rates by date (see "Rate calendar" below)                   |
| `/package/today` → `today.html`, `today.js`                   | The day sheet for staff: arrivals, departures, stays, meal counts (see "Today, and rooms held by confirmed packages" below)                |
| `/package/menu-editor` → `menu-editor.html`, `menu-editor.js` | The menu editor: package menu, package prices and the à la carte menu, live on the website without a code change (see "Menu editor" below) |
| `public/package/rates.js`                                     | **The one file to edit** for prices — rates, meals, add-ons, GST, advance, UPI, approved contact numbers                                   |
| Firestore `managers` collection                               | Who may sign in (Firebase console, not in the repo)                                                                                        |
| `public/package/package-core.js`                              | Shared price maths + saving / loading quotes                                                                                               |
| `firestore.rules`                                             | Who may do what with saved quotes (read one by code; managers create; no more)                                                             |

Also: `/package` and `/p/` are `Disallow`ed in `robots.txt` and both pages are `noindex`. The guest page has a WhatsApp preview card (property photo + "Your stay package").

**Room names on packages (2026-12-02):** the Village's first-floor rooms are "First-floor Triple Room (108 / 111)" and "First-floor Double Room (109 / 110)", as on the website. The rate calendar still calls their rows T1 / T2. Room-only packages leave out the default "Meals as per the selected plan" line under Included.

**Managers (2026-10-31):** Demo Manager, Nirmal, Khushi, Shyam (both properties, contact number 98765 43210). They are added in Firestore, not in the repo. The demo login is kept on purpose, as a Firebase test number (fixed code, no SMS).

### Managers

Managers are **not** in the repo, so their phone numbers never reach git or any public file. Each is one document in the Firestore `managers` collection (Firebase console → Firestore Database):

- **Document ID**: the sign-in number with `+91`, e.g. `+919876543210` (no spaces).
- `name` (string): shown on the package as the contact person.
- `phone` (string, optional): contact number shown to the guest, e.g. `919876543210`. It must be a property's number or listed in `contacts` in `rates.js`, otherwise the property's number is shown. Leave it out to use the property's. _2026-11-01:_ for now, Village packages show **Call Booking Manager 1** (the Resort's number) and **Call Booking Manager 2** (the Village's) in place of the manager's Call button, and both numbers in the WhatsApp message (`bookingManagers: ["resort", "village"]` on the Village in `rates.js`).
- `props` (array, optional): `village`, `resort` or both. Leave it out for both.
- `uid` (string, only for password sign-in): the UID of the manager's password account (below).
- `role` (string, optional): `admin` for the owner. An admin also approves travel partners and sets the B2B discounts, for both properties whatever `props` says.

Adding or removing a manager takes effect straight away: no code change, no deploy. Anyone can check whether one exact number is a manager (the page does this before sending an SMS), but nobody can list them.

### Password sign-in (instead of SMS, per manager)

For managers whose SMS codes don't arrive or get rate-limited. They type their mobile number and a password; no SMS, no robot check.

1. One-time: Authentication → Sign-in method → **Add new provider → Email/Password** → enable (leave "Email link" off).
2. Authentication → Users → **Add user**: email = the number without `+` at `managers.chamtaburu.in`, e.g. `919876543210@managers.chamtaburu.in`, and a password (at least 6 characters; longer is better). Nothing is ever emailed to it.
3. Copy that user's **User UID** from the list into the manager's Firestore document as `uid` (string).
4. Give the manager the password. They can still use SMS too.

To change a password: delete the user, add it again with the new password, and update `uid`. To stop someone: delete the user (or the manager document). Leave Authentication → Settings → **User actions** → "Enable create (sign-up)" **ticked**: travel partners create their own accounts at `/partners` (below). Creating a `@managers.chamtaburu.in` address yourself still doesn't make you a manager: the rules only accept the account whose UID the manager document names.

### Phone sign-in setup (one-time, Firebase console, project `chamtaburu-webapp`)

1. Upgrade to the **Blaze** plan (phone sign-in sends real SMS, billed per message).
2. Authentication → Sign-in method → enable **Phone**. Under Settings → SMS region policy, allow **India**.
3. Authentication → Settings → **Authorized domains**: add `chamtaburu.in` and `resort.chamtaburu.in`.
4. Project settings → General → add a **Web app** if there isn't one, copy its `apiKey` into `public/package/auth.js`.
5. Phone → **Phone numbers for testing**: add the Demo Manager's number with a fixed code.
6. Firestore → create the `managers` documents (above), including the demo number.
7. Deploy hosting (merge to main), then `firebase deploy --only firestore:rules`. Rules last: until they're deployed, the old rules still accept quotes, so nothing breaks in between.

### How it works

1. Open `/package` → enter mobile number → enter the SMS code → manager identified. Stays signed in on that phone until **Sign out**, so the SMS is only needed once per device.
2. Pick **Property** (dropdown; only properties that manager is allowed) → rooms, meals, add-ons, GST, advance, inclusions reset for that property.
3. Guest name, guest WhatsApp number, check-in / check-out (nights auto).
4. Meal plan (Room only / Package AC / Package Non-AC). Rooms: type × number of rooms × **adults and children (5–10) per room**, plus **₹ per adult** for packages or **₹ per night** and an AC toggle for Room only (blank = rate card, shown greyed). Then extra beds (Room only) and add-ons: car hire with a number of **5-seater and 9-seater cars per trip**, bonfire by kg, extras, and **Other items**, any item the manager types with a quantity and price each (no GST, like add-ons).
5. Live breakdown. Nights inside a season (Celebration Package, 20 Dec – 1 Jan) are priced on their own line, per adult. **Every line's price can be typed over**; clear it to go back to the rate card. Warnings if a room has more adults than it takes.
6. Discount (₹ or %) **or** a special final price incl. GST; advance %; valid-until date; inclusions / exclusions / note.
7. **Send on WhatsApp** → saves the quote (code like `R6X6K2`, Ref `CER-R6X6K2`) and opens `wa.me/<guest>` with a short message + link. Send / Copy / Preview reuse one code; any edit afterwards makes a new one. The work-in-progress survives a page reload.
   **Packages** at the bottom lists the latest 60 quotes from all managers (or only yours): Ref, guest, date, total, who made it, and a **status** dropdown (Sent / Confirmed / Cancelled) showing who last changed it.
8. Guest page: totals, advance, UPI "Pay" button + copy and a scannable UPI QR (where set), **Confirm on WhatsApp** / Ask / Call the manager, **Save as PDF**.

### Known limits (by design)

- Only signed-in managers can change a quote (its status, or its contents with Edit, recording who), and nobody can delete one. Only signed-in managers can list quotes; anyone else needs the code. Codes are 6 characters from 31 (887 million combinations), so guessing one is impractical.
- Only signed-in manager numbers can create quotes. The guest page only shows UPI details and contact numbers from `rates.js`, so even a bad quote can't redirect payment.
- Old long `#q=` links sent before v2 still open.
- Scripts in `public/package`, `public/menu` and `public/partners` are served `no-cache`, so an edit to `rates.js` reaches every phone on its next visit. (Before 2026-10-26 they were cached for a year; the `?v=2` on the script tags got phones holding those old copies onto the new files.)
- The Packages tab loads the latest 60, and **Load older packages** 60 more each time (search looks only through what's loaded). Any quote still opens at `/p/<code>` from its Ref.

### Rate calendar (2026-11-07)

Managers change room rates, availability and package rates at **`/package/calendar`** (also linked at the top of the generator). Same sign-in as the generator: a manager signed in there is signed in here.

- **Room rates**: one row per room type. The Village has three: **Cottage** (one rate for all seven), **First-floor room T1** (108 / 111, "First-floor Triple Room" on the website) and **T2** (109 / 110, "First-floor Double Room"). The Resort has its five rooms, with an AC rate where the room has AC. Tap dates (or **Fri & Sat**, **Sun – Thu**, **Whole month**, or tap first and last date), type the rate, **Save**. **Back to normal rate** undoes a date (it leaves availability alone).
- **Availability** (2026-11-21): per room type, how many rooms are left to sell each night. Each date shows "3 left of 4", or **Sold out**. Tap dates, then use − / + and **Save**, or tap **Sold out** (0 left) to save at once. **All rooms open** undoes a date. Rates and availability are saved separately, so changing one never resets the other. How many rooms each type has is set under **Normal rates** (**Rooms**): the Village starts at Cottage 4, AC Cottage 3, T1 2, T2 2; the Resort's counts aren't recorded, so they start empty. Until a type has a count, Availability can only mark its dates sold out or open.
- **Package rates**: per package tier (Village: cottages, first-floor rooms; Resort: Bamboo Cottage, other rooms), price per adult by how many adults share, Non-AC and AC, with an optional name shown on the package ("Celebration Package").
- **Normal rates**: what every date uses unless changed in the calendar, and how many rooms each type has.

Where it shows, as soon as it's saved (no deploy):

- **Website**: `/cottages`, `/cottages/<slug>` (Village) and `/accommodation` (Resort) have a check-in / check-out picker. Each room shows the price for those dates (or tonight's rate per night), "Sold out" on dates with 0 rooms left, "Only 2 left" when 3 or fewer rooms of the type are left (the Village says "non-AC cottages" / "AC cottages", since the calendar counts by type, not by named cottage), and the AC price where there is one. Enquire carries the room and dates into the enquiry form.
- **Package Generator**: Room only and package prices per night come from the calendar, and a sold-out night shows a warning.

How it's stored: Firestore `rates/village` and `rates/resort` (shape in `package-core.js`, "Rate calendar"). Anyone can read them; `firestore.rules` lets a manager save only the properties in their `props` (all when it has none). Dates more than a week past are dropped on save.

**Switching it on:** until a manager first saves, there is no document, so the website keeps its built-in prices (the Village's say "Price to be announced") and the generator keeps the `rates.js` rates. The calendar page starts from those `rates.js` rates and the Celebration Package dates, so the first save carries them over. After that, room rates, package rates and seasons in `rates.js` are not used; extras, add-ons, GST, advance and terms still are.

One-time, after merging: deploy the rules with `firebase deploy --only firestore:rules`. Until then nobody can save the calendar (the website and generator just carry on as before).

To try the room pages locally without Firestore, build with `VITE_RATES_URL=/test-rates.json` and put a document in that shape in `dist/<site>/`. `/package/calendar.html?demo` on localhost shows the calendar without signing in or saving.

### Split stays: different rooms on different nights (2026-12-01)

A guest can change rooms during a stay, e.g. Shal Shanti on 24 Dec, then Karam Kunja (AC) on 25–26 Dec. In the generator, each room row has a chip for every night of the stay (stays of 2 nights or more). All ticked, the usual case, means the whole stay. Untick the nights a room isn't for, and tick them on the other room. A room keeps at least one night, and **Send** is blocked while a night has no room ("No room on 25 Dec").

What follows from the nights each room is for:

- **Price**: each room is charged only for its nights (Room only and package rates, rate calendar prices per night, extra adults / children). Its lines say which nights: "1 room × 2 nights × ₹5,500 · 25–26 Dec".
- **Guests**: the busiest night, not the sum of the rows. A couple moving rooms stays "2 adults" in the message, on the guest page, and in Today's meal counts.
- **Rooms left**: a confirmed package holds each room only on its own nights.
- **Guest page**: a **Your rooms** card, "24 Dec: 01 Shal Shanti · 25–26 Dec: 02 Karam Kunja (AC)". The WhatsApp message lists the rooms the same way.
- **Today**: each room shows its nights. On the day of the move the booking shows **Room change today: 01 Shal Shanti → 02 Karam Kunja (AC)**, and the summary counts the rooms to make ready.

Stored as `nt` (the nights, "YYYY-MM-DD") on the room row in the saved form, and `rs` (the schedule text) in the quote. Rows without `nt`, which is every package before this, mean the whole stay, so nothing already sent changes. The shared code is `rowNights` / `nightsLabel` in `package-core.js`.

### Trips: a stay at both properties (2026-12-02)

A guest can stay at the Eco Resort, then the Eco Village (or the other way round). The two properties keep their own rooms, rates, GST (the Resort none, the Village 5%), rate calendar and Today sheet, so a trip is **two linked packages**, one per property. The guest gets one message, one page and one advance.

1. Make the first part as usual (e.g. Eco Resort, 24–25 Dec) and **Send** or **Copy** it.
2. Tap **+ Continue the trip at Eco Village** (in the bar after sending, or on the "Editing" banner). The Village package starts with the guest's name, number and guests, checking in on the Resort's check-out date. A green banner says it's part of a trip.
3. Set its rooms and dates, then **Send**. The WhatsApp message covers the whole trip: each part with its dates, times and rooms, the trip total, one advance, the Village's payment link, and both Refs.

**The guest's page** (either part's link shows the whole trip):

- "Your trip": the parts in order. On the day they move it says when to check out of one and check in at the other, and offers a car.
- Each part's dates, rooms and price lines, with its own GST.
- **For your whole trip** (2026-12-02):
  - Car hire and tours are listed once, whichever part carries their price, with the pickup dated on arrival and the drop on departure. Each part shows one "Car hire & tours" line so its total still adds up.
  - Included and Not included appear once, and a line only one property has says which ("Daily breakfast (Eco Resort)").
  - The footer names both properties.
- A trip total, then **one advance for the whole trip, paid to the Eco Village** (the owner's choice, 2026-12-02): the Cashfree link and the Village's bank account. The payment note is both Refs.

**For the team:**

- In **Packages**, each part has a **Trip** pill naming the other.
- Changing the status of one part changes the other too (a trip is one booking). Confirming holds each part's rooms in its own property's calendar.
- **Today** shows "Trip: then Eco Village from 25 Dec" or "Trip: comes from Eco Resort", and flags a part that isn't confirmed yet.
- Settling the Resort's share of the advance between the properties happens outside the generator.

Stored as `tr` (every part's code, by check-in) and `rm` (rooms in a line) in each quote, and `trip` (the other parts) in each saved form, so **Edit** keeps the link. A manager needs both properties to continue a trip.

### Menu editor (2026-12-01)

Managers change the food menus at **`/package/menu-editor`** (linked as **Menu editor** at the top of the generator, next to the rate calendar). Same sign-in as the generator. Per property:

- **Package menu**: the package prices (Veg ₹650 / Non-veg ₹700 at the Village, **per person per day**: the line under the prices is editable), the meals with their times, the dishes in each meal and what comes with them, and the note under the menu.
- **À la carte**: sections (Breakfast, Thali, Posto specials…), and in each the dishes with portion, price and Veg / Egg / Non-veg; the meal times strip. **Find a dish** filters every section ("chicken").
- Untick **Available** to hide a dish from guests without deleting it (an ingredient ran out); tick it again to bring it back.
- Add, remove and reorder (↑ ↓) dishes, meals and sections. Deleting a whole section or meal takes a second tap.
- Nothing reaches guests until **Review & save**, which lists every change in words ("Thali: “Chicken thali” ₹260 → ₹280", "removed section “Starters” and its 11 dishes") and refuses to save a dish without a name or price. **Undo all** throws away unsaved changes; leaving with unsaved changes asks first.

Who reads it: `/menu` (both dropdowns), `/package/menu` (the menu to share), the guest's package page ("Your meals") and the chat assistant (within 5 minutes). A change shows at once, without a code change or deploy.

How it's stored: Firestore `menus/village` and `menus/resort`, one `data` field with the whole menu as JSON (shape in `public/menu/menu-store.js`), plus who saved it and when. Anyone can read them; `firestore.rules` lets a manager save only the properties in their `props`. A save only goes through if nobody else saved since the page loaded.

**Switching it on:** until the first save there is no document, and every page shows the menu built into the website: `public/menu/menu-village.js` / `menu-resort.js` (prices and à la carte) and `rates.js` `menu` (the package meals). The editor starts from that menu, so the first save carries it over; after that, edit menus only in the editor (those files stay as the fallback if the database can't be reached). The Village and the Resort each get their own package menu from the first save.

One-time, after merging: deploy the rules with `firebase deploy --only firestore:rules`, and the chat function with `firebase deploy --only functions:chat-agent` so it reads the saved menu. `/package/menu-editor.html?demo` on localhost shows the editor without signing in or saving.

### Booking requests (2026-11-08)

Guests can **request to book** on the website: `/book` on both sites, linked as **Request to book** from room cards, cottage pages and the home page. They pick one or more rooms (several room types, each with how many: a named Village cottage is one, a first-floor type up to 2, a Resort type up to 5) and dates, see the live price (and sold-out dates) from the rate calendar, add guests, name, WhatsApp number, any **extras** (car pickup / drop, sightseeing tours, all meals, bonfire, room decoration; `src/content/extras.ts`, ids matching the add-ons in `rates.js`) and a note, and send. **Nothing is paid on the website**: rooms are also sold on Booking.com and by phone, so a manager checks availability first.

Each request is saved to Firestore `bookingRequests/<code>` (anyone can create one in exactly the expected shape, as status `new`; only managers can read them, since they hold the guest's number). The office is emailed about it within a few minutes by a Google Apps Script that reads new requests (`scripts/request-alerts/README.md`; it replaced Formspree on 2026-11-27), and the guest can also message it on WhatsApp. The Contact page's enquiry form saves its enquiries here too (`src: "contact"`), shown in the list as _Contact form enquiry_. If saving fails, the guest is offered WhatsApp instead.

In the Package Generator, the **Requests** tab lists them, with a badge counting those waiting (status **New**):

1. Check availability, including Booking.com.
2. **Make package** fills in property, guest, number, dates, a row per room type with how many and AC, and the guests (shared out over the rooms; check them), ticks the extras as add-ons (cars sized for the group: up to 4 people a 5-seater, up to 8 a 9-seater; check it), and picks the all-meals package if they asked for meals, otherwise Room only as the website priced it.
3. Send the package as usual. Sending marks the request **Package sent** with the package's code. Otherwise set **Booked** or **Declined** in its status box.

The guest then pays the advance from the package page (**Pay online** for the Village).

### Generator layout (2026-11-29)

The generator has three tabs under a property switch (**Both / Eco Village / Eco Resort**, shown to managers with both; it filters both lists and points the Today, rate calendar and B2B links at that property). The phone remembers the last tab and property.

- **Requests**: cards with the property, guest, rooms, dates, guests, extras and note; chips for New, Package sent, Booked, Declined and All. A request answered by a package links to it.
- **Packages**: search by guest name or Ref; chips for Upcoming stays (check-out today or later, soonest first), **Follow up**, Past and All, and for status. Grouped by month of check-in, with each month's confirmed count and total. A package made from a request links back to it.
  - **Follow up** (and the tab's badge): still **Sent**, check-in today or later, and sent 2 or more days ago or past its _valid until_ date (`FOLLOW_DAYS` in `generator.js`). **Remind** opens WhatsApp to the guest with a short nudge and the same link.
- **New package**: the form, unchanged. It reads **Editing CEV-…** while it holds a saved package. After Send or Copy, **See in Packages** shows that package.

### Minimum stay (2026-11-21)

In the rate calendar's **Availability** tab, select dates, choose **Minimum stay** (2, 3, 4, 5 or 7 nights, or Any length) and **Set minimum stay**. It is for the whole property, not a room type, and those dates show **2N+**. Any stay that includes such a night must be at least that long, wherever it arrives: a 2-night minimum on 24 Dec turns away a stay of only 24 Dec, and a stay of 23–25 Dec is fine.

- **Website**: room prices say "Minimum 2 nights (24 Dec)" for a shorter stay; `/book` explains under the dates and won't send it.
- **Package Generator**: a warning only, so a manager can still make an exception.
- **Partners**: the date's details say so.

Stored as the date's `minNights` in `rates/{property}` (`package-core.js`, `minStay`; `src/lib/liveRates.ts`).

### Today, and rooms held by confirmed packages (2026-11-21)

**Rooms left follow confirmed packages.** Marking a package **Confirmed** in the Package Generator's list holds its rooms on its nights in the rate calendar, so rooms left (and the website's "Sold out" / "Only 2 left", and the partners' rates) drop by themselves. Any other status (Sent, Cancelled) gives them back; editing a confirmed package moves them to its new dates or rooms. Each package's hold is recorded under its code, so confirming twice changes nothing. If a confirmation needs more rooms than are left, it is still saved and the generator says **Overbooked** with the date: move a booking or fix Availability.

The Availability tab is now for everything else: bookings from Booking.com or by phone without a package, or rooms closed for repairs. Set rooms left after those; packages' holds count themselves, and rooms left can't be set above what they leave free. Stored per room type and date as `out` (rooms taken elsewhere) and `held` (package code → rooms), with `left` / `soldOut` worked out from them on every save (`package-core.js`, "Availability"). A type with no room count (the Resort until its counts are set) records holds but can't count them: only Sold out applies there.

Saves to the rate calendar now check nobody saved since the page loaded (a package confirmed meanwhile, another manager). If someone did, the calendar reloads and asks to try again, so a stale page can't undo a package's hold.

**`/package/today`** (linked as **Today** under Property in the generator): pick a property and a date (Yesterday / Today / Tomorrow or any date). From confirmed packages:

- **Arriving**, **Leaving**, **Staying on**: guest, Ref, dates, rooms with guests per room, meal plan, cars and other add-ons, the package note, and the balance to collect (total less the advance); Call / WhatsApp / Package buttons.
- Summary: rooms to make ready and to clean, money to collect on arrival.
- **Meals**: lunch, evening snacks and dinner for package guests staying that night; breakfast for those who stayed the night before (and, at the Resort, room-only guests too: `roomBreakfast` in `rates.js`).
- **Send on WhatsApp** / **Copy**: the day as one message for the staff group.
- A package confirmed before holds existed shows **Not in rooms left · Count it**: tap it once.

Not here: bookings that never had a package. `today.html?demo` on localhost shows made-up bookings without signing in.

### Travel partners and B2B rates (2026-11-19)

Travel agents and tour operators get **net rates** (they add their own markup) once an admin has approved them. Phase 1: sign-up, approval, the B2B rate calendar and the partners' rate view. Partners ask to book on WhatsApp.

**How the B2B rate works.** It is a discount off the public rate calendar, not a second set of rates, so it follows every public rate change and can never be above the website price. Each property has:

- a **normal discount** (starts at **20%**) and a **peak discount** (starts at **10%**);
- optionally its own discount per room type or package tier;
- per date: **Peak**, a **custom discount**, or **Closed** (partners see "On request" and message you).

Sold out comes from the public calendar: there is one inventory. Net rates are rounded to ₹10. Before the first save, the Celebration Package dates (20 Dec – 1 Jan) start out marked peak.

**Pages:**

- **`/partners`** (on both domains; the websites' footer links to `chamtaburu.in/partners`): partners create an account with email and password and confirm their email. They then send their agency details (name, contact, WhatsApp mobile, city, and optionally GSTIN, website and association) and accept the B2B terms (`partners` in `rates.js`: net rates before GST, rate parity, on request, **50% advance and the balance before check-in, no credit**). Until approved they see "we're checking" and a WhatsApp button. Once approved they see each property's calendar of net rates (Room only and packages) next to the public rate. Tapping a date shows every room, and an **Ask to book on WhatsApp** button.
- **`/package/partners`** (managers; linked from the generator): the partners who signed up, waiting ones first, with their details and when they last opened their rates. **Admins** tick Village / Resort and **Approve**, change which properties, **Suspend** or **Decline**. Check the agency first (a call, the GSTIN or website).
- **`/package/b2b`** (managers; the **Public rates | B2B rates** switch on the rate calendar): select dates, then Normal / Peak / Custom % / Closed. The **Discounts** tab is editable by admins only. The first save, an admin's, switches B2B rates on for that property. Until then partners see "not ready yet".

**Who can do what** (`firestore.rules`): partners read only their own `partners/{uid}` document, and can edit their details only while waiting. Only an admin changes a partner's status or properties. `b2bRates/{property}` can be read only by managers and by approved partners for that property, never by the website. Managers mark dates for the properties in their `props`, and only admins change the discounts. An account needs a confirmed email to count as a partner, and a `@managers.chamtaburu.in` address never counts. Nobody can delete partners or B2B rates from the web.

**One-time set-up, after merging:**

1. `firebase deploy --only firestore:rules`.
2. Firestore → `managers` → the owner's document → add `role` (string) = `admin`.
3. Authentication → Settings → User actions: "Enable create (sign-up)" must be ticked (see Password sign-in above).
4. Optional: Authentication → Templates → set the sender name on the verification and password-reset emails (for example "Chamtaburu").
5. As the admin, open `/package/b2b`, check the discounts for each property, and **Save discounts**.

To try the pages locally without Firebase: `/partners/index.html?demo` (an approved partner; `?demo=pending`, `?demo=new`, `?demo=verify` for the other screens), `/package/b2b.html?demo` (as admin; add `&manager` for a manager), `/package/partners.html?demo`.

**Later phases:** booking requests from partners tagged with their account and listed in the generator; B2B mode in the Package Generator; a production report per partner (requests, bookings, room nights) and partner demand by date on the B2B calendar; partner tiers and contract rates.

### Celebration Package rates (20 Dec 2026 – 1 Jan 2027, Package (Non-AC), per adult per night, all meals)

| Property | Room                          | 2 adults | 3      | 4      | 5      | 6      |
| -------- | ----------------------------- | -------- | ------ | ------ | ------ | ------ |
| Village  | Cottage (7), mattress for 4–5 | ₹3,900   | ₹2,500 | ₹2,000 | ₹1,700 |        |
| Village  | First-floor room (T1 / T2)    | ₹2,000   | ₹1,800 |        |        |        |
| Resort   | Double / Triple / Four / Six  | ₹1,900   | ₹1,900 | ₹1,700 | ₹1,700 | ₹1,700 |
| Resort   | Bamboo Cottage                | ₹2,000   |        |        |        |        |

Children 5–10 pay half the adult price for their room; under 5 free. One adult alone pays for two. The night of 1 Jan is a Celebration night. The guest's page shows the package menu (`menu` in `rates.js`) for packages with Celebration nights, with a link to `/package/menu`, the same menu as a page to share (also linked from the generator's Meals card). Each dish there is `[dish, details, type]`, type `veg`, `egg` or `nonveg` for the `/menu` markers.

**Special Cultural Programme (20 – 31 Dec 2026, both properties):** Chhau and Santhali dance every evening. A stay with any night from 20 to 31 Dec gets it in Inclusions by default (the manager can delete the line), a 🎭 line in the WhatsApp message and a card on the guest's page. Set in `events` in `rates.js`.

**Online payment (2026-11-07):** the Village's `payLink` in `rates.js` is its Cashfree payment page (`https://payments.cashfree.com/forms/chamtaburu`). The guest's page shows **Pay ₹<advance> online** above the bank details, and the WhatsApp message has a 💳 Pay online line. Read live, so packages already sent show it too. Add a `payLink` to the Resort the same way when it has one.

### Placeholders currently in `rates.js` (replace with real values)

- Cottage child capacity at the normal rate (1 assumed).
- **Package rates outside 20 Dec – 1 Jan, and all AC package rates**: not set. Managers type the rate per adult; Package (AC) without a rate shows the Non-AC one with a warning.
- Extras on normal nights: Village adult ₹600 · child ₹300 · bed ₹500; Resort ₹500 · ₹250 · ₹400.
- Extras add-ons: nature trail ₹200 pp, decoration ₹1,500, BBQ ₹400 pp.
- GST 5% · advance 50% · valid 3 days.
- **Payment:** Village has bank details, no UPI yet. Resort has its Paytm UPI ID and QR (`public/package/resort-upi-qr.png`, cropped from the standee so its phone number isn't published). Never fill in a made-up UPI ID: it could send real money to a stranger.

## Data needed (please fill in)

**Normal rates per room per night (before GST)** — confirmed.

| Property | Room / cottage                                                                                                  | Normal rate | Max adults |
| -------- | --------------------------------------------------------------------------------------------------------------- | ----------- | ---------- |
| Village  | 7 cottages: Shal Shanti / Mahua Ghar / Palash Kunja / Pahari Chaya / Jharna Neer / Karam Kunja / Adivasi Aangan | ₹5,000      | 5          |
| Village  | First-floor T1 (rooms 108, 111)                                                                                 | ₹2,500      | 3          |
| Village  | First-floor T2 (rooms 109, 110)                                                                                 | ₹2,000      | 2          |
| Resort   | Bamboo ₹2,000 · Double ₹1,600 · Triple ₹1,800 (AC ₹2,200) · Four ₹2,100 (AC ₹2,500) · Six ₹2,700 (AC ₹3,300)    | ✔           | ✔          |

**Package rates** (per adult per night, all meals, by adults per room): normal season Non-AC = ? · AC = ? · Celebration AC = ?

**Add-ons** (name → price): car hire and bonfire ✔ · Nature trail = ? · Decoration = ? · BBQ = ? · …

**Extra charges**: extra adult = ? · child (age ?–?) = ? · extra bed = ?

**Terms**: GST % = ? · Advance % = ? · Default validity = ? days

**Payment per property**: Village UPI ID + QR = ? · Resort bank = ?

**Managers**: name · sign-in mobile number · contact WhatsApp number · property (or both). Share sign-in numbers privately and enter them in Firestore — not here, this file is in git.

## Open questions

9. ~~Celebration Package~~ — answered 2026-10-31: per-adult pricing with all meals (decision 10).
10. Should the generator offer **ready-made package templates** (e.g. "Celebration Package
    – 2 pax – 2N") that pre-fill everything, which the manager then tweaks?
