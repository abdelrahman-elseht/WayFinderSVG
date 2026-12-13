import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CATALOGUE_NAMES } from '../../apps/web/components/map-render/KioskCanvas';

const root = join(__dirname, '../../apps/web/components');
const files = [join(root, 'FloorMap.tsx'), join(root, 'RouteEndpointPin.tsx'), ...readdirSync(join(root, 'map-render')).filter(f => f.endsWith('.tsx')).map(f => join(root, 'map-render', f))];
// Three element names used as JSX under the kiosk canvas: mesh, group, *Geometry, *Material, *Light, *Camera, instancedMesh ...
const THREE_ELEMENT = /^(mesh|group|instancedMesh|\w+(Geometry|Material|Light|Camera|Helper))$/;

describe('kiosk canvas catalogue', () => {
  it('registers every three JSX element the kiosk scene uses', () => {
    const used = new Set<string>();
    for (const file of files) {
      const source = readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
      for (const match of source.matchAll(/<([a-z][A-Za-z]*)[\s/>]/g)) if (THREE_ELEMENT.test(match[1])) used.add(match[1]);
    }
    const registered = new Set(CATALOGUE_NAMES.map(name => name[0].toLowerCase() + name.slice(1)));
    expect([...used].filter(name => !registered.has(name))).toEqual([]);
    expect(used.size).toBeGreaterThan(5);
  });
});
