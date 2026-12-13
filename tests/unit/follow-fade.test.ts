import { describe, expect, it, vi } from 'vitest';
import { blocksAreTransparent, clearBlockFades, registerFadeTarget, setBlockFade, setTransparentBlocks } from '../../apps/web/components/map-render/followFade';

describe('follow fade registry', () => {
  it('forwards a block fade to every target and resets with clear', () => {
    const a = vi.fn(); const b = vi.fn();
    const offA = registerFadeTarget(a); const offB = registerFadeTarget(b);
    setBlockFade('r1', .3);
    expect(a).toHaveBeenLastCalledWith('r1', .3); expect(b).toHaveBeenLastCalledWith('r1', .3);
    clearBlockFades();
    expect(a).toHaveBeenLastCalledWith('r1', 1);
    offA(); setBlockFade('r1', .5);
    expect(a).toHaveBeenCalledTimes(2); expect(b).toHaveBeenLastCalledWith('r1', .5);
    offB(); clearBlockFades();
  });
  it('brings a target that mounts later up to date and ignores no-op resets', () => {
    setBlockFade('r2', .4);
    const late = vi.fn(); const off = registerFadeTarget(late);
    expect(late).toHaveBeenCalledWith('r2', .4);
    setBlockFade('r9', 1); expect(late).toHaveBeenCalledTimes(1);
    off(); clearBlockFades();
  });
  it('tracks whether new blocks are created transparent', () => {
    expect(blocksAreTransparent()).toBe(false); setTransparentBlocks(true); expect(blocksAreTransparent()).toBe(true); setTransparentBlocks(false);
  });
});
