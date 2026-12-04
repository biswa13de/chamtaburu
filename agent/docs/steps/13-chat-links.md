# Step 13: Links that open the chat (2026-12-04)

**Why.** The WhatsApp Business auto-reply sends guests to the website to ask
Shimul. Until now a link only landed on the page; the guest then had to find
the chat button.

## What changed

`src/components/chat/ChatLauncher.tsx` reads the link a guest arrives on:

| Link | Opens |
| --- | --- |
| `chamtaburu.in/?chat` (any page, any value) | the chat |
| `chamtaburu.in/?chat=dates` | the chat at the dates form |
| `?chat=0` | nothing (the old test switch for hiding the chat) |

Works the same on `resort.chamtaburu.in`. After opening, `chat` is taken out
of the address (other parts such as `utm_source` stay), so a reload or a
copied link doesn't reopen it. Google Analytics gets `chat_open` with
`from: "link"`.

For the auto-reply, use each property's own site:
`https://chamtaburu.in/?chat` and `https://resort.chamtaburu.in/?chat`.

## Checked

Phone-sized browser: `/?chat`, `/cottages?chat=dates&utm_source=wa#top`,
`/?chat=0`, `/`, each before and after a reload.
