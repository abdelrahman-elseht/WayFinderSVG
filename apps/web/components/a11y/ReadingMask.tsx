// Owns: the reading focus mask and the reading guide line. The mask is two fixed blocks (above and below a sharp band) that blur and dim what
// is behind them; the guide is one thin fixed line. Position changes are CSS transforms written from one passive pointermove listener
// through requestAnimationFrame, so nothing re-renders and no layout or paint work happens per move. Lazy: fetched when either option is first on.
// Does not own: the settings (a11y-store.ts) or the toggles (sections.tsx). Overlays never take pointer events except the small drag handle.
// Tests: tests/integration/a11y-quick-actions.test.tsx
import { useEffect, useRef } from 'react';
import { GripHorizontal } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import './a11y-panel.css';
import { MASK_HEIGHTS, qaScale } from './settings-model';
import { a11yStrings } from './strings';

const KEY_STEP = 40;

export default function ReadingMask({ mask, guide, heightIndex, language }: { mask: boolean; guide: boolean; heightIndex: number; language: Language }) {
  const top = useRef<HTMLDivElement>(null), bottom = useRef<HTMLDivElement>(null), band = useRef<HTMLDivElement>(null), line = useRef<HTMLDivElement>(null), handle = useRef<HTMLButtonElement>(null);
  const state = useRef({ y: typeof window === 'undefined' ? 400 : window.innerHeight / 2, frame: 0, height: 0 });
  const write = useRef(() => {});
  write.current = () => {
    const s = state.current; s.frame = 0;
    const vh = window.innerHeight, h = s.height, y = Math.min(vh - h / 2, Math.max(h / 2, s.y));
    if (top.current) top.current.style.transform = `translate3d(0,${Math.round(y - h / 2 - vh)}px,0)`;
    if (bottom.current) bottom.current.style.transform = `translate3d(0,${Math.round(y + h / 2)}px,0)`;
    if (band.current) band.current.style.transform = `translate3d(0,${Math.round(y - h / 2)}px,0)`;
    if (handle.current) handle.current.setAttribute('aria-valuenow', String(Math.round((y - h / 2) / Math.max(1, vh - h) * 100)));
    if (line.current) line.current.style.transform = `translate3d(0,${Math.round(s.y)}px,0)`;
  };
  const schedule = () => { const s = state.current; if (!s.frame) s.frame = requestAnimationFrame(() => write.current()); };
  useEffect(() => { const h = MASK_HEIGHTS[heightIndex] * qaScale(window.innerWidth); state.current.height = h; if (band.current) band.current.style.height = `${h}px`; write.current(); }, [heightIndex, mask]);
  useEffect(() => {
    const move = (event: PointerEvent) => { state.current.y = event.clientY; schedule(); };
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('resize', schedule); cancelAnimationFrame(state.current.frame); state.current.frame = 0; };
  }, []);
  const x = a11yStrings[language];
  return <>
    {mask && <>
      <div ref={top} className="qa-mask qa-mask-top" aria-hidden="true" data-testid="mask-top" />
      <div ref={bottom} className="qa-mask qa-mask-bottom" aria-hidden="true" data-testid="mask-bottom" />
      <div ref={band} className="qa-mask-band" data-testid="mask-band">
        <button ref={handle} type="button" className="qa-mask-handle" role="slider" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={50} aria-label={x.maskHandle}
          onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); }}
          onKeyDown={event => {
            const delta = event.key === 'ArrowDown' ? KEY_STEP : event.key === 'ArrowUp' ? -KEY_STEP : 0;
            if (!delta) return; event.preventDefault(); state.current.y += delta; schedule();
          }}><GripHorizontal size={28} aria-hidden="true" /></button>
      </div>
    </>}
    {guide && <div ref={line} className="qa-guide" aria-hidden="true" data-testid="guide-line" />}
  </>;
}
