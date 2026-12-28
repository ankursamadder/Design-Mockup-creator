import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Palette, Templates } from '../engine/index.js';
import { DEFAULT_SLOT_MEDIA, getRatioSpec, getSlotLabel, isIGSceneOrCell, supportsDeviceStyle } from '../state/studioTypes.js';
import { extractCaptionStyle } from '../state/brandKits.js';

const INSPECTOR_TABS = [
  { id: 'bg', label: 'Background' },
  { id: 'frame', label: 'Frame' },
  { id: 'image', label: 'Image' },
  { id: 'text', label: 'Text' },
];

const DEVICE_STYLES = [
  { id: 'phone', label: 'iPhone', title: 'Titanium iPhone with Dynamic Island' },
  { id: 'android', label: 'Android', title: 'Thin-bezel Android punch-hole' },
  { id: 'clay', label: 'Clay', title: 'Minimal sculpted matte clay frame' },
  { id: 'card', label: 'Card', title: 'Flat rounded Story/Post card' },
  { id: 'frameless', label: 'None', title: 'Edge-to-edge frameless' },
];

const SHADOW_STYLES = [
  { id: 'ambient', label: 'Soft' },
  { id: 'directional', label: 'Side' },
  { id: 'warm', label: 'Warm' },
  { id: 'hard', label: 'Hard' },
];

const FRAME_OPTS = [
  { id: 'card', label: 'Card' },
  { id: 'ig-post', label: 'IG' },
  { id: 'phone', label: 'Phone' },
  { id: 'browser', label: 'Web' },
  { id: 'poster', label: 'Print' },
];

const ALIGN_BTNS = [
  ['left', 'L', 'Align Left'],
  ['centerH', 'CH', 'Center Horizontally'],
  ['right', 'R', 'Align Right'],
  ['top', 'T', 'Align Top'],
  ['centerV', 'CV', 'Center Vertically'],
  ['bottom', 'B', 'Align Bottom'],
  ['distH', '⇔', 'Distribute Horizontally (3+ unlocked)'],
  ['distV', '⇕', 'Distribute Vertically (3+ unlocked)'],
];

function RangeRow({ id, label, value, min, max, display, defaultValue = undefined, onChange }) {
  return (
    <div className="control-block">
      <div className="control-row">
        <label className="control-label" htmlFor={id}>{label}</label>
        <span className="control-val">{display}</span>
      </div>
      <input
        id={id}
        type="range"
        className="studio-slider"
        min={min}
        max={max}
        value={value}
        title={defaultValue !== undefined ? 'Double-click to reset' : undefined}
        onDoubleClick={defaultValue !== undefined ? () => onChange(defaultValue) : undefined}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function ItemEditorFields({
  item,
  assets,
  idPrefix,
  scope,
  onChange,
  onAction,
  onAlignItems,
}) {
  const locked = Boolean(item.locked);
  return (
    <>
      {item.type === 'image' && (
        <>
          <div className="control-block">
            <label className="control-label" htmlFor={`${idPrefix}-img-asset`}>Design / Image</label>
            <select
              id={`${idPrefix}-img-asset`}
              className="studio-input"
              value={item.assetId || ''}
              onChange={(e) => onChange({ assetId: e.target.value })}
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div className="control-block">
            <label className="control-label">Frame Style</label>
            <div className="segmented seg-wrap" id={`${idPrefix}-frame-switcher`}>
              {FRAME_OPTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`seg-btn${(item.frame || 'card') === f.id ? ' active' : ''}`}
                  onClick={() => onChange({ frame: f.id })}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="control-block">
            <label className="control-label">Fit</label>
            <div className="segmented">
              {[['cover', 'Fill'], ['contain', 'Fit'], ['smart', 'Smart']].map(([id, label]) => (
                <button key={id} type="button" className={`seg-btn${(item.fit || 'cover') === id ? ' active' : ''}`} onClick={() => onChange({ fit: id })}>{label}</button>
              ))}
            </div>
          </div>
        </>
      )}

      {item.type === 'watermark' && (
        <>
          <div className="control-block">
            <label className="control-label" htmlFor={`${idPrefix}-wm-asset`}>Logo / Image</label>
            <select
              id={`${idPrefix}-wm-asset`}
              className="studio-input"
              value={item.assetId || ''}
              onChange={(e) => onChange({ assetId: e.target.value })}
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div className="control-block">
            <label className="control-label">Fit</label>
            <div className="segmented">
              {[['contain', 'Contain'], ['cover', 'Cover']].map(([id, label]) => (
                <button key={id} type="button" className={`seg-btn${(item.fit || 'contain') === id ? ' active' : ''}`} onClick={() => onChange({ fit: id })}>{label}</button>
              ))}
            </div>
          </div>
        </>
      )}

      {(item.type === 'text' || item.type === 'badge') && (
        <>
          <div className="control-block">
            <label className="control-label" htmlFor={`${idPrefix}-text-input`}>Text</label>
            {item.type === 'text' ? (
              <textarea
                id={`${idPrefix}-text-input`}
                className="studio-textarea"
                rows="2"
                value={item.text || ''}
                onChange={(e) => onChange({ text: e.target.value }, true)}
              />
            ) : (
              <input
                type="text"
                id={`${idPrefix}-text-input`}
                className="studio-input"
                value={item.text || ''}
                onChange={(e) => onChange({ text: e.target.value }, true)}
              />
            )}
          </div>
          <div className="control-grid-2">
            <div className="control-block">
              <label className="control-label">Font</label>
              <div className="segmented seg-wrap">
                {[['serif', 'Ser'], ['sans', 'San'], ['mono', 'Mon']].map(([f, lbl]) => (
                  <button
                    key={f}
                    type="button"
                    className={`seg-btn${(item.font || (item.type === 'badge' ? 'mono' : 'serif')) === f ? ' active' : ''}`}
                    onClick={() => onChange({ font: f })}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="control-block">
              <label className="control-label">Weight</label>
              <div className="segmented seg-wrap">
                {[400, 600, 700].map((w) => (
                  <button
                    key={w}
                    type="button"
                    className={`seg-btn${(item.fontWeight || (item.type === 'badge' ? 700 : 600)) === w ? ' active' : ''}`}
                    onClick={() => onChange({ fontWeight: w })}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="control-grid-2">
            <RangeRow id={`${idPrefix}-font-size`} label="Size" value={item.fontSize || (item.type === 'badge' ? 18 : 42)} min={10} max={110} display={String(item.fontSize || (item.type === 'badge' ? 18 : 42))} onChange={(v) => onChange({ fontSize: v }, true)} />
            <RangeRow id={`${idPrefix}-tracking`} label="Track" value={item.letterSpacing ?? 0} min={-2} max={12} display={`${item.letterSpacing ?? 0}`} onChange={(v) => onChange({ letterSpacing: v }, true)} />
          </div>
          {item.type === 'text' && (
            <div className="control-grid-2">
              <div className="control-block">
                <label className="control-label">Align</label>
                <div className="segmented">
                  {[['left', 'L'], ['center', 'C'], ['right', 'R']].map(([al, lbl]) => (
                    <button key={al} type="button" className={`seg-btn${(item.align || 'center') === al ? ' active' : ''}`} onClick={() => onChange({ align: al })}>{lbl}</button>
                  ))}
                </div>
              </div>
              <div className="control-block">
                <label className="control-label">BG Pill</label>
                <div className="segmented">
                  {[['none', 'Off'], ['pill', 'Pill'], ['bar', 'Box']].map(([bm, lbl]) => (
                    <button key={bm} type="button" className={`seg-btn${(item.bgMode || 'none') === bm ? ' active' : ''}`} onClick={() => onChange({ bgMode: bm })}>{lbl}</button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <div className="control-grid-2">
            <div className="control-block color-custom-row-stack">
              <label className="control-label" htmlFor={`${idPrefix}-text-color`}>Text Color</label>
              <input type="color" id={`${idPrefix}-text-color`} className="mini-color" value={/^#[0-9a-f]{6}$/i.test(item.color) ? item.color : '#f3f2ee'} onChange={(e) => onChange({ color: e.target.value }, true)} />
            </div>
            {(item.type === 'badge' || (item.bgMode && item.bgMode !== 'none')) && (
              <div className="control-block color-custom-row-stack">
                <label className="control-label" htmlFor={`${idPrefix}-bg-color`}>BG Color</label>
                <input type="color" id={`${idPrefix}-bg-color`} className="mini-color" value={/^#[0-9a-f]{6}$/i.test(item.bgColor) ? item.bgColor : '#d47c54'} onChange={(e) => onChange({ bgColor: e.target.value }, true)} />
              </div>
            )}
          </div>
        </>
      )}

      {item.type === 'divider' && (
        <div className="control-grid-2">
          <RangeRow id={`${idPrefix}-thick`} label="Thickness" value={item.thickness ?? 2} min={1} max={14} display={`${item.thickness ?? 2}px`} onChange={(v) => onChange({ thickness: v }, true)} />
          <div className="control-block color-custom-row-stack">
            <div className="control-row" style={{ marginBottom: 3 }}>
              <label className="control-label" htmlFor={`${idPrefix}-div-color`}>Color</label>
              <button
                type="button"
                className="text-btn subtle-btn"
                style={{ padding: 0, fontSize: 10 }}
                onClick={() => onChange({ vertical: !item.vertical, w: item.vertical ? 0.62 : 0.04, h: item.vertical ? 0.03 : 0.62 })}
              >
                {item.vertical ? 'Horiz' : 'Vert'}
              </button>
            </div>
            <input type="color" id={`${idPrefix}-div-color`} className="mini-color" value={/^#[0-9a-f]{6}$/i.test(item.color) ? item.color : '#ffffff'} onChange={(e) => onChange({ color: e.target.value }, true)} />
          </div>
        </div>
      )}

      {item.type === 'shape' && (
        <>
          <div className="control-block">
            <div className="control-row">
              <label className="control-label" htmlFor={`${idPrefix}-glass`}>Frosted Glass</label>
              <label className="toggle-switch">
                <input id={`${idPrefix}-glass`} type="checkbox" checked={Boolean(item.glass)} onChange={(e) => onChange({ glass: e.target.checked })} />
                <span className="toggle-track" />
              </label>
            </div>
          </div>
          <div className="control-grid-2">
            <div className="control-block color-custom-row-stack">
              <label className="control-label" htmlFor={`${idPrefix}-shape-bg`}>Fill</label>
              <input type="color" id={`${idPrefix}-shape-bg`} className="mini-color" value={/^#[0-9a-f]{6}$/i.test(item.bgColor) ? item.bgColor : '#ffffff'} onChange={(e) => onChange({ bgColor: e.target.value }, true)} />
            </div>
            <div className="control-block color-custom-row-stack">
              <label className="control-label" htmlFor={`${idPrefix}-shape-border`}>Border Col</label>
              <input type="color" id={`${idPrefix}-shape-border`} className="mini-color" value={/^#[0-9a-f]{6}$/i.test(item.borderColor) ? item.borderColor : '#ffffff'} onChange={(e) => onChange({ borderColor: e.target.value }, true)} />
            </div>
          </div>
        </>
      )}

      <div className="control-grid-2">
        <RangeRow id={`${idPrefix}-rotation`} label="Tilt" value={item.rotation || 0} min={-45} max={45} display={`${item.rotation || 0}°`} onChange={(v) => onChange({ rotation: v }, true)} />
        <RangeRow id={`${idPrefix}-opacity`} label="Opacity" value={item.opacity ?? 100} min={10} max={100} display={`${item.opacity ?? 100}%`} onChange={(v) => onChange({ opacity: v }, true)} />
      </div>

      {item.type !== 'divider' && (
        <div className="control-grid-2">
          <RangeRow id={`${idPrefix}-radius`} label="Corners" value={item.radius ?? 14} min={0} max={48} display={String(item.radius ?? 14)} onChange={(v) => onChange({ radius: v }, true)} />
          <RangeRow id={`${idPrefix}-border`} label="Border" value={item.borderWidth ?? 0} min={0} max={10} display={String(item.borderWidth ?? 0)} onChange={(v) => onChange({ borderWidth: v }, true)} />
        </div>
      )}

      {onAlignItems && (
        <div className="control-block">
          <label className="control-label">Align &amp; Distribute</label>
          <div className="align-grid">
            {ALIGN_BTNS.map(([mode, lbl, title]) => (
              <button key={mode} type="button" className="mini-action-btn align-btn" title={title} onClick={() => onAlignItems(mode, scope)}>
                {lbl}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="element-actions-row element-actions-5">
        <button type="button" className={`mini-action-btn lock-btn${locked ? ' active' : ''}`} title={locked ? 'Unlock item' : 'Lock item'} onClick={() => onAction('lock')}>
          {locked ? 'Unlock' : 'Lock'}
        </button>
        <button type="button" className="mini-action-btn" onClick={() => onAction('back')}>Back</button>
        <button type="button" className="mini-action-btn" onClick={() => onAction('front')}>Front</button>
        <button type="button" className="mini-action-btn" onClick={() => onAction('dup')}>Copy</button>
        <button type="button" className="mini-action-btn danger-hover" disabled={locked} onClick={() => onAction('del')}>Del</button>
      </div>
    </>
  );
}

export default function RightInspector({
  activePage,
  pageCount = 1,
  assets = [],
  analysis = null,
  brandKits = [],
  requestedTab = null,
  onRequestedTabHandled,
  onSaveBrandKit,
  onUpdateBrandKit,
  onDeleteBrandKit,
  onApplyBrandKit,
  onApplyStyleToAll,
  onCustomSize,
  onPatchPage,
  onApplyPreset,
  onMediaChange,
  onResetMedia,
  onRotate,
  onFlipH,
  onFlipV,
  onIGMetaChange,
  onStoryPropsChange,
  onSlotStyleChange,
  onResetSlotStyle,
  onElementChange,
  onBoardAction,
  onAddOverlay,
  onSelectOverlay,
  onOverlayChange,
  onOverlayAction,
  onAlignItems,
  onUploadBackdrop,
  onPickPaletteColor,
}) {
  const bgInputRef = useRef(null);
  const [activeTab, setActiveTab] = useState('bg');
  const [selectedKitId, setSelectedKitId] = useState(brandKits[0]?.id || '');
  const [includeLogo, setIncludeLogo] = useState(true);
  const ratioSpec = getRatioSpec(activePage);
  const [sizeW, setSizeW] = useState(ratioSpec.width);
  const [sizeH, setSizeH] = useState(ratioSpec.height);

  useEffect(() => {
    setSizeW(ratioSpec.width);
    setSizeH(ratioSpec.height);
  }, [activePage.id, ratioSpec.width, ratioSpec.height]);

  useEffect(() => {
    if (!brandKits.some((k) => k.id === selectedKitId)) {
      setSelectedKitId(brandKits[0]?.id || '');
    }
  }, [brandKits, selectedKitId]);

  useEffect(() => {
    if (requestedTab) {
      setActiveTab(requestedTab);
      onRequestedTabHandled?.();
    }
  }, [requestedTab, onRequestedTabHandled]);

  const activeKit = brandKits.find((k) => k.id === selectedKitId) || brandKits[0] || null;
  const paletteKey = (activePage.palette || []).join(',');
  const smartBackdropSchemes = useMemo(
    () => Palette.getSmartBackdropSchemes(activePage.palette),
    [paletteKey] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const tpl = Templates.getById(activePage.templateId);
  const overlays = activePage.overlays || [];
  const selOv = activePage.selectedOverlayId ? overlays.find((o) => o.id === activePage.selectedOverlayId) : null;
  const isOvTarget = Boolean(selOv && (selOv.type === 'image' || selOv.type === 'watermark'));
  const isStory = isOvTarget ? (selOv.frame === 'phone' && Boolean(selOv.storyChrome)) : (activePage.templateId === 'ig-story');
  const isIGPostCard = isOvTarget ? (selOv.frame === 'ig-post') : (activePage.templateId === 'ig-post');
  const isSocialBanner = !isOvTarget && activePage.templateId === 'banner-social';
  const isLinkedInBanner = !isOvTarget && activePage.templateId === 'banner-linkedin';
  const media = {
    ...DEFAULT_SLOT_MEDIA(),
    ...(isOvTarget ? (selOv.media || { fit: selOv.fit || 'cover' }) : (activePage.slotMedia[activePage.activeSlot] || {})),
  };
  const showDevice = supportsDeviceStyle(activePage);
  const showIG = isOvTarget
    ? (selOv.frame === 'ig-post' || (selOv.frame === 'phone' && Boolean(selOv.storyChrome)))
    : isIGSceneOrCell(activePage, activePage.activeSlot);
  const showCardStyle = !isOvTarget && Boolean(tpl.isMulti || activePage.templateId === 'ig-carousel' || activePage.templateId === 'ig-post');
  const cardStyle = activePage.slotStyle?.[activePage.activeSlot] || {};
  const igMeta = isOvTarget ? (selOv.meta || {}) : (activePage.slotMeta?.[activePage.activeSlot] || {});
  const defaultLiked = !isOvTarget && activePage.templateId === 'ig-carousel' && activePage.activeSlot === 'secondary';
  const defaultVerified = !isOvTarget && (activePage.templateId === 'ig-post' || activePage.templateId === 'ig-carousel');
  const defaultStoryRing = !isStory;
  const curSlotLabel = isOvTarget ? `${selOv.frame || 'card'} copy` : getSlotLabel(activePage, activePage.activeSlot);

  const storyChrome = isOvTarget ? (selOv.storyChrome || 'full') : (activePage.storyChrome || 'full');
  const isStorySafe = isOvTarget
    ? (Boolean(selOv.storySafeFit) || media.fit === 'safe')
    : (Boolean(activePage.storySafeFit) || media.fit === 'safe');
  const storyCollision = analysis?.storyCollision;
  const hasStoryWarning = isStory && storyChrome !== 'off' && !isStorySafe && storyCollision && storyCollision.risk !== 'none';

  const hasCustomColor = activePage.backdrop === 'custom-color' || activePage.backdrop === 'palette-gradient';

  return (
    <aside className="rail rail-right" aria-label="Customize current page">
      <div className="inspector-tabs" role="tablist" aria-label="Inspector sections">
        {INSPECTOR_TABS.map((t) => {
          const warn = t.id === 'image' && hasStoryWarning;
          const label = t.id === 'text' && (showIG || isSocialBanner || isLinkedInBanner) ? 'Content' : t.label;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`inspector-tab-${t.id}`}
              aria-selected={activeTab === t.id}
              className={`inspector-tab${activeTab === t.id ? ' active' : ''}`}
              onClick={() => setActiveTab(t.id)}
            >
              <span>{label}</span>
              {warn && <span className="tab-warn-dot" title="Story UI covers artwork — open Image tab to fix" />}
            </button>
          );
        })}
      </div>

      <div className="inspector-scroll">
        {/* ==================== TAB 1: BACKGROUND ==================== */}
        {activeTab === 'bg' && (
          <>
            <section className="inspector-pane-section">
              <div className="pane-header">
                <span className="section-title">Quick Style</span>
                <span className="mono-hint">1-Click</span>
              </div>
              <div className="style-preset-grid" id="style-preset-grid">
                {Templates.STYLE_PRESETS.map((p) => {
                  const dotColor = p.backdrop === 'graphite'
                    ? '#242428'
                    : p.backdrop === 'plaster'
                      ? '#e6d8c3'
                      : p.backdrop === 'linen'
                        ? '#dacab5'
                        : p.backdrop === 'palette-gradient'
                          ? (activePage.palette?.[2] || '#c8b8a6')
                          : '#f1eee8';
                  return (
                    <button key={p.id} type="button" className="style-preset-btn" onClick={() => onApplyPreset(p)}>
                      <span className="style-preset-dot" style={{ background: dotColor }} />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="inspector-pane-section">
              <div className="pane-header">
                <span className="section-title">Backdrop</span>
                <button type="button" className="text-btn" id="bg-upload-btn" onClick={() => bgInputRef.current?.click()}>+ Photo</button>
                <input ref={bgInputRef} type="file" id="bg-file-input" accept="image/*" hidden onChange={(e) => { if (e.target.files?.[0]) onUploadBackdrop(e.target.files[0]); e.target.value = ''; }} />
              </div>

              <div className="backdrop-grid" id="backdrop-grid" role="radiogroup" aria-label="Backdrop presets">
                {Templates.BACKDROPS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    className={`bg-swatch${bg.id === activePage.backdrop ? ' active' : ''}${bg.type === 'transparent' ? ' transparent-bg' : ''}`}
                    title={bg.label}
                    style={
                      bg.type === 'image'
                        ? { backgroundImage: `url('${bg.thumb}')` }
                        : bg.type === 'gradient'
                          ? { background: `linear-gradient(135deg, ${bg.from}, ${bg.to})` }
                          : undefined
                    }
                    onClick={() => onPatchPage({ backdrop: bg.id })}
                  />
                ))}
              </div>

              <div className="control-block">
                <div className="control-row">
                  <label className="control-label">Smart From Asset</label>
                  <span className="mono-hint">Auto-tuned</span>
                </div>
                <div className="smart-bg-grid" id="smart-bg-grid" role="radiogroup" aria-label="Asset-matched backgrounds">
                  {smartBackdropSchemes.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`smart-bg-card${activePage.backdrop === s.id ? ' active' : ''}`}
                      title={`${s.label} — ${s.desc}`}
                      onClick={() => onPatchPage({ backdrop: s.id })}
                    >
                      <span className="smart-bg-swatch" style={{ background: s.preview }} />
                      <span className="smart-bg-label">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="control-block">
                <div className="control-row">
                  <label className="control-label">Brand Colors</label>
                  <button type="button" className="text-btn subtle-btn" onClick={() => onPatchPage({ backdrop: 'palette-gradient' })}>Use Gradient</button>
                </div>
                <div className="palette-strip" id="palette-strip" aria-label="Auto-extracted colors">
                  {(activePage.palette || []).map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      className="palette-chip"
                      style={{ background: hex }}
                      title={`Use ${hex.toUpperCase()} as background`}
                      onClick={() => onPickPaletteColor(hex)}
                    />
                  ))}
                </div>
              </div>

              <div className="control-block">
                <div className="control-row">
                  <label className="control-label">Custom Colors</label>
                  <label className="mini-check">
                    <input
                      type="checkbox"
                      id="toggle-custom-gradient"
                      checked={Boolean(activePage.customBgGradient)}
                      onChange={(e) => onPatchPage({ customBgGradient: e.target.checked, backdrop: 'custom-color' })}
                    />
                    <span>2-Color</span>
                  </label>
                </div>
                <div className="color-duo-row">
                  <div className="color-picker-wrap">
                    <input type="color" id="custom-bg-color" value={activePage.customBgColor} onChange={(e) => onPatchPage({ customBgColor: e.target.value, backdrop: 'custom-color' }, true)} />
                    <span className="mono-val">{activePage.customBgColor.toUpperCase()}</span>
                  </div>
                  {activePage.customBgGradient && (
                    <div className="color-picker-wrap">
                      <input type="color" id="custom-bg-color2" value={activePage.customBgColor2 || '#c8b8a6'} onChange={(e) => onPatchPage({ customBgColor2: e.target.value, backdrop: 'custom-color' }, true)} />
                      <span className="mono-val">{(activePage.customBgColor2 || '#C8B8A6').toUpperCase()}</span>
                    </div>
                  )}
                </div>
              </div>

              {(hasCustomColor || activePage.customBgGradient) && (
                <div className="control-grid-2">
                  <div className="control-block">
                    <label className="control-label">Gradient</label>
                    <div className="segmented" id="grad-type-switcher">
                      {[['linear', 'Linear'], ['radial', 'Radial']].map(([id, label]) => (
                        <button key={id} type="button" className={`seg-btn${(activePage.gradientType || 'linear') === id ? ' active' : ''}`} onClick={() => onPatchPage({ gradientType: id })}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <RangeRow id="slider-grad-angle" label="Angle" value={activePage.gradientAngle ?? 135} min={0} max={360} display={`${activePage.gradientAngle ?? 135}°`} onChange={(v) => onPatchPage({ gradientAngle: v }, true)} />
                </div>
              )}
            </section>

            <details className="calm-details">
              <summary className="calm-details-summary">
                <span className="section-title">Lighting &amp; Texture</span>
                <span className="calm-details-meta">{activePage.gobo === 'none' ? 'Clean' : activePage.gobo} · {activePage.grain}%</span>
              </summary>
              <div className="calm-details-body">
                <div className="control-block">
                  <label className="control-label">Pattern</label>
                  <div className="segmented seg-wrap" id="pattern-switcher">
                    {[['none', 'None'], ['dots', 'Dots'], ['grid', 'Lines']].map(([id, label]) => (
                      <button key={id} type="button" className={`seg-btn${(activePage.bgPattern || 'none') === id ? ' active' : ''}`} onClick={() => onPatchPage({ bgPattern: id })}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="control-block">
                  <label className="control-label">Light Shadow</label>
                  <div className="segmented seg-wrap" id="gobo-switcher">
                    {[['none', 'Clean'], ['window', 'Window'], ['foliage', 'Leaf'], ['spotlight', 'Spot']].map(([id, label]) => (
                      <button key={id} type="button" className={`seg-btn${activePage.gobo === id ? ' active' : ''}`} onClick={() => onPatchPage({ gobo: id })}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="control-grid-2">
                  <RangeRow id="slider-grain" label="Grain" value={activePage.grain} min={0} max={60} display={`${activePage.grain}%`} defaultValue={12} onChange={(v) => onPatchPage({ grain: v }, true)} />
                  <RangeRow id="slider-vignette" label="Vignette" value={activePage.vignette} min={0} max={80} display={`${activePage.vignette}%`} defaultValue={18} onChange={(v) => onPatchPage({ vignette: v }, true)} />
                </div>
              </div>
            </details>

            {onApplyStyleToAll && (
              <details className="calm-details apply-all-section" open={pageCount > 1}>
                <summary className="calm-details-summary">
                  <span className="section-title">Sync Across Pages</span>
                  <span className="mono-hint">{pageCount} {pageCount === 1 ? 'Page' : 'Pages'}</span>
                </summary>
                <div className="calm-details-body">
                  <div className="apply-all-row">
                    <button
                      type="button"
                      id="apply-bg-all-btn"
                      className="mini-action-btn"
                      disabled={pageCount <= 1}
                      title={pageCount <= 1 ? 'Add another page to apply across deck' : 'Copy background, colors, pattern, grain and lighting to every page'}
                      onClick={() => onApplyStyleToAll('background')}
                    >
                      Background Only
                    </button>
                    <button
                      type="button"
                      id="apply-full-all-btn"
                      className="mini-action-btn accent-btn"
                      disabled={pageCount <= 1}
                      title={pageCount <= 1 ? 'Add another page to apply across deck' : 'Copy background, frame finish, shadow, corners and caption style to every page'}
                      onClick={() => onApplyStyleToAll('full')}
                    >
                      Full Style
                    </button>
                  </div>
                  {pageCount <= 1 && (
                    <p className="inline-hint">Add more pages to sync styling across your presentation.</p>
                  )}
                </div>
              </details>
            )}
          </>
        )}

        {/* ==================== TAB 2: FRAME ==================== */}
        {activeTab === 'frame' && (
          <>
            <section className="inspector-pane-section">
              <div className="pane-header">
                <span className="section-title">Frame &amp; Scene</span>
                <span className="mono-hint" id="active-template-badge">{tpl.name}</span>
              </div>

              {showDevice && (
                <div className="control-block" id="device-style-group">
                  <label className="control-label">Device / Mockup Style</label>
                  <div className="segmented seg-wrap" id="device-style-switcher" role="group" aria-label="Device mockup style">
                    {DEVICE_STYLES.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className={`seg-btn${(activePage.deviceStyle || 'phone') === d.id ? ' active' : ''}`}
                        data-device={d.id}
                        title={d.title}
                        onClick={() => onPatchPage({ deviceStyle: d.id })}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!activePage.hideBaseScene && (
                <div className="control-block">
                  <label className="control-label">Finish Color</label>
                  <div className="finish-swatches" id="finish-swatches" role="radiogroup" aria-label="Frame finish">
                    {Templates.FINISHES.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`finish-btn${f.id === activePage.finish ? ' active' : ''}`}
                        data-finish={f.id}
                        title={f.label}
                        aria-label={f.label}
                        style={f.id !== 'none' ? { background: `linear-gradient(135deg, ${f.edge}, ${f.body})` } : undefined}
                        onClick={() => onPatchPage({ finish: f.id })}
                      />
                    ))}
                  </div>
                </div>
              )}

              {tpl.id === 'browser' && !activePage.hideBaseScene && (
                <div className="control-block">
                  <label className="control-label" htmlFor="browser-url-input">Address Bar</label>
                  <input
                    type="text"
                    id="browser-url-input"
                    className="studio-input"
                    value={activePage.browserUrl}
                    spellCheck="false"
                    onChange={(e) => onPatchPage({ browserUrl: e.target.value }, true)}
                  />
                </div>
              )}

              <div className="control-block">
                <div className="control-row">
                  <label className="control-label" htmlFor="toggle-base-scene">Show Base Layout</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {((activePage.sceneX || 0) !== 0 || (activePage.sceneY || 0) !== 0) && !activePage.hideBaseScene && (
                      <button type="button" className="text-btn subtle-btn" style={{ padding: 0, fontSize: 10 }} onClick={() => onPatchPage({ sceneX: 0, sceneY: 0 })}>
                        Center
                      </button>
                    )}
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        id="toggle-base-scene"
                        checked={!activePage.hideBaseScene}
                        onChange={(e) => onPatchPage({ hideBaseScene: !e.target.checked })}
                      />
                      <span className="toggle-track" />
                    </label>
                  </div>
                </div>
              </div>

              {!activePage.hideBaseScene && (
                <>
                  <div className="control-grid-2">
                    <RangeRow id="slider-scale" label="Scale" value={activePage.scale} min={60} max={130} display={`${activePage.scale}%`} defaultValue={100} onChange={(v) => onPatchPage({ scale: v }, true)} />
                    <RangeRow id="slider-angle" label="Rotate" value={activePage.angle} min={-22} max={22} display={`${activePage.angle}°`} defaultValue={0} onChange={(v) => onPatchPage({ angle: v }, true)} />
                  </div>

                  <div className="control-grid-2">
                    <RangeRow id="slider-shadow" label="Shadow" value={activePage.shadow} min={0} max={100} display={`${activePage.shadow}%`} defaultValue={68} onChange={(v) => onPatchPage({ shadow: v }, true)} />
                    <RangeRow id="slider-radius" label="Corners" value={activePage.radius} min={0} max={36} display={`${activePage.radius}px`} defaultValue={16} onChange={(v) => onPatchPage({ radius: v }, true)} />
                  </div>

                  <details className="calm-details calm-details-inline" open={((activePage.tiltX || 0) !== 0 || (activePage.tiltY || 0) !== 0)}>
                    <summary className="calm-details-summary">
                      <span className="control-label" style={{ margin: 0 }}>Position &amp; 3D Tilt</span>
                      <span className="calm-details-meta">
                        {((activePage.tiltX || 0) !== 0 || (activePage.tiltY || 0) !== 0) ? `${activePage.tiltX || 0}° / ${activePage.tiltY || 0}°` : 'Flat'}
                      </span>
                    </summary>
                    <div className="calm-details-body">
                      <div className="control-grid-2">
                        <RangeRow id="slider-scene-x" label="Move X" value={Math.round((activePage.sceneX || 0) * 100)} min={-46} max={46} display={`${Math.round((activePage.sceneX || 0) * 100)}%`} defaultValue={0} onChange={(v) => onPatchPage({ sceneX: v / 100 }, true)} />
                        <RangeRow id="slider-scene-y" label="Move Y" value={Math.round((activePage.sceneY || 0) * 100)} min={-46} max={46} display={`${Math.round((activePage.sceneY || 0) * 100)}%`} defaultValue={0} onChange={(v) => onPatchPage({ sceneY: v / 100 }, true)} />
                      </div>
                      <div className="control-grid-2">
                        <RangeRow id="slider-tilt-x" label="Tilt X" value={activePage.tiltX || 0} min={-24} max={24} display={`${activePage.tiltX || 0}°`} defaultValue={0} onChange={(v) => onPatchPage({ tiltX: v }, true)} />
                        <RangeRow id="slider-tilt-y" label="Tilt Y" value={activePage.tiltY || 0} min={-24} max={24} display={`${activePage.tiltY || 0}°`} defaultValue={0} onChange={(v) => onPatchPage({ tiltY: v }, true)} />
                      </div>
                      {((activePage.tiltX || 0) !== 0 || (activePage.tiltY || 0) !== 0 || (activePage.sceneX || 0) !== 0 || (activePage.sceneY || 0) !== 0) && (
                        <button
                          type="button"
                          className="text-btn subtle-btn"
                          onClick={() => onPatchPage({ tiltX: 0, tiltY: 0, sceneX: 0, sceneY: 0 })}
                        >
                          Reset Position &amp; Tilt
                        </button>
                      )}
                    </div>
                  </details>

                  <details className="calm-details calm-details-inline">
                    <summary className="calm-details-summary">
                      <span className="control-label" style={{ margin: 0 }}>Shadow Details</span>
                      <span className="calm-details-meta">{SHADOW_STYLES.find((s) => s.id === (activePage.shadowStyle || 'ambient'))?.label || 'Soft'} · {activePage.shadowAngle ?? 135}°</span>
                    </summary>
                    <div className="calm-details-body">
                      <div className="control-block">
                        <div className="control-row">
                          <label className="control-label">Style &amp; Tint</label>
                          <input
                            type="color"
                            id="shadow-color-input"
                            className="mini-color mini-color-inline"
                            value={activePage.shadowColor || '#0a0908'}
                            title="Shadow tint color"
                            onChange={(e) => onPatchPage({ shadowColor: e.target.value }, true)}
                          />
                        </div>
                        <div className="segmented seg-wrap" id="shadow-style-switcher" role="group" aria-label="Shadow style">
                          {SHADOW_STYLES.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              className={`seg-btn${(activePage.shadowStyle || 'ambient') === s.id ? ' active' : ''}`}
                              onClick={() => onPatchPage({ shadowStyle: s.id })}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <RangeRow
                        id="slider-shadow-angle"
                        label="Shadow Direction"
                        value={activePage.shadowAngle ?? 135}
                        min={0}
                        max={360}
                        display={`${activePage.shadowAngle ?? 135}°`}
                        defaultValue={135}
                        onChange={(v) => onPatchPage({ shadowAngle: v }, true)}
                      />
                    </div>
                  </details>
                </>
              )}

              {onCustomSize && (
                <details className="calm-details calm-details-inline">
                  <summary className="calm-details-summary">
                    <span className="control-label" style={{ margin: 0 }}>Custom Page Size</span>
                    <span className="calm-details-meta">{ratioSpec.width}×{ratioSpec.height}</span>
                  </summary>
                  <div className="calm-details-body">
                    <div className="inspector-size-row">
                      <input
                        type="number"
                        id="inspector-size-w"
                        className="studio-input mini-num"
                        min="200"
                        max="4096"
                        value={sizeW}
                        onChange={(e) => setSizeW(e.target.value)}
                        aria-label="Page width pixels"
                      />
                      <span className="mono-meta">×</span>
                      <input
                        type="number"
                        id="inspector-size-h"
                        className="studio-input mini-num"
                        min="200"
                        max="4096"
                        value={sizeH}
                        onChange={(e) => setSizeH(e.target.value)}
                        aria-label="Page height pixels"
                      />
                      <button
                        type="button"
                        id="inspector-apply-size-btn"
                        className="mini-action-btn"
                        onClick={() => {
                          const w = Math.max(200, Math.min(4096, Math.round(Number(sizeW) || ratioSpec.width)));
                          const h = Math.max(200, Math.min(4096, Math.round(Number(sizeH) || ratioSpec.height)));
                          onCustomSize(w, h);
                        }}
                      >
                        Set
                      </button>
                    </div>
                  </div>
                </details>
              )}
            </section>

            {tpl.isMulti && !activePage.hideBaseScene && (
              <section className="inspector-pane-section" id="grid-group">
                <div className="pane-header">
                  <span className="section-title">Grid Layout</span>
                  <span className="mono-hint" id="grid-count-hint">{tpl.slots.length} Items</span>
                </div>
                <div className="control-block">
                  <label className="control-label">Default Cell Frame</label>
                  <div className="segmented seg-wrap" id="grid-frame-switcher">
                    {FRAME_OPTS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={`seg-btn${(activePage.gridFrame || 'card') === f.id ? ' active' : ''}`}
                        onClick={() => onPatchPage({ gridFrame: f.id, slotFrames: {} })}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="control-grid-2">
                  <RangeRow id="slider-grid-gap" label="Gap" value={activePage.gridGap ?? 22} min={0} max={64} display={String(activePage.gridGap ?? 22)} onChange={(v) => onPatchPage({ gridGap: v }, true)} />
                  <RangeRow id="slider-grid-pad" label="Margin" value={activePage.gridPadding ?? 8} min={2} max={18} display={`${activePage.gridPadding ?? 8}%`} onChange={(v) => onPatchPage({ gridPadding: v }, true)} />
                </div>

                <div className="control-grid-2">
                  <RangeRow id="slider-border-width" label="Border" value={activePage.borderWidth ?? 0} min={0} max={8} display={`${activePage.borderWidth ?? 0}px`} onChange={(v) => onPatchPage({ borderWidth: v }, true)} />
                  <div className="control-block color-custom-row-stack">
                    <label className="control-label" htmlFor="grid-border-color">Border Color</label>
                    <input
                      type="color"
                      id="grid-border-color"
                      className="mini-color"
                      value={/^#[0-9a-f]{6}$/i.test(activePage.borderColor) ? activePage.borderColor : '#ffffff'}
                      onChange={(e) => onPatchPage({ borderColor: e.target.value }, true)}
                    />
                  </div>
                </div>

                <div className="control-block">
                  <div className="control-row">
                    <label className="control-label" htmlFor="toggle-grid-numbers">Item Numbers (01, 02…)</label>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        id="toggle-grid-numbers"
                        checked={Boolean(activePage.showGridNumbers)}
                        onChange={(e) => onPatchPage({ showGridNumbers: e.target.checked })}
                      />
                      <span className="toggle-track" />
                    </label>
                  </div>
                </div>
              </section>
            )}

            {showCardStyle && !activePage.hideBaseScene && onSlotStyleChange && (
              <section className="inspector-pane-section" id="card-style-group">
                <div className="pane-header">
                  <span className="section-title">Selected Card</span>
                  <span className="mono-hint">{curSlotLabel}</span>
                </div>
                <div className="control-grid-2">
                  <RangeRow id="cs-offx" label="Move X" value={Math.round((cardStyle.offsetX || 0) * 100)} min={-46} max={46} display={`${Math.round((cardStyle.offsetX || 0) * 100)}%`} onChange={(v) => onSlotStyleChange({ offsetX: v / 100 }, true)} />
                  <RangeRow id="cs-offy" label="Move Y" value={Math.round((cardStyle.offsetY || 0) * 100)} min={-46} max={46} display={`${Math.round((cardStyle.offsetY || 0) * 100)}%`} onChange={(v) => onSlotStyleChange({ offsetY: v / 100 }, true)} />
                </div>
                <div className="control-grid-2">
                  <RangeRow id="cs-scale" label="Size" value={cardStyle.scale ?? 100} min={50} max={150} display={`${cardStyle.scale ?? 100}%`} onChange={(v) => onSlotStyleChange({ scale: v }, true)} />
                  <RangeRow id="cs-tilt" label="Tilt" value={cardStyle.tilt || 0} min={-18} max={18} display={`${cardStyle.tilt || 0}°`} onChange={(v) => onSlotStyleChange({ tilt: v }, true)} />
                </div>
                <div className="control-grid-2">
                  <RangeRow id="cs-radius" label="Corners" value={cardStyle.radius ?? activePage.radius} min={0} max={36} display={`${cardStyle.radius ?? activePage.radius}px`} onChange={(v) => onSlotStyleChange({ radius: v }, true)} />
                  <RangeRow id="cs-shadow" label="Shadow" value={cardStyle.shadow ?? activePage.shadow} min={0} max={100} display={`${cardStyle.shadow ?? activePage.shadow}%`} onChange={(v) => onSlotStyleChange({ shadow: v }, true)} />
                </div>
                <div className="control-grid-2">
                  <RangeRow id="cs-border" label="Border" value={cardStyle.borderWidth ?? activePage.borderWidth} min={0} max={10} display={`${cardStyle.borderWidth ?? activePage.borderWidth}px`} onChange={(v) => onSlotStyleChange({ borderWidth: v }, true)} />
                  <div className="card-style-tint-row" style={{ alignItems: 'flex-end', paddingBottom: 3 }}>
                    <label className="mini-color-chip">
                      <span>Line</span>
                      <input type="color" className="mini-color mini-color-inline" value={/^#[0-9a-f]{6}$/i.test(cardStyle.borderColor) ? cardStyle.borderColor : '#d47c54'} onChange={(e) => onSlotStyleChange({ borderColor: e.target.value, borderWidth: Math.max(1, cardStyle.borderWidth ?? 2) }, true)} />
                    </label>
                    <label className="mini-color-chip">
                      <span>Tint</span>
                      <input type="color" className="mini-color mini-color-inline" value={/^#[0-9a-f]{6}$/i.test(cardStyle.tint) ? cardStyle.tint : '#d47c54'} onChange={(e) => onSlotStyleChange({ tint: e.target.value }, true)} />
                    </label>
                  </div>
                </div>
                <div className="control-block" style={{ textAlign: 'right', marginTop: 2 }}>
                  <button type="button" className="text-btn subtle-btn" onClick={onResetSlotStyle}>Reset This Card</button>
                </div>
              </section>
            )}

            <section className="inspector-pane-section" id="overlays-group">
              <div className="pane-header">
                <span className="section-title">Add Mockups &amp; Elements</span>
                <span className="mono-hint">{overlays.length} Added</span>
              </div>
              <div className="overlay-chips-row">
                {[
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
                ].map(([kind, lbl]) => (
                  <button key={kind} type="button" className="mini-action-btn" onClick={() => onAddOverlay(kind)}>
                    {lbl}
                  </button>
                ))}
              </div>
              {overlays.length > 0 && (
                <div className="overlay-list">
                  {overlays.map((ov, i) => (
                    <button
                      key={ov.id}
                      type="button"
                      className={`overlay-pill${ov.id === activePage.selectedOverlayId ? ' active' : ''}`}
                      onClick={() => onSelectOverlay(ov.id === activePage.selectedOverlayId ? null : ov.id)}
                    >
                      <span>{i + 1}. {ov.type === 'image' ? (ov.frame || 'card') : ov.type}{ov.text ? `: ${String(ov.text).slice(0, 12)}` : ''}</span>
                      {ov.locked && <span className="lock-tag">LOCK</span>}
                    </button>
                  ))}
                </div>
              )}
              {selOv && (
                <div className="overlay-editor-wrap">
                  <ItemEditorFields
                    item={selOv}
                    assets={assets}
                    idPrefix="ov"
                    scope="overlay"
                    onChange={onOverlayChange}
                    onAction={onOverlayAction}
                    onAlignItems={onAlignItems}
                  />
                </div>
              )}
            </section>
          </>
        )}

        {/* ==================== TAB 3: IMAGE ==================== */}
        {activeTab === 'image' && (
          <>
            {hasStoryWarning && (
              <div className={`story-collision-banner risk-${storyCollision.risk}`} id="story-collision-banner" role="alert">
                <div className="story-collision-title">
                  <span className="warn-dot" />
                  <strong>UI covers artwork</strong>
                </div>
                <p className="story-collision-desc">{storyCollision.message}</p>
                <div className="story-collision-actions">
                  <button
                    type="button"
                    id="story-safe-fit-btn"
                    className="mini-action-btn accent-btn"
                    onClick={() => (onStoryPropsChange || onPatchPage)({ storySafeFit: true })}
                  >
                    Fit in Safe Zone
                  </button>
                  <button
                    type="button"
                    id="story-hide-ui-btn"
                    className="mini-action-btn"
                    onClick={() => (onStoryPropsChange || onPatchPage)({ storyChrome: 'off', storySafeFit: false })}
                  >
                    Hide Story UI
                  </button>
                </div>
              </div>
            )}

            {isStory && (
              <section className="inspector-pane-section" id="story-controls-section">
                <div className="pane-header">
                  <span className="section-title">Story UI &amp; Safe Zone</span>
                  <span className="mono-hint">{isStorySafe ? 'Safe Fit' : storyChrome}</span>
                </div>
                <div className="control-block">
                  <label className="control-label">Story Overlay</label>
                  <div className="segmented" id="story-chrome-switcher">
                    {[['full', 'Full UI'], ['minimal', 'Bars'], ['off', 'Off']].map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        className={`seg-btn${storyChrome === id ? ' active' : ''}`}
                        onClick={() => (onStoryPropsChange || onPatchPage)({ storyChrome: id })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="control-block">
                  <div className="control-row">
                    <label className="control-label" htmlFor="toggle-story-safe-fit">Fit Inside Safe Zone</label>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        id="toggle-story-safe-fit"
                        checked={isStorySafe}
                        onChange={(e) => {
                          (onStoryPropsChange || onPatchPage)({ storySafeFit: e.target.checked });
                          if (!e.target.checked && media.fit === 'safe') onMediaChange({ fit: 'cover' });
                        }}
                      />
                      <span className="toggle-track" />
                    </label>
                  </div>
                </div>
                <div className="control-block" id="guides-toggle-row">
                  <div className="control-row">
                    <label className="control-label" htmlFor="toggle-guides">Show Safe-Zone Guide</label>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        id="toggle-guides"
                        checked={Boolean(activePage.showGuides)}
                        onChange={(e) => onPatchPage({ showGuides: e.target.checked })}
                      />
                      <span className="toggle-track" />
                    </label>
                  </div>
                </div>
              </section>
            )}

            <section className="inspector-pane-section">
              <div className="pane-header">
                <span className="section-title">Image Fit &amp; Adjust</span>
                <span className="mono-hint" id="active-slot-label">{curSlotLabel}</span>
              </div>

              <div className="control-block">
                <div className="segmented" id="fit-switcher" role="group" aria-label="Image fit mode">
                  {(isStory
                    ? [['cover', 'Fill'], ['contain', 'Fit'], ['smart', 'Smart'], ['safe', 'Safe']]
                    : [['cover', 'Fill'], ['contain', 'Fit'], ['smart', 'Smart Fit']]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`seg-btn${(isStory && id === 'safe' ? isStorySafe : (!isStorySafe && media.fit === id)) ? ' active' : ''}`}
                      onClick={() => {
                        if (id === 'safe') {
                          (onStoryPropsChange || onPatchPage)({ storySafeFit: true });
                        } else {
                          if (isStorySafe) (onStoryPropsChange || onPatchPage)({ storySafeFit: false });
                          onMediaChange({ fit: id });
                        }
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="control-block">
                <div className="mini-transform-row">
                  <button type="button" className="mini-action-btn" id="img-rot-btn" onClick={onRotate}>↻ 90°</button>
                  <button type="button" className={`mini-action-btn${media.flipH ? ' active' : ''}`} id="img-fliph-btn" onClick={onFlipH}>⇄ Flip H</button>
                  <button type="button" className={`mini-action-btn${media.flipV ? ' active' : ''}`} id="img-flipv-btn" onClick={onFlipV}>⇅ Flip V</button>
                </div>
              </div>

              {!isStory && tpl.supportsGuides && (
                <div className="control-block" id="guides-toggle-row">
                  <div className="control-row">
                    <label className="control-label" htmlFor="toggle-guides">Safe-Zone Guides</label>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        id="toggle-guides"
                        checked={Boolean(activePage.showGuides)}
                        onChange={(e) => onPatchPage({ showGuides: e.target.checked })}
                      />
                      <span className="toggle-track" />
                    </label>
                  </div>
                </div>
              )}

              <RangeRow id="slider-media-zoom" label="Zoom" value={media.zoom} min={100} max={200} display={`${media.zoom}%`} onChange={(v) => onMediaChange({ zoom: v }, true)} />

              <div className="control-grid-2">
                <RangeRow id="slider-pan-x" label="Move X" value={media.panX} min={-100} max={100} display={String(media.panX)} onChange={(v) => onMediaChange({ panX: v }, true)} />
                <RangeRow id="slider-pan-y" label="Move Y" value={media.panY} min={-100} max={100} display={String(media.panY)} onChange={(v) => onMediaChange({ panY: v }, true)} />
              </div>
              <div className="control-grid-2">
                <RangeRow id="slider-bright" label="Light" value={media.brightness ?? 100} min={50} max={150} display={`${media.brightness ?? 100}%`} onChange={(v) => onMediaChange({ brightness: v }, true)} />
                <RangeRow id="slider-contrast" label="Contrast" value={media.contrast ?? 100} min={50} max={150} display={`${media.contrast ?? 100}%`} onChange={(v) => onMediaChange({ contrast: v }, true)} />
              </div>
              <div className="control-grid-2">
                <RangeRow id="slider-sat" label="Color" value={media.saturation ?? 100} min={0} max={200} display={`${media.saturation ?? 100}%`} onChange={(v) => onMediaChange({ saturation: v }, true)} />
                <RangeRow id="slider-blur" label="Blur" value={media.blur ?? 0} min={0} max={12} display={`${media.blur ?? 0}px`} onChange={(v) => onMediaChange({ blur: v }, true)} />
              </div>

              <div className="control-block" style={{ textAlign: 'right' }}>
                <button type="button" className="text-btn subtle-btn" id="reset-img-adjust-btn" onClick={onResetMedia}>Reset Image Adjustments</button>
              </div>
            </section>
          </>
        )}

        {/* ==================== TAB 4: TEXT & BRAND ==================== */}
        {activeTab === 'text' && (
          <>
            <section className="inspector-pane-section">
              <div className="pane-header" style={{ marginBottom: activePage.showCaption ? 10 : 0 }}>
                <span className="section-title">Caption Text</span>
                <label className="toggle-switch">
                  <input type="checkbox" id="toggle-caption" checked={Boolean(activePage.showCaption)} onChange={(e) => onPatchPage({ showCaption: e.target.checked })} />
                  <span className="toggle-track" />
                </label>
              </div>

              {activePage.showCaption && (
              <div className="caption-controls" id="caption-controls">
                <div className="control-grid-2">
                  <div className="control-block">
                    <label className="control-label">Position</label>
                    <div className="segmented" id="caption-pos-switcher">
                      {[['bottom', 'Bot'], ['top', 'Top'], ['corner', 'Cor'], ['free', 'Free']].map(([id, label]) => (
                        <button key={id} type="button" className={`seg-btn${(activePage.captionPos || 'bottom') === id ? ' active' : ''}`} onClick={() => onPatchPage({ captionPos: id })}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="control-block">
                    <label className="control-label">Font</label>
                    <div className="segmented" id="caption-font-switcher">
                      {[['serif', 'Ser'], ['sans', 'San'], ['mono', 'Mon']].map(([id, label]) => (
                        <button key={id} type="button" className={`seg-btn${(activePage.captionFont || 'serif') === id ? ' active' : ''}`} onClick={() => onPatchPage({ captionFont: id })}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {activePage.captionPos === 'free' && (
                  <div className="control-grid-2">
                    <RangeRow id="caption-x-slider" label="Free X" value={Math.round((activePage.captionX ?? 0.5) * 100)} min={5} max={95} display={`${Math.round((activePage.captionX ?? 0.5) * 100)}%`} onChange={(v) => onPatchPage({ captionX: v / 100 }, true)} />
                    <RangeRow id="caption-y-slider" label="Free Y" value={Math.round((activePage.captionY ?? 0.9) * 100)} min={5} max={95} display={`${Math.round((activePage.captionY ?? 0.9) * 100)}%`} onChange={(v) => onPatchPage({ captionY: v / 100 }, true)} />
                  </div>
                )}

                <div className="control-grid-2">
                  <div className="control-block">
                    <label className="control-label">Weight</label>
                    <div className="segmented" id="caption-weight-switcher">
                      {[400, 600, 700].map((w) => (
                        <button key={w} type="button" className={`seg-btn${(activePage.captionWeight || 400) === w ? ' active' : ''}`} onClick={() => onPatchPage({ captionWeight: w })}>
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="control-block">
                    <label className="control-label">Align</label>
                    <div className="segmented" id="caption-align-switcher">
                      {[['left', 'L'], ['center', 'C'], ['right', 'R']].map(([id, label]) => (
                        <button key={id} type="button" className={`seg-btn${(activePage.captionAlign || 'left') === id ? ' active' : ''}`} onClick={() => onPatchPage({ captionAlign: id })}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="control-grid-2">
                  <div className="control-block">
                    <label className="control-label">BG Style</label>
                    <div className="segmented" id="caption-bg-switcher">
                      {[['none', 'Off'], ['pill', 'Pill'], ['bar', 'Bar']].map(([id, label]) => (
                        <button key={id} type="button" className={`seg-btn${(activePage.captionBg || 'none') === id ? ' active' : ''}`} onClick={() => onPatchPage({ captionBg: id })}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <RangeRow id="caption-tracking-slider" label="Track" value={activePage.captionTracking ?? 0} min={-2} max={12} display={`${activePage.captionTracking ?? 0}px`} onChange={(v) => onPatchPage({ captionTracking: v }, true)} />
                </div>

                <div className="control-block">
                  <label className="control-label">Style</label>
                  <div className="segmented" id="caption-style-switcher">
                    {[['editorial', 'Editorial'], ['minimal', 'Minimal'], ['corner', 'Index']].map(([id, label]) => (
                      <button key={id} type="button" className={`seg-btn${activePage.captionStyle === id ? ' active' : ''}`} onClick={() => onPatchPage({ captionStyle: id })}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="control-block">
                  <label className="control-label" htmlFor="caption-title">Title</label>
                  <input type="text" id="caption-title" className="studio-input" value={activePage.captionTitle} onChange={(e) => onPatchPage({ captionTitle: e.target.value }, true, true)} />
                </div>

                <div className="control-block">
                  <label className="control-label" htmlFor="caption-subtitle">Subtitle</label>
                  <input type="text" id="caption-subtitle" className="studio-input" value={activePage.captionSubtitle} onChange={(e) => onPatchPage({ captionSubtitle: e.target.value }, true, true)} />
                </div>

                <div className="control-grid-2">
                  <div className="control-block">
                    <label className="control-label" htmlFor="caption-year">Year</label>
                    <input type="text" id="caption-year" className="studio-input" value={activePage.captionYear} onChange={(e) => onPatchPage({ captionYear: e.target.value }, true)} />
                  </div>
                  <div className="control-block color-custom-row-stack">
                    <div className="control-row" style={{ marginBottom: 3 }}>
                      <label className="control-label" htmlFor="caption-color">Text Col</label>
                      <button type="button" className="text-btn subtle-btn" style={{ padding: '0 3px', fontSize: 10 }} onClick={() => onPatchPage({ captionColor: '' })}>Auto</button>
                    </div>
                    <input type="color" id="caption-color" className="mini-color" value={/^#[0-9a-f]{6}$/i.test(activePage.captionColor) ? activePage.captionColor : '#f3f2ee'} onChange={(e) => onPatchPage({ captionColor: e.target.value }, true)} />
                  </div>
                </div>

                {activePage.captionBg && activePage.captionBg !== 'none' && (
                  <div className="control-block color-custom-row-stack">
                    <div className="control-row" style={{ marginBottom: 3 }}>
                      <label className="control-label" htmlFor="caption-bg-color">BG Color</label>
                      <button type="button" className="text-btn subtle-btn" style={{ padding: '0 3px', fontSize: 10 }} onClick={() => onPatchPage({ captionBgColor: '' })}>Auto</button>
                    </div>
                    <input type="color" id="caption-bg-color" className="mini-color" value={/^#[0-9a-f]{6}$/i.test(activePage.captionBgColor) ? activePage.captionBgColor : '#141416'} onChange={(e) => onPatchPage({ captionBgColor: e.target.value }, true)} />
                  </div>
                )}

                <div className="control-block">
                  <div className="control-row">
                    <label className="control-label" htmlFor="toggle-palette-chips">Show Palette Chips</label>
                    <label className="toggle-switch">
                      <input type="checkbox" id="toggle-palette-chips" checked={Boolean(activePage.showPaletteChips)} onChange={(e) => onPatchPage({ showPaletteChips: e.target.checked })} />
                      <span className="toggle-track" />
                    </label>
                  </div>
                </div>
              </div>
              )}
            </section>

            {showIG && (
              <section className="inspector-pane-section" id="ig-meta-group">
                <div className="pane-header">
                  <span className="section-title">Instagram Card</span>
                  <span className="mono-hint" id="ig-slot-hint">{curSlotLabel}</span>
                </div>

                {!isOvTarget && activePage.templateId === 'ig-post' && (
                  <div className="control-block">
                    <label className="control-label">Feed Post Ratio</label>
                    <div className="segmented seg-wrap" id="ig-aspect-switcher" role="group" aria-label="Instagram post aspect ratio">
                      {[['1:1', 'Square 1:1'], ['4:5', 'Portrait 4:5']].map(([id, lbl]) => (
                        <button
                          key={id}
                          type="button"
                          className={`seg-btn${(igMeta.postAspect || '1:1') === id ? ' active' : ''}`}
                          onClick={() => onIGMetaChange({ postAspect: id })}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="control-block">
                  <div className="control-row">
                    <label className="control-label" htmlFor="ig-avatar-select">Profile Avatar</label>
                    {igMeta.avatarAssetId && (
                      <button type="button" className="text-btn subtle-btn" onClick={() => onIGMetaChange({ avatarAssetId: '' })}>Clear</button>
                    )}
                  </div>
                  <div className="avatar-picker-row">
                    <span className="avatar-picker-thumb" aria-hidden="true">
                      {(() => {
                        const av = assets.find((a) => a.id === (igMeta.avatarAssetId || activePage.avatarAssetId));
                        return av
                          ? <img src={av.thumbSrc || av.src} alt="" />
                          : (igMeta.handle || activePage.captionTitle || 'S').replace(/^@/, '').charAt(0).toUpperCase();
                      })()}
                    </span>
                    <select
                      id="ig-avatar-select"
                      className="studio-input"
                      value={igMeta.avatarAssetId || ''}
                      onChange={(e) => onIGMetaChange({ avatarAssetId: e.target.value })}
                    >
                      <option value="">Initial letter circle</option>
                      {assets.map((a) => (
                        <option key={a.id} value={a.id}>{a.name}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="control-grid-2">
                  <div className="control-block">
                    <label className="control-label" htmlFor="ig-handle-input">@Handle</label>
                    <input type="text" id="ig-handle-input" className="studio-input" placeholder="atelierkova" spellCheck="false" value={igMeta.handle || ''} onChange={(e) => onIGMetaChange({ handle: e.target.value }, true)} />
                  </div>
                  <div className="control-block">
                    <label className="control-label" htmlFor="ig-likes-input">Likes</label>
                    <input type="text" id="ig-likes-input" className="studio-input" placeholder="1,482 likes" value={igMeta.likes || ''} onChange={(e) => onIGMetaChange({ likes: e.target.value }, true)} />
                  </div>
                </div>

                {!isStory && (isIGPostCard && !isOvTarget) && (
                  <div className="control-grid-2">
                    <div className="control-block">
                      <label className="control-label" htmlFor="ig-comments-input">Comments</label>
                      <input type="text" id="ig-comments-input" className="studio-input" placeholder="42" value={igMeta.comments || ''} onChange={(e) => onIGMetaChange({ comments: e.target.value }, true)} />
                    </div>
                    <div className="control-block">
                      <label className="control-label" htmlFor="ig-shares-input">Shares</label>
                      <input type="text" id="ig-shares-input" className="studio-input" placeholder="18" value={igMeta.shares || ''} onChange={(e) => onIGMetaChange({ shares: e.target.value }, true)} />
                    </div>
                  </div>
                )}

                <div className="control-grid-2">
                  <div className="control-block">
                    <label className="control-label" htmlFor="ig-subtitle-input">Location / Sub</label>
                    <input type="text" id="ig-subtitle-input" className="studio-input" placeholder="Brand Showcase" value={igMeta.subtitle || ''} onChange={(e) => onIGMetaChange({ subtitle: e.target.value }, true)} />
                  </div>
                  <div className="control-block">
                    <label className="control-label" htmlFor="ig-time-input">Timestamp</label>
                    <input type="text" id="ig-time-input" className="studio-input" placeholder={isStory ? '2h' : '2 hours ago'} value={igMeta.timestamp || ''} onChange={(e) => onIGMetaChange({ timestamp: e.target.value }, true)} />
                  </div>
                </div>

                <div className="control-block">
                  <label className="control-label" htmlFor="ig-caption-input">{isStory ? 'Reply Placeholder' : 'Post Caption'}</label>
                  <input type="text" id="ig-caption-input" className="studio-input" placeholder={isStory ? 'Send message' : 'Swipe to see more…'} value={igMeta.caption || ''} onChange={(e) => onIGMetaChange({ caption: e.target.value }, true)} />
                </div>

                <div className="mini-check-grid">
                  <label className="mini-check">
                    <input type="checkbox" checked={igMeta.verified !== undefined ? Boolean(igMeta.verified) : defaultVerified} onChange={(e) => onIGMetaChange({ verified: e.target.checked })} />
                    <span>Verified Badge</span>
                  </label>
                  <label className="mini-check">
                    <input type="checkbox" checked={igMeta.liked !== undefined ? Boolean(igMeta.liked) : defaultLiked} onChange={(e) => onIGMetaChange({ liked: e.target.checked })} />
                    <span>Red Heart</span>
                  </label>
                  {!isStory && (
                    <label className="mini-check">
                      <input type="checkbox" checked={Boolean(igMeta.saved)} onChange={(e) => onIGMetaChange({ saved: e.target.checked })} />
                      <span>Saved Bookmark</span>
                    </label>
                  )}
                  <label className="mini-check">
                    <input type="checkbox" checked={igMeta.storyRing !== undefined ? Boolean(igMeta.storyRing) : defaultStoryRing} onChange={(e) => onIGMetaChange({ storyRing: e.target.checked })} />
                    <span>Story Ring</span>
                  </label>
                </div>
              </section>
            )}

            {(isSocialBanner || isLinkedInBanner) && (
              <section className="inspector-pane-section" id="social-banner-group">
                <div className="pane-header">
                  <span className="section-title">{isLinkedInBanner ? 'LinkedIn Profile' : 'Banner Profile Preview'}</span>
                  <span className="mono-hint">{isLinkedInBanner ? '4:1' : (activePage.socialChrome || 'none')}</span>
                </div>
                {isSocialBanner && (
                  <div className="control-block">
                    <label className="control-label">Header Overlay</label>
                    <div className="segmented seg-wrap" id="social-chrome-switcher" role="group" aria-label="Social banner profile chrome">
                      {[['none', 'Banner'], ['youtube', 'YouTube'], ['x', 'X / Twitter']].map(([id, lbl]) => (
                        <button
                          key={id}
                          type="button"
                          className={`seg-btn${(activePage.socialChrome || 'none') === id ? ' active' : ''}`}
                          onClick={() => onPatchPage({ socialChrome: id })}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {(isLinkedInBanner || (activePage.socialChrome || 'none') !== 'none') && (
                  <>
                    <div className="control-block">
                      <div className="control-row">
                        <label className="control-label" htmlFor="banner-avatar-select">Profile Avatar</label>
                        {activePage.avatarAssetId && (
                          <button type="button" className="text-btn subtle-btn" onClick={() => onPatchPage({ avatarAssetId: '' })}>Clear</button>
                        )}
                      </div>
                      <div className="avatar-picker-row">
                        <span className="avatar-picker-thumb" aria-hidden="true">
                          {(() => {
                            const av = assets.find((a) => a.id === activePage.avatarAssetId);
                            return av
                              ? <img src={av.thumbSrc || av.src} alt="" />
                              : (activePage.captionTitle || 'A').charAt(0).toUpperCase();
                          })()}
                        </span>
                        <select
                          id="banner-avatar-select"
                          className="studio-input"
                          value={activePage.avatarAssetId || ''}
                          onChange={(e) => onPatchPage({ avatarAssetId: e.target.value })}
                        >
                          <option value="">Initial letter circle</option>
                          {assets.map((a) => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    {isSocialBanner && (
                      <div className="control-grid-2">
                        <div className="control-block">
                          <label className="control-label" htmlFor="banner-handle-input">@Handle</label>
                          <input type="text" id="banner-handle-input" className="studio-input" placeholder="atelierkova" spellCheck="false" value={igMeta.handle || ''} onChange={(e) => onIGMetaChange({ handle: e.target.value }, true)} />
                        </div>
                        <div className="control-block" style={{ justifyContent: 'flex-end', display: 'flex', alignItems: 'flex-end', paddingBottom: 6 }}>
                          <label className="mini-check">
                            <input type="checkbox" checked={igMeta.verified !== false} onChange={(e) => onIGMetaChange({ verified: e.target.checked })} />
                            <span>Verified</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>
            )}

            {onSaveBrandKit && (
              <details className="calm-details" id="brand-kits-group">
                <summary className="calm-details-summary">
                  <span className="section-title">Brand Kits</span>
                  <span className="mono-hint">{brandKits.length} Saved</span>
                </summary>
                <div className="calm-details-body">
                <div className="brand-kit-pills">
                  {brandKits.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      className={`brand-kit-pill${activeKit?.id === k.id ? ' active' : ''}`}
                      onClick={() => setSelectedKitId(k.id)}
                    >
                      <span className="brand-kit-dot" style={{ background: k.colors?.[4] || k.colors?.[0] || '#d47c54' }} />
                      <span>{k.name}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    id="bk-save-new-btn"
                    className="mini-action-btn"
                    style={{ borderRadius: 99, padding: '3px 8px' }}
                    onClick={() => {
                      const createdId = onSaveBrandKit();
                      if (createdId) setSelectedKitId(createdId);
                    }}
                  >
                    + Save Page
                  </button>
                </div>

                {activeKit && (
                  <>
                    <div className="control-grid-2">
                      <div className="control-block">
                        <label className="control-label" htmlFor="bk-name-input">Brand Name</label>
                        <input
                          id="bk-name-input"
                          type="text"
                          className="studio-input mini-inp"
                          value={activeKit.name}
                          onChange={(e) => onUpdateBrandKit(activeKit.id, { name: e.target.value })}
                        />
                      </div>
                      <div className="control-block">
                        <label className="control-label" htmlFor="bk-handle-input">@Handle</label>
                        <input
                          id="bk-handle-input"
                          type="text"
                          className="studio-input mini-inp"
                          value={activeKit.handle}
                          onChange={(e) => onUpdateBrandKit(activeKit.id, { handle: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="control-grid-2">
                      <div className="control-block">
                        <label className="control-label">Font</label>
                        <div className="segmented">
                          {[['serif', 'Ser'], ['sans', 'San'], ['mono', 'Mon']].map(([f, lbl]) => (
                            <button key={f} type="button" className={`seg-btn${(activeKit.captionFont || activeKit.font || 'serif') === f ? ' active' : ''}`} onClick={() => onUpdateBrandKit(activeKit.id, { font: f, captionFont: f })}>
                              {lbl}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="control-block">
                        <label className="control-label" htmlFor="bk-logo-select">Logo</label>
                        <select
                          id="bk-logo-select"
                          className="studio-input mini-inp"
                          value={activeKit.logoAssetId || ''}
                          onChange={(e) => onUpdateBrandKit(activeKit.id, { logoAssetId: e.target.value })}
                        >
                          <option value="">None</option>
                          {assets.map((a) => (
                            <option key={a.id} value={a.id}>{a.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="control-block">
                      <label className="control-label">Brand Colors (5)</label>
                      <div className="brand-kit-colors">
                        {[0, 1, 2, 3, 4].map((ci) => (
                          <input
                            key={ci}
                            type="color"
                            className="brand-kit-color-input"
                            value={/^#[0-9a-f]{6}$/i.test(activeKit.colors?.[ci]) ? activeKit.colors[ci] : '#d47c54'}
                            onChange={(e) => {
                              const next = [...(activeKit.colors || ['#242423', '#6b655c', '#a99e8d', '#dad3c7', '#d47c54'])];
                              next[ci] = e.target.value;
                              onUpdateBrandKit(activeKit.id, { colors: next });
                            }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="bk-caption-summary">
                      <div className="bk-cap-meta">
                        <span className="analysis-key">Saved Caption Style</span>
                        <span className="mono-val">
                          {activeKit.captionStyle || 'editorial'} · {activeKit.captionFont || activeKit.font || 'serif'} {activeKit.captionWeight || 400} · {activeKit.captionPos || 'bottom'} · {activeKit.captionBg && activeKit.captionBg !== 'none' ? activeKit.captionBg : 'no bg'}
                        </span>
                      </div>
                      <button
                        type="button"
                        id="bk-sync-caption-btn"
                        className="text-btn subtle-btn"
                        title="Save this page's caption style & colors into the selected Brand Kit"
                        onClick={() => onUpdateBrandKit(activeKit.id, {
                          ...extractCaptionStyle(activePage),
                          font: activePage.captionFont || activeKit.font || 'serif',
                        })}
                      >
                        Sync Style
                      </button>
                    </div>

                    {activeKit.logoAssetId && (
                      <label className="mini-check" style={{ marginBottom: 6 }}>
                        <input type="checkbox" checked={includeLogo} onChange={(e) => setIncludeLogo(e.target.checked)} />
                        <span>Stamp corner logo watermark</span>
                      </label>
                    )}

                    <div className="brand-kit-actions">
                      <button type="button" className="mini-action-btn" id="bk-apply-page-btn" onClick={() => onApplyBrandKit(activeKit, false, includeLogo)}>
                        Apply to Page
                      </button>
                      <button type="button" className="mini-action-btn accent-btn" id="bk-apply-deck-btn" onClick={() => onApplyBrandKit(activeKit, true, includeLogo)}>
                        Apply to Deck
                      </button>
                    </div>
                    {brandKits.length > 1 && (
                      <div style={{ textAlign: 'right', marginTop: 6 }}>
                        <button type="button" className="text-btn subtle-btn danger-hover" style={{ fontSize: 10 }} onClick={() => onDeleteBrandKit(activeKit.id)}>
                          Delete Kit
                        </button>
                      </div>
                    )}
                  </>
                )}
                </div>
              </details>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
