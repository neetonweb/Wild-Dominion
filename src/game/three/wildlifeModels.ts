import * as THREE from 'three';
import { CREATURE_SPECS } from '../rules';
import type { CreatureKind } from '../types';
import { createContactShadowTexture } from './textures';

export interface CreatureVisual {
  group: THREE.Group;
  bodyMesh: THREE.Group;
  shadowMesh: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  bossAuraRing: THREE.Mesh | null;
  limbs: THREE.Object3D[];
  wings: THREE.Object3D[];
  tail: THREE.Object3D | null;
  jaw: THREE.Object3D | null;
  flashMaterials: THREE.MeshStandardMaterial[];
  baseEmissives: THREE.Color[];
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
let sharedShadowGeo: THREE.CircleGeometry | null = null;
let sharedRingGeo: THREE.RingGeometry | null = null;

function getSharedAssets() {
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
  if (!sharedShadowGeo) {
    sharedShadowGeo = new THREE.CircleGeometry(1, 14);
    sharedShadowGeo.rotateX(-Math.PI / 2);
  }
  if (!sharedRingGeo) {
    sharedRingGeo = new THREE.RingGeometry(0.82, 1.0, 24);
    sharedRingGeo.rotateX(-Math.PI / 2);
  }
  return { sharedShadowTex, sharedShadowGeo, sharedRingGeo };
}

export function createCreatureVisual(
  kind: CreatureKind,
  isSoftwareGl: boolean,
): CreatureVisual {
  const spec = CREATURE_SPECS[kind];
  const { sharedShadowTex: sTex, sharedShadowGeo: sGeo, sharedRingGeo: rGeo } = getSharedAssets();

  const group = new THREE.Group();
  const bodyMesh = new THREE.Group();
  group.add(bodyMesh);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.bodyColor),
    roughness: kind === 'beetle' ? 0.22 : kind === 'frog' || kind === 'fish' ? 0.34 : 0.78,
    metalness: kind === 'beetle' ? 0.34 : 0.04,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.accentColor),
    roughness: kind === 'beetle' ? 0.3 : 0.62,
    metalness: kind === 'beetle' ? 0.22 : 0.05,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: spec.isPredator ? 0xe69f28 : 0x151515,
    emissive: spec.isPredator ? 0x5c3408 : 0x000000,
    roughness: 0.12,
    metalness: 0.08,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x26211c,
    roughness: 0.85,
  });

  const limbs: THREE.Object3D[] = [];
  const wings: THREE.Object3D[] = [];
  let tail: THREE.Object3D | null = null;
  let jaw: THREE.Object3D | null = null;

  if (kind === 'beetle') {
    // Iridescent rainforest scarab beetle with domed elytra, thorax, mandibles & 6 scurrying legs
    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), primaryMat);
    carapace.scale.set(1.02, 0.68, 1.38);
    carapace.position.set(0, 0.22, -0.06);
    const pronotum = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), accentMat);
    pronotum.scale.set(1.0, 0.64, 0.85);
    pronotum.position.set(0, 0.21, 0.32);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), darkMat);
    head.scale.set(1.0, 0.72, 0.95);
    head.position.set(0, 0.19, 0.50);
    bodyMesh.add(carapace, pronotum, head);

    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 5), accentMat);
      horn.position.set(s * 0.06, 0.20, 0.61);
      horn.rotation.x = Math.PI / 2 - 0.2;
      horn.rotation.z = s * -0.25;
      bodyMesh.add(horn);

      for (const zOff of [0.22, 0.0, -0.22]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.016, 0.24, 5), darkMat);
        leg.position.set(s * 0.30, 0.11, zOff);
        leg.rotation.z = s * 0.95;
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  } else if (kind === 'cricket') {
    // Slender olive-leaf jungle cricket with long antennae and bent hopping hind legs
    const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.42, 5, 8), primaryMat);
    abdomen.rotation.x = Math.PI / 2;
    abdomen.position.set(0, 0.24, -0.10);
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), accentMat);
    thorax.scale.set(0.95, 0.88, 1.12);
    thorax.position.set(0, 0.26, 0.22);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), primaryMat);
    head.position.set(0, 0.28, 0.39);
    const wingCover = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.44), accentMat);
    wingCover.position.set(0, 0.35, -0.06);
    bodyMesh.add(abdomen, thorax, head, wingCover);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), eyeMat);
      eye.position.set(s * 0.09, 0.31, 0.44);
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.42, 4), darkMat);
      antenna.position.set(s * 0.09, 0.38, 0.58);
      antenna.rotation.x = 0.85;
      antenna.rotation.z = s * -0.35;

      // Prominent bent jumping hind leg
      const femur = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.30, 4, 6), primaryMat);
      femur.position.set(s * 0.18, 0.28, -0.16);
      femur.rotation.x = -0.75;
      femur.rotation.z = s * -0.18;
      limbs.push(femur);

      const frontLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.22, 4), darkMat);
      frontLeg.position.set(s * 0.15, 0.12, 0.24);
      frontLeg.rotation.z = s * 0.45;
      limbs.push(frontLeg);

      bodyMesh.add(eye, antenna, femur, frontLeg);
    }
  } else if (kind === 'frog') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), primaryMat);
    torso.scale.set(1.05, 0.72, 1.25);
    torso.position.y = 0.24;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), primaryMat);
    head.scale.set(1.1, 0.75, 1.0);
    head.position.set(0, 0.32, 0.28);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), accentMat);
    belly.scale.set(0.95, 0.5, 1.1);
    belly.position.set(0, 0.16, 0.04);
    bodyMesh.add(torso, head, belly);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), accentMat);
      eye.position.set(s * 0.14, 0.44, 0.34);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
      pupil.position.set(s * 0.15, 0.46, 0.39);
      const hindLeg = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.24, 4, 6), primaryMat);
      hindLeg.position.set(s * 0.26, 0.16, -0.18);
      hindLeg.rotation.x = 0.6;
      limbs.push(hindLeg);
      bodyMesh.add(eye, pupil, hindLeg);
    }
  } else if (kind === 'rabbit') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), primaryMat);
    torso.scale.set(0.9, 0.88, 1.32);
    torso.position.y = 0.38;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), primaryMat);
    head.position.set(0, 0.56, 0.38);
    const cottontail = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), accentMat);
    cottontail.position.set(0, 0.38, -0.45);
    tail = cottontail;
    bodyMesh.add(torso, head, cottontail);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.32, 4, 6), primaryMat);
      ear.position.set(s * 0.09, 0.85, 0.32);
      ear.rotation.z = s * -0.16;
      ear.rotation.x = -0.18;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
      eye.position.set(s * 0.14, 0.6, 0.52);
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.24, 4, 6), accentMat);
      leg.position.set(s * 0.19, 0.16, -0.18);
      limbs.push(leg);
      bodyMesh.add(ear, eye, leg);
    }
  } else if (kind === 'lizard') {
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.62, 5, 8), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.y = 0.18;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.36, 8), accentMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1, 0.65, 1);
    head.position.set(0, 0.2, 0.52);
    const tMesh = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.85, 7), accentMat);
    tMesh.rotation.x = -Math.PI / 2;
    tMesh.position.set(0, 0.15, -0.72);
    tail = tMesh;
    bodyMesh.add(torso, head, tMesh);
    for (const s of [-1, 1]) {
      for (const zOff of [0.22, -0.22]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.04, 0.18, 4, 5), primaryMat);
        leg.position.set(s * 0.22, 0.12, zOff);
        leg.rotation.z = s * 0.7;
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  } else if (kind === 'fish') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), primaryMat);
    body.scale.set(0.42, 0.75, 1.55);
    body.position.y = 0.22;
    const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 4), accentMat);
    dorsal.position.set(0, 0.42, -0.04);
    dorsal.rotation.x = -0.35;
    const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 4), accentMat);
    tailFin.scale.set(0.25, 1, 1);
    tailFin.rotation.x = Math.PI / 2;
    tailFin.position.set(0, 0.22, -0.48);
    tail = tailFin;
    bodyMesh.add(body, dorsal, tailFin);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
      eye.position.set(s * 0.1, 0.26, 0.32);
      bodyMesh.add(eye);
    }
  } else if (kind === 'bird') {
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), primaryMat);
    torso.scale.set(0.85, 0.9, 1.35);
    torso.position.y = 0.42;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), primaryMat);
    head.position.set(0, 0.64, 0.26);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.42, 7), accentMat);
    beak.rotation.x = Math.PI / 2 + 0.12;
    beak.position.set(0, 0.62, 0.56);
    const tailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.38), primaryMat);
    tailMesh.position.set(0, 0.38, -0.45);
    tail = tailMesh;
    bodyMesh.add(torso, head, beak, tailMesh);
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.28), primaryMat);
      wing.position.set(s * 0.32, 0.46, 0);
      wings.push(wing);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 5), accentMat);
      leg.position.set(s * 0.09, 0.14, 0.02);
      limbs.push(leg);
      bodyMesh.add(wing, leg);
    }
  } else if (kind === 'turtle') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), primaryMat);
    shell.scale.set(1.0, 0.78, 1.25);
    shell.position.y = 0.14;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.12, 12), accentMat);
    rim.scale.set(1, 1, 1.24);
    rim.position.y = 0.16;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), accentMat);
    head.position.set(0, 0.24, 0.72);
    bodyMesh.add(shell, rim, head);
    for (const s of [-1, 1]) {
      for (const zOff of [0.36, -0.36]) {
        const flipper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.18), accentMat);
        flipper.position.set(s * 0.52, 0.11, zOff);
        limbs.push(flipper);
        bodyMesh.add(flipper);
      }
    }
  } else if (kind === 'deer' || kind === 'goat') {
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.36, 0.9, 6, 10), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.y = 0.96;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.65, 8), primaryMat);
    neck.position.set(0, 1.32, 0.52);
    neck.rotation.x = 0.32;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.48), primaryMat);
    head.position.set(0, 1.62, 0.74);
    const rump = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), accentMat);
    rump.position.set(0, 0.98, -0.58);
    tail = rump;
    bodyMesh.add(torso, neck, head, rump);

    // Antlers for deer, curved horns for mountain goat
    const hornGeo = new THREE.CylinderGeometry(0.025, 0.055, kind === 'deer' ? 0.58 : 0.48, 6);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(hornGeo, darkMat);
      horn.position.set(s * 0.14, 1.94, 0.64);
      horn.rotation.z = s * -0.38;
      horn.rotation.x = kind === 'deer' ? -0.25 : -0.7;
      bodyMesh.add(horn);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), eyeMat);
      eye.position.set(s * 0.13, 1.66, 0.84);
      bodyMesh.add(eye);

      for (const zOff of [0.38, -0.42]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.88, 6), darkMat);
        leg.position.set(s * 0.22, 0.44, zOff);
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  } else if (kind === 'crocodile') {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.36, 1.65), primaryMat);
    torso.position.y = 0.28;
    const scutes = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 1.45), accentMat);
    scutes.position.set(0, 0.49, 0);
    const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.2, 0.95), primaryMat);
    upperSnout.position.set(0, 0.34, 1.18);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.9), accentMat);
    lowerJaw.position.set(0, 0.18, 1.15);
    jaw = lowerJaw;
    const tMesh = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.75, 6), primaryMat);
    tMesh.rotation.x = -Math.PI / 2;
    tMesh.scale.set(1, 0.55, 1);
    tMesh.position.set(0, 0.24, -1.62);
    tail = tMesh;
    bodyMesh.add(torso, scutes, upperSnout, lowerJaw, tMesh);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
      eye.position.set(s * 0.18, 0.48, 0.82);
      bodyMesh.add(eye);
      for (const zOff of [0.55, -0.52]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.24), accentMat);
        leg.position.set(s * 0.46, 0.14, zOff);
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  } else if (kind === 'eagle') {
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.62, 6, 8), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.y = 0.35;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), accentMat);
    head.position.set(0, 0.44, 0.48);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.28, 6), eyeMat);
    beak.rotation.x = Math.PI / 2 + 0.25;
    beak.position.set(0, 0.4, 0.72);
    const tailFan = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.45), accentMat);
    tailFan.position.set(0, 0.34, -0.58);
    tail = tailFan;
    bodyMesh.add(torso, head, beak, tailFan);

    for (const s of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.22, 0.4, 0.05);
      const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.46), primaryMat);
      wingBlade.position.x = s * 0.58;
      wingPivot.add(wingBlade);
      wings.push(wingPivot);
      bodyMesh.add(wingPivot);
    }
  } else if (kind === 'rival_snake') {
    // Coiled agile rival viper silhouette
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 8), primaryMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1.0, 0.58, 1.0);
    head.position.set(0, 0.34, 0.75);
    jaw = head;
    bodyMesh.add(head);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), eyeMat);
      eye.position.set(s * 0.15, 0.42, 0.65);
      bodyMesh.add(eye);
    }
    const segGeo = new THREE.SphereGeometry(0.22, 8, 8);
    segGeo.scale(1, 0.78, 1.35);
    const tailGroup = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? primaryMat : accentMat);
      const t = 1 - i * 0.08;
      seg.scale.setScalar(t);
      seg.position.set(Math.sin(i * 0.9) * 0.26, 0.22 * t, 0.35 - i * 0.32);
      tailGroup.add(seg);
    }
    tail = tailGroup;
    bodyMesh.add(tailGroup);
  } else if (kind === 'boss_jaguar') {
    // Melanistic Shadow Jaguar: sleek muscular big cat with gold crest markings & glowing amber eyes
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 1.02, 6, 10), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.86, 0);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), primaryMat);
    chest.scale.set(1.05, 1.0, 1.15);
    chest.position.set(0, 0.90, 0.44);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.48, 8), primaryMat);
    neck.position.set(0, 1.12, 0.72);
    neck.rotation.x = 0.42;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.50), primaryMat);
    head.position.set(0, 1.24, 1.0);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.24), accentMat);
    muzzle.position.set(0, 1.16, 1.24);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.28), darkMat);
    lowerJaw.position.set(0, 1.06, 1.16);
    jaw = lowerJaw;
    // Golden ancestral shoulder & spine markings
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 1.12), accentMat);
    crest.position.set(0, 1.24, 0.04);
    // Long sweeping feline tail with golden tip
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.84, -0.68);
    const tailShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.28, 7), primaryMat);
    tailShaft.rotation.x = -Math.PI / 2 + 0.28;
    tailShaft.position.set(0, -0.14, -0.62);
    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), accentMat);
    tailTip.position.set(0, -0.28, -1.24);
    tailPivot.add(tailShaft, tailTip);
    tail = tailPivot;
    bodyMesh.add(torso, chest, neck, head, muzzle, lowerJaw, crest, tailPivot);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 5), primaryMat);
      ear.position.set(s * 0.17, 1.44, 0.92);
      ear.rotation.z = s * -0.22;
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
      eye.position.set(s * 0.15, 1.29, 1.20);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 5), accentMat);
      fang.rotation.x = Math.PI;
      fang.position.set(s * 0.08, 1.07, 1.28);
      bodyMesh.add(ear, eye, fang);

      for (const zOff of [0.46, -0.48]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 5, 7), primaryMat);
        leg.position.set(s * 0.28, 0.42, zOff);
        const paw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.24), accentMat);
        paw.position.set(0, -0.34, 0.05);
        leg.add(paw);
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  } else if (kind === 'boss_caiman') {
    // Ancient River Caiman: massive armored crocodilian with jagged gold-rimmed dorsal scutes & scarred jaws
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.44, 1.95), primaryMat);
    torso.position.y = 0.34;
    const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.24, 1.15), primaryMat);
    upperSnout.position.set(0, 0.40, 1.38);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.14, 1.08), accentMat);
    lowerJaw.position.set(0, 0.22, 1.35);
    jaw = lowerJaw;
    const tMesh = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.2, 6), primaryMat);
    tMesh.rotation.x = -Math.PI / 2;
    tMesh.scale.set(1, 0.56, 1);
    tMesh.position.set(0, 0.28, -1.96);
    tail = tMesh;
    bodyMesh.add(torso, upperSnout, lowerJaw, tMesh);

    // Armored dorsal ridge spikes along spine
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.30, 5), accentMat);
      spike.position.set(0, 0.66, 0.72 - i * 0.36);
      bodyMesh.add(spike);
    }
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), eyeMat);
      eye.position.set(s * 0.22, 0.56, 0.96);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.22), accentMat);
      brow.position.set(s * 0.22, 0.63, 0.95);
      bodyMesh.add(eye, brow);
      for (const zOff of [0.64, -0.62]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.30), accentMat);
        leg.position.set(s * 0.56, 0.16, zOff);
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  } else if (kind === 'boss_titan_boa') {
    // Swamp Titan Boa: colossal coiled constrictor matriarch with golden dorsal crest plates
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.92, 8), primaryMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1.12, 0.64, 1.0);
    head.position.set(0, 0.52, 0.95);
    jaw = head;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.32, 6), accentMat);
    crown.position.set(0, 0.76, 0.76);
    crown.rotation.x = -0.35;
    bodyMesh.add(head, crown);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), eyeMat);
      eye.position.set(s * 0.22, 0.62, 0.85);
      bodyMesh.add(eye);
    }
    const segGeo = new THREE.SphereGeometry(0.34, 9, 8);
    segGeo.scale(1.05, 0.82, 1.38);
    const tailGroup = new THREE.Group();
    for (let i = 0; i < 11; i++) {
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? primaryMat : accentMat);
      const t = 1 - i * 0.065;
      seg.scale.setScalar(t);
      seg.position.set(Math.sin(i * 0.82) * 0.42, 0.34 * t + (i < 2 ? 0.12 : 0), 0.44 - i * 0.38);
      tailGroup.add(seg);
    }
    tail = tailGroup;
    bodyMesh.add(tailGroup);
  } else if (kind === 'boss_pharaoh_cobra') {
    // Dune Pharaoh Cobra: towering reared serpent with wide flared obsidian-gold hood & sun-eye markings
    const rearedNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.15, 8), primaryMat);
    rearedNeck.position.set(0, 0.78, 0.56);
    rearedNeck.rotation.x = 0.22;
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.56, 12, 10), accentMat);
    hood.scale.set(1.32, 1.15, 0.24);
    hood.position.set(0, 1.12, 0.62);
    const hoodInner = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), primaryMat);
    hoodInner.scale.set(1.24, 1.06, 0.26);
    hoodInner.position.set(0, 1.12, 0.60);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.72, 8), primaryMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1.0, 0.62, 1.0);
    head.position.set(0, 1.38, 0.94);
    jaw = head;
    bodyMesh.add(rearedNeck, hood, hoodInner, head);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), eyeMat);
      eye.position.set(s * 0.16, 1.44, 0.92);
      const hoodSpot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), eyeMat);
      hoodSpot.scale.set(1, 1, 0.3);
      hoodSpot.position.set(s * 0.34, 1.16, 0.48);
      bodyMesh.add(eye, hoodSpot);
    }
    const segGeo = new THREE.SphereGeometry(0.28, 8, 8);
    segGeo.scale(1.0, 0.78, 1.35);
    const tailGroup = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? primaryMat : accentMat);
      const t = 1 - i * 0.075;
      seg.scale.setScalar(t);
      seg.position.set(Math.sin(i * 0.95) * 0.36, 0.24 * t, 0.24 - i * 0.36);
      tailGroup.add(seg);
    }
    tail = tailGroup;
    bodyMesh.add(tailGroup);
  } else if (kind === 'boss_golden_roc') {
    // Golden Canyon Hawk: colossal bronze-gold raptor with sweeping twin-blade wings & crowned crest
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.85, 6, 8), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.y = 0.42;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), accentMat);
    head.position.set(0, 0.56, 0.62);
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 5), accentMat);
    crest.position.set(0, 0.82, 0.50);
    crest.rotation.x = -0.45;
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 6), eyeMat);
    beak.rotation.x = Math.PI / 2 + 0.3;
    beak.position.set(0, 0.50, 0.92);
    const tailFan = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.64), accentMat);
    tailFan.position.set(0, 0.40, -0.78);
    tail = tailFan;
    bodyMesh.add(torso, head, crest, beak, tailFan);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
      eye.position.set(s * 0.16, 0.60, 0.72);
      bodyMesh.add(eye);

      const wingPivot = new THREE.Group();
      wingPivot.position.set(s * 0.28, 0.48, 0.06);
      const innerWing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.56), primaryMat);
      innerWing.position.x = s * 0.56;
      const outerWing = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.06, 0.42), accentMat);
      outerWing.position.set(s * 1.48, 0.04, -0.06);
      wingPivot.add(innerWing, outerWing);
      wings.push(wingPivot);
      bodyMesh.add(wingPivot);
    }
  } else if (kind === 'rival_sibling') {
    // Clutch Rival: agile scarred serpent with raised emerald-amber neck crest & coiled striking tail
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.68, 8), primaryMat);
    neck.position.set(0, 0.44, 0.42);
    neck.rotation.x = 0.48;
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.56, 8), primaryMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1.0, 0.58, 1.0);
    head.position.set(0, 0.66, 0.72);
    const scarCrest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.46), accentMat);
    scarCrest.position.set(0, 0.76, 0.54);
    jaw = head;
    bodyMesh.add(neck, head, scarCrest);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
      eye.position.set(s * 0.12, 0.72, 0.7);
      bodyMesh.add(eye);
    }

    const segGeo = new THREE.SphereGeometry(0.2, 8, 8);
    segGeo.scale(1.0, 0.72, 1.38);
    const tailGroup = new THREE.Group();
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? primaryMat : accentMat);
      const t = 1 - i * 0.085;
      seg.scale.setScalar(t);
      seg.position.set(Math.sin(i * 0.85) * 0.28, 0.18 * t, 0.24 - i * 0.3);
      tailGroup.add(seg);
    }
    tail = tailGroup;
    bodyMesh.add(tailGroup);
  } else if (kind === 'boss_leviathan') {
    // The Obsidian Leviathan: colossal primordial broodmother with glowing emerald-gold crown, flared obsidian hood & plated dorsal spines
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x62f5c8,
      emissive: 0x2dd4a5,
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.5,
    });
    const rearedNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.55, 10), primaryMat);
    rearedNeck.position.set(0, 1.02, 0.65);
    rearedNeck.rotation.x = 0.2;
    const hoodOuter = new THREE.Mesh(new THREE.SphereGeometry(0.76, 12, 10), accentMat);
    hoodOuter.scale.set(1.42, 1.2, 0.24);
    hoodOuter.position.set(0, 1.44, 0.72);
    const hoodCore = new THREE.Mesh(new THREE.SphereGeometry(0.62, 10, 8), primaryMat);
    hoodCore.scale.set(1.3, 1.08, 0.28);
    hoodCore.position.set(0, 1.44, 0.69);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.92, 8), primaryMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1.05, 0.62, 1.0);
    head.position.set(0, 1.78, 1.16);
    const crownHornL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.46, 5), glowMat);
    crownHornL.position.set(-0.22, 2.02, 0.98);
    crownHornL.rotation.set(-0.42, 0, 0.3);
    const crownHornR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.46, 5), glowMat);
    crownHornR.position.set(0.22, 2.02, 0.98);
    crownHornR.rotation.set(-0.42, 0, -0.3);
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat);
    crownGem.position.set(0, 1.98, 1.18);
    jaw = head;
    bodyMesh.add(rearedNeck, hoodOuter, hoodCore, head, crownHornL, crownHornR, crownGem);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), eyeMat);
      eye.position.set(s * 0.2, 1.84, 1.15);
      const hoodSigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), glowMat);
      hoodSigil.scale.set(1, 1.3, 0.3);
      hoodSigil.position.set(s * 0.46, 1.46, 0.56);
      bodyMesh.add(eye, hoodSigil);
    }

    const segGeo = new THREE.SphereGeometry(0.36, 8, 8);
    segGeo.scale(1.05, 0.78, 1.38);
    const spineGeo = new THREE.ConeGeometry(0.07, 0.26, 4);
    const tailGroup = new THREE.Group();
    for (let i = 0; i < 11; i++) {
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? primaryMat : accentMat);
      const t = 1 - i * 0.068;
      seg.scale.setScalar(t);
      const sx = Math.sin(i * 0.85) * 0.44;
      const sz = 0.28 - i * 0.42;
      seg.position.set(sx, 0.3 * t, sz);
      tailGroup.add(seg);
      if (i < 8) {
        const spine = new THREE.Mesh(spineGeo, i % 2 === 0 ? glowMat : accentMat);
        spine.position.set(sx, 0.56 * t, sz);
        tailGroup.add(spine);
      }
    }
    tail = tailGroup;
    bodyMesh.add(tailGroup);
  } else if (kind === 'boss_clouded_leopard') {
    // Jade Clouded Leopard: sleek bamboo-prowling big cat with dappled emerald-ochre coat & elongated balance tail
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.05, 6, 10), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.84, 0);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 8), primaryMat);
    chest.position.set(0, 0.88, 0.44);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.30, 0.46, 8), primaryMat);
    neck.position.set(0, 1.08, 0.72);
    neck.rotation.x = 0.42;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.30, 0.46), primaryMat);
    head.position.set(0, 1.20, 0.98);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.26), accentMat);
    lowerJaw.position.set(0, 1.03, 1.14);
    jaw = lowerJaw;
    // Clouded emerald-slate flank patches
    for (const s of [-1, 1]) {
      for (const zPatch of [0.22, -0.26]) {
        const patch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.30), accentMat);
        patch.position.set(s * 0.34, 0.86, zPatch);
        bodyMesh.add(patch);
      }
    }
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.82, -0.68);
    const tailShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, 1.55, 7), accentMat);
    tailShaft.rotation.x = -Math.PI / 2 + 0.22;
    tailShaft.position.set(0, -0.14, -0.74);
    tailPivot.add(tailShaft);
    tail = tailPivot;
    bodyMesh.add(torso, chest, neck, head, lowerJaw, tailPivot);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 5), accentMat);
      ear.position.set(s * 0.15, 1.38, 0.90);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), eyeMat);
      eye.position.set(s * 0.14, 1.24, 1.18);
      bodyMesh.add(ear, eye);
      for (const zOff of [0.44, -0.46]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.10, 0.62, 5, 7), primaryMat);
        leg.position.set(s * 0.26, 0.40, zOff);
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  } else if (kind === 'boss_horned_viper') {
    // Crimson Horned Viper: coiled heavy desert-canyon pit viper with twin brow horns & golden rattle tail
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.86, 8), primaryMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1.18, 0.62, 1.0);
    head.position.set(0, 0.56, 0.92);
    jaw = head;
    bodyMesh.add(head);

    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.32, 5), accentMat);
      horn.position.set(s * 0.19, 0.78, 0.80);
      horn.rotation.set(-0.35, 0, s * -0.28);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
      eye.position.set(s * 0.20, 0.62, 0.90);
      bodyMesh.add(horn, eye);
    }

    const segGeo = new THREE.SphereGeometry(0.30, 8, 8);
    segGeo.scale(1.06, 0.76, 1.34);
    const tailGroup = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? primaryMat : accentMat);
      const t = 1 - i * 0.068;
      seg.scale.setScalar(t);
      seg.position.set(Math.sin(i * 0.92) * 0.40, 0.28 * t, 0.36 - i * 0.36);
      tailGroup.add(seg);
    }
    const rattle = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.38, 6), accentMat);
    rattle.position.set(Math.sin(9 * 0.92) * 0.40, 0.34, 0.36 - 9.8 * 0.36);
    rattle.rotation.x = -0.3;
    tailGroup.add(rattle);
    tail = tailGroup;
    bodyMesh.add(tailGroup);
  } else if (kind === 'boss_magma_komodo') {
    // Obsidian Magma Monitor: armored dark basalt komodo titan with glowing ember dorsal plates
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff6e2c,
      emissive: 0xd43d14,
      emissiveIntensity: 1.15,
      roughness: 0.35,
      metalness: 0.25,
    });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.50, 1.90), primaryMat);
    torso.position.y = 0.42;
    const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.30, 0.96), primaryMat);
    upperSnout.position.set(0, 0.48, 1.28);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.88), darkMat);
    lowerJaw.position.set(0, 0.29, 1.24);
    jaw = lowerJaw;
    const tMesh = new THREE.Mesh(new THREE.ConeGeometry(0.36, 2.2, 6), primaryMat);
    tMesh.rotation.x = -Math.PI / 2;
    tMesh.scale.set(1.0, 0.62, 1.0);
    tMesh.position.set(0, 0.34, -1.94);
    tail = tMesh;
    bodyMesh.add(torso, upperSnout, lowerJaw, tMesh);

    for (let i = 0; i < 6; i++) {
      const ridge = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), emberMat);
      ridge.scale.set(0.7, 1.3, 1.1);
      ridge.position.set(0, 0.74, 0.72 - i * 0.36);
      bodyMesh.add(ridge);
    }
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), emberMat);
      eye.position.set(s * 0.23, 0.58, 1.12);
      bodyMesh.add(eye);
      for (const zOff of [0.62, -0.58]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.32), darkMat);
        leg.position.set(s * 0.58, 0.20, zOff);
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  } else if (kind === 'boss_sea_krait') {
    // Tidal Reef Krait: sleek banded teal-and-ebony marine serpent with dorsal fin & paddle tail
    const crestMat = new THREE.MeshStandardMaterial({
      color: 0x5ee2d2,
      emissive: 0x165e5c,
      emissiveIntensity: 0.6,
      roughness: 0.28,
      metalness: 0.15,
    });
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.30, 0.84, 8), primaryMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(0.95, 0.62, 1.0);
    head.position.set(0, 0.48, 0.92);
    const finCrest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.65), crestMat);
    finCrest.position.set(0, 0.66, 0.55);
    jaw = head;
    bodyMesh.add(head, finCrest);

    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), eyeMat);
      eye.position.set(s * 0.16, 0.54, 0.88);
      bodyMesh.add(eye);
    }

    const segGeo = new THREE.SphereGeometry(0.28, 8, 8);
    segGeo.scale(0.92, 0.86, 1.38);
    const tailGroup = new THREE.Group();
    for (let i = 0; i < 11; i++) {
      const seg = new THREE.Mesh(segGeo, i % 2 === 0 ? primaryMat : accentMat);
      const t = 1 - i * 0.062;
      seg.scale.setScalar(t);
      seg.position.set(Math.sin(i * 0.85) * 0.38, 0.26 * t, 0.34 - i * 0.36);
      tailGroup.add(seg);
    }
    const paddleFin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.72), crestMat);
    paddleFin.position.set(Math.sin(10 * 0.85) * 0.38, 0.22, 0.34 - 10.6 * 0.36);
    tailGroup.add(paddleFin);
    tail = tailGroup;
    bodyMesh.add(tailGroup);
  } else if (kind === 'boss_savanna_lion') {
    // Sunmane Savanna Lion: powerful golden-ochre savanna sovereign with layered dark amber mane & tufted tail
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.08, 6, 10), primaryMat);
    torso.rotation.x = Math.PI / 2;
    torso.position.set(0, 0.92, 0);
    const mane = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), accentMat);
    mane.scale.set(1.04, 1.08, 0.96);
    mane.position.set(0, 1.12, 0.62);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.48), primaryMat);
    head.position.set(0, 1.18, 1.02);
    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.28), darkMat);
    lowerJaw.position.set(0, 0.99, 1.18);
    jaw = lowerJaw;
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.88, -0.72);
    const tailShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 1.24, 6), primaryMat);
    tailShaft.rotation.x = -Math.PI / 2 + 0.24;
    tailShaft.position.set(0, -0.14, -0.60);
    const tailTuft = new THREE.Mesh(new THREE.SphereGeometry(0.13, 7, 7), accentMat);
    tailTuft.position.set(0, -0.26, -1.22);
    tailPivot.add(tailShaft, tailTuft);
    tail = tailPivot;
    bodyMesh.add(torso, mane, head, lowerJaw, tailPivot);

    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), accentMat);
      ear.position.set(s * 0.22, 1.42, 0.88);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), eyeMat);
      eye.position.set(s * 0.15, 1.24, 1.22);
      bodyMesh.add(ear, eye);
      for (const zOff of [0.48, -0.50]) {
        const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.66, 5, 7), primaryMat);
        leg.position.set(s * 0.30, 0.44, zOff);
        const paw = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.10, 0.24), accentMat);
        paw.position.set(0, -0.36, 0.05);
        leg.add(paw);
        limbs.push(leg);
        bodyMesh.add(leg);
      }
    }
  }

  bodyMesh.scale.setScalar(spec.scale);
  bodyMesh.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = !isSoftwareGl;
      child.receiveShadow = !isSoftwareGl;
    }
  });

  // Grounding contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sTex,
    transparent: true,
    opacity: spec.aerial ? 0.32 : 0.42,
    depthWrite: false,
  });
  const shadowMesh = new THREE.Mesh(sGeo, shadowMat);
  shadowMesh.position.y = 0.03;
  shadowMesh.scale.setScalar(spec.scale * 0.9);
  group.add(shadowMesh);

  // Visible predator attack windup telegraph ring (hidden until winding up)
  const ringMat = new THREE.MeshBasicMaterial({
    color: kind === 'boss_leviathan' ? 0x62f5c8 : spec.isBoss ? 0xe84a36 : 0xd9483b,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const telegraphRing = new THREE.Mesh(rGeo, ringMat);
  telegraphRing.position.y = 0.06;
  telegraphRing.scale.setScalar(spec.scale * 1.6);
  telegraphRing.visible = false;
  group.add(telegraphRing);

  // Subtle ancestral territory aura ring beneath Biome Apex Bosses & The Obsidian Leviathan
  let bossAuraRing: THREE.Mesh | null = null;
  if (spec.isBoss || kind === 'rival_sibling') {
    const auraMat = new THREE.MeshBasicMaterial({
      color:
        kind === 'boss_leviathan'
          ? 0x56f0c4
          : kind === 'rival_sibling'
            ? 0xf08c3a
            : 0xe6b84c,
      transparent: true,
      opacity: kind === 'rival_sibling' ? 0.28 : 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    bossAuraRing = new THREE.Mesh(rGeo, auraMat);
    bossAuraRing.position.y = 0.05;
    bossAuraRing.scale.setScalar(spec.scale * (kind === 'boss_leviathan' ? 1.48 : 1.28));
    group.add(bossAuraRing);
  }

  const flashMaterials = [primaryMat, accentMat];
  const baseEmissives = flashMaterials.map((m) => m.emissive.clone());

  return {
    group,
    bodyMesh,
    shadowMesh,
    telegraphRing,
    bossAuraRing,
    limbs,
    wings,
    tail,
    jaw,
    flashMaterials,
    baseEmissives,
  };
}
