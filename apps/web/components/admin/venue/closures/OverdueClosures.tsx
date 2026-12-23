'use client';
// Owns: the reminder on every CMS tab that a closure should have ended (plan, section 11, behaviour 2). It stays until staff reopen it or choose a new day.
import { isOverdue } from '../../../../lib/venue/days';
import { useLabel } from '../../studio/language';
import { useVenueCms } from '../venue-cms';
import { useVenueToday } from './use-closures';
import './closures-tab.css';

export function OverdueClosures({ onOpen }: { onOpen: () => void }) {
  const { closures } = useVenueCms(); const today = useVenueToday();
  const label = useLabel();
  const count = closures.filter(closure => isOverdue(closure, today)).length;
  if (!count) return null;
  return <div className="closures-overdue" role="status" data-testid="closures-overdue">
    <p>{label(`${count === 1 ? '1 closure is' : `${count} closures are`} past the expected day and still closed. Reopen, or choose a new day.`, `${count === 1 ? 'إغلاق واحد فات' : `${count} إغلاقات فات`} موعد انتهائه وما زال مغلقًا. أعد الفتح أو اختر يومًا جديدًا.`)}</p>
    <button type="button" onClick={onOpen}>{label('See closures', 'عرض الإغلاقات')}</button>
  </div>;
}
