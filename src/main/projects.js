import { app, dialog } from 'electron';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

const FILTERS = [{ name: 'Cover project', extensions: ['json'] }];
const autosaveFile = () => path.join(app.getPath('userData'), 'autosave.json');

// The renderer sends the current project path back with every save, and it survives
// restarts through the autosave. Main only writes to paths the user picked in a dialog
// itself, so a compromised renderer cannot overwrite arbitrary files.
const knownPathsFile = () => path.join(app.getPath('userData'), 'project-paths.json');
const MAX_KNOWN_PATHS = 50;
let knownPaths = null;

async function loadKnownPaths() {
  if (knownPaths) return knownPaths;
  try {
    const list = JSON.parse(await fs.readFile(knownPathsFile(), 'utf8'));
    knownPaths = Array.isArray(list) ? list.filter((p) => typeof p === 'string') : [];
  } catch {
    knownPaths = [];
  }
  return knownPaths;
}

async function rememberPath(file) {
  const list = (await loadKnownPaths()).filter((p) => p !== file);
  knownPaths = [file, ...list].slice(0, MAX_KNOWN_PATHS);
  try {
    await fs.mkdir(path.dirname(knownPathsFile()), { recursive: true });
    await writeAtomic(knownPathsFile(), JSON.stringify(knownPaths));
  } catch (err) {
    console.warn('Could not store the project path', err);
  }
}

async function isKnownPath(file) {
  return typeof file === 'string' && path.isAbsolute(file) && (await loadKnownPaths()).includes(path.resolve(file));
}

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
  await rememberPath(path.resolve(file));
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

// An unknown path, for example from an autosave written before paths were remembered,
// asks for the file again, starting in the same folder.
export async function saveProject(win, { project, path: current, saveAs, suggestedName }) {
  let file = (await isKnownPath(current)) ? path.resolve(current) : null;
  if (!file || saveAs) {
    const name = `${safeFileName(suggestedName)}.cover.json`;
    const folder = !file && !saveAs && typeof current === 'string' && path.isAbsolute(current) ? path.dirname(current) : null;
    const res = await dialog.showSaveDialog(win, {
      defaultPath: folder ? path.join(folder, name) : name,
      filters: FILTERS,
    });
    if (res.canceled || !res.filePath) return null;
    file = path.resolve(res.filePath);
  }
  await writeAtomic(file, JSON.stringify(project));
  await rememberPath(file);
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
