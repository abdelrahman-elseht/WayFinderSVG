// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { a11yStore, applyRootAttributes } from '../../apps/web/components/a11y/a11y-store';
import { DEFAULT_A11Y } from '../../apps/web/components/a11y/settings-model';

beforeEach(() => { a11yStore._resetForTests(); });
afterEach(() => { a11yStore._resetForTests(); });

describe('a11y store', () => {
  it('starts at the defaults and notifies subscribers only on a real change', () => {
    const listener = vi.fn(); const off = a11yStore.subscribe(listener);
    expect(a11yStore.get()).toBe(DEFAULT_A11Y);
    a11yStore.set({ textSize: 0 }); expect(listener).not.toHaveBeenCalled();
    a11yStore.set({ textSize: 2 }); expect(listener).toHaveBeenCalledTimes(1); expect(a11yStore.get().textSize).toBe(2);
    off(); a11yStore.set({ textSize: 3 }); expect(listener).toHaveBeenCalledTimes(1);
  });
  it('keeps settings in sessionStorage only and clears the key on reset', () => {
    a11yStore.set({ largeTargets: true });
    expect(JSON.parse(window.sessionStorage.getItem('wayfinding.a11y.v1')!)).toMatchObject({ largeTargets: true });
    expect(window.localStorage.length).toBe(0);
    a11yStore.reset();
    expect(a11yStore.get()).toBe(DEFAULT_A11Y); expect(window.sessionStorage.getItem('wayfinding.a11y.v1')).toBeNull();
  });
  it('restores stored settings on hydrate and ignores corrupt storage', () => {
    window.sessionStorage.setItem('wayfinding.a11y.v1', JSON.stringify({ textSize: 4, contrast: 'dark' }));
    a11yStore.hydrate();
    expect(a11yStore.get()).toMatchObject({ textSize: 4, contrast: 'dark' });
    a11yStore._resetForTests();
    window.sessionStorage.setItem('wayfinding.a11y.v1', '{not json');
    a11yStore.hydrate(); expect(a11yStore.get()).toBe(DEFAULT_A11Y);
  });
  it('clamps invalid patches to valid values', () => {
    a11yStore.set({ textSize: 99, contrast: 'x' as never }); expect(a11yStore.get()).toMatchObject({ textSize: 0, contrast: 'default' });
  });
  it('loads the colour theme lazily and drops it on reset', async () => {
    expect(a11yStore.getFilter()).toBeNull();
    a11yStore.set({ colour: 'deuteranopia' });
    await vi.waitFor(() => expect(a11yStore.getFilter()).toContain('a11y-dom'));
    expect(a11yStore.getTheme().key).toBe('default|deuteranopia');
    a11yStore.reset(); expect(a11yStore.getFilter()).toBeNull(); expect(a11yStore.getTheme().key).toBe('default|default');
  });
  it('applies and removes root attributes', () => {
    applyRootAttributes(document.documentElement, { ...DEFAULT_A11Y, textSize: 2, reachMode: true });
    expect(document.documentElement.getAttribute('data-a11y-text')).toBe('2'); expect(document.documentElement.getAttribute('data-a11y-reach')).toBe('on');
    applyRootAttributes(document.documentElement, DEFAULT_A11Y);
    expect(document.documentElement.getAttributeNames().filter(name => name.startsWith('data-a11y'))).toEqual([]);
  });
});
