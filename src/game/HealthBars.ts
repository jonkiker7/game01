import * as THREE from 'three';
import type { Enemy } from './EnemyBase';

/**
 * Small health bars over damaged enemies. Every bar shares two instanced meshes (a dark back strip
 * and a coloured fill), so however many bars are up they cost two draw calls. A bar appears once
 * an enemy has taken damage and stays until it dies; the fill shrinks right to left, green to
 * yellow to red. Bosses and mission objectives have their own bar across the top, so they're left
 * out, as are hidden Snow Owls (a bar would give them away).
 */
const MAX_BARS = 64;
const HEIGHT = 0.42;
const BORDER = 0.16;
/** Bar width from the enemy's size, kept small. */
const MIN_W = 2.6;
const MAX_W = 6.5;
const SKIP = new Set<Enemy['species']>(['boss', 'bosspart', 'fortress', 'pylon', 'mine']);

export class HealthBars {
  private readonly back: THREE.InstancedMesh;
  private readonly fill: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly pos = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly color = new THREE.Color();
  private readonly green = new THREE.Color('#5be35b');
  private readonly yellow = new THREE.Color('#ffd23a');
  private readonly red = new THREE.Color('#ff3d3d');
  enabled = true;

  constructor(scene: THREE.Scene) {
    const quad = new THREE.PlaneGeometry(1, 1);
    // Drawn over everything (no depth test), unlit, untouched by fog, after the world.
    const mat = (color: string) => new THREE.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, fog: false, toneMapped: false, transparent: true });
    this.back = new THREE.InstancedMesh(quad, mat('#120a18'), MAX_BARS);
    (this.back.material as THREE.MeshBasicMaterial).opacity = 0.8;
    this.fill = new THREE.InstancedMesh(quad, mat('#ffffff'), MAX_BARS);
    this.fill.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BARS * 3), 3);
    for (const mesh of [this.back, this.fill]) {
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.renderOrder = 20;
      mesh.userData.noOutline = mesh.userData.noHalo = true;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
    }
    this.fill.renderOrder = 21;
  }

  update(enemies: readonly Enemy[], camera: THREE.Camera): void {
    let n = 0;
    if (this.enabled) {
      const q = camera.quaternion;
      this.right.set(1, 0, 0).applyQuaternion(q);
      for (const e of enemies) {
        if (n >= MAX_BARS) break;
        if (!e.alive || SKIP.has(e.species) || !e.root.visible || !e.aimable) continue;
        const left = e.healthLeft;
        if (left >= 0.999 || left <= 0) continue;
        const w = Math.min(MAX_W, Math.max(MIN_W, e.radius * 1.5));
        this.pos.copy(e.root.position);
        this.pos.y += e.hitTop + 1.4;
        // The dark strip, a touch bigger than the fill so it frames it.
        this.m.compose(this.pos, q, this.scale.set(w + BORDER, HEIGHT + BORDER, 1));
        this.back.setMatrixAt(n, this.m);
        // The fill, anchored at the left end.
        const fw = w * left;
        this.pos.addScaledVector(this.right, -(w - fw) / 2);
        this.m.compose(this.pos, q, this.scale.set(fw, HEIGHT, 1));
        this.fill.setMatrixAt(n, this.m);
        if (left > 0.5) this.color.copy(this.yellow).lerp(this.green, (left - 0.5) * 2);
        else this.color.copy(this.red).lerp(this.yellow, left * 2);
        this.fill.setColorAt(n, this.color);
        n++;
      }
    }
    this.back.count = this.fill.count = n;
    if (n > 0) {
      this.back.instanceMatrix.needsUpdate = true;
      this.fill.instanceMatrix.needsUpdate = true;
      if (this.fill.instanceColor) this.fill.instanceColor.needsUpdate = true;
    }
  }
}
