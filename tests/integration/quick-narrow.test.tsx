// @vitest-environment jsdom
// The narrow screen's quick bar (D-academy-6): one button for the toilets and one for the prayer rooms, their two choices above the bar, and how they close.
import React from 'react';
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuickPlaces } from '../../apps/web/components/quick/QuickPlaces';
import { floorCode } from '../../apps/web/components/FloorSwitch';
import { QUICK_KINDS, type QuickKind } from '../../apps/web/lib/quick-places';

afterEach(cleanup);
function mount(kinds: readonly QuickKind[] = QUICK_KINDS, language: 'en' | 'ar' = 'en', bar = true) {
  const onChoose = vi.fn(); const onSpeak = vi.fn();
  render(<QuickPlaces bar={bar} language={language} available={new Set(kinds)} onChoose={onChoose} onSpeak={onSpeak} />);
  return { onChoose, onSpeak };
}
const press = (id: string) => act(() => { fireEvent.click(screen.getByTestId(id)); });
const buttons = () => [...screen.getByTestId('quick-places').querySelectorAll('button')].map(button => button.dataset.testid);

describe('narrow quick bar', () => {
  it('has two buttons for the two pairs; the wide row keeps the four', () => {
    mount();
    expect(buttons()).toEqual(['quick-toilets', 'quick-prayer']);
    expect(screen.getByTestId('quick-places').dataset.cols).toBe('2');
    cleanup(); mount(QUICK_KINDS, 'en', false);
    expect(buttons()).toEqual(QUICK_KINDS.map(kind => `quick-${kind}`));
  });
  it('leaves a pair with one listed type a plain button', async () => {
    const { onChoose } = mount(['toilet-men', 'toilet-women', 'prayer-women']);
    expect(buttons()).toEqual(['quick-toilets', 'quick-prayer-women']);
    await press('quick-prayer-women');
    expect(onChoose).toHaveBeenLastCalledWith('prayer-women', expect.anything());
    expect(screen.queryByTestId('quick-choices')).toBeNull();
  });
  it.each([
    ['en', 'toilets', 'Which toilets?', ['Men', 'Women']], ['ar', 'toilets', 'أي حمام؟', ['رجال', 'سيدات']],
    ['en', 'prayer', 'Which prayer room?', ['Men', 'Women']], ['ar', 'prayer', 'أي مصلى؟', ['رجال', 'سيدات']],
  ] as const)('opens the two choices above the bar, which stays (%s, %s)', async (language, pair, name, labels) => {
    const kinds = QUICK_KINDS.filter(kind => kind.startsWith(pair === 'toilets' ? 'toilet' : 'prayer'));
    const { onChoose, onSpeak } = mount(QUICK_KINDS, language);
    await press(`quick-${pair}`);
    const panel = screen.getByRole('group', { name });
    expect([...panel.querySelectorAll('button')].map(button => button.textContent)).toEqual(labels);
    expect(onSpeak).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId(`quick-${pair}`).getAttribute('aria-expanded')).toBe('true');
    expect(buttons()).toContain('quick-toilets');
    expect(document.activeElement).toBe(screen.getByTestId(`quick-type-${kinds[0]}`));
    await press(`quick-type-${kinds[1]}`);
    expect(onChoose).toHaveBeenCalledWith(kinds[1], expect.anything());
    expect(screen.queryByTestId('quick-choices')).toBeNull();
  });
  it('closes on a second tap, Escape, a tap outside, and moves to the other button', async () => {
    mount();
    const shut = () => expect(screen.queryByTestId('quick-choices')).toBeNull();
    await press('quick-toilets'); await press('quick-toilets'); shut();
    expect(document.activeElement).toBe(screen.getByTestId('quick-toilets'));
    await press('quick-toilets'); await act(async () => { fireEvent.keyDown(screen.getByTestId('quick-type-toilet-men'), { key: 'Escape' }); }); shut();
    expect(document.activeElement).toBe(screen.getByTestId('quick-toilets'));
    await press('quick-toilets'); await act(async () => { fireEvent.pointerDown(document.body); }); shut();
    await press('quick-toilets'); await press('quick-prayer');
    expect(screen.getByTestId('quick-type-prayer-men')).toBeTruthy();
    expect(screen.queryByTestId('quick-type-toilet-men')).toBeNull();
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
