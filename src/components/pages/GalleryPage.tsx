import { Flame, ImageIcon, Leaf, MapPin, Palette, UtensilsCrossed } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Hero } from '../ui/Hero';
import { Section } from '../ui/Section';
import { Gallery } from '../ui/Gallery';
import { Button } from '../ui/Button';
import { Seo } from '../ui/Seo';
import { YouTubeVideo } from '../ui/YouTubeVideo';
import { currentSite } from '../../content/site';
import { galleryFor, type GalleryUpcoming } from '../../content/gallery';
import { resolveImage } from '../../content/manifest';

const HERO_IMAGE = resolveImage(
  currentSite.key === 'resort'
    ? {
        base: 'resort/resort-campus-thatched-row',
        alt: 'Thatched-roof cottages with painted walls and a hedged garden at Chamtaburu Eco Resort, Ajodhya Hills',
      }
    : {
        base: 'village/village-campus-garden-path',
        alt: 'Cottages and palm trees beside a lamp-lined garden path at Chamtaburu Eco Village, Ajodhya Hills',
      },
);

const UPCOMING_ICON: Record<GalleryUpcoming['id'], typeof Flame> = {
  food: UtensilsCrossed,
  bonfire: Flame,
  'nature-trail': Leaf,
  'tribal-art': Palette,
  sights: MapPin,
};

const LINK =
  'text-forest mt-4 inline-block text-[11px] font-bold tracking-widest uppercase underline-offset-4 hover:underline';

// Sections sit under the sticky header (h-20) and the sticky jump bar.
const ANCHOR = 'scroll-mt-36';

// /gallery: videos, then the photos in sections (the campus, then each kind of
// room), with a bar to jump between them. Content: src/content/gallery.ts.
export function GalleryPage() {
  const { videos, sections, upcoming } = galleryFor(currentSite.key);
  const count = (s: (typeof sections)[number]) => s.groups.reduce((n, g) => n + g.images.length, 0);
  const jumps = [
    ...(videos.length ? [{ id: 'videos', label: videos.length > 1 ? 'Videos' : 'Video' }] : []),
    ...sections.map((s) => ({ id: s.id, label: `${s.title} (${count(s)})` })),
    ...(upcoming.length ? [{ id: 'coming-soon', label: 'Coming soon' }] : []),
  ];

  return (
    <div className="pb-24">
      <Seo
        title="Gallery"
        description={
          currentSite.key === 'resort'
            ? `Photos of the campus and every room type at ${currentSite.name} in the Ajodhya Hills, Purulia.`
            : `Video and photos of the campus, the seven cottages and the first-floor rooms at ${currentSite.name} in the Ajodhya Hills, Purulia.`
        }
        path="/gallery"
      />
      <Hero image={HERO_IMAGE} heading="Gallery" subheading={currentSite.name} size="compact" />

      <nav
        aria-label="Gallery sections"
        className="border-stone/10 bg-sand/95 sticky top-20 z-40 border-b backdrop-blur"
      >
        <Section>
          <ul className="-mx-4 flex gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
            {jumps.map((j) => (
              <li key={j.id} className="shrink-0">
                <a
                  href={`#${j.id}`}
                  className="border-forest/20 text-forest hover:bg-forest block rounded-full border bg-white px-4 py-2 text-[11px] font-bold tracking-widest whitespace-nowrap uppercase transition-colors hover:text-white"
                >
                  {j.label}
                </a>
              </li>
            ))}
          </ul>
        </Section>
      </nav>

      {videos.length > 0 && (
        <Section className="mt-12">
          <div id="videos" className={ANCHOR}>
            <h2 className="mb-6 font-serif text-3xl font-medium">
              {videos.length > 1 ? 'Videos' : 'Video'}
            </h2>
            <div className={videos.length > 1 ? 'grid gap-8 md:grid-cols-2' : 'max-w-4xl'}>
              {videos.map((v) => (
                <YouTubeVideo key={v.id} video={v} />
              ))}
            </div>
          </div>
        </Section>
      )}

      {sections.map((s) => (
        <Section key={s.id} className="mt-16">
          <div id={s.id} className={ANCHOR}>
            <div className="mb-8 max-w-2xl space-y-2">
              <h2 className="font-serif text-3xl font-medium">{s.title}</h2>
              <p className="text-stone text-sm leading-relaxed">{s.blurb}</p>
            </div>

            <div className="space-y-12">
              {s.groups.map((g, i) => (
                <div key={g.title ?? i}>
                  {g.title && (
                    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-lg font-bold">{g.title}</h3>
                        {g.note && <p className="text-stone text-xs leading-relaxed">{g.note}</p>}
                      </div>
                      {g.link && (
                        <Button
                          to={g.link.to}
                          variant="secondary"
                          className="shrink-0 px-5 py-2 text-[10px]"
                        >
                          {g.link.label}
                        </Button>
                      )}
                    </div>
                  )}
                  <Gallery images={g.images} />
                </div>
              ))}
            </div>

            {s.links.length > 0 && (
              <div className="mt-8 flex flex-wrap gap-3">
                {s.links.map((l, i) => (
                  <Button
                    key={l.to}
                    to={l.to}
                    variant={i === s.links.length - 1 ? 'primary' : 'secondary'}
                  >
                    {l.label}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </Section>
      ))}

      {upcoming.length > 0 && (
        <Section className="mt-16">
          <div id="coming-soon" className={ANCHOR}>
            <div className="mb-8 max-w-2xl space-y-2">
              <h2 className="font-serif text-3xl font-medium">More photos coming soon</h2>
              <p className="text-stone text-sm leading-relaxed">
                We&rsquo;re photographing these now. Meanwhile, here&rsquo;s where to read about
                them.
              </p>
            </div>
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {upcoming.map((u) => {
                const Icon = UPCOMING_ICON[u.id];
                return (
                  <li
                    key={u.id}
                    id={u.id}
                    className={`border-stone/25 rounded-xl border-2 border-dashed bg-white/50 p-6 ${ANCHOR}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <Icon className="text-forest shrink-0" size={28} aria-hidden="true" />
                      <span className="text-stone inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-widest uppercase">
                        <ImageIcon size={12} aria-hidden="true" /> Photos coming soon
                      </span>
                    </div>
                    <h3 className="mt-4 text-lg font-bold">{u.title}</h3>
                    <p className="text-stone mt-1 text-sm leading-relaxed">{u.blurb}</p>
                    {u.link.href ? (
                      <a href={u.link.href} className={LINK}>
                        {u.link.label} →
                      </a>
                    ) : (
                      <Link to={u.link.to!} className={LINK}>
                        {u.link.label} →
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </Section>
      )}

      <Section className="mt-20">
        <div className="border-forest/20 bg-forest/5 rounded-2xl border p-10 text-center">
          <h2 className="mb-2 font-serif text-2xl font-medium">Like what you see?</h2>
          <p className="text-stone mx-auto mb-6 max-w-xl text-sm leading-relaxed">
            Pick your dates and room, and we&rsquo;ll confirm on WhatsApp.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button to="/book" variant="primary">
              Request to book
            </Button>
            <Button to="/contact" variant="secondary">
              Ask a question
            </Button>
          </div>
        </div>
      </Section>
    </div>
  );
}
