/**
 * The tools' real connections: Firestore through the Admin SDK (the function
 * runs as the project's service account, so firestore.rules don't apply to
 * it), and the office's alert script.
 */
import { randomInt } from 'node:crypto';
import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import { parseCalendar, type LiveRates } from './rates.ts';
import { parseMenu, type Menu } from './menu.ts';
import type { SiteKey } from './knowledge.ts';
import type { BookingRequestDoc, Deps } from './tools/types.ts';

/** The alert script's web app (scripts/request-alerts), as in src/lib/requestAlert.ts. */
const ALERT_URL =
  'https://script.google.com/macros/s/AKfycbwYRit-i692auVjgwHAnBlejh9dJgKGKi3nZokhsyelFQMPnK8EQ0_2r7C4DvAFqSMcBQ/exec';
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
/** How long a read of the calendar is reused: short, so availability stays live. */
const RATES_TTL_MS = 30_000;
/** How long a read of the saved menu is reused: a menu change shows within this. */
const MENU_TTL_MS = 5 * 60_000;

export function db(): Firestore {
  if (!getApps().length) initializeApp();
  return getFirestore();
}

const ratesCache = new Map<SiteKey, { at: number; rates: LiveRates | null }>();
const menuCache = new Map<SiteKey, { at: number; menu: Menu | null }>();

export const firestoreDeps: Deps = {
  async loadRates(property) {
    const hit = ratesCache.get(property);
    if (hit && Date.now() - hit.at < RATES_TTL_MS) return hit.rates;
    const snap = await db().doc(`rates/${property}`).get();
    const rates = snap.exists ? parseCalendar(snap.data()) : null;
    ratesCache.set(property, { at: Date.now(), rates });
    return rates;
  },

  // The menu managers saved; null before the first save, or if it can't be
  // read (the assistant then uses the built-in menu).
  async loadMenu(site) {
    const hit = menuCache.get(site);
    if (hit && Date.now() - hit.at < MENU_TTL_MS) return hit.menu;
    let menu: Menu | null = null;
    try {
      const snap = await db().doc(`menus/${site}`).get();
      const data = snap.exists ? snap.get('data') : null;
      menu = typeof data === 'string' ? parseMenu(JSON.parse(data)) : null;
    } catch (e) {
      console.error('menu read failed', e);
      return hit?.menu ?? null;
    }
    menuCache.set(site, { at: Date.now(), menu });
    return menu;
  },

  async saveBookingRequest(doc: BookingRequestDoc) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const code = Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(
        '',
      );
      try {
        await db()
          .doc(`bookingRequests/${code}`)
          .create({ ...doc, created: FieldValue.serverTimestamp() });
        return code;
      } catch (e) {
        // 6 = ALREADY_EXISTS: that code is taken, try another.
        if ((e as { code?: number }).code !== 6) throw e;
      }
    }
    throw new Error('no free request code');
  },

  async notifyRequest(code) {
    await fetch(ALERT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(5000),
    });
  },

  now: () => new Date(),
};
