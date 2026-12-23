'use client';
// Owns: the end of the last step of a step page on the shared venue draft: what changed, what else Publish sends, problems, Publish and "Save for later", and the save state.
// Does not own: which words say what changed (the page) or saving itself (venue-cms.tsx).
import { stableText, type VenueSection } from '../../../lib/venue';
import { useSay } from '../studio/language';
import { Finish } from '../studio/Steps';
import { useVenueCms } from './venue-cms';

/** The other sections of the shared draft, by the pages staff know them from. */
const PAGE_OF: Partial<Record<VenueSection, [string, string]>> = { places: ['Shops', 'المحلات'], roomTags: ['Shops', 'المحلات'], settings: ['Settings', 'الإعدادات'], points: ['Points', 'النقاط'], retiredPointIds: ['Points', 'النقاط'], ads: ['Ads', 'الإعلانات'], offers: ['Offers', 'العروض'], categories: ['Categories', 'الفئات'] };
export const oneOf = (text: string, language: 'en' | 'ar') => text.split(' / ')[language === 'ar' ? 1 : 0] ?? text;

export function VenueFinish({ own, changed, hold }: { /** The sections this page's "You changed" already covers. */ own: readonly VenueSection[]; changed: readonly string[]; hold?: () => boolean }) {
  const venue = useVenueCms(); const { language, say } = useSay(); const { draft, published, problems } = venue;
  const others = [...new Set((Object.keys(PAGE_OF) as VenueSection[]).filter(section => !own.includes(section) && stableText(draft[section] ?? null) !== stableText(published[section] ?? null)).map(section => say(...PAGE_OF[section]!)))];
  const act = (run: () => Promise<boolean>) => { if (!hold?.()) void run(); };
  return <>
    <Finish say={say} testid="venue" changed={changed} unsaved={venue.unsaved} unpublished={venue.unpublished} busy={venue.busy} onPublish={() => act(venue.publish)} onSave={() => act(venue.save)}>
      {others.length > 0 && <p className="st-warn" data-testid="venue-others">{say(`Publish also sends your unpublished changes in: ${others.join(', ')}.`, `ينشر الزر أيضًا تغييراتك غير المنشورة في: ${others.join('، ')}.`)}</p>}
      {(problems.length > 0 || venue.error) && <div className="st-error" role="alert" data-testid="venue-problems">
        <p>{say('Nothing was saved or published. Fix this first:', 'لم يُحفظ أو يُنشر شيء. أصلح هذا أولًا:')}</p>
        <ul>{problems.length ? [...new Set(problems.map(problem => problem.message))].map(text => <li key={text} dir="auto">{text}</li>) : <li dir="auto">{venue.error}</li>}</ul>
      </div>}
    </Finish>
    <p className="st-status" role="status" aria-live="polite" data-testid="venue-status">{oneOf(venue.status, language)}</p>
    {venue.unsaved && <p className="st-help" data-testid="venue-unsaved">{say('Not saved yet.', 'لم يُحفظ بعد.')}</p>}
    {!venue.unsaved && venue.unpublished && <p className="st-help" data-testid="venue-unpublished">{say('Saved, not published yet.', 'محفوظ ولم يُنشر بعد.')}</p>}
  </>;
}
