'use client';
// Owns: the "Ads" tab of the CMS (feature 1 and 4, T411). Not built yet: `ready: false` keeps it out of the CMS.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue.
import type { VenueTab } from '../venue-tab';

function Panel() { return null; }

export const adsTab: VenueTab = { id: 'ads', label: { en: 'Ads', ar: 'الإعلانات' }, ready: false, sections: ['ads'], Panel };
