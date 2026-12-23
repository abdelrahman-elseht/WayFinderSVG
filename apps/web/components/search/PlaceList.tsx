'use client';
// Owns: the places of one category: its own categories as a row of pressed buttons ("All" first) when it has them, and the places' grid, grouped
// under a floor heading when more than one floor is shown. Every category's panel stays in the page, hidden unless chosen.
// Does not own: a place's row (the caller's `row`), the choice of category (CategoryList.tsx), the floors (PlacePanel.tsx) or the tree.
// Tests: tests/integration/place-panel.test.tsx
import { useState, type ReactNode } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { CategoryNode } from '../../lib/place-categories';
import { PlaceGroups, type FloorGroup } from './PlaceGroups';
import { rowKeys } from './useRoving';

export function PlaceList<T>({ language, node, shown, group, row }: { language: Language; node: CategoryNode<T>; shown: boolean; group: (places: readonly T[]) => FloorGroup<T>[]; row: (place: T, shown: boolean) => ReactNode }) {
  const [child, setChild] = useState<string | null>(null);
  const picked = node.children?.find(item => item.id === child);
  const choices = [{ id: null, label: t(language, 'allChoices') }, ...(node.children ?? []).map(item => ({ id: item.id as string | null, label: item.name[language] }))];
  const at = picked ? choices.findIndex(item => item.id === picked.id) : 0;
  return <div className="cat-panel" data-category={node.id} hidden={!shown}>
    {node.children?.length ? <div className="cat-children" role="group" aria-label={node.name[language]} onKeyDown={rowKeys(language, at, index => setChild(choices[index].id))}>
      {choices.map((item, index) => <button key={item.id ?? 'all'} type="button" data-choice="" aria-pressed={index === at} tabIndex={index === at ? 0 : -1} onClick={() => setChild(item.id)}>{item.label}</button>)}
    </div> : null}
    <PlaceGroups groups={group(picked?.places ?? node.places)} row={place => row(place, shown)} />
  </div>;
}
