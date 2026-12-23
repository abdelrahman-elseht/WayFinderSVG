// @vitest-environment jsdom
// Braille and sign-language options: the two panel switches, reset, and the lazy text renderer (captions and step list use AltText).
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuickActions } from '../../apps/web/components/a11y/QuickActions';
import { AltText, DestinationAlt } from '../../apps/web/components/a11y/AltText';
import { RouteCaptions } from '../../apps/web/components/RouteCaptions';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { IDLE_MS } from '../../apps/web/components/a11y/settings-model';
import type { RouteStep } from '../../apps/web/lib/route-steps';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const manifestText = fs.readFileSync('apps/web/public/sign/manifest.json', 'utf8');
beforeEach(() => { a11yStore._resetForTests(); vi.stubGlobal('fetch', vi.fn(async () => new Response(manifestText, { status: 200 }))); });
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.useRealTimers(); vi.unstubAllGlobals(); });
const props = { language: 'en' as const, zoom: 1, onMapZoom: vi.fn(), captionsAllowed: true, voiceAllowed: true, audioSupported: true, dirty: false, onIdleReset: vi.fn() };
const step = (en: string, ar: string): RouteStep => ({ kind: 'turn', type: 'left', side: 'left', text: { en, ar }, voice: { en, ar }, nodeId: 'n', representative: 0, run: 0, arc: 0, part: 0, frac: 0, nodeMs: 0, value: 3 });

describe('panel switches', () => {
  it('has short labelled switches that announce their state, and reset all clears them', async () => {
    const user = userEvent.setup();
    render(<QuickActions {...props} />);
    await user.click(screen.getByTestId('a11y-button'));
    const panel = await screen.findByTestId('a11y-panel');
    await user.click(within(panel).getByRole('button', { name: 'More options' }));
    const braille = within(panel).getByRole('switch', { name: 'Show Braille' }), signs = within(panel).getByRole('switch', { name: 'Sign language' });
    expect(braille.getAttribute('aria-label')!.length).toBeLessThanOrEqual(20); expect(signs.getAttribute('aria-label')!.length).toBeLessThanOrEqual(20);
    expect(braille.getAttribute('aria-checked')).toBe('false');
    await user.click(braille); await user.click(signs);
    expect(braille.getAttribute('aria-checked')).toBe('true'); expect(a11yStore.get()).toMatchObject({ braille: true, signs: true });
    await waitFor(() => expect(document.getElementById('a11y-live')!.textContent).toBe('Sign language: On'));
    expect(screen.getByTestId('a11y-count').textContent).toBe('2 options on');
    await user.click(screen.getByTestId('a11y-reset'));
    expect(a11yStore.get()).toMatchObject({ braille: false, signs: false });
  });
  it('the idle reset turns both off', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onIdleReset = vi.fn();
    render(<QuickActions {...props} dirty onIdleReset={onIdleReset} />);
    act(() => a11yStore.set({ braille: true, signs: true }));
    await act(async () => { vi.advanceTimersByTime(IDLE_MS); });
    expect(onIdleReset).toHaveBeenCalledTimes(1);
    expect(a11yStore.get()).toMatchObject({ braille: false, signs: false });
  });
});

describe('AltText', () => {
  it('renders only the text, and never fetches the manifest, while both options are off', () => {
    render(<p data-testid="p"><AltText text="Turn left." language="en" /></p>);
    expect(screen.getByTestId('p').textContent).toBe('Turn left.'); expect(screen.queryByTestId('alt-braille')).toBeNull(); expect(fetch).not.toHaveBeenCalled();
  });
  it('shows Braille cells, left to right and hidden from screen readers, next to the real text', async () => {
    act(() => a11yStore.set({ braille: true }));
    render(<p data-testid="p" lang="ar" dir="rtl"><AltText text="اليسار" language="ar" /></p>);
    const cells = await screen.findByTestId('alt-braille');
    expect(cells.textContent).toBe('⠁⠇⠊⠎⠁⠗'); expect(cells.getAttribute('dir')).toBe('ltr'); expect(cells.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByTestId('p').textContent).toContain('اليسار'); expect(fetch).not.toHaveBeenCalled();
  });
  it('shows sign pictures in place of the words, keeps the real text visible, and fingerspells', async () => {
    act(() => a11y_signs());
    render(<p data-testid="p"><AltText text="Ana" language="en" /></p>);
    const signs = await screen.findByTestId('alt-signs');
    expect(signs.getAttribute('aria-hidden')).toBe('true');
    expect([...signs.querySelectorAll('img')].map(img => img.getAttribute('src'))).toEqual(['/sign/en/a.webp', '/sign/en/n.webp', '/sign/en/a.webp']);
    expect(signs.querySelectorAll('img')[0].getAttribute('alt')).toBe('');
    expect(screen.getByTestId('p').querySelector('.alt-source')!.textContent).toBe('Ana');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('shows both together', async () => {
    act(() => a11yStore.set({ braille: true, signs: true }));
    render(<p><AltText text="Lift" language="en" /></p>);
    await screen.findByTestId('alt-signs'); expect(screen.getByTestId('alt-braille').textContent).toBe('⠠⠇⠊⠋⠞');
  });
  it('keeps the plain text if the manifest cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })));
    vi.resetModules();
    act(() => a11yStore.set({ signs: true }));
    const { AltText: Fresh } = await import('../../apps/web/components/a11y/AltText');
    render(<p data-testid="p"><Fresh text="Turn left." language="en" /></p>);
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(screen.getByTestId('p').textContent).toBe('Turn left.'); expect(screen.queryByTestId('alt-signs')).toBeNull();
  });
  it('renders the destination name line only while an option is on', async () => {
    const { rerender } = render(<DestinationAlt name="Lab 2" language="en" />);
    expect(screen.queryByTestId('destination-alt')).toBeNull();
    act(() => a11yStore.set({ braille: true })); rerender(<DestinationAlt name="Lab 2" language="en" />);
    expect(screen.getByTestId('destination-alt')).toBeTruthy(); await screen.findByTestId('alt-braille');
  });
});

describe('route captions with the options on', () => {
  it('keeps the live region text and adds Braille only to the visual line', async () => {
    act(() => a11yStore.set({ braille: true }));
    render(<RouteCaptions steps={[step('Turn left.', 'انعطف يساراً.'), step('Turn right.', 'انعطف يميناً.')]} index={0} language="en" rtl={false} />);
    const region = screen.getByTestId('route-captions');
    expect(region.getAttribute('aria-live')).toBe('polite');
    await waitFor(() => expect(within(region).getAllByTestId('alt-braille').length).toBe(2));
    expect(within(screen.getByTestId('caption-current')).getByTestId('alt-braille').textContent).toBe('⠠⠞⠥⠗⠝ ⠇⠑⠋⠞⠲');
    for (const node of within(region).getAllByTestId('alt-braille')) expect(node.getAttribute('aria-hidden')).toBe('true');
  });
});
function a11y_signs() { a11yStore.set({ signs: true }); }
