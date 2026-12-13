// Token check for the accessibility CSS: colours, font stacks and pixel font sizes are defined once, in the :root token block of a11y-modes.css.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const dir = path.resolve('apps/web/components/a11y');
const read = (name: string) => fs.readFileSync(path.join(dir, name), 'utf8');
const stripRoot = (css: string) => css.replace(/:root\s*\{[^}]*\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '');

describe('a11y CSS tokens', () => {
  it('a11y-panel.css has no hex colour, font stack or px font size', () => {
    const css = stripRoot(read('a11y-panel.css'));
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(css.match(/font-family\s*:(?!\s*var\()[^;}]+/g) ?? []).toEqual([]);
    expect(css.match(/font-size\s*:\s*[\d.]+px/g) ?? []).toEqual([]);
  });
  it('alt-text.css has no hex colour, font stack or px font size', () => {
    const css = stripRoot(read('alt-text.css'));
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(css.match(/font-family\s*:(?!\s*var\()[^;}]+/g) ?? []).toEqual([]);
    expect(css.match(/font-size\s*:\s*[\d.]+px/g) ?? []).toEqual([]);
  });
  it('a11y-modes.css keeps hex colours and button sizes in the :root token block', () => {
    const css = stripRoot(read('a11y-modes.css'));
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    // The only literal px font sizes are the caption bases, which scale the existing kiosk.css caption sizes (28, 18, 14 px).
    expect((css.match(/font-size\s*:\s*[\d.]+px/g) ?? []).length).toBe(0);
  });
  it('font families come from --font-ui except the two named readable fonts of the dyslexia mode', () => {
    const css = stripRoot(read('a11y-modes.css'));
    const families = css.match(/font-family\s*:[^;}]+/g) ?? [];
    expect(families.length).toBe(2);
    families.forEach(family => expect(family).toContain('var(--font-ui)'));
  });
  it('the token block defines the sizes the panel uses', () => {
    const modes = read('a11y-modes.css');
    for (const token of ['--qa-button:64px', '--qa-target:56px', '--qa-fs-body', '--qa-scale']) expect(modes).toContain(token);
  });
});
