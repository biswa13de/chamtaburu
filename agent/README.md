# Chamtaburu guest chat assistant

The backend of the chat box on chamtaburu.in and resort.chamtaburu.in: a
Firebase Cloud Function that answers guests with Google Gemini, from the
website's content and the live rate calendar, and can save booking requests.

- How it works: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- How it was built, step by step: [docs/steps/](docs/steps/)
- The plan it implements: [Chamtaburu guest chat assistant: plan](https://claude.ai/artifact/ByncdsF5PWg7PYj2Up42wV)

## Commands (from `agent/`)

| Command                                   | What                                                                                                       |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `npm install`                             | Once.                                                                                                      |
| `npm test`                                | Unit tests; no network, no key.                                                                            |
| `npm run typecheck`                       | TypeScript, including tests and scripts.                                                                   |
| `npm run knowledge`                       | Rebuild the knowledge pack from the website's content.                                                     |
| `npm run chat` / `npm run chat -- resort` | Chat in the terminal with the real model and live calendar (read-only; booking requests are only printed). |
| `npm run eval`                            | Run the test questions in `eval/questions.json`; results in `eval/results/`.                               |
| `npm run build`                           | Knowledge pack + compile to `lib/`.                                                                        |

`chat` and `eval` need a Gemini API key in `agent/.dev.env` (not committed):

```
GEMINI_API_KEY=your-key-here
```

## Deploying (from the repo root)

```
npx firebase-tools functions:secrets:set GEMINI_API_KEY   # once; paste the key when asked
npx firebase-tools deploy --only functions:chat-agent
```

Then add the `/api/chat` Hosting rewrite and set `CHAT_LIVE = true` in
`src/lib/chat.ts` (steps to come).

## Changing what it knows

- Website content changes reach it on the next deploy (the knowledge pack is rebuilt).
- Answers the site doesn't have: add them to `knowledge/faq.md` (questions waiting for answers are in `knowledge/faq-todo.md`).
- Rules and tone: `src/prompt.ts`.
- Model: `GEMINI_MODEL` in `agent/.env`, then deploy.
