// Owns: lookup of the build-time map raster (apps/web/public/maps/<building>/<floor>/master.raster.avif) for a floor's SVG asset URL.
// Source of truth for entries: apps/web/lib/map-raster-manifest.json, written by scripts/integration/map-raster.mjs.
// Does not own: fetching/decoding (components/FloorMap.tsx) or generating the raster.
import manifest from './map-raster-manifest.json';

export type MapRaster = { url: string; width: number; height: number };
type ManifestEntry = { url: string; revision: string; width: number; height: number };

const entries = manifest as Record<string, ManifestEntry>;

// `/maps/B03/GF/master.svg?v=...` -> the content-versioned raster URL, or null when no raster was generated for that floor.
export function mapRasterFor(asset: string): MapRaster | null {
  const match = /^\/maps\/([^/]+)\/([^/]+)\/master\.svg(?:\?|$)/.exec(asset);
  const entry = match ? entries[`${match[1]}/${match[2]}`] : undefined;
  return entry ? { url: `${entry.url}?v=${entry.revision}`, width: entry.width, height: entry.height } : null;
}
