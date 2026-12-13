import fs from 'node:fs';
const EV = 'F:/projects/WaySvgOpt/artifacts/perf/door-roof-survey-2026-12-13';
const door = JSON.parse(fs.readFileSync(`${EV}/door-match.json`, 'utf8'));
const out = { method: 'For each source door opening (sourceDoorSegment): wall linework segments from graph.walls that are parallel (<5 deg) to the opening, whose midpoint lies along the opening span (+/-3 units) and within 8 units perpendicular. Reports the perpendicular offsets of those wall faces. Candidate wall thickness = spread of offsets on the room side. Units uncalibrated.', floors: {} };
for (const f of ['GF', '01', '02']) {
  const graph = JSON.parse(fs.readFileSync(`F:/projects/WaySvgOpt/data/buildings/B03/${f}.graph.json`, 'utf8'));
  const walls = graph.walls;
  const rows = door.floors[f].rows.filter(r => r.doorSegment && r.result !== 'unmatched');
  const res = [];
  for (const r of rows.slice(0, 200)) {
    const [a, b] = r.doorSegment; const dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy); const ux = dx / L, uy = dy / L; const nx = -uy, ny = ux;
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; const offs = [];
    for (const [[x1, y1], [x2, y2]] of walls) {
      const wx = x2 - x1, wy = y2 - y1; const wl = Math.hypot(wx, wy); if (wl < 1e-6) continue;
      const cos = Math.abs(wx * ux + wy * uy) / wl; if (cos < Math.cos(5 * Math.PI / 180)) continue;
      const cx = (x1 + x2) / 2 - mx, cy = (y1 + y2) / 2 - my;
      const along = cx * ux + cy * uy; const perp = cx * nx + cy * ny;
      if (Math.abs(along) > L / 2 + 3 || Math.abs(perp) > 8 || Math.abs(perp) < .05) continue;
      offs.push(+perp.toFixed(2));
    }
    const uniq = [...new Set(offs)].sort((p, q) => p - q);
    res.push({ roomCode: r.roomCode, openingLength: +L.toFixed(2), faceOffsets: uniq.slice(0, 12), wallSegmentsFound: offs.length });
  }
  const withTwo = res.filter(x => x.faceOffsets.length >= 2);
  out.floors[f] = { sampled: res.length, withAtLeastTwoFaces: withTwo.length, sample: res.slice(0, 10), spreadSamples: withTwo.slice(0, 15).map(x => [x.roomCode, +(x.faceOffsets[x.faceOffsets.length - 1] - x.faceOffsets[0]).toFixed(2)]) };
}
fs.writeFileSync(`${EV}/wall-thickness-probe.json`, JSON.stringify(out, null, 1));
for (const f of Object.keys(out.floors)) console.log(f, JSON.stringify({ sampled: out.floors[f].sampled, two: out.floors[f].withAtLeastTwoFaces, sample: out.floors[f].sample.slice(0, 4), spread: out.floors[f].spreadSamples.slice(0, 10) }));
