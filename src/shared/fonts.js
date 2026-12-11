// Open-licensed fonts bundled through @fontsource so they work offline.
// The order here is the order of the font picker and of scrolling through it.
export const FONT_CATEGORIES = [
  ['sans', 'Sans serif'],
  ['serif', 'Serif'],
  ['display', 'Display'],
  ['script', 'Handwriting'],
  ['mono', 'Monospace and retro'],
];

const font = (family, pkg, category, weights = [400]) => ({ family, pkg, category, weights });

export const BUNDLED_FONTS = [
  font('Inter', 'inter', 'sans', [400, 700, 900]),
  font('Montserrat', 'montserrat', 'sans', [400, 700, 900]),
  font('Poppins', 'poppins', 'sans', [400, 700, 900]),
  font('Raleway', 'raleway', 'sans', [400, 700, 900]),
  font('Work Sans', 'work-sans', 'sans', [400, 700, 900]),
  font('Josefin Sans', 'josefin-sans', 'sans', [400, 700]),
  font('Space Grotesk', 'space-grotesk', 'sans', [400, 700]),
  font('Syne', 'syne', 'sans', [400, 700]),
  font('Oswald', 'oswald', 'sans', [400, 700]),
  font('Barlow Condensed', 'barlow-condensed', 'sans', [400, 700, 900]),
  font('Archivo Narrow', 'archivo-narrow', 'sans', [400, 700]),
  font('Fjalla One', 'fjalla-one', 'sans'),
  font('Bebas Neue', 'bebas-neue', 'sans'),
  font('Anton', 'anton', 'sans'),
  font('Archivo Black', 'archivo-black', 'sans'),
  font('Playfair Display', 'playfair-display', 'serif', [400, 700, 900]),
  font('Libre Baskerville', 'libre-baskerville', 'serif', [400, 700]),
  font('Cormorant Garamond', 'cormorant-garamond', 'serif', [400, 700]),
  font('DM Serif Display', 'dm-serif-display', 'serif'),
  font('Cinzel', 'cinzel', 'serif', [400, 700, 900]),
  font('Zilla Slab', 'zilla-slab', 'serif', [400, 700]),
  font('Abril Fatface', 'abril-fatface', 'serif'),
  font('Alfa Slab One', 'alfa-slab-one', 'serif'),
  font('Righteous', 'righteous', 'display'),
  font('Staatliches', 'staatliches', 'display'),
  font('Bungee', 'bungee', 'display'),
  font('Monoton', 'monoton', 'display'),
  font('Rubik Mono One', 'rubik-mono-one', 'display'),
  font('Black Ops One', 'black-ops-one', 'display'),
  font('Shrikhand', 'shrikhand', 'display'),
  font('Orbitron', 'orbitron', 'display', [400, 700, 900]),
  font('Audiowide', 'audiowide', 'display'),
  font('Rye', 'rye', 'display'),
  font('UnifrakturMaguntia', 'unifrakturmaguntia', 'display'),
  font('Permanent Marker', 'permanent-marker', 'script'),
  font('Rock Salt', 'rock-salt', 'script'),
  font('Caveat', 'caveat', 'script', [400, 700]),
  font('Indie Flower', 'indie-flower', 'script'),
  font('Dancing Script', 'dancing-script', 'script', [400, 700]),
  font('Pacifico', 'pacifico', 'script'),
  font('Lobster', 'lobster', 'script'),
  font('Special Elite', 'special-elite', 'mono'),
  font('Courier Prime', 'courier-prime', 'mono', [400, 700]),
  font('Space Mono', 'space-mono', 'mono', [400, 700]),
  font('IBM Plex Mono', 'ibm-plex-mono', 'mono', [400, 700]),
  font('Major Mono Display', 'major-mono-display', 'mono'),
  font('VT323', 'vt323', 'mono'),
  font('Press Start 2P', 'press-start-2p', 'mono'),
];

export function cssFontStack(family) {
  const safe = String(family || 'Inter').replace(/["\\]/g, '');
  return `"${safe}", "Inter", system-ui, sans-serif`;
}
