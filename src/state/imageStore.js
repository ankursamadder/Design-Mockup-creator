import { Analyzer, Palette } from '../engine/index.js';
import { ALL_SLOT_KEYS } from './studioTypes.js';

export const imageCache = new Map();
export const thumbImageCache = new Map();
export const analysisCache = new Map();
export const paletteCache = new Map();
export const originalBlobStore = new Map();
export const thumbBlobStore = new Map();
export const previewBlobStore = new Map();
export const assetUrlStore = new Map(); // assetId -> { thumbUrl, previewUrl, isSvg }
export const backdropImages = {};
export let customBackdropImg = null;
let customBackdropUrl = null;

const PREVIEW_MAX_EDGE = 2048;
const THUMB_MAX_EDGE = 320;

const yieldToMain = () => new Promise((resolve) => setTimeout(resolve, 0));

export function setCustomBackdropImg(img, objectUrl = null) {
  if (customBackdropUrl && customBackdropUrl !== objectUrl && customBackdropUrl.startsWith('blob:')) {
    try { URL.revokeObjectURL(customBackdropUrl); } catch {}
  }
  customBackdropImg = img;
  customBackdropUrl = objectUrl;
}

export async function loadImage(src, cacheKey = src) {
  if (!src) return null;
  if (imageCache.has(cacheKey)) {
    const existing = imageCache.get(cacheKey);
    if (existing.complete && existing.naturalWidth > 0) return existing;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = src;
  try {
    if (typeof img.decode === 'function') {
      await img.decode();
    } else {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
    }
    imageCache.set(cacheKey, img);
    return img;
  } catch {
    // Fallback for SVGs or images where decode() rejects before load completes
    return new Promise((resolve) => {
      if (img.complete && img.naturalWidth > 0) {
        imageCache.set(cacheKey, img);
        resolve(img);
        return;
      }
      img.onload = () => {
        imageCache.set(cacheKey, img);
        resolve(img);
      };
      img.onerror = () => resolve(null);
    });
  }
}

async function loadBlobAsImage(blob, revokeAfterDecode = false) {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url;
  try {
    if (typeof img.decode === 'function') {
      await img.decode();
    } else {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
    }
    return { img, url };
  } catch {
    return new Promise((resolve, reject) => {
      if (img.complete && img.naturalWidth > 0) {
        resolve({ img, url });
        return;
      }
      img.onload = () => resolve({ img, url });
      img.onerror = () => {
        if (revokeAfterDecode) try { URL.revokeObjectURL(url); } catch {}
        reject(new Error('Image decode failed'));
      };
    });
  }
}

function fitWithin(w, h, maxEdge) {
  const longEdge = Math.max(w, h);
  if (longEdge <= maxEdge) return { w, h, scaled: false };
  const s = maxEdge / longEdge;
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)), scaled: true };
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas encoding failed'));
    }, mime, quality);
  });
}

function quickHasTransparency(canvas) {
  const s = 64;
  const probe = document.createElement('canvas');
  probe.width = s;
  probe.height = s;
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, s, s);
  const data = ctx.getImageData(0, 0, s, s).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 245) return true;
  }
  return false;
}

/**
 * Processes an uploaded File/Blob off the main thread where supported:
 * - Preserves original Blob untouched for full-res exports
 * - Preserves EXIF orientation via imageOrientation: 'from-image'
 * - Preserves alpha transparency (uses WebP/PNG)
 * - Generates ~320px thumbnail and <=2048px preview proxy
 * - Runs Analyzer & Palette once on the small thumbnail copy, reporting original WxH
 */
export async function processUploadedFile(file, existingId = null) {
  const id = existingId || `upload-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
  const rawName = (file.name || 'Design').replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Design';
  const isSvg = file.type === 'image/svg+xml' || /\.svg$/i.test(file.name || '');

  if (isSvg) {
    const svgBlob = file.type === 'image/svg+xml' ? file : new Blob([file], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(svgBlob);
    const { img } = await loadBlobAsImage(svgBlob);
    const origW = img.naturalWidth || 1000;
    const origH = img.naturalHeight || 1000;

    originalBlobStore.set(id, svgBlob);
    thumbBlobStore.set(id, svgBlob);
    previewBlobStore.set(id, svgBlob);
    assetUrlStore.set(id, { thumbUrl: url, previewUrl: url, isSvg: true });
    imageCache.set(id, img);
    thumbImageCache.set(id, img);

    const asset = {
      id,
      name: rawName.slice(0, 14),
      subtitle: 'Uploaded SVG',
      src: url,
      thumbSrc: url,
      previewSrc: url,
      isSample: false,
      isSvg: true,
      mimeType: 'image/svg+xml',
      origWidth: origW,
      origHeight: origH,
      fileSize: file.size || svgBlob.size,
      suggestedTitle: rawName,
      suggestedSubtitle: 'Brand & Design Showcase',
    };

    const analysis = Analyzer.analyze(img, asset);
    const palette = Palette.extract(img, 5);
    if (analysis) analysisCache.set(id, analysis);
    paletteCache.set(id, palette);
    return { asset, analysis, palette };
  }

  // Raster path: decode off-thread with EXIF orientation honored
  let origW = 0;
  let origH = 0;
  let thumbBlob;
  let previewBlob;
  let thumbCanvas;

  if (typeof createImageBitmap === 'function') {
    const fullBmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    try {
      origW = fullBmp.width;
      origH = fullBmp.height;
      if (!origW || !origH) throw new Error('Invalid image dimensions');

      const tSize = fitWithin(origW, origH, THUMB_MAX_EDGE);
      thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = tSize.w;
      thumbCanvas.height = tSize.h;
      const tctx = thumbCanvas.getContext('2d');
      tctx.drawImage(fullBmp, 0, 0, tSize.w, tSize.h);

      const hasAlpha = quickHasTransparency(thumbCanvas);
      const thumbMime = hasAlpha ? 'image/webp' : 'image/jpeg';
      thumbBlob = await canvasToBlob(thumbCanvas, thumbMime, hasAlpha ? 0.86 : 0.82);

      await yieldToMain();

      const pSize = fitWithin(origW, origH, PREVIEW_MAX_EDGE);
      if (pSize.scaled) {
        const pCanvas = document.createElement('canvas');
        pCanvas.width = pSize.w;
        pCanvas.height = pSize.h;
        const pctx = pCanvas.getContext('2d');
        pctx.drawImage(fullBmp, 0, 0, pSize.w, pSize.h);
        const prevMime = hasAlpha ? 'image/webp' : 'image/jpeg';
        previewBlob = await canvasToBlob(pCanvas, prevMime, hasAlpha ? 0.9 : 0.88);
      } else {
        previewBlob = file;
      }
    } finally {
      fullBmp.close();
    }
  } else {
    // Fallback for environments without createImageBitmap
    const { img: fullImg, url: tempUrl } = await loadBlobAsImage(file, true);
    try {
      origW = fullImg.naturalWidth;
      origH = fullImg.naturalHeight;
      const tSize = fitWithin(origW, origH, THUMB_MAX_EDGE);
      thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = tSize.w;
      thumbCanvas.height = tSize.h;
      thumbCanvas.getContext('2d').drawImage(fullImg, 0, 0, tSize.w, tSize.h);
      const hasAlpha = quickHasTransparency(thumbCanvas);
      thumbBlob = await canvasToBlob(thumbCanvas, hasAlpha ? 'image/webp' : 'image/jpeg', 0.84);
      const pSize = fitWithin(origW, origH, PREVIEW_MAX_EDGE);
      if (pSize.scaled) {
        const pCanvas = document.createElement('canvas');
        pCanvas.width = pSize.w;
        pCanvas.height = pSize.h;
        pCanvas.getContext('2d').drawImage(fullImg, 0, 0, pSize.w, pSize.h);
        previewBlob = await canvasToBlob(pCanvas, hasAlpha ? 'image/webp' : 'image/jpeg', 0.88);
      } else {
        previewBlob = file;
      }
    } finally {
      try { URL.revokeObjectURL(tempUrl); } catch {}
    }
  }

  await yieldToMain();

  const thumbUrl = URL.createObjectURL(thumbBlob);
  const previewUrl = URL.createObjectURL(previewBlob);

  // Decode lightweight preview copy asynchronously for live canvas rendering
  const previewImg = await loadImage(previewUrl, id);
  // Decode tiny thumbnail copy for fast one-time analysis & palette extraction
  const thumbImg = await loadImage(thumbUrl);
  if (thumbImg) thumbImageCache.set(id, thumbImg);
  imageCache.delete(thumbUrl);

  originalBlobStore.set(id, file);
  thumbBlobStore.set(id, thumbBlob);
  previewBlobStore.set(id, previewBlob);
  assetUrlStore.set(id, { thumbUrl, previewUrl, isSvg: false });

  const asset = {
    id,
    name: rawName.slice(0, 14),
    subtitle: 'Uploaded Design',
    src: previewUrl,
    thumbSrc: thumbUrl,
    previewSrc: previewUrl,
    isSample: false,
    isSvg: false,
    mimeType: file.type || 'image/png',
    origWidth: origW,
    origHeight: origH,
    fileSize: file.size,
    suggestedTitle: rawName,
    suggestedSubtitle: 'Brand & Design Showcase',
  };

  // Run analysis & palette ONCE on the small thumbnail bitmap, passing original WxH
  const analysisSource = thumbImg || previewImg;
  const analysis = analysisSource ? Analyzer.analyze(analysisSource, asset) : null;
  const palette = analysisSource ? Palette.extract(analysisSource, 5) : null;
  if (analysis) analysisCache.set(id, analysis);
  if (palette) paletteCache.set(id, palette);

  return { asset, analysis, palette };
}

export function getAssetById(assets, id) {
  return assets.find((a) => a.id === id) || assets[0];
}

export function getResolvedImages(pageState, assets) {
  const slots = {};
  const slotLabels = {};
  ALL_SLOT_KEYS.forEach((slotId) => {
    const asset = getAssetById(assets, pageState.slots[slotId]);
    slots[slotId] = getAssetPreviewImage(asset);
    slotLabels[slotId] = asset?.suggestedTitle || asset?.name || '';
  });
  const byAssetId = {};
  assets.forEach((a) => {
    const img = getAssetPreviewImage(a);
    if (img) byAssetId[a.id] = img;
  });
  return { slots, slotLabels, byAssetId, backdrops: backdropImages, customBackdrop: customBackdropImg };
}

/**
 * Resolves full-resolution ORIGINAL blobs into temporary decoded HTMLImageElements
 * strictly for export (PNG/JPG/WebP, Copy, PDF, Pack, Batch Export).
 * Always call the returned `cleanup()` after rendering to release memory/URLs.
 */
export async function getResolvedImagesForExport(pageState, assets) {
  const base = getResolvedImages(pageState, assets);
  const tempUrls = [];
  const loadedByAssetId = new Map();

  const resolveAssetOriginal = async (asset) => {
    if (!asset) return null;
    if (loadedByAssetId.has(asset.id)) return loadedByAssetId.get(asset.id);
    const origBlob = originalBlobStore.get(asset.id);
    if (!origBlob) {
      const fallback = imageCache.get(asset.previewSrc || asset.src) || await loadImage(asset.src);
      loadedByAssetId.set(asset.id, fallback);
      return fallback;
    }
    try {
      const { img, url } = await loadBlobAsImage(origBlob, true);
      tempUrls.push(url);
      loadedByAssetId.set(asset.id, img);
      return img;
    } catch {
      const fallback = imageCache.get(asset.previewSrc || asset.src) || null;
      loadedByAssetId.set(asset.id, fallback);
      return fallback;
    }
  };

  const neededIds = new Set();
  if (pageState.avatarAssetId) neededIds.add(pageState.avatarAssetId);
  ALL_SLOT_KEYS.forEach((slotId) => {
    const asset = getAssetById(assets, pageState.slots[slotId]);
    if (asset) neededIds.add(asset.id);
    const metaAv = pageState.slotMeta?.[slotId]?.avatarAssetId;
    if (metaAv) neededIds.add(metaAv);
  });
  (pageState.elements || []).forEach((el) => {
    if (el.assetId) neededIds.add(el.assetId);
    if (el.meta?.avatarAssetId) neededIds.add(el.meta.avatarAssetId);
  });
  (pageState.overlays || []).forEach((ov) => {
    if (ov.assetId) neededIds.add(ov.assetId);
    if (ov.meta?.avatarAssetId) neededIds.add(ov.meta.avatarAssetId);
  });

  await Promise.all(Array.from(neededIds).map((id) => resolveAssetOriginal(assets.find((a) => a.id === id))));

  const slots = { ...base.slots };
  ALL_SLOT_KEYS.forEach((slotId) => {
    const asset = getAssetById(assets, pageState.slots[slotId]);
    if (asset && loadedByAssetId.get(asset.id)) slots[slotId] = loadedByAssetId.get(asset.id);
  });

  const byAssetId = { ...base.byAssetId };
  loadedByAssetId.forEach((img, id) => {
    if (img) byAssetId[id] = img;
  });

  const cleanup = () => {
    tempUrls.forEach((u) => {
      try { URL.revokeObjectURL(u); } catch {}
    });
  };

  return {
    images: { ...base, slots, byAssetId },
    cleanup,
  };
}

export function getAnalysisForAsset(asset) {
  if (!asset) return null;
  if (analysisCache.has(asset.id)) return analysisCache.get(asset.id);
  const img = getAssetThumbImage(asset);
  if (!img || !img.complete) return null;
  const result = Analyzer.analyze(img, asset);
  if (result) analysisCache.set(asset.id, result);
  return result;
}

export function getPaletteForAsset(asset) {
  if (!asset) return null;
  if (paletteCache.has(asset.id)) return paletteCache.get(asset.id);
  const img = getAssetThumbImage(asset);
  if (!img || !img.complete) return null;
  const extracted = Palette.extract(img, 5);
  paletteCache.set(asset.id, extracted);
  return extracted;
}

export function getAssetPreviewImage(asset) {
  if (!asset) return null;
  return imageCache.get(asset.id) || imageCache.get(asset.previewSrc || asset.src) || null;
}

export function getAssetThumbImage(asset) {
  if (!asset) return null;
  return thumbImageCache.get(asset.id) || imageCache.get(asset.thumbSrc || asset.id) || imageCache.get(asset.src) || null;
}

export function releaseAssetResources(assetId) {
  if (!assetId) return;
  const urls = assetUrlStore.get(assetId);
  if (urls) {
    if (urls.thumbUrl && urls.thumbUrl.startsWith('blob:')) {
      try { URL.revokeObjectURL(urls.thumbUrl); } catch {}
      imageCache.delete(urls.thumbUrl);
    }
    if (urls.previewUrl && urls.previewUrl !== urls.thumbUrl && urls.previewUrl.startsWith('blob:')) {
      try { URL.revokeObjectURL(urls.previewUrl); } catch {}
      imageCache.delete(urls.previewUrl);
    }
  }
  assetUrlStore.delete(assetId);
  imageCache.delete(assetId);
  thumbImageCache.delete(assetId);
  analysisCache.delete(assetId);
  paletteCache.delete(assetId);
  originalBlobStore.delete(assetId);
  thumbBlobStore.delete(assetId);
  previewBlobStore.delete(assetId);
}

export function pruneUnusedAssets(keepIdsSet) {
  const knownIds = new Set([
    ...assetUrlStore.keys(),
    ...originalBlobStore.keys(),
    ...analysisCache.keys(),
    ...paletteCache.keys(),
  ]);
  knownIds.forEach((id) => {
    if (!keepIdsSet.has(id)) releaseAssetResources(id);
  });
}

export function buildAssetRecordForDb(asset) {
  const originalBlob = originalBlobStore.get(asset.id);
  if (!originalBlob) return null;
  return {
    id: asset.id,
    name: asset.name,
    subtitle: asset.subtitle,
    isSample: false,
    isSvg: Boolean(asset.isSvg),
    mimeType: asset.mimeType || originalBlob.type || 'image/png',
    origWidth: asset.origWidth || 0,
    origHeight: asset.origHeight || 0,
    fileSize: asset.fileSize || originalBlob.size || 0,
    suggestedTitle: asset.suggestedTitle || asset.name,
    suggestedSubtitle: asset.suggestedSubtitle || 'Brand & Design Showcase',
    originalBlob,
    thumbBlob: thumbBlobStore.get(asset.id) || originalBlob,
    previewBlob: previewBlobStore.get(asset.id) || originalBlob,
    analysis: analysisCache.get(asset.id) || null,
    palette: paletteCache.get(asset.id) || null,
  };
}

export async function hydrateStoredAsset(record) {
  if (!record?.id || !record.originalBlob) return null;
  const origBlob = record.originalBlob;
  const thumbBlob = record.thumbBlob || origBlob;
  const previewBlob = record.previewBlob || origBlob;
  const thumbUrl = URL.createObjectURL(thumbBlob);
  const previewUrl = previewBlob === thumbBlob ? thumbUrl : URL.createObjectURL(previewBlob);

  originalBlobStore.set(record.id, origBlob);
  thumbBlobStore.set(record.id, thumbBlob);
  previewBlobStore.set(record.id, previewBlob);
  assetUrlStore.set(record.id, { thumbUrl, previewUrl, isSvg: Boolean(record.isSvg) });

  const prevImg = await loadImage(previewUrl, record.id);
  const tImg = thumbUrl !== previewUrl ? await loadImage(thumbUrl) : prevImg;
  if (tImg) thumbImageCache.set(record.id, tImg);
  // Remove transient URL keys from imageCache so only asset.id retains the bitmap
  imageCache.delete(previewUrl);
  imageCache.delete(thumbUrl);

  const asset = {
    id: record.id,
    name: record.name || 'Design',
    subtitle: record.subtitle || 'Uploaded Design',
    src: previewUrl,
    thumbSrc: thumbUrl,
    previewSrc: previewUrl,
    isSample: false,
    isSvg: Boolean(record.isSvg),
    mimeType: record.mimeType || origBlob.type || 'image/png',
    origWidth: record.origWidth || 0,
    origHeight: record.origHeight || 0,
    fileSize: record.fileSize || origBlob.size || 0,
    suggestedTitle: record.suggestedTitle || record.name || 'Design',
    suggestedSubtitle: record.suggestedSubtitle || 'Brand & Design Showcase',
  };

  if (record.analysis) analysisCache.set(record.id, record.analysis);
  if (record.palette) paletteCache.set(record.id, record.palette);
  return asset;
}

export async function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new Error('Not a valid data URL');
  }
  const res = await fetch(dataUrl);
  if (!res.ok) throw new Error('Failed to decode legacy data URL');
  return res.blob();
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Failed to encode blob'));
    reader.readAsDataURL(blob);
  });
}
