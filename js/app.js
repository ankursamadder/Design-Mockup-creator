/* ============================================================================
   STAGE — Studio State Controller, Smart Analyzer & Campaign Pack Manager
   ============================================================================ */

(() => {
  const { RATIOS, FINISHES, BACKDROPS, LIST: TEMPLATES, getById: getTemplate } = window.StageTemplates;
  const Palette = window.StagePalette;
  const Analyzer = window.StageAnalyzer;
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
    showGuides: false,
    showCaption: false,
    captionStyle: 'editorial',
    captionTitle: 'Atelier Kova',
    captionSubtitle: 'Architecture Studio Website',
    captionYear: '2026',
    showPaletteChips: true,
    palette: ['#242423', '#6b655c', '#a99e8d', '#dad3c7', '#f3f0e8'],
    packMode: 'portfolio',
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

  // In-memory assets, decoded HTMLImageElement cache & analysis cache
  const assets = [...window.StageSamples.designs];
  const imageCache = new Map();
  const analysisCache = new Map();
  const paletteCache = new Map();
  const backdropImages = {};
  let customBackdropImg = null;
  let userCaptionEdited = false;
  let rafId = null;
  let pendingDraft = false;
  let settleTimer = null;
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
    moreRatioBtn: $('#more-ratio-btn'),
    moreRatioLabel: $('#more-ratio-label'),
    moreRatioMenu: $('#more-ratio-menu'),
    packModal: $('#pack-modal'),
    packPreviewGrid: $('#pack-preview-grid'),
    packStatus: $('#pack-status'),
  };

  // ==========================================================================
  // Image Loading & Analysis Helpers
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

  function getAnalysisForAsset(asset) {
    if (!asset) return null;
    if (analysisCache.has(asset.id)) return analysisCache.get(asset.id);
    const img = imageCache.get(asset.src);
    if (!img || !img.complete) return null;
    const result = Analyzer.analyze(img, asset);
    if (result) analysisCache.set(asset.id, result);
    return result;
  }

  function refreshPaletteFromActiveSlot() {
    const asset = getAssetById(state.slots[state.activeSlot] || state.slots.main);
    if (!asset) return;
    if (paletteCache.has(asset.id)) {
      state.palette = paletteCache.get(asset.id);
      renderPaletteStrip();
    } else {
      const img = imageCache.get(asset.src);
      if (img && img.complete) {
        const extracted = Palette.extract(img, 5);
        paletteCache.set(asset.id, extracted);
        state.palette = extracted;
        renderPaletteStrip();
      }
    }
    renderAnalysisCard();
  }

  function showToast(msg, duration = 2400) {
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

  function getPreviewScale(isDraft) {
    const ratio = RATIOS[state.ratio] || RATIOS['16:9'];
    const maxDim = Math.max(ratio.width, ratio.height);
    const dispW = parseFloat(els.canvasFrame.style.width) || 720;
    const dispH = parseFloat(els.canvasFrame.style.height) || 480;
    const dispMax = Math.max(dispW, dispH);
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const targetMax = isDraft
      ? Math.min(820, Math.max(640, Math.round(dispMax)))
      : Math.min(1180, Math.max(820, Math.round(dispMax * dpr)));
    return Math.min(1, targetMax / maxDim);
  }

  function scheduleRender(isDraft = false) {
    if (isDraft) {
      pendingDraft = true;
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        pendingDraft = false;
        scheduleRender(false);
      }, 140);
    }
    if (rafId) return;
    rafId = requestAnimationFrame(() => {
      rafId = null;
      const draft = pendingDraft;
      pendingDraft = false;
      Renderer.render(els.canvas, state, getResolvedImages(), {
        scale: getPreviewScale(draft),
        isExport: false,
        isDraft: draft,
      });
    });
  }

  function syncRatioUI() {
    const core = ['16:9', '4:3', '1:1', '4:5', '9:16'];
    const isCore = core.includes(state.ratio);
    $$('#ratio-switcher .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.ratio === state.ratio);
    });
    els.moreRatioBtn.classList.toggle('active', !isCore);
    if (!isCore) {
      els.moreRatioLabel.textContent = (RATIOS[state.ratio]?.label || state.ratio).split(' ')[0];
    } else {
      els.moreRatioLabel.textContent = 'Sizes';
    }
    updateExportDimensions();
  }

  function updateExportDimensions() {
    const r = RATIOS[state.ratio] || RATIOS['16:9'];
    $('#canvas-dim-badge').textContent = `${r.width} × ${r.height}`;
    $('#meta-png-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    $('#meta-png-3x').textContent = `${r.width * 3}×${r.height * 3}`;
    $('#meta-jpg-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    $('#meta-webp-2x').textContent = `${r.width * 2}×${r.height * 2}`;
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

  function renderAnalysisCard() {
    const asset = getAssetById(state.slots[state.activeSlot] || state.slots.main);
    const analysis = getAnalysisForAsset(asset);
    if (!analysis) {
      $('#analysis-type').textContent = 'Analyzing…';
      $('#analysis-dims').textContent = '—';
      $('#analysis-mood').textContent = '—';
      $('#analysis-alpha').textContent = '—';
      $('#analysis-recs').innerHTML = '';
      $('#crop-warning').hidden = true;
      return;
    }

    const qPill = $('#analysis-quality');
    qPill.textContent = analysis.quality.label;
    qPill.className = `quality-pill ${analysis.quality.level}`;
    qPill.title = analysis.quality.detail;

    $('#analysis-type').textContent = analysis.typeLabel;
    $('#analysis-type').title = `${analysis.orientation} (${analysis.ratioLabel})`;
    $('#analysis-dims').textContent = `${analysis.width}×${analysis.height}`;
    $('#analysis-mood').textContent = `${analysis.tone} · ${analysis.vibrancy}`;
    $('#analysis-alpha').textContent = analysis.isCutoutLogo
      ? 'Logo Cutout'
      : analysis.hasTransparency
        ? 'Transparent'
        : 'Opaque';

    // Crop risk warning for current active slot
    const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
    const crop = Analyzer.getCropRisk(analysis, state.templateId, state.activeSlot, media.fit);
    const warnEl = $('#crop-warning');
    if (crop.risk !== 'none') {
      warnEl.hidden = false;
      $('#crop-warning-text').textContent = crop.message;
    } else {
      warnEl.hidden = true;
    }

    // Best fit scene shortcut chips
    const recsEl = $('#analysis-recs');
    recsEl.innerHTML = '';
    analysis.recommendedTemplates.slice(0, 3).forEach((tplId) => {
      const tpl = getTemplate(tplId);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `rec-chip${tpl.id === state.templateId ? ' active' : ''}`;
      chip.textContent = tpl.name;
      chip.title = `Switch to ${tpl.name} (recommended for ${analysis.typeLabel})`;
      chip.addEventListener('click', () => {
        applyTemplate(tpl.id, { preserveCurrentSlot: true });
      });
      recsEl.appendChild(chip);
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
    $('#guides-toggle-row').hidden = !tpl.supportsGuides;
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
    $('#toggle-guides').checked = state.showGuides;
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

  function applyTemplate(templateId, opts = {}) {
    const prevAssetId = state.slots[state.activeSlot];
    const tpl = getTemplate(templateId);
    state.templateId = tpl.id;
    state.finish = tpl.defaultFinish;
    state.backdrop = tpl.defaultBackdrop;
    state.angle = tpl.defaultAngle;
    state.scale = tpl.defaultScale;
    state.activeSlot = tpl.slots[0].id;

    if (opts.preserveCurrentSlot && prevAssetId) {
      state.slots[tpl.slots[0].id] = prevAssetId;
      tpl.slots.slice(1).forEach((slot) => {
        if (!assets.some((a) => a.id === state.slots[slot.id])) {
          state.slots[slot.id] = slot.defaultAsset;
        }
      });
    } else {
      const userAssets = assets.filter((a) => !a.isSample);
      tpl.slots.forEach((slot, idx) => {
        if (userAssets[idx]) {
          state.slots[slot.id] = userAssets[idx].id;
        } else {
          state.slots[slot.id] = slot.defaultAsset;
        }
      });
    }

    if (!userCaptionEdited) {
      const heroAsset = getAssetById(state.slots.main);
      if (heroAsset?.suggestedTitle) state.captionTitle = heroAsset.suggestedTitle;
      if (heroAsset?.suggestedSubtitle) state.captionSubtitle = heroAsset.suggestedSubtitle;
    }

    const forceRatioTemplates = ['ig-story', 'banner-linkedin', 'banner-social'];
    if (tpl.defaultRatio && (opts.syncRatio || forceRatioTemplates.includes(tpl.id))) {
      state.ratio = tpl.defaultRatio;
      syncRatioUI();
      fitCanvasFrame();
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

    if (!userCaptionEdited) {
      if (asset.suggestedTitle) state.captionTitle = asset.suggestedTitle;
      if (asset.suggestedSubtitle) state.captionSubtitle = asset.suggestedSubtitle;
      $('#caption-title').value = state.captionTitle;
      $('#caption-subtitle').value = state.captionSubtitle;
    }

    loadImage(asset.src).then(() => {
      const analysis = getAnalysisForAsset(asset);
      if (analysis?.isCutoutLogo) {
        state.slotMedia[slotId].fit = 'contain';
      }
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
    analysisCache.delete(assetId);
    paletteCache.delete(assetId);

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
          name: cleanName.slice(0, 14),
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
      loaded.forEach((asset, idx) => {
        const slotId = idx === 0 && targetSlot
          ? targetSlot
          : (tpl.slots[idx]?.id || state.activeSlot);
        state.slots[slotId] = asset.id;
        const analysis = getAnalysisForAsset(asset);
        state.slotMedia[slotId] = {
          ...DEFAULT_SLOT_MEDIA(),
          fit: analysis?.recommendedFit || 'cover',
        };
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

      const primaryAnalysis = first ? getAnalysisForAsset(first) : null;
      if (primaryAnalysis) {
        showToast(`Detected ${primaryAnalysis.typeLabel} (${primaryAnalysis.width}×${primaryAnalysis.height}) — click Smart Match to auto-frame`);
      } else {
        showToast(`Added ${loaded.length} design${loaded.length > 1 ? 's' : ''} to showcase`);
      }
    });
  }

  function smartMatchActiveDesign() {
    const asset = getAssetById(state.slots[state.activeSlot] || state.slots.main);
    const analysis = getAnalysisForAsset(asset);
    if (!analysis) return;

    const bestTpl = analysis.recommendedTemplates[0] || 'macbook';
    applyTemplate(bestTpl, { preserveCurrentSlot: true, syncRatio: true });
    state.backdrop = analysis.idealBackdrop;
    state.slotMedia[state.activeSlot] = {
      ...DEFAULT_SLOT_MEDIA(),
      fit: analysis.recommendedFit || 'cover',
    };
    renderBackdrops();
    syncMediaControls();
    renderAnalysisCard();
    scheduleRender();
    showToast(`Matched ${getTemplate(bestTpl).name} · ${analysis.ratioLabel}`);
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
  // Export Engine (Single, Clipboard, Portfolio Deck & Multi-Size Campaign)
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
    const fname = `${sanitizeFilename(state.projectTitle)}-${state.templateId}-${state.ratio}-${scale}x.${ext}`;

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

  function buildPortfolioPack() {
    const userAssets = assets.filter((a) => !a.isSample);
    const packSlots = userAssets.length > 0
      ? { ...state.slots }
      : { main: 'sample-web', secondary: 'sample-mobile', tertiary: 'sample-poster', quaternary: 'sample-brand' };
    const base = { ...state, ratio: state.ratio, showCaption: true, showPaletteChips: true, showGuides: false, slots: packSlots };
    return [
      { label: '01 · Hero Presentation', slug: 'hero', overrides: { ...base, templateId: 'macbook', finish: 'obsidian', backdrop: 'plaster', angle: 0, scale: 98, captionStyle: 'editorial' } },
      { label: '02 · Responsive Suite',  slug: 'responsive', overrides: { ...base, templateId: 'multi-device', finish: 'titanium', backdrop: 'stone', angle: 0, scale: 98, captionStyle: 'minimal' } },
      {
        label: '03 · Brand Identity',
        slug: 'brand-board',
        overrides: {
          ...base,
          slots: userAssets.length > 0 ? { ...state.slots } : { main: 'sample-brand', secondary: 'sample-brand-back', tertiary: 'sample-poster', quaternary: 'sample-web' },
          templateId: 'brand-sheet',
          finish: 'ivory',
          backdrop: 'palette-gradient',
          angle: 0,
          scale: 98,
          captionStyle: 'corner',
        },
      },
      { label: '04 · Portfolio Grid', slug: 'bento', overrides: { ...base, templateId: 'bento', finish: 'obsidian', backdrop: 'graphite', angle: 0, scale: 96, captionStyle: 'minimal' } },
    ];
  }

  function buildCampaignPack() {
    const activeAsset = getAssetById(state.slots[state.activeSlot] || state.slots.main);
    const userAssets = assets.filter((a) => !a.isSample);
    const heroId = userAssets.length > 0 ? activeAsset.id : null;
    const base = { ...state, showCaption: false, showGuides: false, angle: 0 };

    return [
      {
        label: 'IG Square · 1:1',
        slug: 'ig-square-1080x1080',
        overrides: {
          ...base,
          ratio: '1:1',
          templateId: 'ig-post',
          finish: 'ivory',
          backdrop: 'linen',
          scale: 95,
          slots: { ...state.slots, main: heroId || 'sample-poster' },
          slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'contain' : 'cover' } },
        },
      },
      {
        label: 'IG Portrait · 4:5',
        slug: 'ig-portrait-1080x1350',
        overrides: {
          ...base,
          ratio: '4:5',
          templateId: 'ig-post',
          finish: 'obsidian',
          backdrop: 'palette-gradient',
          scale: 96,
          slots: { ...state.slots, main: heroId || 'sample-poster' },
          slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'contain' : 'cover' } },
        },
      },
      {
        label: 'IG Story · 9:16',
        slug: 'ig-story-1080x1920',
        overrides: {
          ...base,
          ratio: '9:16',
          templateId: 'ig-story',
          finish: 'obsidian',
          backdrop: 'graphite',
          scale: 96,
          slots: { ...state.slots, main: heroId || 'sample-mobile' },
          slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'contain' : 'cover' } },
        },
      },
      {
        label: 'LinkedIn Banner',
        slug: 'linkedin-banner-1584x396',
        overrides: {
          ...base,
          ratio: 'linkedin',
          templateId: 'banner-social',
          finish: 'none',
          backdrop: 'slate-blue',
          scale: 112,
          slots: { ...state.slots, main: heroId || 'sample-web' },
          slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: 'cover' } },
        },
      },
      {
        label: 'A4 Flyer · Print',
        slug: 'a4-flyer-1240x1754',
        overrides: {
          ...base,
          ratio: 'a4',
          templateId: 'flyer-flatlay',
          finish: 'ivory',
          backdrop: 'plaster',
          angle: -3,
          scale: 95,
          slots: { ...state.slots, main: heroId || 'sample-poster' },
          slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'contain' : 'cover' } },
        },
      },
      {
        label: 'Business Card',
        slug: 'business-card-1050x600',
        overrides: {
          ...base,
          ratio: 'card',
          templateId: 'cards',
          finish: 'ivory',
          backdrop: 'plaster',
          angle: -4,
          scale: 96,
          slots: userAssets.length ? { ...state.slots, main: heroId, secondary: heroId } : { ...state.slots, main: 'sample-brand', secondary: 'sample-brand-back' },
          slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: 'cover' } },
        },
      },
    ];
  }

  function getActivePackSlides() {
    return state.packMode === 'campaign' ? buildCampaignPack() : buildPortfolioPack();
  }

  function renderPackPreviews() {
    const slides = getActivePackSlides();
    const imgs = getResolvedImages();
    els.packPreviewGrid.innerHTML = '';
    els.packPreviewGrid.classList.toggle('campaign-grid', state.packMode === 'campaign');

    slides.forEach((slide) => {
      const card = document.createElement('div');
      card.className = 'pack-slide-card';
      const wrap = document.createElement('div');
      wrap.className = 'pack-slide-canvas-wrap';

      const c = document.createElement('canvas');
      const r = RATIOS[slide.overrides.ratio] || RATIOS['16:9'];
      const maxThumb = 480;
      const thumbScale = Math.min(1, maxThumb / Math.max(r.width, r.height));
      const thumbW = Math.round(r.width * thumbScale);
      const thumbH = Math.round(r.height * thumbScale);

      const slideSlots = {};
      ['main', 'secondary', 'tertiary', 'quaternary'].forEach((sid) => {
        const asset = getAssetById(slide.overrides.slots[sid]);
        slideSlots[sid] = asset ? imageCache.get(asset.src) || null : null;
      });

      Renderer.render(c, { ...slide.overrides, showGuides: false }, { ...imgs, slots: slideSlots }, { width: thumbW, height: thumbH, isExport: false, isDraft: true });
      wrap.appendChild(c);
      card.appendChild(wrap);

      const tplName = getTemplate(slide.overrides.templateId).name;
      const label = document.createElement('div');
      label.className = 'pack-slide-label';
      label.innerHTML = `<span>${slide.label}</span><span class="mono-meta">${state.packMode === 'campaign' ? `${r.width}×${r.height}` : tplName}</span>`;
      card.appendChild(label);
      els.packPreviewGrid.appendChild(card);
    });

    if (state.packMode === 'campaign') {
      els.packStatus.textContent = '6 native-size PNG assets (IG, Story, LinkedIn, A4 Flyer, Card)';
    } else {
      const r = RATIOS[state.ratio] || RATIOS['16:9'];
      els.packStatus.textContent = `4 coordinated slides · ${r.width} × ${r.height} PNG`;
    }
  }

  function openPackModal(defaultMode = null) {
    if (defaultMode) state.packMode = defaultMode;
    $$('#pack-mode-switcher .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.pack === state.packMode);
    });
    renderPackPreviews();
    els.packModal.hidden = false;
  }

  async function downloadPackSlides() {
    const slides = getActivePackSlides();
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
            triggerDownload(blob, `${baseName}-${s.slug}.png`);
          }
          setTimeout(resolve, 260);
        }, 'image/png');
      });
    }
    els.packModal.hidden = true;
    showToast(`Downloaded ${slides.length} showcase assets`);
  }

  // ==========================================================================
  // Event Binding
  // ==========================================================================

  function bindEvents() {
    window.addEventListener('resize', () => {
      fitCanvasFrame();
      scheduleRender();
    });

    $('#project-title-input').addEventListener('input', (e) => {
      state.projectTitle = e.target.value;
    });

    $('#theme-toggle-btn').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
    });

    $('#reset-btn').addEventListener('click', () => {
      const tpl = getTemplate(state.templateId);
      state.scale = tpl.defaultScale;
      state.angle = tpl.defaultAngle;
      state.shadow = 68;
      state.radius = 16;
      state.grain = 12;
      state.vignette = 18;
      state.gobo = 'none';
      state.showGuides = false;
      state.slotMedia[state.activeSlot] = DEFAULT_SLOT_MEDIA();
      syncInspectorControls();
      renderAnalysisCard();
      scheduleRender();
      showToast('Scene reset to studio defaults');
    });

    // Core ratios
    $$('#ratio-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ratio = btn.dataset.ratio;
        syncRatioUI();
        fitCanvasFrame();
        scheduleRender();
      });
    });

    // Extra banner/print/card ratio dropdown
    els.moreRatioBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = els.moreRatioMenu.hidden;
      els.moreRatioMenu.hidden = !willOpen;
      els.exportMenu.hidden = true;
      els.moreRatioBtn.setAttribute('aria-expanded', String(willOpen));
    });

    $$('#more-ratio-menu .menu-item[data-ratio]').forEach((item) => {
      item.addEventListener('click', () => {
        state.ratio = item.dataset.ratio;
        els.moreRatioMenu.hidden = true;
        els.moreRatioBtn.setAttribute('aria-expanded', 'false');
        syncRatioUI();
        fitCanvasFrame();
        scheduleRender();
        showToast(`Canvas set to ${RATIOS[state.ratio].label}`);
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

    // Direct drop onto stage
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

    // Smart Analyzer quick actions
    $('#crop-fix-btn').addEventListener('click', () => {
      const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
      media.fit = 'contain';
      state.slotMedia[state.activeSlot] = media;
      syncMediaControls();
      renderAnalysisCard();
      scheduleRender();
      showToast('Switched to Fit — full design visible');
    });

    $('#smart-match-btn').addEventListener('click', smartMatchActiveDesign);

    // Frame sliders
    const bindRange = (id, key, valId, fmt) => {
      const input = $(id);
      input.addEventListener('input', () => {
        state[key] = Number(input.value);
        $(valId).textContent = fmt(state[key]);
        scheduleRender(true);
      });
    };
    bindRange('#slider-scale', 'scale', '#val-scale', (v) => `${v}%`);
    bindRange('#slider-angle', 'angle', '#val-angle', (v) => `${v}°`);
    bindRange('#slider-shadow', 'shadow', '#val-shadow', (v) => `${v}%`);
    bindRange('#slider-radius', 'radius', '#val-radius', (v) => `${v}px`);
    bindRange('#slider-grain', 'grain', '#val-grain', (v) => `${v}%`);
    bindRange('#slider-vignette', 'vignette', '#val-vignette', (v) => `${v}%`);

    $('#browser-url-input').addEventListener('input', (e) => {
      state.browserUrl = e.target.value;
      scheduleRender(true);
    });

    // Safe-zone guides toggle
    $('#toggle-guides').addEventListener('change', (e) => {
      state.showGuides = e.target.checked;
      scheduleRender();
    });

    // Slot media controls
    $$('#fit-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
        media.fit = btn.dataset.fit;
        state.slotMedia[state.activeSlot] = media;
        $$('#fit-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderAnalysisCard();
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
        scheduleRender(true);
      });
    };
    bindMediaRange('#slider-media-zoom', 'zoom', '#val-media-zoom', (v) => `${v}%`);
    bindMediaRange('#slider-pan-x', 'panX', '#val-pan-x', (v) => String(v));
    bindMediaRange('#slider-pan-y', 'panY', '#val-pan-y', (v) => String(v));

    // Backdrop & Auto-Style
    $('#custom-bg-color').addEventListener('input', (e) => {
      const prevBg = state.backdrop;
      state.customBgColor = e.target.value;
      state.backdrop = 'custom-color';
      $('#custom-bg-hex').textContent = e.target.value.toUpperCase();
      if (prevBg !== 'custom-color') renderBackdrops();
      scheduleRender(true);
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

    $$('#gobo-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gobo = btn.dataset.gobo;
        $$('#gobo-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });

    // Portfolio caption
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
      scheduleRender(true);
    });
    $('#caption-subtitle').addEventListener('input', (e) => {
      userCaptionEdited = true;
      state.captionSubtitle = e.target.value;
      scheduleRender(true);
    });
    $('#caption-year').addEventListener('input', (e) => {
      state.captionYear = e.target.value;
      scheduleRender(true);
    });

    // Exports
    $('#copy-btn').addEventListener('click', copyToClipboard);
    $('#export-btn').addEventListener('click', () => exportRender('png', 2));
    $('#export-pack-btn').addEventListener('click', () => openPackModal('portfolio'));
    $('#menu-export-pack').addEventListener('click', () => {
      els.exportMenu.hidden = true;
      openPackModal('campaign');
    });

    els.exportMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = els.exportMenu.hidden;
      els.exportMenu.hidden = !willOpen;
      els.moreRatioMenu.hidden = true;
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
      els.moreRatioMenu.hidden = true;
      els.exportMenuBtn.setAttribute('aria-expanded', 'false');
      els.moreRatioBtn.setAttribute('aria-expanded', 'false');
    });

    // Pack modal
    $$('#pack-mode-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.packMode = btn.dataset.pack;
        $$('#pack-mode-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderPackPreviews();
      });
    });

    const closePack = () => { els.packModal.hidden = true; };
    $('#pack-close-btn').addEventListener('click', closePack);
    $('#pack-cancel-btn').addEventListener('click', closePack);
    $('#pack-download-btn').addEventListener('click', downloadPackSlides);
    els.packModal.addEventListener('click', (e) => {
      if (e.target === els.packModal) closePack();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        els.exportMenu.hidden = true;
        els.moreRatioMenu.hidden = true;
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
    syncRatioUI();
    bindEvents();
    fitCanvasFrame();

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
