// Magnetic edge, center, margin & equal-spacing snap calculator across all cards & elements
const SNAP_THRESHOLD = 0.014;

export function computeSnap(candidateX, candidateY, elW, elH, otherTargets, activeId, opts = {}) {
  if (opts.bypass) {
    return { x: candidateX, y: candidateY, guides: null };
  }
  const threshold = opts.threshold || SNAP_THRESHOLD;
  const halfW = elW / 2;
  const halfH = elH / 2;
  const others = (otherTargets || []).filter((o) => o && o.id !== activeId);

  const xTargets = [
    { pos: 0.05, from: 0, to: 1, isMargin: true, isCenter: false },
    { pos: 0.5, from: 0, to: 1, isMargin: false, isCenter: true },
    { pos: 0.95, from: 0, to: 1, isMargin: true, isCenter: false },
  ];
  const yTargets = [
    { pos: 0.05, from: 0, to: 1, isMargin: true, isCenter: false },
    { pos: 0.5, from: 0, to: 1, isMargin: false, isCenter: true },
    { pos: 0.95, from: 0, to: 1, isMargin: true, isCenter: false },
  ];

  others.forEach((other) => {
    const ow = (other.w ?? 0.28) / 2;
    const oh = (other.h ?? 0.12) / 2;
    const ox = other.x ?? 0.5;
    const oy = other.y ?? 0.5;
    const minY = oy - oh;
    const maxY = oy + oh;
    const minX = ox - ow;
    const maxX = ox + ow;
    xTargets.push(
      { pos: minX, from: minY, to: maxY, isCenter: false, edge: 'L', targetId: other.id },
      { pos: ox, from: minY, to: maxY, isCenter: false, edge: 'C', targetId: other.id },
      { pos: maxX, from: minY, to: maxY, isCenter: false, edge: 'R', targetId: other.id },
    );
    yTargets.push(
      { pos: minY, from: minX, to: maxX, isCenter: false, edge: 'T', targetId: other.id },
      { pos: oy, from: minX, to: maxX, isCenter: false, edge: 'M', targetId: other.id },
      { pos: maxY, from: minX, to: maxX, isCenter: false, edge: 'B', targetId: other.id },
    );
  });

  // Candidate edges/centers relative to candidate center
  const candXs = [
    { offset: 0, val: candidateX, kind: 'C' },
    { offset: halfW, val: candidateX - halfW, kind: 'L' },
    { offset: -halfW, val: candidateX + halfW, kind: 'R' },
  ];
  const candYs = [
    { offset: 0, val: candidateY, kind: 'M' },
    { offset: halfH, val: candidateY - halfH, kind: 'T' },
    { offset: -halfH, val: candidateY + halfH, kind: 'B' },
  ];

  let bestX = null;
  let bestDx = threshold;
  for (const c of candXs) {
    for (const t of xTargets) {
      const diff = Math.abs(c.val - t.pos);
      if (diff < bestDx) {
        bestDx = diff;
        bestX = { snapped: t.pos + c.offset, target: t, candKind: c.kind };
      }
    }
  }

  let bestY = null;
  let bestDy = threshold;
  for (const c of candYs) {
    for (const t of yTargets) {
      const diff = Math.abs(c.val - t.pos);
      if (diff < bestDy) {
        bestDy = diff;
        bestY = { snapped: t.pos + c.offset, target: t, candKind: c.kind };
      }
    }
  }

  const finalX = bestX ? bestX.snapped : candidateX;
  const finalY = bestY ? bestY.snapped : candidateY;
  const cLeft = finalX - halfW;
  const cRight = finalX + halfW;
  const cTop = finalY - halfH;
  const cBot = finalY + halfH;

  const xGuides = [];
  const yGuides = [];
  const gaps = [];

  if (bestX) {
    const t = bestX.target;
    const isCanvasLine = Boolean(t.isCenter || t.isMargin);
    xGuides.push({
      pos: t.pos,
      from: isCanvasLine ? 0 : Math.max(0, Math.min(t.from, cTop) - 0.02),
      to: isCanvasLine ? 1 : Math.min(1, Math.max(t.to, cBot) + 0.02),
      isCanvasLine,
      isCenter: Boolean(t.isCenter),
      label: t.isCenter ? 'C' : '',
    });
  }
  if (bestY) {
    const t = bestY.target;
    const isCanvasLine = Boolean(t.isCenter || t.isMargin);
    yGuides.push({
      pos: t.pos,
      from: isCanvasLine ? 0 : Math.max(0, Math.min(t.from, cLeft) - 0.02),
      to: isCanvasLine ? 1 : Math.min(1, Math.max(t.to, cRight) + 0.02),
      isCanvasLine,
      isCenter: Boolean(t.isCenter),
      label: t.isCenter ? 'C' : '',
    });
  }

  // Equal horizontal gap detection between two neighbors overlapping vertically
  const hNeighbors = others.filter((o) => {
    const oh = (o.h ?? 0.12) / 2;
    const oTop = (o.y ?? 0.5) - oh;
    const oBot = (o.y ?? 0.5) + oh;
    return Math.min(cBot, oBot) - Math.max(cTop, oTop) > -0.02;
  }).sort((a, b) => (a.x ?? 0.5) - (b.x ?? 0.5));

  const leftOf = hNeighbors.filter((o) => (o.x ?? 0.5) + (o.w ?? 0.28) / 2 < cLeft + 0.01);
  const rightOf = hNeighbors.filter((o) => (o.x ?? 0.5) - (o.w ?? 0.28) / 2 > cRight - 0.01);
  let snappedGapX = finalX;
  if (leftOf.length && rightOf.length) {
    const L = leftOf[leftOf.length - 1];
    const R = rightOf[0];
    const lRight = (L.x ?? 0.5) + (L.w ?? 0.28) / 2;
    const rLeft = (R.x ?? 0.5) - (R.w ?? 0.28) / 2;
    const idealCenter = (lRight + rLeft) / 2;
    const gap = idealCenter - halfW - lRight;
    if (gap > 0.008 && Math.abs(finalX - idealCenter) < threshold) {
      snappedGapX = idealCenter;
      gaps.push(
        { axis: 'x', x1: lRight, x2: idealCenter - halfW, pos: finalY },
        { axis: 'x', x1: idealCenter + halfW, x2: rLeft, pos: finalY },
      );
    }
  }

  // Equal vertical gap detection between two neighbors overlapping horizontally
  const vNeighbors = others.filter((o) => {
    const ow = (o.w ?? 0.28) / 2;
    const oLeft = (o.x ?? 0.5) - ow;
    const oRight = (o.x ?? 0.5) + ow;
    return Math.min(cRight, oRight) - Math.max(cLeft, oLeft) > -0.02;
  }).sort((a, b) => (a.y ?? 0.5) - (b.y ?? 0.5));

  const above = vNeighbors.filter((o) => (o.y ?? 0.5) + (o.h ?? 0.12) / 2 < cTop + 0.01);
  const below = vNeighbors.filter((o) => (o.y ?? 0.5) - (o.h ?? 0.12) / 2 > cBot - 0.01);
  let snappedGapY = finalY;
  if (above.length && below.length) {
    const A = above[above.length - 1];
    const B = below[0];
    const aBot = (A.y ?? 0.5) + (A.h ?? 0.12) / 2;
    const bTop = (B.y ?? 0.5) - (B.h ?? 0.12) / 2;
    const idealCenterY = (aBot + bTop) / 2;
    const gap = idealCenterY - halfH - aBot;
    if (gap > 0.008 && Math.abs(finalY - idealCenterY) < threshold) {
      snappedGapY = idealCenterY;
      gaps.push(
        { axis: 'y', y1: aBot, y2: idealCenterY - halfH, pos: snappedGapX },
        { axis: 'y', y1: idealCenterY + halfH, y2: bTop, pos: snappedGapX },
      );
    }
  }

  const outX = snappedGapX;
  const outY = snappedGapY;
  const hasGuides = xGuides.length > 0 || yGuides.length > 0 || gaps.length > 0;

  return {
    x: outX,
    y: outY,
    guides: hasGuides ? { x: xGuides, y: yGuides, gaps } : null,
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
