// The panel's category tree (apps/web/lib/place-categories.ts): order, names, nothing lost, search by a category's name.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RoomCategory } from '@wayfinding/map-engine';
import { categoryTree, placesInGroupNamed } from '../../apps/web/lib/place-categories';
import { LAB_GROUPS } from '../../apps/web/lib/place-category-groups';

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


describe('the built-in lab groups (D-academy-4)', () => {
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
  });
  it('drops a group with no place on the list', () => {
    expect(categoryTree(labs.filter(room => room.id.startsWith('B03-02-')))[0].children!.map(child => child.name.en)).toEqual(['Engineering']);
    expect(categoryTree([place('l', 'laboratory')])[0].children).toBeUndefined();
  });
  it('finds a group\'s places by its name in either language, and not by a short piece', () => {
    for (const group of LAB_GROUPS) for (const query of [group.name.en, group.name.ar, group.name.en.slice(0, 6).toUpperCase()])
      expect(ids(placesInGroupNamed(labs, query)), query).toEqual([...group.places].sort());
    expect(ids(placesInGroupNamed(labs, 'تأهيل'))).toEqual([...LAB_GROUPS[0].places].sort());
    expect(placesInGroupNamed(labs, 'en')).toEqual([]);
  });
});
