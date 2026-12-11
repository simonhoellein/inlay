// Two-way binding between form controls with data-bind="path.to.value" and the store.
// Paths may contain "$kind", which resolves to the cover type shown in the preview.

import { getPath, setPath } from '../lib/store.js';

function readControl(control) {
  if (control.type === 'checkbox') return control.checked;
  if (control.type === 'range' || control.type === 'number' || control.dataset.type === 'number') {
    const n = Number(control.value);
    return Number.isFinite(n) ? n : 0;
  }
  return control.value;
}

function writeControl(control, value) {
  if (control.type === 'checkbox') {
    if (control.checked !== Boolean(value)) control.checked = Boolean(value);
    return;
  }
  const text = value == null ? '' : String(value);
  if (control.tagName === 'SELECT' && text && ![...control.options].some((o) => o.value === text)) {
    control.append(new Option(text, text));
  }
  // Leave a number field alone while the user is typing in it.
  if (control.type === 'number' && document.activeElement === control && Number(control.value) === Number(value)) return;
  if (control.value !== text) control.value = text;
}

function formatOutput(output, value) {
  const unit = output.dataset.unit || '';
  const digits = Number(output.dataset.digits ?? 1);
  return `${Number(value).toFixed(digits)}${unit}`;
}

export function bindControls(root, store, { onChange, kind = () => null } = {}) {
  const resolve = (path) => path.replace('$kind', kind());
  const controls = [...root.querySelectorAll('[data-bind]')];
  for (const control of controls) {
    const event = control.tagName === 'SELECT' || control.type === 'checkbox' ? 'change' : 'input';
    control.addEventListener(event, () => {
      const path = resolve(control.dataset.bind);
      if (getPath(store.get(), path) === undefined) return;
      const value = readControl(control);
      store.update((draft) => {
        setPath(draft, path, value);
        onChange?.(draft, path, value);
      }, { key: path, origin: 'bind' });
    });
  }

  const conditionals = [...root.querySelectorAll('[data-show-if]')];
  const outputs = [...root.querySelectorAll('output[data-for]')];

  const sync = (state) => {
    for (const control of controls) {
      const value = getPath(state, resolve(control.dataset.bind));
      if (value !== undefined) writeControl(control, value);
    }
    for (const out of outputs) {
      const value = getPath(state, resolve(out.dataset.for));
      if (value !== undefined) out.textContent = formatOutput(out, value);
    }
    for (const node of conditionals) {
      const [path, expected] = node.dataset.showIf.split('=');
      const allowed = expected.split('|');
      node.hidden = !allowed.includes(String(getPath(state, resolve(path))));
    }
  };
  store.subscribe(sync);
  sync(store.get());
  return sync;
}
