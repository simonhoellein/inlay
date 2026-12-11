// Colour utilities: palette extraction from artwork pixels and scheme generation.

export function hexToRgb(hex) {
  let h = String(hex || '').trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return [0, 0, 0];
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

export function rgbToHex([r, g, b]) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

const toRgb = (c) => (Array.isArray(c) ? c : hexToRgb(c));

export function rgbToHsl(color) {
  const [r, g, b] = toRgb(color).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToRgb([h, s, l]) {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const hh = h / 360;
  return [hue(hh + 1 / 3) * 255, hue(hh) * 255, hue(hh - 1 / 3) * 255];
}

export function withLightness(color, l) {
  const [h, s] = rgbToHsl(color);
  return rgbToHex(hslToRgb([h, s, Math.max(0, Math.min(1, l))]));
}

export function mix(a, b, t) {
  const ca = toRgb(a);
  const cb = toRgb(b);
  return rgbToHex(ca.map((v, i) => v + (cb[i] - v) * t));
}

// WCAG 2 relative luminance.
export function luminance(color) {
  const [r, g, b] = toRgb(color).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export function bestTextColor(bg, candidates = ['#ffffff', '#000000']) {
  return candidates.reduce((best, c) => (contrastRatio(c, bg) > contrastRatio(best, bg) ? c : best));
}

// Moves fg towards black or white until it reaches the requested contrast against bg.
export function ensureContrast(fg, bg, ratio = 4.5) {
  if (contrastRatio(fg, bg) >= ratio) return rgbToHex(toRgb(fg));
  const target = luminance(bg) > 0.18 ? '#000000' : '#ffffff';
  for (let t = 0.1; t <= 1.0001; t += 0.1) {
    const c = mix(fg, target, t);
    if (contrastRatio(c, bg) >= ratio) return c;
  }
  return target;
}

function colorDistance(a, b) {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db);
}

// Median-cut quantisation over a 5-bit-per-channel histogram. Each swatch is the
// average of the real pixel values in its box, so flat artwork colours come out exact.
// `pixels` is RGBA data as returned by CanvasRenderingContext2D.getImageData.
export function extractPalette(pixels, count = 8) {
  const hist = new Map();
  let total = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 125) continue;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    let bin = hist.get(key);
    if (!bin) {
      bin = { n: 0, sum: [0, 0, 0] };
      hist.set(key, bin);
    }
    bin.n += 1;
    bin.sum[0] += r;
    bin.sum[1] += g;
    bin.sum[2] += b;
    total += 1;
  }
  if (!total) return [];

  const entries = [...hist].map(([key, bin]) => ({
    c: [(key >> 10) & 31, (key >> 5) & 31, key & 31],
    n: bin.n,
    sum: bin.sum,
  }));

  const makeBox = (items) => {
    const min = [31, 31, 31];
    const max = [0, 0, 0];
    let n = 0;
    for (const it of items) {
      n += it.n;
      for (let k = 0; k < 3; k += 1) {
        if (it.c[k] < min[k]) min[k] = it.c[k];
        if (it.c[k] > max[k]) max[k] = it.c[k];
      }
    }
    const ranges = max.map((v, k) => v - min[k]);
    const axis = ranges.indexOf(Math.max(...ranges));
    return { items, n, axis, range: ranges[axis] };
  };

  const boxes = [makeBox(entries)];
  const target = Math.max(count * 2, 12);
  while (boxes.length < target) {
    let idx = -1;
    let score = 0;
    boxes.forEach((b, i) => {
      const s = b.range > 0 && b.items.length > 1 ? b.n * (b.range + 1) : 0;
      if (s > score) {
        score = s;
        idx = i;
      }
    });
    if (idx < 0) break;
    const box = boxes[idx];
    const sorted = [...box.items].sort((a, b) => a.c[box.axis] - b.c[box.axis]);
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < sorted.length - 1; i += 1) {
      acc += sorted[i].n;
      cut = i + 1;
      if (acc >= box.n / 2) break;
    }
    boxes.splice(idx, 1, makeBox(sorted.slice(0, cut)), makeBox(sorted.slice(cut)));
  }

  let swatches = boxes.map((b) => {
    const sum = [0, 0, 0];
    for (const it of b.items) for (let k = 0; k < 3; k += 1) sum[k] += it.sum[k];
    return { rgb: sum.map((v) => v / b.n), population: b.n };
  });

  // Merge swatches that look the same so the palette shows distinct colours.
  swatches.sort((a, b) => b.population - a.population);
  const merged = [];
  for (const s of swatches) {
    const twin = merged.find((m) => colorDistance(m.rgb, s.rgb) < 40);
    if (twin) {
      const n = twin.population + s.population;
      twin.rgb = twin.rgb.map((v, k) => (v * twin.population + s.rgb[k] * s.population) / n);
      twin.population = n;
    } else {
      merged.push({ ...s });
    }
  }
  merged.sort((a, b) => b.population - a.population);
  return merged.slice(0, count).map((s) => ({
    hex: rgbToHex(s.rgb),
    population: s.population,
    share: s.population / total,
  }));
}

// Picks named roles (dominant, vibrant, muted, dark, light) out of a palette.
export function paletteRoles(palette) {
  if (!palette.length) return null;
  const info = palette.map((p) => {
    const [h, s, l] = rgbToHsl(p.hex);
    return { ...p, h, s, l, lum: luminance(p.hex) };
  });
  const dominant = info[0];
  const vibrant = [...info].sort((a, b) => {
    const score = (x) => x.s * (1 - Math.abs(x.l - 0.5) * 1.6) * (0.35 + Math.sqrt(x.share));
    return score(b) - score(a);
  })[0];
  const dark = info.reduce((a, b) => (b.lum < a.lum ? b : a));
  const light = info.reduce((a, b) => (b.lum > a.lum ? b : a));
  const mutedCandidates = info.filter((x) => x.s < 0.45 && x.l > 0.2 && x.l < 0.8);
  const muted = mutedCandidates[0] || dominant;
  return {
    dominant: dominant.hex,
    vibrant: vibrant.hex,
    dark: dark.hex,
    light: light.hex,
    muted: muted.hex,
  };
}

function textFor(bg, preferred) {
  const pick = preferred.find((c) => c && contrastRatio(c, bg) >= 7);
  return pick ? rgbToHex(toRgb(pick)) : bestTextColor(bg);
}

function accentFor(bg, candidates, text) {
  const pick = candidates.find((c) => c && c !== bg && contrastRatio(c, bg) >= 3);
  return pick ? rgbToHex(toRgb(pick)) : text;
}

function scheme(id, name, bg, preferredText, accentCandidates, invertSpine = false) {
  const text = textFor(bg, preferredText);
  const accent = accentFor(bg, accentCandidates, text);
  const [, , l] = rgbToHsl(bg);
  return {
    id,
    name,
    colors: {
      bg,
      bg2: withLightness(bg, l > 0.5 ? l - 0.18 : Math.max(0.03, l - 0.12)),
      text,
      accent,
      spineMatch: !invertSpine,
      spineBg: invertSpine ? text : bg,
      spineText: invertSpine ? bg : text,
    },
  };
}

// Ready-to-apply colour schemes derived from the artwork palette.
export function buildSchemes(palette) {
  const r = paletteRoles(palette);
  if (!r) return [];
  const darkBg = luminance(r.dark) > 0.04 ? withLightness(r.dark, 0.1) : r.dark;
  const lightBg = luminance(r.light) < 0.75 ? withLightness(r.light, 0.93) : r.light;
  const list = [
    scheme('artwork', 'Artwork', r.dominant, [r.light, r.dark], [r.vibrant, r.light, r.dark]),
    scheme('spine', 'Contrast spine', r.dominant, [r.light, r.dark], [r.vibrant, r.light, r.dark], true),
    scheme('dark', 'Dark', darkBg, [r.light], [r.vibrant, r.dominant, r.muted]),
    scheme('light', 'Light', lightBg, [r.dark], [r.vibrant, r.dominant, r.muted]),
    scheme('vibrant', 'Vibrant', r.vibrant, [r.light, r.dark], [r.dark, r.light]),
    scheme('muted', 'Muted', r.muted, [r.light, r.dark], [r.vibrant, r.light]),
  ];
  const seen = new Set();
  return list.filter((s) => {
    const key = `${s.colors.bg}|${s.colors.text}|${s.colors.spineMatch}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
