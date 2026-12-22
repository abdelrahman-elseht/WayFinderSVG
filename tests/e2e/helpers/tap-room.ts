// Corridors, stairs, lobbies, storage, IT and service rooms are not offered in any list or select (D061), but their blocks stay on the map and a tap
// opens the card. These helpers reach such a room the way a visitor does: tap the block (its roof position comes from the map's test hook), then use
// the card's "Start from there" / "Go there". The room must be on the floor that is shown.
import { expect, type Page } from '@playwright/test';

type RoofHook = { project: (id: string) => { x: number; y: number } | null };

export async function tapRoomBlock(page: Page, roomId: string) {
  const point = await page.evaluate(id => (window as unknown as { __roofNames: RoofHook }).__roofNames.project(id), roomId);
  expect(point, `roof position of ${roomId}`).not.toBeNull();
  await page.mouse.click(point!.x, point!.y);
  await expect(page.getByTestId('room-details')).toBeVisible();
}

export async function cardAction(page: Page, roomId: string, action: 'Start from there' | 'Go there') {
  await tapRoomBlock(page, roomId);
  await page.getByTestId('room-details').getByRole('button', { name: action, exact: true }).click();
}
