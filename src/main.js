import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneManager } from './sceneManager.js';
import { createGui } from './gui.js';
import { initBrushPreview } from './brushPreview.js';
import { onBrushChange } from './brushSettings.js';

const canvas = document.getElementById('viewport');


// --- Renderer ---------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);

// --- Scene + camera ---------------------------------------------------------
const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);
camera.position.set(0, 12, 84);

const sceneManager = new SceneManager(renderer, camera);
// --- Controls ---------------------------------------------------------------
// Milestone 1: left, middle and right buttons all work so the scene is explorable.
// TODO(milestone 2): set LEFT to null and use the left button for painting;
// right-drag keeps rotating.
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.minDistance = 40;
controls.maxDistance = 148;
controls.mouseButtons = {
  LEFT: null,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.ROTATE,
};
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

document.addEventListener( 'mousedown', startClick, false );
document.addEventListener( 'mouseup', stopClick, false );
document.addEventListener( 'mousemove', onMouseMove, false );
var isClicking = false;


function startClick(mouseEvent)
{
    if (mouseEvent.button == 0)
    {
        isClicking = true;
    }

    
}
function stopClick(mouseEvent)
{
    if (mouseEvent.button == 0)
    {
        isClicking = false;
    }
}
function onMouseMove(e) {

		e.preventDefault();
		sceneManager.updateMousePos(e, renderer);
		sceneManager.updateCursor();
        if (isClicking)
        {
            sceneManager.startDraw();
        }
	}

// --- UI ---------------------------------------------------------------------
createGui({ sceneManager });
initBrushPreview();

// --- Resize -----------------------------------------------------------------

window.addEventListener('resize', onResize);
function onResize() {

    var aspect = window.innerWidth / window.innerHeight;

    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    renderer.setSize( window.innerWidth, window.innerHeight );

    sceneManager.onResize();

}

function updateBrush()
{
    sceneManager.updateBrush();
    sceneManager.initCursor();
}
onBrushChange(updateBrush);
// --- Loop -------------------------------------------------------------------
renderer.setAnimationLoop(() => {
    
    controls.update();

    renderer.autoClear = true;
    renderer.render(sceneManager.scene, camera);
    // sceneManager.update();
});
