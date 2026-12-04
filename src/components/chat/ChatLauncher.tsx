import { lazy, Suspense, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { chatEnabled, loadChat } from '../../lib/chat';
import { track } from '../../lib/analytics';
import type { ChatStart } from './ChatPanel';
import { ShimulAvatar } from './ShimulAvatar';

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
  { label: '2-day tour plan', start: { message: 'Can you suggest a 2-day sightseeing plan?' } },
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
 * The "Chat with Shimul" button, bottom right on every page (above the
 * phone's Call / WhatsApp bar), and the chat panel it opens. After a few
 * seconds (or half a scroll) a small greeting bubble from Shimul, the AI
 * assistant, offers four quick starts, once per visit: not a popup over the
 * page, which on a phone would cover it.
 *
 * A link with `?chat` (the WhatsApp auto-reply's chamtaburu.in/?chat) opens
 * the chat straight away; `?chat=dates` opens it at the dates form.
 */
export function ChatLauncher() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState<ChatStart>(null);
  const [peek, setPeek] = useState(false);
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();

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

  const openChat = (how: ChatStart, from: string) => {
    setStart(how);
    setPeek(false);
    setOpen(true);
    markPeekDone();
    track('chat_open', { from });
  };

  // Arrived from a chat link: open it, then take ?chat out of the address so
  // a reload or a shared link doesn't open it again. (`?chat=0` is the old
  // test switch for hiding the chat, so it never opens it.)
  useEffect(() => {
    if (!enabled) return;
    const params = new URLSearchParams(search);
    const want = params.get('chat');
    if (want === null || want === '0') return;
    params.delete('chat');
    const rest = params.toString();
    navigate({ pathname, search: rest ? `?${rest}` : '', hash }, { replace: true });
    openChat(want === 'dates' ? { dates: true } : null, 'link');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, search]);

  // Leaving for a busy page hides the greeting.
  useEffect(() => {
    if (NO_PEEK.test(pathname)) setPeek(false);
  }, [pathname]);

  if (!enabled) return null;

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
          <div className="flex items-center gap-3 pr-7">
            <ShimulAvatar size={48} className="ring-forest/20 ring-1" />
            <div className="leading-tight">
              <p className="text-forest font-serif text-2xl font-semibold">Namaste!</p>
              <p className="text-stone text-xs">Shimul · AI booking assistant</p>
            </div>
          </div>
          <p className="text-ink mt-3 text-sm leading-relaxed">
            Ask me about free dates, prices, food or a tour plan. I reply in seconds, day and night.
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
          className="bg-forest hover:bg-forest-deep fixed right-4 bottom-[68px] z-40 flex items-center gap-2 rounded-full py-1.5 pr-4 pl-1.5 text-sm font-semibold text-white shadow-lg transition-colors md:right-6 md:bottom-6"
          aria-label="Chat with Shimul, our AI assistant: availability, prices and questions"
        >
          <ShimulAvatar size={36} />
          <span>Chat with Shimul</span>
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
