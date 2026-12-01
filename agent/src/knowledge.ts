/**
 * The knowledge pack for each site, generated from the website's content by
 * scripts/build-knowledge.mjs (run by `npm run build`). See that script for
 * what goes in and why.
 */
import village from './knowledge/village.json' with { type: 'json' };
import resort from './knowledge/resort.json' with { type: 'json' };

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
    email: string;
    checkIn: string;
    checkOut: string;
    priceNote: string;
  };
  other: { key: SiteKey; name: string; domain: string };
  rooms: KnowledgeRoom[];
  text: string;
}

const PACKS: Record<SiteKey, Knowledge> = {
  village: village as Knowledge,
  resort: resort as Knowledge,
};

export function knowledgeFor(site: SiteKey): Knowledge {
  return PACKS[site];
}

export function isSiteKey(s: unknown): s is SiteKey {
  return s === 'village' || s === 'resort';
}
