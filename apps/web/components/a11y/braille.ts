// Owns: text to Unicode Braille cells (U+2800 block) for the on-screen "Show Braille" option: English UEB grade 1 (uncontracted) and Arabic
// Braille grade 1 (Unified Arabic Braille). Pure and synchronous; loaded only when the option is turned on (see AltText.tsx).
// Does not own: when it runs or where the cells are shown (AltText.tsx), or any screen reader / Braille display output (the real text stays in the page).
// Sources, mappings copied from these published tables and nothing else; a character not in them is returned unchanged and counted in `unknown`:
//   English: Rules of Unified English Braille 2013 (ICEB) https://iceb.org/ueb.html ; liblouis en-ueb-g1.ctb and en-ueb-chardefs.uti
//     https://github.com/liblouis/liblouis/blob/master/tables/en-ueb-g1.ctb  (capsletter 6, begcapsword 6-6, numsign 3456, nocontractsign 56)
//     https://github.com/liblouis/liblouis/blob/master/tables/en-ueb-chardefs.uti ; letters latinLetterDef6Dots.uti ; digits litdigits6Dots.uti
//   Arabic: Unified Arabic Braille (Mada, https://mip.qa/braille) as encoded in liblouis ar-ar-g1-core.uti
//     https://github.com/liblouis/liblouis/blob/master/tables/ar-ar-g1-core.uti (letters, lam-alef 1236, shadda 6 before the letter, numsign 3456, punctuation)
// Left out on purpose because the sources are ambiguous or absent: UEB "?" and quotation marks (the table has a form-dependent entry), "/" and
// Arabic tatweel; they count as unknown. Latin letters inside Arabic text use the lowercase Latin dots with no capital sign (as the Arabic table's include does).
// Arabic Braille is written left to right: show the result with dir="ltr" even in the Arabic interface.
// Tests: tests/unit/a11y-braille.test.ts

/** One cell from dot numbers ("125"), or several cells joined with "-" ("5-126"), as the liblouis tables write them. */
const cell = (dots: string) => dots.split('-').map(part => String.fromCodePoint(0x2800 + [...part].reduce((sum, d) => sum | 1 << (Number(d) - 1), 0))).join('');
const table = (rows: Record<string, string>) => new Map(Object.entries(rows).map(([ch, dots]) => [ch, cell(dots)]));

const LATIN = table({ a: '1', b: '12', c: '14', d: '145', e: '15', f: '124', g: '1245', h: '125', i: '24', j: '245', k: '13', l: '123', m: '134', n: '1345', o: '135', p: '1234', q: '12345', r: '1235', s: '234', t: '2345', u: '136', v: '1236', w: '2456', x: '1346', y: '13456', z: '1356' });
/** Digits use the a-j patterns after the number sign (litdigits6Dots.uti, ar-ar-g1-core.uti). */
const DIGITS = table({ 1: '1', 2: '12', 3: '14', 4: '145', 5: '15', 6: '124', 7: '1245', 8: '125', 9: '24', 0: '245' });
const NUMBER_SIGN = cell('3456'), CAPITAL = cell('6'), CAPS_WORD = cell('6-6'), GRADE1 = cell('56'), ARABIC_SHADDA = cell('6');
const EN_PUNCT = table({ '!': '235', "'": '3', '’': '3', '(': '5-126', ')': '5-345', ',': '2', '-': '36', '‐': '36', '.': '256', ':': '25', ';': '23', '—': '6-36' });
const AR_LETTERS = table({
  'ء': '3', 'آ': '345', 'أ': '34', 'ؤ': '1256', 'إ': '46', 'ئ': '13456', 'ا': '1', 'ب': '12', 'ة': '16', 'ث': '1456', 'ت': '2345', 'ج': '245', 'ح': '156', 'خ': '1346', 'د': '145',
  'ذ': '2346', 'ر': '1235', 'ز': '1356', 'س': '234', 'ش': '146', 'ص': '12346', 'ض': '1246', 'ط': '23456', 'ظ': '123456', 'ع': '12356', 'غ': '126', 'ف': '124', 'ق': '12345',
  'ك': '13', 'ل': '123', 'م': '134', 'ن': '1345', 'ه': '125', 'و': '2456', 'ى': '135', 'ي': '24',
  'َ': '2', 'ِ': '15', 'ً': '23', 'ٌ': '26', 'ٍ': '35', 'ُ': '136', 'ْ': '25',
});
const LAM = 'ل', ALEF = 'ا', SHADDA = 'ّ', LAM_ALEF = cell('1236');
const AR_PUNCT = table({ '،': '5', '؛': '5-23', ':': '5-2', '؟': '236', '.': '256', '!': '235', '(': '236', ')': '356', '"': '2356', '“': '2356', '”': '2356', '«': '6-2356', '»': '2356-3', '-': '36-36', ',': '2', "'": '3', '’': '3' });
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const digitIndex = (ch: string) => ARABIC_DIGITS.indexOf(ch) >= 0 ? ARABIC_DIGITS.indexOf(ch) : '0123456789'.indexOf(ch);
const isDigit = (ch: string | undefined) => ch !== undefined && digitIndex(ch) >= 0;
const isUpper = (ch: string) => ch >= 'A' && ch <= 'Z';
const isAsciiLetter = (ch: string | undefined) => ch !== undefined && /[A-Za-z]/.test(ch);

export interface BrailleResult { text: string; /** Characters (not spaces) the tables do not cover; they are in `text` unchanged. */ unknown: number }

export function toBraille(text: string, language: 'en' | 'ar'): BrailleResult {
  const chars = [...text.normalize('NFC')];
  let out = '', unknown = 0, inNumber = false, capsWordEnd = -1;
  const emit = (value: string | undefined, ch: string) => { if (value === undefined) { if (!/\s/.test(ch)) unknown++; out += ch; } else out += value; };
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i], next = chars[i + 1];
    if (/\s/.test(ch)) { out += ' '; inNumber = false; continue; }
    if (isDigit(ch)) {
      if (!inNumber) { out += NUMBER_SIGN; inNumber = true; }
      out += DIGITS.get(String(digitIndex(ch)));
      continue;
    }
    if (language === 'en' && inNumber && (ch === '.' || ch === ',') && isDigit(next)) { out += EN_PUNCT.get(ch); continue; }
    const afterNumber = inNumber; inNumber = false;
    if (isAsciiLetter(ch)) {
      const lower = ch.toLowerCase();
      if (afterNumber && language === 'en' && lower >= 'a' && lower <= 'j') out += GRADE1;
      if (language === 'en' && isUpper(ch)) {
        if (i >= capsWordEnd) {
          let end = i; while (isAsciiLetter(chars[end])) end++;
          const run = chars.slice(i, end).join('');
          if (end - i >= 2 && run === run.toUpperCase()) { out += CAPS_WORD; capsWordEnd = end; } else out += CAPITAL;
        }
      }
      out += LATIN.get(lower);
      continue;
    }
    if (language === 'en') { emit(EN_PUNCT.get(ch), ch); continue; }
    // Arabic
    if (ch === LAM && next === ALEF) { out += LAM_ALEF; i++; continue; }
    if (ch === SHADDA) {
      // The table writes the shadda cell before the letter it doubles; insert it before the last emitted cell.
      if (out.length > 0) out = [...out].slice(0, -1).join('') + ARABIC_SHADDA + [...out].slice(-1).join(''); else emit(undefined, ch);
      continue;
    }
    emit(AR_LETTERS.get(ch) ?? AR_PUNCT.get(ch), ch);
  }
  return { text: out, unknown };
}
