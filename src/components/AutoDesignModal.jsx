import React, { useEffect, useRef } from 'react';
import { Renderer, Templates } from '../engine/index.js';
import { getResolvedImages } from '../state/imageStore.js';
import { getRatioSpec } from '../state/studioTypes.js';

function MiniCanvas({ page, assets, label, badge }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !page) return;
    const ratio = getRatioSpec(page);
    const maxDim = Math.max(ratio.width, ratio.height);
    const scale = Math.min(1, 560 / maxDim);
    Renderer.render(canvas, page, getResolvedImages(page, assets), {
      scale,
      isExport: false,
      isDraft: false,
      recordHits: false,
    });
  }, [page, assets]);

  return (
    <div className="auto-preview-card">
      <div className="auto-preview-head">
        <span className="auto-preview-label">{label}</span>
        {badge && <span className="auto-preview-badge">{badge}</span>}
      </div>
      <div className="auto-preview-frame">
        <canvas ref={ref} className="auto-preview-canvas" />
      </div>
    </div>
  );
}

export default function AutoDesignModal({
  open,
  currentPage,
  proposedPage,
  changes = [],
  assets = [],
  onApply,
  onClose,
}) {
  if (!open || !currentPage || !proposedPage) return null;

  const curTpl = Templates.getById(currentPage.templateId);
  const propTpl = Templates.getById(proposedPage.templateId);
  const curRatio = getRatioSpec(currentPage);
  const propRatio = getRatioSpec(proposedPage);

  return (
    <div className="modal-backdrop" id="auto-design-modal" role="dialog" aria-modal="true" aria-label="Auto design preview" onClick={onClose}>
      <div className="modal-card auto-design-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Auto design preview</h2>
            <p className="modal-sub">Combines smart layout matching, safe fit, and asset-tuned backdrop styling.</p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="auto-design-body">
          <div className="auto-preview-grid">
            <MiniCanvas
              page={currentPage}
              assets={assets}
              label="Current"
              badge={`${curTpl.name} · ${curRatio.width}×${curRatio.height}`}
            />
            <MiniCanvas
              page={proposedPage}
              assets={assets}
              label="Proposed"
              badge={`${propTpl.name} · ${propRatio.width}×${propRatio.height}`}
            />
          </div>

          <div className="auto-changes-box">
            <div className="auto-changes-title">What will change</div>
            {changes.length > 0 ? (
              <ul className="auto-changes-list">
                {changes.map((item, i) => (
                  <li key={i}>
                    <span className="change-key">{item.label}</span>
                    <span className="change-val">{item.value}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="inline-hint">Your current page is already well matched to this design.</p>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <span className="modal-footer-note">You can Undo immediately after applying.</span>
          <div className="modal-footer-actions">
            <button type="button" className="ghost-btn" onClick={onClose}>Cancel</button>
            <button type="button" className="primary-btn" id="apply-auto-design-btn" onClick={onApply}>
              Apply Auto design
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
