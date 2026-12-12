// Owns: label text/anchor rules and the registry that links the DOM label layer to the per-frame projector.
// Does not own: which rooms get labels (../map-label-policy.ts) or rendering (MapLabelLayer.tsx, MapLabelProjector.tsx).
import type { Language, Room, RoomContent } from '@wayfinding/map-engine';
import { roomBlock } from '../mapBlocks';

export const LABEL_SCALE = 100;
export const labelAnchorY = (room: Room) => (roomBlock(room)?.height ?? .05) + .13;
export const stickerLabelsFor = (contents?: RoomContent[]) => new Map((contents ?? []).map(item => [item.id, item.presentation?.stickerLabel]));
export const roomLabelText = (room: Room, stickers: ReturnType<typeof stickerLabelsFor>, language: Language) =>
  stickers.get(room.contentRef)?.[language]?.trim() || room.name[language];

export interface LabelElements { wrapper: HTMLDivElement; button: HTMLButtonElement | null }

/** Elements of mounted labels by room id. `version` changes whenever one mounts or unmounts. */
export class LabelRegistry {
  readonly entries = new Map<string, LabelElements>();
  version = 0;
  setWrapper(id: string, wrapper: HTMLDivElement | null) {
    if (!wrapper) { if (this.entries.delete(id)) this.version++; return; }
    const entry = this.entries.get(id);
    if (entry?.wrapper === wrapper) return;
    this.entries.set(id, { wrapper, button: entry?.button ?? null });
    this.version++;
  }
  setButton(id: string, button: HTMLButtonElement | null) {
    const entry = this.entries.get(id);
    if (entry) entry.button = button;
    else if (button) this.entries.set(id, { wrapper: button.closest('div') as HTMLDivElement, button });
  }
}
