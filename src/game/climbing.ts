import type { SpinePoint } from './types';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type ClimbSurfaceKind =
  | 'trunk'
  | 'small_tree'
  | 'branch'
  | 'fallen_tree'
  | 'rock'
  | 'ruin'
  | 'wall'
  | 'wood';

export interface ClimbJunction {
  /** Normalized position [0..1] along the source surface */
  atS: number;
  /** Azimuth angle (rad) around a trunk, if applicable */
  atTheta?: number;
  /** Target surface id to transition onto */
  targetId: string;
  /** Entry parameter [0..1] on the target surface */
  targetT: number;
  /** Preferred angle on target surface */
  targetTheta?: number;
}

export interface CylinderClimbSurface {
  id: string;
  shape: 'cylinder';
  kind: ClimbSurfaceKind;
  label: string;
  x: number;
  baseY: number;
  z: number;
  height: number;
  bottomRadius: number;
  topRadius: number;
  /** Optional subtle trunk lean offset at top */
  leanX?: number;
  leanZ?: number;
  junctions: ClimbJunction[];
}

export interface CurveClimbSurface {
  id: string;
  shape: 'curve';
  kind: ClimbSurfaceKind;
  label: string;
  /** Piecewise-sampled polyline / Catmull-Rom points along centerline */
  points: Vec3[];
  /** Radius at each point */
  radii: number[];
  /** Cumulative arc lengths (computed lazily or precomputed) */
  arcLengths: number[];
  totalLength: number;
  /** Whether the snake can dismount to ground near t=0 or t=1 */
  touchesGroundStart: boolean;
  touchesGroundEnd: boolean;
  junctions: ClimbJunction[];
}

export interface BoxClimbSurface {
  id: string;
  shape: 'box';
  kind: ClimbSurfaceKind;
  label: string;
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  rotY: number;
  /** Optional connected box/structure junctions */
  junctions: ClimbJunction[];
}

export interface DomeClimbSurface {
  id: string;
  shape: 'dome';
  kind: ClimbSurfaceKind;
  label: string;
  cx: number;
  cy: number;
  cz: number;
  rx: number;
  ry: number;
  rz: number;
  junctions: ClimbJunction[];
}

export type ClimbableSurface =
  | CylinderClimbSurface
  | CurveClimbSurface
  | BoxClimbSurface
  | DomeClimbSurface;

export interface SurfaceContact {
  surface: ClimbableSurface;
  /** Point on the exterior surface offset by bodyOffset along normal */
  pos: Vec3;
  /** Outward unit surface normal */
  normal: Vec3;
  /** Forward unit tangent hint along surface */
  tangent: Vec3;
  /** Distance from query point to exterior surface */
  distance: number;
  /** Parametric coords for cylinder/curve */
  paramS: number;
  paramTheta: number;
}

export interface ActiveClimbState {
  surfaceId: string;
  kind: ClimbSurfaceKind;
  label: string;
  /** Parametric height/arc fraction [0..1] for cylinder/curve */
  s: number;
  /** Angle around trunk or branch cross-section (radians) */
  theta: number;
  /** Helical wrap sign (+1 or -1) on vertical trunks */
  coilSign: 1 | -1;
  /** Direction along a branch (+1 toward tip, -1 toward base) */
  branchDir: 1 | -1;
  /** Current world position of head contact */
  pos: Vec3;
  /** Current outward surface normal */
  normal: Vec3;
  /** Current forward unit tangent of head along the surface */
  tangent: Vec3;
  /** Brief cooldown after switching surfaces so junctions don't oscillate */
  transferCooldown: number;
  /** True when resting stationary on a branch or elevated ledge */
  isResting: boolean;
  /** True when moving with Shift stamina boost */
  isFastClimbing: boolean;
}

export interface ClimbPathSample {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  tx: number;
  ty: number;
  tz: number;
  distFromStart: number;
}

export function normalize3(x: number, y: number, z: number): Vec3 {
  const len = Math.hypot(x, y, z);
  if (len < 1e-6) return { x: 0, y: 1, z: 0 };
  return { x: x / len, y: y / len, z: z / len };
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function dot3(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function buildCurveClimbSurface(
  id: string,
  kind: ClimbSurfaceKind,
  label: string,
  controlPoints: Vec3[],
  startRadius: number,
  endRadius: number,
  samplesPerSegment = 6,
  touchesGroundStart = false,
  touchesGroundEnd = false,
  junctions: ClimbJunction[] = [],
): CurveClimbSurface {
  const points: Vec3[] = [];
  const radii: number[] = [];

  if (controlPoints.length < 2) {
    const p = controlPoints[0] ?? { x: 0, y: 0, z: 0 };
    points.push({ ...p }, { x: p.x, y: p.y + 1, z: p.z });
    radii.push(startRadius, endRadius);
  } else {
    // Catmull-Rom smooth subdivision across control points
    const n = controlPoints.length;
    const totalSteps = (n - 1) * samplesPerSegment;
    for (let step = 0; step <= totalSteps; step++) {
      const u = step / totalSteps;
      const segF = u * (n - 1);
      const i = Math.min(n - 2, Math.floor(segF));
      const t = segF - i;

      const p0 = controlPoints[Math.max(0, i - 1)];
      const p1 = controlPoints[i];
      const p2 = controlPoints[Math.min(n - 1, i + 1)];
      const p3 = controlPoints[Math.min(n - 1, i + 2)];

      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * t +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);

      points.push({ x, y, z });
      radii.push(startRadius + (endRadius - startRadius) * u);
    }
  }

  const arcLengths: number[] = [0];
  let totalLength = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    const dz = points[i].z - points[i - 1].z;
    totalLength += Math.hypot(dx, dy, dz);
    arcLengths.push(totalLength);
  }

  return {
    id,
    shape: 'curve',
    kind,
    label,
    points,
    radii,
    arcLengths,
    totalLength: Math.max(0.01, totalLength),
    touchesGroundStart,
    touchesGroundEnd,
    junctions,
  };
}

/** Evaluate centerline point, unit axis tangent, and radius on a CurveClimbSurface at s in [0..1] */
export function sampleCurveCenterline(
  curve: CurveClimbSurface,
  s: number,
): { center: Vec3; axis: Vec3; radius: number } {
  const clamped = clamp(s, 0, 1);
  const targetDist = clamped * curve.totalLength;
  const pts = curve.points;
  const arcs = curve.arcLengths;

  let idx = 0;
  for (let i = 1; i < arcs.length; i++) {
    if (arcs[i] >= targetDist) {
      idx = i - 1;
      break;
    }
    idx = i - 1;
  }

  const segLen = Math.max(1e-5, arcs[idx + 1] - arcs[idx]);
  const frac = clamp((targetDist - arcs[idx]) / segLen, 0, 1);
  const a = pts[idx];
  const b = pts[Math.min(pts.length - 1, idx + 1)];

  const center = {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    z: a.z + (b.z - a.z) * frac,
  };
  const axis = normalize3(b.x - a.x, b.y - a.y, b.z - a.z);
  const rA = curve.radii[idx];
  const rB = curve.radii[Math.min(curve.radii.length - 1, idx + 1)];
  return { center, axis, radius: rA + (rB - rA) * frac };
}

/** Compute surface point & outward normal on a curve at (s, theta) where theta=0 is the top of the branch */
export function evalCurveSurface(
  curve: CurveClimbSurface,
  s: number,
  theta: number,
  bodyOffset: number,
): { pos: Vec3; normal: Vec3; axis: Vec3; ringTangent: Vec3 } {
  const { center, axis, radius } = sampleCurveCenterline(curve, s);
  // Reference up vector not collinear with axis
  const refUp = Math.abs(axis.y) > 0.92 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  const side = normalize3(
    cross3(refUp, axis).x,
    cross3(refUp, axis).y,
    cross3(refUp, axis).z,
  );
  const upPerp = normalize3(
    cross3(axis, side).x,
    cross3(axis, side).y,
    cross3(axis, side).z,
  );

  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const normal = normalize3(
    upPerp.x * cosT + side.x * sinT,
    upPerp.y * cosT + side.y * sinT,
    upPerp.z * cosT + side.z * sinT,
  );
  const ringTangent = normalize3(
    -upPerp.x * sinT + side.x * cosT,
    -upPerp.y * sinT + side.y * cosT,
    -upPerp.z * sinT + side.z * cosT,
  );
  const r = radius + bodyOffset;
  const pos = {
    x: center.x + normal.x * r,
    y: center.y + normal.y * r,
    z: center.z + normal.z * r,
  };
  return { pos, normal, axis, ringTangent };
}

/** Evaluate surface point, outward normal, and trunk axis on a CylinderClimbSurface at (s, theta) */
export function evalCylinderSurface(
  cyl: CylinderClimbSurface,
  s: number,
  theta: number,
  bodyOffset: number,
): { pos: Vec3; normal: Vec3; axis: Vec3; ringTangent: Vec3 } {
  const clamped = clamp(s, 0, 1);
  const lx = cyl.leanX ?? 0;
  const lz = cyl.leanZ ?? 0;
  const cx = cyl.x + lx * clamped;
  const cy = cyl.baseY + cyl.height * clamped;
  const cz = cyl.z + lz * clamped;
  const radius = cyl.bottomRadius + (cyl.topRadius - cyl.bottomRadius) * clamped + bodyOffset;

  const axis = normalize3(lx, cyl.height, lz);
  const nx = Math.cos(theta);
  const nz = Math.sin(theta);
  // Slight slope tilt for tapered cylinder normal
  const taperSlope = (cyl.bottomRadius - cyl.topRadius) / Math.max(0.5, cyl.height);
  const normal = normalize3(nx, taperSlope * 0.4, nz);
  const ringTangent = normalize3(-Math.sin(theta), 0, Math.cos(theta));

  return {
    pos: {
      x: cx + nx * radius,
      y: cy,
      z: cz + nz * radius,
    },
    normal,
    axis,
    ringTangent,
  };
}

/** Project any world point onto the nearest exterior face/top of a BoxClimbSurface */
export function projectOntoBoxSurface(
  box: BoxClimbSurface,
  worldPos: Vec3,
  bodyOffset: number,
): { pos: Vec3; normal: Vec3; distance: number } {
  const cosR = Math.cos(-box.rotY);
  const sinR = Math.sin(-box.rotY);
  const dx = worldPos.x - box.cx;
  const dy = worldPos.y - box.cy;
  const dz = worldPos.z - box.cz;
  const lx = dx * cosR - dz * sinR;
  const lz = dx * sinR + dz * cosR;
  const ly = dy;

  const hx = box.hx;
  const hy = box.hy;
  const hz = box.hz;

  const cx = clamp(lx, -hx, hx);
  const cy = clamp(ly, -hy, hy);
  const cz = clamp(lz, -hz, hz);

  let localSurfX = cx;
  let localSurfY = cy;
  let localSurfZ = cz;
  let lnx = 0;
  let lny = 1;
  let lnz = 0;

  const outside = lx !== cx || ly !== cy || lz !== cz;
  let dist: number;
  if (outside) {
    const ox = lx - cx;
    const oy = ly - cy;
    const oz = lz - cz;
    dist = Math.hypot(ox, oy, oz);
    const n = normalize3(ox, oy, oz);
    lnx = n.x;
    lny = n.y;
    lnz = n.z;
  } else {
    // Inside box: push out to nearest face (preferring sides and top, never underside)
    const dX = hx - Math.abs(lx);
    const dZ = hz - Math.abs(lz);
    const dTop = hy - ly;
    if (dTop <= dX && dTop <= dZ) {
      localSurfY = hy;
      lnx = 0;
      lny = 1;
      lnz = 0;
      dist = dTop;
    } else if (dX <= dZ) {
      localSurfX = lx >= 0 ? hx : -hx;
      lnx = lx >= 0 ? 1 : -1;
      lny = 0;
      lnz = 0;
      dist = dX;
    } else {
      localSurfZ = lz >= 0 ? hz : -hz;
      lnx = 0;
      lny = 0;
      lnz = lz >= 0 ? 1 : -1;
      dist = dZ;
    }
  }

  // Offset outward by bodyOffset so snake belly sits flush on surface
  const finalLX = localSurfX + lnx * bodyOffset;
  const finalLY = localSurfY + lny * bodyOffset;
  const finalLZ = localSurfZ + lnz * bodyOffset;

  const cosW = Math.cos(box.rotY);
  const sinW = Math.sin(box.rotY);
  const wx = box.cx + (finalLX * cosW - finalLZ * sinW);
  const wz = box.cz + (finalLX * sinW + finalLZ * cosW);
  const wy = box.cy + finalLY;

  const wnx = lnx * cosW - lnz * sinW;
  const wnz = lnx * sinW + lnz * cosW;
  const normal = normalize3(wnx, lny, wnz);

  return {
    pos: { x: wx, y: wy, z: wz },
    normal,
    distance: Math.max(0, dist - bodyOffset),
  };
}

/** Project any world point onto the exterior of a DomeClimbSurface (rock / boulder ellipsoid) */
export function projectOntoDomeSurface(
  dome: DomeClimbSurface,
  worldPos: Vec3,
  bodyOffset: number,
): { pos: Vec3; normal: Vec3; distance: number } {
  const rx = Math.max(0.25, dome.rx);
  const ry = Math.max(0.25, dome.ry);
  const rz = Math.max(0.25, dome.rz);

  const dx = worldPos.x - dome.cx;
  const dy = Math.max(-ry * 0.45, worldPos.y - dome.cy);
  const dz = worldPos.z - dome.cz;

  const sx = dx / rx;
  const sy = dy / ry;
  const sz = dz / rz;
  const k = Math.hypot(sx, sy, sz) || 1;

  const surfX = dome.cx + (sx / k) * rx;
  const surfY = dome.cy + (sy / k) * ry;
  const surfZ = dome.cz + (sz / k) * rz;

  // True ellipsoid gradient normal: (x/rx^2, y/ry^2, z/rz^2)
  const normal = normalize3(
    (surfX - dome.cx) / (rx * rx),
    (surfY - dome.cy) / (ry * ry),
    (surfZ - dome.cz) / (rz * rz),
  );

  const pos = {
    x: surfX + normal.x * bodyOffset,
    y: surfY + normal.y * bodyOffset,
    z: surfZ + normal.z * bodyOffset,
  };

  const rawDist = Math.hypot(worldPos.x - surfX, worldPos.y - surfY, worldPos.z - surfZ);
  return { pos, normal, distance: Math.max(0, rawDist - bodyOffset) };
}

/**
 * Scan nearby climbable surfaces in front of or immediately adjacent to the snake head.
 * Returns the closest suitable climbing contact if within `maxDetectDist`.
 */
export function detectClimbableSurface(
  surfaces: ClimbableSurface[],
  headPos: Vec3,
  headYaw: number,
  bodyOffset: number,
  maxDetectDist = 1.65,
  excludeId?: string,
): SurfaceContact | null {
  const fwdX = Math.sin(headYaw);
  const fwdZ = Math.cos(headYaw);
  // Slightly look ahead of the head snout
  const probe: Vec3 = {
    x: headPos.x + fwdX * 0.55,
    y: headPos.y + 0.32,
    z: headPos.z + fwdZ * 0.55,
  };

  let best: SurfaceContact | null = null;
  let bestScore = Infinity;

  for (const s of surfaces) {
    if (s.id === excludeId) continue;

    if (s.shape === 'cylinder') {
      const horizDist = Math.hypot(probe.x - s.x, probe.z - s.z);
      const maxR = Math.max(s.bottomRadius, s.topRadius);
      if (horizDist > maxR + maxDetectDist + 1.5) continue;
      if (probe.y < s.baseY - 1.2 || probe.y > s.baseY + s.height + 1.2) continue;

      const paramS = clamp((probe.y - s.baseY) / Math.max(0.5, s.height), 0.04, 0.96);
      const cx = s.x + (s.leanX ?? 0) * paramS;
      const cz = s.z + (s.leanZ ?? 0) * paramS;
      const paramTheta = Math.atan2(probe.z - cz, probe.x - cx);
      const evalRes = evalCylinderSurface(s, paramS, paramTheta, bodyOffset);
      const radialDist = Math.hypot(probe.x - cx, probe.z - cz) - (s.bottomRadius + (s.topRadius - s.bottomRadius) * paramS);
      const dist = Math.max(0, radialDist - bodyOffset);

      if (dist <= maxDetectDist) {
        // Favor surfaces the snake is facing
        const toSurf = normalize3(cx - headPos.x, 0, cz - headPos.z);
        const facing = toSurf.x * fwdX + toSurf.z * fwdZ;
        if (facing < -0.15 && dist > 0.45) continue;
        const score = dist - facing * 0.32;
        if (score < bestScore) {
          bestScore = score;
          best = {
            surface: s,
            pos: evalRes.pos,
            normal: evalRes.normal,
            tangent: evalRes.axis,
            distance: dist,
            paramS,
            paramTheta,
          };
        }
      }
    } else if (s.shape === 'curve') {
      // Quick coarse check against curve endpoints & midpoint
      let bestSampleIdx = 0;
      let bestD2 = Infinity;
      for (let i = 0; i < s.points.length; i++) {
        const pt = s.points[i];
        const dx = probe.x - pt.x;
        const dy = probe.y - pt.y;
        const dz = probe.z - pt.z;
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestSampleIdx = i;
        }
      }
      const closestPt = s.points[bestSampleIdx];
      const closestR = s.radii[bestSampleIdx];
      const dist = Math.max(0, Math.sqrt(bestD2) - closestR - bodyOffset);
      if (dist <= maxDetectDist) {
        const paramS = s.arcLengths[bestSampleIdx] / s.totalLength;
        // Prefer top of fallen tree/branch (theta = 0)
        const evalRes = evalCurveSurface(s, paramS, 0, bodyOffset);
        const toSurf = normalize3(closestPt.x - headPos.x, 0, closestPt.z - headPos.z);
        const facing = toSurf.x * fwdX + toSurf.z * fwdZ;
        const score = dist - facing * 0.25;
        if (score < bestScore) {
          bestScore = score;
          best = {
            surface: s,
            pos: evalRes.pos,
            normal: evalRes.normal,
            tangent: evalRes.axis,
            distance: dist,
            paramS,
            paramTheta: 0,
          };
        }
      }
    } else if (s.shape === 'box') {
      const approxR = Math.hypot(s.hx, s.hy, s.hz);
      if (Math.hypot(probe.x - s.cx, probe.y - s.cy, probe.z - s.cz) > approxR + maxDetectDist + 1.2) {
        continue;
      }
      const proj = projectOntoBoxSurface(s, probe, bodyOffset);
      if (proj.distance <= maxDetectDist) {
        const toSurf = normalize3(proj.pos.x - headPos.x, 0, proj.pos.z - headPos.z);
        const facing = toSurf.x * fwdX + toSurf.z * fwdZ;
        if (facing < -0.2 && proj.distance > 0.45) continue;
        const score = proj.distance - facing * 0.28;
        if (score < bestScore) {
          bestScore = score;
          const upTangent = Math.abs(proj.normal.y) > 0.7 ? { x: fwdX, y: 0, z: fwdZ } : { x: 0, y: 1, z: 0 };
          best = {
            surface: s,
            pos: proj.pos,
            normal: proj.normal,
            tangent: normalize3(upTangent.x, upTangent.y, upTangent.z),
            distance: proj.distance,
            paramS: 0,
            paramTheta: 0,
          };
        }
      }
    } else if (s.shape === 'dome') {
      const maxR = Math.max(s.rx, s.ry, s.rz);
      if (Math.hypot(probe.x - s.cx, probe.y - s.cy, probe.z - s.cz) > maxR + maxDetectDist + 1.0) {
        continue;
      }
      const proj = projectOntoDomeSurface(s, probe, bodyOffset);
      if (proj.distance <= maxDetectDist) {
        const toSurf = normalize3(s.cx - headPos.x, 0, s.cz - headPos.z);
        const facing = toSurf.x * fwdX + toSurf.z * fwdZ;
        if (facing < -0.15 && proj.distance > 0.45) continue;
        const score = proj.distance - facing * 0.25;
        if (score < bestScore) {
          bestScore = score;
          const upTan = normalize3(
            0 - proj.normal.x * proj.normal.y,
            1 - proj.normal.y * proj.normal.y,
            0 - proj.normal.z * proj.normal.y,
          );
          best = {
            surface: s,
            pos: proj.pos,
            normal: proj.normal,
            tangent: upTan,
            distance: proj.distance,
            paramS: 0,
            paramTheta: 0,
          };
        }
      }
    }
  }

  return best;
}

/** Create an initial ActiveClimbState from a detected SurfaceContact */
export function beginClimbFromContact(
  contact: SurfaceContact,
  headYaw: number,
): ActiveClimbState {
  const s = contact.surface;
  let branchDir: 1 | -1 = 1;
  if (s.shape === 'curve') {
    const fwdX = Math.sin(headYaw);
    const fwdZ = Math.cos(headYaw);
    const dot = contact.tangent.x * fwdX + contact.tangent.z * fwdZ;
    branchDir = dot >= 0 ? 1 : -1;
  }

  const tangent =
    s.shape === 'curve' && branchDir === -1
      ? { x: -contact.tangent.x, y: -contact.tangent.y, z: -contact.tangent.z }
      : { ...contact.tangent };

  return {
    surfaceId: s.id,
    kind: s.kind,
    label: s.label,
    s: contact.paramS,
    theta: contact.paramTheta,
    coilSign: 1,
    branchDir,
    pos: { ...contact.pos },
    normal: { ...contact.normal },
    tangent,
    transferCooldown: 0.28,
    isResting: false,
    isFastClimbing: false,
  };
}

export interface StepClimbInput {
  state: ActiveClimbState;
  surfaceMap: Map<string, ClimbableSurface>;
  forwardInput: number; // W/S in [-1..1]
  lateralInput: number; // A (+1) / D (-1)
  climbSpeed: number; // m/s
  isFastClimb: boolean;
  bodyOffset: number;
  groundSampler: (x: number, z: number) => number;
  dt: number;
}

export interface StepClimbResult {
  dismounted: boolean;
  movedDistance: number;
  transferredTo?: string;
}

/**
 * Pure collision-aware 3D climbing kinematics step:
 * - Tree trunks: helical coiling upward/downward + A/D wrap steering + automatic branch junction transfers.
 * - Curved branches & fallen trees: smooth arc-length crawl along centerline + circumferential roll + resting perch.
 * - Stone ruins, walls & wooden structures: smooth surface crawl + 90-degree corner wrap + cresting onto top lintels.
 * - Rocks & boulders: smooth ellipsoid surface climbing up & over outcrops.
 */
export function stepClimbingMotion(input: StepClimbInput): StepClimbResult {
  const { state, surfaceMap, forwardInput, lateralInput, climbSpeed, bodyOffset, groundSampler, dt } =
    input;
  const surface = surfaceMap.get(state.surfaceId);
  if (!surface) {
    return { dismounted: true, movedDistance: 0 };
  }

  state.transferCooldown = Math.max(0, state.transferCooldown - dt);
  state.isFastClimbing = input.isFastClimb && (Math.abs(forwardInput) > 0.05 || Math.abs(lateralInput) > 0.05);

  const prevX = state.pos.x;
  const prevY = state.pos.y;
  const prevZ = state.pos.z;

  const isMoving = Math.abs(forwardInput) > 0.04 || Math.abs(lateralInput) > 0.04;
  state.isResting = !isMoving && (surface.shape === 'curve' || state.pos.y > groundSampler(state.pos.x, state.pos.z) + 1.2);

  if (surface.shape === 'cylinder') {
    // Coiling around tree trunk!
    // Moving W/S advances vertically AND naturally coils helically around the circumference.
    if (Math.abs(lateralInput) > 0.15) {
      state.coilSign = lateralInput > 0 ? 1 : -1;
    }

    const rAtS =
      surface.bottomRadius +
      (surface.topRadius - surface.bottomRadius) * clamp(state.s, 0, 1) +
      bodyOffset;
    const invR = 1 / Math.max(0.32, rAtS);

    // Helical pitch: climbs ~65% vertically and ~75% circumferentially for realistic serpent trunk-wrapping!
    const vertVel = forwardInput * climbSpeed * 0.78;
    const autoCoilVel = forwardInput * climbSpeed * 0.82 * state.coilSign;
    const manualWrapVel = lateralInput * climbSpeed * 1.05;

    const nextS = state.s + (vertVel * dt) / Math.max(0.5, surface.height);
    const nextTheta = state.theta + ((autoCoilVel + manualWrapVel) * invR) * dt;

    // Check smooth safe descent back to ground
    if (nextS <= 0.025 && forwardInput < -0.1) {
      const groundY = groundSampler(state.pos.x, state.pos.z);
      if (surface.baseY + nextS * surface.height <= groundY + 0.55) {
        return { dismounted: true, movedDistance: 0 };
      }
    }

    state.s = clamp(nextS, 0.02, 0.96);
    state.theta = nextTheta;

    // Check smooth trunk -> branch junction transfer!
    if (state.transferCooldown <= 0 && surface.junctions.length > 0 && isMoving) {
      for (const j of surface.junctions) {
        const ds = Math.abs(state.s - j.atS);
        const angleDiff =
          j.atTheta !== undefined ? Math.abs(wrapAngle(state.theta - j.atTheta)) : 0;
        if (ds < 0.085 && angleDiff < 0.95 && (forwardInput > 0.1 || Math.abs(lateralInput) > 0.2)) {
          const target = surfaceMap.get(j.targetId);
          if (target && target.shape === 'curve') {
            state.surfaceId = target.id;
            state.kind = target.kind;
            state.label = target.label;
            state.s = j.targetT;
            state.theta = j.targetTheta ?? 0;
            state.branchDir = j.targetT < 0.5 ? 1 : -1;
            state.transferCooldown = 0.65;
            const res = evalCurveSurface(target, state.s, state.theta, bodyOffset);
            state.pos = res.pos;
            state.normal = res.normal;
            state.tangent =
              state.branchDir === 1
                ? res.axis
                : { x: -res.axis.x, y: -res.axis.y, z: -res.axis.z };
            return {
              dismounted: false,
              movedDistance: Math.hypot(
                state.pos.x - prevX,
                state.pos.y - prevY,
                state.pos.z - prevZ,
              ),
              transferredTo: target.id,
            };
          }
        }
      }
    }

    const res = evalCylinderSurface(surface, state.s, state.theta, bodyOffset);
    state.pos = res.pos;
    state.normal = res.normal;

    if (isMoving) {
      const tan = normalize3(
        res.axis.x * vertVel + res.ringTangent.x * (autoCoilVel + manualWrapVel),
        res.axis.y * vertVel + res.ringTangent.y * (autoCoilVel + manualWrapVel),
        res.axis.z * vertVel + res.ringTangent.z * (autoCoilVel + manualWrapVel),
      );
      state.tangent = tan;
    }
  } else if (surface.shape === 'curve') {
    // Moving along a curved branch or fallen tree
    const moveAlong = forwardInput * climbSpeed * state.branchDir;
    const nextS = state.s + (moveAlong * dt) / surface.totalLength;
    // Gentle rolling around branch circumference (clamped so snake prefers dorsal top/sides unless intentionally rolling)
    const nextTheta = clamp(state.theta + lateralInput * 1.9 * dt, -Math.PI * 0.65, Math.PI * 0.65);

    // Check smooth junction back to parent trunk or connected branch
    if (state.transferCooldown <= 0 && surface.junctions.length > 0 && isMoving) {
      for (const j of surface.junctions) {
        const nearStart = j.atS <= 0.1 && nextS <= 0.04;
        const nearEnd = j.atS >= 0.9 && nextS >= 0.96;
        const nearMid = Math.abs(nextS - j.atS) < 0.06 && Math.abs(lateralInput) > 0.35;
        if (nearStart || nearEnd || nearMid) {
          const target = surfaceMap.get(j.targetId);
          if (target) {
            state.surfaceId = target.id;
            state.kind = target.kind;
            state.label = target.label;
            state.s = j.targetT;
            state.theta = j.targetTheta ?? 0;
            state.transferCooldown = 0.65;
            if (target.shape === 'cylinder') {
              const res = evalCylinderSurface(target, state.s, state.theta, bodyOffset);
              state.pos = res.pos;
              state.normal = res.normal;
              state.tangent = { x: -res.axis.x, y: -res.axis.y, z: -res.axis.z };
            } else if (target.shape === 'curve') {
              state.branchDir = j.targetT < 0.5 ? 1 : -1;
              const res = evalCurveSurface(target, state.s, state.theta, bodyOffset);
              state.pos = res.pos;
              state.normal = res.normal;
              state.tangent =
                state.branchDir === 1
                  ? res.axis
                  : { x: -res.axis.x, y: -res.axis.y, z: -res.axis.z };
            }
            return {
              dismounted: false,
              movedDistance: Math.hypot(
                state.pos.x - prevX,
                state.pos.y - prevY,
                state.pos.z - prevZ,
              ),
              transferredTo: target.id,
            };
          }
        }
      }
    }

    // Check ground dismount at ground-touching ends (e.g. fallen trees)
    if (surface.touchesGroundStart && nextS <= 0.02) {
      return { dismounted: true, movedDistance: 0 };
    }
    if (surface.touchesGroundEnd && nextS >= 0.98) {
      return { dismounted: true, movedDistance: 0 };
    }

    state.s = clamp(nextS, 0.02, 0.98);
    state.theta = nextTheta;

    const res = evalCurveSurface(surface, state.s, state.theta, bodyOffset);
    state.pos = res.pos;
    state.normal = res.normal;
    if (isMoving) {
      const dirSign = moveAlong >= 0 ? 1 : -1;
      state.tangent = normalize3(
        res.axis.x * dirSign + res.ringTangent.x * lateralInput * 0.35,
        res.axis.y * dirSign + res.ringTangent.y * lateralInput * 0.35,
        res.axis.z * dirSign + res.ringTangent.z * lateralInput * 0.35,
      );
    }
  } else if (surface.shape === 'box' || surface.shape === 'dome') {
    // General 3D surface tangent-plane crawling with exact surface re-projection!
    // Keeps body glued over corners, walls, lintels, roofs, and rounded boulders.
    const n = state.normal;
    // Project current tangent onto tangent plane
    let fwd = normalize3(
      state.tangent.x - n.x * dot3(state.tangent, n),
      state.tangent.y - n.y * dot3(state.tangent, n),
      state.tangent.z - n.z * dot3(state.tangent, n),
    );
    // Fallback if tangent became degenerate
    if (Math.hypot(fwd.x, fwd.y, fwd.z) < 0.2) {
      fwd = Math.abs(n.y) < 0.85 ? normalize3(0, 1, 0) : normalize3(0, 0, -1);
    }

    // Rotate heading smoothly in the surface tangent plane with A/D (lateralInput)
    const turnRate = 2.45;
    if (Math.abs(lateralInput) > 0.02) {
      const angle = lateralInput * turnRate * dt;
      const right = cross3(n, fwd);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      fwd = normalize3(
        fwd.x * cosA + right.x * sinA,
        fwd.y * cosA + right.y * sinA,
        fwd.z * cosA + right.z * sinA,
      );
    }

    // Advance along surface tangent with subtle inward adhesion so fast climbing hugs 90° ledges cleanly
    const stepDist = forwardInput * climbSpeed * dt;
    const adhesion = Math.abs(stepDist) * 0.25;
    const candidate: Vec3 = {
      x: state.pos.x + fwd.x * stepDist - n.x * adhesion,
      y: state.pos.y + fwd.y * stepDist - n.y * adhesion,
      z: state.pos.z + fwd.z * stepDist - n.z * adhesion,
    };

    // Check smooth transfer to a connected structure (e.g. Temple pillar -> overhead lintel!)
    if (state.transferCooldown <= 0 && surface.junctions.length > 0 && isMoving) {
      for (const j of surface.junctions) {
        const target = surfaceMap.get(j.targetId);
        if (target && target.shape === 'box') {
          const tProj = projectOntoBoxSurface(target, candidate, bodyOffset);
          if (tProj.distance < 0.42) {
            state.surfaceId = target.id;
            state.kind = target.kind;
            state.label = target.label;
            state.pos = tProj.pos;
            state.normal = tProj.normal;
            state.transferCooldown = 0.45;
            return {
              dismounted: false,
              movedDistance: Math.hypot(
                state.pos.x - prevX,
                state.pos.y - prevY,
                state.pos.z - prevZ,
              ),
              transferredTo: target.id,
            };
          }
        }
      }
    }

    const proj =
      surface.shape === 'box'
        ? projectOntoBoxSurface(surface, candidate, bodyOffset)
        : projectOntoDomeSurface(surface, candidate, bodyOffset);

    // Smoothly dismount when descending to ground level
    const groundY = groundSampler(proj.pos.x, proj.pos.z);
    if (proj.pos.y <= groundY + 0.36 && (forwardInput < -0.1 || (fwd.y < -0.25 && forwardInput > 0.1))) {
      return { dismounted: true, movedDistance: 0 };
    }

    // Smoothly blend normal across sharp 90-degree corners so body wraps convincingly
    const blendedNormal = normalize3(
      state.normal.x * 0.35 + proj.normal.x * 0.65,
      state.normal.y * 0.35 + proj.normal.y * 0.65,
      state.normal.z * 0.35 + proj.normal.z * 0.65,
    );

    state.pos = proj.pos;
    state.normal = blendedNormal;
    // Re-orthogonalize forward tangent against new normal
    state.tangent = normalize3(
      fwd.x - blendedNormal.x * dot3(fwd, blendedNormal),
      fwd.y - blendedNormal.y * dot3(fwd, blendedNormal),
      fwd.z - blendedNormal.z * dot3(fwd, blendedNormal),
    );
  }

  const movedDistance = Math.hypot(
    state.pos.x - prevX,
    state.pos.y - prevY,
    state.pos.z - prevZ,
  );
  return { dismounted: false, movedDistance };
}

/**
 * Push a new head position/orientation into the 3D climbing trail ribbon.
 * Used both on the ground (so the tail has continuous history before lifting onto a trunk!)
 * and while climbing across trunks, branches, rocks, and ruins.
 */
export function recordSpineTrailSample(
  trail: ClimbPathSample[],
  pos: Vec3,
  normal: Vec3,
  tangent: Vec3,
  minStep = 0.08,
  maxLength = 42,
): void {
  if (trail.length === 0) {
    trail.push({
      x: pos.x,
      y: pos.y,
      z: pos.z,
      nx: normal.x,
      ny: normal.y,
      nz: normal.z,
      tx: tangent.x,
      ty: tangent.y,
      tz: tangent.z,
      distFromStart: 0,
    });
    return;
  }

  const head = trail[trail.length - 1];
  const d = Math.hypot(pos.x - head.x, pos.y - head.y, pos.z - head.z);
  if (d < minStep) {
    // Update head orientation in place when stationary/turning
    head.nx = normal.x;
    head.ny = normal.y;
    head.nz = normal.z;
    head.tx = tangent.x;
    head.ty = tangent.y;
    head.tz = tangent.z;
    return;
  }

  trail.push({
    x: pos.x,
    y: pos.y,
    z: pos.z,
    nx: normal.x,
    ny: normal.y,
    nz: normal.z,
    tx: tangent.x,
    ty: tangent.y,
    tz: tangent.z,
    distFromStart: head.distFromStart + d,
  });

  // Trim excess old tail samples beyond maxLength
  const newestDist = trail[trail.length - 1].distFromStart;
  while (trail.length > 4 && newestDist - trail[1].distFromStart > maxLength) {
    trail.shift();
  }
}

/**
 * Sample full 3D spine segments from the recorded path trail so the front body,
 * middle body, and tail follow the EXACT climbing path over ground -> trunk -> branches -> corners
 * with exact arc-length spacing and subtle surface-tangent grip undulation.
 */
export function applyClimbingSpineFromTrail(
  segments: SpinePoint[],
  trail: ClimbPathSample[],
  spacing: number,
  gripWavePhase: number,
  gripWaveAmp: number,
): void {
  if (segments.length === 0 || trail.length === 0) return;

  const headSample = trail[trail.length - 1];
  const headDist = headSample.distFromStart;

  // Segment 0 = head
  segments[0].x = headSample.x;
  segments[0].y = headSample.y;
  segments[0].z = headSample.z;
  segments[0].nx = headSample.nx;
  segments[0].ny = headSample.ny;
  segments[0].nz = headSample.nz;
  segments[0].tx = headSample.tx;
  segments[0].ty = headSample.ty;
  segments[0].tz = headSample.tz;
  segments[0].yaw = Math.atan2(headSample.tx, headSample.tz);

  let cursor = trail.length - 1;
  for (let i = 1; i < segments.length; i++) {
    const targetDist = headDist - i * spacing;
    const seg = segments[i];

    // Walk backward along trail ribbon to find bracket [trail[cursor-1], trail[cursor]]
    while (cursor > 1 && trail[cursor - 1].distFromStart > targetDist) {
      cursor--;
    }

    const sB = trail[cursor];
    const sA = trail[Math.max(0, cursor - 1)];
    const span = Math.max(1e-5, sB.distFromStart - sA.distFromStart);

    let x: number;
    let y: number;
    let z: number;
    let nx: number;
    let ny: number;
    let nz: number;

    if (targetDist <= sA.distFromStart) {
      // Extrapolate smoothly behind oldest trail point if snake just started
      const extra = sA.distFromStart - targetDist;
      x = sA.x - sA.tx * extra;
      y = sA.y - sA.ty * extra;
      z = sA.z - sA.tz * extra;
      nx = sA.nx;
      ny = sA.ny;
      nz = sA.nz;
    } else {
      const f = clamp((targetDist - sA.distFromStart) / span, 0, 1);
      x = sA.x + (sB.x - sA.x) * f;
      y = sA.y + (sB.y - sA.y) * f;
      z = sA.z + (sB.z - sA.z) * f;
      const n = normalize3(
        sA.nx + (sB.nx - sA.nx) * f,
        sA.ny + (sB.ny - sA.ny) * f,
        sA.nz + (sB.nz - sA.nz) * f,
      );
      nx = n.x;
      ny = n.y;
      nz = n.z;
    }

    // Subtle surface-tangent muscular grip ripple (stays flush against surface normal!)
    const prev = segments[i - 1];
    const tan = normalize3(prev.x - x, prev.y - y, prev.z - z);
    if (gripWaveAmp > 0.0001) {
      const lat = cross3({ x: nx, y: ny, z: nz }, tan);
      const wave = Math.sin(gripWavePhase - i * 0.62) * gripWaveAmp * Math.min(1, i * 0.25);
      x += lat.x * wave;
      y += lat.y * wave;
      z += lat.z * wave;
    }

    const finalTan = normalize3(prev.x - x, prev.y - y, prev.z - z);
    seg.x = x;
    seg.y = y;
    seg.z = z;
    seg.nx = nx;
    seg.ny = ny;
    seg.nz = nz;
    seg.tx = finalTan.x;
    seg.ty = finalTan.y;
    seg.tz = finalTan.z;
    seg.yaw = Math.atan2(finalTan.x, finalTan.z);
  }
}

export function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}
