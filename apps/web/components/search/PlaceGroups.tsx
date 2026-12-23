// Owns: a grid of places, or one grid per floor under its name.
// Does not own: a place's row or the grouping and its order (PlacePanel.tsx).
import type { ReactNode } from 'react';

export interface FloorGroup<T> { id: string; /** null: no heading. */ name: string | null; places: readonly T[] }

export function PlaceGroups<T>({ groups, row }: { groups: readonly FloorGroup<T>[]; row: (place: T) => ReactNode }) {
  return <>{groups.map(group => <section key={group.id} className="place-group">
    {group.name && <h3 className="place-floor">{group.name}</h3>}
    <div className="place-grid">{group.places.map(row)}</div>
  </section>)}</>;
}
