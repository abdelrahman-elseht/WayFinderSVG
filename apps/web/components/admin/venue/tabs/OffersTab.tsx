'use client';
// Owns: the "Offers" tab of the CMS (feature 8, T905). Not built yet: `ready: false` keeps it out of the CMS.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue.
import type { VenueTab } from '../venue-tab';

function Panel() { return null; }

export const offersTab: VenueTab = { id: 'offers', label: { en: 'Offers', ar: 'العروض' }, ready: false, sections: ['offers'], Panel };
