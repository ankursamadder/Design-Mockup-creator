# STAGE — Design Mockup & Portfolio Showcase Studio

A browser-based mockup, design analysis, and multi-size showcase studio. Drop in UI screens, logos, flyers, banners, cards, or posters to automatically analyze them and generate presentation-ready mockups across social, print, and portfolio formats—zero AI or external APIs required.

## Features

- **Smart Design Analyzer (100% client-side, no AI)**
  - Automatically detects **pixel dimensions, aspect ratio, orientation, and transparency** (distinguishing transparent logo cutouts from opaque full-bleed graphics).
  - Computes **effective print DPI / export quality** badges (`HD Crisp`, `300 DPI Print`, `Low Res`).
  - Analyzes **color mood** (`Light`/`Dark`, `Vibrant`/`Muted`/`Monochrome`) and extracts a 5-color brand palette.
  - Flags **crop risk** when an image doesn't match the active frame ratio, with one-click **Switch to Smart Fit** and **Smart Match**.
  - Recommends the **best-fitting showcase scenes** automatically on upload.
- **24 Studio Showcase Scenes**
  - **Grid & Multi-Element**: 2-Up Side by Side, 3-Up Row, 4-Up Grid (4 Posts), 6-Up Contact Sheet, Free Collage Board (add unlimited Cards, IG Posts, Phones, Browsers, Posters, Text, & Palette bars—drag to move, corner-drag to resize, reorder layers)
  - **Devices**: MacBook Pro, Browser Window, iPhone Titanium, Dual App Flow, Responsive Suite
  - **Social**: Instagram Post, Instagram Story (`9:16` with safe-zone guides & **Device/Mockup Style switcher**), IG Carousel Trio (authentic Instagram UI chrome with per-slide handle, likes, verified check & red heart)
  - **Banners**: LinkedIn Profile Banner (`1584×396` with avatar overlay), YouTube / X Banner (`1500×500` with crop safe area)
  - **Print & Flyers**: A4 Flyer Flatlay (3mm bleed guides), Countertop Flyer Stand, Gallery Poster, Editorial Spread
  - **Cards & Logos**: Business Card Duo, Invite & Envelope, Logo Display Pad (light/dark/accent clearspace board), Brand Identity Board, Portfolio Bento
- **Canva-Style Stacked Pages & PDF Export**: Pages stack vertically one after another with live canvases, inline headers (`Page N · Scene · W×H`, `↑`, `↓`, `Duplicate`, `Delete`), a centered **+ Add Page** footer with starter chips, and zero-dependency **multi-page PDF** export (`js/pdf.js`).
- **Direct Click-to-Edit Popover**: Click any block on any page to open a floating editor right beside it—swap images, upload directly, switch `Fill` / `Fit` / **`Smart Fit`** (auto edge-color sampling), rotate `90°`, flip `H`/`V`, adjust zoom, mix per-cell frames (`Card`, `IG`, `Phone`, `Web`, `Print`), and edit per-card Instagram fields (`@handle`, likes, verified check, red heart).
- **Locked Showcase Sizes + Custom `W × H` px**: Switching mockup scenes never overrides the showcase size you chose in the top switcher (`16:9`, `4:3`, `1:1`, `4:5`, `9:16`, Banners, Print, Cards, or exact custom `W × H` pixels). Only clicking a size control or **Smart Match** changes the canvas dimensions.
- **Device / Mockup Style Switcher**: Switch between **iPhone** (titanium + Dynamic Island), **Android** (thin-bezel punch-hole), **Clay** (sculpted matte frame), **Card** (flat rounded), and **None** (frameless full-bleed) on Instagram Story, Instagram Post, iPhone, Dual Phone, and Phone grid cells.
- **Deep Studio Customization**:
  - Per-slot image adjustments: `Rotate 90°`, `Flip H`, `Flip V`, `Light`, `Contrast`, `Color`, `Blur`, `Smart Fit`.
  - Background **Linear / Radial** gradients with **0°–360° Angle**, 2-Color custom gradients, **Dots / Lines** patterns, textures, gobos (`Window`, `Leaf`, `Spot`), grain, and vignette.
  - **Shadow Styles** (`Soft`, `Side`, `Warm`, `Hard`) with custom **Shadow Color** tint.
  - Grid **Border Color** picker, gap, margin, and optional numbering (`01`, `02`…).
  - **Caption Text** placement (`Bottom`, `Top`, `Corner`), font (`Serif`, `Sans`, `Mono`), and custom color (`Auto` reset).
  - **Undo / Redo** (`Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`), **Auto-Save** to `localStorage`, and **Save / Open Project (`.stage.json`)**.

## Running Locally

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.
