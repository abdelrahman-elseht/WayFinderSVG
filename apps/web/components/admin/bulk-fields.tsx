'use client';
// Owns: how room fields behave for several rooms at once: each shows a value only when all of them share it and holds what is typed; nothing is written
// until "Change N rooms" writes every typed field to the rooms selected then, in one go, and that can be taken back with Undo. Typed values survive a
// change of selection or of mode. A single room's field is written as it is typed.
// Does not own: which fields exist or how each is stored (rooms/room-fields.ts), or the switches and buttons (rooms/RoomsPage.tsx).
// Tests: tests/integration/cms-bulk.test.tsx
import { useRef, useState, type SetStateAction } from 'react';
import type { RoomContent } from '@wayfinding/map-engine';

/** One field: what a room holds, and how a new value is written to a room. */
export type Field<T, P = T> = {
  name: string;
  get: (item: RoomContent) => T;
  apply: (item: RoomContent, value: P) => RoomContent;
  /** Rooms this field cannot be written to (a transcript needs a video). */
  fits?: (item: RoomContent) => boolean;
  /** Why the typed value cannot be applied. */
  invalid?: (value: P) => string;
};
export type Bound<T, P = T> = {
  /** What to show: the typed value, else what the rooms share, else nothing. */
  value: T | undefined;
  /** The rooms differ and nothing is typed yet. */
  mixed: boolean;
  pending: P | undefined;
  change: (next: SetStateAction<P | undefined>) => void;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export function shared<T>(values: T[]): { value: T | undefined; mixed: boolean } {
  const mixed = values.some(value => !same(value, values[0]));
  return { value: mixed ? undefined : values[0], mixed };
}

type Props = { bulk: boolean; ids: string[]; contents: RoomContent[]; setContents: (update: (items: RoomContent[]) => RoomContent[]) => void };
type State = { selection: string; pending: Record<string, unknown>; undo: RoomContent[] | null };

export function useBulkFields({ bulk, ids, contents, setContents }: Props) {
  // What is typed stays until it is applied or switched off, whatever is selected and also outside bulk mode. Undo belongs to the rooms it was applied to, so another selection drops it.
  const selection = bulk ? ids.join() : '';
  const [state, setState] = useState<State>({ selection, pending: {}, undo: null });
  const own = state.selection === selection ? state : { selection, pending: state.pending, undo: null };
  if (state !== own) setState(own);
  const items = contents.filter(item => ids.includes(item.id));
  // The fields in the order the page binds them: a video is written before the transcript that needs it.
  const fields = useRef(new Map<string, Field<unknown, unknown>>());

  function bind<T, P = T>(field: Field<T, P>, current: RoomContent): Bound<T, P> {
    fields.current.set(field.name, field as unknown as Field<unknown, unknown>);
    if (!bulk) {
      const targets = new Set(ids);
      return { value: field.get(current), mixed: false, pending: undefined, change: next => setContents(all => all.map(item => targets.has(item.id) ? field.apply(item, typeof next === 'function' ? (next as (value: P | undefined) => P)(field.get(item) as unknown as P) : next as P) : item)) };
    }
    const both = shared(items.map(field.get));
    const pending = own.pending[field.name] as P | undefined;
    const change = (next: SetStateAction<P | undefined>) => setState(previous => {
      const value = typeof next === 'function' ? (next as (value: P | undefined) => P | undefined)(previous.pending[field.name] as P | undefined) : next;
      const { [field.name]: _gone, ...rest } = previous.pending;
      return { ...previous, pending: value === undefined ? rest : { ...previous.pending, [field.name]: value } };
    });
    return { value: pending === undefined ? both.value : pending as unknown as T, mixed: pending === undefined && both.mixed, pending, change };
  }

  const names = Object.keys(own.pending);
  const problem = names.map(name => fields.current.get(name)?.invalid?.(own.pending[name])).find(Boolean) ?? '';
  function apply() {
    const targets = new Set(ids); const typed = own.pending;
    setState(previous => ({ ...previous, pending: {}, undo: items }));
    setContents(all => all.map(item => {
      if (!targets.has(item.id)) return item;
      let next = item;
      for (const [name, field] of fields.current) if (name in typed && (field.fits?.(next) ?? true)) next = field.apply(next, typed[name]);
      return next;
    }));
  }
  function undo() {
    const before = new Map((own.undo ?? []).map(item => [item.id, item]));
    setState(previous => ({ ...previous, undo: null }));
    setContents(all => all.map(item => before.get(item.id) ?? item));
  }
  /** Forgets what was typed: for the named fields, or for all of them. */
  const cancel = (only?: readonly string[]) => setState(previous => ({ ...previous, pending: only ? Object.fromEntries(Object.entries(previous.pending).filter(([name]) => !only.includes(name))) : {} }));
  return { bind, names, pending: names.length > 0, problem, apply, undo, applied: own.undo?.length ?? 0, cancel };
}
