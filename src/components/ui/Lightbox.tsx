import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Image } from './Image';
import type { ResolvedImage } from '../../content/manifest';

interface LightboxProps {
  images: ResolvedImage[];
  index: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

// How far a finger must travel sideways to count as a swipe, in pixels.
const SWIPE = 50;

// Click-to-enlarge modal. Swipe or the arrow keys move between photos, Escape
// closes, focus is trapped inside while open, and the photo that opened it
// regains focus on close. Shows the photo's caption and "3 / 12". Respects
// prefers-reduced-motion.
export function Lightbox({ images, index, onClose, onIndexChange }: LightboxProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<Element | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const reduceMotion = useReducedMotion();
  const image = images[index]!;
  const many = images.length > 1;
  const prev = () => onIndexChange((index - 1 + images.length) % images.length);
  const next = () => onIndexChange((index + 1) % images.length);

  useEffect(() => {
    triggerRef.current = document.activeElement;
    dialogRef.current?.focus();
    // Keep the page behind from scrolling while the photo is open.
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      if (triggerRef.current instanceof HTMLElement) triggerRef.current.focus();
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'ArrowLeft') {
        onIndexChange((index - 1 + images.length) % images.length);
        return;
      }
      if (e.key === 'ArrowRight') {
        onIndexChange((index + 1) % images.length);
        return;
      }
      if (e.key === 'Tab') {
        const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
        if (!focusable || focusable.length === 0) return;
        const first = focusable[0]!;
        const last = focusable[focusable.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [index, images.length, onClose, onIndexChange]);

  const transition = reduceMotion ? { duration: 0 } : undefined;

  return (
    <motion.div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={image.caption ?? image.alt}
      tabIndex={-1}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={transition}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-black/90 p-4"
      onClick={onClose}
      onTouchStart={(e) => {
        const t = e.touches[0];
        touch.current = t ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = touch.current;
        const t = e.changedTouches[0];
        touch.current = null;
        if (!many || !start || !t) return;
        const dx = t.clientX - start.x;
        if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(t.clientY - start.y)) {
          if (dx < 0) next();
          else prev();
        }
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-4 right-4 p-2 text-white/80 hover:text-white sm:top-6 sm:right-6"
      >
        <X size={28} />
      </button>

      {many && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              prev();
            }}
            aria-label="Previous photo"
            className="absolute left-2 z-10 rounded-full bg-black/40 p-2 text-white/80 hover:text-white sm:left-4"
          >
            <ChevronLeft size={32} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              next();
            }}
            aria-label="Next photo"
            className="absolute right-2 z-10 rounded-full bg-black/40 p-2 text-white/80 hover:text-white sm:right-4"
          >
            <ChevronRight size={32} />
          </button>
        </>
      )}

      <figure
        className="flex max-h-full max-w-5xl flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <Image
          key={image.fallbackSrc}
          src={image.fallbackSrc}
          avifSrcSet={image.avifSrcSet}
          webpSrcSet={image.webpSrcSet}
          sizes="(min-width: 1024px) 960px, 100vw"
          alt={image.alt}
          width={image.width}
          height={image.height}
          loading="eager"
          className="max-h-[78vh] w-auto rounded-lg object-contain"
        />
        <figcaption className="mt-4 flex items-baseline gap-4 text-sm text-white/90">
          {image.caption && <span className="font-medium">{image.caption}</span>}
          {many && (
            <span className="text-xs tracking-widest text-white/60" aria-live="polite">
              {index + 1} / {images.length}
            </span>
          )}
        </figcaption>
      </figure>
    </motion.div>
  );
}
