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
  sanitizeFilename,
  triggerDownload,
} from './state/studioTypes.js';
import {
  analysisCache,
  backdropImages,
  getAnalysisForAsset,
  getAssetById,
  getPaletteForAsset,
  getResolvedImages,
  imageCache,
  loadImage,
  paletteCache,
  setCustomBackdropImg,
} from './state/imageStore.js';
import Topbar from './components/Topbar.jsx';
import LeftRail from './components/LeftRail.jsx';
import StageViewport from './components/StageViewport.jsx';
import RightInspector from './components/RightInspector.jsx';
import PackModal from './components/PackModal.jsx';

export default function App() {
  const [pages, setPages] = useState(() => [createPageSnapshot({ name: 'Page 1' })]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [assets, setAssets] = useState(() => [...Samples.designs]);
  const [projectTitle, setProjectTitle] = useState('Brand Showcase 01');
  const [appTheme, setAppTheme] = useState('dark');
  const [category, setCategory] = useState('all');
  const [packOpen, setPackOpen] = useState(false);
  const [packMode, setPackMode] = useState('portfolio');
  const [renderTick, setRenderTick] = useState(0);
  const [isDraft, setIsDraft] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState('Saved');
  const [toast, setToast] = useState(null);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState({ left: 40, top: 40 });
  const [scrollTargetId, setScrollTargetId] = useState(null);
  const [userCaptionEdited, setUserCaptionEdited] = useState(false);

  const [undoCount, setUndoCount] = useState(0);
  const [redoCount, setRedoCount] = useState(0);
  const undoStackRef = useRef([]);
  const redoStackRef = useRef([]);
  const isRestoringRef = useRef(false);
  const historyTimerRef = useRef(null);
  const autosaveTimerRef = useRef(null);
  const draftTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const fileInputRef = useRef(null);
  const uploadTargetSlotRef = useRef(null);

  const activePage = pages[activePageIndex] || pages[0];

  const showToast = useCallback((msg, duration = 2200) => {
    setToast(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), duration);
  }, []);

  const markDraft = useCallback(() => {
    setIsDraft(true);
    clearTimeout(draftTimerRef.current);
    draftTimerRef.current = setTimeout(() => setIsDraft(false), 150);
  }, []);

  // Load samples, backdrops, fonts & autosave on mount
  useEffect(() => {
    let mounted = true;
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        if (data?.pages?.length) {
          if (Array.isArray(data.userAssets) && data.userAssets.length) {
            setAssets((prev) => {
              const merged = [...prev];
              data.userAssets.forEach((a) => {
                if (a?.id && a?.src && !merged.some((x) => x.id === a.id)) merged.unshift(a);
              });
              return merged;
            });
          }
          setPages(data.pages.map((p) => createPageSnapshot(p)));
          setActivePageIndex(Math.max(0, Math.min(data.pages.length - 1, data.activePageIndex || 0)));
          if (data.projectTitle) setProjectTitle(data.projectTitle);
          if (data.appTheme === 'light' || data.appTheme === 'dark') {
            setAppTheme(data.appTheme);
            document.documentElement.setAttribute('data-theme', data.appTheme);
          }
        }
      }
    } catch {
      // Ignore corrupt autosave
    }

    const loadAll = async () => {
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
    loadAll();
    return () => { mounted = false; };
  }, []);

  // Push history & autosave whenever pages/activePageIndex/projectTitle change
  useEffect(() => {
    if (isRestoringRef.current) return;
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
    }, 280);

    clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      try {
        const lightAssets = assets.filter((a) => !a.isSample && (a.src || '').length < 350000).slice(0, 6);
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
          v: 4, projectTitle, appTheme, activePageIndex, pages, userAssets: lightAssets,
        }));
        setAutosaveStatus('Saved');
      } catch {
        setAutosaveStatus('Memory full');
      }
    }, 550);
  }, [pages, activePageIndex, projectTitle, appTheme, assets]);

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
  const activeSelEl = useMemo(() => {
    if (activePage.templateId !== 'free-board') return null;
    return (activePage.elements || []).find((e) => e.id === activePage.selectedElementId) || null;
  }, [activePage]);

  const activeAssetId = activeSelEl && activeSelEl.type === 'image'
    ? activeSelEl.assetId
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
        finish: tpl.defaultFinish,
        backdrop: tpl.defaultBackdrop,
        angle: tpl.defaultAngle,
        scale: tpl.defaultScale,
        activeSlot: tpl.slots[0].id,
        slotFrames: {},
        deviceStyle: nextDevice,
        slots: nextSlots,
        palette: nextPal,
        elements: tpl.isBoard && (!p.elements || !p.elements.length) ? defaultBoardElements() : p.elements,
        selectedElementId: tpl.isBoard && (!p.elements || !p.elements.length) ? 'el-1' : p.selectedElementId,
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
        if (p.templateId === 'free-board') {
          const sel = (p.elements || []).find((e) => e.id === p.selectedElementId);
          if (sel && sel.type === 'image') {
            return {
              ...p,
              palette: pal || p.palette,
              elements: p.elements.map((e) => (e.id === sel.id ? { ...e, assetId } : e)),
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
    analysisCache.delete(assetId);
    paletteCache.delete(assetId);
    setAssets((prev) => {
      const next = prev.filter((a) => a.id !== assetId);
      const fallback = next[0]?.id || 'sample-web';
      setPages((pgs) => pgs.map((p) => {
        const nextSlots = { ...p.slots };
        ALL_SLOT_KEYS.forEach((k) => { if (nextSlots[k] === assetId) nextSlots[k] = fallback; });
        return { ...p, slots: nextSlots };
      }));
      return next;
    });
  }, []);

  const handleUploadedFiles = useCallback(async (fileList, targetSlot = null) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) {
      showToast('Please select image files (PNG, JPG, SVG, WebP).');
      return;
    }
    const loaded = await Promise.all(files.map((file, i) => new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const src = ev.target.result;
        const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim() || 'Design';
        const asset = {
          id: `upload-${Date.now()}-${i}`,
          name: cleanName.slice(0, 14),
          subtitle: 'Uploaded Design',
          src,
          isSample: false,
          suggestedTitle: cleanName,
          suggestedSubtitle: 'Brand & Design Showcase',
        };
        await loadImage(src);
        resolve(asset);
      };
      reader.readAsDataURL(file);
    })));
    setAssets((prev) => [...loaded, ...prev]);
    const first = loaded[0];
    const pa = first ? getAnalysisForAsset(first) : null;
    const pal = first ? getPaletteForAsset(first) : null;
    updateActivePage((p) => {
      const tpl = Templates.getById(p.templateId);
      if (tpl.isBoard) {
        const added = loaded.map((asset, idx) => ({
          id: `el-${Date.now()}-${idx}`, type: 'image', frame: 'card', assetId: asset.id,
          x: 0.45 + (idx % 4) * 0.04, y: 0.45 + (idx % 4) * 0.04, w: 0.34, h: 0.4,
          rotation: 0, radius: 14, shadow: 76, opacity: 100, borderWidth: 0, fit: 'cover',
        }));
        return {
          ...p,
          elements: [...(p.elements || []), ...added],
          selectedElementId: added[added.length - 1].id,
          palette: pal || p.palette,
          captionTitle: first?.suggestedTitle || p.captionTitle,
          captionSubtitle: first?.suggestedSubtitle || p.captionSubtitle,
        };
      }
      const nextSlots = { ...p.slots };
      const nextMedia = { ...p.slotMedia };
      loaded.forEach((asset, idx) => {
        const slotId = idx === 0 && targetSlot ? targetSlot : (tpl.slots[idx]?.id || p.activeSlot);
        nextSlots[slotId] = asset.id;
        const a = getAnalysisForAsset(asset);
        nextMedia[slotId] = { ...DEFAULT_SLOT_MEDIA(), fit: a?.recommendedFit || 'cover' };
      });
      return {
        ...p,
        slots: nextSlots,
        slotMedia: nextMedia,
        palette: pal || p.palette,
        captionTitle: first?.suggestedTitle || p.captionTitle,
        captionSubtitle: first?.suggestedSubtitle || p.captionSubtitle,
      };
    });
    setRenderTick((t) => t + 1);
    showToast(pa ? `Detected ${pa.typeLabel} (${pa.width}×${pa.height})` : `Added ${loaded.length} design(s)`);
  }, [showToast, updateActivePage]);

  // Page management
  const handleAddPage = useCallback((starterId = null) => {
    const nextNum = pages.length + 1;
    const tplCycle = ['grid-4up', 'ig-carousel', 'ig-story', 'free-board', 'brand-sheet'];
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

  // Image, IG meta & board element helpers
  const handleMediaChange = useCallback((patch, draft = false) => {
    updateActivePage((p) => {
      if (p.templateId === 'free-board' && patch.fit) {
        return {
          ...p,
          elements: (p.elements || []).map((e) => (e.id === p.selectedElementId ? { ...e, fit: patch.fit } : e)),
        };
      }
      const cur = { ...DEFAULT_SLOT_MEDIA(), ...(p.slotMedia[p.activeSlot] || {}) };
      return { ...p, slotMedia: { ...p.slotMedia, [p.activeSlot]: { ...cur, ...patch } } };
    }, draft);
  }, [updateActivePage]);

  const handleIGMetaChange = useCallback((patch, draft = false) => {
    updateActivePage((p) => {
      const cur = p.slotMeta?.[p.activeSlot] || {};
      return { ...p, slotMeta: { ...(p.slotMeta || {}), [p.activeSlot]: { ...cur, ...patch } } };
    }, draft);
  }, [updateActivePage]);

  const handleElementChange = useCallback((patch, draft = false) => {
    updateActivePage((p) => ({
      ...p,
      elements: (p.elements || []).map((e) => (e.id === p.selectedElementId ? { ...e, ...patch } : e)),
    }), draft);
  }, [updateActivePage]);

  const handleBoardAction = useCallback((action) => {
    updateActivePage((p) => {
      const els = [...(p.elements || [])];
      const idx = els.findIndex((e) => e.id === p.selectedElementId);
      if (idx === -1) return p;
      if (action === 'back' && idx > 0) {
        const [item] = els.splice(idx, 1);
        els.splice(idx - 1, 0, item);
        return { ...p, elements: els };
      }
      if (action === 'front' && idx < els.length - 1) {
        const [item] = els.splice(idx, 1);
        els.splice(idx + 1, 0, item);
        return { ...p, elements: els };
      }
      if (action === 'dup') {
        const src = els[idx];
        const copy = { ...JSON.parse(JSON.stringify(src)), id: `el-${Date.now()}`, x: Math.min(0.9, src.x + 0.04), y: Math.min(0.9, src.y + 0.04) };
        els.push(copy);
        return { ...p, elements: els, selectedElementId: copy.id };
      }
      if (action === 'del') {
        els.splice(idx, 1);
        setPopoverOpen(false);
        return { ...p, elements: els, selectedElementId: els[els.length - 1]?.id || null };
      }
      return p;
    });
  }, [updateActivePage]);

  const handleAddBoardElement = useCallback((kind) => {
    const id = `el-${Date.now()}`;
    updateActivePage((p) => {
      const els = [...(p.elements || [])];
      const offset = ((els.length % 5) - 2) * 0.04;
      const defAsset = assets[els.length % assets.length]?.id || 'sample-poster';
      let item;
      if (kind === 'text') {
        item = { id, type: 'text', text: 'New Headline', font: 'serif', fontSize: 44, color: Palette.isLightColor(p.customBgColor || '#e9e3d8') ? '#181715' : '#f3f2ee', align: 'center', x: 0.5 + offset, y: 0.5 + offset, w: 0.42, h: 0.12, rotation: 0, opacity: 100 };
      } else if (kind === 'palette') {
        item = { id, type: 'palette', x: 0.5, y: 0.84, w: 0.44, h: 0.12, rotation: 0, radius: 12, shadow: 55, opacity: 100 };
      } else if (kind === 'phone') {
        item = { id, type: 'image', frame: 'phone', assetId: defAsset, x: 0.5 + offset, y: 0.5 + offset, w: 0.2, h: 0.62, rotation: 0, radius: 18, shadow: 85, opacity: 100, borderWidth: 0, fit: 'cover' };
      } else {
        item = { id, type: 'image', frame: kind, assetId: defAsset, x: 0.5 + offset, y: 0.5 + offset, w: kind === 'ig-post' ? 0.28 : 0.34, h: kind === 'ig-post' ? 0.48 : 0.42, rotation: 0, radius: 14, shadow: 75, opacity: 100, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)', fit: 'cover' };
      }
      return { ...p, elements: [...els, item], selectedElementId: id };
    });
    showToast(`Added ${kind}`);
  }, [assets, showToast, updateActivePage]);

  // Exports
  const exportRender = useCallback(async (format = 'png', scale = 2) => {
    const off = document.createElement('canvas');
    Renderer.render(off, activePage, getResolvedImages(activePage, assets), { scale, isExport: true });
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
    const rendered = pageConfigs.map((cfg) => {
      const pState = cfg.overrides || cfg;
      const off = document.createElement('canvas');
      const imgs = getResolvedImages(pState, assets);
      if (cfg.slotOverrideImages) imgs.slots = cfg.slotOverrideImages;
      Renderer.render(off, { ...pState, showGuides: false }, imgs, { scale: 1.5, isExport: true });
      return { canvas: off };
    });
    const blob = PDF.createFromCanvases(rendered, 0.92);
    triggerDownload(blob, `${sanitizeFilename(filename)}.pdf`);
    showToast(`Exported ${pageConfigs.length}-page PDF`);
  }, [assets, showToast]);

  const handleCopy = useCallback(async () => {
    try {
      const off = document.createElement('canvas');
      Renderer.render(off, activePage, getResolvedImages(activePage, assets), { scale: 2, isExport: true });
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
        { label: 'LinkedIn Banner', slug: 'linkedin-banner-1584x396', overrides: { ...base, ratio: 'linkedin', templateId: 'banner-social', finish: 'none', backdrop: 'slate-blue', scale: 112, slots: { ...activePage.slots, main: heroId || 'sample-web' } } },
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

  const handleSaveProject = useCallback(() => {
    const blob = new Blob([JSON.stringify({
      app: 'STAGE', version: 4, exportedAt: new Date().toISOString(),
      projectTitle, appTheme, activePageIndex, pages, userAssets: assets.filter((a) => !a.isSample),
    }, null, 2)], { type: 'application/json' });
    triggerDownload(blob, `${sanitizeFilename(projectTitle)}.stage.json`);
    showToast('Saved .stage.json project');
  }, [activePageIndex, appTheme, assets, pages, projectTitle, showToast]);

  const handleOpenProject = useCallback((file) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const data = JSON.parse(String(ev.target.result));
        if (!Array.isArray(data.pages) || !data.pages.length) return showToast('Invalid project file');
        if (Array.isArray(data.userAssets)) {
          await Promise.all(data.userAssets.map((a) => loadImage(a.src)));
          setAssets((prev) => {
            const merged = [...prev];
            data.userAssets.forEach((a) => { if (a?.id && !merged.some((x) => x.id === a.id)) merged.unshift(a); });
            return merged;
          });
        }
        setPages(data.pages.map((p) => createPageSnapshot(p)));
        setActivePageIndex(Math.max(0, Math.min(data.pages.length - 1, data.activePageIndex || 0)));
        if (data.projectTitle) setProjectTitle(data.projectTitle);
        if (data.appTheme) setAppTheme(data.appTheme);
        setRenderTick((t) => t + 1);
        showToast(`Opened ${data.pages.length}-page project`);
      } catch {
        showToast('Could not read project file');
      }
    };
    reader.readAsText(file);
  }, [showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e) => {
      const inInput = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
      if (e.key === 'Escape') {
        setPopoverOpen(false);
        setPackOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && !inInput && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && !inInput && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        exportRender('png', 2);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [exportRender, handleRedo, handleUndo]);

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
            scale: tpl.defaultScale, angle: tpl.defaultAngle, shadow: 68, shadowStyle: 'ambient', shadowColor: '#0a0908',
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
          onAddBoardElement={handleAddBoardElement}
          onDropFiles={(files) => handleUploadedFiles(files, activePage.activeSlot)}
          onOpenPopover={(pgIdx, slotId, pos) => {
            setActivePageIndex(pgIdx);
            if (slotId) setPages((prev) => prev.map((p, i) => (i === pgIdx ? { ...p, activeSlot: slotId } : p)));
            setPopoverPos(pos);
            setPopoverOpen(true);
          }}
          onClosePopover={() => setPopoverOpen(false)}
          onSelectElement={(pgIdx, elId) => {
            setPages((prev) => prev.map((p, i) => (i === pgIdx ? { ...p, selectedElementId: elId } : p)));
          }}
          onUpdateElement={(pgIdx, elId, patch) => {
            markDraft();
            setPages((prev) => prev.map((p, i) => (i === pgIdx ? { ...p, elements: (p.elements || []).map((e) => (e.id === elId ? { ...e, ...patch } : e)) } : p)));
          }}
          onBoardDragEnd={() => setIsDraft(false)}
          onSmartMatch={() => {
            if (!analysis) return;
            const bestTpl = analysis.recommendedTemplates[0] || 'macbook';
            applyTemplate(bestTpl, { preserveCurrentSlot: true, syncRatio: true });
            patchActivePage({ backdrop: analysis.idealBackdrop });
            handleMediaChange({ fit: analysis.recommendedFit || 'cover' });
            showToast(`Matched ${Templates.getById(bestTpl).name} · ${analysis.ratioLabel}`);
          }}
          onAutoStyle={() => {
            syncPaletteForAsset(activeAssetId);
            patchActivePage({ backdrop: 'palette-gradient', gobo: 'foliage', showCaption: true, showPaletteChips: true, grain: 14, vignette: 16 });
            showToast('Styled using brand palette');
          }}
          onUploadForActiveSlot={() => {
            uploadTargetSlotRef.current = activePage.templateId === 'free-board' ? null : activePage.activeSlot;
            fileInputRef.current?.click();
          }}
          onAssignAssetToActive={handleAssignAsset}
          onMediaChange={handleMediaChange}
          onResetMedia={() => {
            updateActivePage((p) => {
              if (p.templateId === 'free-board') {
                return { ...p, elements: (p.elements || []).map((e) => (e.id === p.selectedElementId ? { ...e, fit: 'cover' } : e)) };
              }
              return { ...p, slotMedia: { ...p.slotMedia, [p.activeSlot]: DEFAULT_SLOT_MEDIA() } };
            });
            showToast('Image adjustments reset');
          }}
          onRotate={() => handleMediaChange({ rotate: (((activePage.slotMedia[activePage.activeSlot]?.rotate || 0) + 90) % 360) })}
          onFlipH={() => handleMediaChange({ flipH: !activePage.slotMedia[activePage.activeSlot]?.flipH })}
          onFlipV={() => handleMediaChange({ flipV: !activePage.slotMedia[activePage.activeSlot]?.flipV })}
          onFrameChange={(frame) => {
            if (activePage.templateId === 'free-board') handleElementChange({ frame });
            else updateActivePage((p) => ({ ...p, slotFrames: { ...(p.slotFrames || {}), [p.activeSlot]: frame } }));
          }}
          onIGMetaChange={handleIGMetaChange}
          onBoardAction={handleBoardAction}
          scrollTargetId={scrollTargetId}
          onScrollHandled={() => setScrollTargetId(null)}
        />

        <RightInspector
          activePage={activePage}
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
            updateActivePage((p) => ({ ...p, slotMedia: { ...p.slotMedia, [p.activeSlot]: DEFAULT_SLOT_MEDIA() } }));
            showToast('Image adjustments reset');
          }}
          onRotate={() => handleMediaChange({ rotate: (((activePage.slotMedia[activePage.activeSlot]?.rotate || 0) + 90) % 360) })}
          onFlipH={() => handleMediaChange({ flipH: !activePage.slotMedia[activePage.activeSlot]?.flipH })}
          onFlipV={() => handleMediaChange({ flipV: !activePage.slotMedia[activePage.activeSlot]?.flipV })}
          onIGMetaChange={handleIGMetaChange}
          onElementChange={handleElementChange}
          onBoardAction={handleBoardAction}
          onUploadBackdrop={(file) => {
            const reader = new FileReader();
            reader.onload = async (ev) => {
              const img = await loadImage(ev.target.result);
              setCustomBackdropImg(img);
              patchActivePage({ backdrop: 'custom-image' });
              setRenderTick((t) => t + 1);
              showToast('Custom photo backdrop applied');
            };
            reader.readAsDataURL(file);
          }}
          onPickPaletteColor={(hex) => patchActivePage({ customBgColor: hex, backdrop: 'custom-color' })}
        />
      </main>

      {toast && <div className="toast" id="toast" role="status" aria-live="polite">{toast}</div>}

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
            const imgs = getResolvedImages(s.overrides, assets);
            Renderer.render(off, s.overrides, imgs, { scale: 1, isExport: true });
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
