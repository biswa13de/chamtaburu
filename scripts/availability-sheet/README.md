# Availability sheets for Meta Business Agent (Google Apps Script)

Keeps two Google Sheets up to date with the website's live rate calendar:

- _Chamtaburu Eco Village – availability_
- _Chamtaburu Eco Resort – availability_

Each lists the next 180 nights. Each row is one night and one room type,
showing whether it's free (and how many are left), that night's room price,
the AC price where there is one, and any minimum stay. They're the same
numbers the `/book` page shows (`src/lib/liveRates.ts`).

Meta Business Agent reads the Sheet through its **Google Drive** connector.
When a guest asks on WhatsApp, Messenger or Instagram "is a room free on
24 Dec?", it can answer from the calendar instead of saying a manager will
check.

- **How fresh:** the script rewrites a Sheet within 15 minutes of a calendar
  change (and at midnight). Meta re-reads the Sheet **every 12 hours**, so the
  agent's copy can be up to 12 hours old: the agent says a manager confirms,
  and the `/book` page always has the live numbers.
- **Cost:** ₹0. It reads the calendar the website already makes public, and
  needs no keys and no Firebase access.
- **If it stops:** the Sheet keeps its last numbers, and its _Updated_ line
  shows when that was. Google emails the script's owner when a run fails.
  Bookings are still confirmed by a manager, so a stale Sheet can't
  double-book a room.

## Setup (once, about 10 minutes)

Use the **Google account that is connected to Meta Business Agent's Google
Drive**. To find out which one it is, open Meta Business Suite → Meta Business
Agent → Your info → Connectors → Google Drive → **Reauthorise**: the first
screen names the account. Cancel after you've seen it. If you'd rather run the
script from another account, share the Sheets with the connected one
afterwards (step 7).

1. Go to <https://script.google.com>, click **New project**, and name it
   _Chamtaburu availability sheets_.
2. Delete what's in `Code.gs` and paste in all of [`Code.gs`](Code.gs). In
   Google Drive, make (or pick) the folder the Sheets should go in, open it,
   and copy the last part of its address (`drive.google.com/drive/folders/<id>`)
   into `FOLDER_ID` near the top. Leave it `''` to keep them in My Drive.
3. Open **Project Settings** (the gear icon) and tick **Show
   "appsscript.json" manifest file in editor**. Back in the **Editor**, open
   `appsscript.json` and replace it with [`appsscript.json`](appsscript.json).
4. Click **Save**. In the function menu at the top, choose **setup**, then
   click **Run**. Google asks you to allow access. Choose your account, then
   **Advanced → Go to Chamtaburu availability sheets (unsafe)** (it's your own
   script), then **Allow**.
5. The log should say _Ready_, with a link to each Sheet and the folder
   they're in. Open them to check: today's nights should match the `/book`
   page.
6. Leave the Sheets where they are. Don't rename them and don't edit them by
   hand: the next run overwrites any edits.
7. Only if the script ran from an account that is **not** the one connected
   to Meta: open each Sheet, click **Share**, and add the connected account as
   a **Viewer**.

## Connect it to the agent

For each property's agent (Meta Business Suite → **Meta Business Agent**, or
WhatsApp Business app → **Tools → AI agent**):

1. **Your info → Connectors:** make sure **Google Drive** is connected, with
   the account that owns the Sheets. _Google Sheets_ in that list is a
   different connector: it only saves the agent's leads into a sheet, and it
   can't read this one. If **Sources → Google Drive → Add files** says
   `FAILED_TO_GET_FILES`, the connection has lapsed: **Connectors → Google
   Drive → Reauthorise**.
2. **Sources → Google Drive → Add files:** pick the property's Sheet.
3. **Instructions:** add the text below, with the property's name and website.
4. **Test chat:** ask "Is a room free on <a date next week>, and what's the
   price?" and compare the answer with the Sheet and the `/book` page.

Text for the Instructions (Village shown; for the Resort, use its name and
`resort.chamtaburu.in`):

```
Room availability and prices: always read the Google Sheet "Chamtaburu Eco
Village – availability" in Google Drive before answering a question about free
rooms, dates or room prices. Never guess, and never use prices from anywhere
else for particular dates.
- Ask for check-in and check-out dates and the number of guests first.
- A room type is free for the stay only if every night from check-in up to the
  night before check-out says "Available", and the stay is at least as long as
  any "Minimum stay" on those nights.
- The price for the stay is the sum of each night's price, per room. Say
  whether GST is added, as the Sheet's notes say.
- Then share https://chamtaburu.in/book so the guest can send the request, and
  say a manager will confirm. Never say a booking is confirmed.
- If the Sheet can't be read, or its "Updated" time is more than a day old, say
  a manager will confirm availability in this chat.
```

## Changing it

- **More or fewer nights:** change `DAYS_AHEAD` at the top of `Code.gs`, then
  run **setup** again.
- **A new room type in the rate calendar:** add it to `SITES` in `Code.gs` with
  the same id as in `public/package/rates.js`, and paste the script in again.
- **How the calendar is read** (`nightRate`) is a copy of
  `src/lib/liveRates.ts` and `agent/src/rates.ts`: a change to one belongs in
  all three.
