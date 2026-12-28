import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Renderer, Templates } from '../engine/index.js';
import { getRatioSpec, getSlotLabel } from '../state/studioTypes.js';
import { getResolvedImages } from '../state/imageStore.js';
import { computeSizeSnap, computeSnap } from '../state/snapHelper.js';
import BlockPopover from './BlockPopover.jsx';

const ADD_CHIPS = [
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

const STARTER_CHIPS = [
  ['grid-4up', '+ 4-Up Grid'],
  ['ig-carousel', '+ IG Carousel'],
  ['ig-story', '+ IG Story'],
  ['brand-sheet', '+ Brand Sheet'],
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
  onSelectOverlay,
  onBoardDragEnd,
  onUpdateOverlay,
  onOverlayAction,
  onMoveScene,
  onMoveSlotCard,
  getPrevPageTargets,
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
          style={{ cursor: 'default' }}
          onPointerDown={(e) => {
            if (!isActive) onActivate(index);
            const canvas = canvasRef.current;
            if (!canvas) return;
            const pos = norm(e);
            handledOverlayClickRef.current = false;

            // 1. Check added mockups / cards / overlays on top first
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
                  origRot: ovHit.element.rotation || 0,
                  startAngle: Math.atan2(
                    (pos.y - (ovHit.element.y ?? 0.5)) * ratio.height,
                    (pos.x - (ovHit.element.x ?? 0.5)) * ratio.width,
                  ) * (180 / Math.PI),
                  snapTargets: [
                    ...(page.overlays || []).filter((o) => o.id !== ovHit.element.id),
                    ...Renderer.getAllSlotExactBoxesNorm(canvas),
                    ...(getPrevPageTargets ? getPrevPageTargets(index) : []),
                  ],
                  moved: false,
                };
                canvas.setPointerCapture(e.pointerId);
              }
              return;
            }

            if (page.selectedOverlayId) {
              onSelectOverlay(index, null);
            }

            // 2. Base template card / mockup drag-to-move (or click-to-edit)
            if (!page.hideBaseScene) {
              const hit = Renderer.hitTestSlot(canvas, pos.x, pos.y);
              if (hit) {
                const isCardDraggable = tpl.isMulti || page.templateId === 'ig-carousel';
                const cs = page.slotStyle?.[hit.slotId] || {};
                const slotBoxes = Renderer.getAllSlotExactBoxesNorm(canvas);
                const prevTargets = getPrevPageTargets ? getPrevPageTargets(index) : [];
                let origBox = slotBoxes.find((b) => b.slotId === hit.slotId) || { x: 0.5, y: 0.5, w: 0.3, h: 0.3 };
                let snapTargets;
                if (isCardDraggable) {
                  snapTargets = [
                    ...(page.overlays || []),
                    ...slotBoxes.filter((b) => b.slotId !== hit.slotId),
                    ...prevTargets,
                  ];
                } else {
                  if (slotBoxes.length) {
                    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
                    slotBoxes.forEach((b) => {
                      minX = Math.min(minX, b.x - b.w / 2);
                      maxX = Math.max(maxX, b.x + b.w / 2);
                      minY = Math.min(minY, b.y - b.h / 2);
                      maxY = Math.max(maxY, b.y + b.h / 2);
                    });
                    origBox = { x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
                  }
                  snapTargets = [...(page.overlays || []), ...prevTargets];
                }
                dragRef.current = {
                  kind: isCardDraggable ? 'slotCard' : 'scene',
                  slotId: hit.slotId,
                  startX: pos.x,
                  startY: pos.y,
                  origX: isCardDraggable ? (cs.offsetX || 0) : (page.sceneX || 0),
                  origY: isCardDraggable ? (cs.offsetY || 0) : (page.sceneY || 0),
                  origBox,
                  snapTargets,
                  moved: false,
                };
                canvas.setPointerCapture(e.pointerId);
              }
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
              if (Math.abs(dx) + Math.abs(dy) > 0.008) d.moved = true;

              if (d.kind === 'overlay') {
                if (d.mode === 'rotate') {
                  const curAngle = Math.atan2(
                    (pos.y - d.origY) * ratio.height,
                    (pos.x - d.origX) * ratio.width,
                  ) * (180 / Math.PI);
                  let nextRot = d.origRot + (curAngle - d.startAngle);
                  while (nextRot > 180) nextRot -= 360;
                  while (nextRot < -180) nextRot += 360;
                  if (e.shiftKey) nextRot = Math.round(nextRot / 15) * 15;
                  else if (Math.abs(nextRot) < 2.5) nextRot = 0;
                  else if (Math.abs(Math.abs(nextRot) - 90) < 2.5) nextRot = Math.sign(nextRot) * 90;
                  else nextRot = Math.round(nextRot);
                  setSnapGuides({
                    rotateBadge: {
                      x: d.origX,
                      y: Math.max(0.06, d.origY - d.origH / 2 - 0.08),
                      text: `${nextRot}°`,
                      color: nextRot % 15 === 0 ? '#d47c54' : 'rgba(18, 16, 14, 0.9)',
                    },
                  });
                  onUpdateOverlay(index, d.id, { rotation: nextRot });
                  return;
                }
                if (d.mode === 'move') {
                  const rawX = Math.max(0.03, Math.min(0.97, d.origX + dx));
                  const rawY = Math.max(0.03, Math.min(0.97, d.origY + dy));
                  const snapped = computeSnap(rawX, rawY, d.origW, d.origH, d.snapTargets, d.id, {
                    bypass: e.altKey,
                    docW: ratio.width,
                    docH: ratio.height,
                  });
                  setSnapGuides(snapped.guides);
                  onUpdateOverlay(index, d.id, {
                    x: Math.max(0.03, Math.min(0.97, snapped.x)),
                    y: Math.max(0.03, Math.min(0.97, snapped.y)),
                  });
                } else {
                  const factor = Math.max(0.2, 1 + (dx + dy) * 1.45);
                  const rawW = Math.max(0.05, Math.min(0.92, d.origW * factor));
                  const rawH = Math.max(0.025, Math.min(0.92, d.origH * factor));
                  const sz = computeSizeSnap(rawW, rawH, d.snapTargets, d.id, ratio.width, ratio.height, { bypass: e.altKey });
                  const currentBox = { x: d.origX, y: d.origY, w: sz.w, h: sz.h };
                  setSnapGuides({
                    sizes: sz.sizes.map((s) => ({ ...s, current: currentBox })),
                    sizeBadge: {
                      x: d.origX,
                      y: Math.min(0.96, d.origY + sz.h / 2 + 0.055),
                      text: sz.sizeBadge,
                      color: sz.sizes.some((s) => s.isPrevPage)
                        ? '#8b5cf6'
                        : (sz.sizes.length ? '#0ea5e9' : 'rgba(18, 16, 14, 0.9)'),
                    },
                  });
                  onUpdateOverlay(index, d.id, { w: sz.w, h: sz.h });
                }
                return;
              }

              if (!d.moved) return;
              canvas.style.cursor = 'grabbing';
              const scaleDiv = ((page.scale ?? 100) / 100) || 1;
              const ob = d.origBox || { x: 0.5, y: 0.5, w: 0.3, h: 0.3 };
              const candCenterX = ob.x + dx;
              const candCenterY = ob.y + dy;
              const snapped = computeSnap(
                candCenterX,
                candCenterY,
                ob.w,
                ob.h,
                d.snapTargets,
                d.kind === 'slotCard' ? `slot:${d.slotId}` : 'scene:base',
                { bypass: e.altKey, docW: ratio.width, docH: ratio.height },
              );
              const sdx = snapped.x - ob.x;
              const sdy = snapped.y - ob.y;
              let nextX = Math.max(-0.46, Math.min(0.46, d.origX + (d.kind === 'slotCard' ? sdx / scaleDiv : sdx)));
              let nextY = Math.max(-0.46, Math.min(0.46, d.origY + (d.kind === 'slotCard' ? sdy / scaleDiv : sdy)));
              setSnapGuides(snapped.guides);

              if (d.kind === 'slotCard') {
                onMoveSlotCard(index, d.slotId, nextX, nextY);
              } else {
                onMoveScene(index, nextX, nextY);
              }
              return;
            }

            // Hover cursors for added mockups / overlays
            const ovHover = Renderer.hitTestOverlay(page, pos.x, pos.y, canvas.width, canvas.height);
            if (ovHover) {
              onHoverSlot(null, 0, 0);
              canvas.style.cursor = ovHover.element.locked
                ? 'not-allowed'
                : (ovHover.mode === 'rotate' ? 'crosshair' : (ovHover.mode === 'resize' ? 'nwse-resize' : 'grab'));
              return;
            }

            if (page.hideBaseScene) {
              onHoverSlot(null, 0, 0);
              canvas.style.cursor = 'default';
              return;
            }

            const hit = Renderer.hitTestSlot(canvas, pos.x, pos.y);
            canvas.style.cursor = hit ? 'grab' : 'default';
            if (hit) onHoverSlot({ pageIndex: index, slotId: hit.slotId, label: getSlotLabel(page, hit.slotId) }, e.clientX, e.clientY);
            else onHoverSlot(null, 0, 0);
          }}
          onPointerLeave={() => onHoverSlot(null, 0, 0)}
          onPointerUp={() => {
            const d = dragRef.current;
            setSnapGuides(null);
            if (canvasRef.current) canvasRef.current.style.cursor = 'default';
            if (!d) return;
            const wasMoved = d.moved;
            dragRef.current = null;
            if (wasMoved) {
              handledOverlayClickRef.current = true;
              onBoardDragEnd(index, null, null);
              return;
            }
            if (d.kind === 'overlay') {
              onBoardDragEnd(index, null, null);
            }
          }}
          onClick={(e) => {
            if (handledOverlayClickRef.current) {
              handledOverlayClickRef.current = false;
              return;
            }
            if (page.hideBaseScene) return;
            const pos = norm(e);
            const hit = Renderer.hitTestSlot(canvasRef.current, pos.x, pos.y);
            if (!isActive) onActivate(index);
            if (hit) {
              const slotBox = Renderer.getSlotExactBoxNorm(canvasRef.current, hit.slotId)
                || Renderer.getSlotBoxesNorm(canvasRef.current).find((b) => b.slotId === hit.slotId)
                || null;
              onClickSlot(index, hit.slotId, e.clientX, e.clientY, false, slotBox);
            } else {
              onClickSlot(index, null, 0, 0);
            }
          }}
          onDoubleClick={(e) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            const pos = norm(e);
            const ovHit = Renderer.hitTestOverlay(page, pos.x, pos.y, canvas.width, canvas.height);
            if (ovHit && (ovHit.element.type === 'image' || ovHit.element.type === 'watermark')) {
              onSelectOverlay(index, ovHit.element.id);
              onClickSlot(index, null, e.clientX, e.clientY, true);
            }
          }}
        />

        {/* Floating Selection Quick-Action Bar (Duplicate / Rotate / Lock / Delete) */}
        {(() => {
          const sel = isActive && !snapGuides && page.selectedOverlayId
            ? (page.overlays || []).find((o) => o.id === page.selectedOverlayId)
            : null;
          if (!sel) return null;
          const topPct = Math.min(92, Math.max(8, ((sel.y ?? 0.5) + (sel.h ?? 0.2) / 2) * 100 + 3.5));
          const leftPct = Math.min(82, Math.max(18, (sel.x ?? 0.5) * 100));
          const placeAbove = topPct > 84;
          const finalTop = placeAbove
            ? Math.max(6, ((sel.y ?? 0.5) - (sel.h ?? 0.2) / 2) * 100 - 11)
            : topPct;
          const rot = Math.round(sel.rotation || 0);
          return (
            <div
              className="selection-action-bar"
              id="selection-action-bar"
              style={{ left: `${leftPct}%`, top: `${finalTop}%` }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              {(sel.type === 'image' || sel.type === 'watermark') && (
                <>
                  <button
                    type="button"
                    className="sel-act-btn"
                    id="sel-edit-btn"
                    title="Edit image, zoom, fit, Story UI & frame"
                    onClick={(e) => {
                      const frameRect = canvasRef.current?.getBoundingClientRect();
                      const cx = frameRect ? frameRect.left + frameRect.width * (sel.x ?? 0.5) : e.clientX;
                      const cy = frameRect ? frameRect.top + frameRect.height * (sel.y ?? 0.5) : e.clientY;
                      onClickSlot(index, null, cx, cy, true);
                    }}
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" />
                      <line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" />
                      <line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" />
                      <line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" />
                    </svg>
                    <span>Edit</span>
                  </button>
                  <span className="sel-act-sep" />
                </>
              )}
              <button
                type="button"
                className="sel-act-btn"
                id="sel-dup-btn"
                title="Duplicate (Ctrl+D)"
                aria-label="Duplicate selected item"
                onClick={() => onOverlayAction?.('dup')}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                <span>Dup</span>
              </button>
              <span className="sel-act-sep" />
              <button
                type="button"
                className="sel-act-btn"
                id="sel-rot-left-btn"
                title="Rotate -15°"
                disabled={Boolean(sel.locked)}
                onClick={() => onUpdateOverlay(index, sel.id, { rotation: ((rot - 15 + 180) % 360) - 180 }, false)}
              >
                ↺
              </button>
              <button
                type="button"
                className="sel-act-angle"
                title="Click to reset rotation to 0°"
                disabled={Boolean(sel.locked)}
                onClick={() => onUpdateOverlay(index, sel.id, { rotation: 0 }, false)}
              >
                {rot}°
              </button>
              <button
                type="button"
                className="sel-act-btn"
                id="sel-rot-right-btn"
                title="Rotate +15°"
                disabled={Boolean(sel.locked)}
                onClick={() => onUpdateOverlay(index, sel.id, { rotation: ((rot + 15 + 180) % 360) - 180 }, false)}
              >
                ↻
              </button>
              <span className="sel-act-sep" />
              <button
                type="button"
                className={`sel-act-btn${sel.locked ? ' active' : ''}`}
                title={sel.locked ? 'Unlock' : 'Lock'}
                onClick={() => onOverlayAction?.('lock')}
              >
                {sel.locked ? '🔒' : '🔓'}
              </button>
              <button
                type="button"
                className="sel-act-btn danger-hover"
                id="sel-del-btn"
                title="Delete (Del)"
                disabled={Boolean(sel.locked)}
                onClick={() => onOverlayAction?.('del')}
              >
                ✕
              </button>
            </div>
          );
        })()}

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
  onAddOverlay,
  onDropFiles,
  onOpenPopover,
  onClosePopover,
  onSelectOverlay,
  onUpdateOverlay,
  onOverlayAction,
  onDuplicateSlot,
  onMoveScene,
  onMoveSlotCard,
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
  onStoryPropsChange,
  onSlotStyleChange,
  onResetSlotStyle,
  onBoardAction,
  scrollTargetId,
  onScrollHandled,
}) {
  const viewportRef = useRef(null);
  const cardRefs = useRef(new Map());
  const pagesRef = useRef(pages);
  pagesRef.current = pages;
  const lastSlotBoxRef = useRef(null);
  const getPrevPageTargets = useCallback((pgIdx) => {
    if (pgIdx <= 0) return [];
    const prevPage = pagesRef.current?.[pgIdx - 1];
    if (!prevPage) return [];
    const label = `P${pgIdx}`;
    const out = [];
    (prevPage.overlays || []).forEach((o) => {
      out.push({
        id: `prev:${o.id}`,
        x: o.x ?? 0.5,
        y: o.y ?? 0.5,
        w: o.w ?? 0.2,
        h: o.h ?? 0.1,
        isPrevPage: true,
        pageLabel: label,
      });
    });
    if (!prevPage.hideBaseScene) {
      const prevNode = cardRefs.current.get(prevPage.id);
      const prevCanvas = prevNode?.querySelector?.('canvas') || null;
      if (prevCanvas) {
        Renderer.getAllSlotExactBoxesNorm(prevCanvas).forEach((b) => {
          out.push({
            ...b,
            id: `prev:${b.id}`,
            isPrevPage: true,
            pageLabel: label,
          });
        });
      }
    }
    return out;
  }, []);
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

  const handleClickSlot = (pageIndex, slotId, clientX, clientY, forOverlay = false, slotBox = null) => {
    if ((!slotId && !forOverlay) || !viewportRef.current) {
      onClosePopover();
      return;
    }
    if (!forOverlay) lastSlotBoxRef.current = slotBox;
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
  const activeSelOv = activePage.selectedOverlayId ? (activePage.overlays || []).find((o) => o.id === activePage.selectedOverlayId) : null;
  const dockBadge = activeSelOv
    ? `Added · ${activeSelOv.type === 'image' ? (activeSelOv.frame || 'card') : activeSelOv.type}`
    : activePage.hideBaseScene
      ? 'Freeform'
      : getSlotLabel(activePage, activePage.activeSlot);

  return (
    <section className="stage" id="stage" aria-label="Mockup preview stage">
      <div className="board-toolbar" id="board-toolbar">
        <span className="board-toolbar-label">Add:</span>
        {ADD_CHIPS.map(([kind, label]) => (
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
              onSelectOverlay={onSelectOverlay}
              onUpdateOverlay={onUpdateOverlay}
              onOverlayAction={onOverlayAction}
              onMoveScene={onMoveScene}
              onMoveSlotCard={onMoveSlotCard}
              getPrevPageTargets={getPrevPageTargets}
              onBoardDragEnd={(pgIdx) => onBoardDragEnd(pgIdx)}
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
          {hoverInfo ? `Drag to move · Click to edit · ${hoverInfo.label}` : 'Click to edit'}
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
          onStoryPropsChange={onStoryPropsChange}
          onSlotStyleChange={onSlotStyleChange}
          onResetSlotStyle={onResetSlotStyle}
          onBoardAction={onBoardAction}
          onDuplicateSlot={(slotId) => {
            const activeNode = cardRefs.current.get(activePage?.id);
            const activeCanvas = activeNode?.querySelector?.('canvas') || null;
            const freshBox = (activeCanvas && Renderer.getSlotExactBoxNorm(activeCanvas, slotId)) || lastSlotBoxRef.current;
            onDuplicateSlot?.(slotId, freshBox);
          }}
          onDuplicateOverlay={() => onOverlayAction?.('dup')}
        />
      </div>

      <div className="stage-dock">
        <div className="slot-strip" id="slot-strip">
          <span className="canvas-hint-text">
            <span>Drag · Click · Snap</span>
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
