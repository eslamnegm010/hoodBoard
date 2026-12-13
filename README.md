# HoodBoard

**Executive Bilingual (Arabic & English) Visual Presentation & Time-Travel Annotation Studio** — built with clean vanilla HTML, CSS, and JavaScript, optimized for both desktop and tablet (iPad / Android) touch & stylus workflows.

Live App: **https://eslamnegm010.github.io/hoodBoard/**

## Key Features
- **Time-Travel Explanation Replay:** Every annotation is tracked sequentially (`Step 1, 2, 3...`) with an interactive scrubber, animated step-by-step playback (`0.5x` – `3x` live speed control), and a non-destructive Steps/Layers Inspector (select, show/hide, reorder, delete).
- **Comprehensive Studio Tools (Fabric.js):** Select, Hand/Pan, Laser Pointer (1.5s fade), Interactive Spotlight Curtain, Fine Pen, Marker, Highlighter, Dashed/Dotted Pen, Quick Pen Presets, Color Studio + Opacity, Extended Shapes (Rect, Ellipse, Triangle, Diamond, Line, Arrow, Double Arrow), Executive Stamps, Smart Numbered Pins, Blur/Pixelate/Solid Redact, Bilingual Rich Text, and Object Eraser.
- **Images & PDF Ingestion:** Upload or drag-and-drop mixed portrait/landscape images and multi-page `.pdf` decks (rendered crisp via PDF.js), reorder via collapsible Filmstrip or full-screen Boardroom Lightbox Grid, and switch between Focus Mode, Continuous Board Mode, and Full-Page Zen Mode (with vertical side tool rail and Hide-All-UI toggle).
- **Local-First Persistence & Export:** Continuous auto-save in browser IndexedDB, Named Snapshots manager, full Undo/Redo, standalone `.json` workspace export/import, High-DPI PNG export, and orientation-aware multi-page PDF export.
- **Tablet & PWA Ready:** Pinch-to-zoom, 2-finger pan, 2/3-finger tap Undo/Redo, 44px touch ergonomics, overlay drawers, and Home Screen installation (`manifest.webmanifest` + `sw.js`).
