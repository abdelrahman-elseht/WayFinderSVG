// Owns: which colour a block's roof and side walls take for a selection/hover state, colour theme and forced-colors mode.
// Does not own: the palettes (../palette.ts, ../a11y/colour-modes.ts) or the GPU attributes that carry the result (BlockBatch.tsx).
import type { MapTheme } from '../a11y/colour-modes';
import type { MapBlock } from '../mapBlocks';
import { categoryColors, highContrastMapPalette } from '../palette';

export interface BlockColours { roof: string; side: string }

/** Roof follows selection, then hover; side walls follow selection only (hover leaves them unchanged), as the per-block materials did. */
export function blockColours(block: Pick<MapBlock, 'category' | 'color'>, selected: boolean, hovered: boolean, forcedColors: boolean, theme: MapTheme): BlockColours {
  if (forcedColors) return { roof: selected ? highContrastMapPalette.selection : hovered ? highContrastMapPalette.hover : highContrastMapPalette.room, side: highContrastMapPalette.roomSide };
  const base = theme.color(block.color ?? categoryColors[block.category]);
  return { roof: selected ? theme.palette.selection : hovered ? theme.palette.hover : base, side: selected ? theme.palette.selectionSide : base };
}
