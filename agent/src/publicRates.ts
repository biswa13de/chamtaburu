/**
 * Reads a property's live rate calendar over Firestore's public REST API,
 * the same way the website does (rates/<site> is public to read). Used by the
 * terminal chat and the eval, which run on a laptop without the project's
 * service account. The deployed function uses the Admin SDK instead (deps.ts).
 */
import { parseCalendar, type LiveRates } from './rates.ts';
import type { SiteKey } from './knowledge.ts';

const DOCS =
  'https://firestore.googleapis.com/v1/projects/chamtaburu-webapp/databases/(default)/documents';

interface RestDoc {
  fields?: {
    base?: { stringValue?: string };
    days?: { mapValue?: { fields?: Record<string, { stringValue?: string }> } };
  };
}

export async function loadPublicRates(property: SiteKey): Promise<LiveRates | null> {
  const res = await fetch(`${DOCS}/rates/${property}`, { signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`rates ${property}: HTTP ${res.status}`);
  const doc = (await res.json()) as RestDoc;
  const days = Object.fromEntries(
    Object.entries(doc.fields?.days?.mapValue?.fields ?? {}).map(([d, v]) => [d, v.stringValue]),
  );
  return parseCalendar({ base: doc.fields?.base?.stringValue, days });
}
