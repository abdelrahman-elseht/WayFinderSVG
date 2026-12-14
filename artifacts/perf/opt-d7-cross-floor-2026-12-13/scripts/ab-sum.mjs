const [tag, ...labels] = process.argv.slice(2);
const m = a => { a = a.filter(x => x != null).sort((x, y) => x - y); return a.length ? `${a[a.length >> 1]} (${a[0]}-${a[a.length - 1]}) n=${a.length}` : 'none'; };
for (const L of labels) { const s2 = [], s3 = [], s4 = [];
  for (let r = 1; r < 9; r++) { let j; try { j = (await import('node:module')).createRequire(import.meta.url)(`../runs/${tag}-${L}-${r}/baseline.json`); } catch { continue; }
    for (const x of j.runs) { if (x.scenario === 'S2') s2.push(x.S2.floor_switch_to_first_frame_ms); if (x.scenario === 'S34') { s3.push(x.S34.first.floor_change_to_first_frame_ms); s4.push(x.S34.revisit.floor_change_to_first_frame_ms); } } }
  console.log(L, 'S2', m(s2), '| S3', m(s3), '| S4', m(s4)); }
