// Owns: the ids of the CMS tabs and the check for a `?tab=` value. Plain module (no 'use client') so the server page can call it too.
export type CmsTabId = 'rooms' | 'colours' | 'kiosk';
export const CMS_TABS: CmsTabId[] = ['rooms', 'colours', 'kiosk'];
export const isCmsTab = (value: unknown): value is CmsTabId => typeof value === 'string' && (CMS_TABS as string[]).includes(value);
export const tabButtonId = (id: CmsTabId) => `cms-tab-${id}`;
export const tabPanelId = (id: CmsTabId) => `cms-panel-${id}`;
