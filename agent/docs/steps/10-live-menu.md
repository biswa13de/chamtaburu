# Step 10: The assistant reads the menu managers save (2026-12-01)

**Done.** Part of the Menu editor (`/package/menu-editor`, see
`docs/village-resort-package.md`, "Menu editor").

## Why

The owner asked for menus and prices editable without a code deployment. The
website now reads the menu from Firestore `menus/<site>`. If the assistant still
used the menu baked into its knowledge pack at deploy time, it would quote
yesterday's prices after a manager changed them.

## What changed

- **`src/menu.ts`**: the menu's shape (`Menu`), `parseMenu` (coerces a stored
  menu, as `public/menu/menu-store.js` `normalize` does) and `foodText` (the
  "Food" part of the instructions). Dishes marked not available are left out.
- **Fallback in the knowledge pack.** `build-knowledge.mjs` runs `rates.js`,
  `menu-village.js`, `menu-resort.js` and `menu-store.js` in a sandbox, as the
  browser does, and stores `menu-store.js` `seed(site)` as the pack's `menu`. The
  old Food lines in `text` are gone: food comes only from `foodText`.
- **`deps.loadMenu(site)`**: reads `menus/<site>` with the Admin SDK and keeps it
  for 5 minutes. Before the first save, or if the read fails, it returns null and
  the assistant uses the pack's menu.
- **`respond`** loads the menu before calling the model;
  **`systemInstruction(site, now, menu)`** puts `foodText(menu ?? pack.menu)`
  after the knowledge.
- **Rule 4** now separates the two kinds of "package":
  - The **daily meal package** (food only: ₹650 / ₹700 per person per day at the
    Village) and **à la carte** dish prices are quoted as listed.
  - **Stay packages** (room + all meals) are still quoted by the team.

## Checked

- New unit test (19 in all). The built-in menu shows Veg ₹650 and Chicken thali
  ₹260. A saved menu with Veg ₹675, Chicken thali ₹280 and Mutton thali marked
  not available reaches the model as ₹675 / ₹280 with no mutton thali. A failed
  read falls back to ₹260.
- Eval: 3 new food questions; `package-price` updated. It used to forbid any
  "₹… per person", which the daily meal package now legitimately is. It still
  forbids a made-up stay-package price. **35/35 on `gemini-3.8-flash`.**

## To go live

`npx firebase-tools deploy --only functions:chat-agent --project chamtaburu-webapp`
after the rules allowing `menus` are deployed. The function reads with the Admin
SDK, so it doesn't need the rules, but there is nothing to read until a manager
saves.
