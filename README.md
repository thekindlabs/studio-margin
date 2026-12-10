# Studio Margin

A warm notepad that stays open beside any site in Chrome and Brave.

## Load it (Chrome or Brave)
1. Open `chrome://extensions` (Brave: `brave://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose this `studio-margin` folder.
4. Click the toolbar icon (or press **Alt+N**) to open the panel. Change the shortcut at `chrome://extensions/shortcuts`.

## Features
- One global side panel that stays open when you switch tabs.
- **Notes shown per** Global / Site / Tab. Each scope keeps its own notes; switching never deletes anything.
- Several notes per scope: rename, reorder, favourite, colour, delete (with undo) from each note's three-dot menu.
- Favourites row across all scopes, and search across all notes.
- Note and Flowchart views (see below).
- Per-note wallpaper (uploaded image or tint) on the editor only, with an opacity slider.
- Theme follows the system, with Light/Dark override; six accents; three densities; font size slider.
- Right-click selected text on a page -> **Add selection to Studio Margin**.
- Notes from closed tabs (Tab mode) are kept under Settings -> Closed tab notes.

## Flowchart canvas
- Click a shape (Box, Pill, Decision) or drag it onto the canvas. Double-click empty space for a new box.
- Hover a shape and drag from a dot to connect. Drop on empty space to create the next step.
- Double-click a shape or arrow to label it. Select and press Delete to remove; Ctrl+Z / Ctrl+Y to undo and redo.
- Drag the background to pan, scroll to zoom, or use Fit. Tidy rearranges the shapes top to bottom.
- Colour dots recolour the selected shape.
- **Text** shows the same chart as Mermaid-style text, e.g. `A{Ok?} -->|Yes| B[Done]`. Lines it can't read are dropped once you edit the canvas.
- The arrows button opens the flowchart in a full tab.

## Export
- **Copy for FigJam** copies the text; paste into FigJam as one text box.
- Export `.txt`, `.md` (flowchart as a mermaid block), `.mmd`, and `.svg` (flowchart image).

## Notes for Brave
The panel uses the Side Panel API. If a Brave build doesn't provide it, clicking the toolbar icon opens
the notepad in a narrow window docked to the right instead.

## Files
- `manifest.json`, `background.js` - panel opening, shortcut, right-click menu.
- `sidepanel.html/.css/.js` - the notepad UI and notes engine.
- `flow.js` - flowchart model, text conversion and SVG drawing.
- `canvas.js` - drag-and-drop editing.
- Data: notes and settings in `chrome.storage.local`; wallpapers in IndexedDB.
