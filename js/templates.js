/* ============================================================================
   STAGE — Mockup Templates, Aspect Ratios, Finishes & Backdrop Presets
   ============================================================================ */

window.StageTemplates = (() => {
  const RATIOS = {
    '16:9': { width: 1920, height: 1080, label: 'Presentation' },
    '4:3':  { width: 1600, height: 1200, label: 'Dribbble Shot' },
    '1:1':  { width: 1400, height: 1400, label: 'Square Post' },
    '4:5':  { width: 1200, height: 1500, label: 'Portrait Feed' },
    '9:16': { width: 1080, height: 1920, label: 'Story Cover' },
  };

  const FINISHES = [
    { id: 'obsidian',  label: 'Obsidian',     swatch: '#1c1d20', body: '#1f2024', edge: '#34363c', bezel: '#0b0c0e', light: false, barBg: '#191a1d', barInk: '#b7b7be', mat: '#1b1c1f' },
    { id: 'silver',    label: 'Silver',       swatch: '#d6d7da', body: '#dcdde0', edge: '#b4b6bc', bezel: '#141517', light: true,  barBg: '#f4f4f5', barInk: '#55555c', mat: '#f8f7f4' },
    { id: 'titanium',  label: 'Natural Ti',   swatch: '#9c968c', body: '#8f897f', edge: '#b9b3a9', bezel: '#0d0d0e', light: false, barBg: '#e8e5de', barInk: '#4d4a44', mat: '#efeae1' },
    { id: 'ivory',     label: 'Warm Ivory',   swatch: '#f2ede3', body: '#f0ebe1', edge: '#d3cbc0', bezel: '#e6e0d4', light: true,  barBg: '#faf8f4', barInk: '#5a564f', mat: '#fbf9f4' },
    { id: 'oak',       label: 'White Oak',    swatch: '#c4a47c', body: '#be9a70', edge: '#91714d', bezel: '#a3825a', light: true,  barBg: '#f4efe7', barInk: '#574838', mat: '#f8f5ef' },
    { id: 'walnut',    label: 'Dark Walnut',  swatch: '#4e392a', body: '#4a3527', edge: '#2e2017', bezel: '#38271c', light: false, barBg: '#271e18', barInk: '#d7c8bc', mat: '#f2ede3' },
    { id: 'brass',     label: 'Brushed Brass',swatch: '#b59457', body: '#b18f52', edge: '#7f6333', bezel: '#91733f', light: true,  barBg: '#f5f0e6', barInk: '#54452e', mat: '#f7f4ee' },
    { id: 'none',      label: 'Frameless',    swatch: 'transparent', body: 'transparent', edge: 'transparent', bezel: 'transparent', light: true, barBg: 'transparent', barInk: '#555', mat: 'transparent' },
  ];

  const BACKDROPS = [
    {
      id: 'plaster',
      label: 'Sunlit Plaster',
      type: 'image',
      src: 'assets/backdrop-plaster.jpg',
      thumb: 'assets/backdrop-plaster.jpg',
      isLight: true,
    },
    {
      id: 'stone',
      label: 'Dark Slate',
      type: 'image',
      src: 'assets/backdrop-stone.jpg',
      thumb: 'assets/backdrop-stone.jpg',
      isLight: false,
    },
    {
      id: 'alabaster',
      label: 'Gallery Alabaster',
      type: 'gradient',
      from: '#f2efe9',
      to: '#dfd9ce',
      isLight: true,
    },
    {
      id: 'linen',
      label: 'Warm Sand',
      type: 'gradient',
      from: '#e8ddd0',
      to: '#cabaa6',
      isLight: true,
    },
    {
      id: 'graphite',
      label: 'Matte Graphite',
      type: 'gradient',
      from: '#27272a',
      to: '#121214',
      isLight: false,
    },
    {
      id: 'sage',
      label: 'Muted Sage',
      type: 'gradient',
      from: '#dde3da',
      to: '#b7c2b3',
      isLight: true,
    },
    {
      id: 'forest',
      label: 'Deep Forest',
      type: 'gradient',
      from: '#2f3d33',
      to: '#161e19',
      isLight: false,
    },
    {
      id: 'clay',
      label: 'Terracotta Mist',
      type: 'gradient',
      from: '#e6cfc3',
      to: '#c79e8d',
      isLight: true,
    },
    {
      id: 'slate-blue',
      label: 'Nordic Slate',
      type: 'gradient',
      from: '#d7dfe5',
      to: '#a9b7c4',
      isLight: true,
    },
    {
      id: 'transparent',
      label: 'Transparent PNG',
      type: 'transparent',
      isLight: true,
    },
  ];

  const LIST = [
    {
      id: 'macbook',
      name: 'MacBook Pro',
      desc: 'Studio laptop display',
      category: 'devices',
      defaultFinish: 'obsidian',
      defaultBackdrop: 'plaster',
      defaultAngle: 0,
      defaultScale: 100,
      slots: [
        { id: 'main', label: 'Screen', defaultAsset: 'sample-web' },
      ],
      icon: `<svg width="34" height="24" viewBox="0 0 34 24" fill="none"><rect x="4" y="3" width="26" height="16" rx="2" stroke="currentColor" stroke-width="1.4"/><line x1="1" y1="20.5" x2="33" y2="20.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><rect x="14.5" y="4.5" width="5" height="1.2" rx="0.6" fill="currentColor" opacity="0.5"/></svg>`,
    },
    {
      id: 'browser',
      name: 'Browser Window',
      desc: 'Framed web preview',
      category: 'devices',
      defaultFinish: 'silver',
      defaultBackdrop: 'linen',
      defaultAngle: 0,
      defaultScale: 96,
      slots: [
        { id: 'main', label: 'Webpage', defaultAsset: 'sample-web' },
      ],
      icon: `<svg width="34" height="24" viewBox="0 0 34 24" fill="none"><rect x="3" y="3" width="28" height="18" rx="2.5" stroke="currentColor" stroke-width="1.4"/><line x1="3" y1="8" x2="31" y2="8" stroke="currentColor" stroke-width="1.1" opacity="0.6"/><circle cx="6.5" cy="5.5" r="0.9" fill="currentColor"/><circle cx="9.2" cy="5.5" r="0.9" fill="currentColor" opacity="0.6"/><circle cx="11.9" cy="5.5" r="0.9" fill="currentColor" opacity="0.35"/></svg>`,
    },
    {
      id: 'iphone',
      name: 'iPhone Titanium',
      desc: 'Hero mobile mockup',
      category: 'devices',
      defaultFinish: 'titanium',
      defaultBackdrop: 'plaster',
      defaultAngle: -6,
      defaultScale: 100,
      slots: [
        { id: 'main', label: 'App Screen', defaultAsset: 'sample-mobile' },
      ],
      icon: `<svg width="20" height="26" viewBox="0 0 20 26" fill="none"><rect x="3" y="2" width="14" height="22" rx="3" stroke="currentColor" stroke-width="1.4"/><rect x="7.5" y="4.2" width="5" height="1.3" rx="0.65" fill="currentColor" opacity="0.6"/></svg>`,
    },
    {
      id: 'dual-phone',
      name: 'Dual App Flow',
      desc: 'Paired mobile screens',
      category: 'devices',
      defaultFinish: 'obsidian',
      defaultBackdrop: 'alabaster',
      defaultAngle: 0,
      defaultScale: 100,
      slots: [
        { id: 'main', label: 'Primary', defaultAsset: 'sample-mobile' },
        { id: 'secondary', label: 'Secondary', defaultAsset: 'sample-poster' },
      ],
      icon: `<svg width="32" height="24" viewBox="0 0 32 24" fill="none"><rect x="4" y="5" width="11" height="17" rx="2.4" stroke="currentColor" stroke-width="1.3" opacity="0.7"/><rect x="16" y="2" width="12" height="19" rx="2.6" fill="var(--bg-panel)" stroke="currentColor" stroke-width="1.4"/></svg>`,
    },
    {
      id: 'multi-device',
      name: 'Responsive Suite',
      desc: 'Laptop, tablet & phone',
      category: 'devices',
      defaultFinish: 'obsidian',
      defaultBackdrop: 'stone',
      defaultAngle: 0,
      defaultScale: 100,
      slots: [
        { id: 'main', label: 'Desktop', defaultAsset: 'sample-web' },
        { id: 'secondary', label: 'Mobile', defaultAsset: 'sample-mobile' },
        { id: 'tertiary', label: 'Tablet', defaultAsset: 'sample-poster' },
      ],
      icon: `<svg width="36" height="24" viewBox="0 0 36 24" fill="none"><rect x="4" y="4" width="22" height="14" rx="1.8" stroke="currentColor" stroke-width="1.3"/><line x1="1" y1="19.5" x2="29" y2="19.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><rect x="24" y="8" width="9" height="13" rx="1.8" fill="var(--bg-panel)" stroke="currentColor" stroke-width="1.3"/></svg>`,
    },
    {
      id: 'cards',
      name: 'Business Card Duo',
      desc: 'Front & back cotton',
      category: 'branding',
      defaultFinish: 'ivory',
      defaultBackdrop: 'plaster',
      defaultAngle: -4,
      defaultScale: 100,
      slots: [
        { id: 'main', label: 'Front Card', defaultAsset: 'sample-brand' },
        { id: 'secondary', label: 'Back Card', defaultAsset: 'sample-brand-back' },
      ],
      icon: `<svg width="34" height="24" viewBox="0 0 34 24" fill="none"><rect x="3" y="4" width="19" height="12" rx="1.4" transform="rotate(-6 12.5 10)" stroke="currentColor" stroke-width="1.3" opacity="0.7"/><rect x="11" y="8" width="20" height="12.5" rx="1.4" transform="rotate(5 21 14)" fill="var(--bg-panel)" stroke="currentColor" stroke-width="1.4"/></svg>`,
    },
    {
      id: 'poster',
      name: 'Gallery Poster',
      desc: 'Matted framed print',
      category: 'branding',
      defaultFinish: 'oak',
      defaultBackdrop: 'plaster',
      defaultAngle: 0,
      defaultScale: 96,
      slots: [
        { id: 'main', label: 'Artwork', defaultAsset: 'sample-poster' },
      ],
      icon: `<svg width="24" height="26" viewBox="0 0 24 26" fill="none"><rect x="3" y="2" width="18" height="22" rx="1" stroke="currentColor" stroke-width="1.8"/><rect x="6" y="5" width="12" height="16" stroke="currentColor" stroke-width="1" opacity="0.5"/></svg>`,
    },
    {
      id: 'brand-sheet',
      name: 'Brand Identity Board',
      desc: 'Cards, type & palette',
      category: 'branding',
      defaultFinish: 'ivory',
      defaultBackdrop: 'alabaster',
      defaultAngle: 0,
      defaultScale: 98,
      slots: [
        { id: 'main', label: 'Hero Mark', defaultAsset: 'sample-brand' },
        { id: 'secondary', label: 'Stationery', defaultAsset: 'sample-brand-back' },
        { id: 'tertiary', label: 'Application', defaultAsset: 'sample-poster' },
      ],
      icon: `<svg width="34" height="24" viewBox="0 0 34 24" fill="none"><rect x="3" y="3" width="18" height="11" rx="1.4" stroke="currentColor" stroke-width="1.3"/><rect x="23" y="3" width="8" height="18" rx="1.4" stroke="currentColor" stroke-width="1.3"/><rect x="3" y="16" width="18" height="5" rx="1" stroke="currentColor" stroke-width="1.1" opacity="0.65"/></svg>`,
    },
    {
      id: 'magazine',
      name: 'Editorial Spread',
      desc: 'Open print book',
      category: 'editorial',
      defaultFinish: 'ivory',
      defaultBackdrop: 'stone',
      defaultAngle: -2,
      defaultScale: 100,
      slots: [
        { id: 'main', label: 'Left Page', defaultAsset: 'sample-poster' },
        { id: 'secondary', label: 'Right Page', defaultAsset: 'sample-brand' },
      ],
      icon: `<svg width="36" height="24" viewBox="0 0 36 24" fill="none"><rect x="3" y="4" width="15" height="16" rx="1" stroke="currentColor" stroke-width="1.3"/><rect x="18" y="4" width="15" height="16" rx="1" stroke="currentColor" stroke-width="1.3"/><line x1="18" y1="4" x2="18" y2="20" stroke="currentColor" stroke-width="1.2" opacity="0.6"/></svg>`,
    },
    {
      id: 'bento',
      name: 'Portfolio Bento',
      desc: '4-frame showcase grid',
      category: 'editorial',
      defaultFinish: 'ivory',
      defaultBackdrop: 'graphite',
      defaultAngle: 0,
      defaultScale: 96,
      slots: [
        { id: 'main', label: 'Hero', defaultAsset: 'sample-web' },
        { id: 'secondary', label: 'Side Tall', defaultAsset: 'sample-mobile' },
        { id: 'tertiary', label: 'Bottom Left', defaultAsset: 'sample-poster' },
        { id: 'quaternary', label: 'Bottom Mid', defaultAsset: 'sample-brand' },
      ],
      icon: `<svg width="34" height="24" viewBox="0 0 34 24" fill="none"><rect x="2" y="3" width="19" height="10" rx="1.6" stroke="currentColor" stroke-width="1.3"/><rect x="23" y="3" width="9" height="18" rx="1.6" stroke="currentColor" stroke-width="1.3"/><rect x="2" y="15" width="9" height="6" rx="1.4" stroke="currentColor" stroke-width="1.2"/><rect x="13" y="15" width="8" height="6" rx="1.4" stroke="currentColor" stroke-width="1.2"/></svg>`,
    },
  ];

  function getById(id) {
    return LIST.find((t) => t.id === id) || LIST[0];
  }

  function getFinish(id) {
    return FINISHES.find((f) => f.id === id) || FINISHES[0];
  }

  function getBackdrop(id) {
    return BACKDROPS.find((b) => b.id === id) || BACKDROPS[0];
  }

  return { RATIOS, FINISHES, BACKDROPS, LIST, getById, getFinish, getBackdrop };
})();
