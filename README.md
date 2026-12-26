# STAGE — Design Mockup & Portfolio Showcase Studio

A browser-based mockup, design analysis, and multi-size showcase studio. Drop in UI screens, logos, flyers, banners, cards, or posters to automatically analyze them and generate presentation-ready mockups across social, print, and portfolio formats—zero AI or external APIs required.

## Features

- **Smart Design Analyzer (100% client-side, no AI)**
  - Automatically detects **pixel dimensions, aspect ratio, orientation, and transparency** (distinguishing transparent logo cutouts from opaque full-bleed graphics).
  - Computes **effective print DPI / export quality** badges (`HD Crisp`, `300 DPI Print`, `Low Res`).
  - Analyzes **color mood** (`Light`/`Dark`, `Vibrant`/`Muted`/`Monochrome`) and extracts a 5-color brand palette.
  - Flags **crop risk** when an image doesn't match the active frame ratio, with one-click **Switch to Fit** and **Smart Match**.
  - Recommends the **best-fitting showcase scenes** automatically on upload.
- **19 Studio Showcase Scenes**
  - **Devices**: MacBook Pro, Browser Window, iPhone Titanium, Dual App Flow, Responsive Suite
  - **Social**: Instagram Post, Instagram Story (`9:16` with safe-zone guides), IG Carousel Trio
  - **Banners**: LinkedIn Profile Banner (`1584×396` with avatar overlay), YouTube / X Banner (`1500×500` with crop safe area)
  - **Print & Flyers**: A4 Flyer Flatlay (3mm bleed guides), Countertop Flyer Stand, Gallery Poster, Editorial Spread
  - **Cards & Logos**: Business Card Duo, Invite & Envelope, Logo Display Pad (light/dark/accent clearspace board), Brand Identity Board, Portfolio Bento
- **11 Export Sizes**: `16:9`, `4:3`, `1:1`, `4:5`, `9:16`, plus **LinkedIn Banner**, **YouTube Art**, **X / Header Banner**, **A4 Flyer**, **US Letter Flyer**, and **Business Card**.
- **Dual-Mode Pack Exports**
  - **Portfolio Deck (4 slides)**: Hero presentation, Responsive Suite, Brand Identity Board, Portfolio Bento.
  - **All-Sizes Campaign (6 assets)**: Native-size exports for IG Square, IG Portrait, IG Story, LinkedIn Banner, A4 Flyer, and Business Card.
- **Studio Controls**: Real plaster/slate backdrops, auto-palette gradients, shadow gobos (`Window`, `Leaf`, `Spot`), film grain, vignette, optional Safe-Zone preview guides (automatically hidden in exports), editorial portfolio captions, clipboard copy, and `2×`/`3×` PNG/JPG/WebP export.

## Running Locally

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.
