/**
 * check_availability: what's free for some dates, and the room-only price
 * for the stay, from the live rate calendar. The same rules as the website's
 * /book page (src/lib/liveRates.ts via ../rates.ts).
 *
 * Results are per rate-calendar row: the Village's four non-AC cottages share
 * one row and its three AC cottages another, so "rooms left" is for the kind
 * of cottage, not a named one.
 */
import { addDays, isDate, nightsBetween, stayRate, todayInIndia } from '../rates.ts';
import { isSiteKey, knowledgeFor, type KnowledgeRoom, type SiteKey } from '../knowledge.ts';
import type { Deps, ToolResult, TurnState } from './types.ts';

export const MAX_NIGHTS = 30;
export const MAX_DAYS_AHEAD = 400;
/** At most this many "Request to book" buttons per reply. */
const MAX_BOOK_BUTTONS = 3;

export const checkAvailabilityDeclaration = {
  name: 'check_availability',
  description:
    'Checks the live rate calendar for a stay: which rooms are free on every night, how many are left, ' +
    'any minimum-stay rule, and the room-only price for the whole stay. Call it for ANY question about ' +
    'availability or price, every time, even if you checked other dates before. Ask the guest for dates first if they gave none.',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      check_in: { type: 'string', description: 'Check-in date, YYYY-MM-DD.' },
      check_out: {
        type: 'string',
        description: 'Check-out date, YYYY-MM-DD (the morning they leave).',
      },
      adults: { type: 'integer', description: 'Number of adults, if the guest said.' },
      children: { type: 'integer', description: 'Number of children, if the guest said.' },
      property: {
        type: 'string',
        enum: ['village', 'resort'],
        description:
          'Which property to check. Leave out for the property whose website the guest is on.',
      },
    },
    required: ['check_in', 'check_out'],
    additionalProperties: false,
  },
} as const;

interface TypeSummary {
  rooms: KnowledgeRoom[];
  type: string;
}

function groupByType(rooms: KnowledgeRoom[]): TypeSummary[] {
  const out: TypeSummary[] = [];
  for (const r of rooms) {
    const g = out.find((x) => x.type === r.type);
    if (g) g.rooms.push(r);
    else out.push({ type: r.type, rooms: [r] });
  }
  return out;
}

const int = (v: unknown): number | null => (Number.isInteger(v) ? (v as number) : null);

export async function checkAvailability(
  args: Record<string, unknown>,
  deps: Deps,
  turn: TurnState,
): Promise<ToolResult> {
  const property: SiteKey = isSiteKey(args.property) ? args.property : turn.site;
  const { check_in: ci, check_out: co } = args;
  const today = todayInIndia(deps.now());
  if (!isDate(ci) || !isDate(co))
    return {
      error: 'Dates must be YYYY-MM-DD. Ask the guest for their check-in and check-out dates.',
    };
  const nights = nightsBetween(ci, co);
  if (nights < 1) return { error: 'Check-out must be after check-in.' };
  if (nights > MAX_NIGHTS)
    return { error: `Stays longer than ${MAX_NIGHTS} nights are arranged by the team: hand over.` };
  if (ci < today) return { error: `Check-in ${ci} is in the past (today is ${today}).` };
  if (ci > addDays(today, MAX_DAYS_AHEAD))
    return { error: 'Those dates are too far ahead for the calendar: the team can help.' };

  const k = knowledgeFor(property);
  const rates = await deps.loadRates(property);
  if (!rates) {
    return {
      property: k.site.name,
      error:
        'The live calendar is not available right now. Do not guess: offer to hand the guest to the team.',
    };
  }

  const groups = groupByType(k.rooms).map(({ type, rooms }) => {
    const s = stayRate(rates, type, ci, co);
    const available = s.soldOutDates.length === 0 && !s.minStay;
    const withAc = rooms.some((r) => r.acOption);
    return {
      type_id: type,
      rooms: rooms.map((r) => ({ room_slug: r.slug, name: r.name })),
      kind: rooms[0]!.group + (rooms[0]!.ac ? ' (AC)' : ''),
      sleeps: rooms[0]!.sleeps,
      available,
      rooms_left: available ? s.fewestLeft : 0,
      sold_out_nights: s.soldOutDates,
      min_stay: s.minStay
        ? { nights_needed: s.minStay.need, because_of_night: s.minStay.date }
        : null,
      price_for_stay: s.total,
      price_per_night: s.flat && s.total != null ? Math.round(s.total / s.nights) : null,
      ac_price_for_stay: withAc ? s.acTotal : null,
    };
  });

  // Buttons for what's free, first come first (the website's own order).
  const free = groups.filter((g) => g.available);
  for (const g of free.slice(0, MAX_BOOK_BUTTONS)) {
    if (turn.actions.filter((a) => a.type === 'book').length >= MAX_BOOK_BUTTONS) break;
    const slug = g.rooms[0]!.room_slug;
    const label =
      g.rooms.length > 1 ? `${g.kind}: ${g.rooms.length} to choose from` : g.rooms[0]!.name;
    const host = property === turn.site ? '' : `https://${k.site.domain}`;
    turn.actions.push({
      type: 'book',
      label: `Request to book: ${label}`,
      url: `${host}/book?room=${encodeURIComponent(slug)}&in=${ci}&out=${co}`,
    });
  }

  return {
    property: k.site.name,
    check_in: ci,
    check_out: co,
    nights,
    adults: int(args.adults),
    children: int(args.children),
    price_note:
      k.site.priceNote +
      ' Prices are in Indian rupees. Packages with all meals are quoted by the team.',
    rooms_left_note:
      'rooms_left null means the calendar sets no limit: the room is free but the team confirms.',
    room_types: groups,
    booking_note:
      'To book, pass a room_slug, or the type_id if the guest is happy with any room of that kind.',
    nothing_free: free.length === 0,
    other_property: k.other.name,
  };
}
