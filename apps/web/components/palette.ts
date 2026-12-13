import type { RoomCategory } from '@wayfinding/map-engine';

export const categoryColors: Record<RoomCategory, string> = {
  classroom: '#D9ECE9',
  office: '#DDE8F4',
  laboratory: '#F0E4C9',
  service: '#E9DDBF',
  restroom: '#E8E0DC',
  circulation: '#E5EBEF',
  other: '#DCEAF6',
};

export const categorySwatchColors: Record<RoomCategory, { background: string; foreground: string }> = {
  classroom: { background: '#D9ECE9', foreground: '#006E70' },
  office: { background: '#DDE8F4', foreground: '#0B356F' },
  laboratory: { background: '#F0E4C9', foreground: '#765300' },
  service: { background: '#E9DDBF', foreground: '#765300' },
  restroom: { background: '#E8E0DC', foreground: '#65493D' },
  circulation: { background: '#E5EBEF', foreground: '#435766' },
  other: { background: '#DCEAF6', foreground: '#0B356F' },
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
  secondFloorRoute: '#1A59AD',
  routeDestination: '#0B356F',
  routeUnderlay: '#FFFFFF',
  endpointUnderlay: '#FFFFFF',
  // Door leaves (D023): royal blue, 5.7:1 to 7.3:1 against the floor and category roofs, 4.6:1 hover roof; used by no other element.
  door: '#3949AB',
  // Leaves of the selected room only (instance colour): the royal blue is 1.55:1 against the navy selected roof, this shade is 3.5:1 against it and 3.3:1 against the floor.
  doorSelected: '#7986CB',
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
} as const;

export const interactionColors = {
  focus: '#0B356F',
  action: '#006E70',
  actionHover: '#00575A',
  qualification: '#765300',
} as const;
