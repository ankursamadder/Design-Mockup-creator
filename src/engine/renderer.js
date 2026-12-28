/* ============================================================================
   STAGE — High-Precision Canvas Mockup & Showcase Renderer
   ============================================================================ */

window.StageRenderer = (() => {
  let grainCanvas = null;
  let grainPatternCache = new WeakMap();
  const goboCache = new Map();
  const backdropCache = new Map();
  const edgeColorCache = new WeakMap();
  const hitBoxesByCanvas = new WeakMap();
  const slotFramesByCanvas = new WeakMap();
  let activeDraft = false;
  let activeExport = false;
  let activeShadowStyle = 'ambient';
  let activeShadowColor = '#0a0908';
  let activeShadowAngle = 135;
  let recordingHits = false;
  let lastSlotHits = [];
  let lastSlotFrames = [];

  function registerSlotHit(ctx, slotId, x, y, w, h) {
    if (!recordingHits || !slotId) return;
    lastSlotHits.push({
      slotId,
      matrix: ctx.getTransform(),
      x, y, w, h,
    });
  }

  function registerSlotFrame(ctx, slotId, x, y, w, h) {
    if (!recordingHits || !slotId) return;
    lastSlotFrames.push({
      slotId,
      matrix: ctx.getTransform(),
      x, y, w, h,
    });
  }

  function hitTestSlot(canvasOrNormX, normXOrY, normYOrW, canvasWOrH, maybeH) {
    // Support both hitTestSlot(canvas, normX, normY) and legacy hitTestSlot(normX, normY, w, h)
    let hits = lastSlotHits;
    let normX; let normY; let canvasW; let canvasH;
    if (canvasOrNormX && typeof canvasOrNormX === 'object' && canvasOrNormX.width) {
      hits = hitBoxesByCanvas.get(canvasOrNormX) || [];
      normX = normXOrY;
      normY = normYOrW;
      canvasW = canvasOrNormX.width;
      canvasH = canvasOrNormX.height;
    } else {
      normX = canvasOrNormX;
      normY = normXOrY;
      canvasW = normYOrW;
      canvasH = canvasWOrH;
    }
    const px = normX * canvasW;
    const py = normY * canvasH;
    for (let i = hits.length - 1; i >= 0; i--) {
      const box = hits[i];
      try {
        const inv = box.matrix.inverse();
        const pt = inv.transformPoint(new DOMPoint(px, py));
        if (pt.x >= box.x && pt.x <= box.x + box.w && pt.y >= box.y && pt.y <= box.y + box.h) {
          return { slotId: box.slotId, box };
        }
      } catch {
        // Skip degenerate matrix
      }
    }
    return null;
  }

  function getSlotBoxesNorm(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return [];
    const hits = hitBoxesByCanvas.get(canvas) || [];
    const bySlot = new Map();
    const cw = canvas.width;
    const ch = canvas.height;
    for (let i = 0; i < hits.length; i++) {
      const box = hits[i];
      if (!box?.slotId || !box.matrix) continue;
      const pts = [
        box.matrix.transformPoint(new DOMPoint(box.x, box.y)),
        box.matrix.transformPoint(new DOMPoint(box.x + box.w, box.y)),
        box.matrix.transformPoint(new DOMPoint(box.x + box.w, box.y + box.h)),
        box.matrix.transformPoint(new DOMPoint(box.x, box.y + box.h)),
      ];
      let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
      for (const p of pts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const prev = bySlot.get(box.slotId);
      if (prev) {
        prev.minX = Math.min(prev.minX, minX);
        prev.maxX = Math.max(prev.maxX, maxX);
        prev.minY = Math.min(prev.minY, minY);
        prev.maxY = Math.max(prev.maxY, maxY);
      } else {
        bySlot.set(box.slotId, { minX, maxX, minY, maxY });
      }
    }
    const out = [];
    bySlot.forEach((b, slotId) => {
      const w = (b.maxX - b.minX) / cw;
      const h = (b.maxY - b.minY) / ch;
      if (w > 0.005 && h > 0.005) {
        out.push({
          id: `slot:${slotId}`,
          slotId,
          x: ((b.minX + b.maxX) / 2) / cw,
          y: ((b.minY + b.maxY) / 2) / ch,
          w,
          h,
        });
      }
    });
    return out;
  }

  function getSlotExactBoxNorm(canvas, slotId) {
    if (!canvas || !canvas.width || !canvas.height || !slotId) return null;
    const cw = canvas.width;
    const ch = canvas.height;
    const frames = slotFramesByCanvas.get(canvas) || [];
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if (f.slotId !== slotId || !f.matrix) continue;
      const m = f.matrix;
      const center = m.transformPoint(new DOMPoint(f.x + f.w / 2, f.y + f.h / 2));
      const scaleX = Math.hypot(m.a, m.b);
      const scaleY = Math.hypot(m.c, m.d);
      const normW = (f.w * scaleX) / cw;
      const normH = (f.h * scaleY) / ch;
      if (normW > 0.005 && normH > 0.005) {
        const rotation = Math.round(((Math.atan2(m.b, m.a) * 180) / Math.PI) * 10) / 10;
        return {
          id: `slot:${slotId}`,
          slotId,
          x: center.x / cw,
          y: center.y / ch,
          w: normW,
          h: normH,
          rotation,
        };
      }
    }
    // Fallback to hit box (extract unrotated size from matrix if single hit box)
    const hits = hitBoxesByCanvas.get(canvas) || [];
    for (let i = hits.length - 1; i >= 0; i--) {
      const b = hits[i];
      if (b.slotId !== slotId || !b.matrix) continue;
      const m = b.matrix;
      const center = m.transformPoint(new DOMPoint(b.x + b.w / 2, b.y + b.h / 2));
      const normW = (b.w * Math.hypot(m.a, m.b)) / cw;
      const normH = (b.h * Math.hypot(m.c, m.d)) / ch;
      if (normW > 0.005 && normH > 0.005) {
        const rotation = Math.round(((Math.atan2(m.b, m.a) * 180) / Math.PI) * 10) / 10;
        return {
          id: `slot:${slotId}`,
          slotId,
          x: center.x / cw,
          y: center.y / ch,
          w: normW,
          h: normH,
          rotation,
        };
      }
    }
    return null;
  }

  function getAllSlotExactBoxesNorm(canvas) {
    if (!canvas || !canvas.width || !canvas.height) return [];
    const cw = canvas.width;
    const ch = canvas.height;
    const seen = new Set();
    const out = [];
    const frames = slotFramesByCanvas.get(canvas) || [];
    for (let i = frames.length - 1; i >= 0; i--) {
      const f = frames[i];
      if (!f?.slotId || !f.matrix || seen.has(f.slotId)) continue;
      seen.add(f.slotId);
      const m = f.matrix;
      const center = m.transformPoint(new DOMPoint(f.x + f.w / 2, f.y + f.h / 2));
      const normW = (f.w * Math.hypot(m.a, m.b)) / cw;
      const normH = (f.h * Math.hypot(m.c, m.d)) / ch;
      if (normW > 0.005 && normH > 0.005) {
        out.push({
          id: `slot:${f.slotId}`,
          slotId: f.slotId,
          x: center.x / cw,
          y: center.y / ch,
          w: normW,
          h: normH,
        });
      }
    }
    if (!out.length) return getSlotBoxesNorm(canvas);
    return out;
  }

  function sampleEdgeColor(img) {
    if (!img || !img.complete || !img.naturalWidth) return '#1e1e20';
    if (edgeColorCache.has(img)) return edgeColorCache.get(img);
    try {
      const s = 16;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, s, s);
      const d = ctx.getImageData(0, 0, s, s).data;
      let r = 0; let g = 0; let b = 0; let count = 0;
      for (let y = 0; y < s; y++) {
        for (let x = 0; x < s; x++) {
          if (x === 0 || x === s - 1 || y === 0 || y === s - 1) {
            const idx = (y * s + x) * 4;
            if (d[idx + 3] > 180) {
              r += d[idx]; g += d[idx + 1]; b += d[idx + 2]; count++;
            }
          }
        }
      }
      const hex = count ? window.StagePalette.rgbToHex(r / count, g / count, b / count) : '#f3f0e8';
      edgeColorCache.set(img, hex);
      return hex;
    } catch {
      return '#f3f0e8';
    }
  }

  function drawSlotPolygon(ctx, box, stroke, fill, dashed = false) {
    const m = box.matrix;
    const corners = [
      new DOMPoint(box.x, box.y),
      new DOMPoint(box.x + box.w, box.y),
      new DOMPoint(box.x + box.w, box.y + box.h),
      new DOMPoint(box.x, box.y + box.h),
    ].map((p) => m.transformPoint(p));

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    if (dashed) ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.restore();
  }

  function getGrainCanvas() {
    if (grainCanvas) return grainCanvas;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const imgData = ctx.createImageData(size, size);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = Math.random();
      if (n > 0.5) {
        d[i] = 255; d[i + 1] = 255; d[i + 2] = 255;
        d[i + 3] = Math.round((n - 0.5) * 44);
      } else {
        d[i] = 24; d[i + 1] = 22; d[i + 2] = 20;
        d[i + 3] = Math.round((0.5 - n) * 40);
      }
    }
    ctx.putImageData(imgData, 0, 0);
    grainCanvas = c;
    return c;
  }

  function getGrainPattern(ctx) {
    let pat = grainPatternCache.get(ctx);
    if (!pat) {
      pat = ctx.createPattern(getGrainCanvas(), 'repeat');
      if (pat) grainPatternCache.set(ctx, pat);
    }
    return pat;
  }

  function getCachedGobo(gobo) {
    if (goboCache.has(gobo)) return goboCache.get(gobo);
    const gw = 384;
    const gh = 240;
    const c = document.createElement('canvas');
    c.width = gw;
    c.height = gh;
    const gctx = c.getContext('2d');

    if (gobo === 'window') {
      gctx.save();
      gctx.translate(gw * 0.15, -gh * 0.25);
      gctx.rotate(0.42);
      gctx.filter = 'blur(6px)';
      gctx.fillStyle = 'rgba(22, 20, 18, 0.22)';
      const step = gh * 0.16;
      for (let i = -2; i < 9; i++) {
        gctx.fillRect(-gw * 0.6, i * step, gw * 2.2, step * 0.42);
      }
      gctx.restore();
    } else if (gobo === 'foliage') {
      gctx.save();
      gctx.filter = 'blur(5px)';
      gctx.fillStyle = 'rgba(26, 24, 18, 0.18)';
      gctx.translate(gw * 0.08, -gh * 0.04);
      gctx.rotate(0.55);
      for (let i = 0; i < 8; i++) {
        const y = i * gh * 0.075;
        gctx.beginPath();
        gctx.ellipse(gw * 0.12 + (i % 2) * 4, y, gw * 0.26, gh * 0.024, (i - 3.5) * 0.14, 0, Math.PI * 2);
        gctx.fill();
      }
      gctx.restore();
    } else if (gobo === 'spotlight') {
      const spot = gctx.createRadialGradient(gw * 0.5, gh * 0.44, Math.min(gw, gh) * 0.12, gw * 0.5, gh * 0.48, Math.max(gw, gh) * 0.72);
      spot.addColorStop(0, 'rgba(255, 250, 240, 0.16)');
      spot.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      spot.addColorStop(1, 'rgba(10, 9, 8, 0.34)');
      gctx.fillStyle = spot;
      gctx.fillRect(0, 0, gw, gh);
    }

    goboCache.set(gobo, c);
    return c;
  }

  function roundedRect(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function applyShadow(ctx, intensity, offsetX, offsetY, blur, alphaScale = 1) {
    if (intensity <= 0) return;
    const rgb = window.StagePalette.hexToRgb(activeShadowColor || '#0a0908');
    const angRad = ((activeShadowAngle ?? 135) * Math.PI) / 180;
    const dirX = Math.cos(angRad);
    const dirY = Math.sin(angRad);
    const mag = Math.max(8, Math.abs(offsetY) * (0.55 + intensity * 0.72));
    let sx = offsetX;
    let sy = offsetY * (0.45 + intensity * 0.65);
    let rawBlur = blur * (0.45 + intensity * 0.75);
    let alpha = Math.min(0.68, intensity * 0.42 * alphaScale);

    if (activeShadowStyle === 'directional') {
      sx = dirX * mag * 1.15;
      sy = dirY * mag * 1.15;
      rawBlur *= 0.85;
    } else if (activeShadowStyle === 'warm') {
      ctx.shadowColor = `rgba(58, 36, 18, ${Math.min(0.62, intensity * 0.44 * alphaScale)})`;
      sx = dirX * mag * 0.95;
      sy = dirY * mag * 0.95;
      ctx.shadowBlur = activeExport ? rawBlur * 1.05 : (activeDraft ? Math.min(24, rawBlur * 0.65) : Math.min(48, rawBlur));
      ctx.shadowOffsetX = sx;
      ctx.shadowOffsetY = sy;
      return;
    } else if (activeShadowStyle === 'hard') {
      const dist = Math.max(8, Math.round(18 * intensity));
      sx = Math.round(dirX * dist);
      sy = Math.round(dirY * dist);
      rawBlur = 0;
      alpha = Math.min(0.85, intensity * 0.56);
    } else if (Math.abs((activeShadowAngle ?? 135) - 135) > 2) {
      sx = dirX * mag * 0.65;
      sy = dirY * mag * 0.75;
    }

    ctx.shadowColor = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    ctx.shadowBlur = activeExport
      ? rawBlur
      : (activeDraft ? Math.min(24, rawBlur * 0.65) : Math.min(48, rawBlur));
    ctx.shadowOffsetX = sx;
    ctx.shadowOffsetY = sy;
  }

  function clearShadow(ctx) {
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }

  function drawCheckerboard(ctx, w, h) {
    const tile = Math.max(16, Math.round(Math.min(w, h) / 42));
    ctx.fillStyle = '#222225';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2c2c30';
    for (let y = 0; y < h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        if (((x / tile) + (y / tile)) % 2 === 0) {
          ctx.fillRect(x, y, tile, tile);
        }
      }
    }
  }

  let currentHitSlot = null;

  /**
   * Draws an image into a rectangular slot with cover/contain/smart-fit,
   * zoom, pan, rotate 90°, flip H/V, and brightness/contrast/saturation/blur.
   */
  function drawImageInRect(ctx, img, x, y, w, h, media = {}, bgFill = '#1b1b1d') {
    if (recordingHits && currentHitSlot) {
      registerSlotHit(ctx, currentHitSlot, x, y, w, h);
    }

    const fit = media.fit || 'cover';
    const effectiveBg = fit === 'smart' && img?.complete ? sampleEdgeColor(img) : bgFill;
    ctx.fillStyle = effectiveBg;
    ctx.fillRect(x, y, w, h);

    if (!img || !img.complete || !img.naturalWidth) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, y, w, h);
      return;
    }

    const zoom = (media.zoom || 100) / 100;
    const panX = (media.panX || 0) / 100;
    const panY = (media.panY || 0) / 100;
    const rotDeg = ((media.rotate || 0) % 360 + 360) % 360;
    const swapped = rotDeg === 90 || rotDeg === 270;
    const flipX = media.flipH ? -1 : 1;
    const flipY = media.flipV ? -1 : 1;

    const iw = swapped ? img.naturalHeight : img.naturalWidth;
    const ih = swapped ? img.naturalWidth : img.naturalHeight;
    const imgRatio = iw / ih;
    const boxRatio = w / h;

    let drawW; let drawH;
    if (fit === 'contain' || fit === 'smart') {
      if (imgRatio > boxRatio) {
        drawW = w; drawH = w / imgRatio;
      } else {
        drawH = h; drawW = h * imgRatio;
      }
    } else {
      if (imgRatio > boxRatio) {
        drawH = h; drawW = h * imgRatio;
      } else {
        drawW = w; drawH = w / imgRatio;
      }
    }

    drawW *= zoom;
    drawH *= zoom;

    const maxPanX = Math.max(0, (drawW - w) / 2);
    const maxPanY = Math.max(0, (drawH - h) / 2);
    const offX = -panX * (fit === 'contain' || fit === 'smart' ? w * 0.25 : maxPanX);
    const offY = -panY * (fit === 'contain' || fit === 'smart' ? h * 0.25 : maxPanY);

    const b = media.brightness ?? 100;
    const c = media.contrast ?? 100;
    const s = media.saturation ?? 100;
    const bl = media.blur ?? 0;
    const hasFilter = b !== 100 || c !== 100 || s !== 100 || bl > 0;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = activeDraft ? 'low' : 'high';
    if (hasFilter && !activeDraft) {
      ctx.filter = `brightness(${b}%) contrast(${c}%) saturate(${s}%) blur(${bl}px)`;
    } else if (hasFilter && (b !== 100 || c !== 100 || s !== 100)) {
      ctx.filter = `brightness(${b}%) contrast(${c}%) saturate(${s}%)`;
    }

    ctx.translate(x + w / 2 + offX, y + h / 2 + offY);
    if (rotDeg) ctx.rotate((rotDeg * Math.PI) / 180);
    if (flipX !== 1 || flipY !== 1) ctx.scale(flipX, flipY);
    const rawW = swapped ? drawH : drawW;
    const rawH = swapped ? drawW : drawH;
    ctx.drawImage(img, -rawW / 2, -rawH / 2, rawW, rawH);
    ctx.restore();
  }

  function drawGlassSheen(ctx, x, y, w, h, opacity = 0.085) {
    ctx.save();
    const grad = ctx.createLinearGradient(x, y, x + w * 0.85, y + h * 0.65);
    grad.addColorStop(0, `rgba(255,255,255,${opacity * 1.15})`);
    grad.addColorStop(0.28, `rgba(255,255,255,${opacity * 0.35})`);
    grad.addColorStop(0.46, 'rgba(255,255,255,0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.03)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function drawWoodTexture(ctx, x, y, w, h, isDark) {
    ctx.save();
    ctx.globalAlpha = isDark ? 0.14 : 0.09;
    ctx.strokeStyle = isDark ? '#1a110b' : '#6c4d2e';
    const lines = 16;
    for (let i = 0; i < lines; i++) {
      const ly = y + (i / lines) * h;
      ctx.lineWidth = 1 + (i % 3) * 0.6;
      ctx.beginPath();
      ctx.moveTo(x, ly);
      ctx.bezierCurveTo(x + w * 0.3, ly + Math.sin(i * 1.7) * 5, x + w * 0.7, ly - Math.cos(i * 1.2) * 5, x + w, ly);
      ctx.stroke();
    }
    ctx.restore();
  }

  function isBackdropLight(state) {
    if (state.backdrop === 'custom-color') {
      return window.StagePalette.isLightColor(state.customBgColor);
    }
    if (state.backdrop === 'palette-gradient' && state.palette?.length) {
      const pair = window.StagePalette.buildStudioGradient(state.palette);
      return window.StagePalette.isLightColor(pair.from);
    }
    if (String(state.backdrop || '').startsWith('smart-')) {
      const schemes = window.StagePalette.getSmartBackdropSchemes(state.palette);
      const found = schemes.find((s) => s.id === state.backdrop);
      if (found) return found.isLight;
    }
    if (state.backdrop === 'custom-image') {
      return false;
    }
    const preset = window.StageTemplates.getBackdrop(state.backdrop);
    return preset ? preset.isLight : true;
  }

  function createBackdropGradient(ctx, w, h, start, end, state) {
    const mode = state.gradientType || 'linear';
    const angleDeg = state.gradientAngle ?? 135;
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    if (mode === 'radial') {
      const fx = w * (0.5 + Math.cos(rad) * 0.22);
      const fy = h * (0.5 + Math.sin(rad) * 0.22);
      const grad = ctx.createRadialGradient(fx, fy, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.82);
      grad.addColorStop(0, start);
      grad.addColorStop(1, end);
      return grad;
    }
    const halfDiag = Math.hypot(w, h) * 0.5;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const dx = Math.cos(rad) * halfDiag;
    const dy = Math.sin(rad) * halfDiag;
    const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    grad.addColorStop(0, start);
    grad.addColorStop(1, end);
    return grad;
  }

  function drawSmartBackdrop(ctx, w, h, state) {
    const schemes = window.StagePalette.getSmartBackdropSchemes(state.palette);
    const scheme = schemes.find((s) => s.id === state.backdrop) || schemes[0];
    const maxDim = Math.max(w, h);

    if (scheme.id === 'smart-mesh') {
      ctx.fillStyle = scheme.base;
      ctx.fillRect(0, 0, w, h);
      const spots = [
        [0.16, 0.22, 0.62, scheme.spots[0], 0.58],
        [0.86, 0.18, 0.58, scheme.spots[2], 0.64],
        [0.78, 0.84, 0.64, scheme.spots[3], 0.52],
        [0.24, 0.82, 0.54, scheme.spots[1], 0.46],
      ];
      spots.forEach(([px, py, rad, col, alpha]) => {
        const rgb = window.StagePalette.hexToRgb(col);
        const g = ctx.createRadialGradient(w * px, h * py, 0, w * px, h * py, maxDim * rad);
        g.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`);
        g.addColorStop(0.55, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha * 0.28})`);
        g.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      // Soft central luminous lift so mockups sit clearly above the mesh
      const lift = ctx.createRadialGradient(w * 0.5, h * 0.48, 0, w * 0.5, h * 0.5, maxDim * 0.52);
      lift.addColorStop(0, 'rgba(255,255,255,0.22)');
      lift.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = lift;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (scheme.id === 'smart-spotlight') {
      ctx.fillStyle = scheme.base;
      ctx.fillRect(0, 0, w, h);
      const key = ctx.createRadialGradient(w * 0.5, h * 0.36, 0, w * 0.5, h * 0.44, maxDim * 0.68);
      key.addColorStop(0, scheme.glow);
      key.addColorStop(0.62, scheme.base);
      key.addColorStop(1, '#08090b');
      ctx.fillStyle = key;
      ctx.fillRect(0, 0, w, h);
      // Subtle floor horizon gradient
      const floor = ctx.createLinearGradient(0, h * 0.58, 0, h);
      floor.addColorStop(0, 'rgba(255,255,255,0)');
      floor.addColorStop(0.5, 'rgba(255,255,255,0.035)');
      floor.addColorStop(1, 'rgba(0,0,0,0.26)');
      ctx.fillStyle = floor;
      ctx.fillRect(0, h * 0.58, w, h * 0.42);
      return;
    }

    if (scheme.id === 'smart-halo') {
      const g = ctx.createRadialGradient(w * 0.5, h * 0.48, maxDim * 0.04, w * 0.5, h * 0.5, maxDim * 0.72);
      g.addColorStop(0, scheme.inner);
      g.addColorStop(0.42, scheme.mid);
      g.addColorStop(1, scheme.outer);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    // smart-complementary, smart-editorial, smart-paper
    ctx.fillStyle = createBackdropGradient(ctx, w, h, scheme.from, scheme.to, state);
    ctx.fillRect(0, 0, w, h);
    const bloom = ctx.createRadialGradient(w * 0.24, h * 0.14, 0, w * 0.24, h * 0.14, maxDim * 0.76);
    bloom.addColorStop(0, scheme.id === 'smart-paper' ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.22)');
    bloom.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);
  }

  function drawBackdropRaw(ctx, w, h, state, images, isExport) {
    if (state.backdrop === 'transparent') {
      if (!isExport) {
        drawCheckerboard(ctx, w, h);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
      return;
    }

    if (String(state.backdrop || '').startsWith('smart-')) {
      drawSmartBackdrop(ctx, w, h, state);
      return;
    }

    if (state.backdrop === 'custom-image' && images.customBackdrop) {
      drawImageInRect(ctx, images.customBackdrop, 0, 0, w, h, { fit: 'cover', zoom: 100 });
      return;
    }

    if (state.backdrop === 'custom-color') {
      const base = state.customBgColor || '#e9e3d8';
      const light = window.StagePalette.isLightColor(base);
      const end = state.customBgGradient && state.customBgColor2
        ? state.customBgColor2
        : window.StagePalette.mixHex(base, '#000000', light ? 0.09 : 0.24);
      const start = state.customBgGradient && state.customBgColor2
        ? base
        : window.StagePalette.mixHex(base, '#ffffff', light ? 0.2 : 0.08);
      ctx.fillStyle = createBackdropGradient(ctx, w, h, start, end, state);
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (state.backdrop === 'palette-gradient') {
      const pair = window.StagePalette.buildStudioGradient(state.palette);
      ctx.fillStyle = createBackdropGradient(ctx, w, h, pair.from, pair.to, state);
      ctx.fillRect(0, 0, w, h);
      const glow = ctx.createRadialGradient(w * 0.22, h * 0.14, 0, w * 0.22, h * 0.14, Math.max(w, h) * 0.72);
      glow.addColorStop(0, 'rgba(255,255,255,0.28)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    const preset = window.StageTemplates.getBackdrop(state.backdrop);
    if (preset.type === 'image') {
      const img = images.backdrops[preset.id];
      if (img && img.complete && img.naturalWidth) {
        drawImageInRect(ctx, img, 0, 0, w, h, { fit: 'cover', zoom: 100 });
        return;
      }
      ctx.fillStyle = preset.isLight ? '#e8e2d8' : '#202124';
      ctx.fillRect(0, 0, w, h);
      return;
    }

    ctx.fillStyle = createBackdropGradient(ctx, w, h, preset.from, preset.to, state);
    ctx.fillRect(0, 0, w, h);

    const bloom = ctx.createRadialGradient(w * 0.25, h * 0.15, 0, w * 0.25, h * 0.15, Math.max(w, h) * 0.78);
    bloom.addColorStop(0, preset.isLight ? 'rgba(255,255,255,0.34)' : 'rgba(255,255,255,0.08)');
    bloom.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, w, h);
  }

  function drawBgPattern(ctx, w, h, state) {
    const pattern = state.bgPattern || 'none';
    if (pattern === 'none' || state.backdrop === 'transparent') return;
    const light = isBackdropLight(state);
    const step = Math.max(24, Math.round(Math.min(w, h) / 26));
    ctx.save();
    if (pattern === 'dots') {
      ctx.fillStyle = light ? 'rgba(20, 18, 16, 0.12)' : 'rgba(255, 255, 255, 0.11)';
      const r = Math.max(1.2, step * 0.055);
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (pattern === 'grid') {
      ctx.strokeStyle = light ? 'rgba(20, 18, 16, 0.07)' : 'rgba(255, 255, 255, 0.065)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x += step * 1.6) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
      }
      for (let y = 0; y <= h; y += step * 1.6) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGoboOverlay(ctx, w, h, gobo) {
    if (!gobo || gobo === 'none') return;
    const cached = getCachedGobo(gobo);
    ctx.save();
    if (gobo === 'window' || gobo === 'foliage') {
      ctx.globalAlpha = 0.88;
    }
    ctx.drawImage(cached, 0, 0, w, h);
    ctx.restore();
  }

  function drawBackdrop(ctx, w, h, state, images, isExport) {
    if (isExport) {
      drawBackdropRaw(ctx, w, h, state, images, true);
      drawBgPattern(ctx, w, h, state);
      drawGoboOverlay(ctx, w, h, state.gobo);
      return;
    }
    const bgImg = images.backdrops[state.backdrop];
    const hasCustom = Boolean(images.customBackdrop?.src);
    const usesPalette = state.backdrop === 'palette-gradient' || String(state.backdrop || '').startsWith('smart-');
    const key = [
      w, h, state.backdrop, state.customBgColor, state.customBgGradient ? state.customBgColor2 : '',
      state.gradientType || 'linear', state.gradientAngle ?? 135,
      state.bgPattern || 'none', state.gobo,
      usesPalette ? (state.palette || []).join(',') : '',
      bgImg?.naturalWidth || 0,
      hasCustom && state.backdrop === 'custom-image' ? images.customBackdrop.naturalWidth : 0,
    ].join('|');

    let cached = backdropCache.get(key);
    if (cached) {
      backdropCache.delete(key);
      backdropCache.set(key, cached);
    } else {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const bctx = c.getContext('2d');
      drawBackdropRaw(bctx, w, h, state, images, false);
      drawBgPattern(bctx, w, h, state);
      drawGoboOverlay(bctx, w, h, state.gobo);
      backdropCache.set(key, c);
      cached = c;
      if (backdropCache.size > 8) {
        const oldestKey = backdropCache.keys().next().value;
        backdropCache.delete(oldestKey);
      }
    }
    ctx.drawImage(cached, 0, 0);
  }

  function drawAtmosphere(ctx, w, h, state) {
    if (state.backdrop === 'transparent') return;

    if (state.vignette > 0) {
      const v = state.vignette / 100;
      const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.78);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(10, 9, 8, ${v * 0.48})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    if (state.grain > 0 && !activeDraft) {
      const g = state.grain / 100;
      ctx.save();
      ctx.globalAlpha = g * 0.42;
      const pattern = getGrainPattern(ctx);
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();
    }
  }

  // ==========================================================================
  // Device & Branding Mockup Renderers
  // ==========================================================================

  function drawMacBook(ctx, w, h, state, images, finish, shadow) {
    const scrAspect = 16 / 10.1; // Authentic MacBook Pro Liquid Retina XDR ratio
    const maxW = w * 0.76;
    const maxH = h * 0.71;
    let scrW = maxW;
    let scrH = scrW / scrAspect;
    if (scrH > maxH) {
      scrH = maxH;
      scrW = scrH * scrAspect;
    }

    // Ultra-thin modern MacBook Pro bezels (~1.05% side/top, slightly taller bottom chin)
    const sideBezel = Math.max(4, scrW * 0.0105);
    const topBezel = Math.max(4.5, scrW * 0.0115);
    const chinBezel = Math.max(9, scrW * 0.022);
    const frameRim = Math.max(1.8, scrW * 0.0032);
    const lidW = scrW + sideBezel * 2;
    const lidH = scrH + topBezel + chinBezel;
    const baseW = lidW * 1.15;
    const baseH = Math.max(11, lidH * 0.036);
    const lidX = -lidW / 2;
    const lidY = -(lidH + baseH) / 2;

    if (finish.id === 'none') {
      const r = state.radius * (scrW / 800);
      ctx.save();
      applyShadow(ctx, shadow, 0, scrH * 0.06, scrH * 0.14);
      roundedRect(ctx, -scrW / 2, -scrH / 2, scrW, scrH, r);
      ctx.fillStyle = '#111';
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();
      drawImageInRect(ctx, images.slots.main, -scrW / 2, -scrH / 2, scrW, scrH, state.slotMedia.main);
      drawGlassSheen(ctx, -scrW / 2, -scrH / 2, scrW, scrH, 0.045);
      ctx.restore();
      return;
    }

    // Dual-layer photorealistic ground shadow (wide ambient + crisp dark contact line)
    if (shadow > 0) {
      ctx.save();
      const sy = lidY + lidH + baseH * 0.96;
      const ambGrad = ctx.createRadialGradient(0, sy + baseH * 0.18, baseW * 0.06, 0, sy + baseH * 0.18, baseW * 0.58);
      ambGrad.addColorStop(0, `rgba(8,8,10,${shadow * 0.32})`);
      ambGrad.addColorStop(0.55, `rgba(8,8,10,${shadow * 0.11})`);
      ambGrad.addColorStop(1, 'rgba(8,8,10,0)');
      ctx.fillStyle = ambGrad;
      ctx.beginPath();
      ctx.ellipse(0, sy + baseH * 0.18, baseW * 0.58, baseH * 2.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const contactGrad = ctx.createRadialGradient(0, sy, baseW * 0.02, 0, sy, baseW * 0.49);
      contactGrad.addColorStop(0, `rgba(0,0,0,${Math.min(0.75, shadow * 0.58)})`);
      contactGrad.addColorStop(0.84, `rgba(0,0,0,${shadow * 0.24})`);
      contactGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = contactGrad;
      ctx.beginPath();
      ctx.ellipse(0, sy, baseW * 0.49, baseH * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const lidR = Math.max(9, lidW * 0.019);
    const ox = lidX - frameRim;
    const oy = lidY - frameRim;
    const ow = lidW + frameRim * 2;
    const oh = lidH + frameRim * 2;

    ctx.save();
    // Soft lid drop shadow
    applyShadow(ctx, shadow, 0, lidH * 0.035, lidH * 0.095, 0.72);
    const bodyGrad = ctx.createLinearGradient(ox, oy, ox + ow, oy + oh * 0.6);
    bodyGrad.addColorStop(0, finish.edge);
    bodyGrad.addColorStop(0.18, finish.light ? '#f2f3f5' : '#4a4c54');
    bodyGrad.addColorStop(0.5, finish.body);
    bodyGrad.addColorStop(0.82, finish.light ? '#cfd2d8' : '#232429');
    bodyGrad.addColorStop(1, finish.edge);
    ctx.fillStyle = bodyGrad;
    roundedRect(ctx, ox, oy, ow, oh, lidR + frameRim);
    ctx.fill();
    clearShadow(ctx);

    // Ultra-thin dark glass bezel inside anodized aluminum rim
    ctx.fillStyle = '#070709';
    roundedRect(ctx, lidX, lidY, lidW, lidH, lidR);
    ctx.fill();

    // Fine chamfered aluminum highlight around top & sides
    const rimStroke = ctx.createLinearGradient(ox, oy, ox, oy + oh);
    rimStroke.addColorStop(0, 'rgba(255,255,255,0.42)');
    rimStroke.addColorStop(0.22, 'rgba(255,255,255,0.14)');
    rimStroke.addColorStop(0.8, 'rgba(255,255,255,0.06)');
    rimStroke.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = Math.max(0.9, scrW * 0.0012);
    roundedRect(ctx, ox + 0.5, oy + 0.5, ow - 1, oh - 1, lidR + frameRim - 0.5);
    ctx.stroke();

    // Screen aperture
    const sx = lidX + sideBezel;
    const sy = lidY + topBezel;
    const sr = Math.max(4, lidR * 0.42);
    ctx.save();
    roundedRect(ctx, sx, sy, scrW, scrH, sr);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, sx, sy, scrW, scrH, state.slotMedia.main, '#0b0b0d');
    // Subtle anti-reflective glass diagonal sheen
    drawGlassSheen(ctx, sx, sy, scrW, scrH, 0.05);

    // Refined smaller MacBook Pro camera notch
    const notchW = scrW * 0.098;
    const notchH = Math.max(7, Math.min(18, scrH * 0.025));
    ctx.fillStyle = '#070709';
    ctx.beginPath();
    ctx.moveTo(-notchW / 2 - 2, sy - 1);
    ctx.lineTo(notchW / 2 + 2, sy - 1);
    ctx.lineTo(notchW / 2, sy + notchH - 4);
    ctx.quadraticCurveTo(notchW / 2, sy + notchH, notchW / 2 - 4, sy + notchH);
    ctx.lineTo(-notchW / 2 + 4, sy + notchH);
    ctx.quadraticCurveTo(-notchW / 2, sy + notchH, -notchW / 2, sy + notchH - 4);
    ctx.closePath();
    ctx.fill();

    // Sapphire FaceTime camera lens inside notch
    const camR = Math.max(1.6, notchH * 0.22);
    ctx.fillStyle = '#181c24';
    ctx.beginPath();
    ctx.arc(0, sy + notchH * 0.48, camR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#385478';
    ctx.beginPath();
    ctx.arc(-camR * 0.25, sy + notchH * 0.42, camR * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Faint inner bezel glass edge
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 0.8;
    roundedRect(ctx, sx, sy, scrW, scrH, sr);
    ctx.stroke();

    // Subtle dark hinge recess bar across bottom chin
    const hingeY = lidY + lidH - chinBezel * 0.56;
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fillRect(lidX + lidR, hingeY + chinBezel * 0.54, lidW - lidR * 2, 1);

    // Sculpted unibody aluminum bottom deck
    const baseX = -baseW / 2;
    const baseY = lidY + lidH;
    const deckGrad = ctx.createLinearGradient(baseX, baseY, baseX + baseW, baseY);
    deckGrad.addColorStop(0, finish.light ? '#9c9fa6' : '#18191c');
    deckGrad.addColorStop(0.06, finish.edge);
    deckGrad.addColorStop(0.16, finish.light ? '#eceef1' : '#3d3f47');
    deckGrad.addColorStop(0.5, finish.light ? '#f7f8fa' : '#4b4e57');
    deckGrad.addColorStop(0.84, finish.light ? '#e4e6ea' : '#383a42');
    deckGrad.addColorStop(0.94, finish.edge);
    deckGrad.addColorStop(1, finish.light ? '#92959c' : '#16171a');
    ctx.fillStyle = deckGrad;
    ctx.beginPath();
    ctx.moveTo(baseX + 2, baseY);
    ctx.lineTo(baseX + baseW - 2, baseY);
    ctx.quadraticCurveTo(baseX + baseW, baseY, baseX + baseW, baseY + baseH * 0.34);
    ctx.lineTo(baseX + baseW, baseY + baseH * 0.52);
    ctx.quadraticCurveTo(baseX + baseW, baseY + baseH, baseX + baseW - baseH * 1.55, baseY + baseH);
    ctx.lineTo(baseX + baseH * 1.55, baseY + baseH);
    ctx.quadraticCurveTo(baseX, baseY + baseH, baseX, baseY + baseH * 0.52);
    ctx.lineTo(baseX, baseY + baseH * 0.34);
    ctx.quadraticCurveTo(baseX, baseY, baseX + 2, baseY);
    ctx.closePath();
    ctx.fill();

    // Bottom edge vertical thickness shading on deck
    const deckShade = ctx.createLinearGradient(0, baseY, 0, baseY + baseH);
    deckShade.addColorStop(0, 'rgba(255,255,255,0.28)');
    deckShade.addColorStop(0.22, 'rgba(255,255,255,0)');
    deckShade.addColorStop(0.75, 'rgba(0,0,0,0.16)');
    deckShade.addColorStop(1, 'rgba(0,0,0,0.44)');
    ctx.fillStyle = deckShade;
    ctx.fill();

    // Precision thumb-open notch scoop
    const thumbW = baseW * 0.115;
    const thumbH = baseH * 0.36;
    const scoopGrad = ctx.createLinearGradient(0, baseY, 0, baseY + thumbH);
    scoopGrad.addColorStop(0, 'rgba(0,0,0,0.45)');
    scoopGrad.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = scoopGrad;
    roundedRect(ctx, -thumbW / 2, baseY - 0.5, thumbW, thumbH + 0.5, thumbH * 0.65);
    ctx.fill();

    // Crisp recessed hinge seam
    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.fillRect(lidX + 8, baseY - 0.5, lidW - 16, 1.4);

    ctx.restore();
  }

  function drawBrowser(ctx, w, h, state, images, finish, shadow) {
    const contentAspect = 16 / 10;
    const maxW = w * 0.78;
    const maxH = h * 0.72;
    let cw = maxW;
    let ch = cw / contentAspect;
    if (ch > maxH) {
      ch = maxH;
      cw = ch * contentAspect;
    }

    const frameless = finish.id === 'none';
    const barH = frameless ? 0 : Math.max(32, Math.min(48, cw * 0.04));
    const totalH = ch + barH;
    const x = -cw / 2;
    const y = -totalH / 2;
    const r = Math.max(6, state.radius * (cw / 900));

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, x, y, cw, totalH);
    applyShadow(ctx, shadow, 0, totalH * 0.055, totalH * 0.14, 0.95);
    roundedRect(ctx, x, y, cw, totalH, r);
    ctx.fillStyle = frameless ? '#111' : finish.barBg;
    ctx.fill();
    clearShadow(ctx);

    ctx.save();
    roundedRect(ctx, x, y, cw, totalH, r);
    ctx.clip();

    if (!frameless) {
      ctx.fillStyle = finish.barBg;
      ctx.fillRect(x, y, cw, barH);
      const dotR = barH * 0.13;
      const dotY = y + barH / 2;
      const startX = x + barH * 0.52;
      ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(startX + i * dotR * 3.1, dotY, dotR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.12)';
        ctx.lineWidth = 0.75;
        ctx.stroke();
      });

      const pillW = cw * 0.36;
      const pillH = barH * 0.56;
      ctx.fillStyle = finish.light ? 'rgba(0,0,0,0.055)' : 'rgba(255,255,255,0.08)';
      roundedRect(ctx, -pillW / 2, y + (barH - pillH) / 2, pillW, pillH, pillH / 2);
      ctx.fill();

      ctx.fillStyle = finish.barInk;
      ctx.font = `500 ${Math.round(barH * 0.27)}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((state.browserUrl || 'atelierkova.studio').trim(), 0, dotY + 0.5, pillW - 24);

      ctx.fillStyle = finish.light ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.09)';
      ctx.fillRect(x, y + barH - 1, cw, 1);
    }

    drawImageInRect(ctx, images.slots.main, x, y + barH, cw, ch, state.slotMedia.main);
    ctx.restore();

    ctx.strokeStyle = finish.light ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    roundedRect(ctx, x, y, cw, totalH, r);
    ctx.stroke();

    ctx.restore();
  }

  function drawPhoneChrome(ctx, sw, sh, finish, shadow, deviceStyle = 'phone') {
    const isAndroid = deviceStyle === 'android';
    const isClay = deviceStyle === 'clay';
    const isCard = deviceStyle === 'card' || finish.id === 'none';
    const isFrameless = deviceStyle === 'frameless';

    // Real flagship ultra-thin bezels (iPhone 16 Pro ≈ 1.4%, Android S25 ≈ 1.1%)
    const bezel = (isFrameless || isCard)
      ? 0
      : Math.max(3, sw * (isAndroid ? 0.012 : (isClay ? 0.022 : 0.0155)));
    const rail = (isFrameless || isCard)
      ? 0
      : Math.max(2, sw * (isClay ? 0.016 : (isAndroid ? 0.010 : 0.012)));

    const sr = isFrameless ? 0 : (isCard ? Math.max(10, sw * 0.07) : (isAndroid ? Math.max(10, sw * 0.075) : Math.max(14, sw * 0.14)));
    const bx = -sw / 2 - bezel;
    const by = -sh / 2 - bezel;
    const bw = sw + bezel * 2;
    const bh = sh + bezel * 2;
    const br = sr + bezel * 0.9;

    const ox = bx - rail;
    const oy = by - rail;
    const ow = bw + rail * 2;
    const oh = bh + rail * 2;
    const or = br + rail * 0.85;

    return { isAndroid, isClay, isCard, isFrameless, bezel, rail, sr, bx, by, bw, bh, br, ox, oy, ow, oh, or };
  }

  function paintPhoneHardware(ctx, sw, sh, finish, shadow, deviceStyle, drawContentFn) {
    const m = drawPhoneChrome(ctx, sw, sh, finish, shadow, deviceStyle);

    // Dual-layer studio shadow for grounded physical realism
    if (!m.isFrameless && shadow > 0) {
      ctx.save();
      applyShadow(ctx, shadow * 0.9, sw * 0.018, sh * 0.045, sh * 0.115, 0.95);
      roundedRect(ctx, m.ox, m.oy, m.ow, m.oh, m.or);
      ctx.fillStyle = '#09090b';
      ctx.fill();
      clearShadow(ctx);
      ctx.restore();
    }

    if (m.isFrameless || m.isCard) {
      ctx.save();
      roundedRect(ctx, -sw / 2, -sh / 2, sw, sh, m.sr);
      ctx.fillStyle = '#0d0d0f';
      ctx.fill();
      ctx.clip();
      drawContentFn(-sw / 2, -sh / 2, sw, sh, m);
      if (!m.isFrameless) drawGlassSheen(ctx, -sw / 2, -sh / 2, sw, sh, 0.05);
      ctx.restore();
      return;
    }

    if (m.isClay) {
      // Sculpted matte ceramic/clay 3D bevel (light top-left, shade bottom-right)
      const base = finish.light ? '#edeae3' : '#26272b';
      const hi = finish.light ? '#ffffff' : '#3a3b42';
      const lo = finish.light ? '#cbc5b9' : '#141518';
      const clayGrad = ctx.createLinearGradient(m.ox, m.oy, m.ox + m.ow, m.oy + m.oh);
      clayGrad.addColorStop(0, hi);
      clayGrad.addColorStop(0.28, base);
      clayGrad.addColorStop(0.8, base);
      clayGrad.addColorStop(1, lo);
      ctx.fillStyle = clayGrad;
      roundedRect(ctx, m.ox, m.oy, m.ow, m.oh, m.or);
      ctx.fill();

      // Soft sculpted top highlight rim
      ctx.strokeStyle = finish.light ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = Math.max(1, sw * 0.004);
      roundedRect(ctx, m.ox + 0.8, m.oy + 0.8, m.ow - 1.6, m.oh - 1.6, m.or - 0.8);
      ctx.stroke();

      // Subtle recessed inner gasket
      ctx.fillStyle = finish.light ? '#d8d2c6' : '#151518';
      roundedRect(ctx, m.bx, m.by, m.bw, m.bh, m.br);
      ctx.fill();

      ctx.save();
      roundedRect(ctx, -sw / 2, -sh / 2, sw, sh, m.sr);
      ctx.clip();
      drawContentFn(-sw / 2, -sh / 2, sw, sh, m);
      drawGlassSheen(ctx, -sw / 2, -sh / 2, sw, sh, 0.03);
      ctx.restore();
      return;
    }

    // Ultra-slim machined hardware buttons (Titanium iPhone / Android)
    const btnT = Math.max(1.8, sw * 0.008);
    ctx.fillStyle = finish.edge;
    if (m.isAndroid) {
      roundedRect(ctx, m.ox + m.ow - 0.6, -sh * 0.27, btnT, sh * 0.11, btnT / 2);
      ctx.fill();
      roundedRect(ctx, m.ox + m.ow - 0.6, -sh * 0.125, btnT, sh * 0.056, btnT / 2);
      ctx.fill();
    } else {
      // Action button
      roundedRect(ctx, m.ox - btnT + 0.6, -sh * 0.305, btnT, sh * 0.032, btnT / 2);
      ctx.fill();
      // Volume Up / Down
      roundedRect(ctx, m.ox - btnT + 0.6, -sh * 0.24, btnT, sh * 0.062, btnT / 2);
      ctx.fill();
      roundedRect(ctx, m.ox - btnT + 0.6, -sh * 0.16, btnT, sh * 0.062, btnT / 2);
      ctx.fill();
      // Side power button
      roundedRect(ctx, m.ox + m.ow - 0.6, -sh * 0.205, btnT, sh * 0.095, btnT / 2);
      ctx.fill();
    }

    // Multi-stop brushed titanium / anodized aluminum chamfered rail
    const railGrad = ctx.createLinearGradient(m.ox, m.oy, m.ox + m.ow, m.oy + m.oh);
    railGrad.addColorStop(0, finish.light ? '#ffffff' : '#656872');
    railGrad.addColorStop(0.12, finish.edge);
    railGrad.addColorStop(0.32, finish.body);
    railGrad.addColorStop(0.5, finish.light ? '#eceef1' : '#52555e');
    railGrad.addColorStop(0.68, finish.body);
    railGrad.addColorStop(0.88, finish.edge);
    railGrad.addColorStop(1, finish.light ? '#a6a9b0' : '#26272c');
    ctx.fillStyle = railGrad;
    roundedRect(ctx, m.ox, m.oy, m.ow, m.oh, m.or);
    ctx.fill();

    // Subtle antenna breaks on sides (real hardware detail)
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    const antH = Math.max(1.2, sh * 0.004);
    ctx.fillRect(m.ox, -sh * 0.39, m.rail + 0.5, antH);
    ctx.fillRect(m.ox + m.ow - m.rail - 0.5, -sh * 0.39, m.rail + 0.5, antH);
    ctx.fillRect(m.ox, sh * 0.39, m.rail + 0.5, antH);
    ctx.fillRect(m.ox + m.ow - m.rail - 0.5, sh * 0.39, m.rail + 0.5, antH);

    // Ultra-thin dark optical glass bezel
    ctx.fillStyle = '#060608';
    roundedRect(ctx, m.bx, m.by, m.bw, m.bh, m.br);
    ctx.fill();

    // Screen content
    ctx.save();
    roundedRect(ctx, -sw / 2, -sh / 2, sw, sh, m.sr);
    ctx.clip();
    drawContentFn(-sw / 2, -sh / 2, sw, sh, m);
    drawGlassSheen(ctx, -sw / 2, -sh / 2, sw, sh, 0.055);

    // Camera cutout (Dynamic Island / Android punch-hole)
    if (m.isAndroid) {
      const camR = Math.max(3, sw * 0.0175);
      const cy = -sh / 2 + sw * 0.04;
      ctx.fillStyle = '#050507';
      ctx.beginPath();
      ctx.arc(0, cy, camR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d2738';
      ctx.beginPath();
      ctx.arc(0, cy, camR * 0.52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(130, 175, 235, 0.45)';
      ctx.beginPath();
      ctx.arc(-camR * 0.18, cy - camR * 0.18, camR * 0.22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const diW = sw * 0.275;
      const diH = Math.max(9, sw * 0.068);
      const dy = -sh / 2 + sw * 0.026;
      ctx.fillStyle = '#050507';
      roundedRect(ctx, -diW / 2, dy, diW, diH, diH / 2);
      ctx.fill();
      // FaceID sensor + sapphire front lens
      ctx.fillStyle = '#12151c';
      ctx.beginPath();
      ctx.arc(-diW * 0.26, dy + diH / 2, diH * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#182132';
      ctx.beginPath();
      ctx.arc(diW * 0.28, dy + diH / 2, diH * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(120, 170, 235, 0.45)';
      ctx.beginPath();
      ctx.arc(diW * 0.26, dy + diH * 0.42, diH * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Micro-hairline inner glass rim + outer chamfer glint
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.lineWidth = 0.7;
    roundedRect(ctx, -sw / 2, -sh / 2, sw, sh, m.sr);
    ctx.stroke();

    const outerGlint = ctx.createLinearGradient(m.ox, m.oy, m.ox + m.ow, m.oy + m.oh);
    outerGlint.addColorStop(0, 'rgba(255,255,255,0.48)');
    outerGlint.addColorStop(0.28, 'rgba(255,255,255,0.12)');
    outerGlint.addColorStop(0.72, 'rgba(255,255,255,0.05)');
    outerGlint.addColorStop(1, 'rgba(255,255,255,0.22)');
    ctx.strokeStyle = outerGlint;
    ctx.lineWidth = Math.max(0.8, sw * 0.0028);
    roundedRect(ctx, m.ox + 0.5, m.oy + 0.5, m.ow - 1, m.oh - 1, m.or - 0.5);
    ctx.stroke();
  }

  function drawSinglePhone(ctx, cx, cy, phH, img, media, finish, shadow, radiusOverride, deviceStyle = 'phone') {
    const aspect = deviceStyle === 'android' ? 9 / 20 : 9 / 19.5;
    const sw = phH * aspect;
    const sh = phH;
    ctx.save();
    ctx.translate(cx, cy);
    registerSlotFrame(ctx, currentHitSlot, -sw / 2, -sh / 2, sw, sh);
    paintPhoneHardware(ctx, sw, sh, finish, shadow, deviceStyle, (x, y, w, h) => {
      drawImageInRect(ctx, img, x, y, w, h, media, '#0b0b0d');
    });
    ctx.restore();
  }

  function drawIPhone(ctx, w, h, state, images, finish, shadow) {
    const phH = Math.min(h * 0.82, w * 0.9);
    drawSinglePhone(ctx, 0, 0, phH, images.slots.main, state.slotMedia.main, finish, shadow, undefined, state.deviceStyle || 'phone');
  }

  function drawDualPhone(ctx, w, h, state, images, finish, shadow) {
    const phH = Math.min(h * 0.74, w * 0.65);
    const gap = phH * 0.255;
    const style = state.deviceStyle || 'phone';

    ctx.save();
    ctx.translate(-gap * 0.92, -phH * 0.03);
    ctx.rotate(-0.075);
    currentHitSlot = 'secondary';
    drawSinglePhone(ctx, 0, 0, phH * 0.93, images.slots.secondary || images.slots.main, state.slotMedia.secondary, finish, shadow * 0.85, undefined, style);
    ctx.restore();

    ctx.save();
    ctx.translate(gap * 0.88, phH * 0.03);
    ctx.rotate(0.055);
    currentHitSlot = 'main';
    drawSinglePhone(ctx, 0, 0, phH, images.slots.main, state.slotMedia.main, finish, shadow * 1.1, undefined, style);
    ctx.restore();
  }

  function drawMultiDevice(ctx, w, h, state, images, finish, shadow) {
    const baseScale = Math.min(w / 1600, h / 1000);

    // 1. Back-center MacBook Pro
    ctx.save();
    ctx.translate(0, -h * 0.03);
    currentHitSlot = 'main';
    drawMacBook(ctx, w * 0.92, h * 0.92, state, images, finish, shadow * 0.8);
    ctx.restore();

    // 2. Left overlapping iPad Pro (ultra-thin modern bezel)
    const tabW = 328 * baseScale;
    const tabH = 438 * baseScale;
    ctx.save();
    ctx.translate(-w * 0.295, h * 0.14);
    ctx.rotate(-0.04);
    const tr = 20 * baseScale;
    const tb = Math.max(4.5, 8.5 * baseScale);
    const rail = Math.max(2, 3.2 * baseScale);
    applyShadow(ctx, shadow, 10 * baseScale, 22 * baseScale, 46 * baseScale, 1.0);
    const tabGrad = ctx.createLinearGradient(-tabW / 2, -tabH / 2, tabW / 2, tabH / 2);
    tabGrad.addColorStop(0, finish.light ? '#f2f3f5' : '#555861');
    tabGrad.addColorStop(0.5, finish.id === 'none' ? '#111' : finish.body);
    tabGrad.addColorStop(1, finish.edge);
    ctx.fillStyle = tabGrad;
    roundedRect(ctx, -tabW / 2 - rail, -tabH / 2 - rail, tabW + rail * 2, tabH + rail * 2, tr + rail);
    ctx.fill();
    clearShadow(ctx);

    if (finish.id !== 'none') {
      ctx.fillStyle = '#060608';
      roundedRect(ctx, -tabW / 2, -tabH / 2, tabW, tabH, tr);
      ctx.fill();
    }

    ctx.save();
    const pad = finish.id === 'none' ? 0 : tb;
    roundedRect(ctx, -tabW / 2 + pad, -tabH / 2 + pad, tabW - pad * 2, tabH - pad * 2, Math.max(6, tr - pad * 0.65));
    ctx.clip();
    currentHitSlot = 'tertiary';
    drawImageInRect(ctx, images.slots.tertiary || images.slots.main, -tabW / 2 + pad, -tabH / 2 + pad, tabW - pad * 2, tabH - pad * 2, state.slotMedia.tertiary);
    drawGlassSheen(ctx, -tabW / 2 + pad, -tabH / 2 + pad, tabW - pad * 2, tabH - pad * 2, 0.05);
    ctx.restore();

    if (finish.id !== 'none') {
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 0.9;
      roundedRect(ctx, -tabW / 2 - rail + 0.5, -tabH / 2 - rail + 0.5, tabW + rail * 2 - 1, tabH + rail * 2 - 1, tr + rail - 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Right overlapping flagship phone
    const phH = Math.min(h * 0.49, w * 0.34);
    ctx.save();
    ctx.translate(w * 0.305, h * 0.165);
    ctx.rotate(0.05);
    currentHitSlot = 'secondary';
    drawSinglePhone(ctx, 0, 0, phH, images.slots.secondary || images.slots.main, state.slotMedia.secondary, finish, shadow * 1.12, undefined, state.deviceStyle || 'phone');
    ctx.restore();
  }

  function drawThickCard(ctx, cx, cy, cw, ch, rot, img, media, shadow, edgeColor) {
    const r = Math.max(3, cw * 0.012);
    const layers = 5;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    // Cast shadow
    applyShadow(ctx, shadow, cw * 0.025, ch * 0.11, ch * 0.24, 1.05);
    roundedRect(ctx, -cw / 2, -ch / 2, cw, ch, r);
    ctx.fillStyle = edgeColor;
    ctx.fill();
    clearShadow(ctx);

    // Multi-ply thick cotton paper edge
    for (let i = layers; i >= 1; i--) {
      ctx.fillStyle = i % 2 === 0 ? '#d8d2c6' : edgeColor;
      roundedRect(ctx, -cw / 2 + i * 1.4, -ch / 2 + i * 1.6, cw, ch, r);
      ctx.fill();
    }

    // Face artwork
    ctx.save();
    roundedRect(ctx, -cw / 2, -ch / 2, cw, ch, r);
    ctx.clip();
    drawImageInRect(ctx, img, -cw / 2, -ch / 2, cw, ch, media, '#f3efe6');

    // Subtle paper directional sheen
    const sheen = ctx.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
    sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
    ctx.restore();

    // Fine cut edge bevel highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1;
    roundedRect(ctx, -cw / 2 + 0.5, -ch / 2 + 0.5, cw - 1, ch - 1, r);
    ctx.stroke();

    ctx.restore();
  }

  function drawCards(ctx, w, h, state, images, finish, shadow) {
    const cw = Math.min(w * 0.48, h * 0.86);
    const ch = cw / 1.75; // Standard 3.5×2" business card ratio
    const edgeColor = finish.light ? '#e9e3d8' : '#2a2b2d';

    // Secondary back card angled behind
    currentHitSlot = 'secondary';
    drawThickCard(
      ctx,
      cw * 0.25,
      -ch * 0.28,
      cw,
      ch,
      0.11,
      images.slots.secondary || images.slots.main,
      state.slotMedia.secondary,
      shadow * 0.88,
      edgeColor
    );

    // Primary front card angled forward
    currentHitSlot = 'main';
    drawThickCard(
      ctx,
      -cw * 0.2,
      ch * 0.24,
      cw,
      ch,
      -0.075,
      images.slots.main,
      state.slotMedia.main,
      shadow * 1.1,
      edgeColor
    );
  }

  function drawPoster(ctx, w, h, state, images, finish, shadow) {
    const maxH = h * 0.78;
    const maxW = w * 0.62;
    const artAspect = 3 / 4;

    let outerH = maxH;
    let outerW = outerH * artAspect;
    if (outerW > maxW) {
      outerW = maxW;
      outerH = outerW / artAspect;
    }

    const x = -outerW / 2;
    const y = -outerH / 2;
    registerSlotFrame(ctx, currentHitSlot, x, y, outerW, outerH);

    if (finish.id === 'none') {
      const r = state.radius * 0.5;
      ctx.save();
      applyShadow(ctx, shadow, outerW * 0.035, outerH * 0.045, outerH * 0.095);
      roundedRect(ctx, x, y, outerW, outerH, r);
      ctx.fillStyle = '#fff';
      ctx.fill();
      clearShadow(ctx);
      ctx.clip();
      drawImageInRect(ctx, images.slots.main, x, y, outerW, outerH, state.slotMedia.main, '#f5f2eb');
      ctx.restore();
      return;
    }

    const frameT = Math.max(14, outerW * 0.042);
    const matT = Math.max(20, outerW * 0.068);
    const isWood = finish.id === 'oak' || finish.id === 'walnut';

    ctx.save();
    // Cast wall shadow
    applyShadow(ctx, shadow, outerW * 0.048, outerH * 0.055, outerH * 0.11, 1.1);
    ctx.fillStyle = finish.body;
    ctx.fillRect(x, y, outerW, outerH);
    clearShadow(ctx);

    // Frame molding gradient
    const fGrad = ctx.createLinearGradient(x, y, x + outerW, y + outerH);
    fGrad.addColorStop(0, finish.edge);
    fGrad.addColorStop(0.5, finish.body);
    fGrad.addColorStop(1, finish.edge);
    ctx.fillStyle = fGrad;
    ctx.fillRect(x, y, outerW, outerH);
    if (isWood) {
      drawWoodTexture(ctx, x, y, outerW, outerH, finish.id === 'walnut');
    }

    // Inner mitered corner lines
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x + frameT, y + frameT);
    ctx.moveTo(x + outerW, y); ctx.lineTo(x + outerW - frameT, y + frameT);
    ctx.moveTo(x, y + outerH); ctx.lineTo(x + frameT, y + outerH - frameT);
    ctx.moveTo(x + outerW, y + outerH); ctx.lineTo(x + outerW - frameT, y + outerH - frameT);
    ctx.stroke();

    // Museum mat board
    const mx = x + frameT;
    const my = y + frameT;
    const mw = outerW - frameT * 2;
    const mh = outerH - frameT * 2;
    ctx.fillStyle = '#f6f3ec';
    ctx.fillRect(mx, my, mw, mh);

    // Inner frame lip shadow cast onto mat
    const topLip = ctx.createLinearGradient(mx, my, mx, my + 24);
    topLip.addColorStop(0, 'rgba(0,0,0,0.16)');
    topLip.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topLip;
    ctx.fillRect(mx, my, mw, 24);

    const leftLip = ctx.createLinearGradient(mx, my, mx + 24, my);
    leftLip.addColorStop(0, 'rgba(0,0,0,0.12)');
    leftLip.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = leftLip;
    ctx.fillRect(mx, my, 24, mh);

    // Artwork aperture
    const ax = mx + matT;
    const ay = my + matT;
    const aw = mw - matT * 2;
    const ah = mh - matT * 2;

    // Mat bevel cut
    ctx.fillStyle = '#dcd5c7';
    ctx.fillRect(ax - 2.5, ay - 2.5, aw + 5, ah + 5);

    ctx.save();
    ctx.beginPath();
    ctx.rect(ax, ay, aw, ah);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, ax, ay, aw, ah, state.slotMedia.main, '#eee9df');
    ctx.restore();

    // Gallery glass diagonal reflection
    drawGlassSheen(ctx, mx, my, mw, mh, 0.085);

    // Subtle crisp outer rim
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, outerW - 1.5, outerH - 1.5);
    ctx.restore();
  }

  function drawBrandSheet(ctx, w, h, state, images, finish, shadow) {
    const bw = Math.min(w * 0.84, h * 1.48);
    const bh = Math.min(h * 0.78, bw * 0.62);
    const gap = Math.max(14, bw * 0.018);
    const x = -bw / 2;
    const y = -bh / 2;
    const r = Math.max(6, state.radius * 0.7);
    const cardRadius = Math.max(4, r * 0.75);
    const light = finish.light;
    const palette = state.palette || ['#242423', '#6b655c', '#c8b8a6', '#e7dfd3', '#d47c54'];

    const col1W = bw * 0.67 - gap / 2;
    const col2W = bw * 0.33 - gap / 2;
    const col2X = x + col1W + gap;
    const topH = bh * 0.56 - gap / 2;
    const botH = bh * 0.44 - gap / 2;
    const botY = y + topH + gap;
    const rightTopH = bh * 0.72 - gap / 2;

    function panel(px, py, pw, ph, fill) {
      ctx.save();
      applyShadow(ctx, shadow * 0.72, 0, ph * 0.035, ph * 0.08, 0.8);
      roundedRect(ctx, px, py, pw, ph, cardRadius);
      ctx.fillStyle = fill;
      ctx.fill();
      clearShadow(ctx);
      ctx.restore();
    }

    // 1. Hero brand identity card (top-left)
    panel(x, y, col1W, topH, '#262724');
    ctx.save();
    roundedRect(ctx, x, y, col1W, topH, cardRadius);
    ctx.clip();
    currentHitSlot = 'main';
    drawImageInRect(ctx, images.slots.main, x, y, col1W, topH, state.slotMedia.main);
    ctx.restore();

    // 2. Right tall application poster (3:4 proportioned)
    panel(col2X, y, col2W, rightTopH, '#eee8dd');
    ctx.save();
    roundedRect(ctx, col2X, y, col2W, rightTopH, cardRadius);
    ctx.clip();
    currentHitSlot = 'tertiary';
    drawImageInRect(ctx, images.slots.tertiary || images.slots.main, col2X, y, col2W, rightTopH, state.slotMedia.tertiary);
    ctx.restore();

    // 3. Bottom-left stationery card
    const subCardW = col1W * 0.58 - gap / 2;
    panel(x, botY, subCardW, botH, '#f5f1e9');
    ctx.save();
    roundedRect(ctx, x, botY, subCardW, botH, cardRadius);
    ctx.clip();
    currentHitSlot = 'secondary';
    drawImageInRect(ctx, images.slots.secondary || images.slots.main, x, botY, subCardW, botH, state.slotMedia.secondary);
    ctx.restore();

    // 4. Typography specimen tile (bottom-middle)
    const specX = x + subCardW + gap;
    const specW = col1W - subCardW - gap;
    const specBg = light ? '#f8f5ef' : '#1b1c1e';
    const specInk = light ? '#1a1917' : '#f2efe9';
    const specMuted = light ? '#777168' : '#8f8c86';
    panel(specX, botY, specW, botH, specBg);
    ctx.save();
    roundedRect(ctx, specX, botY, specW, botH, cardRadius);
    ctx.clip();
    ctx.fillStyle = specMuted;
    ctx.font = `600 ${Math.round(bw * 0.0088)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('TYPE / SPECIMEN', specX + 20, botY + 18);

    ctx.fillStyle = specInk;
    ctx.font = `400 ${Math.round(bw * 0.072)}px "Instrument Serif", Georgia, serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText('Aa', specX + 20, botY + botH * 0.52);

    ctx.fillStyle = specMuted;
    ctx.font = `500 ${Math.round(bw * 0.0108)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'bottom';
    ctx.fillText(state.captionTitle || 'Brand System', specX + 20, botY + botH - 18, specW - 40);
    ctx.restore();

    // 5. Auto-extracted Color Palette Card (bottom-right)
    const palY = y + rightTopH + gap;
    const palH = bh - rightTopH - gap;
    panel(col2X, palY, col2W, palH, specBg);
    ctx.save();
    roundedRect(ctx, col2X, palY, col2W, palH, cardRadius);
    ctx.clip();

    const pPad = Math.max(10, palH * 0.12);
    const labelH = Math.max(16, palH * 0.21);
    ctx.fillStyle = specMuted;
    ctx.font = `600 ${Math.round(bw * 0.0084)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('COLOR PALETTE', col2X + pPad, palY + pPad * 0.8);

    const swatchGap = 5;
    const swAreaW = col2W - pPad * 2;
    const swW = (swAreaW - swatchGap * (palette.length - 1)) / palette.length;
    const swY = palY + pPad * 0.8 + labelH;
    const swH = Math.max(18, palH - (swY - palY) - pPad - Math.max(14, bw * 0.013));

    palette.forEach((hex, idx) => {
      const sx = col2X + pPad + idx * (swW + swatchGap);
      roundedRect(ctx, sx, swY, swW, swH, 4);
      ctx.fillStyle = hex;
      ctx.fill();
      ctx.fillStyle = specMuted;
      ctx.font = `400 ${Math.round(bw * 0.0068)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(hex.toUpperCase(), sx + swW / 2, swY + swH + 5);
    });

    ctx.restore();
  }

  function drawMagazine(ctx, w, h, state, images, finish, shadow) {
    const spreadW = Math.min(w * 0.78, h * 1.18);
    const pageW = spreadW / 2;
    const pageH = pageW * 1.28;
    const x = -spreadW / 2;
    const y = -pageH / 2;

    ctx.save();
    // Cast spread shadow
    applyShadow(ctx, shadow, 0, pageH * 0.055, pageH * 0.12, 1.15);
    ctx.fillStyle = '#e7e0d2';
    roundedRect(ctx, x, y, spreadW, pageH, 4);
    ctx.fill();
    clearShadow(ctx);

    // Side stacked page thickness
    const stack = Math.max(5, pageW * 0.018);
    ctx.fillStyle = '#dcd4c6';
    ctx.fillRect(x - stack, y + 3, stack, pageH - 2);
    ctx.fillRect(x + spreadW, y + 3, stack, pageH - 2);
    ctx.fillStyle = '#cfc7b8';
    ctx.fillRect(x - stack * 0.6, y + pageH, spreadW + stack * 1.2, stack * 0.7);

    // Left page
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, pageW, pageH);
    ctx.clip();
    currentHitSlot = 'main';
    drawImageInRect(ctx, images.slots.main, x, y, pageW, pageH, state.slotMedia.main, '#f3efe6');
    // Left gutter curl shadow
    const leftGrad = ctx.createLinearGradient(x + pageW - pageW * 0.22, 0, x + pageW, 0);
    leftGrad.addColorStop(0, 'rgba(0,0,0,0)');
    leftGrad.addColorStop(0.68, 'rgba(0,0,0,0.06)');
    leftGrad.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = leftGrad;
    ctx.fillRect(x, y, pageW, pageH);
    ctx.restore();

    // Right page
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + pageW, y, pageW, pageH);
    ctx.clip();
    currentHitSlot = 'secondary';
    drawImageInRect(ctx, images.slots.secondary || images.slots.main, x + pageW, y, pageW, pageH, state.slotMedia.secondary, '#f3efe6');
    // Right gutter curl shadow + light ridge
    const rightGrad = ctx.createLinearGradient(x + pageW, 0, x + pageW + pageW * 0.26, 0);
    rightGrad.addColorStop(0, 'rgba(0,0,0,0.28)');
    rightGrad.addColorStop(0.14, 'rgba(255,255,255,0.14)');
    rightGrad.addColorStop(0.45, 'rgba(0,0,0,0)');
    ctx.fillStyle = rightGrad;
    ctx.fillRect(x + pageW, y, pageW, pageH);
    ctx.restore();

    // Spine crease hairline
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(-0.75, y, 1.5, pageH);

    ctx.restore();
  }

  function drawBento(ctx, w, h, state, images, finish, shadow) {
    const bw = Math.min(w * 0.84, h * 1.48);
    const bh = Math.min(h * 0.78, bw * 0.65);
    const gap = Math.max(12, bw * 0.015);
    const r = Math.max(8, state.radius * 0.9);
    const x = -bw / 2;
    const y = -bh / 2;

    const leftW = bw * 0.66 - gap / 2;
    const rightW = bw * 0.34 - gap / 2;
    const topH = bh * 0.58 - gap / 2;
    const botH = bh * 0.42 - gap / 2;
    const botLeftW = (leftW - gap) / 2;

    const cells = [
      { cx: x, cy: y, cw: leftW, ch: topH, slot: 'main' },
      { cx: x + leftW + gap, cy: y, cw: rightW, ch: bh, slot: 'secondary' },
      { cx: x, cy: y + topH + gap, cw: botLeftW, ch: botH, slot: 'tertiary' },
      { cx: x + botLeftW + gap, cy: y + topH + gap, cw: botLeftW, ch: botH, slot: 'quaternary' },
    ];

    cells.forEach((cell) => {
      ctx.save();
      applyShadow(ctx, shadow * 0.85, 0, cell.ch * 0.04, cell.ch * 0.1, 0.9);
      roundedRect(ctx, cell.cx, cell.cy, cell.cw, cell.ch, r);
      ctx.fillStyle = '#1d1d20';
      ctx.fill();
      clearShadow(ctx);

      ctx.save();
      roundedRect(ctx, cell.cx, cell.cy, cell.cw, cell.ch, r);
      ctx.clip();
      const img = images.slots[cell.slot] || images.slots.main;
      currentHitSlot = cell.slot;
      registerSlotFrame(ctx, cell.slot, cell.cx, cell.cy, cell.cw, cell.ch);
      drawImageInRect(ctx, img, cell.cx, cell.cy, cell.cw, cell.ch, state.slotMedia[cell.slot]);
      ctx.restore();

      if (finish.id !== 'none') {
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1.4;
        roundedRect(ctx, cell.cx + 0.7, cell.cy + 0.7, cell.cw - 1.4, cell.ch - 1.4, r);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  // ==========================================================================
  // Portfolio Editorial Caption Overlay
  // ==========================================================================

  function drawTrackedText(ctx, text, x, y, tracking = 0, maxWidth = undefined) {
    if (!tracking || typeof ctx.letterSpacing === 'string') {
      if (tracking) ctx.letterSpacing = `${tracking}px`;
      if (maxWidth !== undefined) ctx.fillText(text, x, y, maxWidth);
      else ctx.fillText(text, x, y);
      if (tracking) ctx.letterSpacing = '0px';
      return;
    }
    if (maxWidth !== undefined) ctx.fillText(text, x, y, maxWidth);
    else ctx.fillText(text, x, y);
  }

  function drawCaptionOverlay(ctx, w, h, state) {
    if (!state.showCaption) return;
    const lightBg = isBackdropLight(state);
    const customCol = (state.captionColor || '').trim();
    const ink = customCol || (lightBg ? 'rgba(20, 18, 16, 0.94)' : 'rgba(246, 244, 238, 0.96)');
    const muted = customCol
      ? (window.StagePalette.isLightColor(customCol) ? 'rgba(246,244,238,0.74)' : 'rgba(20,18,16,0.74)')
      : (lightBg ? 'rgba(20, 18, 16, 0.72)' : 'rgba(246, 244, 238, 0.74)');
    const rule = lightBg ? 'rgba(20, 18, 16, 0.18)' : 'rgba(246, 244, 238, 0.22)';

    const fontMap = {
      serif: { fam: '"Instrument Serif", Georgia, serif', defaultW: 400, sizeMul: 0.046 },
      sans: { fam: '"Plus Jakarta Sans", sans-serif', defaultW: 600, sizeMul: 0.026 },
      mono: { fam: '"JetBrains Mono", monospace', defaultW: 500, sizeMul: 0.022 },
    };
    const chosenFont = state.captionFont || (state.captionStyle === 'minimal' ? 'sans' : 'serif');
    const fSpec = fontMap[chosenFont] || fontMap.serif;
    const weight = state.captionWeight || fSpec.defaultW;
    const tracking = state.captionTracking || 0;
    const align = state.captionAlign || 'left';
    const bgMode = state.captionBg || 'none';
    const bgColor = state.captionBgColor || (lightBg ? 'rgba(255,255,255,0.82)' : 'rgba(18,18,20,0.76)');
    const pos = state.captionPos || (state.captionStyle === 'corner' ? 'corner' : 'bottom');

    const padX = Math.round(w * 0.048);
    const padY = Math.round(h * 0.048);
    const base = Math.min(w, h);
    const title = (state.captionTitle || 'Untitled Showcase').trim();
    const subtitle = (state.captionSubtitle || '').trim();
    const year = (state.captionYear || '').trim();
    const chips = state.showPaletteChips && state.palette?.length ? state.palette : [];
    const rightText = [subtitle, year].filter(Boolean).join('  ·  ').toUpperCase();

    ctx.save();

    // Free placement or pill mode
    if (pos === 'free' || bgMode === 'pill') {
      const fx = pos === 'free' ? w * (state.captionX ?? 0.5) : (align === 'left' ? padX + 12 : align === 'right' ? w - padX - 12 : w / 2);
      const fy = pos === 'free' ? h * (state.captionY ?? 0.9) : (pos === 'top' || pos === 'corner' ? padY + 26 : h - padY - 26);
      const titleSize = Math.round(base * fSpec.sizeMul * 0.85);
      const subSize = Math.round(base * 0.013);
      ctx.font = `${weight} ${titleSize}px ${fSpec.fam}`;
      const tw = ctx.measureText(title).width + Math.abs(tracking) * title.length * 0.5;
      ctx.font = `500 ${subSize}px "JetBrains Mono", monospace`;
      const sw = rightText ? ctx.measureText(rightText).width : 0;
      const boxW = Math.max(tw, sw) + 42;
      const boxH = titleSize + (rightText ? subSize + 14 : 0) + 22;
      const anchorX = pos === 'free'
        ? fx - boxW / 2
        : (align === 'left' ? padX : align === 'right' ? w - padX - boxW : w / 2 - boxW / 2);
      const anchorY = fy - boxH / 2;

      if (bgMode !== 'none') {
        roundedRect(ctx, anchorX, anchorY, boxW, boxH, bgMode === 'pill' ? 99 : 10);
        ctx.fillStyle = bgColor;
        ctx.fill();
        ctx.strokeStyle = rule;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = `${weight} ${titleSize}px ${fSpec.fam}`;
      drawTrackedText(ctx, title, anchorX + boxW / 2, anchorY + 11, tracking);
      if (rightText) {
        ctx.fillStyle = muted;
        ctx.font = `500 ${subSize}px "JetBrains Mono", monospace`;
        drawTrackedText(ctx, rightText, anchorX + boxW / 2, anchorY + 15 + titleSize, 0.8);
      }
      ctx.restore();
      return;
    }

    // Optional full-width background bar
    const barHeight = Math.round(base * 0.115);
    if (bgMode === 'bar') {
      const by = (pos === 'top' || pos === 'corner') ? 0 : h - barHeight;
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, by, w, barHeight);
      ctx.fillStyle = rule;
      ctx.fillRect(0, (pos === 'top' || pos === 'corner') ? barHeight - 1 : by, w, 1);
    }

    if (pos === 'corner') {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = `${weight} ${Math.round(base * (fSpec.sizeMul * 0.9))}px ${fSpec.fam}`;
      drawTrackedText(ctx, title, padX, padY, tracking);
      ctx.fillStyle = muted;
      ctx.font = `500 ${Math.round(base * 0.0155)}px "JetBrains Mono", monospace`;
      drawTrackedText(ctx, rightText, padX, padY + Math.round(base * 0.052), 0.6);

      if (chips.length) {
        const dotR = Math.max(5, Math.round(base * 0.008));
        chips.forEach((hex, idx) => {
          const cx = w - padX - (chips.length - 1 - idx) * (dotR * 2.8);
          ctx.fillStyle = hex;
          ctx.beginPath();
          ctx.arc(cx, padY + dotR * 1.4, dotR, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = rule;
          ctx.lineWidth = 1;
          ctx.stroke();
        });
      }
      ctx.restore();
      return;
    }

    const isTop = pos === 'top';
    const rowY = isTop ? padY : h - padY;
    const ruleY = isTop ? padY + Math.round(base * 0.068) : h - padY - Math.round(base * 0.072);

    if (state.captionStyle === 'editorial' && bgMode !== 'bar') {
      ctx.fillStyle = rule;
      ctx.fillRect(padX, ruleY, w - padX * 2, 1.5);
    }

    const titleX = align === 'center' ? w / 2 : (align === 'right' ? w - padX : padX);
    ctx.textAlign = align;
    ctx.textBaseline = isTop ? 'top' : 'bottom';
    ctx.fillStyle = ink;
    ctx.font = `${weight} ${Math.round(base * fSpec.sizeMul)}px ${fSpec.fam}`;
    drawTrackedText(ctx, title, titleX, isTop ? rowY : rowY + (chosenFont === 'serif' ? 4 : 0), tracking);

    if (align === 'left') {
      ctx.textAlign = 'right';
      ctx.fillStyle = muted;
      ctx.font = `500 ${Math.round(base * 0.015)}px "JetBrains Mono", monospace`;

      let textRight = w - padX;
      if (chips.length) {
        const chipSize = Math.max(11, Math.round(base * 0.0145));
        const chipGap = 5;
        const groupW = chips.length * chipSize + (chips.length - 1) * chipGap;
        chips.forEach((hex, idx) => {
          const cx = w - padX - groupW + idx * (chipSize + chipGap);
          const cy = isTop ? rowY + 4 : rowY - chipSize - 1;
          roundedRect(ctx, cx, cy, chipSize, chipSize, 3);
          ctx.fillStyle = hex;
          ctx.fill();
          ctx.strokeStyle = rule;
          ctx.lineWidth = 1;
          ctx.stroke();
        });
        textRight = w - padX - groupW - 18;
      }
      ctx.fillStyle = muted;
      drawTrackedText(ctx, rightText, textRight, isTop ? rowY + 4 : rowY - 1, 0.5);
    }

    ctx.restore();
  }

  // ==========================================================================
  // Social, Banner, Flyer, Invite & Logo Showcase Renderers
  // ==========================================================================

  function toHandle(title) {
    return '@' + (title || 'yourstudio')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .slice(0, 18) || '@yourstudio';
  }

  // Official-proportion Instagram UI icon paths (cached once for Canvas 2D)
  let _igPaths = null;
  function getIGPaths() {
    if (_igPaths) return _igPaths;
    if (typeof Path2D === 'undefined') return null;
    _igPaths = {
      heartOutline: new Path2D('M16.792 3.904A4.989 4.989 0 0 1 21.5 9.122c0 3.072-2.652 4.959-5.197 7.222-2.512 2.243-3.865 3.469-4.303 3.752-.477-.309-2.143-1.823-4.303-3.752C5.141 14.072 2.5 12.167 2.5 9.122a4.989 4.989 0 0 1 4.708-5.218 4.21 4.21 0 0 1 3.675 1.941c.84 1.175.98 1.763 1.12 1.763s.278-.588 1.11-1.766a4.17 4.17 0 0 1 3.679-1.938m0-2a6.04 6.04 0 0 0-4.797 2.127 6.052 6.052 0 0 0-4.787-2.127A6.985 6.985 0 0 0 .5 9.122c0 3.61 2.55 5.827 5.015 7.97.283.246.569.494.853.747l1.027.918a44.998 44.998 0 0 0 3.518 3.018 2 2 0 0 0 2.174 0 45.263 45.263 0 0 0 3.626-3.115l.922-.824c.293-.26.59-.519.885-.774 2.334-2.025 4.98-4.32 4.98-7.94a6.985 6.985 0 0 0-6.708-7.218Z'),
      heartFilled: new Path2D('M34.6 3.1c-4.5 0-7.9 1.8-10.6 5.6-2.7-3.7-6.1-5.5-10.6-5.5C6 3.1 0 9.6 0 17.6c0 7.3 5.4 12 10.6 16.5.6.5 1.3 1.1 1.9 1.7l2.3 2c4.4 3.9 6.6 5.9 7.6 6.5.5.3 1.1.5 1.6.5s1.1-.2 1.6-.5c1-.6 2.8-2.2 7.8-6.8l2-1.8c.7-.6 1.3-1.2 2-1.7C42.7 29.6 48 25 48 17.6c0-8-6-14.5-13.4-14.5z'),
      comment: new Path2D('M20.656 17.008a9.993 9.993 0 1 0-3.59 3.615L22 22Z'),
      shareOuter: new Path2D('M11.698 20.334L22 3.001H2L9.218 10.084L11.698 20.334Z'),
      shareLine: new Path2D('M22 3L9.218 10.083'),
      bookmark: new Path2D('M20 21L12 13.44L4 21V3H20V21Z'),
      verifiedSeal: new Path2D('M19.998 3.094 14.638 0l-2.972 5.15H5.432v6.354L0 14.64 3.094 20 0 25.359l5.432 3.137v5.905h5.975L14.638 40l5.36-3.094L25.358 40l3.232-5.6h6.162v-6.01L40 25.359 36.905 20 40 14.641l-5.248-3.03v-6.46h-6.419L25.358 0l-5.36 3.094Z'),
      verifiedCheck: new Path2D('M27.413 14.319l2.254 2.287-11.43 11.5-6.835-6.93 2.244-2.258 4.587 4.581 9.18-9.18Z'),
    };
    return _igPaths;
  }

  function drawIGHeart(ctx, cx, cy, size, color, filled = false) {
    const paths = getIGPaths();
    ctx.save();
    ctx.translate(cx, cy);
    if (filled && paths) {
      const s = size / 48;
      ctx.scale(s, s);
      ctx.translate(-24, -24);
      ctx.fillStyle = '#ff3040';
      ctx.fill(paths.heartFilled);
    } else if (paths) {
      const s = size / 24;
      ctx.scale(s, s);
      ctx.translate(-12, -12);
      ctx.fillStyle = color;
      ctx.fill(paths.heartOutline);
    }
    ctx.restore();
  }

  function drawIGComment(ctx, cx, cy, size, color, strokeW = 2) {
    const paths = getIGPaths();
    if (!paths) return;
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 24;
    ctx.scale(s, s);
    ctx.translate(-12, -12);
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeW;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(paths.comment);
    ctx.restore();
  }

  function drawIGShare(ctx, cx, cy, size, color, strokeW = 2) {
    const paths = getIGPaths();
    if (!paths) return;
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 24;
    ctx.scale(s, s);
    ctx.translate(-12, -11.67);
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeW;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(paths.shareLine);
    ctx.stroke(paths.shareOuter);
    ctx.restore();
  }

  function drawIGBookmark(ctx, cx, cy, size, color, filled = false, strokeW = 2) {
    const paths = getIGPaths();
    if (!paths) return;
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 24;
    ctx.scale(s, s);
    ctx.translate(-12, -12);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    if (filled) {
      ctx.fillStyle = color;
      ctx.fill(paths.bookmark);
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = strokeW;
      ctx.stroke(paths.bookmark);
    }
    ctx.restore();
  }

  function drawIGVerified(ctx, cx, cy, size) {
    const paths = getIGPaths();
    ctx.save();
    ctx.translate(cx, cy);
    if (paths) {
      const s = size / 40;
      ctx.scale(s, s);
      ctx.translate(-20, -20);
      ctx.fillStyle = '#0095f6';
      ctx.fill(paths.verifiedSeal);
      ctx.fillStyle = '#ffffff';
      ctx.fill(paths.verifiedCheck);
    } else {
      const r = size / 2;
      ctx.fillStyle = '#0095f6';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawIGMoreDots(ctx, cx, cy, size, color) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 24;
    ctx.scale(s, s);
    ctx.fillStyle = color;
    for (const dx of [-6, 0, 6]) {
      ctx.beginPath();
      ctx.arc(dx, 0, 1.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawIGClose(ctx, cx, cy, size, color, strokeW = 2.2) {
    ctx.save();
    ctx.translate(cx, cy);
    const s = size / 24;
    ctx.scale(s, s);
    ctx.strokeStyle = color;
    ctx.lineWidth = strokeW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6.5, -6.5);
    ctx.lineTo(6.5, 6.5);
    ctx.moveTo(6.5, -6.5);
    ctx.lineTo(-6.5, 6.5);
    ctx.stroke();
    ctx.restore();
  }

  function drawIGChevron(ctx, cx, cy, r, dir = 'right') {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = Math.max(4, r * 0.6);
    ctx.shadowOffsetY = Math.max(1, r * 0.14);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = '#262626';
    ctx.lineWidth = Math.max(1.4, r * 0.2);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (dir === 'right') {
      ctx.moveTo(cx - r * 0.16, cy - r * 0.34);
      ctx.lineTo(cx + r * 0.24, cy);
      ctx.lineTo(cx - r * 0.16, cy + r * 0.34);
    } else {
      ctx.moveTo(cx + r * 0.16, cy - r * 0.34);
      ctx.lineTo(cx - r * 0.24, cy);
      ctx.lineTo(cx + r * 0.16, cy + r * 0.34);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Procedural surface grain/weave pattern cache (vinyl, fabric, cotton paper)
  const _texCanvasCache = new Map();
  function drawSurfaceTexture(ctx, x, y, w, h, kind = 'paper', opacity = 0.08) {
    if (opacity <= 0) return;
    let tc = _texCanvasCache.get(kind);
    if (!tc) {
      tc = document.createElement('canvas');
      tc.width = 128;
      tc.height = 128;
      const tctx = tc.getContext('2d');
      let seed = kind === 'vinyl' ? 1337 : (kind === 'fabric' ? 4242 : 7919);
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      if (kind === 'fabric') {
        for (let py = 0; py < 128; py += 2) {
          tctx.fillStyle = py % 4 === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.2)';
          tctx.fillRect(0, py, 128, 1);
        }
        for (let px = 0; px < 128; px += 2) {
          tctx.fillStyle = px % 4 === 0 ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.14)';
          tctx.fillRect(px, 0, 1, 128);
        }
      } else if (kind === 'vinyl') {
        tctx.fillStyle = 'rgba(255,255,255,0.08)';
        for (let i = -128; i < 256; i += 6) {
          tctx.beginPath();
          tctx.moveTo(i, 0);
          tctx.lineTo(i + 128, 128);
          tctx.strokeStyle = 'rgba(0,0,0,0.12)';
          tctx.lineWidth = 0.8;
          tctx.stroke();
        }
        for (let i = 0; i < 900; i++) {
          const rx = rand() * 128;
          const ry = rand() * 128;
          tctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)';
          tctx.fillRect(rx, ry, 1.3, 1.3);
        }
      } else {
        // Fine cotton paper grain
        for (let i = 0; i < 1600; i++) {
          const rx = rand() * 128;
          const ry = rand() * 128;
          const dark = rand() > 0.52;
          tctx.fillStyle = dark ? 'rgba(60,48,34,0.18)' : 'rgba(255,252,245,0.22)';
          tctx.fillRect(rx, ry, 1 + rand() * 1.4, 1);
        }
      }
      _texCanvasCache.set(kind, tc);
    }
    const pat = ctx.createPattern(tc, 'repeat');
    if (!pat) return;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.fillStyle = pat;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function resolveAvatarImage(images, meta, state) {
    const id = meta?.avatarAssetId || state?.avatarAssetId;
    if (!id || !images?.byAssetId) return null;
    const img = images.byAssetId[id];
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  function drawIGStoryAvatar(ctx, cx, cy, outerR, bg, accent, letter, hasRing = true, avatarImg = null) {
    if (hasRing) {
      const ringGrad = ctx.createLinearGradient(cx - outerR, cy + outerR, cx + outerR, cy - outerR);
      ringGrad.addColorStop(0, '#feda75');
      ringGrad.addColorStop(0.35, '#fa7e1e');
      ringGrad.addColorStop(0.7, '#d62976');
      ringGrad.addColorStop(1, '#962fbf');
      ctx.fillStyle = ringGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR * 0.86, 0, Math.PI * 2);
      ctx.fill();
    }

    const innerR = hasRing ? outerR * 0.76 : outerR;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg && avatarImg.complete && avatarImg.naturalWidth > 0) {
      const iw = avatarImg.naturalWidth;
      const ih = avatarImg.naturalHeight;
      const scale = Math.max((innerR * 2) / iw, (innerR * 2) / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(avatarImg, cx - dw / 2, cy - dh / 2, dw, dh);
    } else {
      ctx.fillStyle = accent;
      ctx.fillRect(cx - innerR, cy - innerR, innerR * 2, innerR * 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.max(8, Math.round(innerR * 0.96))}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText((letter || 'S').charAt(0).toUpperCase(), cx, cy + 0.5);
    }
    ctx.restore();
  }

  function drawIGCaptionLine(ctx, handle, rawCaption, x, y, maxW, fontSize, ink, muted) {
    const cleanHandle = (handle || 'studio').replace(/^@/, '');
    let body = String(rawCaption || '').trim();
    const esc = cleanHandle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const prefixRe = new RegExp(`^@?${esc}\\s+`, 'i');
    if (prefixRe.test(body)) {
      body = body.replace(prefixRe, '');
    }

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = ink;
    const handleText = cleanHandle;
    const hw = Math.min(maxW, ctx.measureText(handleText).width);
    ctx.fillText(handleText, x, y, maxW);

    const gap = Math.max(4, fontSize * 0.36);
    const remW = maxW - hw - gap;
    if (body && remW > 12) {
      ctx.font = `400 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = muted || ink;
      ctx.fillText(body, x + hw + gap, y, remW);
    }
    ctx.restore();
  }

  function drawIGPost(ctx, w, h, state, images, finish, shadow) {
    const dev = state.deviceStyle || 'card';
    const isPhoneWrap = dev === 'phone' || dev === 'android' || dev === 'clay';
    const meta = state.slotMeta?.main || {};
    const isPortrait45 = meta.postAspect === '4:5';
    const headRatio = 0.125;
    const footRatio = meta.timestamp ? 0.275 : 0.245;
    const imgRatio = isPortrait45 ? 1.25 : 1.0;
    const cardAspect = 1 / (headRatio + imgRatio + footRatio);
    const maxH = h * (isPhoneWrap ? 0.8 : 0.84);
    const maxW = w * 0.68;
    let cw = maxH * cardAspect;
    let ch = maxH;
    if (cw > maxW) {
      cw = maxW;
      ch = cw / cardAspect;
    }

    const dark = !finish.light;
    const cs = state.slotStyle?.main || {};
    const r = dev === 'frameless'
      ? 0
      : (cs.radius !== undefined && cs.radius !== null
          ? Math.max(0, cs.radius)
          : Math.max(10, Math.min(26, cw * (isPhoneWrap ? 0.095 : 0.036))));
    const cardShadow = cs.shadow !== undefined && cs.shadow !== null ? cs.shadow / 100 : shadow;
    const cardBorderW = cs.borderWidth !== undefined && cs.borderWidth !== null ? cs.borderWidth : (state.borderWidth || 0);
    const cardBorderC = cs.borderColor || (dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)');
    const tiltRad = ((cs.tilt || 0) * Math.PI) / 180;
    const headH = Math.round(cw * headRatio);
    const footH = Math.round(cw * footRatio);
    const imgH = ch - headH - footH;
    const x = -cw / 2;
    const y = -ch / 2;
    const bg = dark ? '#161618' : '#ffffff';
    const ink = dark ? '#f3f2ee' : '#141416';
    const muted = dark ? '#8e8d88' : '#6e6d69';
    const accent = state.palette?.[0] || '#d47c54';
    const handle = (meta.handle || toHandle(state.captionTitle)).replace(/^@/, '');
    const subText = meta.subtitle ?? state.captionSubtitle ?? 'Brand Showcase';
    const likesText = meta.likes || '1,284 likes';
    const isVerified = meta.verified !== false;
    const isLiked = Boolean(meta.liked);
    const isSaved = Boolean(meta.saved);
    const showRing = meta.storyRing !== undefined ? Boolean(meta.storyRing) : true;
    const avatarImg = resolveAvatarImage(images, meta, state);
    const capText = meta.caption || `${handle}  ${state.captionTitle || 'New showcase'} — ${subText}`;

    ctx.save();
    if (tiltRad) ctx.rotate(tiltRad);
    registerSlotFrame(ctx, currentHitSlot, x, y, cw, ch);
    if (isPhoneWrap) {
      const bezel = Math.max(4, cw * (dev === 'clay' ? 0.022 : 0.015));
      const rail = Math.max(2, cw * 0.01);
      const outerR = r + bezel + rail * 0.65;
      applyShadow(ctx, cardShadow, 0, ch * 0.048, ch * 0.13, 1.0);
      if (dev === 'clay') {
        const clayGrad = ctx.createLinearGradient(x - bezel - rail, y - bezel - rail, x + cw + bezel + rail, y + ch + bezel + rail);
        clayGrad.addColorStop(0, finish.light ? '#ffffff' : '#3a3b42');
        clayGrad.addColorStop(0.5, finish.light ? '#ece9e2' : '#252529');
        clayGrad.addColorStop(1, finish.light ? '#c9c3b8' : '#141518');
        ctx.fillStyle = clayGrad;
      } else {
        const bgGrad = ctx.createLinearGradient(x - bezel - rail, y - bezel - rail, x + cw + bezel + rail, y + ch + bezel + rail);
        bgGrad.addColorStop(0, finish.light ? '#ffffff' : '#5e616b');
        bgGrad.addColorStop(0.45, finish.body);
        bgGrad.addColorStop(1, finish.edge);
        ctx.fillStyle = bgGrad;
      }
      roundedRect(ctx, x - bezel - rail, y - bezel - rail, cw + (bezel + rail) * 2, ch + (bezel + rail) * 2, outerR);
      ctx.fill();
      clearShadow(ctx);
      ctx.fillStyle = dev === 'clay' ? (finish.light ? '#d8d2c6' : '#151518') : '#060608';
      roundedRect(ctx, x - bezel, y - bezel, cw + bezel * 2, ch + bezel * 2, r + bezel * 0.8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 0.9;
      roundedRect(ctx, x - bezel - rail + 0.5, y - bezel - rail + 0.5, cw + (bezel + rail) * 2 - 1, ch + (bezel + rail) * 2 - 1, outerR - 0.5);
      ctx.stroke();
    } else if (dev !== 'frameless') {
      applyShadow(ctx, cardShadow, 0, ch * 0.055, ch * 0.13, 1.05);
      roundedRect(ctx, x, y, cw, ch, r);
      ctx.fillStyle = bg;
      ctx.fill();
      clearShadow(ctx);
    }

    ctx.save();
    roundedRect(ctx, x, y, cw, ch, r);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();

    // Header
    const pad = cw * 0.044;
    const avR = headH * 0.31;
    const avX = x + pad + avR;
    const avY = y + headH / 2;
    drawIGStoryAvatar(ctx, avX, avY, avR, bg, accent, (handle || 'S').charAt(0), showRing, avatarImg);

    const hasSub = Boolean(String(subText || '').trim());
    const nameSize = Math.round(headH * 0.245);
    const nameX = avX + avR + cw * 0.028;
    const nameY = hasSub ? avY - headH * 0.1 : avY;
    const handleMaxW = cw * (isVerified ? 0.52 : 0.58);
    ctx.fillStyle = ink;
    ctx.font = `600 ${nameSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(handle, nameX, nameY, handleMaxW);

    if (isVerified) {
      const hw = Math.min(handleMaxW, ctx.measureText(handle).width);
      const badgeSize = Math.max(9, nameSize * 0.88);
      drawIGVerified(ctx, nameX + hw + badgeSize * 0.5 + Math.max(3, nameSize * 0.26), nameY, badgeSize);
    }

    if (hasSub) {
      ctx.fillStyle = muted;
      ctx.font = `400 ${Math.round(headH * 0.185)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(subText, nameX, avY + headH * 0.165, cw * 0.58);
    }

    // Menu dots (•••)
    const moreSize = Math.max(15, cw * 0.056);
    drawIGMoreDots(ctx, x + cw - pad - moreSize * 0.35, avY, moreSize, ink);

    // Header hairline
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, y + headH - 1, cw, 1);

    // Main post image (strictly clipped to aperture so footer stays clean)
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y + headH, cw, imgH);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, x, y + headH, cw, imgH, state.slotMedia.main, dark ? '#1f1f22' : '#f2efe9');
    ctx.restore();

    // Solid footer bar
    const fy = y + headH + imgH;
    ctx.fillStyle = bg;
    ctx.fillRect(x, fy, cw, footH);
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, fy, cw, 1);

    // Footer icons & caption (exact Instagram 24x24 proportions + optional counts)
    const iconY = fy + footH * (meta.timestamp ? 0.21 : 0.24);
    const iconSize = Math.max(14, cw * 0.058);
    const countFont = Math.max(9, Math.round(iconSize * 0.56));
    const bookmarkX = x + cw - pad - iconSize * 0.45;
    const maxActionX = bookmarkX - iconSize * 0.95;
    let curX = x + pad + iconSize * 0.5;
    drawIGHeart(ctx, curX, iconY, iconSize, ink, isLiked);
    curX += iconSize * 1.54;
    drawIGComment(ctx, curX, iconY, iconSize, ink, 2.0);
    if (meta.comments) {
      ctx.save();
      ctx.fillStyle = ink;
      ctx.font = `600 ${countFont}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const cText = String(meta.comments);
      const cMax = Math.max(14, maxActionX - (curX + iconSize * 0.62) - iconSize * 1.4);
      ctx.fillText(cText, curX + iconSize * 0.62, iconY + 0.5, cMax);
      curX += iconSize * 0.72 + Math.min(cMax, ctx.measureText(cText).width) + iconSize * 0.56;
      ctx.restore();
    } else {
      curX += iconSize * 1.54;
    }
    if (curX < maxActionX) {
      drawIGShare(ctx, curX, iconY, iconSize, ink, 2.0);
      if (meta.shares) {
        ctx.save();
        ctx.fillStyle = ink;
        ctx.font = `600 ${countFont}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const sMax = Math.max(0, maxActionX - (curX + iconSize * 0.62));
        if (sMax > 8) ctx.fillText(String(meta.shares), curX + iconSize * 0.62, iconY + 0.5, sMax);
        ctx.restore();
      }
    }
    drawIGBookmark(ctx, bookmarkX, iconY, iconSize, ink, isSaved, 2.0);

    // Likes & caption text (bold handle + regular caption + optional timestamp)
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = ink;
    ctx.font = `600 ${Math.round(footH * (meta.timestamp ? 0.105 : 0.118))}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(likesText, x + pad, fy + footH * (meta.timestamp ? 0.4 : 0.46), cw - pad * 2);

    const capFontSize = Math.round(footH * (meta.timestamp ? 0.095 : 0.106));
    drawIGCaptionLine(ctx, handle, capText, x + pad, fy + footH * (meta.timestamp ? 0.58 : 0.67), cw - pad * 2, capFontSize, ink, dark ? '#e4e4e7' : '#262626');

    if (meta.timestamp) {
      ctx.fillStyle = muted;
      ctx.font = `500 ${Math.max(8, Math.round(footH * 0.072))}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(String(meta.timestamp).toUpperCase(), x + pad, fy + footH * 0.78, cw - pad * 2);
    }

    if (cs.tint) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = cs.tint;
      ctx.fillRect(x, y, cw, ch);
      ctx.restore();
    }

    ctx.restore();

    if (dev !== 'frameless' && !isPhoneWrap) {
      ctx.strokeStyle = cardBorderC;
      ctx.lineWidth = cardBorderW > 0 ? cardBorderW : 1.4;
      roundedRect(ctx, x, y, cw, ch, r);
      ctx.stroke();
    } else if (cardBorderW > 0 && isPhoneWrap) {
      ctx.strokeStyle = cardBorderC;
      ctx.lineWidth = cardBorderW;
      roundedRect(ctx, x, y, cw, ch, r);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStoryPhone(ctx, sw, sh, state, mainImg, mainMedia, meta, finish, shadow, dev, storyChrome, useSafeFit, avatarImg = null) {
    const isFrameless = dev === 'frameless';
    const isCard = dev === 'card' || finish.id === 'none';
    const isAndroid = dev === 'android';
    const isClay = dev === 'clay';
    const handle = (meta?.handle || toHandle(state.captionTitle)).replace(/^@/, '');

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, -sw / 2, -sh / 2, sw, sh);
    paintPhoneHardware(ctx, sw, sh, finish, shadow, dev, (x, y, cw, ch) => {
      const uiTopShift = (!isFrameless && !isCard && !isClay)
        ? (isAndroid ? ch * 0.028 : ch * 0.044)
        : 0;
      const topZone = storyChrome === 'off'
        ? (uiTopShift > 0 ? uiTopShift + ch * 0.015 : 0)
        : (storyChrome === 'minimal' ? ch * 0.055 + uiTopShift : ch * 0.13 + uiTopShift);
      const botZone = storyChrome === 'off'
        ? (!isFrameless && !isCard ? ch * 0.032 : 0)
        : (storyChrome === 'minimal' ? ch * 0.04 : ch * 0.155);

      const edgeMatte = mainImg?.complete ? sampleEdgeColor(mainImg) : '#121215';

      if (useSafeFit) {
        ctx.fillStyle = edgeMatte;
        ctx.fillRect(x, y, cw, ch);
        const safePadX = cw * 0.03;
        const safeX = x + safePadX;
        const safeY = y + topZone + ch * 0.008;
        const safeW = cw - safePadX * 2;
        const safeH = Math.max(40, ch - topZone - botZone - ch * 0.016);
        drawImageInRect(
          ctx,
          mainImg,
          safeX,
          safeY,
          safeW,
          safeH,
          { ...mainMedia, fit: 'contain' },
          edgeMatte,
        );
      } else {
        drawImageInRect(ctx, mainImg, x, y, cw, ch, mainMedia, '#121215');
      }

      if (storyChrome === 'full') {
        const topScrim = ctx.createLinearGradient(0, y, 0, y + ch * 0.19);
        topScrim.addColorStop(0, useSafeFit ? 'rgba(0,0,0,0.34)' : 'rgba(0,0,0,0.48)');
        topScrim.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = topScrim;
        ctx.fillRect(x, y, cw, ch * 0.19);

        const botScrim = ctx.createLinearGradient(0, y + ch * 0.82, 0, y + ch);
        botScrim.addColorStop(0, 'rgba(0,0,0,0)');
        botScrim.addColorStop(1, useSafeFit ? 'rgba(0,0,0,0.38)' : 'rgba(0,0,0,0.52)');
        ctx.fillStyle = botScrim;
        ctx.fillRect(x, y + ch * 0.82, cw, ch * 0.18);
      } else if (storyChrome === 'minimal') {
        const topScrim = ctx.createLinearGradient(0, y, 0, y + ch * 0.11);
        topScrim.addColorStop(0, 'rgba(0,0,0,0.32)');
        topScrim.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = topScrim;
        ctx.fillRect(x, y, cw, ch * 0.11);
      }

      const pPad = cw * 0.05;
      const barGap = cw * 0.015;
      const segW = (cw - pPad * 2 - barGap * 2) / 3;
      const barY = y + ch * 0.026 + uiTopShift;
      if (storyChrome !== 'off') {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i === 0 ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.34)';
          roundedRect(ctx, x + pPad + i * (segW + barGap), barY, segW, Math.max(2.2, ch * 0.0038), 2);
          ctx.fill();
        }
      }

      if (storyChrome === 'full') {
        const avR = cw * 0.044;
        const avX = x + pPad + avR;
        const avY = barY + ch * 0.042;
        const showRing = Boolean(meta?.storyRing);
        drawIGStoryAvatar(ctx, avX, avY, avR, 'rgba(0,0,0,0.45)', state.palette?.[0] || '#d47c54', (handle || 'S').charAt(0), showRing, avatarImg);

        const nameSize = Math.round(cw * 0.036);
        const nameX = avX + avR + cw * 0.026;
        const isStoryVerified = meta?.verified !== undefined ? Boolean(meta.verified) : false;
        const timeStr = String(meta?.timestamp || '2h');
        const ctrlSize = Math.max(12, cw * 0.062);
        const closeX = x + cw - pPad - ctrlSize * 0.35;
        const dotsX = closeX - ctrlSize * 1.15;
        ctx.font = `400 ${Math.round(cw * 0.032)}px "Plus Jakarta Sans", sans-serif`;
        const timeW = ctx.measureText(timeStr).width;
        const badgeSize = Math.max(9, nameSize * 0.9);
        const reservedRight = (isStoryVerified ? badgeSize + cw * 0.016 : 0) + timeW + cw * 0.04;
        const handleMaxW = Math.max(30, (dotsX - ctrlSize * 0.65) - nameX - reservedRight);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `600 ${nameSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(handle, nameX, avY, handleMaxW);

        let afterNameX = nameX + Math.min(handleMaxW, ctx.measureText(handle).width);
        if (isStoryVerified) {
          drawIGVerified(ctx, afterNameX + badgeSize * 0.5 + cw * 0.012, avY, badgeSize);
          afterNameX += badgeSize + cw * 0.016;
        }
        ctx.fillStyle = 'rgba(255,255,255,0.74)';
        ctx.font = `400 ${Math.round(cw * 0.032)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(timeStr, afterNameX + cw * 0.018, avY);

        // Story header right controls: More dots (•••) + Close (×)
        drawIGClose(ctx, closeX, avY, ctrlSize, '#ffffff', 2.2);
        drawIGMoreDots(ctx, dotsX, avY, ctrlSize * 0.95, '#ffffff');

        // Bottom reply bar: pill input + Heart + Share plane
        const pillH = ch * 0.054;
        const pillY = y + ch - ch * 0.088;
        const iconSize = Math.max(13, cw * 0.066);
        const iconGap = iconSize * 0.58;
        const rightIconsW = iconSize * 2 + iconGap;
        const pillW = cw - pPad * 2 - rightIconsW - cw * 0.035;
        ctx.strokeStyle = 'rgba(255,255,255,0.68)';
        ctx.lineWidth = Math.max(1.2, cw * 0.0038);
        roundedRect(ctx, x + pPad, pillY, pillW, pillH, pillH / 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.font = `400 ${Math.round(cw * 0.034)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(meta?.caption || 'Send message', x + pPad + pillH * 0.44, pillY + pillH / 2, pillW - pillH * 0.68);

        const rcy = pillY + pillH / 2;
        const shareX = x + cw - pPad - iconSize * 0.48;
        const heartX = shareX - iconSize - iconGap;
        drawIGHeart(ctx, heartX, rcy, iconSize, '#ffffff', Boolean(meta?.liked));
        drawIGShare(ctx, shareX, rcy, iconSize, '#ffffff', 1.95);
      }

      if (!isFrameless && !isCard) {
        ctx.fillStyle = 'rgba(255,255,255,0.52)';
        const barW = cw * 0.34;
        roundedRect(ctx, -barW / 2, y + ch - Math.max(8, ch * 0.015), barW, Math.max(2.5, ch * 0.005), 4);
        ctx.fill();
      }

      if (state.showGuides) {
        const gTop = ch * 0.13 + uiTopShift;
        const gBot = ch * 0.155;
        ctx.strokeStyle = 'rgba(212, 124, 84, 0.92)';
        ctx.fillStyle = 'rgba(212, 124, 84, 0.16)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.fillRect(x, y, cw, gTop);
        ctx.fillRect(x, y + ch - gBot, cw, gBot);
        ctx.strokeRect(x + 2, y + gTop, cw - 4, ch - gTop - gBot);
        ctx.setLineDash([]);
        const pillLabelW = Math.round(cw * 0.46);
        const pillLabelH = Math.round(cw * 0.068);
        roundedRect(ctx, -pillLabelW / 2, y + gTop + 10, pillLabelW, pillLabelH, pillLabelH / 2);
        ctx.fillStyle = 'rgba(18, 16, 14, 0.86)';
        ctx.fill();
        ctx.fillStyle = '#ff9c6e';
        ctx.font = `600 ${Math.round(cw * 0.027)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(useSafeFit ? 'SAFE FIT ACTIVE' : 'SAFE STORY AREA', 0, y + gTop + 10 + pillLabelH / 2 + 0.5);
      }
    });
    ctx.restore();
  }

  function drawIGStory(ctx, w, h, state, images, finish, shadow) {
    const dev = state.deviceStyle || 'phone';
    const isFrameless = dev === 'frameless';
    const isCard = dev === 'card' || finish.id === 'none';
    const isAndroid = dev === 'android';
    const maxH = h * (isFrameless ? 0.94 : (isCard ? 0.88 : 0.86));
    const maxW = w * (isFrameless ? 0.94 : 0.78);
    const aspect = isAndroid ? 9 / 20 : 9 / 19.3;
    let sh = maxH;
    let sw = sh * aspect;
    if (sw > maxW) {
      sw = maxW;
      sh = sw / aspect;
    }
    const meta = state.slotMeta?.main || {};
    const storyChrome = state.storyChrome || 'full';
    const mainMedia = state.slotMedia?.main || {};
    const useSafeFit = Boolean(state.storySafeFit) || mainMedia.fit === 'safe';
    drawStoryPhone(ctx, sw, sh, state, images.slots.main, mainMedia, meta, finish, shadow, dev, storyChrome, useSafeFit, resolveAvatarImage(images, meta, state));
  }

  function drawIGCarousel(ctx, w, h, state, images, finish, shadow) {
    const gap = Math.max(18, w * 0.022);
    const maxW = w * 0.88;
    const maxH = h * 0.78;
    const headRatio = 0.145;
    const imgRatio = 1.0; // Authentic 1:1 Instagram square post media
    const footRatio = 0.275;
    const cardRatio = headRatio + imgRatio + footRatio;

    let cw = (maxW - gap * 2) / 3;
    let ch = cw * cardRatio;
    if (ch > maxH) {
      ch = maxH;
      cw = ch / cardRatio;
    }

    const headH = Math.round(cw * headRatio);
    const imgH = Math.round(cw * imgRatio);
    const footH = ch - headH - imgH;
    const totalW = cw * 3 + gap * 2;
    const startX = -totalW / 2;
    const baseY = -ch / 2;
    const r = Math.max(10, Math.min(20, state.radius * 0.95));
    const dark = !finish.light;
    const bg = dark ? '#141416' : '#ffffff';
    const ink = dark ? '#f5f5f2' : '#141416';
    const muted = dark ? '#9a9a9e' : '#737373';
    const divider = dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
    const accent = state.palette?.[0] || '#d47c54';
    const handle = toHandle(state.captionTitle).replace('@', '');
    const slotKeys = ['main', 'secondary', 'tertiary'];
    const defaultLikes = ['1,482 likes', '2,418 likes', '1,904 likes'];
    const defaultCaptions = [
      `${handle}  ${state.captionTitle || 'New drop'} — swipe to see more`,
      `${handle}  ${state.captionSubtitle || 'Featured highlight'}`,
      `${handle}  Tap save & follow for updates`,
    ];

    slotKeys.forEach((slotKey, i) => {
      const cs = state.slotStyle?.[slotKey] || {};
      const cx = startX + i * (cw + gap) + (cs.offsetX || 0) * w;
      const lift = i === 1 ? -ch * 0.028 : ch * 0.018;
      const cy = baseY + lift + (cs.offsetY || 0) * h;
      const meta = state.slotMeta?.[slotKey] || {};
      const cardHandle = (meta.handle || handle).replace(/^@/, '');
      const cardSubtitle = meta.subtitle ?? state.captionSubtitle ?? 'Featured Post';
      const cardLikes = meta.likes || defaultLikes[i];
      const cardCaption = meta.caption || `${cardHandle}  ${(defaultCaptions[i].split('  ').slice(1).join('  '))}`;
      const isVerified = meta.verified !== undefined ? Boolean(meta.verified) : true;
      const isLiked = meta.liked !== undefined ? Boolean(meta.liked) : (i === 1);
      const isSaved = Boolean(meta.saved);
      const showRing = meta.storyRing !== undefined ? Boolean(meta.storyRing) : true;
      const cardAvatarImg = resolveAvatarImage(images, meta, state);
      const cardR = cs.radius !== undefined && cs.radius !== null ? Math.max(0, cs.radius) : r;
      const cardShadow = cs.shadow !== undefined && cs.shadow !== null ? cs.shadow / 100 : shadow * (i === 1 ? 1.08 : 0.82);
      const cardBorderW = cs.borderWidth !== undefined && cs.borderWidth !== null ? cs.borderWidth : (state.borderWidth || 0);
      const cardBorderC = cs.borderColor || (dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)');
      const tiltRad = ((cs.tilt || 0) * Math.PI) / 180;
      const cardScale = (cs.scale ?? 100) / 100;

      ctx.save();
      if (tiltRad || cardScale !== 1) {
        ctx.translate(cx + cw / 2, cy + ch / 2);
        if (tiltRad) ctx.rotate(tiltRad);
        if (cardScale !== 1) ctx.scale(cardScale, cardScale);
        ctx.translate(-(cx + cw / 2), -(cy + ch / 2));
      }
      registerSlotFrame(ctx, slotKey, cx, cy, cw, ch);
      applyShadow(ctx, cardShadow, 0, ch * 0.045, ch * 0.1, 1);
      roundedRect(ctx, cx, cy, cw, ch, cardR);
      ctx.fillStyle = bg;
      ctx.fill();
      clearShadow(ctx);

      ctx.save();
      roundedRect(ctx, cx, cy, cw, ch, cardR);
      ctx.clip();

      // --- Instagram Header Bar ---
      const pad = cw * 0.045;
      const ringR = headH * 0.31;
      const avX = cx + pad + ringR;
      const avY = cy + headH / 2;
      drawIGStoryAvatar(ctx, avX, avY, ringR, bg, accent, (cardHandle || 'S').charAt(0), showRing, cardAvatarImg);

      // Handle + scalloped Instagram verified badge
      const hasSub = Boolean(String(cardSubtitle || '').trim());
      const textX = avX + ringR + cw * 0.032;
      const nameSize = Math.max(9, Math.round(headH * 0.25));
      const nameY = hasSub ? avY - headH * 0.1 : avY;
      const handleMaxW = cw * (isVerified ? 0.48 : 0.56);
      ctx.fillStyle = ink;
      ctx.font = `600 ${nameSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(cardHandle, textX, nameY, handleMaxW);

      if (isVerified) {
        const handleW = Math.min(handleMaxW, ctx.measureText(cardHandle).width);
        const badgeSize = Math.max(8, nameSize * 0.88);
        drawIGVerified(ctx, textX + handleW + badgeSize * 0.5 + Math.max(2.5, nameSize * 0.24), nameY, badgeSize);
      }

      // Subtitle / location line
      if (hasSub) {
        ctx.fillStyle = muted;
        ctx.font = `400 ${Math.max(7.5, Math.round(headH * 0.185))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(cardSubtitle, textX, avY + headH * 0.18, cw * 0.56);
      }

      // Right menu dots (•••)
      const moreSize = Math.max(12, cw * 0.056);
      drawIGMoreDots(ctx, cx + cw - pad - moreSize * 0.35, avY, moreSize, ink);

      // Header hairline
      ctx.fillStyle = divider;
      ctx.fillRect(cx, cy + headH - 1, cw, 1);

      // --- Strictly Clipped 1:1 Media Area ---
      const iy = cy + headH;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx, iy, cw, imgH);
      ctx.clip();
      const img = images.slots[slotKey] || images.slots.main;
      currentHitSlot = slotKey;
      drawImageInRect(ctx, img, cx, iy, cw, imgH, state.slotMedia[slotKey], dark ? '#1b1b1e' : '#f4f4f4');

      // Subtle 1/3, 2/3, 3/3 translucent IG counter pill
      const pillW = Math.max(30, cw * 0.135);
      const pillH = Math.max(17, cw * 0.068);
      roundedRect(ctx, cx + cw - pillW - 10, iy + 10, pillW, pillH, pillH / 2);
      ctx.fillStyle = 'rgba(18, 18, 20, 0.72)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = `600 ${Math.max(8, Math.round(pillH * 0.5))}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${i + 1}/3`, cx + cw - pillW / 2 - 10, iy + 10 + pillH / 2 + 0.5);

      // Floating Instagram carousel next/prev chevron
      const chevR = Math.max(9, cw * 0.038);
      if (i < 2) {
        drawIGChevron(ctx, cx + cw - chevR - 9, iy + imgH / 2, chevR, 'right');
      }
      if (i > 0) {
        drawIGChevron(ctx, cx + chevR + 9, iy + imgH / 2, chevR, 'left');
      }
      ctx.restore();

      // --- Solid Instagram Footer Bar ---
      const fy = iy + imgH;
      ctx.fillStyle = bg;
      ctx.fillRect(cx, fy, cw, footH);
      ctx.fillStyle = divider;
      ctx.fillRect(cx, fy, cw, 1);

      const iconY = fy + footH * 0.26;
      const iconSize = Math.max(11, cw * 0.056);
      const iconStep = iconSize * 1.48;
      const hx = cx + pad + iconSize * 0.5;
      drawIGHeart(ctx, hx, iconY, iconSize, ink, isLiked);
      drawIGComment(ctx, hx + iconStep, iconY, iconSize, ink, 2.0);
      drawIGShare(ctx, hx + iconStep * 2, iconY, iconSize, ink, 2.0);

      // Centered Instagram carousel dots (active dot in IG blue #0095f6)
      const dotR = Math.max(2.1, footH * 0.03);
      for (let d = 0; d < 3; d++) {
        ctx.fillStyle = d === i ? '#0095f6' : (dark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.2)');
        ctx.beginPath();
        ctx.arc(cx + cw / 2 + (d - 1) * dotR * 3.1, iconY, d === i ? dotR * 1.15 : dotR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bookmark ribbon right
      drawIGBookmark(ctx, cx + cw - pad - iconSize * 0.45, iconY, iconSize, ink, isSaved, 2.0);

      // Likes & caption (bold handle + regular caption + optional timestamp)
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = ink;
      ctx.font = `600 ${Math.max(8, Math.round(footH * (meta.timestamp ? 0.106 : 0.118)))}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(cardLikes, cx + pad, fy + footH * (meta.timestamp ? 0.44 : 0.49), cw - pad * 2);

      const capFontSize = Math.max(7.5, Math.round(footH * (meta.timestamp ? 0.094 : 0.104)));
      drawIGCaptionLine(ctx, cardHandle, cardCaption, cx + pad, fy + footH * (meta.timestamp ? 0.62 : 0.70), cw - pad * 2, capFontSize, ink, dark ? '#d4d4d8' : '#262626');

      if (meta.timestamp) {
        ctx.fillStyle = muted;
        ctx.font = `500 ${Math.max(6.5, Math.round(footH * 0.068))}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(String(meta.timestamp).toUpperCase(), cx + pad, fy + footH * 0.79, cw - pad * 2);
      }

      if (cs.tint) {
        ctx.save();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = cs.tint;
        ctx.fillRect(cx, cy, cw, ch);
        ctx.restore();
      }

      ctx.restore();

      // Crisp subtle or custom border around IG card
      ctx.strokeStyle = cardBorderC;
      ctx.lineWidth = cardBorderW > 0 ? cardBorderW : 1.2;
      roundedRect(ctx, cx, cy, cw, ch, cardR);
      ctx.stroke();
      ctx.restore();
    });
  }

  function drawBannerLinkedIn(ctx, w, h, state, images, finish, shadow) {
    const cw = Math.min(w * 0.84, h * 1.92);
    const bannerH = cw / 4; // Exact LinkedIn 1584×396 (4:1)
    const bodyH = bannerH * 1.24;
    const ch = bannerH + bodyH;
    const x = -cw / 2;
    const y = -ch / 2;
    const r = Math.max(8, cw * 0.016);
    const dark = !finish.light;
    const bg = dark ? '#1a1b1f' : '#ffffff';
    const ink = dark ? '#f3f2ee' : '#18181a';
    const muted = dark ? '#9a9994' : '#666560';
    const accent = state.palette?.[0] || '#0a66c2';

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, x, y, cw, ch);
    applyShadow(ctx, shadow, 0, ch * 0.06, ch * 0.14, 1.05);
    roundedRect(ctx, x, y, cw, ch, r);
    ctx.fillStyle = bg;
    ctx.fill();
    clearShadow(ctx);

    ctx.save();
    roundedRect(ctx, x, y, cw, ch, r);
    ctx.clip();

    // Banner 4:1 graphic
    drawImageInRect(ctx, images.slots.main, x, y, cw, bannerH, state.slotMedia.main, dark ? '#24252a' : '#dbe3ea');

    // Optional avatar cover safe zone
    if (state.showGuides) {
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(x + cw * 0.22, y + 6, cw * 0.74, bannerH - 12);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(bannerH * 0.085)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('SAFE BANNER ZONE', x + cw - cw * 0.05, y + 12);
    }

    // Profile body
    ctx.fillStyle = bg;
    ctx.fillRect(x, y + bannerH, cw, bodyH);

    // Overlapping avatar circle (supports custom avatar image)
    const avR = bannerH * 0.36;
    const avX = x + cw * 0.048 + avR;
    const avY = y + bannerH;
    const liAvatarImg = resolveAvatarImage(images, state.slotMeta?.main, state);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(avX, avY, avR + Math.max(4, cw * 0.006), 0, Math.PI * 2);
    ctx.fill();
    drawIGStoryAvatar(ctx, avX, avY, avR, bg, accent, (state.captionTitle || 'A').charAt(0), false, liAvatarImg);

    // Profile name & headline
    const tx = x + cw * 0.048;
    const ty = y + bannerH + avR + bodyH * 0.07;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = ink;
    ctx.font = `700 ${Math.round(bodyH * 0.125)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(state.captionTitle || 'Your Name / Studio', tx, ty);

    ctx.fillStyle = muted;
    ctx.font = `400 ${Math.round(bodyH * 0.088)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(state.captionSubtitle || 'Brand Designer · Visual Identity & Digital Product', tx, ty + bodyH * 0.16);

    // Subtle button pills
    const btnY = ty + bodyH * 0.31;
    const btnH = Math.max(22, bodyH * 0.145);
    roundedRect(ctx, tx, btnY, cw * 0.125, btnH, btnH / 2);
    ctx.fillStyle = '#0a66c2';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `600 ${Math.round(btnH * 0.42)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Follow', tx + cw * 0.0625, btnY + btnH / 2 + 0.5);

    roundedRect(ctx, tx + cw * 0.14, btnY, cw * 0.135, btnH, btnH / 2);
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.fillText('Message', tx + cw * 0.2075, btnY + btnH / 2 + 0.5);

    ctx.restore();
    ctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
    ctx.lineWidth = 1.4;
    roundedRect(ctx, x, y, cw, ch, r);
    ctx.stroke();
    ctx.restore();
  }

  function drawBannerSocial(ctx, w, h, state, images, finish, shadow) {
    const mode = state.socialChrome || 'none';
    const aspect = mode === 'youtube' ? 2560 / 423 : 3 / 1;
    const dark = !finish.light;
    const bg = dark ? '#0f0f11' : '#ffffff';
    const ink = dark ? '#f3f2ee' : '#0f1419';
    const muted = dark ? '#9a999e' : '#536471';
    const accent = state.palette?.[0] || '#d47c54';
    const avatarImg = resolveAvatarImage(images, state.slotMeta?.main, state);
    const title = state.captionTitle || 'Atelier Kova';
    const handle = (state.slotMeta?.main?.handle || toHandle(title)).replace(/^@/, '');
    const subtitle = state.captionSubtitle || (mode === 'youtube' ? '48.2K subscribers · 124 videos' : 'Visual design studio & creative direction');

    if (mode === 'youtube' || mode === 'x') {
      const cw = Math.min(w * 0.86, h * 1.9);
      const bannerH = cw / (mode === 'youtube' ? 4.2 : 3);
      const bodyH = mode === 'youtube' ? bannerH * 0.95 : bannerH * 0.92;
      const ch = bannerH + bodyH;
      const x = -cw / 2;
      const y = -ch / 2;
      const r = Math.max(8, cw * 0.014);

      ctx.save();
      registerSlotFrame(ctx, currentHitSlot, x, y, cw, ch);
      applyShadow(ctx, shadow, 0, ch * 0.06, ch * 0.14, 1.05);
      roundedRect(ctx, x, y, cw, ch, r);
      ctx.fillStyle = bg;
      ctx.fill();
      clearShadow(ctx);

      ctx.save();
      roundedRect(ctx, x, y, cw, ch, r);
      ctx.clip();

      drawImageInRect(ctx, images.slots.main, x, y, cw, bannerH, state.slotMedia.main, dark ? '#1c1c1e' : '#e5e7eb');

      if (state.showGuides) {
        const safeW = cw * 0.6;
        const safeH = bannerH * 0.64;
        ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(-safeW / 2, y + (bannerH - safeH) / 2, safeW, safeH);
        ctx.setLineDash([]);
        ctx.fillStyle = '#ff9c6e';
        ctx.font = `600 ${Math.round(Math.max(9, bannerH * 0.075))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('ALL-DEVICE SAFE AREA', 0, y + (bannerH - safeH) / 2 + 8);
      }

      ctx.fillStyle = bg;
      ctx.fillRect(x, y + bannerH, cw, bodyH);

      if (mode === 'youtube') {
        const avR = bodyH * 0.34;
        const avX = x + cw * 0.048 + avR;
        const avY = y + bannerH + bodyH * 0.5;
        drawIGStoryAvatar(ctx, avX, avY, avR, bg, accent, title.charAt(0), false, avatarImg);

        const tx = avX + avR + cw * 0.028;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = ink;
        ctx.font = `700 ${Math.round(bodyH * 0.18)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(title, tx, avY - bodyH * 0.24, cw * 0.52);

        ctx.fillStyle = muted;
        ctx.font = `400 ${Math.round(bodyH * 0.105)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(`@${handle} · ${subtitle}`, tx, avY - bodyH * 0.02, cw * 0.55);

        // Subscribe pill button
        const btnH = Math.max(22, bodyH * 0.22);
        const btnW = cw * 0.14;
        const btnY = avY + bodyH * 0.13;
        roundedRect(ctx, tx, btnY, btnW, btnH, btnH / 2);
        ctx.fillStyle = dark ? '#f1f1f1' : '#0f0f0f';
        ctx.fill();
        ctx.fillStyle = dark ? '#0f0f0f' : '#ffffff';
        ctx.font = `600 ${Math.round(btnH * 0.4)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Subscribe', tx + btnW / 2, btnY + btnH / 2 + 0.5);
      } else {
        // X / Twitter profile header
        const avR = bannerH * 0.34;
        const avX = x + cw * 0.045 + avR;
        const avY = y + bannerH;
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(avX, avY, avR + Math.max(4, cw * 0.0055), 0, Math.PI * 2);
        ctx.fill();
        drawIGStoryAvatar(ctx, avX, avY, avR, bg, accent, title.charAt(0), false, avatarImg);

        // Follow pill on top-right
        const btnH = Math.max(22, bodyH * 0.19);
        const btnW = cw * 0.125;
        const btnX = x + cw - cw * 0.045 - btnW;
        const btnY = y + bannerH + bodyH * 0.1;
        roundedRect(ctx, btnX, btnY, btnW, btnH, btnH / 2);
        ctx.fillStyle = dark ? '#eff3f4' : '#0f1419';
        ctx.fill();
        ctx.fillStyle = dark ? '#0f1419' : '#ffffff';
        ctx.font = `700 ${Math.round(btnH * 0.42)}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Follow', btnX + btnW / 2, btnY + btnH / 2 + 0.5);

        const tx = x + cw * 0.045;
        const nameY = y + bannerH + avR + bodyH * 0.07;
        const nameSize = Math.round(bodyH * 0.145);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = ink;
        ctx.font = `700 ${nameSize}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(title, tx, nameY, cw * 0.56);
        if (state.slotMeta?.main?.verified !== false) {
          const tw = Math.min(cw * 0.56, ctx.measureText(title).width);
          drawIGVerified(ctx, tx + tw + nameSize * 0.55 + 4, nameY, Math.max(10, nameSize * 0.88));
        }

        ctx.fillStyle = muted;
        ctx.font = `400 ${Math.round(bodyH * 0.095)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(`@${handle}`, tx, nameY + bodyH * 0.145, cw * 0.5);

        ctx.fillStyle = ink;
        ctx.font = `400 ${Math.round(bodyH * 0.098)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText(subtitle, tx, nameY + bodyH * 0.285, cw * 0.86);
      }

      ctx.restore();
      ctx.strokeStyle = dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
      ctx.lineWidth = 1.4;
      roundedRect(ctx, x, y, cw, ch, r);
      ctx.stroke();
      ctx.restore();
      return;
    }

    let bw = w * 0.86;
    let bh = bw / aspect;
    if (bh > h * 0.62) {
      bh = h * 0.62;
      bw = bh * aspect;
    }

    const r = Math.max(6, state.radius * 0.7);
    const x = -bw / 2;
    const y = -bh / 2;

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, x, y, bw, bh);
    applyShadow(ctx, shadow, 0, bh * 0.09, bh * 0.2, 1.05);
    roundedRect(ctx, x, y, bw, bh, r);
    ctx.fillStyle = '#141416';
    ctx.fill();
    clearShadow(ctx);

    ctx.save();
    roundedRect(ctx, x, y, bw, bh, r);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, x, y, bw, bh, state.slotMedia.main, '#1c1c1e');

    if (state.showGuides) {
      const safeW = bw * 0.6;
      const safeH = bh * 0.64;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(x, y, (bw - safeW) / 2, bh);
      ctx.fillRect(x + bw - (bw - safeW) / 2, y, (bw - safeW) / 2, bh);
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(-safeW / 2, -safeH / 2, safeW, safeH);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(bh * 0.065)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('ALL-DEVICE SAFE AREA', 0, -safeH / 2 + 10);
    }

    ctx.restore();
    if (finish.id !== 'none') {
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.6;
      roundedRect(ctx, x, y, bw, bh, r);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGrommet(ctx, gx, gy, outerR, isBrass) {
    ctx.save();
    // Subtle inset shadow behind metal ring
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.beginPath();
    ctx.arc(gx, gy + outerR * 0.16, outerR * 1.15, 0, Math.PI * 2);
    ctx.fill();

    // Metal flange gradient
    const mg = ctx.createLinearGradient(gx - outerR, gy - outerR, gx + outerR, gy + outerR);
    if (isBrass) {
      mg.addColorStop(0, '#f2dfa8');
      mg.addColorStop(0.5, '#b89143');
      mg.addColorStop(1, '#6e521e');
    } else {
      mg.addColorStop(0, '#f3f4f6');
      mg.addColorStop(0.5, '#9ea3ad');
      mg.addColorStop(1, '#4f535b');
    }
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(gx, gy, outerR, 0, Math.PI * 2);
    ctx.fill();

    // Dark punched eyelet hole
    ctx.fillStyle = '#1b1b1d';
    ctx.beginPath();
    ctx.arc(gx, gy, outerR * 0.48, 0, Math.PI * 2);
    ctx.fill();

    // Inner metallic rim highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(0.8, outerR * 0.12);
    ctx.beginPath();
    ctx.arc(gx, gy, outerR * 0.56, Math.PI * 0.9, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();
  }

  function drawBannerOutdoor(ctx, w, h, state, images, finish, shadow) {
    const aspect = 2.5;
    let bw = w * 0.80;
    let bh = bw / aspect;
    if (bh > h * 0.58) {
      bh = h * 0.58;
      bw = bh * aspect;
    }

    const x = -bw / 2;
    const y = -bh / 2;
    const hem = Math.max(10, Math.min(20, bh * 0.055));
    const gromR = Math.max(4.5, Math.min(9.5, hem * 0.52));
    const isBrass = finish.id === 'brass' || finish.id === 'oak' || finish.id === 'walnut';
    const isFrameless = finish.id === 'none';

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, x, y, bw, bh);

    // Corner bungee tie cords (subtle diagonal tension lines)
    if (!isFrameless) {
      const cordLenX = Math.max(26, bw * 0.052);
      const cordLenY = Math.max(14, bh * 0.09);
      const gromOff = hem * 0.65;
      const corners = [
        [x + gromOff, y + gromOff, x - cordLenX, y - cordLenY],
        [x + bw - gromOff, y + gromOff, x + bw + cordLenX, y - cordLenY],
        [x + gromOff, y + bh - gromOff, x - cordLenX, y + bh + cordLenY],
        [x + bw - gromOff, y + bh - gromOff, x + bw + cordLenX, y + bh + cordLenY],
      ];
      ctx.save();
      ctx.strokeStyle = finish.light ? '#3d3c3a' : '#2a2a2d';
      ctx.lineWidth = Math.max(2.2, gromR * 0.44);
      ctx.lineCap = 'round';
      corners.forEach(([x1, y1, x2, y2]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        // Tiny cord highlight
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = Math.max(0.8, gromR * 0.14);
        ctx.beginPath();
        ctx.moveTo(x1, y1 - 0.8);
        ctx.lineTo(x2, y2 - 0.8);
        ctx.stroke();
        ctx.strokeStyle = finish.light ? '#3d3c3a' : '#2a2a2d';
        ctx.lineWidth = Math.max(2.2, gromR * 0.44);
      });
      ctx.restore();
    }

    // Cast wall shadow behind stretched vinyl sheet
    applyShadow(ctx, shadow, 0, bh * 0.075, bh * 0.17, 1.05);
    roundedRect(ctx, x, y, bw, bh, 3);
    ctx.fillStyle = '#f4f2ed';
    ctx.fill();
    clearShadow(ctx);

    // Artwork clipped inside vinyl banner
    ctx.save();
    roundedRect(ctx, x, y, bw, bh, 3);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, x, y, bw, bh, state.slotMedia.main, '#eae7e1');
    drawSurfaceTexture(ctx, x, y, bw, bh, 'vinyl', 0.14);

    // Subtle fabric tension ripple shading (realistic taut vinyl waves)
    const wave = ctx.createLinearGradient(x, y, x + bw, y);
    wave.addColorStop(0, 'rgba(0,0,0,0.09)');
    wave.addColorStop(0.14, 'rgba(255,255,255,0.08)');
    wave.addColorStop(0.32, 'rgba(0,0,0,0.045)');
    wave.addColorStop(0.5, 'rgba(255,255,255,0.06)');
    wave.addColorStop(0.68, 'rgba(0,0,0,0.05)');
    wave.addColorStop(0.86, 'rgba(255,255,255,0.07)');
    wave.addColorStop(1, 'rgba(0,0,0,0.1)');
    ctx.fillStyle = wave;
    ctx.fillRect(x, y, bw, bh);

    // Subtle top/bottom welded hem bevel shading
    const topHemG = ctx.createLinearGradient(0, y, 0, y + hem * 1.45);
    topHemG.addColorStop(0, 'rgba(255,255,255,0.16)');
    topHemG.addColorStop(0.75, 'rgba(0,0,0,0.04)');
    topHemG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topHemG;
    ctx.fillRect(x, y, bw, hem * 1.45);

    const botHemG = ctx.createLinearGradient(0, y + bh - hem * 1.45, 0, y + bh);
    botHemG.addColorStop(0, 'rgba(0,0,0,0)');
    botHemG.addColorStop(0.3, 'rgba(0,0,0,0.05)');
    botHemG.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = botHemG;
    ctx.fillRect(x, y + bh - hem * 1.45, bw, hem * 1.45);

    // Stitched reinforced hem seam line
    if (!isFrameless) {
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(x + hem * 1.15, y + hem * 1.15, bw - hem * 2.3, bh - hem * 2.3);
      ctx.setLineDash([]);
    }

    // Optional print safe-area & grommet guide
    if (state.showGuides) {
      const safePad = hem * 2.2;
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(x + safePad, y + safePad, bw - safePad * 2, bh - safePad * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(Math.max(10, bh * 0.058))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('SAFE PRINT AREA (GROMMET MARGIN)', 0, y + safePad + 8);
    }
    ctx.restore();

    // Subtle crisp edge stroke
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1.1;
    roundedRect(ctx, x, y, bw, bh, 3);
    ctx.stroke();

    // Metal grommets around perimeter (top & bottom rows + mid sides)
    if (!isFrameless) {
      const gromOff = hem * 0.65;
      const topCols = 5;
      for (let i = 0; i < topCols; i++) {
        const gx = x + gromOff + ((bw - gromOff * 2) * i) / (topCols - 1);
        drawGrommet(ctx, gx, y + gromOff, gromR, isBrass);
        drawGrommet(ctx, gx, y + bh - gromOff, gromR, isBrass);
      }
      drawGrommet(ctx, x + gromOff, y + bh / 2, gromR * 0.94, isBrass);
      drawGrommet(ctx, x + bw - gromOff, y + bh / 2, gromR * 0.94, isBrass);
    }

    ctx.restore();
  }

  function drawBannerBillboard(ctx, w, h, state, images, finish, shadow) {
    const isFrameless = finish.id === 'none';
    const aspect = 2.4;
    let maxW = w * 0.78;
    let maxH = h * (isFrameless ? 0.64 : 0.46);
    let bw = maxW;
    let bh = bw / aspect;
    if (bh > maxH) {
      bh = maxH;
      bw = bh * aspect;
    }

    const frameT = isFrameless ? 0 : Math.max(8, bw * 0.015);
    const outerW = bw + frameT * 2;
    const outerH = bh + frameT * 2;
    const bx = -bw / 2;
    const by = -h * 0.09 - bh / 2;
    const fx = bx - frameT;
    const fy = by - frameT;

    const steelDark = finish.light ? '#4f545c' : '#1b1d21';
    const steelMid = finish.light ? '#7c828c' : '#2f3238';
    const steelHi = finish.light ? '#b7bcc4' : '#585c66';

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, bx, by, bw, bh);

    // Architectural support monopole / column with grounded footing inside canvas
    if (!isFrameless) {
      const poleW = Math.max(24, bw * 0.072);
      const poleTop = fy + outerH;
      const footBaseY = Math.min(h * 0.41, poleTop + h * 0.3);
      const poleH = Math.max(bh * 0.42, footBaseY - poleTop);
      const baseW = poleW * 2.15;
      const baseH = Math.max(10, poleW * 0.28);

      // Ground contact shadow right underneath steel plinth
      const baseGrad = ctx.createRadialGradient(0, footBaseY + baseH * 0.7, 4, 0, footBaseY + baseH * 0.7, baseW * 1.4);
      baseGrad.addColorStop(0, `rgba(0,0,0,${Math.min(0.45, shadow * 0.42)})`);
      baseGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = baseGrad;
      ctx.beginPath();
      ctx.ellipse(0, footBaseY + baseH * 0.7, baseW * 1.4, Math.max(9, baseH * 0.9), 0, 0, Math.PI * 2);
      ctx.fill();

      // Monopole cylinder
      applyShadow(ctx, shadow * 0.7, 0, 10, 22, 0.85);
      const pg = ctx.createLinearGradient(-poleW / 2, 0, poleW / 2, 0);
      pg.addColorStop(0, steelDark);
      pg.addColorStop(0.28, steelHi);
      pg.addColorStop(0.62, steelMid);
      pg.addColorStop(1, steelDark);
      ctx.fillStyle = pg;
      ctx.fillRect(-poleW / 2, poleTop, poleW, poleH);
      clearShadow(ctx);

      // Steel bolted baseplate flange at bottom of monopole
      const bpGrad = ctx.createLinearGradient(-baseW / 2, 0, baseW / 2, 0);
      bpGrad.addColorStop(0, steelDark);
      bpGrad.addColorStop(0.3, steelHi);
      bpGrad.addColorStop(0.7, steelMid);
      bpGrad.addColorStop(1, steelDark);
      roundedRect(ctx, -baseW / 2, footBaseY - baseH * 0.3, baseW, baseH, 3);
      ctx.fillStyle = bpGrad;
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(-baseW / 2, footBaseY + baseH * 0.48, baseW, baseH * 0.22);

      // Gusset collar & horizontal truss bracket under billboard
      const trussH = Math.max(10, bh * 0.055);
      ctx.fillStyle = steelDark;
      ctx.fillRect(-bw * 0.34, poleTop, bw * 0.68, trussH);
      ctx.fillStyle = steelHi;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(-bw * 0.34, poleTop + 1, bw * 0.68, 2);
      ctx.globalAlpha = 1;
      // Diagonal knee braces from pole to truss
      ctx.strokeStyle = steelDark;
      ctx.lineWidth = Math.max(4, poleW * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-poleW * 0.4, poleTop + Math.min(poleH * 0.55, bh * 0.26));
      ctx.lineTo(-bw * 0.24, poleTop + trussH * 0.5);
      ctx.moveTo(poleW * 0.4, poleTop + Math.min(poleH * 0.55, bh * 0.26));
      ctx.lineTo(bw * 0.24, poleTop + trussH * 0.5);
      ctx.stroke();
    }

    // Main outer steel molding frame
    applyShadow(ctx, shadow, 0, bh * 0.08, bh * 0.19, 1.1);
    if (!isFrameless) {
      const fg = ctx.createLinearGradient(fx, fy, fx + outerW, fy + outerH);
      fg.addColorStop(0, steelHi);
      fg.addColorStop(0.25, steelMid);
      fg.addColorStop(1, steelDark);
      roundedRect(ctx, fx, fy, outerW, outerH, 4);
      ctx.fillStyle = fg;
      ctx.fill();
    } else {
      roundedRect(ctx, bx, by, bw, bh, 4);
      ctx.fillStyle = '#18181b';
      ctx.fill();
    }
    clearShadow(ctx);

    // Artwork panel
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, bx, by, bw, bh, state.slotMedia.main, '#1e1e22');
    drawSurfaceTexture(ctx, bx, by, bw, bh, 'vinyl', 0.1);

    // Subtle outdoor sky sheen across glass/vinyl billboard face
    const sheen = ctx.createLinearGradient(bx, by, bx + bw * 0.45, by + bh);
    sheen.addColorStop(0, 'rgba(255,255,255,0.09)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(bx, by, bw, bh);

    // Subtle warm glow upward from bottom floodlights
    if (!isFrameless) {
      for (const frac of [0.2, 0.5, 0.8]) {
        const lx = bx + bw * frac;
        const glow = ctx.createRadialGradient(lx, by + bh, 2, lx, by + bh, bh * 0.52);
        glow.addColorStop(0, 'rgba(255, 244, 214, 0.19)');
        glow.addColorStop(1, 'rgba(255, 244, 214, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(bx, by, bw, bh);
      }
    }

    if (state.showGuides) {
      const sp = Math.max(12, bh * 0.08);
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(bx + sp, by + sp, bw - sp * 2, bh - sp * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(Math.max(10, bh * 0.06))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('BILLBOARD VIEWABLE SAFE ZONE', 0, by + sp + 8);
    }
    ctx.restore();

    // Inner recessed bevel shadow
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);

    // Maintenance catwalk rail & 3 floodlight arms along bottom edge
    if (!isFrameless) {
      const railY = fy + outerH + Math.max(8, bh * 0.048);
      const armLen = Math.max(14, bh * 0.09);
      ctx.strokeStyle = steelDark;
      ctx.lineWidth = Math.max(1.8, bh * 0.009);
      ctx.beginPath();
      ctx.moveTo(fx + frameT * 0.5, railY);
      ctx.lineTo(fx + outerW - frameT * 0.5, railY);
      ctx.stroke();

      // Catwalk vertical stanchions
      const posts = 8;
      for (let i = 0; i < posts; i++) {
        const px = fx + frameT + ((outerW - frameT * 2) * i) / (posts - 1);
        ctx.beginPath();
        ctx.moveTo(px, fy + outerH);
        ctx.lineTo(px, railY);
        ctx.stroke();
      }

      // Three floodlight fixtures extending outward from catwalk
      for (const frac of [0.2, 0.5, 0.8]) {
        const lx = bx + bw * frac;
        ctx.strokeStyle = steelDark;
        ctx.lineWidth = Math.max(2.4, bh * 0.013);
        ctx.beginPath();
        ctx.moveTo(lx, fy + outerH);
        ctx.lineTo(lx, railY + armLen * 0.55);
        ctx.stroke();
        // Fixture hood
        roundedRect(ctx, lx - 10, railY + armLen * 0.36, 20, 6.5, 2);
        ctx.fillStyle = steelDark;
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 240, 198, 0.88)';
        ctx.fillRect(lx - 7, railY + armLen * 0.34, 14, 2);
      }
    }

    ctx.restore();
  }

  function drawBannerRollup(ctx, w, h, state, images, finish, shadow) {
    const isFrameless = finish.id === 'none';
    const aspect = 85 / 200; // True 85×200 cm retractable standee
    let bh = h * (isFrameless ? 0.88 : 0.77);
    let bw = bh * aspect;
    if (bw > w * 0.44) {
      bw = w * 0.44;
      bh = bw / aspect;
    }

    const bx = -bw / 2;
    const by = -bh / 2 - (isFrameless ? 0 : h * 0.025);
    const barH = Math.max(8, bw * 0.044);
    const baseW = bw * 1.07;
    const baseH = Math.max(18, bw * 0.14);

    const metalDark = finish.light ? '#7e8289' : '#18191d';
    const metalMid = finish.light ? '#c9ccd1' : '#3a3d45';
    const metalHi = finish.light ? '#f5f6f8' : '#737782';

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, bx, by, bw, bh);

    // Soft studio floor shadow
    const floorY = by + bh + baseH * 0.88;
    const floorGrad = ctx.createRadialGradient(0, floorY, 6, 0, floorY, baseW * 0.82);
    floorGrad.addColorStop(0, `rgba(0,0,0,${Math.min(0.45, shadow * 0.42)})`);
    floorGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.ellipse(0, floorY, baseW * 0.82, Math.max(12, baseH * 0.56), 0, 0, Math.PI * 2);
    ctx.fill();

    // Stabilizer swing-out feet beneath cassette (scaled proportionally)
    if (!isFrameless) {
      const footW = Math.max(14, baseW * 0.068);
      ctx.fillStyle = '#1b1c1f';
      for (const side of [-1, 1]) {
        const fx = side * baseW * 0.34;
        roundedRect(ctx, fx - footW / 2, by + bh + baseH * 0.72, footW, baseH * 0.3, Math.min(5, footW * 0.25));
        ctx.fill();
        ctx.fillStyle = metalMid;
        roundedRect(ctx, fx - footW * 0.42, by + bh + baseH * 0.65, footW * 0.84, baseH * 0.18, 2);
        ctx.fill();
        ctx.fillStyle = '#1b1c1f';
      }
    }

    // Banner sheet drop shadow & artwork
    applyShadow(ctx, shadow * 0.85, bw * 0.04, bh * 0.025, bw * 0.24, 1.0);
    ctx.fillStyle = '#f8f7f4';
    ctx.fillRect(bx, by, bw, bh);
    clearShadow(ctx);

    ctx.save();
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, bx, by, bw, bh, state.slotMedia.main, '#f2efe9');
    drawSurfaceTexture(ctx, bx, by, bw, bh, 'vinyl', 0.11);

    // Subtle vertical curl highlight (authentic retractable vinyl curvature)
    const curl = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    curl.addColorStop(0, 'rgba(0,0,0,0.12)');
    curl.addColorStop(0.12, 'rgba(255,255,255,0.09)');
    curl.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    curl.addColorStop(0.88, 'rgba(0,0,0,0.04)');
    curl.addColorStop(1, 'rgba(0,0,0,0.15)');
    ctx.fillStyle = curl;
    ctx.fillRect(bx, by, bw, bh);

    // Subtle shadow cast by top aluminum snap rail
    if (!isFrameless) {
      const topS = ctx.createLinearGradient(0, by, 0, by + barH * 1.4);
      topS.addColorStop(0, 'rgba(0,0,0,0.22)');
      topS.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topS;
      ctx.fillRect(bx, by, bw, barH * 1.4);
    }

    if (state.showGuides) {
      const gPad = Math.max(8, bw * 0.06);
      const botHide = bh * 0.06;
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(bx + gPad, by + gPad, bw - gPad * 2, bh - gPad - botHide);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(Math.max(8, bw * 0.048))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('85×200 SAFE', 0, by + gPad + 8);
    }
    ctx.restore();

    // Top aluminum clamp bar
    if (!isFrameless) {
      const tg = ctx.createLinearGradient(0, by - barH * 0.65, 0, by + barH * 0.35);
      tg.addColorStop(0, metalHi);
      tg.addColorStop(0.5, metalMid);
      tg.addColorStop(1, metalDark);
      roundedRect(ctx, bx - 3, by - barH * 0.65, bw + 6, barH, 2.5);
      ctx.fillStyle = tg;
      ctx.fill();

      // Side plastic end caps
      ctx.fillStyle = metalDark;
      ctx.fillRect(bx - 4, by - barH * 0.65, 4, barH);
      ctx.fillRect(bx + bw, by - barH * 0.65, 4, barH);

      // Retractable weighted aluminum cassette base
      const cx = -baseW / 2;
      const cy = by + bh;
      const bg = ctx.createLinearGradient(0, cy, 0, cy + baseH);
      bg.addColorStop(0, metalHi);
      bg.addColorStop(0.26, metalMid);
      bg.addColorStop(0.76, metalDark);
      bg.addColorStop(1, '#121316');
      roundedRect(ctx, cx, cy, baseW, baseH, Math.min(8, baseH * 0.32));
      ctx.fillStyle = bg;
      ctx.fill();

      // Dark slot seam where banner feeds out
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(bx, cy, bw, Math.max(2, baseH * 0.1));

      // Specular metallic ridge
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fillRect(cx + 8, cy + baseH * 0.24, baseW - 16, 1.5);
    }

    ctx.restore();
  }

  function drawBannerHanging(ctx, w, h, state, images, finish, shadow) {
    const isFrameless = finish.id === 'none';
    const aspect = 1 / 2.2;
    let bh = h * (isFrameless ? 0.86 : 0.72);
    let bw = bh * aspect;
    if (bw > w * 0.44) {
      bw = w * 0.44;
      bh = bw / aspect;
    }

    const bx = isFrameless ? -bw / 2 : -bw * 0.34;
    const by = -bh / 2;
    const poleX = bx - Math.max(36, bw * 0.24);
    const poleW = Math.max(12, bw * 0.085);
    const armH = Math.max(6, bw * 0.036);
    const pocketH = Math.max(10, bh * 0.042);

    const metalDark = finish.light ? '#3d4147' : '#141518';
    const metalMid = finish.light ? '#686e78' : '#2a2d33';
    const metalHi = finish.light ? '#aeb3bd' : '#565a64';

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, bx, by, bw, bh);

    if (!isFrameless) {
      // Vertical lamppost pole with architectural finial cap & base collar (never clips abruptly when scaled/tilted)
      const poleTop = by - bh * 0.12;
      const poleBot = by + bh + bh * 0.14;
      applyShadow(ctx, shadow * 0.7, 6, 10, 24, 0.9);
      const pg = ctx.createLinearGradient(poleX - poleW / 2, 0, poleX + poleW / 2, 0);
      pg.addColorStop(0, metalDark);
      pg.addColorStop(0.32, metalHi);
      pg.addColorStop(0.7, metalMid);
      pg.addColorStop(1, metalDark);
      ctx.fillStyle = pg;
      roundedRect(ctx, poleX - poleW / 2, poleTop, poleW, poleBot - poleTop, poleW * 0.25);
      ctx.fill();
      clearShadow(ctx);

      // Decorative top ball finial on lamppost
      ctx.fillStyle = metalDark;
      ctx.beginPath();
      ctx.arc(poleX, poleTop, poleW * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.arc(poleX - poleW * 0.2, poleTop - poleW * 0.2, poleW * 0.2, 0, Math.PI * 2);
      ctx.fill();

      // Base ring collar
      roundedRect(ctx, poleX - poleW * 0.85, poleBot - poleW * 0.45, poleW * 1.7, poleW * 0.5, 3);
      ctx.fillStyle = metalDark;
      ctx.fill();

      // Top & bottom bracket collars + horizontal mounting arms
      for (const ay of [by + pocketH * 0.45, by + bh - pocketH * 0.45]) {
        const ag = ctx.createLinearGradient(0, ay - armH / 2, 0, ay + armH / 2);
        ag.addColorStop(0, metalHi);
        ag.addColorStop(0.55, metalMid);
        ag.addColorStop(1, metalDark);
        ctx.fillStyle = ag;
        roundedRect(ctx, poleX - poleW * 0.68, ay - armH / 2, bx + bw + Math.max(12, bw * 0.08) - (poleX - poleW * 0.68), armH, armH / 2);
        ctx.fill();

        // Clamp collar block on pole
        roundedRect(ctx, poleX - poleW * 0.76, ay - armH * 1.2, poleW * 1.52, armH * 2.4, 3);
        ctx.fillStyle = metalDark;
        ctx.fill();
        ctx.fillStyle = metalHi;
        ctx.globalAlpha = 0.28;
        ctx.fillRect(poleX - poleW * 0.6, ay - armH * 0.95, poleW * 1.2, 1.5);
        ctx.globalAlpha = 1;

        // Round ball finial end cap
        ctx.fillStyle = metalDark;
        ctx.beginPath();
        ctx.arc(bx + bw + Math.max(12, bw * 0.08), ay, armH * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Hanging fabric banner sheet
    applyShadow(ctx, shadow, bw * 0.045, bh * 0.03, bw * 0.24, 1.05);
    roundedRect(ctx, bx, by, bw, bh, 2);
    ctx.fillStyle = '#f5f3ee';
    ctx.fill();
    clearShadow(ctx);

    ctx.save();
    roundedRect(ctx, bx, by, bw, bh, 2);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, bx, by, bw, bh, state.slotMedia.main, '#eeebe4');
    drawSurfaceTexture(ctx, bx, by, bw, bh, 'fabric', 0.12);

    // Gentle outdoor breeze fabric contour shading
    const breeze = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    breeze.addColorStop(0, 'rgba(255,255,255,0.12)');
    breeze.addColorStop(0.28, 'rgba(0,0,0,0.06)');
    breeze.addColorStop(0.55, 'rgba(255,255,255,0.07)');
    breeze.addColorStop(0.84, 'rgba(0,0,0,0.07)');
    breeze.addColorStop(1, 'rgba(0,0,0,0.12)');
    ctx.fillStyle = breeze;
    ctx.fillRect(bx, by, bw, bh);

    // Top & bottom sewn rod-pocket sleeve shading + stitch lines
    if (!isFrameless) {
      const topPocketG = ctx.createLinearGradient(0, by, 0, by + pocketH);
      topPocketG.addColorStop(0, 'rgba(0,0,0,0.2)');
      topPocketG.addColorStop(0.45, 'rgba(255,255,255,0.16)');
      topPocketG.addColorStop(0.88, 'rgba(0,0,0,0.24)');
      topPocketG.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topPocketG;
      ctx.fillRect(bx, by, bw, pocketH * 1.15);

      const botPocketG = ctx.createLinearGradient(0, by + bh - pocketH * 1.15, 0, by + bh);
      botPocketG.addColorStop(0, 'rgba(0,0,0,0)');
      botPocketG.addColorStop(0.16, 'rgba(0,0,0,0.22)');
      botPocketG.addColorStop(0.58, 'rgba(255,255,255,0.14)');
      botPocketG.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = botPocketG;
      ctx.fillRect(bx, by + bh - pocketH * 1.15, bw, pocketH * 1.15);

      ctx.strokeStyle = 'rgba(255,255,255,0.38)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(bx + 2, by + pocketH * 0.92);
      ctx.lineTo(bx + bw - 2, by + pocketH * 0.92);
      ctx.moveTo(bx + 2, by + bh - pocketH * 0.92);
      ctx.lineTo(bx + bw - 2, by + bh - pocketH * 0.92);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (state.showGuides) {
      const gPad = Math.max(8, bw * 0.065);
      const topSafe = pocketH * 1.15;
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(bx + gPad, by + topSafe, bw - gPad * 2, bh - topSafe * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(Math.max(8, bw * 0.048))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('POLE POCKET SAFE', bx + bw / 2, by + topSafe + 8);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1;
    roundedRect(ctx, bx, by, bw, bh, 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawBannerXStand(ctx, w, h, state, images, finish, shadow) {
    const isFrameless = finish.id === 'none';
    const aspect = 3 / 7; // Classic 60×140 / 80×180 exhibition X-stand
    let bh = h * (isFrameless ? 0.86 : 0.74);
    let bw = bh * aspect;
    if (bw > w * 0.44) {
      bw = w * 0.44;
      bh = bw / aspect;
    }

    const bx = -bw / 2;
    const by = -bh / 2 - (isFrameless ? 0 : h * 0.03);
    const gromOff = Math.max(8, bw * 0.055);
    const gromR = Math.max(4, Math.min(7.5, gromOff * 0.55));
    const hubX = 0;
    const hubY = by + bh * 0.62;
    const floorY = by + bh + Math.max(24, bh * 0.095);
    const isBrass = finish.id === 'brass';

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, bx, by, bw, bh);

    // Floor contact shadow
    const floorGrad = ctx.createRadialGradient(0, floorY, 6, 0, floorY, bw * 0.9);
    floorGrad.addColorStop(0, `rgba(0,0,0,${Math.min(0.42, shadow * 0.38)})`);
    floorGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.ellipse(0, floorY, bw * 0.9, Math.max(11, bh * 0.032), 0, 0, Math.PI * 2);
    ctx.fill();

    // Rear fiberglass / aluminum X-stand legs behind banner
    if (!isFrameless) {
      const legColor = finish.light ? '#3e4147' : '#25262a';
      ctx.save();
      ctx.strokeStyle = legColor;
      ctx.lineWidth = Math.max(4, bw * 0.022);
      ctx.lineCap = 'round';
      // Lower left & right floor legs
      ctx.beginPath();
      ctx.moveTo(hubX, hubY);
      ctx.lineTo(bx - bw * 0.05, floorY);
      ctx.moveTo(hubX, hubY);
      ctx.lineTo(bx + bw * 1.05, floorY);
      // Rear tripod stabilizer leg
      ctx.moveTo(hubX, hubY);
      ctx.lineTo(hubX + bw * 0.14, floorY - bh * 0.02);
      ctx.stroke();

      // Rubber foot caps
      ctx.fillStyle = '#121315';
      for (const [fx, fy] of [[bx - bw * 0.05, floorY], [bx + bw * 1.05, floorY], [hubX + bw * 0.14, floorY - bh * 0.02]]) {
        ctx.beginPath();
        ctx.arc(fx, fy, Math.max(3.5, bw * 0.022), 0, Math.PI * 2);
        ctx.fill();
      }

      // Upper flexible tension arms aligned straight into corner grommets
      ctx.lineWidth = Math.max(3, bw * 0.017);
      ctx.beginPath();
      ctx.moveTo(hubX, hubY);
      ctx.lineTo(bx + gromOff, by + gromOff);
      ctx.moveTo(hubX, hubY);
      ctx.lineTo(bx + bw - gromOff, by + gromOff);
      ctx.stroke();
      ctx.restore();
    }

    // Banner vinyl sheet held taut
    applyShadow(ctx, shadow * 0.88, 0, bh * 0.032, bw * 0.22, 1.0);
    roundedRect(ctx, bx, by, bw, bh, 3);
    ctx.fillStyle = '#f8f7f4';
    ctx.fill();
    clearShadow(ctx);

    ctx.save();
    roundedRect(ctx, bx, by, bw, bh, 3);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, bx, by, bw, bh, state.slotMedia.main, '#f2efe9');
    drawSurfaceTexture(ctx, bx, by, bw, bh, 'vinyl', 0.11);

    // Subtle diagonal X tension lighting
    const tension = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    tension.addColorStop(0, 'rgba(255,255,255,0.1)');
    tension.addColorStop(0.5, 'rgba(0,0,0,0.03)');
    tension.addColorStop(1, 'rgba(0,0,0,0.11)');
    ctx.fillStyle = tension;
    ctx.fillRect(bx, by, bw, bh);

    if (state.showGuides) {
      const sp = gromOff * 2.1;
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(bx + sp, by + sp, bw - sp * 2, bh - sp * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(Math.max(8, bw * 0.048))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('CORNER HOOK SAFE', 0, by + sp + 8);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1;
    roundedRect(ctx, bx, by, bw, bh, 3);
    ctx.stroke();

    // 4 Corner grommets + gripping X-stand hook caps
    if (!isFrameless) {
      const corners = [
        [bx + gromOff, by + gromOff, -1, -1],
        [bx + bw - gromOff, by + gromOff, 1, -1],
        [bx + gromOff, by + bh - gromOff, -1, 1],
        [bx + bw - gromOff, by + bh - gromOff, 1, 1],
      ];
      corners.forEach(([gx, gy, dx, dy]) => {
        drawGrommet(ctx, gx, gy, gromR, isBrass);
        ctx.save();
        ctx.fillStyle = '#1b1c1f';
        ctx.beginPath();
        ctx.arc(gx + dx * gromR * 0.12, gy + dy * gromR * 0.12, Math.max(2, gromR * 0.34), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.32)';
        ctx.beginPath();
        ctx.arc(gx + dx * gromR * 0.04, gy - gromR * 0.06, Math.max(0.8, gromR * 0.12), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    ctx.restore();
  }

  function drawBannerAFrame(ctx, w, h, state, images, finish, shadow) {
    const isFrameless = finish.id === 'none';
    const aspect = 2 / 3;
    let pw = Math.min(w * 0.48, h * 0.52);
    let ph = pw / aspect;
    if (ph > h * 0.62) {
      ph = h * 0.62;
      pw = ph * aspect;
    }

    const frameT = isFrameless ? 0 : Math.max(12, pw * 0.055);
    const outerW = pw + frameT * 2;
    const outerH = ph + frameT * 2;
    const legH = isFrameless ? 0 : Math.max(36, ph * 0.18);
    const fx = -outerW / 2;
    const fy = -(outerH + legH * 0.55) / 2;
    const px = -pw / 2;
    const py = fy + frameT;
    const footY = fy + outerH + legH * 0.72;

    const frameDark = finish.id === 'oak' ? '#8c6942' : (finish.id === 'walnut' ? '#2c1d14' : (finish.light ? '#7c818a' : '#191a1d'));
    const frameBody = finish.id === 'none' ? '#be9a70' : finish.body;
    const frameHi = finish.light ? '#ebe7df' : '#4a4e57';

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, px, py, pw, ph);

    // Sidewalk floor shadow
    const floorGrad = ctx.createRadialGradient(0, footY + 6, 8, 0, footY + 6, outerW * 0.85);
    floorGrad.addColorStop(0, `rgba(0,0,0,${Math.min(0.46, shadow * 0.42)})`);
    floorGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = floorGrad;
    ctx.beginPath();
    ctx.ellipse(outerW * 0.04, footY + 6, outerW * 0.85, Math.max(14, outerH * 0.06), 0, 0, Math.PI * 2);
    ctx.fill();

    // Rear angled A-frame easel board peeking out to the right
    if (!isFrameless) {
      ctx.save();
      ctx.fillStyle = frameDark;
      ctx.beginPath();
      ctx.moveTo(fx + outerW * 0.55, fy + 6);
      ctx.lineTo(fx + outerW + outerW * 0.14, fy + outerH * 0.25);
      ctx.lineTo(fx + outerW + outerW * 0.19, footY - 8);
      ctx.lineTo(fx + outerW + outerW * 0.12, footY - 4);
      ctx.lineTo(fx + outerW - frameT * 0.2, fy + outerH * 0.5);
      ctx.closePath();
      ctx.fill();
      // Metal folding spreader chain bar
      ctx.strokeStyle = 'rgba(200,204,210,0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx + outerW - 4, fy + outerH * 0.72);
      ctx.lineTo(fx + outerW + outerW * 0.14, fy + outerH * 0.78);
      ctx.stroke();
      ctx.restore();
    }

    // Front A-frame legs
    if (!isFrameless) {
      const legW = frameT;
      for (const lx of [fx, fx + outerW - legW]) {
        const lg = ctx.createLinearGradient(lx, 0, lx + legW, 0);
        lg.addColorStop(0, frameHi);
        lg.addColorStop(0.55, frameBody);
        lg.addColorStop(1, frameDark);
        ctx.fillStyle = lg;
        ctx.fillRect(lx, fy + outerH - 6, legW, legH * 0.78);
        // Rubber floor glide cap
        ctx.fillStyle = '#18191c';
        roundedRect(ctx, lx - 1, footY - 6, legW + 2, 8, 2);
        ctx.fill();
      }
    }

    // Main front board frame
    applyShadow(ctx, shadow, 0, outerH * 0.04, outerH * 0.1, 1.0);
    if (!isFrameless) {
      const fg = ctx.createLinearGradient(fx, fy, fx + outerW, fy + outerH);
      fg.addColorStop(0, frameHi);
      fg.addColorStop(0.32, frameBody);
      fg.addColorStop(1, frameDark);
      roundedRect(ctx, fx, fy, outerW, outerH, 5);
      ctx.fillStyle = fg;
      ctx.fill();
      if (finish.id === 'oak' || finish.id === 'walnut') {
        ctx.save();
        roundedRect(ctx, fx, fy, outerW, outerH, 5);
        ctx.clip();
        drawWoodTexture(ctx, fx, fy, outerW, outerH, finish.id === 'walnut');
        ctx.restore();
      }
    } else {
      roundedRect(ctx, px, py, pw, ph, 4);
      ctx.fillStyle = '#f8f7f4';
      ctx.fill();
    }
    clearShadow(ctx);

    // Poster artwork inside recessed panel
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, px, py, pw, ph, state.slotMedia.main, '#f2efe9');
    drawSurfaceTexture(ctx, px, py, pw, ph, 'paper', 0.1);
    drawGlassSheen(ctx, px, py, pw, ph, 0.065);
    if (state.showGuides) {
      const sp = Math.max(10, pw * 0.065);
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(px + sp, py + sp, pw - sp * 2, ph - sp * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(Math.max(8, pw * 0.045))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('A-FRAME SAFE AREA', 0, py + sp + 8);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px, py, pw, ph);

    ctx.restore();
  }

  function drawBannerFeather(ctx, w, h, state, images, finish, shadow) {
    const isFrameless = finish.id === 'none';
    const aspect = 1 / 2.75;
    let fh = h * (isFrameless ? 0.86 : 0.77);
    let fw = fh * aspect;
    if (fw > w * 0.42) {
      fw = w * 0.42;
      fh = fw / aspect;
    }

    const bx = -fw * 0.48;
    const by = -fh / 2 - (isFrameless ? 0 : h * 0.03);
    const poleX = bx;
    const poleBot = by + fh + (isFrameless ? 0 : h * 0.085);
    const metalDark = finish.light ? '#4d5259' : '#18191d';
    const metalMid = finish.light ? '#8d929b' : '#353840';

    const buildFlagPath = () => {
      ctx.beginPath();
      ctx.moveTo(bx, by + fh * 0.92);
      ctx.lineTo(bx, by + fh * 0.24);
      ctx.quadraticCurveTo(bx + fw * 0.08, by, bx + fw * 0.56, by);
      ctx.bezierCurveTo(bx + fw * 1.06, by, bx + fw * 1.08, by + fh * 0.34, bx + fw * 0.92, by + fh * 0.68);
      ctx.quadraticCurveTo(bx + fw * 0.78, by + fh * 0.94, bx, by + fh * 0.96);
      ctx.closePath();
    };

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, bx, by, fw, fh * 0.96);

    // Ground contact shadow + weighted X-cross base
    if (!isFrameless) {
      const sg = ctx.createRadialGradient(poleX, poleBot + 2, 4, poleX, poleBot + 2, fw * 0.85);
      sg.addColorStop(0, `rgba(0,0,0,${Math.min(0.45, shadow * 0.4)})`);
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(poleX, poleBot + 2, fw * 0.85, Math.max(11, fh * 0.028), 0, 0, Math.PI * 2);
      ctx.fill();

      // Weighted cross base arms
      ctx.strokeStyle = metalDark;
      ctx.lineWidth = Math.max(6, fw * 0.055);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(poleX - fw * 0.46, poleBot + 2);
      ctx.lineTo(poleX + fw * 0.46, poleBot - 2);
      ctx.moveTo(poleX - fw * 0.22, poleBot - fw * 0.08);
      ctx.lineTo(poleX + fw * 0.22, poleBot + fw * 0.08);
      ctx.stroke();

      // Spindle pole rising from cross base to flag pocket
      ctx.strokeStyle = metalMid;
      ctx.lineWidth = Math.max(5, fw * 0.036);
      ctx.beginPath();
      ctx.moveTo(poleX, poleBot);
      ctx.lineTo(poleX, by + fh * 0.88);
      ctx.stroke();
    }

    // Feather flag body with soft drop shadow
    applyShadow(ctx, shadow * 0.85, fw * 0.06, fh * 0.03, fw * 0.28, 1.0);
    buildFlagPath();
    ctx.fillStyle = '#f8f7f4';
    ctx.fill();
    clearShadow(ctx);

    ctx.save();
    buildFlagPath();
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, bx, by, fw * 1.05, fh, state.slotMedia.main, '#eeebe4');
    drawSurfaceTexture(ctx, bx, by, fw * 1.05, fh, 'fabric', 0.14);

    // Outdoor waving breeze lighting ripple
    const wave = ctx.createLinearGradient(bx, by, bx + fw, by + fh * 0.7);
    wave.addColorStop(0, 'rgba(0,0,0,0.16)');
    wave.addColorStop(0.22, 'rgba(255,255,255,0.14)');
    wave.addColorStop(0.52, 'rgba(0,0,0,0.06)');
    wave.addColorStop(0.78, 'rgba(255,255,255,0.1)');
    wave.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = wave;
    ctx.fillRect(bx, by, fw * 1.1, fh);

    // Reinforced dark left pole-sleeve seam
    if (!isFrameless) {
      const sleeveW = Math.max(8, fw * 0.08);
      ctx.fillStyle = 'rgba(18,19,22,0.88)';
      ctx.fillRect(bx, by, sleeveW, fh);
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(bx + sleeveW - 2, by + 10);
      ctx.lineTo(bx + sleeveW - 2, by + fh * 0.94);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (state.showGuides) {
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(bx + fw * 0.14, by + fh * 0.12, fw * 0.62, fh * 0.64);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(Math.max(8, fw * 0.055))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('SAFE ZONE', bx + fw * 0.45, by + fh * 0.14);
    }
    ctx.restore();

    ctx.strokeStyle = 'rgba(0,0,0,0.16)';
    ctx.lineWidth = 1;
    buildFlagPath();
    ctx.stroke();
    ctx.restore();
  }

  function drawBannerLightbox(ctx, w, h, state, images, finish, shadow) {
    const isFrameless = finish.id === 'none';
    const aspect = 2 / 3;
    let ph = h * (isFrameless ? 0.86 : 0.72);
    let pw = ph * aspect;
    if (pw > w * 0.62) {
      pw = w * 0.62;
      ph = pw / aspect;
    }

    const bezel = isFrameless ? 0 : Math.max(12, pw * 0.058);
    const outerW = pw + bezel * 2;
    const outerH = ph + bezel * 2;
    const footH = isFrameless ? 0 : Math.max(24, ph * 0.082);
    const px = -pw / 2;
    const py = -(outerH + footH * 0.6) / 2 + bezel;
    const fx = px - bezel;
    const fy = py - bezel;

    const aluDark = finish.light ? '#686d75' : '#141518';
    const aluMid = finish.light ? '#a7acb5' : '#282a30';
    const aluHi = finish.light ? '#eff1f5' : '#585c66';

    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, px, py, pw, ph);

    // Pedestal base foot shadow
    if (!isFrameless) {
      const floorY = fy + outerH + footH;
      const fg = ctx.createRadialGradient(0, floorY, 8, 0, floorY, outerW * 0.78);
      fg.addColorStop(0, `rgba(0,0,0,${Math.min(0.48, shadow * 0.45)})`);
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.ellipse(0, floorY, outerW * 0.78, Math.max(12, footH * 0.45), 0, 0, Math.PI * 2);
      ctx.fill();

      // Pedestal neck & floor plate
      const neckW = outerW * 0.36;
      const plateW = outerW * 0.68;
      ctx.fillStyle = aluDark;
      ctx.fillRect(-neckW / 2, fy + outerH, neckW, footH * 0.65);
      roundedRect(ctx, -plateW / 2, fy + outerH + footH * 0.58, plateW, footH * 0.42, 4);
      ctx.fillStyle = aluMid;
      ctx.fill();
    }

    // Subtle illuminated ambient halo cast by backlit citylight poster
    if (shadow > 0) {
      ctx.save();
      ctx.shadowColor = 'rgba(255, 248, 225, 0.24)';
      ctx.shadowBlur = Math.max(24, pw * 0.14);
      roundedRect(ctx, fx, fy, outerW, outerH, 8);
      ctx.fillStyle = aluDark;
      ctx.fill();
      ctx.restore();
    }

    // Heavy extruded aluminum lightbox housing
    applyShadow(ctx, shadow, 0, outerH * 0.045, outerH * 0.12, 1.05);
    if (!isFrameless) {
      const mg = ctx.createLinearGradient(fx, fy, fx + outerW, fy + outerH);
      mg.addColorStop(0, aluHi);
      mg.addColorStop(0.28, aluMid);
      mg.addColorStop(1, aluDark);
      roundedRect(ctx, fx, fy, outerW, outerH, 8);
      ctx.fillStyle = mg;
      ctx.fill();
    } else {
      roundedRect(ctx, px, py, pw, ph, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    clearShadow(ctx);

    // Backlit poster graphic
    ctx.save();
    roundedRect(ctx, px, py, pw, ph, 2);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, px, py, pw, ph, state.slotMedia.main, '#f5f2eb');

    // Warm edge-diffused backlight glow
    const glow = ctx.createRadialGradient(0, py + ph * 0.45, pw * 0.08, 0, py + ph * 0.5, ph * 0.72);
    glow.addColorStop(0, 'rgba(255, 252, 242, 0.11)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
    ctx.fillStyle = glow;
    ctx.fillRect(px, py, pw, ph);

    // Crisp glass front diagonal reflection
    drawGlassSheen(ctx, px, py, pw, ph, 0.11);

    if (state.showGuides) {
      const sp = Math.max(12, pw * 0.06);
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.95)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(px + sp, py + sp, pw - sp * 2, ph - sp * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = '#ff9c6e';
      ctx.font = `600 ${Math.round(Math.max(8, pw * 0.045))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('LIGHTBOX VISIBLE AREA', 0, py + sp + 8);
    }
    ctx.restore();

    // Inner recessed dark rubber gasket
    if (!isFrameless) {
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 2;
      roundedRect(ctx, px, py, pw, ph, 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawFlyerFlatlay(ctx, w, h, state, images, finish, shadow) {
    const aspect = 210 / 297; // True ISO A4 ratio
    let fh = h * 0.78;
    let fw = fh * aspect;
    if (fw > w * 0.62) {
      fw = w * 0.62;
      fh = fw / aspect;
    }

    // Back stacked sheets
    for (let i = 2; i >= 1; i--) {
      ctx.save();
      ctx.translate(i * fw * 0.055, i * fh * 0.016);
      ctx.rotate(i * 0.058);
      applyShadow(ctx, shadow * 0.65, 4, 16, 30, 0.8);
      ctx.fillStyle = i === 2 ? '#e2dcd0' : '#eee9df';
      ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
      clearShadow(ctx);
      ctx.restore();
    }

    // Main flyer sheet
    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, -fw / 2, -fh / 2, fw, fh);
    applyShadow(ctx, shadow, fw * 0.03, fh * 0.055, fh * 0.11, 1.1);
    ctx.fillStyle = '#faf7f1';
    ctx.fillRect(-fw / 2, -fh / 2, fw, fh);
    clearShadow(ctx);

    ctx.save();
    ctx.beginPath();
    ctx.rect(-fw / 2, -fh / 2, fw, fh);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, -fw / 2, -fh / 2, fw, fh, state.slotMedia.main, '#f5f1e9');
    drawSurfaceTexture(ctx, -fw / 2, -fh / 2, fw, fh, 'paper', 0.14);

    // Subtle paper directional light curl
    const curl = ctx.createLinearGradient(-fw / 2, -fh / 2, fw / 2, fh / 2);
    curl.addColorStop(0, 'rgba(255,255,255,0.1)');
    curl.addColorStop(0.55, 'rgba(255,255,255,0)');
    curl.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = curl;
    ctx.fillRect(-fw / 2, -fh / 2, fw, fh);

    if (state.showGuides) {
      const bleed = Math.round(fw * 0.045);
      ctx.strokeStyle = 'rgba(212, 124, 84, 0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(-fw / 2 + bleed, -fh / 2 + bleed, fw - bleed * 2, fh - bleed * 2);
      ctx.setLineDash([]);
      ctx.fillStyle = '#d47c54';
      ctx.font = `600 ${Math.round(fw * 0.03)}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('A4 SAFE MARGIN (3MM BLEED)', -fw / 2 + bleed + 8, -fh / 2 + bleed + 8);
    }

    ctx.restore();
    ctx.restore();
  }

  function drawFlyerStand(ctx, w, h, state, images, finish, shadow) {
    const aspect = 210 / 297;
    let fh = h * 0.72;
    let fw = fh * aspect;
    if (fw > w * 0.56) {
      fw = w * 0.56;
      fh = fw / aspect;
    }

    const baseW = fw * 1.12;
    const baseH = Math.max(24, fh * 0.085);
    const fy = -(fh + baseH * 0.65) / 2;

    // Ground shadow
    if (shadow > 0) {
      ctx.save();
      const gy = fy + fh + baseH * 0.72;
      const sg = ctx.createRadialGradient(0, gy, baseW * 0.1, 0, gy, baseW * 0.65);
      sg.addColorStop(0, `rgba(10,9,8,${shadow * 0.44})`);
      sg.addColorStop(1, 'rgba(10,9,8,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0, gy, baseW * 0.66, baseH * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Flyer sheet inside stand
    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, -fw / 2, fy, fw, fh);
    applyShadow(ctx, shadow * 0.8, 0, fh * 0.03, fh * 0.08, 0.9);
    ctx.fillStyle = '#faf7f1';
    roundedRect(ctx, -fw / 2, fy, fw, fh, 3);
    ctx.fill();
    clearShadow(ctx);

    ctx.save();
    roundedRect(ctx, -fw / 2, fy, fw, fh, 3);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, -fw / 2, fy, fw, fh, state.slotMedia.main, '#f5f1e9');
    drawSurfaceTexture(ctx, -fw / 2, fy, fw, fh, 'paper', 0.12);
    drawGlassSheen(ctx, -fw / 2, fy, fw, fh, 0.09);
    ctx.restore();

    // Stand block base (oak/walnut/obsidian/brass)
    const bx = -baseW / 2;
    const by = fy + fh - baseH * 0.3;
    const bGrad = ctx.createLinearGradient(bx, by, bx + baseW, by + baseH);
    bGrad.addColorStop(0, finish.id === 'none' ? '#c4a47c' : finish.edge);
    bGrad.addColorStop(0.5, finish.id === 'none' ? '#be9a70' : finish.body);
    bGrad.addColorStop(1, finish.id === 'none' ? '#91714d' : finish.edge);
    ctx.fillStyle = bGrad;
    roundedRect(ctx, bx, by, baseW, baseH, 6);
    ctx.fill();

    if (finish.id === 'oak' || finish.id === 'walnut') {
      drawWoodTexture(ctx, bx, by, baseW, baseH, finish.id === 'walnut');
    }

    // Top groove lip highlight
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(bx + 6, by + 2, baseW - 12, 2);
    ctx.restore();
  }

  function drawInviteCard(ctx, w, h, state, images, finish, shadow) {
    const envW = Math.min(w * 0.56, h * 0.64);
    const envH = envW * 0.62;
    const cardW = envW * 0.78;
    const cardH = cardW * 1.24;
    const totalH = envH + cardH * 0.56;
    const ex = -envW / 2;
    const ey = totalH / 2 - envH;
    const liner = state.palette?.[0] || '#3a4638';
    const envColor = finish.light ? '#ece5d8' : '#2d312d';
    const envEdge = finish.light ? '#d5ccbb' : '#1f221f';

    ctx.save();
    // Envelope back flap standing up
    applyShadow(ctx, shadow, 0, envH * 0.08, envH * 0.22, 1.05);
    ctx.fillStyle = envColor;
    ctx.beginPath();
    ctx.moveTo(ex, ey);
    ctx.lineTo(0, ey - envH * 0.48);
    ctx.lineTo(ex + envW, ey);
    ctx.lineTo(ex + envW, ey + envH);
    ctx.lineTo(ex, ey + envH);
    ctx.closePath();
    ctx.fill();
    clearShadow(ctx);

    // Contrasting inner liner triangle
    ctx.fillStyle = liner;
    ctx.beginPath();
    ctx.moveTo(ex + 10, ey + 2);
    ctx.lineTo(0, ey - envH * 0.44);
    ctx.lineTo(ex + envW - 10, ey + 2);
    ctx.closePath();
    ctx.fill();

    // Invitation card rising out
    const cx = -cardW / 2;
    const cy = ey - cardH * 0.56;
    ctx.save();
    registerSlotFrame(ctx, currentHitSlot, cx, cy, cardW, cardH);
    applyShadow(ctx, shadow * 0.75, 0, 10, 26, 0.95);
    roundedRect(ctx, cx, cy, cardW, cardH, 4);
    ctx.fillStyle = '#faf7f1';
    ctx.fill();
    clearShadow(ctx);

    ctx.save();
    roundedRect(ctx, cx, cy, cardW, cardH, 4);
    ctx.clip();
    drawImageInRect(ctx, images.slots.main, cx, cy, cardW, cardH, state.slotMedia.main, '#f5f1e9');
    drawSurfaceTexture(ctx, cx, cy, cardW, cardH, 'paper', 0.13);
    ctx.restore();
    ctx.restore();

    // Envelope front pocket
    ctx.fillStyle = envEdge;
    ctx.beginPath();
    ctx.moveTo(ex, ey + 6);
    ctx.lineTo(0, ey + envH * 0.42);
    ctx.lineTo(ex + envW, ey + 6);
    ctx.lineTo(ex + envW, ey + envH);
    ctx.lineTo(ex, ey + envH);
    ctx.closePath();
    ctx.fill();

    // Bottom envelope triangle fold
    const pocketGrad = ctx.createLinearGradient(0, ey + envH * 0.35, 0, ey + envH);
    pocketGrad.addColorStop(0, envColor);
    pocketGrad.addColorStop(1, envEdge);
    ctx.fillStyle = pocketGrad;
    ctx.beginPath();
    ctx.moveTo(ex, ey + envH);
    ctx.lineTo(0, ey + envH * 0.32);
    ctx.lineTo(ex + envW, ey + envH);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ex, ey + envH);
    ctx.lineTo(0, ey + envH * 0.32);
    ctx.lineTo(ex + envW, ey + envH);
    ctx.stroke();

    ctx.restore();
  }

  function drawLogoShowcase(ctx, w, h, state, images, finish, shadow) {
    const bw = Math.min(w * 0.84, h * 1.48);
    const bh = Math.min(h * 0.74, bw * 0.58);
    const gap = Math.max(14, bw * 0.018);
    const r = Math.max(8, state.radius * 0.85);
    const x = -bw / 2;
    const y = -bh / 2;

    const leftW = bw * 0.62 - gap / 2;
    const rightW = bw * 0.38 - gap / 2;
    const rightX = x + leftW + gap;
    const rightH = (bh - gap) / 2;

    const palette = state.palette || ['#242423', '#6b655c', '#c8b8a6', '#e7dfd3', '#d47c54'];
    const accent = palette[Math.floor(palette.length * 0.45)] || '#3b442e';
    const media = { ...(state.slotMedia.main || {}), fit: state.slotMedia.main?.fit === 'cover' ? 'contain' : (state.slotMedia.main?.fit || 'contain') };

    function tile(tx, ty, tw, th, bg, label, labelColor) {
      ctx.save();
      applyShadow(ctx, shadow * 0.78, 0, th * 0.04, th * 0.1, 0.9);
      roundedRect(ctx, tx, ty, tw, th, r);
      ctx.fillStyle = bg;
      ctx.fill();
      clearShadow(ctx);

      ctx.save();
      roundedRect(ctx, tx, ty, tw, th, r);
      ctx.clip();

      // Generous clearspace padding for logos
      const pad = Math.min(tw, th) * 0.16;
      drawImageInRect(ctx, images.slots.main, tx + pad, ty + pad, tw - pad * 2, th - pad * 2, media, bg);

      ctx.fillStyle = labelColor;
      ctx.font = `500 ${Math.max(10, Math.round(bw * 0.009))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(label, tx + 18, ty + th - 14);
      ctx.restore();

      ctx.strokeStyle = 'rgba(128,128,128,0.18)';
      ctx.lineWidth = 1.2;
      roundedRect(ctx, tx, ty, tw, th, r);
      ctx.stroke();
      ctx.restore();
    }

    tile(x, y, leftW, bh, '#f7f4ed', `PRIMARY / LIGHT · #F7F4ED`, 'rgba(20,18,16,0.52)');
    registerSlotFrame(ctx, currentHitSlot, x, y, leftW, bh);
    tile(rightX, y, rightW, rightH, '#161618', `DARK · #161618`, 'rgba(244,242,236,0.54)');
    tile(rightX, y + rightH + gap, rightW, rightH, accent, `ACCENT · ${accent.toUpperCase()}`, window.StagePalette.isLightColor(accent) ? 'rgba(20,18,16,0.6)' : 'rgba(255,255,255,0.65)');
  }

  // ==========================================================================
  // Multi-Element Grid & Free Collage Board Renderers
  // ==========================================================================

  function drawFramedElementContent(ctx, frameType, x, y, w, h, img, media, finish, radius, state, handleOverride, metaOverride) {
    const r = Math.max(0, Math.min(radius, Math.min(w, h) / 2));
    const dark = !finish.light;

    if (frameType === 'phone') {
      ctx.save();
      const phH = h * 0.94;
      const phW = Math.min(w * 0.88, phH * (9 / 19.3));
      const actualH = Math.min(phH, phW / (9 / 19.3));
      drawSinglePhone(ctx, x + w / 2, y + h / 2, actualH, img, media, finish, 0.35, undefined, state.deviceStyle || 'phone');
      ctx.restore();
      return;
    }

    if (frameType === 'ig-post') {
      const bg = dark ? '#161618' : '#ffffff';
      const ink = dark ? '#f3f2ee' : '#18181a';
      const muted = dark ? '#8e8d93' : '#737373';
      const headH = Math.max(22, Math.round(h * 0.125));
      const footH = Math.max(22, Math.round(h * 0.145));
      const imgH = Math.max(20, h - headH - footH);
      const meta = metaOverride || {};
      const handleText = (meta.handle || handleOverride || state.captionTitle || 'studio').replace(/^@/, '');
      const isLiked = Boolean(meta.liked);
      const isSaved = Boolean(meta.saved);
      const isVerified = meta.verified !== undefined ? Boolean(meta.verified) : false;
      const showRing = meta.storyRing !== undefined ? Boolean(meta.storyRing) : true;
      const gridAvatarImg = resolveAvatarImage(images, meta, state);

      roundedRect(ctx, x, y, w, h, r);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.save();
      roundedRect(ctx, x, y, w, h, r);
      ctx.clip();
      // Header avatar ring & per-cell handle
      const pad = Math.max(8, headH * 0.3);
      const avR = headH * 0.3;
      const avX = x + pad + avR;
      const avY = y + headH / 2;
      const cleanHandle = toHandle(handleText).replace('@', '');
      drawIGStoryAvatar(ctx, avX, avY, avR, bg, state.palette?.[0] || '#d47c54', (cleanHandle || 'S').charAt(0), showRing, gridAvatarImg);

      const nameFont = Math.max(8, Math.round(headH * 0.31));
      const nameX = avX + avR + Math.max(5, headH * 0.22);
      const handleMaxW = Math.max(20, w - (nameX - x) - pad - headH * (isVerified ? 1.15 : 0.7));
      ctx.fillStyle = ink;
      ctx.font = `600 ${nameFont}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(cleanHandle, nameX, avY + 0.5, handleMaxW);

      if (isVerified) {
        const hw = Math.min(handleMaxW, ctx.measureText(cleanHandle).width);
        const badgeSize = Math.max(7.5, nameFont * 0.88);
        drawIGVerified(ctx, nameX + hw + badgeSize * 0.5 + 3, avY, badgeSize);
      }

      const moreSize = Math.max(10, Math.min(headH * 0.52, w * 0.068));
      drawIGMoreDots(ctx, x + w - pad - moreSize * 0.35, avY, moreSize, ink);

      // Clipped artwork
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y + headH, w, imgH);
      ctx.clip();
      drawImageInRect(ctx, img, x, y + headH, w, imgH, media, dark ? '#1d1d20' : '#f1ede5');
      ctx.restore();
      // Footer line & authentic Instagram action icons
      const fy = y + headH + imgH;
      ctx.fillStyle = bg;
      ctx.fillRect(x, fy, w, footH);
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, fy, w, 1);

      const iconSize = Math.max(10, Math.min(footH * 0.44, w * 0.068));
      const iconStep = iconSize * 1.48;
      const iconY = fy + footH * 0.5;
      const hx = x + pad + iconSize * 0.48;
      drawIGHeart(ctx, hx, iconY, iconSize, ink, isLiked);
      drawIGComment(ctx, hx + iconStep, iconY, iconSize, ink, 2.0);
      drawIGShare(ctx, hx + iconStep * 2, iconY, iconSize, ink, 2.0);
      drawIGBookmark(ctx, x + w - pad - iconSize * 0.45, iconY, iconSize, ink, isSaved, 2.0);

      if (meta.likes) {
        const likesX = hx + iconStep * 2 + iconSize * 0.85;
        const maxLikesW = (x + w - pad - iconSize * 0.95) - likesX;
        if (maxLikesW > 26) {
          ctx.fillStyle = ink;
          ctx.font = `600 ${Math.max(7, Math.round(footH * 0.28))}px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(meta.likes, likesX, iconY + 0.5, maxLikesW);
        }
      }
      ctx.restore();
      return;
    }

    if (frameType === 'browser') {
      const barH = Math.max(18, Math.round(h * 0.095));
      roundedRect(ctx, x, y, w, h, r);
      ctx.fillStyle = finish.barBg || '#f4f4f5';
      ctx.fill();
      ctx.save();
      roundedRect(ctx, x, y, w, h, r);
      ctx.clip();
      const dr = Math.max(2.5, barH * 0.16);
      ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x + barH * 0.52 + i * dr * 3.1, y + barH / 2, dr, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y + barH, w, Math.max(10, h - barH));
      ctx.clip();
      drawImageInRect(ctx, img, x, y + barH, w, Math.max(10, h - barH), media, '#1c1c1e');
      ctx.restore();
      ctx.restore();
      return;
    }

    if (frameType === 'poster') {
      const frameT = Math.max(6, Math.min(18, Math.min(w, h) * 0.045));
      const matT = Math.max(6, Math.min(20, Math.min(w, h) * 0.06));
      ctx.fillStyle = finish.id === 'none' ? '#1c1c1e' : finish.body;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#f6f3ec';
      ctx.fillRect(x + frameT, y + frameT, w - frameT * 2, h - frameT * 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + frameT + matT, y + frameT + matT, Math.max(8, w - (frameT + matT) * 2), Math.max(8, h - (frameT + matT) * 2));
      ctx.clip();
      drawImageInRect(ctx, img, x + frameT + matT, y + frameT + matT, Math.max(8, w - (frameT + matT) * 2), Math.max(8, h - (frameT + matT) * 2), media, '#efeae1');
      ctx.restore();
      return;
    }

    // Default plain card
    ctx.save();
    roundedRect(ctx, x, y, w, h, r);
    ctx.clip();
    drawImageInRect(ctx, img, x, y, w, h, media, dark ? '#1b1b1d' : '#f4f1ea');
    ctx.restore();
  }

  function drawMultiGrid(ctx, w, h, state, images, finish, shadow) {
    const tpl = window.StageTemplates.getById(state.templateId);
    const cols = tpl.gridCols || 2;
    const rows = tpl.gridRows || 2;
    const padPct = (state.gridPadding ?? 8) / 100;
    const gapPx = Math.max(4, Math.round((state.gridGap ?? 22) * (Math.min(w, h) / 1080)));
    const areaW = w * (1 - padPct * 2);
    const areaH = h * (1 - padPct * 2);
    const cellW = (areaW - gapPx * (cols - 1)) / cols;
    const cellH = (areaH - gapPx * (rows - 1)) / rows;
    const startX = -areaW / 2;
    const startY = -areaH / 2;
    const defaultR = Math.max(0, state.radius * (Math.min(w, h) / 1100));
    const defaultFrameStyle = state.gridFrame || 'card';
    const defBorderW = state.borderWidth || 0;
    const defBorderC = state.borderColor || 'rgba(255,255,255,0.2)';

    tpl.slots.forEach((slot, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cs = state.slotStyle?.[slot.id] || {};
      const cx = startX + col * (cellW + gapPx) + (cs.offsetX || 0) * w;
      const cy = startY + row * (cellH + gapPx) + (cs.offsetY || 0) * h;
      const img = images.slots[slot.id] || images.slots.main;
      const media = state.slotMedia[slot.id] || { fit: 'cover', zoom: 100, panX: 0, panY: 0 };
      const handleLabel = images.slotLabels?.[slot.id] || state.captionTitle;
      const frameStyle = state.slotFrames?.[slot.id] || defaultFrameStyle;
      const meta = state.slotMeta?.[slot.id] || null;
      const cellR = cs.radius !== undefined && cs.radius !== null ? Math.max(0, cs.radius * (Math.min(w, h) / 1100)) : defaultR;
      const cellShadow = cs.shadow !== undefined && cs.shadow !== null ? cs.shadow / 100 : shadow * 0.78;
      const cellBorderW = cs.borderWidth !== undefined && cs.borderWidth !== null ? cs.borderWidth : defBorderW;
      const cellBorderC = cs.borderColor || defBorderC;
      const tiltRad = ((cs.tilt || 0) * Math.PI) / 180;
      const cellScale = (cs.scale ?? 100) / 100;

      ctx.save();
      if (tiltRad || cellScale !== 1) {
        ctx.translate(cx + cellW / 2, cy + cellH / 2);
        if (tiltRad) ctx.rotate(tiltRad);
        if (cellScale !== 1) ctx.scale(cellScale, cellScale);
        ctx.translate(-(cx + cellW / 2), -(cy + cellH / 2));
      }

      if (frameStyle !== 'phone') {
        applyShadow(ctx, cellShadow, 0, Math.min(20, cellH * 0.04), Math.min(44, cellH * 0.095), 0.92);
        roundedRect(ctx, cx, cy, cellW, cellH, frameStyle === 'poster' ? 2 : cellR);
        ctx.fillStyle = finish.light ? '#ffffff' : '#18181b';
        ctx.fill();
        clearShadow(ctx);
      }

      currentHitSlot = slot.id;
      if (frameStyle !== 'phone') {
        registerSlotFrame(ctx, slot.id, cx, cy, cellW, cellH);
      }
      drawFramedElementContent(ctx, frameStyle, cx, cy, cellW, cellH, img, media, finish, cellR, state, handleLabel, meta);

      // Optional per-card translucent color tint
      if (cs.tint && frameStyle !== 'phone') {
        ctx.save();
        roundedRect(ctx, cx, cy, cellW, cellH, frameStyle === 'poster' ? 2 : cellR);
        ctx.clip();
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = cs.tint;
        ctx.fillRect(cx, cy, cellW, cellH);
        ctx.restore();
      }

      if (state.showGridNumbers) {
        const badgeSize = Math.max(18, Math.min(30, Math.min(cellW, cellH) * 0.1));
        const bw = badgeSize * 1.18;
        const bh = badgeSize * 0.8;
        const bx = cx + cellW - bw - 10;
        const by = frameStyle === 'ig-post'
          ? cy + Math.max(4, (Math.max(22, cellH * 0.125) - bh) / 2)
          : cy + cellH - bh - 10;
        roundedRect(ctx, bx, by, bw, bh, 99);
        ctx.fillStyle = 'rgba(14, 14, 16, 0.78)';
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `600 ${Math.max(9, Math.round(badgeSize * 0.42))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1).padStart(2, '0'), bx + bw / 2, by + bh / 2 + 0.5);
      }

      if (cellBorderW > 0 && frameStyle !== 'phone') {
        ctx.strokeStyle = cellBorderC;
        ctx.lineWidth = cellBorderW;
        roundedRect(ctx, cx, cy, cellW, cellH, frameStyle === 'poster' ? 2 : cellR);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  function getElementBounds(el, w, h) {
    const ew = (el.w || 0.28) * w;
    const eh = (el.h || 0.14) * h;
    const cx = ((el.x ?? 0.5) - 0.5) * w;
    const cy = ((el.y ?? 0.5) - 0.5) * h;
    return { cx, cy, ew, eh };
  }

  function drawBoardElement(ctx, el, w, h, state, images, finish, shadow, isSelected, isExport) {
    const { cx, cy, ew, eh } = getElementBounds(el, w, h);
    const rad = ((el.rotation || 0) * Math.PI) / 180;
    const r = Math.max(0, (el.radius ?? 14) * (Math.min(w, h) / 1080));
    const elShadow = shadow * ((el.shadow ?? 70) / 100);
    const fontMap = {
      serif: '"Instrument Serif", Georgia, serif',
      sans: '"Plus Jakarta Sans", sans-serif',
      mono: '"JetBrains Mono", monospace',
    };

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rad);
    ctx.globalAlpha = Math.max(0.08, Math.min(1, (el.opacity ?? 100) / 100));

    if (el.type === 'text') {
      const family = fontMap[el.font || 'serif'];
      const fSize = Math.max(12, Math.round((el.fontSize || 42) * (Math.min(w, h) / 900)));
      const weight = el.fontWeight || (el.font === 'serif' ? 400 : 700);
      const align = el.align || 'center';
      const tracking = el.letterSpacing || 0;
      const bgMode = el.bgMode || 'none';
      if (bgMode !== 'none') {
        applyShadow(ctx, elShadow * 0.5, 0, eh * 0.08, eh * 0.2, 0.8);
        roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, bgMode === 'pill' ? 99 : Math.max(8, r));
        ctx.fillStyle = el.bgColor || 'rgba(18,18,20,0.82)';
        ctx.fill();
        clearShadow(ctx);
      }
      ctx.font = `${weight} ${fSize}px ${family}`;
      ctx.textAlign = align;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = el.color || (isBackdropLight(state) ? '#181715' : '#f3f2ee');

      const lines = String(el.text || 'Your Headline').split('\n');
      const lh = fSize * 1.15;
      const startY = -((lines.length - 1) * lh) / 2;
      const tx = align === 'left' ? -ew / 2 + 12 : (align === 'right' ? ew / 2 - 12 : 0);
      lines.forEach((line, i) => drawTrackedText(ctx, line, tx, startY + i * lh, tracking, ew - 16));
    } else if (el.type === 'badge') {
      applyShadow(ctx, elShadow * 0.7, 0, eh * 0.1, eh * 0.24, 0.85);
      roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, Math.min(eh / 2, r + 40));
      ctx.fillStyle = el.bgColor || '#d47c54';
      ctx.fill();
      clearShadow(ctx);
      if ((el.borderWidth || 0) > 0) {
        ctx.strokeStyle = el.borderColor || 'rgba(255,255,255,0.4)';
        ctx.lineWidth = el.borderWidth;
        roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, Math.min(eh / 2, r + 40));
        ctx.stroke();
      }
      const fSize = Math.max(10, Math.round((el.fontSize || 18) * (Math.min(w, h) / 900)));
      ctx.font = `${el.fontWeight || 700} ${fSize}px ${fontMap[el.font || 'mono']}`;
      ctx.fillStyle = el.color || '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawTrackedText(ctx, String(el.text || 'NEW').toUpperCase(), 0, 0.5, el.letterSpacing ?? 2, ew - 16);
    } else if (el.type === 'divider') {
      const thick = Math.max(1, el.thickness || 2);
      ctx.fillStyle = el.color || (isBackdropLight(state) ? '#181715' : '#f3f2ee');
      if (el.vertical) ctx.fillRect(-thick / 2, -eh / 2, thick, eh);
      else ctx.fillRect(-ew / 2, -thick / 2, ew, thick);
    } else if (el.type === 'shape') {
      applyShadow(ctx, elShadow * 0.75, 0, eh * 0.08, eh * 0.22, 0.9);
      roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, r);
      if (el.glass) {
        const gGrad = ctx.createLinearGradient(-ew / 2, -eh / 2, ew / 2, eh / 2);
        const rgb = window.StagePalette.hexToRgb(el.bgColor || '#ffffff');
        gGrad.addColorStop(0, `rgba(${rgb.r},${rgb.g},${rgb.b},0.28)`);
        gGrad.addColorStop(1, `rgba(${rgb.r},${rgb.g},${rgb.b},0.10)`);
        ctx.fillStyle = gGrad;
      } else {
        ctx.fillStyle = el.bgColor || '#ffffff';
      }
      ctx.fill();
      clearShadow(ctx);
      ctx.strokeStyle = el.borderColor || 'rgba(255,255,255,0.42)';
      ctx.lineWidth = Math.max(el.glass ? 1.2 : 0, el.borderWidth ?? 1.2);
      if (ctx.lineWidth > 0) {
        roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, r);
        ctx.stroke();
      }
    } else if (el.type === 'watermark') {
      const img = images.byAssetId?.[el.assetId] || images.slots.main;
      ctx.save();
      roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, r);
      ctx.clip();
      drawImageInRect(ctx, img, -ew / 2, -eh / 2, ew, eh, { fit: el.fit || 'contain', zoom: 100 }, 'transparent');
      ctx.restore();
    } else if (el.type === 'palette') {
      const pal = state.palette || ['#242423', '#6b655c', '#c8b8a6', '#e7dfd3', '#d47c54'];
      applyShadow(ctx, elShadow * 0.7, 0, eh * 0.08, eh * 0.22, 0.9);
      roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, r);
      ctx.fillStyle = finish.light ? '#faf8f4' : '#1b1c1f';
      ctx.fill();
      clearShadow(ctx);
      const pad = Math.max(6, Math.min(ew, eh) * 0.14);
      const swGap = Math.max(4, pad * 0.5);
      const swW = (ew - pad * 2 - swGap * (pal.length - 1)) / pal.length;
      const swH = Math.max(12, eh - pad * 2);
      pal.forEach((hex, idx) => {
        roundedRect(ctx, -ew / 2 + pad + idx * (swW + swGap), -eh / 2 + pad, swW, swH, 4);
        ctx.fillStyle = hex;
        ctx.fill();
      });
    } else {
      const img = images.byAssetId?.[el.assetId] || images.slots.main;
      const media = {
        fit: el.fit || el.media?.fit || 'cover',
        zoom: el.media?.zoom ?? 100,
        panX: el.media?.panX ?? 0,
        panY: el.media?.panY ?? 0,
        rotate: el.media?.rotate ?? 0,
        flipH: Boolean(el.media?.flipH),
        flipV: Boolean(el.media?.flipV),
        brightness: el.media?.brightness ?? 100,
        contrast: el.media?.contrast ?? 100,
        saturation: el.media?.saturation ?? 100,
        blur: el.media?.blur ?? 0,
      };
      if (el.frame === 'phone') {
        const dev = el.deviceStyle || state.deviceStyle || 'phone';
        if (el.storyChrome) {
          const useSafe = Boolean(el.storySafeFit) || media.fit === 'safe';
          drawStoryPhone(ctx, ew, eh, state, img, media, el.meta || null, finish, elShadow, dev, el.storyChrome, useSafe);
        } else {
          drawSinglePhone(ctx, 0, 0, eh, img, media, finish, elShadow, undefined, dev);
        }
      } else {
        applyShadow(ctx, elShadow, 0, eh * 0.045, eh * 0.1, 0.95);
        roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, el.frame === 'poster' ? 2 : r);
        ctx.fillStyle = finish.light ? '#fff' : '#18181b';
        ctx.fill();
        clearShadow(ctx);
        drawFramedElementContent(ctx, el.frame || 'card', -ew / 2, -eh / 2, ew, eh, img, media, finish, r, state, el.meta?.handle, el.meta || null);
        if ((el.borderWidth || 0) > 0) {
          ctx.strokeStyle = el.borderColor || 'rgba(255,255,255,0.28)';
          ctx.lineWidth = el.borderWidth;
          roundedRect(ctx, -ew / 2, -eh / 2, ew, eh, el.frame === 'poster' ? 2 : r);
          ctx.stroke();
        }
      }
    }

    // Selection bounding box, resize handle & lock badge (live editor only)
    if (isSelected && !isExport) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = el.locked ? '#888a92' : '#d47c54';
      ctx.lineWidth = 2;
      ctx.setLineDash(el.locked ? [3, 4] : [6, 4]);
      ctx.strokeRect(-ew / 2 - 4, -eh / 2 - 4, ew + 8, eh + 8);
      ctx.setLineDash([]);
      if (el.locked) {
        ctx.fillStyle = '#141416';
        roundedRect(ctx, -ew / 2 - 4, -eh / 2 - 22, 46, 16, 4);
        ctx.fill();
        ctx.fillStyle = '#f3f2ee';
        ctx.font = '600 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('LOCK', -ew / 2 + 19, -eh / 2 - 14);
      } else {
        const hs = Math.max(9, Math.min(13, Math.min(w, h) * 0.015));
        const stemLen = Math.max(18, Math.min(28, Math.min(w, h) * 0.032));
        // Rotate stem + knob at top center
        ctx.strokeStyle = '#d47c54';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -eh / 2 - 4);
        ctx.lineTo(0, -eh / 2 - 4 - stemLen);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#d47c54';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -eh / 2 - 4 - stemLen, hs * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Corner resize handle
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#d47c54';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ew / 2 + 4, eh / 2 + 4, hs * 0.58, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawFreeBoard(ctx, w, h, state, images, finish, shadow, isExport) {
    (state.elements || []).forEach((el) => {
      drawBoardElement(ctx, el, w, h, state, images, finish, shadow, el.id === state.selectedElementId, isExport);
    });
  }

  function drawOverlays(ctx, w, h, state, images, finish, shadow, isExport) {
    const ovs = state.overlays || [];
    if (!ovs.length) return;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ovs.forEach((el) => {
      drawBoardElement(ctx, el, w, h, state, images, finish, shadow, el.id === state.selectedOverlayId, isExport);
    });
    ctx.restore();
  }

  function drawSnapGuides(ctx, w, h, guides) {
    if (!guides) return;
    ctx.save();

    const drawMarker = (mx, my, col = '#ff6e3d') => {
      ctx.save();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(mx, my, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const drawTagPill = (px, py, text, col = '#8b5cf6') => {
      ctx.save();
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      const pw = Math.max(32, ctx.measureText(text).width + 10);
      const bx = Math.max(pw / 2 + 4, Math.min(w - pw / 2 - 4, px));
      const by = Math.max(11, Math.min(h - 11, py));
      roundedRect(ctx, bx - pw / 2, by - 8, pw, 16, 4);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx, by + 0.5);
      ctx.restore();
    };

    // Subtle ghost footprints for matched items on the page above
    (guides.ghosts || []).forEach((gh) => {
      const gx = (gh.x - gh.w / 2) * w;
      const gy = (gh.y - gh.h / 2) * h;
      const gw = gh.w * w;
      const ghPx = gh.h * h;
      ctx.save();
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.42)';
      ctx.fillStyle = 'rgba(139, 92, 246, 0.05)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 4]);
      ctx.fillRect(gx, gy, gw, ghPx);
      ctx.strokeRect(gx, gy, gw, ghPx);
      ctx.setLineDash([]);
      if (gh.pageLabel) {
        drawTagPill(gx + Math.min(gw / 2, 26), Math.max(12, gy - 10), `↑ ${gh.pageLabel}`, 'rgba(139, 92, 246, 0.88)');
      }
      ctx.restore();
    });

    // Vertical alignment guides (X positions)
    (guides.x || []).forEach((item) => {
      const g = typeof item === 'number' ? { pos: item, from: 0, to: 1, isCanvasLine: true } : item;
      const px = Math.round(g.pos * w) + 0.5;
      const y1 = Math.round((g.from ?? 0) * h);
      const y2 = Math.round((g.to ?? 1) * h);
      if (g.isPrevPage) {
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(px, y1);
        ctx.lineTo(px, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        drawMarker(px, 6, '#8b5cf6');
        drawTagPill(px, 18, `↑ ${g.pageLabel || 'P1'}`, '#8b5cf6');
      } else {
        ctx.strokeStyle = g.isCanvasLine ? 'rgba(255, 110, 61, 0.82)' : '#ff5e3a';
        ctx.lineWidth = g.isCanvasLine ? 1.25 : 1.6;
        ctx.setLineDash(g.isCanvasLine ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(px, y1);
        ctx.lineTo(px, y2);
        ctx.stroke();
        ctx.setLineDash([]);
        if (!g.isCanvasLine) {
          drawMarker(px, y1);
          drawMarker(px, y2);
        }
      }
    });

    // Horizontal alignment guides (Y positions)
    (guides.y || []).forEach((item) => {
      const g = typeof item === 'number' ? { pos: item, from: 0, to: 1, isCanvasLine: true } : item;
      const py = Math.round(g.pos * h) + 0.5;
      const x1 = Math.round((g.from ?? 0) * w);
      const x2 = Math.round((g.to ?? 1) * w);
      if (g.isPrevPage) {
        ctx.strokeStyle = 'rgba(139, 92, 246, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(x1, py);
        ctx.lineTo(x2, py);
        ctx.stroke();
        ctx.setLineDash([]);
        drawMarker(6, py, '#8b5cf6');
        drawTagPill(26, py - 12, `↑ ${g.pageLabel || 'P1'}`, '#8b5cf6');
      } else {
        ctx.strokeStyle = g.isCanvasLine ? 'rgba(255, 110, 61, 0.82)' : '#ff5e3a';
        ctx.lineWidth = g.isCanvasLine ? 1.25 : 1.6;
        ctx.setLineDash(g.isCanvasLine ? [5, 4] : []);
        ctx.beginPath();
        ctx.moveTo(x1, py);
        ctx.lineTo(x2, py);
        ctx.stroke();
        ctx.setLineDash([]);
        if (!g.isCanvasLine) {
          drawMarker(x1, py);
          drawMarker(x2, py);
        }
      }
    });

    // Card spacing / equal-gap indicators with true document px labels
    (guides.gaps || []).forEach((gap) => {
      const col = gap.equal ? '#ff4d6d' : '#ff7e4d';
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = gap.equal ? 1.8 : 1.4;
      ctx.setLineDash([]);
      if (gap.axis === 'x') {
        const y = Math.round(gap.pos * h) + 0.5;
        const x1 = Math.round(gap.x1 * w);
        const x2 = Math.round(gap.x2 * w);
        if (x2 - x1 < 4) return;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.moveTo(x1, y - 5);
        ctx.lineTo(x1, y + 5);
        ctx.moveTo(x2, y - 5);
        ctx.lineTo(x2, y + 5);
        ctx.stroke();
        const midX = (x1 + x2) / 2;
        const label = gap.label || `${Math.round(x2 - x1)}px`;
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        const pillW = Math.max(30, ctx.measureText(label).width + 10);
        roundedRect(ctx, midX - pillW / 2, y - 19, pillW, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, midX, y - 11);
      } else {
        const x = Math.round(gap.pos * w) + 0.5;
        const y1 = Math.round(gap.y1 * h);
        const y2 = Math.round(gap.y2 * h);
        if (y2 - y1 < 4) return;
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x, y2);
        ctx.moveTo(x - 5, y1);
        ctx.lineTo(x + 5, y1);
        ctx.moveTo(x - 5, y2);
        ctx.lineTo(x + 5, y2);
        ctx.stroke();
        const midY = (y1 + y2) / 2;
        const label = gap.label || `${Math.round(y2 - y1)}px`;
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        const pillW = Math.max(30, ctx.measureText(label).width + 10);
        roundedRect(ctx, x + 7, midY - 7.5, pillW, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + 7 + pillW / 2, midY + 0.5);
      }
    });

    // Matched Size Snapping dimension bars (same W / same H in true px)
    (guides.sizes || []).forEach((sz) => {
      const col = sz.isPrevPage ? '#8b5cf6' : '#0ea5e9';
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([]);
      const drawWBar = (bx, by, bw, lbl) => {
        const x1 = Math.round(bx - bw / 2);
        const x2 = Math.round(bx + bw / 2);
        const y = Math.round(by) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x2, y);
        ctx.moveTo(x1, y - 5);
        ctx.lineTo(x1, y + 5);
        ctx.moveTo(x2, y - 5);
        ctx.lineTo(x2, y + 5);
        ctx.stroke();
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        const pillW = Math.max(34, ctx.measureText(lbl).width + 10);
        roundedRect(ctx, bx - pillW / 2, y + 4, pillW, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, bx, y + 12);
        ctx.fillStyle = col;
      };
      const drawHBar = (bx, by, bh, lbl) => {
        const y1 = Math.round(by - bh / 2);
        const y2 = Math.round(by + bh / 2);
        const x = Math.round(bx) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x, y2);
        ctx.moveTo(x - 5, y1);
        ctx.lineTo(x + 5, y1);
        ctx.moveTo(x - 5, y2);
        ctx.lineTo(x + 5, y2);
        ctx.stroke();
        ctx.font = '600 9.5px "JetBrains Mono", monospace';
        const pillW = Math.max(34, ctx.measureText(lbl).width + 10);
        roundedRect(ctx, x + 6, by - 7.5, pillW, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, x + 6 + pillW / 2, by + 0.5);
        ctx.fillStyle = col;
      };
      const t = sz.target;
      const cur = sz.current;
      const lbl = sz.isPrevPage ? `↑ ${sz.pageLabel || 'P1'} · ${sz.px}px` : `${sz.px}px`;
      if (sz.axis === 'w' && t && cur) {
        if (!sz.isPrevPage) drawWBar(t.x * w, (t.y + t.h / 2) * h + 12, t.w * w, lbl);
        drawWBar(cur.x * w, (cur.y + cur.h / 2) * h + 12, cur.w * w, lbl);
      } else if (sz.axis === 'h' && t && cur) {
        if (!sz.isPrevPage) drawHBar((t.x + t.w / 2) * w + 12, t.y * h, t.h * h, lbl);
        drawHBar((cur.x + cur.w / 2) * w + 12, cur.y * h, cur.h * h, lbl);
      }
    });

    // Live floating readout badge (resize W×H px or rotate angle °)
    const badge = guides.sizeBadge || guides.rotateBadge;
    if (badge && badge.text) {
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      const pw = ctx.measureText(badge.text).width + 16;
      const bx = Math.max(pw / 2 + 6, Math.min(w - pw / 2 - 6, badge.x * w));
      const by = Math.max(18, Math.min(h - 18, badge.y * h));
      roundedRect(ctx, bx - pw / 2, by - 10, pw, 20, 6);
      ctx.fillStyle = badge.color || 'rgba(18, 16, 14, 0.9)';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badge.text, bx, by + 0.5);
    }

    ctx.restore();
  }

  function hitTestItems(list, normX, normY, canvasW, canvasH) {
    const px = (normX - 0.5) * canvasW;
    const py = (normY - 0.5) * canvasH;
    const stemLen = Math.max(18, Math.min(28, Math.min(canvasW, canvasH) * 0.032));
    for (let i = list.length - 1; i >= 0; i--) {
      const el = list[i];
      const { cx, cy, ew, eh } = getElementBounds(el, canvasW, canvasH);
      const rad = -((el.rotation || 0) * Math.PI) / 180;
      const dx = px - cx;
      const dy = py - cy;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      // Top-center rotate knob
      if (!el.locked && Math.hypot(lx, ly - (-eh / 2 - 4 - stemLen)) <= Math.max(16, Math.min(canvasW, canvasH) * 0.032)) {
        return { element: el, mode: 'rotate' };
      }
      // Bottom-right corner resize handle
      if (!el.locked && Math.hypot(lx - (ew / 2 + 4), ly - (eh / 2 + 4)) <= Math.max(18, Math.min(canvasW, canvasH) * 0.034)) {
        return { element: el, mode: 'resize' };
      }
      if (lx >= -ew / 2 - 6 && lx <= ew / 2 + 6 && ly >= -eh / 2 - 6 && ly <= eh / 2 + 6) {
        return { element: el, mode: 'move' };
      }
    }
    return null;
  }

  function hitTestBoardElement() {
    return null;
  }

  function hitTestOverlay(state, normX, normY, canvasW, canvasH) {
    if (!(state.overlays || []).length) return null;
    return hitTestItems(state.overlays, normX, normY, canvasW, canvasH);
  }

  // ==========================================================================
  // Main Render Entry
  // ==========================================================================

  function render(canvas, state, images, opts = {}) {
    const ratioSpec = state.ratio === 'custom' && state.customWidth && state.customHeight
      ? { width: Math.max(200, Math.min(4096, Number(state.customWidth))), height: Math.max(200, Math.min(4096, Number(state.customHeight))) }
      : (window.StageTemplates.RATIOS[state.ratio] || window.StageTemplates.RATIOS['16:9']);
    const scale = opts.scale || 1;
    const width = opts.width || Math.round(ratioSpec.width * scale);
    const height = opts.height || Math.round(ratioSpec.height * scale);

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const isExport = Boolean(opts.isExport);
    const shouldRecord = Boolean(opts.recordHits) && !isExport;
    activeExport = isExport;
    activeDraft = Boolean(opts.isDraft) && !isExport;
    activeShadowStyle = state.shadowStyle || 'ambient';
    activeShadowColor = state.shadowColor || '#0a0908';
    activeShadowAngle = state.shadowAngle ?? 135;
    recordingHits = shouldRecord;
    currentHitSlot = null;
    if (shouldRecord) {
      lastSlotHits = [];
      lastSlotFrames = [];
    }

    try {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, width, height);

      // 1. Studio Backdrop + Pattern + Cached Shadow Gobo
      drawBackdrop(ctx, width, height, state, images, isExport);

      // 2. Base Mockup Scene centered + user drag offset (sceneX, sceneY), scale, tilt & caption clearance
      const finish = window.StageTemplates.getFinish(state.finish);
      const shadow = (state.shadow ?? 68) / 100;
      const capPos = state.captionPos || (state.captionStyle === 'corner' ? 'corner' : 'bottom');
      const scaleFactor = ((state.scale ?? 100) / 100) * (state.showCaption && capPos !== 'free' ? 0.88 : 1);
      const captionShiftY = state.showCaption && capPos !== 'free'
        ? (capPos === 'top' || capPos === 'corner' ? height * 0.036 : -height * 0.036)
        : 0;
      const rad = ((state.angle || 0) * Math.PI) / 180;
      const sceneOffX = (state.sceneX || 0) * width;
      const sceneOffY = (state.sceneY || 0) * height;

      const renderState = isExport ? { ...state, showGuides: false } : state;
      if (!renderState.hideBaseScene) {
        currentHitSlot = 'main';
        ctx.save();
        ctx.translate(width / 2 + sceneOffX, height / 2 + captionShiftY + sceneOffY);
        const tiltXRad = ((renderState.tiltX || 0) * Math.PI) / 180;
        const tiltYRad = ((renderState.tiltY || 0) * Math.PI) / 180;
        if (tiltXRad || tiltYRad) {
          const sx = Math.max(0.84, Math.cos(tiltYRad * 0.72));
          const sy = Math.max(0.84, Math.cos(tiltXRad * 0.72));
          const kx = Math.sin(tiltYRad) * 0.24;
          const ky = Math.sin(tiltXRad) * 0.24;
          ctx.transform(sx, ky, kx, sy, 0, 0);
        }
        ctx.rotate(rad);
        ctx.scale(scaleFactor, scaleFactor);

        switch (renderState.templateId) {
          case 'macbook':         drawMacBook(ctx, width, height, renderState, images, finish, shadow); break;
          case 'browser':         drawBrowser(ctx, width, height, renderState, images, finish, shadow); break;
          case 'iphone':          drawIPhone(ctx, width, height, renderState, images, finish, shadow); break;
          case 'dual-phone':      drawDualPhone(ctx, width, height, renderState, images, finish, shadow); break;
          case 'multi-device':    drawMultiDevice(ctx, width, height, renderState, images, finish, shadow); break;
          case 'cards':           drawCards(ctx, width, height, renderState, images, finish, shadow); break;
          case 'poster':          drawPoster(ctx, width, height, renderState, images, finish, shadow); break;
          case 'brand-sheet':     drawBrandSheet(ctx, width, height, renderState, images, finish, shadow); break;
          case 'magazine':        drawMagazine(ctx, width, height, renderState, images, finish, shadow); break;
          case 'bento':           drawBento(ctx, width, height, renderState, images, finish, shadow); break;
          case 'ig-post':         drawIGPost(ctx, width, height, renderState, images, finish, shadow); break;
          case 'ig-story':        drawIGStory(ctx, width, height, renderState, images, finish, shadow); break;
          case 'ig-carousel':     drawIGCarousel(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-linkedin':  drawBannerLinkedIn(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-social':    drawBannerSocial(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-outdoor':   drawBannerOutdoor(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-billboard': drawBannerBillboard(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-rollup':    drawBannerRollup(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-hanging':   drawBannerHanging(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-xstand':    drawBannerXStand(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-aframe':    drawBannerAFrame(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-feather':   drawBannerFeather(ctx, width, height, renderState, images, finish, shadow); break;
          case 'banner-lightbox':  drawBannerLightbox(ctx, width, height, renderState, images, finish, shadow); break;
          case 'flyer-flatlay':   drawFlyerFlatlay(ctx, width, height, renderState, images, finish, shadow); break;
          case 'flyer-stand':     drawFlyerStand(ctx, width, height, renderState, images, finish, shadow); break;
          case 'invite-card':     drawInviteCard(ctx, width, height, renderState, images, finish, shadow); break;
          case 'logo-showcase':   drawLogoShowcase(ctx, width, height, renderState, images, finish, shadow); break;
          case 'grid-2up':
          case 'grid-3up':
          case 'grid-4up':
          case 'grid-6up':        drawMultiGrid(ctx, width, height, renderState, images, finish, shadow); break;
          default:                drawMacBook(ctx, width, height, renderState, images, finish, shadow);
        }
        ctx.restore();
        currentHitSlot = null;
      }

      if (shouldRecord) {
        hitBoxesByCanvas.set(canvas, lastSlotHits.slice());
        slotFramesByCanvas.set(canvas, lastSlotFrames.slice());
      }

      // 3. Subtle Vignette & Film/Paper Grain
      drawAtmosphere(ctx, width, height, state);

      // 4. Optional Editorial Portfolio Caption
      drawCaptionOverlay(ctx, width, height, state);

      // 5. Added Mockups, Cards & Elements (Card, IG Post, Phone, Browser, Poster, Text, Badge, Divider, Glass, Logo, Palette)
      drawOverlays(ctx, width, height, renderState, images, finish, shadow, isExport);

      // 6. Magnetic Snap Guides (live drag only, never exported)
      if (!isExport && opts.snapGuides) {
        drawSnapGuides(ctx, width, height, opts.snapGuides);
      }

      // 7. Interactive Hover / Selected Block Highlight (preview only, never exported)
      if (shouldRecord && !renderState.hideBaseScene && !renderState.selectedOverlayId) {
        const boxes = hitBoxesByCanvas.get(canvas) || [];
        if (opts.selectedSlot) {
          boxes.filter((b) => b.slotId === opts.selectedSlot)
            .forEach((b) => drawSlotPolygon(ctx, b, '#d47c54', 'rgba(212, 124, 84, 0.06)', false));
        }
        if (opts.hoveredSlot && opts.hoveredSlot !== opts.selectedSlot) {
          boxes.filter((b) => b.slotId === opts.hoveredSlot)
            .forEach((b) => drawSlotPolygon(ctx, b, 'rgba(255, 255, 255, 0.85)', 'rgba(255, 255, 255, 0.08)', true));
        }
      }
    } finally {
      activeDraft = false;
      activeExport = false;
      recordingHits = false;
      currentHitSlot = null;
    }
  }

  return { render, hitTestBoardElement, hitTestOverlay, hitTestSlot, getSlotBoxesNorm, getSlotExactBoxNorm, getAllSlotExactBoxesNorm, sampleEdgeColor };
})();
