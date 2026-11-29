/**
 * The /gallery page's content for each site: featured videos, then the photos
 * in sections a guest can tell apart (the campus, the cottages, the
 * first-floor rooms), each photo captioned with the room it shows.
 *
 * The room sections are built from the rooms' own `images` in village.ts and
 * resort.ts, so a photo added to a room shows up here too. Village and Resort
 * photos never mix: each site only gets its own.
 */
import { cottages, rooms } from './village';
import { accommodation } from './resort';
import type { ImageRef } from './types';

/** A YouTube video. `id` is the part after `watch?v=` (or after youtu.be/). */
export interface GalleryVideo {
  id: string;
  title: string;
}

export interface GalleryGroup {
  /** A room's name, or none for photos shared by the section's rooms. */
  title?: string;
  note?: string;
  images: ImageRef[];
  /** E.g. this room's "Request to book". */
  link?: { label: string; to: string };
}

export interface GallerySection {
  id: string; // the #anchor
  title: string;
  blurb: string;
  groups: GalleryGroup[];
  links: { label: string; to: string }[];
}

/**
 * A topic whose photos aren't in yet: shown as a "photos coming soon" card
 * that links to the page about it. When its photos arrive, make it a
 * section instead.
 */
export interface GalleryUpcoming {
  id: 'food' | 'bonfire' | 'nature-trail' | 'tribal-art' | 'sights';
  title: string;
  blurb: string;
  /** `href` for /menu, a static page outside the app; `to` for app pages. */
  link: { label: string; to?: string; href?: string };
}

export interface SiteGallery {
  videos: GalleryVideo[];
  sections: GallerySection[];
  upcoming: GalleryUpcoming[];
}

const FOOD = (unit: string): GalleryUpcoming => ({
  id: 'food',
  title: 'Food & dining',
  blurb: `Home-style meals in the dining hall or your ${unit}: breakfasts, thalis, Bengali posto specials and more.`,
  link: { label: 'See the menu', href: '/menu' },
});

const SIGHTS: GalleryUpcoming = {
  id: 'sights',
  title: 'Nearby sights',
  blurb: 'Ajodhya Pahar, Marble Lake, Turga Falls, Garh Panchakot and more, a short drive away.',
  link: { label: 'See the 3-day plan', to: '/sightseeing' },
};

interface Unit {
  slug: string;
  name: string;
  images: ImageRef[];
}

/** "A", "A and B", "A, B and C". */
function list(names: string[]): string {
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * Every photo of `units` once, captioned with the room(s) it shows: one
 * room's own photos under its name, and those that several rooms share
 * (the same interior photo, say) under all their names, or `everyLabel`
 * when all of them share it.
 */
function captioned(units: Unit[], everyLabel: string) {
  const owners = new Map<string, { ref: ImageRef; names: string[] }>();
  for (const unit of units) {
    for (const ref of unit.images) {
      const entry = owners.get(ref.base) ?? { ref, names: [] };
      entry.names.push(unit.name);
      owners.set(ref.base, entry);
    }
  }
  const caption = ({ ref, names }: { ref: ImageRef; names: string[] }): ImageRef => ({
    ...ref,
    caption:
      ref.caption ?? (names.length === units.length && units.length > 1 ? everyLabel : list(names)),
  });
  const shared = [...owners.values()].filter((e) => e.names.length > 1).map(caption);
  const own = (unit: Unit) =>
    unit.images
      .filter((ref) => owners.get(ref.base)!.names.length === 1)
      .map((ref) => caption(owners.get(ref.base)!));
  return { shared, own };
}

/* ---------------------------------- Village --------------------------------- */

// The campus photos (2026-11).
const VILLAGE_CAMPUS: ImageRef[] = [
  {
    base: 'village/village-campus-aerial',
    alt: 'Aerial view of red-roofed cottages, lawns and lamp-lined paths at Chamtaburu Eco Village, Ajodhya Hills, Purulia',
  },
  {
    base: 'village/village-campus-overview',
    alt: 'Red-roofed cottages and gardens with forested hills beyond, seen from above at Chamtaburu Eco Village, Purulia',
  },
  {
    base: 'village/village-campus-main-building',
    alt: 'Main building, lawns and red-roofed cottages under a blue sky at Chamtaburu Eco Village, Ajodhya Hills',
  },
  {
    base: 'village/village-campus-cottage-swing',
    alt: 'White cottage with red tile roof, garden swing and lawn at Chamtaburu Eco Village, Ajodhya Hills',
  },
  {
    base: 'village/village-campus-pathway',
    alt: 'Paved pathway between cottage verandas lined with young palms at Chamtaburu Eco Village, Ajodhya Hills',
  },
  {
    base: 'village/village-campus-garden-path',
    alt: 'Cottages and palm trees beside a lamp-lined garden path at Chamtaburu Eco Village, Ajodhya Hills',
  },
  {
    base: 'village/village-campus-hill',
    alt: 'Forested hill rising behind the campus wall and palms at Chamtaburu Eco Village, Ajodhya Hills',
  },
  {
    base: 'village/village-campus-hill-palm',
    alt: 'Young palm and garden gazebo with a forested hill behind at Chamtaburu Eco Village, Ajodhya Hills',
  },
  {
    base: 'village/village-campus-night',
    alt: 'Cottages, lawn and main building lit up at night at Chamtaburu Eco Village, Ajodhya Hills',
  },
];

function villageGallery(): SiteGallery {
  // Each cottage's own outside views first, in cottage order, then the
  // interiors they share.
  const c = captioned(cottages, 'Every cottage');
  const acCount = cottages.filter((x) => x.amenities.includes('ac')).length;
  const r = captioned(rooms, 'The reception building, with both rooms upstairs');

  return {
    videos: [{ id: 'EGEJ58wsOhY', title: 'The Eco Village cottages, inside and out' }],
    sections: [
      {
        id: 'campus',
        title: 'The campus',
        blurb: 'Lawns, palms and lamp-lit paths below the forested Ajodhya Hills.',
        groups: [
          {
            images: VILLAGE_CAMPUS.map((ref) => ({ ...ref, caption: ref.caption ?? 'The campus' })),
          },
        ],
        links: [],
      },
      {
        id: 'cottages',
        title: 'Cottages',
        blurb: `${cottages.length} named cottages, each with its own porch, lawn and swing, and a hill view. ${acCount} have AC.`,
        groups: [{ images: [...cottages.flatMap((x) => c.own(x)), ...c.shared] }],
        links: [
          { label: 'See the cottages', to: '/cottages' },
          { label: 'Request to book', to: '/book' },
        ],
      },
      {
        id: 'rooms',
        title: 'First-floor rooms',
        blurb: 'Rooms upstairs in the reception building, each with an attached bathroom.',
        groups: [
          ...(r.shared.length ? [{ title: 'The building', images: r.shared }] : []),
          ...rooms.map((room) => ({
            title: room.name,
            note: room.description,
            images: r.own(room),
            link: { label: 'Request to book', to: `/book?room=${room.slug}` },
          })),
        ],
        links: [],
      },
    ],
    upcoming: [
      FOOD('cottage'),
      {
        id: 'bonfire',
        title: 'Evening bonfire',
        blurb: 'A fire pit with log seating and lanterns, for stories under the stars.',
        link: { label: 'See experiences', to: '/experiences' },
      },
      {
        id: 'nature-trail',
        title: 'Nature trail',
        blurb: 'A garden walk with signs naming the Sal, Palash and Mahua trees.',
        link: { label: 'See experiences', to: '/experiences' },
      },
      {
        id: 'tribal-art',
        title: 'Tribal art zone',
        blurb: 'Purulia folk art, Chhau-inspired motifs, bamboo craft and terracotta.',
        link: { label: 'See experiences', to: '/experiences' },
      },
      SIGHTS,
    ],
  };
}

/* ---------------------------------- Resort ---------------------------------- */

// Also the photo strip on the Resort's home page.
export const resortCampus: ImageRef[] = [
  {
    base: 'resort/resort-campus-huts',
    alt: 'Thatched bamboo huts with painted steps among flowering shrubs, a hill behind, at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-campus-lawn',
    alt: 'Lawn with a garden table and umbrella in front of the cottages at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-campus-cottage-row',
    alt: 'Row of cottages with painted verandas behind trimmed hedges at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-campus-verandas',
    alt: 'Cottages with mural-painted walls and verandas along a hedged garden at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-campus-thatched-row',
    alt: 'Thatched-roof cottages with painted walls and a hedged garden at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-cottages-mural',
    alt: 'Row of mural-painted cottages in morning mist at Chamtaburu Eco Resort, Ajodhya Hills, Purulia',
  },
  {
    base: 'resort/resort-evening-garden',
    alt: 'Evening garden with thatched hut and swing set at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-pathway-rain',
    alt: 'Rain falling on the pathway between cottages at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-night-gate',
    alt: 'Night view of the garden, hedges and decorative gate at Chamtaburu Eco Resort, Ajodhya Hills',
  },
];

// The gallery's campus section adds these to the home page's strip.
const RESORT_CAMPUS_MORE: ImageRef[] = [
  {
    base: 'resort/resort-campus-umbrellas',
    alt: 'Garden tables under colourful umbrellas, thatched huts and cottages below a rocky hill at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-campus-mural-cottage',
    alt: 'Cottage with a large wall mural and red steps below a rocky hill at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-thatched-huts',
    alt: 'Two thatched bamboo huts framed by hedge and hills at Chamtaburu Eco Resort, Ajodhya Hills',
  },
  {
    base: 'resort/resort-hero-mist',
    alt: 'Monsoon mist over the forested hills behind the cottages at Chamtaburu Eco Resort, Ajodhya Hills, Purulia',
  },
];

function resortGallery(): SiteGallery {
  const r = captioned(accommodation, 'Every room');
  return {
    videos: [],
    sections: [
      {
        id: 'campus',
        title: 'The campus',
        blurb: 'Thatched huts, painted cottages and hedged gardens below the Ajodhya Hills.',
        groups: [
          {
            images: [
              ...RESORT_CAMPUS_MORE.slice(0, 2),
              ...resortCampus,
              ...RESORT_CAMPUS_MORE.slice(2),
            ].map((ref) => ({ ...ref, caption: ref.caption ?? 'The campus' })),
          },
        ],
        links: [],
      },
      {
        id: 'rooms',
        title: 'Rooms',
        blurb: 'From bamboo cottages for two to rooms for six, each with an attached bathroom.',
        groups: [
          ...(r.shared.length ? [{ images: r.shared }] : []),
          ...accommodation.map((room) => ({
            title: room.name,
            note: room.tagline,
            images: r.own(room),
            link: { label: 'Request to book', to: `/book?room=${room.slug}` },
          })),
        ],
        links: [{ label: 'See rooms and prices', to: '/accommodation' }],
      },
    ],
    upcoming: [FOOD('room'), SIGHTS],
  };
}

export function galleryFor(site: 'village' | 'resort'): SiteGallery {
  return site === 'resort' ? resortGallery() : villageGallery();
}
