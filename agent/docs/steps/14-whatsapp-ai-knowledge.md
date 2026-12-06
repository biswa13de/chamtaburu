# Step 14: Knowledge files for the WhatsApp Business app's AI agent (2026-12-06)

**Done:** `scripts/whatsapp-ai-pack.ts` (`npm run whatsapp-pack`) writes one
knowledge PDF per property for Meta's AI agent in the WhatsApp Business app
(Tools → AI agent → Knowledge → Files and links), plus example answers for
Knowledge → Example responses.

## Why files, not a live link

The agent in the **Business app** learns only from what it is given (files,
links, example responses, past chats). Meta's developer API can call our own
endpoints (`agent_connectors`), for example to check the live calendar, but only
for numbers on the WhatsApp Business Platform, not numbers in the Business app.
So in the app the agent **does not see availability or date prices**. Its rules
tell it to ask for dates and guests, share `/book` (live prices), and say a
manager will confirm.

## What goes in

- Rules for the agent: reply in the guest's language, never quote a room price
  for particular dates, hand over cancellations, complaints and groups.
- The same knowledge pack as Shimul (`src/knowledge/<site>.json`), with the
  website-chat wording changed for WhatsApp ("use the buttons on the website" →
  this chat and the property's call number) and the "Photo point" garden notes
  removed.
- Food: the menu managers saved (Firestore `menus/<site>`, public read), else
  the built-in one.

## Keeping it current

Re-run and re-upload (delete the old file in the app first) after the website,
`knowledge/faq.md` or the menu changes. The output goes to
`~/Downloads/Chamtaburu WhatsApp AI knowledge/` and is not committed, because
it carries the properties' phone numbers.

## Check

```
npm run whatsapp-pack   # prints characters per site and where the menu came from
```

Village: about 19,800 characters; Resort: about 17,200 (saved menus of 2026-12-01).
