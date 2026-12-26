/* ============================================================================
   STAGE — Studio Controller: Multi-Page, Multi-Element Board, PDF & Analyzer
   ============================================================================ */

(() => {
  const { RATIOS, FINISHES, BACKDROPS, LIST: TEMPLATES, STYLE_PRESETS, getById: getTemplate } = window.StageTemplates;
  const Palette = window.StagePalette;
  const Analyzer = window.StageAnalyzer;
  const PDF = window.StagePDF;
  const Renderer = window.StageRenderer;

  const DEFAULT_SLOT_MEDIA = () => ({ fit: 'cover', zoom: 100, panX: 0, panY: 0 });
  const ALL_SLOT_KEYS = ['main', 'secondary', 'tertiary', 'quaternary', 'slot5', 'slot6'];

  function defaultBoardElements() {
    return [
      { id: 'el-1', type: 'image', frame: 'card', assetId: 'sample-web', x: 0.36, y: 0.52, w: 0.52, h: 0.5, rotation: -2, radius: 14, shadow: 76, opacity: 100, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', fit: 'cover' },
      { id: 'el-2', type: 'image', frame: 'phone', assetId: 'sample-mobile', x: 0.74, y: 0.54, w: 0.2, h: 0.62, rotation: 4, radius: 18, shadow: 90, opacity: 100, borderWidth: 0, fit: 'cover' },
      { id: 'el-3', type: 'text', text: 'Showcase Title', font: 'serif', fontSize: 44, color: '#181715', align: 'left', x: 0.26, y: 0.14, w: 0.38, h: 0.12, rotation: 0, opacity: 100 },
    ];
  }

  function createPageSnapshot(overrides = {}) {
    return {
      id: `page-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      name: overrides.name || 'Page 1',
      ratio: overrides.ratio || '16:9',
      templateId: overrides.templateId || 'macbook',
      activeSlot: overrides.activeSlot || 'main',
      finish: overrides.finish || 'obsidian',
      backdrop: overrides.backdrop || 'plaster',
      customBgColor: overrides.customBgColor || '#e9e3d8',
      customBgColor2: overrides.customBgColor2 || '#c8b8a6',
      customBgGradient: Boolean(overrides.customBgGradient),
      bgPattern: overrides.bgPattern || 'none',
      browserUrl: overrides.browserUrl || 'atelierkova.studio',
      scale: overrides.scale ?? 100,
      angle: overrides.angle ?? 0,
      shadow: overrides.shadow ?? 68,
      radius: overrides.radius ?? 16,
      gobo: overrides.gobo || 'none',
      grain: overrides.grain ?? 12,
      vignette: overrides.vignette ?? 18,
      showGuides: Boolean(overrides.showGuides),
      gridFrame: overrides.gridFrame || 'card',
      gridGap: overrides.gridGap ?? 22,
      gridPadding: overrides.gridPadding ?? 8,
      borderWidth: overrides.borderWidth ?? 0,
      borderColor: overrides.borderColor || 'rgba(255,255,255,0.2)',
      showGridNumbers: Boolean(overrides.showGridNumbers),
      showCaption: Boolean(overrides.showCaption),
      captionStyle: overrides.captionStyle || 'editorial',
      captionTitle: overrides.captionTitle || 'Atelier Kova',
      captionSubtitle: overrides.captionSubtitle || 'Architecture Studio Website',
      captionYear: overrides.captionYear || '2026',
      showPaletteChips: overrides.showPaletteChips !== undefined ? overrides.showPaletteChips : true,
      palette: overrides.palette ? [...overrides.palette] : ['#242423', '#6b655c', '#a99e8d', '#dad3c7', '#f3f0e8'],
      slots: overrides.slots ? { ...overrides.slots } : {
        main: 'sample-web',
        secondary: 'sample-mobile',
        tertiary: 'sample-poster',
        quaternary: 'sample-brand',
        slot5: 'sample-brand-back',
        slot6: 'sample-poster',
      },
      slotMedia: overrides.slotMedia ? JSON.parse(JSON.stringify(overrides.slotMedia)) : {
        main: DEFAULT_SLOT_MEDIA(),
        secondary: DEFAULT_SLOT_MEDIA(),
        tertiary: DEFAULT_SLOT_MEDIA(),
        quaternary: DEFAULT_SLOT_MEDIA(),
        slot5: DEFAULT_SLOT_MEDIA(),
        slot6: DEFAULT_SLOT_MEDIA(),
      },
      elements: overrides.elements ? JSON.parse(JSON.stringify(overrides.elements)) : defaultBoardElements(),
      selectedElementId: overrides.selectedElementId || 'el-1',
    };
  }

  // Global app state + pages array
  let pages = [createPageSnapshot({ name: 'Page 1' })];
  let activePageIndex = 0;
  let state = pages[0];
  let appTheme = 'dark';
  let projectTitle = 'Brand Showcase 01';
  let category = 'all';
  let packMode = 'portfolio';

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
  let dragState = null;
  let hoveredSlot = null;
  let popoverOpen = false;
  let uploadTargetSlot = null;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    canvas: $('#preview-canvas'),
    canvasFrame: $('#canvas-frame'),
    stageViewport: $('#stage-viewport'),
    stageDropOverlay: $('#stage-drop-overlay'),
    dropSlotName: $('#drop-slot-name'),
    hoverTip: $('#block-hover-tip'),
    popover: $('#block-popover'),
    popoverTitle: $('#popover-slot-title'),
    popoverAssetGrid: $('#popover-asset-grid'),
    boardToolbar: $('#board-toolbar'),
    assetGrid: $('#asset-grid'),
    templateList: $('#template-list'),
    templateCount: $('#template-count'),
    slotStrip: $('#slot-strip'),
    pagesList: $('#pages-list'),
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
  // Helpers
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

  function getResolvedImages(pageState = state) {
    const slots = {};
    const slotLabels = {};
    ALL_SLOT_KEYS.forEach((slotId) => {
      const asset = getAssetById(pageState.slots[slotId]);
      slots[slotId] = asset ? imageCache.get(asset.src) || null : null;
      slotLabels[slotId] = asset?.suggestedTitle || asset?.name || '';
    });
    const byAssetId = {};
    assets.forEach((a) => {
      const img = imageCache.get(a.src);
      if (img) byAssetId[a.id] = img;
    });
    return { slots, slotLabels, byAssetId, backdrops: backdropImages, customBackdrop: customBackdropImg };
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

  function getSelectedElement() {
    if (state.templateId !== 'free-board') return null;
    return (state.elements || []).find((el) => el.id === state.selectedElementId) || null;
  }

  function refreshPaletteFromActiveSlot() {
    const selEl = getSelectedElement();
    const asset = selEl && selEl.type === 'image'
      ? getAssetById(selEl.assetId)
      : getAssetById(state.slots[state.activeSlot] || state.slots.main);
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

  function showToast(msg, duration = 2300) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, duration);
  }

  function sanitizeFilename(name) {
    return (name || 'stage-mockup').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'stage-mockup';
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1800);
  }

  // ==========================================================================
  // Preview Sizing & Fast Draft/Settle Render Loop
  // ==========================================================================

  function fitCanvasFrame() {
    const ratio = RATIOS[state.ratio] || RATIOS['16:9'];
    const rect = els.stageViewport.getBoundingClientRect();
    const padW = 60;
    const padH = state.templateId === 'free-board' ? 68 : 34;
    const availW = Math.max(180, rect.width - padW);
    const availH = Math.max(150, rect.height - padH);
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
        recordHits: true,
        hoveredSlot,
        selectedSlot: popoverOpen ? state.activeSlot : null,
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
    els.moreRatioLabel.textContent = isCore ? 'Sizes' : (RATIOS[state.ratio]?.label || state.ratio).split(' ')[0];
    const r = RATIOS[state.ratio] || RATIOS['16:9'];
    $('#canvas-dim-badge').textContent = `${r.width} × ${r.height}`;
    $('#meta-png-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    $('#meta-png-3x').textContent = `${r.width * 3}×${r.height * 3}`;
    $('#meta-jpg-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    $('#meta-webp-2x').textContent = `${r.width * 2}×${r.height * 2}`;
  }

  // ==========================================================================
  // Multi-Page Management
  // ==========================================================================

  function renderPagesBar() {
    els.pagesList.innerHTML = '';
    pages.forEach((p, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `page-pill${idx === activePageIndex ? ' active' : ''}`;
      btn.innerHTML = `<span class="page-pill-num">${idx + 1}</span><span>${p.name}</span>`;
      btn.title = `${p.name} (${getTemplate(p.templateId).name} · ${p.ratio})`;
      btn.addEventListener('click', () => switchPage(idx));
      els.pagesList.appendChild(btn);
    });
    $('#del-page-btn').disabled = pages.length <= 1;
    $('#del-page-btn').style.opacity = pages.length <= 1 ? '0.4' : '1';
    $('#export-pdf-label').textContent = pages.length > 1 ? `PDF (${pages.length})` : 'PDF';
  }

  function switchPage(idx) {
    if (idx < 0 || idx >= pages.length) return;
    popoverOpen = false;
    els.popover.hidden = true;
    hoveredSlot = null;
    activePageIndex = idx;
    state = pages[activePageIndex];
    renderPagesBar();
    syncRatioUI();
    fitCanvasFrame();
    renderTemplates();
    renderSlots();
    renderAssets();
    renderFinishes();
    renderBackdrops();
    renderPaletteStrip();
    syncInspectorControls();
    renderAnalysisCard();
    scheduleRender();
  }

  function addPage() {
    const nextNum = pages.length + 1;
    const tplCycle = ['grid-4up', 'brand-sheet', 'ig-post', 'free-board', 'macbook'];
    const tplId = tplCycle[(nextNum - 2) % tplCycle.length];
    const tpl = getTemplate(tplId);
    const newPage = createPageSnapshot({
      name: `Page ${nextNum}`,
      templateId: tpl.id,
      ratio: state.ratio,
      finish: state.finish,
      backdrop: state.backdrop,
      customBgColor: state.customBgColor,
      customBgColor2: state.customBgColor2,
      customBgGradient: state.customBgGradient,
      bgPattern: state.bgPattern,
      gobo: state.gobo,
      palette: state.palette,
      captionTitle: state.captionTitle,
      captionSubtitle: state.captionSubtitle,
    });
    pages.push(newPage);
    switchPage(pages.length - 1);
    showToast(`Added Page ${nextNum} (${tpl.name})`);
  }

  function duplicatePage() {
    const copy = createPageSnapshot({
      ...JSON.parse(JSON.stringify(state)),
      name: `${state.name} Copy`,
    });
    pages.splice(activePageIndex + 1, 0, copy);
    switchPage(activePageIndex + 1);
    showToast('Duplicated current page');
  }

  function deletePage() {
    if (pages.length <= 1) return;
    pages.splice(activePageIndex, 1);
    const nextIdx = Math.min(activePageIndex, pages.length - 1);
    switchPage(nextIdx);
    showToast('Deleted page');
  }

  // ==========================================================================
  // UI Renderers
  // ==========================================================================

  function renderStylePresets() {
    const grid = $('#style-preset-grid');
    grid.innerHTML = '';
    STYLE_PRESETS.forEach((p) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'style-preset-btn';
      const dotColor = p.backdrop === 'graphite' ? '#242428' : p.backdrop === 'plaster' ? '#e6d8c3' : p.backdrop === 'linen' ? '#dacab5' : p.backdrop === 'palette-gradient' ? (state.palette?.[2] || '#c8b8a6') : '#f1eee8';
      btn.innerHTML = `<span class="style-preset-dot" style="background:${dotColor}"></span><span>${p.label}</span>`;
      btn.addEventListener('click', () => {
        state.backdrop = p.backdrop;
        state.finish = p.finish;
        state.shadow = p.shadow;
        state.radius = p.radius;
        state.grain = p.grain;
        state.vignette = p.vignette;
        state.gobo = p.gobo;
        state.bgPattern = p.pattern;
        state.borderWidth = p.borderWidth;
        state.borderColor = p.borderColor;
        renderFinishes();
        renderBackdrops();
        syncInspectorControls();
        scheduleRender();
        showToast(`Applied ${p.label}`);
      });
      grid.appendChild(btn);
    });
  }

  function renderAssets() {
    const selEl = getSelectedElement();
    const activeAssetId = selEl && selEl.type === 'image' ? selEl.assetId : state.slots[state.activeSlot];
    els.assetGrid.innerHTML = '';

    assets.forEach((asset) => {
      const btn = document.createElement('div');
      btn.className = `asset-thumb${asset.id === activeAssetId ? ' active' : ''}`;
      btn.title = `${asset.name} — Click to place`;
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

      const select = () => {
        const el = getSelectedElement();
        if (el && el.type === 'image') {
          el.assetId = asset.id;
          loadImage(asset.src).then(() => {
            refreshPaletteFromActiveSlot();
            renderAssets();
            scheduleRender();
          });
        } else {
          assignAssetToSlot(asset.id, state.activeSlot);
        }
      };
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
    const selEl = getSelectedElement();
    const asset = selEl && selEl.type === 'image'
      ? getAssetById(selEl.assetId)
      : getAssetById(state.slots[state.activeSlot] || state.slots.main);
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
    $('#analysis-dims').textContent = `${analysis.width}×${analysis.height}`;
    $('#analysis-mood').textContent = `${analysis.tone} · ${analysis.vibrancy}`;
    $('#analysis-alpha').textContent = analysis.isCutoutLogo ? 'Logo Cutout' : analysis.hasTransparency ? 'Transparent' : 'Opaque';

    const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
    const crop = Analyzer.getCropRisk(analysis, state.templateId, state.activeSlot, media.fit);
    $('#crop-warning').hidden = crop.risk === 'none';
    if (crop.risk !== 'none') $('#crop-warning-text').textContent = crop.message;

    const recsEl = $('#analysis-recs');
    recsEl.innerHTML = '';
    analysis.recommendedTemplates.slice(0, 3).forEach((tplId) => {
      const tpl = getTemplate(tplId);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `rec-chip${tpl.id === state.templateId ? ' active' : ''}`;
      chip.textContent = tpl.name;
      chip.addEventListener('click', () => applyTemplate(tpl.id, { preserveCurrentSlot: true }));
      recsEl.appendChild(chip);
    });
  }

  function renderTemplates() {
    const filtered = category === 'all' ? TEMPLATES : TEMPLATES.filter((t) => t.category === category);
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
        <span class="template-slots-badge">${tpl.isBoard ? '∞' : `${tpl.slots.length}×`}</span>
      `;
      btn.addEventListener('click', () => applyTemplate(tpl.id));
      els.templateList.appendChild(btn);
    });
  }

  function getSlotLabel(slotId) {
    const tpl = getTemplate(state.templateId);
    const obj = tpl.slots.find((s) => s.id === slotId);
    return obj ? obj.label : slotId;
  }

  function closeBlockPopover() {
    if (!popoverOpen && els.popover.hidden) return;
    popoverOpen = false;
    els.popover.hidden = true;
    scheduleRender();
  }

  function positionPopoverNear(clientX, clientY) {
    const vpRect = els.stageViewport.getBoundingClientRect();
    const popW = 248;
    const popH = Math.min(340, els.popover.offsetHeight || 290);
    let left = clientX - vpRect.left + 16;
    let top = clientY - vpRect.top - popH * 0.3;

    if (left + popW > vpRect.width - 12) {
      left = clientX - vpRect.left - popW - 16;
    }
    left = Math.max(12, Math.min(vpRect.width - popW - 12, left));
    top = Math.max(12, Math.min(vpRect.height - popH - 12, top));

    els.popover.style.left = `${Math.round(left)}px`;
    els.popover.style.top = `${Math.round(top)}px`;
  }

  function renderPopoverContents() {
    const tpl = getTemplate(state.templateId);
    const isBoard = Boolean(tpl.isBoard);
    const selEl = isBoard ? getSelectedElement() : null;

    if (isBoard && selEl) {
      els.popoverTitle.textContent = selEl.type === 'text' ? 'Text Block' : selEl.type === 'palette' ? 'Palette Bar' : (selEl.frame || 'Card');
      $('#popover-frame-section').hidden = selEl.type !== 'image';
      $('#popover-board-actions').hidden = false;
      $$('#popover-frame-switcher .seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.pframe === (selEl.frame || 'card'));
      });
    } else {
      els.popoverTitle.textContent = getSlotLabel(state.activeSlot);
      $('#popover-frame-section').hidden = !tpl.isMulti;
      $('#popover-board-actions').hidden = true;
      if (tpl.isMulti) {
        $$('#popover-frame-switcher .seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.pframe === (state.gridFrame || 'card'));
        });
      }
    }

    // Populate swap image thumbnails inside popover
    const activeAssetId = isBoard && selEl?.type === 'image' ? selEl.assetId : state.slots[state.activeSlot];
    els.popoverAssetGrid.innerHTML = '';
    const imgSection = els.popoverAssetGrid.parentElement;
    if (isBoard && selEl && selEl.type !== 'image') {
      imgSection.hidden = true;
    } else {
      imgSection.hidden = false;
      assets.forEach((asset) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `popover-thumb${asset.id === activeAssetId ? ' active' : ''}`;
        b.title = asset.name;
        const im = document.createElement('img');
        im.src = asset.src;
        im.alt = asset.name;
        b.appendChild(im);
        b.addEventListener('click', () => {
          if (isBoard && selEl && selEl.type === 'image') {
            selEl.assetId = asset.id;
            loadImage(asset.src).then(() => {
              refreshPaletteFromActiveSlot();
              renderAssets();
              renderPopoverContents();
              scheduleRender();
            });
          } else {
            assignAssetToSlot(asset.id, state.activeSlot);
            setTimeout(() => renderPopoverContents(), 30);
          }
        });
        els.popoverAssetGrid.appendChild(b);
      });
    }

    // Sync Fit & Zoom inside popover
    const media = isBoard && selEl
      ? { fit: selEl.fit || 'cover', zoom: 100 }
      : (state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA());
    $$('#popover-fit-switcher .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.pfit === media.fit);
    });
    const zoomRow = $('#popover-zoom-slider').parentElement;
    zoomRow.hidden = isBoard;
    $('#popover-zoom-slider').value = media.zoom;
    $('#popover-zoom-val').textContent = `${media.zoom}%`;
  }

  function openBlockPopover(clientX, clientY) {
    popoverOpen = true;
    renderPopoverContents();
    els.popover.hidden = false;
    positionPopoverNear(clientX, clientY);
    scheduleRender();
  }

  function renderSlots() {
    const tpl = getTemplate(state.templateId);
    const isBoard = Boolean(tpl.isBoard);
    els.boardToolbar.hidden = !isBoard;
    $('#element-group').hidden = !isBoard;
    $('#grid-group').hidden = !tpl.isMulti;
    if (tpl.isMulti) {
      $('#grid-count-hint').textContent = `${tpl.slots.length} Items`;
    }

    els.slotStrip.innerHTML = '';
    if (isBoard) {
      const selEl = getSelectedElement();
      const label = selEl
        ? (selEl.type === 'text' ? 'Text Block' : selEl.type === 'palette' ? 'Palette' : (selEl.frame || 'Card'))
        : 'None';
      els.slotStrip.innerHTML = `
        <span class="canvas-hint-text">
          <span>Click &amp; drag items · Double-click to edit</span>
          <span class="canvas-hint-badge"><span class="popover-dot"></span>${label}</span>
        </span>
      `;
      els.canvas.style.cursor = 'grab';
    } else {
      els.canvas.style.cursor = 'default';
      if (!tpl.slots.some((s) => s.id === state.activeSlot)) {
        state.activeSlot = tpl.slots[0].id;
      }
      const currentSlotObj = tpl.slots.find((s) => s.id === state.activeSlot) || tpl.slots[0];
      els.slotStrip.innerHTML = `
        <span class="canvas-hint-text">
          <span>Click any block on canvas to swap &amp; edit</span>
          <span class="canvas-hint-badge"><span class="popover-dot"></span>${currentSlotObj.label}</span>
        </span>
      `;
      $('#active-slot-label').textContent = currentSlotObj.label;
      $('#drop-slot-name').textContent = currentSlotObj.label;
    }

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
      if (f.id !== 'none') btn.style.background = `linear-gradient(135deg, ${f.edge}, ${f.body})`;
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
      if (bg.type === 'image') btn.style.backgroundImage = `url('${bg.thumb}')`;
      else if (bg.type === 'gradient') btn.style.background = `linear-gradient(135deg, ${bg.from}, ${bg.to})`;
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
      chip.title = `Use ${hex.toUpperCase()} as background`;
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

  function syncElementControls() {
    const el = getSelectedElement();
    if (!el) {
      $('#selected-el-label').textContent = 'None';
      return;
    }
    const isText = el.type === 'text';
    const isImg = el.type === 'image';
    $('#selected-el-label').textContent = isText ? 'Text' : el.type === 'palette' ? 'Palette' : (el.frame || 'Card');
    $('#el-frame-block').hidden = !isImg;
    $('#el-text-controls').hidden = !isText;

    if (isImg) {
      $$('#el-frame-switcher .seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.elframe === (el.frame || 'card'));
      });
    }
    if (isText) {
      $('#el-text-input').value = el.text || '';
      $('#el-text-color').value = el.color || '#181715';
      $('#el-font-size').value = el.fontSize || 42;
      $('#val-el-font-size').textContent = String(el.fontSize || 42);
      $$('#el-font-switcher .seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.elfont === (el.font || 'serif'));
      });
    }

    $('#el-rotation').value = el.rotation || 0;
    $('#val-el-rotation').textContent = `${el.rotation || 0}°`;
    $('#el-opacity').value = el.opacity ?? 100;
    $('#val-el-opacity').textContent = `${el.opacity ?? 100}%`;
    $('#el-radius').value = el.radius ?? 14;
    $('#val-el-radius').textContent = String(el.radius ?? 14);
    $('#el-border').value = el.borderWidth ?? 0;
    $('#val-el-border').textContent = String(el.borderWidth ?? 0);
  }

  function syncMediaControls() {
    const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
    state.slotMedia[state.activeSlot] = media;
    $$('#fit-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.fit === media.fit));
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

    $('#slider-grid-gap').value = state.gridGap ?? 22;
    $('#val-grid-gap').textContent = String(state.gridGap ?? 22);
    $('#slider-grid-pad').value = state.gridPadding ?? 8;
    $('#val-grid-pad').textContent = `${state.gridPadding ?? 8}%`;
    $('#slider-border-width').value = state.borderWidth ?? 0;
    $('#val-border-width').textContent = `${state.borderWidth ?? 0}px`;
    $('#toggle-grid-numbers').checked = Boolean(state.showGridNumbers);
    $$('#grid-frame-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.gframe === (state.gridFrame || 'card')));

    $('#custom-bg-color').value = state.customBgColor;
    $('#custom-bg-hex').textContent = state.customBgColor.toUpperCase();
    $('#custom-bg-color2').value = state.customBgColor2 || '#c8b8a6';
    $('#custom-bg-hex2').textContent = (state.customBgColor2 || '#C8B8A6').toUpperCase();
    $('#toggle-custom-gradient').checked = Boolean(state.customBgGradient);
    $('#custom-bg-color2-wrap').hidden = !state.customBgGradient;

    $$('#pattern-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.pattern === (state.bgPattern || 'none')));
    $$('#gobo-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.gobo === state.gobo));

    $('#toggle-caption').checked = state.showCaption;
    $('#caption-controls').classList.toggle('disabled', !state.showCaption);
    $('#caption-title').value = state.captionTitle;
    $('#caption-subtitle').value = state.captionSubtitle;
    $('#caption-year').value = state.captionYear;
    $('#toggle-palette-chips').checked = state.showPaletteChips;
    $$('#caption-style-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.capstyle === state.captionStyle));

    syncMediaControls();
    syncElementControls();
  }

  // ==========================================================================
  // State Mutations & Board Element Actions
  // ==========================================================================

  function applyTemplate(templateId, opts = {}) {
    popoverOpen = false;
    els.popover.hidden = true;
    hoveredSlot = null;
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
        if (!assets.some((a) => a.id === state.slots[slot.id])) state.slots[slot.id] = slot.defaultAsset;
      });
    } else {
      const userAssets = assets.filter((a) => !a.isSample);
      tpl.slots.forEach((slot, idx) => {
        state.slots[slot.id] = userAssets[idx] ? userAssets[idx].id : slot.defaultAsset;
      });
    }

    if (tpl.isBoard && (!state.elements || !state.elements.length)) {
      state.elements = defaultBoardElements();
      state.selectedElementId = state.elements[0].id;
    }

    if (!userCaptionEdited) {
      const heroAsset = getAssetById(state.slots.main);
      if (heroAsset?.suggestedTitle) state.captionTitle = heroAsset.suggestedTitle;
      if (heroAsset?.suggestedSubtitle) state.captionSubtitle = heroAsset.suggestedSubtitle;
    }

    const forceRatioTemplates = ['ig-story', 'banner-linkedin', 'banner-social', 'grid-4up'];
    if (tpl.defaultRatio && (opts.syncRatio || forceRatioTemplates.includes(tpl.id))) {
      state.ratio = tpl.defaultRatio;
      syncRatioUI();
    }

    fitCanvasFrame();
    renderPagesBar();
    renderTemplates();
    renderSlots();
    renderAssets();
    renderFinishes();
    renderBackdrops();
    syncInspectorControls();
    refreshPaletteFromActiveSlot();
    scheduleRender();
  }

  function addBoardElement(kind) {
    if (state.templateId !== 'free-board') return;
    if (!state.elements) state.elements = [];
    const offset = ((state.elements.length % 5) - 2) * 0.04;
    const id = `el-${Date.now()}`;
    const defaultAsset = assets[state.elements.length % assets.length]?.id || 'sample-poster';

    let newEl;
    if (kind === 'text') {
      newEl = {
        id,
        type: 'text',
        text: 'New Headline',
        font: 'serif',
        fontSize: 44,
        color: Palette.isLightColor(state.customBgColor || '#e9e3d8') ? '#181715' : '#f3f2ee',
        align: 'center',
        x: 0.5 + offset,
        y: 0.5 + offset,
        w: 0.42,
        h: 0.12,
        rotation: 0,
        opacity: 100,
      };
    } else if (kind === 'palette') {
      newEl = {
        id,
        type: 'palette',
        x: 0.5,
        y: 0.84,
        w: 0.44,
        h: 0.12,
        rotation: 0,
        radius: 12,
        shadow: 55,
        opacity: 100,
      };
    } else if (kind === 'phone') {
      newEl = {
        id,
        type: 'image',
        frame: 'phone',
        assetId: defaultAsset,
        x: 0.5 + offset,
        y: 0.5 + offset,
        w: 0.2,
        h: 0.62,
        rotation: 0,
        radius: 18,
        shadow: 85,
        opacity: 100,
        borderWidth: 0,
        fit: 'cover',
      };
    } else {
      newEl = {
        id,
        type: 'image',
        frame: kind,
        assetId: defaultAsset,
        x: 0.5 + offset,
        y: 0.5 + offset,
        w: kind === 'ig-post' ? 0.28 : 0.34,
        h: kind === 'ig-post' ? 0.48 : 0.42,
        rotation: 0,
        radius: 14,
        shadow: 75,
        opacity: 100,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.18)',
        fit: 'cover',
      };
    }

    state.elements.push(newEl);
    state.selectedElementId = newEl.id;
    renderSlots();
    renderAssets();
    syncElementControls();
    scheduleRender();
    showToast(`Added ${kind === 'text' ? 'Text' : kind === 'palette' ? 'Palette' : kind}`);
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
      if (analysis?.isCutoutLogo) state.slotMedia[slotId].fit = 'contain';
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

    ALL_SLOT_KEYS.forEach((s) => {
      if (state.slots[s] === assetId) state.slots[s] = assets[0]?.id || 'sample-web';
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
      if (state.templateId === 'free-board') {
        loaded.forEach((asset, idx) => {
          const offset = (idx % 4) * 0.04;
          state.elements.push({
            id: `el-${Date.now()}-${idx}`,
            type: 'image',
            frame: 'card',
            assetId: asset.id,
            x: 0.45 + offset,
            y: 0.45 + offset,
            w: 0.34,
            h: 0.4,
            rotation: 0,
            radius: 14,
            shadow: 76,
            opacity: 100,
            borderWidth: 0,
            fit: 'cover',
          });
          state.selectedElementId = state.elements[state.elements.length - 1].id;
        });
      } else {
        loaded.forEach((asset, idx) => {
          const slotId = idx === 0 && targetSlot ? targetSlot : (tpl.slots[idx]?.id || state.activeSlot);
          state.slots[slotId] = asset.id;
          const analysis = getAnalysisForAsset(asset);
          state.slotMedia[slotId] = { ...DEFAULT_SLOT_MEDIA(), fit: analysis?.recommendedFit || 'cover' };
        });
      }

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
      syncElementControls();
      scheduleRender();

      const pa = first ? getAnalysisForAsset(first) : null;
      showToast(pa ? `Detected ${pa.typeLabel} (${pa.width}×${pa.height})` : `Added ${loaded.length} design(s)`);
    });
  }

  function smartMatchActiveDesign() {
    const asset = getAssetById(state.slots[state.activeSlot] || state.slots.main);
    const analysis = getAnalysisForAsset(asset);
    if (!analysis) return;

    const bestTpl = analysis.recommendedTemplates[0] || 'macbook';
    applyTemplate(bestTpl, { preserveCurrentSlot: true, syncRatio: true });
    state.backdrop = analysis.idealBackdrop;
    state.slotMedia[state.activeSlot] = { ...DEFAULT_SLOT_MEDIA(), fit: analysis.recommendedFit || 'cover' };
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
    showToast('Styled using brand palette');
  }

  // ==========================================================================
  // Export Engine: PNG / JPG / WebP, Clipboard, Multi-Page PDF & Packs
  // ==========================================================================

  async function exportRender(format = 'png', scale = 2) {
    const off = document.createElement('canvas');
    Renderer.render(off, state, getResolvedImages(), { scale, isExport: true });

    const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : format;
    const quality = format === 'png' ? undefined : 0.94;
    const fname = `${sanitizeFilename(projectTitle)}-${state.templateId}-${state.ratio}-${scale}x.${ext}`;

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

  async function exportPagesToPDF(pageConfigs, filename) {
    showToast(`Generating ${pageConfigs.length}-page PDF…`, 4000);
    await new Promise((r) => setTimeout(r, 30));

    const rendered = pageConfigs.map((cfg) => {
      const pState = cfg.overrides || cfg;
      const off = document.createElement('canvas');
      const imgs = getResolvedImages(pState);
      if (cfg.slotOverrideImages) imgs.slots = cfg.slotOverrideImages;
      Renderer.render(off, { ...pState, showGuides: false }, imgs, { scale: 1.5, isExport: true });
      return { canvas: off };
    });

    const blob = PDF.createFromCanvases(rendered, 0.92);
    triggerDownload(blob, `${sanitizeFilename(filename)}.pdf`);
    showToast(`Exported ${pageConfigs.length}-page PDF`);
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
        triggerDownload(blob, `${sanitizeFilename(projectTitle)}.png`);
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
      { label: '02 · Responsive Suite', slug: 'responsive', overrides: { ...base, templateId: 'multi-device', finish: 'titanium', backdrop: 'stone', angle: 0, scale: 98, captionStyle: 'minimal' } },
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
      { label: '04 · 4-Up Posts Grid', slug: 'grid-4up', overrides: { ...base, templateId: 'grid-4up', finish: 'ivory', backdrop: 'alabaster', angle: 0, scale: 96, showGridNumbers: true, captionStyle: 'minimal' } },
    ];
  }

  function buildCampaignPack() {
    const activeAsset = getAssetById(state.slots[state.activeSlot] || state.slots.main);
    const userAssets = assets.filter((a) => !a.isSample);
    const heroId = userAssets.length > 0 ? activeAsset.id : null;
    const base = { ...state, showCaption: false, showGuides: false, angle: 0 };

    return [
      { label: 'IG Square · 1:1', slug: 'ig-square-1080x1080', overrides: { ...base, ratio: '1:1', templateId: 'ig-post', finish: 'ivory', backdrop: 'linen', scale: 95, slots: { ...state.slots, main: heroId || 'sample-poster' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'contain' : 'cover' } } } },
      { label: 'IG Portrait · 4:5', slug: 'ig-portrait-1080x1350', overrides: { ...base, ratio: '4:5', templateId: 'ig-post', finish: 'obsidian', backdrop: 'palette-gradient', scale: 96, slots: { ...state.slots, main: heroId || 'sample-poster' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'contain' : 'cover' } } } },
      { label: 'IG Story · 9:16', slug: 'ig-story-1080x1920', overrides: { ...base, ratio: '9:16', templateId: 'ig-story', finish: 'obsidian', backdrop: 'graphite', scale: 96, slots: { ...state.slots, main: heroId || 'sample-mobile' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'contain' : 'cover' } } } },
      { label: 'LinkedIn Banner', slug: 'linkedin-banner-1584x396', overrides: { ...base, ratio: 'linkedin', templateId: 'banner-social', finish: 'none', backdrop: 'slate-blue', scale: 112, slots: { ...state.slots, main: heroId || 'sample-web' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: 'cover' } } } },
      { label: 'A4 Flyer · Print', slug: 'a4-flyer-1240x1754', overrides: { ...base, ratio: 'a4', templateId: 'flyer-flatlay', finish: 'ivory', backdrop: 'plaster', angle: -3, scale: 95, slots: { ...state.slots, main: heroId || 'sample-poster' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'contain' : 'cover' } } } },
      { label: 'Business Card', slug: 'business-card-1050x600', overrides: { ...base, ratio: 'card', templateId: 'cards', finish: 'ivory', backdrop: 'plaster', angle: -4, scale: 96, slots: userAssets.length ? { ...state.slots, main: heroId, secondary: heroId } : { ...state.slots, main: 'sample-brand', secondary: 'sample-brand-back' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: 'cover' } } } },
    ];
  }

  function getActivePackSlides() {
    return packMode === 'campaign' ? buildCampaignPack() : buildPortfolioPack();
  }

  function renderPackPreviews() {
    const slides = getActivePackSlides();
    const imgs = getResolvedImages();
    els.packPreviewGrid.innerHTML = '';
    els.packPreviewGrid.classList.toggle('campaign-grid', packMode === 'campaign');

    slides.forEach((slide) => {
      const card = document.createElement('div');
      card.className = 'pack-slide-card';
      const wrap = document.createElement('div');
      wrap.className = 'pack-slide-canvas-wrap';

      const c = document.createElement('canvas');
      const r = RATIOS[slide.overrides.ratio] || RATIOS['16:9'];
      const thumbScale = Math.min(1, 440 / Math.max(r.width, r.height));
      const slideSlots = {};
      ALL_SLOT_KEYS.forEach((sid) => {
        const asset = getAssetById(slide.overrides.slots[sid]);
        slideSlots[sid] = asset ? imageCache.get(asset.src) || null : null;
      });

      Renderer.render(c, { ...slide.overrides, showGuides: false }, { ...imgs, slots: slideSlots }, {
        width: Math.round(r.width * thumbScale),
        height: Math.round(r.height * thumbScale),
        isExport: false,
        isDraft: true,
      });
      wrap.appendChild(c);
      card.appendChild(wrap);

      const label = document.createElement('div');
      label.className = 'pack-slide-label';
      label.innerHTML = `<span>${slide.label}</span><span class="mono-meta">${packMode === 'campaign' ? `${r.width}×${r.height}` : getTemplate(slide.overrides.templateId).name}</span>`;
      card.appendChild(label);
      els.packPreviewGrid.appendChild(card);
    });

    els.packStatus.textContent = packMode === 'campaign'
      ? '6 native-size assets (PNG or single PDF)'
      : `4 portfolio slides · ${RATIOS[state.ratio].width}×${RATIOS[state.ratio].height}`;
  }

  function openPackModal(mode = null) {
    if (mode) packMode = mode;
    $$('#pack-mode-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.pack === packMode));
    renderPackPreviews();
    els.packModal.hidden = false;
  }

  async function downloadPackPNGs() {
    const slides = getActivePackSlides();
    const imgs = getResolvedImages();
    const baseName = sanitizeFilename(projectTitle);

    for (let i = 0; i < slides.length; i++) {
      const s = slides[i];
      const off = document.createElement('canvas');
      const slideSlots = {};
      ALL_SLOT_KEYS.forEach((sid) => {
        const asset = getAssetById(s.overrides.slots[sid]);
        slideSlots[sid] = asset ? imageCache.get(asset.src) || null : null;
      });
      Renderer.render(off, s.overrides, { ...imgs, slots: slideSlots }, { scale: 1, isExport: true });
      await new Promise((resolve) => {
        off.toBlob((blob) => {
          if (blob) triggerDownload(blob, `${baseName}-${s.slug}.png`);
          setTimeout(resolve, 260);
        }, 'image/png');
      });
    }
    els.packModal.hidden = true;
    showToast(`Downloaded ${slides.length} PNG assets`);
  }

  async function downloadPackPDF() {
    const slides = getActivePackSlides().map((s) => {
      const slideSlots = {};
      ALL_SLOT_KEYS.forEach((sid) => {
        const asset = getAssetById(s.overrides.slots[sid]);
        slideSlots[sid] = asset ? imageCache.get(asset.src) || null : null;
      });
      return { overrides: s.overrides, slotOverrideImages: slideSlots };
    });
    await exportPagesToPDF(slides, `${projectTitle}-${packMode}`);
    els.packModal.hidden = true;
  }

  // ==========================================================================
  // Direct Canvas Drag & Resize (Free Collage Board)
  // ==========================================================================

  function getCanvasNormCoords(ev) {
    const rect = els.canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) / rect.width,
      y: (ev.clientY - rect.top) / rect.height,
      w: rect.width,
      h: rect.height,
    };
  }

  function bindBoardPointerEvents() {
    els.canvas.addEventListener('pointerdown', (e) => {
      const pos = getCanvasNormCoords(e);
      if (state.templateId !== 'free-board') return;
      const hit = Renderer.hitTestBoardElement(state, pos.x, pos.y, els.canvas.width, els.canvas.height);
      if (hit) {
        state.selectedElementId = hit.element.id;
        dragState = {
          id: hit.element.id,
          mode: hit.mode,
          startX: pos.x,
          startY: pos.y,
          origX: hit.element.x,
          origY: hit.element.y,
          origW: hit.element.w,
          origH: hit.element.h,
          moved: false,
        };
        els.canvas.setPointerCapture(e.pointerId);
        els.canvas.style.cursor = hit.mode === 'resize' ? 'nwse-resize' : 'grabbing';
        if (popoverOpen) closeBlockPopover();
        renderSlots();
        renderAssets();
        syncElementControls();
        scheduleRender(true);
      } else {
        state.selectedElementId = null;
        closeBlockPopover();
        renderSlots();
        syncElementControls();
        scheduleRender();
      }
    });

    els.canvas.addEventListener('pointermove', (e) => {
      const pos = getCanvasNormCoords(e);
      if (state.templateId === 'free-board') {
        els.hoverTip.hidden = true;
        if (!dragState) {
          const hover = Renderer.hitTestBoardElement(state, pos.x, pos.y, els.canvas.width, els.canvas.height);
          els.canvas.style.cursor = hover ? (hover.mode === 'resize' ? 'nwse-resize' : 'grab') : 'default';
          return;
        }
        const el = (state.elements || []).find((it) => it.id === dragState.id);
        if (!el) return;
        const dx = pos.x - dragState.startX;
        const dy = pos.y - dragState.startY;
        if (Math.abs(dx) + Math.abs(dy) > 0.008) dragState.moved = true;
        if (dragState.mode === 'move') {
          el.x = Math.max(0.05, Math.min(0.95, dragState.origX + dx));
          el.y = Math.max(0.05, Math.min(0.95, dragState.origY + dy));
        } else {
          const factor = Math.max(0.25, 1 + (dx + dy) * 1.45);
          el.w = Math.max(0.1, Math.min(0.9, dragState.origW * factor));
          el.h = Math.max(0.08, Math.min(0.9, dragState.origH * factor));
        }
        scheduleRender(true);
        return;
      }

      // Universal hover highlight & tooltip for all mockup & grid scenes
      const hit = Renderer.hitTestSlot(pos.x, pos.y, els.canvas.width, els.canvas.height);
      const nextSlot = hit ? hit.slotId : null;
      if (hit) {
        const vpRect = els.stageViewport.getBoundingClientRect();
        els.hoverTip.textContent = `Click to edit · ${getSlotLabel(hit.slotId)}`;
        els.hoverTip.style.left = `${Math.round(e.clientX - vpRect.left)}px`;
        els.hoverTip.style.top = `${Math.round(e.clientY - vpRect.top)}px`;
        els.hoverTip.hidden = popoverOpen;
        els.canvas.style.cursor = 'pointer';
      } else {
        els.hoverTip.hidden = true;
        els.canvas.style.cursor = 'default';
      }
      if (nextSlot !== hoveredSlot) {
        hoveredSlot = nextSlot;
        scheduleRender();
      }
    });

    els.canvas.addEventListener('pointerleave', () => {
      els.hoverTip.hidden = true;
      if (hoveredSlot !== null) {
        hoveredSlot = null;
        scheduleRender();
      }
    });

    els.canvas.addEventListener('click', (e) => {
      if (state.templateId === 'free-board') return;
      const pos = getCanvasNormCoords(e);
      const hit = Renderer.hitTestSlot(pos.x, pos.y, els.canvas.width, els.canvas.height);
      if (hit) {
        state.activeSlot = hit.slotId;
        els.hoverTip.hidden = true;
        syncMediaControls();
        renderSlots();
        renderAssets();
        refreshPaletteFromActiveSlot();
        openBlockPopover(e.clientX, e.clientY);
      } else {
        closeBlockPopover();
      }
    });

    const endDrag = (e) => {
      if (!dragState) return;
      const wasClick = !dragState.moved;
      dragState = null;
      els.canvas.style.cursor = 'grab';
      scheduleRender(false);
      if (wasClick && e?.clientX) {
        openBlockPopover(e.clientX, e.clientY);
      }
    };
    els.canvas.addEventListener('pointerup', endDrag);
    els.canvas.addEventListener('pointercancel', endDrag);

    // Popover controls
    $('#popover-close-btn').addEventListener('click', closeBlockPopover);
    $('#popover-upload-btn').addEventListener('click', () => {
      const selEl = getSelectedElement();
      uploadTargetSlot = state.templateId === 'free-board' && selEl ? null : state.activeSlot;
      $('#file-input').click();
    });
    $$('#popover-fit-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const selEl = getSelectedElement();
        if (state.templateId === 'free-board' && selEl) {
          selEl.fit = btn.dataset.pfit;
        } else {
          const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
          media.fit = btn.dataset.pfit;
          state.slotMedia[state.activeSlot] = media;
          syncMediaControls();
          renderAnalysisCard();
        }
        renderPopoverContents();
        scheduleRender();
      });
    });
    $('#popover-zoom-slider').addEventListener('input', (e) => {
      const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
      media.zoom = Number(e.target.value);
      state.slotMedia[state.activeSlot] = media;
      $('#popover-zoom-val').textContent = `${media.zoom}%`;
      syncMediaControls();
      scheduleRender(true);
    });
    $('#popover-reset-btn').addEventListener('click', () => {
      const selEl = getSelectedElement();
      if (state.templateId === 'free-board' && selEl) {
        selEl.fit = 'cover';
      } else {
        state.slotMedia[state.activeSlot] = DEFAULT_SLOT_MEDIA();
        syncMediaControls();
        renderAnalysisCard();
      }
      renderPopoverContents();
      scheduleRender();
    });
    $$('#popover-frame-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const selEl = getSelectedElement();
        if (state.templateId === 'free-board' && selEl && selEl.type === 'image') {
          selEl.frame = btn.dataset.pframe;
          syncElementControls();
        } else {
          state.gridFrame = btn.dataset.pframe;
          $$('#grid-frame-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.gframe === state.gridFrame));
        }
        renderPopoverContents();
        renderSlots();
        scheduleRender();
      });
    });
    $('#popover-back-btn').addEventListener('click', () => $('#el-back-btn').click());
    $('#popover-front-btn').addEventListener('click', () => $('#el-front-btn').click());
    $('#popover-dup-btn').addEventListener('click', () => { $('#el-dup-btn').click(); renderPopoverContents(); });
    $('#popover-del-btn').addEventListener('click', () => { $('#el-del-btn').click(); closeBlockPopover(); });
  }

  // ==========================================================================
  // Event Binding
  // ==========================================================================

  function bindEvents() {
    window.addEventListener('resize', () => {
      fitCanvasFrame();
      scheduleRender();
    });

    $('#project-title-input').addEventListener('input', (e) => { projectTitle = e.target.value; });

    $('#theme-toggle-btn').addEventListener('click', () => {
      appTheme = appTheme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', appTheme);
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
      state.bgPattern = 'none';
      state.showGuides = false;
      state.borderWidth = 0;
      state.slotMedia[state.activeSlot] = DEFAULT_SLOT_MEDIA();
      syncInspectorControls();
      renderAnalysisCard();
      scheduleRender();
      showToast('Page reset to defaults');
    });

    // Pages actions
    $('#add-page-btn').addEventListener('click', addPage);
    $('#dup-page-btn').addEventListener('click', duplicatePage);
    $('#del-page-btn').addEventListener('click', deletePage);

    // Free Board add buttons
    $$('#board-toolbar .add-chip').forEach((btn) => {
      btn.addEventListener('click', () => addBoardElement(btn.dataset.add));
    });

    // Selected Board Element controls
    $$('#el-frame-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = getSelectedElement();
        if (!el || el.type !== 'image') return;
        el.frame = btn.dataset.elframe;
        syncElementControls();
        renderSlots();
        scheduleRender();
      });
    });

    $('#el-text-input').addEventListener('input', (e) => {
      const el = getSelectedElement();
      if (!el || el.type !== 'text') return;
      el.text = e.target.value;
      scheduleRender(true);
    });
    $('#el-text-color').addEventListener('input', (e) => {
      const el = getSelectedElement();
      if (!el || el.type !== 'text') return;
      el.color = e.target.value;
      scheduleRender(true);
    });
    $$('#el-font-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = getSelectedElement();
        if (!el || el.type !== 'text') return;
        el.font = btn.dataset.elfont;
        syncElementControls();
        scheduleRender();
      });
    });

    const bindElRange = (id, key, valId, fmt) => {
      $(id).addEventListener('input', (e) => {
        const el = getSelectedElement();
        if (!el) return;
        el[key] = Number(e.target.value);
        $(valId).textContent = fmt(el[key]);
        scheduleRender(true);
      });
    };
    bindElRange('#el-font-size', 'fontSize', '#val-el-font-size', (v) => String(v));
    bindElRange('#el-rotation', 'rotation', '#val-el-rotation', (v) => `${v}°`);
    bindElRange('#el-opacity', 'opacity', '#val-el-opacity', (v) => `${v}%`);
    bindElRange('#el-radius', 'radius', '#val-el-radius', (v) => String(v));
    bindElRange('#el-border', 'borderWidth', '#val-el-border', (v) => String(v));

    $('#el-back-btn').addEventListener('click', () => {
      const idx = (state.elements || []).findIndex((e) => e.id === state.selectedElementId);
      if (idx > 0) {
        const [item] = state.elements.splice(idx, 1);
        state.elements.splice(idx - 1, 0, item);
        renderSlots();
        scheduleRender();
      }
    });
    $('#el-front-btn').addEventListener('click', () => {
      const idx = (state.elements || []).findIndex((e) => e.id === state.selectedElementId);
      if (idx >= 0 && idx < state.elements.length - 1) {
        const [item] = state.elements.splice(idx, 1);
        state.elements.splice(idx + 1, 0, item);
        renderSlots();
        scheduleRender();
      }
    });
    $('#el-dup-btn').addEventListener('click', () => {
      const el = getSelectedElement();
      if (!el) return;
      const copy = { ...JSON.parse(JSON.stringify(el)), id: `el-${Date.now()}`, x: Math.min(0.9, el.x + 0.04), y: Math.min(0.9, el.y + 0.04) };
      state.elements.push(copy);
      state.selectedElementId = copy.id;
      renderSlots();
      syncElementControls();
      scheduleRender();
    });
    $('#el-del-btn').addEventListener('click', () => {
      const idx = (state.elements || []).findIndex((e) => e.id === state.selectedElementId);
      if (idx === -1) return;
      state.elements.splice(idx, 1);
      state.selectedElementId = state.elements[state.elements.length - 1]?.id || null;
      renderSlots();
      syncElementControls();
      scheduleRender();
    });

    // Multi-Grid controls
    $$('#grid-frame-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gridFrame = btn.dataset.gframe;
        $$('#grid-frame-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });
    $('#toggle-grid-numbers').addEventListener('change', (e) => {
      state.showGridNumbers = e.target.checked;
      scheduleRender();
    });

    // Core & Extra ratios
    $$('#ratio-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ratio = btn.dataset.ratio;
        syncRatioUI();
        fitCanvasFrame();
        renderPagesBar();
        scheduleRender();
      });
    });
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
        syncRatioUI();
        fitCanvasFrame();
        renderPagesBar();
        scheduleRender();
        showToast(`Canvas set to ${RATIOS[state.ratio].label}`);
      });
    });

    // Category tabs
    $$('#category-tabs .filter-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        category = tab.dataset.cat;
        $$('#category-tabs .filter-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        renderTemplates();
      });
    });

    // Uploads
    const fileInput = $('#file-input');
    const dropzone = $('#dropzone');
    $('#upload-trigger-btn').addEventListener('click', () => fileInput.click());
    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => {
      handleUploadedFiles(e.target.files, uploadTargetSlot);
      uploadTargetSlot = null;
      fileInput.value = '';
    });
    ['dragenter', 'dragover'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.add('drag-over'); }));
    ['dragleave', 'drop'].forEach((ev) => dropzone.addEventListener(ev, (e) => { e.preventDefault(); dropzone.classList.remove('drag-over'); }));
    dropzone.addEventListener('drop', (e) => handleUploadedFiles(e.dataTransfer.files));

    // Stage direct drop
    const stage = $('#stage');
    let dragCounter = 0;
    stage.addEventListener('dragenter', (e) => { e.preventDefault(); dragCounter++; els.stageDropOverlay.hidden = false; });
    stage.addEventListener('dragover', (e) => e.preventDefault());
    stage.addEventListener('dragleave', () => { dragCounter = Math.max(0, dragCounter - 1); if (dragCounter === 0) els.stageDropOverlay.hidden = true; });
    stage.addEventListener('drop', (e) => { e.preventDefault(); dragCounter = 0; els.stageDropOverlay.hidden = true; handleUploadedFiles(e.dataTransfer.files, state.activeSlot); });

    // Analyzer & Smart Match
    $('#crop-fix-btn').addEventListener('click', () => {
      state.slotMedia[state.activeSlot] = { ...(state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA()), fit: 'contain' };
      syncMediaControls();
      renderAnalysisCard();
      scheduleRender();
      showToast('Switched to Fit');
    });
    $('#smart-match-btn').addEventListener('click', smartMatchActiveDesign);
    $('#auto-brand-btn').addEventListener('click', autoStyleFromBrand);

    // Generic range sliders
    const bindRange = (id, key, valId, fmt) => {
      $(id).addEventListener('input', (e) => {
        state[key] = Number(e.target.value);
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
    bindRange('#slider-grid-gap', 'gridGap', '#val-grid-gap', (v) => String(v));
    bindRange('#slider-grid-pad', 'gridPadding', '#val-grid-pad', (v) => `${v}%`);
    bindRange('#slider-border-width', 'borderWidth', '#val-border-width', (v) => `${v}px`);

    $('#browser-url-input').addEventListener('input', (e) => { state.browserUrl = e.target.value; scheduleRender(true); });
    $('#toggle-guides').addEventListener('change', (e) => { state.showGuides = e.target.checked; scheduleRender(); });

    // Media fit/zoom/pan
    $$('#fit-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.slotMedia[state.activeSlot] = { ...(state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA()), fit: btn.dataset.fit };
        $$('#fit-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderAnalysisCard();
        scheduleRender();
      });
    });
    const bindMediaRange = (id, key, valId, fmt) => {
      $(id).addEventListener('input', (e) => {
        const media = state.slotMedia[state.activeSlot] || DEFAULT_SLOT_MEDIA();
        media[key] = Number(e.target.value);
        state.slotMedia[state.activeSlot] = media;
        $(valId).textContent = fmt(media[key]);
        scheduleRender(true);
      });
    };
    bindMediaRange('#slider-media-zoom', 'zoom', '#val-media-zoom', (v) => `${v}%`);
    bindMediaRange('#slider-pan-x', 'panX', '#val-pan-x', (v) => String(v));
    bindMediaRange('#slider-pan-y', 'panY', '#val-pan-y', (v) => String(v));

    // Backdrop custom colors + 2-color gradient + pattern + gobo
    $('#custom-bg-color').addEventListener('input', (e) => {
      const prev = state.backdrop;
      state.customBgColor = e.target.value;
      state.backdrop = 'custom-color';
      $('#custom-bg-hex').textContent = e.target.value.toUpperCase();
      if (prev !== 'custom-color') renderBackdrops();
      scheduleRender(true);
    });
    $('#custom-bg-color2').addEventListener('input', (e) => {
      state.customBgColor2 = e.target.value;
      state.backdrop = 'custom-color';
      $('#custom-bg-hex2').textContent = e.target.value.toUpperCase();
      scheduleRender(true);
    });
    $('#toggle-custom-gradient').addEventListener('change', (e) => {
      state.customBgGradient = e.target.checked;
      state.backdrop = 'custom-color';
      $('#custom-bg-color2-wrap').hidden = !state.customBgGradient;
      renderBackdrops();
      scheduleRender();
    });
    $('#use-palette-bg-btn').addEventListener('click', () => {
      state.backdrop = 'palette-gradient';
      renderBackdrops();
      scheduleRender();
      showToast('Applied brand gradient');
    });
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
        showToast('Custom photo backdrop applied');
      };
      reader.readAsDataURL(file);
      bgFileInput.value = '';
    });
    $$('#pattern-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.bgPattern = btn.dataset.pattern;
        $$('#pattern-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });
    $$('#gobo-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gobo = btn.dataset.gobo;
        $$('#gobo-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });

    // Caption controls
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
    $('#caption-title').addEventListener('input', (e) => { userCaptionEdited = true; state.captionTitle = e.target.value; scheduleRender(true); });
    $('#caption-subtitle').addEventListener('input', (e) => { userCaptionEdited = true; state.captionSubtitle = e.target.value; scheduleRender(true); });
    $('#caption-year').addEventListener('input', (e) => { state.captionYear = e.target.value; scheduleRender(true); });

    // Exports & PDF
    $('#copy-btn').addEventListener('click', copyToClipboard);
    $('#export-btn').addEventListener('click', () => exportRender('png', 2));
    $('#export-pdf-btn').addEventListener('click', () => exportPagesToPDF(pages, projectTitle));
    $('#menu-export-pdf').addEventListener('click', () => {
      els.exportMenu.hidden = true;
      exportPagesToPDF(pages, projectTitle);
    });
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
        packMode = btn.dataset.pack;
        $$('#pack-mode-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderPackPreviews();
      });
    });
    const closePack = () => { els.packModal.hidden = true; };
    $('#pack-close-btn').addEventListener('click', closePack);
    $('#pack-cancel-btn').addEventListener('click', closePack);
    $('#pack-download-btn').addEventListener('click', downloadPackPNGs);
    $('#pack-pdf-btn').addEventListener('click', downloadPackPDF);
    els.packModal.addEventListener('click', (e) => { if (e.target === els.packModal) closePack(); });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        els.exportMenu.hidden = true;
        els.moreRatioMenu.hidden = true;
        els.packModal.hidden = true;
        closeBlockPopover();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        exportRender('png', 2);
      }
    });

    bindBoardPointerEvents();
  }

  // ==========================================================================
  // Init
  // ==========================================================================

  async function init() {
    renderStylePresets();
    renderPagesBar();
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
