# Step 6: The chat panel on the website, and deploy settings (2026-12-01)

**Done.**

## Chat panel (website)

| File                                   | What                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/lib/chat.ts`                      | Sends `{ sessionId, site, message }` to `/api/chat`; keeps the chat on screen in sessionStorage (survives page changes and reloads, gone when the tab closes); a failure becomes a reply with a WhatsApp button. `CHAT_LIVE = false` until the function is deployed.                                                                                                                                                                                         |
| `src/components/chat/ChatLauncher.tsx` | The "Chat with us" button, bottom right (above the phone's Call / WhatsApp bar). Shown only when live, or after opening any page with `?chat=1` (`?chat=0` hides it again). Decided in the browser, so prerendered pages never include it.                                                                                                                                                                                                                   |
| `src/components/chat/ChatPanel.tsx`    | Loaded only when opened (its own small file), so pages stay as fast as before. Greeting, quick buttons (Check availability · Room prices · How to reach · Food · Talk to the team), a date-and-guests picker (dates picked, never mistyped; the exact dates go to the assistant), replies with Request to book / WhatsApp buttons, "Checking…" while waiting, Escape closes. Full screen on phones, a 380 px panel on computers. Privacy line under the box. |
| `src/Layout.tsx`                       | Adds the launcher to every page on both sites.                                                                                                                                                                                                                                                                                                                                                                                                               |

Checked in Chrome at phone size with a stand-in reply: hidden by default;
`?chat=1` shows the button; the panel opens; the date picker sends; the
reply and its buttons show.

## Chat requests are labelled

- Package Generator: requests from the chat read "From the chat assistant · …".
- `scripts/request-alerts/Code.gs`: alerts say "from Chat assistant". Takes effect once the new `Code.gs` is pasted into Apps Script and the web app redeployed with a New version (as in its README).

## Deploy settings

- `firebase.json` → `functions`: codebase `chat-agent`, source `agent`, Node 22, builds before deploy (which regenerates the knowledge pack), uploads only what the function needs.
- `agent/package.json`: `gcp-build` is empty, so Google's cloud build uses our built `lib/` instead of running our build (which needs the website's files).
- `agent/.env` (committed, no secrets): `GEMINI_MODEL`. The key is a secret, never in a file Firebase uploads; on this computer it lives in `agent/.dev.env` (not committed).
- `eslint.config.js`: ignores `agent/lib`; allows `any` in the agent's tests.

## Found

Cloud Functions has never been switched on in project `chamtaburu-webapp`
(the API answers "not used before or disabled"). The first deploy turns on
Cloud Functions, Cloud Build, Artifact Registry, Cloud Run and Secret
Manager. The project is already on the Blaze plan (phone sign-in needs it).
