// Ownership: audit-only loader. Loads repo TypeScript modules through Vite SSR with the cache in E:\ (no repo writes).
import path from 'node:path';
import { createServer } from 'vite';
const REPO = 'F:/projects/WaySvgOpt';
const alias = Object.fromEntries(['map-engine', 'routing', 'search', 'i18n', 'audio', 'ui']
  .map(name => [`@wayfinding/${name}`, path.join(REPO, `packages/${name}/src`)]));
alias['@data'] = path.join(REPO, 'data');
alias['@content'] = path.join(REPO, 'content');
let server;
export async function loader() {
  if (!server) server = await createServer({
    root: REPO, configFile: false, logLevel: 'error', cacheDir: 'E:/tmp/waysvg/vite-cache',
    resolve: { alias }, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] }, esbuild: { jsx: 'automatic' },
  });
  return (rel) => server.ssrLoadModule(path.isAbsolute(rel) ? rel : path.join(REPO, rel));
}
