'use client';
// Owns: the "Closures" tab of the CMS (feature 7, T806). Not built yet: `ready: false` keeps it out of the CMS.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue.
import type { VenueTab } from '../venue-tab';

function Panel() { return null; }

export const closuresTab: VenueTab = { id: 'closures', label: { en: 'Closures', ar: 'الإغلاقات' }, ready: false, sections: ['closures'], Panel };
