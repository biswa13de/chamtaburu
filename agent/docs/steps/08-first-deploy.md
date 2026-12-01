# Step 8: First deploy of the function (2026-12-01)

**Done. The function is live; the website's chat box is still hidden.**

## What was run

```
# The key, read from agent/.dev.env (never printed):
grep '^GEMINI_API_KEY=' agent/.dev.env | cut -d= -f2- | tr -d '\r\n' \
  | npx firebase-tools functions:secrets:set GEMINI_API_KEY --data-file -

npx firebase-tools deploy --only functions:chat-agent --project chamtaburu-webapp --non-interactive --force
```

The first deploy switched on the APIs a 2nd-gen function needs (Cloud
Functions, Cloud Build, Artifact Registry, Cloud Run, Eventarc, Extensions) and
gave the function's runtime account read access to the `GEMINI_API_KEY`
secret. `--force` also set an Artifact Registry clean-up policy (images older
than 1 day are deleted), so old builds don't add up to a storage bill.

## What went wrong first

The first attempt built and uploaded, but the container exited on start:
`Cannot find module '/workspace/lib/knowledge/village.json'`. The upload's
`ignore` list in `firebase.json` had a bare `"knowledge"` (meant for
`agent/knowledge/*.md`, the hand-written FAQ), and a bare name matches that
folder anywhere, so it also dropped the compiled `lib/knowledge/`. The ignore
entries are now paths: `test/**`, `eval/**`, `docs/**`, `knowledge/*.md`,
`scripts/**`.

## Checked live

- Village, "What time is check-in?": correct (12 noon in, 10 am out, reception
  hours), about 5 s including a cold start.
- Resort, "Any room free 10 to 12 Jan for 2 adults?": all five room types with
  real calendar prices, and three "Request to book" buttons with the right
  dates, about 7 s.

Function URL: `https://chat-6ksr4aeo2q-el.a.run.app` (region asia-south1). The
website calls it through its own `/api/chat` path instead (below). The direct
URL is public too, but has the same limits: message size, 30 messages per
chat, 60 per visitor per hour.

## Website route `/api/chat`

`firebase.json` now sends `/api/chat` on both hosting targets to the function
(`{"function": {"functionId": "chat", "region": "asia-south1"}}`), before the
`/p/*` rule. It goes live with the next website deploy (GitHub Actions on
merge). Same origin, so no CORS or CSP change.

**Checked on the PR #49 preview channel**, which GitHub Actions deployed with
this rewrite, so its deploy account can deploy a function rewrite:

- `POST /api/chat` on each preview site answers as its own property (the
  function reads the site from the host name).
- On a phone-sized headless browser with `?chat=1`: open the panel, ask "Is a
  non-AC cottage free 15 to 17 Jan for 2 adults? Is there a pool?". The reply
  has the live calendar price, "not sure" about the pool, three "Request to
  book" buttons and "Continue on WhatsApp", in about 10 s.

## To redeploy after a change

```
npx firebase-tools deploy --only functions:chat-agent --project chamtaburu-webapp
```

The build regenerates the knowledge pack from the website's content first, so
redeploy the function after content changes (rooms, policies, rates.js, FAQ) as
well as code changes.

## Next

- After merge: test the panel on the live sites with `?chat=1`.
- Firestore TTL policies on `chatSessions.expireAt` and `chatLimits.expireAt`.
- Gemini paid billing before guests see it, then `CHAT_LIVE = true`.
