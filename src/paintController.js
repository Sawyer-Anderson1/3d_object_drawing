import * as THREE from 'three';
import { brush, onBrushChange } from './brushSettings.js';

/**
 * Mouse -> paint. Left button paints, right button orbits (OrbitControls).
 *
 * Brush size is a radius in SCREEN pixels. The ring cursor is drawn with that
 * same radius, and the radius is converted to world units at the hit point's
 * depth, so the ring matches what actually gets painted.
 */
export function initPainting({ canvas, camera, sceneManager }) {
  const cursor = document.getElementById('brush-cursor');
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const camDir = new THREE.Vector3();
  const toHit = new THREE.Vector3();
  const normal = new THREE.Vector3();

  let painting = false;
  let last = null; // last pointer position in CSS pixels

  // --- Picking ---------------------------------------------------------------
  function pick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    sceneManager.mesh.updateMatrixWorld();
    raycaster.setFromCamera(ndc, camera);
    return raycaster.intersectObject(sceneManager.mesh, false)[0] ?? null;
  }

  /** World-space size of one CSS pixel at the depth of `point`. */
  function worldPerPixel(point) {
    const rect = canvas.getBoundingClientRect();
    camera.getWorldDirection(camDir);
    const depth = toHit.copy(point).sub(camera.position).dot(camDir);
    const viewHeight = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    return viewHeight / rect.height;
  }

  // --- Painting --------------------------------------------------------------
  function stampAt(clientX, clientY) {
    const hit = pick(clientX, clientY);
    if (!hit || !hit.face) return;
    normal.copy(hit.face.normal).transformDirection(sceneManager.mesh.matrixWorld);
    const worldRadius = brush.size * worldPerPixel(hit.point);
    sceneManager.painter.stamp(hit.point, normal, worldRadius);
  }

  /** Stamp along the segment so fast mouse moves don't leave gaps. */
  function strokeTo(x, y) {
    if (!last) {
      stampAt(x, y);
    } else {
      const dx = x - last.x;
      const dy = y - last.y;
      const dist = Math.hypot(dx, dy);
      const step = Math.max(1, brush.size * 0.25);
      const n = Math.max(1, Math.ceil(dist / step));
      for (let i = 1; i <= n; i++) {
        stampAt(last.x + (dx * i) / n, last.y + (dy * i) / n);
      }
    }
    last = { x, y };
  }

  // --- Cursor ring -----------------------------------------------------------
  function updateCursorSize() {
    const d = brush.size * 2;
    cursor.style.width = `${d}px`;
    cursor.style.height = `${d}px`;
  }

  function moveCursor(x, y) {
    cursor.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    cursor.style.opacity = '1';
  }

  updateCursorSize();
  onBrushChange(updateCursorSize);

  // --- Events (on the canvas only, so the GUI never paints) --------------------
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    painting = true;
    last = null;
    canvas.setPointerCapture(e.pointerId);
    strokeTo(e.clientX, e.clientY);
  });

  canvas.addEventListener('pointermove', (e) => {
    moveCursor(e.clientX, e.clientY);
    if (painting) strokeTo(e.clientX, e.clientY);
  });

  function endStroke(e) {
    if (!painting) return;
    painting = false;
    last = null;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  }
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  canvas.addEventListener('pointerleave', () => {
    if (!painting) cursor.style.opacity = '0';
  });
  canvas.addEventListener('pointerenter', (e) => moveCursor(e.clientX, e.clientY));
}
