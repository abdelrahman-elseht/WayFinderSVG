// Owns: DEMO places for looking at the app before real positions exist (D093): made-up points, sample shops and sample ads, every one named DEMO.
// Never part of the default venue data: nothing here is read unless someone runs `npm run demo:seed`. `npm run demo:remove` puts the venue file back.
// The positions are invented. They are on corridors so routes work, and say nothing about where anything really is.
// Usage and limits: docs/mall/quick-buttons.md.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const store = path.resolve(process.env.WAYFINDING_VENUE_STORE || path.join(root, '.data/venue/B03.json'));
const media = path.resolve(process.env.WAYFINDING_MEDIA_STORE || path.join(root, '.data/media'));
/** Present while the venue file holds demo data; `before` is the real file, kept to put back. */
const marker = `${store}.demo`, before = `${store}.before-demo`;

const both = (en, ar) => ({ en, ar });
const point = (id, floorId, at, edgeId, linkAt, en, ar, extra = {}) => ({ id, floorId, point: at, link: { edgeId, at: linkAt }, name: both(`DEMO ${en}`, `تجريبي ${ar}`), qr: false, active: true, ...extra });
export const DEMO_POINTS = [
  point('demo-atm-gf', 'GF', [1867, 1481.8], 'B03-GF-admin-5889b208bae64b339722b269413eee39', [1866.9833790718549, 1481.8020075746367], 'ATM', 'ماكينة ATM', { facility: 'atm' }),
  point('demo-atm-01', '01', [1956, 752], 'B03-01-e0044', [1955.7747570529912, 720.8775138728772], 'ATM', 'ماكينة ATM', { facility: 'atm' }),
  point('demo-exit-gf', 'GF', [1399.9, 986.3], 'B03-GF-admin-c0f033a4a41b4fe9945067b15060e07e', [1399.897325738721, 986.299875130777], 'Side exit', 'خروج جانبي', { facility: 'exit' }),
  point('demo-info-02', '02', [958.6, 917.5], 'B03-02-center-edge-009', [950.85967, 955.02139], 'Information desk', 'استعلامات', { facility: 'info' }),
  point('demo-qr-gf', 'GF', [2379.9, 1282.5], 'B03-GF-v2-e-426a3deb5ed9', [2379.911334972388, 1282.5000617733854], 'QR spot, entrance', 'نقطة QR عند المدخل', { qr: true }),
  point('demo-qr-01', '01', [1691.7, 728.2], 'B03-01-e0041', [1691.696959758678, 728.1729980182467], 'QR spot, floor 1', 'نقطة QR في الدور الأول', { qr: true }),
  point('demo-screen', 'GF', [1863, 1451], 'B03-GF-v2-e-ffd77cd5f5f5', [1862.8447959429193, 1451.1447641818795], 'Screen position', 'مكان الشاشة', { screenId: 'demo' }),
];
const SHOPS = [
  ['B03-GF-G-24', 'GF', 'DEMO Book Shop', 'تجريبي مكتبة', 'public', 'open', '#0b356f'],
  ['B03-GF-G-47', 'GF', 'DEMO Coffee', 'تجريبي كافيه', 'service', 'open', '#65493d'],
  ['B03-GF-G-46', 'GF', 'DEMO Sports', 'تجريبي رياضة', 'other', 'coming-soon', '#087864'],
  ['B03-01-F-55', '01', 'DEMO Phones', 'تجريبي موبايلات', 'other', 'open', '#765300'],
];
const ADS = [['demo-ad-1', 'DEMO ad 1', '#0b356f', '#087864'], ['demo-ad-2', 'DEMO ad 2', '#65493d', '#765300']];

const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
/** A picture drawn here, so no image file is committed. Stored under a name the media route accepts. */
async function picture(sharp, width, height, from, to, lines) {
  const size = Math.round(height / 7);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/>${lines.map((line, i) => `<text x="50%" y="${Math.round(height * (.45 + i * .22))}" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${i ? Math.round(size / 2) : size}" fill="#fff">${escape(line)}</text>`).join('')}</svg>`;
  const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
  const name = `${createHash('sha256').update(bytes).digest('hex')}.png`;
  await writeFile(path.join(media, name), bytes);
  return `/api/media/${name}`;
}

/** The venue with the demo records added. Settings and room tags stay as staff have them; real points, shops and ads stay too. */
export function withDemo(venue, shops, ads) {
  const isDemo = id => id.startsWith('demo-');
  const taken = new Set(shops.map(shop => shop.roomId));
  return {
    ...venue,
    points: [...venue.points.filter(item => !isDemo(item.id)), ...DEMO_POINTS],
    places: [...venue.places.filter(item => !taken.has(item.roomId)), ...shops],
    ads: [...venue.ads.filter(item => !isDemo(item.id)), ...ads],
  };
}

async function writeState(state) {
  const temporary = `${store}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`);
  await rename(temporary, store);
}

/** The venue file as the app reads it when there is none yet. */
async function emptyState() {
  const venue = {
    settings: { idleSeconds: 20, defaultLanguage: 'en', adsEnabled: true, adsOnPhones: false, publicBaseUrl: null, timeZone: 'Africa/Cairo', offersLabel: both('Offers', 'العروض') },
    points: [], retiredPointIds: [], places: [], ads: [], offers: [],
  };
  // `roomTags` is left out on purpose: the app fills in the building's own tags for a missing section.
  return { schemaVersion: 1, draft: venue, published: venue, closures: [] };
}

async function seed() {
  const sharp = (await import('sharp')).default;
  await mkdir(path.dirname(store), { recursive: true });
  await mkdir(media, { recursive: true });
  if (!existsSync(marker)) {
    if (existsSync(store)) await copyFile(store, before);
    else await rm(before, { force: true });
  }
  const state = existsSync(store) ? JSON.parse(await readFile(store, 'utf8')) : await emptyState();
  if (state.schemaVersion !== 1) throw new Error(`Unknown venue file format in ${store}`);
  const shops = [];
  for (const [roomId, floorId, en, ar, category, status, color] of SHOPS) shops.push({
    roomId, floorId, name: both(en, ar), category, status, photo: null,
    logo: await picture(sharp, 256, 256, color, color, ['DEMO']),
    description: both('Sample shop for trying the app. Not a real shop.', 'محل تجريبي لتجربة التطبيق. ليس محلًا حقيقيًا.'),
  });
  const ads = [];
  for (const [id, name, from, to] of ADS) ads.push({ id, name, kind: 'image', url: await picture(sharp, 1920, 1080, from, to, [name.toUpperCase(), 'Not a real advertisement']), poster: null, durationSeconds: 5, active: true });
  await writeFile(marker, 'The venue file holds demo data. Run `npm run demo:remove` to take it out.\n');
  await writeState({ ...state, draft: withDemo(state.draft, shops, ads), published: withDemo(state.published, shops, ads) });
  console.log(`DEMO data written to ${store}.\nOpen /?screen=demo for the demo screen. Remove it with: npm run demo:remove`);
}

async function remove() {
  if (!existsSync(marker)) { console.log('No demo data here, nothing changed.'); return; }
  if (existsSync(before)) await rename(before, store);
  else await rm(store, { force: true });
  await rm(marker, { force: true });
  console.log('DEMO data removed: the venue file is as it was before the seed.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await (process.argv[2] === 'remove' ? remove() : seed());
