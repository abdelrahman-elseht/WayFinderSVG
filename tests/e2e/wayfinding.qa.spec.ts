import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {mkdirSync, writeFileSync} from 'node:fs';
import { cardAction } from './helpers/tap-room';
import { switchLanguage, openPlaces, openPlanning, panelFloor, placeTile, choosePlace } from './main-screen';
const artifactDirectory = process.env.QA_ARTIFACT_DIR || 'artifacts/qa';
mkdirSync(artifactDirectory, {recursive:true});

async function ready(page:Page) {
 await page.goto('/');
 // The panel starts closed, on all floors.
 await openPlaces(page); await panelFloor(page,'GF');
 await expect(page.getByTestId('room-directory').locator('[data-room-id]')).toHaveCount(30); // 24 of the 54 GF blocks are not listed (D061)
 await page.waitForFunction(() => ((window as unknown as { __roofNames?: { labels: () => unknown[] } }).__roofNames?.labels().length ?? 0) > 5);
 await page.evaluate(()=>document.fonts.ready);
}

/** End, or Done where the route has played out (the route card, D164). */
async function endRoute(page:Page) {
 const end = page.locator('[data-testid="route-end"], [data-testid="route-card"][data-arrived] [data-testid="route-toggle"]');
 if (await end.count()) await end.click();
}
/** Route planning; a shown route is ended first, as the card has taken the search field's place. */
async function showNavigation(page:Page) {
 await endRoute(page);
 if (!await page.getByTestId('start-select').isVisible()) await openPlanning(page);
}

test('route playback progressively reveals, pauses, continues, and ends', async ({page}) => {
 await page.emulateMedia({reducedMotion:'no-preference'});
 await ready(page);
 const time = new Date('2026-10-10T12:00:00Z');
 await page.clock.install({time});
 await page.clock.pauseAt(time);
 await openPlanning(page);
 await page.getByTestId('destination-select').selectOption('B03-GF-G-05');
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 const slider = page.getByTestId('route-scrubber-slider');
 // The playback's own test hook: in `next dev` the drawn bar can stay at 0% under React strict mode (docs/KNOWN_ISSUES.md).
 const progress = () => page.evaluate(() => (window as unknown as { __playback: { progress(): number } }).__playback.progress());
 const toggle = page.getByTestId('route-toggle');
 // Selecting a destination starts playback automatically.
 await expect(toggle).toHaveAccessibleName('Pause route playback');
 await page.clock.runFor(600);
 await expect.poll(progress).toBeGreaterThan(0);
 expect(await progress()).toBeLessThan(1);
 await toggle.click();
 await expect(toggle).toHaveAccessibleName('Continue route playback');
 await slider.press('Home');
 await expect.poll(progress).toBe(0);
 await toggle.click();
 await expect(toggle).toHaveAccessibleName('Pause route playback');
 await page.getByTestId('route-end').click();
 await expect(page.getByTestId('route-card')).toHaveCount(0);
});

test('reduced motion completes route without progressive animation', async ({page}) => {
 await page.emulateMedia({reducedMotion:'reduce'});
 await ready(page);
 await openPlanning(page);
 await page.getByTestId('destination-select').selectOption('B03-GF-G-05');
 await expect(page.getByTestId('route-toggle')).toHaveAccessibleName('Done');
 await expect(page.getByTestId('route-scrubber-slider')).toHaveAttribute('aria-valuenow','100');
});

test('public desktop: the directory collapses to a rail; a room opens as a pop-up on the map without resizing it',async({page})=>{
 const directory=page.locator('.directory-shell');
 const canvas=page.getByTestId('floor-map');
 await page.setViewportSize({width:1440,height:1000});
 await ready(page);
 await expect(page.locator('.details-toggle')).toHaveCount(0);
 const before=await canvas.boundingBox();
 await choosePlace(page,'B03-GF-G-43');
 const card=page.getByTestId('room-details');
 await expect(card).toBeVisible();
 expect(await canvas.boundingBox()).toEqual(before);
 const space=(await page.locator('.map-workspace').boundingBox())!;
 await expect.poll(async()=>{const box=await card.boundingBox();return !!box&&box.x>=space.x&&box.y>=space.y&&box.x+box.width<=space.x+space.width&&box.y+box.height<=space.y+space.height;}).toBe(true);
 await expect(card).toBeFocused();
 await page.keyboard.press('Escape');
 await expect(card).toHaveCount(0);
 // The panel closed when the place was chosen: the keyboard goes back to the field that opens it.
 await expect(page.getByTestId('search-open')).toBeFocused();
 await expect(page.getByRole('button',{name:'Zoom in'})).toBeVisible();
});

test('unavailable destination remains discoverable but blocks route start (US2)', async ({page}) => {
 await ready(page);
 await page.getByRole('searchbox').fill('G-28');
 const room = await placeTile(page,'B03-GF-G-28');
 await expect(room).toBeVisible();
 await room.click();
 await expect(page.getByTestId('room-details')).toContainText('Clinic');
 await expect(page.getByTestId('room-details')).toContainText('Temporarily unavailable');
 await expect(page.getByRole('button',{name:'Go there',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Not available now',exact:true})).toBeDisabled(); // D092
});
test('English actual entrance and cross-wing routes, keyboard, planning reset and map controls',async({page})=>{
 await ready(page);
 await page.getByRole('searchbox').fill('G-19');
 const service = await placeTile(page,'B03-GF-G-19');
 await page.getByRole('searchbox').focus();
 for(let i=0;i<4;i++){if(await service.evaluate(e=>e===document.activeElement))break;await page.keyboard.press('Tab');}
 await expect(service).toBeFocused();
 await expect(service).toHaveCSS('outline-style','solid');
 await page.keyboard.press('Enter');
 await expect(page.getByTestId('room-details')).toContainText('Service');
 await page.getByRole('button',{name:'Go there',exact:true}).click();
 await expect(page.getByTestId('route-card')).toContainText('Route on floor plan');
 await expect(page.getByTestId('arrival-note')).toContainText('Cafeteria');
 await expect(page.getByTestId('route-card')).not.toContainText('You have arrived at your destination.');
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await expect(page.getByTestId('kiosk-status')).toContainText('not your current location');
 await expect(page.getByTestId('start-select').locator('option:checked')).toContainText('Main Entrance');
 await showNavigation(page);
 await page.getByTestId('start-select').selectOption('B03-GF-G-45');
 await page.getByTestId('destination-select').selectOption('B03-GF-G-05');
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await cardAction(page,'B03-GF-G-54','Start from there'); // Stairs 5 and Corridor 1 are not in the selects (D061): chosen from their blocks
 await cardAction(page,'B03-GF-G-02','Go there');
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await showNavigation(page);
 await page.getByRole('button',{name:'Use default starting point',exact:true}).click();
 await expect(page.getByTestId('start-select')).toHaveValue('');
 await expect(page.getByTestId('room-details')).toHaveCount(0);
 await expect(page.getByTestId('destination-select')).toHaveValue('');
 await openPlaces(page);
 await expect(page.getByRole('searchbox')).toHaveValue('');
 const roofPoint=async()=>page.evaluate(()=>(window as unknown as { __roofNames: { project: (id: string) => {x:number;y:number}|null; labels: () => {id:string;name:string}[] } }).__roofNames.project('B03-GF-G-05'));
 const at=(await roofPoint())!;
 await page.mouse.click(at.x,at.y);
 await expect(page.getByTestId('room-details')).toContainText('Auditorium');
 await page.getByRole('button',{name:'Close',exact:true}).click();
 const before=await roofPoint();
 await page.getByRole('button',{name:'Zoom in',exact:true}).click();
 await expect.poll(async()=>JSON.stringify(await roofPoint())).not.toBe(JSON.stringify(before));
 await page.getByRole('button',{name:'Zoom out',exact:true}).click();
 await page.getByRole('button',{name:'Reset map view',exact:true}).click();
});

test('Arabic actual route, popup and language switch preserve selected endpoints',async({page})=>{
 await ready(page); await switchLanguage(page);
 await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 await expect(page.locator('html')).toHaveAttribute('lang','ar');
 await page.getByRole('searchbox').fill('الْعِيَادَة');
 await choosePlace(page,'B03-GF-G-43');
 await expect(page.getByTestId('room-details')).toContainText('معمل التصنيع');
 await page.getByRole('button',{name:'اذهب إلى هناك',exact:true}).click();
 await showNavigation(page);
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await page.getByTestId('start-select').selectOption('B03-GF-G-45');
 await page.getByTestId('destination-select').selectOption('B03-GF-G-05');
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await switchLanguage(page);
 await expect(page.getByTestId('start-select')).toHaveValue('B03-GF-G-45');
 await expect(page.getByTestId('destination-select')).toHaveValue('B03-GF-G-05');
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await expect(page.getByTestId('room-details')).toContainText('Auditorium');
});

test('destination labels lead with source room names in English and Arabic',async({page})=>{
 await ready(page);
 await openPlanning(page);
 const destination=page.getByTestId('destination-select');
 await expect(destination.locator('option[value="B03-GF-G-43"]')).toHaveText('Mechanical Lab — G-43');
 await destination.selectOption('B03-GF-G-43');
 await expect.poll(()=>page.evaluate(()=>(window as unknown as { __roofNames: { project: (id: string) => {x:number;y:number}|null; labels: () => {id:string;name:string}[] } }).__roofNames.labels().find(l=>l.id==='B03-GF-G-43')?.name)).toBe('Mechanical Lab');
 await switchLanguage(page);
 await expect(page.locator('html')).toHaveAttribute('dir','rtl');
 await expect(page.getByTestId('destination-select').locator('option[value="B03-GF-G-43"]')).toContainText('G-43');
 await expect(page.getByTestId('destination-select').locator('option[value="B03-GF-G-43"]')).not.toHaveText('G-43');
 await expect.poll(()=>page.evaluate(()=>(window as unknown as { __roofNames: { project: (id: string) => {x:number;y:number}|null; labels: () => {id:string;name:string}[] } }).__roofNames.labels().find(l=>l.id==='B03-GF-G-43')?.name)).toBe('المعمل الميكانيكي');
});

test('browser speech autoplays details and replay/stop/mute honor current language',async({page})=>{
 await page.addInitScript(()=>{
  const state={spoken:[] as {text:string,lang:string}[], cancels:0};
  Object.assign(window,{qaSpeech:state});
  Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{lang='';constructor(public text:string){}}});
  Object.defineProperty(window,'speechSynthesis',{value:{speak:(u:{text:string,lang:string})=>state.spoken.push({text:u.text,lang:u.lang}),cancel:()=>state.cancels++,getVoices:()=>[]}});
 });
 await ready(page);
 await page.getByRole('searchbox').fill('G-43');
 await choosePlace(page,'B03-GF-G-43');
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {qaSpeech:{spoken:{text:string}[]}}).qaSpeech.spoken.at(-1)?.text)).toContain('Mechanical Lab');
 await page.getByRole('button',{name:'Replay description',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {qaSpeech:{spoken:unknown[]}}).qaSpeech.spoken.length)).toBe(2);
 await page.getByRole('button',{name:'Stop audio',exact:true}).click();
 await page.getByRole('button',{name:'Mute audio',exact:true}).click();
 await switchLanguage(page);
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {qaSpeech:{spoken:unknown[]}}).qaSpeech.spoken.length)).toBe(2);
 await page.getByRole('button',{name:'إلغاء كتم الصوت',exact:true}).click();
 await page.getByRole('button',{name:'إعادة تشغيل الوصف',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {qaSpeech:{spoken:{lang:string}[]}}).qaSpeech.spoken.at(-1)?.lang)).toBe('ar');
});

test('WCAG AA contrast and semantics on English/Arabic default and popup states',async({page})=>{
 test.setTimeout(180000);
 await ready(page);
 const violations=[];
 for(const state of ['en-default','en-popup','en-route','ar-popup','ar-mobile']) {
  if(state==='en-popup') {await page.getByRole('searchbox').fill('G-43');await choosePlace(page,'B03-GF-G-43');}
  if(state==='ar-popup') await switchLanguage(page);
  if(state==='en-route') { await page.getByRole('button',{name:'Go there',exact:true}).click(); }
  if(state==='ar-mobile') await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>document.fonts.ready);
  const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  violations.push({state,violations:result.violations});
 }
 await test.info().attach('axe-results',{body:JSON.stringify(violations,null,2),contentType:'application/json'});
 expect(violations.flatMap(s=>s.violations.map(v=>({state:s.state,id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})))).toEqual([]);
});

test('mobile and 200 percent text retain usable controls without horizontal overflow',async({page})=>{
 await page.setViewportSize({width:390,height:844}); await ready(page);
 await page.getByRole('searchbox').fill('G-43');
 await choosePlace(page,'B03-GF-G-43');
 await page.getByRole('button',{name:'Go there',exact:true}).click();
 await expect(page.getByTestId('route-card')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await switchLanguage(page);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.setViewportSize({width:1440,height:1000});
 await page.evaluate(()=>{const sizes=[...document.querySelectorAll<HTMLElement>('body *')].map(e=>({e,size:parseFloat(getComputedStyle(e).fontSize)}));for(const {e,size} of sizes)e.style.fontSize=`${size*2}px`;});
 await expect(page.getByTestId('language-switch')).toBeVisible();
 await endRoute(page);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await ready(page); await page.getByRole('searchbox').fill('G-43');
 await choosePlace(page,'B03-GF-G-43');
 await switchLanguage(page);
 await page.evaluate(()=>{const sizes=[...document.querySelectorAll<HTMLElement>('body *')].map(e=>({e,size:parseFloat(getComputedStyle(e).fontSize)}));for(const {e,size} of sizes)e.style.fontSize=`${size*2}px`;});
 await page.getByRole('button',{name:'اذهب إلى هناك',exact:true}).click();
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await expect(page.getByTestId('floor-map')).toBeVisible();
 expect((await page.getByTestId('floor-map').boundingBox())!.height).toBeGreaterThan(150);
 await page.screenshot({path:`${artifactDirectory}/r2-text-200-percent-ar.png`,fullPage:true});
 const brand=await page.locator('.brand').boundingBox();
 expect(brand?.y).toBeGreaterThanOrEqual(0);
});

test('reviewed raised-scene visual baselines: default, popup, successful route, Arabic, mobile',async({page})=>{
 const start=Date.now();await ready(page);
 const performanceData=await page.evaluate(()=>({navigation:performance.getEntriesByType('navigation').map(e=>e.toJSON()),scripts:performance.getEntriesByType('resource').filter(e=>(e as PerformanceResourceTiming).initiatorType==='script').map(e=>({name:e.name,transferSize:(e as PerformanceResourceTiming).transferSize,duration:e.duration}))}));
 writeFileSync(`${artifactDirectory}/performance-observation.json`,JSON.stringify({baseURL:test.info().project.use.baseURL,mapAndFontsReadyMs:Date.now()-start,...performanceData,scope:'One local headless Edge observation, not a kiosk hardware benchmark'},null,2));
 const snapshot=async(name:string)=>{await expect(page).toHaveScreenshot(name,{fullPage:true,maxDiffPixelRatio:.005,animations:'disabled'});await page.screenshot({path:`${artifactDirectory}/${name}`,fullPage:true});};
 await snapshot('r2-default-en.png');
 await page.getByRole('searchbox').fill('G-43');await choosePlace(page,'B03-GF-G-43');
 await snapshot('r2-popup-en.png');
 await page.getByRole('button',{name:'Go there',exact:true}).click();
 await showNavigation(page);
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await snapshot('r2-route-success-en.png');
 await page.getByTestId('start-select').selectOption('B03-GF-G-45');
 await page.getByTestId('destination-select').selectOption('B03-GF-G-05');
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await snapshot('r2-cross-wing-en.png');
 await switchLanguage(page);
 await page.evaluate(()=>document.fonts.ready);
 expect(await page.evaluate(()=>document.fonts.check('16px "Noto Sans Arabic"'))).toBe(true);
 await expect(page.locator('.wayfinding-app')).toHaveCSS('font-family',/Noto Sans Arabic/);
 await snapshot('r2-popup-route-ar.png');
 await page.setViewportSize({width:390,height:844});
 await snapshot('r2-mobile-ar.png');
});

test('WebGL-unavailable fallback preserves source plan and usable keyboard directory',async({page})=>{
 await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(this:HTMLCanvasElement,type:string,...args:unknown[]){if(type==='webgl2')return null;return Reflect.apply(original,this,[type,...args]);} as typeof original;});
 await page.goto('/');
 await expect(page.locator('.map-fallback img')).toBeVisible();
 await openPlaces(page); await panelFloor(page,'GF');
 await expect(page.getByTestId('room-directory').locator('[data-room-id]')).toHaveCount(30); // 24 of the 54 GF blocks are not listed (D061)
 await page.getByRole('searchbox').fill('G-43');
 const room = await placeTile(page,'B03-GF-G-43');await room.focus();await page.keyboard.press('Enter');
 await expect(page.getByTestId('room-details')).toContainText('Mechanical Lab');
});

test('forced colors and reduced motion preserve accessible directory and selection controls',async({page})=>{
 await page.emulateMedia({forcedColors:'active',reducedMotion:'reduce',contrast:'more'});
 await ready(page);
 await page.getByRole('searchbox').fill('G-43');
 const room = await placeTile(page,'B03-GF-G-43');
 await room.focus();await page.keyboard.press('Enter');
 await expect(page.getByTestId('room-details')).toContainText('Mechanical Lab');
 await expect(page.getByRole('button',{name:'Go there',exact:true})).toHaveCSS('transition-duration','0s');
 await page.getByRole('button',{name:'Go there',exact:true}).click();
 await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
 await page.screenshot({path:`${artifactDirectory}/forced-colors-reduced-motion.png`,fullPage:true});
 await endRoute(page);
 await expect(page.getByTestId('room-details')).toHaveCount(0);
});



test('three exterior destinations and reversed starts clearly retain partial source coverage',async({page})=>{
 await ready(page);await openPlanning(page);
 for(const code of ['06','17','23']) {
  await cardAction(page,`B03-GF-G-${code}`,'Go there'); // storage and stairs blocks (D061)
  await expect(page.getByTestId('route-card')).toHaveClass(/\bok\b/);
  await expect(page.getByTestId('route-card')).toContainText('Partial route');
  await expect(page.getByTestId('route-card')).not.toContainText('You have arrived at your destination.');
  await expect(page.getByTestId('room-details')).toContainText('Partial route');
 }
 await cardAction(page,'B03-GF-G-06','Start from there');
 await page.getByTestId('destination-select').selectOption('B03-GF-G-05');
 await expect(page.getByTestId('route-card')).toContainText('Partial route');
 await switchLanguage(page);
 await expect(page.getByTestId('route-card')).toContainText('مسار جزئي');
 await expect(page.getByTestId('route-card')).not.toContainText('لقد وصلت إلى وجهتك.');
 await page.screenshot({path:`${artifactDirectory}/r2-partial-route-ar.png`,fullPage:true});
});
