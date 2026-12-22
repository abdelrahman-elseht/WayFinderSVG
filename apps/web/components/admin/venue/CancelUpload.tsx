'use client';
// Owns: the "Cancel" button of a video being compressed or uploaded, and the signal it raises.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bi } from '../CmsFields';

export type Cancel = { running: boolean; start: () => AbortSignal; end: () => void; abort: () => void };
export function useCancel(): Cancel {
  const controller = useRef<AbortController | null>(null); const [running, setRunning] = useState(false);
  // Leaving the editor stops the encoder with it.
  useEffect(() => () => controller.current?.abort(), []);
  return useMemo(() => ({
    running,
    start: () => { controller.current = new AbortController(); setRunning(true); return controller.current.signal; },
    end: () => { controller.current = null; setRunning(false); },
    abort: () => controller.current?.abort(),
  }), [running]);
}
export function CancelUpload({ cancel }: { cancel: Cancel }) {
  return cancel.running ? <button type="button" className="cms-cancel-upload" data-testid="upload-cancel" onClick={cancel.abort}><Bi en="Cancel" ar="إلغاء" /></button> : null;
}
