// Physical dimensions of the supported covers, in millimetres.

// Covers are grouped by medium. A project is either a CD or a tape project; only the
// covers of its format are shown and printed.
export const FORMATS = {
  cd: { label: 'CD', kinds: ['insert', 'tray', 'label'] },
  tape: { label: 'Tape', kinds: ['jcard'] },
};

export const TEMPLATE_KINDS = ['insert', 'tray', 'label', 'jcard'];

export const TEMPLATE_LABELS = {
  insert: 'CD Insert',
  tray: 'CD Tray Card',
  label: 'CD Label',
  jcard: 'Cassette J-Card',
};

export const formatOf = (project) => (project?.format === 'tape' ? 'tape' : 'cd');
export const formatKinds = (project) => FORMATS[formatOf(project)].kinds;
export const kindFormat = (kind) => (kind === 'jcard' ? 'tape' : 'cd');

// Standard sizes. Insert: 120 × 120 mm per panel. Tray card: 151 × 118 mm with
// 6.5 mm spines. J-card: 4 in high, front 2.5 in, spine 0.5 in.
export const STANDARD_SIZES = {
  insert: { width: 120, height: 120 },
  tray: { back: 138, spine: 6.5, height: 118 },
  jcard: { front: 63.5, spine: 12.7, flap: 15, inner: 62, height: 101.6 },
};

export const SIZE_LIMITS = {
  insert: { width: [100, 135], height: [100, 135] },
  tray: { back: [120, 150], spine: [3, 12], height: [100, 130] },
  jcard: { front: [50, 80], spine: [8, 20], flap: [8, 30], inner: [40, 80], height: [90, 115] },
};

// The project's measured sizes, falling back to the standard and clamped to sane limits.
export function coverSize(kind, project) {
  const custom = project?.layout?.[kind]?.size || {};
  const out = {};
  for (const [key, standard] of Object.entries(STANDARD_SIZES[kind])) {
    const value = Number(custom[key]);
    const [lo, hi] = SIZE_LIMITS[kind][key];
    out[key] = Number.isFinite(value) && value > 0 ? Math.min(hi, Math.max(lo, value)) : standard;
  }
  return out;
}

// Disc label stock. HERMA 5115: Ø 116 mm with an 18.5 mm hole, two per A4 sheet.
export const LABEL_PRESETS = {
  herma5115: { name: 'HERMA 5115 (Ø 116 mm, hole 18.5 mm)', outer: 116, hole: 18.5 },
  disc118: { name: 'Printable disc (Ø 118 mm, hub 22 mm)', outer: 118, hole: 22 },
  disc120: { name: 'Full disc (Ø 120 mm, hole 15 mm)', outer: 120, hole: 15 },
};

// The clamping ring of a CD; "standard" printable discs and labels leave it blank.
export const STANDARD_INNER = 41;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// outer: label diameter, hole: diameter of the cut-out, inner: diameter where print starts.
export function labelGeometry(project = {}) {
  const opts = project.layout?.label || {};
  const outer = clamp(Number(opts.outer) || 116, 40, 200);
  const hole = clamp(Number(opts.hole) || 0, 0, outer - 10);
  let inner = hole;
  if (opts.area === 'standard') inner = Math.max(hole, STANDARD_INNER);
  else if (opts.area === 'custom') inner = clamp(Number(opts.inner) || hole, hole, outer - 10);
  return { outer, hole, inner, r: outer / 2, rHole: hole / 2, rInner: inner / 2 };
}

// Returns the panels from left to right as printed on the outside of the sheet.
export function getLayout(kind, project = {}) {
  const layout = project.layout || {};
  let panels;
  let height;
  let shape = 'rect';
  if (kind === 'insert') {
    const size = coverSize('insert', project);
    height = size.height;
    panels = layout.insert?.style === 'single'
      ? [{ id: 'front', w: size.width }]
      : [{ id: 'back', w: size.width }, { id: 'front', w: size.width }];
  } else if (kind === 'tray') {
    const size = coverSize('tray', project);
    height = size.height;
    panels = [{ id: 'spineL', w: size.spine }, { id: 'back', w: size.back }, { id: 'spineR', w: size.spine }];
  } else if (kind === 'jcard') {
    const s = coverSize('jcard', project);
    height = s.height;
    const count = Number(layout.jcard?.panels) || 4;
    panels = [];
    if (count >= 5) panels.push({ id: 'flap2', w: s.flap });
    panels.push({ id: 'flap', w: s.flap }, { id: 'spine', w: s.spine }, { id: 'front', w: s.front });
    if (count >= 4) panels.push({ id: 'inner', w: s.inner });
  } else if (kind === 'label') {
    const { outer } = labelGeometry(project);
    height = outer;
    shape = 'disc';
    panels = [{ id: 'disc', w: outer }];
  } else {
    throw new Error(`Unknown template: ${kind}`);
  }
  let x = 0;
  for (const p of panels) {
    p.x = x;
    x = Math.round((x + p.w) * 100) / 100;
  }
  const folds = panels.slice(1).map((p) => p.x);
  return { kind, label: TEMPLATE_LABELS[kind], width: x, height, panels, folds, shape };
}
