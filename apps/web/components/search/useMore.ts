// Owns: whether a scrolling box has more below its bottom edge (`data-more` on it, for the soft fade in search.css).
// Does not own: the box, its contents or the look.
// Tests: tests/integration/place-panel.test.tsx
import { useCallback, useRef } from 'react';

export function useMore() {
  const stop = useRef<() => void>(() => {});
  return useCallback((box: HTMLElement | null) => {
    stop.current();
    if (!box) return;
    const check = () => { box.toggleAttribute('data-more', box.scrollHeight - box.scrollTop - box.clientHeight > 1); };
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    const inside = new MutationObserver(check);
    size?.observe(box); inside.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    box.addEventListener('scroll', check, { passive: true }); check();
    stop.current = () => { size?.disconnect(); inside.disconnect(); box.removeEventListener('scroll', check); };
  }, []);
}
