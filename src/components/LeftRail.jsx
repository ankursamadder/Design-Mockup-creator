import React, { useState } from 'react';
import { Analyzer, Templates } from '../engine/index.js';
import { DEFAULT_SLOT_MEDIA } from '../state/studioTypes.js';

const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'multi', label: 'Grid' },
  { id: 'devices', label: 'Devices' },
  { id: 'social', label: 'Social' },
  { id: 'banners', label: 'Banners' },
  { id: 'print', label: 'Print' },
  { id: 'cards', label: 'Cards' },
];

export default function LeftRail({
  assets,
  activeAssetId,
  activePage,
  analysis,
  category,
  onCategoryChange,
  onUploadClick,
  onDropFiles,
  onSelectAsset,
  onRemoveAsset,
  onSelectTemplate,
  onFixCrop,
  onOpenQuickStart,
}) {
  const [dragOver, setDragOver] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const media = activePage.slotMedia[activePage.activeSlot] || DEFAULT_SLOT_MEDIA();
  const crop = analysis ? Analyzer.getCropRisk(analysis, activePage.templateId, activePage.activeSlot, media.fit) : { risk: 'none' };
  const q = searchQuery.trim().toLowerCase();
  const filteredTemplates = Templates.LIST.filter((t) => {
    const matchesCat = category === 'all' || t.category === category;
    if (!matchesCat) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q)
    );
  });

  return (
    <aside className="rail rail-left" aria-label="Designs and Showcase Layouts">
      <section className="panel-section">
        <div className="section-header">
          <h2 className="section-title">Your Designs</h2>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {onOpenQuickStart && (
              <button type="button" className="text-btn subtle-btn" id="open-quickstart-btn" title="Browse ready mockups with your active design" onClick={onOpenQuickStart}>
                Mockups
              </button>
            )}
            <button type="button" className="text-btn" id="upload-trigger-btn" onClick={onUploadClick}>+ Upload</button>
          </div>
        </div>

        <div
          className={`dropzone${dragOver ? ' drag-over' : ''}`}
          id="dropzone"
          role="button"
          tabIndex={0}
          aria-label="Upload design files"
          onClick={onUploadClick}
          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onUploadClick(); } }}
          onDragEnter={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            onDropFiles(e.dataTransfer.files);
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
          </svg>
          <span className="dropzone-label">Drop images or click</span>
          <span className="dropzone-hint">PNG, JPG, SVG, WebP</span>
        </div>

        <div className="asset-grid" id="asset-grid" aria-label="Uploaded and sample designs">
          {assets.map((asset) => (
            <div
              key={asset.id}
              className={`asset-thumb${asset.id === activeAssetId ? ' active' : ''}`}
              title={`${asset.name} — Click to place`}
              role="button"
              tabIndex={0}
              onClick={() => onSelectAsset(asset.id)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectAsset(asset.id); } }}
            >
              <img src={asset.thumbSrc || asset.src} alt={asset.name} loading="lazy" crossOrigin="anonymous" />
              <span className="asset-thumb-tag">{asset.name}</span>
              {!asset.isSample && (
                <button
                  type="button"
                  className="asset-delete"
                  title="Remove design"
                  onClick={(e) => { e.stopPropagation(); onRemoveAsset(asset.id); }}
                >
                  ×
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <details className="inspector-group analyzer-section calm-analyzer" id="analyzer-card" open={crop.risk !== 'none'}>
        <summary className="group-summary">
          <span className="section-title">Design Check</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {crop.risk !== 'none' && <span className="tab-warn-dot" title="Crop warning — click Smart Fit" />}
            <span
              className={`quality-pill ${analysis ? analysis.quality.level : 'good'}`}
              id="analysis-quality"
              title={analysis?.quality.detail || ''}
            >
              {analysis ? analysis.quality.label : '—'}
            </span>
          </span>
        </summary>
        <div className="group-body">
          <div className="analysis-grid">
            <div className="analysis-stat">
              <span className="analysis-key">Type</span>
              <span className="analysis-val" id="analysis-type">{analysis ? analysis.typeLabel : 'Analyzing…'}</span>
            </div>
            <div className="analysis-stat">
              <span className="analysis-key">Size</span>
              <span className="analysis-val mono-val" id="analysis-dims">{analysis ? `${analysis.width}×${analysis.height}` : '—'}</span>
            </div>
            <div className="analysis-stat">
              <span className="analysis-key">Mood</span>
              <span className="analysis-val" id="analysis-mood">{analysis ? `${analysis.tone} · ${analysis.vibrancy}` : '—'}</span>
            </div>
            <div className="analysis-stat">
              <span className="analysis-key">Alpha</span>
              <span className="analysis-val" id="analysis-alpha">
                {analysis ? (analysis.isCutoutLogo ? 'Logo Cutout' : analysis.hasTransparency ? 'Transparent' : 'Opaque') : '—'}
              </span>
            </div>
          </div>

          <div className="crop-warning" id="crop-warning" hidden={crop.risk === 'none'}>
            <span id="crop-warning-text">{crop.message || ''}</span>
            <button type="button" className="text-btn subtle-btn" id="crop-fix-btn" onClick={onFixCrop}>Smart Fit</button>
          </div>

          <div className="rec-block">
            <span className="analysis-key">Best Layouts</span>
            <div className="rec-chips" id="analysis-recs">
              {analysis?.recommendedTemplates.slice(0, 3).map((tplId) => {
                const tpl = Templates.getById(tplId);
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    className={`rec-chip${tpl.id === activePage.templateId ? ' active' : ''}`}
                    onClick={() => onSelectTemplate(tpl.id, { preserveCurrentSlot: true })}
                  >
                    {tpl.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </details>

      <section className="panel-section templates-section">
        <div className="section-header">
          <h2 className="section-title">Layouts &amp; Scenes</h2>
          <span className="count-badge" id="template-count">{filteredTemplates.length}</span>
        </div>

        <div className="template-search-wrap">
          <svg className="template-search-icon" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <line x1="16.5" y1="16.5" x2="21" y2="21" />
          </svg>
          <input
            type="search"
            id="template-search-input"
            className="template-search-input"
            placeholder="Find mockup… (story, billboard)"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search mockup templates"
          />
          {searchQuery && (
            <button
              type="button"
              className="template-search-clear"
              aria-label="Clear search"
              onClick={() => setSearchQuery('')}
            >
              ×
            </button>
          )}
        </div>

        <div className="filter-tabs" id="category-tabs" role="tablist" aria-label="Scene categories">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`filter-tab${category === c.id ? ' active' : ''}`}
              role="tab"
              aria-selected={category === c.id}
              data-cat={c.id}
              onClick={() => onCategoryChange(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="template-list" id="template-list" aria-label="Available mockup templates">
          {filteredTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              className={`template-card${tpl.id === activePage.templateId ? ' active' : ''}`}
              data-template-id={tpl.id}
              onClick={() => onSelectTemplate(tpl.id)}
            >
              <span className="template-icon" dangerouslySetInnerHTML={{ __html: tpl.icon }} />
              <span className="template-info">
                <span className="template-name">{tpl.name}</span>
                <span className="template-desc">{tpl.desc}</span>
              </span>
              <span className="template-slots-badge">{`${tpl.slots.length}×`}</span>
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
}
