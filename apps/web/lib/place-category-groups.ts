// Owns: the built-in groups inside the Labs category of building B03, by room ID (D172): their names and members, approved by the owner.
// It is the only building data the categories have; a lab named in no group (F-25, F-32) shows under All only.
// Does not own: how groups are shown, searched or started from in the CMS (place-categories.ts) or staff's own list, which replaces all of this (D163).
// Tests: tests/unit/place-categories.test.ts
export const LAB_GROUPS: readonly { id: string; name: { en: string; ar: string }; places: readonly string[] }[] = [
  { id: 'lab-rehabilitation', name: { en: 'Rehabilitation', ar: 'التأهيل' }, places: [
    'B03-01-F-11', 'B03-01-F-20', 'B03-01-F-21', 'B03-01-F-33', 'B03-01-F-34', 'B03-01-F-54', 'B03-GF-G-45', 'B03-GF-G-46', 'B03-GF-G-50'] },
  { id: 'lab-computers', name: { en: 'Computers and electronics', ar: 'الحاسب والإلكترونيات' }, places: [
    'B03-01-F-35', 'B03-01-F-36', 'B03-01-F-51', 'B03-01-F-55', 'B03-GF-G-47'] },
  { id: 'lab-engineering', name: { en: 'Engineering', ar: 'الهندسة' }, places: ['B03-01-F-50', 'B03-01-F-52', 'B03-GF-G-43', 'B03-02-S-11'] },
];
