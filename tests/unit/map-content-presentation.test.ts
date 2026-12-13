import { describe, expect, it } from 'vitest';
import floor from '../../data/buildings/B03/GF.json';
import { presentationColor, type RoomContent } from '@wayfinding/map-engine';
import { roomBlock } from '../../apps/web/components/mapBlocks';
import { roofNameBlocks, roofTextOptionsFor, stickerLabelsFor } from '../../apps/web/components/map-render/labelModel';
import { roomBlockFootprint } from '../../apps/web/components/blockFootprint';

describe('CMS map presentation overrides', () => {
  it('applies an override color only to the matching source room block', () => {
    const room = floor.rooms.find(item => item.polygon || item.displayFootprint) as Parameters<typeof roomBlock>[0];
    const override: RoomContent = { id: room.contentRef, description: { en: 'Description', ar: 'وصف' }, placeholder: false, image: null, imageAlt: { en: 'Photo', ar: 'صورة' }, presentation: { blockColor: '#116677' } };
    expect(roomBlock(room, override)?.color).toBe('#116677');
    expect(roomBlock(room)?.color).toBeUndefined();
  });
  it('uses the same source polygon and group color before a legacy room override', () => {
    const room = floor.rooms.find(item => item.polygon || item.displayFootprint) as Parameters<typeof roomBlock>[0];
    const content = { presentation: { colorGroupId: 'welcome', blockColor: '#112233' } } as RoomContent;
    const groups = [{ id: 'welcome', name: 'Welcome', color: '#abcdef' }];
    // Raised rooms with a source door opening draw the notched footprint; others draw the source polygon itself.
    expect(roomBlock(room, content, groups)?.polygon).toBe(roomBlockFootprint(room));
    if (!room.doorOpening) expect(roomBlock(room, content, groups)?.polygon).toBe(room.polygon ?? room.displayFootprint?.polygon);
    expect(roomBlock(room, content, groups)?.color).toBe('#abcdef');
    expect(roomBlock(room, content, [{ ...groups[0], color: '#445566' }])?.color).toBe('#445566');
    expect(presentationColor(content, [])).toBe('#112233');
    expect(presentationColor(undefined, groups)).toBeUndefined();
  });
  it('does not invent a block when the source has no footprint', () => {
    const room = { ...floor.rooms[0], polygon: null, displayFootprint: undefined } as Parameters<typeof roomBlock>[0];
    expect(roomBlock(room, { presentation: { blockColor: '#112233' } } as RoomContent)).toBeNull();
  });
  it('passes CMS roof text options to the roof name blocks and leaves untouched rooms unchanged', () => {
    const room = floor.rooms.find(item => (item.polygon || item.displayFootprint) && !/^(corridor|circulation)/i.test(item.category)) as Parameters<typeof roomBlock>[0];
    const block = roomBlock(room)!;
    const plain = roofNameBlocks([block], [room], stickerLabelsFor([]), 'en');
    const content = { id: room.contentRef, presentation: { roofText: { color: '#112233', hidden: true, content: 'code', size: 'larger' } } } as RoomContent;
    const [custom] = roofNameBlocks([block], [room], stickerLabelsFor([content]), 'en', roofTextOptionsFor([content]));
    if (plain.length) {
      expect(custom).toMatchObject({ hidden: true, content: 'code', size: 'larger', customInk: '#112233' });
      const reset = { ...content, presentation: { roofText: undefined } } as RoomContent;
      expect(roofNameBlocks([block], [room], stickerLabelsFor([reset]), 'en', roofTextOptionsFor([reset]))).toEqual(plain);
      expect(plain[0]).not.toHaveProperty('hidden'); expect(plain[0]).not.toHaveProperty('customInk');
    }
  });
});
