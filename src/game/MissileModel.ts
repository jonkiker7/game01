import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addOutlines, rimToon } from './materials';

/**
 * The missile model: a faceted comic rocket made in Blender (art/models/missile.py, with the
 * .blend next to it), loaded from public/models/missile.glb. It points down +Z, and is about
 * 2.3 units long with its nozzle at z = -1.05 (drawn 1.35x that in the game).
 *
 * It is a solid object, so unlike the effects it gets the ships' toon shading and ink outline.
 * Each material's colour in the file becomes a toon colour here, so recolouring is done in
 * Blender.
 */

const URL = './models/missile.glb';

/** The model is drawn this much bigger than the file, so it reads from the game's high camera. */
const SCALE = 1.35;

let template: THREE.Object3D | null = null;
const waiting: THREE.Object3D[] = [];
let requested = false;

function load(): void {
  if (requested) return;
  requested = true;
  new GLTFLoader().load(URL, (gltf) => {
    const toonOf = new Map<THREE.Material, THREE.Material>();
    gltf.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const src = mesh.material as THREE.MeshStandardMaterial;
      let m = toonOf.get(src);
      if (!m) {
        // The file's faces are flat (split normals), so the facets read through the toon bands.
        m = rimToon(src.color, '#ffd38a', 0.45);
        toonOf.set(src, m);
      }
      mesh.material = m;
    });
    addOutlines(gltf.scene);
    template = gltf.scene;
    for (const holder of waiting) holder.add(template.clone());
    waiting.length = 0;
  });
}

/**
 * A holder for one missile's model. The model appears in it as soon as the file has loaded
 * (instantly after the first time); spin the holder around Z to roll the rocket.
 */
export function missileModel(): THREE.Object3D {
  load();
  const holder = new THREE.Group();
  holder.scale.setScalar(SCALE);
  if (template) holder.add(template.clone());
  else waiting.push(holder);
  return holder;
}
