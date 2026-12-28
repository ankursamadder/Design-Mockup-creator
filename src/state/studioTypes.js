import { Templates } from '../engine/index.js';

export const AUTOSAVE_KEY = 'stage_studio_autosave_v1';
export const MAX_HISTORY = 35;
export const ALL_SLOT_KEYS = ['main', 'secondary', 'tertiary', 'quaternary', 'slot5', 'slot6'];

export const DEFAULT_SLOT_MEDIA = () => ({
  fit: 'cover',
  zoom: 100,
  panX: 0,
  panY: 0,
  rotate: 0,
  flipH: false,
  flipV: false,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  blur: 0,
});

export function getRatioSpec(pageState) {
  if (pageState.ratio === 'custom' && pageState.customWidth && pageState.customHeight) {
    return {
      width: Math.max(200, Math.min(4096, Math.round(Number(pageState.customWidth)))),
      height: Math.max(200, Math.min(4096, Math.round(Number(pageState.customHeight)))),
      label: `Custom (${pageState.customWidth}×${pageState.customHeight})`,
    };
  }
  return Templates.RATIOS[pageState.ratio] || Templates.RATIOS['16:9'];
}

export function defaultBoardElements() {
  return [
    { id: 'el-1', type: 'image', frame: 'card', assetId: 'sample-web', x: 0.36, y: 0.52, w: 0.52, h: 0.5, rotation: -2, radius: 14, shadow: 76, opacity: 100, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', fit: 'cover' },
    { id: 'el-2', type: 'image', frame: 'phone', assetId: 'sample-mobile', x: 0.74, y: 0.54, w: 0.2, h: 0.62, rotation: 4, radius: 18, shadow: 90, opacity: 100, borderWidth: 0, fit: 'cover' },
    { id: 'el-3', type: 'text', text: 'Showcase Title', font: 'serif', fontSize: 44, color: '#181715', align: 'left', x: 0.26, y: 0.14, w: 0.38, h: 0.12, rotation: 0, opacity: 100 },
  ];
}

export function createPageSnapshot(overrides = {}) {
  const slotMedia = {};
  ALL_SLOT_KEYS.forEach((k) => {
    slotMedia[k] = { ...DEFAULT_SLOT_MEDIA(), ...(overrides.slotMedia?.[k] || {}) };
  });
  return {
    id: overrides.id || `page-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    name: overrides.name || 'Page 1',
    ratio: overrides.ratio || '16:9',
    customWidth: overrides.customWidth || 1600,
    customHeight: overrides.customHeight || 1200,
    templateId: overrides.templateId || 'macbook',
    activeSlot: overrides.activeSlot || 'main',
    deviceStyle: overrides.deviceStyle || (overrides.templateId === 'ig-post' ? 'card' : 'phone'),
    finish: overrides.finish || 'obsidian',
    backdrop: overrides.backdrop || 'plaster',
    customBgColor: overrides.customBgColor || '#e9e3d8',
    customBgColor2: overrides.customBgColor2 || '#c8b8a6',
    customBgGradient: Boolean(overrides.customBgGradient),
    gradientType: overrides.gradientType || 'linear',
    gradientAngle: overrides.gradientAngle ?? 135,
    bgPattern: overrides.bgPattern || 'none',
    browserUrl: overrides.browserUrl || 'atelierkova.studio',
    scale: overrides.scale ?? 100,
    angle: overrides.angle ?? 0,
    tiltX: overrides.tiltX ?? 0,
    tiltY: overrides.tiltY ?? 0,
    sceneX: overrides.sceneX ?? 0,
    sceneY: overrides.sceneY ?? 0,
    hideBaseScene: Boolean(overrides.hideBaseScene),
    shadow: overrides.shadow ?? 68,
    shadowStyle: overrides.shadowStyle || 'ambient',
    shadowColor: overrides.shadowColor || '#0a0908',
    shadowAngle: overrides.shadowAngle ?? 135,
    radius: overrides.radius ?? 16,
    gobo: overrides.gobo || 'none',
    grain: overrides.grain ?? 12,
    vignette: overrides.vignette ?? 18,
    showGuides: Boolean(overrides.showGuides),
    storyChrome: overrides.storyChrome || 'full',
    storySafeFit: Boolean(overrides.storySafeFit),
    socialChrome: overrides.socialChrome || 'none',
    avatarAssetId: overrides.avatarAssetId || '',
    gridFrame: overrides.gridFrame || 'card',
    gridGap: overrides.gridGap ?? 22,
    gridPadding: overrides.gridPadding ?? 8,
    borderWidth: overrides.borderWidth ?? 0,
    borderColor: overrides.borderColor || '#ffffff',
    showGridNumbers: Boolean(overrides.showGridNumbers),
    slotFrames: overrides.slotFrames ? { ...overrides.slotFrames } : {},
    slotMeta: overrides.slotMeta ? JSON.parse(JSON.stringify(overrides.slotMeta)) : {},
    slotStyle: overrides.slotStyle ? JSON.parse(JSON.stringify(overrides.slotStyle)) : {},
    overlays: overrides.overlays ? JSON.parse(JSON.stringify(overrides.overlays)) : [],
    selectedOverlayId: overrides.selectedOverlayId || null,
    showCaption: Boolean(overrides.showCaption),
    captionStyle: overrides.captionStyle || 'editorial',
    captionPos: overrides.captionPos || 'bottom',
    captionFont: overrides.captionFont || 'serif',
    captionWeight: overrides.captionWeight || 400,
    captionTracking: overrides.captionTracking ?? 0,
    captionAlign: overrides.captionAlign || 'left',
    captionColor: overrides.captionColor || '',
    captionBg: overrides.captionBg || 'none',
    captionBgColor: overrides.captionBgColor || '',
    captionX: overrides.captionX ?? 0.5,
    captionY: overrides.captionY ?? 0.9,
    captionTitle: overrides.captionTitle || 'Atelier Kova',
    captionSubtitle: overrides.captionSubtitle || 'Architecture Studio Website',
    captionYear: overrides.captionYear || '2026',
    showPaletteChips: overrides.showPaletteChips !== undefined ? overrides.showPaletteChips : true,
    palette: overrides.palette ? [...overrides.palette] : ['#242423', '#6b655c', '#a99e8d', '#dad3c7', '#f3f0e8'],
    slots: overrides.slots ? { ...overrides.slots } : {
      main: 'sample-web',
      secondary: 'sample-mobile',
      tertiary: 'sample-poster',
      quaternary: 'sample-brand',
      slot5: 'sample-brand-back',
      slot6: 'sample-poster',
    },
    slotMedia,
    elements: overrides.elements ? JSON.parse(JSON.stringify(overrides.elements)) : [],
    selectedElementId: overrides.selectedElementId || null,
  };
}

export function migrateLegacyPage(rawPage) {
  if (!rawPage || rawPage.templateId !== 'free-board') return rawPage;
  const legacyEls = Array.isArray(rawPage.elements) && rawPage.elements.length
    ? JSON.parse(JSON.stringify(rawPage.elements))
    : defaultBoardElements();
  const existingOverlays = Array.isArray(rawPage.overlays) ? JSON.parse(JSON.stringify(rawPage.overlays)) : [];
  const merged = [...legacyEls, ...existingOverlays];
  return {
    ...rawPage,
    templateId: 'macbook',
    hideBaseScene: true,
    overlays: merged,
    selectedOverlayId: rawPage.selectedOverlayId || rawPage.selectedElementId || merged[0]?.id || null,
    elements: [],
    selectedElementId: null,
  };
}

export function isIGSceneOrCell(pState, slotId = pState.activeSlot) {
  if (['ig-post', 'ig-story', 'ig-carousel'].includes(pState.templateId)) return true;
  const tpl = Templates.getById(pState.templateId);
  if (tpl.isMulti) {
    const cellFrame = pState.slotFrames?.[slotId] || pState.gridFrame || 'card';
    return cellFrame === 'ig-post';
  }
  return false;
}

export function supportsDeviceStyle(pState) {
  if (['ig-story', 'ig-post', 'iphone', 'dual-phone'].includes(pState.templateId)) return true;
  const tpl = Templates.getById(pState.templateId);
  if (tpl.isMulti) {
    if (pState.gridFrame === 'phone') return true;
    return Object.values(pState.slotFrames || {}).includes('phone');
  }
  return false;
}

export function getSlotLabel(pState, slotId) {
  const tpl = Templates.getById(pState.templateId);
  const obj = tpl.slots.find((s) => s.id === slotId);
  return obj ? obj.label : slotId;
}

export function sanitizeFilename(name) {
  return (name || 'stage-mockup').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stage-mockup';
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1800);
}
