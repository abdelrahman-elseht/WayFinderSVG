// Owns: the shape of one venue tab in the CMS. Types only.
// To build a feature's tab, edit its own file in tabs/: set `ready: true` and return the panel. Nothing else in the CMS has to change.
import type { ComponentType } from 'react';
import type { VenueSection } from '../../../lib/venue';
import type { VenueTabId } from '../cms-tab-ids';

export type VenueTab = {
  id: VenueTabId;
  label: { en: string; ar: string };
  /** false hides the tab completely. */
  ready: boolean;
  /** Sections this tab edits: publish problems in them put a mark on the tab. */
  sections: (VenueSection | 'closures')[];
  /** Mounted on first open and then kept, so switching tabs loses nothing. Reads and edits the draft with useVenueCms(). */
  /** True when the tab has its own Publish and Save buttons, so the studio bar shows none. */
  ownActions?: boolean;
  /** True for a page drawn as numbered steps: it fills the frame and shows one interface language. */
  steps?: boolean;
  Panel: ComponentType<{ /** True when the studio holds saving back. */ hold?: () => boolean; /** False while another page is open. */ shown?: boolean; /** An item to open, asked for by Home. A new object each time it is asked. */ target?: { id: string }; onCategories?: () => void }>;
};
