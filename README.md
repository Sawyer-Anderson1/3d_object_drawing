# 3D Paint

CS 4361.002 - Group 4 (Sawyer Anderson, Rinin Abraham, James Barnes)

A Three.js application for painting directly on 3D objects.

## Status

- **Milestone 1 (done):** scene rendering, scene selector, brush GUI, brush preview, UV checker.
- **Milestone 2 (done):** painting on the model.
  - Left-drag paints; the paint stays on the model while you orbit.
  - Ring cursor that matches the painted footprint exactly.
  - Each model keeps its own paint when you switch models; "Clear paint" erases the current one.

## Getting started

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually http://localhost:5173).

Other scripts:

```bash
npm run build     # production build in dist/
npm run preview   # serve the production build locally
```

## Controls

| Input | Action |
| --- | --- |
| Left drag | Paint |
| Right drag | Orbit |
| Scroll / middle drag | Zoom |

Brush **size** is a radius in screen pixels (the ring cursor has that radius), so the brush looks the same size at any zoom level.

## Project structure

```
index.html              Page shell: canvas, ring cursor, brush preview
src/
  main.js               Renderer, camera, controls, render loop
  sceneManager.js       THREE.Scene, lights, loading/disposing the model, owns the Painter
  painter.js            Paint texture per model + brush shader (UV-space rendering)
  paintController.js    Mouse -> raycast -> stamps, stroke interpolation, ring cursor
  scenes/registry.js    Preset scene definitions (add new presets here)
  brushSettings.js      Shared brush state (color, size, opacity) + change events
  gui.js                lil-gui control panel
  brushPreview.js       DOM preview of the current brush
  style.css
```

### How painting works

1. **Pick:** on mouse move, `THREE.Raycaster` hits the model and gives the world-space hit point and surface normal.
2. **Brush size:** the radius in screen pixels is converted to world units at the hit's depth.
3. **Stamp:** `Painter.stamp()` renders the model into the paint texture "flattened" through its UVs (the vertex shader outputs `uv` as the position). The fragment shader measures distance to the hit point in *world* space, so the brush stays round even where UVs are stretched (sphere poles), and it skips surface facing away from the hit so paint doesn't leak to the far side of thin parts.
4. **Display:** the paint texture is the model material's `map`, so paint persists while the camera moves.

Strokes are filled in by interpolating stamps between mouse events.

The GUI mutates the shared `brush` object in `src/brushSettings.js`; the painter reads it on every stamp.

## Roadmap

1. **Milestone 1 (done):** scene rendering, scene selection, brush GUI.
2. **Milestone 2 (done):** painting.
3. **Milestone 3 (Nov. 29):** eraser, brush types, undo, custom model loading (only for models with non-overlapping UVs).

## Known limitations / ideas

- Overlapping stamps accumulate, so at opacity below 1 a stroke gets darker where stamps overlap. A per-stroke buffer would fix this.
- Faint lines can appear where UV islands meet (seams). Dilating the painted texels a few pixels would hide them.
- Raycasting is brute force. For dense custom models, add `three-mesh-bvh`.
- Paintable meshes need non-overlapping UVs: do not add `BoxGeometry` or `CylinderGeometry` presets (each face reuses the full 0-1 UV square).
- The paint texture is 2048x2048 per model (`PAINT_TEXTURE_SIZE` in `painter.js`).

## Git workflow suggestion

- `main` always runs
- One short-lived branch per feature (`feature/raycast-picking`, `feature/brush-shader`, ...)
- Open a pull request and have a teammate review before merging
