import React, { useEffect, useRef, useState } from 'react';
import { Templates } from '../engine/index.js';
import { getRatioSpec } from '../state/studioTypes.js';

const CORE_RATIOS = [
  { id: '16:9', label: '16:9', title: 'Presentation (1920×1080)' },
  { id: '4:3', label: '4:3', title: 'Portfolio Shot (1600×1200)' },
  { id: '1:1', label: '1:1', title: 'Square Post (1080×1080)' },
  { id: '4:5', label: '4:5', title: 'IG Portrait (1080×1350)' },
  { id: '9:16', label: '9:16', title: 'Story / Reel (1080×1920)' },
];

const EXTRA_RATIOS = [
  { section: 'Digital Banners', items: [
    { id: 'linkedin', label: 'LinkedIn Banner', meta: '1584×396' },
    { id: 'youtube', label: 'YouTube Art', meta: '2560×1440' },
    { id: 'twitter', label: 'X / Header Banner', meta: '1500×500' },
  ]},
  { section: 'Outdoor & Event Banners', items: [
    { id: 'outdoor-vinyl', label: 'Outdoor Vinyl', meta: '2500×1000' },
    { id: 'billboard', label: 'Highway Billboard', meta: '2400×1000' },
    { id: 'rollup', label: 'Roll-Up Stand', meta: '850×2000' },
    { id: 'pole-banner', label: 'Pole Banner', meta: '600×1320' },
  ]},
  { section: 'Print & Cards', items: [
    { id: 'a4', label: 'A4 Flyer', meta: '1240×1754' },
    { id: 'letter', label: 'US Letter Flyer', meta: '1275×1650' },
    { id: 'card', label: 'Business Card', meta: '1050×600' },
  ]},
];

export default function Topbar({
  projectTitle,
  onTitleChange,
  activePage,
  pageCount,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onToggleTheme,
  onReset,
  onRatioChange,
  onCustomSize,
  onCopy,
  onExportPDF,
  onOpenBatchExport,
  onOpenPack,
  onExportRender,
  onSaveProject,
  onOpenProjectFile,
}) {
  const [ratioMenuOpen, setRatioMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState('png');
  const [exportScale, setExportScale] = useState(2);
  const [customW, setCustomW] = useState(activePage.customWidth || 1600);
  const [customH, setCustomH] = useState(activePage.customHeight || 1200);
  const projectInputRef = useRef(null);

  const ratioSpec = getRatioSpec(activePage);
  const isCore = CORE_RATIOS.some((r) => r.id === activePage.ratio);
  const moreLabel = activePage.ratio === 'custom'
    ? `${activePage.customWidth}×${activePage.customHeight}`
    : (isCore ? 'Sizes' : (Templates.RATIOS[activePage.ratio]?.label || activePage.ratio).split(' ')[0]);

  useEffect(() => {
    setCustomW(activePage.customWidth || ratioSpec.width);
    setCustomH(activePage.customHeight || ratioSpec.height);
  }, [activePage.id, activePage.customWidth, activePage.customHeight, ratioSpec.width, ratioSpec.height]);

  useEffect(() => {
    const closeMenus = () => {
      setRatioMenuOpen(false);
      setExportMenuOpen(false);
    };
    document.addEventListener('click', closeMenus);
    return () => document.removeEventListener('click', closeMenus);
  }, []);

  const applyCustom = () => {
    const w = Math.max(200, Math.min(4096, Math.round(Number(customW) || 1600)));
    const h = Math.max(200, Math.min(4096, Math.round(Number(customH) || 1200)));
    onCustomSize(w, h);
    setRatioMenuOpen(false);
  };

  return (
    <header className="topbar" id="topbar">
      <div className="topbar-left">
        <div className="brand-mark" aria-label="STAGE Mockup Studio">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="2.5" y="4.5" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.8" />
            <rect x="9.5" y="9.5" width="12" height="10" rx="2" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" />
          </svg>
          <span className="brand-name">STAGE</span>
          <span className="brand-divider">/</span>
        </div>
        <input
          type="text"
          id="project-title-input"
          className="project-title-input"
          value={projectTitle}
          onChange={(e) => onTitleChange(e.target.value)}
          aria-label="Project title"
          spellCheck="false"
        />
      </div>

      <nav className="topbar-center" aria-label="Page aspect ratio">
        <div className="ratio-bar">
          <div className="segmented ratio-switcher" id="ratio-switcher" role="group" aria-label="Aspect Ratio">
            {CORE_RATIOS.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`seg-btn${activePage.ratio === r.id ? ' active' : ''}`}
                data-ratio={r.id}
                title={r.title}
                onClick={() => onRatioChange(r.id)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="extra-ratio-wrap" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={`more-ratio-btn${!isCore ? ' active' : ''}`}
              id="more-ratio-btn"
              aria-haspopup="menu"
              aria-expanded={ratioMenuOpen}
              title="Banners, flyers & card sizes"
              onClick={() => {
                setRatioMenuOpen((v) => !v);
                setExportMenuOpen(false);
              }}
            >
              <span id="more-ratio-label">{moreLabel}</span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            <div className="export-menu ratio-menu" id="more-ratio-menu" role="menu" hidden={!ratioMenuOpen}>
              {EXTRA_RATIOS.map((group, gi) => (
                <React.Fragment key={group.section}>
                  {gi > 0 && <div className="menu-sep" />}
                  <div className="menu-label">{group.section}</div>
                  {group.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="menu-item"
                      role="menuitem"
                      data-ratio={item.id}
                      onClick={() => {
                        onRatioChange(item.id);
                        setRatioMenuOpen(false);
                      }}
                    >
                      {item.label} <span className="menu-meta">{item.meta}</span>
                    </button>
                  ))}
                </React.Fragment>
              ))}
              <div className="menu-sep" />
              <div className="menu-label">Custom Size (px)</div>
              <div className="custom-size-row">
                <input
                  type="number"
                  id="custom-w-input"
                  className="studio-input mini-num"
                  min="200"
                  max="4096"
                  value={customW}
                  onChange={(e) => setCustomW(e.target.value)}
                  aria-label="Custom width pixels"
                />
                <span className="mono-meta">×</span>
                <input
                  type="number"
                  id="custom-h-input"
                  className="studio-input mini-num"
                  min="200"
                  max="4096"
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value)}
                  aria-label="Custom height pixels"
                />
                <button type="button" className="mini-action-btn" id="apply-custom-size-btn" onClick={applyCustom}>
                  Set
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>

      <div className="topbar-right">
        <div className="undo-redo-group">
          <button type="button" className="icon-btn" id="undo-btn" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!canUndo} onClick={onUndo}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 14 4 9 9 4" />
              <path d="M20 20v-7a4 4 0 0 0-4-4H4" />
            </svg>
          </button>
          <button type="button" className="icon-btn" id="redo-btn" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!canRedo} onClick={onRedo}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 14 20 9 15 4" />
              <path d="M4 20v-7a4 4 0 0 1 4-4h12" />
            </svg>
          </button>
        </div>

        <button type="button" className="icon-btn" id="theme-toggle-btn" title="Toggle light/dark workspace" aria-label="Toggle workspace theme" onClick={onToggleTheme}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        </button>

        <button type="button" className="ghost-btn" id="reset-btn" title="Reset page adjustments" onClick={onReset}>Reset</button>

        <div className="export-group unified-export" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="primary-btn"
            id="export-menu-btn"
            aria-haspopup="menu"
            aria-expanded={exportMenuOpen}
            onClick={() => {
              setExportMenuOpen((v) => !v);
              setRatioMenuOpen(false);
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Export</span>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.85, marginLeft: 1 }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>

          <div className="export-menu export-menu-unified" id="export-menu" role="menu" hidden={!exportMenuOpen}>
            <div className="export-controls-box">
              <div className="export-opt-row">
                <span className="menu-label" style={{ padding: 0 }}>Format</span>
                <div className="segmented export-seg" role="group" aria-label="Export format">
                  {[['png', 'PNG'], ['jpeg', 'JPG'], ['webp', 'WebP'], ['pdf', 'PDF']].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`seg-btn${exportFormat === id ? ' active' : ''}`}
                      onClick={() => setExportFormat(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {exportFormat !== 'pdf' && (
                <div className="export-opt-row">
                  <span className="menu-label" style={{ padding: 0 }}>Size</span>
                  <div className="segmented export-seg" role="group" aria-label="Export scale">
                    {[1, 2, 3].map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        className={`seg-btn${exportScale === sc ? ' active' : ''}`}
                        onClick={() => setExportScale(sc)}
                      >
                        {sc}×
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="export-dim-line">
                {exportFormat === 'pdf'
                  ? `${pageCount} ${pageCount === 1 ? 'page' : 'pages'} · Multi-page PDF`
                  : `${ratioSpec.width * exportScale} × ${ratioSpec.height * exportScale} px · ${exportFormat.toUpperCase()}`}
              </div>

              <button
                type="button"
                id="export-primary-download-btn"
                className="primary-btn export-go-btn"
                onClick={() => {
                  setExportMenuOpen(false);
                  if (exportFormat === 'pdf') onExportPDF();
                  else onExportRender(exportFormat, exportScale);
                }}
              >
                {exportFormat === 'pdf'
                  ? (pageCount > 1 ? `Download PDF (${pageCount} pages)` : 'Download PDF')
                  : `Download ${exportFormat === 'jpeg' ? 'JPG' : exportFormat.toUpperCase()} · ${exportScale}×`}
              </button>
            </div>

            <div className="menu-sep" />
            <button type="button" className="menu-item" id="copy-btn" role="menuitem" onClick={() => { setExportMenuOpen(false); onCopy(); }}>
              Copy PNG to Clipboard <span className="menu-meta">2×</span>
            </button>
            <button type="button" className="menu-item" id="export-pdf-btn" role="menuitem" onClick={() => { setExportMenuOpen(false); onExportPDF(); }}>
              All Pages PDF <span className="menu-meta">{pageCount}p</span>
            </button>
            <button type="button" className="menu-item" id="open-batch-export-btn" role="menuitem" onClick={() => { setExportMenuOpen(false); onOpenBatchExport(); }}>
              Export Selected Pages…
            </button>
            <button type="button" className="menu-item" id="export-pack-btn" role="menuitem" onClick={() => { setExportMenuOpen(false); onOpenPack('portfolio'); }}>
              Showcase Pack…
            </button>
            <button type="button" className="menu-item" role="menuitem" onClick={() => { setExportMenuOpen(false); onOpenPack('campaign'); }}>
              All-Sizes Campaign Pack…
            </button>
            <div className="menu-sep" />
            <div className="menu-label">Project File</div>
            <button type="button" className="menu-item" role="menuitem" onClick={() => { setExportMenuOpen(false); onSaveProject(); }}>
              Save Project (.stage.json)
            </button>
            <button type="button" className="menu-item" role="menuitem" onClick={() => { setExportMenuOpen(false); projectInputRef.current?.click(); }}>
              Open Project…
            </button>
          </div>
          <input
            ref={projectInputRef}
            type="file"
            accept=".json,.stage.json"
            hidden
            onChange={(e) => {
              if (e.target.files?.[0]) onOpenProjectFile(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </header>
  );
}
