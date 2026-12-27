// Saved Brand Kits persistence helper (localStorage + .stage.json sync)
export const BRAND_KITS_KEY = 'stage_brand_kits_v1';

export const STARTER_BRAND_KITS = [
  {
    id: 'kit-atelier',
    name: 'Atelier Kova',
    handle: '@atelierkova',
    logoAssetId: '',
    font: 'serif',
    colors: ['#242423', '#6b655c', '#a99e8d', '#dad3c7', '#d47c54'],
    captionStyle: 'editorial',
    captionPos: 'bottom',
    captionFont: 'serif',
    captionWeight: 400,
    captionTracking: 0,
    captionAlign: 'left',
    captionBg: 'none',
    captionBgColor: '',
    captionColor: '',
  },
];

export function loadBrandKits() {
  try {
    const raw = localStorage.getItem(BRAND_KITS_KEY);
    if (!raw) return [...STARTER_BRAND_KITS];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length) return parsed;
  } catch {
    // Ignore corrupt storage
  }
  return [...STARTER_BRAND_KITS];
}

export function saveBrandKits(kits) {
  try {
    localStorage.setItem(BRAND_KITS_KEY, JSON.stringify(kits));
  } catch {
    // Ignore quota error
  }
}

export function extractCaptionStyle(page) {
  return {
    captionStyle: page?.captionStyle || 'editorial',
    captionPos: page?.captionPos || 'bottom',
    captionFont: page?.captionFont || 'serif',
    captionWeight: page?.captionWeight ?? 400,
    captionTracking: page?.captionTracking ?? 0,
    captionAlign: page?.captionAlign || 'left',
    captionBg: page?.captionBg || 'none',
    captionBgColor: page?.captionBgColor || '',
    captionColor: page?.captionColor || '',
  };
}

export function createBrandKitFromPage(page, name = 'New Brand Kit') {
  const pal = Array.isArray(page?.palette) && page.palette.length >= 5
    ? page.palette.slice(0, 5)
    : ['#242423', '#6b655c', '#a99e8d', '#dad3c7', '#d47c54'];
  const rawHandle = page?.slotMeta?.[page.activeSlot]?.handle || page?.captionTitle || 'yourbrand';
  const cleanHandle = '@' + String(rawHandle).replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._]+/g, '').slice(0, 20);
  const cap = extractCaptionStyle(page);
  return {
    id: `kit-${Date.now()}-${Math.floor(Math.random() * 999)}`,
    name: name || page?.captionTitle || 'My Brand Kit',
    handle: cleanHandle || '@mybrand',
    logoAssetId: '',
    font: cap.captionFont,
    colors: pal,
    ...cap,
  };
}
