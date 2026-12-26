# STAGE — Design Mockup & Portfolio Showcase Studio

A browser-based mockup and portfolio showcase studio. Drop in UI screens, posters, or brand identity graphics and turn them into presentation-ready mockups with studio lighting, auto-extracted brand color palettes, editorial captions, and high-resolution exports.

## Features

- **10 Studio Showcase Scenes**:
  - **Devices**: MacBook Pro, Browser Window (editable address bar), iPhone Titanium, Dual App Flow, Responsive Suite (Laptop + Tablet + Mobile)
  - **Branding**: Business Card Duo (multi-ply cotton edges), Gallery Poster Frame (wood/brass/obsidian + museum mat board), Brand Identity Board (cards + live color palette + typography specimen)
  - **Editorial**: Open Magazine Spread (page stack edges + spine curl shading), Portfolio Bento Grid (4-slot Dribbble/Behance layout)
- **Drag-and-Drop Multi-File Upload**: Drop PNG, JPG, SVG, or WebP files onto the sidebar or directly onto the preview stage.
- **Auto-Brand Palette Extraction**: Extracts a 5-color palette directly from your uploaded design and offers one-click harmonious studio backdrops (`Auto-Style`).
- **Real Studio Textures & Lighting**: Sunlit plaster and dark slate photo backdrops, soft gradients, custom color/image backdrops, shadow gobos (`Window`, `Leaf`, `Spot`), film grain, and vignette controls.
- **Portfolio Caption Overlay**: Optional `Editorial`, `Minimal`, or `Index` overlay with title, discipline, year, and auto-extracted color chips.
- **High-Res & Multi-Slide Exports**: Aspect ratios `16:9`, `4:3`, `1:1`, `4:5`, `9:16` with `2×` / `3×` PNG, JPG, WebP export, Clipboard Copy, and a **4-Slide Brand Deck Pack** generator.

## Running Locally

No build step required—serve the folder with any static server:

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`.
