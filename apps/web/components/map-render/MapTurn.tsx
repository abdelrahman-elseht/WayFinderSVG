'use client';
// Owns: turning the map about the vertical axis inside the canvas (D-academy-5): the two-finger twist, the eased step of the "Turn the map" button,
// no browser menu on the right button (OrbitControls turns on that drag, ../FloorMap.tsx), and turning about the middle of the free part.
// A button press that starts from the whole-building view refits it in the same eased step (`framing`); twist and drag only turn, and a press after them still refits.
// It only writes the camera and the controls target: no React state, and a frame is asked for only while something moves.
// Does not own: the maths (mapTurn.ts), pan and zoom (OrbitControls), the Low reach pad (PadCamera.tsx) or Follow view (FollowCamera.tsx).
import { useEffect, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsType } from 'three-stdlib';
import { TURN_STEP, createTwist } from './mapTurn';
import { PAD_STEP, easeOut } from './padModel';

const UP = new THREE.Vector3(0, 1, 0);

/** The camera's direction about the vertical axis, from its place beside the point it looks at. */
export function azimuthOf(camera: THREE.Camera, target: THREE.Vector3 | undefined) {
  return Math.atan2(camera.position.x - (target?.x ?? 0), camera.position.z - (target?.z ?? 0));
}

/** The Scene's whole-building framing: whether the camera shows it now, and put it there again for the camera's new direction. */
export interface TurnFraming { isHome(): boolean; /** A hand turn begins: remember whether the whole building was in view. */ hold(): void; settle(refit: boolean): void }

export function MapTurn({ controls, framing, turn, reset, reducedMotion, disabled, minPinchGap }: {
  framing?: RefObject<TurnFraming | null>;
  controls: RefObject<OrbitControlsType | null>; /** Count of presses of the button. */ turn: number; reset: number; reducedMotion: boolean;
  /** True while the Follow view chase camera owns the screen. */ disabled: boolean; /** Closer touches are a ghost contact, not a second finger. */ minPinchGap: number;
}) {
  const { camera, gl, invalidate } = useThree();
  const disabledRef = useRef(disabled); disabledRef.current = disabled;
  const run = useRef<{ total: number; done: number; startedAt: number; refit: boolean } | null>(null);
  const seen = useRef(turn);

  /** Slides the target along the line of sight down to the floor (the same picture), so a turn keeps the middle of the view where it is. */
  const ground = () => {
    const target = controls.current?.target; if (!target || !target.y) return;
    const offset = camera.position.clone().sub(target); const slide = offset.clone().multiplyScalar(target.y / offset.y);
    target.sub(slide); camera.position.sub(slide); camera.updateMatrixWorld();
  };
  const turnBy = (angle: number) => {
    const target = controls.current?.target; if (!target || !angle) return;
    ground();
    camera.position.sub(target).applyAxisAngle(UP, angle).add(target);
    camera.lookAt(target); camera.updateMatrixWorld();
    controls.current?.update();
    invalidate();
  };
  const turnRef = useRef(turnBy); turnRef.current = turnBy;
  const groundRef = useRef(ground); groundRef.current = ground;

  useEffect(() => {
    const previous = seen.current; seen.current = turn;
    if (turn === previous || disabledRef.current) return;
    const angle = (turn - previous) * TURN_STEP;
    // Asked before anything moves; a press while one is still running keeps the answer of the first.
    const refit = run.current ? run.current.refit : (groundRef.current(), framing?.current?.isHome() ?? false);
    if (reducedMotion) { turnRef.current(angle); framing?.current?.settle(refit); return; }
    // A press while one is still running adds to what is left of it.
    run.current = { total: angle + (run.current ? run.current.total - run.current.done : 0), done: 0, startedAt: performance.now(), refit };
    invalidate();
  }, [turn, reducedMotion, invalidate]);
  useEffect(() => { run.current = null; }, [reset]);
  useFrame(() => {
    const move = run.current; if (!move) return;
    if (disabledRef.current) { run.current = null; return; }
    const progress = (performance.now() - move.startedAt) / PAD_STEP.durationMs;
    const at = move.total * easeOut(progress);
    turnRef.current(at - move.done); move.done = at;
    framing?.current?.settle(move.refit);
    if (progress >= 1) run.current = null;
    invalidate();
  });

  useEffect(() => {
    const element = gl.domElement; const host = element.parentElement ?? element; const points = new Map<number, [number, number]>();
    let twist: ReturnType<typeof createTwist> | null = null;
    const pair = () => { const [a, b] = [...points.values()]; return points.size === 2 && Math.hypot(b[0] - a[0], b[1] - a[1]) >= minPinchGap ? Math.atan2(b[1] - a[1], b[0] - a[0]) : null; };
    const down = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') { if (event.button === 2) { groundRef.current(); framing?.current?.hold(); } return; }
      points.set(event.pointerId, [event.clientX, event.clientY]);
      const angle = pair(); twist = angle === null ? null : createTwist(angle);
      if (twist) { groundRef.current(); framing?.current?.hold(); }
    };
    const move = (event: PointerEvent) => {
      if (!points.has(event.pointerId)) return;
      points.set(event.pointerId, [event.clientX, event.clientY]);
      const angle = pair(); if (!twist || angle === null || disabledRef.current) return;
      turnRef.current(twist.move(angle));
    };
    const up = (event: PointerEvent) => { points.delete(event.pointerId); twist = null; };
    const menu = (event: Event) => event.preventDefault();
    host.addEventListener('pointerdown', down, true); host.addEventListener('contextmenu', menu);
    window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    return () => { host.removeEventListener('pointerdown', down, true); host.removeEventListener('contextmenu', menu); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
  }, [gl, minPinchGap, framing]);
  return null;
}
