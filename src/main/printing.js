import { BrowserWindow, ipcMain } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// A job renders print.html in a hidden window with the same layout code as the preview.
// Chromium then writes a PDF or sends the pages to a printer. Jobs are keyed by the
// hidden window's webContents id.
const jobs = new Map();

ipcMain.handle('print:job', (event) => {
  const job = jobs.get(event.sender.id);
  if (!job) return { ok: false, error: 'No print job for this window' };
  return { ok: true, data: { entries: job.entries, options: job.options } };
});

ipcMain.on('print:ready', (event, result) => {
  const job = jobs.get(event.sender.id);
  if (job) job.done(result || { ok: false, error: 'Empty print result' });
});

const PAGE_SIZES = new Set(['A3', 'A4', 'Letter']);
const PDF_OPTIONS = { printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } };
const clampCopies = (n) => Math.min(Math.max(Math.round(Number(n) || 1), 1), 99);

function runLp(args) {
  return new Promise((resolve, reject) => {
    execFile('lp', args, { timeout: 60000 }, (err, stdout, stderr) => {
      if (!err) {
        resolve(stdout.trim());
        return;
      }
      if (err.code === 'ENOENT') reject(Object.assign(new Error('lp is not installed'), { code: 'NO_LP' }));
      else if (/no default destination/i.test(stderr)) reject(new Error('No default printer is set. Pick a printer in the Print tab.'));
      else reject(new Error((stderr || err.message).trim().replace(/^lp: (Error - )?/, '')));
    });
  });
}

// CUPS queues default to print-scaling=auto, which shrinks a full-page PDF to the
// printer's printable area (about 96 % with 4 mm margins). The PDF goes to CUPS with
// scaling switched off and the paper size set, so every millimetre stays a millimetre.
// The PDF goes into a fresh private folder: a predictable name directly in the shared
// temp folder could be taken over by another user with a symlink.
async function printWithCups(pdf, { printer, copies, pageSize }) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'inlay-print-'));
  const file = path.join(dir, 'job.pdf');
  try {
    await fs.writeFile(file, pdf, { mode: 0o600, flag: 'wx' });
    const args = ['-t', 'Inlay', '-n', String(clampCopies(copies)),
      '-o', 'print-scaling=none', '-o', `media=${PAGE_SIZES.has(pageSize) ? pageSize : 'A4'}`];
    if (printer) args.unshift('-d', printer);
    await runLp([...args, '--', file]);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

function sendToPrinter(contents, { printer, copies, systemDialog, pageSize }) {
  return new Promise((resolve, reject) => {
    const options = {
      silent: !systemDialog,
      printBackground: true,
      color: true,
      // No margins and no scaling: covers and labels must come out at their real size.
      margins: { marginType: 'none' },
      scaleFactor: 100,
      landscape: false,
      copies: clampCopies(copies),
      pageSize: PAGE_SIZES.has(pageSize) ? pageSize : 'A4',
    };
    if (printer) options.deviceName = printer;
    contents.print(options, (success, reason) => {
      if (success) resolve();
      else if (reason === 'Print job canceled' || reason === 'cancelled') reject(Object.assign(new Error('Printing was cancelled'), { code: 'CANCELLED' }));
      else reject(new Error(reason || 'The printer did not accept the job'));
    });
  });
}

// output: { type: 'pdf', path } or { type: 'print', printer, copies, systemDialog }
export async function runPrintJob({ entries, options, output, preload, printPage, timeoutMs = 120000 }) {
  const win = new BrowserWindow({
    show: false,
    width: 1000,
    height: 1300,
    webPreferences: {
      preload,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  const id = win.webContents.id;
  try {
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Timed out while laying out the pages')), timeoutMs);
      jobs.set(id, {
        entries,
        options,
        done: (result) => {
          clearTimeout(timer);
          if (result.ok) resolve(result);
          else reject(new Error(result.error || 'Layout failed'));
        },
      });
    });
    await win.loadFile(printPage);
    const result = await ready;
    const summary = { pages: result.pages, pageInfo: result.pageInfo, counts: result.counts, warnings: result.warnings || [] };
    if (output.type === 'print') {
      const pageSize = result.pageInfo?.[0]?.paper;
      if (!output.systemDialog && process.platform !== 'win32') {
        try {
          await printWithCups(await win.webContents.printToPDF(PDF_OPTIONS), { ...output, pageSize });
          return summary;
        } catch (err) {
          if (err.code !== 'NO_LP') throw err;
        }
      }
      await sendToPrinter(win.webContents, { ...output, pageSize });
      return summary;
    }
    const pdf = await win.webContents.printToPDF(PDF_OPTIONS);
    await fs.writeFile(output.path, pdf);
    return { ...summary, path: output.path };
  } finally {
    jobs.delete(id);
    if (!win.isDestroyed()) win.destroy();
  }
}
