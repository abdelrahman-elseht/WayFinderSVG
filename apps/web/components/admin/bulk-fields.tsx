'use client';
// Owns: how one CMS room field behaves for several rooms at once: it shows a value only when they all share it, holds what is typed, writes it only
// on "Apply to N rooms" (to the rooms selected then), and can take that back with Undo. Unapplied values survive a change of selection or of mode.
// Does not own: which fields exist or how each is stored (CmsEditor.tsx). A single room's field is written as it is typed.
// Tests: tests/integration/cms-bulk.test.tsx
import { useState, type ReactNode, type SetStateAction } from 'react';
import type { RoomContent } from '@wayfinding/map-engine';
import { Bi } from './CmsFields';

export const DIFFERENT = 'Different in each room / يختلف من غرفة لأخرى';

/** One field: what a room holds, and how a new value is written to a room. */
export type Field<T, P = T> = {
  name: string;
  get: (item: RoomContent) => T;
  apply: (item: RoomContent, value: P) => RoomContent;
  /** Undo: puts back what `before` had. Without it the old value is applied again. */
  restore?: (item: RoomContent, before: RoomContent) => RoomContent;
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
  /** Apply, Cancel and Undo, under the field. Nothing for a single room. */
  bar: ReactNode;
};

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export function shared<T>(values: T[]): { value: T | undefined; mixed: boolean } {
  const mixed = values.some(value => !same(value, values[0]));
  return { value: mixed ? undefined : values[0], mixed };
}

type Props = { bulk: boolean; ids: string[]; contents: RoomContent[]; setContents: (update: (items: RoomContent[]) => RoomContent[]) => void };

export function useBulkFields({ bulk, ids, contents, setContents }: Props) {
  // What is typed stays until Apply or Cancel, whatever is selected and also outside bulk mode. Undo belongs to the rooms it was applied to, so another selection drops it.
  const selection = bulk ? ids.join() : '';
  const [state, setState] = useState<{ selection: string; pending: Record<string, unknown>; undo: Record<string, RoomContent[]> }>({ selection, pending: {}, undo: {} });
  const own = state.selection === selection ? state : { selection, pending: state.pending, undo: {} };
  if (state !== own) setState(own);
  const items = contents.filter(item => ids.includes(item.id));
  const write = (targets: Set<string>, change: (item: RoomContent) => RoomContent) => setContents(all => all.map(item => targets.has(item.id) ? change(item) : item));

  const cancel = () => setState(previous => ({ ...previous, pending: {} }));
  function bind<T, P = T>(field: Field<T, P>, current: RoomContent): Bound<T, P> {
    if (!bulk) {
      return { value: field.get(current), mixed: false, pending: undefined, bar: null, change: next => write(new Set(ids), item => field.apply(item, typeof next === 'function' ? (next as (value: P | undefined) => P)(field.get(item) as unknown as P) : next as P)) };
    }
    const targets = items.filter(item => field.fits?.(item) ?? true);
    const both = shared(items.map(field.get));
    const pending = own.pending[field.name] as P | undefined;
    const before = own.undo[field.name];
    const set = (patch: (previous: typeof own) => Partial<typeof own>) => setState(previous => ({ ...previous, ...patch(previous) }));
    const without = <V,>(record: Record<string, V>) => { const { [field.name]: _gone, ...rest } = record; return rest; };
    const change = (next: SetStateAction<P | undefined>) => set(previous => {
      const value = typeof next === 'function' ? (next as (value: P | undefined) => P | undefined)(previous.pending[field.name] as P | undefined) : next;
      return { pending: value === undefined ? without(previous.pending) : { ...previous.pending, [field.name]: value } };
    });
    const problem = pending === undefined ? '' : field.invalid?.(pending) ?? '';
    const count = `${targets.length} ${targets.length === 1 ? 'room' : 'rooms'}`;
    const apply = () => {
      set(previous => ({ pending: without(previous.pending), undo: { ...previous.undo, [field.name]: targets } }));
      write(new Set(targets.map(item => item.id)), item => field.apply(item, pending as P));
    };
    const undo = () => {
      set(previous => ({ undo: without(previous.undo) }));
      write(new Set(before.map(item => item.id)), item => {
        const old = before.find(entry => entry.id === item.id)!;
        return field.restore ? field.restore(item, old) : field.apply(item, field.get(old) as unknown as P);
      });
    };
    const bar = pending !== undefined
      ? <div className="cms-bulk-bar">
        <button type="button" className="cms-bulk-apply" disabled={!targets.length || !!problem} onClick={apply}><Bi en={`Apply to ${count}`} ar={`تطبيق على ${targets.length}`} /></button>
        <button type="button" onClick={() => change(undefined)}><Bi en="Cancel" ar="إلغاء" /></button>
        {problem && <span className="cms-field-error" role="alert">{problem}</span>}
      </div>
      : before ? <div className="cms-bulk-bar" role="status"><span><Bi en={`Applied to ${before.length} ${before.length === 1 ? 'room' : 'rooms'}`} ar={`طُبِّق على ${before.length}`} /></span><button type="button" onClick={undo}><Bi en="Undo" ar="تراجع" /></button></div>
        : null;
    const value = pending === undefined ? both.value : pending as unknown as T;
    return { value, mixed: pending === undefined && both.mixed, pending, change, bar };
  };
  return { bind, pending: Object.keys(own.pending).length > 0, cancel };
}
