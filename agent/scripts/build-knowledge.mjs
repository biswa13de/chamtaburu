/**
 * Builds the chat assistant's knowledge pack from the website's own sources,
 * so the assistant always says what the site says:
 *
 *   src/content/*.ts        rooms, cottages, policies, sightseeing, extras
 *   public/package/rates.js check-in / check-out, room sizes, meal plans, menu
 *   agent/knowledge/faq.md  answers we write by hand (owner checks them)
 *   public/menu/*.js        the built-in food menus (menu-store.js `seed`): the
 *                           assistant's fallback when the saved menu
 *                           (Firestore menus/<site>) can't be read
 *
 * Writes agent/src/knowledge/<site>.json (not in git; rebuilt by `npm run build`):
 *   site   the property's public details (name, WhatsApp, address, times)
 *   rooms  what can be booked, with its rate-calendar row (for the tools)
 *   text   the knowledge as plain text, for the model's instructions
 *   menu   the built-in food menu (src/menu.ts formats it, or the saved one)
 *
 * The content files are TypeScript; Vite (already in the website's
 * devDependencies) loads them, as scripts/validate-content.mjs does.
 * rates.js is a browser script: it runs in a sandbox with a fake `window`.
 *
 * Add-on prices: only car hire and the bonfire go in (the owner confirmed them
 * 2026-12-01); the other add-ons and the meal packages are still placeholders
 * in rates.js, and the team quotes them. Room prices come live from the rate
 * calendar through the check_availability tool, never from this file.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const agentDir = resolve(here, '..');
const repo = resolve(agentDir, '..');
const outDir = join(agentDir, 'src', 'knowledge');

// Vite from the website's node_modules, not the agent's.
const requireFromRepo = createRequire(join(repo, 'package.json'));
const { createServer } = await import(pathToFileURL(requireFromRepo.resolve('vite')).href);

function loadRatesJs() {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(join(repo, 'public/package/rates.js'), 'utf8'), sandbox);
  const config = sandbox.window.PACKAGE_CONFIG;
  if (!config?.properties?.village || !config?.properties?.resort)
    throw new Error('rates.js did not define PACKAGE_CONFIG.properties');
  return config;
}

// The built-in menus exactly as the website builds them: rates.js, the two
// menu-<site>.js files and menu-store.js, run as the browser would.
function loadBuiltInMenus() {
  const sandbox = { window: {}, crypto: globalThis.crypto };
  for (const f of [
    'public/package/rates.js',
    'public/menu/menu-village.js',
    'public/menu/menu-resort.js',
    'public/menu/menu-store.js',
  ])
    vm.runInNewContext(readFileSync(join(repo, f), 'utf8'), sandbox);
  const M = sandbox.window.MENUS;
  if (!M) throw new Error('menu-store.js did not define MENUS');
  return { village: M.seed('village'), resort: M.seed('resort') };
}

const lines = (...xs) =>
  xs
    .flat()
    .filter((x) => x !== null && x !== undefined && x !== false)
    .join('\n');
const bullet = (s) => `- ${s}`;
// Ends with a full stop, so joined notes read as separate sentences.
const sentence = (s) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const policyBlocks = (blocks) =>
  blocks.flatMap((b) => (typeof b === 'string' ? [b] : b.list.map(bullet)));

async function main() {
  const server = await createServer({
    root: repo,
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true },
    optimizeDeps: { noDiscovery: true },
  });
  let content;
  try {
    const load = (p) => server.ssrLoadModule(p);
    content = {
      village: await load('/src/content/village.ts'),
      resort: await load('/src/content/resort.ts'),
      shared: await load('/src/content/shared.ts'),
      sightseeing: await load('/src/content/sightseeing.ts'),
      extras: await load('/src/content/extras.ts'),
      format: await load('/src/content/format.ts'),
    };
  } finally {
    await server.close();
  }
  const rates = loadRatesJs();
  const menus = loadBuiltInMenus();
  const faqPath = join(agentDir, 'knowledge', 'faq.md');
  // The file's <!-- notes for editors --> aren't knowledge.
  const faq = existsSync(faqPath)
    ? readFileSync(faqPath, 'utf8')
        .replace(/<!--[\s\S]*?-->/g, '')
        .trim()
    : '';

  mkdirSync(outDir, { recursive: true });
  for (const key of ['village', 'resort']) {
    const pack = { ...buildSite(key, content, rates, faq), menu: menus[key] };
    writeFileSync(join(outDir, `${key}.json`), JSON.stringify(pack, null, 2) + '\n');
    console.log(`[knowledge] ${key}: ${pack.rooms.length} rooms, ${pack.text.length} characters`);
  }
}

function buildSite(key, content, rates, faq) {
  const { village, resort, shared, sightseeing, extras, format } = content;
  const site = key === 'resort' ? resort.resort : village.village;
  const other = key === 'resort' ? village.village : resort.resort;
  const prop = rates.properties[key];
  const rateRoom = (id) => prop.rooms.find((r) => r.id === id) ?? {};
  const amenities = (keys) => keys.map((k) => format.AMENITY_LABELS[k] ?? k);
  const occupancy = (o) => format.formatOccupancy(o);

  // What a guest can book, in the same order and names as the /book page
  // (src/content/bookable.ts). `type` is the room's row in the rate calendar.
  const rooms =
    key === 'resort'
      ? resort.accommodation.map((r) => ({
          slug: r.slug,
          name: r.name,
          group: 'Room',
          type: r.rateType ?? r.slug,
          ac: false,
          acOption: rateRoom(r.slug).ac != null || r.acPrice != null,
          maxQty: 5,
          occupancy: occupancy(r.occupancy),
          maxGuests: rateRoom(r.slug).max ?? null,
          beds: r.beds === 'TBD' ? null : r.beds,
          about: r.tagline,
          details: [r.story, r.occupancyNote].filter(Boolean).map(sentence).join(' '),
          amenities: amenities(r.amenities),
        }))
      : [
          ...village.cottages.map((c) => ({
            slug: c.slug,
            name: `${c.number} · ${c.name}`,
            group: 'Cottage',
            type: c.rateType ?? c.slug,
            ac: c.amenities.includes('ac'),
            acOption: false,
            maxQty: 1,
            occupancy: occupancy(c.occupancy),
            maxGuests: rateRoom(c.slug).max ?? null,
            beds: c.beds === 'TBD' ? null : c.beds,
            about: `${c.tagline} Theme: ${c.theme}.`,
            details: [c.occupancyNote, c.photoPoint ? `Photo point: ${c.photoPoint}` : null]
              .filter(Boolean)
              .map(sentence)
              .join(' '),
            amenities: amenities(c.amenities),
          })),
          ...village.rooms.map((r) => ({
            slug: r.slug,
            name: r.name,
            group: 'First-floor room',
            type: r.slug,
            ac: false,
            acOption: false,
            maxQty: 2,
            occupancy: occupancy(r.occupancy),
            maxGuests: rateRoom(r.slug).max ?? null,
            beds: null,
            about: r.description,
            details: '',
            amenities: [],
          })),
        ];

  const gstNote = prop.gst ? `before GST (${prop.gst}% GST is added)` : 'no GST';
  const priceNote =
    key === 'resort' || prop.roomBreakfast
      ? `Room prices are per room per night, room only with breakfast, ${gstNote}.`
      : `Room prices are per room per night, room only, ${gstNote}.`;
  const inr = (n) => `₹${Number(n).toLocaleString('en-IN')}`;
  const carHire = rates.addons
    .filter((x) => x.unit === 'car')
    .map(
      (x) =>
        `- ${x.name}: ${inr(x.price[5])} by 5-seater car, ${inr(x.price[9])} by 9-seater${x.desc ? ` (${x.desc})` : ''}`,
    );
  const bonfire = rates.addons.find((x) => x.id === 'bonfire');
  const bonfireLine =
    bonfire &&
    Object.keys(bonfire.price).length === 1 &&
    bonfire.perKg === Object.values(bonfire.price)[0]
      ? `- Bonfire: ${inr(bonfire.perKg)} per kg of wood.`
      : null;

  const a = site.address;
  const rateTypes = (prop.rateTypes ?? []).map(
    (t) => `${t.name}${t.units ? ` (${t.units})` : ''}${t.note ? `: ${t.note}` : ''}`,
  );

  const text = lines(
    `# ${site.name}`,
    site.tagline,
    `Website: https://${site.domain}`,
    `Address: ${a.street}, ${a.locality}, ${a.district}, ${a.region} ${a.postalCode}.` +
      (site.mapsUrl ? ` Google Maps: ${site.mapsUrl}` : ''),
    `Check-in ${site.checkIn}, check-out ${site.checkOut}. Reception ${site.receptionHours}.`,
    `Email: ${site.email}. WhatsApp and call: use the buttons on the website.`,
    `Sister property nearby: ${other.name} (https://${other.domain}).`,
    '',
    '## Rooms',
    priceNote,
    rateTypes.length ? `Room types in the rate calendar: ${rateTypes.join('; ')}.` : null,
    ...rooms.map((r) =>
      lines(
        '',
        `### ${r.name} (${r.group}${r.ac ? ', AC' : ''}${r.acOption ? ', non-AC or AC' : ''})`,
        r.about,
        `Sleeps: ${r.occupancy}.`,
        r.beds ? `Beds: ${r.beds}.` : null,
        r.amenities.length ? `Has: ${r.amenities.join(', ')}.` : null,
        r.details || null,
      ),
    ),
    '',
    '## Car hire and bonfire prices (confirmed; quote them as they are, no GST on these)',
    'Per car, for the whole trip, not per person.',
    ...carHire,
    bonfireLine,
    '',
    '## Extras guests can ask for (the team quotes prices unless listed above)',
    ...extras.extraGroups.map((g) =>
      lines(
        `- ${g.title}${g.note ? `: ${g.note}` : ''}`,
        ...g.items.map((it) => `  - ${it.label}${it.detail ? ` (${it.detail})` : ''}`),
      ),
    ),
    key === 'village'
      ? lines(
          '',
          '## Experiences at the Village',
          ...village.experiences.map((e) => bullet(`${e.title}: ${e.description}`)),
        )
      : null,
    '',
    '## Policies',
    ...shared
      .policiesFor(site)
      .flatMap((s) => ['', `### ${s.title}`, ...policyBlocks(s.blocks ?? s.body ?? [])]),
    '',
    '## Sightseeing (a 3-day self-drive plan from the property)',
    ...sightseeing.sightseeingFacts.map((f) => bullet(`${f.value}: ${f.label}`)),
    ...sightseeing.sightseeingDays.flatMap((d) => [
      '',
      `### ${d.title}`,
      d.intro,
      ...d.slots.flatMap((s) => [
        `${s.label}:`,
        ...s.stops.map((st) => bullet(`${st.name}${st.description ? `: ${st.description}` : ''}`)),
      ]),
      d.note ?? null,
    ]),
    'Tips:',
    ...sightseeing.sightseeingTips.map((t) => bullet(`${t.title}: ${t.body}`)),
    faq ? ['', '## Frequently asked questions', faq] : null,
  );

  return {
    site: {
      key,
      name: site.name,
      domain: site.domain,
      whatsapp: site.whatsapp,
      // The number the website's own call buttons use (src/content: `phones[0]`).
      phone: site.phones?.[0] ?? '',
      email: site.email,
      checkIn: site.checkIn,
      checkOut: site.checkOut,
      priceNote,
    },
    other: { key: other.key, name: other.name, domain: other.domain },
    rooms: rooms.map(({ slug, name, group, type, ac, acOption, maxQty, occupancy }) => ({
      slug,
      name,
      group,
      type,
      ac,
      acOption,
      maxQty,
      sleeps: occupancy,
    })),
    text,
  };
}

main().catch((error) => {
  console.error('[knowledge] FAILED');
  console.error(error instanceof Error ? (error.stack ?? error.message) : error);
  process.exitCode = 1;
});
