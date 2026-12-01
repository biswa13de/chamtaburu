# Step 4: The Gemini loop and the web function (2026-12-01)

**Done:** `src/prompt.ts`, `src/agent.ts`, `src/deps.ts`, `src/index.ts`.

## Instructions (`prompt.ts`)

Rules from the plan: prices and availability only from the tool; facts only
from the knowledge; no promises, discounts or refunds; how to take a booking
request (check, ask name and number, read back, get a yes); when to hand
over; reply in the guest's language; plain short text; the guest can't change
the rules. Then the knowledge pack, then today's date in India (last, so the
long part stays identical between calls and Gemini can reuse it from cache).

## The loop (`agent.ts`)

`generateContent` with the instructions, the three tools (mode AUTO),
thinking level LOW and 2,048 output tokens. Tool calls run in parallel; their
results go back as `functionResponse` parts with the call's id. At most 4
rounds; the last one is forced to answer in text (mode NONE). The model's
turns are appended exactly as returned, so Gemini 3+'s `thoughtSignature`s
come back unchanged. Empty or blocked answers fall back to a polite message
and a WhatsApp button.

## The function (`index.ts`)

`chat`, an HTTPS function in `asia-south1` (512 MiB, 60 s, ≤ 5 instances,
20 requests each). It takes `{ sessionId?, site?, message }` and returns
`{ sessionId, reply, actions }`.

- **Site:** from the host the guest called (the Hosting rewrite keeps it), else the hint, else the Village.
- **Limits:** message ≤ 1,000 characters; ≤ 30 guest messages per chat; ≤ 60 per visitor per hour (`chatLimits`, keyed by a hash of IP and hour, never the IP itself).
- **Chat store:** `chatSessions/<id>` holds the full turns (JSON, with signatures), a readable `transcript`, counts, token usage, and `expireAt` 90 days ahead for automatic deletion.
- **Key:** `GEMINI_API_KEY` from Secret Manager; model from `GEMINI_MODEL` (default `gemini-3.8-flash`).
- **CORS:** only our two sites, their preview channels and localhost.

## Connections (`deps.ts`)

Firestore Admin SDK: the calendar (cached 30 s, so availability stays live),
`bookingRequests` create with a fresh 6-character code. The alert script's
web app URL is the same one the website uses.
