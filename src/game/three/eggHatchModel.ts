import * as THREE from 'three';
import type { SiblingEggState } from '../storyEvents';

interface ShellShard {
  mesh: THREE.Mesh;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  peakY: number;
  endRot: THREE.Euler;
}

interface SiblingEggRig {
  root: THREE.Group;
  baseRot: THREE.Euler;
  intactMesh: THREE.Mesh;
  crackLines: THREE.Group;
  hatchedGroup: THREE.Group;
}

function createEggShellTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Warm leathery parchment reptile-egg base
    const grad = ctx.createLinearGradient(0, 0, 0, size);
    grad.addColorStop(0, '#f5eed8');
    grad.addColorStop(0.55, '#e8dcc0');
    grad.addColorStop(1, '#d2c09a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Organic pores & warm speckles
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * 4.2;
      const dark = rand() > 0.35;
      ctx.fillStyle = dark
        ? `rgba(128, 108, 76, ${0.06 + rand() * 0.13})`
        : `rgba(255, 252, 240, ${0.08 + rand() * 0.13})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft mossy earth smudge near base
    const dirt = ctx.createLinearGradient(0, size * 0.74, 0, size);
    dirt.addColorStop(0, 'rgba(92, 82, 54, 0)');
    dirt.addColorStop(1, 'rgba(78, 72, 46, 0.30)');
    ctx.fillStyle = dirt;
    ctx.fillRect(0, size * 0.74, size, size * 0.26);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * 3D Mossy Serpent Clutch Nest & Cracking Hero + Sibling Eggs.
 * Renders seamless whole eggs before hatching, hairline fissures during tremor,
 * then splits cleanly into hollow shadowed lower shell cups, open tumbled caps
 * (never mistakable for intact eggs), and scattered shell shards.
 */
export class EggHatchNest {
  public readonly group: THREE.Group;

  private readonly heroPivot: THREE.Group;
  private readonly intactShell: THREE.Mesh;
  private readonly lowerShell: THREE.Mesh;
  private readonly upperCapPivot: THREE.Group;
  private readonly crackLines: THREE.Group;
  private readonly shards: ShellShard[] = [];
  private readonly leftSibling: SiblingEggRig;
  private readonly rightSibling: SiblingEggRig;
  private readonly shellTex: THREE.CanvasTexture;
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];

  constructor(isSoftwareGl: boolean) {
    this.group = new THREE.Group();
    this.shellTex = createEggShellTexture();

    const cast = !isSoftwareGl;

    const shellMat = new THREE.MeshStandardMaterial({
      map: this.shellTex,
      color: 0xf7f1e1,
      roughness: 0.76,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    // Deeper warm shadowed interior so cracked hollow shells read unmistakably empty from every angle
    const innerShellMat = new THREE.MeshStandardMaterial({
      color: 0x6b5a42,
      roughness: 0.92,
      metalness: 0.01,
      side: THREE.BackSide,
    });
    const siblingShellMat = new THREE.MeshStandardMaterial({
      map: this.shellTex,
      color: 0xe8ddc4,
      roughness: 0.80,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const mossMat = new THREE.MeshStandardMaterial({
      color: 0x385729,
      roughness: 0.94,
    });
    const loamMat = new THREE.MeshStandardMaterial({
      color: 0x3b2f21,
      roughness: 0.96,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x4c6e30,
      roughness: 0.84,
      side: THREE.DoubleSide,
    });
    const twigMat = new THREE.MeshStandardMaterial({
      color: 0x5c442d,
      roughness: 0.92,
    });
    const crackMat = new THREE.MeshBasicMaterial({
      color: 0x2a1f16,
    });

    this.materials.push(
      shellMat,
      innerShellMat,
      siblingShellMat,
      mossMat,
      loamMat,
      leafMat,
      twigMat,
      crackMat,
    );

    // 1. Mossy clutch mound & earth hollow
    const moundGeo = new THREE.CylinderGeometry(0.86, 1.18, 0.16, 16);
    this.geometries.push(moundGeo);
    const mound = new THREE.Mesh(moundGeo, loamMat);
    mound.position.y = 0.05;
    mound.receiveShadow = cast;
    this.group.add(mound);

    const mossRingGeo = new THREE.TorusGeometry(0.76, 0.16, 7, 18);
    mossRingGeo.rotateX(Math.PI / 2);
    this.geometries.push(mossRingGeo);
    const mossRing = new THREE.Mesh(mossRingGeo, mossMat);
    mossRing.scale.set(1.08, 0.58, 1.0);
    mossRing.position.y = 0.11;
    mossRing.receiveShadow = cast;
    this.group.add(mossRing);

    const twigGeo = new THREE.CylinderGeometry(0.022, 0.032, 0.62, 5);
    this.geometries.push(twigGeo);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.22;
      const twig = new THREE.Mesh(twigGeo, twigMat);
      twig.position.set(Math.cos(a) * 0.78, 0.14, Math.sin(a) * 0.74);
      twig.rotation.z = Math.PI / 2 - 0.14;
      twig.rotation.y = a + Math.PI / 2 + (i % 2 === 0 ? 0.18 : -0.18);
      this.group.add(twig);
    }

    const leafGeo = new THREE.ConeGeometry(0.18, 0.58, 4);
    leafGeo.scale(1, 1, 0.18);
    this.geometries.push(leafGeo);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.5;
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(Math.cos(a) * 0.88, 0.16, Math.sin(a) * 0.86);
      leaf.rotation.x = Math.PI / 2 - 0.25;
      leaf.rotation.z = -a - Math.PI / 2;
      this.group.add(leaf);
    }

    // 2. Two hatchable sibling serpent eggs (intact -> cracking -> hollow hatched half-shells)
    const siblingIntactGeo = new THREE.SphereGeometry(0.24, 14, 12);
    siblingIntactGeo.scale(0.92, 1.32, 0.92);
    const siblingLowerGeo = new THREE.SphereGeometry(
      0.24,
      14,
      10,
      0,
      Math.PI * 2,
      Math.PI * 0.5,
      Math.PI * 0.5,
    );
    siblingLowerGeo.scale(0.92, 1.32, 0.92);
    const siblingUpperGeo = new THREE.SphereGeometry(
      0.24,
      14,
      9,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.44,
    );
    siblingUpperGeo.scale(0.92, 1.32, 0.92);
    const sibCrackSegGeo = new THREE.BoxGeometry(0.064, 0.008, 0.008);
    const sibShardGeo = new THREE.ConeGeometry(0.075, 0.12, 3);
    sibShardGeo.scale(1.0, 1.0, 0.22);
    this.geometries.push(
      siblingIntactGeo,
      siblingLowerGeo,
      siblingUpperGeo,
      sibCrackSegGeo,
      sibShardGeo,
    );

    const buildSiblingEgg = (
      x: number,
      y: number,
      z: number,
      rotX: number,
      rotY: number,
      rotZ: number,
      scale: number,
      capDir: number,
    ): SiblingEggRig => {
      const root = new THREE.Group();
      root.position.set(x, y, z);
      root.rotation.set(rotX, rotY, rotZ);
      root.scale.setScalar(scale);

      const intactMesh = new THREE.Mesh(siblingIntactGeo, siblingShellMat);
      intactMesh.castShadow = cast;
      intactMesh.receiveShadow = cast;
      root.add(intactMesh);

      // Flush zig-zag fissure ring shown when sibling is preparing to hatch
      const crackLines = new THREE.Group();
      crackLines.visible = false;
      const count = 16;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const r = 0.226;
        const seg = new THREE.Mesh(sibCrackSegGeo, crackMat);
        seg.position.set(Math.cos(a) * r, i % 2 === 0 ? 0.012 : -0.012, Math.sin(a) * r);
        seg.rotation.y = -a + Math.PI / 2;
        seg.rotation.z = i % 2 === 0 ? 0.36 : -0.36;
        crackLines.add(seg);
      }
      root.add(crackLines);

      // Hatched state: hollow dark-lined lower cup + overturned broken cap + 2 tiny shards
      const hatchedGroup = new THREE.Group();
      hatchedGroup.visible = false;

      const lowerCup = new THREE.Mesh(siblingLowerGeo, siblingShellMat);
      lowerCup.castShadow = cast;
      lowerCup.receiveShadow = cast;
      const lowerLiner = new THREE.Mesh(siblingLowerGeo, innerShellMat);
      lowerLiner.scale.setScalar(0.96);
      lowerCup.add(lowerLiner);
      hatchedGroup.add(lowerCup);

      const brokenCap = new THREE.Mesh(siblingUpperGeo, siblingShellMat);
      const capLiner = new THREE.Mesh(siblingUpperGeo, innerShellMat);
      capLiner.scale.setScalar(0.96);
      brokenCap.add(capLiner);
      brokenCap.position.set(capDir * 0.28, -0.1, -0.22);
      brokenCap.rotation.set(2.35, capDir * 0.5, capDir * 0.95);
      brokenCap.castShadow = cast;
      hatchedGroup.add(brokenCap);

      for (let i = 0; i < 2; i++) {
        const sh = new THREE.Mesh(sibShardGeo, siblingShellMat);
        sh.position.set(capDir * (0.24 + i * 0.12), -0.14, 0.14 - i * 0.24);
        sh.rotation.set(Math.PI * 0.48, i * 1.6 + capDir, 0.25);
        hatchedGroup.add(sh);
      }

      root.add(hatchedGroup);
      this.group.add(root);

      return {
        root,
        baseRot: new THREE.Euler(rotX, rotY, rotZ),
        intactMesh,
        crackLines,
        hatchedGroup,
      };
    };

    this.leftSibling = buildSiblingEgg(-0.5, 0.24, 0.22, 0.22, 0.4, 0.3, 1.0, -1);
    this.rightSibling = buildSiblingEgg(0.52, 0.22, 0.16, -0.2, -0.5, -0.38, 0.92, 1);

    // 3. Hero Snake Egg
    this.heroPivot = new THREE.Group();
    this.heroPivot.position.set(0, 0.1, 0);
    this.group.add(this.heroPivot);

    // 3a. Seamless single intact shell (visible while intact & wobbling before cracking open)
    const intactGeo = new THREE.SphereGeometry(0.34, 22, 18);
    intactGeo.scale(0.94, 1.38, 0.94);
    this.geometries.push(intactGeo);

    this.intactShell = new THREE.Mesh(intactGeo, shellMat);
    this.intactShell.position.y = 0.36;
    this.intactShell.castShadow = cast;
    this.intactShell.receiveShadow = cast;
    this.heroPivot.add(this.intactShell);

    // 3b. Lower hollow cup (shown once cracked open)
    const lowerGeo = new THREE.SphereGeometry(
      0.34,
      20,
      14,
      0,
      Math.PI * 2,
      Math.PI * 0.48,
      Math.PI * 0.52,
    );
    lowerGeo.scale(0.94, 1.38, 0.94);
    this.geometries.push(lowerGeo);

    this.lowerShell = new THREE.Mesh(lowerGeo, shellMat);
    this.lowerShell.position.y = 0.36;
    this.lowerShell.castShadow = cast;
    this.lowerShell.receiveShadow = cast;
    this.lowerShell.visible = false;
    this.heroPivot.add(this.lowerShell);

    // Shadowed inner cavity liner for crisp hollow-shell depth
    const innerLiner = new THREE.Mesh(lowerGeo, innerShellMat);
    innerLiner.scale.setScalar(0.96);
    this.lowerShell.add(innerLiner);

    // 3c. Upper dome cap hinged to the LEFT-SIDE (-X) so when it opens it flips hollow-up onto the moss
    this.upperCapPivot = new THREE.Group();
    this.upperCapPivot.position.set(-0.31, 0.39, 0.04);
    this.upperCapPivot.visible = false;
    this.heroPivot.add(this.upperCapPivot);

    const upperGeo = new THREE.SphereGeometry(
      0.342,
      20,
      12,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.49,
    );
    upperGeo.scale(0.94, 1.38, 0.94);
    this.geometries.push(upperGeo);

    const upperMesh = new THREE.Mesh(upperGeo, shellMat);
    upperMesh.position.set(0.31, -0.03, -0.04);
    upperMesh.castShadow = cast;
    upperMesh.receiveShadow = cast;
    const upperInnerLiner = new THREE.Mesh(upperGeo, innerShellMat);
    upperInnerLiner.scale.setScalar(0.96);
    upperMesh.add(upperInnerLiner);
    this.upperCapPivot.add(upperMesh);

    // 4. Flush hairline zig-zag fracture band that wraps snugly around the intact egg during tremor
    this.crackLines = new THREE.Group();
    this.crackLines.position.set(0, 0.38, 0);
    this.crackLines.visible = false;
    this.heroPivot.add(this.crackLines);

    const segGeo = new THREE.BoxGeometry(0.088, 0.0085, 0.0085);
    this.geometries.push(segGeo);
    const crackCount = 24;
    for (let i = 0; i < crackCount; i++) {
      const a = (i / crackCount) * Math.PI * 2;
      const r = 0.320;
      const seg = new THREE.Mesh(segGeo, crackMat);
      seg.position.set(
        Math.cos(a) * r,
        i % 2 === 0 ? 0.016 : -0.016,
        Math.sin(a) * r,
      );
      seg.rotation.y = -a + Math.PI / 2;
      seg.rotation.z = i % 2 === 0 ? 0.36 : -0.36;
      this.crackLines.add(seg);
    }

    // 5. Four sculpted jagged shell shards that burst outward & settle naturally on the moss
    const shardGeo = new THREE.ConeGeometry(0.11, 0.17, 3);
    shardGeo.scale(1.0, 1.0, 0.22);
    this.geometries.push(shardGeo);

    const shardConfigs = [
      { angle: -Math.PI * 0.72, dist: 0.82, peak: 0.78 },
      { angle: -Math.PI * 0.24, dist: 0.88, peak: 0.86 },
      { angle: Math.PI * 0.22, dist: 0.76, peak: 0.72 },
      { angle: -Math.PI * 0.48, dist: 0.96, peak: 0.74 },
    ];

    for (const cfg of shardConfigs) {
      const mesh = new THREE.Mesh(shardGeo, shellMat);
      mesh.castShadow = cast;
      mesh.visible = false;
      this.group.add(mesh);

      const startPos = new THREE.Vector3(
        Math.cos(cfg.angle) * 0.24,
        0.48,
        Math.sin(cfg.angle) * 0.24,
      );
      const endPos = new THREE.Vector3(
        Math.cos(cfg.angle) * cfg.dist,
        0.14,
        Math.sin(cfg.angle) * cfg.dist,
      );
      const endRot = new THREE.Euler(
        Math.PI * 0.46 + Math.cos(cfg.angle) * 0.25,
        cfg.angle + 0.6,
        Math.sin(cfg.angle) * 0.4,
      );
      this.shards.push({
        mesh,
        startPos,
        endPos,
        peakY: cfg.peak,
        endRot,
      });
    }
  }

  /**
   * Updates both sibling eggs in the clutch (intact -> cracking/quivering -> hatched hollow shells).
   */
  public setSiblingStates(
    leftState: SiblingEggState,
    rightState: SiblingEggState,
    timeSec: number,
  ): void {
    this.applySiblingRigState(this.leftSibling, leftState, timeSec, 0);
    this.applySiblingRigState(this.rightSibling, rightState, timeSec, 1.9);
  }

  private applySiblingRigState(
    rig: SiblingEggRig,
    state: SiblingEggState,
    timeSec: number,
    phaseOffset: number,
  ): void {
    if (state === 'hatched') {
      rig.intactMesh.visible = false;
      rig.crackLines.visible = false;
      rig.hatchedGroup.visible = true;
      rig.root.rotation.copy(rig.baseRot);
      return;
    }

    rig.intactMesh.visible = true;
    rig.hatchedGroup.visible = false;
    rig.crackLines.visible = state === 'cracking';

    if (state === 'cracking') {
      const pulse = Math.max(0, Math.sin(timeSec * 2.4 + phaseOffset));
      const tremor = Math.sin(timeSec * 26 + phaseOffset) * 0.045 * pulse;
      rig.root.rotation.set(
        rig.baseRot.x + tremor * 0.6,
        rig.baseRot.y,
        rig.baseRot.z + tremor,
      );
    } else {
      rig.root.rotation.copy(rig.baseRot);
    }
  }

  /**
   * Drives the hero egg state from seamless intact (`0`) through wobbling & hairline cracks (`0..0.34`)
   * to cracked wide open with overturned hollow cap and settled shards (`0.34..1.0`).
   */
  public setProgress(progress: number, timeSec: number): void {
    const p = Math.max(0, Math.min(1, progress));

    if (p <= 0.001) {
      // Seamless intact sunlit egg on Title screen — gentle alive micro-sway
      const idleRock = Math.sin(timeSec * 2.1) * 0.022;
      this.heroPivot.rotation.set(0.03, 0, idleRock);
      this.heroPivot.position.set(0, 0.1, 0);
      this.intactShell.visible = true;
      this.lowerShell.visible = false;
      this.upperCapPivot.visible = false;
      this.crackLines.visible = false;
      for (const s of this.shards) {
        s.mesh.visible = false;
      }
      return;
    }

    if (p < 0.34) {
      // Phase 1: Egg shudders & flush hairline fracture spreads across the shell
      const t = p / 0.34;
      const tremor = Math.sin(timeSec * 36) * (0.04 + t * 0.13);
      const rock = Math.sin(timeSec * 16) * (0.055 + t * 0.15);
      this.heroPivot.rotation.set(tremor * 0.5, 0, rock);
      this.heroPivot.position.set(0, 0.1 + Math.abs(Math.sin(timeSec * 18)) * 0.03 * t, 0);

      this.intactShell.visible = true;
      this.lowerShell.visible = false;
      this.upperCapPivot.visible = false;
      this.crackLines.visible = t > 0.24;
      this.crackLines.scale.setScalar(1.0 + t * 0.008);

      for (const s of this.shards) {
        s.mesh.visible = false;
      }
      return;
    }

    // Phase 2 & 3: Shell splits open cleanly! Upper cap flips hollow-up onto the moss to the front-left
    const openT = Math.min(1, (p - 0.34) / 0.26);
    const eased = 1 - Math.pow(1 - openT, 3);

    this.intactShell.visible = false;
    this.lowerShell.visible = true;
    this.upperCapPivot.visible = true;
    this.crackLines.visible = false;

    const settleDamp = Math.max(0, 1 - openT * 1.5);
    this.heroPivot.rotation.set(
      0.04 * settleDamp,
      0,
      Math.sin(timeSec * 22) * 0.07 * settleDamp,
    );
    this.heroPivot.position.set(0, 0.1, 0);

    // Roll upper cap cleanly left-and-forward, tilted open and resting flush on the mossy grass
    this.upperCapPivot.rotation.set(eased * 0.52, -eased * 0.42, eased * 2.68);
    this.upperCapPivot.position.set(
      -0.31 - eased * 0.48,
      0.39 - eased * 0.31 + Math.sin(eased * Math.PI) * 0.18,
      0.04 - eased * 0.34,
    );

    // Pop and settle the 4 shell shards on the mossy ground
    const shardT = Math.min(1, (p - 0.34) / 0.34);
    for (let i = 0; i < this.shards.length; i++) {
      const s = this.shards[i];
      s.mesh.visible = true;
      s.mesh.position.lerpVectors(s.startPos, s.endPos, shardT);
      s.mesh.position.y += Math.sin(shardT * Math.PI) * (s.peakY - 0.32);
      s.mesh.rotation.set(
        s.endRot.x * shardT + (1 - shardT) * i,
        s.endRot.y * shardT + shardT * 1.1,
        s.endRot.z * shardT,
      );
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    this.shellTex.dispose();
  }
}
