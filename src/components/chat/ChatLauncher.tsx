import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle, X } from 'lucide-react';
import { chatEnabled, loadChat } from '../../lib/chat';
import { track } from '../../lib/analytics';
import type { ChatStart } from './ChatPanel';

// The panel's code loads only when a guest opens it, so pages stay as fast as before.
const ChatPanel = lazy(() => import('./ChatPanel'));

/** Once a guest has seen (or dismissed) the greeting, not again this visit. */
const PEEK_KEY = 'chat-peek-done';
const PEEK_AFTER_MS = 8000;
/** Pages where the guest is busy with something else: no greeting there. */
const NO_PEEK = /^\/book(\/|$)/;

const PEEK_CHOICES: { label: string; start: NonNullable<ChatStart> }[] = [
  { label: 'Check dates', start: { dates: true } },
  { label: 'Prices', start: { message: 'What are your room prices?' } },
  { label: 'Food & menu', start: { message: 'What food do you serve?' } },
];

const peekDone = () => {
  try {
    return sessionStorage.getItem(PEEK_KEY) === '1';
  } catch {
    return true;
  }
};
const markPeekDone = () => {
  try {
    sessionStorage.setItem(PEEK_KEY, '1');
  } catch {
    /* private mode */
  }
};

/**
 * The "Chat with us" button, bottom right on every page (above the phone's
 * Call / WhatsApp bar), and the chat panel it opens. After a few seconds (or
 * half a scroll) a small greeting bubble offers three quick starts, once per
 * visit: not a popup over the page, which on a phone would cover it.
 */
export function ChatLauncher() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<ChatStart>(null);
  const [peek, setPeek] = useState(false);
  const { pathname } = useLocation();

  // Decided in the browser: the prerendered page never shows it.
  useEffect(() => setEnabled(chatEnabled()), []);

  // The greeting: after a few seconds or half a scroll, unless the guest has
  // seen it, is chatting already, or is on a page where they're busy.
  useEffect(() => {
    if (!enabled || open || peek || peekDone() || NO_PEEK.test(pathname)) return;
    if (loadChat().messages.length) return;
    let done = false;
    const show = () => {
      if (done) return;
      done = true;
      setPeek(true);
      markPeekDone();
      track('chat_peek_shown');
    };
    const timer = window.setTimeout(show, PEEK_AFTER_MS);
    const onScroll = () => {
      const seen = window.scrollY + window.innerHeight;
      if (seen >= document.documentElement.scrollHeight * 0.5) show();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [enabled, open, peek, pathname]);

  // Leaving for a busy page hides the greeting.
  useEffect(() => {
    if (NO_PEEK.test(pathname)) setPeek(false);
  }, [pathname]);

  if (!enabled) return null;

  const openChat = (how: ChatStart, from: string) => {
    setStart(how);
    setPeek(false);
    setOpen(true);
    markPeekDone();
    track('chat_open', { from });
  };

  return (
    <>
      {peek && !open && (
        <div
          role="region"
          aria-label="Chat greeting"
          className="border-forest/15 fixed right-4 bottom-[124px] z-40 w-[min(300px,calc(100vw-32px))] rounded-2xl border bg-white p-4 shadow-xl md:right-6 md:bottom-[84px]"
        >
          <button
            type="button"
            onClick={() => {
              setPeek(false);
              track('chat_peek_closed');
            }}
            className="text-stone hover:text-ink absolute top-2 right-2 rounded-full p-1.5"
            aria-label="Close the greeting"
          >
            <X size={16} aria-hidden="true" />
          </button>
          <p className="text-ink pr-6 text-sm leading-relaxed">
            👋 Hi! Ask me about free dates, prices or food: I reply instantly, day and night.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {PEEK_CHOICES.map((c) => (
              <button
                key={c.label}
                type="button"
                onClick={() => openChat(c.start, c.label)}
                className="bg-forest/10 text-forest hover:bg-forest rounded-full px-3 py-1.5 text-xs font-semibold transition-colors hover:text-white"
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      )}
      {!open && (
        <button
          type="button"
          onClick={() => openChat(null, peek ? 'button with greeting' : 'button')}
          className="bg-forest hover:bg-forest-deep fixed right-4 bottom-[68px] z-40 flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-white shadow-lg transition-colors md:right-6 md:bottom-6"
          aria-label="Chat with us: availability, prices and questions"
        >
          <MessageCircle size={20} aria-hidden="true" />
          <span>Chat with us</span>
        </button>
      )}
      {open && (
        <Suspense fallback={null}>
          <ChatPanel
            start={start}
            onClose={() => {
              setOpen(false);
              setStart(null);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
