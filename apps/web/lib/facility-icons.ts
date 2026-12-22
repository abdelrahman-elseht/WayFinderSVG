// Owns: one small picture per kind of point, as 24x24 path data, for the map marker (canvas), the point card and the CMS. Drawn for this app.
// Does not own: colours or sizes (each user picks its own).
import type { FacilityType } from './venue';

export type PointIcon = FacilityType | 'place';
/** What staff read in the CMS. */
export const FACILITY_NAMES: Record<FacilityType, { en: string; ar: string }> = {
  atm: { en: 'ATM', ar: 'صراف آلي' }, exit: { en: 'Exit', ar: 'مخرج' }, security: { en: 'Security', ar: 'الأمن' }, info: { en: 'Information', ar: 'الاستعلامات' },
  'toilet-men': { en: 'Toilet, men', ar: 'دورة مياه رجال' }, 'toilet-women': { en: 'Toilet, women', ar: 'دورة مياه سيدات' }, prayer: { en: 'Prayer room', ar: 'مصلى' },
};
/** Stroke paths, 2 units wide, round caps and joins, no fill. */
export const POINT_ICON_PATHS: Readonly<Record<PointIcon, string>> = {
  atm: 'M3 7h18v10H3zM12 9.8a2.2 2.2 0 1 0 0 4.4a2.2 2.2 0 1 0 0-4.4M6.2 12h.01M17.8 12h.01',
  exit: 'M10 4H5v16h5M9.5 12H20M16 8l4 4l-4 4',
  security: 'M12 3l7.5 3v5.5c0 4.6-3 7.8-7.5 9.5c-4.5-1.7-7.5-4.9-7.5-9.5V6zM8.7 12l2.4 2.4l4.2-4.6',
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v5.5M12 7.5h.01',
  'toilet-men': 'M12 3.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8M8 9.5h8v5.5h-2v6h-4v-6H8z',
  'toilet-women': 'M12 3.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8M10 9.5h4l3 7h-3v4.5h-4V16.5H7z',
  prayer: 'M4 20v-7c0-3.5 4-5 8-9c4 4 8 5.5 8 9v7zM9.5 20v-4a2.5 2.5 0 0 1 5 0v4',
  place: 'M12 21c-4-4.5-6.5-7.700-6.5-11a6.5 6.5 0 0 1 13 0c0 3.300-2.5 6.5-6.5 11M12 8a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
};
