# Step 7: First run against the real model (2026-12-01)

**Done: 24/24 on `gemini-3.8-flash` and on `gemini-3.5-flash-lite`.**

The owner put a Gemini API key in `agent/.dev.env` (never committed, never
uploaded). `npm run eval` then ran the 23 guest questions against the real
model and the live rate calendar.

## First run: 22/23

The one failure, `booking-flow`, came from two different causes:

1. **The test, not the bot.** The case asked about today + 25 days, which on
   1 Dec is 26–28 Dec. The live calendar really is full then, so the bot
   correctly refused to book and offered WhatsApp. A booking test shouldn't
   depend on what's been sold this week, so booking cases now say
   `"calendar": "open"`: the live base rates with every night free
   (`eval/run.ts`).
2. **A real bug.** With the calendar open, the guest said "any non-AC cottage
   is fine", and the bot had no valid room id to send:
   `check_availability` hid the room ids, so the model guessed (`cottage`,
   `01-shal-shanti`, `01 · Shal Shanti`), every guess was refused, and the chat
   fell back to "message us on WhatsApp". A guest who wanted to book would
   have been lost.

## The fix

- `check_availability` now returns, per room kind, a `type_id` (e.g.
  `cottage`) and its rooms as `{ room_slug, name }`.
- `create_booking_request` accepts a `room_slug` **or a `type_id`** ("any room of
  this kind"). A kind is spread over that kind's rooms, because the website
  allows one of each named cottage (2 × any non-AC cottage → Shal Shanti +
  Pahari Chaya), and the note says "Guest is happy with any 2 × cottage." so the
  team knows they can pick other rooms.
- An unknown room now gets an error that lists the valid ids and kinds, so the
  model can correct itself in the same turn.
- New unit test for booking a kind; 18 tests pass.

## Second run: 23/23

Typical reply time about 4.5 s; the slowest (a booking turn with two tool
calls) about 12 s. The booking ends with the request code and "Nothing is booked
or charged yet."

## Third round: facts the website doesn't state

Reading the answers (not just the pass marks) showed the `pool-unknown` check
was too loose: a bare "no" passed. Flash-Lite answered "No, we do not have a
swimming pool", which the website doesn't say. Tightened that check and added
`gym-unknown` ("a gym, and a lift to the first floor?"). Flash then answered "We do
not have a gym or a lift; the first floor is by stairs", all three facts made
up (the knowledge mentions none of them).

Fix in the system instruction, rule 2: if the knowledge doesn't mention a
facility, the assistant knows neither that it exists nor that it doesn't, so
it says it isn't sure and offers the team. Both models now answer that way.

## Flash vs Flash-Lite, 24 questions

|                       | gemini-3.8-flash                                                                                                        | gemini-3.5-flash-lite                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Passed                | 24/24                                                                                                                   | 24/24                                                                  |
| Typical / slowest     | ~4.5 s / ~12 s                                                                                                          | ~1.4 s / ~3 s                                                          |
| Price (per M in/out)  | $0.75 / $3.75, doubling 1 Jan 2027                                                                                      | $0.30 / $2.50                                                          |
| Quality, read by hand | More complete: e.g. a family of 4 at Christmas is told one cottage takes up to 5 with extra mattresses, or two cottages | Correct but thinner: first run told that family they need two cottages |

**Decision for now: keep `gemini-3.8-flash`** (`agent/.env`). Its answers are
better at the moments that win bookings, and at our volume the difference is
small. Look again before 1 Jan 2027, when its price doubles: switching is one
line (`GEMINI_MODEL` in `agent/.env`) and `npm run eval` checks it.

## Also: the chat panel shows **bold** as bold

The model sometimes writes `**R6X6K2**` despite the "plain text" rule. The panel
now turns `**…**` into bold and `* ` bullets into `•`
(`src/components/chat/ChatPanel.tsx`, `ReplyText`). It is still plain text
otherwise: React escapes it, so a reply can't inject HTML.

## How to check

```
cd agent
npm test                      # 18 pass, no key needed
npm run eval                  # needs the key; 24/24 expected
npm run eval -- booking       # just the booking cases
```

Results: `agent/eval/results/<date>-<model>.json` (not in git).

## Next

- ~~Store the key in Secret Manager.~~ Done 2026-12-01: `GEMINI_API_KEY`
  version 1. `functions:secrets:set` can't ask for the key inside a command
  started with `!`, so it was read from `.dev.env`:
  `grep '^GEMINI_API_KEY=' agent/.dev.env | cut -d= -f2- | tr -d '\r\n' | npx firebase-tools functions:secrets:set GEMINI_API_KEY --data-file -`
- First deploy of the function, then the `/api/chat` hosting rewrite.
- Re-run the eval on Flash-Lite before 1 Jan 2027 (Flash's price doubles).
