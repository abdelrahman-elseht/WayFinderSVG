// The main screen's place panel as the browser tests drive it (apps/web/components/search/).
import type { Page } from '@playwright/test';

/** Press the other language in the one switch that is shown. */
export const switchLanguage = (page: Page) => page.locator('[data-testid="language-switch"]:visible button[aria-pressed="false"]').click();
/** The panel on its places. */
export async function openPlaces(page: Page) {
  if (!await page.getByTestId('search-close').isVisible()) await page.getByTestId('search-open').click();
  else if (await page.getByTestId('panel-back').isVisible()) await page.getByTestId('panel-back').click();
}
/** Route planning, from the panel's "Start: … · Change" line. */
export async function openPlanning(page: Page) { await openPlaces(page); await page.getByTestId('start-change').click(); }
/** Show only this floor's places in the panel (the map stays). */
export async function panelFloor(page: Page, floorId: string) { await page.getByTestId('panel-floor').click(); await page.locator(`[role="option"][data-floor="${floorId}"]`).click(); }
/** A place's tile, its category's tab chosen first (a search shows it without one). */
export async function placeTile(page: Page, id: string) {
  const tile = page.getByTestId('room-directory').locator(`[data-room-id="${id}"]`);
  if (!await tile.isVisible()) {
    const category = await page.locator('.cat-panel', { has: page.locator(`[data-room-id="${id}"]`) }).getAttribute('data-category');
    await page.locator(`[role="tab"][data-category="${category}"]`).click();
  }
  return tile;
}
export async function choosePlace(page: Page, id: string) { await openPlaces(page); await (await placeTile(page, id)).click(); }
/** The offers, from the bottom row's button. */
export async function openOffers(page: Page) { if (await page.getByTestId('search-close').isVisible()) await page.getByTestId('search-close').click(); await page.getByTestId('quick-offers').first().click(); }
