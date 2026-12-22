// Owns: the words of the phone page and of the code on a big screen (feature 3), in both languages. Arabic avoids forms that address a man or a woman where it can.
import type { Language } from '@wayfinding/map-engine';

const en = {
  here: 'You are here', startsAt: 'Start', where: 'Where to?', searchPlaceholder: 'Search for a place', results: 'Results', closeSearch: 'Close search',
  retired: 'This code is no longer in use. The map still works.', changed: 'Something on this route has changed. Choose again on the map.',
  resume: 'Continue to {name} from here', forget: 'Forget this route',
  go: 'Go to {name}', to: 'To {name}', destination: 'Destination: {floor}', change: 'Now: {now}, next: {next}', step: 'Step {n} of {total}', next: 'Next', back: 'Back', then: 'Then', end: 'End route', done: 'Done', all: 'All steps', listen: 'Read this step aloud',
  finding: 'Finding the route…', failed: 'No route found', ad: 'Advertisement', closeAd: 'Close advertisement', sheet: 'Places and directions',
  scanTitle: 'Take it with you', scanHint: 'Scan with your phone camera', scanLabel: 'QR code: opens this route to {name} on a phone', flat: 'Flat floor map',
};
const ar: Record<keyof typeof en, string> = {
  here: 'أنت هنا', startsAt: 'البداية', where: 'إلى أين؟', searchPlaceholder: 'البحث عن مكان', results: 'النتائج', closeSearch: 'إغلاق البحث',
  retired: 'هذا الكود لم يعد مستخدمًا. الخريطة تعمل كالمعتاد.', changed: 'تغيّر شيء في هذا المسار. يمكن الاختيار من الخريطة من جديد.',
  resume: 'متابعة الطريق إلى {name} من هنا', forget: 'نسيان هذا المسار',
  go: 'الذهاب إلى {name}', to: 'إلى {name}', destination: 'الوجهة: {floor}', change: 'أنت الآن في: {now}، التالي: {next}', step: 'الخطوة {n} من {total}', next: 'التالي', back: 'السابق', then: 'ثم', end: 'إنهاء المسار', done: 'تم', all: 'كل الخطوات', listen: 'قراءة هذه الخطوة بصوت مسموع',
  finding: 'جارٍ البحث عن المسار…', failed: 'لا يوجد مسار', ad: 'إعلان', closeAd: 'إغلاق الإعلان', sheet: 'الأماكن والاتجاهات',
  scanTitle: 'المسار على الهاتف', scanHint: 'مسح الكود بكاميرا الهاتف', scanLabel: 'كود QR يفتح هذا المسار إلى {name} على الهاتف', flat: 'خريطة الطابق المسطحة',
};
export type PhoneText = keyof typeof en;
export function p(language: Language, key: PhoneText, values: Record<string, string | number> = {}): string {
  return Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, () => String(value)), (language === 'ar' ? ar : en)[key]);
}
