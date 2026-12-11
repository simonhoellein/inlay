// Lays out print jobs: one or more projects, several cover types and copies, packed on
// paper or placed into label-sheet slots. Used by the PDF/print page and the sheet preview.

import { renderSheet, fitText, ensureFonts, ensureImageSizes, blurredArtwork, overflowMessages } from './render.js';
import { getLayout, labelGeometry, TEMPLATE_KINDS, TEMPLATE_LABELS } from '../../shared/templates.js';
import { LABEL_SHEETS, PAPER, buildPrintPlan } from '../../shared/layout.js';
import { projectTitle, coverImage } from '../../shared/model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const MARK_SPACE = 7;
const MARK_LENGTH = 5;
const LABEL_MARGIN = 1.5;
const mm = (v) => `${Math.round(v * 1000) / 1000}mm`;

function svg(w, h, className) {
  const node = document.createElementNS(SVG_NS, 'svg');
  node.setAttribute('class', className);
  node.setAttribute('viewBox', `0 0 ${w} ${h}`);
  node.style.width = mm(w);
  node.style.height = mm(h);
  return node;
}

function line(parent, x1, y1, x2, y2, dashed = false) {
  const l = document.createElementNS(SVG_NS, 'line');
  for (const [k, v] of Object.entries({ x1, y1, x2, y2, stroke: '#000', 'stroke-width': 0.15 })) l.setAttribute(k, v);
  if (dashed) l.setAttribute('stroke-dasharray', '1 0.8');
  parent.append(l);
}

function circle(parent, cx, cy, r, { dashed = false, color = '#000', width = 0.2 } = {}) {
  const c = document.createElementNS(SVG_NS, 'circle');
  for (const [k, v] of Object.entries({ cx, cy, r, fill: 'none', stroke: color, 'stroke-width': width })) c.setAttribute(k, v);
  if (dashed) c.setAttribute('stroke-dasharray', '1.5 1');
  parent.append(c);
}

// Crop and fold marks around one item, in the item's own (unrotated) coordinates.
function marksSvg(layout, item, { cropMarks, foldMarks }) {
  const node = svg(item.w, item.h, 'marks');
  const x0 = item.offset + item.bleed;
  const y0 = item.offset + item.bleed;
  const x1 = x0 + layout.width;
  const y1 = y0 + layout.height;
  const gap = item.bleed + 1;
  if (cropMarks) {
    for (const x of [x0, x1]) {
      line(node, x, y0 - gap - MARK_LENGTH, x, y0 - gap);
      line(node, x, y1 + gap, x, y1 + gap + MARK_LENGTH);
    }
    for (const y of [y0, y1]) {
      line(node, x0 - gap - MARK_LENGTH, y, x0 - gap, y);
      line(node, x1 + gap, y, x1 + gap + MARK_LENGTH, y);
    }
  }
  if (foldMarks) {
    for (const f of layout.folds) {
      const x = x0 + f;
      line(node, x, y0 - gap - MARK_LENGTH, x, y0 - gap, true);
      line(node, x, y1 + gap, x, y1 + gap + MARK_LENGTH, true);
    }
  }
  return node;
}

// Trim outline only, for alignment test prints on plain paper.
function outlineSvg(item) {
  const node = svg(item.w, item.h, 'marks');
  const x0 = item.offset + item.bleed;
  const y0 = item.offset + item.bleed;
  if (item.kind === 'label') {
    const g = labelGeometry(item.project);
    circle(node, x0 + g.r, y0 + g.r, g.r);
    if (g.rHole) circle(node, x0 + g.r, y0 + g.r, g.rHole);
    line(node, x0 + g.r - 3, y0 + g.r, x0 + g.r + 3, y0 + g.r);
    line(node, x0 + g.r, y0 + g.r - 3, x0 + g.r, y0 + g.r + 3);
    return node;
  }
  const { width, height, folds } = item.layout;
  for (const [ax, ay, bx, by] of [[0, 0, width, 0], [width, 0, width, height], [width, height, 0, height], [0, height, 0, 0]]) {
    line(node, x0 + ax, y0 + ay, x0 + bx, y0 + by);
  }
  for (const f of folds) line(node, x0 + f, y0, x0 + f, y0 + height, true);
  return node;
}

// entries: [{ project, kinds: ['insert', ...], copies }]
export function collectItems(entries, options) {
  const bleed = Math.min(Math.max(Number(options.bleed) || 0, 0), 5);
  const markSpace = options.cropMarks || options.foldMarks ? MARK_SPACE : 0;
  const onLabelSheet = options.labelSheet && options.labelSheet !== 'plain';
  const items = [];
  entries.forEach((entry, ei) => {
    const copies = Math.min(Math.max(Math.round(Number(entry.copies) || 1), 1), 50);
    for (const kind of TEMPLATE_KINDS) {
      if (!entry.kinds.includes(kind)) continue;
      const layout = getLayout(kind, entry.project);
      let offset = markSpace;
      if (kind === 'label') offset = onLabelSheet ? 0 : LABEL_MARGIN;
      for (let c = 0; c < copies; c += 1) {
        items.push({
          id: `${ei}:${kind}:${c}`,
          kind,
          entry: ei,
          project: entry.project,
          name: `${projectTitle(entry.project)} – ${TEMPLATE_LABELS[kind]}`,
          layout,
          bleed,
          offset,
          w: layout.width + 2 * bleed + 2 * offset,
          h: layout.height + 2 * bleed + 2 * offset,
        });
      }
    }
  });
  return items;
}

export function planJob(entries, options) {
  const items = collectItems(entries, options);
  const labelSheet = options.labelSheet && options.labelSheet !== 'plain' ? options.labelSheet : null;
  const pages = buildPrintPlan(items, { paper: options.paper, labelSheet, startSlot: options.startSlot, margin: 5, gap: 2 });
  return { items, pages, labelSheet };
}

async function waitForImages(root) {
  await Promise.all([...root.querySelectorAll('img')].map((img) => img.decode().catch(() => {})));
}

const pageName = (paper) => `paper-${paper.name.toLowerCase()}`;

function svgText(parent, x, y, text, { size = 3.2, anchor = 'start', weight = 400 } = {}) {
  const t = document.createElementNS(SVG_NS, 'text');
  for (const [k, v] of Object.entries({ x, y, 'font-size': size, 'text-anchor': anchor, 'font-weight': weight, 'font-family': 'Inter, sans-serif', fill: '#000' })) {
    t.setAttribute(k, v);
  }
  t.textContent = text;
  parent.append(t);
}

// Rulers with mm ticks along both page axes. If they measure short on paper, the printer
// (or the program used to print the PDF) is scaling the page.
function rulerPage(paper) {
  const node = svg(paper.w, paper.h, 'ruler');
  const x0 = 25;
  const y0 = 50;
  const lenX = Math.floor((paper.w - x0 - 15) / 10) * 10;
  const lenY = Math.floor((paper.h - y0 - 20) / 10) * 10;
  svgText(node, x0, 18, 'Cover Generator · scale test', { size: 5, weight: 700 });
  svgText(node, x0, 26, `The horizontal ruler must measure exactly ${lenX} mm, the vertical one ${lenY} mm,`);
  svgText(node, x0, 31, 'and the square exactly 100 × 100 mm. If they come out shorter, the page was scaled.');
  svgText(node, x0, 36, 'Print from Cover Generator, or set the print dialog to "Actual size" / scaling "None".');
  for (let i = 0; i <= lenX; i += 1) {
    const tick = i % 10 === 0 ? 6 : i % 5 === 0 ? 4 : 2.2;
    line(node, x0 + i, y0 - 6, x0 + i, y0 - 6 + tick);
    if (i % 10 === 0) svgText(node, x0 + i, y0 + 3, String(i / 10), { size: 2.6, anchor: 'middle' });
  }
  line(node, x0, y0 - 6, x0 + lenX, y0 - 6);
  const vx = 12;
  for (let i = 0; i <= lenY; i += 1) {
    const tick = i % 10 === 0 ? 6 : i % 5 === 0 ? 4 : 2.2;
    line(node, vx, y0 + 10 + i, vx + tick, y0 + 10 + i);
    if (i % 10 === 0) svgText(node, vx + 7.5, y0 + 11 + i, String(i / 10), { size: 2.6 });
  }
  line(node, vx, y0 + 10, vx, y0 + 10 + lenY);
  const sq = { x: x0 + 15, y: y0 + 25 };
  for (const [ax, ay, bx, by] of [[0, 0, 100, 0], [100, 0, 100, 100], [100, 100, 0, 100], [0, 100, 0, 0]]) {
    line(node, sq.x + ax, sq.y + ay, sq.x + bx, sq.y + by);
  }
  svgText(node, sq.x + 50, sq.y + 50, '100 × 100 mm', { size: 5, anchor: 'middle', weight: 700 });
  svgText(node, sq.x + 50, sq.y + 57, 'numbers on the rulers are cm', { size: 3, anchor: 'middle' });
  return node;
}

function rulerDocument(paperName) {
  const paper = PAPER[paperName] || PAPER.A4;
  const node = document.createElement('div');
  node.className = 'page page-plain';
  node.style.width = mm(paper.w);
  node.style.height = mm(paper.h);
  node.style.page = pageName(paper);
  node.append(rulerPage(paper));
  return {
    nodes: [node],
    pageCss: `@page ${pageName(paper)} { size: ${paper.w}mm ${paper.h}mm; margin: 0; }\n@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; }`,
    pages: [{ type: 'plain', paper: paper.name, items: ['Scale test'] }],
    sheets: [],
    warnings: [],
    counts: { plain: 1, labels: 0 },
  };
}

// options: paper, bleed, cropMarks, foldMarks, foldGuides, labelSheet, startSlot, cutLines,
// outlineOnly, offset {x, y} (printer calibration), section ('all' | 'plain' | 'labels').
// With preview: true the empty slots of label sheets are outlined.
export async function buildPrintDocument(entries, options, { preview = false } = {}) {
  if (options.testPage === 'ruler') return rulerDocument(options.paper);
  const { items, pages: plan, labelSheet } = planJob(entries, options);
  const section = options.section || 'all';
  const pages = plan.filter((p) => section === 'all' || (section === 'labels' ? p.type === 'labels' : p.type === 'plain'));
  const byId = new Map(items.map((i) => [i.id, i]));
  const warnings = [];

  const projects = [...new Set(items.map((i) => i.project))];
  for (const project of projects) await ensureFonts(project);
  // Kept per job: a large job can hold more images than the shared blur cache.
  const blurred = new Map();
  await ensureImageSizes(items.map((item) => coverImage(item.project, item.kind)));
  for (const item of items) {
    const src = coverImage(item.project, item.kind);
    if (item.project.background.mode === 'art' && !blurred.has(src)) blurred.set(src, await blurredArtwork(src));
  }

  const sheets = [];
  const nodes = pages.map((page) => {
    const node = document.createElement('div');
    node.className = `page page-${page.type}`;
    node.style.width = mm(page.paper.w);
    node.style.height = mm(page.paper.h);
    node.style.page = pageName(page.paper);
    const inner = document.createElement('div');
    inner.className = 'page-inner';
    const dx = Number(options.offset?.x) || 0;
    const dy = Number(options.offset?.y) || 0;
    if (dx || dy) inner.style.transform = `translate(${mm(dx)}, ${mm(dy)})`;
    node.append(inner);

    if (preview && page.type === 'labels') {
      const stock = svg(page.paper.w, page.paper.h, 'stock-outline');
      const sheetDef = LABEL_SHEETS[page.sheet];
      for (const s of sheetDef.slots) circle(stock, s.x, s.y, sheetDef.diameter / 2, { dashed: true, color: '#9aa', width: 0.4 });
      inner.append(stock);
    }

    for (const p of page.placements) {
      const item = byId.get(p.id);
      const placed = document.createElement('div');
      placed.className = 'placed';
      placed.style.left = mm(p.x);
      placed.style.top = mm(p.y);
      placed.style.width = mm(p.w);
      placed.style.height = mm(p.h);
      placed.title = item.name;

      const box = document.createElement('div');
      box.className = 'item';
      box.style.width = mm(item.w);
      box.style.height = mm(item.h);
      if (p.rotated) box.style.transform = `translate(${mm(item.h)}, 0) rotate(90deg)`;

      if (options.outlineOnly) {
        box.append(outlineSvg(item));
      } else {
        const isLabel = item.kind === 'label';
        const sheet = renderSheet(item.kind, item.project, {
          bleed: item.bleed,
          guides: !isLabel && options.foldGuides,
          cutLines: isLabel && !labelSheet && options.cutLines,
          blurredArt: blurred.get(coverImage(item.project, item.kind)) || null,
        });
        sheet.style.left = mm(item.offset);
        sheet.style.top = mm(item.offset);
        box.append(sheet);
        if (!isLabel && (options.cropMarks || options.foldMarks)) box.append(marksSvg(item.layout, item, options));
        sheets.push({ item, sheet });
      }
      placed.append(box);
      inner.append(placed);
    }
    return node;
  });

  if (plan.some((pg) => pg.placements.some((p) => p.oversize))) {
    warnings.push('An item is larger than the paper and will be clipped. Choose a larger paper size.');
  }
  if (labelSheet) {
    const diameter = LABEL_SHEETS[labelSheet].diameter;
    const off = items.filter((i) => i.kind === 'label' && Math.abs(labelGeometry(i.project).outer - diameter) > 0.5);
    if (off.length) {
      warnings.push(`${LABEL_SHEETS[labelSheet].name} labels are Ø ${diameter} mm, but a CD label in this job has a different size.`);
    }
  }

  const papers = [...new Map(pages.map((p) => [pageName(p.paper), p.paper])).values()];
  const pageCss = papers.map((p) => `@page ${pageName(p)} { size: ${p.w}mm ${p.h}mm; margin: 0; }`).join('\n')
    + (papers[0] ? `\n@page { size: ${papers[0].w}mm ${papers[0].h}mm; margin: 0; }` : '');

  return {
    nodes,
    pageCss,
    pages: pages.map((p) => ({ type: p.type, paper: p.paper.name, items: p.placements.map((pl) => byId.get(pl.id).name) })),
    sheets,
    warnings,
    counts: {
      plain: plan.filter((p) => p.type === 'plain').length,
      labels: plan.filter((p) => p.type === 'labels').length,
    },
  };
}

// Call once the pages are in the document: waits for fonts and images, then fits text.
export async function finishDocument(doc) {
  await document.fonts.ready;
  for (const node of doc.nodes) await waitForImages(node);
  const seen = new Set();
  for (const { item, sheet } of doc.sheets) {
    for (const msg of overflowMessages(item.kind, fitText(sheet), `${projectTitle(item.project)}, `)) {
      if (!seen.has(msg)) {
        seen.add(msg);
        doc.warnings.push(msg);
      }
    }
  }
  return doc.warnings;
}
