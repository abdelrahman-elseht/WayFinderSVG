// Owns: the words shared by the parts of the map paths editor, in English and simple Arabic.
export type Say = (en: string, ar: string) => string;
export type Words = [en: string, ar: string];
export type Job = 'move' | 'join' | 'fix' | 'walk' | 'lift';
export const JOBS: { id: Job; name: Words; help: Words }[] = [
  { id: 'move', name: ['Move a path', 'تحريك مسار'], help: ['Change where a path goes', 'غيّر مكان مرور المسار'] },
  { id: 'join', name: ['Join two places', 'وصل مكانين'], help: ['Make a new path between two points', 'أنشئ مسارًا جديدًا بين نقطتين'] },
  { id: 'fix', name: ['Fix a blocked way', 'إصلاح طريق مغلق'], help: ['Remove a point or close off an area', 'احذف نقطة أو أغلق منطقة'] },
  { id: 'walk', name: ['Draw where people can walk', 'ارسم أين يمشي الناس'], help: ['Add to or cut from the walking area', 'أضف إلى منطقة المشي أو اقتطع منها'] },
  { id: 'lift', name: ['Add a lift or escalator', 'إضافة مصعد أو سلم متحرك'], help: ['Connect this floor to another', 'اربط هذا الدور بدور آخر'] },
];
export const FLOORS: { value: 'GF' | '01' | '02'; name: Words }[] = [
  { value: 'GF', name: ['Ground', 'الدور الأرضي'] }, { value: '01', name: ['First', 'الدور الأول'] }, { value: '02', name: ['Second', 'الدور الثاني'] },
];
export type Layer = { name: string; ar: string; visible: boolean; locked: boolean; selectable: boolean; color: string };
export const layerDefaults: Layer[] = [
  { name: 'Room entrances', ar: 'مداخل الغرف', color: '#c97525', visible: true, locked: false, selectable: true },
  { name: 'Corridor lines', ar: 'خطوط الممرات', color: '#007d91', visible: true, locked: false, selectable: true },
  { name: 'Points', ar: 'النقاط', color: '#955fac', visible: true, locked: false, selectable: true },
  { name: 'Paths', ar: 'المسارات', color: '#4475b8', visible: true, locked: false, selectable: true },
  { name: 'Room outlines', ar: 'حدود الغرف', color: '#bc7165', visible: false, locked: true, selectable: true },
  { name: 'Building outline (not available)', ar: 'حدود المبنى (غير متاحة)', color: '#ad823d', visible: false, locked: true, selectable: false },
  { name: 'Areas people can walk in', ar: 'مناطق المشي', color: '#50a88d', visible: false, locked: false, selectable: true },
  { name: 'Walls', ar: 'الجدران', color: '#bb3845', visible: false, locked: true, selectable: false },
];
export const TOOLS: Record<string, Words> = {
  Select: ['Choose', 'اختيار'], 'Multi-select': ['Choose several', 'اختيار عدة'], Lasso: ['Circle to choose', 'تحديد برسم دائرة'], 'Draw corridor': ['Draw a corridor line', 'رسم خط ممر'],
  'Add source control': ['Add a line handle', 'إضافة مقبض للخط'], 'Measure clearance': ['Measure distance to walls', 'قياس البعد عن الجدران'], 'Add junction': ['Add a point', 'إضافة نقطة'],
  'Add room entry': ['Add a room entrance', 'إضافة مدخل غرفة'], 'Add transition landing': ['Place lift or escalator', 'وضع المصعد أو السلم'], 'Draw walkable mask': ['Drawing an area', 'رسم منطقة'], 'Edit edge bends': ['Changing bends', 'تعديل الانحناءات'],
};
