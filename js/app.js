/* ============================================================================
   STAGE — Studio State Controller & UI Wiring
   ============================================================================ */

(() => {
  const { RATIOS, FINISHES, BACKDROPS, LIST: TEMPLATES, getById: getTemplate } = window.StageTemplates;
  const Palette = window.StagePalette;
  const Renderer = window.StageRenderer;

  const DEFAULT_SLOT_MEDIA = () => ({
    fit: 'cover',
    zoom: 100,
    panX: 0,
    panY: 0,
  });

  const state = {
    theme: 'dark',
    projectTitle: 'Brand Showcase 01',
    ratio: '16:9',
    category: 'all',
    templateId: 'macbook',
    activeSlot: 'main',
    finish: 'obsidian',
    backdrop: 'plaster',
    customBgColor: '#e9e3d8',
    browserUrl: 'atelierkova.studio',
    scale: 100,
    angle: 0,
    shadow: 68,
    radius: 16,
    gobo: 'none',
    grain: 12,
    vignette: 18,
    showCaption: false,
    captionStyle: 'editorial',
    captionTitle: 'Atelier Kova',
    captionSubtitle: 'Architecture Studio Website',
    captionYear: '2026',
    showPaletteChips: true,
    palette: ['#242423', '#6b655c', '#a99e8d', '#dad3c7', '#f3f0e8'],
    slots: {
      main: 'sample-web',
      secondary: 'sample-mobile',
      tertiary: 'sample-poster',
      quaternary: 'sample-brand',
    },
    slotMedia: {
      main: DEFAULT_SLOT_MEDIA(),
      secondary: DEFAULT_SLOT_MEDIA(),
      tertiary: DEFAULT_SLOT_MEDIA(),
      quaternary: DEFAULT_SLOT_MEDIA(),
    },
  };

  // In-memory assets & decoded HTMLImageElement cache
  const assets = [...window.StageSamples.designs];
  const imageCache = new Map();
  const backdropImages = {};
  let customBackdropImg = null;
  let userCaptionEdited = false;
  let rafId = null;
  let toastTimer = null;

  // DOM helpers
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    canvas: $('#preview-canvas'),
    canvasFrame: $('#canvas-frame'),
    stageViewport: $('#stage-viewport'),
    stageDropOverlay: $('#stage-drop-overlay'),
    dropSlotName: $('#drop-slot-name'),
    assetGrid: $('#asset-grid'),
    templateList: $('#template-list'),
    templateCount: $('#template-count'),
    slotStrip: $('#slot-strip'),
    finishSwatches: $('#finish-swatches'),
    backdropGrid: $('#backdrop-grid'),
    paletteStrip: $('#palette-strip'),
    toast: $('#toast'),
    exportMenu: $('#export-menu'),
    exportMenuBtn: $('#export-menu-btn'),
    packModal: $('#pack-modal'),
    packPreviewGrid: $('#pack-preview-grid'),
    packStatus: $('#pack-status'),
  };

  // ==========================================================================
  // Image Loading & Helpers
  // ==========================================================================

  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imageCache.has(src)) {
      const existing = imageCache.get(src);
      if (existing.complete) return Promise.resolve(existing);
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imageCache.set(src, img);
        resolve(img);
      };
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function getAssetById(id) {
    return assets.find((a) => a.id === id) || assets[0];
  }

  function getResolvedImages() {
    const slots = {};
    ['main', 'secondary', 'tertiary', 'quaternary'].forEach((slotId) => {
      const asset = getAssetById(state.slots[slotId]);
      slots[slotId] = asset ? imageCache.get(asset.src) || null : null;
    });
    return {
      slots,
      backdrops: backdropImages,
      customBackdrop: customBackdropImg,
    };
  }

  function refreshPaletteFromActiveSlot() {
    const asset = getAssetById(state.slots[state.activeSlot] || state.slots.main);
    if (!asset) return;
    const img = imageCache.get(asset.src);
    if (img && img.complete) {
      state.palette = Palette.extract(img, 5);
      renderPaletteStrip();
    }
  }

  function showToast(msg, duration = 2200) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, duration);
  }

  // ==========================================================================
  // Live Preview Sizing & Rendering
  // ==========================================================================

  function fitCanvasFrame() {
    const ratio = RATIOS[state.ratio] || RATIOS['16:9'];
    const rect = els.stageViewport.getBoundingClientRect();
    const padW = 64;
    const padH = 42;
    const availW = Math.max(180, rect.width - padW);
    const availH = Math.max(160, rect.height - padH);
    const aspect = ratio.width / ratio.height;

    let displayW = availW;
    let displayH = displayW / aspect;
    if (displayH > availH) {
      displayH = availH;
      displayW = displayH * aspect;
    }

    els.canvasFrame.style.width = `${Math.floor(displayW)}px`;
    els.canvasFrame.style.height = `${Math.floor(displayH)}px`;
  }

  function scheduleRender() {
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      const ratio = RATIOS[state.ratio] || RATIOS['16:9'];
      // Preview at crisp logical cap (1440px max side) for silky 60fps sliders
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const maxDim = Math.max(ratio.width, ratio.height);
      const previewScale = Math.min(1, (1440 * (dpr > 1 ? 1.15 : 0.85)) / maxDim);
      Renderer.render(els.canvas, state, getResolvedImages(), {
        scale: previewScale,
        isExport: false,
      });
    });
  }

  function updateExportDimensions() {
    const r = RATIOS[state.ratio] || RATIOS['16:9'];
    $('#canvas-dim-badge').textContent = `${r.width} × ${r.height}`;
    $('#meta-png-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    $('#meta-png-3x').textContent = `${r.width * 3}×${r.height * 3}`;
    $('#meta-jpg-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    $('#meta-webp-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    els.packStatus.textContent = `4 coordinated slides · ${r.width} × ${r.height} PNG`;
  }

  // ==========================================================================
  // UI Renderers
  // ==========================================================================

  function renderAssets() {
    const activeAssetId = state.slots[state.activeSlot];
    els.assetGrid.innerHTML = '';

    assets.forEach((asset) => {
      const btn = document.createElement('div');
      btn.className = `asset-thumb${asset.id === activeAssetId ? ' active' : ''}`;
      btn.title = `${asset.name} — Click to place in active slot`;
      btn.setAttribute('role', 'button');
      btn.setAttribute('tabindex', '0');

      const img = document.createElement('img');
      img.src = asset.src;
      img.alt = asset.name;
      img.loading = 'lazy';
      btn.appendChild(img);

      const tag = document.createElement('span');
      tag.className = 'asset-thumb-tag';
      tag.textContent = asset.name;
      btn.appendChild(tag);

      if (!asset.isSample) {
        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'asset-delete';
        del.title = 'Remove design';
        del.textContent = '×';
        del.addEventListener('click', (e) => {
          e.stopPropagation();
          removeUserAsset(asset.id);
        });
        btn.appendChild(del);
      }

      const select = () => assignAssetToSlot(asset.id, state.activeSlot);
      btn.addEventListener('click', select);
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select();
        }
      });

      els.assetGrid.appendChild(btn);
    });
  }

  function renderTemplates() {
    const filtered = state.category === 'all'
      ? TEMPLATES
      : TEMPLATES.filter((t) => t.category === state.category);

    els.templateCount.textContent = String(filtered.length);
    els.templateList.innerHTML = '';

    filtered.forEach((tpl) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `template-card${tpl.id === state.templateId ? ' active' : ''}`;
      btn.dataset.templateId = tpl.id;
      btn.innerHTML = `
        <span class="template-icon">${tpl.icon}</span>
        <span class="template-info">
          <span class="template-name">${tpl.name}</span>
          <span class="template-desc">${tpl.desc}</span>
        </span>
        <span class="template-slots-badge">${tpl.slots.length}×</span>
      `;
      btn.addEventListener('click', () => applyTemplate(tpl.id));
      els.templateList.appendChild(btn);
    });
  }

  function renderSlots() {
    const tpl = getTemplate(state.templateId);
    if (!tpl.slots.some((s) => s.id === state.activeSlot)) {
      state.activeSlot = tpl.slots[0].id;
    }

    els.slotStrip.innerHTML = '';
    tpl.slots.forEach((slot) => {
      const asset = getAssetById(state.slots[slot.id]);
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `slot-pill${slot.id === state.activeSlot ? ' active' : ''}`;
      pill.innerHTML = `
        ${asset ? `<img class="slot-pill-thumb" src="${asset.src}" alt="" />` : ''}
        <span>${slot.label}</span>
      `;
      pill.addEventListener('click', () => {
        state.activeSlot = slot.id;
        syncMediaControls();
        renderSlots();
        renderAssets();
        refreshPaletteFromActiveSlot();
      });
      els.slotStrip.appendChild(pill);
    });

    const currentSlotObj = tpl.slots.find((s) => s.id === state.activeSlot) || tpl.slots[0];
    $('#active-slot-label').textContent = currentSlotObj.label;
    $('#drop-slot-name').textContent = currentSlotObj.label;
    $('#active-template-badge').textContent = tpl.name;
    $('#browser-url-block').hidden = tpl.id !== 'browser';
  }

  function renderFinishes() {
    els.finishSwatches.innerHTML = '';
    FINISHES.forEach((f) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `finish-btn${f.id === state.finish ? ' active' : ''}`;
      btn.dataset.finish = f.id;
      btn.title = f.label;
      btn.setAttribute('aria-label', f.label);
      if (f.id !== 'none') {
        btn.style.background = `linear-gradient(135deg, ${f.edge}, ${f.body})`;
      }
      btn.addEventListener('click', () => {
        state.finish = f.id;
        renderFinishes();
        scheduleRender();
      });
      els.finishSwatches.appendChild(btn);
    });
  }

  function renderBackdrops() {
    els.backdropGrid.innerHTML = '';
    BACKDROPS.forEach((bg) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bg-swatch${bg.id === state.backdrop ? ' active' : ''}${bg.type === 'transparent' ? ' transparent-bg' : ''}`;
      btn.title = bg.label;
      btn.setAttribute('aria-label', bg.label);

      if (bg.type === 'image') {
        btn.style.backgroundImage = `url('${bg.thumb}')`;
      } else if (bg.type === 'gradient') {
        btn.style.background = `linear-gradient(135deg, ${bg.from}, ${bg.to})`;
      }

      btn.addEventListener('click', () => {
        state.backdrop = bg.id;
        renderBackdrops();
        scheduleRender();
      });
      els.backdropGrid.appendChild(btn);
    });
  }

  function renderPaletteStrip() {
    els.paletteStrip.innerHTML = '';
    (state.palette || []).forEach((hex) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'palette-chip';
      chip.style.background = hex;
      chip.title = `Use ${hex.toUpperCase()} as backdrop`;
      chip.setAttribute('aria-label', `Backdrop color ${hex}`);
      chip.addEventListener('click', () => {
        state.customBgColor = hex;
        state.backdrop = 'custom-color';
        $('#custom-bg-color').value = hex;
        $('#custom-bg-hex').textContent = hex.toUpperCase();
        renderBackdrops();
        scheduleRender();
      });
      els.paletteStrip.appendChild(chip);
    });
  }

  function syncMediaControls() {
    const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
    state.slotMedia[state.activeSlot] = media;

    $$('#fit-switcher .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.fit === media.fit);
    });
    $('#slider-media-zoom').value = media.zoom;
    $('#val-media-zoom').textContent = `${media.zoom}%`;
    $('#slider-pan-x').value = media.panX;
    $('#val-pan-x').textContent = String(media.panX);
    $('#slider-pan-y').value = media.panY;
    $('#val-pan-y').textContent = String(media.panY);
  }

  function syncInspectorControls() {
    $('#slider-scale').value = state.scale;
    $('#val-scale').textContent = `${state.scale}%`;
    $('#slider-angle').value = state.angle;
    $('#val-angle').textContent = `${state.angle}°`;
    $('#slider-shadow').value = state.shadow;
    $('#val-shadow').textContent = `${state.shadow}%`;
    $('#slider-radius').value = state.radius;
    $('#val-radius').textContent = `${state.radius}px`;
    $('#slider-grain').value = state.grain;
    $('#val-grain').textContent = `${state.grain}%`;
    $('#slider-vignette').value = state.vignette;
    $('#val-vignette').textContent = `${state.vignette}%`;
    $('#browser-url-input').value = state.browserUrl;
    $('#custom-bg-color').value = state.customBgColor;
    $('#custom-bg-hex').textContent = state.customBgColor.toUpperCase();

    $$('#gobo-switcher .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.gobo === state.gobo);
    });

    $('#toggle-caption').checked = state.showCaption;
    $('#caption-controls').classList.toggle('disabled', !state.showCaption);
    $('#caption-title').value = state.captionTitle;
    $('#caption-subtitle').value = state.captionSubtitle;
    $('#caption-year').value = state.captionYear;
    $('#toggle-palette-chips').checked = state.showPaletteChips;
    $$('#caption-style-switcher .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.capstyle === state.captionStyle);
    });

    syncMediaControls();
  }

  // ==========================================================================
  // State Mutations
  // ==========================================================================

  function applyTemplate(templateId) {
    const tpl = getTemplate(templateId);
    state.templateId = tpl.id;
    state.finish = tpl.defaultFinish;
    state.backdrop = tpl.defaultBackdrop;
    state.angle = tpl.defaultAngle;
    state.scale = tpl.defaultScale;
    state.activeSlot = tpl.slots[0].id;

    // Preserve user uploads when possible, fill missing slots with curated defaults
    const userAssets = assets.filter((a) => !a.isSample);
    tpl.slots.forEach((slot, idx) => {
      if (userAssets[idx]) {
        state.slots[slot.id] = userAssets[idx].id;
      } else {
        state.slots[slot.id] = slot.defaultAsset;
      }
    });

    if (!userCaptionEdited) {
      const heroAsset = getAssetById(state.slots.main);
      if (heroAsset?.suggestedTitle) state.captionTitle = heroAsset.suggestedTitle;
      if (heroAsset?.suggestedSubtitle) state.captionSubtitle = heroAsset.suggestedSubtitle;
    }

    renderTemplates();
    renderSlots();
    renderAssets();
    renderFinishes();
    renderBackdrops();
    syncInspectorControls();
    refreshPaletteFromActiveSlot();
    scheduleRender();
  }

  function assignAssetToSlot(assetId, slotId) {
    const asset = getAssetById(assetId);
    if (!asset) return;
    state.slots[slotId] = asset.id;
    state.slotMedia[slotId] = DEFAULT_SLOT_MEDIA();

    if (asset.suggestedTitle) {
      state.captionTitle = asset.suggestedTitle;
      $('#caption-title').value = asset.suggestedTitle;
    }
    if (asset.suggestedSubtitle) {
      state.captionSubtitle = asset.suggestedSubtitle;
      $('#caption-subtitle').value = asset.suggestedSubtitle;
    }

    loadImage(asset.src).then(() => {
      refreshPaletteFromActiveSlot();
      renderAssets();
      renderSlots();
      syncMediaControls();
      scheduleRender();
    });
  }

  function removeUserAsset(assetId) {
    const idx = assets.findIndex((a) => a.id === assetId);
    if (idx === -1) return;
    assets.splice(idx, 1);

    Object.keys(state.slots).forEach((s) => {
      if (state.slots[s] === assetId) {
        state.slots[s] = assets[0]?.id || 'sample-web';
      }
    });
    renderAssets();
    renderSlots();
    refreshPaletteFromActiveSlot();
    scheduleRender();
  }

  function handleUploadedFiles(fileList, targetSlot = null) {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) {
      showToast('Please select image files (PNG, JPG, SVG, WebP).');
      return;
    }

    const tpl = getTemplate(state.templateId);
    const promises = files.map((file, i) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const src = ev.target.result;
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Design';
        const id = `upload-${Date.now()}-${i}`;
        const asset = {
          id,
          name: cleanName.slice(0, 26),
          subtitle: 'Uploaded Design',
          src,
          isSample: false,
          suggestedTitle: cleanName,
          suggestedSubtitle: 'Brand & Design Showcase',
        };
        assets.unshift(asset);
        await loadImage(src);
        resolve(asset);
      };
      reader.readAsDataURL(file);
    }));

    Promise.all(promises).then((loaded) => {
      // Auto-assign uploaded images across available slots
      loaded.forEach((asset, idx) => {
        const slotId = idx === 0 && targetSlot
          ? targetSlot
          : (tpl.slots[idx]?.id || state.activeSlot);
        state.slots[slotId] = asset.id;
        state.slotMedia[slotId] = DEFAULT_SLOT_MEDIA();
      });

      const first = loaded[0];
      if (first) {
        state.captionTitle = first.suggestedTitle;
        state.captionSubtitle = first.suggestedSubtitle;
        $('#caption-title').value = first.suggestedTitle;
        $('#caption-subtitle').value = first.suggestedSubtitle;
      }

      refreshPaletteFromActiveSlot();
      renderAssets();
      renderSlots();
      syncMediaControls();
      scheduleRender();
      showToast(loaded.length === 1 ? `Placed "${loaded[0].name}"` : `Added ${loaded.length} designs to showcase`);
    });
  }

  function autoStyleFromBrand() {
    refreshPaletteFromActiveSlot();
    state.backdrop = 'palette-gradient';
    state.gobo = 'foliage';
    state.showCaption = true;
    state.showPaletteChips = true;
    state.grain = 14;
    state.vignette = 16;
    renderBackdrops();
    syncInspectorControls();
    scheduleRender();
    showToast('Styled showcase using your design palette');
  }

  // ==========================================================================
  // Export Engine (Single, Clipboard, & 4-Slide Showcase Pack)
  // ==========================================================================

  function sanitizeFilename(name) {
    return (name || 'stage-mockup')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'stage-mockup';
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function exportRender(format = 'png', scale = 2) {
    const off = document.createElement('canvas');
    Renderer.render(off, state, getResolvedImages(), { scale, isExport: true });

    const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : format;
    const quality = format === 'png' ? undefined : 0.94;
    const fname = `${sanitizeFilename(state.projectTitle)}-${state.templateId}-${scale}x.${ext}`;

    await new Promise((resolve) => {
      off.toBlob((blob) => {
        if (blob) {
          triggerDownload(blob, fname);
          showToast(`Exported ${off.width}×${off.height} ${ext.toUpperCase()}`);
        }
        resolve();
      }, mime, quality);
    });
  }

  async function copyToClipboard() {
    try {
      const off = document.createElement('canvas');
      Renderer.render(off, state, getResolvedImages(), { scale: 2, isExport: true });
      const blob = await new Promise((res) => off.toBlob(res, 'image/png'));
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Copied 2× PNG to clipboard');
      } else {
        triggerDownload(blob, `${sanitizeFilename(state.projectTitle)}.png`);
        showToast('Downloaded PNG (clipboard unavailable)');
      }
    } catch {
      showToast('Clipboard blocked — use Export instead');
    }
  }

  function buildPackSlides() {
    const userAssets = assets.filter((a) => !a.isSample);
    const packSlots = userAssets.length > 0
      ? { ...state.slots }
      : {
          main: 'sample-web',
          secondary: 'sample-mobile',
          tertiary: 'sample-poster',
          quaternary: 'sample-brand',
        };
    const base = { ...state, showCaption: true, showPaletteChips: true, slots: packSlots };
    return [
      { label: '01 · Hero Presentation', overrides: { ...base, templateId: 'macbook', finish: 'obsidian', backdrop: 'plaster', angle: 0, scale: 98, captionStyle: 'editorial' } },
      { label: '02 · Responsive Suite',  overrides: { ...base, templateId: 'multi-device', finish: 'titanium', backdrop: 'stone', angle: 0, scale: 98, captionStyle: 'minimal' } },
      {
        label: '03 · Brand Identity',
        overrides: {
          ...base,
          slots: userAssets.length > 0
            ? { ...state.slots }
            : { main: 'sample-brand', secondary: 'sample-brand-back', tertiary: 'sample-poster', quaternary: 'sample-web' },
          templateId: 'brand-sheet',
          finish: 'ivory',
          backdrop: 'palette-gradient',
          angle: 0,
          scale: 98,
          captionStyle: 'corner',
        },
      },
      { label: '04 · Portfolio Grid',    overrides: { ...base, templateId: 'bento', finish: 'obsidian', backdrop: 'graphite', angle: 0, scale: 96, captionStyle: 'minimal' } },
    ];
  }

  function openPackModal() {
    const slides = buildPackSlides();
    els.packPreviewGrid.innerHTML = '';
    const imgs = getResolvedImages();

    slides.forEach((slide) => {
      const card = document.createElement('div');
      card.className = 'pack-slide-card';
      const c = document.createElement('canvas');
      const r = RATIOS[state.ratio] || RATIOS['16:9'];
      const thumbW = 640;
      const thumbH = Math.round(thumbW * (r.height / r.width));
      // Resolve slide-specific slot images so every pack slide stays aspect-matched
      const slideSlots = {};
      ['main', 'secondary', 'tertiary', 'quaternary'].forEach((sid) => {
        const asset = getAssetById(slide.overrides.slots[sid]);
        slideSlots[sid] = asset ? imageCache.get(asset.src) || null : null;
      });
      Renderer.render(c, slide.overrides, { ...imgs, slots: slideSlots }, { width: thumbW, height: thumbH, isExport: true });
      card.appendChild(c);

      const tplName = getTemplate(slide.overrides.templateId).name;
      const label = document.createElement('div');
      label.className = 'pack-slide-label';
      label.innerHTML = `<span>${slide.label}</span><span class="mono-meta">${tplName}</span>`;
      card.appendChild(label);
      els.packPreviewGrid.appendChild(card);
    });

    els.packModal.hidden = false;
  }

  async function downloadPackSlides() {
    const slides = buildPackSlides();
    const imgs = getResolvedImages();
    const baseName = sanitizeFilename(state.projectTitle);

    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      const off = document.createElement('canvas');
      const slideSlots = {};
      ['main', 'secondary', 'tertiary', 'quaternary'].forEach((sid) => {
        const asset = getAssetById(s.overrides.slots[sid]);
        slideSlots[sid] = asset ? imageCache.get(asset.src) || null : null;
      });
      Renderer.render(off, s.overrides, { ...imgs, slots: slideSlots }, { scale: 1, isExport: true });
      await new Promise((resolve) => {
        off.toBlob((blob) => {
          if (blob) {
            triggerDownload(blob, `${baseName}-slide-0${i + 1}-${s.overrides.templateId}.png`);
          }
          setTimeout(resolve, 260);
        }, 'image/png');
      });
    }
    els.packModal.hidden = true;
    showToast('Downloaded all 4 showcase slides');
  }

  // ==========================================================================
  // Event Binding
  // ==========================================================================

  function bindEvents() {
    // Resize listener
    window.addEventListener('resize', () => {
      fitCanvasFrame();
      scheduleRender();
    });

    // Project Title
    $('#project-title-input').addEventListener('input', (e) => {
      state.projectTitle = e.target.value;
    });

    // Theme toggle
    $('#theme-toggle-btn').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
    });

    // Reset
    $('#reset-btn').addEventListener('click', () => {
      const tpl = getTemplate(state.templateId);
      state.scale = tpl.defaultScale;
      state.angle = tpl.defaultAngle;
      state.shadow = 68;
      state.radius = 16;
      state.grain = 12;
      state.vignette = 18;
      state.gobo = 'none';
      state.slotMedia[state.activeSlot] = DEFAULT_SLOT_MEDIA();
      syncInspectorControls();
      scheduleRender();
      showToast('Scene reset to studio defaults');
    });

    // Ratio switcher
    $$('#ratio-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ratio = btn.dataset.ratio;
        $$('#ratio-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        updateExportDimensions();
        fitCanvasFrame();
        scheduleRender();
      });
    });

    // Category tabs
    $$('#category-tabs .filter-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.category = tab.dataset.cat;
        $$('#category-tabs .filter-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        renderTemplates();
      });
    });

    // File uploads
    const fileInput = $('#file-input');
    const dropzone = $('#dropzone');
    $('#upload-trigger-btn').addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        fileInput.click();
      }
    });
    fileInput.addEventListener('change', (e) => {
      handleUploadedFiles(e.target.files);
      fileInput.value = '';
    });

    ['dragenter', 'dragover'].forEach((ev) => {
      dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropzone.classList.add('drag-over');
      });
    });
    ['dragleave', 'drop'].forEach((ev) => {
      dropzone.addEventListener(ev, (e) => {
        e.preventDefault();
        dropzone.classList.remove('drag-over');
      });
    });
    dropzone.addEventListener('drop', (e) => handleUploadedFiles(e.dataTransfer.files));

    // Direct drag-and-drop onto preview stage
    const stage = $('#stage');
    let dragCounter = 0;
    stage.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dragCounter++;
      els.stageDropOverlay.hidden = false;
    });
    stage.addEventListener('dragover', (e) => e.preventDefault());
    stage.addEventListener('dragleave', () => {
      dragCounter = Math.max(0, dragCounter - 1);
      if (dragCounter === 0) els.stageDropOverlay.hidden = true;
    });
    stage.addEventListener('drop', (e) => {
      e.preventDefault();
      dragCounter = 0;
      els.stageDropOverlay.hidden = true;
      handleUploadedFiles(e.dataTransfer.files, state.activeSlot);
    });

    // Frame sliders
    const bindRange = (id, key, valId, fmt) => {
      const input = $(id);
      input.addEventListener('input', () => {
        state[key] = Number(input.value);
        $(valId).textContent = fmt(state[key]);
        scheduleRender();
      });
    };
    bindRange('#slider-scale', 'scale', '#val-scale', (v) => `${v}%`);
    bindRange('#slider-angle', 'angle', '#val-angle', (v) => `${v}°`);
    bindRange('#slider-shadow', 'shadow', '#val-shadow', (v) => `${v}%`);
    bindRange('#slider-radius', 'radius', '#val-radius', (v) => `${v}px`);
    bindRange('#slider-grain', 'grain', '#val-grain', (v) => `${v}%`);
    bindRange('#slider-vignette', 'vignette', '#val-vignette', (v) => `${v}%`);

    // Browser URL
    $('#browser-url-input').addEventListener('input', (e) => {
      state.browserUrl = e.target.value;
      scheduleRender();
    });

    // Slot media fit/zoom/pan
    $$('#fit-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
        media.fit = btn.dataset.fit;
        state.slotMedia[state.activeSlot] = media;
        $$('#fit-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });

    const bindMediaRange = (id, key, valId, fmt) => {
      const input = $(id);
      input.addEventListener('input', () => {
        const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
        media[key] = Number(input.value);
        state.slotMedia[state.activeSlot] = media;
        $(valId).textContent = fmt(media[key]);
        scheduleRender();
      });
    };
    bindMediaRange('#slider-media-zoom', 'zoom', '#val-media-zoom', (v) => `${v}%`);
    bindMediaRange('#slider-pan-x', 'panX', '#val-pan-x', (v) => String(v));
    bindMediaRange('#slider-pan-y', 'panY', '#val-pan-y', (v) => String(v));

    // Backdrop custom color & custom image
    $('#custom-bg-color').addEventListener('input', (e) => {
      state.customBgColor = e.target.value;
      state.backdrop = 'custom-color';
      $('#custom-bg-hex').textContent = e.target.value.toUpperCase();
      renderBackdrops();
      scheduleRender();
    });

    $('#use-palette-bg-btn').addEventListener('click', () => {
      state.backdrop = 'palette-gradient';
      renderBackdrops();
      scheduleRender();
      showToast('Applied harmonious palette backdrop');
    });

    $('#auto-brand-btn').addEventListener('click', autoStyleFromBrand);

    const bgFileInput = $('#bg-file-input');
    $('#bg-upload-btn').addEventListener('click', () => bgFileInput.click());
    bgFileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        customBackdropImg = await loadImage(ev.target.result);
        state.backdrop = 'custom-image';
        renderBackdrops();
        scheduleRender();
        showToast('Custom backdrop applied');
      };
      reader.readAsDataURL(file);
      bgFileInput.value = '';
    });

    // Gobo switcher
    $$('#gobo-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gobo = btn.dataset.gobo;
        $$('#gobo-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });

    // Portfolio caption overlay
    $('#toggle-caption').addEventListener('change', (e) => {
      state.showCaption = e.target.checked;
      $('#caption-controls').classList.toggle('disabled', !state.showCaption);
      scheduleRender();
    });
    $('#toggle-palette-chips').addEventListener('change', (e) => {
      state.showPaletteChips = e.target.checked;
      scheduleRender();
    });
    $$('#caption-style-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.captionStyle = btn.dataset.capstyle;
        $$('#caption-style-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });
    $('#caption-title').addEventListener('input', (e) => {
      userCaptionEdited = true;
      state.captionTitle = e.target.value;
      scheduleRender();
    });
    $('#caption-subtitle').addEventListener('input', (e) => {
      userCaptionEdited = true;
      state.captionSubtitle = e.target.value;
      scheduleRender();
    });
    $('#caption-year').addEventListener('input', (e) => {
      state.captionYear = e.target.value;
      scheduleRender();
    });

    // Export actions
    $('#copy-btn').addEventListener('click', copyToClipboard);
    $('#export-btn').addEventListener('click', () => exportRender('png', 2));
    $('#export-pack-btn').addEventListener('click', openPackModal);
    $('#menu-export-pack').addEventListener('click', () => {
      els.exportMenu.hidden = true;
      openPackModal();
    });

    els.exportMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = els.exportMenu.hidden;
      els.exportMenu.hidden = !willOpen;
      els.exportMenuBtn.setAttribute('aria-expanded', String(willOpen));
    });

    $$('#export-menu .menu-item[data-format]').forEach((item) => {
      item.addEventListener('click', () => {
        els.exportMenu.hidden = true;
        els.exportMenuBtn.setAttribute('aria-expanded', 'false');
        exportRender(item.dataset.format, Number(item.dataset.scale));
      });
    });

    document.addEventListener('click', () => {
      els.exportMenu.hidden = true;
      els.exportMenuBtn.setAttribute('aria-expanded', 'false');
    });

    // Pack modal
    const closePack = () => { els.packModal.hidden = true; };
    $('#pack-close-btn').addEventListener('click', closePack);
    $('#pack-cancel-btn').addEventListener('click', closePack);
    $('#pack-download-btn').addEventListener('click', downloadPackSlides);
    els.packModal.addEventListener('click', (e) => {
      if (e.target === els.packModal) closePack();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        els.exportMenu.hidden = true;
        els.packModal.hidden = true;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        exportRender('png', 2);
      }
    });
  }

  // ==========================================================================
  // Init
  // ==========================================================================

  async function init() {
    renderAssets();
    renderTemplates();
    renderSlots();
    renderFinishes();
    renderBackdrops();
    renderPaletteStrip();
    syncInspectorControls();
    updateExportDimensions();
    bindEvents();
    fitCanvasFrame();

    // Load all built-in sample designs & photographic backdrop textures
    const sampleLoads = assets.map((a) => loadImage(a.src));
    const bgLoads = BACKDROPS.filter((b) => b.type === 'image').map(async (b) => {
      const img = await loadImage(b.src);
      if (img) backdropImages[b.id] = img;
    });

    await Promise.all([...sampleLoads, ...bgLoads]);
    refreshPaletteFromActiveSlot();
    scheduleRender();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => scheduleRender());
    }
  }

  init();
})();
