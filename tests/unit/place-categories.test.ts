// The panel's category tree (apps/web/lib/place-categories.ts): order, names, nothing lost, search by a category's name.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RoomCategory } from '@wayfinding/map-engine';
import { categoryChoices, categoryTree, placesInCategoryNamed } from '../../apps/web/lib/place-categories';
import { startList, type Choice } from '../../apps/web/components/admin/venue/categories/categories-model';
import { LAB_GROUPS } from '../../apps/web/lib/place-category-groups';
import { LIMITS } from '../../apps/web/lib/venue/check';
import { RECORD_ID } from '../../apps/web/lib/venue/ids';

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

describe('the built-in lab groups (D172)', () => {
  const rooms = ['GF', '01', '02'].flatMap(floor => (JSON.parse(readFileSync(`data/buildings/B03/${floor}.json`, 'utf8')) as { rooms: { id: string; category: RoomCategory }[] }).rooms);
  const labs = rooms.filter(room => room.category === 'laboratory');
  const grouped = LAB_GROUPS.flatMap(group => group.places);
  const ids = (list: readonly { id: string }[]) => list.map(item => item.id).sort();
  it('names only laboratories of the data, none twice, and leaves F-25 and F-32 to All', () => {
    for (const id of grouped) expect(rooms.find(room => room.id === id)?.category, id).toBe('laboratory');
    expect(new Set(grouped).size).toBe(grouped.length);
    expect(ids(labs.filter(room => !grouped.includes(room.id)))).toEqual(['B03-01-F-25', 'B03-01-F-32']);
    const [tree] = categoryTree(labs);
    expect(tree.children!.map(child => [child.name.en, child.name.ar, child.places.length])).toEqual([['Rehabilitation', 'التأهيل', 9], ['Computers and electronics', 'الحاسب والإلكترونيات', 5], ['Engineering', 'الهندسة', 4]]);
    expect(tree.places).toHaveLength(labs.length);
    for (const node of [...LAB_GROUPS]) { expect(node.id).toMatch(RECORD_ID); expect(Math.max(node.name.en.length, node.name.ar.length)).toBeLessThanOrEqual(LIMITS.name); }
  });
  it('drops a group with no place on the list, and gives way to a staff list', () => {
    const ground = categoryTree(labs.filter(room => room.id.startsWith('B03-02-')));
    expect(ground[0].children!.map(child => child.name.en)).toEqual(['Engineering']);
    expect(categoryTree([place('l', 'laboratory')])[0].children).toBeUndefined();
    const own = [{ id: 'mine', name: { en: 'Mine', ar: 'خاصتي' }, places: ids(labs), groups: [] }];
    expect(categoryTree(labs, own).map(node => [node.id, node.children])).toEqual([['mine', undefined]]);
    expect(placesInCategoryNamed(labs, 'Engineering', own)).toEqual([]);
  });
  it('finds a group\'s places by its name in either language', () => {
    for (const group of LAB_GROUPS) for (const query of [group.name.en, group.name.ar, group.name.en.slice(0, 6).toUpperCase()])
      expect(ids(placesInCategoryNamed(labs, query)), query).toEqual([...group.places].sort());
    expect(ids(placesInCategoryNamed(labs, 'تأهيل'))).toEqual([...LAB_GROUPS[0].places].sort());
    expect(placesInCategoryNamed(labs, 'labs')).toHaveLength(labs.length);
  });
});

it('the CMS starts from the same groups, so a first publish keeps them (D172)', () => {
  const labs = LAB_GROUPS.flatMap(group => group.places).map(id => place(id, 'laboratory'));
  const saved = startList(labs as unknown as Choice[]);
  expect(saved[0].groups.map(group => [group.id, group.places.length])).toEqual(LAB_GROUPS.map(group => [group.id, group.places.length]));
  expect(categoryTree(labs, saved)).toEqual(categoryTree(labs));
});
