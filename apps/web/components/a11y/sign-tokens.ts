// Owns: turning caption / step / room-name text into sign pictures: a word sign where the manifest has a licensed picture for that
// word, otherwise one hand-shape picture per letter (fingerspelling), otherwise the plain character. Also the lazy manifest fetch.
// Never drops a word: each word is a word sign or fingerspelled.
// Does not own: the pictures or their licences (public/sign/, ATTRIBUTION.md), where the pictures are shown (AltText.tsx).
// Never draws or guesses a sign: a word without a licensed picture is fingerspelled and listed in the manifest's `missingWords`
// (those need a Deaf reviewer or interpreter; see artifacts/perf/a11y-braille-sign-2026-12-13/notes.md).
// English letters: one-handed manual alphabet (ASL). Arabic letters: the Arabic sign alphabet chart on Wikimedia Commons (CC BY-SA 4.0).
// Pure functions plus one cached fetch; runs only when the "Sign language" option is on and only when the step text changes.
// Tests: tests/unit/a11y-sign-tokens.test.ts
import type { Language } from '@wayfinding/map-engine';

export interface SignManifest {
  version: number;
  /** Folder of the files below, relative to the site root, e.g. "/sign/". */
  base: string;
  /** letter -> file, per language. Arabic keys are the canonical letter forms (see normaliseArabic). */
  letters: Record<Language, Record<string, string>>;
  /** concept -> language -> file; null where no licensed picture exists (the word is fingerspelled). */
  words: Record<string, Partial<Record<Language, string | null>>>;
  /** language -> concept -> surface words (matched after normalising; two-word phrases allowed). */
  vocab: Record<Language, Record<string, string[]>>;
}
export type SignToken =
  | { kind: 'word'; concept: string; src: string; label: string }
  | { kind: 'letter'; ch: string; src: string }
  | { kind: 'text'; ch: string }
  | { kind: 'gap' };
export interface SignResult { tokens: SignToken[]; /** Characters shown as plain text because no letter picture exists. */ missing: number; /** Words shown as a word sign. */ signed: number }

const MARKS = /[ً-ٰٟـ]/g;
/** Arabic forms that share one hand shape or one vocabulary spelling. */
export function normaliseArabic(word: string) {
  return word.replace(MARKS, '').replace(/[آأإٱ]/g, 'ا').replace(/ى/g, 'ي');
}
const normalise = (word: string, language: Language) => language === 'ar' ? normaliseArabic(word) : word.toLowerCase();
/** Arabic letters that have their own picture in the chart, written in canonical form; ؤ/ئ use their carrier letter, ء has none. */
const ARABIC_CARRIER: Record<string, string> = { 'ؤ': 'و', 'ئ': 'ي' };

interface Index { phrases: Map<string, string>; maxWords: number }
const indexes = new WeakMap<SignManifest, Partial<Record<Language, Index>>>();
function indexFor(manifest: SignManifest, language: Language): Index {
  let perLanguage = indexes.get(manifest);
  if (!perLanguage) indexes.set(manifest, perLanguage = {});
  const cached = perLanguage[language];
  if (cached) return cached;
  const phrases = new Map<string, string>(); let maxWords = 1;
  for (const [concept, forms] of Object.entries(manifest.vocab[language] ?? {})) for (const form of forms) {
    const normalised = form.split(/\s+/).map(part => normalise(part, language)).join(' ');
    phrases.set(normalised, concept); maxWords = Math.max(maxWords, normalised.split(' ').length);
  }
  return perLanguage[language] = { phrases, maxWords };
}

const WORD_EDGE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

function fingerspell(word: string, language: Language, manifest: SignManifest, out: SignToken[], result: SignResult) {
  const letters = manifest.letters[language];
  const chars = [...word];
  for (let i = 0; i < chars.length; i++) {
    let ch = language === 'ar' ? normaliseArabic(chars[i]) : chars[i].toLowerCase();
    if (language === 'ar') {
      if (ch === 'ل' && chars[i + 1] === 'ا' && letters['لا']) { out.push({ kind: 'letter', ch: 'لا', src: manifest.base + letters['لا'] }); i++; continue; }
      ch = ARABIC_CARRIER[ch] ?? ch;
    }
    const file = letters[ch];
    if (file) out.push({ kind: 'letter', ch, src: manifest.base + file });
    else if (language === 'ar' && /[ً-ٰٟـ]/.test(chars[i])) continue;
    else { out.push({ kind: 'text', ch: chars[i] }); result.missing++; }
  }
}

/** Word signs first (longest phrase), every other word fingerspelled; no word is ever dropped. Words are separated by one gap token, punctuation at word edges is left out. */
export function signTokens(text: string, language: Language, manifest: SignManifest): SignResult {
  const result: SignResult = { tokens: [], missing: 0, signed: 0 };
  const { phrases, maxWords } = indexFor(manifest, language);
  const raw = text.split(/\s+/).map(part => part.replace(WORD_EDGE, '')).filter(Boolean);
  const words = raw.map(word => normalise(word, language));
  for (let i = 0; i < raw.length;) {
    let used = 0, concept: string | undefined;
    for (let n = Math.min(maxWords, raw.length - i); n >= 1; n--) {
      const found = phrases.get(words.slice(i, i + n).join(' '));
      if (found) { concept = found; used = n; break; }
    }
    const group: SignToken[] = [];
    if (concept) {
      const file = manifest.words[concept]?.[language];
      if (file) { group.push({ kind: 'word', concept, src: manifest.base + file, label: raw.slice(i, i + used).join(' ') }); result.signed++; }
      else for (let k = 0; k < used; k++) { if (k) group.push({ kind: 'gap' }); fingerspell(raw[i + k], language, manifest, group, result); }
    } else { used = 1; fingerspell(raw[i], language, manifest, group, result); }
    if (group.length) { if (result.tokens.length) result.tokens.push({ kind: 'gap' }); result.tokens.push(...group); }
    i += used;
  }
  return result;
}

let manifestPromise: Promise<SignManifest> | null = null;
/** Fetches the manifest once, on first use (never while the option is off). A failed fetch is retried on the next call. */
export function loadSignManifest(): Promise<SignManifest> {
  if (!manifestPromise) manifestPromise = fetch('/sign/manifest.json').then(response => { if (!response.ok) throw new Error(`sign manifest ${response.status}`); return response.json() as Promise<SignManifest>; }).catch(error => { manifestPromise = null; throw error; });
  return manifestPromise;
}
