import * as THREE from 'three';
import { WATER_LEVEL, groundHeightAt } from '../terrain';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
}

interface RippleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  life: number;
  maxLife: number;
  maxRadius: number;
}

const MAX_PARTICLES = 240;
const MAX_RIPPLES = 56;
const RAIN_COUNT = 240;

/**
 * Zero-GC pooled InstancedMesh particle ring buffer, expanding water/puddle
 * ripple rings, and wind-slanted rain streaks.
 */
export class ParticleSystem {
  public readonly group = new THREE.Group();
  private readonly inst: THREE.InstancedMesh;
  private readonly rippleInst: THREE.InstancedMesh;
  private readonly rainInst: THREE.InstancedMesh;

  private readonly slots: ParticleSlot[] = [];
  private cursor = 0;

  private readonly ripples: RippleSlot[] = [];
  private rippleCursor = 0;
  private rainRippleTimer = 0;

  private readonly rainPositions: Float32Array;
  private readonly rainLengths: Float32Array;
  private readonly dummy = new THREE.Object3D();
  private readonly colorTmp = new THREE.Color();

  constructor() {
    // 1. General impact / splash / leaf / bark particle burst pool
    const geo = new THREE.DodecahedronGeometry(0.18, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.65,
      metalness: 0.05,
    });
    this.inst = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.inst.frustumCulled = false;

    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.slots.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        size: 0,
        gravity: 9.8,
      });
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.inst.setMatrixAt(i, this.dummy.matrix);
      this.inst.setColorAt(i, this.colorTmp.setHex(0xffffff));
    }
    this.inst.instanceMatrix.needsUpdate = true;
    if (this.inst.instanceColor) this.inst.instanceColor.needsUpdate = true;
    this.group.add(this.inst);

    // 2. Expanding Water & Rain-Puddle Ripple Ring Pool
    const rippleGeo = new THREE.RingGeometry(0.76, 1.0, 22);
    rippleGeo.rotateX(-Math.PI / 2);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.rippleInst = new THREE.InstancedMesh(rippleGeo, rippleMat, MAX_RIPPLES);
    this.rippleInst.frustumCulled = false;

    for (let i = 0; i < MAX_RIPPLES; i++) {
      this.ripples.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        life: 0,
        maxLife: 1,
        maxRadius: 1,
      });
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.rippleInst.setMatrixAt(i, this.dummy.matrix);
      this.rippleInst.setColorAt(i, this.colorTmp.setHex(0xd8f3f4));
    }
    this.rippleInst.instanceMatrix.needsUpdate = true;
    if (this.rippleInst.instanceColor) this.rippleInst.instanceColor.needsUpdate = true;
    this.group.add(this.rippleInst);

    // 3. Varied Wind-Slanted Tropical Rain Streaks
    const rainGeo = new THREE.CylinderGeometry(0.014, 0.019, 1.85, 3);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xd8eef4,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    this.rainInst = new THREE.InstancedMesh(rainGeo, rainMat, RAIN_COUNT);
    this.rainInst.frustumCulled = false;
    this.rainInst.visible = false;
    this.rainPositions = new Float32Array(RAIN_COUNT * 3);
    this.rainLengths = new Float32Array(RAIN_COUNT);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 34;
      this.rainPositions[i * 3 + 1] = Math.random() * 17;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 34;
      this.rainLengths[i] = 0.72 + Math.random() * 0.75;
    }
    this.group.add(this.rainInst);
  }

  public emitBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 4.2,
    size = 0.85,
    gravity = 9.5,
  ): void {
    this.colorTmp.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % MAX_PARTICLES;
      const slot = this.slots[idx];
      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      slot.active = true;
      slot.x = x + (Math.random() - 0.5) * 0.4;
      slot.y = y + Math.random() * 0.35;
      slot.z = z + (Math.random() - 0.5) * 0.4;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = speed * (0.45 + Math.random() * 0.75);
      slot.vz = Math.sin(angle) * spd;
      slot.maxLife = 0.35 + Math.random() * 0.42;
      slot.life = slot.maxLife;
      slot.size = size * (0.6 + Math.random() * 0.75);
      slot.gravity = gravity;
      this.inst.setColorAt(idx, this.colorTmp);
    }
    if (this.inst.instanceColor) this.inst.instanceColor.needsUpdate = true;
  }

  /** Emit an expanding concentric water / puddle ripple ring. */
  public emitRipple(
    x: number,
    y: number,
    z: number,
    maxRadius = 1.65,
    colorHex = 0xd6f1f2,
    duration = 0.92,
  ): void {
    const idx = this.rippleCursor;
    this.rippleCursor = (this.rippleCursor + 1) % MAX_RIPPLES;
    const r = this.ripples[idx];
    r.active = true;
    r.x = x;
    r.y = y;
    r.z = z;
    r.maxLife = duration;
    r.life = duration;
    r.maxRadius = maxRadius;
    this.colorTmp.setHex(colorHex);
    this.rippleInst.setColorAt(idx, this.colorTmp);
    if (this.rippleInst.instanceColor) this.rippleInst.instanceColor.needsUpdate = true;
  }

  public update(
    dt: number,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    rainIntensity: number,
    windStrength = 0.2,
    weatherEffectsEnabled = true,
    waterLevel = WATER_LEVEL,
  ): void {
    // 1. Update burst particles
    let anyChanged = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      anyChanged = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.inst.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      s.vy -= s.gravity * dt;
      s.x += (s.vx + windStrength * 2.2) * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const scale = s.size * (s.life / s.maxLife);
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.life * 6, s.life * 4, 0);
      this.dummy.scale.setScalar(Math.max(0.001, scale));
      this.dummy.updateMatrix();
      this.inst.setMatrixAt(i, this.dummy.matrix);
    }
    if (anyChanged) {
      this.inst.instanceMatrix.needsUpdate = true;
    }

    // 2. Spawn subtle raindrop ripples on nearby river water & wet lowland surfaces during rainfall
    const activeRain = weatherEffectsEnabled && rainIntensity > 0.05;
    if (activeRain) {
      this.rainRippleTimer -= dt * (0.5 + rainIntensity * 1.4);
      if (this.rainRippleTimer <= 0) {
        this.rainRippleTimer = 0.085;
        const rx = anchorX + (Math.random() - 0.5) * 26;
        const rz = anchorZ + (Math.random() - 0.5) * 26;
        const gY = groundHeightAt(rx, rz);
        if (gY < waterLevel - 0.04) {
          this.emitRipple(rx, waterLevel + 0.045, rz, 0.55 + Math.random() * 0.55, 0xd8f1f4, 0.58);
        } else if (gY < 2.2 && rainIntensity > 0.25) {
          this.emitRipple(rx, gY + 0.055, rz, 0.35 + Math.random() * 0.3, 0xbcd8de, 0.44);
        }
      }
    }

    // 3. Update expanding ripple rings
    let ripplesChanged = false;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      ripplesChanged = true;
      r.life -= dt;
      if (r.life <= 0) {
        r.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.rippleInst.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      const progress = 1 - r.life / r.maxLife; // 0 -> 1
      const easeOut = 1 - (1 - progress) * (1 - progress);
      const radius = 0.14 + easeOut * r.maxRadius;
      // Thin out ring smoothly as it expands so it visually dissolves cleanly
      const fadeThick = Math.max(0.08, 1 - progress);
      this.dummy.position.set(r.x, r.y, r.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(radius, 1, radius);
      this.dummy.updateMatrix();
      this.rippleInst.setMatrixAt(i, this.dummy.matrix);
      this.colorTmp.setRGB(0.68 * fadeThick + 0.2, 0.85 * fadeThick + 0.1, 0.88 * fadeThick + 0.1);
      this.rippleInst.setColorAt(i, this.colorTmp);
    }
    if (ripplesChanged) {
      this.rippleInst.instanceMatrix.needsUpdate = true;
      if (this.rippleInst.instanceColor) this.rippleInst.instanceColor.needsUpdate = true;
    }

    // 4. Windstorm drifting leaves / mist debris
    if (weatherEffectsEnabled && windStrength > 0.62 && Math.random() < windStrength * 0.45) {
      this.emitBurst(
        anchorX - 10 + (Math.random() - 0.5) * 24,
        anchorY + 2 + Math.random() * 5,
        anchorZ + (Math.random() - 0.5) * 24,
        0x527a3c,
        1,
        3.2,
        0.55,
        1.8,
      );
    }

    // 5. Wind-slanted rain streaks
    this.rainInst.visible = activeRain;
    if (activeRain) {
      const visibleStreaks = Math.max(24, Math.floor(RAIN_COUNT * Math.min(1, rainIntensity)));
      const fallSpeed = 21 + rainIntensity * 13;
      const windX = windStrength * 8.2;
      const slant = 0.06 + windStrength * 0.26;
      const rainMat = this.rainInst.material as THREE.MeshBasicMaterial;
      rainMat.opacity = 0.34 + rainIntensity * 0.40;

      for (let i = 0; i < RAIN_COUNT; i++) {
        if (i >= visibleStreaks) {
          this.dummy.position.set(0, -100, 0);
          this.dummy.scale.setScalar(0.0001);
          this.dummy.updateMatrix();
          this.rainInst.setMatrixAt(i, this.dummy.matrix);
          continue;
        }
        let rx = this.rainPositions[i * 3] + windX * dt;
        let ry = this.rainPositions[i * 3 + 1] - fallSpeed * dt;
        let rz = this.rainPositions[i * 3 + 2];
        if (ry < -1 || Math.abs(rx) > 19) {
          rx = (Math.random() - 0.5) * 34;
          ry = 13 + Math.random() * 6;
          rz = (Math.random() - 0.5) * 34;
        }
        this.rainPositions[i * 3] = rx;
        this.rainPositions[i * 3 + 1] = ry;
        this.rainPositions[i * 3 + 2] = rz;
        this.dummy.position.set(anchorX + rx, anchorY + ry, anchorZ + rz);
        this.dummy.rotation.set(0.06, 0, slant);
        this.dummy.scale.set(1, this.rainLengths[i] * (0.78 + rainIntensity * 0.55), 1);
        this.dummy.updateMatrix();
        this.rainInst.setMatrixAt(i, this.dummy.matrix);
      }
      this.rainInst.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.inst.geometry.dispose();
    (this.inst.material as THREE.Material).dispose();
    this.rippleInst.geometry.dispose();
    (this.rippleInst.material as THREE.Material).dispose();
    this.rainInst.geometry.dispose();
    (this.rainInst.material as THREE.Material).dispose();
  }
}
