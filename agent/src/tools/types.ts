import type { LiveRates } from '../rates.ts';
import type { SiteKey } from '../knowledge.ts';
import type { Menu } from '../menu.ts';

/** A button shown under the assistant's reply, built from a tool's result. */
export type Action =
  | { type: 'book'; label: string; url: string }
  | { type: 'whatsapp'; label: string; url: string }
  | { type: 'call'; label: string; url: string };

/** A booking request in the website's shape (src/lib/bookingRequest.ts, firestore.rules). */
export interface BookingRequestDoc {
  p: SiteKey;
  room: string;
  roomName: string;
  ac: boolean;
  ci: string;
  co: string;
  a: number;
  k: number;
  name: string;
  /** Digits with country code: "919876543210". */
  phone: string;
  note: string;
  est: number;
  status: 'new';
  src: 'chat';
  extras: string[];
  items: { room: string; name: string; q: number; ac: boolean }[];
}

/** What the tools may reach. Passed in, so tests run without a network. */
export interface Deps {
  /** The property's live rate calendar; null when it has none yet. */
  loadRates(property: SiteKey): Promise<LiveRates | null>;
  /** Saves the request under a new code and returns the code. */
  saveBookingRequest(doc: BookingRequestDoc): Promise<string>;
  /** Tells the office's alert script (Telegram + email) about a new request. */
  notifyRequest(code: string): Promise<void>;
  /** The food menu managers saved (Firestore menus/<site>); null or absent = the built-in one. */
  loadMenu?(site: SiteKey): Promise<Menu | null>;
  now(): Date;
}

/** One guest message's work: which site, and what the tools have done so far. */
export interface TurnState {
  site: SiteKey;
  actions: Action[];
  /** Booking requests already saved in this chat (one is allowed). */
  requestsSaved: number;
}

export type ToolResult = Record<string, unknown>;
