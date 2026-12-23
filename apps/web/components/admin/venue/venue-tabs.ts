// Owns: the list of venue tabs in the CMS, in the order they show. Every tab already has its line here: a feature edits only its own file in tabs/.
import type { VenueTab } from './venue-tab';
import { shopsTab } from './tabs/ShopsTab';
import { categoriesTab } from './tabs/CategoriesTab';
import { pointsTab } from './tabs/PointsTab';
import { adsTab } from './tabs/AdsTab';
import { closuresTab } from './tabs/ClosuresTab';
import { offersTab } from './tabs/OffersTab';
import { reportsTab } from './tabs/ReportsTab';
import { venueSettingsTab } from './tabs/VenueSettingsTab';

export const VENUE_CMS_TABS: readonly VenueTab[] = [shopsTab, categoriesTab, pointsTab, adsTab, closuresTab, offersTab, reportsTab, venueSettingsTab];
