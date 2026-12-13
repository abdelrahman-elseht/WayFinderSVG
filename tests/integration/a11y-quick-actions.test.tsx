// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuickActions, type QuickActionsProps } from '../../apps/web/components/a11y/QuickActions';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { IDLE_MS, IDLE_WARN_MS } from '../../apps/web/components/a11y/settings-model';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const props = (over: Partial<QuickActionsProps> = {}): QuickActionsProps => ({ language: 'en', zoom: 1, onMapZoom: vi.fn(), captionsAllowed: true, voiceAllowed: true, audioSupported: true, dirty: false, onIdleReset: vi.fn(), ...over });
beforeEach(() => { a11yStore._resetForTests(); });
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.useRealTimers(); });
const open = async (user = userEvent.setup()) => { await user.click(screen.getByTestId('a11y-button')); return { user, panel: await screen.findByTestId('a11y-panel') }; };

describe('quick actions button', () => {
  it('is a labelled, collapsed button until opened, and the panel chunk is not mounted', () => {
    render(<QuickActions {...props()} />);
    const button = screen.getByTestId('a11y-button');
    expect(button.getAttribute('aria-expanded')).toBe('false'); expect(button.getAttribute('aria-label')).toBe('Accessibility options');
    expect(screen.queryByTestId('a11y-panel')).toBeNull(); expect(screen.queryByTestId('a11y-badge')).toBeNull();
    expect(document.documentElement.getAttributeNames().filter(n => n.startsWith('data-a11y'))).toEqual([]);
  });
  it('uses an Arabic label in Arabic', () => {
    render(<QuickActions {...props({ language: 'ar' })} />);
    expect(screen.getByTestId('a11y-button').getAttribute('aria-label')).toBe('خيارات سهولة الاستخدام');
  });
  it('does not render again while nothing changes', async () => {
    let renders = 0;
    const Probe = () => { renders += 1; return null; };
    render(<><Probe /><QuickActions {...props()} /></>);
    const before = renders; await new Promise(r => setTimeout(r, 50)); expect(renders).toBe(before);
  });
});

describe('panel', () => {
  it('opens, names its sections, and closes with Escape returning focus to the button', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    expect(screen.getByTestId('a11y-button').getAttribute('aria-expanded')).toBe('true');
    expect(panel.getAttribute('role')).toBe('dialog'); expect(panel.getAttribute('aria-modal')).toBe('true');
    for (const name of ['Vision', 'Reading and focus', 'Hearing', 'Movement and reach', 'This visit']) expect(within(panel).getByRole('heading', { name })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('a11y-panel')).toBeNull());
    expect(document.activeElement).toBe(screen.getByTestId('a11y-button'));
  });
  it('moves focus into the panel and keeps Tab inside it', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    expect(panel.contains(document.activeElement)).toBe(true);
    for (let i = 0; i < 80; i++) { await user.tab(); expect(panel.contains(document.activeElement)).toBe(true); }
    await user.tab({ shift: true }); expect(panel.contains(document.activeElement)).toBe(true);
  });
  it('closes on an outside tap but not on a tap inside', async () => {
    render(<><div data-testid="outside">x</div><QuickActions {...props()} /></>);
    const { user, panel } = await open();
    await user.click(within(panel).getByRole('heading', { name: 'Vision' })); expect(screen.queryByTestId('a11y-panel')).not.toBeNull();
    await user.click(screen.getByTestId('outside')); await waitFor(() => expect(screen.queryByTestId('a11y-panel')).toBeNull());
  });
  it('toggles options with Enter and Space, and shows the active count and the badge', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    const large = within(panel).getByRole('switch', { name: /Larger buttons/ });
    expect(large.getAttribute('aria-checked')).toBe('false');
    large.focus(); await user.keyboard('{Enter}');
    expect(large.getAttribute('aria-checked')).toBe('true'); expect(a11yStore.get().largeTargets).toBe(true);
    expect(document.documentElement.getAttribute('data-a11y-targets')).toBe('large');
    expect(screen.getByTestId('a11y-count').textContent).toBe('1 options on'); expect(screen.getByTestId('a11y-badge').textContent).toBe('1');
    await user.keyboard(' '); expect(a11yStore.get().largeTargets).toBe(false);
    expect(document.documentElement.hasAttribute('data-a11y-targets')).toBe(false);
  });
  it('changes text size, contrast, colour mode and speech rate', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    await user.click(within(panel).getByRole('button', { name: 'Text size: larger' })); await user.click(within(panel).getByRole('button', { name: 'Text size: larger' }));
    expect(a11yStore.get().textSize).toBe(2); expect(document.documentElement.getAttribute('data-a11y-text')).toBe('2');
    await user.click(within(panel).getByRole('radio', { name: 'Contrast: High contrast' })); expect(document.documentElement.getAttribute('data-a11y-contrast')).toBe('high');
    await user.click(within(panel).getByRole('radio', { name: 'Colour: Deuteranopia (green)' })); expect(a11yStore.get().colour).toBe('deuteranopia');
    await user.click(within(panel).getByRole('radio', { name: 'Speech rate: Slow' })); expect(a11yStore.get().speechRate).toBe('slow');
    await waitFor(() => expect(document.querySelector('.qa-filter-defs')).not.toBeNull());
  });
  it('calls the map zoom setter for each preset', async () => {
    const onMapZoom = vi.fn(); render(<QuickActions {...props({ onMapZoom })} />);
    const { user, panel } = await open();
    await user.click(within(panel).getByRole('radio', { name: 'Map zoom: Closer' })); expect(onMapZoom).toHaveBeenLastCalledWith(2);
    await user.click(within(panel).getByRole('radio', { name: 'Map zoom: Closest' })); expect(onMapZoom).toHaveBeenLastCalledWith(3);
  });
  it('shows the mask band controls only when the focus mask is on, and mounts the mask overlays', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    expect(within(panel).queryByRole('radiogroup', { name: 'Band height' })).toBeNull();
    await user.click(within(panel).getByRole('switch', { name: /Reading focus/ }));
    expect(within(panel).getByRole('radiogroup', { name: 'Band height' })).toBeTruthy();
    expect(await screen.findByTestId('mask-band')).toBeTruthy(); expect(screen.getByTestId('mask-top')).toBeTruthy();
    await user.click(within(panel).getByRole('switch', { name: /Reading guide line/ })); expect(await screen.findByTestId('guide-line')).toBeTruthy();
  });
  it('hides caption and voice options the CMS turned off', async () => {
    render(<QuickActions {...props({ captionsAllowed: false, voiceAllowed: false })} />);
    const { panel } = await open();
    expect(within(panel).queryByRole('heading', { name: 'Hearing' })).toBeNull(); expect(within(panel).queryByRole('switch', { name: /Captions/ })).toBeNull();
  });
  it('shows captions only when allowed and voice rate only when voice is allowed', async () => {
    render(<QuickActions {...props({ captionsAllowed: true, voiceAllowed: false })} />);
    const { panel } = await open();
    expect(within(panel).getByRole('switch', { name: /Captions/ })).toBeTruthy(); expect(within(panel).queryByRole('radiogroup', { name: 'Speech rate' })).toBeNull();
  });
  it('mirrors for Arabic and uses Arabic text', async () => {
    render(<QuickActions {...props({ language: 'ar' })} />);
    const { panel } = await open();
    expect(panel.getAttribute('dir')).toBe('rtl'); expect(within(panel).getByRole('heading', { name: 'الرؤية' })).toBeTruthy();
  });
  it('reset all restores the defaults, the map zoom and the document attributes', async () => {
    const onMapZoom = vi.fn(); render(<QuickActions {...props({ onMapZoom, zoom: 2 })} />);
    const { user, panel } = await open();
    await user.click(within(panel).getByRole('switch', { name: /Reach mode/ })); await user.click(within(panel).getByRole('switch', { name: /Simple view/ }));
    expect(screen.getByTestId('a11y-count').textContent).toBe('2 options on');
    await user.click(screen.getByTestId('a11y-reset'));
    expect(a11yStore.get().reachMode).toBe(false); expect(a11yStore.get().simplified).toBe(false);
    expect(onMapZoom).toHaveBeenCalledWith(1);
    await waitFor(() => expect(document.documentElement.getAttributeNames().filter(n => n.startsWith('data-a11y'))).toEqual([]));
    expect(screen.getByTestId('a11y-count').textContent).toBe('No options on');
  });
});

describe('screen reader and Braille display contract', () => {
  it('gives every control a short name, exposes state, and announces each change once in one polite region', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    const controls = [...panel.querySelectorAll<HTMLElement>('[role=switch],[role=radio],.qa-step,.qa-close')];
    expect(controls.length).toBeGreaterThan(20);
    for (const control of controls) {
      const name = control.getAttribute('aria-label') ?? '';
      expect(name, control.outerHTML).not.toBe(''); expect(name.length).toBeLessThanOrEqual(36);
      if (control.getAttribute('role') === 'switch' || control.getAttribute('role') === 'radio') expect(['true', 'false']).toContain(control.getAttribute('aria-checked'));
    }
    const live = screen.getByTestId('a11y-live');
    expect(live.getAttribute('aria-live')).toBe('polite'); expect(panel.querySelectorAll('[aria-live]').length).toBe(1);
    await user.click(within(panel).getByRole('switch', { name: 'Larger buttons' }));
    await waitFor(() => expect(live.textContent).toBe('Larger buttons: On'));
    await user.click(within(panel).getByRole('switch', { name: 'Larger buttons' }));
    await waitFor(() => expect(live.textContent).toBe('Larger buttons: Off'));
    await user.click(within(panel).getByRole('radio', { name: 'Contrast: Dark' }));
    await waitFor(() => expect(live.textContent).toBe('Contrast: Dark'));
    expect(within(panel).getByRole('radio', { name: 'Contrast: Dark' }).getAttribute('aria-checked')).toBe('true');
  });
});

describe('idle reset', () => {
  const warn = async () => { await act(async () => { vi.advanceTimersByTime(IDLE_MS); }); return screen.findByTestId('idle-dialog'); };
  it('does not run when there is nothing to reset', () => {
    vi.useFakeTimers(); render(<QuickActions {...props({ dirty: false })} />);
    act(() => { vi.advanceTimersByTime(IDLE_MS * 2); }); expect(screen.queryByTestId('idle-dialog')).toBeNull();
  });
  it('warns with a countdown, "I am still here" extends, and expiry resets everything', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onIdleReset = vi.fn(); render(<QuickActions {...props({ dirty: true, onIdleReset })} />);
    await act(async () => { a11yStore.set({ largeTargets: true }); });
    await warn();
    expect(screen.getByTestId('idle-dialog').getAttribute('role')).toBe('alertdialog');
    expect(Number(screen.getByTestId('idle-countdown').textContent)).toBeLessThanOrEqual(IDLE_WARN_MS / 1000);
    await act(async () => { vi.advanceTimersByTime(5000); });
    await act(async () => { screen.getByTestId('idle-stay').click(); });
    expect(screen.queryByTestId('idle-dialog')).toBeNull(); expect(onIdleReset).not.toHaveBeenCalled(); expect(a11yStore.get().largeTargets).toBe(true);
    await warn();
    await act(async () => { vi.advanceTimersByTime(IDLE_WARN_MS); });
    expect(onIdleReset).toHaveBeenCalledTimes(1); expect(a11yStore.get().largeTargets).toBe(false); expect(screen.queryByTestId('idle-dialog')).toBeNull();
  });
  it('"Start over now" resets at once, and More time waits three times longer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onIdleReset = vi.fn(); render(<QuickActions {...props({ dirty: true, onIdleReset })} />);
    await warn(); await act(async () => { screen.getByTestId('idle-now').click(); });
    expect(onIdleReset).toHaveBeenCalledTimes(1);
    cleanup(); a11yStore._resetForTests();
    render(<QuickActions {...props({ dirty: true, onIdleReset })} />); await act(async () => { a11yStore.set({ extendedTimeouts: true }); });
    await act(async () => { vi.advanceTimersByTime(IDLE_MS + 1000); }); expect(screen.queryByTestId('idle-dialog')).toBeNull();
    await act(async () => { vi.advanceTimersByTime(IDLE_MS * 2); }); expect(await screen.findByTestId('idle-dialog')).toBeTruthy();
  });
});
