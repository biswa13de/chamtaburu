/**
 * Knowledge files for Meta's AI agent in the WhatsApp Business app
 * (Tools → AI agent → Knowledge → Files and links), one per property.
 *
 * Built from the same knowledge pack as Shimul (run `npm run knowledge`
 * first) plus the menu managers saved in /package/menu-editor, read live
 * from Firestore. Re-run and re-upload after the website, the FAQ or the
 * menu changes: the app's agent doesn't read our calendar or Firestore.
 *
 *   node scripts/whatsapp-ai-pack.ts [out-dir]
 *
 * Writes <out-dir>/<Property> – WhatsApp AI knowledge.{html,pdf} and
 * example-responses.txt. The output carries the properties' public phone
 * numbers, so keep it out of git (default: ~/Downloads).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import village from '../src/knowledge/village.json' with { type: 'json' };
import resort from '../src/knowledge/resort.json' with { type: 'json' };
import { foodText, parseMenu, type Menu } from '../src/menu.ts';

type Pack = typeof village;
const PROJECT = 'chamtaburu-webapp';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const out = process.argv[2] ?? join(homedir(), 'Downloads', 'Chamtaburu WhatsApp AI knowledge');

/** The menu managers saved (menus/<site> is publicly readable), else the built-in one. */
async function liveMenu(k: Pack): Promise<{ menu: Menu; from: string }> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/menus/${k.site.key}`;
    const res = await fetch(url);
    if (res.ok) {
      const doc = (await res.json()) as {
        fields?: { data?: { stringValue?: string } };
        updateTime?: string;
      };
      const menu = parseMenu(JSON.parse(doc.fields?.data?.stringValue ?? 'null'));
      if (menu) return { menu, from: `saved menu, ${doc.updateTime?.slice(0, 10)}` };
    }
  } catch (e) {
    console.warn(`${k.site.key}: saved menu not read (${e}); using the built-in one`);
  }
  return { menu: parseMenu(k.menu)!, from: 'built-in menu' };
}

/** The website chat's wording, made right for a guest who is already on WhatsApp. */
function forWhatsApp(text: string, k: Pack): string {
  const site = `https://${k.site.domain}`;
  return (
    text
      .replace(
        'WhatsApp and call: use the buttons on the website.',
        `WhatsApp: this chat. Call: ${k.site.phone}.`,
      )
      .replaceAll('hand the guest to the team', 'tell the guest a manager will reply in this chat')
      .replace(
        'Send us a booking request on this website,',
        `Send us a booking request on ${site}/book,`,
      )
      .replace(
        'The full menu is also on the website at /menu.',
        `The full menu is also at ${site}/menu.`,
      )
      // Garden ideas in the room content ("Photo point: Create a small…"), not things to tell guests.
      .replace(/ ?Photo point: [^\n]*/g, '')
  );
}

/** How to answer: written for the AI agent, at the top of each file. */
function rules(k: Pack): string {
  const site = `https://${k.site.domain}`;
  const other = `${k.other.name} (https://${k.other.domain})`;
  return [
    `# How to answer guests of ${k.site.name}`,
    '- Reply in the language the guest writes in (English, Bengali or Hindi). Keep replies short and warm.',
    `- Room availability and the price for particular dates change every day and are NOT in this file: they are in the Google Sheet "${k.site.name} – availability" in Google Drive (Meta re-reads it about every 12 hours). Ask for the check-in and check-out dates, the number of adults and children (with ages), and whether they want AC, then read that Sheet. If you can't read it, never say a room is free or quote a price for dates. Either way, share ${site}/book, where the guest sees live availability and prices and sends the request, and say a manager will confirm here shortly.`,
    '- Prices that ARE in this file (food, car hire, bonfire, extra mattress, pets, late check-out) can be quoted exactly as written.',
    '- For anything not in this file, do not guess: say a manager will reply in this chat.',
    `- If a guest asks whether a message, call, link or payment request is really from us, or says someone asked them to pay, to "verify" a booking or card, or threatened to cancel their booking: follow "Fake Payment Messages" in the policies. It is not from us unless it came from this WhatsApp number or ${k.site.email}; their booking is secure; they must not pay or share card details, OTP or PIN before calling us on ${k.site.phone}. If they already paid, they should call their bank and report it on 1930 or cybercrime.gov.in. Then say a manager will reply in this chat.`,
    `- For a cancellation, a change to a confirmed booking, a complaint, a group or event booking, or a guest asking for a person: say a manager will reply in this chat.`,
    `- Our sister property nearby is ${other}. Guests can split a trip between the two.`,
  ].join('\n');
}

/** Questions guests ask often, and the answer we want: for Knowledge → Example responses. */
function examples(k: Pack): string {
  const site = `https://${k.site.domain}`;
  return [
    `Q: Is a room available on 24 December? / What's the price for 2 nights?`,
    `A: Happy to check! Please tell me your check-in and check-out dates, how many adults and children (with ages), and whether you'd like AC. You can also see live availability and prices for your dates at ${site}/book. A manager will confirm here shortly.`,
    '',
    `Q: How do I book?`,
    `A: Send us your dates and number of guests here, or a request at ${site}/book. We confirm availability and send a package with the total price. A 50% advance confirms the booking, and we then send the voucher by email and WhatsApp.`,
    '',
    `Q: What's the food price?`,
    `A: ${foodLine(k)} See the full menu at ${site}/menu.`,
    '',
    `Q: Where are you? How do I reach?`,
    `A: ${k.text.match(/^Address: .*$/m)?.[0].replace(/^Address: /, '') ?? site}. We can arrange a car pickup from Purulia or Barabhum station.`,
    '',
    `Q: I got a message with my booking details asking me to pay through a link, or my booking will be cancelled. Is it from you?`,
    `A: No, that message is not from us, and your booking with us is secure. Please don't pay or share any card details, OTP or PIN. We only contact you from this WhatsApp number and ${k.site.email}; if you're unsure, call us on ${k.site.phone}. If you've already paid, call your bank straight away and report it on 1930 or at cybercrime.gov.in. A manager will also reply here shortly.`,
    '',
    `Q: I want to cancel. / I want to talk to someone.`,
    `A: Sure, a manager will reply here shortly. (Cancellations are accepted by email at ${k.site.email}.)`,
  ].join('\n');
}

const foodLines: Record<string, string> = {};
const foodLine = (k: Pack) => foodLines[k.site.key];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Markdown-ish text (#, ##, ###, "- ", "  - ") as a plain printable page. */
function html(title: string, md: string): string {
  const body: string[] = [];
  let list = 0;
  const close = (to: number) => {
    while (list > to) {
      body.push('</ul>');
      list--;
    }
  };
  for (const raw of md.split('\n')) {
    const line = raw.trimEnd();
    const [, hashes, heading] = line.match(/^(#{1,3}) (.*)$/) ?? [];
    const [, indent, item] = line.match(/^( *)- (.*)$/) ?? [];
    if (hashes && heading) {
      close(0);
      body.push(`<h${hashes.length}>${esc(heading)}</h${hashes.length}>`);
    } else if (indent !== undefined && item) {
      const depth = indent.length >= 2 ? 2 : 1;
      while (list < depth) {
        body.push('<ul>');
        list++;
      }
      close(depth);
      body.push(`<li>${esc(item)}</li>`);
    } else if (line) {
      close(0);
      body.push(`<p>${esc(line)}</p>`);
    }
  }
  close(0);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
  @page { size: A4; margin: 16mm 15mm; }
  body { font: 10.5pt/1.45 -apple-system, "Helvetica Neue", Arial, sans-serif; color: #1d2a22; }
  h1 { font-size: 17pt; margin: 18pt 0 6pt; color: #24543a; }
  h1:first-child { margin-top: 0; }
  h2 { font-size: 13pt; margin: 14pt 0 4pt; color: #24543a; border-bottom: 1px solid #cfdcd3; padding-bottom: 2pt; }
  h3 { font-size: 11pt; margin: 10pt 0 2pt; }
  p { margin: 3pt 0; }
  ul { margin: 2pt 0 4pt; padding-left: 16pt; }
  li { margin: 1pt 0; }
  h1, h2, h3 { break-after: avoid; }
</style></head><body>
${body.join('\n')}
</body></html>`;
}

mkdirSync(out, { recursive: true });
for (const k of [village, resort] as Pack[]) {
  const { menu, from } = await liveMenu(k);
  const food = foodText(menu);
  const pkg = menu.pkg.prices.filter((p) => p.name && p.price);
  foodLines[k.site.key] = pkg.length
    ? `Our daily meal package (all the day's meals) is ${pkg.map((p) => `${p.name} ₹${p.price.toLocaleString('en-IN')}`).join(', ')} ${menu.pkg.unit}. You can also order à la carte, at least 3 hours ahead.`
    : 'You can take our daily meal package or order à la carte, at least 3 hours ahead; a manager will share the package price.';

  const md = [rules(k), '', forWhatsApp(k.text, k), '', forWhatsApp(food, k)].join('\n');
  const name = `${k.site.name} – WhatsApp AI knowledge`;
  const htmlPath = join(out, `${name}.html`);
  writeFileSync(htmlPath, html(name, md));
  writeFileSync(join(out, `${k.site.name} – example responses.txt`), examples(k) + '\n');

  if (existsSync(CHROME)) {
    execFileSync(
      CHROME,
      [
        '--headless',
        '--disable-gpu',
        '--no-pdf-header-footer',
        `--print-to-pdf=${join(out, `${name}.pdf`)}`,
        `file://${htmlPath}`,
      ],
      { stdio: 'ignore' },
    );
  }
  console.log(`${k.site.name}: ${md.length.toLocaleString()} characters, food from the ${from}`);
}
console.log(`Written to ${out}`);
