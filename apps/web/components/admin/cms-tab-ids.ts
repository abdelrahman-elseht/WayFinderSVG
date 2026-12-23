// Owns: the ids of the CMS tabs and the check for a `?tab=` value. Plain module (no 'use client') so the server page can call it too.
// 'home' is the first page (home/HomePage.tsx). The next three are the Content studio's own (CmsEditor.tsx). The venue tabs (D064) each have one file in venue/tabs and show only once that file says `ready`.
export type VenueTabId = 'venue' | 'points' | 'shops' | 'categories' | 'ads' | 'closures' | 'offers' | 'reports';
export type CmsTabId = 'home' | 'rooms' | 'colours' | 'kiosk' | VenueTabId;
export const VENUE_TABS: VenueTabId[] = ['shops', 'categories', 'points', 'ads', 'closures', 'offers', 'reports', 'venue'];
export const CMS_TABS: CmsTabId[] = ['home', 'rooms', 'colours', 'kiosk', ...VENUE_TABS];
export const isCmsTab = (value: unknown): value is CmsTabId => typeof value === 'string' && (CMS_TABS as string[]).includes(value);
export const isVenueTab = (value: CmsTabId): value is VenueTabId => (VENUE_TABS as string[]).includes(value);
export const tabButtonId = (id: CmsTabId) => `cms-tab-${id}`;
export const tabPanelId = (id: CmsTabId) => `cms-panel-${id}`;
