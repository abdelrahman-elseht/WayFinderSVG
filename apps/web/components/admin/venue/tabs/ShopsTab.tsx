'use client';
// Owns: the "Shops" tab of the CMS (feature 4, T403). Not built yet: `ready: false` keeps it out of the CMS.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue.
import type { VenueTab } from '../venue-tab';

function Panel() { return null; }

export const shopsTab: VenueTab = { id: 'shops', label: { en: 'Shops', ar: 'المحلات' }, ready: false, sections: ['places', 'roomTags'], Panel };
