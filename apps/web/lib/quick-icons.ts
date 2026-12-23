// Owns: the pictures of the three quick buttons, as 24x24 stroke path data drawn for this app. Does not own: colour or size (components/quick/quick.css).
import type { QuickKind } from './quick-places';

export const QUICK_ICON_PATHS: Readonly<Record<QuickKind, string>> = {
  'toilet-men': 'M12 3.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8M8 9.5h8v5.5h-2v6h-4v-6H8z',
  'toilet-women': 'M12 3.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8M10 9.5h4l3 7h-3v4.5h-4V16.5H7z',
  prayer: 'M4 20v-7c0-3.5 4-5 8-9c4 4 8 5.5 8 9v7zM9.5 20v-4a2.5 2.5 0 0 1 5 0v4',
};
