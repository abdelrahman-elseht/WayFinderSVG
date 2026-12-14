'use client';
// Owns: loading a floor's ink drawing as a GPU texture (pre-rendered raster decoded off the main thread, SVG canvas as the fallback),
// the per-asset promise cache and the already-decoded lookup that lets a revisited floor get its texture in its first render.
// Does not own: what is drawn with it (FloorLayer.tsx), uploading ahead of time (floorWarmup.ts) or the raster manifest (../../lib/map-raster.ts).
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { mapRasterFor } from '../../lib/map-raster';

const MAP_TEXTURE_WIDTH = 2048;
const MAP_TEXTURE_HEIGHT = 1024;
// The map drawing is a transparent ink layer under the room blocks; block roofs are plain colour and sample no texture.
export type FloorTextures = { inkTexture: THREE.Texture };
const floorTextureCache = new Map<string, Promise<FloorTextures>>();
const decoded = new Map<string, FloorTextures>();

function inkTextureFrom(source: THREE.Texture['image'], flipY: boolean): THREE.Texture {
  const texture = new THREE.Texture(source);
  texture.flipY = flipY;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Pre-rendered raster (scripts/integration/map-raster.mjs): fetched and decoded off the main thread.
async function loadRasterTexture(url: string): Promise<FloorTextures> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Map raster unavailable');
  // ImageBitmap uploads ignore UNPACK_FLIP_Y, so flip while decoding and keep texture.flipY off.
  const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  return { inkTexture: inkTextureFrom(bitmap, false) };
}

// Fallback: rasterize the source SVG on the main thread (slow on weak CPUs; only used when the raster is missing or undecodable).
function loadSvgTexture(asset: string): Promise<FloorTextures> {
  return new Promise<FloorTextures>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = MAP_TEXTURE_WIDTH;
      canvas.height = MAP_TEXTURE_HEIGHT;
      const ink = canvas.getContext('2d');
      if (!ink) {
        reject(new Error('Map canvas unavailable'));
        return;
      }
      // Stretch the intrinsic viewBox to texture dimensions; the map plane restores its plan ratio.
      ink.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve({ inkTexture: inkTextureFrom(canvas, true) });
    };
    image.onerror = () => reject(new Error('Map image unavailable'));
    image.src = asset;
  });
}

export function loadFloorTextures(asset: string): Promise<FloorTextures> {
  const cached = floorTextureCache.get(asset);
  if (cached) return cached;
  const raster = mapRasterFor(asset);
  const promise = raster ? loadRasterTexture(raster.url).catch(() => loadSvgTexture(asset)) : loadSvgTexture(asset);
  floorTextureCache.set(asset, promise);
  void promise.then(textures => { decoded.set(asset, textures); }, () => {
    if (floorTextureCache.get(asset) === promise) floorTextureCache.delete(asset);
  });
  return promise;
}

export function preloadFloorTexture(asset: string): Promise<void> {
  return loadFloorTextures(asset).then(() => undefined);
}

export function useFloorTexture(asset: string) {
  const [loaded, setLoaded] = useState<{ asset: string; textures: FloorTextures } | undefined>(() => { const textures = decoded.get(asset); return textures ? { asset, textures } : undefined; });
  useEffect(() => {
    let disposed = false;
    loadFloorTextures(asset).then(textures => {
      if (!disposed) setLoaded(current => current?.asset === asset && current.textures === textures ? current : { asset, textures });
    }).catch(() => {});
    return () => { disposed = true; };
  }, [asset]);
  // A floor whose texture is already decoded shows it in the same render (a hidden floor made visible has no extra pass).
  const ready = loaded?.asset === asset ? loaded.textures : decoded.get(asset);
  return ready ?? { inkTexture: null };
}
