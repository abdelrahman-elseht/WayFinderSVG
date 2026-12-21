// Verifies the Floor 02 public journey and Workshop against disposable storage.
import { expect, test } from '@playwright/test';

test('Floor 02 directory, keyboard switching, routing and Arabic', async ({ page }) => {
  await page.goto('/');
  const floor = page.getByTestId('floor-select');
  await floor.focus();
  await floor.press('End');
  await expect(floor).toHaveValue('02');
  await page.getByRole('button', { name: 'Browse', exact: true }).click();
  await expect(page.locator('[data-room-id="B03-02-S-11"]').first()).toContainText('Calibration Lab');
  await page.getByRole('button', { name: 'Navigate', exact: true }).click();
  await page.getByTestId('start-select').selectOption('B03-02-S-13'); // Meeting Room (Corridor 1 is not in the lists, D061)
  await page.getByTestId('destination-select').selectOption('B03-02-S-11');
  await expect(page.getByTestId('playback-toggle')).toBeVisible();
  await expect(page.getByTestId('arrival-note')).toContainText('double door on Corridor 1');
  await page.screenshot({ path: test.info().outputPath('floor-02-route.png') });
  await page.getByRole('checkbox', { name: /accessible/i }).check();
  await expect(page.getByTestId('playback-toggle')).toHaveCount(0);
  await page.getByTestId('language-toggle').click();
  await expect(page.locator('.wayfinding-app')).toHaveAttribute('dir', 'rtl');
  await expect(floor.locator('option:checked')).toContainText('الدور الثاني');
  await page.screenshot({ path: test.info().outputPath('floor-02-public.png') });
});

test('Floor 02 raised lift car and map label both select the elevator lobby', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.getByTestId('floor-select').selectOption('02');
  const map = page.getByTestId('floor-map');
  const label = map.getByRole('button', { name: 'Elevator Lobby, S-04', exact: true });
  const details = page.getByTestId('room-details');
  await expect(label).toBeVisible();
  await expect(details).toHaveCount(0);

  const canvas = map.locator('canvas');
  // Center of the first raised lift-car roof in the reset desktop camera view.
  const roof = await canvas.evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x: x + width * .538, y: y + height * .655 };
  });
  expect(await canvas.evaluate((el, { x, y }) => document.elementFromPoint(x, y) === el, roof)).toBe(true);
  await page.mouse.click(roof.x, roof.y);
  await expect(details.getByRole('heading', { name: 'Elevator Lobby' })).toBeVisible();
  await expect(details.getByText('S-04', { exact: true })).toBeVisible();

  await details.getByRole('button', { name: 'Close', exact: true }).click();
  await label.click();
  await expect(details.getByRole('heading', { name: 'Elevator Lobby' })).toBeVisible();
  await expect(details.getByText('S-04', { exact: true })).toBeVisible();
});

for (const journey of [
  { from: 'Ground Floor', to: 'Second Floor', toId: '02', start: 'B03-GF-G-01', destination: 'B03-02-S-11' },
  { from: 'Second Floor', to: 'First Floor', toId: '01', start: 'B03-02-S-11', destination: 'B03-01-F-01' },
]) {
  test(`${journey.from} to ${journey.to} offers a single direct lift route`, async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Navigate', exact: true }).click();
    await page.getByTestId('start-select').selectOption(journey.start);
    await page.getByTestId('destination-select').selectOption(journey.destination);

    const dialog = page.getByRole('dialog', { name: 'Choose a floor transition' });
    await expect(dialog).toContainText(`reach ${journey.to}`);
    await expect(dialog).toContainText('Public access and step-free suitability are unverified.');
    await expect(dialog.getByTestId('transition-choice-escalator')).toHaveCount(0);
    const lift = dialog.getByRole('button', { name: /Lift route/i });
    await expect(lift).toHaveCount(1);
    await lift.click();

    const route = page.getByTestId('route-status');
    await expect(dialog).toHaveCount(0);
    await expect(route.getByRole('heading', { name: /Directions|Partial route/i })).toBeVisible();
    const liftSteps = route.locator('ol').getByRole('listitem').filter({ hasText: 'Take the elevator' });
    await expect(liftSteps).toHaveCount(1);
    await expect(liftSteps).toContainText(`Take the elevator to floor ${journey.toId}.`);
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
    const canvas = page.getByRole('application', { name: 'Navigation graph canvas' });
    const drawing = canvas.locator('image');
    await page.goto('/admin');
    await expect(drawing).toHaveAttribute('href', /\/maps\/B03\/GF\/master\.svg/);
    await page.getByLabel('Floor', { exact: true }).selectOption('02');
    await expect(drawing).toHaveAttribute('href', /\/maps\/B03\/02\/master\.svg/);
    await expect(canvas).toHaveAttribute('viewBox', '90 105 1960 1400');
    await page.screenshot({ path: test.info().outputPath('floor-02-workshop.png') });
    await page.getByRole('button', { name: 'Add junction', exact: true }).click();
    const point = await canvas.evaluate(el => {
      const svg = el as unknown as SVGSVGElement;
      const pt = new DOMPoint(890, 943).matrixTransform(svg.getScreenCTM()!);
      return { x: pt.x, y: pt.y };
    });
    await page.mouse.click(point.x, point.y);
    await expect(page.getByRole('status').filter({ hasText: 'Candidate junction placed' })).toBeVisible();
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
    await action('Save preview draft', 'draft');
    const preview = await action('Run in admin', 'preview');
    const authored = preview.graph.nodes.find((node: { id: string }) => node.id === junctionId);
    expect(authored).toBeTruthy();
    expect(authored.point[0]).toBeGreaterThan(initialX);
    expect((await action('Save and publish', 'save')).saved).toBe(true);
    await page.reload();
    await expect(drawing).toHaveAttribute('href', /\/maps\/B03\/GF\/master\.svg/);
    const reload = page.waitForResponse(res => res.url().includes('/api/admin/navigation?floorId=02'));
    await page.getByLabel('Floor', { exact: true }).selectOption('02');
    expect((await (await reload).json()).graph.nodes).toContainEqual(authored);
    expect((await load('02')).bundle.graph.nodes).toContainEqual(authored);
    for (const [index, id] of otherFloors.entries()) expect((await load(id)).revision).toBe(before[index].revision);
  } finally {
    await context.close();
  }
});
