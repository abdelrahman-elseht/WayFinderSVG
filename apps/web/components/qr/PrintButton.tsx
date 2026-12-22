'use client';
export function PrintButton() { return <button type="button" className="print-button" onClick={() => window.print()} data-testid="print-button">Print / طباعة</button>; }
