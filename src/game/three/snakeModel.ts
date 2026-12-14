import * as THREE from 'three';
import {
  SKIN_PATTERNS,
  SPECIES_SPECS,
  getSegmentRadiusProfile,
} from '../rules';
import type { SkinPatternId, SpeciesId, SpinePoint } from '../types';
import {
  createContactShadowTexture,
  createSnakeScaleTextures,
  type ScaleTexturePair,
} from './textures';

export interface SnakeRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  tongueGroup: THREE.Group;
  cobraHoodLeft: THREE.Mesh;
  cobraHoodRight: THREE.Mesh;
  eyeLeftMat: THREE.MeshPhysicalMaterial;
  eyeRightMat: THREE.MeshPhysicalMaterial;
  updateGeometry: (
    segments: SpinePoint[],
    baseRadius: number,
    headScale: number,
    species: SpeciesId,
    strikeAlpha: number,
    tongueOut: number,
    isStealth: boolean,
    hitFlash: number,
    isClimbing?: boolean,
    approachLiftAlpha?: number,
    elapsedSec?: number,
    wetness?: number,
    moveSpeed?: number,
  ) => void;
  applyAppearance: (
    species: SpeciesId,
    skin: SkinPatternId,
    maxAnisotropy: number,
  ) => void;
  dispose: () => void;
}

const MAX_SEGMENTS = 44;

// Zero-GC reusable 3D frame orientation helpers
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _right = new THREE.Vector3();
const _orthoUp = new THREE.Vector3();
const _basisMat = new THREE.Matrix4();
const _segQuat = new THREE.Quaternion();
const _pitchQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _xAxis = new THREE.Vector3(1, 0, 0);
const _yAxis = new THREE.Vector3(0, 1, 0);

/** Build a right-handed quaternion whose local +Z points along `fwd` and local +Y aligns with `up` */
function orientFromForwardAndUp(
  fwd: THREE.Vector3,
  up: THREE.Vector3,
  outQuat: THREE.Quaternion,
): void {
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, 1);
  else fwd.normalize();

  if (up.lengthSq() < 1e-6) up.set(0, 1, 0);
  else up.normalize();

  _right.crossVectors(up, fwd);
  if (_right.lengthSq() < 1e-5) {
    _right.set(1, 0, 0).cross(fwd);
    if (_right.lengthSq() < 1e-5) _right.set(0, 0, 1).cross(fwd);
  }
  _right.normalize();
  _orthoUp.crossVectors(fwd, _right).normalize();

  _basisMat.makeBasis(_right, _orthoUp, fwd);
  outQuat.setFromRotationMatrix(_basisMat);
}

export function createSnakeRig(
  initialSpecies: SpeciesId,
  initialSkin: SkinPatternId,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): SnakeRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  let scaleTextures: ScaleTexturePair = createSnakeScaleTextures(
    SKIN_PATTERNS[initialSkin],
    SPECIES_SPECS[initialSpecies],
    maxAnisotropy,
  );

  // Physical reptile scale materials with micro-roughness variation & dynamic wet-scale clearcoat
  const scaleMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: scaleTextures.map,
    bumpMap: scaleTextures.bumpMap,
    bumpScale: 0.1,
    roughnessMap: scaleTextures.roughnessMap,
    roughness: 0.56,
    metalness: 0.08,
    clearcoat: 0.28,
    clearcoatRoughness: 0.34,
  });

  const headMat = scaleMat.clone();
  headMat.roughness = 0.48;
  headMat.clearcoat = 0.34;
  headMat.clearcoatRoughness = 0.28;

  const hoodMat = scaleMat.clone();
  hoodMat.roughness = 0.58;

  const eyeLeftMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(SPECIES_SPECS[initialSpecies].eyeColor),
    emissive: new THREE.Color(SPECIES_SPECS[initialSpecies].eyeColor),
    emissiveIntensity: 0.36,
    roughness: 0.06,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const eyeRightMat = eyeLeftMat;

  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x060606,
    roughness: 0.05,
    metalness: 0.05,
  });

  const eyeGlintMat = new THREE.MeshBasicMaterial({
    color: 0xfffdf2,
  });

  const nostrilMat = new THREE.MeshStandardMaterial({
    color: 0x121612,
    roughness: 0.85,
  });

  const fangMat = new THREE.MeshStandardMaterial({
    color: 0xf4efe2,
    roughness: 0.22,
    metalness: 0.08,
  });

  const tongueMat = new THREE.MeshStandardMaterial({
    color: 0xb2222c,
    roughness: 0.28,
    metalness: 0.02,
  });

  const mouthInnerMat = new THREE.MeshStandardMaterial({
    color: 0x6b222a,
    roughness: 0.42,
  });

  disposables.push(
    scaleMat,
    headMat,
    hoodMat,
    eyeLeftMat,
    pupilMat,
    eyeGlintMat,
    nostrilMat,
    fangMat,
    tongueMat,
    mouthInnerMat,
  );

  // --- Sculpted Multi-Part Serpent Head (Refined Anatomical Viper/Boa Silhouette) ---
  const headGroup = new THREE.Group();

  // Cranium crown dome
  const craniumGeo = new THREE.SphereGeometry(0.42, 16, 14);
  craniumGeo.scale(0.92, 0.58, 1.36);
  const cranium = new THREE.Mesh(craniumGeo, headMat);
  cranium.position.set(0, 0.08, 0.04);
  cranium.castShadow = !isSoftwareGl;
  headGroup.add(cranium);

  // Posterior jaw musculature (distinct sculpted triangular serpent cheeks!)
  const cheekGeo = new THREE.SphereGeometry(0.24, 12, 10);
  cheekGeo.scale(0.86, 0.58, 1.32);
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(cheekGeo, headMat);
    cheek.position.set(side * 0.26, 0.02, -0.14);
    cheek.rotation.y = side * 0.24;
    headGroup.add(cheek);
  }

  // Smooth tapered neck collar blending skull seamlessly into anterior torso
  const neckGeo = new THREE.SphereGeometry(0.32, 12, 10);
  neckGeo.scale(0.84, 0.68, 1.25);
  const neck = new THREE.Mesh(neckGeo, headMat);
  neck.position.set(0, 0.02, -0.44);
  headGroup.add(neck);

  // Sleek tapered upper snout bridge
  const snoutGeo = new THREE.ConeGeometry(0.34, 0.88, 12);
  snoutGeo.rotateX(Math.PI / 2);
  snoutGeo.scale(0.92, 0.5, 1.0);
  const snout = new THREE.Mesh(snoutGeo, headMat);
  snout.position.set(0, 0.055, 0.58);
  snout.castShadow = !isSoftwareGl;
  headGroup.add(snout);

  // Rounded rostral nose tip
  const noseTipGeo = new THREE.SphereGeometry(0.115, 10, 8);
  noseTipGeo.scale(1.18, 0.62, 0.9);
  const noseTip = new THREE.Mesh(noseTipGeo, headMat);
  noseTip.position.set(0, 0.03, 0.92);
  headGroup.add(noseTip);

  // Supraocular brow ridges, glossy reptilian eyes, vertical slit pupils, corneal glints & nostril pits
  const browGeo = new THREE.CapsuleGeometry(0.078, 0.3, 4, 8);
  browGeo.rotateX(Math.PI / 2);
  const eyeGeo = new THREE.SphereGeometry(0.098, 14, 12);
  const pupilGeo = new THREE.BoxGeometry(0.022, 0.135, 0.062);
  const glintGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const nostrilGeo = new THREE.SphereGeometry(0.024, 6, 6);
  const fangGeo = new THREE.ConeGeometry(0.026, 0.17, 6);
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(browGeo, headMat);
    brow.position.set(side * 0.24, 0.21, 0.25);
    brow.rotation.y = side * -0.2;
    headGroup.add(brow);

    const eye = new THREE.Mesh(eyeGeo, eyeLeftMat);
    eye.position.set(side * 0.255, 0.14, 0.33);
    headGroup.add(eye);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(side * 0.324, 0.14, 0.352);
    pupil.rotation.y = side * 0.36;
    headGroup.add(pupil);

    // Crisp sunlit corneal glint dot for lifelike predator gaze
    const glint = new THREE.Mesh(glintGeo, eyeGlintMat);
    glint.position.set(side * 0.312, 0.185, 0.382);
    headGroup.add(glint);

    // Sculpted nostril pit near rostral snout tip
    const nostril = new THREE.Mesh(nostrilGeo, nostrilMat);
    nostril.position.set(side * 0.095, 0.075, 0.82);
    headGroup.add(nostril);

    // Curved upper fangs
    const fang = new THREE.Mesh(fangGeo, fangMat);
    fang.rotation.x = Math.PI - 0.14;
    fang.position.set(side * 0.115, -0.05, 0.69);
    headGroup.add(fang);
  }

  // Hinged Lower Jaw (opens wide during strikes and feeding!)
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.048, 0.08);
  const lowerJawGeo = new THREE.ConeGeometry(0.28, 0.82, 10);
  lowerJawGeo.rotateX(Math.PI / 2);
  lowerJawGeo.scale(0.88, 0.34, 1.0);
  const lowerJaw = new THREE.Mesh(lowerJawGeo, headMat);
  lowerJaw.position.set(0, -0.02, 0.44);
  const mouthCavityGeo = new THREE.BoxGeometry(0.3, 0.045, 0.5);
  const mouthCavity = new THREE.Mesh(mouthCavityGeo, mouthInnerMat);
  mouthCavity.position.set(0, 0.03, 0.36);
  jawGroup.add(lowerJaw, mouthCavity);
  headGroup.add(jawGroup);

  // Retractable Forked Tongue
  const tongueGroup = new THREE.Group();
  tongueGroup.position.set(0, -0.018, 0.74);
  const tongueStemGeo = new THREE.CylinderGeometry(0.013, 0.017, 0.46, 6);
  const tongueStem = new THREE.Mesh(tongueStemGeo, tongueMat);
  tongueStem.rotation.x = Math.PI / 2;
  tongueStem.position.z = 0.23;
  const forkGeo = new THREE.CylinderGeometry(0.007, 0.011, 0.2, 5);
  const forkL = new THREE.Mesh(forkGeo, tongueMat);
  forkL.rotation.x = Math.PI / 2;
  forkL.rotation.y = -0.44;
  forkL.position.set(-0.044, 0, 0.51);
  const forkR = new THREE.Mesh(forkGeo, tongueMat);
  forkR.rotation.x = Math.PI / 2;
  forkR.rotation.y = 0.44;
  forkR.position.set(0.044, 0, 0.51);
  tongueGroup.add(tongueStem, forkL, forkR);
  headGroup.add(tongueGroup);

  // King Cobra Flaring Hood Ribs (visible when evolved into King Cobra)
  const hoodGeo = new THREE.SphereGeometry(0.46, 12, 10);
  hoodGeo.scale(0.85, 0.22, 1.65);
  const cobraHoodLeft = new THREE.Mesh(hoodGeo, hoodMat);
  cobraHoodLeft.position.set(-0.34, 0.04, -0.58);
  cobraHoodLeft.rotation.y = 0.24;
  cobraHoodLeft.visible = false;

  const cobraHoodRight = new THREE.Mesh(hoodGeo, hoodMat);
  cobraHoodRight.position.set(0.34, 0.04, -0.58);
  cobraHoodRight.rotation.y = -0.24;
  cobraHoodRight.visible = false;
  headGroup.add(cobraHoodLeft, cobraHoodRight);

  root.add(headGroup);
  disposables.push(
    craniumGeo,
    cheekGeo,
    neckGeo,
    snoutGeo,
    noseTipGeo,
    browGeo,
    eyeGeo,
    pupilGeo,
    glintGeo,
    nostrilGeo,
    fangGeo,
    lowerJawGeo,
    mouthCavityGeo,
    tongueStemGeo,
    forkGeo,
    hoodGeo,
  );

  // --- Articulated Overlapping Muscular Body Segments + Slender Tapered Tail Tip ---
  const segGeo = new THREE.SphereGeometry(1, 14, 12);
  segGeo.scale(1.04, 0.8, 1.92);
  disposables.push(segGeo);

  // Tapered slender tail tip cone pointing backward (-Z) on the final segment
  const tailTipGeo = new THREE.ConeGeometry(0.95, 3.6, 10);
  tailTipGeo.rotateX(-Math.PI / 2);
  tailTipGeo.scale(1.0, 0.78, 1.0);
  tailTipGeo.translate(0, 0, -0.8);
  disposables.push(tailTipGeo);

  const segmentMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < MAX_SEGMENTS; i++) {
    const m = new THREE.Mesh(segGeo, scaleMat);
    m.castShadow = !isSoftwareGl;
    m.receiveShadow = !isSoftwareGl;
    m.visible = false;
    root.add(m);
    segmentMeshes.push(m);
  }

  const tailTipMesh = new THREE.Mesh(tailTipGeo, scaleMat);
  tailTipMesh.castShadow = !isSoftwareGl;
  tailTipMesh.receiveShadow = !isSoftwareGl;
  tailTipMesh.visible = false;
  root.add(tailTipMesh);

  // Contact shadow grounding discs under head and torso (hidden when elevated on trunks/branches)
  const shadowTex = createContactShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const shadowGeo = new THREE.CircleGeometry(1, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const headShadow = new THREE.Mesh(shadowGeo, shadowMat);
  const bodyShadow = new THREE.Mesh(shadowGeo, shadowMat);
  root.add(headShadow, bodyShadow);
  disposables.push(shadowTex, shadowMat, shadowGeo);

  const applyAppearance = (
    species: SpeciesId,
    skin: SkinPatternId,
    aniso: number,
  ) => {
    scaleTextures.map.dispose();
    scaleTextures.bumpMap.dispose();
    scaleTextures.roughnessMap.dispose();
    scaleTextures = createSnakeScaleTextures(SKIN_PATTERNS[skin], SPECIES_SPECS[species], aniso);

    scaleMat.map = scaleTextures.map;
    scaleMat.bumpMap = scaleTextures.bumpMap;
    scaleMat.roughnessMap = scaleTextures.roughnessMap;
    scaleMat.needsUpdate = true;

    headMat.map = scaleTextures.map;
    headMat.bumpMap = scaleTextures.bumpMap;
    headMat.roughnessMap = scaleTextures.roughnessMap;
    headMat.needsUpdate = true;

    hoodMat.map = scaleTextures.map;
    hoodMat.bumpMap = scaleTextures.bumpMap;
    hoodMat.roughnessMap = scaleTextures.roughnessMap;
    hoodMat.needsUpdate = true;

    const eyeCol = new THREE.Color(SPECIES_SPECS[species].eyeColor);
    eyeLeftMat.color.copy(eyeCol);
    eyeLeftMat.emissive.copy(eyeCol);
  };

  const updateGeometry = (
    segments: SpinePoint[],
    baseRadius: number,
    headScale: number,
    species: SpeciesId,
    strikeAlpha: number,
    tongueOut: number,
    isStealth: boolean,
    hitFlash: number,
    isClimbing = false,
    approachLiftAlpha = 0,
    elapsedSec = 0,
    wetness = 0,
    moveSpeed = 0,
  ) => {
    if (segments.length === 0) return;

    // Dynamic wet-scale & sunlight sheen response (glistening in rain or after swimming!)
    const wClamped = Math.max(0, Math.min(1, wetness));
    scaleMat.roughness = 0.56 - wClamped * 0.30;
    scaleMat.clearcoat = 0.28 + wClamped * 0.67;
    scaleMat.clearcoatRoughness = 0.34 - wClamped * 0.26;
    headMat.roughness = 0.48 - wClamped * 0.24;
    headMat.clearcoat = 0.34 + wClamped * 0.62;
    headMat.clearcoatRoughness = 0.28 - wClamped * 0.20;

    // Hit flash tint
    if (hitFlash > 0.01) {
      scaleMat.emissive.setRGB(hitFlash * 0.7, hitFlash * 0.15, hitFlash * 0.12);
      headMat.emissive.setRGB(hitFlash * 0.7, hitFlash * 0.15, hitFlash * 0.12);
    } else if (isStealth) {
      scaleMat.emissive.setRGB(0.02, 0.05, 0.03);
      headMat.emissive.setRGB(0.02, 0.05, 0.03);
    } else {
      scaleMat.emissive.setRGB(0, 0, 0);
      headMat.emissive.setRGB(0, 0, 0);
    }

    const head = segments[0];
    const stealthFlatten = isStealth && !isClimbing ? 0.82 : 1.0;

    // Subtle idle breathing & alert calm head sway when stationary
    const idleFactor = Math.max(0, 1 - Math.abs(moveSpeed) * 1.4);
    const breathPhase = Math.sin(elapsedSec * 2.35);
    const idleHeadBob = idleFactor * breathPhase * baseRadius * 0.06;
    const idleHeadYaw = idleFactor * Math.sin(elapsedSec * 1.15) * 0.065;

    // Full 3D surface normal & forward tangent alignment for head
    const hnx = head.nx ?? 0;
    const hny = head.ny ?? 1;
    const hnz = head.nz ?? 0;
    const htx = head.tx ?? Math.sin(head.yaw);
    const hty = head.ty ?? 0;
    const htz = head.tz ?? Math.cos(head.yaw);

    const headNormalLift =
      (isClimbing
        ? baseRadius * 0.35 + strikeAlpha * 0.25
        : baseRadius * (isStealth ? 0.65 : 0.92) + strikeAlpha * 0.35 + approachLiftAlpha * 0.28) +
      idleHeadBob;

    headGroup.position.set(
      head.x + hnx * headNormalLift,
      head.y + hny * headNormalLift,
      head.z + hnz * headNormalLift,
    );

    _fwd.set(htx, hty, htz);
    _up.set(hnx, hny, hnz);
    orientFromForwardAndUp(_fwd, _up, _segQuat);

    const extraPitch = -strikeAlpha * 0.22 - (isClimbing ? 0 : approachLiftAlpha * 0.42);
    if (Math.abs(extraPitch) > 0.001) {
      _pitchQuat.setFromAxisAngle(_xAxis, extraPitch);
      _segQuat.multiply(_pitchQuat);
    }
    if (Math.abs(idleHeadYaw) > 0.001) {
      _yawQuat.setFromAxisAngle(_yAxis, idleHeadYaw);
      _segQuat.multiply(_yawQuat);
    }
    headGroup.quaternion.copy(_segQuat);
    headGroup.scale.set(
      headScale,
      headScale * stealthFlatten,
      headScale * (1 + strikeAlpha * 0.18),
    );

    // Jaw opens dramatically during strike
    jawGroup.rotation.x = strikeAlpha * 0.78;

    // Forked tongue flickers periodically with realistic rapid vertical flutter
    tongueGroup.visible = tongueOut > 0.05;
    tongueGroup.scale.set(1, 1, Math.max(0.01, tongueOut));
    tongueGroup.rotation.x = Math.sin(tongueOut * 28) * 0.22;

    // King Cobra flaring hood
    const showHood = species === 'king_cobra';
    cobraHoodLeft.visible = showHood;
    cobraHoodRight.visible = showHood;
    if (showHood) {
      const flare = 1.0 + strikeAlpha * 0.55;
      cobraHoodLeft.scale.set(flare, 1, 1);
      cobraHoodRight.scale.set(flare, 1, 1);
    }

    // Body segments follow full 3D path & hug curved trunks/branches/corners flush along surface normal
    const activeBodyCount = Math.min(MAX_SEGMENTS, Math.max(0, segments.length - 1));
    tailTipMesh.visible = false;

    for (let i = 0; i < MAX_SEGMENTS; i++) {
      const m = segmentMeshes[i];
      if (i >= activeBodyCount) {
        m.visible = false;
        continue;
      }
      const seg = segments[i + 1];
      const prev = segments[i];
      const radius = getSegmentRadiusProfile(i, activeBodyCount, baseRadius, species);

      // Subtle living chest/lung breathing expansion along anterior torso segments
      const lungWeight = i >= 1 && i <= 6 ? Math.sin(((i - 0.5) / 6) * Math.PI) : 0;
      const breathExpand = 1 + breathPhase * 0.045 * lungWeight * (0.45 + idleFactor * 0.55);

      const snx = seg.nx ?? 0;
      const sny = seg.ny ?? 1;
      const snz = seg.nz ?? 0;

      const segOnClimb = Math.abs(sny) < 0.92 || isClimbing;
      const normalLift = segOnClimb ? radius * 0.26 : radius * 0.76 * stealthFlatten;

      _fwd.set(prev.x - seg.x, prev.y - seg.y, prev.z - seg.z);
      if (_fwd.lengthSq() < 1e-6) {
        _fwd.set(seg.tx ?? Math.sin(seg.yaw), seg.ty ?? 0, seg.tz ?? Math.cos(seg.yaw));
      }
      _up.set(snx, sny, snz);
      orientFromForwardAndUp(_fwd, _up, _segQuat);

      // Use slender tapered tail tip mesh on the very last segment for authentic anatomical silhouette
      if (i === activeBodyCount - 1 && activeBodyCount >= 4) {
        m.visible = false;
        tailTipMesh.visible = true;
        tailTipMesh.position.set(
          seg.x + snx * normalLift,
          seg.y + sny * normalLift,
          seg.z + snz * normalLift,
        );
        tailTipMesh.quaternion.copy(_segQuat);
        tailTipMesh.scale.set(radius * 1.12, radius * 1.05 * stealthFlatten, radius * 1.25);
        continue;
      }

      m.visible = true;
      m.position.set(
        seg.x + snx * normalLift,
        seg.y + sny * normalLift,
        seg.z + snz * normalLift,
      );
      m.quaternion.copy(_segQuat);
      m.scale.set(radius * breathExpand, radius * stealthFlatten * breathExpand, radius * 1.16);
    }

    // Contact shadows visible on ground, hidden when coiled up trunks/branches
    headShadow.visible = !isClimbing && (head.ny ?? 1) > 0.85;
    if (headShadow.visible) {
      headShadow.position.set(head.x, head.y + 0.03, head.z);
      headShadow.scale.setScalar(baseRadius * 2.8);
    }

    const midIdx = Math.min(segments.length - 1, Math.floor(segments.length * 0.35));
    const mid = segments[midIdx];
    bodyShadow.visible = !isClimbing && (mid.ny ?? 1) > 0.85;
    if (bodyShadow.visible) {
      bodyShadow.position.set(mid.x, mid.y + 0.03, mid.z);
      bodyShadow.scale.setScalar(baseRadius * 3.6);
    }
  };

  return {
    root,
    headGroup,
    jawGroup,
    tongueGroup,
    cobraHoodLeft,
    cobraHoodRight,
    eyeLeftMat,
    eyeRightMat,
    updateGeometry,
    applyAppearance,
    dispose: () => {
      scaleTextures.map.dispose();
      scaleTextures.bumpMap.dispose();
      scaleTextures.roughnessMap.dispose();
      for (const d of disposables) d.dispose();
    },
  };
}
