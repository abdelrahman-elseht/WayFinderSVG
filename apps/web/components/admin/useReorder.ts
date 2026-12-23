'use client';
// Owns: putting a CMS list in another order: dragging an item's handle with the mouse or a finger, or moving it with the arrow keys on that handle,
// and the sentence a screen reader hears after a move. Up and down always work; left and right follow the reading direction, for tiles in a row.
// Does not own: the list, its markup or what a move changes: the caller gets "put this item where that one is". The handle needs `touch-action:none`.
// Tests: tests/integration/cms-categories-tab.test.tsx
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';

export function useReorder(ids: readonly string[], move: (id: string, overId: string) => void, { rtl, say }: { rtl: boolean; say: (id: string, position: number, total: number) => string }) {
  const [announcement, setAnnouncement] = useState('');
  const [dragging, setDragging] = useState<string | null>(null);
  const items = useRef(new Map<string, HTMLElement>()); const handles = useRef(new Map<string, HTMLButtonElement>());
  const latest = useRef({ ids, move, say }); latest.current = { ids, move, say };
  const focusNext = useRef<string | null>(null); const stop = useRef<() => void>(() => {});
  // A moved item may be taken out of the page and put back, which drops the focus.
  useLayoutEffect(() => { if (focusNext.current) { handles.current.get(focusNext.current)?.focus(); focusNext.current = null; } });
  useEffect(() => () => stop.current(), []);

  function step(id: string, overId: string) {
    const { ids: now, move: apply, say: text } = latest.current;
    const to = now.indexOf(overId);
    if (to < 0 || overId === id) return;
    apply(id, overId); setAnnouncement(text(id, to + 1, now.length));
  }
  function key(id: string, event: KeyboardEvent) {
    const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' ? (rtl ? 1 : -1) : event.key === 'ArrowRight' ? (rtl ? -1 : 1) : 0;
    if (!by) return;
    event.preventDefault(); focusNext.current = id;
    step(id, ids[ids.indexOf(id) + by]);
  }
  function drag(id: string, event: ReactPointerEvent) {
    if (event.button > 0) return;
    event.preventDefault(); handles.current.get(id)?.focus(); setDragging(id); stop.current();
    const follow = (moved: PointerEvent) => {
      const own = items.current.get(id)?.getBoundingClientRect(); if (!own) return;
      const { ids: now } = latest.current; const at = now.indexOf(id);
      for (const [other, to] of now.map((other, index) => [other, index] as const)) {
        const box = items.current.get(other)?.getBoundingClientRect();
        if (other === id || !box || moved.clientX < box.left || moved.clientX > box.right || moved.clientY < box.top || moved.clientY > box.bottom) continue;
        // Only past the middle of the other one, so two items of unequal size do not swap back and forth.
        const inRow = Math.abs(box.top - own.top) < box.height / 2;
        const past = inRow ? ((moved.clientX - (box.left + box.right) / 2) * (to > at ? 1 : -1) * (rtl ? -1 : 1)) : ((moved.clientY - (box.top + box.bottom) / 2) * (to > at ? 1 : -1));
        if (past > 0) { focusNext.current = id; step(id, other); }
        return;
      }
    };
    const end = () => { stop.current(); setDragging(null); };
    stop.current = () => { window.removeEventListener('pointermove', follow); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
    window.addEventListener('pointermove', follow); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  return {
    announcement,
    item: (id: string) => ({ ref: (node: HTMLElement | null) => { if (node) items.current.set(id, node); else items.current.delete(id); }, 'data-dragging': dragging === id ? '' : undefined }),
    handle: (id: string) => ({ ref: (node: HTMLButtonElement | null) => { if (node) handles.current.set(id, node); else handles.current.delete(id); }, onKeyDown: (event: KeyboardEvent) => key(id, event), onPointerDown: (event: ReactPointerEvent) => drag(id, event) }),
  };
}
