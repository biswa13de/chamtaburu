/**
 * The `chat` function: POST /api/chat on both sites (a Hosting rewrite).
 *
 *   request  { sessionId?: string, site?: "village" | "resort", message: string }
 *   response { sessionId, reply, actions: [{ type, label, url }] }
 *            or { error, reply, actions } with 400 / 429 / 500
 *
 * The chat itself lives in Firestore chatSessions/<sessionId>, not in the
 * browser: the guest's page sends only its id and the new message, so it
 * can't rewrite what the assistant said or the tools returned.
 */
import { createHash, randomBytes } from 'node:crypto';
import { onRequest } from 'firebase-functions/https';
import { defineSecret, defineString } from 'firebase-functions/params';
import { GoogleGenAI, ThinkingLevel, type Content } from '@google/genai';
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { respond, DEFAULT_CONFIG } from './agent.ts';
import { db, firestoreDeps } from './deps.ts';
import { isSiteKey, knowledgeFor, type SiteKey } from './knowledge.ts';
import { callAction } from './tools/handoff.ts';
import type { Action } from './tools/types.ts';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
/** Which Gemini model answers; change it in agent/.env, no code change. */
const GEMINI_MODEL = defineString('GEMINI_MODEL', { default: DEFAULT_CONFIG.model });

export const MAX_MESSAGE_CHARS = 1000;
/** Guest messages per chat. */
export const MAX_TURNS = 30;
/** Guest messages per visitor (hashed IP) per hour. */
export const MAX_PER_HOUR = 60;
const KEEP_DAYS = 90;
const SESSION_RE = /^[A-Za-z0-9_-]{20,40}$/;

const ORIGINS = [
  'https://chamtaburu.in',
  'https://resort.chamtaburu.in',
  /^https:\/\/chamtaburu-(village|resort)--[a-z0-9-]+\.web\.app$/, // preview channels
  /^http:\/\/localhost:\d+$/,
];

/** The site the guest is on, from the host they called (the Hosting rewrite keeps it). */
export function siteFromHost(host: string | undefined, hint: unknown): SiteKey {
  const h = (host ?? '').toLowerCase();
  if (h.startsWith('resort.') || h.startsWith('chamtaburu-resort')) return 'resort';
  if (h === 'chamtaburu.in' || h.startsWith('www.') || h.startsWith('chamtaburu-village'))
    return 'village';
  return isSiteKey(hint) ? hint : 'village';
}

/** Ways to reach a person when the chat can't continue: call, and WhatsApp. */
function contactActions(site: SiteKey): Action[] {
  const call = callAction(site);
  const wa: Action = {
    type: 'whatsapp',
    label: 'Message us on WhatsApp',
    url: `https://wa.me/${knowledgeFor(site).site.whatsapp}`,
  };
  return call ? [call, wa] : [wa];
}

/** Counts this visitor's message for the hour; false when over the limit. */
async function underHourlyLimit(ip: string): Promise<boolean> {
  const hour = new Date().toISOString().slice(0, 13);
  const key = createHash('sha256').update(`${ip}|${hour}`).digest('hex').slice(0, 32);
  const ref = db().doc(`chatLimits/${key}`);
  return db().runTransaction(async (tx) => {
    const n = ((await tx.get(ref)).get('n') as number | undefined) ?? 0;
    if (n >= MAX_PER_HOUR) return false;
    tx.set(
      ref,
      { n: n + 1, expireAt: Timestamp.fromMillis(Date.now() + 2 * 3600e3) },
      { merge: true },
    );
    return true;
  });
}

export const chat = onRequest(
  {
    region: 'asia-south1',
    secrets: [GEMINI_API_KEY],
    cors: ORIGINS,
    memory: '512MiB',
    timeoutSeconds: 60,
    maxInstances: 5,
    concurrency: 20,
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'POST only' });
      return;
    }
    const body = (typeof req.body === 'object' && req.body) || {};
    const site = siteFromHost(req.get('x-forwarded-host') ?? req.get('host'), body.site);
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message || message.length > MAX_MESSAGE_CHARS) {
      res.status(400).json({
        error: 'message',
        reply: `Please keep your message under ${MAX_MESSAGE_CHARS} characters.`,
        actions: [],
      });
      return;
    }

    try {
      if (!(await underHourlyLimit(req.ip ?? 'unknown'))) {
        res.status(429).json({
          error: 'rate',
          reply: "You've sent a lot of messages. Please message us on WhatsApp instead.",
          actions: contactActions(site),
        });
        return;
      }

      let sessionId =
        typeof body.sessionId === 'string' && SESSION_RE.test(body.sessionId) ? body.sessionId : '';
      const ref = sessionId ? db().doc(`chatSessions/${sessionId}`) : null;
      const snap = ref ? await ref.get() : null;
      const saved = snap?.exists ? snap.data()! : null;
      if (!saved) sessionId = randomBytes(18).toString('base64url');
      const turns = (saved?.turns as number | undefined) ?? 0;
      if (turns >= MAX_TURNS) {
        res.status(429).json({
          sessionId,
          error: 'turns',
          reply:
            'This chat is long now. Please message us on WhatsApp and the team will take it from here.',
          actions: contactActions(site),
        });
        return;
      }
      const history = saved?.history ? (JSON.parse(saved.history as string) as Content[]) : [];

      const result = await respond({
        ai: new GoogleGenAI({ apiKey: GEMINI_API_KEY.value() }),
        site: (saved?.site as SiteKey | undefined) ?? site,
        history,
        message,
        deps: firestoreDeps,
        requestsSaved: (saved?.requestsSaved as number | undefined) ?? 0,
        config: { model: GEMINI_MODEL.value(), thinkingLevel: ThinkingLevel.LOW },
      });

      const now = Date.now();
      await db()
        .doc(`chatSessions/${sessionId}`)
        .set(
          {
            site: (saved?.site as SiteKey | undefined) ?? site,
            ...(saved ? {} : { createdAt: FieldValue.serverTimestamp() }),
            updatedAt: FieldValue.serverTimestamp(),
            expireAt: Timestamp.fromMillis(now + KEEP_DAYS * 864e5),
            turns: turns + 1,
            requestsSaved: result.requestsSaved,
            // The model's full turns (with thought signatures), for the next message.
            history: JSON.stringify(result.history),
            // A readable log for managers and the weekly review.
            transcript: FieldValue.arrayUnion(
              { at: now, from: 'guest', text: message },
              {
                at: now + 1,
                from: 'assistant',
                text: result.reply,
                tools: result.toolsUsed,
                actions: result.actions.map((a) => a.label),
              },
            ),
            usage: {
              calls: FieldValue.increment(result.usage.calls),
              promptTokens: FieldValue.increment(result.usage.promptTokens),
              cachedTokens: FieldValue.increment(result.usage.cachedTokens),
              outputTokens: FieldValue.increment(
                result.usage.outputTokens + result.usage.thoughtTokens,
              ),
            },
          },
          { merge: true },
        );

      res.json({ sessionId, reply: result.reply, actions: result.actions });
    } catch (e) {
      console.error('[chat]', e);
      res.status(500).json({
        error: 'server',
        reply:
          "Sorry, I'm having trouble right now. Please message us on WhatsApp and the team will help.",
        actions: contactActions(site),
      });
    }
  },
);
