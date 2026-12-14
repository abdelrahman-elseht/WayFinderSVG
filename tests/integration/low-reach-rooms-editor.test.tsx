// @vitest-environment jsdom
// Ownership: the CMS "Low reach rooms" editor (apps/web/components/admin/LowReachRoomsEditor.tsx, D037): counts, live summary, 3-state room control, search, floor tabs.
import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import LowReachRoomsEditor from '../../apps/web/components/admin/LowReachRoomsEditor';
import { defaultSteppingCuration, type SteppingCuration } from '../../apps/web/lib/low-reach-curation';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';

afterEach(cleanup);
let latest: SteppingCuration = defaultSteppingCuration();
function Harness() { const [value, setValue] = useState(defaultSteppingCuration()); latest = value; return <LowReachRoomsEditor value={value} rooms={CURATION_ROOMS} onChange={setValue} />; }

describe('LowReachRoomsEditor', () => {
  it('shows the default switches with room counts and the live stepped count per floor', () => {
    render(<Harness />);
    expect((screen.getByTestId('lrr-cat-office') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByTestId('lrr-cat-circulation') as HTMLInputElement).checked).toBe(false);
    expect(screen.getByTestId('lrr-count-office').textContent).toBe('6'); expect(screen.getByTestId('lrr-count-circulation').textContent).toBe('13');
    expect(screen.getByTestId('lrr-summary').textContent).toContain('15 rooms will be stepped on this floor');
    fireEvent.click(screen.getByTestId('lrr-floor-01')); expect(screen.getByTestId('lrr-summary').textContent).toContain('23 rooms');
    fireEvent.click(screen.getByTestId('lrr-floor-02')); expect(screen.getByTestId('lrr-summary').textContent).toContain('4 rooms');
  });
  it('category switches and per-room include/exclude change the count and the draft value', () => {
    render(<Harness />);
    fireEvent.click(screen.getByTestId('lrr-cat-office'));
    expect(screen.getByTestId('lrr-summary').textContent).toContain('9 rooms');
    fireEvent.click(screen.getByTestId('lrr-B03-GF-G-15-include'));
    fireEvent.click(screen.getByTestId('lrr-B03-GF-G-06-include'));
    expect(screen.getByTestId('lrr-summary').textContent).toContain('11 rooms');
    fireEvent.click(screen.getByTestId('lrr-B03-GF-G-43-exclude'));
    expect(screen.getByTestId('lrr-summary').textContent).toContain('10 rooms');
    expect(latest.GF.overrides).toEqual({ 'B03-GF-G-15': 'include', 'B03-GF-G-06': 'include', 'B03-GF-G-43': 'exclude' });
    fireEvent.click(screen.getByTestId('lrr-B03-GF-G-43-follow'));
    expect(latest.GF.overrides['B03-GF-G-43']).toBeUndefined();
    expect(screen.getByTestId('lrr-room-B03-GF-G-06').getAttribute('data-stepped')).toBe('true');
  });
  it('searches the room list by code, English or Arabic name and shows each room as a radio group', () => {
    render(<Harness />);
    fireEvent.change(screen.getByTestId('lrr-search'), { target: { value: 'G-15' } });
    expect(screen.getByTestId('lrr-rooms').querySelectorAll('li').length).toBe(1);
    expect(screen.getByRole('radiogroup', { name: /G-15/ })).toBeTruthy();
    fireEvent.change(screen.getByTestId('lrr-search'), { target: { value: 'zzzz' } });
    expect(screen.getByTestId('lrr-rooms').textContent).toContain('No room matches');
  });
});
