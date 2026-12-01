# Step 1: Folder, tools and decisions (2026-12-01)

**Done:** created `agent/`, a separate Node project for the chat assistant's
backend, beside the website (it shares only the content files and
`firebase.json`). Wrote [ARCHITECTURE.md](../ARCHITECTURE.md).

## Decisions

| Decision         | Choice                                                                           | Why                                                                                                                                                                                                                                       |
| ---------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Model provider   | Google Gemini, via Google's official `@google/genai` SDK (3.6.1)                 | Owner's choice: cheaper per chat.                                                                                                                                                                                                         |
| Default model    | `gemini-3.8-flash`, thinking level LOW                                           | Google's current Flash model; tool calling quality matters more than the small price gap. Changeable without code (`GEMINI_MODEL`). Note: its price doubles on 1 Jan 2027; the eval will compare `gemini-3.5-flash-lite`.                 |
| API style        | `ai.models.generateContent` with function declarations                           | Stateless calls; the chat is kept in our Firestore. Google's docs now lead with a newer "Interactions" API; `generateContent` is still in the SDK and its types were checked directly (`node_modules/@google/genai/dist/node/node.d.ts`). |
| Hosting          | Firebase Cloud Function (2nd gen), `asia-south1` (Mumbai), Node 22               | Same Firebase project, close to guests, no new vendor. The SDK needs Node 22+.                                                                                                                                                            |
| Where chats live | Firestore `chatSessions/<id>`                                                    | The browser holds only the id, so a guest can't rewrite the chat or forge tool results.                                                                                                                                                   |
| Gemini tier      | Free tier for development with made-up data; **paid billing before real guests** | On the free tier Google may use the content to improve its products, and guests type names, numbers and dates.                                                                                                                            |

## Files

- `package.json`: deps `@google/genai`, `firebase-admin`, `firebase-functions`; scripts `knowledge`, `build`, `typecheck`, `test`, `chat`, `eval`.
- `tsconfig.json`: TypeScript for the function (`src/` → `lib/`); sources import `.ts` paths, rewritten to `.js` on build, so Node 22+ also runs them directly for tests and scripts.
- `tsconfig.scripts.json`: typechecks tests, scripts and the eval too.
- `.gitignore`: `lib/`, the generated knowledge, `.env` (the API key), eval results.

## Check

```
cd agent && npm install && npm run typecheck
```
