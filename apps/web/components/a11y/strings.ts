// Owns: the English and Arabic text of the quick-actions panel and the idle warning. Loaded with the lazy panel only; the button label
// lives in the shared i18n package because the always-loaded stub needs it. Does not own: any other kiosk text (packages/i18n).
// Arabic wording is a working translation for review by an Arabic reader; it has not been checked by one.
import type { Language } from '@wayfinding/map-engine';

const en = {
  title: 'Accessibility options', close: 'Close', activeNote: 'options on', noneActive: 'No options on', resetAll: 'Reset all options',
  vision: 'Vision', formats: 'Braille and signs', reading: 'Reading and focus', hearing: 'Hearing', movement: 'Movement and reach', session: 'This visit',
  textSize: 'Text size', smaller: 'smaller', larger: 'larger', textSizeValue: 'Level', textSizeOf: 'of',
  mapZoom: 'Map zoom', zoomFit: 'Fit', zoomClose: 'Close', zoomCloser: 'Closer', zoomClosest: 'Closest',
  contrast: 'Contrast and theme', contrastShort: 'Contrast', colourShort: 'Colour', focusMaskShort: 'Band', contrastDefault: 'Standard', contrastHigh: 'High contrast', contrastDark: 'Dark', contrastYellow: 'Yellow on black',
  colour: 'Colour vision', colourDefault: 'Standard', protanopia: 'Protanopia (red)', deuteranopia: 'Deuteranopia (green)', tritanopia: 'Tritanopia (blue)', monochrome: 'Black and white',
  colourNote: 'Colours are adjusted to help tell them apart. Text labels, route arrows and shapes always stay on.',
  focusMask: 'Reading focus', focusMaskHint: 'Dims and blurs everything except a band. Drag the band or move the pointer.', maskHeight: 'Band height', maskSmall: 'Small', maskMedium: 'Medium', maskLarge: 'Large',
  guideLine: 'Reading guide line', guideLineHint: 'A line that follows the pointer.',
  dyslexia: 'Easy spacing', dyslexiaHint: 'More space between letters, words and lines.', dyslexiaFont: 'Plain font', dyslexiaFontHint: 'Verdana or Tahoma from this computer.',
  simplified: 'Simple view', simplifiedHint: 'Only the destination, the steps and the map.', highlightStep: 'Mark current step', highlightStepHint: 'Marks the step the route is at.',
  captions: 'Captions', captionsHint: 'Show each step as large text over the map.', captionSize: 'Caption size', capNormal: 'Normal', capLarge: 'Large', capLarger: 'Larger',
  voice: 'Voice', voiceHint: 'Speak the route steps aloud.', speechRate: 'Speech rate', rateSlow: 'Slow', rateNormal: 'Normal', rateFast: 'Fast', noVoice: 'Voice is not available on this kiosk.',
  reducedMotion: 'No motion', reducedMotionHint: 'No moving route; the full route shows at once.', largeTargets: 'Larger buttons', largeTargetsHint: 'Every button and field is at least 56 px.',
  lowReach: 'Low reach', lowReachHint: 'Moves every control into a strip along the bottom of the screen, for wheelchair users and people who cannot reach the top.', reachMode: 'Reach mode', reachModeHint: 'Moves the main controls to the lower part of the screen.', extendedTimeouts: 'More time', extendedTimeoutsHint: 'The kiosk waits three times longer before it starts over.',
  braille: 'Show Braille', brailleHint: 'Shows the directions as Braille cells on screen. Screen readers and Braille displays still read the normal text.',
  signs: 'Sign language', signsHint: 'Shows sign pictures instead of words: hand shapes spell out names letter by letter.',
  sessionNote: 'These options stay on this kiosk only until the visit ends. Nothing is saved or sent.',
  on: 'On', off: 'Off',
  idleTitle: 'Are you still there?', idleBody: 'The kiosk will start over in', seconds: 'seconds', stay: "I'm still here", startOver: 'Start over now',
  maskHandle: 'Drag to move the reading band', maskOff: 'Turn off reading focus',
};
type Strings = typeof en;
const ar: Strings = {
  title: 'خيارات سهولة الاستخدام', close: 'إغلاق', activeNote: 'خيارات مفعلة', noneActive: 'لا توجد خيارات مفعلة', resetAll: 'إعادة ضبط كل الخيارات',
  vision: 'الرؤية', formats: 'برايل والإشارة', reading: 'القراءة والتركيز', hearing: 'السمع', movement: 'الحركة والوصول', session: 'هذه الزيارة',
  textSize: 'حجم النص', smaller: 'أصغر', larger: 'أكبر', textSizeValue: 'المستوى', textSizeOf: 'من',
  mapZoom: 'تكبير الخريطة', zoomFit: 'ملاءمة', zoomClose: 'قريب', zoomCloser: 'أقرب', zoomClosest: 'الأقرب',
  contrast: 'التباين والمظهر', contrastShort: 'التباين', colourShort: 'اللون', focusMaskShort: 'الشريط', contrastDefault: 'عادي', contrastHigh: 'تباين عالٍ', contrastDark: 'داكن', contrastYellow: 'أصفر على أسود',
  colour: 'رؤية الألوان', colourDefault: 'عادي', protanopia: 'عمى اللون الأحمر', deuteranopia: 'عمى اللون الأخضر', tritanopia: 'عمى اللون الأزرق', monochrome: 'أبيض وأسود',
  colourNote: 'تُعدَّل الألوان لتسهيل التمييز بينها. تبقى النصوص وأسهم المسار والأشكال ظاهرة دائماً.',
  focusMask: 'تركيز القراءة', focusMaskHint: 'يعتّم ويطمس كل شيء عدا شريط. اسحب الشريط أو حرّك المؤشر.', maskHeight: 'ارتفاع الشريط', maskSmall: 'صغير', maskMedium: 'متوسط', maskLarge: 'كبير',
  guideLine: 'خط إرشاد القراءة', guideLineHint: 'خط يتبع المؤشر.',
  dyslexia: 'تباعد أسهل للقراءة', dyslexiaHint: 'مسافة أكبر بين الحروف والكلمات والأسطر.', dyslexiaFont: 'استخدام خط أبسط', dyslexiaFontHint: 'خط Verdana أو Tahoma من هذا الجهاز.',
  simplified: 'عرض مبسط', simplifiedHint: 'الوجهة والخطوات والخريطة فقط.', highlightStep: 'إبراز الخطوة الحالية', highlightStepHint: 'يميّز الخطوة التي وصل إليها المسار.',
  captions: 'الترجمة النصية', captionsHint: 'عرض كل خطوة بنص كبير فوق الخريطة.', captionSize: 'حجم الترجمة', capNormal: 'عادي', capLarge: 'كبير', capLarger: 'أكبر',
  voice: 'الصوت', voiceHint: 'نطق خطوات المسار بصوت مسموع.', speechRate: 'سرعة النطق', rateSlow: 'بطيئة', rateNormal: 'عادية', rateFast: 'سريعة', noVoice: 'الصوت غير متاح على هذا الجهاز.',
  reducedMotion: 'إيقاف الحركة', reducedMotionHint: 'لا حركة للمسار؛ يظهر المسار كاملاً دفعة واحدة.', largeTargets: 'أزرار أكبر', largeTargetsHint: 'كل زر وحقل لا يقل عن 56 بكسل.',
  lowReach: 'وصول منخفض', lowReachHint: 'ينقل كل أزرار التحكم إلى شريط أسفل الشاشة، لمستخدمي الكراسي المتحركة ومن لا يصلون إلى أعلى الشاشة.', reachMode: 'وضع الوصول', reachModeHint: 'ينقل أزرار التحكم الرئيسية إلى الجزء السفلي من الشاشة.', extendedTimeouts: 'وقت أطول', extendedTimeoutsHint: 'ينتظر الجهاز ثلاثة أضعاف المدة قبل أن يبدأ من جديد.',
  braille: 'عرض برايل', brailleHint: 'يعرض الاتجاهات بخلايا برايل على الشاشة. يقرأ قارئ الشاشة وشاشة برايل النص العادي.',
  signs: 'لغة الإشارة', signsHint: 'يعرض صور الإشارة بدل الكلمات: تُهجّى الأسماء حرفاً حرفاً بأشكال اليد.',
  sessionNote: 'تبقى هذه الخيارات على هذا الجهاز حتى تنتهي الزيارة. لا يُحفظ شيء ولا يُرسل.',
  on: 'مفعل', off: 'متوقف',
  idleTitle: 'هل ما زلت هنا؟', idleBody: 'سيبدأ الجهاز من جديد خلال', seconds: 'ثانية', stay: 'ما زلت هنا', startOver: 'ابدأ من جديد الآن',
  maskHandle: 'اسحب لتحريك شريط القراءة', maskOff: 'إيقاف تركيز القراءة',
};
export const a11yStrings: Record<Language, Strings> = { en, ar };
export type A11yStringKey = keyof Strings;
