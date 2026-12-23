// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuickActions, type QuickActionsProps } from '../../apps/web/components/a11y/QuickActions';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { IDLE_MS } from '../../apps/web/components/a11y/settings-model';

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

const card = (panel: HTMLElement, name: string) => within(panel).getByRole('button', { name });
const more = async (user: ReturnType<typeof userEvent.setup>, panel: HTMLElement) => { await user.click(card(panel, 'More options')); };
const CARD_NAMES = ['I use a wheelchair', 'I miss pale colours', 'I mix up colours', 'Bright light bothers me', 'I can hardly see', 'I find it hard to hear', 'I want it simpler'];

describe('panel', () => {
  it('asks one question with the quick row and seven cards, and closes with Escape or Done returning focus to the button', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    expect(screen.getByTestId('a11y-button').getAttribute('aria-expanded')).toBe('true');
    expect(panel.getAttribute('role')).toBe('dialog'); expect(panel.getAttribute('aria-modal')).toBe('true');
    expect(within(panel).getByRole('heading', { name: 'What would help you?' })).toBeTruthy();
    for (const name of CARD_NAMES) expect(card(panel, name).getAttribute('aria-pressed')).toBe('false');
    for (const name of ['Voice', 'Directions as text']) expect(within(panel).getByRole('switch', { name })).toBeTruthy();
    expect(within(panel).getByRole('group', { name: 'Text size' })).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByTestId('a11y-panel')).toBeNull());
    expect(document.activeElement).toBe(screen.getByTestId('a11y-button'));
    const again = await open(user);
    await user.click(within(again.panel).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByTestId('a11y-panel')).toBeNull());
    expect(document.activeElement).toBe(screen.getByTestId('a11y-button'));
  });
  it('moves focus to Done and keeps Tab inside', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    expect(document.activeElement).toBe(within(panel).getByRole('button', { name: 'Done' }));
    for (let i = 0; i < 30; i++) { await user.tab(); expect(panel.contains(document.activeElement)).toBe(true); }
    await user.tab({ shift: true }); expect(panel.contains(document.activeElement)).toBe(true);
  });
  it('closes on an outside tap but not on a tap inside', async () => {
    render(<><div data-testid="outside">x</div><QuickActions {...props()} /></>);
    const { user, panel } = await open();
    await user.click(within(panel).getByRole('heading', { name: 'What would help you?' })); expect(screen.queryByTestId('a11y-panel')).not.toBeNull();
    await user.click(screen.getByTestId('outside')); await waitFor(() => expect(screen.queryByTestId('a11y-panel')).toBeNull());
  });
  it('shows the language switch in the header and reports the choice', async () => {
    const onLanguage = vi.fn(); render(<QuickActions {...props({ onLanguage })} />);
    const { user, panel } = await open();
    await user.click(within(panel).getByTestId('language-ar')); expect(onLanguage).toHaveBeenCalledWith('ar');
    expect(screen.queryByTestId('a11y-panel')).not.toBeNull();
  });
  it('toggles cards with Enter and Space, keeps several on, and keeps them when reopened', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    card(panel, 'I want it simpler').focus(); await user.keyboard('{Enter}');
    card(panel, 'Bright light bothers me').focus(); await user.keyboard(' ');
    expect(a11yStore.get()).toMatchObject({ simplified: true, contrast: 'dark', reducedMotion: true });
    expect(screen.getByTestId('a11y-badge').textContent).toBe('3');
    await user.keyboard('{Escape}'); const again = await open(user);
    expect(card(again.panel, 'I want it simpler').getAttribute('aria-pressed')).toBe('true');
    await user.click(card(again.panel, 'I want it simpler'));
    expect(a11yStore.get()).toMatchObject({ simplified: false, contrast: 'dark' });
    await waitFor(() => expect(screen.getByTestId('a11y-live').textContent).toBe('I want it simpler: Off'));
  });
  it('asks the colour card which colours, starting at green', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    expect(within(panel).queryByRole('radiogroup', { name: 'Which are hard to tell apart?' })).toBeNull();
    await user.click(card(panel, 'I mix up colours'));
    expect(within(panel).getByRole('radio', { name: 'Green' }).getAttribute('aria-checked')).toBe('true'); expect(a11yStore.get().colour).toBe('deuteranopia');
    await user.click(within(panel).getByRole('radio', { name: 'All' })); expect(a11yStore.get().colour).toBe('monochrome');
    await user.click(card(panel, 'I mix up colours')); expect(a11yStore.get().colour).toBe('default');
  });
  it('turning a card off keeps a change made by hand', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    await user.click(card(panel, 'I can hardly see')); expect(a11yStore.get()).toMatchObject({ textSize: 4, contrast: 'yellow' });
    await user.click(within(panel).getByRole('button', { name: 'Text size: smaller' }));
    await user.click(card(panel, 'I can hardly see')); expect(a11yStore.get()).toMatchObject({ textSize: 3, contrast: 'default' });
  });
  it('changes text size, voice and text in the quick row', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    await user.click(within(panel).getByRole('button', { name: 'Text size: larger' })); await user.click(within(panel).getByRole('button', { name: 'Text size: larger' }));
    expect(a11yStore.get().textSize).toBe(2); expect(document.documentElement.getAttribute('data-a11y-text')).toBe('2');
    await waitFor(() => expect(screen.getByTestId('a11y-live').textContent).toBe('Text size: 130%'));
    await user.click(within(panel).getByRole('switch', { name: 'Voice' })); expect(a11yStore.get().voiceMuted).toBe(true);
    await user.click(within(panel).getByRole('switch', { name: 'Directions as text' })); expect(a11yStore.get().captions).toBe(false);
  });
  it('keeps every other setting under More options', async () => {
    const onMapZoom = vi.fn(); render(<QuickActions {...props({ onMapZoom })} />);
    const { user, panel } = await open();
    expect(card(panel, 'More options').getAttribute('aria-expanded')).toBe('false');
    await more(user, panel);
    expect(card(panel, 'More options').getAttribute('aria-expanded')).toBe('true');
    for (const name of ['Vision', 'Reading and focus', 'Hearing', 'Movement and reach', 'This visit']) expect(within(panel).getByRole('heading', { name })).toBeTruthy();
    for (const name of ['Easy spacing', 'Reading guide line', 'Reading focus', 'Mark current step', 'Show Braille', 'Sign language', 'No motion', 'Larger buttons', 'Low reach', 'Reach mode', 'More time']) expect(within(panel).getByRole('switch', { name })).toBeTruthy();
    for (const name of ['Contrast and theme', 'Map zoom', 'Speech rate', 'Caption size']) expect(within(panel).getByRole('radiogroup', { name })).toBeTruthy();
    await user.click(within(panel).getByRole('radio', { name: 'Contrast: High contrast' })); expect(document.documentElement.getAttribute('data-a11y-contrast')).toBe('high');
    await user.click(within(panel).getByRole('radio', { name: 'Speech rate: Slow' })); expect(a11yStore.get().speechRate).toBe('slow');
    await user.click(within(panel).getByRole('radio', { name: 'Map zoom: Closest' })); expect(onMapZoom).toHaveBeenLastCalledWith(3);
    await user.click(within(panel).getByRole('switch', { name: 'Easy spacing' })); expect(within(panel).getByRole('switch', { name: 'Plain font' })).toBeTruthy();
  });
  it('shows the mask band controls only when the focus mask is on, and mounts the mask overlays', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open(); await more(user, panel);
    expect(within(panel).queryByRole('radiogroup', { name: 'Band height' })).toBeNull();
    await user.click(within(panel).getByRole('switch', { name: 'Reading focus' }));
    expect(within(panel).getByRole('radiogroup', { name: 'Band height' })).toBeTruthy();
    expect(await screen.findByTestId('mask-band')).toBeTruthy(); expect(screen.getByTestId('mask-top')).toBeTruthy();
    await user.click(within(panel).getByRole('switch', { name: 'Reading guide line' })); expect(await screen.findByTestId('guide-line')).toBeTruthy();
  });
  it('hides what the CMS turned off: captions, voice and the card that only needs captions', async () => {
    render(<QuickActions {...props({ captionsAllowed: false, voiceAllowed: false })} />);
    const { user, panel } = await open(); await more(user, panel);
    expect(within(panel).queryByRole('switch', { name: 'Voice' })).toBeNull(); expect(within(panel).queryByRole('switch', { name: 'Directions as text' })).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'I find it hard to hear' })).toBeNull(); expect(within(panel).queryByRole('heading', { name: 'Hearing' })).toBeNull();
  });
  it('keeps captions when only the voice is off', async () => {
    render(<QuickActions {...props({ voiceAllowed: false })} />);
    const { user, panel } = await open(); await more(user, panel);
    expect(within(panel).getByRole('switch', { name: 'Directions as text' })).toBeTruthy(); expect(within(panel).queryByRole('radiogroup', { name: 'Speech rate' })).toBeNull();
  });
  it('mirrors for Arabic and uses Arabic text', async () => {
    render(<QuickActions {...props({ language: 'ar' })} />);
    const { panel } = await open();
    expect(panel.getAttribute('dir')).toBe('rtl'); expect(within(panel).getByRole('heading', { name: 'ما الذي يساعدك؟' })).toBeTruthy();
  });
  it('reset all clears the settings, the cards, the map zoom and the document attributes', async () => {
    const onMapZoom = vi.fn(); render(<QuickActions {...props({ onMapZoom, zoom: 2 })} />);
    const { user, panel } = await open();
    await user.click(card(panel, 'I want it simpler')); await more(user, panel);
    await user.click(within(panel).getByRole('switch', { name: 'Reach mode' }));
    expect(screen.getByTestId('a11y-count').textContent).toBe('2 options on');
    await user.click(screen.getByTestId('a11y-reset'));
    expect(a11yStore.get()).toMatchObject({ reachMode: false, simplified: false }); expect(a11yStore.getCards().on).toEqual([]);
    expect(onMapZoom).toHaveBeenCalledWith(1);
    await waitFor(() => expect(document.documentElement.getAttributeNames().filter(n => n.startsWith('data-a11y'))).toEqual([]));
    expect(screen.getByTestId('a11y-count').textContent).toBe('No options on');
  });
});

describe('reset in the header and the button icon', () => {
  it('shows one reset before More options is opened, disabled until something is on', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open();
    const reset = within(panel).getByRole('button', { name: 'Reset all options' }) as HTMLButtonElement;
    expect(reset.closest('.qa-header')).toBeTruthy(); expect(reset.querySelector('svg')).toBeTruthy(); expect(reset.disabled).toBe(true);
    await user.click(card(panel, 'I want it simpler'));
    expect(reset.disabled).toBe(false);
    await more(user, panel);
    expect(screen.getAllByTestId('a11y-reset')).toHaveLength(1);
    await user.click(reset);
    expect(a11yStore.getCards().on).toEqual([]); expect(reset.disabled).toBe(true);
  });
  it('marks Accessibility with the universal-access figure and keeps the wheelchair on its card', async () => {
    render(<QuickActions {...props()} />);
    expect(screen.getByTestId('a11y-button').querySelector('svg.icon-universal-access')).toBeTruthy();
    const { panel } = await open();
    expect(panel.querySelector('[data-card=wheelchair] svg.lucide-accessibility')).toBeTruthy();
  });
});

describe('screen reader and Braille display contract', () => {
  it('gives every control a short name, exposes state, and announces each change once in one polite region', async () => {
    render(<QuickActions {...props()} />);
    const { user, panel } = await open(); await more(user, panel);
    const controls = [...panel.querySelectorAll<HTMLElement>('[role=switch],[role=radio],.qa-step')];
    expect(controls.length).toBeGreaterThan(20);
    for (const control of controls) {
      const name = control.getAttribute('aria-label') ?? '';
      expect(name, control.outerHTML).not.toBe(''); expect(name.length).toBeLessThanOrEqual(36);
      if (control.getAttribute('role') === 'switch' || control.getAttribute('role') === 'radio') expect(['true', 'false']).toContain(control.getAttribute('aria-checked'));
    }
    for (const hit of panel.querySelectorAll('.qa-card-hit')) expect(document.getElementById(hit.getAttribute('aria-labelledby')!)!.textContent!.length).toBeLessThanOrEqual(36);
    const live = screen.getByTestId('a11y-live');
    expect(live.getAttribute('aria-live')).toBe('polite'); expect(panel.querySelectorAll('[aria-live]').length).toBe(1);
    await user.click(within(panel).getByRole('switch', { name: 'Larger buttons' }));
    await waitFor(() => expect(live.textContent).toBe('Larger buttons: On'));
    await user.click(within(panel).getByRole('radio', { name: 'Contrast: Dark' }));
    await waitFor(() => expect(live.textContent).toBe('Contrast: Dark'));
  });
});

describe('idle reset (D049: silent, no dialog)', () => {
  it('does not run when there is nothing to reset', () => {
    vi.useFakeTimers(); const onIdleReset = vi.fn(); render(<QuickActions {...props({ dirty: false, onIdleReset })} />);
    act(() => { vi.advanceTimersByTime(IDLE_MS * 2); }); expect(onIdleReset).not.toHaveBeenCalled();
  });
  it('resets everything silently when the idle time ends: no dialog, no countdown, no extra wait', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onIdleReset = vi.fn(); render(<QuickActions {...props({ dirty: true, onIdleReset })} />);
    await act(async () => { a11yStore.set({ largeTargets: true }); });
    await act(async () => { vi.advanceTimersByTime(IDLE_MS - 1000); });
    expect(onIdleReset).not.toHaveBeenCalled(); expect(a11yStore.get().largeTargets).toBe(true);
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(onIdleReset).toHaveBeenCalledTimes(1); expect(a11yStore.get().largeTargets).toBe(false);
    expect(screen.queryByRole('alertdialog')).toBeNull(); expect(screen.queryByTestId('idle-dialog')).toBeNull(); expect(screen.queryByTestId('idle-countdown')).toBeNull();
  });
  it('counts a playing route or the floor-change notice (busy) as activity, then resets once the kiosk is quiet', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onIdleReset = vi.fn(); const view = render(<QuickActions {...props({ dirty: true, busy: true, onIdleReset })} />);
    await act(async () => { vi.advanceTimersByTime(IDLE_MS * 3); }); expect(onIdleReset).not.toHaveBeenCalled();
    view.rerender(<QuickActions {...props({ dirty: true, busy: false, onIdleReset })} />);
    await act(async () => { vi.advanceTimersByTime(IDLE_MS + 1000); }); expect(onIdleReset).toHaveBeenCalledTimes(1);
  });
  it('extended timeouts wait three times longer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const onIdleReset = vi.fn(); render(<QuickActions {...props({ dirty: true, onIdleReset })} />); await act(async () => { a11yStore.set({ extendedTimeouts: true }); });
    await act(async () => { vi.advanceTimersByTime(IDLE_MS + 1000); }); expect(onIdleReset).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(IDLE_MS * 2); }); expect(onIdleReset).toHaveBeenCalledTimes(1);
  });
  it('never closes, exits, reloads or leaves fullscreen: it only calls the in-place reset', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const close = vi.spyOn(window, 'close').mockImplementation(() => {}); const exit = vi.fn(); Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: exit });
    const href = window.location.href; const historyLength = window.history.length;
    const onIdleReset = vi.fn(); render(<QuickActions {...props({ dirty: true, onIdleReset })} />);
    await act(async () => { vi.advanceTimersByTime(IDLE_MS); });
    expect(onIdleReset).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(exit).not.toHaveBeenCalled();
    expect(window.location.href).toBe(href); expect(window.history.length).toBe(historyLength);
    // The reset path itself (the idle component and the app's resetKiosk) contains no call that could leave the page or kiosk mode.
    for (const file of ['apps/web/components/a11y/QuickActions.tsx', 'apps/web/components/a11y/settings-model.ts', 'apps/web/components/WayfindingApp.tsx']) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/location\.(reload|assign|replace)\s*\(|location\.href\s*=|window\.close\s*\(|exitFullscreen|requestFullscreen|process\.exit/);
    }
  });
});

describe('CMS switches for Braille and sign language (D055)', () => {
  it('hides the Braille and signs switches, and their section, when the CMS turns both off', async () => {
    render(<QuickActions {...props({ brailleAllowed: false, signsAllowed: false })} />);
    const { user, panel } = await open(); await more(user, panel);
    expect(within(panel).queryByRole('heading', { name: 'Braille and signs' })).toBeNull();
    expect(within(panel).queryByRole('switch', { name: /Show Braille/ })).toBeNull();
    expect(within(panel).queryByRole('switch', { name: /Sign language/ })).toBeNull();
  });
  it('shows only the option the CMS allows', async () => {
    render(<QuickActions {...props({ brailleAllowed: true, signsAllowed: false })} />);
    const { user, panel } = await open(); await more(user, panel);
    expect(within(panel).getByRole('heading', { name: 'Braille and signs' })).toBeTruthy();
    expect(within(panel).getByRole('switch', { name: /Show Braille/ })).toBeTruthy();
    expect(within(panel).queryByRole('switch', { name: /Sign language/ })).toBeNull();
  });
  it('turns an option off when the CMS disallows it, even if this visit had it on', async () => {
    act(() => { a11yStore.set({ braille: true, signs: true }); });
    render(<QuickActions {...props({ brailleAllowed: false, signsAllowed: false })} />);
    await waitFor(() => { expect(a11yStore.get().braille).toBe(false); expect(a11yStore.get().signs).toBe(false); });
  });
});
