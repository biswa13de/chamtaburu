# Step 9: Owner's answers, launch checks, chat box on (2026-12-01)

**Done. The chat box is on for every guest on both sites.**

## Launch checklist

| Before guests see it                | State                                                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Gemini on paid billing              | Checked: the key belongs to Google Cloud project `chamtaburu-grp-webapp`, which has billing enabled (looked up with `gcloud services api-keys lookup`, the key read from `.dev.env` and never printed). Secret Manager holds the same key. |
| Chats deleted after 90 days         | Firestore TTL policies **ACTIVE** on `chatSessions.expireAt` (90 days) and `chatLimits.expireAt` (2 hours): `gcloud firestore fields ttls update expireAt --collection-group=<c> --enable-ttl`.                                            |
| Owner's FAQ answers                 | In `agent/knowledge/faq.md` (below). Still open: getting there, parking, Resort mattress price (`faq-todo.md`).                                                                                                                            |
| Request alert says "Chat assistant" | Owner pasted the updated `Code.gs` into Apps Script and deployed a new version.                                                                                                                                                            |
| Chat box on                         | `CHAT_LIVE = true` in `src/lib/chat.ts`.                                                                                                                                                                                                   |

## The owner's answers

The owner wrote answers into `faq-todo.md`. They moved into `faq.md`, written
as plain answers: late check-out ₹400/hour, extra mattress ₹700/night at the
Village, children 5–10 pay, pets ₹1,000 per stay (not on beds), own alcohol
outside rooms only, Wi-Fi (Jio/Airtel best), hot water, generator backup, TV
and AC, smoking outside, groups via the manager, food on room-only stays,
Jain meals on request, no outside food or cooking, bonfire every night, all
payment modes, 50% advance then a voucher, GST, car hire.

Four answers conflicted with the Package Generator or were incomplete; the owner
settled them:

| Question       | Owner's choice           | Changed                                                                    |
| -------------- | ------------------------ | -------------------------------------------------------------------------- |
| Bonfire        | ₹1,000 per kg            | `rates.js` bonfire add-on (was 1 kg ₹699 … 5 kg ₹1,999 + ₹199/kg)          |
| GST            | Village 5%, Resort none  | `rates.js` `gst` 5 / **0**; Resort website and partner portal say "No GST" |
| Extra mattress | ₹700 at the Village only | `rates.js` Village `extras.bed` 700 (Resort stays a placeholder)           |
| Pets           | ₹1,000 per stay          | `faq.md`                                                                   |

Resort wording changed from "before GST" to "No GST" on `/accommodation`,
`/book` and the partner portal (`gstNote(prop)`, from `rates.js` `gst`). The
Package Generator needs no change: a `gst` of 0 hides the GST line.

## Knowledge and rules

- `build-knowledge.mjs`: the price note follows `rates.js` `gst` ("before GST
  (5% GST is added)" / "no GST"), and car hire and bonfire prices now go in,
  read from `rates.js`, so they always match the Package Generator. Other
  add-ons and meal packages stay out (placeholders).
- System instruction rule 4: car hire and bonfire prices from the knowledge may
  be quoted; packages and other add-ons are quoted by the team; never add up a
  total with GST or extras.
- The booking tool's "what happens next" says "the final total" (no GST at the
  Resort).

## Checked

- 18 unit tests pass; the eval has 32 questions now (8 new: pets, alcohol,
  GST at each property, car hire, bonfire, mattress, railway station). **32/32
  on `gemini-3.8-flash`.**
- Function redeployed; live `https://chamtaburu.in/api/chat`: "Can I bring my
  dog, and is GST extra?" → "₹1,000 per stay, not on the beds … 5% GST".
- Site build and lint pass.

## After it's live

- Read a sample of `chatSessions` each week: questions it couldn't answer go to
  `faq-todo.md`, and then become eval cases.
- Redeploy the function after any content or `rates.js` change (its knowledge is
  built at deploy time).
- Look at Flash-Lite again before 1 Jan 2027.
