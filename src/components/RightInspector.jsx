import React, { useRef } from 'react';
import { Palette, Templates } from '../engine/index.js';
import { DEFAULT_SLOT_MEDIA, getSlotLabel, isIGSceneOrCell, supportsDeviceStyle } from '../state/studioTypes.js';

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

function RangeRow({ id, label, value, min, max, display, onChange }) {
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
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export default function RightInspector({
  activePage,
  onPatchPage,
  onApplyPreset,
  onMediaChange,
  onResetMedia,
  onRotate,
  onFlipH,
  onFlipV,
  onIGMetaChange,
  onElementChange,
  onBoardAction,
  onUploadBackdrop,
  onPickPaletteColor,
}) {
  const bgInputRef = useRef(null);
  const tpl = Templates.getById(activePage.templateId);
  const isBoard = Boolean(tpl.isBoard);
  const selEl = isBoard ? (activePage.elements || []).find((e) => e.id === activePage.selectedElementId) : null;
  const media = { ...DEFAULT_SLOT_MEDIA(), ...(activePage.slotMedia[activePage.activeSlot] || {}) };
  const showDevice = supportsDeviceStyle(activePage);
  const showIG = isIGSceneOrCell(activePage, activePage.activeSlot);
  const igMeta = activePage.slotMeta?.[activePage.activeSlot] || {};
  const defaultLiked = activePage.templateId === 'ig-carousel' && activePage.activeSlot === 'secondary';
  const curSlotLabel = getSlotLabel(activePage, activePage.activeSlot);

  return (
    <aside className="rail rail-right" aria-label="Customize current page">
      <div className="inspector-scroll">
        {/* 1. One-Click Quick Styles */}
        <details className="inspector-group" open>
          <summary className="group-summary">
            <span className="section-title">Quick Style</span>
            <span className="mono-hint">1-Click</span>
          </summary>
          <div className="group-body">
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
          </div>
        </details>

        {/* 2. Selected Board Item (Free Collage Board) */}
        {isBoard && (
          <details className="inspector-group" id="element-group" open>
            <summary className="group-summary">
              <span className="section-title">Selected Item</span>
              <span className="mono-hint" id="selected-el-label">
                {selEl ? (selEl.type === 'text' ? 'Text' : selEl.type === 'palette' ? 'Palette' : (selEl.frame || 'Card')) : 'None'}
              </span>
            </summary>
            {selEl && (
              <div className="group-body">
                {selEl.type === 'image' && (
                  <div className="control-block">
                    <label className="control-label">Frame Style</label>
                    <div className="segmented seg-wrap" id="el-frame-switcher">
                      {FRAME_OPTS.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          className={`seg-btn${(selEl.frame || 'card') === f.id ? ' active' : ''}`}
                          onClick={() => onElementChange({ frame: f.id })}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selEl.type === 'text' && (
                  <>
                    <div className="control-block">
                      <label className="control-label" htmlFor="el-text-input">Text</label>
                      <textarea
                        id="el-text-input"
                        className="studio-textarea"
                        rows="2"
                        value={selEl.text || ''}
                        onChange={(e) => onElementChange({ text: e.target.value }, true)}
                      />
                    </div>
                    <div className="control-grid-2">
                      <div className="control-block">
                        <label className="control-label">Font</label>
                        <div className="segmented">
                          {['serif', 'sans', 'mono'].map((f) => (
                            <button
                              key={f}
                              type="button"
                              className={`seg-btn${(selEl.font || 'serif') === f ? ' active' : ''}`}
                              onClick={() => onElementChange({ font: f })}
                            >
                              {f.charAt(0).toUpperCase() + f.slice(1)}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="control-block color-custom-row-stack">
                        <label className="control-label" htmlFor="el-text-color">Color</label>
                        <input
                          type="color"
                          id="el-text-color"
                          className="mini-color"
                          value={selEl.color || '#181715'}
                          onChange={(e) => onElementChange({ color: e.target.value }, true)}
                        />
                      </div>
                    </div>
                    <RangeRow
                      id="el-font-size"
                      label="Text Size"
                      value={selEl.fontSize || 42}
                      min={18}
                      max={110}
                      display={String(selEl.fontSize || 42)}
                      onChange={(v) => onElementChange({ fontSize: v }, true)}
                    />
                  </>
                )}

                <div className="control-grid-2">
                  <RangeRow id="el-rotation" label="Tilt" value={selEl.rotation || 0} min={-35} max={35} display={`${selEl.rotation || 0}°`} onChange={(v) => onElementChange({ rotation: v }, true)} />
                  <RangeRow id="el-opacity" label="Opacity" value={selEl.opacity ?? 100} min={20} max={100} display={`${selEl.opacity ?? 100}%`} onChange={(v) => onElementChange({ opacity: v }, true)} />
                </div>
                <div className="control-grid-2">
                  <RangeRow id="el-radius" label="Corners" value={selEl.radius ?? 14} min={0} max={36} display={String(selEl.radius ?? 14)} onChange={(v) => onElementChange({ radius: v }, true)} />
                  <RangeRow id="el-border" label="Border" value={selEl.borderWidth ?? 0} min={0} max={10} display={String(selEl.borderWidth ?? 0)} onChange={(v) => onElementChange({ borderWidth: v }, true)} />
                </div>

                <div className="element-actions-row">
                  <button type="button" className="mini-action-btn" onClick={() => onBoardAction('back')}>Back</button>
                  <button type="button" className="mini-action-btn" onClick={() => onBoardAction('front')}>Front</button>
                  <button type="button" className="mini-action-btn" onClick={() => onBoardAction('dup')}>Copy</button>
                  <button type="button" className="mini-action-btn danger-hover" onClick={() => onBoardAction('del')}>Delete</button>
                </div>
              </div>
            )}
          </details>
        )}

        {/* 3. Multi-Grid Options */}
        {tpl.isMulti && (
          <details className="inspector-group" id="grid-group" open>
            <summary className="group-summary">
              <span className="section-title">Grid Layout</span>
              <span className="mono-hint" id="grid-count-hint">{tpl.slots.length} Items</span>
            </summary>
            <div className="group-body">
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
            </div>
          </details>
        )}

        {/* 4. Frame & Look */}
        <details className="inspector-group" open>
          <summary className="group-summary">
            <span className="section-title">Frame &amp; Look</span>
            <span className="mono-hint" id="active-template-badge">{tpl.name}</span>
          </summary>
          <div className="group-body">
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

            {tpl.id === 'browser' && (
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

            <div className="control-grid-2">
              <RangeRow id="slider-scale" label="Scale" value={activePage.scale} min={60} max={130} display={`${activePage.scale}%`} onChange={(v) => onPatchPage({ scale: v }, true)} />
              <RangeRow id="slider-angle" label="Tilt" value={activePage.angle} min={-22} max={22} display={`${activePage.angle}°`} onChange={(v) => onPatchPage({ angle: v }, true)} />
            </div>

            <div className="control-grid-2">
              <RangeRow id="slider-shadow" label="Shadow" value={activePage.shadow} min={0} max={100} display={`${activePage.shadow}%`} onChange={(v) => onPatchPage({ shadow: v }, true)} />
              <RangeRow id="slider-radius" label="Corners" value={activePage.radius} min={0} max={36} display={`${activePage.radius}px`} onChange={(v) => onPatchPage({ radius: v }, true)} />
            </div>

            <div className="control-block">
              <div className="control-row">
                <label className="control-label">Shadow Style</label>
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
          </div>
        </details>

        {/* 5. Image & Adjust */}
        <details className="inspector-group">
          <summary className="group-summary">
            <span className="section-title">Image &amp; Adjust</span>
            <span className="mono-hint" id="active-slot-label">{curSlotLabel}</span>
          </summary>
          <div className="group-body">
            <div className="control-block">
              <div className="segmented" id="fit-switcher" role="group" aria-label="Image fit mode">
                {[['cover', 'Fill'], ['contain', 'Fit'], ['smart', 'Smart Fit']].map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    className={`seg-btn${media.fit === id ? ' active' : ''}`}
                    onClick={() => onMediaChange({ fit: id })}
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

            {tpl.supportsGuides && (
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
          </div>
        </details>

        {/* 6. Instagram Card Meta */}
        {showIG && (
          <details className="inspector-group" id="ig-meta-group">
            <summary className="group-summary">
              <span className="section-title">Instagram Card</span>
              <span className="mono-hint" id="ig-slot-hint">{curSlotLabel}</span>
            </summary>
            <div className="group-body">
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
              <div className="control-block">
                <label className="control-label" htmlFor="ig-subtitle-input">Location / Subtitle</label>
                <input type="text" id="ig-subtitle-input" className="studio-input" placeholder="Brand Showcase" value={igMeta.subtitle || ''} onChange={(e) => onIGMetaChange({ subtitle: e.target.value }, true)} />
              </div>
              <div className="control-block">
                <label className="control-label" htmlFor="ig-caption-input">Post Caption</label>
                <input type="text" id="ig-caption-input" className="studio-input" placeholder="Swipe to see more…" value={igMeta.caption || ''} onChange={(e) => onIGMetaChange({ caption: e.target.value }, true)} />
              </div>
              <div className="mini-toggle-row">
                <label className="mini-check">
                  <input type="checkbox" checked={igMeta.verified !== undefined ? Boolean(igMeta.verified) : true} onChange={(e) => onIGMetaChange({ verified: e.target.checked })} />
                  <span>Verified Blue Check</span>
                </label>
                <label className="mini-check">
                  <input type="checkbox" checked={igMeta.liked !== undefined ? Boolean(igMeta.liked) : defaultLiked} onChange={(e) => onIGMetaChange({ liked: e.target.checked })} />
                  <span>Red Heart Liked</span>
                </label>
              </div>
            </div>
          </details>
        )}

        {/* 7. Background & Lighting */}
        <details className="inspector-group" open>
          <summary className="group-summary">
            <span className="section-title">Background</span>
            <button type="button" className="text-btn" id="bg-upload-btn" onClick={(e) => { e.stopPropagation(); bgInputRef.current?.click(); }}>Photo</button>
            <input ref={bgInputRef} type="file" id="bg-file-input" accept="image/*" hidden onChange={(e) => { if (e.target.files?.[0]) onUploadBackdrop(e.target.files[0]); e.target.value = ''; }} />
          </summary>
          <div className="group-body">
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
                {Palette.getSmartBackdropSchemes(activePage.palette).map((s) => (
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
              <RangeRow id="slider-grain" label="Grain" value={activePage.grain} min={0} max={60} display={`${activePage.grain}%`} onChange={(v) => onPatchPage({ grain: v }, true)} />
              <RangeRow id="slider-vignette" label="Vignette" value={activePage.vignette} min={0} max={80} display={`${activePage.vignette}%`} onChange={(v) => onPatchPage({ vignette: v }, true)} />
            </div>
          </div>
        </details>

        {/* 8. Caption Text */}
        <details className="inspector-group">
          <summary className="group-summary">
            <span className="section-title">Caption Text</span>
            <label className="toggle-switch" onClick={(e) => e.stopPropagation()}>
              <input type="checkbox" id="toggle-caption" checked={Boolean(activePage.showCaption)} onChange={(e) => onPatchPage({ showCaption: e.target.checked })} />
              <span className="toggle-track" />
            </label>
          </summary>
          <div className={`group-body caption-controls${activePage.showCaption ? '' : ' disabled'}`} id="caption-controls">
            <div className="control-grid-2">
              <div className="control-block">
                <label className="control-label">Position</label>
                <div className="segmented" id="caption-pos-switcher">
                  {[['bottom', 'Bottom'], ['top', 'Top'], ['corner', 'Corner']].map(([id, label]) => (
                    <button key={id} type="button" className={`seg-btn${(activePage.captionPos || 'bottom') === id ? ' active' : ''}`} onClick={() => onPatchPage({ captionPos: id })}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="control-block">
                <label className="control-label">Font</label>
                <div className="segmented" id="caption-font-switcher">
                  {[['serif', 'Serif'], ['sans', 'Sans'], ['mono', 'Mono']].map(([id, label]) => (
                    <button key={id} type="button" className={`seg-btn${(activePage.captionFont || 'serif') === id ? ' active' : ''}`} onClick={() => onPatchPage({ captionFont: id })}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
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
                  <label className="control-label" htmlFor="caption-color">Color</label>
                  <button type="button" className="text-btn subtle-btn" style={{ padding: '0 3px', fontSize: 10 }} onClick={() => onPatchPage({ captionColor: '' })}>Auto</button>
                </div>
                <input type="color" id="caption-color" className="mini-color" value={/^#[0-9a-f]{6}$/i.test(activePage.captionColor) ? activePage.captionColor : '#f3f2ee'} onChange={(e) => onPatchPage({ captionColor: e.target.value }, true)} />
              </div>
            </div>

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
        </details>
      </div>
    </aside>
  );
}
