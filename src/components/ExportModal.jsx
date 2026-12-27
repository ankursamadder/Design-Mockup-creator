import React, { useEffect, useRef, useState } from 'react';
import { Renderer, Templates } from '../engine/index.js';
import { getRatioSpec } from '../state/studioTypes.js';
import { getResolvedImages } from '../state/imageStore.js';

function PageThumb({ page, assets }) {
  const canvasRef = useRef(null);
  const r = getRatioSpec(page);

  useEffect(() => {
    if (!canvasRef.current) return;
    const scale = Math.min(1, 320 / Math.max(r.width, r.height));
    Renderer.render(
      canvasRef.current,
      { ...page, showGuides: false, selectedOverlayId: null, selectedElementId: null },
      getResolvedImages(page, assets),
      { width: Math.round(r.width * scale), height: Math.round(r.height * scale), isExport: true, isDraft: true }
    );
  }, [page, assets, r.width, r.height]);

  return <canvas ref={canvasRef} />;
}

export default function ExportModal({
  open,
  pages,
  activePageIndex,
  assets,
  onClose,
  onExportSelected,
}) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [format, setFormat] = useState('pdf');
  const [scale, setScale] = useState(2);

  useEffect(() => {
    if (open) {
      setSelectedIds(pages.map((p) => p.id));
    }
  }, [open, pages]);

  if (!open) return null;

  const toggleId = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const chosenPages = pages.filter((p) => selectedIds.includes(p.id));
  const fmtLabel = format === 'pdf' ? 'PDF' : format === 'jpeg' ? 'JPG' : format.toUpperCase();

  return (
    <div className="modal-backdrop" id="batch-export-modal" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card export-batch-card" role="dialog" aria-modal="true" aria-labelledby="batch-export-title">
        <div className="modal-header">
          <div>
            <h3 id="batch-export-title">Export Selected Pages</h3>
            <p className="modal-desc">Pick exact pages to export cleanly as one multi-page PDF or individual PNG, JPG, or WebP files.</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close export modal" onClick={onClose}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="batch-controls-bar">
          <div className="batch-select-pills">
            <button type="button" className="mini-action-btn" onClick={() => setSelectedIds(pages.map((p) => p.id))}>All ({pages.length})</button>
            <button type="button" className="mini-action-btn" onClick={() => setSelectedIds([])}>None</button>
            <button type="button" className="mini-action-btn" onClick={() => setSelectedIds(pages[activePageIndex] ? [pages[activePageIndex].id] : [])}>Active Only</button>
          </div>
          <div className="batch-format-group">
            <div className="segmented" id="batch-format-switcher" role="group" aria-label="Export format">
              {[['pdf', 'PDF'], ['png', 'PNG'], ['jpeg', 'JPG'], ['webp', 'WebP']].map(([id, lbl]) => (
                <button key={id} type="button" className={`seg-btn${format === id ? ' active' : ''}`} onClick={() => setFormat(id)}>
                  {lbl}
                </button>
              ))}
            </div>
            <div className="segmented" id="batch-scale-switcher" role="group" aria-label="Export resolution">
              {[1, 2, 3].map((s) => (
                <button key={s} type="button" className={`seg-btn${scale === s ? ' active' : ''}`} onClick={() => setScale(s)}>
                  {s}×
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="pack-preview-grid batch-pages-grid" id="batch-pages-grid">
          {pages.map((p, idx) => {
            const checked = selectedIds.includes(p.id);
            const r = getRatioSpec(p);
            const tpl = Templates.getById(p.templateId);
            return (
              <button
                key={p.id}
                type="button"
                className={`pack-slide-card batch-page-card${checked ? ' selected' : ''}`}
                onClick={() => toggleId(p.id)}
              >
                <span className={`batch-check${checked ? ' active' : ''}`} aria-hidden="true">{checked ? '✓' : ''}</span>
                <div className="pack-slide-canvas-wrap">
                  <PageThumb page={p} assets={assets} />
                </div>
                <div className="pack-slide-label">
                  <span>P{idx + 1} · {tpl.name}</span>
                  <span className="mono-meta">{r.width * scale}×{r.height * scale}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="modal-footer">
          <span className="mono-meta" id="batch-export-status">
            {chosenPages.length === 0
              ? 'Select at least 1 page'
              : `${chosenPages.length} of ${pages.length} selected · ${scale}× ${fmtLabel}`}
          </span>
          <div className="modal-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>Cancel</button>
            <button
              type="button"
              className="primary-btn"
              id="batch-export-confirm-btn"
              disabled={chosenPages.length === 0}
              onClick={() => onExportSelected(chosenPages, format, scale)}
            >
              Export Selected ({chosenPages.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
