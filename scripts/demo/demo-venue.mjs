// Owns: DEMO places for looking at the app before real positions exist (D093): made-up points, sample shops, sample ads and sample offers, every one named DEMO.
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
  ['B03-GF-G-24', 'GF', 'DEMO Book Shop', 'تجريبي مكتبة', 'public', 'open'],
  ['B03-GF-G-47', 'GF', 'DEMO Coffee', 'تجريبي كافيه', 'service', 'open'],
  ['B03-GF-G-46', 'GF', 'DEMO Sports', 'تجريبي رياضة', 'other', 'coming-soon'],
  ['B03-01-F-55', '01', 'DEMO Phones', 'تجريبي موبايلات', 'other', 'open'],
];
/** Several pictures on one shop's card, and a picture with a video on another's. The clip (demo-clip.webm: a square moving on blue, with a quiet tone) was
 * made for this demo with ffmpeg; it shows nothing real. */
const GALLERIES = {
  'B03-GF-G-24': [['#0b356f', '#087864', 'DEMO 1 of 3'], ['#65493d', '#765300', 'DEMO 2 of 3'], ['#5b2a86', '#19756f', 'DEMO 3 of 3']],
  'B03-GF-G-47': [['#65493d', '#765300', 'DEMO coffee'], 'video'],
};
async function galleryMedia(sharp, entries) {
  const list = [];
  for (const entry of entries) {
    if (entry !== 'video') { list.push({ kind: 'image', url: await picture(sharp, 960, 600, entry[0], entry[1], [entry[2], 'Not a real picture']) }); continue; }
    const bytes = await readFile(path.join(import.meta.dirname, 'demo-clip.webm'));
    const name = `${createHash('sha256').update(bytes).digest('hex')}.webm`;
    await writeFile(path.join(media, name), bytes);
    list.push({ kind: 'video', url: `/api/media/${name}`, poster: await picture(sharp, 640, 360, '#0b356f', '#0b356f', ['DEMO video', 'Not a real video']) });
  }
  return list;
}
/** Days from the day of the seed. One of each kind staff can meet: showing, coming, ended, switched off, and on a shop that is not open yet. */
const OFFERS = [
  ['demo-offer-books', 'B03-GF-G-24', 'DEMO 20% off all books', 'تجريبي خصم 20% على كل الكتب', 'Sample offer. Not a real discount.', 'عرض تجريبي وليس خصمًا حقيقيًا.', 0, 30, ['#0b356f', '#087864', '20%']],
  ['demo-offer-coffee', 'B03-GF-G-47', 'DEMO Second coffee free', 'تجريبي القهوة الثانية مجانًا', '', '', 0, 14, ['#65493d', '#765300', '1 + 1']],
  ['demo-offer-phones', 'B03-01-F-55', 'DEMO Free screen protector', 'تجريبي حماية شاشة مجانية', 'Sample offer on another floor.', 'عرض تجريبي في طابق آخر.', 0, 30, null],
  ['demo-offer-next', 'B03-GF-G-24', 'DEMO Back to school', 'تجريبي العودة للمدارس', '', '', 31, 60, null],
  ['demo-offer-over', 'B03-GF-G-47', 'DEMO Last week only', 'تجريبي الأسبوع الماضي فقط', '', '', -10, -3, null],
  ['demo-offer-soon', 'B03-GF-G-46', 'DEMO Opening offer', 'تجريبي عرض الافتتاح', '', '', 0, 30, null],
  ['demo-offer-off', 'B03-GF-G-43', 'DEMO Shop not allowed', 'تجريبي محل غير مسموح له', '', '', 0, 30, null],
];
const OFFER_SHOPS = ['B03-GF-G-24', 'B03-GF-G-47', 'B03-GF-G-46', 'B03-01-F-55'];
/** Invented marks, one of each kind a roof has to carry (docs/mall/roof-logos.md): dark, white (outlined on a pale roof), wide, and one that fills its own square. No real brand. */
const LOGOS = {
  'B03-GF-G-24': '<path d="M20 50q38-22 76 0v96q-38-22-76 0zM172 50q-38-22-76 0v96q38-22 76 0z" fill="#0b2a5b"/>',
  'B03-GF-G-47': '<path d="M40 74h92v44a46 46 0 0 1-92 0z" fill="#fff"/><path d="M132 86h14a18 18 0 0 1 0 36h-16" fill="none" stroke="#fff" stroke-width="11"/><path d="M66 58q-10-14 0-28M96 58q-10-14 0-28" fill="none" stroke="#fff" stroke-width="9"/>',
  'B03-GF-G-46': '<path d="M4 124 62 68l28 24 42-40 56 72z" fill="#087864"/><path d="M4 136h184v10H4z" fill="#e0662b"/>',
  'B03-01-F-55': '<rect width="192" height="192" fill="#5b2a86"/><rect x="66" y="34" width="60" height="124" rx="12" fill="#ffd166"/><circle cx="96" cy="142" r="7" fill="#5b2a86"/>',
};
/** A place without a shop that has its own logo. */
const PLACE_LOGO = ['B03-GF-G-29', '<circle cx="96" cy="96" r="84" fill="#19756f"/><path d="M96 34 148 96 96 158 44 96z" fill="#ffd166"/>'];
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

async function logoFile(sharp, shapes) {
  const bytes = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192">${shapes}</svg>`)).webp({ lossless: true }).toBuffer();
  const name = `${createHash('sha256').update(bytes).digest('hex')}.webp`;
  await writeFile(path.join(media, name), bytes);
  return `/api/media/${name}`;
}

/** The venue with the demo records added. Settings stay as staff have them; real points, shops, ads and offers stay too. Room tags only gain the demo shops' switch for offers and one place's logo. */
export function withDemo(venue, shops, ads, offers = [], defaultTags = {}, placeLogo = null) {
  const isDemo = id => id.startsWith('demo-');
  const roomTags = { ...(venue.roomTags ?? defaultTags) };
  if (offers.length) for (const id of OFFER_SHOPS) roomTags[id] = { ...roomTags[id], offers: true };
  if (placeLogo) roomTags[PLACE_LOGO[0]] = { ...roomTags[PLACE_LOGO[0]], logo: placeLogo };
  const taken = new Set(shops.map(shop => shop.roomId));
  return {
    ...venue,
    points: [...venue.points.filter(item => !isDemo(item.id)), ...DEMO_POINTS],
    places: [...venue.places.filter(item => !taken.has(item.roomId)), ...shops],
    ads: [...venue.ads.filter(item => !isDemo(item.id)), ...ads],
    offers: [...venue.offers.filter(item => !isDemo(item.id)), ...offers],
    ...(venue.roomTags || offers.length || placeLogo ? { roomTags } : {}),
  };
}

/** `days` from today where the venue is. */
const dayFrom = (timeZone, days) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now() + days * 86_400_000);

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
  // `roomTags` is left out on purpose: withDemo() starts it from the building's own tags.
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
  for (const [roomId, floorId, en, ar, category, status] of SHOPS) {
    const gallery = GALLERIES[roomId] ? await galleryMedia(sharp, GALLERIES[roomId]) : null;
    shops.push({
    roomId, floorId, name: both(en, ar), category, status, photo: gallery?.find(item => item.kind === 'image')?.url ?? null, ...(gallery ? { media: gallery } : {}),
    logo: await logoFile(sharp, LOGOS[roomId]),
    description: both('Sample shop for trying the app. Not a real shop.', 'محل تجريبي لتجربة التطبيق. ليس محلًا حقيقيًا.'),
    });
  }
  const ads = [];
  for (const [id, name, from, to] of ADS) ads.push({ id, name, kind: 'image', url: await picture(sharp, 1920, 1080, from, to, [name.toUpperCase(), 'Not a real advertisement']), poster: null, durationSeconds: 5, active: true });
  const zone = state.published.settings?.timeZone ?? 'Africa/Cairo'; const offers = [];
  for (const [id, roomId, en, ar, detailsEn, detailsAr, from, to, look] of OFFERS) offers.push({
    id, roomId, title: both(en, ar), details: both(detailsEn, detailsAr), image: look ? await picture(sharp, 960, 540, look[0], look[1], [look[2], 'DEMO']) : null, firstDay: dayFrom(zone, from), lastDay: dayFrom(zone, to),
  });
  const placeLogo = await logoFile(sharp, PLACE_LOGO[1]);
  const tags = JSON.parse(await readFile(path.join(root, 'apps/web/lib/venue/default-room-tags.json'), 'utf8'));
  await writeFile(marker, 'The venue file holds demo data. Run `npm run demo:remove` to take it out.\n');
  await writeState({ ...state, draft: withDemo(state.draft, shops, ads, offers, tags, placeLogo), published: withDemo(state.published, shops, ads, offers, tags, placeLogo) });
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
