'use client';
// Owns: how the last step of a page opens the preview (D169). The studio provides it (CmsEditor.tsx): it saves what is not saved, then opens the dialog.
import { createContext } from 'react';

/** `publish` is the page's own publish, offered again inside the preview: a ref, because saving first changes what it must send. */
export const PreviewContext = createContext<((publish: { current: () => void }) => void) | null>(null);
