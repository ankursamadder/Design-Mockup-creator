/* ============================================================================
   STAGE — Dominant Brand Palette Extractor & Color Utilities
   ============================================================================ */

window.StagePalette = (() => {
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function hexToRgb(hex) {
    const clean = (hex || '#888888').replace('#', '');
    const full = clean.length === 3
      ? clean.split('').map((c) => c + c).join('')
      : clean.padEnd(6, '0').slice(0, 6);
    const num = parseInt(full, 16);
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  }

  function luminance(hex) {
    const { r, g, b } = hexToRgb(hex);
    const srgb = [r, g, b].map((c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
  }

  function isLightColor(hex) {
    return luminance(hex) > 0.45;
  }

  function mixHex(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return rgbToHex(
      a.r + (b.r - a.r) * t,
      a.g + (b.g - a.g) * t,
      a.b + (b.b - a.b) * t
    );
  }

  function colorDistance(c1, c2) {
    const dr = c1.r - c2.r;
    const dg = c1.g - c2.g;
    const db = c1.b - c2.b;
    return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
  }

  function saturation(r, g, b) {
    const max = Math.max(r, g, b) / 255;
    const min = Math.min(r, g, b) / 255;
    if (max === min) return 0;
    const d = max - min;
    const l = (max + min) / 2;
    return l > 0.5 ? d / (2 - max - min) : d / (max + min);
  }

  /**
   * Extracts 5 distinct, representative brand colors from an HTMLImageElement.
   */
  function extract(img, count = 5) {
    if (!img || !img.complete || !img.naturalWidth) {
      return ['#242423', '#6b655c', '#c8b8a6', '#e7dfd3', '#d47c54'];
    }

    const size = 64;
    const off = document.createElement('canvas');
    off.width = size;
    off.height = size;
    const ctx = off.getContext('2d', { willReadFrequently: true });

    try {
      ctx.drawImage(img, 0, 0, size, size);
      const { data } = ctx.getImageData(0, 0, size, size);

      const buckets = new Map();
      const step = 16; // Quantize RGB channels to bins of 16

      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 180) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        const br = Math.min(255, Math.round(r / step) * step);
        const bg = Math.min(255, Math.round(g / step) * step);
        const bb = Math.min(255, Math.round(b / step) * step);
        const key = `${br},${bg},${bb}`;

        const sat = saturation(r, g, b);
        const weight = 1 + sat * 1.4; // Slightly favor expressive brand tones

        const prev = buckets.get(key);
        if (prev) {
          prev.w += weight;
          prev.r += r * weight;
          prev.g += g * weight;
          prev.b += b * weight;
        } else {
          buckets.set(key, { w: weight, r: r * weight, g: g * weight, b: b * weight });
        }
      }

      const sorted = Array.from(buckets.values())
        .map((b) => ({
          r: b.r / b.w,
          g: b.g / b.w,
          b: b.b / b.w,
          w: b.w,
          sat: saturation(b.r / b.w, b.g / b.w, b.b / b.w),
        }))
        .sort((a, b) => b.w - a.w);

      const chosen = [];
      for (const cand of sorted) {
        if (chosen.length >= count) break;
        const distinct = chosen.every((c) => colorDistance(c, cand) > 26);
        if (distinct) chosen.push(cand);
      }

      // Relax threshold if image is very monochromatic
      if (chosen.length < count) {
        for (const cand of sorted) {
          if (chosen.length >= count) break;
          const distinct = chosen.every((c) => colorDistance(c, cand) > 12);
          if (distinct) chosen.push(cand);
        }
      }

      // Pad with harmonious tones if needed
      const fallback = chosen[0]
        ? rgbToHex(chosen[0].r, chosen[0].g, chosen[0].b)
        : '#6e6a63';

      const hexes = chosen.map((c) => rgbToHex(c.r, c.g, c.b));
      while (hexes.length < count) {
        const idx = hexes.length;
        hexes.push(idx % 2 === 0 ? mixHex(fallback, '#f4f1ea', 0.55) : mixHex(fallback, '#171718', 0.55));
      }

      // Sort dark to light for visual harmony
      hexes.sort((a, b) => luminance(a) - luminance(b));
      return hexes;
    } catch {
      return ['#242423', '#6b655c', '#c8b8a6', '#e7dfd3', '#d47c54'];
    }
  }

  function hexToHsl(hex) {
    const { r, g, b } = hexToRgb(hex);
    const rn = r / 255; const gn = g / 255; const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;
    if (d !== 0) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
      else if (max === gn) h = ((bn - rn) / d + 2) / 6;
      else h = ((rn - gn) / d + 4) / 6;
    }
    return { h: h * 360, s: s * 100, l: l * 100 };
  }

  function hslToHex(h, s, l) {
    const hn = ((h % 360) + 360) % 360 / 360;
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;
    if (sn === 0) {
      const v = Math.round(ln * 255);
      return rgbToHex(v, v, v);
    }
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    const hue2rgb = (t) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    return rgbToHex(hue2rgb(hn + 1 / 3) * 255, hue2rgb(hn) * 255, hue2rgb(hn - 1 / 3) * 255);
  }

  function shiftHue(hex, deg, satScale = 1, lightOverride = null) {
    const hsl = hexToHsl(hex);
    return hslToHex(hsl.h + deg, clamp(hsl.s * satScale, 6, 85), lightOverride !== null ? lightOverride : hsl.l);
  }

  /**
   * Builds a soft, refined studio gradient pair from an extracted palette.
   */
  function buildStudioGradient(palette) {
    if (!palette || !palette.length) {
      return { from: '#ebe5db', to: '#d7cfc2' };
    }
    const mid = palette[Math.floor(palette.length * 0.6)] || palette[0];
    const accent = palette[palette.length - 1] || '#f1ece4';
    const from = mixHex(accent, '#f5f2ec', 0.42);
    const to = mixHex(mid, '#cfc7ba', 0.34);
    return { from, to };
  }

  /**
   * Analyzes an asset's 5-color palette and generates 6 tailored studio backdrops.
   */
  function getSmartBackdropSchemes(palette) {
    const p = palette && palette.length >= 3
      ? palette
      : ['#1f2023', '#6b655c', '#c8b8a6', '#e7dfd3', '#d47c54'];
    const dark = p[0];
    const mid = p[Math.floor(p.length * 0.45)];
    const warm = p[Math.floor(p.length * 0.7)];
    const light = p[p.length - 1];

    // Find the most saturated tone as the design's hero accent
    let accent = mid;
    let bestSat = -1;
    p.forEach((hex) => {
      const sat = hexToHsl(hex).s;
      if (sat > bestSat) { bestSat = sat; accent = hex; }
    });

    const compBase = bestSat > 12
      ? shiftHue(accent, 180, 0.38, 76)
      : mixHex(mid, '#cfd7df', 0.55);
    const compDeep = bestSat > 12
      ? shiftHue(accent, 165, 0.35, 58)
      : mixHex(dark, '#95a1ad', 0.45);
    const analogA = bestSat > 10 ? shiftHue(accent, -28, 0.65, 80) : mixHex(light, '#ebe4d9', 0.5);
    const analogB = bestSat > 10 ? shiftHue(accent, 34, 0.55, 62) : mixHex(mid, '#c8beb0', 0.45);
    const spotBase = mixHex(dark, '#111215', 0.62);
    const spotGlow = mixHex(accent, '#2d2f36', 0.42);
    const paperTop = mixHex(light, '#faf9f6', 0.72);
    const paperBot = mixHex(warm, '#e9e5dc', 0.68);
    const meshBase = mixHex(light, '#f1eee8', 0.6);

    return [
      {
        id: 'smart-mesh',
        label: 'Asset Mesh',
        desc: 'Multi-point aurora from design',
        isLight: isLightColor(meshBase),
        base: meshBase,
        spots: [accent, warm, analogA, mid],
        preview: `radial-gradient(circle at 20% 25%, ${accent}aa, transparent 58%), radial-gradient(circle at 82% 20%, ${analogA}bb, transparent 55%), radial-gradient(circle at 75% 85%, ${mid}aa, transparent 55%), ${meshBase}`,
      },
      {
        id: 'smart-spotlight',
        label: 'Studio Glow',
        desc: 'Dark moody stage + key light',
        isLight: false,
        base: spotBase,
        glow: spotGlow,
        accent,
        preview: `radial-gradient(circle at 50% 42%, ${spotGlow}, ${spotBase} 78%)`,
      },
      {
        id: 'smart-complementary',
        label: 'Contrast Pair',
        desc: 'Balanced complementary hue',
        isLight: isLightColor(compBase),
        from: compBase,
        to: compDeep,
        preview: `linear-gradient(135deg, ${compBase}, ${compDeep})`,
      },
      {
        id: 'smart-editorial',
        label: 'Duo Wash',
        desc: 'Soft architectural color wash',
        isLight: isLightColor(analogA),
        from: analogA,
        to: analogB,
        preview: `linear-gradient(140deg, ${analogA}, ${analogB})`,
      },
      {
        id: 'smart-paper',
        label: 'Tinted Paper',
        desc: 'High-key matte tinted paper',
        isLight: true,
        from: paperTop,
        to: paperBot,
        accent,
        preview: `linear-gradient(160deg, ${paperTop}, ${paperBot})`,
      },
      {
        id: 'smart-halo',
        label: 'Brand Halo',
        desc: 'Soft concentric studio bloom',
        isLight: isLightColor(mixHex(dark, '#18191c', 0.4)),
        outer: mixHex(dark, '#16171a', 0.52),
        mid: mixHex(mid, accent, 0.36),
        inner: mixHex(light, accent, 0.25),
        preview: `radial-gradient(circle at 50% 50%, ${mixHex(light, accent, 0.25)} 0%, ${mixHex(mid, accent, 0.36)} 46%, ${mixHex(dark, '#16171a', 0.52)} 100%)`,
      },
    ];
  }

  return {
    extract,
    hexToRgb,
    rgbToHex,
    hexToHsl,
    hslToHex,
    shiftHue,
    luminance,
    isLightColor,
    mixHex,
    buildStudioGradient,
    getSmartBackdropSchemes,
  };
})();
