'use client';
// Owns: the crop of the floor drawing shown where a place has no picture, and the properties of the visitor card (room-popup/RoomPopupCard.tsx).

import { type Floor, type Language, type Room, type RoomContent } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { categorySwatchColors } from './palette';
import { roomFootprint } from './mapBlocks';
import { mapRasterFor } from '../lib/map-raster';
import { roomName } from '../lib/display-name';
import './destination-details.css';

/** `hero`: the pop-up's photo slot (room-popup/RoomPopupCard.tsx): the crop is widened to the slot's aspect ratio and fills it (slice), with no caption. */
export function SourceThumbnail({ room, floor, language, hero }: { room: Room; floor: Floor; language: Language; hero?: number }) {
  const footprint = roomFootprint(room);
  const coordinates = footprint ?? [room.centroid];
  const minX = Math.min(...coordinates.map(p => p[0])); const maxX = Math.max(...coordinates.map(p => p[0]));
  const minY = Math.min(...coordinates.map(p => p[1])); const maxY = Math.max(...coordinates.map(p => p[1]));
  let width = Math.max(maxX - minX + 70, 220); let height = Math.max(maxY - minY + 70, 150);
  if (hero) { if (width / height < hero) width = height * hero; else height = width / hero; }
  const accent = categorySwatchColors[room.category];
  return <div className={hero ? 'rp-drawing' : 'room-preview'}><svg preserveAspectRatio={hero ? 'xMidYMid slice' : undefined} viewBox={`${(minX + maxX) / 2 - width / 2} ${(minY + maxY) / 2 - height / 2} ${width} ${height}`} role="img" aria-label={`${t(language, 'sourceDrawing')}: ${roomName(room, language)} · ${room.code}`}><image href={mapRasterFor(floor.mapAsset)?.url ?? floor.mapAsset} x={floor.viewBox[0]} y={floor.viewBox[1]} width={floor.viewBox[2]} height={floor.viewBox[3]} />{footprint ? <polygon points={footprint.map(point => point.join(',')).join(' ')} fill={accent.background} fillOpacity=".48" stroke={accent.foreground} strokeWidth="2" strokeDasharray={room.geometryStatus === 'confirmed' ? undefined : '5 3'} /> : <circle cx={room.centroid[0]} cy={room.centroid[1]} r="7" fill={accent.background} stroke={accent.foreground} strokeWidth="3" />}</svg>{!hero && <span>{language === 'ar' ? 'تفصيل من الرسم' : 'Drawing detail'}</span>}</div>;
}

export type DestinationDetailsProps = {
  room: Room; content?: RoomContent | null; floor: Floor; language: Language;
  collapsed?: boolean; preview?: boolean; audioSupported?: boolean;
  /** No installed voice for this language: the card's voice buttons are off and say why. */
  voiceMissing?: boolean;
  /** Why a closure leaves no way there now (feature 7). The place can still be asked for. */
  closureNote?: string;
  /** Whether asking then offers similar places, so the button can say so. */
  hasSimilar?: boolean;
  onClose?: () => void; onDestination?: () => void; onStart?: () => void;
  onSpeak?: () => void; onStop?: () => void; onSignLanguage?: () => void;
};
