/**
 * The website side of the guest chat assistant (agent/, Firebase Cloud
 * Function `chat`, reached at /api/chat through a Hosting rewrite).
 *
 * The chat itself is kept on the server; this page keeps only its id and
 * what's on screen (sessionStorage), so a reload or a new page shows the same
 * chat until the tab is closed.
 */
import { currentSite } from '../content/site';

/** On for every guest since 2026-12-01. Set to false to hide it again; `?chat=1` then still shows it for testing. */
export const CHAT_LIVE = true;

export function chatEnabled(): boolean {
  if (CHAT_LIVE) return true;
  if (typeof window === 'undefined') return false;
  try {
    const on = new URLSearchParams(window.location.search).get('chat');
    if (on === '1') sessionStorage.setItem('chat-test', '1');
    if (on === '0') sessionStorage.removeItem('chat-test');
    return sessionStorage.getItem('chat-test') === '1';
  } catch {
    return false;
  }
}

export interface ChatAction {
  type: 'book' | 'whatsapp' | 'call';
  label: string;
  url: string;
}

export interface ChatMessage {
  from: 'guest' | 'assistant';
  text: string;
  actions?: ChatAction[];
}

interface ChatResponse {
  sessionId?: string;
  reply?: string;
  actions?: ChatAction[];
}

const STORE_KEY = `chat-${currentSite.key}`;

export interface SavedChat {
  sessionId: string;
  messages: ChatMessage[];
}

export function loadChat(): SavedChat {
  try {
    const v = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? 'null') as SavedChat | null;
    if (v && Array.isArray(v.messages)) return v;
  } catch {
    /* private mode or bad data: start fresh */
  }
  return { sessionId: '', messages: [] };
}

export function saveChat(chat: SavedChat): void {
  try {
    sessionStorage.setItem(STORE_KEY, JSON.stringify(chat));
  } catch {
    /* private mode: the chat just won't survive a reload */
  }
}

const WHATSAPP: ChatAction = {
  type: 'whatsapp',
  label: 'Message us on WhatsApp',
  url: `https://wa.me/${currentSite.whatsapp}`,
};
const phone = currentSite.phones[0];
const CALL: ChatAction | null = phone
  ? { type: 'call', label: `Call ${phone}`, url: `tel:${phone.replace(/\s+/g, '')}` }
  : null;

/** Sends one message; never throws (a failure becomes a reply with call and WhatsApp buttons). */
export async function sendChat(
  sessionId: string,
  message: string,
): Promise<{ sessionId: string; reply: ChatMessage }> {
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: sessionId || undefined, site: currentSite.key, message }),
    });
    const data = (await res.json().catch(() => ({}))) as ChatResponse;
    if (data.reply) {
      return {
        sessionId: data.sessionId ?? sessionId,
        reply: { from: 'assistant', text: data.reply, actions: data.actions ?? [] },
      };
    }
  } catch {
    /* offline or the function is down */
  }
  return {
    sessionId,
    reply: {
      from: 'assistant',
      text: "Sorry, I can't answer right now. Please call us or message the team on WhatsApp.",
      actions: CALL ? [CALL, WHATSAPP] : [WHATSAPP],
    },
  };
}
