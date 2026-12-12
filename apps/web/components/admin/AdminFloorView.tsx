'use client';

import { useState } from 'react';
import NavigationEditor from './NavigationEditor';
import './admin-floor-view.css';

export default function AdminFloorView() {
  const [floor, setFloor] = useState<'GF' | '01' | '02'>('GF');

  return <>
    <div className="admin-floor-switch">
      <label htmlFor="admin-floor-select">Floor</label>
      <select
        id="admin-floor-select"
        aria-label="Floor"
        value={floor}
        onChange={event => setFloor(event.target.value as 'GF' | '01' | '02')}
      >
        <option value="GF">Ground Floor (GF)</option>
        <option value="01">First Floor (01)</option>
        <option value="02">Second Floor (02)</option>
      </select>
    </div>
    <NavigationEditor key={floor} floorId={floor} />
  </>;
}
