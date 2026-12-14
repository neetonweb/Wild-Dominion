import * as THREE from 'three';

export type ScentTone =
  | 'prey'
  | 'large_prey'
  | 'predator'
  | 'boss'
  | 'sanctuary'
  | 'nest'
  | 'ancestral'
  | 'water';

interface ScentMote {
  active: boolean;
  x: number;
  y: number;
  z: number;
  age: number;
  maxAge: number;
  size: number;
  phase: number;
  tone: ScentTone;
}

const MAX_SCENT_MOTES = 300;

const TONE_COLORS: Record<ScentTone, THREE.Color> = {
  prey: new THREE.Color(0xf6c953),       // Warm golden-amber edible prey trail
  large_prey: new THREE.Color(0xe69745), // Deeper amber for prey bigger than hatchling
  predator: new THREE.Color(0xe85842),   // Crimson-orange predator trail
  boss: new THREE.Color(0xff3e54),       // Intense scarlet-gold apex guardian trail
  sanctuary: new THREE.Color(0x63f0c4),  // Emerald-cyan shrine beacon
  nest: new THREE.Color(0xf5e28d),       // Soft warm egg-nest shimmer
  ancestral: new THREE.Color(0x5ef5e8),  // Ghostly cyan-teal ancestral memory trail & relic glow
  water: new THREE.Color(0x38bdf8),      // Cerulean water-refuge scent trail during Great Drought
};

const _dummy = new THREE.Object3D();
const _col = new THREE.Color();

/**
 * Zero-GC pooled InstancedMesh system for Serpent Scent / Heat-Vision Tracking.
 * Continuously records invisible scent trails behind moving wildlife and reveals them
 * as softly rising luminous wisps & sanctuary/nest beacons whenever Scent Vision is active.
 */
export class ScentTrailSystem {
  public readonly group = new THREE.Group();
  private readonly instanced: THREE.InstancedMesh;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly motes: ScentMote[] = [];
  private cursor = 0;

  constructor() {
    // Sleek vertical diamond wisp geometry — keeps vertex count low while reading as ethereal aromatic trails
    const geo = new THREE.OctahedronGeometry(0.105, 1);
    // CRITICAL: Keep base material color 0xffffff so per-instance setColorAt is never multiplied by dark color
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.instanced = new THREE.InstancedMesh(geo, this.material, MAX_SCENT_MOTES);
    this.instanced.frustumCulled = false;
    this.instanced.visible = false;
    this.group.add(this.instanced);

    _dummy.scale.set(0, 0, 0);
    _dummy.updateMatrix();
    for (let i = 0; i < MAX_SCENT_MOTES; i++) {
      this.motes.push({
        active: false,
        x: 0,
        y: -99,
        z: 0,
        age: 0,
        maxAge: 1,
        size: 1,
        phase: i * 0.7,
        tone: 'prey',
      });
      this.instanced.setMatrixAt(i, _dummy.matrix);
      this.instanced.setColorAt(i, TONE_COLORS.prey);
    }
    this.instanced.instanceMatrix.needsUpdate = true;
    if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
  }

  public recordDrop(
    x: number,
    y: number,
    z: number,
    tone: ScentTone,
    maxAge = 9.5,
    size = 1.0,
  ): void {
    const slot = this.motes[this.cursor];
    this.cursor = (this.cursor + 1) % MAX_SCENT_MOTES;
    slot.active = true;
    slot.x = x;
    slot.y = y + 0.14;
    slot.z = z;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.size = size;
    slot.phase = Math.random() * Math.PI * 2;
    slot.tone = tone;
  }

  public clear(): void {
    for (const m of this.motes) {
      m.active = false;
    }
    this.instanced.visible = false;
  }

  public update(dt: number, scentIntensity: number, elapsed: number): void {
    const visible = scentIntensity > 0.015;
    this.instanced.visible = visible;
    this.material.opacity = Math.min(0.62, scentIntensity * 0.58);

    let anyActive = false;
    for (let i = 0; i < MAX_SCENT_MOTES; i++) {
      const m = this.motes[i];
      if (!m.active) {
        if (visible) {
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          this.instanced.setMatrixAt(i, _dummy.matrix);
        }
        continue;
      }

      m.age += dt;
      if (m.age >= m.maxAge) {
        m.active = false;
        if (visible) {
          _dummy.scale.set(0, 0, 0);
          _dummy.updateMatrix();
          this.instanced.setMatrixAt(i, _dummy.matrix);
        }
        continue;
      }

      anyActive = true;
      if (!visible) continue;

      const lifeT = m.age / m.maxAge;
      const fade = Math.sin(Math.min(1, lifeT * 5) * (Math.PI / 2)) * (1 - lifeT);
      const lift = lifeT * (m.tone === 'sanctuary' || m.tone === 'boss' ? 2.1 : 1.05);
      const swayX = Math.sin(elapsed * 2.2 + m.phase) * 0.12;
      const swayZ = Math.cos(elapsed * 1.9 + m.phase) * 0.12;

      const scaleXZ = m.size * (0.45 + fade * 0.65) * scentIntensity;
      const scaleY = scaleXZ * (m.tone === 'sanctuary' ? 3.2 : m.tone === 'boss' ? 2.4 : 1.85);

      _dummy.position.set(m.x + swayX, m.y + lift, m.z + swayZ);
      _dummy.rotation.set(0, elapsed * 1.4 + m.phase, 0);
      _dummy.scale.set(scaleXZ, scaleY, scaleXZ);
      _dummy.updateMatrix();
      this.instanced.setMatrixAt(i, _dummy.matrix);

      _col.copy(TONE_COLORS[m.tone]).multiplyScalar(0.5 + fade * 0.65);
      this.instanced.setColorAt(i, _col);
    }

    if (visible && anyActive) {
      this.instanced.instanceMatrix.needsUpdate = true;
      if (this.instanced.instanceColor) this.instanced.instanceColor.needsUpdate = true;
    } else if (!anyActive) {
      this.instanced.visible = false;
    }
  }

  public dispose(): void {
    this.instanced.geometry.dispose();
    this.material.dispose();
  }
}
