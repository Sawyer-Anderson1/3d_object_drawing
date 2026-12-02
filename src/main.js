import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneManager } from './sceneManager.js';
import { createGui } from './gui.js';
import { initBrushPreview } from './brushPreview.js';
import { initPainting } from './paintController.js';

const canvas = document.getElementById('viewport');

// --- Renderer ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

// --- Scene + camera ---------------------------------------------------------
const sceneManager = new SceneManager(renderer);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
camera.position.set(0, 0.6, 4.2);

// --- Controls ---------------------------------------------------------------
// Left button paints (see paintController.js); right button orbits.
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.minDistance = 2;
controls.maxDistance = 10;
controls.mouseButtons = {
  LEFT: null,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.ROTATE,
};
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

// --- UI ---------------------------------------------------------------------
createGui({ sceneManager });
initBrushPreview();
initPainting({ canvas, camera, sceneManager });

// --- Resize -----------------------------------------------------------------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// --- Loop -------------------------------------------------------------------
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(sceneManager.scene, camera);
});
