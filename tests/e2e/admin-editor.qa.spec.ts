import { expect, test } from '@playwright/test';
import { chooseJob, chosen, editorState, openEditor, openGroup } from './helpers/paths-editor';

const credentials = { username: process.env.WAYFINDING_ADMIN_USER || 'local-admin', password: process.env.WAYFINDING_ADMIN_PASSWORD || 'local-editor-test-password-123' };
test.use({ httpCredentials: credentials });

test('admin editor requires configured credentials and serves the source drawing', async ({ browser }) => {
  const page = await browser.newPage({ httpCredentials: credentials });
  await openEditor(page);
  await expect(page.getByText(/Ready\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'V2 · DIAGNOSTIC ONLY' })).toHaveCount(0);
  await page.close();
});

test('select and group-nudge source controls with shared geometry delta and undo', async ({ browser }) => {
  const page = await browser.newPage({ httpCredentials: credentials, viewport: { width: 1550, height: 1000 } });
  await openEditor(page);
  const first = page.locator('[data-testid="control-spine:0/1"]');
  const second = page.locator('[data-testid="control-spine:0/2"]');
  await expect(first).toBeVisible();
  await first.click({ modifiers: ['Shift'] });
  await second.click({ modifiers: ['Shift'] });
  await openGroup(page, 'Exact position and details');
  const handles = chosen(page).getByRole('listitem').filter({ hasText: 'Line handle' });
  await expect(handles).toHaveCount(2);
  const before = await Promise.all([first.getAttribute('cx'), second.getAttribute('cx')]);
  await page.getByRole('button', { name: 'Right', exact: true }).click();
  const after = await Promise.all([first.getAttribute('cx'), second.getAttribute('cx')]);
  expect(Number(after[0]) - Number(before[0])).toBe(1);
  expect(Number(after[1]) - Number(before[1])).toBe(1);
  // Publish is offered for a change only (D170; it replaced "Build source candidate").
  const publish = page.getByTestId('paths-publish');
  await expect(publish).toBeEnabled();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(async () => Number(await first.getAttribute('cx'))).toBe(Number(before[0]));
  await openGroup(page, 'Expert tools');
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(handles).toHaveCount(0);
  await page.getByRole('application', { name: 'Map of the paths' }).press('Control+a');
  await expect.poll(() => handles.count()).toBeGreaterThan(0);
  await expect(publish).toHaveCount(0);
  await page.close();
});

test('dragging a source control with mouse commits its drawing-coordinate movement', async ({ browser }) => {
  const page = await browser.newPage({ httpCredentials: credentials, viewport: { width: 1550, height: 1000 } });
  await openEditor(page);
  const control = page.locator('[data-testid="control-spine:0/1"]');
  await expect(control).toBeVisible();
  const before = await control.getAttribute('cx');
  const box = await control.boundingBox();
  if (!box) throw new Error('Control handle has no hit target');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 55, box.y + box.height / 2 + 20, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Number(await control.getAttribute('cx'))).toBeGreaterThan(Number(before) + 20);
  await expect(editorState(page)).toContainText('Unsaved changes');
  await page.close();
});

test('route comparison runs an admin simulation between the selected rooms', async ({ browser }) => {
  const page = await browser.newPage({ httpCredentials: credentials, viewport: { width: 1550, height: 1000 } });
  await openEditor(page);
  await openGroup(page, 'Try a walk between two rooms');
  await expect(page.getByText(/Safety checks are not applied here and visitors see no change/)).toBeVisible();
  await page.getByRole('button', { name: 'Show the walk', exact: true }).click();
  // "Before" is the published graph, "After" the edited one (D170).
  for (const side of ['Before', 'After']) {
    const result = page.locator('.paths-group').filter({ has: page.locator('b', { hasText: side }) });
    await expect(result).toContainText(/A way was found|No way found/);
    await expect(result).toContainText(/length (\d+\.\d{3}|Unavailable)/);
  }
  await expect(page.getByText(/Drawing units, not metres/)).toBeVisible();
  await page.close();
});

test('any graph node can be dragged and deleted in the preview layer', async ({ browser }) => {
  const page = await browser.newPage({ httpCredentials: credentials, viewport: { width: 1550, height: 1000 } });
  await openEditor(page);
  const node = page.locator('[data-testid^="graph-node-"]').first();
  const nodeTestId = await node.getAttribute('data-testid');
  await expect(node).toBeVisible();
  const before = Number(await node.getAttribute('cx'));
  const box = await node.boundingBox();
  if (!box) throw new Error('Graph node has no hit target');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 45, box.y + box.height / 2 + 12, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Number(await node.getAttribute('cx'))).toBeGreaterThan(before + 15);
  await chooseJob(page, 'Fix a blocked way');
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.locator(`[data-testid="${nodeTestId}"]`)).toHaveCount(0);
  await page.close();
});

test('corridor source edits remain drafts until build is explicitly requested', async ({ browser }) => {
  const page = await browser.newPage({ httpCredentials: credentials, viewport: { width: 1550, height: 1000 } });
  const posts: string[] = [];
  page.on('request', request => { if (request.method() === 'POST' && request.url().includes('/api/admin/')) posts.push(request.url()); });
  await openEditor(page);
  await page.locator('[data-testid="control-spine:0/1"]').click();
  await openGroup(page, 'Exact position and details');
  const x = page.getByRole('spinbutton', { name: 'Handle X' });
  await expect(x).toBeVisible();
  await x.fill('1411');
  await x.press('Enter'); // A typed position applies on Enter or on leaving the field (D170).
  await expect(page.getByTestId('paths-publish')).toBeEnabled();
  await expect(editorState(page)).toContainText('Unsaved changes');
  expect(posts).toEqual([]);
  await page.close();
});
