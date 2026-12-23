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
  it('a11y-panel.css keeps its sizes in the :root token block', () => {
    const raw = read('a11y-panel.css');
    for (const token of ['--acc-u:', '--acc-target:3.5em', '--acc-gap:1em']) expect(raw).toContain(token);
    expect(stripRoot(raw).match(/(?:min-height|min-width)\s*:\s*\d+px/g) ?? []).toEqual([]);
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
  it('room-popup.css keeps hex colours, font stacks and px font sizes in its :root token block', () => {
    const css = stripRoot(fs.readFileSync(path.resolve('apps/web/components/room-popup/room-popup.css'), 'utf8'));
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(css.match(/font-family\s*:(?!\s*var\()[^;}]+/g) ?? []).toEqual([]);
    expect(css.match(/font-size\s*:\s*[\d.]+px/g) ?? []).toEqual([]);
    const root = fs.readFileSync(path.resolve('apps/web/app/globals.css'), 'utf8');
    for (const token of ['--brand:#1A4D9C', '--brand-light:#6F8FCB', '--brand-navy:#0F2E63', '--brand-soft:#E7EDF7']) expect(root).toContain(token);
  });
  it('place-logo.css (logos and the card\'s profile header) takes every size, colour and type value from a token', () => {
    const css = fs.readFileSync(path.resolve('apps/web/components/place-logo.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media\s*\([^)]*\)/g, '@media');
    expect(css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g) ?? []).toEqual([]);
    expect(css.match(/[\d.]+(?:px|em|rem|vh|vw|ms|s)\b/g) ?? []).toEqual([]);
    expect(css.match(/(?:font-weight|line-height|font-size|z-index)\s*:\s*[\d.]+/g) ?? []).toEqual([]);
    // 0, 50% and 100% are shapes, not sizes; anything else in percent is a token too.
    expect((css.match(/[\d.]+%/g) ?? []).filter(value => !['0%', '50%', '100%'].includes(value))).toEqual([]);
  });
  it('route-card.css (D164) keeps colours, font stacks, px font sizes and durations in its :root token block', () => {
    const css = stripRoot(fs.readFileSync(path.resolve('apps/web/components/route-card/route-card.css'), 'utf8'));
    expect(css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g) ?? []).toEqual([]);
    expect(css.match(/font-family\s*:(?!\s*var\()[^;}]+/g) ?? []).toEqual([]);
    expect(css.match(/font-size\s*:\s*[\d.]+px/g) ?? []).toEqual([]);
    expect(css.match(/[\d.]+m?s\b/g) ?? []).toEqual([]);
  });
  it('gallery.css (the card\'s pictures and videos and their large view) keeps colours, font stacks, px font sizes and durations in its :root token block', () => {
    const css = stripRoot(fs.readFileSync(path.resolve('apps/web/components/room-popup/gallery.css'), 'utf8'));
    expect(css.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/g) ?? []).toEqual([]);
    expect(css.match(/font-family\s*:(?!\s*var\()[^;}]+/g) ?? []).toEqual([]);
    expect(css.match(/font-size\s*:\s*[\d.]+px/g) ?? []).toEqual([]);
    expect(css.match(/[\d.]+m?s\b/g) ?? []).toEqual([]);
  });
  it('low-reach.css (D036) keeps hex colours, font stacks, px font sizes and the target size in its :root token block', () => {
    const raw = fs.readFileSync(path.resolve('apps/web/components/low-reach/low-reach.css'), 'utf8');
    const css = stripRoot(raw);
    expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
    expect(css.match(/font-family\s*:(?!\s*var\()[^;}]+/g) ?? []).toEqual([]);
    expect(css.match(/font-size\s*:\s*[\d.]+px/g) ?? []).toEqual([]);
    // Targets are 72px with 12px gaps at 1080p, scaled by the 4K factor and the text-size setting; sizes are not repeated as literals below the :root block.
    for (const token of ['--lr-target-base:72px', '--lr-gap-base:12px', '--lr-t:calc(var(--lr-target-base) * var(--qa-scale,1))']) expect(raw).toContain(token);
    expect(css.match(/(?:min-height|min-width|height|width)\s*:\s*\d+px/g) ?? []).toEqual([]);
    // The brand tokens are the active and primary states.
    expect(css).toContain('background:var(--brand)');
  });
  it('the low reach components carry no hex colour or inline px font size', () => {
    const folder = path.resolve('apps/web/components/low-reach');
    for (const file of fs.readdirSync(folder).filter(name => name.endsWith('.tsx') || name.endsWith('.ts'))) {
      const source = fs.readFileSync(path.join(folder, file), 'utf8');
      expect(source.match(/#[0-9a-fA-F]{6}\b/g) ?? [], file).toEqual([]);
      expect(source.match(/fontSize\s*:\s*\d/g) ?? [], file).toEqual([]);
    }
  });
  it('the token block defines the sizes the panel uses', () => {
    const modes = read('a11y-modes.css');
    for (const token of ['--qa-button:64px', '--qa-target:56px', '--qa-fs-body', '--qa-scale']) expect(modes).toContain(token);
  });
});
