'use client';
// Owns: the full-screen dialog around the preview (D169): the bar (shape, back, publish), the visitor page in a same-origin frame at the true pixel size of the
// chosen shape and scaled to fit, and handing unsaved map path graphs to it. Does not own: the page in the frame (PreviewApp.tsx) or publishing.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PREVIEW_CLOSE, PREVIEW_GRAPHS, PREVIEW_READY } from './messages';
import type { PreviewGraphs } from '../../../lib/preview-data';
import './visitor-preview.css';

export const SHAPES = [
  { id: 'kiosk', width: 1080, height: 1920, en: 'Kiosk upright', ar: 'كشك رأسي' },
  { id: 'wide', width: 1920, height: 1080, en: 'Wide', ar: 'شاشة عريضة' },
  { id: 'phone', width: 390, height: 844, en: 'Phone', ar: 'هاتف' },
] as const;
type Props = { floorId: string; language: 'en' | 'ar'; graphs?: PreviewGraphs; onClose(): void; onPublish?(): void; publishing?: boolean };

export function VisitorPreview({ floorId, language, graphs, onClose, onPublish, publishing }: Props) {
  const say = (en: string, ar: string) => language === 'ar' ? ar : en;
  const [shape, setShape] = useState<(typeof SHAPES)[number]>(() => SHAPES[window.innerWidth > window.innerHeight ? 1 : 0]) // the shape that is largest here;
  const [scale, setScale] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const latest = useRef({ graphs, onClose }); latest.current = { graphs, onClose };

  // Everything behind the dialog is out of reach while it is open; focus goes back to where it was.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const behind = [...document.body.children].filter((node): node is HTMLElement => node instanceof HTMLElement && node !== box.current && !node.inert);
    for (const node of behind) node.inert = true;
    const overflow = document.body.style.overflow; document.body.style.overflow = 'hidden';
    back.current?.focus();
    return () => { for (const node of behind) node.inert = false; document.body.style.overflow = overflow; if (opener?.isConnected) opener.focus(); };
  }, []);
  useEffect(() => {
    const keys = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); latest.current.onClose(); } };
    const messages = (event: MessageEvent) => {
      const page = frame.current?.contentWindow;
      if (!page || event.source !== page || event.origin !== window.location.origin) return;
      if (event.data?.type === PREVIEW_READY) page.postMessage({ type: PREVIEW_GRAPHS, graphs: latest.current.graphs ?? {} }, window.location.origin);
      if (event.data?.type === PREVIEW_CLOSE) latest.current.onClose();
    };
    document.addEventListener('keydown', keys); window.addEventListener('message', messages);
    return () => { document.removeEventListener('keydown', keys); window.removeEventListener('message', messages); };
  }, []);
  useLayoutEffect(() => {
    const room = stage.current!;
    const fit = () => setScale(Math.min(1, room.clientWidth / shape.width || 1, room.clientHeight / shape.height || 1));
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit); observer.observe(room);
    return () => observer.disconnect();
  }, [shape]);

  return createPortal(<div ref={box} className="vp" role="dialog" aria-modal="true" aria-labelledby="vp-title" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    <header className="vp-bar">
      <h2 id="vp-title">{say('Preview of everything not published yet', 'معاينة لكل ما لم يُنشر بعد')}</h2>
      <div className="vp-shapes" role="group" aria-label={say('Screen shape', 'شكل الشاشة')}>
        {SHAPES.map(item => <button key={item.id} type="button" aria-pressed={item === shape} data-testid={`preview-shape-${item.id}`} onClick={() => setShape(item)}>{say(item.en, item.ar)} <span dir="ltr">{item.width}×{item.height}</span></button>)}
      </div>
      <div className="vp-actions">
        <button ref={back} type="button" onClick={onClose} data-testid="preview-back">{say('Back to editing', 'العودة إلى التعديل')}</button>
        {onPublish && <button type="button" className="vp-publish" disabled={publishing} onClick={onPublish} data-testid="preview-publish">{say('Publish this page', 'انشر هذه الصفحة')}</button>}
      </div>
    </header>
    <div className="vp-stage" ref={stage}>
      <div className="vp-fit" style={{ width: shape.width * scale, height: shape.height * scale }}>
        <iframe key={shape.id} ref={frame} data-testid="preview-frame" title={say('What visitors will see', 'ما سيراه الزوار')} src={`/cms/preview?floor=${encodeURIComponent(floorId)}&shape=${shape.id}`}
          width={shape.width} height={shape.height} style={{ transform: `scale(${scale})` }} />
      </div>
    </div>
  </div>, document.body);
}
