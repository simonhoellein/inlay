// Project state with undo/redo. Updates clone the plain-object tree (strings such as
// image data URLs are shared, not copied) and pass the copy to a mutator.

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value)) out[key] = clone(value[key]);
    return out;
  }
  return value;
}

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setPath(obj, path, value) {
  const keys = path.split('.');
  const last = keys.pop();
  const target = keys.reduce((o, k) => o[k], obj);
  target[last] = value;
}

const HISTORY_LIMIT = 100;
const COALESCE_MS = 900;

export function createStore(initial) {
  let state = initial;
  let undoStack = [];
  let redoStack = [];
  let lastKey = null;
  let lastTime = 0;
  const listeners = new Set();

  const emit = (meta) => listeners.forEach((fn) => fn(state, meta));

  return {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    // key: changes with the same key in quick succession form one undo step.
    update(mutator, { key = null, origin = null, history = true } = {}) {
      const next = clone(state);
      mutator(next);
      if (history) {
        const now = Date.now();
        if (!(key && key === lastKey && now - lastTime < COALESCE_MS)) {
          undoStack.push(state);
          if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
        }
        redoStack = [];
        lastKey = key;
        lastTime = now;
      }
      state = next;
      emit({ origin, key });
    },
    replace(next, { resetHistory = true } = {}) {
      if (resetHistory) {
        undoStack = [];
        redoStack = [];
      } else {
        undoStack.push(state);
      }
      lastKey = null;
      state = next;
      emit({ origin: 'replace' });
    },
    undo() {
      if (!undoStack.length) return false;
      redoStack.push(state);
      state = undoStack.pop();
      lastKey = null;
      emit({ origin: 'history' });
      return true;
    },
    redo() {
      if (!redoStack.length) return false;
      undoStack.push(state);
      state = redoStack.pop();
      lastKey = null;
      emit({ origin: 'history' });
      return true;
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
  };
}
