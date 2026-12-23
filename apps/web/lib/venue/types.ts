// Owns: every type of the venue file (D064): settings, points, places (shops), ads, offers, categories, closures, room tags, and the public shape that GET /api/venue returns.
// Client safe, types only. Validation lives in one file per section beside this one; reading and writing the file is ../venue-store.ts.
// Shape and rules: docs/DATA_CONTRACTS.md "Venue file".
import type { Language, Localized, Point, RoomCategory, MediaItem, VideoSource, SignLanguageVideo } from '@wayfinding/map-engine';

export type VenueFloorId = 'GF' | '01' | '02';
export type FacilityType = 'atm' | 'exit' | 'security' | 'info' | 'toilet-men' | 'toilet-women' | 'prayer';

export type VenueSettings = {
  /** Seconds without input before a screen resets (and shows ads). Whole number, 10 to 120. */
  idleSeconds: number;
  /** Language a screen returns to after an idle reset. */
  defaultLanguage: Language;
  adsEnabled: boolean;
  adsOnPhones: boolean;
  /** `https://` origin with no path. While null, QR features stay hidden. */
  publicBaseUrl: string | null;
  /** IANA zone. Days (offers, closures) and peak hours are read in it. */
  timeZone: string;
  /** Name of the offers tab: a mall says "Offers", NAID can say "Events". */
  offersLabel: Localized;
};

export type VenuePoint = {
  /** Short, permanent, never reused: it is printed inside QR codes. */
  id: string;
  floorId: VenueFloorId;
  point: Point;
  /** Joining spot on a corridor edge, worked out on publish. null = not linked yet: allowed in a draft, never in a published active point. */
  link: { edgeId: string; at: Point } | null;
  name: Localized;
  facility?: FacilityType;
  /** May be printed as a "you are here" code. */
  qr: boolean;
  /** The big screen that stands here (`/?screen=<screenId>`). */
  screenId?: string;
  active: boolean;
};

export type PlaceStatus = 'open' | 'coming-soon' | 'vacant';
/** A shop on an existing block. No record means the block shows its drawing data, as before. */
export type VenuePlace = {
  roomId: string;
  floorId: VenueFloorId;
  name: Localized;
  category: RoomCategory;
  /** `/api/media/<name>` or null. */
  logo: string | null;
  description: Localized;
  photo: string | null;
  /** Pictures and videos, the first is the cover (@wayfinding/map-engine media.ts). Absent: `photo` alone. When present, `photo` repeats its first picture. */
  media?: MediaItem[];
  /** The shop's own sign-language video (uploaded files only). A room's video describes the room, so it is never shown for a shop. */
  signLanguageVideo?: PlaceVideo;
  status: PlaceStatus;
};
export type PlaceVideo = Pick<SignLanguageVideo, 'url' | 'sources' | 'poster' | 'transcript'>;

/** Array order is play order. */
export type VenueAd = {
  id: string;
  /** Staff label in the CMS and the accessible name on screen. */
  name: string;
  kind: 'image' | 'video';
  url: string;
  /** Videos only: the same film in a newer codec; `url` stays the H.264 file. */
  sources?: VideoSource[];
  /** Still picture of a video. Phones only ever show a picture. */
  poster: string | null;
  /** Whole seconds, 3 to 120. */
  durationSeconds: number;
  active: boolean;
};

/** Array order is display order. Days are `YYYY-MM-DD` in `settings.timeZone`, both included. */
export type VenueOffer = {
  id: string;
  roomId: string;
  title: Localized;
  details: Localized;
  image: string | null;
  firstDay: string;
  lastDay: string;
};

/** A place as the lists know it: a room id, or `point:<point id>` (lib/places.ts). */
export type PlaceRef = string;
export type VenueCategoryGroup = { id: string; name: Localized; places: PlaceRef[] };
/** The visitor's own list of categories, two levels. Array order is visitor order. A place may be in several; one in a group belongs to the category too. */
export type VenueCategory = VenueCategoryGroup & { groups: VenueCategoryGroup[] };

/** Facts about a block that must survive adding or clearing a shop on it, so they are kept apart from `places`. */
export type RoomTag = {
  facility?: FacilityType; offers?: boolean;
  /** Logo of a block without a shop, drawn on its roof (D130). A shop on the block uses its own. */
  logo?: string;
  /** Only ever false: the block's logo stays off its roof. No entry = shown. */
  roofLogo?: false;
};

type ClosureBase = { id: string; reason: Localized; /** Expected last day, `YYYY-MM-DD`. Staff reminder only; a closure never ends by itself. */ expectedEnd: string; /** ISO time. */ createdAt: string };
export type VenueClosure =
  | (ClosureBase & { kind: 'lift' | 'escalator'; /** `transitionId` of its landings, the same on every floor. */ transitionId: string })
  | (ClosureBase & { kind: 'corridor'; floorId: VenueFloorId; /** Drawn area, 3 to 40 corners in floor units. */ area: Point[] });

/** The part that has a draft and a published version. One Publish button for all of it. */
export type VenueData = {
  settings: VenueSettings;
  points: VenuePoint[];
  /** Ids of deleted points that may be printed somewhere. Never used again. */
  retiredPointIds: string[];
  places: VenuePlace[];
  roomTags: Record<string, RoomTag>;
  ads: VenueAd[];
  offers: VenueOffer[];
  /** Absent: the lists follow Room.category (lib/place-categories.ts). Never stored empty, so a file without them stays as it was. */
  categories?: VenueCategory[];
};
export type VenueSection = keyof VenueData;

/** The whole file. Closures have no draft: Close and Reopen take effect at once, so Publish neither sends nor waits for them. */
export type VenueState = { schemaVersion: 1; draft: VenueData; published: VenueData; closures: VenueClosure[] };

/** What visitors get: only published, active records. Staff-only fields (retired ids, expected end of a closure) are left out. */
export type PublicClosure = VenueClosure extends infer C ? C extends VenueClosure ? Omit<C, 'expectedEnd' | 'createdAt'> : never : never;
export type PublicVenue = Omit<VenueData, 'retiredPointIds'> & { closures: PublicClosure[] };

/** Body of GET /api/venue. `revision` covers `venue`; the others tell a page that something outside the venue file changed. */
export type VenueResponse = {
  revision: string;
  /** Next.js build id. Another value means new code: the page needs a full reload. */
  build: string;
  /** Revision of each floor's public bundle (navigation and room content together), as in the floor directories. */
  floors: Record<VenueFloorId, string>;
  /** Hash of the published kiosk settings. */
  kioskSettings: string;
  venue: PublicVenue;
};

/** One thing staff must fix, tied to a section (and record) so its tab can show it in place. */
export type VenueProblem = { section: VenueSection | 'closures'; id?: string; field?: string; message: string };
