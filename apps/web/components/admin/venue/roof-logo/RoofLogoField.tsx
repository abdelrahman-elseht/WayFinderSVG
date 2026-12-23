'use client';
// Owns: the logo on a block's roof in the CMS (D130): the switch for any block, and the upload for a block without a shop (a bank desk, a department). A shop's own logo is uploaded with the shop.
// Does not own: the Shops page around it (../tabs/ShopsTab.tsx) or what visitors see (lib/apply-places.ts roofLogoOf).
import { useState } from 'react';
import { useSay } from '../../studio/language';
import { FilePick, Switch } from '../../studio/Steps';
import { uploadMedia } from '../upload-media';
import { useVenueCms } from '../venue-cms';
import { withRoofLogo } from './roof-logo-model';

export function RoofLogoField({ roomId }: { roomId: string }) {
  const { draft, edit, problems } = useVenueCms(); const { say } = useSay();
  const [status, setStatus] = useState<string>(); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState('');
  const tag = draft.roomTags[roomId]; const place = draft.places.find(item => item.roomId === roomId);
  const logo = place ? place.logo : tag?.logo ?? null; const shown = tag?.roofLogo !== false;
  const set = (patch: Parameters<typeof withRoofLogo>[2]) => edit('roomTags', current => withRoofLogo(current, roomId, patch));
  const problem = problems.find(item => item.section === 'roomTags' && item.id === roomId && item.field === 'logo')?.message;
  async function send(file: File) {
    setBusy(true); setFailed('');
    try { set({ logo: (await uploadMedia(file, 'logo', setStatus)).url }); }
    catch (reason) { setStatus(say('Upload failed', 'فشل الرفع')); setFailed(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(false); }
  }
  return <div className="shops-media" data-testid="roof-logo">
    <Switch label={say('Show the logo on the map', 'إظهار اللوجو على الخريطة')} checked={shown} testid="roof-logo-shown" onChange={checked => set({ shown: checked })} />
    {place ? !logo && <p className="st-help">{say('This shop has no logo yet.', 'لا يوجد لوجو لهذا المحل بعد.')}</p> : <>
      {logo && <div className="shops-picture" data-kind="logo"><img src={logo} alt="" /></div>}
      <div className="st-actions">
        <FilePick label={say('Upload a logo for this place', 'رفع لوجو لهذا المكان')} accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} onFiles={files => void send(files[0])} />
        {logo && <button type="button" className="st-btn" data-testid="roof-logo-remove" onClick={() => { set({ logo: null }); setStatus(undefined); }}>{say('Remove logo', 'إزالة اللوجو')}</button>}
      </div>
    </>}
    <p className="st-status" role="status">{place ? '' : status}</p>
    {(problem || failed) && <p className="st-error" role="alert">{problem || failed}</p>}
  </div>;
}
