# Sign picture attribution

Pictures used by the visitor option "Sign language" (`apps/web/components/a11y/sign-tokens.ts`). Per-file sources are in `sources.json`; the files the app loads are listed in `manifest.json`. Fetched on 2026-12-13 from Wikimedia Commons. Every picture was resized to 128x128 WebP; nothing was drawn or edited by hand.

**These pictures need review by a Deaf reviewer (Egyptian Deaf community) before the option is promoted.** See `docs/KNOWN_ISSUES.md`.

## English letters: `en/a.webp` to `en/z.webp` (26 files)

- Source files: Wikimedia Commons "File:Sign language A.svg" to "File:Sign language Z.svg" (category "ASL letters"), for example https://commons.wikimedia.org/wiki/File:Sign_language_A.svg
- Author: wpclipart.com (as recorded on Commons).
- Licence: Public domain (Commons licence field "Public domain"; wpclipart legal page http://www.wpclipart.com/legal.html).
- Change: rendered or taken from the 250 px Commons thumbnail, scaled to 128x128 on white, saved as WebP (about 1.4 to 2.4 KB each). Letters a to g come from the SVG, h to z from the Commons PNG thumbnail of the same SVG (Commons rate-limited the original downloads).
- Alphabet: the American one-handed manual alphabet. J and Z are motions in ASL; the pictures show the arrow.

## Arabic letters: `ar/01.webp` to `ar/30.webp` (30 files)

- Source file: Wikimedia Commons "File:الأبجدية العربية بلغة الإشارة (Arabic Alphabet in Sign Language).jpg", https://commons.wikimedia.org/wiki/File:%D8%A7%D9%84%D8%A3%D8%A8%D8%AC%D8%AF%D9%8A%D8%A9_%D8%A7%D9%84%D8%B9%D8%B1%D8%A8%D9%8A%D8%A9_%D8%A8%D9%84%D8%BA%D8%A9_%D8%A7%D9%84%D8%A5%D8%B4%D8%A7%D8%B1%D8%A9_(Arabic_Alphabet_in_Sign_Language).jpg
- Author: ساندرا (Commons user).
- Licence: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/ . Attribution above; the 30 pictures are cropped derivatives and are shared under the same licence.
- Change: each of the 30 chart cells cropped inside its border and scaled to 128x128, saved as WebP (0.7 to 1.1 KB each). Order in the chart, right to left, top to bottom: أ ب ت ث ج / ح خ د ذ ر / ز س ش ص ض / ط ظ ع غ ف / ق ك ل م ن / ه و ي ة لا. `manifest.json` maps alef (all alef forms), ya (also alef maqsura), waw (also hamza on waw) and ya (also hamza on ya) onto these cells. Hamza alone has no picture and is shown as the plain character.
- A second chart, "File:لغة الإشارة- الأبجدية العربية.jpg" (CC BY-SA 4.0, same author), shows the same letters at lower resolution and was not used.

## Word signs

None. Wikimedia Commons has no openly licensed picture of Egyptian Sign Language or Arabic Sign Language word signs for the direction words (searched: Arabic Sign Language, Egyptian Sign Language, ESL, ArSL, "sign language" with stairs, elevator, left, right). The only word-sign media found were Armenian Sign Language videos, which are another language. The manifest lists each word under `missingWords`; the app fingerspells it.
