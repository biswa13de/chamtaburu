/** Shared test data: a sample calendar and stand-in connections (no network). */
import { parseCalendar, type LiveRates } from '../src/rates.ts';
import type { BookingRequestDoc, Deps } from '../src/tools/types.ts';

/** "Today" in every test: 1 Dec 2026, 10:00 in India. */
export const NOW = new Date('2026-12-01T04:30:00Z');

/** A Village calendar as Firestore holds it (JSON strings), with a few special nights. */
export function villageCalendar(): LiveRates {
  return parseCalendar({
    base: JSON.stringify({
      rooms: {
        cottage: { rate: 5000 },
        'cottage-ac': { rate: 5500 },
        'floor-t1': { rate: 2500 },
        'floor-t2': { rate: 2000 },
      },
    }),
    days: {
      // Christmas Eve: AC cottages sold out, two non-AC left, 2-night minimum, higher rate.
      '2026-12-24': JSON.stringify({
        rooms: { cottage: { rate: 6500, left: 2 }, 'cottage-ac': { left: 0, soldOut: true } },
        minNights: 2,
      }),
      '2026-12-25': JSON.stringify({ rooms: { cottage: { rate: 6500, left: 1 } } }),
      'not-a-date': JSON.stringify({ rooms: { cottage: { rate: 1 } } }),
    },
  });
}

export function fakeDeps(
  over: Partial<Deps> = {},
): Deps & { saved: BookingRequestDoc[]; alerted: string[] } {
  const saved: BookingRequestDoc[] = [];
  const alerted: string[] = [];
  return {
    saved,
    alerted,
    loadRates: async () => villageCalendar(),
    saveBookingRequest: async (doc) => {
      saved.push(doc);
      return 'R6X6K2';
    },
    notifyRequest: async (code) => {
      alerted.push(code);
    },
    now: () => NOW,
    ...over,
  };
}
