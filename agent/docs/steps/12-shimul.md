# Step 12: Shimul, the assistant's name and face (2026-12-04)

**Done.** The owner wanted the chat to feel more welcoming. The avatar was
designed on the "Chamtaburu booking avatar" canvas (first as "Palash"; the
owner picked the name **Shimul**, after the silk-cotton tree that flowers red
in Purulia each spring, since Palash is usually a boy's name).

## What changed

- **Avatar** (`src/components/chat/ShimulAvatar.tsx`): an original SVG
  illustration (not a staff photo): open eyes, folded hands (namaste), green
  saree, a red shimul flower in her hair, on a sage circle with low hills.
  `eyes="smile"` (closed, smiling eyes) is only for the big welcome picture:
  at small sizes closed eyes look asleep.
- **Where it shows** (both sites):
  - the chat button: avatar + "Chat with Shimul";
  - the greeting bubble: avatar, "Namaste!", "Shimul · AI booking assistant",
    and a fourth quick start, **2-day tour plan**;
  - the chat header ("Shimul · AI assistant · replies day and night"), a big
    welcome avatar with "Namaste! নমস্কার", a small avatar beside every reply,
    and typing dots instead of "Checking…";
  - the opened chat's quick buttons gain **2-day tour plan**;
  - the note under the box says Shimul is an AI assistant and the team
    confirms every booking.
- **The assistant** (`src/prompt.ts`): it is Shimul, says so when asked (an AI
  assistant, never which company's model), and turns the 3-day sightseeing
  plan into a shorter one, a day at a time, when asked for fewer days.

Unchanged: the greeting's timing (8 seconds or half a scroll, once per visit,
not on /book).

## Checked

- Eval: new cases `tour-plan-2day` (both sites) and `identity`.
- Screenshots on a phone (390 px) and desktop (1280 px): greeting, typing,
  a reply, and a fresh chat.
