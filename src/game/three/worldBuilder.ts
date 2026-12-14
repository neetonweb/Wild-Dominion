import * as THREE from 'three';
import type {
  BoxClimbSurface,
  ClimbableSurface,
  CylinderClimbSurface,
  DomeClimbSurface,
} from '../climbing';
import {
  BIOME_INFO,
  PLAYABLE_RADIUS,
  SANCTUARIES,
  WATER_LEVEL,
  WORLD_RADIUS,
  getBiomeAt,
  getBiomeWeights,
  getRiverCenterX,
  groundHeightAt,
  isPointInWater,
  isSpawnVistaCorridor,
} from '../terrain';
import { buildClimbableStructures, type NestNode } from './climbStructures';
import { LORE_MONOLITHS } from '../storyEvents';
import {
  createBarkTexture,
  createLeafCanopyTexture,
  createStoneTexture,
  createTerrainBumpTexture,
  createTerrainColorTexture,
  createWaterBumpTexture,
} from './textures';

export interface WorldObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface BushZone {
  x: number;
  z: number;
  radius: number;
}

export interface SanctuaryNode {
  id: string;
  crystalMesh: THREE.Mesh;
  beamMesh: THREE.Mesh;
  baseY: number;
}

export interface MonolithNode {
  id: string;
  x: number;
  y: number;
  z: number;
  runeMesh: THREE.Mesh;
  runeMat: THREE.MeshStandardMaterial;
  haloRing: THREE.Mesh;
  baseY: number;
}

export interface BuiltWorld {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  waterMesh: THREE.Mesh;
  waterBump: THREE.CanvasTexture;
  waterfallMesh: THREE.Mesh;
  obstacles: WorldObstacle[];
  bushZones: BushZone[];
  sanctuaryNodes: SanctuaryNode[];
  monolithNodes: MonolithNode[];
  climbables: ClimbableSurface[];
  nests: NestNode[];
  cameraOccluders: THREE.Object3D[];
  updateEnvironment: (
    elapsed: number,
    surfaceWetness: number,
    windStrength: number,
    season: 'monsoon' | 'transitional' | 'dry',
    skyReflectColor?: THREE.Color,
    waterLevelOffset?: number,
    droughtIntensity?: number,
  ) => void;
  dispose: () => void;
}

interface WindUniforms {
  uWindTime: { value: number };
  uWindStrength: { value: number };
}

function seededRand(seedObj: { s: number }): number {
  seedObj.s = (seedObj.s * 1664525 + 1013904223) % 4294967296;
  return seedObj.s / 4294967296;
}

/** Merge an array of indexed or non-indexed BufferGeometries into one lightweight geometry (position, normal, uv). */
function mergeSimpleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position as THREE.BufferAttribute;
    const norm = g.attributes.normal as THREE.BufferAttribute;
    const uv = g.attributes.uv as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      const i3 = (offset + i) * 3;
      positions[i3] = pos.getX(i);
      positions[i3 + 1] = pos.getY(i);
      positions[i3 + 2] = pos.getZ(i);
      normals[i3] = norm.getX(i);
      normals[i3 + 1] = norm.getY(i);
      normals[i3 + 2] = norm.getZ(i);
      const i2 = (offset + i) * 2;
      if (uv) {
        uvs[i2] = uv.getX(i);
        uvs[i2 + 1] = uv.getY(i);
      }
    }
    offset += pos.count;
  }

  for (let i = 0; i < nonIndexed.length; i++) {
    if (nonIndexed[i] !== geos[i]) nonIndexed[i].dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return out;
}

/** Sculpt an organic multi-lobe canopy dome geometry with natural silhouette ridges. */
function createOrganicCanopyGeo(
  radius: number,
  scaleX: number,
  scaleY: number,
  scaleZ: number,
  seedPhase: number,
): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pa = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const vx = pa.getX(i);
    const vy = pa.getY(i);
    const vz = pa.getZ(i);
    const wobble =
      0.84 +
      Math.sin(vx * 1.9 + vz * 1.4 + seedPhase) * 0.18 +
      Math.cos(vy * 2.2 - vx * 1.1 + seedPhase * 0.7) * 0.11;
    // Slightly flatten bottom of boughs for authentic umbrella canopy shading
    const yFactor = vy < 0 ? scaleY * 0.76 : scaleY;
    pa.setXYZ(i, vx * scaleX * wobble, vy * yFactor * wobble, vz * scaleZ * wobble);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Build an arched pointed frond blade geometry anchored at origin, arching along +Z. */
function createArchedBladeGeo(
  length: number,
  maxWidth: number,
  archHeight: number,
  droopTip: number,
  segments = 4,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const z = t * length;
    const y = Math.sin(t * Math.PI * 0.88) * archHeight - t * t * droopTip;
    const w = Math.sin(Math.pow(t, 0.72) * Math.PI) * maxWidth * 0.5;
    // Slight central V-crease across the leaf width for crisp specular catch
    const crease = w * 0.18;

    positions.push(-w, y - crease, z);
    uvs.push(0, t);
    positions.push(0, y + crease, z);
    uvs.push(0.5, t);
    positions.push(w, y - crease, z);
    uvs.push(1, t);

    if (i < segments) {
      const row = i * 3;
      const next = (i + 1) * 3;
      indices.push(row, next, row + 1, row + 1, next, next + 1);
      indices.push(row + 1, next + 1, row + 2, row + 2, next + 1, next + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Build a radiating tropical palm crown with 8 graceful arched fronds (replaces cone palms!). */
function createPalmCrownGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.14;
    const tierHigh = i % 2 === 0;
    const frond = createArchedBladeGeo(
      tierHigh ? 2.85 : 3.2,
      tierHigh ? 0.85 : 0.96,
      tierHigh ? 0.95 : 0.65,
      tierHigh ? 0.75 : 1.15,
      5,
    );
    frond.rotateX(tierHigh ? -0.18 : 0.06);
    frond.rotateY(angle);
    frond.translate(0, tierHigh ? 0.25 : 0.05, 0);
    parts.push(frond);
  }
  const merged = mergeSimpleGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** Build a lush multi-frond rainforest fern rosette (7 arched blades radiating out from ground). */
function createJungleFernGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const count = 7;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (i % 2) * 0.22;
    const inner = i % 2 === 0;
    const blade = createArchedBladeGeo(
      inner ? 1.18 : 1.48,
      inner ? 0.42 : 0.52,
      inner ? 0.62 : 0.48,
      inner ? 0.22 : 0.42,
      4,
    );
    blade.rotateX(inner ? -0.35 : -0.12);
    blade.rotateY(angle);
    parts.push(blade);
  }
  const merged = mergeSimpleGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** Build a broad-leaf tropical elephant-ear / monstera plant cluster (4 cupped stems). */
function createBroadLeafPlantGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + 0.35;
    const height = 0.65 + (i % 2) * 0.28;
    const leaf = createArchedBladeGeo(1.05, 0.86, 0.38, 0.28, 4);
    leaf.rotateX(-0.42 - (i % 2) * 0.14);
    leaf.translate(0, height * 0.55, 0.08);
    leaf.rotateY(angle);
    parts.push(leaf);
  }
  const merged = mergeSimpleGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** Build a natural low fanning clump of wild grass / riverbank blades (7 slender curved blades). */
function createGrassTuftGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2 + (i % 2) * 0.24;
    const len = 0.36 + (i % 3) * 0.11;
    const blade = createArchedBladeGeo(len, 0.072, len * 0.56, len * 0.16, 3);
    // Fan outward gracefully at natural grass angles (35–58 deg) rather than stiff vertical strips
    blade.rotateX(-0.78 + (i % 3) * 0.14);
    blade.rotateY(angle);
    blade.translate(Math.cos(angle) * 0.05, 0, Math.sin(angle) * 0.05);
    parts.push(blade);
  }
  const merged = mergeSimpleGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** Build a slender curved hanging liana vine cluster draped from tree canopies. */
function createHangingVinesGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number]> = [
    [1.35, 4.9, 0.65, 2.5],
    [-1.25, 5.1, 0.85, 2.9],
    [0.45, 5.2, -1.45, 2.3],
    [-0.95, 4.7, -1.1, 1.9],
  ];
  for (const [vx, topY, vz, len] of specs) {
    const vine = new THREE.CylinderGeometry(0.032, 0.018, len, 4, 4);
    const pa = vine.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const py = pa.getY(i);
      const t = (len * 0.5 - py) / len; // 0 at top, 1 at bottom tip
      pa.setX(i, pa.getX(i) + Math.sin(t * 3.4 + vx) * 0.12);
      pa.setZ(i, pa.getZ(i) + Math.cos(t * 2.8 + vz) * 0.1);
    }
    vine.computeVertexNormals();
    vine.translate(vx, topY - len * 0.5, vz);
    parts.push(vine);
  }
  const merged = mergeSimpleGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** Build a flared buttressed emergent tree trunk (tall trunk + 4 integrated root buttresses). */
function createButtressedTrunkGeo(height: number, topR: number, botR: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const main = new THREE.CylinderGeometry(topR, botR, height, 8, 4);
  const pa = main.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const py = pa.getY(i) + height * 0.5;
    const hT = py / height;
    // Slight organic S-curve along tall trunk
    pa.setX(i, pa.getX(i) + Math.sin(hT * Math.PI) * 0.18);
    pa.setZ(i, pa.getZ(i) + Math.sin(hT * Math.PI * 1.4) * 0.12);
  }
  main.computeVertexNormals();
  main.translate(0, height * 0.5, 0);
  parts.push(main);

  // 4 flared jungle buttress roots
  for (let r = 0; r < 4; r++) {
    const ang = (r / 4) * Math.PI * 2 + 0.3;
    const root = new THREE.ConeGeometry(botR * 0.54, 1.85, 5);
    root.rotateZ(-Math.cos(ang) * 0.44);
    root.rotateX(Math.sin(ang) * 0.44);
    root.translate(Math.cos(ang) * botR * 0.62, 0.72, Math.sin(ang) * botR * 0.62);
    parts.push(root);
  }

  const merged = mergeSimpleGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/** Build a gracefully curved slender palm trunk. */
function createCurvedPalmTrunkGeo(height: number): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.15, 0.30, height, 7, 6);
  const pa = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i) + height * 0.5;
    const t = y / height;
    pa.setX(i, pa.getX(i) + Math.sin(t * Math.PI * 0.65) * 0.55);
    pa.setZ(i, pa.getZ(i) + t * t * 0.25);
  }
  geo.computeVertexNormals();
  geo.translate(0, height * 0.5, 0);
  return geo;
}

/**
 * Attach GPU per-instance wind sway via onBeforeCompile so every tree crown,
 * fern, grass tuft, palm frond, and hanging vine sways organically out of phase.
 */
function applyWindSwayShader(
  mat: THREE.MeshStandardMaterial,
  windUniforms: WindUniforms,
  cacheKey: string,
  swayScale: number,
  minHeight = 0.05,
  heightSpan = 3.0,
  invertHeight = false,
): void {
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniforms.uWindTime;
    shader.uniforms.uWindStrength = windUniforms.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec2 windCell = vec2(0.0);
          #ifdef USE_INSTANCING
            windCell = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
          #else
            windCell = vec2(modelMatrix[3][0], modelMatrix[3][2]);
          #endif
          float hNorm = clamp((position.y - (${minHeight.toFixed(3)})) / (${heightSpan.toFixed(3)}), 0.0, 1.0);
          ${invertHeight ? 'hNorm = 1.0 - hNorm;' : ''}
          float phase = windCell.x * 0.27 + windCell.y * 0.31 + position.x * 0.35;
          float freq = 1.35 + uWindStrength * 2.2;
          float amp = (${swayScale.toFixed(4)}) * (0.28 + uWindStrength * 1.45) * hNorm;
          transformed.x += sin(uWindTime * freq + phase) * amp;
          transformed.z += cos(uWindTime * freq * 0.82 + phase * 1.17) * amp * 0.72;
        }`,
      );
  };
}

export function buildWildWorld(
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): BuiltWorld {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const obstacles: WorldObstacle[] = [];
  const bushZones: BushZone[] = [];
  const sanctuaryNodes: SanctuaryNode[] = [];
  const monolithNodes: MonolithNode[] = [];
  const climbables: ClimbableSurface[] = [];
  const nests: NestNode[] = [];
  const cameraOccluders: THREE.Object3D[] = [];

  const windUniforms: WindUniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: 0.2 },
  };

  // =========================================================================
  // 1. SCULPTED MULTI-BIOME TERRAIN WITH RICH SOIL / MOSS / LEAF LITTER / BANK VARIATION
  // =========================================================================
  const terrainSize = WORLD_RADIUS * 2;
  const segments = 160;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const cJungle = new THREE.Color(BIOME_INFO.jungle.groundHex);
  const cJungleLush = new THREE.Color(0x3a6430);
  const cLeafLitter = new THREE.Color(0x4b4a2b);
  const cDarkSoil = new THREE.Color(0x3b3524);
  const cRiver = new THREE.Color(BIOME_INFO.riverlands.groundHex);
  const cSwamp = new THREE.Color(BIOME_INFO.swamp.groundHex);
  const cDesert = new THREE.Color(BIOME_INFO.desert.groundHex);
  const cMountain = new THREE.Color(BIOME_INFO.mountains.groundHex);
  const cBamboo = new THREE.Color(BIOME_INFO.bamboo_forest.groundHex);
  const cRedCanyon = new THREE.Color(BIOME_INFO.red_canyon.groundHex);
  const cRedStrata = new THREE.Color(0x7c341f);
  const cCaldera = new THREE.Color(BIOME_INFO.volcanic_caldera.groundHex);
  const cEmberAsh = new THREE.Color(0x8c3018);
  const cMangrove = new THREE.Color(BIOME_INFO.mangrove_lagoon.groundHex);
  const cSavanna = new THREE.Color(BIOME_INFO.savanna.groundHex);
  const cSavannaDry = new THREE.Color(0x8f7736);
  const cWetMud = new THREE.Color(0x3d3826);
  const cSandBank = new THREE.Color(0x7c7453);
  const cTrail = new THREE.Color(0x6d6447);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    const w = getBiomeWeights(x, z);
    tmpColor.setRGB(
      cJungle.r * w.jungle +
        cRiver.r * w.riverlands +
        cSwamp.r * w.swamp +
        cDesert.r * w.desert +
        cMountain.r * w.mountains +
        cBamboo.r * w.bamboo_forest +
        cRedCanyon.r * w.red_canyon +
        cCaldera.r * w.volcanic_caldera +
        cMangrove.r * w.mangrove_lagoon +
        cSavanna.r * w.savanna,
      cJungle.g * w.jungle +
        cRiver.g * w.riverlands +
        cSwamp.g * w.swamp +
        cDesert.g * w.desert +
        cMountain.g * w.mountains +
        cBamboo.g * w.bamboo_forest +
        cRedCanyon.g * w.red_canyon +
        cCaldera.g * w.volcanic_caldera +
        cMangrove.g * w.mangrove_lagoon +
        cSavanna.g * w.savanna,
      cJungle.b * w.jungle +
        cRiver.b * w.riverlands +
        cSwamp.b * w.swamp +
        cDesert.b * w.desert +
        cMountain.b * w.mountains +
        cBamboo.b * w.bamboo_forest +
        cRedCanyon.b * w.red_canyon +
        cCaldera.b * w.volcanic_caldera +
        cMangrove.b * w.mangrove_lagoon +
        cSavanna.b * w.savanna,
    );

    // Multi-frequency organic ground patches (lush moss, fallen leaf litter, dark humus soil)
    const patchA = Math.sin(x * 0.14 + Math.cos(z * 0.12) * 1.4) * Math.cos(z * 0.16);
    const patchB = Math.sin(x * 0.31 - z * 0.27) * 0.5 + Math.cos(x * 0.19 + z * 0.23) * 0.5;
    const lushWeight = w.jungle + w.riverlands + w.bamboo_forest;
    if (lushWeight > 0.35) {
      if (patchA > 0.15) {
        tmpColor.lerp(cJungleLush, Math.min(0.42, (patchA - 0.15) * 0.55) * lushWeight);
      } else if (patchA < -0.18) {
        tmpColor.lerp(cLeafLitter, Math.min(0.48, (-patchA - 0.18) * 0.62) * (w.jungle + w.swamp + w.bamboo_forest));
      }
      if (patchB < -0.35) {
        tmpColor.lerp(cDarkSoil, Math.min(0.36, (-patchB - 0.35) * 0.6));
      }
    }

    // Stratified terracotta bands in Crimson Badlands
    if (w.red_canyon > 0.25) {
      const strata = Math.sin(y * 2.1 + x * 0.04) * 0.5 + 0.5;
      tmpColor.lerp(cRedStrata, strata * 0.48 * w.red_canyon);
    }

    // Smoldering ember-ash fractures in Obsidian Caldera
    if (w.volcanic_caldera > 0.25 && patchB > 0.42) {
      const emberT = Math.min(1, (patchB - 0.42) * 2.2) * w.volcanic_caldera;
      tmpColor.lerp(cEmberAsh, emberT * 0.65);
    }

    // Sun-dappled dry grass patches in Golden Savanna
    if (w.savanna > 0.25 && patchA < -0.1) {
      tmpColor.lerp(cSavannaDry, Math.min(0.42, (-patchA - 0.1) * 0.6) * w.savanna);
    }

    // Sunlit natural dirt/pebble ceremonial trail down the jungle temple corridor
    if (Math.abs(x) < 6.2 && z < 14 && z > -36) {
      const wobbleEdge = Math.sin(z * 0.35) * 0.65;
      const trailBlend = Math.max(0, 1 - Math.abs(x - wobbleEdge) / 5.2) * 0.42;
      tmpColor.lerp(cTrail, trailBlend);
    }

    // Shoreline sandbank -> wet muddy riverbank -> deep riverbed transition
    if (y < WATER_LEVEL + 0.95 && y >= WATER_LEVEL + 0.18) {
      const bankT = 1 - (y - (WATER_LEVEL + 0.18)) / 0.77;
      tmpColor.lerp(cSandBank, bankT * 0.38);
    }
    if (y < WATER_LEVEL + 0.28) {
      const wetT = Math.max(0, Math.min(1, (WATER_LEVEL + 0.28 - y) / 1.15));
      tmpColor.lerp(cWetMud, wetT * 0.72);
    }

    // Rocky cliff outcrops on steep high canyon rim
    if (y > 7.4) {
      const rockT = Math.min(1, (y - 7.4) / 11.5);
      const rimColor =
        w.red_canyon > 0.35
          ? cRedStrata
          : w.volcanic_caldera > 0.35
            ? cCaldera
            : cMountain;
      tmpColor.lerp(rimColor, rockT * 0.85);
    }

    // Fine per-vertex micro-variation
    const grain = Math.sin(x * 0.43 + z * 0.17) * Math.cos(z * 0.39 - x * 0.13) * 0.045;
    colors[i * 3] = Math.min(1, Math.max(0, tmpColor.r + grain));
    colors[i * 3 + 1] = Math.min(1, Math.max(0, tmpColor.g + grain));
    colors[i * 3 + 2] = Math.min(1, Math.max(0, tmpColor.b + grain));
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainColorTex = createTerrainColorTexture(maxAnisotropy);
  const terrainBump = createTerrainBumpTexture(maxAnisotropy);
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: terrainColorTex,
    vertexColors: true,
    roughness: 0.91,
    metalness: 0.02,
    bumpMap: terrainBump,
    bumpScale: 0.26,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = !isSoftwareGl;
  group.add(terrainMesh);
  disposables.push(terrainGeo, terrainMat, terrainColorTex, terrainBump);

  // =========================================================================
  // 2. ANIMATED DEPTH-AWARE WATER SURFACE (WAVES, SHALLOW/DEEP TINT, SHORE FOAM, FRESNEL SKY)
  // =========================================================================
  const waterBump = createWaterBumpTexture(maxAnisotropy);
  const waterSpan = WORLD_RADIUS * 1.88;
  const waterSegs = 112;
  const waterGeo = new THREE.PlaneGeometry(waterSpan, waterSpan, waterSegs, waterSegs);
  waterGeo.rotateX(-Math.PI / 2);

  // Precompute terrain bed height at every water vertex for accurate zero-pass shoreline depth & foam!
  const wPos = waterGeo.attributes.position as THREE.BufferAttribute;
  const bedHeights = new Float32Array(wPos.count);
  for (let i = 0; i < wPos.count; i++) {
    bedHeights[i] = groundHeightAt(wPos.getX(i), wPos.getZ(i));
  }
  waterGeo.setAttribute('aBedY', new THREE.BufferAttribute(bedHeights, 1));

  const waterUniforms = {
    uWaterTime: { value: 0 },
    uWaterLevel: { value: WATER_LEVEL },
    uWind: { value: 0.2 },
    uSkyReflect: { value: new THREE.Color(0x9bcac4) },
  };

  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x2a767a,
    roughness: 0.14,
    metalness: 0.08,
    clearcoat: 0.88,
    clearcoatRoughness: 0.12,
    bumpMap: waterBump,
    bumpScale: 0.11,
    transparent: true,
    opacity: 0.88,
  });
  waterMat.customProgramCacheKey = () => 'wild-river-water-v2';
  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = waterUniforms.uWaterTime;
    shader.uniforms.uWaterLevel = waterUniforms.uWaterLevel;
    shader.uniforms.uWind = waterUniforms.uWind;
    shader.uniforms.uSkyReflect = waterUniforms.uSkyReflect;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aBedY;
        uniform float uWaterTime;
        uniform float uWaterLevel;
        uniform float uWind;
        varying float vWaterDepth;
        varying vec2 vWaterXZ;
        varying vec3 vWaterWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWaterDepth = max(0.0, uWaterLevel - aBedY);
        vWaterXZ = position.xz;
        float depthWaveMask = smoothstep(0.02, 0.55, vWaterDepth);
        float wAmp = (0.028 + uWind * 0.055) * depthWaveMask;
        float wave1 = sin(position.x * 0.42 + position.z * 0.26 + uWaterTime * 1.85);
        float wave2 = cos(position.z * 0.52 - position.x * 0.21 + uWaterTime * 1.45);
        transformed.y += (wave1 * 0.6 + wave2 * 0.4) * wAmp;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWaterTime;
        uniform vec3 uSkyReflect;
        varying float vWaterDepth;
        varying vec2 vWaterXZ;
        varying vec3 vWaterWorldPos;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float depthT = clamp(vWaterDepth / 2.2, 0.0, 1.0);
        vec3 shallowCol = vec3(0.24, 0.54, 0.49);
        vec3 deepCol = vec3(0.08, 0.28, 0.34);
        vec3 baseWater = mix(shallowCol, deepCol, smoothstep(0.0, 1.0, depthT));

        // Animated flowing caustic shimmer & gentle current streaks
        float shimmer = sin(vWaterXZ.x * 1.15 + uWaterTime * 1.7 + sin(vWaterXZ.y * 0.85 - uWaterTime * 1.2)) * 0.5 + 0.5;
        baseWater += vec3(0.03, 0.07, 0.06) * shimmer * (1.0 - depthT * 0.45);

        // Soft shoreline foam & ripple edge where water meets muddy/sandy banks
        float edgeWave = sin(vWaterXZ.x * 1.6 + vWaterXZ.y * 1.3 - uWaterTime * 2.3) * 0.055;
        float foamBand = (1.0 - smoothstep(0.02, 0.32 + edgeWave, vWaterDepth)) * smoothstep(0.0, 0.05, vWaterDepth);
        baseWater = mix(baseWater, vec3(0.76, 0.89, 0.87), foamBand * 0.55);

        // Subtle Fresnel sky reflection at grazing viewing angles
        vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
        float fresnel = pow(1.0 - max(0.0, viewDirW.y), 2.8);
        baseWater = mix(baseWater, uSkyReflect * 0.92, clamp(fresnel * 0.48, 0.0, 0.52));

        diffuseColor.rgb = baseWater;
        diffuseColor.a = mix(0.46, 0.91, smoothstep(0.0, 0.85, depthT)) + foamBand * 0.14;`,
      );
  };

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = !isSoftwareGl;
  group.add(waterMesh);
  disposables.push(waterGeo, waterMat, waterBump);

  // =========================================================================
  // 3. WATERFALL CASCADE & STONE MATERIALS
  // =========================================================================
  const wfX = getRiverCenterX(-76);
  const wfZ = -76;
  const wfGroup = new THREE.Group();
  const stoneTex = createStoneTexture(maxAnisotropy);
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: stoneTex.map,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.2,
    roughness: 0.86,
    metalness: 0.04,
  });
  const cliffRockMat = new THREE.MeshStandardMaterial({
    color: 0x5c6159,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.26,
    roughness: 0.92,
    metalness: 0.04,
  });
  disposables.push(stoneTex.map, stoneTex.bumpMap, stoneMat, cliffRockMat);

  const wfGeo = new THREE.PlaneGeometry(8.8, 14.5, 4, 8);
  const wfMat = new THREE.MeshStandardMaterial({
    color: 0xc2ebef,
    emissive: 0x265f68,
    emissiveIntensity: 0.38,
    roughness: 0.16,
    metalness: 0.05,
    bumpMap: waterBump,
    bumpScale: 0.18,
    transparent: true,
    opacity: 0.84,
    side: THREE.DoubleSide,
  });
  const waterfallMesh = new THREE.Mesh(wfGeo, wfMat);
  waterfallMesh.position.set(wfX, 5.5, wfZ);
  waterfallMesh.rotation.x = 0.18;
  group.add(waterfallMesh);
  disposables.push(wfGeo, wfMat);

  // Waterfall plunge pool mist foam ring at base
  const wfFoamGeo = new THREE.CircleGeometry(5.6, 18);
  wfFoamGeo.rotateX(-Math.PI / 2);
  const wfFoamMat = new THREE.MeshBasicMaterial({
    color: 0xd8f2f2,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const wfFoamMesh = new THREE.Mesh(wfFoamGeo, wfFoamMat);
  wfFoamMesh.position.set(wfX, WATER_LEVEL + 0.06, wfZ + 2.2);
  group.add(wfFoamMesh);
  disposables.push(wfFoamGeo, wfFoamMat);

  // Twin waterfall framing cliff boulders
  const cliffBoxGeo = new THREE.DodecahedronGeometry(6.2, 1);
  const leftCliff = new THREE.Mesh(cliffBoxGeo, cliffRockMat);
  leftCliff.position.set(wfX - 7.5, 4.8, wfZ - 1);
  leftCliff.scale.set(1.2, 1.5, 1.0);
  const rightCliff = new THREE.Mesh(cliffBoxGeo, cliffRockMat);
  rightCliff.position.set(wfX + 7.5, 5.2, wfZ - 1.5);
  rightCliff.scale.set(1.25, 1.6, 1.0);
  wfGroup.add(leftCliff, rightCliff);
  group.add(wfGroup);
  disposables.push(cliffBoxGeo);

  // =========================================================================
  // 4. ICONIC SPAWN VISTA LANDMARK: ANCIENT MOSSY JUNGLE TEMPLE ARCHWAY
  // =========================================================================
  const templeArch = buildTempleArchway(stoneMat, isSoftwareGl);
  const archY = groundHeightAt(0, -21);
  templeArch.position.set(0, archY - 0.15, -21);
  group.add(templeArch);
  cameraOccluders.push(templeArch);
  obstacles.push({ x: -4.4, z: -21, radius: 1.45 });
  obstacles.push({ x: 4.4, z: -21, radius: 1.45 });

  const archBaseY = archY - 0.15;
  const leftPillarClimb: BoxClimbSurface = {
    id: 'temple_pillar_left',
    shape: 'box',
    kind: 'ruin',
    label: 'Temple Arch Pillar',
    cx: -4.4,
    cy: archBaseY + 3.8,
    cz: -21,
    hx: 0.92,
    hy: 3.7,
    hz: 0.92,
    rotY: 0,
    junctions: [{ atS: 1, targetId: 'temple_lintel', targetT: 0 }],
  };
  const rightPillarClimb: BoxClimbSurface = {
    id: 'temple_pillar_right',
    shape: 'box',
    kind: 'ruin',
    label: 'Temple Arch Pillar',
    cx: 4.4,
    cy: archBaseY + 3.8,
    cz: -21,
    hx: 0.92,
    hy: 3.7,
    hz: 0.92,
    rotY: 0,
    junctions: [{ atS: 1, targetId: 'temple_lintel', targetT: 1 }],
  };
  const templeLintelClimb: BoxClimbSurface = {
    id: 'temple_lintel',
    shape: 'box',
    kind: 'ruin',
    label: 'Ancient Temple Lintel',
    cx: 0,
    cy: archBaseY + 8.05,
    cz: -21,
    hx: 5.8,
    hy: 0.72,
    hz: 1.12,
    rotY: 0,
    junctions: [
      { atS: 0, targetId: 'temple_pillar_left', targetT: 1 },
      { atS: 1, targetId: 'temple_pillar_right', targetT: 1 },
    ],
  };
  climbables.push(leftPillarClimb, rightPillarClimb, templeLintelClimb);

  // Secondary ruined columns flanking the ceremonial path
  const colPositions: Array<[number, number, number]> = [
    [-7.6, -10, 4.2],
    [7.8, -11, 3.3],
    [-8.2, -30, 3.8],
    [8.2, -29, 4.6],
  ];
  const colGeo = new THREE.CylinderGeometry(0.68, 0.82, 1, 10);
  const capGeo = new THREE.BoxGeometry(1.9, 0.42, 1.9);
  disposables.push(colGeo, capGeo);
  colPositions.forEach(([cx, cz, ch], idx) => {
    const cg = new THREE.Group();
    const base = new THREE.Mesh(capGeo, stoneMat);
    base.position.y = 0.21;
    const shaft = new THREE.Mesh(colGeo, stoneMat);
    shaft.scale.y = ch;
    shaft.position.y = 0.42 + ch * 0.5;
    shaft.castShadow = !isSoftwareGl;
    shaft.receiveShadow = !isSoftwareGl;
    cg.add(base, shaft);
    if (ch > 3.9) {
      const cap = new THREE.Mesh(capGeo, stoneMat);
      cap.position.y = 0.42 + ch + 0.18;
      cg.add(cap);
    }
    const colBaseY = groundHeightAt(cx, cz) - 0.12;
    cg.position.set(cx, colBaseY, cz);
    group.add(cg);
    cameraOccluders.push(cg);
    obstacles.push({ x: cx, z: cz, radius: 1.05 });

    const colClimb: CylinderClimbSurface = {
      id: `ruin_column_${idx}`,
      shape: 'cylinder',
      kind: 'ruin',
      label: 'Ruined Stone Column',
      x: cx,
      baseY: colBaseY,
      z: cz,
      height: ch + 0.6,
      bottomRadius: 0.84,
      topRadius: 0.72,
      junctions: [],
    };
    climbables.push(colClimb);
  });

  // =========================================================================
  // 5. THREE HIDDEN CAVE SANCTUARIES
  // =========================================================================
  const sanctuaryCrystalMat = new THREE.MeshStandardMaterial({
    color: 0x6ef0b4,
    emissive: 0x269968,
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.35,
  });
  const grottoArchGeo = new THREE.TorusGeometry(3.8, 1.35, 8, 14, Math.PI);
  const pedestalGeo = new THREE.CylinderGeometry(0.75, 1.05, 1.1, 8);
  const crystalGeo = new THREE.OctahedronGeometry(0.68, 0);
  disposables.push(sanctuaryCrystalMat, grottoArchGeo, pedestalGeo, crystalGeo);

  const beamGeo = new THREE.CylinderGeometry(0.42, 0.95, 58, 10, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x5ef5c8,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(beamGeo, beamMat);

  for (const s of SANCTUARIES) {
    const sg = new THREE.Group();
    const sy = groundHeightAt(s.x, s.z);
    sg.position.set(s.x, sy - 0.1, s.z);

    const arch = new THREE.Mesh(grottoArchGeo, s.biome === 'jungle' ? stoneMat : cliffRockMat);
    arch.position.set(0, 0.2, -1.6);
    arch.scale.set(1.15, 1.05, 1.4);
    arch.castShadow = !isSoftwareGl;
    sg.add(arch);

    const backWall = new THREE.Mesh(grottoArchGeo, cliffRockMat);
    backWall.position.set(0, -0.3, -3.2);
    backWall.scale.set(1.05, 0.9, 1.2);
    sg.add(backWall);

    const pedestal = new THREE.Mesh(pedestalGeo, stoneMat);
    pedestal.position.set(0, 0.55, 0);
    sg.add(pedestal);

    const crystal = new THREE.Mesh(crystalGeo, sanctuaryCrystalMat.clone());
    crystal.position.set(0, 2.05, 0);
    crystal.scale.set(0.85, 1.45, 0.85);
    sg.add(crystal);

    const beamMesh = new THREE.Mesh(beamGeo, beamMat);
    beamMesh.position.set(0, 30.2, 0);
    beamMesh.visible = false;
    sg.add(beamMesh);

    group.add(sg);
    cameraOccluders.push(sg);
    sanctuaryNodes.push({ id: s.id, crystalMesh: crystal, beamMesh, baseY: 2.05 });
    bushZones.push({ x: s.x, z: s.z - 1.2, radius: 4.5 });
  }

  // =========================================================================
  // 5B. FIVE ANCIENT SERPENT LORE MONOLITHS (ONE PER BIOME)
  // =========================================================================
  const monolithPlinthGeo = new THREE.CylinderGeometry(1.15, 1.42, 0.55, 6);
  const monolithShaftGeo = new THREE.CylinderGeometry(0.46, 0.72, 3.6, 6);
  const monolithCapGeo = new THREE.ConeGeometry(0.48, 0.85, 6);
  const monolithRuneGeo = new THREE.TorusGeometry(0.66, 0.065, 6, 16);
  const monolithHaloGeo = new THREE.RingGeometry(1.35, 1.68, 24);
  monolithHaloGeo.rotateX(-Math.PI / 2);
  const monolithHaloMat = new THREE.MeshBasicMaterial({
    color: 0x5ef5e8,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposables.push(
    monolithPlinthGeo,
    monolithShaftGeo,
    monolithCapGeo,
    monolithRuneGeo,
    monolithHaloGeo,
    monolithHaloMat,
  );

  for (const m of LORE_MONOLITHS) {
    const mg = new THREE.Group();
    const my = groundHeightAt(m.x, m.z);
    mg.position.set(m.x, my - 0.12, m.z);

    const plinth = new THREE.Mesh(monolithPlinthGeo, stoneMat);
    plinth.position.y = 0.28;
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = !isSoftwareGl;

    const shaft = new THREE.Mesh(monolithShaftGeo, m.biome === 'desert' ? stoneMat : cliffRockMat);
    shaft.position.y = 2.3;
    shaft.castShadow = !isSoftwareGl;
    shaft.receiveShadow = !isSoftwareGl;

    const cap = new THREE.Mesh(monolithCapGeo, stoneMat);
    cap.position.y = 4.5;
    cap.castShadow = !isSoftwareGl;

    const runeMat = new THREE.MeshStandardMaterial({
      color: 0x7df7e8,
      emissive: 0x26bfa8,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.45,
    });
    disposables.push(runeMat);

    const runeMesh = new THREE.Mesh(monolithRuneGeo, runeMat);
    runeMesh.position.y = 2.65;
    runeMesh.rotation.x = Math.PI / 2;

    const haloRing = new THREE.Mesh(monolithHaloGeo, monolithHaloMat);
    haloRing.position.y = 0.18;

    mg.add(plinth, shaft, cap, runeMesh, haloRing);
    group.add(mg);
    cameraOccluders.push(mg);
    obstacles.push({ x: m.x, z: m.z, radius: 1.22 });
    monolithNodes.push({
      id: m.id,
      x: m.x,
      y: my,
      z: m.z,
      runeMesh,
      runeMat,
      haloRing,
      baseY: 2.65,
    });
  }

  // =========================================================================
  // 6. DIVERSE MULTI-SPECIES TREES, ARCHED PALMS, FERNS, GRASS, FALLEN LOGS & BOULDERS
  // =========================================================================
  const seed = { s: 1337 };
  const emergentTrees: Array<{ x: number; y: number; z: number; scale: number; biome: string }> = [];
  const banyanTrees: Array<{ x: number; y: number; z: number; scale: number; biome: string }> = [];
  const palmPositions: Array<{ x: number; y: number; z: number; scale: number; biome: string }> = [];
  const bambooPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const acaciaPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const mesaPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const obsidianPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const mangrovePositions: Array<{ x: number; y: number; z: number; scale: number }> = [];
  const bushPositions: Array<{ x: number; y: number; z: number; scale: number; biome: string }> = [];
  const rockPositions: Array<{ x: number; y: number; z: number; scale: number; biome: string }> = [];

  const isNearDesertOasis = (x: number, z: number): boolean =>
    Math.hypot(x + 54, z + 38) < 23 || Math.hypot(x + 118, z + 32) < 26;

  // Scatter diverse tree species & biome landmarks across all 10 interconnected ecosystems
  for (let i = 0; i < 640; i++) {
    const angle = seededRand(seed) * Math.PI * 2;
    const r = 9.5 + Math.sqrt(seededRand(seed)) * (PLAYABLE_RADIUS + 26);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (isSpawnVistaCorridor(x, z)) continue;
    const biome = getBiomeAt(x, z);
    const inWater = isPointInWater(x, z);
    const y = groundHeightAt(x, z);

    // Mangrove stilt-root trees thrive right in shallow tidal lagoon water & coastal mudflats!
    if (biome === 'mangrove_lagoon') {
      if (y < WATER_LEVEL - 1.15) continue;
      if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + 3.4)) continue;
      const scale = 0.85 + seededRand(seed) * 0.65;
      mangrovePositions.push({ x, y, z, scale });
      if (r < PLAYABLE_RADIUS) obstacles.push({ x, z, radius: 0.85 * scale });
      continue;
    }

    if (inWater) continue;
    if (obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + 3.1)) continue;

    if (biome === 'desert') {
      if (isNearDesertOasis(x, z) || seededRand(seed) < 0.14) {
        palmPositions.push({ x, y, z, scale: 0.88 + seededRand(seed) * 0.45, biome });
        obstacles.push({ x, z, radius: 0.68 });
      }
      continue;
    }

    if (biome === 'bamboo_forest') {
      const scale = 0.9 + seededRand(seed) * 0.58;
      bambooPositions.push({ x, y, z, scale });
      if (r < PLAYABLE_RADIUS) obstacles.push({ x, z, radius: 0.65 * scale });
      continue;
    }

    if (biome === 'savanna') {
      if (seededRand(seed) < 0.56) {
        const scale = 0.9 + seededRand(seed) * 0.62;
        acaciaPositions.push({ x, y, z, scale });
        if (r < PLAYABLE_RADIUS) obstacles.push({ x, z, radius: 0.72 * scale });
      }
      continue;
    }

    if (biome === 'red_canyon') {
      if (seededRand(seed) < 0.62) {
        const scale = 0.95 + seededRand(seed) * 1.05;
        mesaPositions.push({ x, y, z, scale });
        if (r < PLAYABLE_RADIUS) obstacles.push({ x, z, radius: 1.45 * scale });
      }
      continue;
    }

    if (biome === 'volcanic_caldera') {
      if (seededRand(seed) < 0.65) {
        const scale = 0.95 + seededRand(seed) * 1.1;
        obsidianPositions.push({ x, y, z, scale });
        if (r < PLAYABLE_RADIUS) obstacles.push({ x, z, radius: 1.25 * scale });
      }
      continue;
    }

    if (biome === 'mountains' && seededRand(seed) < 0.52) continue;

    const speciesRoll = seededRand(seed);
    if ((biome === 'jungle' || biome === 'riverlands') && speciesRoll < 0.2) {
      // Slender understory tropical rainforest palm
      const scale = 0.78 + seededRand(seed) * 0.5;
      palmPositions.push({ x, y, z, scale, biome });
      if (r < PLAYABLE_RADIUS) obstacles.push({ x, z, radius: 0.46 * scale });
    } else if (speciesRoll < 0.62) {
      // Tall Buttressed Rainforest Emergent
      const scale = 0.88 + seededRand(seed) * 0.68;
      emergentTrees.push({ x, y, z, scale, biome });
      if (r < PLAYABLE_RADIUS) obstacles.push({ x, z, radius: 0.85 * scale });
    } else {
      // Broad Layered Tropical Banyan / Fig
      const scale = 0.82 + seededRand(seed) * 0.58;
      banyanTrees.push({ x, y, z, scale, biome });
      if (r < PLAYABLE_RADIUS) obstacles.push({ x, z, radius: 0.74 * scale });
    }
  }

  // Scatter stealth bushes across all vegetated biomes
  for (let i = 0; i < 330; i++) {
    const angle = seededRand(seed) * Math.PI * 2;
    const r = 6 + Math.sqrt(seededRand(seed)) * (PLAYABLE_RADIUS - 3);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.abs(x) < 4.5 && z < 12 && z > -24) continue;
    if (isPointInWater(x, z)) continue;
    const biome = getBiomeAt(x, z);
    if (biome === 'desert' && !isNearDesertOasis(x, z)) continue;
    if ((biome === 'volcanic_caldera' || biome === 'red_canyon') && seededRand(seed) < 0.75) continue;
    const y = groundHeightAt(x, z);
    const scale = 0.85 + seededRand(seed) * 0.6;
    bushPositions.push({ x, y, z, scale, biome });
    bushZones.push({ x, z, radius: 1.85 * scale });
  }

  // Scatter natural boulders, terracotta outcrops & basalt rocks
  for (let i = 0; i < 270; i++) {
    const angle = seededRand(seed) * Math.PI * 2;
    const r = 11 + Math.sqrt(seededRand(seed)) * (PLAYABLE_RADIUS + 20);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (isSpawnVistaCorridor(x, z)) continue;
    const biome = getBiomeAt(x, z);
    const y = groundHeightAt(x, z);
    if (y < WATER_LEVEL - 0.6) continue;
    const isRocky =
      biome === 'mountains' ||
      biome === 'desert' ||
      biome === 'red_canyon' ||
      biome === 'volcanic_caldera';
    const scale = (isRocky ? 1.15 : 0.75) + seededRand(seed) * 1.15;
    rockPositions.push({ x, y, z, scale, biome });
    if (r < PLAYABLE_RADIUS && scale > 0.95) {
      obstacles.push({ x, z, radius: 1.15 * scale });
    }
  }

  // Shared high-detail bark & tropical leaf textures + GPU wind-swaying materials
  const barkTex = createBarkTexture(maxAnisotropy);
  const leafTex = createLeafCanopyTexture(maxAnisotropy);

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0xc2b29b,
    map: barkTex.map,
    bumpMap: barkTex.bumpMap,
    bumpScale: 0.28,
    roughness: 0.92,
    metalness: 0.02,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafTex.map,
    bumpMap: leafTex.bumpMap,
    bumpScale: 0.3,
    roughness: 0.82,
    metalness: 0.01,
  });
  const canopyTopMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafTex.map,
    bumpMap: leafTex.bumpMap,
    bumpScale: 0.26,
    roughness: 0.76,
    metalness: 0.01,
  });
  const vineMat = new THREE.MeshStandardMaterial({
    color: 0x3b6332,
    roughness: 0.86,
    metalness: 0.01,
  });

  applyWindSwayShader(canopyMat, windUniforms, 'wind-canopy-low-v1', 0.16, 3.8, 3.4, false);
  applyWindSwayShader(canopyTopMat, windUniforms, 'wind-canopy-top-v1', 0.23, 4.5, 3.8, false);
  applyWindSwayShader(vineMat, windUniforms, 'wind-vines-v1', 0.26, 2.0, 3.2, true);
  disposables.push(barkTex.map, barkTex.bumpMap, leafTex.map, leafTex.bumpMap, trunkMat, canopyMat, canopyTopMat, vineMat);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  // --- ARCHETYPE A: TALL BUTTRESSED RAINFOREST EMERGENT TREES (3 canopy tiers + hanging liana vines) ---
  const emergentTrunkGeo = createButtressedTrunkGeo(6.4, 0.24, 0.66);
  const emCanopyLowGeo = createOrganicCanopyGeo(2.75, 1.34, 0.56, 1.28, 0.4);
  emCanopyLowGeo.translate(0, 5.9, 0);
  const emCanopyMidGeo = createOrganicCanopyGeo(2.2, 1.24, 0.6, 1.18, 1.9);
  emCanopyMidGeo.translate(0.75, 7.15, -0.45);
  const emCanopyCrownGeo = createOrganicCanopyGeo(1.65, 1.15, 0.64, 1.12, 3.1);
  emCanopyCrownGeo.translate(-0.52, 8.2, 0.35);
  const hangingVinesGeo = createHangingVinesGeo();

  const emTrunkInst = new THREE.InstancedMesh(emergentTrunkGeo, trunkMat, emergentTrees.length);
  const emCanopyLowInst = new THREE.InstancedMesh(emCanopyLowGeo, canopyMat, emergentTrees.length);
  const emCanopyMidInst = new THREE.InstancedMesh(emCanopyMidGeo, canopyTopMat, emergentTrees.length);
  const emCanopyCrownInst = new THREE.InstancedMesh(emCanopyCrownGeo, canopyTopMat, emergentTrees.length);
  const emVinesInst = new THREE.InstancedMesh(hangingVinesGeo, vineMat, emergentTrees.length);

  emTrunkInst.castShadow = !isSoftwareGl;
  emCanopyLowInst.castShadow = !isSoftwareGl;
  emCanopyLowInst.receiveShadow = !isSoftwareGl;
  emCanopyLowInst.frustumCulled = false;
  emCanopyMidInst.frustumCulled = false;
  emCanopyCrownInst.frustumCulled = false;
  emVinesInst.frustumCulled = false;

  emergentTrees.forEach((t, i) => {
    const yScale = t.scale * (0.94 + seededRand(seed) * 0.26);
    dummy.position.set(t.x, t.y - 0.18, t.z);
    dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, (seededRand(seed) - 0.5) * 0.05);
    dummy.scale.set(t.scale, yScale, t.scale);
    dummy.updateMatrix();
    emTrunkInst.setMatrixAt(i, dummy.matrix);
    emCanopyLowInst.setMatrixAt(i, dummy.matrix);
    emCanopyMidInst.setMatrixAt(i, dummy.matrix);
    emCanopyCrownInst.setMatrixAt(i, dummy.matrix);
    emVinesInst.setMatrixAt(i, dummy.matrix);

    if (t.biome === 'swamp') {
      tint.setHex(0x2c4729).offsetHSL(0, 0, (seededRand(seed) - 0.5) * 0.06);
    } else if (t.biome === 'mountains') {
      tint.setHex(0x274435).offsetHSL(0, 0, (seededRand(seed) - 0.5) * 0.05);
    } else {
      tint.setHex(0x285c29).offsetHSL((seededRand(seed) - 0.5) * 0.045, 0.06, (seededRand(seed) - 0.5) * 0.07);
    }
    emCanopyLowInst.setColorAt(i, tint);
    tint.offsetHSL(0.018, 0.04, 0.07);
    emCanopyMidInst.setColorAt(i, tint);
    tint.offsetHSL(0.014, 0.03, 0.07);
    emCanopyCrownInst.setColorAt(i, tint);

    if (Math.hypot(t.x, t.z) <= PLAYABLE_RADIUS + 2) {
      const tr: CylinderClimbSurface = {
        id: `forest_tree_em_${i}`,
        shape: 'cylinder',
        kind: t.scale >= 1.2 ? 'trunk' : 'small_tree',
        label: t.scale >= 1.2 ? 'Emergent Rainforest Trunk' : 'Jungle Tree Trunk',
        x: t.x,
        baseY: t.y - 0.18,
        z: t.z,
        height: 6.1 * yScale,
        bottomRadius: 0.64 * t.scale,
        topRadius: 0.28 * t.scale,
        junctions: [],
      };
      climbables.push(tr);
    }
  });
  emTrunkInst.instanceMatrix.needsUpdate = true;
  emCanopyLowInst.instanceMatrix.needsUpdate = true;
  emCanopyMidInst.instanceMatrix.needsUpdate = true;
  emCanopyCrownInst.instanceMatrix.needsUpdate = true;
  emVinesInst.instanceMatrix.needsUpdate = true;
  if (emCanopyLowInst.instanceColor) emCanopyLowInst.instanceColor.needsUpdate = true;
  if (emCanopyMidInst.instanceColor) emCanopyMidInst.instanceColor.needsUpdate = true;
  if (emCanopyCrownInst.instanceColor) emCanopyCrownInst.instanceColor.needsUpdate = true;
  emTrunkInst.computeBoundingSphere();

  group.add(emTrunkInst, emCanopyLowInst, emCanopyMidInst, emCanopyCrownInst, emVinesInst);
  disposables.push(emergentTrunkGeo, emCanopyLowGeo, emCanopyMidGeo, emCanopyCrownGeo, hangingVinesGeo);

  // --- ARCHETYPE B: BROAD TROPICAL BANYAN / FIG TREES (wide spreading umbrella canopy) ---
  const banyanTrunkGeo = createButtressedTrunkGeo(4.8, 0.30, 0.60);
  const banyanLowGeo = createOrganicCanopyGeo(2.85, 1.48, 0.48, 1.42, 2.4);
  banyanLowGeo.translate(0, 4.7, 0);
  const banyanTopGeo = createOrganicCanopyGeo(2.0, 1.32, 0.52, 1.26, 4.1);
  banyanTopGeo.translate(-0.65, 5.75, 0.55);

  const banyanTrunkInst = new THREE.InstancedMesh(banyanTrunkGeo, trunkMat, banyanTrees.length);
  const banyanLowInst = new THREE.InstancedMesh(banyanLowGeo, canopyMat, banyanTrees.length);
  const banyanTopInst = new THREE.InstancedMesh(banyanTopGeo, canopyTopMat, banyanTrees.length);
  banyanTrunkInst.castShadow = !isSoftwareGl;
  banyanLowInst.castShadow = !isSoftwareGl;
  banyanLowInst.receiveShadow = !isSoftwareGl;
  banyanLowInst.frustumCulled = false;
  banyanTopInst.frustumCulled = false;

  banyanTrees.forEach((t, i) => {
    const yScale = t.scale * (0.86 + seededRand(seed) * 0.24);
    dummy.position.set(t.x, t.y - 0.16, t.z);
    dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, (seededRand(seed) - 0.5) * 0.08);
    dummy.scale.set(t.scale * 1.08, yScale, t.scale * 1.08);
    dummy.updateMatrix();
    banyanTrunkInst.setMatrixAt(i, dummy.matrix);
    banyanLowInst.setMatrixAt(i, dummy.matrix);
    banyanTopInst.setMatrixAt(i, dummy.matrix);

    if (t.biome === 'swamp') {
      tint.setHex(0x314a2b);
    } else if (t.biome === 'mountains') {
      tint.setHex(0x2e4a38);
    } else {
      tint.setHex(0x32692c).offsetHSL((seededRand(seed) - 0.5) * 0.04, 0.04, (seededRand(seed) - 0.5) * 0.07);
    }
    banyanLowInst.setColorAt(i, tint);
    tint.offsetHSL(0.02, 0.05, 0.09);
    banyanTopInst.setColorAt(i, tint);

    if (Math.hypot(t.x, t.z) <= PLAYABLE_RADIUS + 2) {
      const tr: CylinderClimbSurface = {
        id: `forest_tree_ban_${i}`,
        shape: 'cylinder',
        kind: t.scale >= 1.15 ? 'trunk' : 'small_tree',
        label: 'Broad Banyan Trunk',
        x: t.x,
        baseY: t.y - 0.16,
        z: t.z,
        height: 4.7 * yScale,
        bottomRadius: 0.62 * t.scale,
        topRadius: 0.32 * t.scale,
        junctions: [],
      };
      climbables.push(tr);
    }
  });
  banyanTrunkInst.instanceMatrix.needsUpdate = true;
  banyanLowInst.instanceMatrix.needsUpdate = true;
  banyanTopInst.instanceMatrix.needsUpdate = true;
  if (banyanLowInst.instanceColor) banyanLowInst.instanceColor.needsUpdate = true;
  if (banyanTopInst.instanceColor) banyanTopInst.instanceColor.needsUpdate = true;
  banyanTrunkInst.computeBoundingSphere();

  group.add(banyanTrunkInst, banyanLowInst, banyanTopInst);
  disposables.push(banyanTrunkGeo, banyanLowGeo, banyanTopGeo);

  // --- HERO CLIMBABLE STRUCTURES (Kapok Trees, Fallen Mossy Trees, Ruin Walls, Watchtowers) ---
  const heroClimbables = buildClimbableStructures(trunkMat, canopyMat, stoneMat, isSoftwareGl);
  group.add(heroClimbables.group);
  climbables.push(...heroClimbables.climbables);
  nests.push(...heroClimbables.nests);
  obstacles.push(...heroClimbables.obstacles);
  cameraOccluders.push(...heroClimbables.cameraOccluders);
  disposables.push(heroClimbables);

  // --- ARCHETYPE C: CURVED RAINFOREST & OASIS PALMS (REAL ARCHED 8-FROND CROWNS!) ---
  const palmCrownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafTex.map,
    roughness: 0.68,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  applyWindSwayShader(palmCrownMat, windUniforms, 'wind-palm-fronds-v1', 0.24, 4.4, 2.0, false);
  disposables.push(palmCrownMat);

  if (palmPositions.length > 0) {
    const palmTrunkGeo = createCurvedPalmTrunkGeo(5.6);
    const palmCrownGeo = createPalmCrownGeo();
    palmCrownGeo.translate(0.5, 5.5, 0.22);
    const palmTrunkMat = new THREE.MeshStandardMaterial({
      color: 0xa68964,
      map: barkTex.map,
      bumpMap: barkTex.bumpMap,
      bumpScale: 0.24,
      roughness: 0.9,
    });

    const palmTrunkInst = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmPositions.length);
    const palmCrownInst = new THREE.InstancedMesh(palmCrownGeo, palmCrownMat, palmPositions.length);
    palmTrunkInst.castShadow = !isSoftwareGl;
    palmCrownInst.castShadow = !isSoftwareGl;
    palmCrownInst.frustumCulled = false;

    palmPositions.forEach((p, i) => {
      dummy.position.set(p.x, p.y - 0.12, p.z);
      dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      palmTrunkInst.setMatrixAt(i, dummy.matrix);
      palmCrownInst.setMatrixAt(i, dummy.matrix);

      if (p.biome === 'desert') {
        tint.setHex(0x527d38).offsetHSL(0, 0, (seededRand(seed) - 0.5) * 0.06);
      } else {
        tint.setHex(0x3a7c32).offsetHSL((seededRand(seed) - 0.5) * 0.03, 0.06, (seededRand(seed) - 0.5) * 0.07);
      }
      palmCrownInst.setColorAt(i, tint);

      if (Math.hypot(p.x, p.z) <= PLAYABLE_RADIUS + 2) {
        climbables.push({
          id: `palm_trunk_${i}`,
          shape: 'cylinder',
          kind: 'small_tree',
          label: p.biome === 'desert' ? 'Oasis Palm Trunk' : 'Rainforest Palm Trunk',
          x: p.x,
          baseY: p.y - 0.12,
          z: p.z,
          height: 5.2 * p.scale,
          bottomRadius: 0.32 * p.scale,
          topRadius: 0.17 * p.scale,
          junctions: [],
        });
      }
    });
    palmTrunkInst.instanceMatrix.needsUpdate = true;
    palmCrownInst.instanceMatrix.needsUpdate = true;
    if (palmCrownInst.instanceColor) palmCrownInst.instanceColor.needsUpdate = true;
    palmTrunkInst.computeBoundingSphere();
    group.add(palmTrunkInst, palmCrownInst);
    disposables.push(palmTrunkGeo, palmCrownGeo, palmTrunkMat);
  }

  // --- ARCHETYPE D: JADE BAMBOO GROVE CULM CLUSTERS (Tall emerald stalks + feathery bamboo crowns) ---
  if (bambooPositions.length > 0) {
    const culmParts: THREE.BufferGeometry[] = [];
    const offsets: Array<[number, number, number, number]> = [
      [0, 0, 8.2, 0.17],
      [0.42, 0.24, 7.2, 0.14],
      [-0.36, 0.30, 6.6, 0.13],
      [0.14, -0.40, 7.6, 0.15],
    ];
    for (const [ox, oz, h, rad] of offsets) {
      const stalk = new THREE.CylinderGeometry(rad * 0.72, rad, h, 7);
      stalk.translate(ox, h * 0.5, oz);
      culmParts.push(stalk);
    }
    const bambooCulmGeo = mergeSimpleGeometries(culmParts);
    for (const p of culmParts) p.dispose();

    const bambooCrownGeo = createOrganicCanopyGeo(1.75, 1.38, 0.42, 1.32, 5.2);
    bambooCrownGeo.translate(0.08, 7.45, 0.05);

    const bambooMat = new THREE.MeshStandardMaterial({
      color: 0x628c3c,
      roughness: 0.46,
      metalness: 0.06,
    });
    const bambooTrunkInst = new THREE.InstancedMesh(bambooCulmGeo, bambooMat, bambooPositions.length);
    const bambooCrownInst = new THREE.InstancedMesh(bambooCrownGeo, canopyTopMat, bambooPositions.length);
    bambooTrunkInst.castShadow = !isSoftwareGl;
    bambooCrownInst.frustumCulled = false;

    bambooPositions.forEach((b, i) => {
      const yScale = b.scale * (0.95 + seededRand(seed) * 0.35);
      dummy.position.set(b.x, b.y - 0.15, b.z);
      dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, (seededRand(seed) - 0.5) * 0.04);
      dummy.scale.set(b.scale, yScale, b.scale);
      dummy.updateMatrix();
      bambooTrunkInst.setMatrixAt(i, dummy.matrix);
      bambooCrownInst.setMatrixAt(i, dummy.matrix);

      tint.setHex(0x4d8a3b).offsetHSL((seededRand(seed) - 0.5) * 0.04, 0.06, (seededRand(seed) - 0.5) * 0.08);
      bambooCrownInst.setColorAt(i, tint);

      if (Math.hypot(b.x, b.z) <= PLAYABLE_RADIUS + 2) {
        climbables.push({
          id: `bamboo_culm_${i}`,
          shape: 'cylinder',
          kind: 'small_tree',
          label: 'Giant Bamboo Cluster',
          x: b.x,
          baseY: b.y - 0.15,
          z: b.z,
          height: 6.8 * yScale,
          bottomRadius: 0.56 * b.scale,
          topRadius: 0.34 * b.scale,
          junctions: [],
        });
      }
    });
    bambooTrunkInst.instanceMatrix.needsUpdate = true;
    bambooCrownInst.instanceMatrix.needsUpdate = true;
    if (bambooCrownInst.instanceColor) bambooCrownInst.instanceColor.needsUpdate = true;
    bambooTrunkInst.computeBoundingSphere();
    group.add(bambooTrunkInst, bambooCrownInst);
    disposables.push(bambooCulmGeo, bambooCrownGeo, bambooMat);
  }

  // --- ARCHETYPE E: GOLDEN SAVANNA FLAT-TOPPED ACACIA TREES ---
  if (acaciaPositions.length > 0) {
    const acaciaParts: THREE.BufferGeometry[] = [];
    const mainStem = new THREE.CylinderGeometry(0.24, 0.44, 4.6, 7);
    mainStem.translate(0, 2.3, 0);
    acaciaParts.push(mainStem);
    for (const [ang, tilt] of [
      [0.4, 0.46],
      [2.5, 0.48],
      [4.6, 0.42],
    ]) {
      const fork = new THREE.CylinderGeometry(0.11, 0.2, 2.6, 6);
      fork.translate(0, 1.3, 0);
      fork.rotateZ(tilt);
      fork.rotateY(ang);
      fork.translate(0, 3.6, 0);
      acaciaParts.push(fork);
    }
    const acaciaTrunkGeo = mergeSimpleGeometries(acaciaParts);
    for (const p of acaciaParts) p.dispose();

    const acaciaCanopyGeo = createOrganicCanopyGeo(3.2, 1.65, 0.26, 1.58, 3.7);
    acaciaCanopyGeo.translate(0, 5.7, 0);

    const acaciaTrunkInst = new THREE.InstancedMesh(acaciaTrunkGeo, trunkMat, acaciaPositions.length);
    const acaciaCrownInst = new THREE.InstancedMesh(acaciaCanopyGeo, canopyMat, acaciaPositions.length);
    acaciaTrunkInst.castShadow = !isSoftwareGl;
    acaciaCrownInst.castShadow = !isSoftwareGl;
    acaciaCrownInst.frustumCulled = false;

    acaciaPositions.forEach((a, i) => {
      const yScale = a.scale * (0.9 + seededRand(seed) * 0.25);
      dummy.position.set(a.x, a.y - 0.14, a.z);
      dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
      dummy.scale.set(a.scale, yScale, a.scale);
      dummy.updateMatrix();
      acaciaTrunkInst.setMatrixAt(i, dummy.matrix);
      acaciaCrownInst.setMatrixAt(i, dummy.matrix);

      tint.setHex(0x6e7b32).offsetHSL((seededRand(seed) - 0.5) * 0.04, 0.04, (seededRand(seed) - 0.5) * 0.07);
      acaciaCrownInst.setColorAt(i, tint);

      if (Math.hypot(a.x, a.z) <= PLAYABLE_RADIUS + 2) {
        climbables.push({
          id: `savanna_acacia_${i}`,
          shape: 'cylinder',
          kind: 'trunk',
          label: 'Savanna Acacia Trunk',
          x: a.x,
          baseY: a.y - 0.14,
          z: a.z,
          height: 5.1 * yScale,
          bottomRadius: 0.48 * a.scale,
          topRadius: 0.26 * a.scale,
          junctions: [],
        });
      }
    });
    acaciaTrunkInst.instanceMatrix.needsUpdate = true;
    acaciaCrownInst.instanceMatrix.needsUpdate = true;
    if (acaciaCrownInst.instanceColor) acaciaCrownInst.instanceColor.needsUpdate = true;
    acaciaTrunkInst.computeBoundingSphere();
    group.add(acaciaTrunkInst, acaciaCrownInst);
    disposables.push(acaciaTrunkGeo, acaciaCanopyGeo);
  }

  // --- ARCHETYPE F: CRIMSON BADLANDS TERRACOTTA MESA SPIRES / HOODOOS ---
  if (mesaPositions.length > 0) {
    const mesaParts: THREE.BufferGeometry[] = [];
    const tier1 = new THREE.CylinderGeometry(1.45, 1.95, 2.2, 8);
    tier1.translate(0, 1.1, 0);
    const tier2 = new THREE.CylinderGeometry(1.12, 1.38, 2.6, 8);
    tier2.translate(0.08, 3.4, -0.06);
    const capSlab = new THREE.CylinderGeometry(1.52, 1.08, 0.95, 8);
    capSlab.translate(0.08, 5.1, -0.06);
    mesaParts.push(tier1, tier2, capSlab);
    const mesaGeo = mergeSimpleGeometries(mesaParts);
    for (const p of mesaParts) p.dispose();

    const mesaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.03,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.24,
    });
    const mesaInst = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaPositions.length);
    mesaInst.castShadow = !isSoftwareGl;
    mesaInst.receiveShadow = !isSoftwareGl;

    mesaPositions.forEach((m, i) => {
      const yScale = m.scale * (0.85 + seededRand(seed) * 0.55);
      dummy.position.set(m.x, m.y - 0.25, m.z);
      dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
      dummy.scale.set(m.scale, yScale, m.scale);
      dummy.updateMatrix();
      mesaInst.setMatrixAt(i, dummy.matrix);

      tint.setHex(0xb35638).offsetHSL((seededRand(seed) - 0.5) * 0.03, 0.04, (seededRand(seed) - 0.5) * 0.08);
      mesaInst.setColorAt(i, tint);

      if (Math.hypot(m.x, m.z) <= PLAYABLE_RADIUS + 2) {
        climbables.push({
          id: `red_mesa_${i}`,
          shape: 'cylinder',
          kind: 'rock',
          label: 'Terracotta Mesa Spire',
          x: m.x,
          baseY: m.y - 0.25,
          z: m.z,
          height: 5.3 * yScale,
          bottomRadius: 1.85 * m.scale,
          topRadius: 1.32 * m.scale,
          junctions: [],
        });
      }
    });
    mesaInst.instanceMatrix.needsUpdate = true;
    if (mesaInst.instanceColor) mesaInst.instanceColor.needsUpdate = true;
    mesaInst.computeBoundingSphere();
    group.add(mesaInst);
    disposables.push(mesaGeo, mesaMat);
  }

  // --- ARCHETYPE G: OBSIDIAN CALDERA BASALT SPIRES + GLOWING EMBER VEINS ---
  if (obsidianPositions.length > 0) {
    const spireParts: THREE.BufferGeometry[] = [];
    const mainSpire = new THREE.ConeGeometry(1.18, 6.2, 6);
    mainSpire.translate(0, 3.1, 0);
    const sideA = new THREE.ConeGeometry(0.75, 3.8, 6);
    sideA.rotateZ(0.24);
    sideA.translate(-0.78, 1.8, 0.35);
    const sideB = new THREE.ConeGeometry(0.68, 3.2, 6);
    sideB.rotateZ(-0.22);
    sideB.translate(0.74, 1.5, -0.32);
    spireParts.push(mainSpire, sideA, sideB);
    const obsidianGeo = mergeSimpleGeometries(spireParts);
    for (const p of spireParts) p.dispose();

    const emberCoreGeo = new THREE.DodecahedronGeometry(0.78, 0);
    emberCoreGeo.scale(1.2, 0.55, 1.15);
    emberCoreGeo.translate(0, 0.35, 0);

    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x262328,
      roughness: 0.42,
      metalness: 0.34,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.22,
    });
    const emberRockMat = new THREE.MeshStandardMaterial({
      color: 0xff6224,
      emissive: 0xc93510,
      emissiveIntensity: 1.1,
      roughness: 0.45,
      metalness: 0.15,
    });

    const obsidianInst = new THREE.InstancedMesh(obsidianGeo, obsidianMat, obsidianPositions.length);
    const emberInst = new THREE.InstancedMesh(emberCoreGeo, emberRockMat, obsidianPositions.length);
    obsidianInst.castShadow = !isSoftwareGl;
    obsidianInst.receiveShadow = !isSoftwareGl;

    obsidianPositions.forEach((o, i) => {
      const yScale = o.scale * (0.9 + seededRand(seed) * 0.55);
      dummy.position.set(o.x, o.y - 0.22, o.z);
      dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
      dummy.scale.set(o.scale, yScale, o.scale);
      dummy.updateMatrix();
      obsidianInst.setMatrixAt(i, dummy.matrix);
      emberInst.setMatrixAt(i, dummy.matrix);

      if (Math.hypot(o.x, o.z) <= PLAYABLE_RADIUS + 2) {
        climbables.push({
          id: `obsidian_spire_${i}`,
          shape: 'cylinder',
          kind: 'rock',
          label: 'Obsidian Basalt Spire',
          x: o.x,
          baseY: o.y - 0.22,
          z: o.z,
          height: 4.8 * yScale,
          bottomRadius: 1.28 * o.scale,
          topRadius: 0.42 * o.scale,
          junctions: [],
        });
      }
    });
    obsidianInst.instanceMatrix.needsUpdate = true;
    emberInst.instanceMatrix.needsUpdate = true;
    obsidianInst.computeBoundingSphere();
    emberInst.computeBoundingSphere();
    group.add(obsidianInst, emberInst);
    disposables.push(obsidianGeo, emberCoreGeo, obsidianMat, emberRockMat);
  }

  // --- ARCHETYPE H: TIDAL MANGROVE STILT-ROOT TREES ---
  if (mangrovePositions.length > 0) {
    const mgParts: THREE.BufferGeometry[] = [];
    const upperStem = new THREE.CylinderGeometry(0.26, 0.36, 3.2, 7);
    upperStem.translate(0, 3.3, 0);
    mgParts.push(upperStem);
    // 5 arched stilt prop roots plunging into the turquoise lagoon shallows
    for (let rIdx = 0; rIdx < 5; rIdx++) {
      const ang = (rIdx / 5) * Math.PI * 2 + 0.3;
      const root = new THREE.CylinderGeometry(0.08, 0.14, 2.75, 5);
      root.translate(0, 1.35, 0);
      root.rotateZ(0.42);
      root.rotateY(ang);
      root.translate(Math.cos(ang) * 0.25, 0.0, Math.sin(ang) * 0.25);
      mgParts.push(root);
    }
    const mgTrunkGeo = mergeSimpleGeometries(mgParts);
    for (const p of mgParts) p.dispose();

    const mgCanopyGeo = createOrganicCanopyGeo(2.45, 1.38, 0.56, 1.32, 6.1);
    mgCanopyGeo.translate(0, 5.1, 0);

    const mgTrunkInst = new THREE.InstancedMesh(mgTrunkGeo, trunkMat, mangrovePositions.length);
    const mgCrownInst = new THREE.InstancedMesh(mgCanopyGeo, canopyMat, mangrovePositions.length);
    mgTrunkInst.castShadow = !isSoftwareGl;
    mgCrownInst.castShadow = !isSoftwareGl;
    mgCrownInst.frustumCulled = false;

    mangrovePositions.forEach((mg, i) => {
      const yScale = mg.scale * (0.9 + seededRand(seed) * 0.26);
      dummy.position.set(mg.x, mg.y - 0.18, mg.z);
      dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
      dummy.scale.set(mg.scale, yScale, mg.scale);
      dummy.updateMatrix();
      mgTrunkInst.setMatrixAt(i, dummy.matrix);
      mgCrownInst.setMatrixAt(i, dummy.matrix);

      tint.setHex(0x2f6c47).offsetHSL((seededRand(seed) - 0.5) * 0.04, 0.05, (seededRand(seed) - 0.5) * 0.07);
      mgCrownInst.setColorAt(i, tint);

      if (Math.hypot(mg.x, mg.z) <= PLAYABLE_RADIUS + 2) {
        climbables.push({
          id: `mangrove_tree_${i}`,
          shape: 'cylinder',
          kind: 'trunk',
          label: 'Stilt-Root Mangrove',
          x: mg.x,
          baseY: mg.y - 0.18,
          z: mg.z,
          height: 4.8 * yScale,
          bottomRadius: 0.68 * mg.scale,
          topRadius: 0.30 * mg.scale,
          junctions: [],
        });
      }
    });
    mgTrunkInst.instanceMatrix.needsUpdate = true;
    mgCrownInst.instanceMatrix.needsUpdate = true;
    if (mgCrownInst.instanceColor) mgCrownInst.instanceColor.needsUpdate = true;
    mgTrunkInst.computeBoundingSphere();
    group.add(mgTrunkInst, mgCrownInst);
    disposables.push(mgTrunkGeo, mgCanopyGeo);
  }

  // --- STEALTH BUSHES (ORGANIC LAYERED FOLIAGE WITH GPU WIND SWAY) ---
  const bushBaseGeo = createOrganicCanopyGeo(1.08, 1.32, 0.62, 1.28, 1.2);
  bushBaseGeo.translate(0, 0.52, 0);
  const bushCrownGeo = createOrganicCanopyGeo(0.76, 1.24, 0.58, 1.18, 2.9);
  bushCrownGeo.translate(0.32, 0.86, 0.22);

  const bushMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafTex.map,
    bumpMap: leafTex.bumpMap,
    bumpScale: 0.24,
    roughness: 0.84,
    metalness: 0.0,
  });
  applyWindSwayShader(bushMat, windUniforms, 'wind-bush-v1', 0.12, 0.12, 1.1, false);

  const bushBaseInst = new THREE.InstancedMesh(bushBaseGeo, bushMat, bushPositions.length);
  const bushCrownInst = new THREE.InstancedMesh(bushCrownGeo, bushMat, bushPositions.length);
  bushBaseInst.frustumCulled = false;
  bushCrownInst.frustumCulled = false;

  bushPositions.forEach((b, i) => {
    dummy.position.set(b.x, b.y - 0.08, b.z);
    dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
    dummy.scale.setScalar(b.scale);
    dummy.updateMatrix();
    bushBaseInst.setMatrixAt(i, dummy.matrix);
    bushCrownInst.setMatrixAt(i, dummy.matrix);

    if (b.biome === 'swamp') {
      tint.setHex(0x364f2c);
    } else if (b.biome === 'mountains') {
      tint.setHex(0x465e3b);
    } else {
      tint.setHex(0x346d2f);
    }
    tint.offsetHSL((seededRand(seed) - 0.5) * 0.04, 0.05, (seededRand(seed) - 0.5) * 0.08);
    bushBaseInst.setColorAt(i, tint);
    tint.offsetHSL(0.015, 0.05, 0.07);
    bushCrownInst.setColorAt(i, tint);
  });
  bushBaseInst.instanceMatrix.needsUpdate = true;
  bushCrownInst.instanceMatrix.needsUpdate = true;
  if (bushBaseInst.instanceColor) bushBaseInst.instanceColor.needsUpdate = true;
  if (bushCrownInst.instanceColor) bushCrownInst.instanceColor.needsUpdate = true;
  group.add(bushBaseInst, bushCrownInst);
  disposables.push(bushBaseGeo, bushCrownGeo, bushMat);

  // --- SCULPTED UNDERSTORY JUNGLE FERNS, BROAD-LEAF ELEPHANT EARS & WILD GRASS TUFTS ---
  const fernGeo = createJungleFernGeo();
  const broadLeafGeo = createBroadLeafPlantGeo();
  const grassTuftGeo = createGrassTuftGeo();

  const foliageUndergrowthMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: leafTex.map,
    roughness: 0.74,
    metalness: 0.01,
    side: THREE.DoubleSide,
  });
  applyWindSwayShader(foliageUndergrowthMat, windUniforms, 'wind-fern-v1', 0.14, 0.04, 0.9, false);

  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  applyWindSwayShader(grassMat, windUniforms, 'wind-grass-v1', 0.16, 0.02, 0.65, false);

  disposables.push(fernGeo, broadLeafGeo, grassTuftGeo, foliageUndergrowthMat, grassMat);

  const isTooCloseToEggOrCenterline = (x: number, z: number): boolean => {
    if (Math.hypot(x, z - 6) < 3.6) return true; // Keep egg clutch clean
    if (Math.abs(x) < 2.6 && z < 7.5 && z > -24) return true; // Keep direct opening path unobstructed
    return false;
  };

  // Scatter lush Jungle & Bamboo Ferns (including framing the jungle clearing edges & tree bases!)
  const fernPositions: Array<{ x: number; y: number; z: number; scale: number; biome: string }> = [];
  for (let i = 0; i < 340; i++) {
    const nearClearing = i < 48;
    const angle = seededRand(seed) * Math.PI * 2;
    const r = nearClearing
      ? 4.0 + Math.sqrt(seededRand(seed)) * 22
      : 5.5 + Math.sqrt(seededRand(seed)) * (PLAYABLE_RADIUS - 2);
    const x = Math.cos(angle) * r;
    const z = nearClearing ? -4 + Math.sin(angle) * r : Math.sin(angle) * r;
    if (isTooCloseToEggOrCenterline(x, z)) continue;
    if (isPointInWater(x, z)) continue;
    const biome = getBiomeAt(x, z);
    if (biome === 'desert' && !isNearDesertOasis(x, z)) continue;
    if (biome === 'red_canyon' || biome === 'volcanic_caldera' || biome === 'savanna') continue;
    const y = groundHeightAt(x, z);
    fernPositions.push({ x, y, z, scale: 0.68 + seededRand(seed) * 0.72, biome });
  }
  const fernInst = new THREE.InstancedMesh(fernGeo, foliageUndergrowthMat, fernPositions.length);
  fernInst.frustumCulled = false;
  fernPositions.forEach((f, i) => {
    dummy.position.set(f.x, f.y - 0.04, f.z);
    dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
    dummy.scale.setScalar(f.scale);
    dummy.updateMatrix();
    fernInst.setMatrixAt(i, dummy.matrix);
    if (f.biome === 'swamp') tint.setHex(0x3a5c2c);
    else if (f.biome === 'mountains') tint.setHex(0x47683a);
    else if (f.biome === 'bamboo_forest') tint.setHex(0x4d8a3b);
    else tint.setHex(0x3f8031).offsetHSL((seededRand(seed) - 0.5) * 0.04, 0.06, (seededRand(seed) - 0.5) * 0.08);
    fernInst.setColorAt(i, tint);
  });
  fernInst.instanceMatrix.needsUpdate = true;
  if (fernInst.instanceColor) fernInst.instanceColor.needsUpdate = true;
  group.add(fernInst);

  // Scatter Broad-Leaf Tropical Elephant-Ear Plants along damp jungle, bamboo, mangrove & riverbanks
  const broadPositions: Array<{ x: number; y: number; z: number; scale: number; biome: string }> = [];
  for (let i = 0; i < 180; i++) {
    const angle = seededRand(seed) * Math.PI * 2;
    const r = 5 + Math.sqrt(seededRand(seed)) * (PLAYABLE_RADIUS - 4);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (isTooCloseToEggOrCenterline(x, z)) continue;
    if (isPointInWater(x, z)) continue;
    const biome = getBiomeAt(x, z);
    if (
      biome === 'desert' ||
      biome === 'mountains' ||
      biome === 'red_canyon' ||
      biome === 'volcanic_caldera' ||
      biome === 'savanna'
    ) {
      continue;
    }
    const y = groundHeightAt(x, z);
    broadPositions.push({ x, y, z, scale: 0.75 + seededRand(seed) * 0.7, biome });
  }
  if (broadPositions.length > 0) {
    const broadInst = new THREE.InstancedMesh(broadLeafGeo, foliageUndergrowthMat, broadPositions.length);
    broadInst.frustumCulled = false;
    broadPositions.forEach((p, i) => {
      dummy.position.set(p.x, p.y - 0.04, p.z);
      dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      broadInst.setMatrixAt(i, dummy.matrix);
      tint.setHex(p.biome === 'swamp' ? 0x355c33 : 0x387834).offsetHSL((seededRand(seed) - 0.5) * 0.03, 0.05, (seededRand(seed) - 0.5) * 0.08);
      broadInst.setColorAt(i, tint);
    });
    broadInst.instanceMatrix.needsUpdate = true;
    if (broadInst.instanceColor) broadInst.instanceColor.needsUpdate = true;
    group.add(broadInst);
  }

  // Scatter Wild Grass, Golden Savanna Grass & Shoreline Reed Tufts across biomes
  const grassPositions: Array<{ x: number; y: number; z: number; scale: number; biome: string; nearWater: boolean }> = [];
  for (let i = 0; i < 580; i++) {
    const nearClearing = i < 75;
    const angle = seededRand(seed) * Math.PI * 2;
    const r = nearClearing
      ? 3.8 + Math.sqrt(seededRand(seed)) * 20
      : 4.5 + Math.sqrt(seededRand(seed)) * (PLAYABLE_RADIUS - 2);
    const x = Math.cos(angle) * r;
    const z = nearClearing ? -2 + Math.sin(angle) * r : Math.sin(angle) * r;
    if (isTooCloseToEggOrCenterline(x, z)) continue; // Keep egg clutch & ceremonial temple corridor open
    if (isPointInWater(x, z)) continue;
    const biome = getBiomeAt(x, z);
    if (biome === 'desert' && !isNearDesertOasis(x, z)) continue;
    if (biome === 'volcanic_caldera') continue;
    const y = groundHeightAt(x, z);
    const nearWater = y < WATER_LEVEL + 0.9;
    grassPositions.push({ x, y, z, scale: (nearWater ? 1.15 : biome === 'savanna' ? 1.1 : 0.78) + seededRand(seed) * 0.55, biome, nearWater });
  }
  const grassInst = new THREE.InstancedMesh(grassTuftGeo, grassMat, grassPositions.length);
  grassInst.frustumCulled = false;
  grassPositions.forEach((g, i) => {
    dummy.position.set(g.x, g.y - 0.03, g.z);
    dummy.rotation.set(0, seededRand(seed) * Math.PI * 2, 0);
    dummy.scale.set(g.scale, g.scale * (g.nearWater ? 1.25 : 0.88), g.scale);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
    if (g.nearWater) tint.setHex(0x3f6f36);
    else if (g.biome === 'swamp') tint.setHex(0x3d542b);
    else if (g.biome === 'savanna') tint.setHex(0xb89c46);
    else if (g.biome === 'red_canyon') tint.setHex(0x8e6b3a);
    else if (g.biome === 'desert') tint.setHex(0x888446);
    else tint.setHex(0x3d732d);
    tint.offsetHSL((seededRand(seed) - 0.5) * 0.035, 0.04, (seededRand(seed) - 0.5) * 0.08);
    grassInst.setColorAt(i, tint);
  });
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

  // --- GROUND FLOOR PROPS: MOSSY FALLEN BRANCHES / EXPOSED ROOTS & SMALL FOREST STONES ---
  const groundLogGeo = new THREE.CylinderGeometry(0.16, 0.24, 2.4, 7);
  groundLogGeo.rotateZ(Math.PI / 2);
  groundLogGeo.translate(0, 0.12, 0);
  const groundLogPositions: Array<{ x: number; y: number; z: number; scale: number; rotY: number }> = [];
  for (let i = 0; i < 52; i++) {
    const angle = seededRand(seed) * Math.PI * 2;
    const r = 7 + Math.sqrt(seededRand(seed)) * (PLAYABLE_RADIUS - 5);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (isTooCloseToEggOrCenterline(x, z)) continue;
    if (isPointInWater(x, z)) continue;
    const biome = getBiomeAt(x, z);
    if (biome === 'desert') continue;
    groundLogPositions.push({
      x,
      y: groundHeightAt(x, z),
      z,
      scale: 0.7 + seededRand(seed) * 0.85,
      rotY: seededRand(seed) * Math.PI * 2,
    });
  }
  if (groundLogPositions.length > 0) {
    const groundLogInst = new THREE.InstancedMesh(groundLogGeo, trunkMat, groundLogPositions.length);
    groundLogInst.receiveShadow = !isSoftwareGl;
    groundLogPositions.forEach((lg, i) => {
      dummy.position.set(lg.x, lg.y - 0.04, lg.z);
      dummy.rotation.set((seededRand(seed) - 0.5) * 0.12, lg.rotY, (seededRand(seed) - 0.5) * 0.12);
      dummy.scale.set(lg.scale, lg.scale * 0.88, lg.scale);
      dummy.updateMatrix();
      groundLogInst.setMatrixAt(i, dummy.matrix);
    });
    groundLogInst.instanceMatrix.needsUpdate = true;
    groundLogInst.computeBoundingSphere();
    group.add(groundLogInst);
  }
  disposables.push(groundLogGeo);

  // --- NATURAL BOULDERS & SMALL MOSSY FOREST STONES ---
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 1);
  rockGeo.scale(1.15, 0.78, 1.0);
  rockGeo.translate(0, 0.52, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.04,
    bumpMap: stoneTex.bumpMap,
    bumpScale: 0.16,
  });

  // Add 90 small decorative mossy stones / pebbles along clearings & riverbanks
  for (let i = 0; i < 95; i++) {
    const angle = seededRand(seed) * Math.PI * 2;
    const r = 4.5 + Math.sqrt(seededRand(seed)) * (PLAYABLE_RADIUS - 3);
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    if (Math.hypot(x, z - 6) < 3.4) continue;
    const biome = getBiomeAt(x, z);
    const y = groundHeightAt(x, z);
    if (y < WATER_LEVEL - 0.4) continue;
    rockPositions.push({ x, y, z, scale: 0.22 + seededRand(seed) * 0.34, biome });
  }

  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = !isSoftwareGl;

  rockPositions.forEach((r, i) => {
    const sx = r.scale * (0.9 + seededRand(seed) * 0.35);
    const sy = r.scale * (0.7 + seededRand(seed) * 0.52);
    const sz = r.scale * (0.9 + seededRand(seed) * 0.35);
    dummy.position.set(r.x, r.y - 0.14 * Math.min(1, r.scale), r.z);
    dummy.rotation.set(
      (seededRand(seed) - 0.5) * 0.35,
      seededRand(seed) * Math.PI * 2,
      (seededRand(seed) - 0.5) * 0.35,
    );
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);

    if (r.scale > 0.95 && Math.hypot(r.x, r.z) < PLAYABLE_RADIUS) {
      const rockDome: DomeClimbSurface = {
        id: `boulder_${i}`,
        shape: 'dome',
        kind: 'rock',
        label: r.biome === 'desert' ? 'Sandstone Outcrop' : 'Mossy Boulder',
        cx: r.x,
        cy: r.y + 0.32 * sy,
        cz: r.z,
        rx: 1.28 * sx,
        ry: 0.95 * sy,
        rz: 1.15 * sz,
        junctions: [],
      };
      climbables.push(rockDome);
    }

    if (r.biome === 'desert') {
      tint.setHex(0xb37f4b);
    } else if (r.biome === 'red_canyon') {
      tint.setHex(0xa84b30);
    } else if (r.biome === 'volcanic_caldera') {
      tint.setHex(0x302b32);
    } else if (r.biome === 'savanna') {
      tint.setHex(0x8c7b5c);
    } else if (r.biome === 'mountains') {
      tint.setHex(0x6e736c);
    } else {
      tint.setHex(0x5b6a55);
    }
    tint.offsetHSL(0, 0, (seededRand(seed) - 0.5) * 0.08);
    rockInst.setColorAt(i, tint);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // =========================================================================
  // 7. DYNAMIC ENVIRONMENT & WETNESS / WIND / WATER UNIFORM UPDATES
  // =========================================================================
  const seasonTintMonsoon = new THREE.Color(0xedfce8);
  const seasonTintTransitional = new THREE.Color(0xffffff);
  const seasonTintDry = new THREE.Color(0xf0e0b2);
  const seasonTintDrought = new THREE.Color(0xdcb46c);
  const _targetFoliageCol = new THREE.Color();

  const updateEnvironment = (
    elapsed: number,
    surfaceWetness: number,
    windStrength: number,
    season: 'monsoon' | 'transitional' | 'dry',
    skyReflectColor?: THREE.Color,
    waterLevelOffset = 0,
    droughtIntensity = 0,
  ) => {
    const droughtT = Math.max(0, Math.min(1, droughtIntensity));

    // Update GPU wind sway & animated river shader uniforms (zero CPU matrix rebuilds!)
    windUniforms.uWindTime.value = elapsed;
    windUniforms.uWindStrength.value = windStrength;
    waterUniforms.uWaterTime.value = elapsed;
    waterUniforms.uWind.value = windStrength;
    waterUniforms.uWaterLevel.value = WATER_LEVEL + waterLevelOffset;
    if (skyReflectColor) {
      waterUniforms.uSkyReflect.value.copy(skyReflectColor);
    }

    // Waterfall shrinks to a thin trickle and loses foam during Great Drought
    waterfallMesh.scale.x = 1 - droughtT * 0.62;
    wfMat.opacity = Math.max(0.24, 0.84 - droughtT * 0.52);
    const foamPulse = (0.95 + Math.sin(elapsed * 3.4) * 0.08) * (1 - droughtT * 0.52);
    wfFoamMesh.scale.setScalar(foamPulse);
    wfFoamMesh.position.y = WATER_LEVEL + waterLevelOffset + 0.06;

    // Cohesive wet-surface sheen during rain vs sunbaked dusty ochre ground during Great Drought
    terrainMat.roughness = Math.min(0.98, 0.91 - surfaceWetness * 0.58 + droughtT * 0.06);
    terrainMat.metalness = Math.max(0.01, 0.02 + surfaceWetness * 0.16 - droughtT * 0.01);
    const wetTint = 1 - surfaceWetness * 0.18;
    terrainMat.color.setRGB(
      Math.min(1.06, wetTint * (1 + droughtT * 0.08)),
      wetTint * (1 - droughtT * 0.02),
      wetTint * (1 + surfaceWetness * 0.04) * (1 - droughtT * 0.16),
    );

    rockMat.roughness = 0.9 - surfaceWetness * 0.52;
    rockMat.metalness = 0.04 + surfaceWetness * 0.12;
    stoneMat.roughness = 0.86 - surfaceWetness * 0.46;
    trunkMat.roughness = 0.92 - surfaceWetness * 0.44;
    const barkWet = 1 - surfaceWetness * 0.18;
    trunkMat.color.setRGB(0.76 * barkWet, 0.7 * barkWet, 0.61 * barkWet);

    // Subtle seasonal + parched drought foliage tint & wet leaf glossiness
    const baseSeasonCol =
      season === 'monsoon'
        ? seasonTintMonsoon
        : season === 'dry'
          ? seasonTintDry
          : seasonTintTransitional;
    _targetFoliageCol.copy(baseSeasonCol).lerp(seasonTintDrought, droughtT * 0.82);
    canopyMat.color.lerp(_targetFoliageCol, 0.1);
    canopyTopMat.color.lerp(_targetFoliageCol, 0.1);
    bushMat.color.lerp(_targetFoliageCol, 0.1);
    palmCrownMat.color.lerp(_targetFoliageCol, 0.1);
    foliageUndergrowthMat.color.lerp(_targetFoliageCol, 0.1);
    grassMat.color.lerp(_targetFoliageCol, 0.1);

    canopyMat.roughness = Math.min(0.95, 0.82 - surfaceWetness * 0.42 + droughtT * 0.08);
    canopyTopMat.roughness = Math.min(0.94, 0.76 - surfaceWetness * 0.40 + droughtT * 0.08);
    bushMat.roughness = Math.min(0.95, 0.84 - surfaceWetness * 0.40 + droughtT * 0.08);
    palmCrownMat.roughness = Math.min(0.9, 0.68 - surfaceWetness * 0.36 + droughtT * 0.1);
    foliageUndergrowthMat.roughness = Math.min(0.92, 0.74 - surfaceWetness * 0.42 + droughtT * 0.08);
    grassMat.roughness = Math.min(0.95, 0.82 - surfaceWetness * 0.38 + droughtT * 0.08);
  };

  return {
    group,
    terrainMesh,
    waterMesh,
    waterBump,
    waterfallMesh,
    obstacles,
    bushZones,
    sanctuaryNodes,
    monolithNodes,
    climbables,
    nests,
    cameraOccluders,
    updateEnvironment,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

function buildTempleArchway(
  stoneMat: THREE.MeshStandardMaterial,
  isSoftwareGl: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x385e2e,
    roughness: 0.88,
    metalness: 0.02,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xb59142,
    roughness: 0.34,
    metalness: 0.68,
  });

  // Left & Right Stepped Plinths + Fluted Pillars
  const plinthGeo = new THREE.BoxGeometry(2.6, 0.7, 2.6);
  const pillarGeo = new THREE.BoxGeometry(1.75, 6.2, 1.75);
  const capitalGeo = new THREE.BoxGeometry(2.35, 0.65, 2.35);

  for (const side of [-1, 1]) {
    const x = side * 4.4;
    const plinth = new THREE.Mesh(plinthGeo, stoneMat);
    plinth.position.set(x, 0.35, 0);
    plinth.castShadow = !isSoftwareGl;
    plinth.receiveShadow = !isSoftwareGl;

    const pillar = new THREE.Mesh(pillarGeo, stoneMat);
    pillar.position.set(x, 3.8, 0);
    pillar.castShadow = !isSoftwareGl;
    pillar.receiveShadow = !isSoftwareGl;

    const capital = new THREE.Mesh(capitalGeo, stoneMat);
    capital.position.set(x, 7.1, 0);
    capital.castShadow = !isSoftwareGl;

    g.add(plinth, pillar, capital);
  }

  // Carved Overhead Lintel & Stepped Crown
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.6, 1.35, 2.2), stoneMat);
  lintel.position.set(0, 8.05, 0);
  lintel.castShadow = !isSoftwareGl;

  const crown = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.9, 1.7), stoneMat);
  crown.position.set(0, 9.1, 0);
  crown.castShadow = !isSoftwareGl;

  // Ancient serpent medallion relief on lintel
  const medallion = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.14, 8, 18), goldTrimMat);
  medallion.position.set(0, 8.05, 1.14);

  // Hanging moss & jungle vines hugging the carved stone arch cleanly
  const mossGeo = new THREE.DodecahedronGeometry(1.15, 1);
  const mossCapL = new THREE.Mesh(mossGeo, mossMat);
  mossCapL.scale.set(1.75, 0.28, 0.85);
  mossCapL.position.set(-2.3, 9.48, 0.22);
  const mossCapR = new THREE.Mesh(mossGeo, mossMat);
  mossCapR.scale.set(1.35, 0.24, 0.78);
  mossCapR.position.set(1.9, 9.46, 0.15);

  const vineGeo = new THREE.CylinderGeometry(0.055, 0.035, 3.2, 5);
  for (const [vx, vh] of [
    [-2.8, 2.4],
    [-1.4, 1.8],
    [2.3, 2.8],
    [3.1, 1.7],
  ]) {
    const vine = new THREE.Mesh(vineGeo, mossMat);
    vine.scale.y = vh / 3.2;
    vine.position.set(vx, 7.4 - vh * 0.5, 0.95);
    g.add(vine);
  }

  g.add(lintel, crown, medallion, mossCapL, mossCapR);
  return g;
}
