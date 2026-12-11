// Builds the DOM for a cover sheet. Used by the live preview and the PDF print page,
// so both produce the same layout. All geometry is in mm, type sizes in pt.

import { getLayout, labelGeometry } from '../../shared/templates.js';
import { trackLabels, sideTotals, formatDuration } from '../../shared/tracks.js';
import { normalizeBarcode, barcodeSvg } from '../../shared/barcode.js';
import { cssFontStack } from '../../shared/fonts.js';
import { spineLabel } from '../../shared/model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const PX_PER_MM = 96 / 25.4;
const MM_PER_PT = 25.4 / 72;

const mm = (v) => `${Math.round(v * 1000) / 1000}mm`;
const r3 = (v) => Math.round(v * 1000) / 1000;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
  return node;
}

function place(node, { left, top, width, height }) {
  node.style.left = mm(left);
  node.style.top = mm(top);
  node.style.width = mm(width);
  node.style.height = mm(height);
  return node;
}

function fit(node, max, min = 4, order = 0) {
  node.dataset.fit = '1';
  node.dataset.max = String(max);
  node.dataset.min = String(min);
  node.dataset.order = String(order);
  node.style.fontSize = `${max}pt`;
  return node;
}

function applyVars(sheet, project) {
  const { colors, fonts, sizes } = project;
  const vars = {
    '--bg': colors.bg,
    '--bg2': colors.bg2,
    '--text': colors.text,
    '--accent': colors.accent,
    '--spine-bg': colors.spineMatch ? 'transparent' : colors.spineBg,
    '--spine-text': colors.spineMatch ? colors.text : colors.spineText,
    '--title-font': cssFontStack(fonts.title.family),
    '--title-weight': String(fonts.title.weight),
    '--title-transform': fonts.title.uppercase ? 'uppercase' : 'none',
    '--title-spacing': `${fonts.title.spacing}em`,
    '--body-font': cssFontStack(fonts.body.family),
    '--body-weight': String(fonts.body.weight),
    '--title-size': `${sizes.title}pt`,
  };
  for (const [k, v] of Object.entries(vars)) sheet.style.setProperty(k, v);
}

function titleBlock(project, className = '') {
  const block = el('div', `title-block ${className}`);
  if (project.meta.artist) block.append(el('div', 'artist', project.meta.artist));
  if (project.meta.album) block.append(el('div', 'album', project.meta.album));
  return block;
}

// Image drawn in currentColor through a mask, or as is.
function maskedImage(src, tint, className = '') {
  const wrap = el('span', `img-wrap ${className}`);
  const img = el('img');
  img.src = src;
  img.alt = '';
  wrap.append(img);
  if (tint) {
    wrap.classList.add('tinted');
    const mask = el('span', 'img-mask');
    mask.style.webkitMaskImage = `url("${src}")`;
    mask.style.maskImage = `url("${src}")`;
    wrap.append(mask);
  }
  return wrap;
}

function logoNode(project, className = '') {
  const src = project.images.logo;
  if (!src) return null;
  return maskedImage(src, project.images.logoTint, `logo-wrap ${className}`);
}

function tracklist(project, tracks, { perSide = false, columns = 1 } = {}) {
  const { numbering, durations, align } = project.tracklist;
  const style = numbering === 'side' && !perSide ? 'num' : numbering;
  const labels = trackLabels(tracks, { style, perSide });
  const list = el('ol', `tracklist align-${align} dur-${durations}${columns > 1 ? ' cols-2' : ''}`);
  tracks.forEach((t, i) => {
    if (t.heading) {
      list.append(el('li', 'heading', t.title));
      return;
    }
    const li = el('li', 'track');
    if (labels[i]) li.append(el('span', 'num', labels[i]));
    const title = el('span', 'title', t.title);
    if (durations === 'inline' && t.duration) title.textContent = `${t.title} (${t.duration})`;
    li.append(title);
    if (durations === 'right' && t.duration) li.append(el('span', 'dur', t.duration));
    list.append(li);
  });
  return list;
}

// "1. Title (3:29) • 2. Title (4:01)" for flowing and circular tracklists.
function inlineTracks(project, separator = ' • ') {
  const { numbering, durations } = project.tracklist;
  const labels = trackLabels(project.tracks, { style: numbering === 'none' ? 'none' : numbering === 'pad' ? 'pad' : 'num' });
  const parts = [];
  project.tracks.forEach((t, i) => {
    if (t.heading) return;
    const dur = durations !== 'hidden' && t.duration ? ` (${t.duration})` : '';
    parts.push(`${labels[i] ? `${labels[i]} ` : ''}${t.title}${dur}`);
  });
  return parts.join(separator);
}

function sideTracks(project) {
  return {
    A: project.tracks.filter((t) => t.side !== 'B'),
    B: project.tracks.filter((t) => t.side === 'B'),
  };
}

function sideHead(project, side, tracks) {
  const head = el('div', 'side-head');
  head.append(el('span', '', `Side ${side}`));
  if (project.tracklist.sideTimes) {
    const total = sideTotals(tracks)[side === 'A' ? 'A' : 'B'];
    if (total.complete) head.append(el('span', 'side-time', formatDuration(total.seconds)));
  }
  return head;
}

function infoNode(project, maxShare = 0.38) {
  const text = project.meta.production.trim();
  if (!text) return null;
  const info = fit(el('div', 'info', text), project.sizes.info, 3.5, 0);
  info.style.maxHeight = `${maxShare * 100}%`;
  return info;
}

function artBox(project, rect, settings = {}) {
  const box = place(el('div', 'art-box'), rect);
  const img = el('img', 'art');
  img.src = project.images.art;
  img.alt = '';
  img.style.objectFit = settings.fit === 'contain' ? 'contain' : 'cover';
  const parts = [`translate(${settings.x || 0}%, ${settings.y || 0}%)`];
  if (settings.rotate) parts.push(`rotate(${settings.rotate}deg)`);
  parts.push(`scale(${settings.zoom || 1})`);
  img.style.transform = parts.join(' ');
  const opacity = settings.opacity ?? 1;
  if (opacity < 1) box.style.opacity = String(opacity);
  box.append(img);
  return box;
}

function frontTitle(project, rect, maxPt) {
  const block = place(titleBlock(project, 'front-title'), rect);
  return fit(block, maxPt, 6, 2);
}

function spineLine(project, { maxPt, withCatno = true, withLogo = false }) {
  const line = el('div', 'spine-line');
  if (withLogo) {
    const logo = logoNode(project, 'spine-logo');
    if (logo) line.append(logo);
  }
  if (project.meta.spineText) {
    line.append(el('span', 'sp-artist', project.meta.spineText));
  } else {
    const { artist, album } = project.meta;
    if (artist) line.append(el('span', 'sp-artist', artist));
    if (artist && album) line.append(el('span', 'sp-sep', '•'));
    if (album) line.append(el('span', 'sp-album', album));
    if (!artist && !album) line.append(el('span', 'sp-album', spineLabel(project)));
  }
  if (withCatno && project.meta.catno) line.append(el('span', 'sp-catno', project.meta.catno));
  return fit(line, maxPt, 3.5, 3);
}

function rotated(panel, height, direction, child) {
  const box = el('div', `rot rot-${direction}`);
  box.style.width = mm(height);
  box.style.height = mm(panel.w);
  box.append(child);
  return box;
}

function compactTracks(project) {
  const wrap = el('div', 'compact');
  const { A, B } = sideTracks(project);
  const sides = B.length ? [['A', A], ['B', B]] : [['', A]];
  for (const [side, tracks] of sides) {
    const labels = trackLabels(tracks, { style: project.tracklist.numbering === 'none' ? 'none' : 'num', perSide: true });
    const line = el('div', 'compact-line');
    if (side) line.append(el('b', '', `Side ${side}  `));
    const parts = [];
    tracks.forEach((t, i) => {
      if (t.heading) return;
      const dur = project.tracklist.durations !== 'hidden' && t.duration ? ` (${t.duration})` : '';
      parts.push(`${labels[i] ? `${labels[i]} ` : ''}${t.title}${dur}`);
    });
    line.append(document.createTextNode(parts.join(' · ')));
    wrap.append(line);
  }
  return wrap;
}

function flapContent(project, mode) {
  if (mode === 'tracks') return fit(compactTracks(project), project.sizes.tracks, 3, 1);
  if (mode === 'info') {
    const text = project.meta.production.trim().split(/\n+/).filter(Boolean).join(' · ');
    return fit(el('div', 'compact', text), project.sizes.info, 3, 1);
  }
  if (mode === 'title') return spineLine(project, { maxPt: project.sizes.spine * 1.4, withCatno: false });
  if (mode === 'logo') {
    const wrap = el('div', 'compact logo-flap');
    const logo = logoNode(project);
    if (logo) wrap.append(logo);
    if (project.meta.catno) wrap.append(el('span', 'sp-catno', project.meta.catno));
    return wrap;
  }
  return el('div');
}

let arcCounter = 0;

// Circle starting at 12 o'clock, running clockwise, so text reads along the rim.
function arcPath(c, r) {
  return `M ${r3(c)} ${r3(c - r)} A ${r3(r)} ${r3(r)} 0 1 1 ${r3(c)} ${r3(c + r)} A ${r3(r)} ${r3(r)} 0 1 1 ${r3(c)} ${r3(c - r)}`;
}

function arcText(project, size, c, rLimit) {
  arcCounter += 1;
  const id = `arc-${arcCounter}`;
  const svg = svgEl('svg', { class: 'arc-svg', viewBox: `0 0 ${r3(size)} ${r3(size)}` });
  const path = svgEl('path', { id, d: arcPath(c, rLimit), fill: 'none' });
  const text = svgEl('text', { class: 'arc-text', fill: 'currentColor' });
  const tp = svgEl('textPath', { href: `#${id}`, startOffset: '0.8%' });
  tp.textContent = inlineTracks(project);
  text.append(tp);
  svg.append(path, text);
  Object.assign(text.dataset, {
    fitArc: '1', max: String(project.sizes.tracks * 0.8), min: '3', c: String(c), r: String(rLimit), path: id,
  });
  return svg;
}

// Panel builders. ctx: { project, kind, panel, height, content, bleedRect, addLayer }
const PANELS = {
  insert: {
    back(ctx) {
      const { project } = ctx;
      const pad = el('div', 'pad');
      if (project.layout.insert.backTitle) pad.append(titleBlock(project, 'small'));
      const count = project.tracks.filter((t) => !t.heading).length;
      const wrap = fit(el('div', 'tracks-wrap'), project.sizes.tracks, 3.5, 1);
      wrap.append(tracklist(project, project.tracks, { columns: count > 16 ? 2 : 1 }));
      pad.append(wrap);
      const info = infoNode(project);
      if (info) pad.append(info);
      const logo = project.layout.insert.showLogo && logoNode(project);
      if (logo) {
        const footer = el('div', 'footer');
        footer.append(el('span'), logo);
        pad.append(footer);
      }
      ctx.content.append(pad);
    },
    front(ctx) {
      const { project, panel, height } = ctx;
      const hasArt = Boolean(project.images.art);
      if (hasArt) ctx.addLayer(artBox(project, ctx.bleedRect, project.layout.insert.art));
      if (!hasArt) {
        ctx.content.append(frontTitle(project, { left: 0, top: 0, width: panel.w, height }, project.sizes.title * 1.6));
      } else if (project.layout.insert.frontTitle) {
        ctx.content.append(frontTitle(project, { left: 0, top: height * 0.68, width: panel.w, height: height * 0.32 }, project.sizes.title));
      }
    },
  },
  tray: {
    spineL(ctx) {
      ctx.addSpineBg();
      const { project } = ctx;
      ctx.content.append(rotated(ctx.panel, ctx.height, 'ccw',
        spineLine(project, { maxPt: project.sizes.spine, withCatno: project.layout.tray.showCatno })));
    },
    spineR(ctx) {
      ctx.addSpineBg();
      const { project } = ctx;
      ctx.content.append(rotated(ctx.panel, ctx.height, 'cw',
        spineLine(project, { maxPt: project.sizes.spine, withCatno: project.layout.tray.showCatno })));
    },
    back(ctx) {
      const { project } = ctx;
      const opts = project.layout.tray;
      if (opts.showArt && project.images.art) ctx.addLayer(artBox(project, ctx.bleedRect, opts.art));
      const pad = el('div', 'pad pad-tray');
      if (opts.header) pad.append(titleBlock(project, 'small'));
      const count = project.tracks.filter((t) => !t.heading).length;
      const columns = opts.columns === 'auto' ? (count > 14 ? 2 : 1) : Number(opts.columns);
      const wrap = fit(el('div', 'tracks-wrap'), project.sizes.tracks, 3.5, 1);
      wrap.append(tracklist(project, project.tracks, { columns }));
      pad.append(wrap);
      const info = infoNode(project, 0.3);
      if (info) pad.append(info);
      const barcode = opts.showBarcode ? normalizeBarcode(project.meta.barcode) : null;
      const logo = opts.showLogo ? logoNode(project) : null;
      if (barcode || logo) {
        const footer = el('div', 'footer');
        if (barcode) {
          const bc = el('div', 'barcode');
          bc.innerHTML = barcodeSvg(barcode);
          footer.append(bc);
        } else {
          footer.append(el('span'));
        }
        if (logo) footer.append(logo);
        pad.append(footer);
      }
      ctx.content.append(pad);
    },
  },
  jcard: {
    flap2(ctx) {
      ctx.content.append(rotated(ctx.panel, ctx.height, 'cw', flapContent(ctx.project, ctx.project.layout.jcard.flap2)));
    },
    flap(ctx) {
      ctx.content.append(rotated(ctx.panel, ctx.height, 'cw', flapContent(ctx.project, ctx.project.layout.jcard.flap)));
    },
    spine(ctx) {
      ctx.addSpineBg();
      const { project } = ctx;
      ctx.content.append(rotated(ctx.panel, ctx.height, 'cw',
        spineLine(project, { maxPt: Math.min(project.sizes.spine * 1.7, 22), withLogo: project.layout.jcard.showLogo })));
    },
    front(ctx) {
      const { project, panel, height } = ctx;
      const opts = project.layout.jcard;
      const w = panel.w;
      if (!project.images.art) {
        ctx.content.append(frontTitle(project, { left: 0, top: 0, width: w, height }, project.sizes.title * 1.3));
        return;
      }
      if (opts.front === 'fill') {
        ctx.addLayer(artBox(project, ctx.bleedRect, opts.art));
        if (opts.frontTitle) ctx.content.append(frontTitle(project, { left: 0, top: height * 0.72, width: w, height: height * 0.28 }, project.sizes.title));
      } else if (opts.front === 'square-center') {
        const top = (height - w) / 2;
        ctx.content.append(artBox(project, { left: 0, top, width: w, height: w }, opts.art));
        if (opts.frontTitle) ctx.content.append(frontTitle(project, { left: 0, top: top + w, width: w, height: height - top - w }, project.sizes.title * 0.8));
      } else {
        ctx.content.append(artBox(project, { left: 0, top: 0, width: w, height: w }, opts.art));
        if (opts.frontTitle) ctx.content.append(frontTitle(project, { left: 0, top: w, width: w, height: height - w }, project.sizes.title));
      }
    },
    inner(ctx) {
      const { project } = ctx;
      const pad = el('div', 'pad pad-inner');
      pad.append(titleBlock(project, 'small'));
      const wrap = fit(el('div', 'tracks-wrap'), project.sizes.tracks, 3.5, 1);
      const { A, B } = sideTracks(project);
      if (B.length) {
        wrap.append(sideHead(project, 'A', project.tracks), tracklist(project, A, { perSide: true }));
        wrap.append(sideHead(project, 'B', project.tracks), tracklist(project, B, { perSide: true }));
      } else {
        wrap.append(tracklist(project, A, { perSide: true }));
      }
      pad.append(wrap);
      const info = infoNode(project, 0.3);
      if (info) pad.append(info);
      ctx.content.append(pad);
    },
  },
  label: {
    // Panel coordinates: the label is a D × D square with the disc centre at (R, R).
    disc(ctx) {
      const { project } = ctx;
      const opts = project.layout.label;
      const g = labelGeometry(project);
      const R = g.r;
      const c = R;
      const inner = Math.max(g.rInner, 7);
      if (project.images.art) ctx.addLayer(artBox(project, ctx.bleedRect, opts.art));

      const circular = opts.tracks === 'circular';
      let titleBottom = c - inner - 4;
      let tracksRect = null;
      if (opts.tracks === 'right') {
        const top = c - R * 0.28;
        const bottom = c + R * 0.45;
        const left = c + inner + 3.5;
        const right = c + Math.sqrt((R - 4) ** 2 - (R * 0.45) ** 2);
        tracksRect = { left, top, width: right - left, height: bottom - top };
        titleBottom = Math.min(titleBottom, top - 3);
      } else if (opts.tracks === 'bottom') {
        const top = c + inner + 3.5;
        const bottom = c + R * 0.8;
        const half = Math.sqrt((R - 4) ** 2 - (R * 0.8) ** 2);
        tracksRect = { left: c - half, top, width: 2 * half, height: bottom - top };
      }

      if (opts.title) {
        const top = c - R * (circular ? 0.78 : 0.83);
        const dy = c - (top + 3);
        const half = Math.sqrt(Math.max(0, (R - 5) ** 2 - dy ** 2));
        const block = place(el('div', 'label-title'), { left: c - half, top, width: 2 * half, height: Math.max(8, titleBottom - top) });
        if (project.meta.artist) block.append(el('div', 'artist', project.meta.artist));
        if (project.meta.album) block.append(el('div', 'album', project.meta.album));
        const info = [project.meta.year, project.meta.label, project.meta.catno].filter(Boolean).join(' • ');
        if (opts.infoLine && info) block.append(el('div', 'label-info', info));
        ctx.content.append(fit(block, project.sizes.title * 0.75, 5, 2));
      }

      if (opts.showLogo && project.images.logo) {
        const left = c - R * 0.8;
        const right = c - inner - 4;
        const wrap = place(el('div', 'label-logo'), { left, top: c - 6, width: right - left, height: 12 });
        wrap.append(logoNode(project));
        ctx.content.append(wrap);
      }

      if (opts.tracks === 'right') {
        const wrap = fit(place(el('div', 'label-tracks'), tracksRect), project.sizes.tracks * 0.85, 3, 1);
        wrap.append(tracklist(project, project.tracks));
        ctx.content.append(wrap);
      } else if (opts.tracks === 'bottom') {
        const flow = fit(place(el('div', 'label-flow'), tracksRect), project.sizes.tracks * 0.85, 3, 1);
        flow.textContent = inlineTracks(project);
        ctx.content.append(flow);
      } else if (circular) {
        ctx.content.append(arcText(project, g.outer, c, R - 3.2));
      }
    },
  },
};

function backgroundLayer(project, blurredArt) {
  const layer = el('div', 'bg-layer');
  const mode = project.background.mode;
  if (mode === 'gradient') layer.classList.add('gradient');
  if (mode === 'art' && blurredArt) {
    const img = el('img', 'bg-art');
    img.src = blurredArt;
    img.alt = '';
    const overlay = el('div', 'bg-overlay');
    overlay.style.opacity = String(project.background.overlay);
    layer.append(img, overlay);
  }
  return layer;
}

function circlePathPx(c, r) {
  const k = PX_PER_MM;
  const [x, y, rr] = [c * k, c * k, r * k].map(r3);
  return `M ${r3(x - rr)} ${y} A ${rr} ${rr} 0 1 0 ${r3(x + rr)} ${y} A ${rr} ${rr} 0 1 0 ${r3(x - rr)} ${y} Z`;
}

// Ring-shaped clip for the printed part of a disc label (centre c, radii in mm).
function ringClip(c, outer, inner) {
  let d = circlePathPx(c, outer);
  if (inner > 0) d += ` ${circlePathPx(c, inner)}`;
  return `path(evenodd, "${d}")`;
}

function discCircles(c, radii, className) {
  const size = 2 * c;
  const svg = svgEl('svg', { class: className, viewBox: `0 0 ${r3(size)} ${r3(size)}` });
  for (const r of radii) svg.append(svgEl('circle', { cx: r3(c), cy: r3(c), r: r3(r) }));
  return svg;
}

// options: { bleed (mm), guides (fold lines / label outlines), cutLines (label cut circles),
// blurredArt (data URL) }
export function renderSheet(kind, project, { bleed = 0, guides = false, cutLines = false, blurredArt = null } = {}) {
  const layout = getLayout(kind, project);
  const { width: W, height: H, panels } = layout;
  const b = Math.max(0, Number(bleed) || 0);
  const sheet = el('div', `sheet sheet-${kind}`);
  sheet.style.width = mm(W + 2 * b);
  sheet.style.height = mm(H + 2 * b);
  applyVars(sheet, project);

  let root = sheet;
  let disc = null;
  if (layout.shape === 'disc') {
    disc = labelGeometry(project);
    const c = b + disc.r;
    // White label paper shows in the unprinted ring of a "standard" printable area.
    const paper = el('div', 'disc-paper');
    paper.style.clipPath = ringClip(c, disc.r, disc.rHole);
    root = el('div', 'disc-print');
    const innerClip = disc.rInner > disc.rHole ? disc.rInner : Math.max(0, disc.rHole - b);
    root.style.clipPath = ringClip(c, disc.r + b, innerClip);
    sheet.append(paper, root);
  }
  root.append(backgroundLayer(project, blurredArt));

  panels.forEach((panel, i) => {
    const first = i === 0;
    const last = i === panels.length - 1;
    // Panel-local coordinates: (0,0) is the panel's top-left trim corner.
    const bleedRect = {
      left: first ? -b : 0,
      top: -b,
      width: panel.w + (first ? b : 0) + (last ? b : 0),
      height: H + 2 * b,
    };
    const frame = place(el('div', `panel panel-${panel.id}`), { left: b + panel.x, top: b, width: panel.w, height: H });
    const content = el('div', 'panel-content');
    const layers = el('div', 'panel-layers');
    frame.append(layers, content);
    const ctx = {
      project,
      kind,
      panel,
      height: H,
      content,
      bleedRect,
      addLayer(node) {
        layers.append(node);
      },
      addSpineBg() {
        if (!project.colors.spineMatch) layers.append(place(el('div', 'spine-bg'), bleedRect));
      },
    };
    PANELS[kind][panel.id]?.(ctx);
    root.append(frame);
  });

  if (disc) {
    const c = b + disc.r;
    if (guides) {
      const radii = [disc.r, disc.rHole];
      if (disc.rInner > disc.rHole) radii.push(disc.rInner);
      sheet.append(discCircles(c, radii, 'guide-circles'));
    }
    if (cutLines) sheet.append(discCircles(c, [disc.r, disc.rHole].filter((r) => r > 0), 'cut-circles'));
  } else if (guides) {
    for (const x of layout.folds) {
      const line = el('div', 'guide-fold');
      line.style.left = mm(b + x);
      sheet.append(line);
    }
  }
  return sheet;
}

const overflows = (node) => node.scrollHeight > node.clientHeight + 0.5 || node.scrollWidth > node.clientWidth + 0.5;

// Largest size between min and max (pt) at which the node does not overflow.
function fitNode(node, max, min) {
  node.style.fontSize = `${max}pt`;
  if (!overflows(node)) return max;
  let lo = min;
  let hi = max;
  for (let i = 0; i < 9; i += 1) {
    const mid = (lo + hi) / 2;
    node.style.fontSize = `${mid}pt`;
    if (overflows(node)) hi = mid;
    else lo = mid;
  }
  node.style.fontSize = `${lo}pt`;
  return lo;
}

const fitMin = (node) => Math.min(Number(node.dataset.min), Number(node.dataset.max));

// Text on the rim: the baseline moves inwards as the type grows so caps stay on the label.
function fitArc(text) {
  const { max, min, c, r } = text.dataset;
  const path = text.ownerSVGElement.getElementById(text.dataset.path);
  const set = (pt) => {
    const size = pt * MM_PER_PT;
    const radius = Number(r) - size * 0.74;
    path.setAttribute('d', arcPath(Number(c), radius));
    text.setAttribute('font-size', r3(size));
    return 2 * Math.PI * radius * 0.97;
  };
  const fits = (pt) => {
    const available = set(pt);
    return text.getComputedTextLength() <= available;
  };
  if (fits(Number(max))) return true;
  let lo = Number(min);
  let hi = Number(max);
  for (let i = 0; i < 9; i += 1) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return fits(lo);
}

// Shrinks every [data-fit] element until its text fits. The sheet must be in the DOM.
// Credits (.info) shrink in proportion with the tracklist next to them, so a long
// tracklist is not squeezed while the credits keep their full size.
// Returns the elements that still overflow at their minimum size.
export function fitText(root) {
  const nodes = [...root.querySelectorAll('[data-fit]')]
    .sort((a, b) => Number(a.dataset.order) - Number(b.dataset.order));
  for (const node of nodes) fitNode(node, Number(node.dataset.max), fitMin(node));

  for (const info of root.querySelectorAll('.info[data-fit]')) {
    const tracks = info.parentElement.querySelector('.tracks-wrap[data-fit]');
    if (!tracks) continue;
    const tracksMax = Number(tracks.dataset.max);
    const infoMax = Number(info.dataset.max);
    for (let i = 0; i < 4; i += 1) {
      const ratio = parseFloat(tracks.style.fontSize) / tracksMax;
      const target = Math.max(fitMin(info), infoMax * ratio);
      if (ratio > 0.97 || Math.abs(target - parseFloat(info.style.fontSize)) < 0.1) break;
      fitNode(info, target, fitMin(info));
      fitNode(tracks, tracksMax, fitMin(tracks));
    }
  }

  const failed = nodes.filter(overflows);
  for (const text of root.querySelectorAll('text[data-fit-arc]')) {
    if (!fitArc(text)) failed.push(text);
  }
  return failed;
}

const loadedFonts = new Set();
const registeredCustom = new Set();

export async function registerCustomFonts(project) {
  for (const font of project.customFonts || []) {
    const key = `${font.family}|${font.data.length}`;
    if (registeredCustom.has(key)) continue;
    try {
      const face = new FontFace(font.family, `url(${font.data})`);
      await face.load();
      document.fonts.add(face);
      registeredCustom.add(key);
    } catch (err) {
      console.warn(`Could not load font ${font.family}`, err);
    }
  }
}

export async function ensureFonts(project) {
  await registerCustomFonts(project);
  const { title, body } = project.fonts;
  const specs = [
    `${title.weight} 16px ${cssFontStack(title.family)}`,
    `${body.weight} 16px ${cssFontStack(body.family)}`,
    `700 16px ${cssFontStack(body.family)}`,
  ];
  await Promise.all(specs.filter((s) => !loadedFonts.has(s)).map((s) =>
    document.fonts.load(s).then(() => loadedFonts.add(s)).catch(() => {})));
}

const blurCache = new Map();

// Pre-blurred copy of the artwork for the "blurred artwork" background,
// rendered once on a canvas so preview and PDF use the same bitmap.
export function blurredArtwork(dataUrl) {
  if (!dataUrl) return Promise.resolve(null);
  if (blurCache.has(dataUrl)) return blurCache.get(dataUrl);
  const job = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const size = 360;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.filter = 'blur(18px) saturate(1.15)';
      const over = 60;
      ctx.drawImage(img, -over, -over, size + 2 * over, size + 2 * over);
      resolve(canvas.toDataURL('image/jpeg', 0.9));
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
  // A print job can hold several projects; keep a few recent ones.
  if (blurCache.size >= 8) blurCache.delete(blurCache.keys().next().value);
  blurCache.set(dataUrl, job);
  return job;
}

export function overflowMessages(kind, failed, prefix = '') {
  if (!failed.length) return [];
  const label = getLayout(kind, { layout: {} }).label;
  return [`${prefix}${label}: some text does not fit even at the smallest size and is cut off.`];
}
