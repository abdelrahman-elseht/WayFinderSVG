'use client';
// Owns: drawing a QR code as SVG. Always black on white with its quiet zone, in every colour mode: an inverted or tinted code does not scan. The encoder is lib/qr.ts.
import { useMemo } from 'react';
import { qrShape, type QrLevel } from '../../lib/qr';

export function QrCode({ text, label, level = 'M' }: { text: string; label: string; level?: QrLevel }) {
  const { size, path } = useMemo(() => qrShape(text, level), [text, level]);
  return <svg className="qr-code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} data-qr={text} data-testid="qr-code"><rect width={size} height={size} fill="#fff" /><path d={path} fill="#000" shapeRendering="crispEdges" /></svg>;
}
