import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { Image } from './Image';
import { Lightbox } from './Lightbox';
import { resolveImage } from '../../content/manifest';
import type { ImageRef } from '../../content/types';

interface GalleryProps {
  images: ImageRef[];
  className?: string;
}

// A grid of square photos; tapping one opens it large in the Lightbox. The
// squares load the small AVIF/WebP sizes, not the full JPEG.
export function Gallery({ images, className = '' }: GalleryProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const resolved = images.map(resolveImage);

  return (
    <>
      <div className={`grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 ${className}`}>
        {resolved.map((img, i) => (
          <button
            key={images[i]!.base}
            type="button"
            onClick={() => setOpenIndex(i)}
            className="group relative aspect-square overflow-hidden rounded-lg"
            aria-label={`Open photo: ${img.caption ? `${img.caption}. ` : ''}${img.alt}`}
          >
            <Image
              src={img.fallbackSrc}
              avifSrcSet={img.avifSrcSet}
              webpSrcSet={img.webpSrcSet}
              sizes="(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
              lqip={img.lqip}
              alt={img.alt}
              width={img.width}
              height={img.height}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          </button>
        ))}
      </div>
      <AnimatePresence>
        {openIndex !== null && (
          <Lightbox
            key="lightbox"
            images={resolved}
            index={openIndex}
            onClose={() => setOpenIndex(null)}
            onIndexChange={setOpenIndex}
          />
        )}
      </AnimatePresence>
    </>
  );
}
