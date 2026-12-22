// Owns: turning an address into a QR code, on this machine (T306). No outside service sees the address. The only file that touches the `qrcode-generator` package.
// Levels: a screen uses M (nothing scratches it, and fewer squares scan from farther); print uses Q, which survives about a quarter of the sticker being damaged.
// Tests: tests/unit/phone-qr.test.ts
import qrcode from 'qrcode-generator';

export type QrLevel = 'M' | 'Q';
/** White squares every scanner needs around the code. */
export const QR_QUIET = 4;
export type QrShape = { /** Width of the whole square, quiet zone included, in modules. */ size: number; path: string };

export function qrShape(text: string, level: QrLevel): QrShape {
  if (!/^[\x21-\x7e]+$/.test(text)) throw new Error('A QR address must be plain ASCII without spaces');
  const code = qrcode(0, level); code.addData(text); code.make();
  const count = code.getModuleCount(); let path = '';
  for (let row = 0; row < count; row += 1) for (let col = 0; col < count; col += 1) {
    if (!code.isDark(row, col)) continue;
    // Neighbours in a row are one shape: fewer nodes, and no hairlines between squares in print.
    let end = col; while (end + 1 < count && code.isDark(row, end + 1)) end += 1;
    path += `M${col + QR_QUIET} ${row + QR_QUIET}h${end - col + 1}v1h${col - end - 1}z`; col = end;
  }
  return { size: count + QR_QUIET * 2, path };
}
/** A file for a print shop: vector, black on white, with the address written under the code so a person can type it. */
export function qrSvgFile(text: string, title: string): string {
  const { size, path } = qrShape(text, 'Q'); const escape = (value: string) => value.replace(/[&<>"]/g, sign => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[sign]!);
  const font = Math.min(1.8, size / text.length * 1.5);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size + 2}" width="${size * 2}mm" height="${(size + 2) * 2}mm"><title>${escape(title)}</title><rect width="${size}" height="${size + 2}" fill="#fff"/><path d="${path}" fill="#000" shape-rendering="crispEdges"/><text x="${size / 2}" y="${size}" text-anchor="middle" font-family="sans-serif" font-size="${font.toFixed(2)}" fill="#000">${escape(text)}</text></svg>\n`;
}
