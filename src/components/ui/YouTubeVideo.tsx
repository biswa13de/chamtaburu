import { useState } from 'react';
import { Play } from 'lucide-react';
import type { GalleryVideo } from '../../content/gallery';

/**
 * A YouTube video that costs nothing until it's played: YouTube's own
 * thumbnail with a play button, swapped for the player when tapped. The
 * player comes from youtube-nocookie.com, so YouTube sets no cookies until
 * the guest plays it. Both hosts are allowed in firebase.json's CSP
 * (img-src i.ytimg.com, frame-src www.youtube-nocookie.com).
 */
export function YouTubeVideo({ video }: { video: GalleryVideo }) {
  const [playing, setPlaying] = useState(false);
  const id = encodeURIComponent(video.id);

  return (
    <figure className="space-y-3">
      <div className="relative aspect-video overflow-hidden rounded-xl bg-black shadow-sm">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`}
            title={video.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            className="absolute inset-0 h-full w-full"
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="group absolute inset-0 h-full w-full"
            aria-label={`Play video: ${video.title}`}
          >
            <img
              src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
              alt=""
              width={480}
              height={360}
              loading="lazy"
              className="h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
            />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="bg-palash flex h-16 w-16 items-center justify-center rounded-full text-white shadow-lg transition-transform group-hover:scale-110">
                <Play className="ml-1 h-7 w-7" fill="currentColor" aria-hidden="true" />
              </span>
            </span>
          </button>
        )}
      </div>
      <figcaption className="text-stone text-sm">{video.title}</figcaption>
    </figure>
  );
}
