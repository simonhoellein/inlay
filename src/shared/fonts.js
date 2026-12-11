// Open-licensed fonts bundled through @fontsource so they work offline.
export const BUNDLED_FONTS = [
  { family: 'Inter', pkg: 'inter', weights: [400, 700, 900] },
  { family: 'Oswald', pkg: 'oswald', weights: [400, 700] },
  { family: 'Bebas Neue', pkg: 'bebas-neue', weights: [400] },
  { family: 'Anton', pkg: 'anton', weights: [400] },
  { family: 'Archivo Black', pkg: 'archivo-black', weights: [400] },
  { family: 'Playfair Display', pkg: 'playfair-display', weights: [400, 700, 900] },
  { family: 'Libre Baskerville', pkg: 'libre-baskerville', weights: [400, 700] },
  { family: 'Space Mono', pkg: 'space-mono', weights: [400, 700] },
  { family: 'Courier Prime', pkg: 'courier-prime', weights: [400, 700] },
  { family: 'Special Elite', pkg: 'special-elite', weights: [400] },
  { family: 'Permanent Marker', pkg: 'permanent-marker', weights: [400] },
  { family: 'Caveat', pkg: 'caveat', weights: [400, 700] },
];

export function cssFontStack(family) {
  const safe = String(family || 'Inter').replace(/["\\]/g, '');
  return `"${safe}", "Inter", system-ui, sans-serif`;
}
