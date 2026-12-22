import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export default {
  reactStrictMode: true,
  turbopack: { resolveAlias: { three: '../../node_modules/three/src/Three.js' } },
  outputFileTracingRoot: root,
  devIndicators: false,
  // proxy.ts runs on /api/admin, and Next then buffers only the first 10 MB of a request body unless told otherwise: an upload over that arrived cut off.
  // One video may be 60 MB (lib/media-upload.ts).
  experimental: { proxyClientMaxBodySize: '61mb' },
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async headers() {
    return [
      {
        // Room photographs are content-hashed (<code>.<sha256 prefix>.avif), so a changed photo is a new URL.
        source: '/media/rooms/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/maps/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        source: '/maps/:path*',
        has: [{ type: 'query', key: 'v', value: '.+' }],
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};
