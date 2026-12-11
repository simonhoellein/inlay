// Image helpers for the editor: reading files, downscaling and palette sampling.

import { extractPalette } from '../../shared/colors.js';

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error || new Error('Could not read the file'));
    reader.readAsDataURL(file);
  });
}

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file is not a readable image'));
    img.src = src;
  });
}

// Re-encodes large artwork so project files stay small. Smaller images pass through.
export async function prepareArtwork(dataUrl, maxPx = 2400) {
  const img = await loadImage(dataUrl);
  const scale = Math.min(1, maxPx / Math.max(img.naturalWidth, img.naturalHeight));
  if (scale >= 1 && /^data:image\/(jpeg|png)/.test(dataUrl)) {
    return { dataUrl, width: img.naturalWidth, height: img.naturalHeight };
  }
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);
  return { dataUrl: canvas.toDataURL('image/jpeg', 0.93), width: w, height: h };
}

// Returns [{ hex, share }] sorted by how much of the image each colour covers.
export async function paletteFromImage(dataUrl, count = 8) {
  const img = await loadImage(dataUrl);
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, size, size);
  return extractPalette(ctx.getImageData(0, 0, size, size).data, count)
    .map(({ hex, share }) => ({ hex, share: Math.round(share * 1000) / 1000 }));
}
