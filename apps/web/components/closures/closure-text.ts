// Owns: every sentence a visitor reads or hears about a closure (feature 7), in both languages.
// Does not own: when one shows (WayfindingApp.tsx, lib/closure-status.ts) or lift and escalator steps on a route (packages/i18n).
import type { Language, Localized } from '@wayfinding/map-engine';
import type { LandingName } from '../../lib/landing-names';
import type { PublicClosure } from '../../lib/venue';

/** What a new closure says until staff type something else. */
export const DEFAULT_REASON: Localized = { en: 'Maintenance', ar: 'صيانة' };

const words = {
  en: {
    unavailable: 'Not available now because of {reason}', detour: 'Another way, because of {reason}', justClosed: 'Part of your route has just closed because of {reason}.',
    left: 'The left lift is closed, use the right one.', right: 'The right lift is closed, use the left one.', named: '{name} is closed.',
    liftClosed: 'The lift is closed because of {reason}. You chose the lift only, so there is no way there now.', noLift: 'No lift route to this place is mapped. The escalator is not used while the wheelchair choice is on.',
    newRoute: 'Show the new route', instead: 'Similar places you can reach now', looking: 'Looking for similar places…', seeSimilar: 'Similar places', cancel: 'Cancel', close: 'Close',
  },
  ar: {
    unavailable: 'غير متاح دلوقتي بسبب {reason}', detour: 'طريق تاني بسبب {reason}', justClosed: 'جزء من طريقك اتقفل دلوقتي بسبب {reason}.',
    left: 'المصعد الأيسر مقفول، استخدم الأيمن.', right: 'المصعد الأيمن مقفول، استخدم الأيسر.', named: '{name} مقفول.',
    liftClosed: 'المصعد مقفول بسبب {reason}. اخترت المصعد فقط، فمفيش طريق دلوقتي.', noLift: 'مفيش طريق بالمصعد مرسوم للمكان ده. السلم المتحرك مش بيتستخدم طول ما اختيار الكرسي المتحرك شغال.',
    newRoute: 'ورّيني الطريق الجديد', instead: 'أماكن شبهه تقدر توصلها دلوقتي', looking: 'بندوّر على أماكن شبهه…', seeSimilar: 'أماكن شبهه', cancel: 'إلغاء', close: 'إغلاق',
  },
} satisfies Record<Language, Record<string, string>>;

export const closureWords = (language: Language) => words[language];
/** Staff's own words as typed; the default reads as part of the sentence. */
const reasonOf = (closure: Pick<PublicClosure, 'reason'>, language: Language) => {
  const typed = closure.reason[language].trim();
  return !typed || typed === DEFAULT_REASON[language] ? DEFAULT_REASON[language].toLowerCase() : typed;
};
export const closureSentence = (key: 'unavailable' | 'detour' | 'justClosed' | 'liftClosed', closure: Pick<PublicClosure, 'reason'>, language: Language) => words[language][key].replace('{reason}', reasonOf(closure, language));

/** Why the route is not the usual one. With two lifts side by side it says which to use, so no sign is needed on the wall (S15). */
export function detourSentence(closure: PublicClosure, closedLanding: LandingName | undefined, language: Language): string {
  if (closure.kind === 'corridor' || !closedLanding) return closureSentence('detour', closure, language);
  if (closedLanding.side) return words[language][closedLanding.side];
  return `${words[language].named.replace('{name}', closedLanding.name[language])} ${closureSentence('detour', closure, language)}`;
}
