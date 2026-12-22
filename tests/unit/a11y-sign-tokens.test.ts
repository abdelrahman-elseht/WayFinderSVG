// Sign tokenizer: word sign when the manifest has a picture, fingerspelling otherwise, plain text where no letter picture exists.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { dictionary, t, type TranslationKey } from '@wayfinding/i18n';
import { normaliseArabic, signTokens, type SignManifest } from '../../apps/web/components/a11y/sign-tokens';

const latin = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map(ch => [ch, `en/${ch}.webp`]));
const arabic = Object.fromEntries([...'ابتثجحخدذرزسشصضطظعغفقكلمنهويةلا'].map((ch, i) => [ch === 'ا' ? 'ا' : ch, `ar/${i}.webp`]));
const manifest = (words: SignManifest['words'] = {}): SignManifest => ({
  version: 1, base: '/sign/', letters: { en: latin, ar: arabic }, words,
  vocab: { en: { left: ['left'], lift: ['lift', 'elevator'], back: ['turn around'], floor: ['floor'] }, ar: { left: ['اليسار', 'يساراً'], stairs: ['الدرج'] } },
});
const kinds = (text: string, language: 'en' | 'ar', m = manifest()) => signTokens(text, language, m).tokens.map(token => token.kind === 'letter' ? token.ch : token.kind === 'word' ? `[${token.concept}]` : token.kind === 'gap' ? '_' : `'${token.ch}'`).join('');

describe('sign tokens', () => {
  it('fingerspells every word that has no word sign and never drops one', () => {
    expect(kinds('Turn left', 'en')).toBe('turn_left');
    expect(kinds('Take the lift', 'en')).toBe('take_the_lift');
    expect(kinds('Chemistry Lab', 'en')).toBe('chemistry_lab');
  });
  it('uses a word sign when the manifest has a picture, and a two-word phrase before single words', () => {
    const m = manifest({ left: { en: 'words/left.webp' }, back: { en: 'words/back.webp' } });
    const result = signTokens('Turn around, then turn left.', 'en', m);
    expect(result.tokens.filter(token => token.kind === 'word').map(token => token.kind === 'word' && token.concept)).toEqual(['back', 'left']);
    expect(result.signed).toBe(2);
    expect(kinds('Turn around', 'en', m)).toBe('[back]'); expect(kinds('Turn left.', 'en', m)).toBe('turn_[left]');
  });
  it('treats a null word picture as missing and fingerspells it', () => {
    expect(kinds('left', 'en', manifest({ left: { en: null } }))).toBe('left');
  });
  it('shows characters without a letter picture as plain text and counts them', () => {
    const result = signTokens('Room 12', 'en', manifest());
    expect(result.missing).toBe(2);
    expect(result.tokens.filter(token => token.kind === 'text').map(token => token.kind === 'text' && token.ch)).toEqual(['1', '2']);
  });
  it('resolves picture paths against the manifest base', () => {
    const [first] = signTokens('a', 'en', manifest()).tokens;
    expect(first).toMatchObject({ kind: 'letter', src: '/sign/en/a.webp' });
  });
  it('fingerspells Arabic with alef, hamza and ya forms folded onto the chart letters, and joins lam-alef', () => {
    expect(normaliseArabic('إلى')).toBe('الي'); expect(normaliseArabic('يساراً')).toBe('يسارا');
    expect(kinds('أحمد', 'ar')).toBe('احمد');
    expect(kinds('لا', 'ar')).toBe('لا');
    expect(kinds('مؤتمر', 'ar')).toBe('مو' + 'تمر');
    expect(signTokens('ء', 'ar', manifest()).missing).toBe(1);
  });
  it('keeps every Arabic word', () => {
    expect(kinds('إلى اليسار', 'ar')).toBe('الي_اليسار');
    expect(kinds('الدرج إلى', 'ar')).toBe('الدرج_الي');
  });
});

describe('every step template', () => {
  const shipped = JSON.parse(fs.readFileSync('apps/web/public/sign/manifest.json', 'utf8')) as SignManifest;
  const floor = { en: 'Ground floor', ar: 'الطابق الأرضي' };
  for (const language of ['en', 'ar'] as const) {
    const keys = Object.keys(dictionary[language]).filter(key => /^(step|voice|mapped)/.test(key));
    it(`${language}: ${keys.length} templates, every letter of every word becomes a picture and no word is dropped`, () => {
      expect(keys.length).toBeGreaterThanOrEqual(12);
      for (const key of keys) {
        const text = t(language, key as TranslationKey).replace('{floor}', floor[language]).replace('{name}', language === 'ar' ? 'أسانسير' : 'Lift');
        const words = text.split(/\s+/).map(word => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);
        const result = signTokens(text, language, shipped);
        const groups = result.tokens.filter(token => token.kind === 'gap').length + 1;
        expect(groups, `${key}: words`).toBe(words.length);
        // The Arabic chart has no cell for a lone hamza (ء): it is the only character allowed to stay plain text, and it still becomes a token.
        const hamza = (words.join('').match(/ء/g) ?? []).length;
        expect(result.missing, `${key}: characters without a picture`).toBe(hamza);
        const pictured = result.tokens.filter(token => token.kind === 'letter' || token.kind === 'text').length;
        const expected = words.map(word => word.replace(/[\u064B-\u065F]/g, '').replace(/لا/g, '\u0001')).join('').length;
        expect(pictured, `${key}: one token per letter`).toBe(expected);
      }
    });
  }
});

describe('shipped manifest', () => {
  const shipped = JSON.parse(fs.readFileSync('apps/web/public/sign/manifest.json', 'utf8')) as SignManifest & { missingWords: unknown[] };
  it('has a picture file on disk for every letter and word sign it lists', () => {
    const files = [...Object.values(shipped.letters.en), ...Object.values(shipped.letters.ar), ...Object.values(shipped.words).flatMap(word => Object.values(word)).filter(Boolean) as string[]];
    expect(files.length).toBeGreaterThanOrEqual(56);
    for (const file of files) expect(fs.existsSync(`apps/web/public/sign/${file}`), file).toBe(true);
  });
  it('covers the 26 English letters and the 30 chart cells of the Arabic alphabet', () => {
    expect(Object.keys(shipped.letters.en)).toHaveLength(26); expect(Object.keys(shipped.letters.ar)).toHaveLength(30);
  });
  it('lists every fixed direction word that has no licensed picture', () => {
    for (const concept of ['left', 'right', 'straight', 'back', 'lift', 'stairs', 'escalator', 'floor', 'destination', 'start', 'here', 'enter']) expect(shipped.words[concept], concept).toBeDefined();
    expect(shipped.missingWords.length).toBeGreaterThan(0);
  });
  it('keeps every picture within the 4 KB budget', () => {
    for (const file of [...Object.values(shipped.letters.en), ...Object.values(shipped.letters.ar)]) expect(fs.statSync(`apps/web/public/sign/${file}`).size, file).toBeLessThanOrEqual(4096);
  });
});
