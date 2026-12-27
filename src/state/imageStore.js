import { Analyzer, Palette } from '../engine/index.js';
import { ALL_SLOT_KEYS } from './studioTypes.js';

export const imageCache = new Map();
export const analysisCache = new Map();
export const paletteCache = new Map();
export const backdropImages = {};
export let customBackdropImg = null;

export function setCustomBackdropImg(img) {
  customBackdropImg = img;
}

export function loadImage(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) {
    const existing = imageCache.get(src);
    if (existing.complete) return Promise.resolve(existing);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function getAssetById(assets, id) {
  return assets.find((a) => a.id === id) || assets[0];
}

export function getResolvedImages(pageState, assets) {
  const slots = {};
  const slotLabels = {};
  ALL_SLOT_KEYS.forEach((slotId) => {
    const asset = getAssetById(assets, pageState.slots[slotId]);
    slots[slotId] = asset ? imageCache.get(asset.src) || null : null;
    slotLabels[slotId] = asset?.suggestedTitle || asset?.name || '';
  });
  const byAssetId = {};
  assets.forEach((a) => {
    const img = imageCache.get(a.src);
    if (img) byAssetId[a.id] = img;
  });
  return { slots, slotLabels, byAssetId, backdrops: backdropImages, customBackdrop: customBackdropImg };
}

export function getAnalysisForAsset(asset) {
  if (!asset) return null;
  if (analysisCache.has(asset.id)) return analysisCache.get(asset.id);
  const img = imageCache.get(asset.src);
  if (!img || !img.complete) return null;
  const result = Analyzer.analyze(img, asset);
  if (result) analysisCache.set(asset.id, result);
  return result;
}

export function getPaletteForAsset(asset) {
  if (!asset) return null;
  if (paletteCache.has(asset.id)) return paletteCache.get(asset.id);
  const img = imageCache.get(asset.src);
  if (!img || !img.complete) return null;
  const extracted = Palette.extract(img, 5);
  paletteCache.set(asset.id, extracted);
  return extracted;
}
