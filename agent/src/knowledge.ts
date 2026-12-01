/**
 * The knowledge pack for each site, generated from the website's content by
 * scripts/build-knowledge.mjs (run by `npm run build`). See that script for
 * what goes in and why.
 */
import village from './knowledge/village.json' with { type: 'json' };
import resort from './knowledge/resort.json' with { type: 'json' };
import { parseMenu, type Menu } from './menu.ts';

export type SiteKey = 'village' | 'resort';

export interface KnowledgeRoom {
  slug: string;
  name: string;
  group: string;
  /** Its row in the rate calendar. Several Village cottages share one. */
  type: string;
  /** The room itself is air-conditioned. */
  ac: boolean;
  /** The room comes in a non-AC and an AC version (Resort rooms). */
  acOption: boolean;
  /** How many of it one request may ask for. */
  maxQty: number;
  sleeps: string;
}

export interface Knowledge {
  site: {
    key: SiteKey;
    name: string;
    domain: string;
    whatsapp: string;
    /** The number to call, as the website shows it ("+91 98765 43210"); "" if none. */
    phone: string;
    email: string;
    checkIn: string;
    checkOut: string;
    priceNote: string;
  };
  other: { key: SiteKey; name: string; domain: string };
  rooms: KnowledgeRoom[];
  text: string;
  /** The food menu built into the website (the fallback for the saved one). */
  menu: Menu;
}

const pack = (raw: unknown): Knowledge => {
  const k = raw as Knowledge;
  const menu = parseMenu(k.menu);
  if (!menu) throw new Error(`knowledge pack for ${k.site.key} has no menu: run npm run knowledge`);
  return { ...k, menu };
};
const PACKS: Record<SiteKey, Knowledge> = { village: pack(village), resort: pack(resort) };

export function knowledgeFor(site: SiteKey): Knowledge {
  return PACKS[site];
}

export function isSiteKey(s: unknown): s is SiteKey {
  return s === 'village' || s === 'resort';
}
