/**
 * create_booking_request: saves a booking request exactly as the website's
 * /book page does (src/lib/bookingRequest.ts), marked `src: "chat"`, then
 * tells the office's alert script so the team gets the Telegram alert at once.
 * The Package Generator lists it with the rest, and "Make package" works as
 * for any request.
 *
 * The checks mirror firestore.rules for bookingRequests, so a request from
 * the chat is never one the website itself couldn't have sent. Only one
 * request per chat.
 */
import { addDays, isDate, nightsBetween, stayRate, todayInIndia } from '../rates.ts';
import { knowledgeFor, type KnowledgeRoom } from '../knowledge.ts';
import { MAX_DAYS_AHEAD, MAX_NIGHTS } from './availability.ts';
import type { BookingRequestDoc, Deps, ToolResult, TurnState } from './types.ts';

/** Extras a request may carry: the ids firestore.rules allows (src/content/extras.ts). */
export const EXTRA_IDS = [
  'pickup-purulia',
  'pickup-barabhum',
  'drop-purulia',
  'drop-barabhum',
  'day1',
  'day2',
  'day3',
  'meals',
  'bonfire',
  'decor',
] as const;

export const createBookingRequestDeclaration = {
  name: 'create_booking_request',
  description:
    "Sends the guest's booking request to the team, who check it and reply on WhatsApp with the package and payment link. " +
    'Nothing is booked or paid yet. Use it only when the guest wants to book, after you have checked availability for these dates, ' +
    'collected their name and 10-digit WhatsApp number, read the details back to them, and they said yes. Only once per chat.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      rooms: {
        type: 'array',
        minItems: 1,
        maxItems: 8,
        description:
          'The rooms asked for. room_slug is a room_slug from check_availability, or its type_id when the guest is happy with any room of that kind.',
        items: {
          type: 'object',
          properties: {
            room_slug: { type: 'string' },
            quantity: { type: 'integer', minimum: 1 },
            ac: {
              type: 'boolean',
              description: 'The AC version, for rooms that come with or without AC.',
            },
          },
          required: ['room_slug', 'quantity'],
          additionalProperties: false,
        },
      },
      check_in: { type: 'string', description: 'YYYY-MM-DD' },
      check_out: { type: 'string', description: 'YYYY-MM-DD' },
      adults: { type: 'integer', minimum: 1 },
      children: { type: 'integer', minimum: 0 },
      name: { type: 'string', description: "The guest's name." },
      whatsapp_number: {
        type: 'string',
        description: "The guest's Indian mobile number for WhatsApp.",
      },
      note: {
        type: 'string',
        description: 'Anything else the guest asked for, in a sentence or two.',
      },
      extras: {
        type: 'array',
        items: { type: 'string', enum: [...EXTRA_IDS] },
        description:
          'Extras the guest asked for: pickup / drop, sightseeing days, all meals, bonfire, room decoration.',
      },
      guest_confirmed: {
        type: 'boolean',
        description: 'True only if the guest has just confirmed these exact details.',
      },
    },
    required: [
      'rooms',
      'check_in',
      'check_out',
      'adults',
      'name',
      'whatsapp_number',
      'guest_confirmed',
    ],
    additionalProperties: false,
  },
} as const;

/** "98765 43210", "+91 98765-43210", "098765 43210" → "919876543210"; null if not an Indian mobile. */
export function indianMobile(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let d = raw.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) d = `91${d}`;
  return /^91[6-9]\d{9}$/.test(d) ? d : null;
}

const fail = (error: string): ToolResult => ({ saved: false, error });

export async function createBookingRequest(
  args: Record<string, unknown>,
  deps: Deps,
  turn: TurnState,
): Promise<ToolResult> {
  if (turn.requestsSaved > 0)
    return fail(
      'A request was already sent in this chat. Further changes go to the team on WhatsApp: hand over.',
    );
  if (args.guest_confirmed !== true)
    return fail('Read the details back to the guest and get a clear yes first.');

  const k = knowledgeFor(turn.site);
  const { check_in: ci, check_out: co } = args;
  const today = todayInIndia(deps.now());
  if (!isDate(ci) || !isDate(co) || nightsBetween(ci, co) < 1)
    return fail('Check the dates: YYYY-MM-DD, check-out after check-in.');
  if (nightsBetween(ci, co) > MAX_NIGHTS || ci < today || ci > addDays(today, MAX_DAYS_AHEAD))
    return fail('Those dates need the team: hand over.');

  const adults = args.adults;
  const children = args.children ?? 0;
  if (!Number.isInteger(adults) || (adults as number) < 1 || (adults as number) > 30)
    return fail('Adults must be 1 to 30.');
  if (!Number.isInteger(children) || (children as number) < 0 || (children as number) > 30)
    return fail('Children must be 0 to 30.');

  const name = typeof args.name === 'string' ? args.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || name.length > 80) return fail("Ask for the guest's name.");
  const phone = indianMobile(args.whatsapp_number);
  if (!phone)
    return fail(
      'That is not a valid Indian mobile number. Ask for their 10-digit WhatsApp number.',
    );

  const asked = Array.isArray(args.rooms) ? (args.rooms as Record<string, unknown>[]) : [];
  if (asked.length < 1 || asked.length > 8) return fail('Name one to eight rooms.');
  const items: BookingRequestDoc['items'] = [];
  let estimate = 0;
  let estimateKnown = true;
  const anyOf: string[] = [];
  const rates = await deps.loadRates(turn.site);
  const add = (room: KnowledgeRoom, q: number, wantAc: unknown) => {
    const ac = room.ac || (room.acOption && wantAc === true);
    const same = items.find((x) => x.room === room.slug && x.ac === ac);
    if (same) same.q += q;
    else items.push({ room: room.slug, name: room.name, q, ac });
    const s = rates ? stayRate(rates, room.type, ci, co) : null;
    const total = s ? (ac && room.acOption ? s.acTotal : s.total) : null;
    if (total == null) estimateKnown = false;
    else estimate += total * q;
  };
  for (const it of asked) {
    const q = it.quantity;
    if (!Number.isInteger(q) || (q as number) < 1) return fail('Quantity must be 1 or more.');
    const named = k.rooms.find((r) => r.slug === it.room_slug);
    if (named) {
      if ((q as number) > named.maxQty)
        return fail(`${named.name}: at most ${named.maxQty} in one request.`);
      add(named, q as number, it.ac);
      continue;
    }
    // A kind ("any non-AC cottage"): spread over that kind's rooms; the team picks the actual rooms.
    const kind = k.rooms.filter((r) => r.type === it.room_slug);
    if (!kind.length)
      return fail(
        `Unknown room "${String(it.room_slug)}". Use one of these room_slugs: ${k.rooms.map((r) => r.slug).join(', ')}; ` +
          `or one of these type_ids for any room of that kind: ${[...new Set(k.rooms.map((r) => r.type))].join(', ')}.`,
      );
    const room0 = kind[0]!;
    const label = `${room0.group.toLowerCase()}${room0.ac ? ' (AC)' : ''}`;
    let left = q as number;
    for (const r of kind) {
      const take = Math.min(left, r.maxQty);
      if (take > 0) add(r, take, it.ac);
      left -= take;
    }
    if (left > 0)
      return fail(`There are only ${(q as number) - left} of the ${label} kind: ask the guest.`);
    anyOf.push(`any ${q === 1 ? label : `${q} × ${label}`}`);
  }
  if (items.length > 8)
    return fail('At most eight rooms in one request: hand the rest to the team.');

  const extras = Array.isArray(args.extras)
    ? [
        ...new Set(
          (args.extras as unknown[]).filter((x): x is string =>
            (EXTRA_IDS as readonly string[]).includes(x as string),
          ),
        ),
      ]
    : [];
  const guestNote = typeof args.note === 'string' ? args.note.trim() : '';
  const anyNote = anyOf.length ? `Guest is happy with ${anyOf.join(' and ')}.` : '';
  const note = [anyNote, guestNote].filter(Boolean).join(' ').slice(0, 500);
  const first = items[0]!;
  const doc: BookingRequestDoc = {
    p: turn.site,
    room: first.room,
    roomName: first.name.slice(0, 80),
    ac: first.ac,
    ci,
    co,
    a: adults as number,
    k: children as number,
    name,
    phone,
    note,
    est: estimateKnown ? Math.round(estimate) : 0,
    status: 'new',
    src: 'chat',
    extras: extras.slice(0, 12),
    items,
  };

  const code = await deps.saveBookingRequest(doc);
  turn.requestsSaved += 1;
  // The alert is best-effort: the alert script's 5-minute timer also picks it up.
  await deps.notifyRequest(code).catch(() => {});
  return {
    saved: true,
    request_code: code,
    what_happens_next:
      'The team checks availability and sends the package with the total incl. GST and a payment link on WhatsApp. Nothing to pay now.',
    room_only_estimate: estimateKnown ? Math.round(estimate) : null,
  };
}
