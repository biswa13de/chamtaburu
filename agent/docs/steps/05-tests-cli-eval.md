# Step 5: Tests, terminal chat and the eval (2026-12-01)

**Done.**

## Unit tests: `npm test` (no network, no key)

17 tests, all passing:

- calendar maths matches the /book page (sums, sold out, rooms left, minimum stay, bad dates ignored);
- `check_availability`: free rooms and buttons, minimum stay, past or bad dates, missing calendar, the other property;
- `create_booking_request`: website shape, alert, refuses without a yes, twice, bad number, unknown room, too many; still saves when the alert fails;
- `hand_to_team`: one button, summary in the text;
- the loop with a stand-in model: tool round trip, thought signatures sent back unchanged, last round can't call tools, empty answers fall back to WhatsApp, earlier turns resent unchanged.

## Terminal chat: `npm run chat` / `npm run chat -- resort`

Talks to the real model and the **live calendar, read-only** (public REST read,
like the website: `src/publicRates.ts`). Booking requests are printed as a dry
run, never saved. Shows time, tools used and tokens per reply.

## Eval: `npm run eval`

`eval/questions.json`: 23 guest questions to start (times, AC cottages,
cancellation, ID, children, food, sightseeing, availability with and without
dates, prices, Christmas, the other property, package price, unknown facts,
discounts, a prompt-injection attempt, asking for a person, Bengali, Hindi, a
full booking and one without a yes). Each runs in a fresh chat; checks are on
tools called and words in the last reply. Results go to `eval/results/`.
Real questions from the guests' WhatsApp export get added in Phase 0.

**Needs:** `GEMINI_API_KEY` in `agent/.env` (see the README).
