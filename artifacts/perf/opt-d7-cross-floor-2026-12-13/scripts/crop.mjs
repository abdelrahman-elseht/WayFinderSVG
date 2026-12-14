import fs from 'node:fs'; import { PNG } from 'pngjs';
// crop <in> <out> x y w h
const [i, o, x, y, w, h] = process.argv.slice(2); const a = PNG.sync.read(fs.readFileSync(i)); const b = new PNG({ width: +w, height: +h });
PNG.bitblt(a, b, +x, +y, +w, +h, 0, 0); fs.writeFileSync(o, PNG.sync.write(b));
