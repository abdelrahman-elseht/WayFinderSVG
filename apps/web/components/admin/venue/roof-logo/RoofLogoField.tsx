'use client';
// Owns: the logo on a block's roof in the CMS (D130): the switch for any block, and the upload for a block without a shop (a bank desk, a department). A shop's own logo is uploaded with the shop.
// Does not own: the Shops tab around it (../tabs/ShopsTab.tsx) or what visitors see (lib/apply-places.ts roofLogoOf).
import { useState } from 'react';
import { Bi, BiNote, UploadField } from '../../CmsFields';
import { uploadMedia } from '../upload-media';
import { useVenueCms } from '../venue-cms';
import { withRoofLogo } from './roof-logo-model';

export function RoofLogoField({ roomId }: { roomId: string }) {
  const { draft, edit, problems } = useVenueCms();
  const [status, setStatus] = useState<string>(); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState('');
  const tag = draft.roomTags[roomId]; const place = draft.places.find(item => item.roomId === roomId);
  const logo = place ? place.logo : tag?.logo ?? null; const shown = tag?.roofLogo !== false;
  const set = (patch: Parameters<typeof withRoofLogo>[2]) => edit('roomTags', current => withRoofLogo(current, roomId, patch));
  const problem = problems.find(item => item.section === 'roomTags' && item.id === roomId && item.field === 'logo')?.message;
  async function send(file: File) {
    setBusy(true); setFailed('');
    try { set({ logo: (await uploadMedia(file, 'logo', setStatus)).url }); }
    catch (reason) { setStatus('Upload failed / فشل الرفع'); setFailed(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }
  return <div className="shops-media" data-testid="roof-logo">
    <label className="venue-switch"><input type="checkbox" role="switch" checked={shown} data-testid="roof-logo-shown" onChange={event => set({ shown: event.target.checked })} /><Bi en="Show the logo on the block" ar="إظهار اللوجو على البلوك" /></label>
    {place ? !logo && <BiNote en="This shop has no logo yet. Upload it below." ar="لا يوجد لوجو لهذا المحل بعد. ارفعه بالأسفل." /> : <>
      {logo && <div className="shops-picture" data-kind="logo"><img src={logo} alt="" /></div>}
      <UploadField label="Upload a logo for this place / رفع لوجو لهذا المكان" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} status={status} onFile={file => void send(file)} />
      {logo && <button type="button" data-testid="roof-logo-remove" onClick={() => { set({ logo: null }); setStatus(undefined); }}><Bi en="Remove logo" ar="إزالة اللوجو" /></button>}
    </>}
    {(problem || failed) && <p className="cms-field-error" role="alert">{problem || failed}</p>}
  </div>;
}
