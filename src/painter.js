import * as THREE from 'three';
import { brush } from './brushSettings.js';

const PAINT_TEXTURE_SIZE = 2048;

/**
 * Paints into a per-model texture by rendering the model "flattened" into UV
 * space (the vertex shader outputs the UV as the screen position). The
 * fragment shader works out how far each surface point is from the brush hit
 * in WORLD space, so the brush stays circular on the surface even where the
 * UVs are stretched (e.g. near sphere poles).
 */
const PAINT_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  }
`;

const PAINT_FRAG = /* glsl */ `
  uniform vec3 uHitPos;
  uniform vec3 uHitNormal;
  uniform float uRadius;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uHardness;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;

  void main() {
    float d = distance(vWorldPos, uHitPos);
    if (d > uRadius) discard;

    // Ignore surface that faces away from the hit (e.g. the far side of a
    // thin torus tube that happens to be within the brush radius).
    if (dot(normalize(vWorldNormal), uHitNormal) < 0.25) discard;

    float falloff = 1.0 - smoothstep(uRadius * uHardness, uRadius, d);
    gl_FragColor = vec4(uColor, falloff * uOpacity);
  }
`;

export class Painter {
  /** @param {THREE.WebGLRenderer} renderer */
  constructor(renderer) {
    this.renderer = renderer;

    // One paint texture per model id, so switching models keeps each one's paint.
    this.targets = new Map();
    this.currentTarget = null;

    this.material = new THREE.ShaderMaterial({
      vertexShader: PAINT_VERT,
      fragmentShader: PAINT_FRAG,
      uniforms: {
        uHitPos: { value: new THREE.Vector3() },
        uHitNormal: { value: new THREE.Vector3(0, 0, 1) },
        uRadius: { value: 0.1 },
        uColor: { value: new THREE.Color() },
        uOpacity: { value: 1 },
        uHardness: { value: 0.6 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // Scene holding a stand-in for the paintable mesh, drawn with the brush shader.
    this.paintScene = new THREE.Scene();
    this.paintMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.paintMesh.frustumCulled = false; // positions come from UVs, not a camera
    this.paintMesh.matrixAutoUpdate = false;
    this.paintMesh.matrixWorldAutoUpdate = false;
    this.paintScene.add(this.paintMesh);
    this.dummyCamera = new THREE.Camera();
  }

  /**
   * Point the painter at `mesh` and return the texture that holds its paint.
   * Creates (and clears to white) a paint texture the first time an id is seen.
   */
  useMesh(id, mesh) {
    let target = this.targets.get(id);
    if (!target) {
      target = new THREE.WebGLRenderTarget(PAINT_TEXTURE_SIZE, PAINT_TEXTURE_SIZE, {
        colorSpace: THREE.SRGBColorSpace,
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });
      target.texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      this.targets.set(id, target);
      this.#clearTarget(target);
    }
    this.currentTarget = target;
    this.paintMesh.geometry = mesh.geometry;
    this.paintMesh.userData.source = mesh;
    return target.texture;
  }

  /** Erase the current model's paint (back to white). */
  clear() {
    if (this.currentTarget) this.#clearTarget(this.currentTarget);
  }

  /**
   * Stamp the current brush onto the current model.
   * @param {THREE.Vector3} point   hit position, world space
   * @param {THREE.Vector3} normal  surface normal at the hit, world space
   * @param {number} worldRadius    brush radius in world units
   */
  stamp(point, normal, worldRadius) {
    if (!this.currentTarget) return;
    const source = this.paintMesh.userData.source;
    source.updateMatrixWorld();
    this.paintMesh.matrix.copy(source.matrixWorld);
    this.paintMesh.matrixWorld.copy(source.matrixWorld);

    const u = this.material.uniforms;
    u.uHitPos.value.copy(point);
    u.uHitNormal.value.copy(normal).normalize();
    u.uRadius.value = worldRadius;
    u.uColor.value.set(brush.color);
    u.uOpacity.value = brush.opacity;

    this.#renderTo(this.currentTarget, () =>
      this.renderer.render(this.paintScene, this.dummyCamera),
    );
  }

  dispose() {
    this.targets.forEach((t) => t.dispose());
    this.targets.clear();
    this.material.dispose();
  }

  #clearTarget(target) {
    const r = this.renderer;
    const prevColor = r.getClearColor(new THREE.Color());
    const prevAlpha = r.getClearAlpha();
    r.setClearColor(0xffffff, 1);
    this.#renderTo(target, () => r.clear());
    r.setClearColor(prevColor, prevAlpha);
  }

  #renderTo(target, fn) {
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const prevAutoClear = r.autoClear;
    r.setRenderTarget(target);
    r.autoClear = false;
    fn();
    r.setRenderTarget(prevTarget);
    r.autoClear = prevAutoClear;
  }
}
