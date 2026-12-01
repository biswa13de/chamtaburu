# Step 11: A "Call" button next to WhatsApp (2026-12-01)

**Done.** The owner: WhatsApp messages often go unseen; calling works.

## What changed

- **Handover.** Whenever the assistant hands a guest to the team, the guest
  gets **Call +91 …** first, then **Continue on WhatsApp** (summary typed in).
  This covers `hand_to_team`, the "couldn't answer" fallback, the function's
  own error replies, and the website's reply when the function can't be reached.
- **The number** is the one the website's call buttons use (`phones[0]` in
  `src/content/village.ts` / `resort.ts`). The knowledge pack takes it as
  `site.phone`, so no number is written in the agent's code or tests; the
  tests check only that it is a `tel:+91` number.
- **The tool's note** tells the model to suggest calling for anything quick
  or urgent, within reception hours.
- **Website** (`src/components/chat/ChatPanel.tsx`): a `call` action is a
  solid button that dials in place (no new tab). `src/lib/chat.ts` offers
  Call and WhatsApp when the chat can't reach the function.

Unchanged: booking requests still say the team replies on WhatsApp with the
package (the owner chose to keep WhatsApp there).

## Checked

- 19 unit tests (the handover gives Call then WhatsApp; the empty-answer
  fallback has both).
- Eval 35/35 on `gemini-3.8-flash`. "Can I talk to a person?": "buttons below
  to call reception or chat on WhatsApp … a phone call is usually fastest".
