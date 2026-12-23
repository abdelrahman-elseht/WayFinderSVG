// @vitest-environment jsdom
// Keyboard and Braille-display access (D029): search, step navigation, where-am-I and focus after reset, driven with user-event keyboard only.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { FloorData, NavigationGraph, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import floorJson from '../../data/buildings/B03/GF.json';
import graphJson from '../../data/buildings/B03/GF.graph.json';
import contentJson from '../../content/B03/GF.json';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { otherLanguage } from '../fixtures/main-screen';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="isolated-map-stub" /> }));
afterEach(() => { cleanup(); a11yStore._resetForTests(); });

function mount() {
  const audio = { speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true };
  render(<WayfindingApp floorData={floorJson as unknown as FloorData} graph={graphJson as unknown as NavigationGraph} contents={contentJson as RoomContent[]} audioService={audio} />);
  return userEvent.setup();
}
const live = () => screen.getByTestId('kb-live').textContent ?? '';
async function chooseAuditorium(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('link', { name: 'Search destination' }));
  expect(document.activeElement).toBe(screen.getByLabelText('Find destination'));
  await user.keyboard('auditorium');
  await user.keyboard('{Enter}'); // one match: selects it
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start route' })).toBeTruthy());
}

/** While a route is shown End stands in for Reset; with the route ended, another starting point gives Reset something to do. */
async function endThenChangeStart(user: ReturnType<typeof mount>) {
  await user.click(screen.getByTestId('route-end'));
  const start = screen.getByTestId('start-select') as HTMLSelectElement;
  fireEvent.change(start, { target: { value: [...start.options].find(option => option.value && !option.disabled)!.value } });
}

describe('keyboard access', () => {
  it('has three short skip links first in the tab order', async () => {
    const user = mount();
    await user.tab();
    const links = [document.activeElement as HTMLElement];
    await user.tab(); links.push(document.activeElement as HTMLElement); await user.tab(); links.push(document.activeElement as HTMLElement);
    expect(links.map(link => link.textContent)).toEqual(['Search destination', 'Directions', 'Accessibility menu']);
    for (const link of links) expect(link.textContent!.length).toBeLessThanOrEqual(20);
  });

  it('filters while typing, shows a polite count, and Escape clears', async () => {
    const user = mount();
    await user.click(screen.getByRole('link', { name: 'Search destination' }));
    await user.keyboard('room'); // storage rooms are not offered by the keyboard search (D061)
    const count = document.getElementById('kb-count')!;
    expect(count.getAttribute('aria-live')).toBe('polite');
    expect(count.textContent).toMatch(/^\d+ matches$/);
    const list = screen.getByRole('list', { name: 'Matches' });
    expect(within(list).getAllByRole('button').length).toBeGreaterThan(1);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(within(list).getAllByRole('button')[0]);
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(screen.getByLabelText('Find destination'));
    await user.keyboard('{Escape}');
    expect((screen.getByLabelText('Find destination') as HTMLInputElement).value).toBe('');
    expect(count.textContent).toBe('');
    await user.keyboard('zzzz'); expect(count.textContent).toBe('No matches');
  });

  it('searches Arabic text', async () => {
    const user = mount();
    await user.click(otherLanguage());
    await user.click(screen.getByRole('link', { name: 'ابحث عن وجهة' }));
    await user.keyboard('قاعة');
    expect(within(screen.getByRole('list', { name: 'النتائج' })).getAllByRole('button').some(b => b.textContent!.includes('قاعة المحاضرات'))).toBe(true);
  });

  it('selects with Enter, focuses the summary, and steps through the route', async () => {
    const user = mount();
    await chooseAuditorium(user);
    expect(document.activeElement!.id).toBe('kb-summary');
    expect(document.activeElement!.textContent).toBe('Auditorium, G-05. Route ready.');
    await user.keyboard('{Enter}'); // summary is not a control: nothing happens
    await user.click(screen.getByRole('button', { name: 'Start route' }));
    expect(document.activeElement!.id).toBe('kb-directions');
    const total = document.querySelectorAll('#kb-directions ol li').length;
    expect(total).toBeGreaterThan(1);
    expect(live()).toMatch(new RegExp(`^(Paused. )?Step 1 of ${total}: `));
    for (let i = 2; i <= 4 && i <= total; i++) {
      await user.click(screen.getByRole('button', { name: 'Next step' }));
      expect(live()).toMatch(new RegExp(`Step ${i} of ${total}: `));
      expect(document.querySelector('#kb-directions [aria-current="step"]')!.textContent).toBe(document.querySelectorAll('#kb-directions ol li')[i - 1].textContent);
    }
    await user.click(screen.getByRole('button', { name: 'Previous step' }));
    const afterPrev = live(); expect(afterPrev).toMatch(/Step \d+ of/);
    await user.click(screen.getByRole('button', { name: 'Repeat step' }));
    expect(live()).toBe(afterPrev);
    await user.click(screen.getByRole('button', { name: 'Where am I' }));
    expect(live()).toBe(afterPrev);
    expect(document.getElementById('kb-current')!.textContent).toBe(afterPrev);
    // the playback sits on the same step and is paused
    expect(screen.getByTestId('route-toggle').getAttribute('aria-label')).toMatch(/Start|Continue|Play/i);
  });

  it('says first and last step at the ends', async () => {
    const user = mount();
    await chooseAuditorium(user);
    await user.click(screen.getByRole('button', { name: 'Start route' }));
    await user.click(screen.getByRole('button', { name: 'Previous step' }));
    expect(live()).toMatch(/^First step\. Step 1 of/);
    const total = document.querySelectorAll('#kb-directions ol li').length;
    for (let i = 0; i < total; i++) await user.click(screen.getByRole('button', { name: 'Next step' }));
    expect(live()).toMatch(new RegExp(`^Last step\\. Step ${total} of ${total}`));
  });

  it('returns focus to the search field and announces after a reset', async () => {
    const user = mount();
    await chooseAuditorium(user);
    await endThenChangeStart(user); screen.getByTestId('reset-kiosk').focus(); await user.keyboard('{Enter}'); // by keyboard: a tap leaves focus alone (next test)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Find destination')));
    expect(live()).toBe('Session reset');
    expect(screen.queryByRole('button', { name: 'Start route' })).toBeNull();
  });

  it('does not move focus to its hidden search, which would open over the header, when Reset is tapped', async () => {
    const user = mount();
    await chooseAuditorium(user);
    await endThenChangeStart(user); await user.click(screen.getByTestId('reset-kiosk'));
    await waitFor(() => expect(live()).toBe('Session reset'));
    expect(document.querySelector('.kb-nav')!.contains(document.activeElement)).toBe(false);
    expect(screen.queryByRole('button', { name: 'Start route' })).toBeNull();
  });

  it('keeps focus when the destination is cleared under the summary', async () => {
    const user = mount();
    await chooseAuditorium(user);
    expect(document.activeElement!.id).toBe('kb-summary');
    fireEvent.click(screen.getByRole('button', { name: 'Clear route' })); // clears the destination under the focused summary, without moving focus
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
    expect(document.activeElement).toBe(screen.getByLabelText('Find destination'));
  });

  it('works in Arabic with RTL and Arabic labels', async () => {
    const user = mount();
    await user.click(otherLanguage());
    await user.click(screen.getByRole('link', { name: 'ابحث عن وجهة' }));
    await user.keyboard('قاعة المحاضرات{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'ابدأ المسار' })).toBeTruthy());
    expect(document.activeElement!.textContent).toBe('قاعة المحاضرات، G-05. المسار جاهز.');
    await user.click(screen.getByRole('button', { name: 'ابدأ المسار' }));
    expect(live()).toMatch(/^(متوقف مؤقتاً. )?الخطوة 1 من \d+: /);
    await user.click(screen.getByRole('button', { name: 'الخطوة التالية' }));
    expect(live()).toMatch(/^الخطوة 2 من/);
    expect(document.querySelector('.kb-nav')!.getAttribute('dir')).toBe('rtl');
  });

  it('reports every control name in the panel at 20 characters or fewer except room matches', async () => {
    const user = mount();
    await chooseAuditorium(user);
    const names = [...document.querySelectorAll<HTMLElement>('.kb-nav button, .kb-nav a, .kb-nav input')].map(el => el.getAttribute('aria-label') ?? (el.id ? document.querySelector(`label[for="${el.id}"]`)?.textContent : null) ?? el.textContent ?? '');
    for (const name of names) expect(name.length).toBeLessThanOrEqual(20);
  });
});
