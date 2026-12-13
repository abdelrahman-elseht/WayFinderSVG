// Covers Room.doorOpening end to end: committed data (counts, candidate status, skipped rooms), the validator, the notched
// block footprints, and the merge into published navigation snapshots (apps/web/lib/navigation-store.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { validateFloorBundle, type FloorBundle, type Room } from '@wayfinding/map-engine';
import ground from '@data/buildings/B03/GF.json';
import groundGraph from '@data/buildings/B03/GF.graph.json';
import groundContent from '@content/B03/GF.json';
import first from '@data/buildings/B03/01.json';
import firstGraph from '@data/buildings/B03/01.graph.json';
import firstContent from '@content/B03/01.json';
import second from '@data/buildings/B03/02.json';
import secondGraph from '@data/buildings/B03/02.graph.json';
import secondContent from '@content/B03/02.json';
import { roomBlock } from '../../apps/web/components/mapBlocks';
import { roomBlockFootprint, roomFootprint } from '../../apps/web/components/blockFootprint';
import { navigationStorePath, publishedNavigation } from '../../apps/web/lib/navigation-store';

// Raised rooms that must not be notched, see known-issues/door-notch-skipped-rooms.md.
const floors = [
  ['GF', ground, groundGraph, groundContent, 36, ['G-06', 'G-17', 'G-19', 'G-20', 'G-21', 'G-23', 'G-28', 'G-40', 'G-44']],
  ['01', first, firstGraph, firstContent, 39, ['F-12', 'F-13', 'F-17', 'F-27', 'F-57']],
  ['02', second, secondGraph, secondContent, 17, []],
] as const;

describe.each(floors)('%s door openings', (floorId, raw, graph, content, notched, skipped) => {
  const { floorData } = validateFloorBundle(raw, graph, content, { allowUnsafeGeometry: true });
  const raised = floorData.rooms.filter(room => roomBlock(room)?.height === .65);

  it('has an opening on every qualifying raised room, all candidate, and none on the skipped rooms', () => {
    const withOpening = floorData.rooms.filter(room => room.doorOpening);
    expect(withOpening).toHaveLength(notched);
    for (const room of withOpening) {
      expect(room.doorOpening!.geometryStatus, room.code).toBe('candidate');
      expect(room.doorOpening!.provenance.length, room.code).toBeGreaterThan(0);
      expect(raised, room.code).toContain(room);
    }
    for (const code of skipped) expect(floorData.rooms.find(room => room.code === code)?.doorOpening, code).toBeUndefined();
  });

  it('draws a notched footprint for each opening and the source footprint for everything else', () => {
    for (const room of floorData.rooms) {
      const block = roomBlock(room);
      if (room.doorOpening) {
        expect(block!.polygon, room.code).not.toBe(roomFootprint(room));
        expect(block!.polygon.length, room.code).toBeGreaterThan(roomFootprint(room)!.length);
      } else if (block) expect(block.polygon, room.code).toBe(roomFootprint(room));
    }
  });

  it('rejects a door opening on a room without a footprint', () => {
    const copy = structuredClone(raw) as typeof raw;
    const room = copy.rooms.find(item => !item.polygon && !('displayFootprint' in item))!;
    (room as unknown as Room).doorOpening = { segment: [[1, 1], [2, 2]], geometryStatus: 'candidate', provenance: [] };
    expect(() => validateFloorBundle(copy, graph, content, { allowUnsafeGeometry: true })).toThrow(/doorOpening/);
  });
});

describe('published navigation snapshots', () => {
  const directories: string[] = [];
  afterEach(async () => { vi.unstubAllEnvs(); await Promise.all(directories.splice(0).map(dir => rm(dir, { recursive: true, force: true }))); });

  it('receives doorOpening from canonical data by room id, keeps edited footprints un-notched, and stays memoised', async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), 'door-openings-'));
    directories.push(directory);
    vi.stubEnv('WAYFINDING_NAVIGATION_STORE', path.join(directory, 'live.json'));
    // A snapshot written before the field existed: same rooms without doorOpening, one room's footprint edited.
    const snapshotRooms = structuredClone(first.rooms) as unknown as Room[];
    for (const room of snapshotRooms) delete room.doorOpening;
    const edited = snapshotRooms.find(room => first.rooms.find(item => item.id === room.id && (item as unknown as Room).doorOpening) && room.polygon)!;
    edited.polygon = edited.polygon!.map(([x, y]) => [x + 1, y] as [number, number]);
    const snapshot = { schemaVersion: 1, buildingId: 'B03', floorId: '01', revision: 'legacy', graph: firstGraph, floorData: { ...first, rooms: snapshotRooms } };
    await writeFile(navigationStorePath('01'), JSON.stringify(snapshot));
    const bundle: FloorBundle = await publishedNavigation('01', first, firstGraph, firstContent);
    const merged = bundle.floorData.rooms.filter(room => room.doorOpening);
    expect(merged).toHaveLength(39 - 1);
    expect(bundle.floorData.rooms.find(room => room.id === edited.id)?.doorOpening).toBeUndefined();
    expect(await publishedNavigation('01', first, firstGraph, firstContent)).toBe(bundle);
  });
});
