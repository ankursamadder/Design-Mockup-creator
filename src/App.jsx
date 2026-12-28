import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PDF, Palette, Renderer, Samples, Templates } from './engine/index.js';
import {
  ALL_SLOT_KEYS,
  AUTOSAVE_KEY,
  DEFAULT_SLOT_MEDIA,
  MAX_HISTORY,
  createPageSnapshot,
  defaultBoardElements,
  getRatioSpec,
  migrateLegacyPage,
  sanitizeFilename,
  triggerDownload,
} from './state/studioTypes.js';
import { createOverlayItem } from './state/snapHelper.js';
import { createBrandKitFromPage, loadBrandKits, saveBrandKits } from './state/brandKits.js';
import {
  clearUnusedAssetRecords,
  deleteAssetRecord,
  getAllAssetRecords,
  isStorageQuotaError,
  saveAssetRecord,
} from './state/assetDb.js';
import {
  analysisCache,
  backdropImages,
  blobToDataUrl,
  buildAssetRecordForDb,
  dataUrlToBlob,
  getAnalysisForAsset,
  getAssetById,
  getPaletteForAsset,
  getResolvedImages,
  getResolvedImagesForExport,
  hydrateStoredAsset,
  imageCache,
  loadImage,
  originalBlobStore,
  paletteCache,
  processUploadedFile,
  pruneUnusedAssets,
  releaseAssetResources,
  setCustomBackdropImg,
} from './state/imageStore.js';
import Topbar from './components/Topbar.jsx';
import LeftRail from './components/LeftRail.jsx';
import StageViewport from './components/StageViewport.jsx';
import RightInspector from './components/RightInspector.jsx';
import PackModal from './components/PackModal.jsx';
import ExportModal from './components/ExportModal.jsx';
import AutoDesignModal from './components/AutoDesignModal.jsx';
import QuickStartModal, { shouldAutoOpenQuickStart } from './components/QuickStartModal.jsx';

export default function App() {
  const [pages, setPages] = useState(() => [createPageSnapshot({ name: 'Page 1' })]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [assets, setAssets] = useState(() => [...Samples.designs]);
  const [brandKits, setBrandKits] = useState(() => loadBrandKits());
  const [projectTitle, setProjectTitle] = useState('Brand Showcase 01');
  const [appTheme, setAppTheme] = useState('dark');
  const [category, setCategory] = useState('all');
  const [packOpen, setPackOpen] = useState(false);
  const [exportBatchOpen, setExportBatchOpen] = useState(false);
  const [autoDesignOpen, setAutoDesignOpen] = useState(false);
  const [quickStartOpen, setQuickStartOpen] = useState(false);
  const [quickStartAsset, setQuickStartAsset] = useState(null);
  const [quickStartPalette, setQuickStartPalette] = useState(null);
  const [requestedInspectorTab, setRequestedInspectorTab] = useState(null);
  const [packMode, setPackMode] = useState('portfolio');
  const [renderTick, setRenderTick] = useState(0);
  const [isDraft, setIsDraft] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState('Saved');
  const [uploadProgress, setUploadProgress] = useState(null);
  const [toast, setToast] = useState(null);
  const [toastAction, setToastAction] = useState(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState({ left: 40, top: 40 });
  const [scrollTargetId, setScrollTargetId] = useState(null);
  const [userCaptionEdited, setUserCaptionEdited] = useState(false);

  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const undoStackRef = useRef([]);
  const redoStackRef = useRef([]);
  const isRestoringRef = useRef(false);
  const storageErrorRef = useRef(null);
  const migrationBlockedRef = useRef(false);
  const historyTimerRef = useRef(null);
  const autosaveTimerRef = useRef(null);
  const draftTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const fileInputRef = useRef(null);
  const uploadTargetSlotRef = useRef(null);

  const activePage = pages[activePageIndex] || pages[0];

  const showToast = useCallback((msg, duration = 2200, action = null) => {
    setToast(msg);
    setToastAction(action);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
      setToastAction(null);
    }, duration);
  }, []);

  const markDraft = useCallback(() => {
    setIsDraft(true);
    clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => setIsDraft(false), 150);
  }, []);

  // Load samples, backdrops, fonts, IndexedDB assets & migrate legacy autosave safely
  useEffect(() => {
    let mounted = true;
    const init = async () => {
      // 1. Restore page metadata from localStorage
      let parsedAutosave = null;
      try {
        const raw = localStorage.getItem(AUTOSAVE_KEY);
        if (raw) parsedAutosave = JSON.parse(raw);
      } catch {
        setAutosaveStatus('Load error');
      }

      if (parsedAutosave?.pages?.length && mounted) {
        setPages(parsedAutosave.pages.map((p) => createPageSnapshot(migrateLegacyPage(p))));
        setActivePageIndex(Math.max(0, Math.min(parsedAutosave.pages.length - 1, parsedAutosave.activePageIndex || 0)));
        if (parsedAutosave.projectTitle) setProjectTitle(parsedAutosave.projectTitle);
        if (parsedAutosave.appTheme === 'light' || parsedAutosave.appTheme === 'dark') {
          setAppTheme(parsedAutosave.appTheme);
          document.documentElement.setAttribute('data-theme', parsedAutosave.appTheme);
        }
      }

      // 2. Load ALL persisted asset Blobs from IndexedDB (no 6-asset / 350KB cap)
      const hydrated = [];
      try {
        const records = await getAllAssetRecords();
        for (const rec of records) {
          if (!mounted) return;
          try {
            const a = await hydrateStoredAsset(rec);
            if (a) hydrated.push(a);
          } catch (err) {
            console.warn('Could not hydrate stored asset', rec?.id, err);
          }
          await new Promise((r) => setTimeout(r, 0));
        }
      } catch (err) {
        storageErrorRef.current = isStorageQuotaError(err) ? 'Quota full' : 'DB error';
        if (mounted) setAutosaveStatus(storageErrorRef.current);
        console.warn('IndexedDB unavailable on startup:', err);
      }

      // 3. Migrate legacy v4 base64 userAssets without deleting old localStorage data until ALL succeed
      const legacyAssets = Array.isArray(parsedAutosave?.userAssets)
        ? parsedAutosave.userAssets.filter((a) => a?.id && typeof a.src === 'string' && a.src.startsWith('data:'))
        : [];
      if (legacyAssets.length > 0) {
        let allMigrated = true;
        const alreadyHave = new Set(hydrated.map((a) => a.id));
        for (const oldA of legacyAssets) {
          if (!mounted) return;
          if (alreadyHave.has(oldA.id)) continue;
          try {
            const blob = await dataUrlToBlob(oldA.src);
            const file = new File([blob], oldA.name || 'design', { type: blob.type || 'image/png' });
            const { asset } = await processUploadedFile(file, oldA.id);
            asset.name = oldA.name || asset.name;
            asset.suggestedTitle = oldA.suggestedTitle || asset.suggestedTitle;
            asset.suggestedSubtitle = oldA.suggestedSubtitle || asset.suggestedSubtitle;
            const rec = buildAssetRecordForDb(asset);
            if (!rec) throw new Error('Missing migrated blob');
            await saveAssetRecord(rec);
            hydrated.push(asset);
          } catch (err) {
            allMigrated = false;
            migrationBlockedRef.current = true;
            const label = isStorageQuotaError(err) ? 'Quota full' : 'Migration err';
            storageErrorRef.current = label;
            if (mounted) {
              setAutosaveStatus(label);
              showToast('Could not migrate old autosave — keeping backup intact', 4500);
            }
            break;
          }
        }
        if (allMigrated && mounted && parsedAutosave?.pages?.length) {
          try {
            const userAssetIds = hydrated.map((a) => a.id);
            localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
              v: 5,
              projectTitle: parsedAutosave.projectTitle || 'Brand Showcase 01',
              appTheme: parsedAutosave.appTheme || 'dark',
              activePageIndex: parsedAutosave.activePageIndex || 0,
              pages: parsedAutosave.pages,
              userAssetIds,
            }));
            storageErrorRef.current = null;
            migrationBlockedRef.current = false;
            setAutosaveStatus('Saved');
          } catch (err) {
            const label = isStorageQuotaError(err) ? 'Quota full' : 'Save failed';
            storageErrorRef.current = label;
            setAutosaveStatus(label);
          }
        }
      }

      if (mounted && hydrated.length > 0) {
        setAssets((prev) => {
          const merged = [...prev];
          hydrated.forEach((a) => {
            if (!merged.some((x) => x.id === a.id)) merged.unshift(a);
          });
          return merged;
        });
      }

      // 4. Load sample designs & studio backdrop photos
      const sampleLoads = Samples.designs.map((a) => loadImage(a.src));
      const bgLoads = Templates.BACKDROPS.filter((b) => b.type === 'image').map(async (b) => {
        const img = await loadImage(b.src);
        if (img) backdropImages[b.id] = img;
      });
      await Promise.all([...sampleLoads, ...bgLoads]);
      if (mounted) setRenderTick((t) => t + 1);
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => {
          if (mounted) setRenderTick((t) => t + 1);
        });
      }
    };
    init();
    return () => { mounted = false; };
  }, [showToast]);

  // Push history & metadata-only autosave only after input settles
  useEffect(() => {
    if (isRestoringRef.current || isDraft) return;
    clearTimeout(historyTimerRef.current);
    historyTimerRef.current = setTimeout(() => {
      const snap = JSON.stringify({ pages, activePageIndex, projectTitle });
      const stack = undoStackRef.current;
      if (stack[stack.length - 1] !== snap) {
        stack.push(snap);
        if (stack.length > MAX_HISTORY) stack.shift();
        redoStackRef.current = [];
        setUndoCount(stack.length);
        setRedoCount(0);
      }
    }, 320);

    clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      if (migrationBlockedRef.current) return;
      try {
        const userAssetIds = assets.filter((a) => !a.isSample).map((a) => a.id);
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
          v: 5, projectTitle, appTheme, activePageIndex, pages, userAssetIds,
        }));
        if (storageErrorRef.current) {
          setAutosaveStatus(storageErrorRef.current);
        } else {
          setAutosaveStatus((prev) => (prev === 'Saved' ? prev : 'Saved'));
        }
      } catch (err) {
        const label = isStorageQuotaError(err) ? 'Quota full' : 'Save failed';
        storageErrorRef.current = label;
        setAutosaveStatus(label);
        showToast(label === 'Quota full' ? 'Storage quota exceeded — autosave paused' : 'Autosave failed', 4000);
      }
    }, 650);
  }, [pages, activePageIndex, projectTitle, appTheme, assets, isDraft, showToast]);

  // Keep theme attribute synced
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', appTheme);
  }, [appTheme]);

  // Helpers to mutate active page cleanly (React handles full UI sync automatically!)
  const updateActivePage = useCallback((updater, draft = false) => {
    if (draft) markDraft();
    setPages((prev) => prev.map((p, idx) => (idx === activePageIndex ? updater(p) : p)));
  }, [activePageIndex, markDraft]);

  const patchActivePage = useCallback((patch, draft = false, isCaptionEdit = false) => {
    if (isCaptionEdit) setUserCaptionEdited(true);
    updateActivePage((p) => ({ ...p, ...patch }), draft);
  }, [updateActivePage]);

  const restoreSnapshot = useCallback((raw) => {
    if (!raw) return;
    isRestoringRef.current = true;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed?.pages?.length) return;
      setPages(parsed.pages.map((p) => createPageSnapshot(p)));
      setActivePageIndex(Math.max(0, Math.min(parsed.pages.length - 1, parsed.activePageIndex || 0)));
      if (parsed.projectTitle) setProjectTitle(parsed.projectTitle);
      setPopoverOpen(false);
    } finally {
      setTimeout(() => { isRestoringRef.current = false; }, 40);
    }
  }, []);

  const handleUndo = useCallback(() => {
    if (undoStackRef.current.length <= 1) return;
    const current = undoStackRef.current.pop();
    redoStackRef.current.push(current);
    restoreSnapshot(undoStackRef.current[undoStackRef.current.length - 1]);
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
    showToast('Undid last change');
  }, [restoreSnapshot, showToast]);

  const handleRedo = useCallback(() => {
    if (!redoStackRef.current.length) return;
    const next = redoStackRef.current.pop();
    undoStackRef.current.push(next);
    restoreSnapshot(next);
    setUndoCount(undoStackRef.current.length);
    setRedoCount(redoStackRef.current.length);
    showToast('Redid change');
  }, [restoreSnapshot, showToast]);

  // Active asset, analysis & palette
  const activeSelOv = useMemo(() => (
    activePage.selectedOverlayId
      ? (activePage.overlays || []).find((o) => o.id === activePage.selectedOverlayId) || null
      : null
  ), [activePage.overlays, activePage.selectedOverlayId]);

  const activeAssetId = activeSelOv && (activeSelOv.type === 'image' || activeSelOv.type === 'watermark')
    ? activeSelOv.assetId
    : activePage.slots[activePage.activeSlot] || activePage.slots.main;
  const activeAsset = getAssetById(assets, activeAssetId);
  const analysis = useMemo(() => getAnalysisForAsset(activeAsset), [activeAsset, renderTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const syncPaletteForAsset = useCallback((assetId) => {
    const asset = getAssetById(assets, assetId);
    const pal = getPaletteForAsset(asset);
    if (pal) patchActivePage({ palette: pal });
  }, [assets, patchActivePage]);

  // Template switching — NEVER auto-overrides user's selected ratio!
  const applyTemplate = useCallback((templateId, opts = {}) => {
    setPopoverOpen(false);
    const tpl = Templates.getById(templateId);
    updateActivePage((p) => {
      const prevAssetId = p.slots[p.activeSlot];
      const nextSlots = { ...p.slots };
      if (opts.preserveCurrentSlot && prevAssetId) {
        nextSlots[tpl.slots[0].id] = prevAssetId;
        tpl.slots.slice(1).forEach((s) => {
          if (!assets.some((a) => a.id === nextSlots[s.id])) nextSlots[s.id] = s.defaultAsset;
        });
      } else {
        const userAssets = assets.filter((a) => !a.isSample);
        tpl.slots.forEach((s, idx) => {
          nextSlots[s.id] = userAssets[idx] ? userAssets[idx].id : s.defaultAsset;
        });
      }
      const hero = getAssetById(assets, nextSlots.main);
      const nextPal = getPaletteForAsset(hero) || p.palette;
      const nextDevice = tpl.id === 'ig-post'
        ? 'card'
        : (['ig-story', 'iphone', 'dual-phone'].includes(tpl.id) && !['phone', 'android', 'clay', 'card', 'frameless'].includes(p.deviceStyle) ? 'phone' : p.deviceStyle);
      return {
        ...p,
        templateId: tpl.id,
        hideBaseScene: false,
        sceneX: 0,
        sceneY: 0,
        finish: tpl.defaultFinish,
        backdrop: tpl.defaultBackdrop,
        angle: tpl.defaultAngle,
        scale: tpl.defaultScale,
        activeSlot: tpl.slots[0].id,
        slotFrames: {},
        slotStyle: {},
        deviceStyle: nextDevice,
        slots: nextSlots,
        palette: nextPal,
        captionTitle: !userCaptionEdited && hero?.suggestedTitle ? hero.suggestedTitle : p.captionTitle,
        captionSubtitle: !userCaptionEdited && hero?.suggestedSubtitle ? hero.suggestedSubtitle : p.captionSubtitle,
        // Strictly lock user's chosen showcase size unless Smart Match explicitly sets syncRatio
        ratio: opts.syncRatio && tpl.defaultRatio ? tpl.defaultRatio : p.ratio,
      };
    });
  }, [assets, updateActivePage, userCaptionEdited]);

  const handleAssignAsset = useCallback((assetId) => {
    const asset = getAssetById(assets, assetId);
    if (!asset) return;
    loadImage(asset.src).then(() => {
      const aInfo = getAnalysisForAsset(asset);
      const pal = getPaletteForAsset(asset);
      updateActivePage((p) => {
        if (p.selectedOverlayId) {
          const sel = (p.overlays || []).find((o) => o.id === p.selectedOverlayId);
          if (sel && (sel.type === 'image' || sel.type === 'watermark')) {
            return {
              ...p,
              palette: pal || p.palette,
              overlays: p.overlays.map((o) => (o.id === sel.id ? { ...o, assetId } : o)),
            };
          }
        }
        const media = { ...DEFAULT_SLOT_MEDIA(), fit: aInfo?.isCutoutLogo ? 'smart' : 'cover' };
        return {
          ...p,
          palette: pal || p.palette,
          slots: { ...p.slots, [p.activeSlot]: assetId },
          slotMedia: { ...p.slotMedia, [p.activeSlot]: media },
          captionTitle: !userCaptionEdited && asset.suggestedTitle ? asset.suggestedTitle : p.captionTitle,
          captionSubtitle: !userCaptionEdited && asset.suggestedSubtitle ? asset.suggestedSubtitle : p.captionSubtitle,
        };
      });
      setRenderTick((t) => t + 1);
    });
  }, [assets, updateActivePage, userCaptionEdited]);

  const handleRemoveAsset = useCallback((assetId) => {
    deleteAssetRecord(assetId).catch((err) => {
      console.warn('Could not delete asset from IndexedDB:', err);
    });
    setAssets((prev) => {
      const next = prev.filter((a) => a.id !== assetId);
      const fallback = next[0]?.id || 'sample-web';
      setPages((pgs) => pgs.map((p) => {
        const nextSlots = { ...p.slots };
        ALL_SLOT_KEYS.forEach((k) => { if (nextSlots[k] === assetId) nextSlots[k] = fallback; });
        const nextEls = (p.elements || []).map((e) => (e.assetId === assetId ? { ...e, assetId: fallback } : e));
        const nextOvs = (p.overlays || []).map((o) => (o.assetId === assetId ? { ...o, assetId: fallback } : o));
        return { ...p, slots: nextSlots, elements: nextEls, overlays: nextOvs };
      }));
      // Defer releasing blob URLs until after React commits fallback swaps
      setTimeout(() => releaseAssetResources(assetId), 0);
      return next;
    });
  }, []);

  const handleUploadedFiles = useCallback(async (fileList, targetSlot = null) => {
    const allFiles = Array.from(fileList || []);
    const files = allFiles.filter((f) => f.type.startsWith('image/') || /\.svg$/i.test(f.name || ''));
    const skipped = allFiles.length - files.length;
    if (!files.length) {
      showToast('Please select image files (PNG, JPG, SVG, WebP).');
      return;
    }

    const total = files.length;
    const isFirstUserUpload = !assets.some((a) => !a.isSample) && !targetSlot;
    let firstAnalysis = null;
    let firstAsset = null;
    let firstPalette = null;
    let failedCount = 0;
    let storageFailed = false;
    const failedNames = [];
    setUploadProgress({ done: 0, total, failed: 0 });

    for (let idx = 0; idx < total; idx++) {
      const file = files[idx];
      try {
        const { asset, analysis: pa, palette: pal } = await processUploadedFile(file);
        if (idx === 0 || !firstAnalysis) {
          firstAnalysis = pa;
          firstAsset = asset;
          firstPalette = pal;
        }

        setAssets((prev) => [asset, ...prev]);

        // Persist Blobs asynchronously to IndexedDB; never claim "Saved" if write fails
        const record = buildAssetRecordForDb(asset);
        if (record) {
          saveAssetRecord(record).then(() => {
            if (!storageFailed && !migrationBlockedRef.current) {
              storageErrorRef.current = null;
            }
          }).catch((err) => {
            storageFailed = true;
            const label = isStorageQuotaError(err) ? 'Quota full' : 'Save failed';
            storageErrorRef.current = label;
            setAutosaveStatus(label);
            showToast(label === 'Quota full' ? 'Storage quota exceeded — asset not persisted' : 'Failed to save asset to storage', 4500);
          });
        }

        updateActivePage((p) => {
          const tpl = Templates.getById(p.templateId);
          if (p.hideBaseScene) {
            const addedCard = {
              ...createOverlayItem('card', [asset], pal || p.palette, (p.overlays || []).length),
              assetId: asset.id,
              x: 0.45 + (idx % 4) * 0.04,
              y: 0.45 + (idx % 4) * 0.04,
            };
            return {
              ...p,
              overlays: [...(p.overlays || []), addedCard],
              selectedOverlayId: addedCard.id,
              palette: idx === 0 && pal ? pal : p.palette,
              captionTitle: idx === 0 && asset.suggestedTitle ? asset.suggestedTitle : p.captionTitle,
              captionSubtitle: idx === 0 && asset.suggestedSubtitle ? asset.suggestedSubtitle : p.captionSubtitle,
            };
          }
          // Place files onto available template slots (and hero slot for first)
          if (idx === 0 || idx < tpl.slots.length) {
            const slotId = idx === 0 && targetSlot ? targetSlot : (tpl.slots[idx]?.id || p.activeSlot);
            return {
              ...p,
              slots: { ...p.slots, [slotId]: asset.id },
              slotMedia: {
                ...p.slotMedia,
                [slotId]: { ...DEFAULT_SLOT_MEDIA(), fit: pa?.recommendedFit || 'cover' },
              },
              palette: idx === 0 && pal ? pal : p.palette,
              captionTitle: idx === 0 && asset.suggestedTitle ? asset.suggestedTitle : p.captionTitle,
              captionSubtitle: idx === 0 && asset.suggestedSubtitle ? asset.suggestedSubtitle : p.captionSubtitle,
            };
          }
          return p;
        });
      } catch (err) {
        failedCount++;
        failedNames.push(file.name || `file ${idx + 1}`);
        console.warn('Upload failed for', file.name, err);
      }

      setUploadProgress({ done: idx + 1, total, failed: failedCount });
      if (idx < total - 1) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    setUploadProgress(null);
    if (isFirstUserUpload && firstAsset && shouldAutoOpenQuickStart()) {
      setQuickStartAsset(firstAsset);
      setQuickStartPalette(firstPalette);
      setQuickStartOpen(true);
    }
    if (failedCount > 0) {
      showToast(`Added ${total - failedCount}/${total} · Failed: ${failedNames.slice(0, 2).join(', ')}`, 4200);
    } else if (skipped > 0) {
      showToast(`Added ${total} image(s) · Skipped ${skipped} unsupported file(s)`, 3200);
    } else {
      showToast(firstAnalysis ? `Detected ${firstAnalysis.typeLabel} (${firstAnalysis.width}×${firstAnalysis.height})` : `Added ${total} design(s)`);
    }
  }, [assets, showToast, updateActivePage]);

  // Page management
  const handleAddPage = useCallback((starterId = null) => {
    const nextNum = pages.length + 1;
    const tplCycle = ['grid-4up', 'ig-carousel', 'ig-story', 'brand-sheet', 'cards'];
    const tplId = starterId || tplCycle[(nextNum - 2) % tplCycle.length];
    const tpl = Templates.getById(tplId);
    const np = createPageSnapshot({
      name: `Page ${nextNum}`,
      templateId: tpl.id,
      ratio: activePage.ratio,
      customWidth: activePage.customWidth,
      customHeight: activePage.customHeight,
      deviceStyle: tpl.id === 'ig-post' ? 'card' : 'phone',
      finish: activePage.finish,
      backdrop: activePage.backdrop,
      customBgColor: activePage.customBgColor,
      customBgColor2: activePage.customBgColor2,
      customBgGradient: activePage.customBgGradient,
      gradientType: activePage.gradientType,
      gradientAngle: activePage.gradientAngle,
      bgPattern: activePage.bgPattern,
      gobo: activePage.gobo,
      shadowStyle: activePage.shadowStyle,
      shadowColor: activePage.shadowColor,
      palette: activePage.palette,
      captionTitle: activePage.captionTitle,
      captionSubtitle: activePage.captionSubtitle,
    });
    setPages((prev) => [...prev, np]);
    setActivePageIndex(pages.length);
    setPopoverOpen(false);
    setScrollTargetId(np.id);
    showToast(`Added Page ${nextNum} · ${tpl.name}`);
  }, [activePage, pages.length, showToast]);

  const handleDuplicatePage = useCallback((idx) => {
    const src = pages[idx];
    if (!src) return;
    const copy = createPageSnapshot({
      ...JSON.parse(JSON.stringify(src)),
      id: `page-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
      name: `${src.name} Copy`,
    });
    setPages((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
    setActivePageIndex(idx + 1);
    setPopoverOpen(false);
    setScrollTargetId(copy.id);
    showToast('Duplicated page');
  }, [pages, showToast]);

  const handleDeletePage = useCallback((idx) => {
    if (pages.length <= 1) return;
    setPages((prev) => prev.filter((_, i) => i !== idx));
    setActivePageIndex((prev) => Math.min(prev, pages.length - 2));
    setPopoverOpen(false);
    showToast('Deleted page');
  }, [pages.length, showToast]);

  const handleMovePage = useCallback((idx, delta) => {
    const target = idx + delta;
    if (target < 0 || target >= pages.length) return;
    const movedId = pages[idx].id;
    setPages((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
    setActivePageIndex(target);
    setScrollTargetId(movedId);
  }, [pages]);

  // Image, Story, IG meta & universal card/scene move helpers
  const handleMediaChange = useCallback((patch, draft = false) => {
    updateActivePage((p) => {
      if (p.selectedOverlayId) {
        const sel = (p.overlays || []).find((o) => o.id === p.selectedOverlayId);
        if (sel && (sel.type === 'image' || sel.type === 'watermark')) {
          const nextMedia = { ...DEFAULT_SLOT_MEDIA(), ...(sel.media || { fit: sel.fit || 'cover' }), ...patch };
          return {
            ...p,
            overlays: p.overlays.map((o) => (
              o.id === sel.id
                ? { ...o, fit: nextMedia.fit, media: nextMedia }
                : o
            )),
          };
        }
      }
      const cur = { ...DEFAULT_SLOT_MEDIA(), ...(p.slotMedia[p.activeSlot] || {}) };
      return { ...p, slotMedia: { ...p.slotMedia, [p.activeSlot]: { ...cur, ...patch } } };
    }, draft);
  }, [updateActivePage]);

  const handleStoryPropsChange = useCallback((patch) => {
    updateActivePage((p) => {
      if (p.selectedOverlayId) {
        const sel = (p.overlays || []).find((o) => o.id === p.selectedOverlayId);
        if (sel && sel.type === 'image' && sel.frame === 'phone') {
          return {
            ...p,
            overlays: p.overlays.map((o) => (o.id === sel.id ? { ...o, ...patch } : o)),
          };
        }
      }
      return { ...p, ...patch };
    });
  }, [updateActivePage]);

  const handleMoveScene = useCallback((pgIdx, sceneX, sceneY) => {
    markDraft();
    setPages((prev) => prev.map((p, i) => (i === pgIdx ? { ...p, sceneX, sceneY } : p)));
  }, [markDraft]);

  const handleMoveSlotCard = useCallback((pgIdx, slotId, offsetX, offsetY) => {
    markDraft();
    setPages((prev) => prev.map((p, i) => {
      if (i !== pgIdx) return p;
      const cur = p.slotStyle?.[slotId] || {};
      return {
        ...p,
        activeSlot: slotId,
        slotStyle: { ...(p.slotStyle || {}), [slotId]: { ...cur, offsetX, offsetY } },
      };
    }));
  }, [markDraft]);

  const handleIGMetaChange = useCallback((patch, draft = false) => {
    updateActivePage((p) => {
      if (p.selectedOverlayId) {
        const sel = (p.overlays || []).find((o) => o.id === p.selectedOverlayId);
        if (sel && sel.type === 'image') {
          return {
            ...p,
            overlays: p.overlays.map((o) => (
              o.id === sel.id ? { ...o, meta: { ...(o.meta || {}), ...patch } } : o
            )),
          };
        }
      }
      const cur = p.slotMeta?.[p.activeSlot] || {};
      return { ...p, slotMeta: { ...(p.slotMeta || {}), [p.activeSlot]: { ...cur, ...patch } } };
    }, draft);
  }, [updateActivePage]);

  const handleSlotStyleChange = useCallback((patch, draft = false) => {
    updateActivePage((p) => {
      const cur = p.slotStyle?.[p.activeSlot] || {};
      return { ...p, slotStyle: { ...(p.slotStyle || {}), [p.activeSlot]: { ...cur, ...patch } } };
    }, draft);
  }, [updateActivePage]);

  const handleResetSlotStyle = useCallback(() => {
    updateActivePage((p) => {
      const next = { ...(p.slotStyle || {}) };
      delete next[p.activeSlot];
      return { ...p, slotStyle: next };
    });
    showToast('Card style reset');
  }, [showToast, updateActivePage]);

  const handleElementChange = useCallback((patch, draft = false) => {
    updateActivePage((p) => ({
      ...p,
      elements: (p.elements || []).map((e) => (e.id === p.selectedElementId ? { ...e, ...patch } : e)),
    }), draft);
  }, [updateActivePage]);

  const applyListAction = useCallback((list, selId, action, idPrefix) => {
    const arr = [...(list || [])];
    const idx = arr.findIndex((e) => e.id === selId);
    if (idx === -1) return { list: arr, selId, blocked: false, closed: false };
    const item = arr[idx];
    if (action === 'lock') {
      arr[idx] = { ...item, locked: !item.locked };
      return { list: arr, selId, blocked: false, closed: false, lockedNow: arr[idx].locked };
    }
    if (action === 'back' && idx > 0) {
      const [moved] = arr.splice(idx, 1);
      arr.splice(idx - 1, 0, moved);
      return { list: arr, selId, blocked: false, closed: false };
    }
    if (action === 'front' && idx < arr.length - 1) {
      const [moved] = arr.splice(idx, 1);
      arr.splice(idx + 1, 0, moved);
      return { list: arr, selId, blocked: false, closed: false };
    }
    if (action === 'dup') {
      const copy = {
        ...JSON.parse(JSON.stringify(item)),
        id: `${idPrefix}-${Date.now()}-${Math.floor(Math.random() * 99)}`,
        locked: false,
        x: Math.min(0.92, (item.x ?? 0.5) + 0.04),
        y: Math.min(0.92, (item.y ?? 0.5) + 0.04),
      };
      arr.push(copy);
      return { list: arr, selId: copy.id, blocked: false, closed: false };
    }
    if (action === 'del') {
      if (item.locked) return { list: arr, selId, blocked: true, closed: false };
      arr.splice(idx, 1);
      return { list: arr, selId: arr[arr.length - 1]?.id || null, blocked: false, closed: true };
    }
    return { list: arr, selId, blocked: false, closed: false };
  }, []);

  const handleBoardAction = useCallback((action) => {
    let feedback = null;
    updateActivePage((p) => {
      const res = applyListAction(p.elements, p.selectedElementId, action, 'el');
      if (res.blocked) { feedback = 'Item is locked — unlock first'; return p; }
      if (res.lockedNow !== undefined) feedback = res.lockedNow ? 'Item locked' : 'Item unlocked';
      if (res.closed) setPopoverOpen(false);
      return { ...p, elements: res.list, selectedElementId: res.selId };
    });
    if (feedback) showToast(feedback);
  }, [applyListAction, showToast, updateActivePage]);

  const handleAddBoardElement = useCallback((kind) => {
    const id = `el-${Date.now()}`;
    updateActivePage((p) => {
      const els = [...(p.elements || [])];
      const offset = ((els.length % 5) - 2) * 0.04;
      const defAsset = assets[els.length % assets.length]?.id || 'sample-poster';
      let item;
      if (['badge', 'divider', 'shape', 'watermark', 'text'].includes(kind)) {
        item = { ...createOverlayItem(kind, assets, p.palette, els.length), id };
        if (kind === 'text') {
          item.color = Palette.isLightColor(p.customBgColor || '#e9e3d8') ? '#181715' : '#f3f2ee';
          item.y = 0.5 + offset;
        }
      } else if (kind === 'palette') {
        item = { id, type: 'palette', x: 0.5, y: 0.84, w: 0.44, h: 0.12, rotation: 0, radius: 12, shadow: 55, opacity: 100, locked: false };
      } else if (kind === 'phone') {
        item = { id, type: 'image', frame: 'phone', assetId: defAsset, x: 0.5 + offset, y: 0.5 + offset, w: 0.2, h: 0.62, rotation: 0, radius: 18, shadow: 85, opacity: 100, borderWidth: 0, fit: 'cover', locked: false };
      } else {
        item = { id, type: 'image', frame: kind, assetId: defAsset, x: 0.5 + offset, y: 0.5 + offset, w: kind === 'ig-post' ? 0.28 : 0.34, h: kind === 'ig-post' ? 0.48 : 0.42, rotation: 0, radius: 14, shadow: 75, opacity: 100, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', fit: 'cover', locked: false };
      }
      return { ...p, elements: [...els, item], selectedElementId: id, selectedOverlayId: null };
    });
    showToast(`Added ${kind}`);
  }, [assets, showToast, updateActivePage]);

  // Floating page overlays (work on ANY page)
  const handleAddOverlay = useCallback((kind) => {
    updateActivePage((p) => {
      const ovs = [...(p.overlays || [])];
      const item = createOverlayItem(kind, assets, p.palette, ovs.length);
      if (kind === 'text' || kind === 'divider') {
        const light = p.backdrop === 'custom-color'
          ? Palette.isLightColor(p.customBgColor)
          : (String(p.backdrop || '').startsWith('smart-')
              ? (Palette.getSmartBackdropSchemes(p.palette).find((s) => s.id === p.backdrop)?.isLight ?? false)
              : (Templates.getBackdrop(p.backdrop)?.isLight ?? false));
        item.color = light ? '#181715' : '#f3f2ee';
      }
      return { ...p, overlays: [...ovs, item], selectedOverlayId: item.id };
    });
    setPopoverOpen(false);
    showToast(`Added ${kind}`);
  }, [assets, showToast, updateActivePage]);

  const handleSelectOverlay = useCallback((pgIdx, ovId) => {
    setPages((prev) => prev.map((p, i) => (
      i === pgIdx ? { ...p, selectedOverlayId: ovId, ...(ovId ? { selectedElementId: null } : {}) } : p
    )));
    if (ovId) setPopoverOpen(false);
  }, []);

  const handleUpdateOverlay = useCallback((pgIdx, ovId, patch, draft = true) => {
    if (draft) markDraft();
    setPages((prev) => prev.map((p, i) => (
      i === pgIdx ? { ...p, overlays: (p.overlays || []).map((o) => (o.id === ovId ? { ...o, ...patch } : o)) } : p
    )));
  }, [markDraft]);

  const handleOverlayChange = useCallback((patch, draft = false) => {
    updateActivePage((p) => ({
      ...p,
      overlays: (p.overlays || []).map((o) => (o.id === p.selectedOverlayId ? { ...o, ...patch } : o)),
    }), draft);
  }, [updateActivePage]);

  const handleOverlayAction = useCallback((action) => {
    let feedback = null;
    updateActivePage((p) => {
      const res = applyListAction(p.overlays, p.selectedOverlayId, action, 'ov');
      if (res.blocked) { feedback = 'Overlay is locked — unlock first'; return p; }
      if (res.lockedNow !== undefined) feedback = res.lockedNow ? 'Overlay locked' : 'Overlay unlocked';
      return { ...p, overlays: res.list, selectedOverlayId: res.selId };
    });
    if (feedback) showToast(feedback);
  }, [applyListAction, showToast, updateActivePage]);

  const handleAlignItems = useCallback((mode, scope = 'auto') => {
    let feedback = null;
    updateActivePage((p) => {
      const useOverlay = scope === 'overlay' || (scope === 'auto' && Boolean(p.selectedOverlayId));
      const key = useOverlay ? 'overlays' : 'elements';
      const selKey = useOverlay ? 'selectedOverlayId' : 'selectedElementId';
      const list = [...(p[key] || [])];
      if (!list.length) return p;

      if (mode === 'distH' || mode === 'distV') {
        const unlocked = list.map((it, idx) => ({ it, idx })).filter((x) => !x.it.locked);
        if (unlocked.length < 3) {
          feedback = 'Need 3+ unlocked items to distribute';
          return p;
        }
        const axis = mode === 'distH' ? 'x' : 'y';
        unlocked.sort((a, b) => (a.it[axis] ?? 0.5) - (b.it[axis] ?? 0.5));
        const minV = unlocked[0].it[axis] ?? 0.15;
        const maxV = unlocked[unlocked.length - 1].it[axis] ?? 0.85;
        const step = (maxV - minV) / (unlocked.length - 1);
        unlocked.forEach((u, i) => {
          list[u.idx] = { ...u.it, [axis]: minV + step * i };
        });
        return { ...p, [key]: list };
      }

      const selId = p[selKey];
      const idx = list.findIndex((it) => it.id === selId);
      if (idx === -1) return p;
      const item = list[idx];
      if (item.locked) { feedback = 'Item is locked — unlock first'; return p; }
      const halfW = (item.w || 0.28) / 2;
      const halfH = (item.h || 0.12) / 2;
      const patch = {};
      if (mode === 'left') patch.x = Math.min(0.95, 0.05 + halfW);
      if (mode === 'centerH') patch.x = 0.5;
      if (mode === 'right') patch.x = Math.max(0.05, 0.95 - halfW);
      if (mode === 'top') patch.y = Math.min(0.95, 0.05 + halfH);
      if (mode === 'centerV') patch.y = 0.5;
      if (mode === 'bottom') patch.y = Math.max(0.05, 0.95 - halfH);
      list[idx] = { ...item, ...patch };
      return { ...p, [key]: list };
    });
    if (feedback) showToast(feedback);
  }, [showToast, updateActivePage]);

  // Exports (always render from full-resolution ORIGINAL Blobs)
  const exportRender = useCallback(async (format = 'png', scale = 2) => {
    const off = document.createElement('canvas');
    const { images, cleanup } = await getResolvedImagesForExport(activePage, assets);
    try {
      Renderer.render(off, activePage, images, { scale, isExport: true });
    } finally {
      cleanup();
    }
    const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : format;
    const r = getRatioSpec(activePage);
    const fname = `${sanitizeFilename(projectTitle)}-p${activePageIndex + 1}-${activePage.templateId}-${r.width}x${r.height}.${ext}`;
    await new Promise((resolve) => {
      off.toBlob((blob) => {
        if (blob) {
          triggerDownload(blob, fname);
          showToast(`Exported ${off.width}×${off.height} ${ext.toUpperCase()}`);
        }
        resolve();
      }, mime, format === 'png' ? undefined : 0.94);
    });
  }, [activePage, activePageIndex, assets, projectTitle, showToast]);

  const exportPagesToPDF = useCallback(async (pageConfigs, filename) => {
    showToast(`Generating ${pageConfigs.length}-page PDF…`, 4000);
    await new Promise((r) => setTimeout(r, 30));
    const rendered = [];
    for (const cfg of pageConfigs) {
      const pState = cfg.overrides || cfg;
      const off = document.createElement('canvas');
      const { images, cleanup } = await getResolvedImagesForExport(pState, assets);
      try {
        if (cfg.slotOverrideImages) images.slots = cfg.slotOverrideImages;
        Renderer.render(off, { ...pState, showGuides: false }, images, { scale: 1.5, isExport: true });
      } finally {
        cleanup();
      }
      rendered.push({ canvas: off });
    }
    const blob = PDF.createFromCanvases(rendered, 0.92);
    triggerDownload(blob, `${sanitizeFilename(filename)}.pdf`);
    showToast(`Exported ${pageConfigs.length}-page PDF`);
  }, [assets, showToast]);

  const handleCopy = useCallback(async () => {
    try {
      const off = document.createElement('canvas');
      const { images, cleanup } = await getResolvedImagesForExport(activePage, assets);
      try {
        Renderer.render(off, activePage, images, { scale: 2, isExport: true });
      } finally {
        cleanup();
      }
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
  }, [activePage, assets, projectTitle, showToast]);

  const packSlides = useMemo(() => {
    const userAssets = assets.filter((a) => !a.isSample);
    const heroId = userAssets.length > 0 ? activeAsset.id : null;
    if (packMode === 'campaign') {
      const base = { ...activePage, showCaption: false, showGuides: false, angle: 0 };
      return [
        { label: 'IG Square · 1:1', slug: 'ig-square-1080x1080', overrides: { ...base, ratio: '1:1', templateId: 'ig-post', deviceStyle: 'card', finish: 'ivory', backdrop: 'linen', scale: 95, slots: { ...activePage.slots, main: heroId || 'sample-poster' } } },
        { label: 'IG Portrait · 4:5', slug: 'ig-portrait-1080x1350', overrides: { ...base, ratio: '4:5', templateId: 'ig-post', deviceStyle: 'card', finish: 'obsidian', backdrop: 'palette-gradient', scale: 96, slots: { ...activePage.slots, main: heroId || 'sample-poster' } } },
        { label: 'IG Story · 9:16', slug: 'ig-story-1080x1920', overrides: { ...base, ratio: '9:16', templateId: 'ig-story', deviceStyle: activePage.deviceStyle || 'phone', finish: 'obsidian', backdrop: 'graphite', scale: 96, slots: { ...activePage.slots, main: heroId || 'sample-mobile' } } },
        { label: 'LinkedIn Banner', slug: 'linkedin-banner-1584x396', overrides: { ...base, ratio: 'linkedin', templateId: 'banner-linkedin', finish: 'ivory', backdrop: 'slate-blue', scale: 100, slots: { ...activePage.slots, main: heroId || 'sample-web' } } },
        { label: 'Outdoor Vinyl · 10×4', slug: 'outdoor-vinyl-2500x1000', overrides: { ...base, ratio: 'outdoor-vinyl', templateId: 'banner-outdoor', finish: 'brass', backdrop: 'warm-concrete', scale: 96, slots: { ...activePage.slots, main: heroId || 'sample-web' } } },
        { label: 'Roll-Up Stand', slug: 'rollup-stand-850x2000', overrides: { ...base, ratio: 'rollup', templateId: 'banner-rollup', finish: 'silver', backdrop: 'alabaster', scale: 96, slots: { ...activePage.slots, main: heroId || 'sample-poster' } } },
        { label: 'A4 Flyer · Print', slug: 'a4-flyer-1240x1754', overrides: { ...base, ratio: 'a4', templateId: 'flyer-flatlay', finish: 'ivory', backdrop: 'plaster', angle: -3, scale: 95, slots: { ...activePage.slots, main: heroId || 'sample-poster' } } },
        { label: 'Business Card', slug: 'business-card-1050x600', overrides: { ...base, ratio: 'card', templateId: 'cards', finish: 'ivory', backdrop: 'plaster', angle: -4, scale: 96, slots: userAssets.length ? { ...activePage.slots, main: heroId, secondary: heroId } : { ...activePage.slots, main: 'sample-brand', secondary: 'sample-brand-back' } } },
      ];
    }
    const base = { ...activePage, showCaption: true, showPaletteChips: true, showGuides: false, slots: userAssets.length ? { ...activePage.slots } : { main: 'sample-web', secondary: 'sample-mobile', tertiary: 'sample-poster', quaternary: 'sample-brand' } };
    return [
      { label: '01 · Hero Presentation', slug: 'hero', overrides: { ...base, templateId: 'macbook', finish: 'obsidian', backdrop: 'plaster', angle: 0, scale: 98, captionStyle: 'editorial' } },
      { label: '02 · Responsive Suite', slug: 'responsive', overrides: { ...base, templateId: 'multi-device', finish: 'titanium', backdrop: 'stone', angle: 0, scale: 98, captionStyle: 'minimal' } },
      { label: '03 · Brand Identity', slug: 'brand-board', overrides: { ...base, slots: userAssets.length ? { ...activePage.slots } : { main: 'sample-brand', secondary: 'sample-brand-back', tertiary: 'sample-poster', quaternary: 'sample-web' }, templateId: 'brand-sheet', finish: 'ivory', backdrop: 'palette-gradient', angle: 0, scale: 98, captionStyle: 'corner', captionPos: 'corner' } },
      { label: '04 · 4-Up Posts Grid', slug: 'grid-4up', overrides: { ...base, templateId: 'grid-4up', finish: 'ivory', backdrop: 'alabaster', angle: 0, scale: 96, showGridNumbers: true, captionStyle: 'minimal' } },
    ];
  }, [activePage, activeAsset, assets, packMode]);

  useEffect(() => {
    saveBrandKits(brandKits);
  }, [brandKits]);

  const handleSaveBrandKit = useCallback(() => {
    const kit = createBrandKitFromPage(activePage, activePage.captionTitle || `Brand Kit ${brandKits.length + 1}`);
    setBrandKits((prev) => [...prev, kit]);
    showToast(`Saved Brand Kit "${kit.name}"`);
    return kit.id;
  }, [activePage, brandKits.length, showToast]);

  const handleUpdateBrandKit = useCallback((kitId, patch) => {
    setBrandKits((prev) => prev.map((k) => (k.id === kitId ? { ...k, ...patch } : k)));
  }, []);

  const handleDeleteBrandKit = useCallback((kitId) => {
    setBrandKits((prev) => (prev.length <= 1 ? prev : prev.filter((k) => k.id !== kitId)));
    showToast('Deleted Brand Kit');
  }, [showToast]);

  const applyKitToPage = useCallback((p, kit, includeLogo) => {
    const cleanHandle = (kit.handle || '').replace(/^@/, '');
    const nextMeta = { ...(p.slotMeta || {}) };
    const tpl = Templates.getById(p.templateId);
    tpl.slots.forEach((s) => {
      nextMeta[s.id] = { ...(nextMeta[s.id] || {}), ...(cleanHandle ? { handle: cleanHandle } : {}) };
    });
    let nextOverlays = [...(p.overlays || [])];
    if (includeLogo && kit.logoAssetId) {
      const existingIdx = nextOverlays.findIndex((o) => o.brandKitLogo);
      const wmItem = {
        id: existingIdx >= 0 ? nextOverlays[existingIdx].id : `ov-logo-${Date.now()}-${Math.floor(Math.random() * 999)}`,
        type: 'watermark',
        brandKitLogo: true,
        assetId: kit.logoAssetId,
        fit: 'contain',
        x: 0.9,
        y: 0.1,
        w: 0.11,
        h: 0.11,
        rotation: 0,
        radius: 8,
        opacity: 88,
        shadow: 0,
        locked: false,
      };
      if (existingIdx >= 0) nextOverlays[existingIdx] = wmItem;
      else nextOverlays.push(wmItem);
    }
    return {
      ...p,
      palette: kit.colors?.length >= 5 ? [...kit.colors.slice(0, 5)] : p.palette,
      captionTitle: kit.name || p.captionTitle,
      captionFont: kit.captionFont || kit.font || p.captionFont,
      captionStyle: kit.captionStyle || p.captionStyle,
      captionPos: kit.captionPos || p.captionPos,
      captionWeight: kit.captionWeight ?? p.captionWeight,
      captionTracking: kit.captionTracking ?? p.captionTracking,
      captionAlign: kit.captionAlign || p.captionAlign,
      captionBg: kit.captionBg || p.captionBg,
      captionBgColor: kit.captionBgColor !== undefined ? kit.captionBgColor : p.captionBgColor,
      captionColor: kit.captionColor !== undefined ? kit.captionColor : p.captionColor,
      slotMeta: nextMeta,
      overlays: nextOverlays,
    };
  }, []);

  const handleApplyBrandKit = useCallback((kit, applyAllPages, includeLogo) => {
    if (!kit) return;
    if (applyAllPages) {
      setPages((prev) => prev.map((p) => applyKitToPage(p, kit, includeLogo)));
      showToast(`Applied "${kit.name}" to all ${pages.length} pages`, 3600, { label: 'Undo', onClick: handleUndo });
    } else {
      updateActivePage((p) => applyKitToPage(p, kit, includeLogo));
      showToast(`Applied "${kit.name}" to Page ${activePageIndex + 1}`, 3200, { label: 'Undo', onClick: handleUndo });
    }
  }, [activePageIndex, applyKitToPage, handleUndo, pages.length, showToast, updateActivePage]);

  const handleApplyStyleToAll = useCallback((mode = 'background') => {
    if (pages.length <= 1) {
      showToast('Add another page first to apply across deck');
      return;
    }
    const src = activePage;
    setPages((prev) => prev.map((p, idx) => {
      if (idx === activePageIndex) return p;
      const bgPatch = {
        backdrop: src.backdrop,
        customBgColor: src.customBgColor,
        customBgColor2: src.customBgColor2,
        customBgGradient: src.customBgGradient,
        gradientType: src.gradientType,
        gradientAngle: src.gradientAngle,
        bgPattern: src.bgPattern,
        gobo: src.gobo,
        grain: src.grain,
        vignette: src.vignette,
        palette: src.palette ? [...src.palette] : p.palette,
      };
      if (mode !== 'full') return { ...p, ...bgPatch };
      return {
        ...p,
        ...bgPatch,
        finish: src.finish,
        shadow: src.shadow,
        shadowStyle: src.shadowStyle,
        shadowColor: src.shadowColor,
        shadowAngle: src.shadowAngle,
        radius: src.radius,
        captionStyle: src.captionStyle,
        captionFont: src.captionFont,
        captionWeight: src.captionWeight,
        captionPos: src.captionPos,
        captionBg: src.captionBg,
        captionBgColor: src.captionBgColor,
        captionColor: src.captionColor,
        captionTracking: src.captionTracking,
        captionAlign: src.captionAlign,
      };
    }));
    showToast(
      mode === 'full'
        ? `Applied full style to all ${pages.length} pages`
        : `Applied background to all ${pages.length} pages`,
      3800,
      { label: 'Undo', onClick: handleUndo },
    );
  }, [activePage, activePageIndex, handleUndo, pages.length, showToast]);

  const autoDesignPlan = useMemo(() => {
    if (!autoDesignOpen) return { proposedPage: null, changes: [] };
    const bestTplId = analysis?.recommendedTemplates?.[0] || activePage.templateId || 'macbook';
    const bestTpl = Templates.getById(bestTplId);
    const bestRatio = analysis?.recommendedRatio || activePage.ratio || '16:9';
    const bestPal = getPaletteForAsset(activeAsset) || activePage.palette;
    const isStoryTarget = bestTplId === 'ig-story';
    const storySafe = isStoryTarget && Boolean(analysis?.storyCollision?.risk && analysis.storyCollision.risk !== 'none');
    const bestFit = analysis?.recommendedFit || (isStoryTarget ? 'cover' : 'smart');

    const proposedPage = {
      ...activePage,
      templateId: bestTplId,
      ratio: bestRatio,
      scale: bestTpl.defaultScale,
      angle: bestTpl.defaultAngle,
      backdrop: 'smart-mesh',
      gobo: 'none',
      grain: 10,
      vignette: 10,
      showCaption: true,
      showPaletteChips: true,
      palette: bestPal,
      storySafeFit: storySafe,
      slotMedia: {
        ...activePage.slotMedia,
        [activePage.activeSlot]: {
          ...DEFAULT_SLOT_MEDIA(),
          ...(activePage.slotMedia?.[activePage.activeSlot] || {}),
          fit: bestFit,
        },
      },
    };

    const changes = [];
    if (bestTplId !== activePage.templateId) {
      changes.push({ label: 'Layout', value: `${Templates.getById(activePage.templateId).name} → ${bestTpl.name}` });
    }
    if (bestRatio !== activePage.ratio) {
      changes.push({ label: 'Canvas Size', value: `${activePage.ratio} → ${bestRatio}` });
    }
    if (activePage.backdrop !== 'smart-mesh') {
      changes.push({ label: 'Backdrop', value: `${activePage.backdrop} → Smart Asset Mesh` });
    }
    const curFit = activePage.slotMedia?.[activePage.activeSlot]?.fit || 'cover';
    if (storySafe && !activePage.storySafeFit) {
      changes.push({ label: 'Story Safe Fit', value: 'Enabled to avoid header/reply overlap' });
    } else if (bestFit !== curFit) {
      changes.push({ label: 'Image Fit', value: `${curFit} → ${bestFit}` });
    }
    if (!activePage.showCaption) {
      changes.push({ label: 'Caption', value: 'Show title & auto-extracted palette chips' });
    }
    if (activePage.gobo !== 'none' || activePage.grain !== 10 || activePage.vignette !== 10) {
      changes.push({ label: 'Finish', value: 'Clean light, 10% grain & subtle vignette' });
    }
    return { proposedPage, changes };
  }, [autoDesignOpen, activePage, activeAsset, analysis]);

  const handleApplyAutoDesign = useCallback(() => {
    if (!autoDesignPlan.proposedPage) return;
    const proposed = autoDesignPlan.proposedPage;
    setPages((prev) => prev.map((p, i) => (i === activePageIndex ? proposed : p)));
    setAutoDesignOpen(false);
    showToast(
      `Applied Auto design · ${Templates.getById(proposed.templateId).name}`,
      4200,
      { label: 'Undo', onClick: handleUndo },
    );
  }, [activePageIndex, autoDesignPlan.proposedPage, handleUndo, showToast]);

  const handleExportSelectedPages = useCallback(async (chosenPages, format, scale) => {
    if (!chosenPages?.length) return;
    setExportBatchOpen(false);
    if (format === 'pdf') {
      await exportPagesToPDF(chosenPages, `${projectTitle}-selected-${chosenPages.length}p`);
      return;
    }
    const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
    const ext = format === 'jpeg' ? 'jpg' : format;
    const base = sanitizeFilename(projectTitle);
    showToast(`Exporting ${chosenPages.length} ${ext.toUpperCase()} file(s)…`, 4000);
    for (let i = 0; i < chosenPages.length; i++) {
      const pg = chosenPages[i];
      const off = document.createElement('canvas');
      const { images, cleanup } = await getResolvedImagesForExport(pg, assets);
      try {
        Renderer.render(off, { ...pg, showGuides: false, selectedOverlayId: null, selectedElementId: null }, images, { scale, isExport: true });
      } finally {
        cleanup();
      }
      const r = getRatioSpec(pg);
      const fname = `${base}-${sanitizeFilename(pg.name || `page-${i + 1}`)}-${r.width * scale}x${r.height * scale}.${ext}`;
      await new Promise((resolve) => {
        off.toBlob((blob) => {
          if (blob) triggerDownload(blob, fname);
          setTimeout(resolve, 220);
        }, mime, format === 'png' ? undefined : 0.94);
      });
    }
    showToast(`Exported ${chosenPages.length} selected ${ext.toUpperCase()} file(s)`);
  }, [assets, exportPagesToPDF, projectTitle, showToast]);

  const handleSaveProject = useCallback(async () => {
    try {
      showToast('Packing project file…', 3000);
      const userAssets = [];
      for (const a of assets.filter((x) => !x.isSample)) {
        const origBlob = originalBlobStore.get(a.id);
        if (!origBlob) continue;
        const dataUrl = await blobToDataUrl(origBlob);
        userAssets.push({
          id: a.id,
          name: a.name,
          subtitle: a.subtitle,
          isSample: false,
          isSvg: Boolean(a.isSvg),
          mimeType: a.mimeType || origBlob.type || 'image/png',
          origWidth: a.origWidth || 0,
          origHeight: a.origHeight || 0,
          fileSize: a.fileSize || origBlob.size || 0,
          suggestedTitle: a.suggestedTitle || a.name,
          suggestedSubtitle: a.suggestedSubtitle || 'Brand & Design Showcase',
          src: dataUrl,
        });
      }
      const blob = new Blob([JSON.stringify({
        app: 'STAGE', version: 5, exportedAt: new Date().toISOString(),
        projectTitle, appTheme, activePageIndex, pages, brandKits, userAssets,
      }, null, 2)], { type: 'application/json' });
      triggerDownload(blob, `${sanitizeFilename(projectTitle)}.stage.json`);
      showToast('Saved .stage.json project');
    } catch (err) {
      console.warn('Save project failed:', err);
      showToast('Could not save project file', 3800);
    }
  }, [activePageIndex, appTheme, assets, brandKits, pages, projectTitle, showToast]);

  const handleOpenProject = useCallback(async (file) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data.pages) || !data.pages.length) return showToast('Invalid project file');

      const imported = [];
      const failed = [];
      if (Array.isArray(data.userAssets) && data.userAssets.length) {
        setUploadProgress({ done: 0, total: data.userAssets.length, failed: 0 });
        for (let i = 0; i < data.userAssets.length; i++) {
          const oldA = data.userAssets[i];
          if (!oldA?.id || !oldA?.src) continue;
          try {
            const blob = oldA.src.startsWith('data:')
              ? await dataUrlToBlob(oldA.src)
              : await (await fetch(oldA.src)).blob();
            const f = new File([blob], oldA.name || 'design', { type: oldA.mimeType || blob.type || 'image/png' });
            const { asset } = await processUploadedFile(f, oldA.id);
            asset.name = oldA.name || asset.name;
            asset.subtitle = oldA.subtitle || asset.subtitle;
            asset.suggestedTitle = oldA.suggestedTitle || asset.suggestedTitle;
            asset.suggestedSubtitle = oldA.suggestedSubtitle || asset.suggestedSubtitle;
            const rec = buildAssetRecordForDb(asset);
            if (rec) {
              try {
                await saveAssetRecord(rec);
              } catch (err) {
                const label = isStorageQuotaError(err) ? 'Quota full' : 'Save failed';
                storageErrorRef.current = label;
                setAutosaveStatus(label);
              }
            }
            imported.push(asset);
          } catch (err) {
            failed.push(oldA.name || oldA.id);
            console.warn('Could not import project asset', oldA.id, err);
          }
          setUploadProgress({ done: i + 1, total: data.userAssets.length, failed: failed.length });
          await new Promise((r) => setTimeout(r, 0));
        }
        setUploadProgress(null);
      }

      const keepIds = new Set(imported.map((a) => a.id));
      const pruneKeepIds = new Set([...keepIds, ...Samples.designs.map((s) => s.id)]);
      clearUnusedAssetRecords(keepIds).catch(() => {});

      setAssets([...imported, ...Samples.designs]);
      if (Array.isArray(data.brandKits) && data.brandKits.length) {
        setBrandKits(data.brandKits);
      }
      setPages(data.pages.map((p) => createPageSnapshot(migrateLegacyPage(p))));
      setActivePageIndex(Math.max(0, Math.min(data.pages.length - 1, data.activePageIndex || 0)));
      if (data.projectTitle) setProjectTitle(data.projectTitle);
      if (data.appTheme) setAppTheme(data.appTheme);
      setTimeout(() => pruneUnusedAssets(pruneKeepIds), 0);
      setRenderTick((t) => t + 1);
      showToast(failed.length
        ? `Opened project (${failed.length} asset(s) failed to load)`
        : `Opened ${data.pages.length}-page project`);
    } catch {
      setUploadProgress(null);
      showToast('Could not read project file');
    }
  }, [showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') {
        setPopoverOpen(false);
        setPackOpen(false);
        setExportBatchOpen(false);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !inInput && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !inInput && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        exportRender('png', 2);
        return;
      }
      if (inInput) return;

      const hasOv = Boolean(activePage.selectedOverlayId && (activePage.overlays || []).some((o) => o.id === activePage.selectedOverlayId));
      if (!hasOv) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        handleOverlayAction('dup');
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleOverlayAction('del');
        return;
      }
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 0.025 : 0.005;
        const dx = e.key === 'ArrowLeft' ? -step : (e.key === 'ArrowRight' ? step : 0);
        const dy = e.key === 'ArrowUp' ? -step : (e.key === 'ArrowDown' ? step : 0);
        const item = (activePage.overlays || []).find((it) => it.id === activePage.selectedOverlayId);
        if (!item) return;
        if (item.locked) {
          showToast('Item is locked — unlock first');
          return;
        }
        handleOverlayChange({
          x: Math.max(0.02, Math.min(0.98, (item.x ?? 0.5) + dx)),
          y: Math.max(0.02, Math.min(0.98, (item.y ?? 0.5) + dy)),
        }, true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [
    activePage,
    exportRender,
    handleBoardAction,
    handleElementChange,
    handleOverlayAction,
    handleOverlayChange,
    handleRedo,
    handleUndo,
    showToast,
  ]);

  return (
    <div className="app-shell" id="app-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          handleUploadedFiles(e.target.files, uploadTargetSlotRef.current);
          uploadTargetSlotRef.current = null;
          e.target.value = '';
        }}
      />

      <Topbar
        projectTitle={projectTitle}
        onTitleChange={setProjectTitle}
        activePage={activePage}
        pageCount={pages.length}
        canUndo={undoCount > 1}
        canRedo={redoCount > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onToggleTheme={() => setAppTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onReset={() => {
          const tpl = Templates.getById(activePage.templateId);
          updateActivePage((p) => ({
            ...p,
            sceneX: 0, sceneY: 0, hideBaseScene: false, slotStyle: {},
            scale: tpl.defaultScale, angle: tpl.defaultAngle, shadow: 68, shadowStyle: 'ambient', shadowColor: '#0a0908', shadowAngle: 135,
            radius: 16, grain: 12, vignette: 18, gobo: 'none', bgPattern: 'none', gradientType: 'linear', gradientAngle: 135,
            showGuides: false, borderWidth: 0, slotMedia: { ...p.slotMedia, [p.activeSlot]: DEFAULT_SLOT_MEDIA() },
          }));
          showToast('Page reset to defaults');
        }}
        onRatioChange={(ratio) => patchActivePage({ ratio })}
        onCustomSize={(w, h) => {
          patchActivePage({ ratio: 'custom', customWidth: w, customHeight: h });
          showToast(`Custom size set to ${w} × ${h}px`);
        }}
        onCopy={handleCopy}
        onExportPDF={() => exportPagesToPDF(pages, projectTitle)}
        onOpenBatchExport={() => setExportBatchOpen(true)}
        onOpenPack={(mode) => { setPackMode(mode); setPackOpen(true); }}
        onExportRender={exportRender}
        onSaveProject={handleSaveProject}
        onOpenProjectFile={handleOpenProject}
      />

      <main className="workspace">
        <LeftRail
          assets={assets}
          activeAssetId={activeAssetId}
          activePage={activePage}
          analysis={analysis}
          category={category}
          onCategoryChange={setCategory}
          onUploadClick={() => { uploadTargetSlotRef.current = null; fileInputRef.current?.click(); }}
          onDropFiles={(files) => handleUploadedFiles(files)}
          onSelectAsset={handleAssignAsset}
          onRemoveAsset={handleRemoveAsset}
          onSelectTemplate={applyTemplate}
          onFixCrop={() => { handleMediaChange({ fit: 'smart' }); showToast('Switched to Smart Fit'); }}
          onOpenQuickStart={() => {
            setQuickStartAsset(activeAsset);
            setQuickStartPalette(activePage.palette);
            setQuickStartOpen(true);
          }}
        />

        <StageViewport
          pages={pages}
          activePage={activePage}
          activePageIndex={activePageIndex}
          assets={assets}
          isDraft={isDraft}
          renderTick={renderTick}
          autosaveStatus={autosaveStatus}
          popoverOpen={popoverOpen}
          popoverPos={popoverPos}
          onActivatePage={(idx) => {
            if (idx !== activePageIndex) setPopoverOpen(false);
            setActivePageIndex(idx);
          }}
          onAddPage={handleAddPage}
          onMovePage={handleMovePage}
          onDuplicatePage={handleDuplicatePage}
          onDeletePage={handleDeletePage}
          onDropFiles={(files) => handleUploadedFiles(files, activePage.activeSlot)}
          onOpenPopover={(pgIdx, slotId, pos) => {
            setActivePageIndex(pgIdx);
            if (slotId) setPages((prev) => prev.map((p, i) => (i === pgIdx ? { ...p, activeSlot: slotId } : p)));
            setPopoverPos(pos);
            setPopoverOpen(true);
          }}
          onClosePopover={() => setPopoverOpen(false)}
          onAddOverlay={handleAddOverlay}
          onSelectOverlay={handleSelectOverlay}
          onUpdateOverlay={handleUpdateOverlay}
          onOverlayAction={handleOverlayAction}
          onDuplicateSlot={(slotId, slotBox) => {
            updateActivePage((p) => {
              const assetId = p.slots?.[slotId] || p.slots?.main || 'sample-web';
              const isStory = p.templateId === 'ig-story';
              const frame = p.slotFrames?.[slotId] || (p.templateId === 'ig-carousel' || p.templateId === 'ig-post' ? 'ig-post' : (p.templateId === 'iphone' || isStory ? 'phone' : (p.templateId === 'browser' ? 'browser' : (p.templateId === 'poster' ? 'poster' : (p.gridFrame || 'card')))));
              const cs = p.slotStyle?.[slotId] || {};
              const srcMedia = { ...DEFAULT_SLOT_MEDIA(), ...(p.slotMedia?.[slotId] || {}) };
              const srcMeta = p.slotMeta?.[slotId] ? { ...p.slotMeta[slotId] } : null;
              const baseItem = createOverlayItem(frame, assets, p.palette, (p.overlays || []).length);
              const w = slotBox?.w && slotBox.w > 0.02 ? slotBox.w : baseItem.w;
              const h = slotBox?.h && slotBox.h > 0.02 ? slotBox.h : baseItem.h;
              const placeRight = slotBox ? (slotBox.x + w + 0.04) : 0.54;
              const maxCenterX = Math.max(0.5, 0.98 - w / 2);
              const minCenterX = Math.min(0.5, 0.02 + w / 2);
              const rawX = slotBox
                ? (placeRight <= maxCenterX ? placeRight : Math.max(minCenterX, slotBox.x + 0.04))
                : Math.min(0.88, (baseItem.x ?? 0.5) + 0.04);
              const nextX = Math.max(minCenterX, Math.min(maxCenterX, rawX));
              const nextY = slotBox ? slotBox.y : Math.min(0.88, (baseItem.y ?? 0.5) + 0.04);
              const exactRot = Number.isFinite(slotBox?.rotation)
                ? slotBox.rotation
                : (cs.tilt ?? (p.templateId === 'ig-story' || p.templateId === 'iphone' || p.templateId === 'macbook' ? (p.angle || 0) : 0));
              const dupCard = {
                ...baseItem,
                assetId,
                w,
                h,
                x: nextX,
                y: nextY,
                fit: srcMedia.fit,
                media: srcMedia,
                ...(srcMeta ? { meta: srcMeta } : {}),
                ...(isStory ? {
                  storyChrome: p.storyChrome || 'full',
                  storySafeFit: Boolean(p.storySafeFit),
                  deviceStyle: p.deviceStyle || 'phone',
                } : {}),
                rotation: exactRot,
                radius: cs.radius ?? p.radius ?? 14,
                shadow: cs.shadow ?? p.shadow ?? 68,
                borderWidth: cs.borderWidth ?? p.borderWidth ?? 0,
                ...(cs.borderColor ? { borderColor: cs.borderColor } : {}),
              };
              return { ...p, overlays: [...(p.overlays || []), dupCard], selectedOverlayId: dupCard.id };
            });
            showToast('Duplicated 1:1 copy');
          }}
          onMoveScene={handleMoveScene}
          onMoveSlotCard={handleMoveSlotCard}
          onBoardDragEnd={() => setIsDraft(false)}
          onOpenAutoDesign={() => setAutoDesignOpen(true)}
          storyCollisionActive={Boolean(
            activePage.templateId === 'ig-story'
            && (activePage.storyChrome || 'full') !== 'off'
            && !activePage.storySafeFit
            && activePage.slotMedia?.[activePage.activeSlot]?.fit !== 'safe'
            && analysis?.storyCollision?.risk
            && analysis.storyCollision.risk !== 'none'
          )}
          onFixStoryClick={() => setRequestedInspectorTab('image')}
          onUploadForActiveSlot={() => {
            uploadTargetSlotRef.current = activePage.activeSlot;
            fileInputRef.current?.click();
          }}
          onAssignAssetToActive={handleAssignAsset}
          onMediaChange={handleMediaChange}
          onResetMedia={() => {
            updateActivePage((p) => {
              if (p.selectedOverlayId) {
                const sel = (p.overlays || []).find((o) => o.id === p.selectedOverlayId);
                if (sel && (sel.type === 'image' || sel.type === 'watermark')) {
                  return { ...p, overlays: p.overlays.map((o) => (o.id === sel.id ? { ...o, fit: 'cover', media: DEFAULT_SLOT_MEDIA() } : o)) };
                }
              }
              return { ...p, slotMedia: { ...p.slotMedia, [p.activeSlot]: DEFAULT_SLOT_MEDIA() } };
            });
            showToast('Image adjustments reset');
          }}
          onRotate={() => {
            const cur = activeSelOv && (activeSelOv.type === 'image' || activeSelOv.type === 'watermark')
              ? (activeSelOv.media || {})
              : (activePage.slotMedia[activePage.activeSlot] || {});
            handleMediaChange({ rotate: (((cur.rotate || 0) + 90) % 360) });
          }}
          onFlipH={() => {
            const cur = activeSelOv && (activeSelOv.type === 'image' || activeSelOv.type === 'watermark')
              ? (activeSelOv.media || {})
              : (activePage.slotMedia[activePage.activeSlot] || {});
            handleMediaChange({ flipH: !cur.flipH });
          }}
          onFlipV={() => {
            const cur = activeSelOv && (activeSelOv.type === 'image' || activeSelOv.type === 'watermark')
              ? (activeSelOv.media || {})
              : (activePage.slotMedia[activePage.activeSlot] || {});
            handleMediaChange({ flipV: !cur.flipV });
          }}
          onFrameChange={(frame) => {
            updateActivePage((p) => {
              if (p.selectedOverlayId) {
                const sel = (p.overlays || []).find((o) => o.id === p.selectedOverlayId);
                if (sel && sel.type === 'image') {
                  return { ...p, overlays: p.overlays.map((o) => (o.id === sel.id ? { ...o, frame } : o)) };
                }
              }
              return { ...p, slotFrames: { ...(p.slotFrames || {}), [p.activeSlot]: frame } };
            });
          }}
          onIGMetaChange={handleIGMetaChange}
          onStoryPropsChange={handleStoryPropsChange}
          onSlotStyleChange={handleSlotStyleChange}
          onResetSlotStyle={handleResetSlotStyle}
          onBoardAction={handleBoardAction}
          scrollTargetId={scrollTargetId}
          onScrollHandled={() => setScrollTargetId(null)}
        />

        <RightInspector
          activePage={activePage}
          pageCount={pages.length}
          assets={assets}
          analysis={analysis}
          brandKits={brandKits}
          requestedTab={requestedInspectorTab}
          onRequestedTabHandled={() => setRequestedInspectorTab(null)}
          onSaveBrandKit={handleSaveBrandKit}
          onUpdateBrandKit={handleUpdateBrandKit}
          onDeleteBrandKit={handleDeleteBrandKit}
          onApplyBrandKit={handleApplyBrandKit}
          onApplyStyleToAll={handleApplyStyleToAll}
          onCustomSize={(w, h) => {
            patchActivePage({ ratio: 'custom', customWidth: w, customHeight: h });
            showToast(`Custom size set to ${w} × ${h}px`);
          }}
          onPatchPage={patchActivePage}
          onApplyPreset={(pr) => {
            patchActivePage({
              backdrop: pr.backdrop, finish: pr.finish, shadow: pr.shadow, radius: pr.radius,
              grain: pr.grain, vignette: pr.vignette, gobo: pr.gobo, bgPattern: pr.pattern,
              borderWidth: pr.borderWidth, borderColor: pr.borderColor,
            });
            showToast(`Applied ${pr.label}`);
          }}
          onMediaChange={handleMediaChange}
          onResetMedia={() => {
            updateActivePage((p) => {
              if (p.selectedOverlayId) {
                const sel = (p.overlays || []).find((o) => o.id === p.selectedOverlayId);
                if (sel && (sel.type === 'image' || sel.type === 'watermark')) {
                  return { ...p, overlays: p.overlays.map((o) => (o.id === sel.id ? { ...o, fit: 'cover', media: DEFAULT_SLOT_MEDIA() } : o)) };
                }
              }
              return { ...p, slotMedia: { ...p.slotMedia, [p.activeSlot]: DEFAULT_SLOT_MEDIA() } };
            });
            showToast('Image adjustments reset');
          }}
          onRotate={() => {
            const cur = activeSelOv && (activeSelOv.type === 'image' || activeSelOv.type === 'watermark')
              ? (activeSelOv.media || {})
              : (activePage.slotMedia[activePage.activeSlot] || {});
            handleMediaChange({ rotate: (((cur.rotate || 0) + 90) % 360) });
          }}
          onFlipH={() => {
            const cur = activeSelOv && (activeSelOv.type === 'image' || activeSelOv.type === 'watermark')
              ? (activeSelOv.media || {})
              : (activePage.slotMedia[activePage.activeSlot] || {});
            handleMediaChange({ flipH: !cur.flipH });
          }}
          onFlipV={() => {
            const cur = activeSelOv && (activeSelOv.type === 'image' || activeSelOv.type === 'watermark')
              ? (activeSelOv.media || {})
              : (activePage.slotMedia[activePage.activeSlot] || {});
            handleMediaChange({ flipV: !cur.flipV });
          }}
          onIGMetaChange={handleIGMetaChange}
          onStoryPropsChange={handleStoryPropsChange}
          onSlotStyleChange={handleSlotStyleChange}
          onResetSlotStyle={handleResetSlotStyle}
          onElementChange={handleElementChange}
          onBoardAction={handleBoardAction}
          onAddOverlay={handleAddOverlay}
          onSelectOverlay={(ovId) => handleSelectOverlay(activePageIndex, ovId)}
          onOverlayChange={handleOverlayChange}
          onOverlayAction={handleOverlayAction}
          onAlignItems={handleAlignItems}
          onUploadBackdrop={async (file) => {
            try {
              const url = URL.createObjectURL(file);
              const img = await loadImage(url);
              if (!img) {
                URL.revokeObjectURL(url);
                showToast('Could not load backdrop image');
                return;
              }
              setCustomBackdropImg(img, url);
              patchActivePage({ backdrop: 'custom-image' });
              setRenderTick((t) => t + 1);
              showToast('Custom photo backdrop applied');
            } catch {
              showToast('Could not load backdrop image');
            }
          }}
          onPickPaletteColor={(hex) => patchActivePage({ customBgColor: hex, backdrop: 'custom-color' })}
        />
      </main>

      {(uploadProgress || toast) && (
        <div className="toast" id="toast" role="status" aria-live="polite">
          <span>
            {uploadProgress
              ? `Processing ${uploadProgress.done}/${uploadProgress.total}${uploadProgress.failed ? ` (${uploadProgress.failed} failed)` : ''}…`
              : toast}
          </span>
          {!uploadProgress && toastAction && (
            <button
              type="button"
              className="toast-action-btn"
              onClick={() => {
                const fn = toastAction.onClick;
                setToast(null);
                setToastAction(null);
                clearTimeout(toastTimerRef.current);
                fn?.();
              }}
            >
              {toastAction.label}
            </button>
          )}
        </div>
      )}

      <AutoDesignModal
        open={autoDesignOpen}
        currentPage={activePage}
        proposedPage={autoDesignPlan.proposedPage}
        changes={autoDesignPlan.changes}
        assets={assets}
        onApply={handleApplyAutoDesign}
        onClose={() => setAutoDesignOpen(false)}
      />

      <QuickStartModal
        open={quickStartOpen}
        activePage={activePage}
        asset={quickStartAsset || activeAsset}
        analysis={quickStartAsset ? getAnalysisForAsset(quickStartAsset) : analysis}
        assets={assets}
        palette={quickStartPalette || activePage.palette}
        onPick={(preset, previewPage) => {
          setPages((prev) => prev.map((p, i) => (i === activePageIndex ? { ...previewPage, id: p.id, name: p.name } : p)));
          showToast(
            `Applied ${preset.title}`,
            3600,
            { label: 'Undo', onClick: handleUndo },
          );
        }}
        onClose={() => setQuickStartOpen(false)}
      />

      <ExportModal
        open={exportBatchOpen}
        pages={pages}
        activePageIndex={activePageIndex}
        assets={assets}
        onClose={() => setExportBatchOpen(false)}
        onExportSelected={handleExportSelectedPages}
      />

      <PackModal
        open={packOpen}
        packMode={packMode}
        slides={packSlides}
        assets={assets}
        activePage={activePage}
        onModeChange={setPackMode}
        onClose={() => setPackOpen(false)}
        onDownloadPNGs={async () => {
          const baseName = sanitizeFilename(projectTitle);
          for (const s of packSlides) {
            const off = document.createElement('canvas');
            const { images, cleanup } = await getResolvedImagesForExport(s.overrides, assets);
            try {
              Renderer.render(off, s.overrides, images, { scale: 1, isExport: true });
            } finally {
              cleanup();
            }
            await new Promise((res) => off.toBlob((blob) => {
              if (blob) triggerDownload(blob, `${baseName}-${s.slug}.png`);
              setTimeout(res, 240);
            }, 'image/png'));
          }
          setPackOpen(false);
          showToast(`Downloaded ${packSlides.length} PNG assets`);
        }}
        onDownloadPDF={async () => {
          await exportPagesToPDF(packSlides, `${projectTitle}-${packMode}`);
          setPackOpen(false);
        }}
      />
    </div>
  );
}
