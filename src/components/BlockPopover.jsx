import React from 'react';
import { Templates } from '../engine/index.js';
import { DEFAULT_SLOT_MEDIA, getSlotLabel, isIGSceneOrCell } from '../state/studioTypes.js';

const FRAME_OPTS = [
  { id: 'card', label: 'Card' },
  { id: 'ig-post', label: 'IG' },
  { id: 'phone', label: 'Phone' },
  { id: 'browser', label: 'Web' },
  { id: 'poster', label: 'Print' },
];

export default function BlockPopover({
  open,
  position,
  activePage,
  activePageIndex,
  assets,
  onClose,
  onUploadClick,
  onAssignAsset,
  onMediaChange,
  onResetMedia,
  onRotate,
  onFlipH,
  onFlipV,
  onFrameChange,
  onIGMetaChange,
  onBoardAction,
}) {
  if (!open) return null;

  const tpl = Templates.getById(activePage.templateId);
  const isBoard = Boolean(tpl.isBoard);
  const selEl = isBoard ? (activePage.elements || []).find((e) => e.id === activePage.selectedElementId) : null;
  const activeAssetId = isBoard && selEl?.type === 'image' ? selEl.assetId : activePage.slots[activePage.activeSlot];
  const media = isBoard && selEl
    ? { fit: selEl.fit || 'cover', zoom: 100, flipH: false, flipV: false }
    : { ...DEFAULT_SLOT_MEDIA(), ...(activePage.slotMedia[activePage.activeSlot] || {}) };

  const title = isBoard && selEl
    ? (selEl.type === 'text' ? 'Text Block' : selEl.type === 'palette' ? 'Palette Bar' : (selEl.frame || 'Card'))
    : `${getSlotLabel(activePage, activePage.activeSlot)} · Page ${activePageIndex + 1}`;

  const showFrame = (isBoard && selEl?.type === 'image') || (!isBoard && tpl.isMulti);
  const curFrame = isBoard && selEl ? (selEl.frame || 'card') : (activePage.slotFrames?.[activePage.activeSlot] || activePage.gridFrame || 'card');
  const showIG = !isBoard && isIGSceneOrCell(activePage, activePage.activeSlot);
  const igMeta = activePage.slotMeta?.[activePage.activeSlot] || {};
  const defaultLiked = activePage.templateId === 'ig-carousel' && activePage.activeSlot === 'secondary';

  return (
    <div
      className="block-popover"
      id="block-popover"
      role="dialog"
      aria-label="Edit selected block"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="popover-header">
        <div className="popover-title-wrap">
          <span className="popover-dot" />
          <strong id="popover-slot-title">{title}</strong>
        </div>
        <button type="button" className="icon-btn popover-close" id="popover-close-btn" aria-label="Close block editor" onClick={onClose}>
          ×
        </button>
      </div>

      {(!isBoard || !selEl || selEl.type === 'image') && (
        <div className="popover-section">
          <div className="control-row">
            <span className="popover-label">Swap Image</span>
            <button type="button" className="text-btn subtle-btn" id="popover-upload-btn" onClick={onUploadClick}>+ Upload</button>
          </div>
          <div className="popover-asset-grid" id="popover-asset-grid">
            {assets.map((asset) => (
              <button
                key={asset.id}
                type="button"
                className={`popover-thumb${asset.id === activeAssetId ? ' active' : ''}`}
                title={asset.name}
                onClick={() => onAssignAsset(asset.id)}
              >
                <img src={asset.src} alt={asset.name} crossOrigin="anonymous" decoding="async" />
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="popover-section">
        <div className="popover-row" style={{ marginBottom: 6 }}>
          <div className="segmented" id="popover-fit-switcher">
            {['cover', 'contain', 'smart'].map((fit) => (
              <button
                key={fit}
                type="button"
                className={`seg-btn${media.fit === fit ? ' active' : ''}`}
                onClick={() => onMediaChange({ fit })}
              >
                {fit === 'cover' ? 'Fill' : fit === 'contain' ? 'Fit' : 'Smart'}
              </button>
            ))}
          </div>
          <button type="button" className="text-btn" id="popover-reset-btn" onClick={onResetMedia}>Reset</button>
        </div>
        {!isBoard && (
          <div className="mini-transform-row">
            <button type="button" className="mini-action-btn" id="popover-rot-btn" onClick={onRotate}>↻ 90°</button>
            <button type="button" className={`mini-action-btn${media.flipH ? ' active' : ''}`} id="popover-fliph-btn" onClick={onFlipH}>⇄ Flip H</button>
            <button type="button" className={`mini-action-btn${media.flipV ? ' active' : ''}`} id="popover-flipv-btn" onClick={onFlipV}>⇅ Flip V</button>
          </div>
        )}
      </div>

      {!isBoard && (
        <div className="popover-section">
          <div className="control-row">
            <span className="popover-label">Zoom</span>
            <span className="control-val" id="popover-zoom-val">{media.zoom}%</span>
          </div>
          <input
            type="range"
            id="popover-zoom-slider"
            className="studio-slider"
            min="100"
            max="200"
            value={media.zoom}
            onChange={(e) => onMediaChange({ zoom: Number(e.target.value) }, true)}
          />
        </div>
      )}

      {showFrame && (
        <div className="popover-section" id="popover-frame-section">
          <span className="popover-label" style={{ display: 'block', marginBottom: 5 }}>Block Frame</span>
          <div className="segmented seg-wrap" id="popover-frame-switcher">
            {FRAME_OPTS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`seg-btn${curFrame === f.id ? ' active' : ''}`}
                data-pframe={f.id}
                onClick={() => onFrameChange(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {showIG && (
        <div className="popover-section" id="popover-ig-section">
          <span className="popover-label" style={{ display: 'block', marginBottom: 5 }}>Instagram Card</span>
          <div className="control-grid-2" style={{ marginBottom: 5 }}>
            <input
              type="text"
              id="popover-ig-handle"
              className="studio-input mini-inp"
              placeholder="@handle"
              value={igMeta.handle || ''}
              onChange={(e) => onIGMetaChange({ handle: e.target.value }, true)}
            />
            <input
              type="text"
              id="popover-ig-likes"
              className="studio-input mini-inp"
              placeholder="1,284 likes"
              value={igMeta.likes || ''}
              onChange={(e) => onIGMetaChange({ likes: e.target.value }, true)}
            />
          </div>
          <div className="mini-toggle-row">
            <label className="mini-check">
              <input
                type="checkbox"
                checked={igMeta.verified !== undefined ? Boolean(igMeta.verified) : true}
                onChange={(e) => onIGMetaChange({ verified: e.target.checked })}
              />
              <span>Verified</span>
            </label>
            <label className="mini-check">
              <input
                type="checkbox"
                checked={igMeta.liked !== undefined ? Boolean(igMeta.liked) : defaultLiked}
                onChange={(e) => onIGMetaChange({ liked: e.target.checked })}
              />
              <span>Red Heart</span>
            </label>
          </div>
        </div>
      )}

      {isBoard && selEl && (
        <div className="popover-section popover-board-actions" id="popover-board-actions">
          <button type="button" className="mini-action-btn" onClick={() => onBoardAction('back')}>Back</button>
          <button type="button" className="mini-action-btn" onClick={() => onBoardAction('front')}>Front</button>
          <button type="button" className="mini-action-btn" onClick={() => onBoardAction('dup')}>Copy</button>
          <button type="button" className="mini-action-btn danger-hover" onClick={() => onBoardAction('del')}>Delete</button>
        </div>
      )}
    </div>
  );
}
