import { FORMATS, TEMPLATE_LABELS, formatKinds, formatOf, getLayout } from '../../shared/templates.js';
import { LABEL_SHEETS, PAPER } from '../../shared/layout.js';
import { projectTitle } from '../../shared/model.js';
import { planJob } from '../lib/printDoc.js';

const SHORT = { insert: 'Insert', tray: 'Tray', jcard: 'J-Card', label: 'Label' };

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function initExportPanel(app) {
  const { api, store } = app;
  const $ = (id) => document.getElementById(id);
  const jobList = $('jobList');
  const printerSelect = $('printerSelect');
  const extras = [];
  let currentCopies = 1;
  let printersLoaded = false;
  let busy = false;

  // Every project in the job with the cover types and number of copies to print.
  // A project only prints the covers of its own format (CD or tape).
  function entries() {
    const project = store.get();
    const list = [{
      project,
      kinds: formatKinds(project).filter((k) => project.export.templates[k]),
      copies: currentCopies,
    }];
    for (const extra of extras) {
      list.push({ project: extra.project, kinds: formatKinds(extra.project).filter((k) => extra.kinds[k]), copies: extra.copies });
    }
    return list;
  }

  function options(extra = {}) {
    const s = app.settings;
    return {
      ...store.get().export,
      offset: { x: Number(s.printOffsetX) || 0, y: Number(s.printOffsetY) || 0 },
      ...extra,
    };
  }

  function chips(project, kinds, onToggle) {
    const wrap = el('div', 'chips-row');
    for (const kind of formatKinds(project)) {
      const chip = el('button', `chip${kinds[kind] ? ' on' : ''}`, SHORT[kind]);
      chip.type = 'button';
      chip.title = TEMPLATE_LABELS[kind];
      chip.addEventListener('click', () => onToggle(kind));
      wrap.append(chip);
    }
    return wrap;
  }

  function copiesInput(value, onChange) {
    const input = el('input', 'copies');
    input.type = 'number';
    input.min = '1';
    input.max = '50';
    input.value = String(value);
    input.title = 'Copies';
    input.addEventListener('change', () => onChange(Math.min(50, Math.max(1, Math.round(Number(input.value) || 1)))));
    return input;
  }

  function renderJobList() {
    const project = store.get();
    const rows = [];
    const main = el('div', 'job-row');
    const head = el('div', 'job-head');
    head.append(el('strong', '', projectTitle(project)), el('span', 'muted', `${FORMATS[formatOf(project)].label} · this project`));
    main.append(head, chips(project, project.export.templates, (kind) => store.update((d) => {
      d.export.templates[kind] = !d.export.templates[kind];
    })), copiesInput(currentCopies, (n) => {
      currentCopies = n;
      app.requestRender();
    }));
    rows.push(main);

    extras.forEach((extra, i) => {
      const row = el('div', 'job-row');
      const h = el('div', 'job-head');
      const del = el('button', 'icon', '✕');
      del.type = 'button';
      del.title = 'Remove from this print';
      del.addEventListener('click', () => {
        extras.splice(i, 1);
        changed();
      });
      const tag = el('span', 'muted', FORMATS[formatOf(extra.project)].label);
      h.append(el('strong', '', projectTitle(extra.project)), tag, del);
      h.title = extra.path;
      row.append(h, chips(extra.project, extra.kinds, (kind) => {
        extra.kinds[kind] = !extra.kinds[kind];
        changed();
      }), copiesInput(extra.copies, (n) => {
        extra.copies = n;
        changed();
      }));
      rows.push(row);
    });
    jobList.replaceChildren(...rows);
    renderHint();
  }

  function renderHint() {
    const list = entries();
    const { pages } = planJob(list, options());
    const plain = pages.filter((p) => p.type === 'plain').length;
    const labels = pages.filter((p) => p.type === 'labels').length;
    const project = store.get();
    const parts = [];
    if (plain) parts.push(`${plain} ${project.export.paper} page${plain === 1 ? '' : 's'}`);
    if (labels) parts.push(`${labels} ${LABEL_SHEETS[project.export.labelSheet].name} sheet${labels === 1 ? '' : 's'}`);
    let text = parts.length ? `${parts.join(' + ')}.` : 'Nothing selected.';
    // An opened booklet is about 240 mm wide; with crop marks it needs a sheet of its own on A4/Letter.
    const booklet = list.find((e) => e.kinds.includes('insert') && e.project.layout.insert.style === 'booklet');
    const paper = PAPER[project.export.paper];
    if (booklet && list.some((e) => e.kinds.includes('tray'))) {
      const width = getLayout('insert', booklet.project).width;
      const needed = width + 2 * (Number(project.export.bleed) || 0) + (project.export.cropMarks || project.export.foldMarks ? 14 : 0);
      if (needed > paper.w - 10) {
        text += ` The opened CD insert is ${width} mm wide, so it cannot share a ${paper.name} sheet with the tray card. Use A3, or a front-only insert (Layout tab), to print both on one sheet.`;
      }
    }
    $('jobHint').textContent = text;
    $('labelPrintOptions').hidden = !list.some((e) => e.kinds.includes('label'));
  }

  function changed() {
    renderJobList();
    app.requestRender();
  }

  $('btnAddProjects').addEventListener('click', async () => {
    try {
      const opened = await api.openProjects();
      for (const { path, project } of opened) {
        extras.push({ path, project, kinds: { ...project.export.templates }, copies: 1 });
      }
      if (opened.length) changed();
    } catch (err) {
      app.toast(`Could not open the project: ${err.message}`, 'error');
    }
  });

  async function loadPrinters() {
    if (printersLoaded) return;
    printersLoaded = true;
    try {
      const printers = await api.printers();
      // An empty value prints to the system default printer (Electron no longer reports which one it is).
      printerSelect.replaceChildren(
        new Option('System default printer', ''),
        ...printers.map((p) => new Option(p.displayName, p.name)),
      );
      printerSelect.value = printers.some((p) => p.name === app.settings.printer) ? app.settings.printer : '';
    } catch (err) {
      printerSelect.replaceChildren(new Option('System default printer', ''));
      app.toast(`Could not list printers: ${err.message}`, 'error');
    }
  }

  printerSelect.addEventListener('change', () => app.saveSettings({ printer: printerSelect.value }));
  for (const [id, key] of [['printOffsetX', 'printOffsetX'], ['printOffsetY', 'printOffsetY']]) {
    $(id).value = String(app.settings[key] || 0);
    $(id).addEventListener('change', () => {
      const v = Math.max(-20, Math.min(20, Number($(id).value) || 0));
      $(id).value = String(v);
      app.saveSettings({ [key]: v });
    });
  }

  async function exportPdf() {
    if (busy) return;
    const list = entries();
    if (!list.some((e) => e.kinds.length)) {
      app.showPanel('export');
      app.toast('Select at least one cover type to export.', 'error');
      return;
    }
    busy = true;
    document.body.classList.add('busy');
    try {
      const result = await api.exportPdf(list, options({ offset: null }));
      if (result) {
        app.toast(`Exported ${result.path.split(/[\\/]/).pop()} (${result.pages} page${result.pages === 1 ? '' : 's'})`, 'success');
        for (const w of result.warnings) app.toast(w, 'error');
      }
    } catch (err) {
      app.toast(`Export failed: ${err.message}`, 'error');
    } finally {
      busy = false;
      document.body.classList.remove('busy');
    }
  }

  async function runSection(list, section, extra = {}) {
    return api.printJob({
      entries: list,
      options: options({ section, ...extra }),
      printer: printerSelect.value || null,
      copies: Number($('printCopies').value) || 1,
      systemDialog: $('printSystemDialog').checked,
    });
  }

  // Plain pages and label sheets print as separate jobs so the label sheets can be loaded in between.
  async function print({ outlineOnly = false, ruler = false } = {}) {
    if (busy) return;
    if (ruler) {
      await loadPrinters();
      busy = true;
      try {
        await runSection([], 'all', { testPage: 'ruler' });
        app.toast('Ruler page sent to the printer. Measure the rulers and the square.', 'success');
      } catch (err) {
        if (err.code !== 'CANCELLED') app.toast(`Printing failed: ${err.message}`, 'error');
      } finally {
        busy = false;
      }
      return;
    }
    const list = entries();
    if (!list.some((e) => e.kinds.length)) {
      app.showPanel('export');
      app.toast('Select at least one cover type to print.', 'error');
      return;
    }
    await loadPrinters();
    const { pages, labelSheet } = planJob(list, options());
    const plain = pages.filter((p) => p.type === 'plain').length;
    const labels = pages.filter((p) => p.type === 'labels').length;
    const project = store.get();
    const steps = [];
    if (outlineOnly) {
      steps.push({ section: labels ? 'labels' : 'plain', prompt: null });
    } else {
      if (plain) {
        steps.push({
          section: 'plain',
          prompt: labels ? { title: 'Step 1 of 2', text: `Load plain ${project.export.paper} paper for ${plain} page${plain === 1 ? '' : 's'} with the covers.` } : null,
        });
      }
      if (labels) {
        const slot = project.export.startSlot > 1 ? ` The first label prints on position ${project.export.startSlot}.` : '';
        steps.push({
          section: 'labels',
          prompt: {
            title: plain ? 'Step 2 of 2' : 'Load label sheets',
            text: `Load ${labels} ${LABEL_SHEETS[labelSheet].name} sheet${labels === 1 ? '' : 's'} into the printer.${slot} Check which side your printer prints on.`,
          },
        });
      }
    }
    busy = true;
    document.body.classList.add('busy');
    try {
      for (const step of steps) {
        if (step.prompt && !(await app.confirm(step.prompt.title, step.prompt.text, 'Print'))) return;
        const result = await runSection(list, step.section, outlineOnly ? { outlineOnly: true } : {});
        for (const w of result.warnings || []) app.toast(w, 'error');
        app.toast(`Sent ${result.pages} page${result.pages === 1 ? '' : 's'} to the printer`, 'success');
      }
    } catch (err) {
      if (err.code !== 'CANCELLED') app.toast(`Printing failed: ${err.message}`, 'error');
    } finally {
      busy = false;
      document.body.classList.remove('busy');
    }
  }

  $('btnTestPrint').addEventListener('click', () => print({ outlineOnly: true }));
  $('btnRulerPrint').addEventListener('click', () => print({ ruler: true }));
  $('btnRulerPdf').addEventListener('click', async () => {
    try {
      const result = await api.exportPdf([], options({ testPage: 'ruler', offset: null }));
      if (result) app.toast(`Saved ${result.path.split(/[\\/]/).pop()}. Print it at 100 % and measure it.`, 'success');
    } catch (err) {
      app.toast(`Export failed: ${err.message}`, 'error');
    }
  });

  store.subscribe((state, meta) => {
    if (meta.origin === 'replace') currentCopies = 1;
    renderJobList();
  });
  renderJobList();

  return {
    entries,
    options,
    exportPdf,
    print,
    onShow: loadPrinters,
  };
}
