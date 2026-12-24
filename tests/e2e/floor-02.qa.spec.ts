// Verifies the Floor 02 public journey and Workshop against disposable storage.
import { expect, test } from '@playwright/test';
import { openPlaces, openPlanning, switchLanguage } from './main-screen';

test('Floor 02 directory, keyboard switching, routing and Arabic', async ({ page }) => {
  await page.goto('/');
  const floor = page.getByTestId('floor-switch').getByTestId('floor-02');
  await floor.focus();
  await floor.press('Enter');
  await expect(floor).toHaveAttribute('aria-pressed', 'true');
  await openPlaces(page);
  await expect(page.locator('[data-room-id="B03-02-S-11"]').first()).toContainText('Calibration Lab');
  await openPlanning(page);
  await page.getByTestId('start-select').selectOption('B03-02-S-13'); // Meeting Room (Corridor 1 is not in the lists, D061)
  await page.getByTestId('destination-select').selectOption('B03-02-S-11');
  // The route's controls and notes are on the route card (D164); the arrival note is in "All steps".
  await expect(page.getByTestId('route-toggle')).toBeVisible();
  await page.getByTestId('route-all-steps').click();
  await expect(page.getByTestId('arrival-note')).toContainText('double door on Corridor 1');
  await page.screenshot({ path: test.info().outputPath('floor-02-route.png') });
  // To change the journey: end it, then plan again (D164). With reduced motion the route is already whole, so the button reads Done.
  await page.getByTestId('route-toggle').and(page.getByRole('button', { name: 'Done' })).click();
  // No accessible route exists, so the card offers no playback.
  await openPlanning(page);
  await page.getByRole('checkbox', { name: /accessible/i }).check();
  await page.getByTestId('destination-select').selectOption('B03-02-S-11');
  await expect(page.getByTestId('route-card')).toContainText('No route with confirmed step-free accessibility connects these points.');
  await expect(page.getByTestId('route-toggle')).toHaveCount(0);
  await page.getByTestId('route-end').click();
  await switchLanguage(page);
  await expect(page.locator('.wayfinding-app')).toHaveAttribute('dir', 'rtl');
  await expect(floor).toHaveAttribute('aria-label', /الدور الثاني/);
  await page.screenshot({ path: test.info().outputPath('floor-02-public.png') });
});

test('Floor 02 raised lift cars select the elevator lobby', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.getByTestId('floor-02').click();
  await expect(page.getByTestId('floor-map')).toHaveAttribute('data-drawing-ready', 'true');
  const map = page.getByTestId('floor-map');
  const details = page.getByTestId('room-details');
  await expect(details).toHaveCount(0);

  const canvas = map.locator('canvas');
  // The two raised lift-car roofs in the reset desktop camera view. The lobby's floating map label is gone (names are painted on the roofs and take
  // no presses, D021; the lobby is not in the lists, D061), so the second car stands where the label check was.
  for (const [right, down] of [[.544, .630], [.561, .639]]) {
    const roof = await canvas.evaluate((el, [right, down]) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x: x + width * right, y: y + height * down };
    }, [right, down]);
    expect(await canvas.evaluate((el, { x, y }) => document.elementFromPoint(x, y) === el, roof)).toBe(true);
    // The car models are built in idle time after the drawing is ready, and nothing on the page says when: press until the card is up.
    await expect.poll(async () => { await page.mouse.click(roof.x, roof.y); return details.count(); }).toBe(1);
    await expect(details.getByRole('heading', { name: 'Elevator Lobby' })).toBeVisible();
    await expect(details.getByText('S-04')).toBeVisible();
    await details.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(details).toHaveCount(0);
  }
});

for (const journey of [
  { from: 'Ground Floor', to: 'Second Floor', start: 'B03-GF-G-01', destination: 'B03-02-S-11' },
  { from: 'Second Floor', to: 'First Floor', start: 'B03-02-S-11', destination: 'B03-01-F-07' }, // F-01 is Corridor 1, not in the lists (D061)
]) {
  test(`${journey.from} to ${journey.to} offers a single direct lift route`, async ({ page }) => {
    await page.goto('/');
    await openPlanning(page);
    await page.getByTestId('start-select').selectOption(journey.start);
    await page.getByTestId('destination-select').selectOption(journey.destination);

    const dialog = page.getByTestId('way-choice');
    await expect(dialog).toContainText(/How would you like to go (up|down)\?/);
    await expect(dialog).toContainText('Public access and step-free suitability are unverified.');
    await expect(dialog.getByTestId('way-escalator')).toHaveCount(0);
    const lift = dialog.getByTestId('way-elevator');
    await expect(lift).toHaveCount(1);
    await lift.click();

    // The route card (D164); its written directions are under "All steps".
    const route = page.getByTestId('route-card');
    await expect(dialog).toHaveCount(0);
    await route.getByTestId('route-all-steps').click();
    await expect(route.getByRole('heading', { name: /Directions|Partial route/i })).toBeVisible();
    // The step names the floor, and which lift of a pair.
    const liftSteps = route.locator('ol').getByRole('listitem').filter({ hasText: /Take .*(lift|elevator)/ });
    await expect(liftSteps).toHaveCount(1);
    await expect(liftSteps).toContainText(new RegExp(`Take (the )?(left lift|right lift|elevator) to ${journey.to}\\.`));
    await expect(route.getByTestId('floor-transition-status')).toContainText(journey.to);
  });
}

test('Workshop publishes and reloads a Floor 02 edit only', async ({ browser, baseURL }) => {
  test.skip(process.env.QA_FLOOR_02_ISOLATED !== '1', 'Requires a server with disposable navigation storage');
  const context = await browser.newContext({
    baseURL, httpCredentials: { username: 'floor02-qa', password: 'floor02-local-test' },
    viewport: { width: 1500, height: 1000 },
  });
  try {
    const load = async (id: string) => {
      const response = await context.request.get('/api/navigation/' + id);
      expect(response.ok()).toBeTruthy();
      return response.json();
    };
    const otherFloors = ['GF', '01'];
    const before = await Promise.all(otherFloors.map(load));
    const page = await context.newPage();
    const canvas = page.getByRole('application', { name: 'Map of the paths' });
    const drawing = canvas.locator('image');
    await page.goto('/admin');
    await expect(drawing).toHaveAttribute('href', /\/maps\/B03\/GF\/master\.svg/);
    await page.getByTestId('paths-floor-02').click();
    await expect(drawing).toHaveAttribute('href', /\/maps\/B03\/02\/master\.svg/);
    await expect(canvas).toHaveAttribute('viewBox', '90 105 1960 1400');
    await page.screenshot({ path: test.info().outputPath('floor-02-workshop.png') });
    await page.locator('.paths-jobs button', { hasText: 'Join two places' }).click();
    await page.getByRole('button', { name: 'Add a point', exact: true }).click();
    const point = await canvas.evaluate(el => {
      const svg = el as unknown as SVGSVGElement;
      const pt = new DOMPoint(890, 943).matrixTransform(svg.getScreenCTM()!);
      return { x: pt.x, y: pt.y };
    });
    await page.mouse.click(point.x, point.y);
    await expect(page.getByRole('status').filter({ hasText: 'Point placed' })).toBeVisible();
    const junction = canvas.locator('[data-node^="B03-02-admin-node-"][aria-pressed="true"]');
    await expect(junction).toBeVisible();
    const junctionId = await junction.getAttribute('data-node');
    const initialX = Number(await junction.getAttribute('cx'));
    expect(initialX).toBeCloseTo(890, 0);
    expect(Number(await junction.getAttribute('cy'))).toBeCloseTo(943, 0);
    await junction.press('Shift+ArrowRight');
    await expect.poll(async () => Number(await junction.getAttribute('cx'))).toBeGreaterThan(initialX);
    const action = async (button: string, name: string) => {
      const response = page.waitForResponse(res => res.url().includes('/api/admin/navigation') &&
        res.request().method() === 'POST' && res.request().postDataJSON().action === name);
      await page.getByRole('button', { name: button, exact: true }).first().click();
      const result = await response;
      expect(result.request().postDataJSON().floorId).toBe('02');
      expect(result.ok(), result.ok() ? '' : await result.text()).toBeTruthy();
      return result.json();
    };
    await action('Save for later', 'draft');
    const preview = await action('Check the change', 'preview');
    const authored = preview.graph.nodes.find((node: { id: string }) => node.id === junctionId);
    expect(authored).toBeTruthy();
    expect(authored.point[0]).toBeGreaterThan(initialX);
    expect((await action('Publish', 'save')).saved).toBe(true);
    await page.reload();
    await expect(drawing).toHaveAttribute('href', /\/maps\/B03\/GF\/master\.svg/);
    const reload = page.waitForResponse(res => res.url().includes('/api/admin/navigation?floorId=02'));
    await page.getByTestId('paths-floor-02').click();
    expect((await (await reload).json()).graph.nodes).toContainEqual(authored);
    expect((await load('02')).bundle.graph.nodes).toContainEqual(authored);
    for (const [index, id] of otherFloors.entries()) expect((await load(id)).revision).toBe(before[index].revision);
  } finally {
    await context.close();
  }
});
