// Maps the workspace aliases used by apps/web/lib and packages/map-engine to repo paths.
const ROOT = 'file:///F:/projects/WaySvgOpt/';
const ALIASES = {
  '@wayfinding/map-engine': ROOT + 'packages/map-engine/src/index.ts',
};
export async function resolve(specifier, context, next) {
  if (ALIASES[specifier]) return next(ALIASES[specifier], context);
  try {
    return await next(specifier, context);
  } catch (error) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
      return next(specifier + '.ts', context);
    }
    throw error;
  }
}
