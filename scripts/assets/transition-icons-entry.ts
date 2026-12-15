// Browser entry for render-transition-icons.mjs: draws the map's own escalator and lift meshes (apps/web/components/map-render/landmarkModels.ts)
// with the default theme, from a fixed three-quarter view on a transparent background. Bundled by the script; never shipped to the kiosk.
import { AmbientLight, DirectionalLight, Mesh, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { landmarkModels } from '../../apps/web/components/map-render/landmarkModels';
import { mapThemeFor } from '../../apps/web/components/a11y/colour-modes';

const views = {
  escalator: { eye: [1.5, 1.15, 1.7], target: [0, .38, 0], zoom: 1.25 },
  elevator: { eye: [1.3, 1.0, 1.6], target: [0, .48, 0], zoom: 1.4 },
} as const;

(window as unknown as { renderLandmark: (kind: keyof typeof views, width: number, height: number) => string }).renderLandmark = (kind, width, height) => {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setClearColor(0x000000, 0);
  const model = landmarkModels[kind];
  model.paint(mapThemeFor('default', 'default'), false);
  const view = views[kind];
  const half = 1 / view.zoom; const aspect = width / height;
  const camera = new OrthographicCamera(-half * aspect, half * aspect, half, -half, .1, 20);
  camera.position.set(...view.eye); camera.lookAt(...view.target);
  const scene = new Scene();
  scene.add(new AmbientLight(0xffffff, 1.1)); const sun = new DirectionalLight(0xffffff, 1.6); sun.position.set(2, 4, 3); scene.add(sun);
  scene.add(new Mesh(model.geometry, model.material));
  renderer.render(scene, camera);
  return canvas.toDataURL('image/png');
};
