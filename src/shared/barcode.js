// EAN-13 / UPC-A barcode encoding and SVG output.

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

export function ean13CheckDigit(first12) {
  let sum = 0;
  for (let i = 0; i < 12; i += 1) sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
  return (10 - (sum % 10)) % 10;
}

// Returns a valid 13-digit EAN (UPC-A gets a leading 0), or null.
export function normalizeBarcode(value) {
  const digits = String(value || '').replace(/\D/g, '');
  let code = digits;
  if (digits.length === 12) code = `0${digits}`;
  if (code.length !== 13) return null;
  return ean13CheckDigit(code) === Number(code[12]) ? code : null;
}

// 95 modules: start guard, 6 left digits, centre guard, 6 right digits, end guard.
export function ean13Modules(code) {
  const parity = PARITY[Number(code[0])];
  let bits = '101';
  for (let i = 1; i <= 6; i += 1) bits += (parity[i - 1] === 'L' ? L : G)[Number(code[i])];
  bits += '01010';
  for (let i = 7; i <= 12; i += 1) bits += R[Number(code[i])];
  bits += '101';
  return bits;
}

const GUARD_MODULES = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);

// SVG in module units (viewBox 113 x 72), scaled by the caller with CSS.
export function barcodeSvg(code, { color = '#000000', background = '#ffffff' } = {}) {
  const bits = ean13Modules(code);
  const quietLeft = 11;
  const rects = [];
  for (let i = 0; i < bits.length; i += 1) {
    if (bits[i] !== '1') continue;
    const h = GUARD_MODULES.has(i) ? 64 : 58;
    rects.push(`<rect x="${quietLeft + i}" y="2" width="1.02" height="${h}"/>`);
  }
  const digit = (d, x) => `<text x="${x}" y="70" text-anchor="middle">${d}</text>`;
  const texts = [digit(code[0], 5)];
  for (let i = 1; i <= 6; i += 1) texts.push(digit(code[i], quietLeft + 3 + (i - 1) * 7 + 3.5));
  for (let i = 7; i <= 12; i += 1) texts.push(digit(code[i], quietLeft + 50 + (i - 7) * 7 + 3.5));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 113 72" preserveAspectRatio="xMidYMid meet">`
    + `<rect width="113" height="72" fill="${background}"/>`
    + `<g fill="${color}">${rects.join('')}</g>`
    + `<g fill="${color}" font-family="'Space Mono', 'Courier New', monospace" font-size="9">${texts.join('')}</g>`
    + '</svg>';
}
