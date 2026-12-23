// Owns: the pictures of the four quick buttons, as 24x24 stroke path data drawn for this app. Does not own: colour or size (components/quick/quick.css).
import type { QuickKind } from './quick-places';

const ARCH = 'M2 21v-8c0-2.8 3.2-3.8 4.75-6.5c1.55 2.700 4.75 3.700 4.75 6.5v8zM5 21v-3.5a1.75 1.75 0 0 1 3.5 0V21';
export const QUICK_ICON_PATHS: Readonly<Record<QuickKind, string>> = {
  'toilet-men': 'M12 3.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8M8 9.5h8v5.5h-2v6h-4v-6H8z',
  'toilet-women': 'M12 3.2a1.9 1.9 0 1 0 0 3.8a1.9 1.9 0 1 0 0-3.8M10 9.5h4l3 7h-3v4.5h-4V16.5H7z',
  // A small prayer arch with the toilet buttons' man or woman beside it.
  'prayer-men': `${ARCH}M18 4.8a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6M15 11h6v5h-1.5v5h-3v-5H15z`,
  'prayer-women': `${ARCH}M18 4.8a1.8 1.8 0 1 0 0 3.6a1.8 1.8 0 1 0 0-3.6M17 11h2l2.5 6H19v4h-2v-4h-2.5z`,
};
