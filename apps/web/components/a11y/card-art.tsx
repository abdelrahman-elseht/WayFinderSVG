// Owns: the small picture on each choice card of the accessibility panel (before and after). Decorative: the card's words say the same.
// The colours are the picture's own (what the screen looks like before and after), so they are not theme tokens.
// Does not own: the cards (QuickActionsPanel.tsx) or the modes they show.
import type { ReactNode } from 'react';
import type { Language } from '@wayfinding/map-engine';
import type { CardId } from './cards-model';

const INK = '#0F2E63', BLUE = '#1A4D9C', PALE = '#C9D6EA';
const screen = (x: number, content: ReactNode, width = 112, fill = '#fff') => <g transform={`translate(${x} 12)`}><rect width={width} height={84} rx={9} fill={fill} stroke={INK} strokeWidth={3} />{content}</g>;
const bar = (x: number, y: number, width: number, height: number, fill: string) => <rect x={x} y={y} width={width} height={height} rx={4} fill={fill} />;
const arrow = (x: number, back = false) => <path d={back ? `M${x + 20} 54h-20m7-7l-7 7 7 7` : `M${x} 54h20m-7-7l7 7-7 7`} fill="none" stroke={BLUE} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />;
const word = (text: string, y: number, size: number, fill: string) => <text x={66} y={y} fontSize={size} fontWeight={700} fill={fill} textAnchor="middle">{text}</text>;
const path = (background: string, stroke: string) => <><rect x={8} y={8} width={116} height={68} rx={5} fill={background} /><path d="M22 62L54 28 108 46" fill="none" stroke={stroke} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" /></>;

const lift = (x: number) => <g transform={`translate(${x} 12)`}><rect width={56} height={84} rx={6} fill="#DDE3EA" stroke={INK} strokeWidth={3} /><path d="M28 3v78" stroke={INK} strokeWidth={2} /><path d="M17 36l-5 8h10zM39 48l-5-8h10z" fill={INK} /></g>;

function picture(id: CardId | 'more', language: Language, phone: boolean): { art: ReactNode; mirror?: boolean } {
  const ar = language === 'ar'; const library = ar ? 'مكتبة' : 'Library';
  /** Before and after: the order follows the reading direction. */
  const pair = (before: ReactNode, after: ReactNode, beforeFill = '#fff', afterFill = '#fff') => <>{screen(ar ? 208 : 12, before, 132, beforeFill)}{arrow(ar ? 166 : 166, ar)}{screen(ar ? 12 : 208, after, 132, afterFill)}</>;
  switch (id) {
    // A screen in the hand has no controls to move down: stairs give way to the lift.
    case 'wheelchair': if (phone) return { mirror: ar, art: <><path d="M74 92h22v-18h22v-18h22v-18h22" fill="none" stroke={PALE} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />{arrow(186)}{lift(230)}</> };
      return { mirror: ar, art: <>{screen(6, <>{bar(10, 10, 26, 12, BLUE)}{bar(42, 10, 26, 12, BLUE)}{bar(74, 10, 26, 12, BLUE)}{bar(10, 32, 92, 42, '#EEF2F8')}</>)}{arrow(130)}{screen(162, <>{bar(10, 10, 92, 36, '#EEF2F8')}{bar(8, 54, 30, 22, BLUE)}{bar(41, 54, 30, 22, BLUE)}{bar(74, 54, 30, 22, BLUE)}</>)}
      {lift(290)}</> };
    case 'pale': return { art: pair(word(library, 50, 27, '#C3CAD6'), <>{word(library, 50, 27, '#000')}<rect x={14} y={20} width={104} height={44} rx={6} fill="none" stroke="#000" strokeWidth={4} /></>) };
    case 'colours': return { art: pair(path('#8a9a5b', '#a8874a'), path('#F6E7A8', '#0059B3')) };
    case 'light': return { art: pair(word(library, 50, 27, INK), word(library, 50, 27, '#E8ECF2'), '#fff', '#17212B') };
    case 'sight': return { art: pair(word(library, 48, 14, INK), <>{word(library, 46, 30, '#FFE800')}<g transform="translate(46 56)" fill="none" stroke="#FFE800" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M2 7h6l8-6v18l-8-6H2z" fill="#FFE800" /><path d="M22 6q4 5 0 9M29 3q7 8 0 15" /></g></>, '#fff', '#000') };
    case 'hearing': return { art: screen(60, <>{bar(8, 8, 214, 22, '#EEF2F8')}<rect x={8} y={36} width={214} height={40} rx={7} fill="#00756b" />
      <text x={ar ? 180 : 62} y={64} fontSize={ar ? 22 : 24} fontWeight={700} fill="#fff" textAnchor={ar ? 'end' : 'start'} direction="ltr" style={{ unicodeBidi: 'plaintext' }}>{ar ? 'انعطف يمينًا' : 'Turn right'}</text>
      <path d={ar ? 'M192 68v-10q0-8 8-8h12m-6-6l6 6-6 6' : 'M24 68v-10q0-8 8-8h12m-6-6l6 6-6 6'} fill="none" stroke="#fff" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" /></>, 230) };
    case 'simple': return { mirror: ar, art: <>{screen(20, <>{[BLUE, '#D9A441', '#00756b', '#B5533C'].map((fill, i) => <g key={fill}>{bar(8 + i * 25, 8, 21, 12, fill)}</g>)}{bar(8, 26, 44, 24, PALE)}{bar(58, 26, 46, 24, '#F0D9A8')}{bar(8, 56, 28, 20, BLUE)}{bar(42, 56, 28, 20, PALE)}{bar(76, 56, 28, 20, '#D9A441')}</>)}{arrow(152)}{screen(194, <><path d="M20 24q34 2 40 14t30 6" fill="none" stroke="#00756b" strokeWidth={7} strokeLinecap="round" /><circle cx={92} cy={44} r={7} fill={INK} />{bar(8, 58, 96, 18, BLUE)}</>)}</> };
    case 'more': return { art: <g stroke={BLUE} strokeWidth={5} strokeLinecap="round">{[[24, 210], [54, 130], [84, 180]].map(([y, x]) => <g key={y}><path d={`M90 ${y}h170`} /><circle cx={x} cy={y} r={10} fill="#fff" /></g>)}</g> };
  }
}

export function CardArt({ id, language, phone = false }: { id: CardId | 'more'; language: Language; phone?: boolean }) {
  const { art, mirror } = picture(id, language, phone);
  return <span className="qa-art" aria-hidden="true"><svg viewBox="0 0 352 108" direction="ltr" focusable="false" style={mirror ? { transform: 'scaleX(-1)' } : undefined}>{art}</svg></span>;
}
