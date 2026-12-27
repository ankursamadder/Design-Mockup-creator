import React, { useEffect, useRef, useState } from 'react';
import { Renderer, Templates } from '../engine/index.js';
import { getRatioSpec, getSlotLabel } from '../state/studioTypes.js';
import { getResolvedImages } from '../state/imageStore.js';
import { computeSnap } from '../state/snapHelper.js';
import BlockPopover from './BlockPopover.jsx';

const BOARD_CHIPS = [
  ['card', '+ Card'],
  ['ig-post', '+ IG Post'],
  ['phone', '+ Phone'],
  ['browser', '+ Browser'],
  ['poster', '+ Poster'],
  ['text', '+ Text'],
  ['badge', '+ Badge'],
  ['divider', '+ Divider'],
  ['shape', '+ Glass'],
  ['watermark', '+ Logo'],
  ['palette', '+ Palette'],
];

const OVERLAY_CHIPS = [
  ['text', '+ Text'],
  ['badge', '+ Badge'],
  ['divider', '+ Divider'],
  ['shape', '+ Glass'],
  ['watermark', '+ Logo'],
];

const STARTER_CHIPS = [
  ['grid-4up', '+ 4-Up Grid'],
  ['ig-carousel', '+ IG Carousel'],
  ['ig-story', '+ IG Story'],
  ['free-board', '+ Free Board'],
];

function computeDisplaySize(pageState, viewportRect) {
  const ratio = getRatioSpec(pageState);
  const maxW = Math.max(240, Math.min(840, (viewportRect?.width || 760) - 72));
  const maxH = Math.max(220, Math.min(540, (viewportRect?.height || 620) - 108));
  const aspect = ratio.width / ratio.height;
  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  return { w: Math.floor(w), h: Math.floor(h), ratio };
}

function getPageAssetSig(page, assets) {
  const byId = new Set();
  for (let i = 0; i < assets.length; i++) byId.add(assets[i].id);
  const refs = [];
  if (page.slots) {
    Object.values(page.slots).forEach((id) => {
      if (id) refs.push(`${id}:${byId.has(id) ? 1 : 0}`);
    });
  }
  (page.elements || []).forEach((el) => {
    if (el.assetId) refs.push(`e:${el.assetId}:${byId.has(el.assetId) ? 1 : 0}`);
  });
  (page.overlays || []).forEach((ov) => {
    if (ov.assetId) refs.push(`o:${ov.assetId}:${byId.has(ov.assetId) ? 1 : 0}`);
  });
  return refs.join('|');
}

const PageCard = React.memo(function PageCard({
  page,
  index,
  total,
  isActive,
  isDraft,
  isVisible,
  assetSig,
  renderTick,
  assets,
  viewportRect,
  hoveredSlot,
  selectedSlot,
  onActivate,
  onMove,
  onDuplicate,
  onDelete,
  onDropFiles,
  onHoverSlot,
  onClickSlot,
  onSelectElement,
  onSelectOverlay,
  onBoardDragEnd,
  onUpdateElement,
  onUpdateOverlay,
  registerRef,
}) {
  const canvasRef = useRef(null);
  const rafRef = useRef(0);
  const [dropOver, setDropOver] = useState(false);
  const [snapGuides, setSnapGuides] = useState(null);
  const dragRef = useRef(null);
  const handledOverlayClickRef = useRef(false);
  const tpl = Templates.getById(page.templateId);
  const { w, h, ratio } = computeDisplaySize(page, viewportRect);

  useEffect(() => {
    // Lazy-render: skip off-screen non-active pages until scrolled near viewport
    if (!isVisible && !isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const maxDim = Math.max(ratio.width, ratio.height);
      const dispMax = Math.max(w, h);
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const targetMax = isDraft
        ? Math.min(780, Math.max(580, Math.round(dispMax)))
        : Math.min(1120, Math.max(780, Math.round(dispMax * dpr)));
      const scale = Math.min(1, targetMax / maxDim);
      Renderer.render(canvas, page, getResolvedImages(page, assets), {
        scale,
        isExport: false,
        isDraft,
        recordHits: true,
        hoveredSlot,
        selectedSlot,
        snapGuides,
      });
    });
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [page, assetSig, isVisible, isActive, w, h, ratio.width, ratio.height, isDraft, hoveredSlot, selectedSlot, snapGuides, renderTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const norm = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  };

  return (
    <article
      className={`page-card${isActive ? ' active' : ''}`}
      data-page-id={page.id}
      ref={(el) => registerRef(page.id, el)}
    >
      <div className="page-header">
        <div className="page-header-left" onClick={() => onActivate(index)}>
          <span className="page-title-badge">
            <span className="page-active-dot" />
            <span>Page {index + 1} · {tpl.name}</span>
          </span>
          <span className="page-dim-pill">{ratio.width} × {ratio.height}</span>
        </div>
        <div className="page-header-actions">
          <button type="button" className="page-tool-btn" title="Move page up" disabled={index === 0} onClick={() => onMove(index, -1)}>↑</button>
          <button type="button" className="page-tool-btn" title="Move page down" disabled={index === total - 1} onClick={() => onMove(index, 1)}>↓</button>
          <button type="button" className="page-tool-btn" onClick={() => onDuplicate(index)}>Duplicate</button>
          <button type="button" className="page-tool-btn danger-hover" disabled={total <= 1} onClick={() => onDelete(index)}>Delete</button>
        </div>
      </div>

      <div
        className="canvas-frame"
        style={{ width: `${w}px`, height: `${h}px` }}
        onDragEnter={(e) => {
          e.preventDefault();
          if (e.dataTransfer?.types?.includes('Files')) setDropOver(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!e.dataTransfer?.types?.includes('Files')) setDropOver(false);
        }}
        onDragLeave={() => setDropOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDropOver(false);
          onActivate(index);
          onDropFiles(e.dataTransfer.files);
        }}
      >
        <canvas
          ref={canvasRef}
          className="page-canvas"
          style={{ cursor: page.templateId === 'free-board' ? 'grab' : 'default' }}
          onPointerDown={(e) => {
            if (!isActive) onActivate(index);
            const canvas = canvasRef.current;
            if (!canvas) return;
            const pos = norm(e);
            handledOverlayClickRef.current = false;

            // 1. Check floating overlays on ANY page first
            const ovHit = Renderer.hitTestOverlay(page, pos.x, pos.y, canvas.width, canvas.height);
            if (ovHit) {
              handledOverlayClickRef.current = true;
              onSelectOverlay(index, ovHit.element.id);
              if (!ovHit.element.locked) {
                dragRef.current = {
                  kind: 'overlay',
                  id: ovHit.element.id,
                  mode: ovHit.mode,
                  startX: pos.x,
                  startY: pos.y,
                  origX: ovHit.element.x ?? 0.5,
                  origY: ovHit.element.y ?? 0.5,
                  origW: ovHit.element.w ?? 0.2,
                  origH: ovHit.element.h ?? 0.1,
                  moved: false,
                };
                canvas.setPointerCapture(e.pointerId);
              }
              return;
            }

            if (page.selectedOverlayId) {
              onSelectOverlay(index, null);
            }

            // 2. Free Collage Board elements
            if (page.templateId !== 'free-board') return;
            const hit = Renderer.hitTestBoardElement(page, pos.x, pos.y, canvas.width, canvas.height);
            if (hit) {
              onSelectElement(index, hit.element.id);
              if (!hit.element.locked) {
                dragRef.current = {
                  kind: 'element',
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
              }
            } else {
              onSelectElement(index, null);
            }
          }}
          onPointerMove={(e) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const pos = norm(e);
            const d = dragRef.current;
            if (d) {
              onHoverSlot(null, 0, 0);
              const dx = pos.x - d.startX;
              const dy = pos.y - d.startY;
              if (Math.abs(dx) + Math.abs(dy) > 0.006) d.moved = true;
              const updater = d.kind === 'overlay' ? onUpdateOverlay : onUpdateElement;
              const siblings = d.kind === 'overlay' ? (page.overlays || []) : (page.elements || []);
              if (d.mode === 'move') {
                const rawX = Math.max(0.03, Math.min(0.97, d.origX + dx));
                const rawY = Math.max(0.03, Math.min(0.97, d.origY + dy));
                const snapped = computeSnap(rawX, rawY, d.origW, d.origH, siblings, d.id);
                setSnapGuides(snapped.guides);
                updater(index, d.id, {
                  x: Math.max(0.03, Math.min(0.97, snapped.x)),
                  y: Math.max(0.03, Math.min(0.97, snapped.y)),
                });
              } else {
                setSnapGuides(null);
                const factor = Math.max(0.2, 1 + (dx + dy) * 1.45);
                updater(index, d.id, {
                  w: Math.max(0.05, Math.min(0.92, d.origW * factor)),
                  h: Math.max(0.025, Math.min(0.92, d.origH * factor)),
                });
              }
              return;
            }

            // Hover cursors for overlays
            const ovHover = Renderer.hitTestOverlay(page, pos.x, pos.y, canvas.width, canvas.height);
            if (ovHover) {
              onHoverSlot(null, 0, 0);
              canvas.style.cursor = ovHover.element.locked ? 'not-allowed' : (ovHover.mode === 'resize' ? 'nwse-resize' : 'grab');
              return;
            }

            if (page.templateId === 'free-board') {
              onHoverSlot(null, 0, 0);
              const hover = Renderer.hitTestBoardElement(page, pos.x, pos.y, canvas.width, canvas.height);
              canvas.style.cursor = hover ? (hover.element.locked ? 'not-allowed' : (hover.mode === 'resize' ? 'nwse-resize' : 'grab')) : 'default';
              return;
            }

            const hit = Renderer.hitTestSlot(canvas, pos.x, pos.y);
            canvas.style.cursor = hit ? 'pointer' : 'default';
            if (hit) onHoverSlot({ pageIndex: index, slotId: hit.slotId, label: getSlotLabel(page, hit.slotId) }, e.clientX, e.clientY);
            else onHoverSlot(null, 0, 0);
          }}
          onPointerLeave={() => onHoverSlot(null, 0, 0)}
          onPointerUp={(e) => {
            const d = dragRef.current;
            setSnapGuides(null);
            if (!d) return;
            const wasClick = !d.moved;
            const wasOverlay = d.kind === 'overlay';
            dragRef.current = null;
            if (wasOverlay) {
              onBoardDragEnd(index, null, null);
              return;
            }
            onBoardDragEnd(index, wasClick ? e.clientX : null, wasClick ? e.clientY : null);
          }}
          onClick={(e) => {
            if (handledOverlayClickRef.current) {
              handledOverlayClickRef.current = false;
              return;
            }
            if (page.templateId === 'free-board') return;
            const pos = norm(e);
            const hit = Renderer.hitTestSlot(canvasRef.current, pos.x, pos.y);
            if (!isActive) onActivate(index);
            if (hit) onClickSlot(index, hit.slotId, e.clientX, e.clientY);
            else onClickSlot(index, null, 0, 0);
          }}
        />
        <div className="stage-drop-overlay" hidden={!dropOver}>
          <div className="stage-drop-pill">Drop to place on <strong>this page</strong></div>
        </div>
      </div>
    </article>
  );
}, (prev, next) => (
  prev.page === next.page
  && prev.index === next.index
  && prev.total === next.total
  && prev.isActive === next.isActive
  && prev.isDraft === next.isDraft
  && prev.isVisible === next.isVisible
  && prev.assetSig === next.assetSig
  && prev.renderTick === next.renderTick
  && prev.hoveredSlot === next.hoveredSlot
  && prev.selectedSlot === next.selectedSlot
  && prev.viewportRect.width === next.viewportRect.width
  && prev.viewportRect.height === next.viewportRect.height
));

export default function StageViewport({
  pages,
  activePage,
  activePageIndex,
  assets,
  isDraft,
  renderTick,
  autosaveStatus,
  popoverOpen,
  popoverPos,
  onActivatePage,
  onAddPage,
  onMovePage,
  onDuplicatePage,
  onDeletePage,
  onAddBoardElement,
  onAddOverlay,
  onDropFiles,
  onOpenPopover,
  onClosePopover,
  onSelectElement,
  onSelectOverlay,
  onUpdateElement,
  onUpdateOverlay,
  onBoardDragEnd,
  onOpenAutoDesign,
  storyCollisionActive = false,
  onFixStoryClick,
  onUploadForActiveSlot,
  onAssignAssetToActive,
  onMediaChange,
  onResetMedia,
  onRotate,
  onFlipH,
  onFlipV,
  onFrameChange,
  onIGMetaChange,
  onSlotStyleChange,
  onResetSlotStyle,
  onBoardAction,
  scrollTargetId,
  onScrollHandled,
}) {
  const viewportRef = useRef(null);
  const cardRefs = useRef(new Map());
  const [viewportRect, setViewportRect] = useState({ width: 760, height: 620 });
  const [hoverInfo, setHoverInfo] = useState(null);
  const [tipPos, setTipPos] = useState({ left: 0, top: 0 });
  const [visibleIds, setVisibleIds] = useState(() => new Set());
  const pageIdsKey = pages.map((p) => p.id).join(',');

  useEffect(() => {
    const root = viewportRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') {
      setVisibleIds(new Set(pages.map((p) => p.id)));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      setVisibleIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const entry of entries) {
          const id = entry.target.getAttribute('data-page-id');
          if (!id) continue;
          if (entry.isIntersecting && !next.has(id)) { next.add(id); changed = true; }
          else if (!entry.isIntersecting && next.has(id)) { next.delete(id); changed = true; }
        }
        return changed ? next : prev;
      });
    }, { root, rootMargin: '320px 0px', threshold: 0.01 });

    cardRefs.current.forEach((node) => io.observe(node));
    return () => io.disconnect();
  }, [pageIdsKey]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const update = () => {
      if (!viewportRef.current) return;
      const r = viewportRef.current.getBoundingClientRect();
      setViewportRect({ width: r.width, height: r.height });
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    if (!scrollTargetId) return;
    const node = cardRefs.current.get(scrollTargetId);
    if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    onScrollHandled();
  }, [scrollTargetId, onScrollHandled]);

  const handleHoverSlot = (info, clientX, clientY) => {
    if (!info || !viewportRef.current) {
      setHoverInfo(null);
      return;
    }
    const vpRect = viewportRef.current.getBoundingClientRect();
    setHoverInfo(info);
    setTipPos({
      left: Math.round(clientX - vpRect.left),
      top: Math.round(clientY - vpRect.top + viewportRef.current.scrollTop),
    });
  };

  const handleClickSlot = (pageIndex, slotId, clientX, clientY) => {
    if (!slotId || !viewportRef.current) {
      onClosePopover();
      return;
    }
    setHoverInfo(null);
    const vpRect = viewportRef.current.getBoundingClientRect();
    const scrollTop = viewportRef.current.scrollTop;
    const popW = 264;
    const popH = 380;
    let left = clientX - vpRect.left + 16;
    let top = clientY - vpRect.top + scrollTop - popH * 0.25;
    if (left + popW > vpRect.width - 14) left = clientX - vpRect.left - popW - 16;
    left = Math.max(12, Math.min(vpRect.width - popW - 12, left));
    top = Math.max(scrollTop + 12, Math.min(scrollTop + Math.max(12, vpRect.height - popH - 12), top));
    onOpenPopover(pageIndex, slotId, { left: Math.round(left), top: Math.round(top) });
  };

  const tpl = Templates.getById(activePage.templateId);
  const ratio = getRatioSpec(activePage);
  const activeSelEl = tpl.isBoard ? (activePage.elements || []).find((e) => e.id === activePage.selectedElementId) : null;
  const activeSelOv = activePage.selectedOverlayId ? (activePage.overlays || []).find((o) => o.id === activePage.selectedOverlayId) : null;
  const dockBadge = activeSelOv
    ? `Overlay · ${activeSelOv.type}`
    : tpl.isBoard
      ? (activeSelEl ? (activeSelEl.type === 'text' ? 'Text Block' : activeSelEl.type === 'palette' ? 'Palette' : (activeSelEl.frame || activeSelEl.type || 'Card')) : 'None')
      : getSlotLabel(activePage, activePage.activeSlot);

  return (
    <section className="stage" id="stage" aria-label="Mockup preview stage">
      <div className="board-toolbar" id="board-toolbar">
        <span className="board-toolbar-label">{tpl.isBoard ? 'Add to Board:' : 'Add Overlay:'}</span>
        {tpl.isBoard
          ? BOARD_CHIPS.map(([kind, label]) => (
              <button key={kind} type="button" className="add-chip" onClick={() => onAddBoardElement(kind)}>{label}</button>
            ))
          : OVERLAY_CHIPS.map(([kind, label]) => (
              <button key={kind} type="button" className="add-chip" onClick={() => onAddOverlay(kind)}>{label}</button>
            ))}
      </div>

      <div className="stage-viewport" id="stage-viewport" ref={viewportRef}>
        <div className="pages-stack" id="pages-stack" aria-label="Document pages">
          {pages.map((p, idx) => (
            <PageCard
              key={p.id}
              page={p}
              index={idx}
              total={pages.length}
              isActive={idx === activePageIndex}
              isDraft={idx === activePageIndex ? isDraft : false}
              isVisible={visibleIds.has(p.id) || idx === 0}
              assetSig={getPageAssetSig(p, assets)}
              renderTick={renderTick}
              assets={assets}
              viewportRect={viewportRect}
              hoveredSlot={hoverInfo?.pageIndex === idx ? hoverInfo.slotId : null}
              selectedSlot={popoverOpen && idx === activePageIndex ? p.activeSlot : null}
              onActivate={onActivatePage}
              onMove={onMovePage}
              onDuplicate={onDuplicatePage}
              onDelete={onDeletePage}
              onDropFiles={onDropFiles}
              onHoverSlot={handleHoverSlot}
              onClickSlot={handleClickSlot}
              onSelectElement={onSelectElement}
              onSelectOverlay={onSelectOverlay}
              onUpdateElement={onUpdateElement}
              onUpdateOverlay={onUpdateOverlay}
              onBoardDragEnd={(pgIdx, cx, cy) => {
                onBoardDragEnd(pgIdx);
                if (cx !== null && cy !== null && viewportRef.current) {
                  const vpRect = viewportRef.current.getBoundingClientRect();
                  const scrollTop = viewportRef.current.scrollTop;
                  const popW = 264;
                  const popH = 320;
                  let left = cx - vpRect.left + 16;
                  let top = cy - vpRect.top + scrollTop - popH * 0.25;
                  if (left + popW > vpRect.width - 14) left = cx - vpRect.left - popW - 16;
                  left = Math.max(12, Math.min(vpRect.width - popW - 12, left));
                  top = Math.max(scrollTop + 12, Math.min(scrollTop + Math.max(12, vpRect.height - popH - 12), top));
                  onOpenPopover(pgIdx, null, { left: Math.round(left), top: Math.round(top) });
                }
              }}
              registerRef={(id, el) => {
                if (el) cardRefs.current.set(id, el);
                else cardRefs.current.delete(id);
              }}
            />
          ))}
        </div>

        <div className="pages-footer" id="pages-footer">
          <button type="button" className="add-page-main-btn" id="add-page-btn" onClick={() => onAddPage()}>
            + Add Page
          </button>
          <div className="add-page-starters">
            {STARTER_CHIPS.map(([id, label]) => (
              <button key={id} type="button" className="starter-pill" onClick={() => onAddPage(id)}>{label}</button>
            ))}
          </div>
        </div>

        <div
          className="block-hover-tip"
          id="block-hover-tip"
          hidden={!hoverInfo || popoverOpen}
          style={{ left: `${tipPos.left}px`, top: `${tipPos.top}px` }}
        >
          {hoverInfo ? `Click to edit · ${hoverInfo.label}` : 'Click to edit'}
        </div>

        <BlockPopover
          open={popoverOpen}
          position={popoverPos}
          activePage={activePage}
          activePageIndex={activePageIndex}
          assets={assets}
          onClose={onClosePopover}
          onUploadClick={onUploadForActiveSlot}
          onAssignAsset={onAssignAssetToActive}
          onMediaChange={onMediaChange}
          onResetMedia={onResetMedia}
          onRotate={onRotate}
          onFlipH={onFlipH}
          onFlipV={onFlipV}
          onFrameChange={onFrameChange}
          onIGMetaChange={onIGMetaChange}
          onSlotStyleChange={onSlotStyleChange}
          onResetSlotStyle={onResetSlotStyle}
          onBoardAction={onBoardAction}
        />
      </div>

      <div className="stage-dock">
        <div className="slot-strip" id="slot-strip">
          <span className="canvas-hint-text">
            <span>{tpl.isBoard || activeSelOv ? 'Drag · Snap · Del' : 'Click block'}</span>
            <span className="canvas-hint-badge"><span className="popover-dot" />{dockBadge}</span>
          </span>
        </div>
        <div className="stage-meta">
          {storyCollisionActive && (
            <>
              <button
                type="button"
                className="dock-warn-pill"
                id="dock-story-warn-btn"
                title="Story UI overlaps artwork — click to fix in Image tab"
                onClick={onFixStoryClick}
              >
                <span className="warn-dot" />
                <span>Story overlap</span>
              </button>
              <span className="meta-dot">·</span>
            </>
          )}
          <span className="mono-meta" id="page-count-badge">Page {activePageIndex + 1} / {pages.length}</span>
          <span className="meta-dot">·</span>
          <span className="mono-meta" id="canvas-dim-badge">{ratio.width} × {ratio.height}</span>
          <span className="meta-dot">·</span>
          <button type="button" className="dock-auto-btn" id="auto-design-btn" onClick={onOpenAutoDesign}>
            Auto design
          </button>
          <span className="meta-dot">·</span>
          <span className="autosave-hint" id="autosave-hint">{autosaveStatus}</span>
        </div>
      </div>
    </section>
  );
}
