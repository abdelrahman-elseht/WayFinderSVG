'use client';
// Owns: the switch that lets one shop show offers (S14), in the Shops tab and beside each offer. Off hides its offers and keeps them. The app has no rule of its own about paying shops.
import { useLabel } from '../../studio/language';
import { useVenueCms } from '../venue-cms';
import { withOffersAllowed } from './offers-model';

export function OffersSwitch({ roomId }: { roomId: string }) {
  const { draft, edit } = useVenueCms(); const label = useLabel();
  return <label className="venue-switch"><input type="checkbox" role="switch" checked={!!draft.roomTags[roomId]?.offers} data-testid="offers-allowed" onChange={event => { const allowed = event.target.checked; edit('roomTags', current => withOffersAllowed(current, roomId, allowed)); }} /><span>{label('This shop may show offers', 'مسموح لهذا المحل بعرض العروض')}</span></label>;
}
