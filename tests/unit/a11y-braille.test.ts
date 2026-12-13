// Braille transliteration against the published tables cited in apps/web/components/a11y/braille.ts (UEB grade 1, Unified Arabic Braille grade 1).
import { describe, expect, it } from 'vitest';
import { toBraille } from '../../apps/web/components/a11y/braille';

const en = (text: string) => toBraille(text, 'en');
const ar = (text: string) => toBraille(text, 'ar');

describe('English (UEB grade 1)', () => {
  it('writes letters with a capital sign and punctuation', () => {
    expect(en('Turn left.')).toEqual({ text: '⠠⠞⠥⠗⠝ ⠇⠑⠋⠞⠲', unknown: 0 });
    expect(en('abcdefghijklmnopqrstuvwxyz').text).toBe('⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞⠥⠧⠺⠭⠽⠵');
  });
  it('uses the capital word indicator for an all-capital word of two or more letters', () => {
    expect(en('ABC').text).toBe('⠠⠠⠁⠃⠉'); expect(en('A').text).toBe('⠠⠁'); expect(en('AbC').text).toBe('⠠⠁⠃⠠⠉');
  });
  it('puts the number sign before digits, keeps decimals, and adds the grade 1 indicator before a-j after a digit', () => {
    expect(en('Floor 12').text).toBe('⠠⠋⠇⠕⠕⠗ ⠼⠁⠃'); expect(en('1.5').text).toBe('⠼⠁⠲⠑'); expect(en('3a').text).toBe('⠼⠉⠰⠁'); expect(en('3z').text).toBe('⠼⠉⠵');
    expect(en('0123456789').text).toBe('⠼⠚⠁⠃⠉⠙⠑⠋⠛⠓⠊');
  });
  it('writes brackets and the other table punctuation', () => {
    expect(en('(a)').text).toBe('⠐⠣⠁⠐⠜'); expect(en('a, b; c: d!').text).toBe('⠁⠂ ⠃⠆ ⠉⠒ ⠙⠖'); expect(en("a-b's").text).toBe('⠁⠤⠃⠄⠎');
  });
  it('returns characters outside the tables unchanged and counts them', () => {
    expect(en('a?b')).toEqual({ text: '⠁?⠃', unknown: 1 });
    expect(en('é "x"')).toEqual({ text: 'é "⠭"', unknown: 3 });
    expect(en('')).toEqual({ text: '', unknown: 0 });
  });
});

describe('Arabic (Unified Arabic Braille grade 1)', () => {
  it('writes the letters of the table', () => {
    expect(ar('ابت').text).toBe('⠁⠃⠞'); expect(ar('الدرج')).toEqual({ text: '⠁⠇⠙⠗⠚', unknown: 0 });
    expect(ar('ةىي').text).toBe('⠡⠕⠊');
  });
  it('writes the hamza forms and taa marbuta of the table', () => {
    expect(ar('ء').text).toBe('⠄'); expect(ar('أ').text).toBe('⠌'); expect(ar('إ').text).toBe('⠨'); expect(ar('آ').text).toBe('⠜'); expect(ar('ؤ').text).toBe('⠳'); expect(ar('ئ').text).toBe('⠽');
  });
  it('joins lam and alef into one cell', () => { expect(ar('لا').text).toBe('⠧'); expect(ar('الا').text).toBe('⠁⠧'); });
  it('writes the shadda cell before the doubled letter', () => { expect(ar('بّ').text).toBe('⠠⠃'); });
  it('puts the number sign before Arabic-Indic and Latin digits', () => {
    expect(ar('١٢').text).toBe('⠼⠁⠃'); expect(ar('الطابق 2').text).toBe('⠁⠇⠾⠁⠃⠟ ⠼⠃');
    expect(ar('٠٩').text).toBe('⠼⠚⠊');
  });
  it('writes the Arabic punctuation of the table', () => {
    expect(ar('م،م').text).toBe('⠍⠐⠍'); expect(ar('م؟').text).toBe('⠍⠦'); expect(ar('م.').text).toBe('⠍⠲');
    expect(ar('(م)').text).toBe('⠦⠍⠴');
  });
  it('returns characters outside the tables unchanged and counts them', () => {
    expect(ar('م€م')).toEqual({ text: '⠍€⠍', unknown: 1 });
    expect(ar('م ن').text).toBe('⠍ ⠝');
  });
});
