// The map paths editor (/admin, D170) as the browser tests drive it: three steps beside the map, with closed groups for the details.
import { expect, type Page } from '@playwright/test';

export async function openEditor(page: Page) {
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Change the map paths' })).toBeVisible();
  await expect(page.getByRole('application', { name: 'Map of the paths' })).toBeVisible();
}

/** Open a closed group by its title ("Exact position and details", "Expert tools", ...). */
export async function openGroup(page: Page, title: string) {
  const group = page.locator('details.paths-fold').filter({ has: page.locator(':scope > summary', { hasText: title }) });
  if (!await group.evaluate(element => (element as HTMLDetailsElement).open)) await group.locator(':scope > summary').click();
}

/** The line saying whether there are unsaved changes and whether the change still needs a check. */
export const editorState = (page: Page) => page.locator('.paths-state');
/** What is chosen, listed in "Exact position and details". */
export const chosen = (page: Page) => page.getByRole('group', { name: 'Selection targets' });
/** Step 2's job, after whichever job is open now. */
export async function chooseJob(page: Page, name: string) {
  const other = page.getByRole('button', { name: 'Choose another job', exact: true });
  if (await other.count()) await other.click();
  await page.locator('.paths-jobs button', { hasText: name }).click();
}
