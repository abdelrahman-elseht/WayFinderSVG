'use client';
// Owns: the free part of the kiosk map's canvas. The drawing covers the whole workspace (it also shows behind the search bar, the directions
// panel and the bottom row), and the view is framed in the free part between them: CSS says where that is (`.map-free`, search.css and kiosk.css),
// this measures it when its size changes (never per frame) and shifts each camera's view to it.
// Does not own: what is framed or how close (../FloorMap.tsx, ./FollowCamera.tsx).
import { useLayoutEffect, useState } from 'react';
import type { OrthographicCamera, PerspectiveCamera } from 'three';

/** A rectangle in canvas CSS px. */
export type Area = { left: number; top: number; width: number; height: number };

/** The `.map-free` box relative to the canvas container, or null until it has a size. `side` re-measures where only the position moves (a language switch mirrors the panel). */
export function useFreeArea(side: string): [(node: HTMLElement | null) => void, Area | null] {
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [area, setArea] = useState<Area | null>(null);
  useLayoutEffect(() => {
    if (!box?.parentElement) return;
    const measure = () => {
      const free = box.getBoundingClientRect(); const all = box.parentElement!.getBoundingClientRect();
      const next = free.width > 0 && free.height > 0 ? { left: free.left - all.left, top: free.top - all.top, width: free.width, height: free.height } : null;
      setArea(last => last && next && last.left === next.left && last.top === next.top && last.width === next.width && last.height === next.height ? last : next);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box); observer.observe(box.parentElement);
    return () => observer.disconnect();
  }, [box, side]);
  return [setBox, area];
}

/** Overview camera (its frustum is the canvas): same scale, shifted so that what was at the canvas centre is at the free area's centre. */
export function centreOn(camera: OrthographicCamera, area: Area, width: number, height: number) {
  camera.setViewOffset(width, height, width / 2 - area.left - area.width / 2, height / 2 - area.top - area.height / 2, width, height);
}

/** Follow view camera: framed as if the canvas were the free area alone; the rest of the canvas shows what lies around it. */
export function frameIn(camera: PerspectiveCamera, area: Area, width: number, height: number) {
  camera.setViewOffset(area.width, area.height, -area.left, -area.top, width, height);
}
