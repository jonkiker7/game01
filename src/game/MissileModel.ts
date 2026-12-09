import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { outlineInstanced, rimToon } from './materials';

/**
 * The missile model: a faceted comic rocket made in Blender (art/models/missile.py, with the
 * .blend next to it), loaded from public/models/missile.glb. It points down +Z, and is about
 * 2.3 units long with its nozzle at z = -1.05 (drawn 1.35x that in the game).
 *
 * It is a solid object, so unlike the effects it gets the ships' toon shading and ink outline.
 * Each material's colour in the file becomes a vertex colour here, so recolouring is done in
 * Blender.
 *
 * Every rocket in flight is one instance of a single InstancedMesh, and the outline is its
 * instanced twin: two draw calls in all, however many rockets (a Swarm volley costs the same
 * as one missile).
 */

const URL = './models/missile.glb';

/** The model is drawn this much bigger than the file, so it reads from the game's high camera. */
const SCALE = 1.35;

export class MissileModels {
  private mesh: THREE.InstancedMesh | null = null;
  private line: THREE.InstancedMesh | null = null;
  private count = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly max: number,
  ) {
    new GLTFLoader().load(URL, (gltf) => this.build(gltf.scene));
  }

  /** One rocket's transform holder: aim, roll and place it, then pass it to `draw` each frame. */
  holder(): THREE.Object3D {
    const h = new THREE.Object3D();
    h.scale.setScalar(SCALE);
    return h;
  }

  private build(root: THREE.Object3D): void {
    // One geometry for the whole rocket, its materials turned into vertex colours.
    root.updateMatrixWorld(true);
    const parts: THREE.BufferGeometry[] = [];
    root.traverse((o) => {
      const src = o as THREE.Mesh;
      if (!src.isMesh) return;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', src.geometry.getAttribute('position'));
      g.setAttribute('normal', src.geometry.getAttribute('normal'));
      if (src.geometry.index) g.setIndex(src.geometry.index);
      const flat = g.toNonIndexed();
      flat.applyMatrix4(src.matrixWorld);
      const c = (src.material as THREE.MeshStandardMaterial).color;
      const n = flat.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
      flat.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(flat);
    });
    const geo = mergeGeometries(parts)!;
    const mat = rimToon('#ffffff', '#ffd38a', 0.45);
    mat.vertexColors = true;
    this.mesh = new THREE.InstancedMesh(geo, mat, this.max);
    this.line = outlineInstanced(this.mesh);
    for (const m of [this.mesh, this.line]) {
      m.count = 0;
      m.frustumCulled = false;
      this.scene.add(m);
    }
  }

  /** Call once per frame before `draw`. */
  begin(): void {
    this.count = 0;
  }

  /** Draws a rocket at this holder's world transform (no-op until the model has loaded). */
  draw(holder: THREE.Object3D): void {
    if (!this.mesh || this.count >= this.max) return;
    holder.updateWorldMatrix(true, false);
    this.mesh.setMatrixAt(this.count++, holder.matrixWorld);
  }

  /** Call once per frame after the last `draw`. */
  end(): void {
    if (!this.mesh || !this.line) return;
    this.mesh.count = this.line.count = this.count;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
