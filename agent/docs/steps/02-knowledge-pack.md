# Step 2: The knowledge pack (2026-12-01)

**Done:** `scripts/build-knowledge.mjs` turns the website's own sources into
what the assistant knows, so it always says what the site says. It runs on
every build; its output (`src/knowledge/<site>.json`) is not in git.

## What goes in

| Source                                  | Gives                                                                                                                                              |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/content/village.ts`, `resort.ts`   | Name, address, map link, check-in / check-out, reception hours, email; rooms and cottages with sleeps, beds, amenities, notes; Village experiences |
| `src/content/shared.ts` (`policiesFor`) | Booking & payment, cancellation, your stay, terms (the /legal page)                                                                                |
| `src/content/sightseeing.ts`            | The 3-day plan, best seasons, tips                                                                                                                 |
| `src/content/extras.ts`                 | Extras guests can ask for (pickup / drop, day tours, meals, bonfire, decoration)                                                                   |
| `public/package/rates.js`               | The package menu and meal times; which rooms come in AC; rate-calendar room types                                                                  |
| `agent/knowledge/faq.md`                | Answers the owner confirms (empty to start)                                                                                                        |

## What stays out, on purpose

- **Room prices:** only ever from the live calendar, through `check_availability`.
- **Package, add-on and car hire prices:** several are still marked placeholders in `rates.js`; the team quotes them. Owner to confirm which are final (see `knowledge/faq-todo.md`).
- **Managers' numbers:** the assistant points to the WhatsApp / Call buttons instead.

## How

The content files are TypeScript; the script loads them with Vite from the
website's `node_modules`, as `scripts/validate-content.mjs` does. `rates.js`
is a browser script, run in a sandbox with a fake `window`.

`knowledge/faq-todo.md` lists questions guests often ask that the site doesn't
answer yet. Until an answer moves into `faq.md`, the assistant hands those to
the team.

## Fixes made while checking the output

- Rooms read "2 adults + 1 child; at most 2 guests": the "at most" figure is
  a package-pricing setting in `rates.js`, not a guest limit. Removed.
- Notes joined without a full stop ("…mattresses Photo point:"). Fixed.

## Check

```
npm run knowledge   # prints rooms and size per site
```

Village: 9 rooms, about 13,000 characters; Resort: 5 rooms, about 10,400.
