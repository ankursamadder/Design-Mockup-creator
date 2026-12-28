import React, { useEffect, useRef } from 'react';
import { Renderer, Templates } from '../engine/index.js';
import { ALL_SLOT_KEYS, getRatioSpec } from '../state/studioTypes.js';
import { getAssetById, getAssetPreviewImage, getResolvedImages } from '../state/imageStore.js';

function SlidePreview({ slide, assets, packMode }) {
  const canvasRef = useRef(null);
  const r = getRatioSpec(slide.overrides);

  useEffect(() => {
    if (!canvasRef.current) return;
    const imgs = getResolvedImages(slide.overrides, assets);
    const thumbScale = Math.min(1, 440 / Math.max(r.width, r.height));
    const slideSlots = {};
    ALL_SLOT_KEYS.forEach((sid) => {
      const asset = getAssetById(assets, slide.overrides.slots[sid]);
      slideSlots[sid] = getAssetPreviewImage(asset);
    });
    Renderer.render(
      canvasRef.current,
      { ...slide.overrides, showGuides: false },
      { ...imgs, slots: slideSlots },
      { width: Math.round(r.width * thumbScale), height: Math.round(r.height * thumbScale), isExport: false, isDraft: true }
    );
  }, [slide, assets, r.width, r.height]);

  return (
    <div className="pack-slide-card">
      <div className="pack-slide-canvas-wrap">
        <canvas ref={canvasRef} />
      </div>
      <div className="pack-slide-label">
        <span>{slide.label}</span>
        <span className="mono-meta">
          {packMode === 'campaign' ? `${r.width}×${r.height}` : Templates.getById(slide.overrides.templateId).name}
        </span>
      </div>
    </div>
  );
}

export default function PackModal({
  open,
  packMode,
  slides,
  assets,
  activePage,
  onModeChange,
  onClose,
  onDownloadPNGs,
  onDownloadPDF,
}) {
  if (!open) return null;
  const r = getRatioSpec(activePage);

  return (
    <div className="modal-backdrop" id="pack-modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="pack-modal-title">
        <div className="modal-header">
          <div>
            <h3 id="pack-modal-title">Export Showcase Pack</h3>
            <p className="modal-desc">Download a coordinated portfolio deck or a full multi-size social, banner, flyer, and card campaign.</p>
          </div>
          <button type="button" className="icon-btn" id="pack-close-btn" aria-label="Close modal" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="pack-mode-bar">
          <div className="segmented" id="pack-mode-switcher" role="group" aria-label="Export pack mode">
            <button type="button" className={`seg-btn${packMode === 'portfolio' ? ' active' : ''}`} onClick={() => onModeChange('portfolio')}>
              Portfolio Deck (4)
            </button>
            <button type="button" className={`seg-btn${packMode === 'campaign' ? ' active' : ''}`} onClick={() => onModeChange('campaign')}>
              All-Sizes Campaign ({packMode === 'campaign' ? slides.length : 8})
            </button>
          </div>
        </div>

        <div className={`pack-preview-grid${packMode === 'campaign' ? ' campaign-grid' : ''}`} id="pack-preview-grid">
          {slides.map((s) => (
            <SlidePreview key={s.slug} slide={s} assets={assets} packMode={packMode} />
          ))}
        </div>

        <div className="modal-footer">
          <span className="mono-meta" id="pack-status">
            {packMode === 'campaign' ? `${slides.length} native-size assets (PNG or single PDF)` : `${slides.length} portfolio slides · ${r.width}×${r.height}`}
          </span>
          <div className="modal-actions">
            <button type="button" className="ghost-btn" id="pack-cancel-btn" onClick={onClose}>Cancel</button>
            <button type="button" className="secondary-btn" id="pack-pdf-btn" onClick={onDownloadPDF}>Save as PDF</button>
            <button type="button" className="primary-btn" id="pack-download-btn" onClick={onDownloadPNGs}>Download PNGs</button>
          </div>
        </div>
      </div>
    </div>
  );
}
