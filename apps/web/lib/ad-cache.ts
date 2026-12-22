// Owns: keeping the files of the published ads on the screen itself, so the loop starts at once and goes on without a network (D081). Browser only.
// The Cache Storage API needs https or localhost, which every screen has. Without it the files come from the network and the browser's own cache.
// Does not own: which ad shows when (ad-loop.ts).
// Tests: tests/unit/ad-cache.test.ts
const CACHE = 'wayfinding-ads-v1';
const pending = new Map<string, Promise<Blob>>();
const storage = async () => { try { return typeof caches === 'undefined' ? null : await caches.open(CACHE); } catch { return null; } };

async function download(url: string): Promise<Blob> {
  // Low priority: a visitor's floor data goes first on a slow line.
  const response = await fetch(url, { priority: 'low' } as RequestInit);
  if (!response.ok) throw new Error(`Ad file failed (${response.status})`);
  const blob = await response.blob();
  try { await (await storage())?.put(url, new Response(blob, { headers: { 'Content-Type': blob.type } })); } catch { /* disk full: this showing still has the file */ }
  return blob;
}
/** The whole file. Two callers of the same address share one download. */
export async function adFile(url: string): Promise<Blob> {
  const kept = await (await storage())?.match(url).catch(() => undefined);
  if (kept) return kept.blob();
  let request = pending.get(url);
  if (!request) { request = download(url).finally(() => pending.delete(url)); pending.set(url, request); }
  return request;
}

let warming = 0;
/** Fetches what is missing, one file at a time, and forgets files no ad uses. A failure is left for the next call. */
export async function keepAdFiles(urls: readonly string[]): Promise<void> {
  const mine = ++warming; const cache = await storage();
  if (!cache) return;
  try {
    const wanted = new Set(urls);
    for (const request of await cache.keys()) if (!wanted.has(new URL(request.url).pathname)) await cache.delete(request);
    for (const url of wanted) {
      if (mine !== warming) return;
      if (!await cache.match(url)) await adFile(url).catch(() => undefined);
    }
  } catch { /* storage refused: the loop loads from the network */ }
}
