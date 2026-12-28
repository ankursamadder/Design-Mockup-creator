/* ============================================================================
   STAGE — Non-AI Smart Design Analyzer
   Deterministically inspects dimensions, aspect ratio, transparency, print DPI,
   color mood, crop risk, and recommends the best-matching showcase scenes.
   ============================================================================ */

window.StageAnalyzer = (() => {
  // Expected slot aspect ratios so we can flag awkward crops accurately
  const SLOT_ASPECTS = {
    'macbook:main': 16 / 9.15,
    'browser:main': 16 / 10,
    'iphone:main': 9 / 19.3,
    'dual-phone:main': 9 / 19.3,
    'dual-phone:secondary': 9 / 19.3,
    'multi-device:main': 16 / 9.15,
    'multi-device:secondary': 9 / 19.3,
    'multi-device:tertiary': 3 / 4,
    'cards:main': 1.75,
    'cards:secondary': 1.75,
    'poster:main': 3 / 4,
    'brand-sheet:main': 1.9,
    'brand-sheet:secondary': 1.45,
    'brand-sheet:tertiary': 0.74,
    'magazine:main': 1 / 1.28,
    'magazine:secondary': 1 / 1.28,
    'bento:main': 1.85,
    'bento:secondary': 0.52,
    'bento:tertiary': 1.2,
    'bento:quaternary': 1.2,
    'ig-post:main': 1,
    'ig-story:main': 9 / 16,
    'ig-carousel:main': 1,
    'ig-carousel:secondary': 1,
    'ig-carousel:tertiary': 1,
    'banner-linkedin:main': 4,
    'banner-social:main': 3,
    'banner-outdoor:main': 2.5,
    'banner-billboard:main': 2.4,
    'banner-rollup:main': 85 / 200,
    'banner-hanging:main': 1 / 2.2,
    'banner-xstand:main': 3 / 7,
    'banner-aframe:main': 2 / 3,
    'banner-feather:main': 1 / 2.75,
    'banner-lightbox:main': 2 / 3,
    'flyer-flatlay:main': 210 / 297,
    'flyer-stand:main': 210 / 297,
    'invite-card:main': 5 / 7,
    'logo-showcase:main': 1.6,
  };

  const STANDARD_RATIOS = [
    { label: '4:1', value: 4.0, name: 'Wide Banner' },
    { label: '3:1', value: 3.0, name: 'Header Banner' },
    { label: '16:9', value: 16 / 9, name: 'Widescreen' },
    { label: '3.5:2', value: 1.75, name: 'Business Card' },
    { label: '16:10', value: 1.6, name: 'Desktop UI' },
    { label: '3:2', value: 1.5, name: 'Photo Landscape' },
    { label: '4:3', value: 4 / 3, name: 'Portfolio Shot' },
    { label: '1:1', value: 1.0, name: 'Square' },
    { label: '4:5', value: 0.8, name: 'IG Portrait' },
    { label: '3:4', value: 0.75, name: 'Poster / Print' },
    { label: 'A4', value: 210 / 297, name: 'A4 Flyer' },
    { label: '5:7', value: 5 / 7, name: 'Invite Card' },
    { label: '2:3', value: 2 / 3, name: 'Vertical Print' },
    { label: '9:16', value: 9 / 16, name: 'Story / Reel' },
    { label: '9:19.5', value: 9 / 19.5, name: 'Mobile Screen' },
  ];

  function findClosestRatio(ratio) {
    let best = STANDARD_RATIOS[0];
    let bestDiff = Infinity;
    for (const r of STANDARD_RATIOS) {
      const diff = Math.abs(Math.log(ratio / r.value));
      if (diff < bestDiff) {
        bestDiff = diff;
        best = r;
      }
    }
    return best;
  }

  /**
   * Samples alpha transparency and visual luminance/saturation mood.
   */
  function inspectPixels(img) {
    const size = 72;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    try {
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);

      const total = size * size;
      let transparentCount = 0;
      let borderTransparent = 0;
      let borderTotal = 0;
      let lumSum = 0;
      let satSum = 0;
      let opaqueCount = 0;

      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = (y * size + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          const isBorder = x < 4 || x >= size - 4 || y < 4 || y >= size - 4;
          if (isBorder) borderTotal++;

          if (a < 210) {
            transparentCount++;
            if (isBorder) borderTransparent++;
          } else {
            opaqueCount++;
            const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
            lumSum += lum;

            const max = Math.max(r, g, b) / 255;
            const min = Math.min(r, g, b) / 255;
            const sat = max === 0 ? 0 : (max - min) / max;
            satSum += sat;
          }
        }
      }

      const transparentRatio = transparentCount / total;
      const borderAlphaRatio = borderTotal ? borderTransparent / borderTotal : 0;
      const hasTransparency = transparentRatio > 0.06;
      const isCutoutLogo = hasTransparency && borderAlphaRatio > 0.45;
      const avgLum = opaqueCount ? lumSum / opaqueCount : 0.5;
      const avgSat = opaqueCount ? satSum / opaqueCount : 0.1;

      let tone = 'Neutral';
      if (avgLum > 0.72) tone = 'Light';
      else if (avgLum < 0.34) tone = 'Dark';

      let vibrancy = 'Balanced';
      if (avgSat < 0.1) vibrancy = 'Mono';
      else if (avgSat < 0.25) vibrancy = 'Muted';
      else if (avgSat > 0.48) vibrancy = 'Vibrant';

      // Lightweight IG Story UI collision heuristic: measure luminance gradient/edges
      // in top ~15% (progress bar + handle) and bottom ~16% (reply pill + home bar).
      const lumAt = (x, y) => {
        const idx = (y * size + x) * 4;
        if (data[idx + 3] < 140) return -1;
        return (0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2]) / 255;
      };
      const scanBand = (yStart, yEnd) => {
        let strongEdges = 0;
        let gradSum = 0;
        let samples = 0;
        for (let y = yStart; y < yEnd; y++) {
          for (let x = 2; x < size - 3; x++) {
            const c = lumAt(x, y);
            const r1 = lumAt(x + 1, y);
            const d1 = y + 1 < size ? lumAt(x, y + 1) : -1;
            if (c < 0 || r1 < 0 || d1 < 0) continue;
            const g = Math.abs(c - r1) + Math.abs(c - d1);
            gradSum += g;
            if (g > 0.22) strongEdges++;
            samples++;
          }
        }
        if (!samples) return { meanGrad: 0, edgeRatio: 0 };
        return { meanGrad: gradSum / samples, edgeRatio: strongEdges / samples };
      };
      const topBand = scanBand(1, Math.round(size * 0.15));
      const botBand = scanBand(Math.round(size * 0.84), size - 1);
      const topScore = Math.min(1, topBand.edgeRatio * 2.2 + topBand.meanGrad * 1.4);
      const botScore = Math.min(1, botBand.edgeRatio * 2.2 + botBand.meanGrad * 1.4);
      const topBusy = topScore >= 0.24;
      const botBusy = botScore >= 0.24;
      let storyRisk = 'none';
      if (topScore >= 0.42 || botScore >= 0.42) storyRisk = 'high';
      else if (topBusy || botBusy) storyRisk = 'medium';
      const busyParts = [];
      if (topBusy) busyParts.push('top header');
      if (botBusy) busyParts.push('bottom reply bar');
      const storyCollision = {
        top: topBusy,
        bottom: botBusy,
        topScore: Number(topScore.toFixed(2)),
        bottomScore: Number(botScore.toFixed(2)),
        risk: storyRisk,
        message: busyParts.length
          ? `Artwork detail detected under Story ${busyParts.join(' & ')}.`
          : '',
      };

      return {
        transparentRatio,
        hasTransparency,
        isCutoutLogo,
        avgLum,
        avgSat,
        tone,
        vibrancy,
        storyCollision,
      };
    } catch {
      return {
        transparentRatio: 0,
        hasTransparency: false,
        isCutoutLogo: false,
        avgLum: 0.5,
        avgSat: 0.2,
        tone: 'Neutral',
        vibrancy: 'Balanced',
        storyCollision: { top: false, bottom: false, topScore: 0, bottomScore: 0, risk: 'none', message: '' },
      };
    }
  }

  /**
   * Computes effective DPI quality for common web & print outputs.
   */
  function evaluateQuality(w, h, assetType) {
    const shortSide = Math.min(w, h);
    const longSide = Math.max(w, h);

    if (assetType === 'logo') {
      if (longSide >= 1200) return { level: 'good', label: 'Sharp Logo', detail: `${w}×${h}px cutout ready for web & print` };
      if (longSide >= 500) return { level: 'ok', label: 'Web Ready', detail: `Good for web; use SVG or 1200px+ for print` };
      return { level: 'warn', label: 'Low Res', detail: `Small source (${w}×${h}px) may soften when scaled` };
    }

    if (assetType === 'card') {
      const dpi = Math.round(Math.min(longSide / 3.5, shortSide / 2.0));
      if (dpi >= 280) return { level: 'good', label: `${dpi} DPI Print`, detail: 'Meets 300 DPI business card standard' };
      if (dpi >= 160) return { level: 'ok', label: `${dpi} DPI`, detail: 'Crisp for digital showcase; 1050×600+ ideal for print' };
      return { level: 'warn', label: `${dpi} DPI Low`, detail: 'Below print spec (1050×600px recommended)' };
    }

    if (assetType === 'flyer') {
      const dpi = Math.round(Math.min(shortSide / 8.27, longSide / 11.69));
      if (dpi >= 220) return { level: 'good', label: `${dpi} DPI Print`, detail: 'High resolution for A4 flyer / poster' };
      if (dpi >= 110) return { level: 'ok', label: `Web Crisp`, detail: `Good for screens; ~${dpi} DPI at A4 print size` };
      return { level: 'warn', label: 'Low Res', detail: `May look soft in large flyer exports (${w}×${h}px)` };
    }

    if (longSide >= 1400 || (w >= 1000 && h >= 1000)) {
      return { level: 'good', label: 'HD Crisp', detail: 'Sharp for 2× social & portfolio exports' };
    }
    if (longSide >= 750) {
      return { level: 'ok', label: 'Web Ready', detail: 'Good for standard preview & 1× exports' };
    }
    return { level: 'warn', label: 'Low Res', detail: `Source (${w}×${h}px) may blur at 2× export` };
  }

  /**
   * Computes crop percentage if an image is placed in a given slot with Fill mode.
   */
  function getCropRisk(analysis, templateId, slotId, fitMode = 'cover') {
    if (!analysis || fitMode === 'contain' || fitMode === 'safe') {
      return { risk: 'none', cropPercent: 0, message: '' };
    }
    const slotAspect = SLOT_ASPECTS[`${templateId}:${slotId}`];
    if (!slotAspect || !analysis.ratio) {
      return { risk: 'none', cropPercent: 0, message: '' };
    }

    const r = analysis.ratio;
    const retained = r > slotAspect ? slotAspect / r : r / slotAspect;
    const cropped = Math.max(0, Math.round((1 - retained) * 100));

    if (cropped >= 32) {
      return {
        risk: 'high',
        cropPercent: cropped,
        message: `Crops ~${cropped}% of design in Fill mode`,
      };
    }
    if (cropped >= 18) {
      return {
        risk: 'medium',
        cropPercent: cropped,
        message: `Trims ~${cropped}% at edges`,
      };
    }
    return { risk: 'none', cropPercent: cropped, message: '' };
  }

  /**
   * Main non-AI analysis entry point.
   */
  function analyze(img, assetMeta = {}) {
    if (!img || !img.complete || !img.naturalWidth || !img.naturalHeight) {
      return null;
    }

    const w = assetMeta.origWidth || img.naturalWidth;
    const h = assetMeta.origHeight || img.naturalHeight;
    const ratio = w / h;
    const closest = findClosestRatio(ratio);
    const pixels = inspectPixels(img);
    const isSvg = Boolean(assetMeta.isSvg) || (typeof assetMeta.src === 'string' && assetMeta.src.startsWith('data:image/svg'));

    let orientation = 'Landscape';
    if (ratio >= 2.35) orientation = 'Ultra-Wide';
    else if (ratio > 1.08) orientation = 'Landscape';
    else if (ratio < 0.92 && ratio > 0.62) orientation = 'Portrait';
    else if (ratio <= 0.62) orientation = 'Tall Vertical';
    else orientation = 'Square';

    // Rule-based asset classification
    let assetType = 'graphic';
    let typeLabel = `${closest.name}`;
    let recommendedTemplates = ['macbook', 'browser', 'bento'];
    let recommendedRatio = '16:9';
    let recommendedFit = 'cover';

    if (pixels.isCutoutLogo || (isSvg && pixels.hasTransparency)) {
      assetType = 'logo';
      typeLabel = isSvg ? 'Vector Logo' : 'Transparent Logo';
      recommendedTemplates = ['logo-showcase', 'cards', 'brand-sheet'];
      recommendedRatio = '16:9';
      recommendedFit = 'contain';
    } else if (ratio >= 2.1) {
      assetType = 'banner';
      typeLabel = ratio >= 3.4 ? 'LinkedIn Banner' : (ratio >= 2.75 ? 'Header Banner' : 'Outdoor Banner');
      recommendedTemplates = ratio >= 3.4
        ? ['banner-linkedin', 'banner-social', 'banner-outdoor']
        : ['banner-outdoor', 'banner-billboard', 'banner-social'];
      recommendedRatio = ratio >= 3.4 ? 'linkedin' : (ratio >= 2.75 ? 'twitter' : '16:9');
    } else if (ratio <= 0.63) {
      assetType = 'story';
      typeLabel = ratio <= 0.5 ? 'Mobile / Roll-Up' : 'Story / Reel';
      recommendedTemplates = ratio <= 0.46
        ? ['banner-rollup', 'banner-hanging', 'banner-xstand']
        : ['ig-story', 'iphone', 'banner-rollup'];
      recommendedRatio = ratio <= 0.46 ? '4:5' : '9:16';
    } else if (ratio > 0.63 && ratio <= 0.86) {
      assetType = 'flyer';
      typeLabel = Math.abs(ratio - 0.8) < 0.04 ? 'IG Portrait' : 'Flyer / Poster';
      recommendedTemplates = ['flyer-flatlay', 'poster', 'invite-card', 'ig-carousel'];
      recommendedRatio = Math.abs(ratio - 0.8) < 0.04 ? '4:5' : 'a4';
    } else if (ratio >= 0.86 && ratio <= 1.14) {
      assetType = 'post';
      typeLabel = 'Square Post';
      recommendedTemplates = ['ig-post', 'ig-carousel', 'bento'];
      recommendedRatio = '1:1';
    } else if (Math.abs(ratio - 1.75) < 0.09 && (assetMeta.name || '').toLowerCase().includes('card')) {
      assetType = 'card';
      typeLabel = 'Business Card';
      recommendedTemplates = ['cards', 'brand-sheet', 'logo-showcase'];
      recommendedRatio = 'card';
    } else if (ratio >= 1.5 && ratio <= 1.9) {
      assetType = 'card';
      typeLabel = 'Widescreen';
      recommendedTemplates = ['macbook', 'cards', 'browser'];
      recommendedRatio = '16:9';
    } else {
      typeLabel = closest.name;
      recommendedTemplates = ['browser', 'ig-post', 'brand-sheet'];
      recommendedRatio = '4:3';
    }

    const quality = evaluateQuality(w, h, assetType);
    const idealBackdrop = pixels.tone === 'Dark' ? 'alabaster' : (pixels.tone === 'Light' ? 'graphite' : 'plaster');

    return {
      width: w,
      height: h,
      ratio,
      ratioLabel: closest.label,
      orientation,
      assetType,
      typeLabel,
      hasTransparency: pixels.hasTransparency,
      isCutoutLogo: pixels.isCutoutLogo,
      isSvg,
      tone: pixels.tone,
      vibrancy: pixels.vibrancy,
      avgLum: pixels.avgLum,
      quality,
      recommendedTemplates,
      recommendedRatio,
      recommendedFit,
      idealBackdrop,
      storyCollision: pixels.storyCollision || { top: false, bottom: false, topScore: 0, bottomScore: 0, risk: 'none', message: '' },
    };
  }

  return {
    analyze,
    getCropRisk,
    SLOT_ASPECTS,
  };
})();
