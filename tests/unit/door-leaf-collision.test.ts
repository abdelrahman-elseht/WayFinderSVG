// Covers every real door leaf: re-checks the chosen swing against all block footprints and equipment envelopes.
// Writes per-floor counts to DOOR_COLLISION_OUT when set (evidence only).
import fs from 'node:fs';
import { expect, it } from 'vitest';
import type { MapFeature, Room } from '@wayfinding/map-engine';
import { DOOR_COLLISION_AREA, buildDoorLeaves, doorSolids, worstOverlap } from '../../apps/web/components/map-render/doorLeafModel';
import { roomDoorNotch } from '../../apps/web/components/blockFootprint';
import gf from '../../data/buildings/B03/GF.json';
import f1 from '../../data/buildings/B03/01.json';
import f2 from '../../data/buildings/B03/02.json';

it('no double-door leaf overlaps any block or equipment footprint; counts per swing case (doors, with leaves = 2 per door)', () => {
  const report: Record<string, unknown> = {};
  for (const [id, data] of [['GF', gf], ['01', f1], ['02', f2]] as const) {
    const rooms = data.rooms as unknown as Room[]; const features = (data as { mapFeatures?: unknown }).mapFeatures as MapFeature[] ?? [];
    const leaves = buildDoorLeaves(rooms, features); const solids = doorSolids(rooms, features);
    const collisions = leaves.map(leaf => ({ leaf: leaf.id, ...worstOverlap(leaf.corners, solids) })).filter(c => c.area > DOOR_COLLISION_AREA);
    const widths = leaves.map(l => l.width);
    const count = (swing: string) => leaves.filter(l => l.swing === swing && l.side === 0).length; // one count per door
    report[id] = { notchedBlocks: rooms.filter(r => roomDoorNotch(r)).length, doors: leaves.length / 2, leaves: leaves.length, outward: count('outward'), inward: count('inward'), closed: count('closed'),
      collisions: collisions.length, collisionDetail: collisions, toleranceArea: DOOR_COLLISION_AREA, leafWidthMin: Math.min(...widths), leafWidthMax: Math.max(...widths),
      closedRooms: leaves.filter(l => l.swing !== 'outward' && l.side === 0).map(l => ({ id: l.id, swing: l.swing })) };
    expect(collisions).toEqual([]);
    expect(leaves.length).toBe(rooms.filter(r => roomDoorNotch(r)).length * 2);
    expect(leaves.filter(l => l.side === 0).every(l => leaves.find(o => o.id === l.id && o.side === 1)?.swing === l.swing)).toBe(true); // both leaves of a door share the swing
  }
  if (process.env.DOOR_COLLISION_OUT) fs.writeFileSync(process.env.DOOR_COLLISION_OUT, JSON.stringify(report, null, 2));
});
