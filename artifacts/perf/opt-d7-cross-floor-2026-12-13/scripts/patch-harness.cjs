const fs=require('fs');const p='measure3x-d5.mjs';let s=fs.readFileSync(p,'utf8');
const rep=(a,b)=>{ if(!s.includes(a)) throw new Error('missing: '+a.slice(0,60)); s=s.replace(a,()=>b); };
const helper=`
// D7 no-scroll click: a kiosk visitor never scrolls the page. Click the centre of the part of the element that is already visible
// (clipped by every scrolling ancestor and the viewport) with a mouse event; record page and nested scroll so a scrolling click is detectable.
async function scrollState(page) { return page.evaluate(() => { const o = [window.scrollY]; for (const e of document.querySelectorAll('*')) if (e.scrollTop > 0) o.push(e.className + ':' + e.scrollTop); return o; }); }
async function clickVisible(page, locator) {
  const box = await locator.evaluate(el => {
    let r = el.getBoundingClientRect(); let left = r.left, top = r.top, right = r.right, bottom = r.bottom;
    for (let p = el.parentElement; p; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const b = p.getBoundingClientRect(); left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom); } }
    left = Math.max(left, 0); top = Math.max(top, 0); right = Math.min(right, innerWidth); bottom = Math.min(bottom, innerHeight);
    return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
  });
  if (box.w < 4 || box.h < 4) throw new Error('target not visible without scrolling');
  const before = await scrollState(page);
  await page.mouse.click(box.x, box.y);
  const after = await scrollState(page);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('click scrolled: ' + JSON.stringify(before) + ' -> ' + JSON.stringify(after));
}
`;
rep("async function waitPlaybackDone",helper+"\nasync function waitPlaybackDone");
rep("const SPEC_DWELL_MS = Number(args['spec-dwell'] ?? 1500);","const SPEC_DWELL_MS = Number(args['spec-dwell'] ?? 1500);\nconst DIALOG_DWELL_MS = Number(args['dialog-dwell'] ?? SPEC_DWELL_MS);");
rep("  await target.click();\n  const go = page.getByRole('button', { name: 'Go here' });","  await clickVisible(page, target);\n  const go = page.getByRole('button', { name: 'Go here' });");
rep("  await go.click();\n  let tDialog","  await clickVisible(page, go);\n  let tDialog");
rep("    await sleep(SPEC_DWELL_MS);\n    const options","    await sleep(DIALOG_DWELL_MS);\n    const dialogLong = (await page.evaluate(() => window.__perf.longtasks)).filter(t => t.start >= tDialog - 20);\n    const options");
rep("await page.locator('[data-testid=\"' + pick + '\"]').click();","await clickVisible(page, page.locator('[data-testid=\"' + pick + '\"]'));");
rep("return { select_longtask_max_ms: round(Math.max(0, ...afterSelect.map(t => t.dur)), 0), select_longtask_count: afterSelect.length, go_to_dialog_ms:","return { dialog_longtask_max_ms: round(Math.max(0, ...dialogLong.map(t => t.dur)), 0), dialog_longtask_count: dialogLong.length, select_longtask_max_ms: round(Math.max(0, ...afterSelect.map(t => t.dur)), 0), select_longtask_count: afterSelect.length, go_to_dialog_ms:");
fs.writeFileSync(p,s);
