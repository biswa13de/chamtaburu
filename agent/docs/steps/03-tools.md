# Step 3: The tools (2026-12-01)

**Done:** the three things the model can ask our code to do, in `src/tools/`.
They are the only way it gets prices or availability, or acts.

| Tool                     | File              | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------ | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check_availability`     | `availability.ts` | Validates dates (YYYY-MM-DD, not past, ≤ 30 nights, ≤ 400 days ahead); reads the live calendar; per calendar row: rooms, sleeps, free on every night, rooms left on the tightest night, sold-out nights, minimum stay, room-only price for the stay (and AC price where offered). Adds up to 3 "Request to book" buttons linking to /book with the room and dates filled in (to the other site's /book when checking the other property). |
| `create_booking_request` | `booking.ts`      | Same shape and checks as the website's /book (`src/lib/bookingRequest.ts`, `firestore.rules`), with `src: "chat"`. Needs `guest_confirmed: true`; one per chat; Indian mobile numbers only; room-only estimate from the calendar. Then pings the alert script (Telegram + email), best-effort.                                                                                                                                            |
| `hand_to_team`           | `handoff.ts`      | A "Continue on WhatsApp" button to the property's number with the guest's need typed in.                                                                                                                                                                                                                                                                                                                                                  |

`src/rates.ts` is a port of the website's `src/lib/liveRates.ts`: the same
nightly rate, sold-out, rooms-left and minimum-stay rules as the /book page.
**Keep the two in step.**

Tools get their connections (`Deps`: calendar, save request, alert, clock)
passed in, so tests run without a network. A tool that throws returns a
readable error to the model ("offer the team") instead of failing the chat.

Village cottages share calendar rows (4 non-AC, 3 AC), so availability is by
kind of cottage, as on the /book page; the button opens /book on the first
cottage of that kind, and the guest can pick another there.

## Checked against the live calendar

24–26 Dec 2026, Village: non-AC cottages free (2 left, ₹15,000 for the stay),
AC cottages free (2 left, ₹15,500), both first-floor rooms sold out. 13–14
Dec: everything free at the base rates.
