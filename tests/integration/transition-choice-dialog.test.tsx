// @vitest-environment jsdom
// D049: the route-choice dialog shows two large cards, each with a decorative picture of the map's own escalator or lift model (rendered by
// scripts/assets/render-transition-icons.mjs). Labels, the floor text, disabled state, keyboard and focus are unchanged.
import { existsSync, statSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { TransitionChoiceDialog, type TransitionChoice } from '../../apps/web/components/TransitionChoiceDialog';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const options: TransitionChoice[] = [
  { transitionId: 'escalator', type: 'escalator', name: 'West Escalator', available: true },
  { transitionId: 'elevator', type: 'elevator', name: 'Lift A', available: true },
];
const show = (language: 'en' | 'ar' = 'en', list = options, onChoose = vi.fn(), onClose = vi.fn()) =>
  render(<TransitionChoiceDialog language={language} options={list} startLabel="Main Entrance" destinationFloor="First Floor" onChoose={onChoose} onClose={onClose} />);

it('shows one large card per option with the model picture, an empty alt and the floor text', () => {
  show();
  const dialog = screen.getByTestId('transition-choice-dialog');
  expect(dialog.getAttribute('aria-describedby')).toBe('transition-choice-description');
  expect(screen.getByText('Start at Main Entrance and choose how to reach First Floor.')).toBeTruthy();
  const escalator = screen.getByTestId('transition-choice-escalator'), lift = screen.getByTestId('transition-choice-elevator');
  expect(within(escalator).getByText('Escalator route')).toBeTruthy(); expect(within(escalator).getByText('West Escalator')).toBeTruthy();
  expect(within(lift).getByText('Lift route')).toBeTruthy(); expect(within(lift).getByText('Lift A')).toBeTruthy();
  const pictures = [escalator, lift].map(card => card.querySelector('img')!);
  expect(pictures.map(image => image.getAttribute('src'))).toEqual(['/transition/escalator.webp', '/transition/elevator.webp']);
  for (const image of pictures) expect(image.getAttribute('alt')).toBe('');
});

it('the picture files exist and are small (kiosk CPU and disk)', () => {
  for (const name of ['escalator', 'elevator']) {
    const file = `apps/web/public/transition/${name}.webp`;
    expect(existsSync(file), file).toBe(true); expect(statSync(file).size, file).toBeLessThan(30 * 1024);
  }
});

it('choosing a card, Escape, Tab wrapping and focus on the close button keep working', async () => {
  const onChoose = vi.fn(), onClose = vi.fn(); const user = userEvent.setup();
  show('en', options, onChoose, onClose);
  await user.click(screen.getByTestId('transition-choice-elevator')); expect(onChoose).toHaveBeenCalledWith('elevator');
  fireEvent.keyDown(document, { key: 'Escape' }); expect(onClose).toHaveBeenCalled();
  const buttons = within(screen.getByTestId('transition-choice-dialog')).getAllByRole('button');
  buttons.at(-1)!.focus(); fireEvent.keyDown(document, { key: 'Tab' }); expect(document.activeElement).toBe(buttons[0]);
});

it('a card without a mapped route stays disabled and says so, in Arabic with right-to-left text support', () => {
  show('ar', [{ ...options[0], available: false }, options[1]]);
  const escalator = screen.getByTestId('transition-choice-escalator') as HTMLButtonElement;
  expect(escalator.disabled).toBe(true); expect(within(escalator).getByText('لا يوجد مسار مرسوم إلى هذه الوجهة')).toBeTruthy();
  expect(within(escalator).getByText('المسار عبر السلم المتحرك')).toBeTruthy();
  expect(within(screen.getByTestId('transition-choice-elevator')).getByText('المسار عبر المصعد')).toBeTruthy();
  expect(escalator.querySelector('img')!.getAttribute('alt')).toBe('');
});
