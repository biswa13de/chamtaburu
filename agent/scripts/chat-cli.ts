/**
 * Chat with the assistant in the terminal, against the real live calendar.
 *
 *   npm run chat               the Village
 *   npm run chat -- resort     the Resort
 *
 * Needs GEMINI_API_KEY in agent/.dev.env (never committed). Nothing is written
 * anywhere: booking requests are printed, not saved, and no alert is sent.
 */
import { createInterface } from 'node:readline/promises';
import { GoogleGenAI, type Content } from '@google/genai';
import { respond } from '../src/agent.ts';
import { loadPublicRates } from '../src/publicRates.ts';
import { isSiteKey } from '../src/knowledge.ts';
import type { Deps } from '../src/tools/types.ts';

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('Put GEMINI_API_KEY=... in agent/.dev.env first (see docs/steps).');
  process.exit(1);
}
const site = isSiteKey(process.argv[2]) ? process.argv[2] : 'village';
const model = process.env.GEMINI_MODEL || undefined;

const deps: Deps = {
  loadRates: loadPublicRates,
  saveBookingRequest: async (doc) => {
    console.log('\n[dry run] would save booking request:', JSON.stringify(doc, null, 2));
    return 'DRYRUN';
  },
  notifyRequest: async () => {},
  now: () => new Date(),
};

const ai = new GoogleGenAI({ apiKey });
const rl = createInterface({ input: process.stdin, output: process.stdout });
let history: Content[] = [];
let requestsSaved = 0;
console.log(
  `Chatting with the ${site} assistant${model ? ` (${model})` : ''}. Empty line to quit.\n`,
);
for (;;) {
  const message = (await rl.question('guest> ')).trim();
  if (!message) break;
  const t0 = Date.now();
  const r = await respond({
    ai,
    site,
    history,
    message,
    deps,
    requestsSaved,
    config: model ? { model } : {},
  });
  history = r.history;
  requestsSaved = r.requestsSaved;
  console.log(`\nassistant> ${r.reply}`);
  for (const a of r.actions) console.log(`  [${a.label}] ${a.url}`);
  console.log(
    `  (${((Date.now() - t0) / 1000).toFixed(1)} s · tools: ${r.toolsUsed.join(', ') || 'none'} · ${r.usage.promptTokens} in / ${r.usage.outputTokens + r.usage.thoughtTokens} out tokens)\n`,
  );
}
rl.close();
