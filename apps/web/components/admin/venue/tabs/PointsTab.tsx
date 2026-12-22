'use client';
// Owns: the "Points" tab of the CMS (feature 2, T207). Not built yet: `ready: false` keeps it out of the CMS.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue.
import type { VenueTab } from '../venue-tab';

function Panel() { return null; }

export const pointsTab: VenueTab = { id: 'points', label: { en: 'Points', ar: 'النقاط' }, ready: false, sections: ['points', 'retiredPointIds'], Panel };
