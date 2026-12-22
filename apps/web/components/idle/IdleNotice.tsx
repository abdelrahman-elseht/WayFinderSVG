'use client';
// Owns: the line "Touch to keep your route" in the last 5 seconds before a screen resets (P7, T108). Only the line renders when it comes and goes, never the app.
// The spoken copy is a live region that is always there, because a region that appears together with its text is often not read.
import { useSyncExternalStore } from 'react';
import { Hand } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { useIdleNotice } from './idleStore';
import './idle.css';

const never = () => () => {};
export function IdleNotice({ language }: { language: Language }) {
  const shown = useIdleNotice(); const mounted = useSyncExternalStore(never, () => true, () => false);
  if (!mounted) return null;
  return <>
    {shown && <p className="idle-notice" data-testid="idle-notice" aria-hidden="true"><Hand size={22} aria-hidden="true" />{t(language, 'idleKeepRoute')}</p>}
    <span className="sr-only" role="status" data-testid="idle-notice-live">{shown ? t(language, 'idleKeepRoute') : ''}</span>
  </>;
}
