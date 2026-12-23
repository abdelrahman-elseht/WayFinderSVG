'use client';
// Owns: the QR part of a point's form in the CMS (T421, T422): the code itself, its address, the SVG file and the print page, or the reason why there is no code yet.
// Does not own: when a code may be printed (lib/print-code.ts), the printed sheet (app/cms/print) or the encoder (lib/qr.ts).
import { useSay } from '../studio/language';
import { QrCode } from '../../qr/QrCode';
import { printableCode, type PrintBlock } from '../../../lib/print-code';
import { qrSvgFile } from '../../../lib/qr';
import type { VenueData } from '../../../lib/venue';
import './point-code.css';

const REASONS: Record<PrintBlock, { en: string; ar: string }> = {
  'no-address': { en: 'No code yet: the public address of the map is empty. Set it in Venue settings, publish, and come back.', ar: 'لا يوجد كود بعد: عنوان الخريطة على الإنترنت فارغ. أضفه في إعدادات المكان ثم انشر وارجع هنا.' },
  'not-published': { en: 'No code yet: publish this point first. A code for a point visitors do not have would only open the map.', ar: 'لا يوجد كود بعد: انشر هذه النقطة أولًا. كود نقطة لا يراها الزوار سيفتح الخريطة فقط.' },
  'unpublished-edit': { en: 'This point has changes that are not published. Publish them, then print.', ar: 'في هذه النقطة تغييرات غير منشورة. انشرها ثم اطبع.' },
};
export function PointCode({ pointId, draft, published }: { pointId: string; draft: VenueData; published: VenueData }) {
  const { say } = useSay();
  const code = printableCode(pointId, published, draft);
  if ('block' in code) return <div data-testid="point-code-blocked" data-block={code.block}><p className="st-warn">{say(REASONS[code.block].en, REASONS[code.block].ar)}</p></div>;
  const download = () => {
    const link = document.createElement('a'); const address = URL.createObjectURL(new Blob([qrSvgFile(code.url, code.point.name.en || code.point.name.ar)], { type: 'image/svg+xml' }));
    link.href = address; link.download = `qr-${code.point.id}.svg`; link.click(); setTimeout(() => URL.revokeObjectURL(address), 1000);
  };
  return <div className="points-code" data-testid="point-code">
    <QrCode text={code.url} level="Q" label={`QR: ${code.url}`} />
    <div><p dir="ltr"><code>{code.url}</code></p>
      <button type="button" className="st-btn" onClick={download} data-testid="point-code-svg">{say('Download SVG', 'تنزيل SVG')}</button>
      {(['a4', 'a6'] as const).map(size => <a key={size} className="st-btn" href={`/cms/print?point=${code.point.id}&size=${size}`} target="_blank" rel="noopener" data-testid={`point-code-${size}`}>{say(`Print ${size.toUpperCase()}`, `طباعة ${size.toUpperCase()}`)}</a>)}</div>
    <p className="st-help">{say('Print one and scan it with an iPhone and an Android phone before printing the rest.', 'اطبع كودًا واحدًا وجرّبه بهاتف iPhone وهاتف Android قبل طباعة الباقي.')}</p>
  </div>;
}
