'use client';
// Owns: choosing places for a category or group: a search box and every place under its floor, each with its small picture and a tick.
// Does not own: the places (categories-model.ts), the picture (components/search/PlaceThumb.tsx) or the category that gets them (../tabs/CategoriesTab.tsx).
// Tests: tests/integration/cms-categories-tab.test.tsx
import { useState } from 'react';
import type { Language, Room } from '@wayfinding/map-engine';
import { VENUE_FLOORS, type VenueFloorId } from '../../../../lib/venue';
import { PlaceThumb } from '../../../search/PlaceThumb';
import { FLOOR_NAMES } from '../tabs/PointsTab';
import type { PlaceDrawing } from '../venue-cms';
import type { Choice } from './categories-model';

export function ChoiceThumb({ choice, drawing }: { choice: Choice; drawing?: PlaceDrawing }) {
  return <PlaceThumb place={choice.thumb} content={choice.content} floorRooms={(drawing?.rooms[choice.floorId] ?? []) as unknown as Room[]} />;
}

export function PlacePicker({ language, choices, chosen, locked, drawing, onChange }: {
  language: Language; choices: readonly Choice[]; chosen: ReadonlySet<string>;
  /** Ticked already from elsewhere (a group of this category), with the words that say where. */ locked?: ReadonlyMap<string, string>;
  drawing?: PlaceDrawing; onChange: (id: string, on: boolean) => void;
}) {
  const say = (en: string, ar: string) => language === 'ar' ? ar : en;
  const [query, setQuery] = useState(''); const wanted = query.trim().toLocaleLowerCase();
  const found = choices.filter(choice => [choice.code, choice.name.en, choice.name.ar].some(text => text.toLocaleLowerCase().includes(wanted)));
  return <div className="cg-picker" data-testid="category-picker">
    <input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={say('Search places', 'ابحث عن مكان')} placeholder={say('Search places', 'ابحث عن مكان')} />
    <div className="cg-choices">
      {VENUE_FLOORS.map((floor: VenueFloorId) => {
        const here = found.filter(choice => choice.floorId === floor);
        return here.length > 0 && <fieldset key={floor}><legend>{FLOOR_NAMES[floor][language]}</legend>
          {here.map(choice => <label key={choice.id} className="cg-choice">
            <input type="checkbox" data-testid={`category-place-${choice.id}`} checked={chosen.has(choice.id) || !!locked?.has(choice.id)} disabled={!!locked?.has(choice.id) && !chosen.has(choice.id)} onChange={event => onChange(choice.id, event.target.checked)} />
            <ChoiceThumb choice={choice} drawing={drawing} />
            <span className="cg-text"><strong dir="auto">{choice.name[language] || choice.name.en || choice.name.ar}</strong><small><bdi>{choice.code}</bdi>{locked?.has(choice.id) && <> {locked.get(choice.id)}</>}</small></span>
          </label>)}
        </fieldset>;
      })}
      {!found.length && <p className="cg-help">{say('No place matches.', 'لا يوجد مكان مطابق.')}</p>}
    </div>
  </div>;
}
