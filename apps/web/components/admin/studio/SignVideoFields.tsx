'use client';
// Owns: the staff fields of one sign-language video (a room's, or a shop's): the video, its picture before it plays, the written summary, caption tracks and web links.
// It uploads, and says how far it is; the caller holds the values and where they are stored. Does not own: the rules of the data or the visitor's player.
import { useState } from 'react';
import type { Localized, VideoSource } from '@wayfinding/map-engine';
import { compressingLine } from '../../../lib/media-compress/plan';
import { uploadMedia } from '../venue/upload-media';
import { CancelUpload, useCancel } from '../venue/CancelUpload';
import { useSay } from './language';
import { FilePick } from './Steps';
import { Pair } from './Fields';

export type VideoFile = { url: string; sources?: VideoSource[] };
type Text = { value: string; change: (value: string) => void; placeholder?: string };
export type SignVideoProps = {
  video: { value: VideoFile; change: (value: VideoFile) => void };
  poster: Text; transcript: { en: Text; ar: Text };
  /** Caption tracks as JSON. A shop has none. */ captions?: Text & { error?: string };
  /** Rooms may point at a video on the web; a shop takes uploads only (lib/venue/check.ts). */ links?: boolean;
  /** False until there is a video for the fields below it to belong to. */ hasVideo: boolean;
  disabled?: boolean; testid?: string; error?: string;
};

export function SignVideoFields({ video, poster, transcript, captions, links, hasVideo, disabled, testid, error }: SignVideoProps) {
  const { say } = useSay();
  const [status, setStatus] = useState<Partial<Record<'video' | 'poster', string>>>({}); const [busy, setBusy] = useState(false); const [failed, setFailed] = useState('');
  const [link, setLink] = useState(false); const [track, setTrack] = useState(false);
  const cancel = useCancel();
  async function upload(file: File, kind: 'video' | 'poster') {
    const tell = (text: string) => setStatus(current => ({ ...current, [kind]: text }));
    setBusy(true); setFailed(''); tell(compressingLine(0));
    try {
      // The encoders (AVIF WASM worker, WebCodecs video) load on the first upload, not with the CMS page.
      let last = '';
      const result = await uploadMedia(file, kind, text => { last = text; tell(text); }, kind === 'video' ? { box: 'sign', signal: cancel.start() } : {});
      if (kind === 'video') video.change({ url: result.url, sources: result.sources }); else poster.change(result.url);
      tell(`${last} ${result.url}`);
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') tell(say('Cancelled', 'أُلغي'));
      else { tell(say('Upload failed', 'فشل الرفع')); setFailed(reason instanceof Error ? reason.message : String(reason)); }
    }
    finally { cancel.end(); setBusy(false); }
  }
  const off = disabled || busy;
  return <div className="st-sign" data-testid={testid}>
    <div className="st-sign-files">
      <div className="st-field" data-testid={testid && `${testid}-file`}><b>{say('Video', 'الفيديو')}</b>
        {video.value.url && <video className="st-video" src={video.value.url} poster={poster.value || undefined} controls preload={poster.value ? 'none' : 'metadata'} />}
        <div className="st-actions">
          <FilePick label={video.value.url ? say('Change', 'تغيير') : say('Upload a video', 'رفع فيديو')} accept="video/mp4,video/webm" disabled={off} onFiles={files => void upload(files[0], 'video')} />
          {video.value.url && <button type="button" className="st-btn" data-danger="" disabled={off} onClick={() => video.change({ url: '' })}>{say('Remove', 'إزالة')}</button>}
        </div>
        <p className="st-status" role="status" aria-live="polite">{status.video}</p>
        <CancelUpload cancel={cancel} />
      </div>
      {hasVideo && <div className="st-field" data-testid={testid && `${testid}-poster`}><b>{say('Picture before it plays', 'الصورة قبل التشغيل')}</b>
        {poster.value && <img className="st-poster" src={poster.value} alt="" />}
        <FilePick label={poster.value ? say('Change', 'تغيير') : say('Add a picture', 'إضافة صورة')} accept="image/jpeg,image/png,image/webp,image/avif" disabled={off} onFiles={files => void upload(files[0], 'poster')} />
        <p className="st-status" role="status" aria-live="polite">{status.poster}</p>
      </div>}
    </div>
    {(failed || error) && <p className="st-error" role="alert">{failed || error}</p>}
    {hasVideo && <>
      <Pair en="What is said in the video" ar="ما يقال في الفيديو" rows={3} value={{ en: transcript.en.value, ar: transcript.ar.value }} placeholder={{ en: transcript.en.placeholder, ar: transcript.ar.placeholder }} onChange={(which, value) => transcript[which].change(value)} />
    </>}
    <div className="st-actions">
      {captions && hasVideo && <button type="button" className="st-btn" aria-expanded={track} onClick={() => setTrack(!track)}>{say('Captions', 'الترجمة النصية')}</button>}
      {links && <button type="button" className="st-btn" aria-expanded={link} onClick={() => setLink(!link)}>{say('Use a web link instead', 'استخدام رابط بدلًا من ذلك')}</button>}
    </div>
    {links && (link || video.value.url && !video.value.url.startsWith('/api/media/')) && <>
      <label className="st-field">{say('Video link', 'رابط الفيديو')}<input dir="ltr" value={video.value.url} onChange={event => video.change({ url: event.target.value })} placeholder="/api/media/video.mp4 or https://example.com/video.webm" /></label>
      {hasVideo && <label className="st-field">{say('Picture link', 'رابط الصورة')}<input dir="ltr" value={poster.value} placeholder={poster.placeholder} onChange={event => poster.change(event.target.value)} /></label>}
    </>}
    {captions && hasVideo && (track || captions.error) && <>
      <label className="st-field">{say('Caption tracks (JSON)', 'مسارات الترجمة النصية (JSON)')}<textarea className="st-code" value={captions.value} placeholder={captions.placeholder} aria-invalid={!!captions.error || undefined} onChange={event => captions.change(event.target.value)} /></label>
      {captions.error && <p className="st-error" role="alert">{captions.error}</p>}
    </>}
  </div>;
}
