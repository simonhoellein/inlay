// Places printable items on paper sheets: MaxRects packing for covers and fixed
// slots for die-cut label sheets.

export const PAPER = {
  A4: { name: 'A4', w: 210, h: 297 },
  Letter: { name: 'Letter', w: 215.9, h: 279.4 },
  A3: { name: 'A3', w: 297, h: 420 },
};

// Slot centres in mm from the top-left corner of the sheet.
export const LABEL_SHEETS = {
  herma5115: {
    name: 'HERMA 5115',
    paper: 'A4',
    diameter: 116,
    slots: [{ x: 105, y: 74.5 }, { x: 105, y: 222.5 }],
  },
};

const EPS = 0.01;

function splitFree(free, used) {
  if (used.x >= free.x + free.w || used.x + used.w <= free.x || used.y >= free.y + free.h || used.y + used.h <= free.y) {
    return [free];
  }
  const out = [];
  if (used.x > free.x) out.push({ x: free.x, y: free.y, w: used.x - free.x, h: free.h });
  if (used.x + used.w < free.x + free.w) {
    out.push({ x: used.x + used.w, y: free.y, w: free.x + free.w - used.x - used.w, h: free.h });
  }
  if (used.y > free.y) out.push({ x: free.x, y: free.y, w: free.w, h: used.y - free.y });
  if (used.y + used.h < free.y + free.h) {
    out.push({ x: free.x, y: used.y + used.h, w: free.w, h: free.y + free.h - used.y - used.h });
  }
  return out;
}

const contains = (a, b) => b.x >= a.x - EPS && b.y >= a.y - EPS
  && b.x + b.w <= a.x + a.w + EPS && b.y + b.h <= a.y + a.h + EPS;

function prune(rects) {
  return rects.filter((r, i) => r.w > EPS && r.h > EPS
    && !rects.some((o, j) => j !== i && contains(o, r) && (!contains(r, o) || j < i)));
}

// Best short side fit over all free rectangles and both orientations.
function findSpot(freeRects, w, h) {
  let best = null;
  for (const f of freeRects) {
    for (const [iw, ih, rotated] of [[w, h, false], [h, w, true]]) {
      if (iw > f.w + EPS || ih > f.h + EPS) continue;
      const shortSide = Math.min(f.w - iw, f.h - ih);
      const longSide = Math.max(f.w - iw, f.h - ih);
      const score = [f.y, shortSide, longSide];
      if (!best || score[0] < best.score[0] - EPS
        || (Math.abs(score[0] - best.score[0]) <= EPS && (score[1] < best.score[1] - EPS
          || (Math.abs(score[1] - best.score[1]) <= EPS && score[2] < best.score[2])))) {
        best = { x: f.x, y: f.y, w: iw, h: ih, rotated, score };
      }
    }
  }
  return best;
}

// items: [{ id, w, h }] in mm. Returns pages: [[{ id, x, y, w, h, rotated }]], where
// w/h are the dimensions as placed. Items are kept `gap` apart and `margin` from the edge.
export function packItems(items, paper, { margin = 6, gap = 4 } = {}) {
  const usableW = paper.w - 2 * margin;
  const usableH = paper.h - 2 * margin;
  const order = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => Math.max(b.item.w, b.item.h) - Math.max(a.item.w, a.item.h)
      || b.item.w * b.item.h - a.item.w * a.item.h || a.index - b.index);

  const pages = [];
  for (const { item } of order) {
    const fits = (item.w <= usableW + EPS && item.h <= usableH + EPS) || (item.h <= usableW + EPS && item.w <= usableH + EPS);
    if (!fits) {
      pages.push({ free: [], placed: [{ id: item.id, x: margin, y: margin, w: item.w, h: item.h, rotated: false, oversize: true }] });
      continue;
    }
    // Every item claims its size plus the gap; the usable area grows by one gap to match.
    const w = item.w + gap;
    const h = item.h + gap;
    let spot = null;
    let page = null;
    for (const p of pages) {
      spot = findSpot(p.free, w, h);
      if (spot) {
        page = p;
        break;
      }
    }
    if (!spot) {
      page = { free: [{ x: 0, y: 0, w: usableW + gap, h: usableH + gap }], placed: [] };
      pages.push(page);
      spot = findSpot(page.free, w, h);
    }
    const used = { x: spot.x, y: spot.y, w: spot.w, h: spot.h };
    page.free = prune(page.free.flatMap((f) => splitFree(f, used)));
    page.placed.push({
      id: item.id,
      x: margin + spot.x,
      y: margin + spot.y,
      w: spot.rotated ? item.h : item.w,
      h: spot.rotated ? item.w : item.h,
      rotated: spot.rotated,
    });
  }
  return pages.map((p) => p.placed);
}

// items: [{ id, kind, w, h }]. Labels go into die-cut slots when a label sheet is chosen;
// everything else is packed on plain paper. Plain pages come first.
export function buildPrintPlan(items, { paper = 'A4', labelSheet = null, startSlot = 1, margin = 5, gap = 2 } = {}) {
  const plainPaper = PAPER[paper] || PAPER.A4;
  const sheet = labelSheet ? LABEL_SHEETS[labelSheet] : null;
  const labels = sheet ? items.filter((i) => i.kind === 'label') : [];
  const rest = sheet ? items.filter((i) => i.kind !== 'label') : items;

  const pages = packItems(rest, plainPaper, { margin, gap })
    .map((placements) => ({ type: 'plain', paper: plainPaper, placements }));

  if (labels.length) {
    const sheetPaper = PAPER[sheet.paper];
    const perSheet = sheet.slots.length;
    let slot = Math.min(Math.max(Number(startSlot) || 1, 1), perSheet) - 1;
    let current = null;
    for (const item of labels) {
      if (!current || slot >= perSheet) {
        if (current) slot = 0;
        current = { type: 'labels', sheet: labelSheet, paper: sheetPaper, placements: [] };
        pages.push(current);
      }
      const c = sheet.slots[slot];
      current.placements.push({
        id: item.id, x: c.x - item.w / 2, y: c.y - item.h / 2, w: item.w, h: item.h, rotated: false, slot: slot + 1,
      });
      slot += 1;
    }
  }
  return pages;
}
