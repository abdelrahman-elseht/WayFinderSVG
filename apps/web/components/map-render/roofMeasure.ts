// Owns: the one canvas text measurer of the page, shared by the live roof names (RoofNames.tsx) and the idle warm-up (floorWarmup.ts)
// so both read and fill the same metric cache. Does not own: measuring itself (roofNamesModel.ts createCanvasMeasure).
import { createCanvasMeasure } from './roofNamesModel';

let shared: ReturnType<typeof createCanvasMeasure> | null = null;
export const sharedCanvasMeasure = () => (shared ??= createCanvasMeasure());
