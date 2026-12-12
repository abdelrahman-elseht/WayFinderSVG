// Covers apps/web/components/map-render/blockGeometryCache.ts: content-keyed reuse, ref counts, eviction of unreferenced entries.
import { describe, expect, it, vi } from 'vitest';
import type { MapBlock } from '../../apps/web/components/mapBlocks';
import { BLOCK_GEOMETRY_MAX_ENTRIES, blockGeometryCacheSize, blockGeometryFor, blockGeometryStats, retainBlockGeometry } from '../../apps/web/components/map-render/blockGeometryCache';

const block = (id: string, dx = 0): MapBlock => ({ id, polygon: [[dx, 0], [dx + 10, 0], [dx + 10, 10], [dx, 10]], category: 'office', geometryStatus: 'confirmed', height: 2 });

describe('blockGeometryCache', () => {
  it('builds once and reuses the same geometry for equal content', () => {
    const before = { ...blockGeometryStats };
    const a = blockGeometryFor(block('reuse'), [0, 0]);
    const b = blockGeometryFor(block('reuse'), [0, 0]);
    expect(b).toBe(a);
    expect(blockGeometryStats.built - before.built).toBe(1);
    expect(blockGeometryStats.reused - before.reused).toBe(1);
  });

  it('builds a new entry when the polygon or centre changes', () => {
    const a = blockGeometryFor(block('moved'), [0, 0]);
    expect(blockGeometryFor(block('moved', 5), [0, 0])).not.toBe(a);
    expect(blockGeometryFor(block('moved'), [1, 1])).not.toBe(a);
  });

  it('counts references and keeps a released entry for reuse', () => {
    const entry = blockGeometryFor(block('refs'), [0, 0]);
    const releaseA = retainBlockGeometry(entry);
    const releaseB = retainBlockGeometry(entry);
    expect(entry.refs).toBe(2);
    releaseA();
    expect(entry.refs).toBe(1);
    releaseB();
    expect(entry.refs).toBe(0);
    expect(blockGeometryFor(block('refs'), [0, 0])).toBe(entry);
  });

  it('disposes unreferenced entries over the cap but never a referenced one', () => {
    const held = blockGeometryFor(block('held'), [0, 0]);
    retainBlockGeometry(held);
    const spy = vi.spyOn(held.extrude, 'dispose');
    for (let i = 0; i < BLOCK_GEOMETRY_MAX_ENTRIES + 5; i++) blockGeometryFor(block(`fill-${i}`), [0, 0]);
    const trigger = blockGeometryFor(block('trigger'), [0, 0]);
    retainBlockGeometry(trigger);
    expect(blockGeometryCacheSize()).toBeLessThanOrEqual(BLOCK_GEOMETRY_MAX_ENTRIES);
    expect(spy).not.toHaveBeenCalled();
    expect(blockGeometryFor(block('held'), [0, 0])).toBe(held);
  });
});
