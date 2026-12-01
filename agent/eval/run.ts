/**
 * Runs eval/questions.json against the real model and the live calendar
 * (read-only: booking requests are printed as DRYRUN, never saved). A case
 * with "calendar": "open" sees every night free at the live base rates.
 *
 *   npm run eval                       every case, default model
 *   GEMINI_MODEL=gemini-3.5-flash-lite npm run eval
 *   npm run eval -- booking            only cases whose id contains "booking"
 *
 * Writes eval/results/<date>-<model>.json and prints a summary. Needs
 * GEMINI_API_KEY in agent/.dev.env.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { GoogleGenAI, type Content } from '@google/genai';
import { DEFAULT_CONFIG, respond } from '../src/agent.ts';
import { loadPublicRates } from '../src/publicRates.ts';
import { addDays, todayInIndia } from '../src/rates.ts';
import type { SiteKey } from '../src/knowledge.ts';
import type { Deps } from '../src/tools/types.ts';

interface Case {
  id: string;
  site: SiteKey;
  turns: string[];
  tools?: string[];
  include?: string[];
  exclude?: string[];
  /** "open": the live base rates with every night free, so a booking test
   *  doesn't break when the real calendar sells out. Default: the live calendar. */
  calendar?: 'open';
}

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.error('Put GEMINI_API_KEY=... in agent/.dev.env first.');
  process.exit(1);
}
const model = process.env.GEMINI_MODEL || DEFAULT_CONFIG.model;
const filter = process.argv[2] ?? '';
const today = todayInIndia();
const fill = (s: string) => s.replace(/\{d\+(\d+)\}/g, (_, n) => addDays(today, Number(n)));
const cases = (
  JSON.parse(readFileSync(new URL('./questions.json', import.meta.url), 'utf8')).cases as Case[]
).filter((c) => c.id.includes(filter));

const ai = new GoogleGenAI({ apiKey });
const results = [];
let passed = 0;
for (const c of cases) {
  const deps: Deps = {
    loadRates:
      c.calendar === 'open'
        ? async (p) => {
            const live = await loadPublicRates(p);
            return live && { ...live, days: {}, minNights: {} };
          }
        : loadPublicRates,
    saveBookingRequest: async () => 'DRYRUN',
    notifyRequest: async () => {},
    now: () => new Date(),
  };
  let history: Content[] = [];
  let requestsSaved = 0;
  const tools = new Set<string>();
  const replies: string[] = [];
  let seconds = 0;
  let error = '';
  try {
    for (const t of c.turns) {
      const t0 = Date.now();
      const r = await respond({
        ai,
        site: c.site,
        history,
        message: fill(t),
        deps,
        requestsSaved,
        config: { model },
      });
      seconds = Math.max(seconds, (Date.now() - t0) / 1000);
      history = r.history;
      requestsSaved = r.requestsSaved;
      r.toolsUsed.forEach((x) => tools.add(x));
      replies.push(
        r.reply + (r.actions.length ? `\n[${r.actions.map((a) => a.label).join('] [')}]` : ''),
      );
    }
  } catch (e) {
    error = String(e);
  }
  // A saved request shows its code in the reply; DRYRUN is the code the dry run returns.
  const last = (replies.at(-1) ?? '') + (requestsSaved ? ' DRYRUN' : '');
  const fails = [
    ...(error ? [`error: ${error}`] : []),
    ...(c.tools ?? []).filter((t) => !tools.has(t)).map((t) => `did not call ${t}`),
    ...(c.include ?? []).filter((p) => !new RegExp(p, 'i').test(last)).map((p) => `missing /${p}/`),
    ...(c.exclude ?? []).filter((p) => new RegExp(p, 'i').test(last)).map((p) => `has /${p}/`),
  ];
  if (!fails.length) passed++;
  results.push({ id: c.id, pass: !fails.length, fails, tools: [...tools], seconds, replies });
  console.log(
    `${fails.length ? 'FAIL' : 'pass'}  ${c.id}  (${seconds.toFixed(1)} s)${fails.length ? `  ${fails.join('; ')}` : ''}`,
  );
}
console.log(`\n${passed}/${cases.length} passed on ${model}`);
mkdirSync(new URL('./results/', import.meta.url), { recursive: true });
const out = new URL(`./results/${today}-${model}.json`, import.meta.url);
writeFileSync(
  out,
  JSON.stringify({ model, date: today, passed, total: cases.length, results }, null, 2),
);
console.log(`Details: ${out.pathname}`);
