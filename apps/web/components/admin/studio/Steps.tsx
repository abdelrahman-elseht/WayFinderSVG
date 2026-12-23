'use client';
// Owns: the parts every step page is made of: a numbered step (only a faint heading until it is reached), a segmented choice, a switch,
// a setting on one line that opens in place, a file button and the list heading. Their look is studio.css.
// Does not own: what a page puts in them, or which line is open (the page keeps one open at a time).
import { useContext, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { PreviewContext } from '../preview/preview-context';
import './studio.css';

export function Step({ number, title, reached = true, children, label }: { number: number; title: string; reached?: boolean; children?: ReactNode; label?: string }) {
  const id = useId();
  return <section className="st-step" data-step={number} data-reached={reached || undefined} aria-labelledby={label ? undefined : id} aria-label={label}>
    <h3 id={id}><span aria-hidden="true">{number}</span>{title}</h3>{reached && children}
  </section>;
}

export function Segmented<T extends string>({ label, value, options, onChange, disabled, testid }: { label: string; value: T | undefined; options: readonly { value: T; label: string }[]; onChange: (value: T) => void; disabled?: boolean; testid?: string }) {
  return <div className="st-seg" role="group" aria-label={label} data-testid={testid}>
    {options.map(option => <button key={option.value} type="button" aria-pressed={option.value === value} disabled={disabled} data-testid={testid && `${testid}-${option.value}`} onClick={() => { if (option.value !== value) onChange(option.value); }}>{option.label}</button>)}
  </div>;
}

export function Switch({ label, help, checked, mixed, onChange, testid, disabled }: { label: ReactNode; help?: ReactNode; checked: boolean; mixed?: boolean; onChange: (checked: boolean) => void; testid?: string; disabled?: boolean }) {
  return <label className="st-switch">
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} data-testid={testid} ref={box => { if (box) box.indeterminate = !!mixed; }} onChange={event => onChange(event.target.checked)} />
    <span><b>{label}</b>{help && <small>{help}</small>}</span>
  </label>;
}

/** One secondary setting: its name and current value; pressing it opens the controls in place. A problem stays visible while closed. */
export function Row({ title, value, open, onToggle, error, testid, children }: { title: string; value?: ReactNode; open: boolean; onToggle: () => void; error?: string; testid?: string; children: ReactNode }) {
  // Once opened the controls stay, hidden, so closing a line never stops an upload or loses what was typed in it.
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);
  return <div className="st-row">
    <button type="button" className="st-line" aria-expanded={open} onClick={onToggle} data-testid={testid}><ChevronRight aria-hidden="true" /><b>{title}</b>{!open && value && <span>{value}</span>}</button>
    {error && <p className="st-error" role="alert">{error}</p>}
    <div className="st-open" hidden={!open}>{(open || opened) && children}</div>
  </div>;
}

export function FilePick({ label, accept, disabled, onFiles, multiple, testid }: { label: ReactNode; accept: string; disabled?: boolean; multiple?: boolean; testid?: string; onFiles: (files: File[]) => void }) {
  return <label className="st-btn st-file" data-disabled={disabled || undefined} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!disabled && event.dataTransfer.files.length) onFiles([...event.dataTransfer.files]); }}>
    {label}<input type="file" className="sr-only" accept={accept} multiple={multiple} disabled={disabled} data-testid={testid} onChange={event => { const files = [...event.target.files ?? []]; event.currentTarget.value = ''; if (files.length) onFiles(files); }} />
  </label>;
}

export function Group({ title, children }: { title: string; children: ReactNode }) {
  return <div className="st-group"><h4>{title}</h4><ul>{children}</ul></div>;
}

/** The end of the last step: what changed, then "Publish" and "Save for later", which appear once there is something to do. */
export function Finish({ changed, unsaved, unpublished, busy, onPublish, onSave, say, testid, children }: {
  changed: readonly string[]; unsaved: boolean; unpublished: boolean; busy: boolean; onPublish: () => void; onSave: () => void; say: (en: string, ar: string) => string;
  /** `<testid>-publish` and `<testid>-save`. */ testid: string; /** Warnings and errors, above the buttons. */ children?: ReactNode;
}) {
  const preview = useContext(PreviewContext);
  const latestPublish = useRef(onPublish); latestPublish.current = onPublish;
  return <>
    {changed.length ? <p data-testid={`${testid}-changes`}><b>{say('You changed:', 'غيّرت:')}</b> {changed.join(say('; ', '؛ '))}.</p>
      : !unsaved && !unpublished && <p className="st-help">{say('Nothing changed yet.', 'لم يتغير شيء بعد.')}</p>}
    {children}
    {(unsaved || unpublished) && <button type="button" className="st-publish" disabled={busy} onClick={onPublish} data-testid={`${testid}-publish`}>{say('Publish', 'نشر')}</button>}
    {unsaved && <button type="button" className="st-later" disabled={busy} onClick={onSave} data-testid={`${testid}-save`}>{say('Save for later', 'احفظ لوقت لاحق')}</button>}
    {preview && (unsaved || unpublished) && <><button type="button" className="st-later" disabled={busy} onClick={() => preview(latestPublish)} data-testid={`${testid}-preview-open`}>{say('Preview', 'معاينة')}</button>
      <p className="st-help">{unsaved ? say('Preview saves your changes first. Visitors still do not see them.', 'المعاينة تحفظ تغييراتك أولًا، ولا يراها الزوار بعد.') : say('See it as visitors will, before you publish.', 'شاهده كما سيراه الزوار قبل النشر.')}</p></>}
  </>;
}
