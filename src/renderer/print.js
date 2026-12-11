import { api } from './lib/api.js';
import { buildPrintDocument, finishDocument } from './lib/printDoc.js';
import { normalizeProject } from '../shared/model.js';

async function build() {
  const { entries, options } = await api.print.getJob();
  const normalized = entries.map((e) => ({ ...e, project: normalizeProject(e.project) }));
  if (options.testPage !== 'ruler' && !normalized.some((e) => e.kinds.length)) {
    throw new Error('Select at least one cover type to print.');
  }

  const doc = await buildPrintDocument(normalized, options);
  if (!doc.nodes.length) throw new Error('Nothing to print in this part of the job.');
  document.getElementById('page-size').textContent = doc.pageCss;
  document.getElementById('pages').append(...doc.nodes);
  const warnings = await finishDocument(doc);
  return { pages: doc.nodes.length, pageInfo: doc.pages, counts: doc.counts, warnings };
}

build()
  .then((result) => api.print.ready({ ok: true, ...result }))
  .catch((err) => api.print.ready({ ok: false, error: err.message || String(err) }));
