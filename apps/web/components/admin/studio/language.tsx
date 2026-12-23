'use client';
// Owns: the one interface language of the step pages (Shops, Rooms) and the two ways a component says its words in it.
// Does not own: the switch (CmsEditor.tsx, components/language/LanguageSwitch.tsx). Content fields always stay English and Arabic side by side (Fields.tsx).
import { createContext, useContext, type ReactNode } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { Bi } from '../CmsFields';

/** The studio's switch, for a page that keeps its own header (Categories): the choice and how to change it. None outside the studio. */
export const StudioChoice = createContext<readonly [Language, (language: Language) => void] | null>(null);
const Context = createContext<Language | null>(null);
export const OneLanguage = ({ value, children }: { value: Language; children: ReactNode }) => <Context.Provider value={value}>{children}</Context.Provider>;

export type Say = (en: string, ar: string) => string;
export function useSay(): { language: Language; say: Say } {
  const language = useContext(Context) ?? 'en';
  return { language, say: (en, ar) => language === 'ar' ? ar : en };
}
/** For parts that pages with both languages on screen also use: one language inside a step page, both outside it. */
export function useLabel(): (en: string, ar: string) => ReactNode {
  const language = useContext(Context);
  return (en, ar) => language ? (language === 'ar' ? ar : en) : <Bi en={en} ar={ar} />;
}
