'use client';
// Owns: the kiosk map's react-three-fiber canvas host (WebGL root, resize, pointer events, error hand-off) with a narrow element catalogue.
// Does not own: scene content (../FloorMap.tsx), the admin preview canvas (../RoomBlockPreview.tsx keeps fiber's stock Canvas).
// Why: fiber's stock <Canvas> calls extend(THREE), which keeps the whole three namespace in the bundle. createRoot with the
// classes the kiosk scene actually uses as JSX lets the bundler drop the rest (artifacts/perf/slice-c-bundle-2026-12-13, D024).
// Add a class to CATALOGUE when a new JSX element name such as <coneGeometry /> is introduced under the kiosk canvas.
import { Component, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { createRoot, events, extend, unmountComponentAtNode, type RenderProps, type RootState } from '@react-three/fiber';
import {
  AmbientLight, BoxGeometry, CircleGeometry, DirectionalLight, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, ShapeGeometry, Sprite, SpriteMaterial, TorusGeometry,
} from 'three';

const CATALOGUE = {
  AmbientLight, BoxGeometry, CircleGeometry, DirectionalLight, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, ShapeGeometry, Sprite, SpriteMaterial, TorusGeometry,
};
/** Class names registered for JSX use under the kiosk canvas (read by tests/unit/kiosk-catalogue.test.ts). */
export const CATALOGUE_NAMES = Object.keys(CATALOGUE);
let catalogueRegistered = false;

type CanvasProps = Omit<HTMLAttributes<HTMLDivElement>, 'onCreated'> & Pick<RenderProps<HTMLCanvasElement>, 'gl' | 'camera' | 'orthographic' | 'frameloop' | 'dpr' | 'onCreated'> & { children?: ReactNode; style?: CSSProperties };

class RootErrorBoundary extends Component<{ onError: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { this.props.onError(error); }
  render() { return this.state.failed ? null : this.props.children; }
}

export function KioskCanvas({ children, gl, camera, orthographic, frameloop, dpr, onCreated, style, ...divProps }: CanvasProps) {
  if (!catalogueRegistered) { extend(CATALOGUE as unknown as Parameters<typeof extend>[0]); catalogueRegistered = true; }
  const divRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<ReturnType<typeof createRoot> | null>(null);
  const [size, setSize] = useState<{ width: number; height: number; top: number; left: number } | null>(null);
  const [error, setError] = useState<unknown>(null);
  if (error) throw error;

  useEffect(() => {
    const element = divRef.current;
    if (!element) return;
    const measure = () => { const r = element.getBoundingClientRect(); setSize(prev => (prev && prev.width === r.width && prev.height === r.height && prev.top === r.top && prev.left === r.left ? prev : { width: r.width, height: r.height, top: r.top, left: r.left })); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Configure (renderer size, frameloop) only when the size or frameloop changes: configure() resizes the drawing buffer,
  // which costs tens of ms and used to run on every parent render (each floor switch, each route state change).
  const configured = useRef<Promise<unknown> | null>(null);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size || size.width <= 0 || size.height <= 0) return;
    if (!rootRef.current) rootRef.current = createRoot(canvas);
    configured.current = rootRef.current.configure({
      gl, camera, orthographic, frameloop, dpr, events,
      size: { ...size, width: size.width, height: size.height },
      onCreated: (state: RootState) => { state.events.connect?.(divRef.current as HTMLElement); onCreated?.(state); },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size?.width, size?.height, size?.top, size?.left, frameloop]);
  // The scene itself is re-rendered on every commit, after configure has settled.
  useLayoutEffect(() => {
    const root = rootRef.current; const ready = configured.current;
    if (!root || !ready) return;
    let cancelled = false;
    void ready.then(() => {
      if (cancelled) return;
      root.render(<RootErrorBoundary onError={setError}><Suspense fallback={null}>{children}</Suspense></RootErrorBoundary>);
    });
    return () => { cancelled = true; };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    return () => { if (canvas) unmountComponentAtNode(canvas); rootRef.current = null; };
  }, []);

  return <div ref={divRef} style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden', ...style }} {...divProps}>
    <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%' }} />
  </div>;
}
