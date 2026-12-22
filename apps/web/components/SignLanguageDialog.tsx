'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, FileText, Hand, Play, X } from 'lucide-react';
import type { Language, Room, SignLanguageVideo } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { roomName } from '../lib/display-name';
import { useIdleHold } from './idle/idleStore';
import { useVideoSource } from '../lib/video-source';

type Props = {
  room: Room;
  video: SignLanguageVideo;
  language: Language;
  onClose: () => void;
};

export function SignLanguageDialog({ room, video, language, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<Element | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  useIdleHold(playing);

  useEffect(() => {
    openerRef.current = document.activeElement;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') {
        const dialog = closeRef.current?.closest('[role="dialog"]');
        const focusable = dialog ? Array.from(dialog.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, video, summary, [tabindex]:not([tabindex="-1"])')).filter(element => !element.hasAttribute('disabled')) : [];
        if (focusable.length < 2) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (openerRef.current && 'focus' in openerRef.current && typeof openerRef.current.focus === 'function') openerRef.current.focus();
    };
  }, [onClose]);

  const transcript = video.transcript?.[language];
  const videoSrc = useVideoSource(video.url, video.sources);

  return (
    <div
      className="sign-language-backdrop"
      role="presentation"
      onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        className="sign-language-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sign-language-dialog-title"
        data-testid="sign-language-dialog"
        onMouseDown={event => event.stopPropagation()}
      >
        <header className="sign-language-dialog-header">
          <div>
            <p className="eyebrow">{t(language, 'signLanguageDescription')}</p>
            <h2 id="sign-language-dialog-title">{roomName(room, language)}</h2>
            <p className="sign-language-dialog-code"><bdi>{room.code}</bdi></p>
          </div>
          <button ref={closeRef} type="button" className="icon-button" onClick={onClose} aria-label={t(language, 'close')}>
            <X size={20} />
          </button>
        </header>
        <div className="sign-language-player-wrap">
          {loading && !failed && <p className="sign-language-status" role="status">{t(language, 'signLanguageLoading')}</p>}
          {failed && <div className="sign-language-error" role="alert"><AlertTriangle size={18} /><p>{t(language, 'signLanguageError')}</p></div>}
          <video
            className="sign-language-player"
            controls
            preload="metadata"
            poster={video.poster}
            aria-label={`${t(language, 'signLanguageDescription')}: ${roomName(room, language)}`}
            onLoadedData={() => setLoading(false)}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
            onError={() => { setLoading(false); setFailed(true); setPlaying(false); }}
          >
            {videoSrc && <source src={videoSrc} />}
            {video.captions?.map(caption => <track key={`${caption.language}-${caption.src}`} kind="captions" src={caption.src} srcLang={caption.language} label={caption.label[language]} default={caption.default} />)}
          </video>
        </div>
        <div className="sign-language-dialog-footer">
          {video.language && <span className="sign-language-language"><Hand size={16} />{video.language}</span>}
          {transcript && <details className="sign-language-transcript"><summary><FileText size={15} />{t(language, 'signLanguageTranscript')}</summary><p>{transcript}</p></details>}
        </div>
      </section>
    </div>
  );
}

export function SignLanguageAction({ language, onClick, disabled = false }: { language: Language; onClick: () => void; disabled?: boolean }) {
  const alternateLanguage = language === 'en' ? 'ar' : 'en';
  return (
    <button type="button" className="sign-language-action" disabled={disabled} onClick={event => { event.currentTarget.focus(); onClick(); }} aria-haspopup="dialog" data-testid="sign-language-action">
      <span className="sign-language-action-icon"><Hand size={18} /></span>
      <span className="sign-language-action-copy">
        <strong>{t(language, 'signLanguageDescription')}</strong>
        <small lang={alternateLanguage} dir={alternateLanguage === 'ar' ? 'rtl' : 'ltr'}>{t(alternateLanguage, 'signLanguageDescription')}</small>
      </span>
      <Play size={15} fill="currentColor" aria-hidden="true" />
    </button>
  );
}
