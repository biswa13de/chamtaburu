import { lazy, Suspense, useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { chatEnabled } from '../../lib/chat';

// The panel's code loads only when a guest opens it, so pages stay as fast as before.
const ChatPanel = lazy(() => import('./ChatPanel'));

/**
 * The "Chat with us" button, bottom right on every page (above the phone's
 * Call / WhatsApp bar), and the chat panel it opens. Hidden until the chat
 * function is live (src/lib/chat.ts).
 */
export function ChatLauncher() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);

  // Decided in the browser: the prerendered page never shows it.
  useEffect(() => setEnabled(chatEnabled()), []);
  if (!enabled) return null;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="bg-forest hover:bg-forest-deep fixed right-4 bottom-[68px] z-40 flex items-center gap-2 rounded-full px-4 py-3 text-sm font-semibold text-white shadow-lg transition-colors md:right-6 md:bottom-6"
          aria-label="Chat with us: availability, prices and questions"
        >
          <MessageCircle size={20} aria-hidden="true" />
          <span>Chat with us</span>
        </button>
      )}
      {open && (
        <Suspense fallback={null}>
          <ChatPanel onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
