'use client';

import { useState } from 'react';
import NavigationEditor from './NavigationEditor';
import type { FloorId } from './paths/usePathsModel';

/** Holds the floor. The editor asks before a floor with unsaved work is left. */
export default function AdminFloorView() {
  const [floor, setFloor] = useState<FloorId>('GF');
  return <NavigationEditor key={floor} floorId={floor} onFloor={setFloor} />;
}
