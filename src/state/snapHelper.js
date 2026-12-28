// Magnetic edge, center, margin, equal-spacing (px), and size snapping across all cards & elements
const SNAP_THRESHOLD = 0.014;
const SIZE_SNAP_THRESHOLD = 0.016;
const NEARBY_GAP_MAX = 0.28;

export function computeSizeSnap(candW, candH, otherTargets, activeId, docW = 1920, docH = 1080, opts = {}) {
  if (opts.bypass) {
    return { w: candW, h: candH, sizes: [], sizeBadge: `${Math.round(candW * docW)} × ${Math.round(candH * docH)} px` };
  }
  const others = (otherTargets || []).filter((o) => o && o.id !== activeId);
  let outW = candW;
  let outH = candH;
  let bestW = null;
  let bestDW = SIZE_SNAP_THRESHOLD;
  let bestH = null;
  let bestDH = SIZE_SNAP_THRESHOLD;

  others.forEach((o) => {
    const ow = o.w ?? 0;
    const oh = o.h ?? 0;
    if (ow > 0.02) {
      const dw = Math.abs(candW - ow);
      if (dw < bestDW) {
        bestDW = dw;
        bestW = o;
      }
    }
    if (oh > 0.02) {
      const dh = Math.abs(candH - oh);
      if (dh < bestDH) {
        bestDH = dh;
        bestH = o;
      }
    }
  });

  const sizes = [];
  if (bestW) {
    outW = bestW.w;
    sizes.push({
      axis: 'w',
      target: bestW,
      px: Math.round(outW * docW),
      isPrevPage: Boolean(bestW.isPrevPage),
      pageLabel: bestW.pageLabel || '',
    });
  }
  if (bestH) {
    outH = bestH.h;
    sizes.push({
      axis: 'h',
      target: bestH,
      px: Math.round(outH * docH),
      isPrevPage: Boolean(bestH.isPrevPage),
      pageLabel: bestH.pageLabel || '',
    });
  }

  const prevSize = sizes.find((s) => s.isPrevPage);
  const dimText = `${Math.round(outW * docW)} × ${Math.round(outH * docH)} px`;

  return {
    w: outW,
    h: outH,
    matchedW: bestW,
    matchedH: bestH,
    sizes,
    sizeBadge: prevSize ? `↑ ${prevSize.pageLabel || 'P1'} · ${dimText}` : dimText,
  };
}

export function computeSnap(candidateX, candidateY, elW, elH, otherTargets, activeId, opts = {}) {
  if (opts.bypass) {
    return { x: candidateX, y: candidateY, guides: null };
  }
  const threshold = opts.threshold || SNAP_THRESHOLD;
  const docW = opts.docW || 1920;
  const docH = opts.docH || 1080;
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
    const isPrevPage = Boolean(other.isPrevPage);
    const pageLabel = other.pageLabel || '';
    const targetBox = isPrevPage ? { id: other.id, x: ox, y: oy, w: ow * 2, h: oh * 2, pageLabel } : null;
    xTargets.push(
      { pos: minX, from: minY, to: maxY, isCenter: false, edge: 'L', targetId: other.id, isPrevPage, pageLabel, targetBox },
      { pos: ox, from: minY, to: maxY, isCenter: false, edge: 'C', targetId: other.id, isPrevPage, pageLabel, targetBox },
      { pos: maxX, from: minY, to: maxY, isCenter: false, edge: 'R', targetId: other.id, isPrevPage, pageLabel, targetBox },
    );
    yTargets.push(
      { pos: minY, from: minX, to: maxX, isCenter: false, edge: 'T', targetId: other.id, isPrevPage, pageLabel, targetBox },
      { pos: oy, from: minX, to: maxX, isCenter: false, edge: 'M', targetId: other.id, isPrevPage, pageLabel, targetBox },
      { pos: maxY, from: minX, to: maxX, isCenter: false, edge: 'B', targetId: other.id, isPrevPage, pageLabel, targetBox },
    );
  });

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

  let outX = bestX ? bestX.snapped : candidateX;
  let outY = bestY ? bestY.snapped : candidateY;
  let cLeft = outX - halfW;
  let cRight = outX + halfW;
  let cTop = outY - halfH;
  let cBot = outY + halfH;

  const xGuides = [];
  const yGuides = [];
  const gaps = [];
  const ghostsMap = new Map();

  if (bestX) {
    const t = bestX.target;
    const isCanvasLine = Boolean(t.isCenter || t.isMargin);
    if (t.isPrevPage && t.targetBox) ghostsMap.set(t.targetBox.id, t.targetBox);
    xGuides.push({
      pos: t.pos,
      from: (isCanvasLine || t.isPrevPage) ? 0 : Math.max(0, Math.min(t.from, cTop) - 0.02),
      to: (isCanvasLine || t.isPrevPage) ? 1 : Math.min(1, Math.max(t.to, cBot) + 0.02),
      isCanvasLine,
      isPrevPage: Boolean(t.isPrevPage),
      pageLabel: t.pageLabel || '',
      isCenter: Boolean(t.isCenter),
      label: t.isCenter ? 'C' : '',
    });
  }
  if (bestY) {
    const t = bestY.target;
    const isCanvasLine = Boolean(t.isCenter || t.isMargin);
    if (t.isPrevPage && t.targetBox) ghostsMap.set(t.targetBox.id, t.targetBox);
    yGuides.push({
      pos: t.pos,
      from: (isCanvasLine || t.isPrevPage) ? 0 : Math.max(0, Math.min(t.from, cLeft) - 0.02),
      to: (isCanvasLine || t.isPrevPage) ? 1 : Math.min(1, Math.max(t.to, cRight) + 0.02),
      isCanvasLine,
      isPrevPage: Boolean(t.isPrevPage),
      pageLabel: t.pageLabel || '',
      isCenter: Boolean(t.isCenter),
      label: t.isCenter ? 'C' : '',
    });
  }

  // Only measure card-to-card spacing against siblings on the SAME page
  const samePageOthers = others.filter((o) => !o.isPrevPage);

  // Gather existing pairwise horizontal & vertical gaps among sibling cards for pattern matching
  const refHGaps = [];
  const refVGaps = [];
  for (let i = 0; i < samePageOthers.length; i++) {
    const a = samePageOthers[i];
    const ax1 = (a.x ?? 0.5) - (a.w ?? 0.28) / 2;
    const ax2 = (a.x ?? 0.5) + (a.w ?? 0.28) / 2;
    const ay1 = (a.y ?? 0.5) - (a.h ?? 0.12) / 2;
    const ay2 = (a.y ?? 0.5) + (a.h ?? 0.12) / 2;
    for (let j = i + 1; j < samePageOthers.length; j++) {
      const b = samePageOthers[j];
      const bx1 = (b.x ?? 0.5) - (b.w ?? 0.28) / 2;
      const bx2 = (b.x ?? 0.5) + (b.w ?? 0.28) / 2;
      const by1 = (b.y ?? 0.5) - (b.h ?? 0.12) / 2;
      const by2 = (b.y ?? 0.5) + (b.h ?? 0.12) / 2;
      if (Math.min(ay2, by2) - Math.max(ay1, by1) > -0.02) {
        const g = bx1 >= ax2 ? bx1 - ax2 : (ax1 >= bx2 ? ax1 - bx2 : -1);
        if (g > 0.008 && g < 0.35) {
          const left = bx1 >= ax2 ? { x2: ax2, y: (Math.max(ay1, by1) + Math.min(ay2, by2)) / 2 } : { x2: bx2, y: (Math.max(ay1, by1) + Math.min(ay2, by2)) / 2 };
          const right = bx1 >= ax2 ? bx1 : ax1;
          refHGaps.push({ size: g, x1: left.x2, x2: right, pos: left.y });
        }
      }
      if (Math.min(ax2, bx2) - Math.max(ax1, bx1) > -0.02) {
        const g = by1 >= ay2 ? by1 - ay2 : (ay1 >= by2 ? ay1 - by2 : -1);
        if (g > 0.008 && g < 0.35) {
          const top = by1 >= ay2 ? { y2: ay2, x: (Math.max(ax1, bx1) + Math.min(ax2, bx2)) / 2 } : { y2: by2, x: (Math.max(ax1, bx1) + Math.min(ax2, bx2)) / 2 };
          const bot = by1 >= ay2 ? by1 : ay1;
          refVGaps.push({ size: g, y1: top.y2, y2: bot, pos: top.x });
        }
      }
    }
  }

  // Horizontal neighbor spacing (midpoint equal gap + pairwise match + live px readout)
  const hNeighbors = samePageOthers.filter((o) => {
    const oh = (o.h ?? 0.12) / 2;
    const oTop = (o.y ?? 0.5) - oh;
    const oBot = (o.y ?? 0.5) + oh;
    return Math.min(cBot, oBot) - Math.max(cTop, oTop) > -0.02;
  }).sort((a, b) => (a.x ?? 0.5) - (b.x ?? 0.5));

  const leftOf = hNeighbors.filter((o) => (o.x ?? 0.5) + (o.w ?? 0.28) / 2 <= cLeft + 0.008);
  const rightOf = hNeighbors.filter((o) => (o.x ?? 0.5) - (o.w ?? 0.28) / 2 >= cRight - 0.008);
  const nearestL = leftOf.length ? leftOf[leftOf.length - 1] : null;
  const nearestR = rightOf.length ? rightOf[0] : null;

  let matchedEqualH = false;
  if (nearestL && nearestR) {
    const lRight = (nearestL.x ?? 0.5) + (nearestL.w ?? 0.28) / 2;
    const rLeft = (nearestR.x ?? 0.5) - (nearestR.w ?? 0.28) / 2;
    const idealCenter = (lRight + rLeft) / 2;
    const gap = idealCenter - halfW - lRight;
    if (gap > 0.006 && Math.abs(outX - idealCenter) < threshold) {
      outX = idealCenter;
      cLeft = outX - halfW;
      cRight = outX + halfW;
      matchedEqualH = true;
      const pxStr = `${Math.round(gap * docW)}px`;
      gaps.push(
        { axis: 'x', x1: lRight, x2: cLeft, pos: outY, equal: true, label: pxStr },
        { axis: 'x', x1: cRight, x2: rLeft, pos: outY, equal: true, label: pxStr },
      );
    }
  }

  // Pairwise horizontal spacing snap (e.g. matching an existing A–B gap)
  if (!matchedEqualH && refHGaps.length) {
    for (const ref of refHGaps) {
      if (nearestL) {
        const lRight = (nearestL.x ?? 0.5) + (nearestL.w ?? 0.28) / 2;
        const targetLeft = lRight + ref.size;
        if (Math.abs(cLeft - targetLeft) < threshold) {
          outX = targetLeft + halfW;
          cLeft = outX - halfW;
          cRight = outX + halfW;
          matchedEqualH = true;
          const pxStr = `${Math.round(ref.size * docW)}px`;
          gaps.push(
            { axis: 'x', x1: ref.x1, x2: ref.x2, pos: ref.pos, equal: true, label: pxStr },
            { axis: 'x', x1: lRight, x2: cLeft, pos: outY, equal: true, label: pxStr },
          );
          break;
        }
      }
      if (nearestR) {
        const rLeft = (nearestR.x ?? 0.5) - (nearestR.w ?? 0.28) / 2;
        const targetRight = rLeft - ref.size;
        if (Math.abs(cRight - targetRight) < threshold) {
          outX = targetRight - halfW;
          cLeft = outX - halfW;
          cRight = outX + halfW;
          matchedEqualH = true;
          const pxStr = `${Math.round(ref.size * docW)}px`;
          gaps.push(
            { axis: 'x', x1: ref.x1, x2: ref.x2, pos: ref.pos, equal: true, label: pxStr },
            { axis: 'x', x1: cRight, x2: rLeft, pos: outY, equal: true, label: pxStr },
          );
          break;
        }
      }
    }
  }

  // Always show nearby card spacing in px even when not equal-matched!
  if (!matchedEqualH) {
    if (nearestL) {
      const lRight = (nearestL.x ?? 0.5) + (nearestL.w ?? 0.28) / 2;
      const g = cLeft - lRight;
      if (g > 0.006 && g < NEARBY_GAP_MAX) {
        const yMid = (Math.max(cTop, (nearestL.y ?? 0.5) - (nearestL.h ?? 0.12) / 2) + Math.min(cBot, (nearestL.y ?? 0.5) + (nearestL.h ?? 0.12) / 2)) / 2;
        gaps.push({ axis: 'x', x1: lRight, x2: cLeft, pos: Math.max(0.04, Math.min(0.96, yMid)), equal: false, label: `${Math.round(g * docW)}px` });
      }
    }
    if (nearestR) {
      const rLeft = (nearestR.x ?? 0.5) - (nearestR.w ?? 0.28) / 2;
      const g = rLeft - cRight;
      if (g > 0.006 && g < NEARBY_GAP_MAX) {
        const yMid = (Math.max(cTop, (nearestR.y ?? 0.5) - (nearestR.h ?? 0.12) / 2) + Math.min(cBot, (nearestR.y ?? 0.5) + (nearestR.h ?? 0.12) / 2)) / 2;
        gaps.push({ axis: 'x', x1: cRight, x2: rLeft, pos: Math.max(0.04, Math.min(0.96, yMid)), equal: false, label: `${Math.round(g * docW)}px` });
      }
    }
  }

  // Vertical neighbor spacing (midpoint equal gap + pairwise match + live px readout)
  const vNeighbors = samePageOthers.filter((o) => {
    const ow = (o.w ?? 0.28) / 2;
    const oLeft = (o.x ?? 0.5) - ow;
    const oRight = (o.x ?? 0.5) + ow;
    return Math.min(cRight, oRight) - Math.max(cLeft, oLeft) > -0.02;
  }).sort((a, b) => (a.y ?? 0.5) - (b.y ?? 0.5));

  const above = vNeighbors.filter((o) => (o.y ?? 0.5) + (o.h ?? 0.12) / 2 <= cTop + 0.008);
  const below = vNeighbors.filter((o) => (o.y ?? 0.5) - (o.h ?? 0.12) / 2 >= cBot - 0.008);
  const nearestA = above.length ? above[above.length - 1] : null;
  const nearestB = below.length ? below[0] : null;

  let matchedEqualV = false;
  if (nearestA && nearestB) {
    const aBot = (nearestA.y ?? 0.5) + (nearestA.h ?? 0.12) / 2;
    const bTop = (nearestB.y ?? 0.5) - (nearestB.h ?? 0.12) / 2;
    const idealCenterY = (aBot + bTop) / 2;
    const gap = idealCenterY - halfH - aBot;
    if (gap > 0.006 && Math.abs(outY - idealCenterY) < threshold) {
      outY = idealCenterY;
      cTop = outY - halfH;
      cBot = outY + halfH;
      matchedEqualV = true;
      const pxStr = `${Math.round(gap * docH)}px`;
      gaps.push(
        { axis: 'y', y1: aBot, y2: cTop, pos: outX, equal: true, label: pxStr },
        { axis: 'y', y1: cBot, y2: bTop, pos: outX, equal: true, label: pxStr },
      );
    }
  }

  if (!matchedEqualV && refVGaps.length) {
    for (const ref of refVGaps) {
      if (nearestA) {
        const aBot = (nearestA.y ?? 0.5) + (nearestA.h ?? 0.12) / 2;
        const targetTop = aBot + ref.size;
        if (Math.abs(cTop - targetTop) < threshold) {
          outY = targetTop + halfH;
          cTop = outY - halfH;
          cBot = outY + halfH;
          matchedEqualV = true;
          const pxStr = `${Math.round(ref.size * docH)}px`;
          gaps.push(
            { axis: 'y', y1: ref.y1, y2: ref.y2, pos: ref.pos, equal: true, label: pxStr },
            { axis: 'y', y1: aBot, y2: cTop, pos: outX, equal: true, label: pxStr },
          );
          break;
        }
      }
      if (nearestB) {
        const bTop = (nearestB.y ?? 0.5) - (nearestB.h ?? 0.12) / 2;
        const targetBot = bTop - ref.size;
        if (Math.abs(cBot - targetBot) < threshold) {
          outY = targetBot - halfH;
          cTop = outY - halfH;
          cBot = outY + halfH;
          matchedEqualV = true;
          const pxStr = `${Math.round(ref.size * docH)}px`;
          gaps.push(
            { axis: 'y', y1: ref.y1, y2: ref.y2, pos: ref.pos, equal: true, label: pxStr },
            { axis: 'y', y1: cBot, y2: bTop, pos: outX, equal: true, label: pxStr },
          );
          break;
        }
      }
    }
  }

  if (!matchedEqualV) {
    if (nearestA) {
      const aBot = (nearestA.y ?? 0.5) + (nearestA.h ?? 0.12) / 2;
      const g = cTop - aBot;
      if (g > 0.006 && g < NEARBY_GAP_MAX) {
        const xMid = (Math.max(cLeft, (nearestA.x ?? 0.5) - (nearestA.w ?? 0.28) / 2) + Math.min(cRight, (nearestA.x ?? 0.5) + (nearestA.w ?? 0.28) / 2)) / 2;
        gaps.push({ axis: 'y', y1: aBot, y2: cTop, pos: Math.max(0.04, Math.min(0.96, xMid)), equal: false, label: `${Math.round(g * docH)}px` });
      }
    }
    if (nearestB) {
      const bTop = (nearestB.y ?? 0.5) - (nearestB.h ?? 0.12) / 2;
      const g = bTop - cBot;
      if (g > 0.006 && g < NEARBY_GAP_MAX) {
        const xMid = (Math.max(cLeft, (nearestB.x ?? 0.5) - (nearestB.w ?? 0.28) / 2) + Math.min(cRight, (nearestB.x ?? 0.5) + (nearestB.w ?? 0.28) / 2)) / 2;
        gaps.push({ axis: 'y', y1: cBot, y2: bTop, pos: Math.max(0.04, Math.min(0.96, xMid)), equal: false, label: `${Math.round(g * docH)}px` });
      }
    }
  }

  const ghosts = Array.from(ghostsMap.values());
  const hasGuides = xGuides.length > 0 || yGuides.length > 0 || gaps.length > 0 || ghosts.length > 0;
  return {
    x: outX,
    y: outY,
    guides: hasGuides ? { x: xGuides, y: yGuides, gaps, ghosts } : null,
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
