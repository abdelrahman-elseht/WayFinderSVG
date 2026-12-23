// The panel's category tree (apps/web/lib/place-categories.ts): order, names, nothing lost, search by a category's name.
import { describe, expect, it } from 'vitest';
import type { RoomCategory } from '@wayfinding/map-engine';
import { categoryTree } from '../../apps/web/lib/place-categories';

const place = (id: string, category: RoomCategory) => ({ id, category });
const all = [place('o', 'other'), place('c', 'circulation'), place('l', 'laboratory'), place('t', 'restroom'), place('p', 'public'), place('k', 'classroom'), place('f', 'office'), place('s', 'service'), place('h', 'changing')];

describe('categoryTree', () => {
  it('lists the categories in order under their visitor names, with every place exactly once', () => {
    const tree = categoryTree(all);
    expect(tree.map(node => node.name.en)).toEqual(['Labs', 'Public places', 'Offices', 'Toilets', 'Changing rooms', 'Classrooms', 'Services', 'Other']);
    expect(tree.map(node => node.name.ar)).toEqual(['المعامل', 'أماكن عامة', 'المكاتب', 'دورات المياه', 'غرف تغيير الملابس', 'قاعات دراسية', 'خدمات', 'أخرى']);
    expect(tree.flatMap(node => node.places.map(item => item.id)).sort()).toEqual(all.map(item => item.id).sort());
    expect(tree.at(-1)!.places.map(item => item.id)).toEqual(['o', 'c']);
  });
  it('leaves out an empty category', () => { expect(categoryTree([place('l', 'laboratory')]).map(node => node.id)).toEqual(['laboratory']); });
});

