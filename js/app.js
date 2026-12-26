/* ============================================================================
   STAGE — Studio Controller v4
   Canva-Style Stacked Pages · Undo/Redo · Auto-Save · Ratio Lock · Full Editor
   ============================================================================ */

(() => {
  const { RATIOS, FINISHES, BACKDROPS, LIST: TEMPLATES, STYLE_PRESETS, getById: getTemplate } = window.StageTemplates;
  const Palette = window.StagePalette;
  const Analyzer = window.StageAnalyzer;
  const PDF = window.StagePDF;
  const Renderer = window.StageRenderer;

  const AUTOSAVE_KEY = 'stage_studio_autosave_v1';
  const MAX_HISTORY = 35;
  const ALL_SLOT_KEYS = ['main', 'secondary', 'tertiary', 'quaternary', 'slot5', 'slot6'];

  const DEFAULT_SLOT_MEDIA = () => ({
    fit: 'cover',
    zoom: 100,
    panX: 0,
    panY: 0,
    rotate: 0,
    flipH: false,
    flipV: false,
    brightness: 100,
    contrast: 100,
    saturation: 100,
    blur: 0,
  });

  function getRatioSpec(pageState) {
    if (pageState.ratio === 'custom' && pageState.customWidth && pageState.customHeight) {
      return {
        width: Math.max(200, Math.min(4096, Math.round(Number(pageState.customWidth)))),
        height: Math.max(200, Math.min(4096, Math.round(Number(pageState.customHeight)))),
        label: `Custom (${pageState.customWidth}×${pageState.customHeight})`,
      };
    }
    return RATIOS[pageState.ratio] || RATIOS['16:9'];
  }

  function defaultBoardElements() {
    return [
      { id: 'el-1', type: 'image', frame: 'card', assetId: 'sample-web', x: 0.36, y: 0.52, w: 0.52, h: 0.5, rotation: -2, radius: 14, shadow: 76, opacity: 100, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', fit: 'cover' },
      { id: 'el-2', type: 'image', frame: 'phone', assetId: 'sample-mobile', x: 0.74, y: 0.54, w: 0.2, h: 0.62, rotation: 4, radius: 18, shadow: 90, opacity: 100, borderWidth: 0, fit: 'cover' },
      { id: 'el-3', type: 'text', text: 'Showcase Title', font: 'serif', fontSize: 44, color: '#181715', align: 'left', x: 0.26, y: 0.14, w: 0.38, h: 0.12, rotation: 0, opacity: 100 },
    ];
  }

  function createPageSnapshot(overrides = {}) {
    const slotMedia = {};
    ALL_SLOT_KEYS.forEach((k) => {
      slotMedia[k] = { ...DEFAULT_SLOT_MEDIA(), ...(overrides.slotMedia?.[k] || {}) };
    });
    return {
      id: overrides.id || `page-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      name: overrides.name || 'Page 1',
      ratio: overrides.ratio || '16:9',
      customWidth: overrides.customWidth || 1600,
      customHeight: overrides.customHeight || 1200,
      templateId: overrides.templateId || 'macbook',
      activeSlot: overrides.activeSlot || 'main',
      deviceStyle: overrides.deviceStyle || (overrides.templateId === 'ig-post' ? 'card' : 'phone'),
      finish: overrides.finish || 'obsidian',
      backdrop: overrides.backdrop || 'plaster',
      customBgColor: overrides.customBgColor || '#e9e3d8',
      customBgColor2: overrides.customBgColor2 || '#c8b8a6',
      customBgGradient: Boolean(overrides.customBgGradient),
      gradientType: overrides.gradientType || 'linear',
      gradientAngle: overrides.gradientAngle ?? 135,
      bgPattern: overrides.bgPattern || 'none',
      browserUrl: overrides.browserUrl || 'atelierkova.studio',
      scale: overrides.scale ?? 100,
      angle: overrides.angle ?? 0,
      shadow: overrides.shadow ?? 68,
      shadowStyle: overrides.shadowStyle || 'ambient',
      shadowColor: overrides.shadowColor || '#0a0908',
      radius: overrides.radius ?? 16,
      gobo: overrides.gobo || 'none',
      grain: overrides.grain ?? 12,
      vignette: overrides.vignette ?? 18,
      showGuides: Boolean(overrides.showGuides),
      gridFrame: overrides.gridFrame || 'card',
      gridGap: overrides.gridGap ?? 22,
      gridPadding: overrides.gridPadding ?? 8,
      borderWidth: overrides.borderWidth ?? 0,
      borderColor: overrides.borderColor || '#ffffff',
      showGridNumbers: Boolean(overrides.showGridNumbers),
      slotFrames: overrides.slotFrames ? { ...overrides.slotFrames } : {},
      slotMeta: overrides.slotMeta ? JSON.parse(JSON.stringify(overrides.slotMeta)) : {},
      showCaption: Boolean(overrides.showCaption),
      captionStyle: overrides.captionStyle || 'editorial',
      captionPos: overrides.captionPos || 'bottom',
      captionFont: overrides.captionFont || 'serif',
      captionColor: overrides.captionColor || '',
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
      slotMedia,
      elements: overrides.elements ? JSON.parse(JSON.stringify(overrides.elements)) : defaultBoardElements(),
      selectedElementId: overrides.selectedElementId || 'el-1',
    };
  }

  // Global App State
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

  // Per-page DOM map for Canva-style stacked pages
  const pageNodes = new Map(); // page.id -> { card, canvas, frame, headerTitle, headerDim, upBtn, downBtn, delBtn, dropOverlay, dropSlotName }

  // Rendering & interaction state
  const rafByPage = new Map();
  const pendingDraftByPage = new Map();
  const settleTimerByPage = new Map();
  let toastTimer = null;
  let dragState = null;
  let hoveredState = null; // { pageIndex, slotId }
  let popoverOpen = false;
  let popoverAnchor = null; // { pageIndex, clientX, clientY }
  let uploadTargetSlot = null;

  // Undo / Redo + Auto-Save
  let undoStack = [];
  let redoStack = [];
  let historyTimer = null;
  let autosaveTimer = null;
  let isRestoringHistory = false;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const els = {
    pagesStack: $('#pages-stack'),
    stageViewport: $('#stage-viewport'),
    hoverTip: $('#block-hover-tip'),
    popover: $('#block-popover'),
    popoverTitle: $('#popover-slot-title'),
    popoverAssetGrid: $('#popover-asset-grid'),
    boardToolbar: $('#board-toolbar'),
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
    undoBtn: $('#undo-btn'),
    redoBtn: $('#redo-btn'),
    autosaveHint: $('#autosave-hint'),
  };

  // ==========================================================================
  // Undo / Redo & Auto-Save
  // ==========================================================================

  function captureSnapshot() {
    return JSON.stringify({
      pages,
      activePageIndex,
      projectTitle,
    });
  }

  function syncUndoRedoButtons() {
    els.undoBtn.disabled = undoStack.length <= 1;
    els.redoBtn.disabled = redoStack.length === 0;
  }

  function pushHistory(immediate = false) {
    if (isRestoringHistory) return;
    const commit = () => {
      const snap = captureSnapshot();
      if (undoStack[undoStack.length - 1] !== snap) {
        undoStack.push(snap);
        if (undoStack.length > MAX_HISTORY) undoStack.shift();
        redoStack = [];
        syncUndoRedoButtons();
      }
      scheduleAutosave();
    };
    if (immediate) {
      clearTimeout(historyTimer);
      commit();
    } else {
      clearTimeout(historyTimer);
      historyTimer = setTimeout(commit, 280);
    }
  }

  function restoreFromSnapshot(raw) {
    if (!raw) return;
    isRestoringHistory = true;
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.pages) || !parsed.pages.length) return;
      pages = parsed.pages.map((p) => createPageSnapshot(p));
      activePageIndex = Math.max(0, Math.min(pages.length - 1, parsed.activePageIndex || 0));
      state = pages[activePageIndex];
      if (parsed.projectTitle) {
        projectTitle = parsed.projectTitle;
        $('#project-title-input').value = projectTitle;
      }
      closeBlockPopover(true);
      rebuildPagesDOM();
      syncAllUI();
      renderAllPages(false);
      syncUndoRedoButtons();
      scheduleAutosave();
    } finally {
      isRestoringHistory = false;
    }
  }

  function undo() {
    if (undoStack.length <= 1) return;
    const current = undoStack.pop();
    redoStack.push(current);
    restoreFromSnapshot(undoStack[undoStack.length - 1]);
    showToast('Undid last change');
  }

  function redo() {
    if (!redoStack.length) return;
    const next = redoStack.pop();
    undoStack.push(next);
    restoreFromSnapshot(next);
    showToast('Redid change');
  }

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(() => {
      try {
        const lightAssets = assets.filter((a) => !a.isSample && (a.src || '').length < 350000).slice(0, 6);
        const payload = JSON.stringify({
          v: 4,
          projectTitle,
          appTheme,
          activePageIndex,
          pages,
          userAssets: lightAssets,
        });
        localStorage.setItem(AUTOSAVE_KEY, payload);
        if (els.autosaveHint) els.autosaveHint.textContent = 'Saved';
      } catch {
        if (els.autosaveHint) els.autosaveHint.textContent = 'Memory full';
      }
    }, 550);
  }

  function tryLoadAutosave() {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (!data?.pages?.length) return false;
      if (Array.isArray(data.userAssets)) {
        data.userAssets.forEach((a) => {
          if (a?.id && a?.src && !assets.some((ex) => ex.id === a.id)) assets.unshift(a);
        });
      }
      pages = data.pages.map((p) => createPageSnapshot(p));
      activePageIndex = Math.max(0, Math.min(pages.length - 1, data.activePageIndex || 0));
      state = pages[activePageIndex];
      if (data.projectTitle) {
        projectTitle = data.projectTitle;
        $('#project-title-input').value = projectTitle;
      }
      if (data.appTheme === 'light' || data.appTheme === 'dark') {
        appTheme = data.appTheme;
        document.documentElement.setAttribute('data-theme', appTheme);
      }
      return true;
    } catch {
      return false;
    }
  }

  function saveProjectFile() {
    const payload = {
      app: 'STAGE',
      version: 4,
      exportedAt: new Date().toISOString(),
      projectTitle,
      appTheme,
      activePageIndex,
      pages,
      userAssets: assets.filter((a) => !a.isSample),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${sanitizeFilename(projectTitle)}.stage.json`);
    showToast('Saved .stage.json project');
  }

  function loadProjectFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(String(ev.target.result));
        if (!Array.isArray(data.pages) || !data.pages.length) {
          showToast('Invalid project file');
          return;
        }
        if (Array.isArray(data.userAssets)) {
          const loads = [];
          data.userAssets.forEach((a) => {
            if (a?.id && a?.src && !assets.some((ex) => ex.id === a.id)) {
              assets.unshift(a);
              loads.push(loadImage(a.src));
            }
          });
          await Promise.all(loads);
        }
        pages = data.pages.map((p) => createPageSnapshot(p));
        activePageIndex = Math.max(0, Math.min(pages.length - 1, data.activePageIndex || 0));
        state = pages[activePageIndex];
        if (data.projectTitle) {
          projectTitle = data.projectTitle;
          $('#project-title-input').value = projectTitle;
        }
        if (data.appTheme) {
          appTheme = data.appTheme;
          document.documentElement.setAttribute('data-theme', appTheme);
        }
        rebuildPagesDOM();
        syncAllUI();
        renderAllPages(false);
        pushHistory(true);
        showToast(`Opened ${pages.length}-page project`);
      } catch {
        showToast('Could not read project file');
      }
    };
    reader.readAsText(file);
  }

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

  function isIGSceneOrCell(pState = state, slotId = pState.activeSlot) {
    if (['ig-post', 'ig-story', 'ig-carousel'].includes(pState.templateId)) return true;
    const tpl = getTemplate(pState.templateId);
    if (tpl.isMulti) {
      const cellFrame = pState.slotFrames?.[slotId] || pState.gridFrame || 'card';
      return cellFrame === 'ig-post';
    }
    return false;
  }

  function supportsDeviceStyle(pState = state) {
    if (['ig-story', 'ig-post', 'iphone', 'dual-phone'].includes(pState.templateId)) return true;
    const tpl = getTemplate(pState.templateId);
    if (tpl.isMulti) {
      if (pState.gridFrame === 'phone') return true;
      return Object.values(pState.slotFrames || {}).includes('phone');
    }
    return false;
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

  function showToast(msg, duration = 2200) {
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

  function getSlotLabel(slotId, pState = state) {
    const tpl = getTemplate(pState.templateId);
    const obj = tpl.slots.find((s) => s.id === slotId);
    return obj ? obj.label : slotId;
  }

  // ==========================================================================
  // Canva-Style Vertical Stacked Pages DOM & Sizing
  // ==========================================================================

  function computeDisplaySize(pageState) {
    const ratio = getRatioSpec(pageState);
    const rect = els.stageViewport.getBoundingClientRect();
    const maxW = Math.max(240, Math.min(840, (rect.width || 760) - 72));
    const maxH = Math.max(220, Math.min(540, (rect.height || 620) - 108));
    const aspect = ratio.width / ratio.height;

    let displayW = maxW;
    let displayH = displayW / aspect;
    if (displayH > maxH) {
      displayH = maxH;
      displayW = displayH * aspect;
    }
    return { w: Math.floor(displayW), h: Math.floor(displayH), ratio };
  }

  function getPreviewScaleForPage(pageState, dispW, dispH, isDraft) {
    const r = getRatioSpec(pageState);
    const maxDim = Math.max(r.width, r.height);
    const dispMax = Math.max(dispW, dispH);
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const targetMax = isDraft
      ? Math.min(780, Math.max(580, Math.round(dispMax)))
      : Math.min(1120, Math.max(780, Math.round(dispMax * dpr)));
    return Math.min(1, targetMax / maxDim);
  }

  function updatePageCardChrome(idx) {
    const p = pages[idx];
    if (!p) return;
    const node = pageNodes.get(p.id);
    if (!node) return;
    const tpl = getTemplate(p.templateId);
    const { w, h, ratio } = computeDisplaySize(p);
    node.card.classList.toggle('active', idx === activePageIndex);
    node.frame.style.width = `${w}px`;
    node.frame.style.height = `${h}px`;
    node.headerTitle.textContent = `Page ${idx + 1} · ${tpl.name}`;
    node.headerDim.textContent = `${ratio.width} × ${ratio.height}`;
    node.upBtn.disabled = idx === 0;
    node.downBtn.disabled = idx === pages.length - 1;
    node.delBtn.disabled = pages.length <= 1;
    node.canvas.style.cursor = p.templateId === 'free-board' ? 'grab' : 'default';
  }

  function updateAllPageChrome() {
    pages.forEach((_, idx) => updatePageCardChrome(idx));
    $('#page-count-badge').textContent = `Page ${activePageIndex + 1} / ${pages.length}`;
    $('#export-pdf-label').textContent = pages.length > 1 ? `PDF (${pages.length})` : 'PDF';
  }

  function renderPageAtIndex(idx, isDraft = false) {
    const p = pages[idx];
    if (!p) return;
    const node = pageNodes.get(p.id);
    if (!node) return;
    const { w, h } = computeDisplaySize(p);
    const isActive = idx === activePageIndex;
    const hov = hoveredState && hoveredState.pageIndex === idx ? hoveredState.slotId : null;
    const sel = popoverOpen && isActive ? p.activeSlot : null;

    Renderer.render(node.canvas, p, getResolvedImages(p), {
      scale: getPreviewScaleForPage(p, w, h, isDraft),
      isExport: false,
      isDraft,
      recordHits: true,
      hoveredSlot: hov,
      selectedSlot: sel,
    });
  }

  function scheduleRenderPage(idx, isDraft = false) {
    const p = pages[idx];
    if (!p) return;
    const pid = p.id;
    if (isDraft) {
      pendingDraftByPage.set(pid, true);
      clearTimeout(settleTimerByPage.get(pid));
      settleTimerByPage.set(pid, setTimeout(() => {
        pendingDraftByPage.set(pid, false);
        scheduleRenderPage(idx, false);
      }, 140));
    }
    if (rafByPage.get(pid)) return;
    rafByPage.set(pid, requestAnimationFrame(() => {
      rafByPage.delete(pid);
      const draft = Boolean(pendingDraftByPage.get(pid));
      pendingDraftByPage.set(pid, false);
      const currentIdx = pages.findIndex((pg) => pg.id === pid);
      if (currentIdx !== -1) renderPageAtIndex(currentIdx, draft);
    }));
  }

  function scheduleRender(isDraft = false) {
    scheduleRenderPage(activePageIndex, isDraft);
    updatePageCardChrome(activePageIndex);
    pushHistory(false);
  }

  function renderAllPages(isDraft = false) {
    updateAllPageChrome();
    pages.forEach((_, idx) => renderPageAtIndex(idx, isDraft));
  }

  function createPageNode(page, idx) {
    const card = document.createElement('article');
    card.className = 'page-card';
    card.dataset.pageId = page.id;

    const header = document.createElement('div');
    header.className = 'page-header';

    const left = document.createElement('div');
    left.className = 'page-header-left';
    const dot = document.createElement('span');
    dot.className = 'page-active-dot';
    const titleWrap = document.createElement('span');
    titleWrap.className = 'page-title-badge';
    const titleText = document.createElement('span');
    titleWrap.appendChild(dot);
    titleWrap.appendChild(titleText);
    const dimPill = document.createElement('span');
    dimPill.className = 'page-dim-pill';
    left.appendChild(titleWrap);
    left.appendChild(dimPill);
    left.addEventListener('click', () => {
      const i = pages.findIndex((pg) => pg.id === page.id);
      if (i !== -1 && i !== activePageIndex) setActivePage(i);
    });

    const actions = document.createElement('div');
    actions.className = 'page-header-actions';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'page-tool-btn';
    upBtn.textContent = '↑';
    upBtn.title = 'Move page up';
    upBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = pages.findIndex((pg) => pg.id === page.id);
      movePage(i, -1);
    });

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'page-tool-btn';
    downBtn.textContent = '↓';
    downBtn.title = 'Move page down';
    downBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = pages.findIndex((pg) => pg.id === page.id);
      movePage(i, 1);
    });

    const dupBtn = document.createElement('button');
    dupBtn.type = 'button';
    dupBtn.className = 'page-tool-btn';
    dupBtn.textContent = 'Duplicate';
    dupBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = pages.findIndex((pg) => pg.id === page.id);
      duplicatePageAt(i);
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'page-tool-btn danger-hover';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const i = pages.findIndex((pg) => pg.id === page.id);
      deletePageAt(i);
    });

    actions.appendChild(upBtn);
    actions.appendChild(downBtn);
    actions.appendChild(dupBtn);
    actions.appendChild(delBtn);

    header.appendChild(left);
    header.appendChild(actions);

    const frame = document.createElement('div');
    frame.className = 'canvas-frame';

    const canvas = document.createElement('canvas');
    canvas.className = 'page-canvas';

    const dropOverlay = document.createElement('div');
    dropOverlay.className = 'stage-drop-overlay';
    dropOverlay.hidden = true;
    const dropPill = document.createElement('div');
    dropPill.className = 'stage-drop-pill';
    dropPill.innerHTML = 'Drop to place on <strong>this page</strong>';
    dropOverlay.appendChild(dropPill);

    frame.appendChild(canvas);
    frame.appendChild(dropOverlay);

    // Drag-and-drop directly onto any page card
    let dropDepth = 0;
    frame.addEventListener('dragenter', (e) => {
      e.preventDefault();
      dropDepth++;
      dropOverlay.hidden = false;
    });
    frame.addEventListener('dragover', (e) => e.preventDefault());
    frame.addEventListener('dragleave', () => {
      dropDepth = Math.max(0, dropDepth - 1);
      if (dropDepth === 0) dropOverlay.hidden = true;
    });
    frame.addEventListener('drop', (e) => {
      e.preventDefault();
      dropDepth = 0;
      dropOverlay.hidden = true;
      const i = pages.findIndex((pg) => pg.id === page.id);
      if (i !== -1 && i !== activePageIndex) setActivePage(i);
      handleUploadedFiles(e.dataTransfer.files, state.activeSlot);
    });

    bindCanvasPointerEvents(canvas, page.id);

    card.appendChild(header);
    card.appendChild(frame);

    return {
      card, frame, canvas,
      headerTitle: titleText,
      headerDim: dimPill,
      upBtn, downBtn, delBtn,
      dropOverlay,
    };
  }

  function rebuildPagesDOM() {
    pageNodes.clear();
    els.pagesStack.innerHTML = '';
    pages.forEach((p, idx) => {
      const node = createPageNode(p, idx);
      pageNodes.set(p.id, node);
      els.pagesStack.appendChild(node.card);
    });
    updateAllPageChrome();
  }

  function setActivePage(idx, opts = {}) {
    if (idx < 0 || idx >= pages.length) return;
    const prevIdx = activePageIndex;
    if (prevIdx !== idx && popoverOpen && !opts.keepPopover) {
      closeBlockPopover(true);
    }
    activePageIndex = idx;
    state = pages[activePageIndex];
    syncAllUI();
    if (prevIdx !== idx) {
      renderPageAtIndex(prevIdx, false);
    }
    renderPageAtIndex(activePageIndex, false);
    if (opts.scrollTo) {
      const node = pageNodes.get(state.id);
      node?.card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function addPage(starterTemplateId = null) {
    const nextNum = pages.length + 1;
    const tplCycle = ['grid-4up', 'ig-carousel', 'ig-story', 'free-board', 'brand-sheet'];
    const tplId = starterTemplateId || tplCycle[(nextNum - 2) % tplCycle.length];
    const tpl = getTemplate(tplId);
    // Respect current page's chosen ratio (never unexpectedly change size)
    const newPage = createPageSnapshot({
      name: `Page ${nextNum}`,
      templateId: tpl.id,
      ratio: state.ratio,
      customWidth: state.customWidth,
      customHeight: state.customHeight,
      deviceStyle: tpl.id === 'ig-post' ? 'card' : 'phone',
      finish: state.finish,
      backdrop: state.backdrop,
      customBgColor: state.customBgColor,
      customBgColor2: state.customBgColor2,
      customBgGradient: state.customBgGradient,
      gradientType: state.gradientType,
      gradientAngle: state.gradientAngle,
      bgPattern: state.bgPattern,
      gobo: state.gobo,
      shadowStyle: state.shadowStyle,
      shadowColor: state.shadowColor,
      palette: state.palette,
      captionTitle: state.captionTitle,
      captionSubtitle: state.captionSubtitle,
    });
    pages.push(newPage);
    const idx = pages.length - 1;
    const node = createPageNode(newPage, idx);
    pageNodes.set(newPage.id, node);
    els.pagesStack.appendChild(node.card);
    setActivePage(idx, { scrollTo: true });
    pushHistory(true);
    showToast(`Added Page ${nextNum} · ${tpl.name}`);
  }

  function duplicatePageAt(idx) {
    const src = pages[idx];
    if (!src) return;
    const copy = createPageSnapshot({
      ...JSON.parse(JSON.stringify(src)),
      id: `page-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      name: `${src.name} Copy`,
    });
    pages.splice(idx + 1, 0, copy);
    rebuildPagesDOM();
    setActivePage(idx + 1, { scrollTo: true });
    renderAllPages(false);
    pushHistory(true);
    showToast('Duplicated page');
  }

  function deletePageAt(idx) {
    if (pages.length <= 1) return;
    pages.splice(idx, 1);
    const nextIdx = Math.min(idx, pages.length - 1);
    activePageIndex = nextIdx;
    state = pages[nextIdx];
    closeBlockPopover(true);
    rebuildPagesDOM();
    syncAllUI();
    renderAllPages(false);
    pushHistory(true);
    showToast('Deleted page');
  }

  function movePage(idx, delta) {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    const [moved] = pages.splice(idx, 1);
    pages.splice(target, 0, moved);
    activePageIndex = target;
    state = pages[activePageIndex];
    rebuildPagesDOM();
    syncAllUI();
    renderAllPages(false);
    const node = pageNodes.get(state.id);
    node?.card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    pushHistory(true);
  }

  // ==========================================================================
  // Ratio & Inspector Sync
  // ==========================================================================

  function syncRatioUI() {
    const core = ['16:9', '4:3', '1:1', '4:5', '9:16'];
    const isCore = core.includes(state.ratio);
    $$('#ratio-switcher .seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.ratio === state.ratio);
    });
    els.moreRatioBtn.classList.toggle('active', !isCore);
    if (state.ratio === 'custom') {
      els.moreRatioLabel.textContent = `${state.customWidth}×${state.customHeight}`;
    } else {
      els.moreRatioLabel.textContent = isCore ? 'Sizes' : (RATIOS[state.ratio]?.label || state.ratio).split(' ')[0];
    }
    const r = getRatioSpec(state);
    $('#custom-w-input').value = state.customWidth || r.width;
    $('#custom-h-input').value = state.customHeight || r.height;
    $('#canvas-dim-badge').textContent = `${r.width} × ${r.height}`;
    $('#meta-png-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    $('#meta-png-3x').textContent = `${r.width * 3}×${r.height * 3}`;
    $('#meta-jpg-2x').textContent = `${r.width * 2}×${r.height * 2}`;
    $('#meta-webp-2x').textContent = `${r.width * 2}×${r.height * 2}`;
  }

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
        pushHistory(true);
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
          <span>Drag items · Click to edit</span>
          <span class="canvas-hint-badge"><span class="popover-dot"></span>${label}</span>
        </span>
      `;
    } else {
      if (!tpl.slots.some((s) => s.id === state.activeSlot)) {
        state.activeSlot = tpl.slots[0].id;
      }
      const currentSlotObj = tpl.slots.find((s) => s.id === state.activeSlot) || tpl.slots[0];
      els.slotStrip.innerHTML = `
        <span class="canvas-hint-text">
          <span>Click any block to edit</span>
          <span class="canvas-hint-badge"><span class="popover-dot"></span>${currentSlotObj.label}</span>
        </span>
      `;
      $('#active-slot-label').textContent = currentSlotObj.label;
    }

    $('#active-template-badge').textContent = tpl.name;
    $('#browser-url-block').hidden = tpl.id !== 'browser';
    $('#guides-toggle-row').hidden = !tpl.supportsGuides;
    $('#device-style-group').hidden = !supportsDeviceStyle(state);
    $('#ig-meta-group').hidden = !isIGSceneOrCell(state, state.activeSlot);
    if (isIGSceneOrCell(state, state.activeSlot)) {
      $('#ig-slot-hint').textContent = getSlotLabel(state.activeSlot);
    }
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

  function getSlotMeta(slotId = state.activeSlot) {
    if (!state.slotMeta) state.slotMeta = {};
    if (!state.slotMeta[slotId]) state.slotMeta[slotId] = {};
    return state.slotMeta[slotId];
  }

  function syncIGMetaControls() {
    const showIG = isIGSceneOrCell(state, state.activeSlot);
    $('#ig-meta-group').hidden = !showIG;
    if (!showIG) return;
    $('#ig-slot-hint').textContent = getSlotLabel(state.activeSlot);
    const m = state.slotMeta?.[state.activeSlot] || {};
    $('#ig-handle-input').value = m.handle || '';
    $('#ig-likes-input').value = m.likes || '';
    $('#ig-subtitle-input').value = m.subtitle || '';
    $('#ig-caption-input').value = m.caption || '';
    $('#ig-verified-toggle').checked = m.verified !== undefined ? Boolean(m.verified) : true;
    const defaultLiked = state.templateId === 'ig-carousel' && state.activeSlot === 'secondary';
    $('#ig-liked-toggle').checked = m.liked !== undefined ? Boolean(m.liked) : defaultLiked;
  }

  function syncMediaControls() {
    const media = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
    state.slotMedia[state.activeSlot] = media;
    $$('#fit-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.fit === media.fit));
    $('#toggle-guides').checked = state.showGuides;
    $('#slider-media-zoom').value = media.zoom;
    $('#val-media-zoom').textContent = `${media.zoom}%`;
    $('#slider-pan-x').value = media.panX;
    $('#val-pan-x').textContent = String(media.panX);
    $('#slider-pan-y').value = media.panY;
    $('#val-pan-y').textContent = String(media.panY);
    $('#slider-bright').value = media.brightness ?? 100;
    $('#val-bright').textContent = `${media.brightness ?? 100}%`;
    $('#slider-contrast').value = media.contrast ?? 100;
    $('#val-contrast').textContent = `${media.contrast ?? 100}%`;
    $('#slider-sat').value = media.saturation ?? 100;
    $('#val-sat').textContent = `${media.saturation ?? 100}%`;
    $('#slider-blur').value = media.blur ?? 0;
    $('#val-blur').textContent = `${media.blur ?? 0}px`;
    $('#img-fliph-btn').classList.toggle('active', Boolean(media.flipH));
    $('#img-flipv-btn').classList.toggle('active', Boolean(media.flipV));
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

    $('#device-style-group').hidden = !supportsDeviceStyle(state);
    $$('#device-style-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.device === (state.deviceStyle || 'phone')));

    $$('#shadow-style-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.shstyle === (state.shadowStyle || 'ambient')));
    $('#shadow-color-input').value = state.shadowColor || '#0a0908';

    $('#slider-grid-gap').value = state.gridGap ?? 22;
    $('#val-grid-gap').textContent = String(state.gridGap ?? 22);
    $('#slider-grid-pad').value = state.gridPadding ?? 8;
    $('#val-grid-pad').textContent = `${state.gridPadding ?? 8}%`;
    $('#slider-border-width').value = state.borderWidth ?? 0;
    $('#val-border-width').textContent = `${state.borderWidth ?? 0}px`;
    $('#grid-border-color').value = /^#[0-9a-f]{6}$/i.test(state.borderColor) ? state.borderColor : '#ffffff';
    $('#toggle-grid-numbers').checked = Boolean(state.showGridNumbers);
    $$('#grid-frame-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.gframe === (state.gridFrame || 'card')));

    $('#custom-bg-color').value = state.customBgColor;
    $('#custom-bg-hex').textContent = state.customBgColor.toUpperCase();
    $('#custom-bg-color2').value = state.customBgColor2 || '#c8b8a6';
    $('#custom-bg-hex2').textContent = (state.customBgColor2 || '#C8B8A6').toUpperCase();
    $('#toggle-custom-gradient').checked = Boolean(state.customBgGradient);
    $('#custom-bg-color2-wrap').hidden = !state.customBgGradient;
    $$('#grad-type-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.gtype === (state.gradientType || 'linear')));
    $('#slider-grad-angle').value = state.gradientAngle ?? 135;
    $('#val-grad-angle').textContent = `${state.gradientAngle ?? 135}°`;

    $$('#pattern-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.pattern === (state.bgPattern || 'none')));
    $$('#gobo-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.gobo === state.gobo));

    $('#toggle-caption').checked = state.showCaption;
    $('#caption-controls').classList.toggle('disabled', !state.showCaption);
    $('#caption-title').value = state.captionTitle;
    $('#caption-subtitle').value = state.captionSubtitle;
    $('#caption-year').value = state.captionYear;
    $('#toggle-palette-chips').checked = state.showPaletteChips;
    $('#caption-color').value = /^#[0-9a-f]{6}$/i.test(state.captionColor) ? state.captionColor : '#f3f2ee';
    $$('#caption-style-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.capstyle === state.captionStyle));
    $$('#caption-pos-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.cappos === (state.captionPos || 'bottom')));
    $$('#caption-font-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.capfont === (state.captionFont || 'serif')));

    syncMediaControls();
    syncElementControls();
    syncIGMetaControls();
  }

  function syncAllUI() {
    updateAllPageChrome();
    syncRatioUI();
    renderTemplates();
    renderSlots();
    renderAssets();
    renderFinishes();
    renderBackdrops();
    renderPaletteStrip();
    syncInspectorControls();
    renderAnalysisCard();
  }

  // ==========================================================================
  // Floating Block Quick-Edit Popover (Scroll-aware for vertical pages)
  // ==========================================================================

  function closeBlockPopover(skipRender = false) {
    if (!popoverOpen && els.popover.hidden) return;
    popoverOpen = false;
    popoverAnchor = null;
    els.popover.hidden = true;
    if (!skipRender) scheduleRenderPage(activePageIndex, false);
  }

  function positionPopoverNear(clientX, clientY) {
    const vpRect = els.stageViewport.getBoundingClientRect();
    const scrollTop = els.stageViewport.scrollTop;
    const popW = 264;
    const popH = Math.min(430, els.popover.offsetHeight || 340);

    let left = clientX - vpRect.left + 16;
    let top = clientY - vpRect.top + scrollTop - popH * 0.25;

    if (left + popW > vpRect.width - 14) {
      left = clientX - vpRect.left - popW - 16;
    }
    left = Math.max(12, Math.min(vpRect.width - popW - 12, left));
    const minTop = scrollTop + 12;
    const maxTop = scrollTop + Math.max(12, vpRect.height - popH - 12);
    top = Math.max(minTop, Math.min(maxTop, top));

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
      $('#popover-ig-section').hidden = true;
      $$('#popover-frame-switcher .seg-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.pframe === (selEl.frame || 'card'));
      });
    } else {
      els.popoverTitle.textContent = `${getSlotLabel(state.activeSlot)} · Page ${activePageIndex + 1}`;
      $('#popover-frame-section').hidden = !tpl.isMulti;
      $('#popover-board-actions').hidden = true;
      if (tpl.isMulti) {
        const curFrame = state.slotFrames?.[state.activeSlot] || state.gridFrame || 'card';
        $$('#popover-frame-switcher .seg-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.pframe === curFrame);
        });
      }
      const showIG = isIGSceneOrCell(state, state.activeSlot);
      $('#popover-ig-section').hidden = !showIG;
      if (showIG) {
        const m = state.slotMeta?.[state.activeSlot] || {};
        $('#popover-ig-handle').value = m.handle || '';
        $('#popover-ig-likes').value = m.likes || '';
        $('#popover-ig-verified').checked = m.verified !== undefined ? Boolean(m.verified) : true;
        const defaultLiked = state.templateId === 'ig-carousel' && state.activeSlot === 'secondary';
        $('#popover-ig-liked').checked = m.liked !== undefined ? Boolean(m.liked) : defaultLiked;
      }
    }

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

    const media = isBoard && selEl
      ? { fit: selEl.fit || 'cover', zoom: 100, flipH: false, flipV: false }
      : { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
    $$('#popover-fit-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.pfit === media.fit));
    $('#popover-zoom-slider').parentElement.hidden = isBoard;
    $('#popover-zoom-slider').value = media.zoom;
    $('#popover-zoom-val').textContent = `${media.zoom}%`;
    $('#popover-fliph-btn').classList.toggle('active', Boolean(media.flipH));
    $('#popover-flipv-btn').classList.toggle('active', Boolean(media.flipV));
  }

  function openBlockPopover(clientX, clientY) {
    popoverOpen = true;
    popoverAnchor = { pageIndex: activePageIndex, clientX, clientY };
    renderPopoverContents();
    els.popover.hidden = false;
    positionPopoverNear(clientX, clientY);
    scheduleRenderPage(activePageIndex, false);
  }

  // ==========================================================================
  // Canvas Pointer Events (Works on EVERY stacked page!)
  // ==========================================================================

  function getCanvasNorm(canvas, ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) / rect.width,
      y: (ev.clientY - rect.top) / rect.height,
    };
  }

  function bindCanvasPointerEvents(canvas, pageId) {
    const getIdx = () => pages.findIndex((pg) => pg.id === pageId);

    canvas.addEventListener('pointerdown', (e) => {
      const idx = getIdx();
      if (idx === -1) return;
      const pState = pages[idx];
      if (idx !== activePageIndex) setActivePage(idx);
      if (pState.templateId !== 'free-board') return;

      const pos = getCanvasNorm(canvas, e);
      const hit = Renderer.hitTestBoardElement(pState, pos.x, pos.y, canvas.width, canvas.height);
      if (hit) {
        pState.selectedElementId = hit.element.id;
        dragState = {
          pageId,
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
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = hit.mode === 'resize' ? 'nwse-resize' : 'grabbing';
        if (popoverOpen) closeBlockPopover(true);
        renderSlots();
        renderAssets();
        syncElementControls();
        scheduleRenderPage(idx, true);
      } else {
        pState.selectedElementId = null;
        closeBlockPopover(true);
        renderSlots();
        syncElementControls();
        scheduleRenderPage(idx, false);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const idx = getIdx();
      if (idx === -1) return;
      const pState = pages[idx];
      const pos = getCanvasNorm(canvas, e);

      if (pState.templateId === 'free-board') {
        els.hoverTip.hidden = true;
        if (!dragState || dragState.pageId !== pageId) {
          const hover = Renderer.hitTestBoardElement(pState, pos.x, pos.y, canvas.width, canvas.height);
          canvas.style.cursor = hover ? (hover.mode === 'resize' ? 'nwse-resize' : 'grab') : 'default';
          return;
        }
        const el = (pState.elements || []).find((it) => it.id === dragState.id);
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
        scheduleRenderPage(idx, true);
        return;
      }

      const hit = Renderer.hitTestSlot(canvas, pos.x, pos.y);
      const nextSlot = hit ? hit.slotId : null;
      if (hit) {
        const vpRect = els.stageViewport.getBoundingClientRect();
        els.hoverTip.textContent = `Click to edit · ${getSlotLabel(hit.slotId, pState)}`;
        els.hoverTip.style.left = `${Math.round(e.clientX - vpRect.left)}px`;
        els.hoverTip.style.top = `${Math.round(e.clientY - vpRect.top + els.stageViewport.scrollTop)}px`;
        els.hoverTip.hidden = popoverOpen;
        canvas.style.cursor = 'pointer';
      } else {
        els.hoverTip.hidden = true;
        canvas.style.cursor = 'default';
      }

      const prev = hoveredState;
      const changed = !prev || prev.pageIndex !== idx || prev.slotId !== nextSlot;
      if (changed) {
        hoveredState = nextSlot ? { pageIndex: idx, slotId: nextSlot } : null;
        if (prev && prev.pageIndex !== idx) scheduleRenderPage(prev.pageIndex, false);
        scheduleRenderPage(idx, false);
      }
    });

    canvas.addEventListener('pointerleave', () => {
      els.hoverTip.hidden = true;
      if (hoveredState && hoveredState.pageIndex === getIdx()) {
        const prevIdx = hoveredState.pageIndex;
        hoveredState = null;
        scheduleRenderPage(prevIdx, false);
      }
    });

    canvas.addEventListener('click', (e) => {
      const idx = getIdx();
      if (idx === -1) return;
      const pState = pages[idx];
      if (pState.templateId === 'free-board') return;

      const pos = getCanvasNorm(canvas, e);
      const hit = Renderer.hitTestSlot(canvas, pos.x, pos.y);
      if (idx !== activePageIndex) setActivePage(idx);

      if (hit) {
        state.activeSlot = hit.slotId;
        els.hoverTip.hidden = true;
        syncMediaControls();
        syncIGMetaControls();
        renderSlots();
        renderAssets();
        refreshPaletteFromActiveSlot();
        openBlockPopover(e.clientX, e.clientY);
      } else {
        closeBlockPopover();
      }
    });

    const endDrag = (e) => {
      if (!dragState || dragState.pageId !== pageId) return;
      const wasClick = !dragState.moved;
      const idx = getIdx();
      dragState = null;
      canvas.style.cursor = 'grab';
      if (idx !== -1) scheduleRenderPage(idx, false);
      pushHistory(false);
      if (wasClick && e?.clientX) openBlockPopover(e.clientX, e.clientY);
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
  }

  // ==========================================================================
  // State Mutations (Ratio Lock respected on template changes!)
  // ==========================================================================

  function applyTemplate(templateId, opts = {}) {
    closeBlockPopover(true);
    hoveredState = null;
    const prevAssetId = state.slots[state.activeSlot];
    const tpl = getTemplate(templateId);
    state.templateId = tpl.id;
    state.finish = tpl.defaultFinish;
    state.backdrop = tpl.defaultBackdrop;
    state.angle = tpl.defaultAngle;
    state.scale = tpl.defaultScale;
    state.activeSlot = tpl.slots[0].id;
    state.slotFrames = {};
    if (tpl.id === 'ig-post') state.deviceStyle = 'card';
    else if (tpl.id === 'ig-story' || tpl.id === 'iphone' || tpl.id === 'dual-phone') {
      if (!['phone', 'android', 'clay', 'card', 'frameless'].includes(state.deviceStyle)) state.deviceStyle = 'phone';
    }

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

    // IMPORTANT: NEVER auto-override the user's selected showcase size/ratio!
    // Only change ratio when opts.syncRatio is explicitly passed (i.e., Smart Match button).
    if (opts.syncRatio && tpl.defaultRatio) {
      state.ratio = tpl.defaultRatio;
      syncRatioUI();
    }

    syncAllUI();
    refreshPaletteFromActiveSlot();
    scheduleRender();
    pushHistory(true);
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
        id, type: 'text', text: 'New Headline', font: 'serif', fontSize: 44,
        color: Palette.isLightColor(state.customBgColor || '#e9e3d8') ? '#181715' : '#f3f2ee',
        align: 'center', x: 0.5 + offset, y: 0.5 + offset, w: 0.42, h: 0.12, rotation: 0, opacity: 100,
      };
    } else if (kind === 'palette') {
      newEl = {
        id, type: 'palette', x: 0.5, y: 0.84, w: 0.44, h: 0.12, rotation: 0, radius: 12, shadow: 55, opacity: 100,
      };
    } else if (kind === 'phone') {
      newEl = {
        id, type: 'image', frame: 'phone', assetId: defaultAsset,
        x: 0.5 + offset, y: 0.5 + offset, w: 0.2, h: 0.62, rotation: 0, radius: 18, shadow: 85, opacity: 100, borderWidth: 0, fit: 'cover',
      };
    } else {
      newEl = {
        id, type: 'image', frame: kind, assetId: defaultAsset,
        x: 0.5 + offset, y: 0.5 + offset, w: kind === 'ig-post' ? 0.28 : 0.34, h: kind === 'ig-post' ? 0.48 : 0.42,
        rotation: 0, radius: 14, shadow: 75, opacity: 100, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', fit: 'cover',
      };
    }

    state.elements.push(newEl);
    state.selectedElementId = newEl.id;
    renderSlots();
    renderAssets();
    syncElementControls();
    scheduleRender();
    pushHistory(true);
    showToast(`Added ${kind}`);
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
      if (analysis?.isCutoutLogo) state.slotMedia[slotId].fit = 'smart';
      refreshPaletteFromActiveSlot();
      renderAssets();
      renderSlots();
      syncMediaControls();
      scheduleRender();
      pushHistory(true);
    });
  }

  function removeUserAsset(assetId) {
    const idx = assets.findIndex((a) => a.id === assetId);
    if (idx === -1) return;
    assets.splice(idx, 1);
    analysisCache.delete(assetId);
    paletteCache.delete(assetId);
    pages.forEach((p) => {
      ALL_SLOT_KEYS.forEach((s) => {
        if (p.slots[s] === assetId) p.slots[s] = assets[0]?.id || 'sample-web';
      });
    });
    renderAssets();
    renderSlots();
    refreshPaletteFromActiveSlot();
    renderAllPages(false);
    pushHistory(true);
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
          id, name: cleanName.slice(0, 14), subtitle: 'Uploaded Design', src, isSample: false,
          suggestedTitle: cleanName, suggestedSubtitle: 'Brand & Design Showcase',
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
            id: `el-${Date.now()}-${idx}`, type: 'image', frame: 'card', assetId: asset.id,
            x: 0.45 + offset, y: 0.45 + offset, w: 0.34, h: 0.4, rotation: 0, radius: 14, shadow: 76, opacity: 100, borderWidth: 0, fit: 'cover',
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
      pushHistory(true);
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
    pushHistory(true);
    showToast('Styled using brand palette');
  }

  // ==========================================================================
  // Exports: PNG / JPG / WebP, Clipboard, Multi-Page PDF & Packs
  // ==========================================================================

  async function exportRender(format = 'png', scale = 2) {
    const off = document.createElement('canvas');
    Renderer.render(off, state, getResolvedImages(), { scale, isExport: true });
    const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : format;
    const quality = format === 'png' ? undefined : 0.94;
    const r = getRatioSpec(state);
    const fname = `${sanitizeFilename(projectTitle)}-p${activePageIndex + 1}-${state.templateId}-${r.width}x${r.height}.${ext}`;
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
    const packSlots = userAssets.length > 0 ? { ...state.slots } : { main: 'sample-web', secondary: 'sample-mobile', tertiary: 'sample-poster', quaternary: 'sample-brand' };
    const base = { ...state, showCaption: true, showPaletteChips: true, showGuides: false, slots: packSlots };
    return [
      { label: '01 · Hero Presentation', slug: 'hero', overrides: { ...base, templateId: 'macbook', finish: 'obsidian', backdrop: 'plaster', angle: 0, scale: 98, captionStyle: 'editorial' } },
      { label: '02 · Responsive Suite', slug: 'responsive', overrides: { ...base, templateId: 'multi-device', finish: 'titanium', backdrop: 'stone', angle: 0, scale: 98, captionStyle: 'minimal' } },
      { label: '03 · Brand Identity', slug: 'brand-board', overrides: { ...base, slots: userAssets.length ? { ...state.slots } : { main: 'sample-brand', secondary: 'sample-brand-back', tertiary: 'sample-poster', quaternary: 'sample-web' }, templateId: 'brand-sheet', finish: 'ivory', backdrop: 'palette-gradient', angle: 0, scale: 98, captionStyle: 'corner', captionPos: 'corner' } },
      { label: '04 · 4-Up Posts Grid', slug: 'grid-4up', overrides: { ...base, templateId: 'grid-4up', finish: 'ivory', backdrop: 'alabaster', angle: 0, scale: 96, showGridNumbers: true, captionStyle: 'minimal' } },
    ];
  }

  function buildCampaignPack() {
    const activeAsset = getAssetById(state.slots[state.activeSlot] || state.slots.main);
    const userAssets = assets.filter((a) => !a.isSample);
    const heroId = userAssets.length > 0 ? activeAsset.id : null;
    const base = { ...state, showCaption: false, showGuides: false, angle: 0 };
    return [
      { label: 'IG Square · 1:1', slug: 'ig-square-1080x1080', overrides: { ...base, ratio: '1:1', templateId: 'ig-post', deviceStyle: 'card', finish: 'ivory', backdrop: 'linen', scale: 95, slots: { ...state.slots, main: heroId || 'sample-poster' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'smart' : 'cover' } } } },
      { label: 'IG Portrait · 4:5', slug: 'ig-portrait-1080x1350', overrides: { ...base, ratio: '4:5', templateId: 'ig-post', deviceStyle: 'card', finish: 'obsidian', backdrop: 'palette-gradient', scale: 96, slots: { ...state.slots, main: heroId || 'sample-poster' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'smart' : 'cover' } } } },
      { label: 'IG Story · 9:16', slug: 'ig-story-1080x1920', overrides: { ...base, ratio: '9:16', templateId: 'ig-story', deviceStyle: state.deviceStyle || 'phone', finish: 'obsidian', backdrop: 'graphite', scale: 96, slots: { ...state.slots, main: heroId || 'sample-mobile' }, slotMedia: { ...state.slotMedia, main: { ...DEFAULT_SLOT_MEDIA(), fit: userAssets.length ? 'smart' : 'cover' } } } },
      { label: 'LinkedIn Banner', slug: 'linkedin-banner-1584x396', overrides: { ...base, ratio: 'linkedin', templateId: 'banner-social', finish: 'none', backdrop: 'slate-blue', scale: 112, slots: { ...state.slots, main: heroId || 'sample-web' } } },
      { label: 'A4 Flyer · Print', slug: 'a4-flyer-1240x1754', overrides: { ...base, ratio: 'a4', templateId: 'flyer-flatlay', finish: 'ivory', backdrop: 'plaster', angle: -3, scale: 95, slots: { ...state.slots, main: heroId || 'sample-poster' } } },
      { label: 'Business Card', slug: 'business-card-1050x600', overrides: { ...base, ratio: 'card', templateId: 'cards', finish: 'ivory', backdrop: 'plaster', angle: -4, scale: 96, slots: userAssets.length ? { ...state.slots, main: heroId, secondary: heroId } : { ...state.slots, main: 'sample-brand', secondary: 'sample-brand-back' } } },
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
      const r = getRatioSpec(slide.overrides);
      const thumbScale = Math.min(1, 440 / Math.max(r.width, r.height));
      const slideSlots = {};
      ALL_SLOT_KEYS.forEach((sid) => {
        const asset = getAssetById(slide.overrides.slots[sid]);
        slideSlots[sid] = asset ? imageCache.get(asset.src) || null : null;
      });
      Renderer.render(c, { ...slide.overrides, showGuides: false }, { ...imgs, slots: slideSlots }, {
        width: Math.round(r.width * thumbScale), height: Math.round(r.height * thumbScale), isExport: false, isDraft: true,
      });
      wrap.appendChild(c);
      card.appendChild(wrap);
      const label = document.createElement('div');
      label.className = 'pack-slide-label';
      label.innerHTML = `<span>${slide.label}</span><span class="mono-meta">${packMode === 'campaign' ? `${r.width}×${r.height}` : getTemplate(slide.overrides.templateId).name}</span>`;
      card.appendChild(label);
      els.packPreviewGrid.appendChild(card);
    });
    const r = getRatioSpec(state);
    els.packStatus.textContent = packMode === 'campaign'
      ? '6 native-size assets (PNG or single PDF)'
      : `4 portfolio slides · ${r.width}×${r.height}`;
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
  // Event Binding
  // ==========================================================================

  function bindPopoverEvents() {
    $('#popover-close-btn').addEventListener('click', () => closeBlockPopover());
    $('#popover-upload-btn').addEventListener('click', () => {
      const selEl = getSelectedElement();
      uploadTargetSlot = state.templateId === 'free-board' && selEl ? null : state.activeSlot;
      $('#file-input').click();
    });
    $$('#popover-fit-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const selEl = getSelectedElement();
        if (state.templateId === 'free-board' && selEl) selEl.fit = btn.dataset.pfit;
        else {
          const media = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
          media.fit = btn.dataset.pfit;
          state.slotMedia[state.activeSlot] = media;
          syncMediaControls();
          renderAnalysisCard();
        }
        renderPopoverContents();
        scheduleRender();
      });
    });
    $('#popover-rot-btn').addEventListener('click', () => $('#img-rot-btn').click());
    $('#popover-fliph-btn').addEventListener('click', () => $('#img-fliph-btn').click());
    $('#popover-flipv-btn').addEventListener('click', () => $('#img-flipv-btn').click());

    $('#popover-zoom-slider').addEventListener('input', (e) => {
      const media = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
      media.zoom = Number(e.target.value);
      state.slotMedia[state.activeSlot] = media;
      $('#popover-zoom-val').textContent = `${media.zoom}%`;
      syncMediaControls();
      scheduleRender(true);
    });
    $('#popover-reset-btn').addEventListener('click', () => {
      const selEl = getSelectedElement();
      if (state.templateId === 'free-board' && selEl) selEl.fit = 'cover';
      else {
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
          if (!state.slotFrames) state.slotFrames = {};
          state.slotFrames[state.activeSlot] = btn.dataset.pframe;
          $('#device-style-group').hidden = !supportsDeviceStyle(state);
          syncIGMetaControls();
        }
        renderPopoverContents();
        renderSlots();
        scheduleRender();
      });
    });

    // Mini IG quick-edit inside popover
    $('#popover-ig-handle').addEventListener('input', (e) => {
      getSlotMeta().handle = e.target.value;
      $('#ig-handle-input').value = e.target.value;
      scheduleRender(true);
    });
    $('#popover-ig-likes').addEventListener('input', (e) => {
      getSlotMeta().likes = e.target.value;
      $('#ig-likes-input').value = e.target.value;
      scheduleRender(true);
    });
    $('#popover-ig-verified').addEventListener('change', (e) => {
      getSlotMeta().verified = e.target.checked;
      $('#ig-verified-toggle').checked = e.target.checked;
      scheduleRender();
    });
    $('#popover-ig-liked').addEventListener('change', (e) => {
      getSlotMeta().liked = e.target.checked;
      $('#ig-liked-toggle').checked = e.target.checked;
      scheduleRender();
    });

    $('#popover-back-btn').addEventListener('click', () => $('#el-back-btn').click());
    $('#popover-front-btn').addEventListener('click', () => $('#el-front-btn').click());
    $('#popover-dup-btn').addEventListener('click', () => { $('#el-dup-btn').click(); renderPopoverContents(); });
    $('#popover-del-btn').addEventListener('click', () => { $('#el-del-btn').click(); closeBlockPopover(); });
  }

  function bindEvents() {
    window.addEventListener('resize', () => {
      renderAllPages(true);
      clearTimeout(settleTimerByPage.get('__resize'));
      settleTimerByPage.set('__resize', setTimeout(() => renderAllPages(false), 180));
    });

    $('#project-title-input').addEventListener('input', (e) => {
      projectTitle = e.target.value;
      scheduleAutosave();
    });

    els.undoBtn.addEventListener('click', undo);
    els.redoBtn.addEventListener('click', redo);

    $('#theme-toggle-btn').addEventListener('click', () => {
      appTheme = appTheme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', appTheme);
      scheduleAutosave();
    });

    $('#reset-btn').addEventListener('click', () => {
      const tpl = getTemplate(state.templateId);
      state.scale = tpl.defaultScale;
      state.angle = tpl.defaultAngle;
      state.shadow = 68;
      state.shadowStyle = 'ambient';
      state.shadowColor = '#0a0908';
      state.radius = 16;
      state.grain = 12;
      state.vignette = 18;
      state.gobo = 'none';
      state.bgPattern = 'none';
      state.gradientType = 'linear';
      state.gradientAngle = 135;
      state.showGuides = false;
      state.borderWidth = 0;
      state.slotMedia[state.activeSlot] = DEFAULT_SLOT_MEDIA();
      syncInspectorControls();
      renderAnalysisCard();
      scheduleRender();
      pushHistory(true);
      showToast('Page reset to defaults');
    });

    // Canva-style Add Page footer + starter pills
    $('#add-page-btn').addEventListener('click', () => addPage());
    $$('#pages-footer .starter-pill').forEach((btn) => {
      btn.addEventListener('click', () => addPage(btn.dataset.starter));
    });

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
    $('#el-text-input').addEventListener('input', (e) => { const el = getSelectedElement(); if (el?.type === 'text') { el.text = e.target.value; scheduleRender(true); } });
    $('#el-text-color').addEventListener('input', (e) => { const el = getSelectedElement(); if (el?.type === 'text') { el.color = e.target.value; scheduleRender(true); } });
    $$('#el-font-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => { const el = getSelectedElement(); if (el?.type === 'text') { el.font = btn.dataset.elfont; syncElementControls(); scheduleRender(); } });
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
      if (idx > 0) { const [item] = state.elements.splice(idx, 1); state.elements.splice(idx - 1, 0, item); renderSlots(); scheduleRender(); }
    });
    $('#el-front-btn').addEventListener('click', () => {
      const idx = (state.elements || []).findIndex((e) => e.id === state.selectedElementId);
      if (idx >= 0 && idx < state.elements.length - 1) { const [item] = state.elements.splice(idx, 1); state.elements.splice(idx + 1, 0, item); renderSlots(); scheduleRender(); }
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
        state.slotFrames = {}; // Apply new default frame across grid cells
        $$('#grid-frame-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        $('#device-style-group').hidden = !supportsDeviceStyle(state);
        syncIGMetaControls();
        scheduleRender();
      });
    });
    $('#grid-border-color').addEventListener('input', (e) => {
      state.borderColor = e.target.value;
      scheduleRender(true);
    });
    $('#toggle-grid-numbers').addEventListener('change', (e) => {
      state.showGridNumbers = e.target.checked;
      scheduleRender();
    });

    // Device / Mockup Style switcher (Phone / Android / Clay / Card / Frameless)
    $$('#device-style-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.deviceStyle = btn.dataset.device;
        $$('#device-style-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
        pushHistory(true);
        showToast(`Mockup style: ${btn.textContent}`);
      });
    });

    // Shadow Style & tint color
    $$('#shadow-style-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.shadowStyle = btn.dataset.shstyle;
        $$('#shadow-style-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });
    $('#shadow-color-input').addEventListener('input', (e) => {
      state.shadowColor = e.target.value;
      scheduleRender(true);
    });

    // Core, Preset & Custom W×H ratios (user-controlled — locked against template switches)
    $$('#ratio-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.ratio = btn.dataset.ratio;
        syncRatioUI();
        updatePageCardChrome(activePageIndex);
        scheduleRender();
        pushHistory(true);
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
        updatePageCardChrome(activePageIndex);
        scheduleRender();
        pushHistory(true);
        showToast(`Canvas set to ${RATIOS[state.ratio].label}`);
      });
    });
    $('#apply-custom-size-btn').addEventListener('click', () => {
      const w = Math.max(200, Math.min(4096, Math.round(Number($('#custom-w-input').value) || 1600)));
      const h = Math.max(200, Math.min(4096, Math.round(Number($('#custom-h-input').value) || 1200)));
      state.customWidth = w;
      state.customHeight = h;
      state.ratio = 'custom';
      els.moreRatioMenu.hidden = true;
      syncRatioUI();
      updatePageCardChrome(activePageIndex);
      scheduleRender();
      pushHistory(true);
      showToast(`Custom size set to ${w} × ${h}px`);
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

    // Analyzer & Smart Match
    $('#crop-fix-btn').addEventListener('click', () => {
      state.slotMedia[state.activeSlot] = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}), fit: 'smart' };
      syncMediaControls();
      renderAnalysisCard();
      scheduleRender();
      showToast('Switched to Smart Fit');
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
    bindRange('#slider-grad-angle', 'gradientAngle', '#val-grad-angle', (v) => `${v}°`);

    $('#browser-url-input').addEventListener('input', (e) => { state.browserUrl = e.target.value; scheduleRender(true); });
    $('#toggle-guides').addEventListener('change', (e) => { state.showGuides = e.target.checked; scheduleRender(); });

    // Image Fit, Rotate, Flip & Adjustments
    $$('#fit-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const media = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
        media.fit = btn.dataset.fit;
        state.slotMedia[state.activeSlot] = media;
        $$('#fit-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        if (popoverOpen) renderPopoverContents();
        renderAnalysisCard();
        scheduleRender();
      });
    });
    $('#img-rot-btn').addEventListener('click', () => {
      const media = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
      media.rotate = ((media.rotate || 0) + 90) % 360;
      state.slotMedia[state.activeSlot] = media;
      syncMediaControls();
      if (popoverOpen) renderPopoverContents();
      scheduleRender();
    });
    $('#img-fliph-btn').addEventListener('click', () => {
      const media = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
      media.flipH = !media.flipH;
      state.slotMedia[state.activeSlot] = media;
      syncMediaControls();
      if (popoverOpen) renderPopoverContents();
      scheduleRender();
    });
    $('#img-flipv-btn').addEventListener('click', () => {
      const media = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
      media.flipV = !media.flipV;
      state.slotMedia[state.activeSlot] = media;
      syncMediaControls();
      if (popoverOpen) renderPopoverContents();
      scheduleRender();
    });
    const bindMediaRange = (id, key, valId, fmt) => {
      $(id).addEventListener('input', (e) => {
        const media = { ...DEFAULT_SLOT_MEDIA(), ...(state.slotMedia[state.activeSlot] || {}) };
        media[key] = Number(e.target.value);
        state.slotMedia[state.activeSlot] = media;
        $(valId).textContent = fmt(media[key]);
        if (popoverOpen && key === 'zoom') {
          $('#popover-zoom-slider').value = media.zoom;
          $('#popover-zoom-val').textContent = `${media.zoom}%`;
        }
        scheduleRender(true);
      });
    };
    bindMediaRange('#slider-media-zoom', 'zoom', '#val-media-zoom', (v) => `${v}%`);
    bindMediaRange('#slider-pan-x', 'panX', '#val-pan-x', (v) => String(v));
    bindMediaRange('#slider-pan-y', 'panY', '#val-pan-y', (v) => String(v));
    bindMediaRange('#slider-bright', 'brightness', '#val-bright', (v) => `${v}%`);
    bindMediaRange('#slider-contrast', 'contrast', '#val-contrast', (v) => `${v}%`);
    bindMediaRange('#slider-sat', 'saturation', '#val-sat', (v) => `${v}%`);
    bindMediaRange('#slider-blur', 'blur', '#val-blur', (v) => `${v}px`);
    $('#reset-img-adjust-btn').addEventListener('click', () => {
      state.slotMedia[state.activeSlot] = DEFAULT_SLOT_MEDIA();
      syncMediaControls();
      if (popoverOpen) renderPopoverContents();
      renderAnalysisCard();
      scheduleRender();
      showToast('Image adjustments reset');
    });

    // Per-card Instagram Editor
    $('#ig-handle-input').addEventListener('input', (e) => { getSlotMeta().handle = e.target.value; scheduleRender(true); });
    $('#ig-likes-input').addEventListener('input', (e) => { getSlotMeta().likes = e.target.value; scheduleRender(true); });
    $('#ig-subtitle-input').addEventListener('input', (e) => { getSlotMeta().subtitle = e.target.value; scheduleRender(true); });
    $('#ig-caption-input').addEventListener('input', (e) => { getSlotMeta().caption = e.target.value; scheduleRender(true); });
    $('#ig-verified-toggle').addEventListener('change', (e) => { getSlotMeta().verified = e.target.checked; scheduleRender(); });
    $('#ig-liked-toggle').addEventListener('change', (e) => { getSlotMeta().liked = e.target.checked; scheduleRender(); });

    // Backdrop colors, gradient mode/angle, pattern, gobo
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
    $$('#grad-type-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.gradientType = btn.dataset.gtype;
        $$('#grad-type-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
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

    // Caption Pos, Font, Style, Color & Fields
    $('#toggle-caption').addEventListener('change', (e) => {
      state.showCaption = e.target.checked;
      $('#caption-controls').classList.toggle('disabled', !state.showCaption);
      scheduleRender();
    });
    $('#toggle-palette-chips').addEventListener('change', (e) => { state.showPaletteChips = e.target.checked; scheduleRender(); });
    $$('#caption-style-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.captionStyle = btn.dataset.capstyle;
        $$('#caption-style-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });
    $$('#caption-pos-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.captionPos = btn.dataset.cappos;
        $$('#caption-pos-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });
    $$('#caption-font-switcher .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.captionFont = btn.dataset.capfont;
        $$('#caption-font-switcher .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
        scheduleRender();
      });
    });
    $('#caption-color').addEventListener('input', (e) => { state.captionColor = e.target.value; scheduleRender(true); });
    $('#caption-color-auto').addEventListener('click', () => { state.captionColor = ''; scheduleRender(); showToast('Caption color set to Auto'); });
    $('#caption-title').addEventListener('input', (e) => { userCaptionEdited = true; state.captionTitle = e.target.value; scheduleRender(true); });
    $('#caption-subtitle').addEventListener('input', (e) => { userCaptionEdited = true; state.captionSubtitle = e.target.value; scheduleRender(true); });
    $('#caption-year').addEventListener('input', (e) => { state.captionYear = e.target.value; scheduleRender(true); });

    // Exports, PDF & Project Save/Load
    $('#copy-btn').addEventListener('click', copyToClipboard);
    $('#export-btn').addEventListener('click', () => exportRender('png', 2));
    $('#export-pdf-btn').addEventListener('click', () => exportPagesToPDF(pages, projectTitle));
    $('#menu-export-pdf').addEventListener('click', () => { els.exportMenu.hidden = true; exportPagesToPDF(pages, projectTitle); });
    $('#export-pack-btn').addEventListener('click', () => openPackModal('portfolio'));
    $('#menu-export-pack').addEventListener('click', () => { els.exportMenu.hidden = true; openPackModal('campaign'); });
    $('#menu-save-project').addEventListener('click', () => { els.exportMenu.hidden = true; saveProjectFile(); });
    $('#menu-load-project').addEventListener('click', () => { els.exportMenu.hidden = true; $('#project-file-input').click(); });
    $('#project-file-input').addEventListener('change', (e) => {
      if (e.target.files?.[0]) loadProjectFile(e.target.files[0]);
      e.target.value = '';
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

    // Keyboard shortcuts: Esc, Undo/Redo, Save PNG
    document.addEventListener('keydown', (e) => {
      const inInput = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
      if (e.key === 'Escape') {
        els.exportMenu.hidden = true;
        els.moreRatioMenu.hidden = true;
        els.packModal.hidden = true;
        closeBlockPopover();
      }
      if ((e.metaKey || e.ctrlKey) && !inInput && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && !inInput && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        exportRender('png', 2);
      }
    });

    bindPopoverEvents();
  }

  // ==========================================================================
  // Init
  // ==========================================================================

  async function init() {
    tryLoadAutosave();
    renderStylePresets();
    rebuildPagesDOM();
    syncAllUI();
    bindEvents();

    const sampleLoads = assets.map((a) => loadImage(a.src));
    const bgLoads = BACKDROPS.filter((b) => b.type === 'image').map(async (b) => {
      const img = await loadImage(b.src);
      if (img) backdropImages[b.id] = img;
    });

    await Promise.all([...sampleLoads, ...bgLoads]);
    refreshPaletteFromActiveSlot();
    renderAllPages(false);
    pushHistory(true);

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => renderAllPages(false));
    }
  }

  init();
})();
