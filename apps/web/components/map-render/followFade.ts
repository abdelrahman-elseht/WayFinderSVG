// Owns: the registry that lets roof text and door leaves fade together with their block in Follow view.
// Targets (RoofNames.tsx, DoorLeaves.tsx) register a setter while mounted; FollowCamera.tsx writes the opacity per block id.
// A target that mounts later (new floor, rebuilt roof text) is brought up to date at once. Nothing runs when Follow view is off.
// Does not own: the block materials (FollowCamera.tsx) or the per-vertex / per-instance attributes (targets).
export type FadeSetter = (blockId: string, opacity: number) => void;
const targets = new Set<FadeSetter>();
const current = new Map<string, number>();

export function registerFadeTarget(setter: FadeSetter): () => void {
  targets.add(setter);
  for (const [id, opacity] of current) setter(id, opacity);
  return () => { targets.delete(setter); };
}
export function setBlockFade(blockId: string, opacity: number) {
  if (opacity >= .999) { if (!current.delete(blockId)) return; opacity = 1; } else current.set(blockId, opacity);
  for (const setter of targets) setter(blockId, opacity);
}
export const clearBlockFades = () => { for (const id of [...current.keys()]) setBlockFade(id, 1); };
export const fadeTargetCount = () => targets.size;

// While the chase camera is mounted the block batch keeps its translucent ghost mesh shown, so that shader program is already
// compiled when the first block fades. FollowCamera sets this on mount and clears it on unmount.
let transparentBlocks = false;
const transparentListeners = new Set<(value: boolean) => void>();
export const setTransparentBlocks = (value: boolean) => { transparentBlocks = value; for (const listener of transparentListeners) listener(value); };
/** A listener added late is told the current value at once. */
export function onTransparentBlocksChange(listener: (value: boolean) => void): () => void {
  transparentListeners.add(listener); listener(transparentBlocks);
  return () => { transparentListeners.delete(listener); };
}
export const blocksAreTransparent = () => transparentBlocks;
