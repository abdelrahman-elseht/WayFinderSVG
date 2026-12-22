// Owns: how a room NAME is written on screen (D061): one formatter for the roof labels, lists, cards, selects and announcements, so the same word
// is never "Stairs" in one place and "STAIRS" in another, and acronyms are always capitals ("VIP", not "Vip").
// Does not own: the data (data/ and content/ keep the drawing's spelling; the pipeline regenerates it), a name typed by staff in the CMS (sticker
// label and roof text are shown as typed), Arabic (returned unchanged) or search (it already ignores case).
// Tests: tests/unit/display-name.test.ts
import type { Language, Room } from '@wayfinding/map-engine';

/** Words that are always written like this, whatever case the source has. Add a row to extend. */
export const ACRONYMS: readonly string[] = ['VIP', 'IT', 'AV', 'HVAC', 'WC', 'IoT', 'VR', 'XR', 'AI', '3D', 'ATM', 'UPS', 'CCTV'];
/** Written in lower case unless first in the name. */
export const SMALL_WORDS: readonly string[] = ['and', 'of', 'the', 'for', 'in', 'on', 'to', 'with'];

const acronymByLower = new Map(ACRONYMS.map(word => [word.toLowerCase(), word]));
const smallWords = new Set(SMALL_WORDS);
const cache = new Map<string, string>();

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** One hyphen-free piece of a word; `first` is true only for the very first piece of the name. */
function formatPart(part: string, first: boolean): string {
  if (!part) return part;
  const acronym = acronymByLower.get(part.toLowerCase());
  if (acronym) return acronym;
  // Room codes such as G-05 or F-11 (the hyphen was split off, so handled in formatWord) and short letter+digit codes stay capitals.
  if (/^[A-Za-z]{1,2}\d+[A-Za-z]?$/.test(part)) return part.toUpperCase();
  // Anything with a digit (3, 02, 2nd) is kept as written.
  if (/\d/.test(part)) return part;
  // Deliberate inner capitals (iPad, McKinsey) are kept: a capital after a lower-case letter.
  if (/\p{Ll}\p{Lu}/u.test(part)) return part;
  const lower = part.toLowerCase();
  if (!first && smallWords.has(lower)) return lower;
  return capitalise(part);
}

function formatWord(word: string, first: boolean): string {
  const match = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(word);
  if (!match || !match[2]) return word;
  const [, lead, core, tail] = match;
  // A room code: one or two letters, a hyphen, digits (G-05, F-11, S-01).
  if (/^[A-Za-z]{1,2}-\d+[A-Za-z]?$/.test(core)) return `${lead}${core.toUpperCase()}${tail}`;
  const parts = core.split('-').map((part, index) => formatPart(part, first && index === 0));
  return `${lead}${parts.join('-')}${tail}`;
}

/**
 * The name as it is written on screen. English: Title Case with the acronyms in capitals, small words in lower case (not first), codes and numbers kept,
 * and every stair written "Stairs N" with no leading zero ("Stair", "STAIR 03" -> "Stairs 3"). Arabic is returned unchanged. Pure and cached.
 */
export function displayName(name: string, language: Language): string {
  if (language !== 'en' || !name) return name;
  const cached = cache.get(name);
  if (cached !== undefined) return cached;
  // Stairs first: "Stair 02" and "STAIR" are the same word as "Stairs 2" and "Stairs".
  const stairs = name.trim().replace(/\bstairs?\s+0*(\d+)\b/gi, 'Stairs $1').replace(/\bstairs?\b/gi, 'Stairs');
  let first = true;
  const result = stairs.split(/(\s+)/).map(token => {
    if (!token || /^\s+$/.test(token)) return token;
    const formatted = formatWord(token, first);
    first = false;
    return formatted;
  }).join('');
  if (cache.size > 2000) cache.clear();
  cache.set(name, result);
  return result;
}

/** The name of a place in `language`. A room's is formatted for display; a shop's (a brand: ZARA stays ZARA) and a point's (lib/places.ts) show exactly as staff typed them. */
export function roomName(room: Pick<Room, 'name' | 'place'>, language: Language): string {
  return room.place || 'venuePoint' in room ? room.name[language] : displayName(room.name[language], language);
}
