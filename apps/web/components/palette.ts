import type { RoomCategory } from '@wayfinding/map-engine';

// D057: the six-colour palette from the NAID identity (logo blue #1A4D9C, logo teal #19756F, logo gold), chosen by the user 2026-12-16.
// Labs blue, offices very light blue, toilets teal, changing rooms lighter teal, public places gold, closed services grey.
export const categoryColors: Record<RoomCategory, string> = {
  classroom: '#C9D7EF',
  office: '#E1E9F6',
  laboratory: '#A9C1E8',
  service: '#D9DCE0',
  restroom: '#9FD2CB',
  changing: '#D3ECE8',
  public: '#EBCB7E',
  circulation: '#F0F3F5',
  other: '#E6EAF0',
};

export const categorySwatchColors: Record<RoomCategory, { background: string; foreground: string }> = {
  classroom: { background: '#C9D7EF', foreground: '#0B356F' },
  office: { background: '#E1E9F6', foreground: '#0B356F' },
  laboratory: { background: '#A9C1E8', foreground: '#0B356F' },
  service: { background: '#D9DCE0', foreground: '#435766' },
  restroom: { background: '#9FD2CB', foreground: '#0B4F4A' },
  changing: { background: '#D3ECE8', foreground: '#0B4F4A' },
  public: { background: '#EBCB7E', foreground: '#5C4300' },
  circulation: { background: '#F0F3F5', foreground: '#435766' },
  other: { background: '#E6EAF0', foreground: '#0B356F' },
};

export const mapPalette = {
  backing: '#F5F9FA',
  ink: '#0B356F',
  hover: '#AFCFCB',
  selection: '#0B356F',
  selectionSide: '#082954',
  candidate: '#765300',
  candidateSelected: '#0B356F',
  route: '#006E70',
  routeDestination: '#0B356F',
  routeUnderlay: '#FFFFFF',
  endpointUnderlay: '#FFFFFF',
  // Door leaves (D023): royal blue, 5.7:1 to 7.3:1 against the floor and category roofs, 4.6:1 hover roof; used by no other element.
  door: '#3949AB',
  // Leaves of the selected room only (instance colour): the royal blue is 1.55:1 against the navy selected roof, this shade is 3.5:1 against it and 3.3:1 against the floor.
  doorSelected: '#7986CB',
  // The floor under the blocks and what lies outside (D130). A closed area is part of the building that is no open floor; a void is open to the floor below.
  floor: '#E6E9EC',
  floorEdge: '#7F8C99',
  floorSide: '#A9B3BD',
  floorClosed: '#C2C9D0',
  floorVoid: '#76828E',
  paving: '#D9D5CC',
  grass: '#A3C293',
  treeCrown: '#5C8F5E',
  treeTrunk: '#8A6B4F',
} as const;

export const highContrastMapPalette = {
  room: '#F2F2F2',
  roomSide: '#D6D6D6',
  hover: '#E6EEF8',
  selection: '#FFFFFF',
  selectionSide: '#0B356F',
  outline: '#1F2933',
  selectionOutline: '#0B356F',
  candidate: '#1F2933',
  route: '#006E70',
  routeDestination: '#0B356F',
  routeUnderlay: '#FFFFFF',
  endpointUnderlay: '#FFFFFF',
  door: '#000000',
  floor: '#FFFFFF',
  floorEdge: '#1F2933',
  floorSide: '#1F2933',
  floorClosed: '#C2C9D0',
  floorVoid: '#5B6672',
  paving: '#FFFFFF',
  // No garden here: only what is building and what is not.
  grass: '#FFFFFF',
  treeCrown: '#FFFFFF',
  treeTrunk: '#FFFFFF',
} as const;

export const interactionColors = {
  focus: '#0B356F',
  action: '#006E70',
  actionHover: '#00575A',
  qualification: '#765300',
} as const;
