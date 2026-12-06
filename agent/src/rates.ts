/**
 * The live rate calendar's maths, ported from the website's
 * src/lib/liveRates.ts so the assistant quotes exactly what the /book page
 * shows. Keep the two in step: a change to how the site reads the calendar
 * belongs in both, and in scripts/availability-sheet/Code.gs (nightRate).
 *
 * The calendar is one Firestore document per property, rates/village and
 * rates/resort, that managers edit at /package/calendar:
 *   base: JSON { rooms: { <type>: { rate, ac } }, … }        the normal rates
 *   days: map "YYYY-MM-DD" → JSON { rooms: { <type>: { rate?, ac?, left?, soldOut? } }, minNights? }
 * `left` is how many rooms of the type are still to sell that night; 0 is
 * sold out. A day's `minNights` is the minimum stay for any stay including it.
 */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface RoomEntry {
  rate?: number | null;
  ac?: number | null;
  left?: number;
  soldOut?: boolean;
}

export interface LiveRates {
  base: Record<string, RoomEntry>;
  days: Record<string, Record<string, RoomEntry>>;
  minNights: Record<string, number>;
}

interface DayJson {
  rooms?: Record<string, RoomEntry>;
  minNights?: number;
}

function dayOf(json: unknown): DayJson {
  if (typeof json !== 'string' || !json) return {};
  try {
    const v = JSON.parse(json) as unknown;
    return v && typeof v === 'object' ? (v as DayJson) : {};
  } catch {
    return {};
  }
}

/** The calendar document's data (as Firestore's Admin SDK returns it), parsed. */
export function parseCalendar(data: { base?: unknown; days?: unknown } | undefined): LiveRates {
  const days: LiveRates['days'] = {};
  const minNights: LiveRates['minNights'] = {};
  const rawDays =
    data?.days && typeof data.days === 'object' ? (data.days as Record<string, unknown>) : {};
  for (const [date, value] of Object.entries(rawDays)) {
    if (!DATE_RE.test(date)) continue;
    const day = dayOf(value);
    days[date] = day.rooms ?? {};
    if (Number.isInteger(day.minNights) && (day.minNights ?? 0) > 1)
      minNights[date] = day.minNights!;
  }
  return { base: dayOf(data?.base).rooms ?? {}, days, minNights };
}

/* ---------- Dates: plain "YYYY-MM-DD", in UTC so a night never shifts. ---------- */

export function isDate(s: unknown): s is string {
  return typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
}

export function nightsBetween(checkIn: string, checkOut: string): number {
  return Math.round(
    (Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 864e5,
  );
}

/** Today's date in India, where both properties are. */
export function todayInIndia(now = new Date()): string {
  return new Date(now.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
}

/* ---------- Rates ---------- */

export interface NightRate {
  rate: number | null;
  ac: number | null;
  soldOut: boolean;
  /** Rooms of this type still to sell that night; null when not limited. */
  left: number | null;
}

export function nightRate(rates: LiveRates, type: string, date: string): NightRate {
  const base = rates.base[type] ?? {};
  const day = rates.days[date]?.[type] ?? {};
  return {
    rate: day.rate ?? base.rate ?? null,
    ac: day.ac ?? base.ac ?? null,
    soldOut: !!day.soldOut || day.left === 0,
    left: day.soldOut ? 0 : Number.isInteger(day.left) ? (day.left as number) : null,
  };
}

export interface MinStay {
  /** Nights the stay must be. */
  need: number;
  /** The night that asks for it. */
  date: string;
}

/** The longest minimum stay among the stay's nights, when the stay is shorter; else null. */
export function minStay(rates: LiveRates, checkIn: string, checkOut: string): MinStay | null {
  const nights = nightsBetween(checkIn, checkOut);
  let best: MinStay | null = null;
  for (let i = 0; i < nights; i++) {
    const date = addDays(checkIn, i);
    const need = rates.minNights[date] ?? 0;
    if (need > (best?.need ?? 0)) best = { need, date };
  }
  return best && best.need > nights ? best : null;
}

export interface StayRate {
  nights: number;
  /** Sum of each night's rate; null if any night has no rate. */
  total: number | null;
  acTotal: number | null;
  /** True when every night costs the same. */
  flat: boolean;
  soldOutDates: string[];
  /** The fewest rooms left on any night of the stay; null when not limited. */
  fewestLeft: number | null;
  minStay: MinStay | null;
}

export function stayRate(
  rates: LiveRates,
  type: string,
  checkIn: string,
  checkOut: string,
): StayRate {
  const nights = Math.max(0, nightsBetween(checkIn, checkOut));
  let total: number | null = 0;
  let acTotal: number | null = 0;
  const seen = new Set<number | null>();
  const soldOutDates: string[] = [];
  let fewestLeft: number | null = null;
  for (let i = 0; i < nights; i++) {
    const date = addDays(checkIn, i);
    const n = nightRate(rates, type, date);
    seen.add(n.rate);
    if (n.soldOut) soldOutDates.push(date);
    if (n.left != null) fewestLeft = fewestLeft == null ? n.left : Math.min(fewestLeft, n.left);
    total = total != null && n.rate != null ? total + n.rate : null;
    acTotal = acTotal != null && n.ac != null ? acTotal + n.ac : null;
  }
  return {
    nights,
    total,
    acTotal,
    flat: seen.size <= 1,
    soldOutDates,
    fewestLeft,
    minStay: minStay(rates, checkIn, checkOut),
  };
}
