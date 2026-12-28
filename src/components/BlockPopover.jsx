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
  onSlotStyleChange,
  onResetSlotStyle,
  onBoardAction,
  onDuplicateSlot,
}) {
  if (!open) return null;

  const tpl = Templates.getById(activePage.templateId);
  const activeAssetId = activePage.slots[activePage.activeSlot];
  const media = { ...DEFAULT_SLOT_MEDIA(), ...(activePage.slotMedia[activePage.activeSlot] || {}) };

  const title = `${getSlotLabel(activePage, activePage.activeSlot)} · Page ${activePageIndex + 1}`;
  const showFrame = Boolean(tpl.isMulti);
  const curFrame = activePage.slotFrames?.[activePage.activeSlot] || activePage.gridFrame || 'card';
  const showIG = isIGSceneOrCell(activePage, activePage.activeSlot);
  const showCardStyle = Boolean(tpl.isMulti || activePage.templateId === 'ig-carousel' || activePage.templateId === 'ig-post');
  const cardStyle = activePage.slotStyle?.[activePage.activeSlot] || {};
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {onDuplicateSlot && (
            <button
              type="button"
              id="popover-dup-slot-btn"
              className="text-btn subtle-btn"
              style={{ fontSize: 10.5, padding: '2px 6px' }}
              title="Duplicate this card as a free movable card on the page"
              onClick={() => {
                onDuplicateSlot(activePage.activeSlot);
                onClose();
              }}
            >
              Duplicate
            </button>
          )}
          <button type="button" className="icon-btn popover-close" id="popover-close-btn" aria-label="Close block editor" onClick={onClose}>
            ×
          </button>
        </div>
      </div>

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
              <img src={asset.thumbSrc || asset.src} alt={asset.name} crossOrigin="anonymous" decoding="async" />
            </button>
          ))}
        </div>
      </div>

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
        <div className="mini-transform-row">
          <button type="button" className="mini-action-btn" id="popover-rot-btn" onClick={onRotate}>↻ 90°</button>
          <button type="button" className={`mini-action-btn${media.flipH ? ' active' : ''}`} id="popover-fliph-btn" onClick={onFlipH}>⇄ Flip H</button>
          <button type="button" className={`mini-action-btn${media.flipV ? ' active' : ''}`} id="popover-flipv-btn" onClick={onFlipV}>⇅ Flip V</button>
        </div>
      </div>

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

      {showCardStyle && onSlotStyleChange && (
        <div className="popover-section" id="popover-card-style-section">
          <div className="control-row" style={{ marginBottom: 4 }}>
            <span className="popover-label">Card Style</span>
            <button type="button" className="text-btn subtle-btn" style={{ padding: 0, fontSize: 10 }} onClick={onResetSlotStyle}>Reset</button>
          </div>
          <div className="control-grid-2" style={{ marginBottom: 4 }}>
            <div>
              <div className="control-row"><span className="popover-label">Tilt</span><span className="control-val">{cardStyle.tilt || 0}°</span></div>
              <input type="range" className="studio-slider" min="-18" max="18" value={cardStyle.tilt || 0} onChange={(e) => onSlotStyleChange({ tilt: Number(e.target.value) }, true)} />
            </div>
            <div>
              <div className="control-row"><span className="popover-label">Corners</span><span className="control-val">{cardStyle.radius ?? activePage.radius}px</span></div>
              <input type="range" className="studio-slider" min="0" max="36" value={cardStyle.radius ?? activePage.radius} onChange={(e) => onSlotStyleChange({ radius: Number(e.target.value) }, true)} />
            </div>
          </div>
          <div className="control-grid-2" style={{ marginBottom: 4 }}>
            <div>
              <div className="control-row"><span className="popover-label">Shadow</span><span className="control-val">{cardStyle.shadow ?? activePage.shadow}%</span></div>
              <input type="range" className="studio-slider" min="0" max="100" value={cardStyle.shadow ?? activePage.shadow} onChange={(e) => onSlotStyleChange({ shadow: Number(e.target.value) }, true)} />
            </div>
            <div>
              <div className="control-row"><span className="popover-label">Border</span><span className="control-val">{cardStyle.borderWidth ?? activePage.borderWidth}px</span></div>
              <input type="range" className="studio-slider" min="0" max="10" value={cardStyle.borderWidth ?? activePage.borderWidth} onChange={(e) => onSlotStyleChange({ borderWidth: Number(e.target.value) }, true)} />
            </div>
          </div>
          <div className="card-style-tint-row">
            <label className="mini-color-chip" title="Border color">
              <span>Line</span>
              <input type="color" className="mini-color mini-color-inline" value={/^#[0-9a-f]{6}$/i.test(cardStyle.borderColor) ? cardStyle.borderColor : '#d47c54'} onChange={(e) => onSlotStyleChange({ borderColor: e.target.value, borderWidth: Math.max(1, cardStyle.borderWidth ?? 2) }, true)} />
            </label>
            <label className="mini-color-chip" title="Card color tint">
              <span>Tint</span>
              <input type="color" className="mini-color mini-color-inline" value={/^#[0-9a-f]{6}$/i.test(cardStyle.tint) ? cardStyle.tint : '#d47c54'} onChange={(e) => onSlotStyleChange({ tint: e.target.value }, true)} />
            </label>
            {cardStyle.tint && (
              <button type="button" className="text-btn subtle-btn" style={{ padding: '0 4px', fontSize: 10 }} onClick={() => onSlotStyleChange({ tint: '' })}>No Tint</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
