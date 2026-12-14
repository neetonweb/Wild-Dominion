import * as THREE from 'three';
import {
  buildCurveClimbSurface,
  type BoxClimbSurface,
  type ClimbableSurface,
  type CylinderClimbSurface,
  type Vec3,
} from '../climbing';
import { groundHeightAt } from '../terrain';

export interface NestNode {
  id: string;
  x: number;
  y: number;
  z: number;
  label: string;
  raided: boolean;
  eggsGroup: THREE.Group;
  xpReward: number;
  hungerRestore: number;
}

export interface ClimbStructuresResult {
  group: THREE.Group;
  climbables: ClimbableSurface[];
  nests: NestNode[];
  obstacles: Array<{ x: number; z: number; radius: number }>;
  cameraOccluders: THREE.Object3D[];
  dispose: () => void;
}

interface HeroTreeSpec {
  id: string;
  x: number;
  z: number;
  height: number;
  bottomR: number;
  topR: number;
  branchCount: number;
  hasNest: boolean;
  seedAngle: number;
}

const HERO_TREES: HeroTreeSpec[] = [
  // Prominent flanking hero trees right near the opening jungle clearing (never blocking the spawn trail!)
  { id: 'hero_kapok_sw', x: -8.6, z: -3.2, height: 9.2, bottomR: 0.92, topR: 0.48, branchCount: 3, hasNest: true, seedAngle: 0.35 },
  { id: 'hero_kapok_ne', x: 10.6, z: -13.2, height: 10.0, bottomR: 1.02, topR: 0.52, branchCount: 3, hasNest: true, seedAngle: 2.2 },
  { id: 'hero_kapok_nw', x: -13.2, z: -21.5, height: 9.5, bottomR: 0.95, topR: 0.5, branchCount: 3, hasNest: true, seedAngle: 1.1 },
  { id: 'hero_kapok_se', x: 11.8, z: 4.2, height: 8.6, bottomR: 0.85, topR: 0.45, branchCount: 3, hasNest: false, seedAngle: 3.4 },
  // Deep biome hero climbing trees (Riverlands, Swamp, Northern Jungle)
  { id: 'hero_swamp_1', x: -18.5, z: 32.0, height: 9.4, bottomR: 0.96, topR: 0.5, branchCount: 3, hasNest: true, seedAngle: 0.9 },
  { id: 'hero_river_1', x: 24.0, z: -24.0, height: 9.0, bottomR: 0.88, topR: 0.46, branchCount: 3, hasNest: true, seedAngle: 2.8 },
  { id: 'hero_jungle_north', x: -5.5, z: -42.0, height: 10.4, bottomR: 1.05, topR: 0.54, branchCount: 3, hasNest: true, seedAngle: 1.7 },
];

export function buildClimbableStructures(
  trunkMat: THREE.MeshStandardMaterial,
  canopyMat: THREE.MeshStandardMaterial,
  stoneMat: THREE.MeshStandardMaterial,
  isSoftwareGl: boolean,
): ClimbStructuresResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const climbables: ClimbableSurface[] = [];
  const nests: NestNode[] = [];
  const obstacles: Array<{ x: number; z: number; radius: number }> = [];
  const cameraOccluders: THREE.Object3D[] = [];

  const heroCanopyMat = canopyMat.clone();
  heroCanopyMat.color.setHex(0x2d622b);
  heroCanopyMat.roughness = 0.84;
  const heroCanopySunMat = canopyMat.clone();
  heroCanopySunMat.color.setHex(0x3a7732);
  heroCanopySunMat.roughness = 0.8;
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x3b632f,
    roughness: 0.88,
    metalness: 0.02,
  });
  const woodBeamMat = new THREE.MeshStandardMaterial({
    color: 0x6b4d32,
    roughness: 0.86,
    metalness: 0.03,
    bumpMap: trunkMat.bumpMap,
    bumpScale: 0.16,
  });
  const woodPlankMat = new THREE.MeshStandardMaterial({
    color: 0x7e5d3e,
    roughness: 0.78,
    metalness: 0.02,
  });
  const nestTwigMat = new THREE.MeshStandardMaterial({
    color: 0x5d4528,
    roughness: 0.95,
    metalness: 0.0,
  });
  const eggMat = new THREE.MeshStandardMaterial({
    color: 0xdce8dc,
    roughness: 0.32,
    metalness: 0.04,
  });
  disposables.push(heroCanopyMat, heroCanopySunMat, mossMat, woodBeamMat, woodPlankMat, nestTwigMat, eggMat);

  const nestBowlGeo = new THREE.TorusGeometry(0.46, 0.16, 7, 14);
  nestBowlGeo.rotateX(Math.PI / 2);
  const nestBaseGeo = new THREE.CylinderGeometry(0.42, 0.28, 0.22, 10);
  const eggGeo = new THREE.SphereGeometry(0.13, 10, 8);
  eggGeo.scale(0.82, 1.18, 0.82);
  const canopyClusterGeo = new THREE.IcosahedronGeometry(2.15, 1);
  {
    const pa = canopyClusterGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const vx = pa.getX(i);
      const vy = pa.getY(i);
      const vz = pa.getZ(i);
      const w = 0.86 + Math.sin(vx * 2.1 + vz * 1.6) * 0.16;
      pa.setXYZ(i, vx * 1.25 * w, vy * 0.56 * w, vz * 1.22 * w);
    }
    canopyClusterGeo.computeVertexNormals();
  }
  disposables.push(nestBowlGeo, nestBaseGeo, eggGeo, canopyClusterGeo);

  const spawnNest = (id: string, pos: Vec3, label: string, xpReward: number, hungerRestore: number) => {
    const ng = new THREE.Group();
    ng.position.set(pos.x, pos.y, pos.z);
    const bowl = new THREE.Mesh(nestBowlGeo, nestTwigMat);
    bowl.position.y = 0.12;
    const base = new THREE.Mesh(nestBaseGeo, nestTwigMat);
    base.position.y = 0.02;
    ng.add(bowl, base);

    const eggsGroup = new THREE.Group();
    const offsets: Array<[number, number, number]> = [
      [-0.14, 0.16, -0.06],
      [0.14, 0.17, -0.04],
      [0.0, 0.16, 0.14],
    ];
    for (const [ex, ey, ez] of offsets) {
      const egg = new THREE.Mesh(eggGeo, eggMat);
      egg.position.set(ex, ey, ez);
      egg.rotation.z = ex * 1.4;
      eggsGroup.add(egg);
    }
    ng.add(eggsGroup);
    group.add(ng);

    nests.push({
      id,
      x: pos.x,
      y: pos.y,
      z: pos.z,
      label,
      raided: false,
      eggsGroup,
      xpReward,
      hungerRestore,
    });
  };

  // --- 1. HERO CLIMBABLE KAPOK / BANYAN TREES WITH THICK CURVED BRANCHES ---
  for (const spec of HERO_TREES) {
    const baseY = groundHeightAt(spec.x, spec.z) - 0.18;
    const treeGroup = new THREE.Group();
    treeGroup.position.set(spec.x, baseY, spec.z);

    // Sculpted gnarled main trunk
    const trunkGeo = new THREE.CylinderGeometry(spec.topR, spec.bottomR, spec.height, 12, 4);
    trunkGeo.translate(0, spec.height * 0.5, 0);
    const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
    trunkMesh.castShadow = !isSoftwareGl;
    trunkMesh.receiveShadow = !isSoftwareGl;
    treeGroup.add(trunkMesh);
    disposables.push(trunkGeo);

    // Flared buttress roots grounding the hero trunk
    const rootGeo = new THREE.ConeGeometry(spec.bottomR * 0.58, 1.85, 6);
    disposables.push(rootGeo);
    for (let r = 0; r < 4; r++) {
      const ra = spec.seedAngle + (r * Math.PI) / 2;
      const root = new THREE.Mesh(rootGeo, trunkMat);
      root.position.set(Math.cos(ra) * spec.bottomR * 0.65, 0.72, Math.sin(ra) * spec.bottomR * 0.65);
      root.rotation.z = -Math.cos(ra) * 0.42;
      root.rotation.x = Math.sin(ra) * 0.42;
      treeGroup.add(root);
    }

    // Multi-layered crown foliage canopy atop trunk
    const topCrown = new THREE.Mesh(canopyClusterGeo, heroCanopySunMat);
    topCrown.position.set(0, spec.height + 0.55, 0);
    topCrown.scale.set(1.52, 1.15, 1.48);
    topCrown.castShadow = !isSoftwareGl;
    treeGroup.add(topCrown);

    const upperCrown = new THREE.Mesh(canopyClusterGeo, heroCanopyMat);
    upperCrown.position.set(Math.cos(spec.seedAngle) * 1.35, spec.height + 1.55, Math.sin(spec.seedAngle) * 1.35);
    upperCrown.scale.set(1.08, 0.92, 1.05);
    treeGroup.add(upperCrown);

    // Draped hanging jungle liana vines around the outer hero canopy
    const heroVineGeo = new THREE.CylinderGeometry(0.035, 0.02, 2.8, 4);
    disposables.push(heroVineGeo);
    for (let v = 0; v < 3; v++) {
      const va = spec.seedAngle + v * 2.1 + 0.6;
      const vine = new THREE.Mesh(heroVineGeo, mossMat);
      vine.position.set(Math.cos(va) * 2.25, spec.height - 1.1, Math.sin(va) * 2.25);
      vine.rotation.z = Math.sin(va) * 0.08;
      treeGroup.add(vine);
    }

    const trunkClimb: CylinderClimbSurface = {
      id: spec.id,
      shape: 'cylinder',
      kind: 'trunk',
      label: 'Giant Kapok Trunk',
      x: spec.x,
      baseY,
      z: spec.z,
      height: spec.height,
      bottomRadius: spec.bottomR,
      topRadius: spec.topR,
      junctions: [],
    };

    // Thick curved branches radiating out at ascending heights
    const heightFractions = [0.36, 0.56, 0.74];
    for (let b = 0; b < spec.branchCount; b++) {
      const hFrac = heightFractions[b % heightFractions.length];
      const bAngle = spec.seedAngle + b * ((Math.PI * 2) / spec.branchCount);
      const bLen = 4.6 + (b % 2) * 1.1;
      const trunkRAtH = spec.bottomR + (spec.topR - spec.bottomR) * hFrac;
      const startY = baseY + spec.height * hFrac;

      const dx = Math.cos(bAngle);
      const dz = Math.sin(bAngle);
      const sideX = -dz;
      const sideZ = dx;

      // Graceful curved bough control points (world coords)
      const p0: Vec3 = {
        x: spec.x + dx * (trunkRAtH * 0.65),
        y: startY,
        z: spec.z + dz * (trunkRAtH * 0.65),
      };
      const p1: Vec3 = {
        x: spec.x + dx * (bLen * 0.45) + sideX * 0.65,
        y: startY + 0.85,
        z: spec.z + dz * (bLen * 0.45) + sideZ * 0.65,
      };
      const p2: Vec3 = {
        x: spec.x + dx * (bLen * 0.82) + sideX * 0.35,
        y: startY + 1.15,
        z: spec.z + dz * (bLen * 0.82) + sideZ * 0.35,
      };
      const p3: Vec3 = {
        x: spec.x + dx * bLen,
        y: startY + 0.72,
        z: spec.z + dz * bLen,
      };

      const branchId = `${spec.id}_branch_${b}`;
      const localCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p0.x - spec.x, p0.y - baseY, p0.z - spec.z),
        new THREE.Vector3(p1.x - spec.x, p1.y - baseY, p1.z - spec.z),
        new THREE.Vector3(p2.x - spec.x, p2.y - baseY, p2.z - spec.z),
        new THREE.Vector3(p3.x - spec.x, p3.y - baseY, p3.z - spec.z),
      ]);
      const branchRadius = Math.max(0.24, trunkRAtH * 0.46);
      const branchGeo = new THREE.TubeGeometry(localCurve, 14, branchRadius, 8, false);
      // Taper tube cross-section smoothly toward the branch tip
      const bPos = branchGeo.attributes.position as THREE.BufferAttribute;
      const segs = 14;
      const radSegs = 8;
      for (let si = 0; si <= segs; si++) {
        const u = si / segs;
        const center = localCurve.getPoint(u);
        const taper = 1.0 - u * 0.48;
        for (let ri = 0; ri <= radSegs; ri++) {
          const vi = si * (radSegs + 1) + ri;
          const vx = bPos.getX(vi);
          const vy = bPos.getY(vi);
          const vz = bPos.getZ(vi);
          bPos.setXYZ(
            vi,
            center.x + (vx - center.x) * taper,
            center.y + (vy - center.y) * taper,
            center.z + (vz - center.z) * taper,
          );
        }
      }
      branchGeo.computeVertexNormals();
      // Swap TubeGeometry UVs so vertical bark grain flows naturally lengthwise along branches
      const bUv = branchGeo.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < bUv.count; i++) {
        bUv.setXY(i, bUv.getY(i), bUv.getX(i) * 1.4);
      }
      const branchMesh = new THREE.Mesh(branchGeo, trunkMat);
      branchMesh.castShadow = !isSoftwareGl;
      branchMesh.receiveShadow = !isSoftwareGl;
      treeGroup.add(branchMesh);
      disposables.push(branchGeo);

      // Leafy canopy bough at outer branch tip (keeping inner branch clearly visible for climbing!)
      const boughFoliage = new THREE.Mesh(canopyClusterGeo, heroCanopyMat);
      boughFoliage.position.set(p3.x - spec.x, p3.y - baseY + 0.95, p3.z - spec.z);
      boughFoliage.scale.setScalar(0.92);
      treeGroup.add(boughFoliage);

      // Register bidirectional Trunk <-> Branch junction!
      trunkClimb.junctions.push({
        atS: hFrac,
        atTheta: bAngle,
        targetId: branchId,
        targetT: 0.06,
        targetTheta: 0,
      });

      const branchCurve = buildCurveClimbSurface(
        branchId,
        'branch',
        'Thick Curved Branch',
        [p0, p1, p2, p3],
        branchRadius,
        branchRadius * 0.52,
        6,
        false,
        false,
        [
          {
            atS: 0,
            targetId: spec.id,
            targetT: hFrac,
            targetTheta: bAngle,
          },
        ],
      );
      climbables.push(branchCurve);

      // Place an interactive Bird Nest with eggs on the first branch of nest-bearing hero trees!
      if (spec.hasNest && b === 0) {
        spawnNest(
          `nest_${spec.id}`,
          { x: p2.x, y: p2.y + branchRadius * 0.72, z: p2.z },
          'Canopy Bird Nest',
          55,
          30,
        );
      }
    }

    group.add(treeGroup);
    cameraOccluders.push(treeGroup);
    climbables.push(trunkClimb);
    obstacles.push({ x: spec.x, z: spec.z, radius: Math.max(0.45, spec.bottomR - 0.08) });
  }

  // --- 2. FALLEN MOSSY TREES (sloping climbable logs across jungle clearings & riverbanks) ---
  const fallenTreeSpecs: Array<{
    id: string;
    pts: Array<[number, number, number]>; // [x, extraY, z]
    rStart: number;
    rEnd: number;
    canDismountEnd: boolean;
    junctions?: Array<{ atS: number; targetId: string; targetT: number; targetTheta?: number }>;
  }> = [
    // Right beside the spawn clearing left flank — rests cleanly against hero_kapok_sw bark and junctions right onto the giant trunk!
    {
      id: 'fallen_log_spawn',
      pts: [
        [-4.2, 0.08, 1.4],
        [-5.4, 0.56, 0.1],
        [-6.6, 1.05, -1.2],
        [-7.78, 1.56, -2.42],
      ],
      rStart: 0.42,
      rEnd: 0.28,
      canDismountEnd: false,
      junctions: [{ atS: 1, targetId: 'hero_kapok_sw', targetT: 0.19, targetTheta: 0.72 }],
    },
    // Fallen log bridging toward the eastern river bank
    {
      id: 'fallen_log_river',
      pts: [
        [9.8, 0.08, -3.5],
        [12.2, 0.85, -5.0],
        [14.8, 1.15, -6.4],
        [17.2, 0.1, -7.8],
      ],
      rStart: 0.46,
      rEnd: 0.32,
      canDismountEnd: true,
    },
    // Swamp mossy fallen cypress
    {
      id: 'fallen_log_swamp',
      pts: [
        [-12.0, 0.08, 22.0],
        [-14.5, 1.0, 25.0],
        [-17.5, 1.25, 28.0],
        [-20.2, 0.1, 30.8],
      ],
      rStart: 0.5,
      rEnd: 0.34,
      canDismountEnd: true,
    },
    // Northern ruin approach fallen tree
    {
      id: 'fallen_log_north',
      pts: [
        [6.5, 0.08, -34.0],
        [9.0, 1.05, -36.5],
        [11.8, 1.4, -39.2],
        [14.5, 0.12, -41.5],
      ],
      rStart: 0.48,
      rEnd: 0.3,
      canDismountEnd: true,
    },
  ];

  const logCapGeo = new THREE.DodecahedronGeometry(1, 0);
  disposables.push(logCapGeo);

  for (const ft of fallenTreeSpecs) {
    const worldPts: Vec3[] = ft.pts.map(([x, extraY, z]) => ({
      x,
      y: groundHeightAt(x, z) + extraY,
      z,
    }));
    const curve3 = new THREE.CatmullRomCurve3(worldPts.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
    const logSegs = 18;
    const logRadSegs = 9;
    const logGeo = new THREE.TubeGeometry(curve3, logSegs, ft.rStart, logRadSegs, false);
    // Taper fallen trunk smoothly from root base to crown end
    const lPos = logGeo.attributes.position as THREE.BufferAttribute;
    for (let si = 0; si <= logSegs; si++) {
      const u = si / logSegs;
      const center = curve3.getPoint(u);
      const taper = 1.0 + (ft.rEnd / ft.rStart - 1.0) * u;
      for (let ri = 0; ri <= logRadSegs; ri++) {
        const vi = si * (logRadSegs + 1) + ri;
        lPos.setXYZ(
          vi,
          center.x + (lPos.getX(vi) - center.x) * taper,
          center.y + (lPos.getY(vi) - center.y) * taper,
          center.z + (lPos.getZ(vi) - center.z) * taper,
        );
      }
    }
    logGeo.computeVertexNormals();
    // Swap TubeGeometry UVs so bark furrows run lengthwise down fallen mossy logs
    const lUv = logGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < lUv.count; i++) {
      lUv.setXY(i, lUv.getY(i), lUv.getX(i) * 1.6);
    }
    const logMesh = new THREE.Mesh(logGeo, trunkMat);
    logMesh.castShadow = !isSoftwareGl;
    logMesh.receiveShadow = !isSoftwareGl;
    group.add(logMesh);
    disposables.push(logGeo);

    // Organic root-stump & mossy end caps so tube ends never appear open or floating
    const startPt = worldPts[0];
    const endPt = worldPts[worldPts.length - 1];
    const startCap = new THREE.Mesh(logCapGeo, trunkMat);
    startCap.position.set(startPt.x, startPt.y, startPt.z);
    startCap.scale.set(ft.rStart * 0.92, ft.rStart * 0.85, ft.rStart * 0.92);
    const endCap = new THREE.Mesh(logCapGeo, trunkMat);
    endCap.position.set(endPt.x, endPt.y, endPt.z);
    endCap.scale.set(ft.rEnd * 0.88, ft.rEnd * 0.82, ft.rEnd * 0.88);
    group.add(startCap, endCap);

    // Moss cushions along top of fallen trunk
    const mid = curve3.getPoint(0.45);
    const mossCap = new THREE.Mesh(logCapGeo, mossMat);
    mossCap.scale.set(ft.rStart * 1.15, ft.rStart * 0.34, ft.rStart * 0.9);
    mossCap.position.set(mid.x, mid.y + ft.rStart * 0.72, mid.z);
    group.add(mossCap);

    const logClimb = buildCurveClimbSurface(
      ft.id,
      'fallen_tree',
      'Fallen Mossy Tree',
      worldPts,
      ft.rStart,
      ft.rEnd,
      7,
      true,
      ft.canDismountEnd,
      ft.junctions ?? [],
    );
    climbables.push(logClimb);
  }

  // --- 3. ANCIENT WEATHERED STONE RUIN WALLS (corner-wrapping & roof-cresting climbables) ---
  const wallSpecs: Array<{ id: string; x: number; z: number; w: number; h: number; d: number; rotY: number }> = [
    // Flanking the right side of the opening clearing
    { id: 'ruin_wall_east', x: 7.4, z: -3.2, w: 4.8, h: 3.1, d: 1.15, rotY: -0.35 },
    // Deep temple courtyard perimeter wall
    { id: 'ruin_wall_west', x: -11.8, z: -15.5, w: 5.4, h: 3.4, d: 1.2, rotY: 0.42 },
    // Highland stone bastion wall
    { id: 'ruin_wall_highland', x: 34.0, z: -36.0, w: 6.0, h: 3.8, d: 1.35, rotY: -0.6 },
  ];

  for (const ws of wallSpecs) {
    const wy = groundHeightAt(ws.x, ws.z) - 0.15;
    const wg = new THREE.Group();
    wg.position.set(ws.x, wy, ws.z);
    wg.rotation.y = ws.rotY;

    const mainGeo = new THREE.BoxGeometry(ws.w, ws.h, ws.d);
    const mainWall = new THREE.Mesh(mainGeo, stoneMat);
    mainWall.position.y = ws.h * 0.5;
    mainWall.castShadow = !isSoftwareGl;
    mainWall.receiveShadow = !isSoftwareGl;
    wg.add(mainWall);

    const capGeo = new THREE.BoxGeometry(ws.w + 0.28, 0.32, ws.d + 0.24);
    const cap = new THREE.Mesh(capGeo, stoneMat);
    cap.position.y = ws.h + 0.12;
    wg.add(cap);

    const mossGeo = new THREE.DodecahedronGeometry(0.65, 0);
    const moss = new THREE.Mesh(mossGeo, mossMat);
    moss.scale.set(1.8, 0.35, 0.9);
    moss.position.set(-ws.w * 0.22, ws.h + 0.34, 0);
    wg.add(moss);

    group.add(wg);
    cameraOccluders.push(wg);
    disposables.push(mainGeo, capGeo, mossGeo);

    const wallBox: BoxClimbSurface = {
      id: ws.id,
      shape: 'box',
      kind: 'wall',
      label: 'Ancient Stone Wall',
      cx: ws.x,
      cy: wy + ws.h * 0.5,
      cz: ws.z,
      hx: ws.w * 0.5,
      hy: ws.h * 0.5 + 0.14,
      hz: ws.d * 0.5,
      rotY: ws.rotY,
      junctions: [],
    };
    climbables.push(wallBox);
    // Use 3 compact circles along the wall length so the snake can press flush against broad wall faces and corners
    const wallCos = Math.cos(ws.rotY);
    const wallSin = Math.sin(ws.rotY);
    const segSpan = Math.max(0, ws.w * 0.32);
    const colR = Math.max(0.38, ws.d * 0.44);
    for (const off of [-segSpan, 0, segSpan]) {
      obstacles.push({
        x: ws.x + off * wallCos,
        z: ws.z - off * wallSin,
        radius: colR,
      });
    }
  }

  // --- 4. WOODEN JUNGLE WATCHTOWER / OUTPOST PLATFORM (posts + elevated deck + nest!) ---
  const buildWoodenTower = (id: string, tx: number, tz: number) => {
    const ty = groundHeightAt(tx, tz) - 0.12;
    const tg = new THREE.Group();
    tg.position.set(tx, ty, tz);

    const deckH = 4.2;
    const halfSpan = 1.85;
    const postGeo = new THREE.CylinderGeometry(0.24, 0.28, deckH + 1.35, 8);
    const beamGeo = new THREE.BoxGeometry(halfSpan * 2 + 0.4, 0.26, 0.26);
    const deckGeo = new THREE.BoxGeometry(halfSpan * 2 + 0.6, 0.32, halfSpan * 2 + 0.6);
    disposables.push(postGeo, beamGeo, deckGeo);

    const deckId = `${id}_deck`;
    const corners: Array<[number, number]> = [
      [-halfSpan, -halfSpan],
      [halfSpan, -halfSpan],
      [-halfSpan, halfSpan],
      [halfSpan, halfSpan],
    ];

    corners.forEach(([cx, cz], idx) => {
      const post = new THREE.Mesh(postGeo, woodBeamMat);
      post.position.set(cx, (deckH + 1.35) * 0.5, cz);
      post.castShadow = !isSoftwareGl;
      tg.add(post);

      // Register every timber post as a climbable wooden cylinder linked to the deck!
      const postClimb: CylinderClimbSurface = {
        id: `${id}_post_${idx}`,
        shape: 'cylinder',
        kind: 'wood',
        label: 'Timber Watchtower Post',
        x: tx + cx,
        baseY: ty,
        z: tz + cz,
        height: deckH + 1.2,
        bottomRadius: 0.3,
        topRadius: 0.26,
        junctions: [],
      };
      climbables.push(postClimb);
      obstacles.push({ x: tx + cx, z: tz + cz, radius: 0.42 });
    });

    // Crossbeams & elevated wooden lookout deck
    const deck = new THREE.Mesh(deckGeo, woodPlankMat);
    deck.position.set(0, deckH, 0);
    deck.castShadow = !isSoftwareGl;
    deck.receiveShadow = !isSoftwareGl;
    tg.add(deck);

    for (const side of [-1, 1]) {
      const railZ = new THREE.Mesh(beamGeo, woodBeamMat);
      railZ.position.set(0, deckH + 0.95, side * halfSpan);
      tg.add(railZ);

      const brace = new THREE.Mesh(beamGeo, woodBeamMat);
      brace.position.set(0, deckH * 0.55, side * halfSpan);
      brace.rotation.z = side * 0.32;
      tg.add(brace);
    }

    // Sloping wooden ramp beam from ground up to the lookout deck (easy climb entry!)
    const rampPts: Vec3[] = [
      { x: tx + halfSpan + 3.2, y: groundHeightAt(tx + halfSpan + 3.2, tz) + 0.22, z: tz },
      { x: tx + halfSpan + 1.5, y: ty + deckH * 0.52, z: tz },
      { x: tx + halfSpan - 0.1, y: ty + deckH + 0.05, z: tz },
    ];
    const rampCurve = new THREE.CatmullRomCurve3(rampPts.map((p) => new THREE.Vector3(p.x - tx, p.y - ty, p.z - tz)));
    const rampGeo = new THREE.TubeGeometry(rampCurve, 10, 0.26, 7, false);
    const rampMesh = new THREE.Mesh(rampGeo, woodBeamMat);
    rampMesh.castShadow = !isSoftwareGl;
    tg.add(rampMesh);
    disposables.push(rampGeo);

    const rampClimb = buildCurveClimbSurface(
      `${id}_ramp`,
      'wood',
      'Wooden Outpost Beam',
      rampPts,
      0.28,
      0.26,
      6,
      true,
      false,
      [],
    );
    climbables.push(rampClimb);

    const deckClimb: BoxClimbSurface = {
      id: deckId,
      shape: 'box',
      kind: 'wood',
      label: 'Wooden Watchtower Deck',
      cx: tx,
      cy: ty + deckH,
      cz: tz,
      hx: halfSpan + 0.3,
      hy: 0.24,
      hz: halfSpan + 0.3,
      rotY: 0,
      junctions: [],
    };
    climbables.push(deckClimb);

    // Interactive bird nest atop the wooden lookout deck!
    spawnNest(
      `nest_${id}`,
      { x: tx - 0.6, y: ty + deckH + 0.2, z: tz - 0.5 },
      'Watchtower Bird Nest',
      65,
      34,
    );

    group.add(tg);
    cameraOccluders.push(tg);
  };

  buildWoodenTower('wood_tower_jungle', -14.2, -10.5);
  buildWoodenTower('wood_tower_river', 21.5, 6.5);

  return {
    group,
    climbables,
    nests,
    obstacles,
    cameraOccluders,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
