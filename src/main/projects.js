import { app, dialog } from 'electron';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

const FILTERS = [{ name: 'Cover project', extensions: ['json'] }];
const autosaveFile = () => path.join(app.getPath('userData'), 'autosave.json');

async function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

export function safeFileName(name) {
  return String(name || 'Untitled').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim() || 'Untitled';
}

export async function openProject(win) {
  const res = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: FILTERS });
  if (res.canceled || !res.filePaths.length) return null;
  const file = res.filePaths[0];
  const project = JSON.parse(await fs.readFile(file, 'utf8'));
  return { path: file, project };
}

// For combining several saved projects in one print job.
export async function openProjects(win) {
  const res = await dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'], filters: FILTERS });
  if (res.canceled) return [];
  const out = [];
  for (const file of res.filePaths) {
    out.push({ path: file, project: JSON.parse(await fs.readFile(file, 'utf8')) });
  }
  return out;
}

export async function saveProject(win, { project, path: current, saveAs, suggestedName }) {
  let file = current;
  if (!file || saveAs) {
    const res = await dialog.showSaveDialog(win, {
      defaultPath: `${safeFileName(suggestedName)}.cover.json`,
      filters: FILTERS,
    });
    if (res.canceled || !res.filePath) return null;
    file = res.filePath;
  }
  await writeAtomic(file, JSON.stringify(project));
  return file;
}

export async function loadAutosave() {
  try {
    return JSON.parse(await fs.readFile(autosaveFile(), 'utf8'));
  } catch {
    return null;
  }
}

export async function writeAutosave(state) {
  await fs.mkdir(path.dirname(autosaveFile()), { recursive: true });
  await writeAtomic(autosaveFile(), JSON.stringify(state));
}

// Used while the window closes, when an async write might not finish.
export function writeAutosaveSync(state) {
  const file = autosaveFile();
  fsSync.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fsSync.writeFileSync(tmp, JSON.stringify(state));
  fsSync.renameSync(tmp, file);
}
