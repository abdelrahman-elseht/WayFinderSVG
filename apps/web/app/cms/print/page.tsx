// The sheet of one fixed code (T421): A4 or A6, made on the server from what is published, for signed-in staff. The block (T422) is checked here again, so an old or hand-made address cannot print either.
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { PrintButton } from '../../../components/qr/PrintButton';
import { QrCode } from '../../../components/qr/QrCode';
import { adminSignIn } from '../../../lib/admin-auth';
import { printableCode } from '../../../lib/print-code';
import { readVenueState } from '../../../lib/venue-store';
import '../../../components/qr/print.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Print a code', robots: { index: false } };
const FLOORS = { GF: ['Ground floor', 'الطابق الأرضي'], '01': ['First floor', 'الطابق الأول'], '02': ['Second floor', 'الطابق الثاني'] } as const;

export default async function PrintPage({ searchParams }: { searchParams: Promise<{ point?: string | string[]; size?: string | string[] }> }) {
  // proxy.ts does not cover /cms, so the sign-in is checked here, as on /cms itself.
  if (await adminSignIn(await headers()) !== 'ok') redirect('/admin');
  const { point, size } = await searchParams; const paper = size === 'a6' ? 'a6' : 'a4';
  const { published } = await readVenueState(); const code = printableCode(typeof point === 'string' ? point : '', published);
  if ('block' in code) return <main className="print-blocked" data-testid="print-blocked"><h1>This code cannot be printed / لا يمكن طباعة هذا الكود</h1><p>{code.block === 'no-address' ? 'The public address of the map is empty in Venue settings.' : 'The point is not published, or it has no QR sticker.'}</p><p lang="ar" dir="rtl">{code.block === 'no-address' ? 'عنوان الخريطة على الإنترنت فارغ في إعدادات المكان.' : 'النقطة غير منشورة أو ليس عليها ملصق QR.'}</p><p><a href="/cms?tab=points">Back / رجوع</a></p></main>;
  const { name, floorId } = code.point; const [floorEn, floorAr] = FLOORS[floorId]; const en = name.en || name.ar, ar = name.ar || name.en;
  return <main className="print-page">
    <style>{`@page{size:${paper.toUpperCase()} portrait;margin:0}`}</style>
    <PrintButton />
    <section className="print-sheet" data-paper={paper} data-testid="print-sheet">
      <header><h1 lang="ar" dir="rtl">أنت هنا</h1><h1 lang="en">You are here</h1></header>
      <QrCode text={code.url} level="Q" label={`QR: ${code.url}`} />
      <p className="print-scan"><span lang="ar" dir="rtl">امسح الكود بكاميرا الهاتف لفتح الخريطة</span><span lang="en">Scan with your phone camera to open the map</span></p>
      <footer><p><strong lang="ar" dir="rtl">{ar}</strong>{en !== ar && <strong lang="en">{en}</strong>}</p><p><span lang="ar" dir="rtl">{floorAr}</span> · <span lang="en">{floorEn}</span></p><p dir="ltr" className="print-url">{code.url}</p></footer>
    </section>
  </main>;
}
