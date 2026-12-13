// Owns: the one-line shader tweak that makes the map drawing's dark ink lines light in the dark and yellow-on-black themes.
// Does not own: the theme choice (a11y-store.ts, colour-modes.ts) or the material (FloorMap.tsx). Runs on the GPU, once per fragment, only while a dark theme is on.
export function inkInvertShader(invert: boolean) {
  if (!invert) return {};
  return {
    onBeforeCompile(shader: { fragmentShader: string }) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(1.0) - diffuseColor.rgb;');
    },
    customProgramCacheKey: () => 'ink-invert',
  };
}
