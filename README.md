# STAGE — Design Mockup & Portfolio Showcase Studio

A **React + Vite + Tauri v2** mockup, design analysis, and multi-size showcase studio — runs both in the **browser** and as a **native desktop app** (Windows `.exe`/`.msi`, macOS `.dmg`, Linux `.AppImage`/`.deb`). Zero AI or external APIs required.

## Features

- **Smart Design Analyzer (100% client-side, no AI)**: Detects dimensions, aspect ratio, orientation, transparent logo cutouts, effective DPI/quality badges, color mood, dominant 5-color palette, crop-risk warnings, and recommended layouts.
- **24 Studio Showcase Scenes**:
  - **Grid & Multi-Element**: `2-Up`, `3-Up`, `4-Up Grid`, `6-Up Contact Sheet`, and **Free Collage Board** (drag/resize Cards, IG Posts, Phones, Browsers, Posters, Text & Palette bars).
  - **Devices**: MacBook Pro, Browser Window, iPhone Titanium, Dual App Flow, Responsive Suite.
  - **Social**: Instagram Post, Instagram Story (**5 device styles**: `iPhone`, `Android`, `Clay`, `Card`, `None`), IG Carousel Trio (authentic IG UI with per-slide handle, likes, verified check & red heart).
  - **Banners, Print & Cards**: LinkedIn Banner, YouTube/X Banner, A4 Flyer Flatlay, Countertop Stand, Gallery Poster, Editorial Spread, Business Card Duo, Invite & Envelope, Logo Display Pad, Brand Identity Board, Portfolio Bento.
- **Canva-Style Stacked Pages & PDF Export**: Pages stack vertically with inline `↑`/`↓`/`Duplicate`/`Delete` headers, `+ Add Page` starter chips, direct click-to-edit popovers on any page, and zero-dependency **multi-page PDF** export.
- **Locked Showcase Sizes + Custom `W × H` px**: Switching mockup scenes never overrides your chosen top-bar size. Only clicking a size control or **Smart Match** changes dimensions.
- **Deep Studio Customization**: `Smart Fit` (auto edge-color sampling), `Rotate 90°`, `Flip H/V`, `Light`/`Contrast`/`Color`/`Blur`, per-cell grid frames, border color, `Linear`/`Radial` gradients (`0°–360°`), shadow styles (`Soft`, `Side`, `Warm`, `Hard`) + tint, caption position/font/color, **Undo/Redo** (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`), **Auto-Save**, and **`.stage.json`** project save/load.

## Project Structure

```text
├── index.html                  # Vite entry HTML
├── public/assets/              # Built-in sample designs & photo backdrops
├── src/
│   ├── main.jsx                # React root mount
│   ├── App.jsx                 # Studio state, Undo/Redo, Auto-Save, Exports
│   ├── styles.css              # Dark/light studio design system
│   ├── engine/                 # Proven Canvas renderer, analyzer, palette, PDF, templates
│   ├── state/                  # Snapshot helpers & image/analysis caches
│   └── components/             # Topbar, LeftRail, StageViewport, RightInspector, BlockPopover, PackModal
├── src-tauri/                  # Tauri v2 native desktop wrapper (Rust + icons)
└── .github/workflows/          # Automated Web + Windows/macOS/Linux installer builds
```

## Development & Builds

### Web App (React + Vite)
```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # Outputs production bundle to dist/
npm run preview   # Preview dist/ locally on port 4173
```

### Native Desktop App (Tauri v2)
Requires Rust (`cargo`) and platform WebView prerequisites (on Linux: `libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf`).

```bash
npm run desktop:dev     # Launch native desktop window with live reload
npm run desktop:build   # Build native installer for your current OS
```

### Cross-Platform Installers (GitHub Actions)
Push a version tag (e.g. `git tag v4.0.0 && git push origin v4.0.0`) or manually run **"Build STAGE (Web & Desktop Installers)"** from the GitHub **Actions** tab to automatically build:
- **Windows** (`.exe` / `.msi`)
- **macOS** (`.dmg` — Apple Silicon & Intel)
- **Linux** (`.AppImage` / `.deb`)
