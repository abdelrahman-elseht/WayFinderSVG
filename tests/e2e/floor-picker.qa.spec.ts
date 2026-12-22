import { test, expect } from '@playwright/test';

test('floor picker navigates between registered Ground and First Floor bundles', async ({ page }) => {
  await page.goto('/');
  const picker = page.getByTestId('floor-switch');
  await expect(picker.locator('button')).toHaveCount(3);
  const shown = () => picker.locator('[aria-pressed="true"]').getAttribute('data-testid').then(id => id!.replace('floor-', ''));
  const initial = await shown();
  const other = initial === 'GF' ? '01' : 'GF';
  await picker.getByTestId(`floor-${other}`).click();
  await expect(page).toHaveURL(new RegExp(`\\?floor=${other}$`));
  await expect(picker.getByTestId(`floor-${other}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('start-select').locator('option').filter({ hasText: other === '01' ? 'F-07' : 'G-01' })).toHaveCount(1);
  await picker.getByTestId(`floor-${initial}`).click();
  await expect(page).toHaveURL(new RegExp(`\\?floor=${initial}$`));
  await expect(picker.getByTestId(`floor-${initial}`)).toHaveAttribute('aria-pressed', 'true');
});
