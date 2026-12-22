// Owns: which blocks get a roof name, their logo (D130) and the text each shows (a sticker label typed in the CMS first, shown as typed; else the room name in the active language, formatted by display-name.ts, D061).
// Does not own: label eligibility rules (../map-label-policy.ts), text fitting (roofTextLayout.ts) or rendering (RoofNames.tsx).
import type { Language, Room, RoomContent } from '@wayfinding/map-engine';
import type { MapBlock } from '../mapBlocks';
import { shouldDisplayMapLabel } from '../map-label-policy';
import { categoryColors } from '../palette';
import { roomName } from '../../lib/display-name';
import { blockLabel } from '../../lib/destination-block';
import type { RoofLabelInput } from './roofTextLayout';

export const stickerLabelsFor = (contents?: RoomContent[]) => new Map((contents ?? []).map(item => [item.id, item.presentation?.stickerLabel]));
export const roofTextOptionsFor = (contents?: RoomContent[]) => new Map((contents ?? []).flatMap(item => item.presentation?.roofText ? [[item.id, item.presentation.roofText] as const] : []));
export const roomLabelText = (room: Room, stickers: ReturnType<typeof stickerLabelsFor>, language: Language) =>
  stickers.get(room.contentRef)?.[language]?.trim() || roomName(room, language);

/** A roof-name input plus the roof colour (for ink contrast) and roof height (world units above the floor). */
/** customInk is the CMS text colour; absent = automatic ink per roof state. */
export interface RoofNameBlock extends RoofLabelInput { color: string; top: number; customInk?: string }

/** Blocks that carry a roof name: every block with a room, except the corridors excluded by map-label-policy. */
export function roofNameBlocks(blocks: readonly MapBlock[], rooms: readonly Room[], stickers: ReturnType<typeof stickerLabelsFor>, language: Language, options: ReturnType<typeof roofTextOptionsFor> = new Map()): RoofNameBlock[] {
  const byId = new Map(rooms.map(room => [room.id, room]));
  return blocks.filter(block => shouldDisplayMapLabel(block.id)).flatMap(block => {
    const room = byId.get(block.id);
    const option = room && options.get(room.contentRef);
    // A shop that has not opened carries "Coming soon" on the small line, where the room code would be (D092).
    const soon = room?.place?.status === 'coming-soon' ? { code: blockLabel(room, language), codeDir: language === 'ar' ? 'rtl' as const : 'ltr' as const, content: 'both' as const } : null;
    return room ? [{ ...(option?.hidden ? { hidden: true } : {}), ...(option?.content ? { content: option.content } : {}), ...(option?.size && option.size !== 'normal' ? { size: option.size } : {}), ...(option?.color ? { customInk: option.color } : {}), id: block.id, polygon: block.polygon, name: roomLabelText(room, stickers, language), code: room.code, dir: language === 'ar' ? 'rtl' as const : 'ltr' as const, color: block.color ?? categoryColors[block.category], top: block.height + .02, ...(room.roofLogo ? { logo: room.roofLogo, ...(block.category === 'restroom' ? { keepName: true } : {}) } : {}), ...soon }] : [];
  });
}
