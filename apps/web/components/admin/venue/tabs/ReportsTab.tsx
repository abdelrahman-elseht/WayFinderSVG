'use client';
// Owns: the "Reports" tab of the CMS (feature 6, T604). Not built yet: `ready: false` keeps it out of the CMS.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue.
import type { VenueTab } from '../venue-tab';

function Panel() { return null; }

export const reportsTab: VenueTab = { id: 'reports', label: { en: 'Reports', ar: 'التقارير' }, ready: false, sections: [], Panel };
