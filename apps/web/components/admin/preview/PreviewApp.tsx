'use client';
// Owns: the page inside the preview frame (D169): the visitor app itself, told to fetch the drafts, to count nothing and to keep nothing in the browser.
// It asks the editor around it for map paths that are not saved yet and draws only after the answer. Does not own: the dialog around the frame (VisitorPreview.tsx).
import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { VenueProvider } from '../../venue/VenueProvider';
import { PageSourceProvider, type PageSource } from '../../venue/page-source';
import { WayfindingApp } from '../../WayfindingApp';
import { a11yStore } from '../../a11y/a11y-store';
import type { VenueResponse } from '../../../lib/venue';
import type { PreviewGraphs, PreviewPayload } from '../../../lib/preview-data';
import { PREVIEW_CLOSE, PREVIEW_GRAPHS, PREVIEW_READY } from './messages';
import { PreviewFailed } from './PreviewFailed';

type Props = { venue: VenueResponse; serverTime: number; app: ComponentProps<typeof WayfindingApp> };
type Data = { venue: VenueResponse; app: Props['app']; source: PageSource };
const VENUE_URL = '/api/admin/preview';
const floorAddress = (id: string, revision: string) => `${VENUE_URL}/navigation/${id}${revision ? `?revision=${encodeURIComponent(revision)}` : ''}`;
const plain: PageSource = { venueGet: (_url, init) => fetch(VENUE_URL, init), navigationUrl: floorAddress };
const postGraphs = (graphs: PreviewGraphs) => fetch(VENUE_URL, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-CMS-Editor': '1' }, body: JSON.stringify({ graphs }) });

/** The drafts again, with the unsaved graphs in place. Floors are handed to the app (and its route worker) as addresses of memory, so both read the same copy. */
async function withGraphs(props: Props, graphs: PreviewGraphs): Promise<Data> {
  const response = await postGraphs(graphs);
  if (!response.ok) throw new Error(`preview ${response.status}`);
  const data = await response.json() as PreviewPayload;
  const urls = new Map(Object.entries(data.floors).map(([id, floor]) => [id, URL.createObjectURL(new Blob([JSON.stringify(floor)], { type: 'application/json' }))]));
  const floorId = props.app.floorBundle!.floorData.floor.id;
  return {
    venue: data.venue,
    app: { ...props.app, settings: data.settings, floorDirectories: data.directories, floorBundle: data.maps[floorId], initialRevision: data.floors[floorId].revision },
    source: {
      navigationUrl: (id, revision) => urls.get(id) ?? floorAddress(id, revision),
      venueGet: async () => { const next = await postGraphs(graphs); return next.ok ? Response.json((await next.json() as PreviewPayload).venue) : next; },
    },
  };
}

export function PreviewApp(props: Props) {
  a11yStore.memoryOnly();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const fresh = useMemo<Data>(() => ({ venue: props.venue, app: props.app, source: plain }), [props.venue, props.app]);
  const [graphs, setGraphs] = useState<PreviewGraphs | null>(null);
  useEffect(() => {
    if (window.parent === window) { setGraphs({}); return; }
    const answer = (event: MessageEvent) => {
      if (event.source !== window.parent || event.origin !== window.location.origin || event.data?.type !== PREVIEW_GRAPHS) return;
      setGraphs(current => current ?? event.data.graphs ?? {});
    };
    // Escape closes the preview, unless it has something of its own open to close.
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"],[role="alertdialog"]')) window.parent.postMessage({ type: PREVIEW_CLOSE }, window.location.origin);
    };
    window.addEventListener('message', answer); window.addEventListener('keydown', escape, true);
    window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => { window.removeEventListener('message', answer); window.removeEventListener('keydown', escape, true); };
  }, []);
  const changed = !!graphs && Object.keys(graphs).length > 0;
  useEffect(() => {
    if (!changed) return;
    let live = true;
    withGraphs(props, graphs!).then(next => { if (live) setData(next); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [graphs, changed, props]);
  const shown = changed ? data : graphs && fresh;
  if (failed) return <PreviewFailed />;
  if (!shown) return <p role="status">Loading the preview… / جارٍ تحميل المعاينة…</p>;
  return <PageSourceProvider value={shown.source}><VenueProvider initial={shown.venue} serverTime={props.serverTime}><WayfindingApp {...shown.app} /></VenueProvider></PageSourceProvider>;
}
