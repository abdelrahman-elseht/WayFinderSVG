'use client';
// Owns: where the visitor app fetches from after it is drawn. No provider (every visitor page) means the published addresses.
// The CMS preview provides one (components/admin/preview/PreviewApp.tsx, D169), which also switches off counting, idle ads and stored settings.
import { createContext, useContext } from 'react';

export type PageSource = {
  /** Used by the venue check in place of `fetch('/api/venue')`. */
  venueGet: typeof fetch;
  /** The address of a floor's bundle. */
  navigationUrl: (floorId: string, revision: string) => string;
};
const Context = createContext<PageSource | null>(null);
export const PageSourceProvider = Context.Provider;
export const usePageSource = () => useContext(Context);
