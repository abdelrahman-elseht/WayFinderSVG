export type Language = 'en' | 'ar';
export type Localized = Record<Language, string>;
export type Point = [number, number];
export type EvidenceStatus = 'confirmed' | 'candidate' | 'unknown';
export type RoomCategory = 'classroom' | 'office' | 'laboratory' | 'service' | 'restroom' | 'changing' | 'public' | 'circulation' | 'other';
export type RoomAvailabilityStatus = 'available' | 'unavailable';
export interface RoomAvailability {
  status: RoomAvailabilityStatus;
  reason: Localized;
  /** Optional operator/configuration reference; it does not imply physical access. */
  configurationId?: string;
}
/** What a block with a shop carries beside the shop's name and category, which take the place of the drawing's. */
export interface RoomPlace {
  status: 'open' | 'coming-soon' | 'vacant';
  logo: string | null;
  /** The block's own name and category in the drawing: its height follows them, and the CMS shows them. */
  drawing: { name: Localized; category: RoomCategory };
}
export interface SignLanguageCaption {
  src: string;
  language: string;
  label: Localized;
  default?: boolean;
}
/** The same video in a newer codec; `type` with its codecs string, e.g. video/webm; codecs="av01.0.08M.08". The video's `url` stays the H.264 file every reader can play. */
export interface VideoSource { type: string; url: string }
export interface SignLanguageVideo {
  sources?: VideoSource[];
  /** A supplied recording URL; absent until a room-specific video is available. */
  url: string;
  language?: string;
  poster?: string;
  captions?: SignLanguageCaption[];
  transcript?: Localized;
}
export interface Provenance {
  source: string;
  page: number;
  note: string;
  status: EvidenceStatus;
}
/** Administrator review of drawing placement; never field/accessibility certification. */
export interface AdminDrawingReview {
  kind: 'admin-drawing-review';
  sourceReference: string;
  note: string;
  status: 'candidate';
  accessibility: 'unknown';
}
/** Transaction deltas accepted by both floor workers, not persisted audit records. */
export interface NavigationAuthoringEdits {
  navigableAreaEdits?: {
    id: string;
    operation: 'add' | 'subtract';
    polygon: Point[];
    sourceReference: string;
    note: string;
  }[];
  addedNodes?: {
    id: string;
    buildingId: 'B03';
    floorId: 'GF' | '01' | '02';
    point: Point;
    type: 'junction' | 'entrance' | 'escalator' | 'elevator';
    roomId?: string;
    transitionId?: string;
    transitionName?: string;
    transitionAccessibility?: 'confirmed' | 'inaccessible' | 'unknown';
    transitionRestriction?: 'open' | 'closed' | 'unknown';
    transitionDirection?: 'up' | 'down';
    status: 'candidate';
    sourceReference: string;
    note: string;
  }[];
  roomEntryBindings?: {
    roomId: string;
    nodeId: string;
    sourceReference: string;
    note: string;
  }[];
  edgeGeometryEdits?: Record<string, {
    geometry: Point[];
    sourceReference: string;
    note: string;
  }>;
}
export interface AdminNavigableAreaEdit {
  id: string;
  operation: 'add' | 'subtract';
  polygon: Point[];
  sourceReference: string;
  note: string;
  review: AdminDrawingReview;
}
export interface AdminEdgeGeometryEdit {
  edgeId: string;
  before: NavigationEdge;
  geometry: Point[];
  kind: 'admin-drawing-review';
  status: 'candidate';
  accessibility: 'unknown';
  review: AdminDrawingReview;
}
export interface Room {
  id: string;
  code: string;
  buildingId: string;
  floorId: string;
  name: Localized;
  category: RoomCategory;
  polygon: Point[] | null;
  /** Source-derived display only; preserves displaced labels and route evidence. */
  displayFootprint?: {
    polygon: Point[];
    geometryStatus: 'candidate';
    provenance: Provenance[];
  };
  /** Source door opening on this block's own footprint edge; display notch only, never a confirmed door or access claim. */
  doorOpening?: {
    segment: [Point, Point];
    geometryStatus: 'candidate';
    provenance: Provenance[];
  };
  geometryRef: string | null;
  centroid: Point;
  doorNodeId: string | null;
  aliases: string[];
  contentRef: string;
  /** Source-derived endpoint qualification, e.g. a suite entrance or a void perimeter. */
  navigationNote?: Localized;
  /** True when the supplied plan does not cover the final connection to this destination. */
  navigationPartial?: boolean;
  /** Prior endpoint qualifications retained when an admin binds a reviewed candidate approach. */
  adminEndpointHistory?: {
    doorNodeId: string | null;
    navigationNote?: Localized;
    navigationPartial?: boolean;
    review: AdminDrawingReview;
  }[];
  /** Optional operational availability; omission preserves the legacy available default. */
  availability?: RoomAvailability;
  /** Set in the app when the CMS put a shop on this block (apps/web/lib/apply-places.ts); never in the floor data files. */
  place?: RoomPlace;
  /** Set in the app: the logo drawn on this block's roof (apps/web/lib/apply-places.ts); never in the floor data files. */
  roofLogo?: string;
  public: boolean;
  geometryStatus: EvidenceStatus;
  provenance: Provenance[];
}
/** One picture or video of a room or a shop (media.ts). `poster`: a still picture of a video. */
export interface MediaItem { kind: 'image' | 'video'; url: string; poster?: string; alt?: Localized; /** Videos only. */ sources?: VideoSource[] }
export interface RoomContent {
  /** Pictures and videos in order, the first is the cover; at most 8. Absent: `image` alone. When present, `image` repeats its first picture. */
  media?: MediaItem[];
  id: string;
  description: Localized;
  placeholder: boolean;
  image: string | null;
  imageAlt: Localized;
  signLanguageVideo?: SignLanguageVideo;
  /** CMS presentation only; source-owned Room identity and geometry stay unchanged. */
  presentation?: { blockColor?: string; colorGroupId?: string; stickerLabel?: Localized; roofText?: RoofTextPresentation };
}
/** CMS controls for the room name drawn flat on the block roof (docs/DATA_CONTRACTS.md). All fields optional; absent = automatic. */
export interface RoofTextPresentation {
  /** Six-digit hex ink colour; absent = automatic navy/white/black chosen for 4.5:1 contrast. */
  color?: string;
  /** true hides the roof text; the room stays in the directory and selectable. */
  hidden?: boolean;
  /** What to show: name, code or both; absent = automatic fit (name+code, name, then code). */
  content?: 'name' | 'code' | 'both';
  /** Multiplier on the maximum font size (smaller 0.8, larger 1.25); absent = normal. */
  size?: 'smaller' | 'normal' | 'larger';
}
/** Named presentation colors, independent of source-owned Room.category. */
export interface ColorGroup { id: string; name: string; color: string }
export interface Building { id: string; name: Localized; floorIds: string[] }
export interface Floor {
  id: string;
  buildingId: string;
  name: Localized;
  level: number;
  viewBox: [number, number, number, number];
  mapAsset: string;
  metersPerUnit: number | null;
  calibrationStatus: EvidenceStatus;
}
export interface Kiosk {
  id: string;
  buildingId: string;
  floorId: string;
  name: Localized;
  nodeId: string | null;
  status: EvidenceStatus;
}
export type NodeType = 'junction' | 'door' | 'entrance' | 'elevator' | 'escalator' | 'stairs' | 'kiosk';
export type PathType = 'corridor' | 'door' | 'entrance' | 'stairs' | 'elevator' | 'escalator';
export interface FloorNavigationConstraints {
  walls: [Point, Point][];
  navigableAreas: Point[][];
}
export interface NavigationNode {
  id: string;
  buildingId: string;
  floorId: string;
  point: Point;
  type: NodeType;
  roomId?: string;
  transitionId?: string;
  transitionName?: string;
  transitionAccessibility?: 'confirmed' | 'inaccessible' | 'unknown';
  transitionRestriction?: 'open' | 'closed' | 'unknown';
  /** The way an escalator runs, by the floors' level order. Without it the escalator is used both ways, as maps published before it was added. */
  transitionDirection?: 'up' | 'down';
  status: EvidenceStatus;
  adminReview?: AdminDrawingReview;
}
export interface NavigationEdge {
  id: string;
  from: string;
  to: string;
  floorId: string;
  pathType: PathType;
  distance: number;
  distanceUnit: 'map-unit' | 'meter';
  accessibility: 'confirmed' | 'inaccessible' | 'unknown';
  restriction: 'open' | 'closed' | 'unknown';
  status: EvidenceStatus;
  bidirectional: boolean;
  geometry: Point[];
}
export interface NavigationGraph {
  /** Drawing routing uses computationally checked source geometry without claiming a site inspection. */
  routingPolicy?: 'verified-only' | 'drawing-based';
  nodes: NavigationNode[];
  edges: NavigationEdge[];
  metersPerUnit: number | null;
  calibrationStatus: EvidenceStatus;
  navigableAreas: Point[][];
  /** Used only by combined runtime graphs. Persisted floor graphs keep local constraints at the root. */
  floorConstraints?: Record<string, FloorNavigationConstraints>;
  /** Optional publication audit metadata; canonical source evidence remains separate. */
  adminAuthoring?: {
    originalNavigableAreas: Point[][];
    navigableAreaEdits: AdminNavigableAreaEdit[];
    addedNodes: NavigationNode[];
    edgeGeometryEdits: AdminEdgeGeometryEdit[];
  };
  walls: [Point, Point][];
  status: EvidenceStatus;
}
/** Source geometry only; this entity does not create a navigable floor connection. */
export interface MapFeature {
  id: string;
  buildingId: string;
  floorId: string;
  name: Localized;
  kind: 'escalator' | 'elevator';
  polygon: Point[];
  geometryStatus: EvidenceStatus;
  accessibility: EvidenceStatus;
  connectedFloorIds: string[];
  provenance: Provenance[];
}
export interface FloorData {
  schemaVersion: 1;
  building: Building;
  floor: Floor;
  rooms: Room[];
  kiosks: Kiosk[];
  mapFeatures?: MapFeature[];
  /** Explicit planning origin; never presented as the physical kiosk or current position. */
  navigationDefaults?: { startRoomId: string };
}
export type InstructionType = 'start' | 'continue' | 'slight-left' | 'slight-right' | 'left' | 'right' | 'enter-corridor' | 'stairs' | 'elevator' | 'escalator' | 'destination-left' | 'destination-right' | 'arrival';
export interface RouteInstruction {
  type: InstructionType;
  text: Localized;
  nodeId: string;
  distance: number | null;
  distanceUnit: 'map-unit' | 'meter';
}
export interface RouteResult {
  status: 'ok' | 'unavailable' | 'unconfirmed' | 'invalid';
  reason: Localized | null;
  nodeIds: string[];
  edgeIds: string[];
  points: Point[];
  distance: number;
  distanceUnit: 'map-unit' | 'meter';
  instructions: RouteInstruction[];
}
