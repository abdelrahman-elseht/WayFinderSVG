// The panel's category tree (apps/web/lib/place-categories.ts): order, names, nothing lost, search by a category's name.
import { describe, expect, it } from 'vitest';
import type { RoomCategory } from '@wayfinding/map-engine';
import { categoryChoices, categoryTree, placesInCategoryNamed } from '../../apps/web/lib/place-categories';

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
  it('finds places by a category name in either language, and not by a short piece', () => {
    for (const query of ['labs', 'LAB', 'المعامل', 'معامل', 'Laboratory']) expect(placesInCategoryNamed(all, query).map(item => item.id), query).toEqual(['l']);
    expect(placesInCategoryNamed(all, 'la')).toEqual([]); expect(placesInCategoryNamed(all, '  ')).toEqual([]);
  });
});

describe('a published list', () => {
  const own = [
    { id: 'drums', name: { en: 'Drums', ar: 'طبول' }, places: ['l'], groups: [] },
    { id: 'kites', name: { en: 'Kites', ar: 'طائرات ورقية' }, places: ['p'], groups: [{ id: 'string', name: { en: 'String', ar: 'خيوط' }, places: ['l', 'gone'] }, { id: 'empty', name: { en: 'Paper', ar: 'ورق' }, places: [] }] },
    { id: 'bare', name: { en: 'Bare', ar: 'خالية' }, places: ['gone'], groups: [] },
  ];
  it('takes its order and names, puts a group\'s places in the category too, and leaves out what is empty', () => {
    const tree = categoryTree(all, own);
    expect(tree.map(node => node.name.en)).toEqual(['Drums', 'Kites']);
    expect(tree[0].children).toBeUndefined();
    expect(tree[1].places.map(item => item.id)).toEqual(['l', 'p']); expect(tree[1].children!.map(child => [child.name.en, child.places.map(item => item.id)])).toEqual([['String', ['l']]]);
    expect(categoryChoices(tree, 'en').map(item => item.label)).toEqual(['Drums', 'Kites', 'Kites · String']);
  });
  it('finds places by a staff name in either language, and still by the built-in words', () => {
    const found = (query: string) => placesInCategoryNamed(all, query, own).map(item => item.id);
    expect(found('kit')).toEqual(['l', 'p']); expect(found('خيوط')).toEqual(['l']); expect(found('طبول')).toEqual(['l']); expect(found('toilets')).toEqual(['t']);
  });
});
