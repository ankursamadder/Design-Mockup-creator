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

  return {
    extract,
    hexToRgb,
    rgbToHex,
    luminance,
    isLightColor,
    mixHex,
    buildStudioGradient,
  };
})();
