import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Renderer, Templates } from '../engine/index.js';
import { getResolvedImages } from '../state/imageStore.js';
import { DEFAULT_SLOT_MEDIA, getRatioSpec } from '../state/studioTypes.js';

const SKIP_KEY = 'stage_skip_quickstart_v1';

const BASE_SHOWCASES = [
  { id: 'macbook', title: 'MacBook Pro', tag: 'Web / Hero', ratio: '16:9', backdrop: 'smart-mesh', extra: { showCaption: true } },
  { id: 'iphone', title: 'iPhone Titanium', tag: 'Mobile UI', ratio: '4:5', backdrop: 'smart-spotlight', extra: { deviceStyle: 'phone' } },
  { id: 'ig-story', title: 'IG Story (Safe Fit)', tag: 'Zero Overlap', ratio: '9:16', backdrop: 'smart-halo', extra: { deviceStyle: 'phone', storyChrome: 'full', storySafeFit: true } },
  { id: 'ig-post', title: 'IG Post', tag: 'Square Feed', ratio: '1:1', backdrop: 'smart-editorial', extra: { deviceStyle: 'card' } },
  { id: 'ig-carousel', title: 'IG Carousel Trio', tag: '3-Slide', ratio: '16:9', backdrop: 'smart-paper', extra: { showCaption: true } },
  { id: 'banner-outdoor', title: 'Outdoor Vinyl', tag: 'Banner', ratio: '16:9', backdrop: 'warm-concrete', extra: { showCaption: false } },
  { id: 'banner-billboard', title: 'Highway Billboard', tag: 'Outdoor', ratio: '16:9', backdrop: 'slate-blue', extra: { showCaption: false } },
  { id: 'banner-rollup', title: 'Roll-Up Stand', tag: 'Event', ratio: '4:5', backdrop: 'alabaster', extra: { showCaption: false } },
  { id: 'flyer-flatlay', title: 'A4 Print Flyer', tag: 'Print', ratio: '4:5', backdrop: 'plaster', extra: { showCaption: false } },
  { id: 'cards', title: 'Business Card Duo', tag: 'Branding', ratio: '16:9', backdrop: 'smart-complementary', extra: { showCaption: true } },
  { id: 'brand-sheet', title: 'Brand Sheet', tag: 'Portfolio', ratio: '16:9', backdrop: 'smart-mesh', extra: { showCaption: true, showPaletteChips: true } },
];

function QuickMockupThumb({ preset, page, assets, isRecommended, onPick }) {
  const ref = useRef(null);
  const ratio = getRatioSpec(page);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const maxDim = Math.max(ratio.width, ratio.height);
    const scale = Math.min(1, 380 / maxDim);
    Renderer.render(canvas, page, getResolvedImages(page, assets), {
      scale,
      isExport: false,
      isDraft: true,
      recordHits: false,
    });
  }, [page, assets, ratio.width, ratio.height]);

  return (
    <button type="button" className={`quickstart-card${isRecommended ? ' recommended' : ''}`} onClick={() => onPick(preset, page)}>
      <div className="quickstart-thumb-wrap">
        <canvas ref={ref} className="quickstart-canvas" />
        {isRecommended && <span className="quickstart-best-pill">Best Match</span>}
      </div>
      <div className="quickstart-meta">
        <span className="quickstart-title">{preset.title}</span>
        <span className="quickstart-tag">{preset.tag}</span>
      </div>
    </button>
  );
}

export default function QuickStartModal({
  open,
  activePage,
  asset = null,
  analysis = null,
  assets = [],
  palette = null,
  onPick,
  onClose,
}) {
  const [dontShow, setDontShow] = useState(() => {
    try { return localStorage.getItem(SKIP_KEY) === '1'; } catch { return false; }
  });

  const recs = analysis?.recommendedTemplates || [];

  const cards = useMemo(() => {
    if (!activePage) return [];
    const sorted = [...BASE_SHOWCASES].sort((a, b) => {
      const ai = recs.indexOf(a.id);
      const bi = recs.indexOf(b.id);
      if (ai >= 0 && bi < 0) return -1;
      if (bi >= 0 && ai < 0) return 1;
      if (ai >= 0 && bi >= 0) return ai - bi;
      return 0;
    });

    const targetAssetId = asset?.id || activePage.slots?.main || 'sample-web';
    const nextPalette = palette?.length >= 5 ? palette : activePage.palette;

    return sorted.map((preset) => {
      const tpl = Templates.getById(preset.id);
      const nextSlots = { ...activePage.slots, main: targetAssetId };
      const isStoryRec = preset.id === 'ig-story';
      const safeFit = isStoryRec ? (analysis?.storyCollision?.risk !== 'none' || true) : false;
      const previewPage = {
        ...activePage,
        templateId: preset.id,
        ratio: preset.ratio,
        backdrop: preset.backdrop || analysis?.idealBackdrop || 'smart-mesh',
        scale: tpl.defaultScale,
        angle: tpl.defaultAngle,
        palette: nextPalette,
        slots: nextSlots,
        slotMedia: {
          ...activePage.slotMedia,
          main: {
            ...DEFAULT_SLOT_MEDIA(),
            fit: isStoryRec ? 'cover' : (analysis?.recommendedFit || 'cover'),
          },
        },
        storySafeFit: safeFit,
        storyChrome: 'full',
        showGuides: false,
        gobo: 'none',
        grain: 10,
        vignette: 12,
        ...preset.extra,
      };
      return { preset, page: previewPage, isRecommended: recs[0] === preset.id };
    });
  }, [activePage, asset?.id, analysis, palette, recs]);

  if (!open || !activePage) return null;

  const handleToggleDontShow = (checked) => {
    setDontShow(checked);
    try {
      if (checked) localStorage.setItem(SKIP_KEY, '1');
      else localStorage.removeItem(SKIP_KEY);
    } catch {
      // Ignore storage failures
    }
  };

  return (
    <div className="modal-backdrop" id="quickstart-modal" role="dialog" aria-modal="true" aria-label="Pick a ready mockup" onClick={onClose}>
      <div className="modal-card quickstart-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2 className="modal-title">Pick a ready mockup</h2>
            <p className="modal-sub">
              {asset
                ? `Generated ${cards.length} instant showcases with "${asset.name}"${analysis ? ` · Detected ${analysis.typeLabel} (${analysis.width}×${analysis.height})` : ''}.`
                : 'Choose a ready-made showcase scene for your active design.'}
            </p>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="quickstart-grid">
          {cards.map(({ preset, page, isRecommended }) => (
            <QuickMockupThumb
              key={preset.id}
              preset={preset}
              page={page}
              assets={assets}
              isRecommended={isRecommended}
              onPick={(p, preview) => {
                onPick(p, preview);
                onClose();
              }}
            />
          ))}
        </div>

        <div className="modal-footer">
          <label className="mini-check">
            <input type="checkbox" checked={dontShow} onChange={(e) => handleToggleDontShow(e.target.checked)} />
            <span>Don't show automatically after upload</span>
          </label>
          <button type="button" className="ghost-btn" onClick={onClose}>Keep Current</button>
        </div>
      </div>
    </div>
  );
}

export function shouldAutoOpenQuickStart() {
  try { return localStorage.getItem(SKIP_KEY) !== '1'; } catch { return true; }
}
