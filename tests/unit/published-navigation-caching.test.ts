// Ownership: proves server-side navigation work is per revision, not per request, and routing helpers are memoised.
// Boundary: caching behaviour only; route correctness lives in routing.test.ts and the opt-in parity harness.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import floor from '@data/buildings/B03/01.json';
import graph from '@data/buildings/B03/01.graph.json';
import contents from '@content/B03/01.json';

const validateSpy = vi.hoisted(() => ({ calls: 0 }));
vi.mock('@wayfinding/map-engine', async importOriginal => {
  const actual = await importOriginal<typeof import('@wayfinding/map-engine')>();
  return { ...actual, validateFloorBundle: (...args: Parameters<typeof actual.validateFloorBundle>) => { validateSpy.calls++; return actual.validateFloorBundle(...args); } };
});
import { publishedNavigation } from '../../apps/web/lib/navigation-store';
import { publicFloorDirectories, publicMapBundle } from '../../apps/web/lib/public-navigation-bundle';
import { multiFloorNavigation, routeGraphForTransition } from '../../apps/web/lib/multi-floor-navigation';

afterEach(() => vi.unstubAllEnvs());

describe('published navigation is computed once per revision', () => {
  it('validates once and reuses public bundles, directories and revision hashes across requests', async () => {
    vi.stubEnv('WAYFINDING_NAVIGATION_STORE', path.join(process.cwd(), '.data', 'does-not-exist', 'none.json'));
    const before = validateSpy.calls;
    // Each request receives a fresh content copy from the content store.
    const requests = await Promise.all([1, 2, 3].map(() => publishedNavigation('01', floor, graph, structuredClone(contents))));
    expect(validateSpy.calls - before).toBe(1);
    expect(requests[1]).toBe(requests[0]);
    const first = publicFloorDirectories([requests[0]]);
    const second = publicFloorDirectories([requests[2]]);
    expect(second.directories[0]).toBe(first.directories[0]);
    expect(second.publicFloorBundles[0]).toBe(first.publicFloorBundles[0]);
    expect(publicMapBundle(requests[0])).toBe(publicMapBundle(requests[1]));
  });

  it('revalidates when the content revision changes', async () => {
    const changed = structuredClone(contents) as Array<Record<string, unknown>>;
    const original = await publishedNavigation('01', floor, graph, structuredClone(contents));
    const before = validateSpy.calls;
    changed[0] = { ...changed[0], description: { en: 'Edited description', ar: 'وصف' } };
    const next = await publishedNavigation('01', floor, graph, changed);
    expect(validateSpy.calls - before).toBe(1);
    expect(next).not.toBe(original);
  });

  it('does not import the diagnostic graph on the public render path', () => {
    const page = readFileSync(path.join(process.cwd(), 'apps/web/components/AppPage.tsx'), 'utf8');
    expect(page).not.toMatch(/^import .*GF\.v2\.graph\.diagnostic/m);
    expect(page).toMatch(/await import\('[^']*GF\.v2\.graph\.diagnostic\.json'\)/);
    const dynamicIndex = page.indexOf("import('../../../artifacts");
    expect(page.lastIndexOf('diagnosticMode', dynamicIndex)).toBeGreaterThan(page.lastIndexOf('async function loadRegistry', dynamicIndex));
    const api = readFileSync(path.join(process.cwd(), 'apps/web/app/api/navigation/[floorId]/route.ts'), 'utf8');
    expect(api).not.toMatch(/^import .*GF\.v2\.graph\.diagnostic/m);
    expect(api).toMatch(/await import\('[^']*GF\.v2\.graph\.diagnostic\.json'\)/);
  });
});

describe('published floor data keeps canonical room semantics (D056)', () => {
  it('shows canonical names and categories over the committed Floor 01 publication', async () => {
    vi.stubEnv('WAYFINDING_NAVIGATION_STORE', path.join(process.cwd(), '.data', 'navigation', 'B03-GF.json'));
    const bundle = await publishedNavigation('01', floor, graph, structuredClone(contents));
    const byCode = new Map(bundle.floorData.rooms.map(room => [room.code, room]));
    expect(byCode.get('F-50')?.name.en).toBe('Additive Manufacturing Lab');
    expect(byCode.get('F-50')?.aliases).toContain('WET LAB');
    expect(byCode.get('F-12')?.category).toBe('changing');
    expect(byCode.get('F-13')?.category).toBe('changing');
    expect(byCode.get('F-31')?.category).toBe('public');
    const again = await publishedNavigation('01', floor, graph, structuredClone(contents));
    expect(again).toBe(bundle);
  });
});

describe('multi-floor graph memoisation', () => {
  it('reuses the merged graph and transition graphs for the same floor graphs', async () => {
    const bundle = await publishedNavigation('01', floor, graph, structuredClone(contents));
    const a = multiFloorNavigation([bundle]);
    expect(multiFloorNavigation([bundle])).toBe(a);
    expect(routeGraphForTransition(a, 'GF', '01', 'elevator')).toBe(routeGraphForTransition(a, 'GF', '01', 'elevator'));
    expect(routeGraphForTransition(a, 'GF', '01', 'elevator')).not.toBe(routeGraphForTransition(a, 'GF', '01', 'escalator'));
  });
});
