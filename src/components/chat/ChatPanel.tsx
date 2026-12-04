import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Send, X } from 'lucide-react';
import { currentSite } from '../../content/site';
import { addDays, todayIso } from '../../lib/liveRates';
import { loadChat, saveChat, sendChat, type ChatAction, type ChatMessage } from '../../lib/chat';
import { track } from '../../lib/analytics';
import { ShimulAvatar } from './ShimulAvatar';

const GREETING: ChatMessage = {
  from: 'assistant',
  text: `I'm Shimul, the AI booking assistant for ${currentSite.name}. I can check free dates and prices, and answer questions about rooms, food, sightseeing and getting here. English, Bengali or Hindi all work. What would you like to know?`,
};

const QUICK: { label: string; message?: string; dates?: true }[] = [
  { label: 'Check availability', dates: true },
  { label: 'Room prices', message: 'What are your room prices?' },
  { label: 'How to reach', message: 'How do I get there?' },
  { label: 'Food', message: 'What food do you serve?' },
  { label: '2-day tour plan', message: 'Can you suggest a 2-day sightseeing plan?' },
  { label: 'Talk to the team', message: "I'd like to talk to a person." },
];

const fmt = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

function ActionButton({ a }: { a: ChatAction }) {
  const cls =
    a.type === 'whatsapp'
      ? 'bg-[#1f8f4e] text-white hover:opacity-90'
      : a.type === 'call'
        ? 'bg-forest text-white hover:opacity-90'
        : 'bg-forest/10 text-forest hover:bg-forest hover:text-white';
  const base = `inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${cls}`;
  // Links to this site's own pages stay in the app; a call dials in place;
  // WhatsApp and the other site open in a new tab.
  if (a.type === 'call' && a.url.startsWith('tel:')) {
    return (
      <a href={a.url} className={base}>
        {a.label}
      </a>
    );
  }
  if (a.url.startsWith('/')) {
    return (
      <Link to={a.url} className={base}>
        {a.label}
      </Link>
    );
  }
  return (
    <a href={a.url} target="_blank" rel="noopener noreferrer" className={base}>
      {a.label}
    </a>
  );
}

/**
 * The assistant's text, with the little markdown models add anyway: **bold**
 * becomes bold and "* " bullets become "•". Everything else stays plain text
 * (React escapes it), so nothing in a reply can inject HTML.
 */
function ReplyText({ text }: { text: string }) {
  const clean = text.replace(/^(\s*)[*-] /gm, '$1• ');
  return (
    <>
      {clean
        .split(/\*\*(.+?)\*\*/g)
        .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}
    </>
  );
}

function Bubble({ m }: { m: ChatMessage }) {
  const guest = m.from === 'guest';
  return (
    <div className={`flex items-end gap-2 ${guest ? 'justify-end' : 'justify-start'}`}>
      {!guest && <ShimulAvatar size={28} className="mb-0.5" />}
      <div className={`max-w-[85%] min-w-0 space-y-2 ${guest ? 'items-end' : ''}`}>
        <p
          className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed [overflow-wrap:anywhere] whitespace-pre-line ${
            guest
              ? 'bg-forest rounded-br-md text-white'
              : 'text-ink rounded-bl-md bg-white shadow-sm'
          }`}
        >
          {guest ? m.text : <ReplyText text={m.text} />}
        </p>
        {!!m.actions?.length && (
          <div className="flex flex-wrap gap-2">
            {m.actions.map((a) => (
              <ActionButton key={a.url} a={a} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Dates and guests, picked rather than typed, so they're never misread. */
function DatesForm({
  onSend,
  onCancel,
}: {
  onSend: (shown: string, sent: string) => void;
  onCancel: () => void;
}) {
  const today = todayIso();
  const [ci, setCi] = useState(addDays(today, 1));
  const [co, setCo] = useState(addDays(today, 3));
  const [adults, setAdults] = useState(2);
  const [kids, setKids] = useState(0);
  // 16px on phones: iPhone Safari zooms the page into any smaller input.
  // min-w-0 + appearance-none: iPhone date inputs otherwise refuse to shrink.
  const field =
    'border-stone/30 block w-full min-w-0 appearance-none rounded-lg border bg-white px-2 py-1.5 text-base md:text-sm';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (co <= ci) return;
    const who = `${adults} adult${adults === 1 ? '' : 's'}${kids ? ` and ${kids} child${kids === 1 ? '' : 'ren'}` : ''}`;
    const shown = `What's free from ${fmt(ci)} to ${fmt(co)} for ${who}?`;
    // The exact dates go to the assistant too, so the year is never guessed.
    onSend(shown, `${shown} (check-in ${ci}, check-out ${co})`);
  };
  return (
    <form
      onSubmit={submit}
      className="border-stone/15 space-y-2 rounded-xl border bg-white p-3 text-xs"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <label className="block min-w-0 space-y-1">
          <span className="text-stone">Check-in</span>
          <input
            type="date"
            className={field}
            value={ci}
            min={today}
            onChange={(e) => {
              setCi(e.target.value);
              if (co <= e.target.value) setCo(addDays(e.target.value, 1));
            }}
            required
          />
        </label>
        <label className="block min-w-0 space-y-1">
          <span className="text-stone">Check-out</span>
          <input
            type="date"
            className={field}
            value={co}
            min={addDays(ci, 1)}
            onChange={(e) => setCo(e.target.value)}
            required
          />
        </label>
        <label className="block min-w-0 space-y-1">
          <span className="text-stone">Adults</span>
          <input
            type="number"
            className={field}
            min={1}
            max={30}
            value={adults}
            onChange={(e) => setAdults(Number(e.target.value) || 1)}
          />
        </label>
        <label className="block min-w-0 space-y-1">
          <span className="text-stone">Children</span>
          <input
            type="number"
            className={field}
            min={0}
            max={30}
            value={kids}
            onChange={(e) => setKids(Number(e.target.value) || 0)}
          />
        </label>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onCancel} className="text-stone px-3 py-1.5 font-semibold">
          Cancel
        </button>
        <button
          type="submit"
          className="bg-forest rounded-full px-4 py-1.5 font-semibold text-white"
        >
          Check
        </button>
      </div>
    </form>
  );
}

/** What the greeting bubble asked for: the dates form, or a first question. */
export type ChatStart = { dates: true } | { message: string } | null;

export default function ChatPanel({
  onClose,
  start = null,
}: {
  onClose: () => void;
  start?: ChatStart;
}) {
  const [chat, setChat] = useState(loadChat);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [dates, setDates] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => saveChat(chat), [chat]);
  // Opened from the greeting bubble: start where the guest tapped, once.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !start) return;
    started.current = true;
    if ('dates' in start) setDates(true);
    else void send(start.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [chat.messages.length, busy, dates]);
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  /** `sent` is what the assistant gets when it differs from what the guest sees. */
  async function send(message: string, sent?: string) {
    const m = message.trim();
    if (!m || busy) return;
    setDates(false);
    setText('');
    setBusy(true);
    setChat((c) => ({ ...c, messages: [...c.messages, { from: 'guest', text: m }] }));
    track('chat_message', { first: chat.messages.length === 0 ? 1 : 0 });
    const { sessionId, reply } = await sendChat(chat.sessionId, sent ?? m);
    if (reply.actions?.some((a) => a.type === 'book')) track('chat_book_buttons');
    setChat((c) => ({ sessionId, messages: [...c.messages, reply] }));
    setBusy(false);
    inputRef.current?.focus();
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send(text);
    }
  };

  const fresh = chat.messages.length === 0;

  return (
    <section
      role="dialog"
      aria-label={`Chat with Shimul, the ${currentSite.name} assistant`}
      className="bg-sand fixed inset-0 z-50 flex flex-col overflow-hidden shadow-2xl md:inset-auto md:right-6 md:bottom-6 md:h-[min(620px,calc(100vh-48px))] md:w-[380px] md:rounded-2xl"
    >
      <header className="bg-forest flex items-center gap-3 px-4 py-3 text-white md:rounded-t-2xl">
        <ShimulAvatar size={40} className="ring-2 ring-white/80" />
        <div className="flex-1 leading-tight">
          <p className="text-sm font-semibold">Shimul</p>
          <p className="text-[11px] opacity-80">AI assistant · replies day and night</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="rounded-full p-1.5 hover:bg-white/15"
        >
          <X size={20} />
        </button>
      </header>

      <div
        ref={listRef}
        className="flex-1 space-y-3 overflow-x-hidden overflow-y-auto overscroll-contain px-3 py-4"
        aria-live="polite"
      >
        <div className="flex flex-col items-center gap-1 pt-1 pb-2">
          <ShimulAvatar size={80} eyes="smile" className="ring-forest/15 ring-4" />
          <p className="text-forest font-serif text-3xl font-semibold">
            Namaste!{' '}
            <span lang="bn" className="font-sans text-lg font-medium">
              নমস্কার
            </span>
          </p>
        </div>
        <Bubble m={GREETING} />
        {chat.messages.map((m, i) => (
          <Bubble key={i} m={m} />
        ))}
        {busy && (
          <div className="flex items-end gap-2" role="status" aria-label="Shimul is typing">
            <ShimulAvatar size={28} className="mb-0.5" />
            <div className="flex gap-1 rounded-2xl rounded-bl-md bg-white px-3.5 py-3 shadow-sm">
              {[0, 150, 300].map((d) => (
                <span
                  key={d}
                  className="bg-forest/60 h-1.5 w-1.5 animate-bounce rounded-full"
                  style={{ animationDelay: `${d}ms` }}
                />
              ))}
            </div>
          </div>
        )}
        {fresh && !dates && (
          <div className="flex flex-wrap gap-2 pt-1">
            {QUICK.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => (q.dates ? setDates(true) : void send(q.message!))}
                className="border-forest/30 text-forest hover:bg-forest inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1.5 text-xs font-semibold transition-colors hover:text-white"
              >
                {q.dates && <CalendarDays size={14} aria-hidden="true" />}
                {q.label}
              </button>
            ))}
          </div>
        )}
        {dates && (
          <DatesForm
            onSend={(shown, sent) => void send(shown, sent)}
            onCancel={() => setDates(false)}
          />
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
        className="border-stone/15 border-t bg-white px-3 pt-2 pb-[max(8px,env(safe-area-inset-bottom))] md:rounded-b-2xl"
      >
        <div className="flex items-end gap-2">
          {!fresh && !dates && (
            <button
              type="button"
              onClick={() => setDates(true)}
              aria-label="Pick dates"
              className="text-forest hover:bg-forest/10 mb-1 rounded-full p-2"
            >
              <CalendarDays size={20} />
            </button>
          )}
          <textarea
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 1000))}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Ask about rooms, dates, food…"
            aria-label="Your message"
            className="max-h-28 min-w-0 flex-1 resize-none rounded-xl bg-transparent px-2 py-2.5 text-base outline-none md:text-sm"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            aria-label="Send"
            className="bg-forest mb-1 rounded-full p-2 text-white disabled:opacity-40"
          >
            <Send size={18} />
          </button>
        </div>
        <p className="text-stone pb-1 text-[10px]">
          Shimul is an AI assistant and can make mistakes; the team confirms every booking. Chats
          are saved to improve answers. Please don&rsquo;t share payment details here.
        </p>
      </form>
    </section>
  );
}
