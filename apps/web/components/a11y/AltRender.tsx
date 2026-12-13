// Owns: showing one text as Braille cells and / or sign pictures. Lazy chunk (fetched when the first option turns on) with braille.ts, sign-tokens.ts and alt-text.css.
// Conversion runs in useMemo keyed on text and language, so it repeats only when the step changes, never per frame.
// Accessibility contract: the real text always stays visible (smaller above the sign pictures when signs are on); Braille cells and sign pictures are aria-hidden
// so screen readers and a Braille display read the real text. Arabic Braille is written left to right, so the Braille line is always dir="ltr".
// Does not own: the option state (a11y-store.ts) or the switch (AltText.tsx).
import { useEffect, useMemo, useState } from 'react';
import type { Language } from '@wayfinding/map-engine';
import './alt-text.css';
import { toBraille } from './braille';
import { loadSignManifest, signTokens, type SignManifest } from './sign-tokens';

export default function AltRender({ text, language, braille, signs }: { text: string; language: Language; braille: boolean; signs: boolean }) {
  const [manifest, setManifest] = useState<SignManifest | null>(null);
  useEffect(() => { if (!signs || manifest) return; let live = true; loadSignManifest().then(value => { if (live) setManifest(value); }, () => undefined); return () => { live = false; }; }, [signs, manifest]);
  const cells = useMemo(() => braille ? toBraille(text, language).text : '', [braille, text, language]);
  const pictures = useMemo(() => signs && manifest ? signTokens(text, language, manifest).tokens : null, [signs, manifest, text, language]);
  return <>
    {pictures ? <span className="alt-source">{text}</span> : text}
    {pictures && <span className="alt-signs" aria-hidden="true" data-testid="alt-signs">{pictures.map((token, i) => token.kind === 'gap' ? <i key={i} className="alt-gap" />
      : token.kind === 'text' ? <b key={i} className="alt-char">{token.ch}</b>
      : <img key={i} src={token.src} alt="" width={96} height={96} decoding="async" loading="lazy" data-kind={token.kind} />)}</span>}
    {braille && <span className="alt-braille" dir="ltr" translate="no" aria-hidden="true" data-testid="alt-braille">{cells}</span>}
  </>;
}
