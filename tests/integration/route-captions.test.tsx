// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RouteCaptions } from '../../apps/web/components/RouteCaptions';
import type { RouteStep } from '../../apps/web/lib/route-steps';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const step = (type: RouteStep['type'], kind: RouteStep['kind'], en: string, ar: string, side?: 'left' | 'right'): RouteStep =>
  ({ kind, type, side, text: { en, ar }, voice: { en, ar }, nodeId: type, representative: 0, run: 0, arc: 0, part: 0, frac: 0, nodeMs: 0, value: 3 });
const steps = [step('left', 'turn', 'Turn left.', 'انعطف يساراً.', 'left'), step('right', 'turn', 'Turn right.', 'انعطف يميناً.', 'right'), step('arrival', 'arrival', 'You have arrived at your destination.', 'لقد وصلت إلى وجهتك.')];
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });
const render = (index: number, language: 'en' | 'ar' = 'en') => act(() => root.render(<RouteCaptions steps={steps} index={index} language={language} rtl={language === 'ar'} />));

describe('RouteCaptions', () => {
  it('shows the current step large and the next one small, in a polite status region', () => {
    render(0);
    const region = host.querySelector('[data-testid=route-captions]')!;
    expect(region.getAttribute('role')).toBe('status');
    expect(region.getAttribute('aria-live')).toBe('polite');
    expect(host.querySelector('[data-testid=caption-current]')!.textContent).toBe('Turn left.');
    expect(host.querySelector('[data-testid=caption-next]')!.textContent).toContain('Turn right.');
    expect(host.querySelector('[data-testid=caption-current] svg')!.getAttribute('class')).toContain('is-left');
    expect(host.querySelector('[data-testid=caption-next] svg')!.getAttribute('class') ?? '').not.toContain('is-left');
  });

  it('changes only the step text when the index changes and has no next line on the last step', () => {
    render(1); render(2);
    expect(host.querySelector('[data-testid=caption-current]')!.textContent).toBe('You have arrived at your destination.');
    expect(host.querySelector('[data-testid=caption-next]')).toBeNull();
    expect(host.querySelectorAll('[data-testid=route-captions]')).toHaveLength(1);
  });

  it('is right-to-left in Arabic with Arabic text and the same physical icon direction', () => {
    render(0, 'ar');
    const region = host.querySelector('[data-testid=route-captions]')!;
    expect(region.getAttribute('dir')).toBe('rtl');
    expect(region.getAttribute('lang')).toBe('ar');
    expect(host.querySelector('[data-testid=caption-current]')!.textContent).toBe('انعطف يساراً.');
    expect(host.querySelector('[data-testid=caption-current] svg')!.getAttribute('class')).toContain('is-left');
  });

  it('says to continue straight once a turn is passed, with the coming step under it, in English and Arabic', () => {
    for (const [language, text] of [['en', 'Continue straight.'], ['ar', 'تابع السير مباشرة.']] as const) {
      act(() => root.render(<RouteCaptions steps={steps} index={0} language={language} rtl={language === 'ar'} onward />));
      expect(host.querySelector('[data-testid=caption-current]')!.textContent).toBe(text);
      const icon = host.querySelector('[data-testid=caption-current] svg')!.getAttribute('class')!;
      expect(icon).toContain('is-onward'); expect(icon).not.toContain('is-left');
      expect(host.querySelector('[data-testid=caption-next]')!.textContent).toContain(steps[1].text[language]);
      expect(host.querySelector('[data-testid=route-captions]')!.getAttribute('aria-live')).toBe('polite');
    }
  });

  it('renders nothing without steps', () => {
    act(() => root.render(<RouteCaptions steps={[]} index={0} language="en" rtl={false} />));
    expect(host.querySelector('[data-testid=route-captions]')).toBeNull();
  });
});
