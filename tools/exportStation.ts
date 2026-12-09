/**
 * Dev tool (not part of the game build): builds the station exactly as the game does and saves it
 * as a GLB for Blender. Run `npm run export:station`, or open /tools/export-station.html in
 * `npm run dev` and press the button.
 *
 * What changes on the way out, so the file is pleasant to work with in Blender:
 * - Ink outlines (inverted-hull copies) are dropped; they're added again in the game.
 * - Instanced meshes become ordinary meshes; floating text labels become flat planes.
 * - Objects get readable names (walls, doors, room decor) and materials are named after their colour.
 * - A "Markers" group of empties shows the key gameplay spots (spawn, NPCs, ship pad, room centres).
 * - A pilot stands on the spawn spot for scale (1 unit = 1 metre).
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildStation } from '../src/base/Station';
import { DESTINATIONS, heightAt, ROOMS, SPOTS } from '../src/base/Layout';
import { Pilot } from '../src/base/Pilot';

const status = document.getElementById('status')!;
const button = document.getElementById('download') as HTMLButtonElement;

const scene = new THREE.Scene();
const parts = buildStation(scene);
const station = scene.getObjectByName('Station')!;

// Readable names for the pieces the game treats specially.
parts.walls.forEach((w, i) => {
  if (!w.obj.name) w.obj.name = `Wall_${String(i).padStart(3, '0')}`;
});
parts.doors.forEach((d, i) => {
  d.left.name = `Door_${String(i).padStart(2, '0')}_L`;
  d.right.name = `Door_${String(i).padStart(2, '0')}_R`;
});
parts.holo.name ||= 'Hologram';
parts.planets.forEach((p, i) => (p.name ||= `Planet_${i}`));
parts.spinners.forEach((s, i) => (s.name ||= `Spinner_${i}`));

// Drop outlines; expand instances; turn sprites into planes.
const remove: THREE.Object3D[] = [];
const replace: [THREE.Object3D, THREE.Object3D][] = [];
scene.traverse((o) => {
  if (o.userData.isOutline) remove.push(o);
  else if ((o as THREE.InstancedMesh).isInstancedMesh) {
    const im = o as THREE.InstancedMesh;
    const group = new THREE.Group();
    group.name = im.name || 'Instanced';
    group.position.copy(im.position);
    group.quaternion.copy(im.quaternion);
    group.scale.copy(im.scale);
    const mat = new THREE.Matrix4();
    for (let i = 0; i < im.count; i++) {
      const mesh = new THREE.Mesh(im.geometry, im.material);
      im.getMatrixAt(i, mat);
      mat.decompose(mesh.position, mesh.quaternion, mesh.scale);
      if (im.instanceColor) {
        const c = new THREE.Color();
        im.getColorAt(i, c);
        const m = (im.material as THREE.MeshToonMaterial).clone();
        m.color.multiply(c);
        mesh.material = m;
      }
      group.add(mesh);
    }
    replace.push([im, group]);
  } else if ((o as THREE.Sprite).isSprite) {
    const sp = o as THREE.Sprite;
    const sm = sp.material as THREE.SpriteMaterial;
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: sm.map, transparent: true, side: THREE.DoubleSide }),
    );
    plane.name = sp.name || 'Label';
    plane.position.copy(sp.position);
    plane.scale.copy(sp.scale);
    replace.push([sp, plane]);
  }
});
for (const o of remove) o.removeFromParent();
for (const [from, to] of replace) {
  const parent = from.parent!;
  parent.add(to);
  parent.remove(from);
}

// Materials named after their colour, so the palette is easy to find and reuse in Blender.
const named = new Set<THREE.Material>();
scene.traverse((o) => {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh && !(o as THREE.Points).isPoints) return;
  for (const m of [mesh.material].flat() as THREE.Material[]) {
    if (named.has(m)) continue;
    named.add(m);
    const col = (m as THREE.MeshBasicMaterial).color;
    const kind = (m as THREE.MeshBasicMaterial).isMeshBasicMaterial ? 'glow' : 'toon';
    if (!m.name) m.name = col ? `${kind}_${col.getHexString()}` : kind;
  }
  if (!o.name) o.name = mesh.isMesh ? 'Mesh' : 'Points';
});

// Markers: empties for the gameplay spots (Blender shows glTF empties as plain axes).
const markers = new THREE.Group();
markers.name = 'Markers';
const marker = (name: string, x: number, z: number) => {
  const e = new THREE.Object3D();
  e.name = name;
  e.position.set(x, heightAt(x, z), z);
  markers.add(e);
};
for (const [k, s] of Object.entries(SPOTS)) marker(`Spot_${k}`, s.x, s.z);
for (const d of DESTINATIONS) marker(`Dest_${d.id}`, d.x, d.z);
for (const r of ROOMS) {
  const e = new THREE.Object3D();
  e.name = `Room_${r.id}`;
  e.position.set((r.rect.x0 + r.rect.x1) / 2, r.level, (r.rect.z0 + r.rect.z1) / 2);
  markers.add(e);
}
scene.add(markers);

// A pilot on the spawn spot for scale.
const pilot = new Pilot();
pilot.root.name = 'Pilot_ScaleRef';
pilot.root.position.set(SPOTS.wake.x, heightAt(SPOTS.wake.x, SPOTS.wake.z), SPOTS.wake.z);
pilot.root.traverse((o) => {
  if (o.userData.isOutline) o.visible = false;
});
scene.add(pilot.root);

const root = new THREE.Group();
root.name = 'StarRotor_Station';
root.add(station, markers, pilot.root);
scene.updateMatrixWorld(true);

let tris = 0;
root.traverse((o) => {
  const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  if ((o as THREE.Mesh).isMesh && g) tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
});

new GLTFExporter().parse(
  root,
  (result) => {
    const blob = new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    (window as unknown as { glb: ArrayBuffer }).glb = result as ArrayBuffer;
    status.textContent = `Ready: ${(blob.size / 1024 / 1024).toFixed(1)} MB, about ${Math.round(tris).toLocaleString()} triangles.`;
    button.disabled = false;
    button.onclick = () => {
      const a = document.createElement('a');
      a.href = url;
      a.download = 'station.glb';
      a.click();
    };
    document.body.dataset.ready = '1';
  },
  (err) => {
    status.textContent = `Export failed: ${err}`;
    document.body.dataset.ready = 'error';
  },
  { binary: true, onlyVisible: true },
);
