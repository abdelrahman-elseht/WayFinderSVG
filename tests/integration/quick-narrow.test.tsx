// @vitest-environment jsdom
// The narrow screen's quick bar (D174): one button per pair with its two choices above the bar, rows of up to four, and how the choices close.
import React from 'react';
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickPlaces, quickColumns } from '../../apps/web/components/quick/QuickPlaces';
import { floorCode } from '../../apps/web/components/FloorSwitch';
import type { FacilityType } from '../../apps/web/lib/venue';

afterEach(cleanup);
const all: FacilityType[] = ['toilet-men', 'toilet-women', 'prayer', 'atm', 'security', 'info', 'exit'];
function mount(types: FacilityType[] = all, language: 'en' | 'ar' = 'en', offers = false) {
  const onChoose = vi.fn();
  render(<QuickPlaces bar language={language} available={new Set(types)} onChoose={onChoose} onSpeak={() => {}} offers={offers ? { label: 'Offers', onOpen: () => {} } : undefined} />);
  return onChoose;
}
const press = (id: string) => act(() => { fireEvent.click(screen.getByTestId(id)); });

describe('narrow quick bar', () => {
  it('lays out up to 4 in one row, 5 and 6 in rows of 3, 7 and 8 in rows of 4', () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(quickColumns)).toEqual([1, 2, 3, 4, 3, 3, 4, 4]);
    mount(['toilet-men', 'prayer', 'security', 'exit']);
    expect(screen.getByTestId('quick-places').dataset).toMatchObject({ cols: '4', rows: '1' });
    cleanup(); mount(all, 'en', true);
    expect(screen.getByTestId('quick-places').dataset).toMatchObject({ cols: '3', rows: '2' });
  });
  it('makes one button of a pair and leaves a single type a plain button', async () => {
    const onChoose = mount(['toilet-men', 'toilet-women', 'prayer']);
    expect(screen.getByTestId('quick-toilets').getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByTestId('quick-prayer').hasAttribute('aria-expanded')).toBe(false);
    await press('quick-prayer');
    expect(onChoose).toHaveBeenLastCalledWith('prayer', expect.anything());
    cleanup(); mount(['toilet-men']);
    await press('quick-toilets');
    expect(screen.queryByTestId('quick-choices')).toBeNull();
  });
  it.each([['en', 'Which toilets?', ['Men', 'Women']], ['ar', 'أي حمام؟', ['رجال', 'سيدات']]] as const)('opens the two choices above the bar, which stays (%s)', async (language, name, labels) => {
    const onChoose = mount(all, language);
    await press('quick-toilets');
    const panel = screen.getByRole('group', { name });
    expect([...panel.querySelectorAll('button')].map(button => button.textContent)).toEqual(labels);
    expect(screen.getByTestId('quick-toilets').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByTestId('quick-exit')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId('quick-type-toilet-men'));
    await press('quick-type-toilet-women');
    expect(onChoose).toHaveBeenCalledWith('toilet-women', expect.anything());
    expect(screen.queryByTestId('quick-choices')).toBeNull();
  });
  it('closes on a second tap, Escape, a tap outside and another button', async () => {
    mount();
    const shut = () => expect(screen.queryByTestId('quick-choices')).toBeNull();
    await press('quick-toilets'); await press('quick-toilets'); shut();
    expect(document.activeElement).toBe(screen.getByTestId('quick-toilets'));
    await press('quick-toilets'); await act(async () => { fireEvent.keyDown(screen.getByTestId('quick-type-toilet-men'), { key: 'Escape' }); }); shut();
    expect(document.activeElement).toBe(screen.getByTestId('quick-toilets'));
    await press('quick-toilets'); await act(async () => { fireEvent.pointerDown(document.body); }); shut();
    await press('quick-toilets'); await press('quick-exit'); shut();
    await press('quick-toilets'); await press('quick-security');
    expect(screen.getByTestId('quick-choices').textContent).toContain('Information');
    expect(screen.getByTestId('quick-toilets').getAttribute('aria-expanded')).toBe('false');
  });
  it('has short floor labels, and shows the whole-map button only after the map was moved', () => {
    expect(['GF', '01', '02'].map(id => floorCode(id, 'x'))).toEqual(['G', '1', '2']);
    const css = readFileSync('apps/web/components/quick/quick-narrow.css', 'utf8');
    expect(css).toContain('.quick-choices{display:none}');
    expect(css).toMatch(/\[data-map-moved\][^{]*>\.map-reset\{[^}]*display:grid/);
    expect(css).toMatch(/\.map-control-stack:not\(:has\(:focus-visible\)\)>\*\{[^}]*clip-path/);
  });
});
