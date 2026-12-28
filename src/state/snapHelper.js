// Magnetic center/edge/margin snap calculator for Free Collage Board & page overlays
const SNAP_THRESHOLD = 0.014;

export function computeSnap(candidateX, candidateY, elW, elH, otherElements, activeId) {
  const halfW = elW / 2;
  const halfH = elH / 2;

  const targetXs = [0.05, 0.5, 0.95];
  const targetYs = [0.05, 0.5, 0.95];

  (otherElements || []).forEach((other) => {
    if (other.id === activeId) return;
    const ow = (other.w || 0.28) / 2;
    const oh = (other.h || 0.12) / 2;
    targetXs.push(other.x - ow, other.x, other.x + ow);
    targetYs.push(other.y - oh, other.y, other.y + oh);
  });

  const candXs = [
    { offset: 0, val: candidateX },
    { offset: halfW, val: candidateX - halfW },
    { offset: -halfW, val: candidateX + halfW },
  ];
  const candYs = [
    { offset: 0, val: candidateY },
    { offset: halfH, val: candidateY - halfH },
    { offset: -halfH, val: candidateY + halfH },
  ];

  let bestX = null;
  let bestDx = SNAP_THRESHOLD;
  for (const c of candXs) {
    for (const t of targetXs) {
      const diff = Math.abs(c.val - t);
      if (diff < bestDx) {
        bestDx = diff;
        bestX = { snapped: t + c.offset, guide: t };
      }
    }
  }

  let bestY = null;
  let bestDy = SNAP_THRESHOLD;
  for (const c of candYs) {
    for (const t of targetYs) {
      const diff = Math.abs(c.val - t);
      if (diff < bestDy) {
        bestDy = diff;
        bestY = { snapped: t + c.offset, guide: t };
      }
    }
  }

  return {
    x: bestX ? bestX.snapped : candidateX,
    y: bestY ? bestY.snapped : candidateY,
    guides: {
      x: bestX ? [bestX.guide] : [],
      y: bestY ? [bestY.guide] : [],
    },
  };
}

export function createOverlayItem(kind, assets = [], pagePalette = [], existingCount = 0) {
  const id = `ov-${Date.now()}-${Math.floor(Math.random() * 999)}`;
  const shift = ((existingCount % 5) - 2) * 0.035;
  const accent = pagePalette?.[0] || '#d47c54';
  const defAsset = assets[existingCount % Math.max(1, assets.length)]?.id || 'sample-brand';

  if (kind === 'palette') {
    return {
      id, type: 'palette', x: 0.5, y: 0.84 + shift * 0.4, w: 0.42, h: 0.11,
      rotation: 0, radius: 12, shadow: 55, opacity: 100, locked: false,
    };
  }
  if (kind === 'phone') {
    return {
      id, type: 'image', frame: 'phone', assetId: defAsset,
      x: 0.5 + shift, y: 0.5 + shift, w: 0.2, h: 0.62,
      rotation: 0, radius: 18, shadow: 85, opacity: 100, borderWidth: 0, fit: 'cover', locked: false,
    };
  }
  if (['card', 'ig-post', 'browser', 'poster'].includes(kind)) {
    return {
      id, type: 'image', frame: kind, assetId: defAsset,
      x: 0.5 + shift, y: 0.5 + shift,
      w: kind === 'ig-post' ? 0.27 : (kind === 'poster' ? 0.26 : 0.34),
      h: kind === 'ig-post' ? 0.48 : (kind === 'poster' ? 0.46 : 0.4),
      rotation: 0, radius: 14, shadow: 75, opacity: 100,
      borderWidth: kind === 'poster' ? 0 : 1, borderColor: 'rgba(255,255,255,0.2)',
      fit: 'cover', locked: false,
    };
  }
  if (kind === 'badge') {
    return {
      id, type: 'badge', text: 'CASE STUDY', font: 'mono', fontSize: 18, fontWeight: 700,
      letterSpacing: 2, color: '#ffffff', bgColor: accent, radius: 99,
      x: 0.18 + shift, y: 0.12 + shift, w: 0.18, h: 0.065, rotation: 0, opacity: 100, shadow: 45, locked: false,
    };
  }
  if (kind === 'divider') {
    return {
      id, type: 'divider', color: '#ffffff', thickness: 2, vertical: false,
      x: 0.5, y: 0.84 + shift, w: 0.62, h: 0.03, rotation: 0, opacity: 45, shadow: 0, locked: false,
    };
  }
  if (kind === 'shape') {
    return {
      id, type: 'shape', glass: true, bgColor: '#ffffff', borderColor: '#ffffff', borderWidth: 1.5,
      radius: 20, x: 0.5 + shift, y: 0.5 + shift, w: 0.34, h: 0.24, rotation: 0, opacity: 82, shadow: 50, locked: false,
    };
  }
  if (kind === 'watermark') {
    return {
      id, type: 'watermark', assetId: defAsset, fit: 'contain',
      x: 0.88, y: 0.12, w: 0.12, h: 0.12, rotation: 0, radius: 10, opacity: 85, shadow: 0, locked: false,
    };
  }
  // Rich text block
  return {
    id, type: 'text', text: 'New Headline', font: 'serif', fontSize: 44, fontWeight: 600,
    letterSpacing: 0, align: 'center', color: '#f3f2ee', bgMode: 'none', bgColor: '#141416',
    x: 0.5 + shift, y: 0.14 + shift, w: 0.44, h: 0.11, rotation: 0, opacity: 100, shadow: 0, locked: false,
  };
}
