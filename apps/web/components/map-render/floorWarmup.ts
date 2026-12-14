// Owns: building a floor's expensive scene inputs ahead of the switch, in idle slices: block geometry, roof-name layouts for every
// zoom tier, the roof-name model and its GPU texture, the map drawing texture; plus compiling the route/pin shader programs once.
// When everything is warm the floor is published (floorLayers.ts) so the Scene mounts it hidden: a switch then only shows it.
// Does not own: what the inputs are (sceneModel.ts), the caches it fills (blockGeometryCache.ts, blockBatchModel.ts, roofPlan.ts, roofModelCache.ts),
// the queue (../../lib/idle-queue.ts) or when it is asked to run (../FloorMap.tsx warmFloorScene, ../WayfindingApp.tsx).
// Everything it produces is a cache entry the live Scene would otherwise build on its own; it changes no output.
import * as THREE from 'three';
import { Line2, LineGeometry, LineMaterial } from 'three-stdlib';
import type { Floor, Language, MapFeature, Room, RoomContent } from '@wayfinding/map-engine';
import { enqueueIdle, moveToFront } from '../../lib/idle-queue';
import { a11yStore } from '../a11y/a11y-store';
import { blockGeometryFor } from './blockGeometryCache';
import { blockBatchLayoutFor } from './blockBatchModel';
import { publishFloorLayer } from './floorLayers';
import { buildRoofNamesModel } from './roofNamesModel';
import { sharedCanvasMeasure } from './roofMeasure';
import { ROOF_TIER_ZOOMS, defaultRefPx, viewBoxExtent, planKey, planRoofLayouts, roofPlanStepper } from './roofPlan';
import { hasWarmRoofModel, putWarmRoofModel, roofModelKey } from './roofModelCache';
import { roofInkForState } from './roofInk';
import { buildingFit, equipmentBlocksFor, obstaclesFor, floorCenter, roofBlocksFor, roomBlocksFor } from './sceneModel';

/** What the live Scene reports once it has a renderer and a size; warm-up needs both to match its cache keys. */
export interface SceneEnv { width: number; height: number; gl: THREE.WebGLRenderer }
let env: SceneEnv | null = null;
export function setSceneEnv(next: SceneEnv | null) { env = next; }

export interface FloorWarmInput {
  floor: Floor; rooms: readonly Room[]; contents?: readonly RoomContent[]; mapFeatures?: readonly MapFeature[]; language: Language;
  loadTexture: () => Promise<{ inkTexture: THREE.Texture }>;
}
const queued = new Set<string>();
const TIERS = ROOF_TIER_ZOOMS.length;

export function warmFloor(input: FloorWarmInput, front = false) {
  const { floor, language } = input;
  const id = `${floor.id}|${language}`;
  const jobKey = `floor:${id}`;
  if (queued.has(jobKey)) { if (front) moveToFront(`floor:${floor.id}`); return; }
  queued.add(jobKey);
  const center = floorCenter(floor.viewBox);
  const rooms = input.rooms; // already the public rooms of the building (sceneModel.publicRoomsFor), the same array the Scene gets
  const blocks = roomBlocksFor(rooms, input.contents);
  const all = [...blocks, ...equipmentBlocksFor(input.mapFeatures)];
  const roofBlocks = roofBlocksFor(blocks, rooms, input.contents, language);
  const obstacles = obstaclesFor(all);
  let phase = 0; let at = 0;
  let planner: ReturnType<typeof roofPlanStepper> | null = null;
  let textureRequested = false; let texture: THREE.Texture | null = null; let textureUploaded = false;
  enqueueIdle({ key: jobKey, step: remaining => {
    const hasTime = () => remaining() > 2;
    try {
      if (!textureRequested) { textureRequested = true; input.loadTexture().then(t => { texture = t.inkTexture; }).catch(() => { textureUploaded = true; }); }
      if (phase === 0) { // block geometry
        while (at < all.length) { blockGeometryFor(all[at++], center); if (!hasTime()) return false; }
        blockBatchLayoutFor(all, center); // merges the cached extrudes into the floor's one vertex array
        phase = 1;
      }
      if (phase === 1) { // roof layouts, every tier
        if (!env) return false;
        const refPx = defaultRefPx(buildingFit(blocks, center) ?? viewBoxExtent(floor.viewBox), env.width, env.height);
        planner ??= roofPlanStepper(planKey(floor.id, language, refPx, roofBlocks), roofBlocks, sharedCanvasMeasure().measure, refPx, TIERS, hasTime, obstacles);
        if (!planner.step()) return false;
        phase = 2;
      }
      if (phase === 2) { // roof model with its atlas texture on the GPU
        if (!env) return false;
        const theme = a11yStore.getTheme();
        const refPx = defaultRefPx(buildingFit(blocks, center) ?? viewBoxExtent(floor.viewBox), env.width, env.height);
        const key = planKey(floor.id, language, refPx, roofBlocks);
        const modelKey = roofModelKey(key, TIERS, center);
        if (roofBlocks.length && !hasWarmRoofModel(modelKey, theme)) {
          const tiers = planRoofLayouts(key, roofBlocks, sharedCanvasMeasure().measure, refPx, TIERS, obstacles); // cached by phase 1
          {
            const byId = new Map(roofBlocks.map(block => [block.id, block]));
            const built = buildRoofNamesModel(tiers, blockId => { const b = byId.get(blockId); return b && { top: b.top, ink: roofInkForState('normal', theme.color(b.color), b.customInk, theme.palette.hover) }; }, center, sharedCanvasMeasure());
            env.gl.initTexture(built.texture);
            putWarmRoofModel(modelKey, theme, built);
          }
        }
        phase = 3;
        if (!hasTime()) return false;
      }
      if (phase === 3) { // map drawing texture upload
        if (!textureUploaded) {
          if (!texture) return false;
          if (!env) return false;
          env.gl.initTexture(texture); textureUploaded = true;
        }
        phase = 4;
      }
      queued.delete(jobKey);
      publishFloorLayer({ floor, rooms, contents: input.contents, mapFeatures: input.mapFeatures, language });
      return true;
    } catch {
      queued.delete(jobKey);
      return true;
    }
  } }, front);
}

let routeProgramsWarm = false;
/** Keeps the warm-up scene (and with it the compiled programs) referenced for the life of the page: disposing the materials would delete the programs again. */
let heldRouteScene: THREE.Scene | null = null;
/**
 * Compiles the programs the route line, arrow and endpoint pins use, off the main thread when the driver allows, so the first route shows without a link stall.
 * The materials mirror RouteLine.tsx and RouteEndpointPin.tsx (same class and flags, so the same program cache keys) and are kept alive: three deletes a
 * program when its last material is disposed, which made the earlier version of this warm-up a no-op for the live route (D033).
 */
export function warmRoutePrograms(next: SceneEnv) {
  if (routeProgramsWarm) return;
  routeProgramsWarm = true;
  enqueueIdle({ key: 'route-programs', step: () => {
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 10);
    scene.add(new THREE.AmbientLight(0xffffff, 1.4), new THREE.DirectionalLight(0xffffff, 1.7));
    const geometry = new LineGeometry(); geometry.setPositions([0, 0, 0, 1, 0, 0]);
    const line = (width: number) => new Line2(geometry, new LineMaterial({ linewidth: width, worldUnits: false, depthTest: true, depthWrite: false }));
    const plane = new THREE.PlaneGeometry(1, 1);
    const mesh = (material: THREE.Material) => new THREE.Mesh(plane, material);
    scene.add(
      line(10), line(5),
      mesh(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .35, transparent: true, opacity: 1, depthTest: true, depthWrite: true })),
      mesh(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, depthTest: true, depthWrite: true })),
      mesh(new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: true, depthWrite: false })),
    );
    heldRouteScene = scene;
    next.gl.compileAsync(scene, camera).catch(() => {});
    return true;
  } });
}
