import type { BoxClimbSurface, ClimbSurfaceKind, ClimbableSurface } from './climbing';
import { PLAYABLE_RADIUS, getBiomeAt, getRiverCenterX, groundHeightAt } from './terrain';
import type { BiomeId, CreatureKind } from './types';

export type HabitatMode = 'aquatic_only' | 'semi_aquatic' | 'terrestrial' | 'aerial';

export interface CreatureBoundarySpec {
  habitatMode: HabitatMode;
  /** Climbable surface kinds this creature can physically climb or land on. Empty means ground/water only. */
  climbableSurfaces: readonly ClimbSurfaceKind[];
  /** Maximum vertical height difference (meters) above creature's position at which it can land a bite/strike. */
  maxVerticalAttackReach: number;
  /** Maximum water depth (meters) the creature will willingly wade into. */
  maxWaterDepth: number;
  /** Whether the creature flies over obstacles, walls, and terrain elevations. */
  canFlyOverObstacles: boolean;
  /** Maximum roam distance from spawn/home anchor before steering back into its ecological zone. */
  maxRoamRadius: number;
  /** Horizontal collision radius against trees, boulders, and stone walls. */
  collisionRadius: number;
  /** Allowed biomes for soft ecological containment (optional; bosses stay within their domain). */
  preferredBiomes: readonly BiomeId[];
  /** Optional max distance from river centerline (for strictly river-tethered creatures like caimans/fish). */
  maxRiverOffset?: number;
  /** Human-readable summary of physical boundaries. */
  summary: string;
}

const ALL_CLIMB_SURFACES: readonly ClimbSurfaceKind[] = [
  'trunk',
  'small_tree',
  'branch',
  'fallen_tree',
  'rock',
  'ruin',
  'wall',
  'wood',
];

export const CREATURE_BOUNDARIES: Record<CreatureKind, CreatureBoundarySpec> = {
  beetle: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['fallen_tree'],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 0.08,
    canFlyOverObstacles: false,
    maxRoamRadius: 16,
    collisionRadius: 0.28,
    preferredBiomes: ['jungle', 'swamp', 'riverlands'],
    summary: 'Forest floor & fallen logs · Avoids water',
  },
  cricket: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['fallen_tree'],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 0.08,
    canFlyOverObstacles: false,
    maxRoamRadius: 18,
    collisionRadius: 0.28,
    preferredBiomes: ['jungle', 'riverlands', 'desert'],
    summary: 'Dry ground & grass · Avoids water',
  },
  frog: {
    habitatMode: 'semi_aquatic',
    climbableSurfaces: [],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 1.4,
    canFlyOverObstacles: false,
    maxRoamRadius: 20,
    collisionRadius: 0.35,
    preferredBiomes: ['swamp', 'riverlands', 'jungle'],
    summary: 'Marsh & riverbanks · Cannot climb trees or walls',
  },
  rabbit: {
    habitatMode: 'terrestrial',
    climbableSurfaces: [],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 0.12,
    canFlyOverObstacles: false,
    maxRoamRadius: 24,
    collisionRadius: 0.45,
    preferredBiomes: ['jungle', 'riverlands'],
    summary: 'Dry forest clearings · Avoids deep water & cannot climb',
  },
  lizard: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['rock', 'fallen_tree'],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 0.1,
    canFlyOverObstacles: false,
    maxRoamRadius: 24,
    collisionRadius: 0.4,
    preferredBiomes: ['desert', 'mountains'],
    summary: 'Arid dunes & low rocks · Avoids water',
  },
  fish: {
    habitatMode: 'aquatic_only',
    climbableSurfaces: [],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 99,
    canFlyOverObstacles: false,
    maxRoamRadius: 42,
    collisionRadius: 0.35,
    preferredBiomes: ['riverlands', 'swamp'],
    maxRiverOffset: 5.2,
    summary: 'Strictly aquatic · Confined to river channel',
  },
  bird: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['branch', 'fallen_tree', 'rock', 'wood'],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 0.12,
    canFlyOverObstacles: false,
    maxRoamRadius: 24,
    collisionRadius: 0.42,
    preferredBiomes: ['jungle', 'riverlands'],
    summary: 'Forest clearings & low perches · Avoids deep water',
  },
  turtle: {
    habitatMode: 'semi_aquatic',
    climbableSurfaces: [],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 99,
    canFlyOverObstacles: false,
    maxRoamRadius: 22,
    collisionRadius: 0.55,
    preferredBiomes: ['riverlands', 'swamp'],
    maxRiverOffset: 16,
    summary: 'Riverbanks & shallows · Cannot climb',
  },
  deer: {
    habitatMode: 'terrestrial',
    climbableSurfaces: [],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 0.35,
    canFlyOverObstacles: false,
    maxRoamRadius: 28,
    collisionRadius: 0.85,
    preferredBiomes: ['jungle', 'riverlands'],
    summary: 'Open forest trails · Avoids deep water & cannot climb',
  },
  goat: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['rock'],
    maxVerticalAttackReach: 0,
    maxWaterDepth: 0.2,
    canFlyOverObstacles: false,
    maxRoamRadius: 26,
    collisionRadius: 0.75,
    preferredBiomes: ['mountains'],
    summary: 'Highland cliffs & boulders · Avoids water & trees',
  },
  crocodile: {
    habitatMode: 'semi_aquatic',
    climbableSurfaces: [],
    maxVerticalAttackReach: 0.9,
    maxWaterDepth: 99,
    canFlyOverObstacles: false,
    maxRoamRadius: 26,
    collisionRadius: 1.05,
    preferredBiomes: ['swamp', 'riverlands'],
    maxRiverOffset: 24,
    summary: 'Water & muddy banks · Cannot climb trees, rocks, or walls',
  },
  eagle: {
    habitatMode: 'aerial',
    climbableSurfaces: ALL_CLIMB_SURFACES,
    maxVerticalAttackReach: 18,
    maxWaterDepth: 99,
    canFlyOverObstacles: true,
    maxRoamRadius: 34,
    collisionRadius: 0.65,
    preferredBiomes: ['mountains', 'desert', 'jungle'],
    summary: 'Aerial hunter · Can swoop onto exposed trees, cliffs, and walls',
  },
  rival_snake: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['fallen_tree', 'rock'],
    maxVerticalAttackReach: 1.35,
    maxWaterDepth: 0.65,
    canFlyOverObstacles: false,
    maxRoamRadius: 26,
    collisionRadius: 0.62,
    preferredBiomes: ['jungle', 'desert', 'swamp', 'mountains'],
    summary: 'Ground & low ledges · Cannot climb tall trees or stone walls',
  },
  boss_jaguar: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['fallen_tree', 'rock', 'wood'],
    maxVerticalAttackReach: 2.35,
    maxWaterDepth: 0.7,
    canFlyOverObstacles: false,
    maxRoamRadius: 30,
    collisionRadius: 0.95,
    preferredBiomes: ['jungle'],
    summary: 'Jungle floor & low leaps (up to 2.3m) · Cannot climb high trunks or stone walls',
  },
  boss_caiman: {
    habitatMode: 'semi_aquatic',
    climbableSurfaces: [],
    maxVerticalAttackReach: 0.95,
    maxWaterDepth: 99,
    canFlyOverObstacles: false,
    maxRoamRadius: 28,
    collisionRadius: 1.25,
    preferredBiomes: ['riverlands', 'swamp'],
    maxRiverOffset: 22,
    summary: 'River & shorelines only · Cannot climb trees, rocks, ruins, or walls',
  },
  boss_titan_boa: {
    habitatMode: 'semi_aquatic',
    climbableSurfaces: ['fallen_tree', 'rock'],
    maxVerticalAttackReach: 1.8,
    maxWaterDepth: 99,
    canFlyOverObstacles: false,
    maxRoamRadius: 28,
    collisionRadius: 1.1,
    preferredBiomes: ['swamp', 'riverlands'],
    summary: 'Swamp water & marsh floor · Too heavy for high tree canopies or stone walls',
  },
  boss_pharaoh_cobra: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['rock', 'fallen_tree'],
    maxVerticalAttackReach: 1.65,
    maxWaterDepth: 0.15,
    canFlyOverObstacles: false,
    maxRoamRadius: 30,
    collisionRadius: 0.9,
    preferredBiomes: ['desert'],
    summary: 'Dry dunes & low sandstone · Avoids water & cannot climb tall trees or walls',
  },
  boss_golden_roc: {
    habitatMode: 'aerial',
    climbableSurfaces: ALL_CLIMB_SURFACES,
    maxVerticalAttackReach: 22,
    maxWaterDepth: 99,
    canFlyOverObstacles: true,
    maxRoamRadius: 36,
    collisionRadius: 0.85,
    preferredBiomes: ['mountains'],
    summary: 'Sky apex · Swoops freely onto exposed trees, walls, and cliffs',
  },
  boss_clouded_leopard: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['fallen_tree', 'rock', 'wood'],
    maxVerticalAttackReach: 2.5,
    maxWaterDepth: 0.75,
    canFlyOverObstacles: false,
    maxRoamRadius: 34,
    collisionRadius: 0.95,
    preferredBiomes: ['bamboo_forest'],
    summary: 'Bamboo terraces & agile leaps (up to 2.5m) · High canopies stay out of reach',
  },
  boss_horned_viper: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['rock', 'fallen_tree'],
    maxVerticalAttackReach: 1.75,
    maxWaterDepth: 0.15,
    canFlyOverObstacles: false,
    maxRoamRadius: 34,
    collisionRadius: 0.92,
    preferredBiomes: ['red_canyon'],
    summary: 'Crimson mesa floor & low sandstone ledges · Avoids water & cannot climb tall cliffs',
  },
  boss_magma_komodo: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['rock'],
    maxVerticalAttackReach: 1.45,
    maxWaterDepth: 0.35,
    canFlyOverObstacles: false,
    maxRoamRadius: 34,
    collisionRadius: 1.25,
    preferredBiomes: ['volcanic_caldera'],
    summary: 'Heavy volcanic ground predator · Too massive to climb trees, spires, or walls',
  },
  boss_sea_krait: {
    habitatMode: 'semi_aquatic',
    climbableSurfaces: ['fallen_tree', 'rock'],
    maxVerticalAttackReach: 1.85,
    maxWaterDepth: 99,
    canFlyOverObstacles: false,
    maxRoamRadius: 36,
    collisionRadius: 1.0,
    preferredBiomes: ['mangrove_lagoon', 'riverlands'],
    summary: 'Tidal lagoon channels & coastal shallows · Cannot climb high mangrove crowns or walls',
  },
  boss_savanna_lion: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['fallen_tree', 'rock', 'wood'],
    maxVerticalAttackReach: 2.4,
    maxWaterDepth: 0.65,
    canFlyOverObstacles: false,
    maxRoamRadius: 38,
    collisionRadius: 1.05,
    preferredBiomes: ['savanna'],
    summary: 'Open savanna plains & low boulders (up to 2.4m) · Cannot climb tall acacia canopies',
  },
  rival_sibling: {
    habitatMode: 'terrestrial',
    climbableSurfaces: ['fallen_tree', 'rock'],
    maxVerticalAttackReach: 1.65,
    maxWaterDepth: 1.2,
    canFlyOverObstacles: false,
    maxRoamRadius: 56,
    collisionRadius: 0.72,
    preferredBiomes: [
      'jungle',
      'riverlands',
      'swamp',
      'desert',
      'mountains',
      'bamboo_forest',
      'red_canyon',
      'volcanic_caldera',
      'mangrove_lagoon',
      'savanna',
    ],
    summary: 'Wandering brood rival · Hunts prey across biomes, cannot climb tall trees or walls',
  },
  boss_leviathan: {
    habitatMode: 'semi_aquatic',
    climbableSurfaces: ['fallen_tree', 'rock', 'wood'],
    maxVerticalAttackReach: 2.6,
    maxWaterDepth: 99,
    canFlyOverObstacles: false,
    maxRoamRadius: 36,
    collisionRadius: 1.35,
    preferredBiomes: ['jungle', 'riverlands'],
    summary: 'Primordial temple sovereign · Massive reach (2.6m), but high canopies stay out of reach',
  },
};

export interface CircularObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface TargetReachabilityInput {
  creatureKind: CreatureKind;
  creatureX: number;
  creatureY: number;
  creatureZ: number;
  attackRange: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetIsClimbing: boolean;
  targetClimbSurfaceKind: ClimbSurfaceKind | null;
  targetElevationAboveGround: number;
  obstacles?: readonly CircularObstacle[];
  climbables?: readonly ClimbableSurface[];
}

export type UnreachableReason =
  | 'out_of_range'
  | 'cannot_climb_surface'
  | 'out_of_vertical_reach'
  | 'blocked_by_wall'
  | 'outside_aquatic_domain';

export interface TargetReachabilityResult {
  canReachPerch: boolean;
  canAttackNow: boolean;
  reason?: UnreachableReason;
}

/**
 * Checks whether a 2D segment from (ax, az) to (bx, bz) intersects an oriented rectangular box (wall/ruin).
 */
function segmentIntersectsBoxXZ(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  box: BoxClimbSurface,
  margin = 0.08,
): boolean {
  const cos = Math.cos(-box.rotY);
  const sin = Math.sin(-box.rotY);

  const dax = ax - box.cx;
  const daz = az - box.cz;
  const lax = dax * cos - daz * sin;
  const laz = dax * sin + daz * cos;

  const dbx = bx - box.cx;
  const dbz = bz - box.cz;
  const lbx = dbx * cos - dbz * sin;
  const lbz = dbx * sin + dbz * cos;

  const minX = -(box.hx + margin);
  const maxX = box.hx + margin;
  const minZ = -(box.hz + margin);
  const maxZ = box.hz + margin;

  // Slab intersection test in local box XZ space
  let tMin = 0;
  let tMax = 1;
  const dx = lbx - lax;
  const dz = lbz - laz;

  if (Math.abs(dx) < 1e-6) {
    if (lax < minX || lax > maxX) return false;
  } else {
    let t1 = (minX - lax) / dx;
    let t2 = (maxX - lax) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-6) {
    if (laz < minZ || laz > maxZ) return false;
  } else {
    let t1 = (minZ - laz) / dz;
    let t2 = (maxZ - laz) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return false;
  }

  // Only count as blocking if intersection happens strictly between creature and target
  return tMax > 0.05 && tMin < 0.95;
}

/**
 * Checks whether a solid tree trunk / thick obstacle lies directly between creature and target.
 */
function segmentBlockedByTrunkOrWall(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  bz: number,
  obstacles?: readonly CircularObstacle[],
  climbables?: readonly ClimbableSurface[],
): boolean {
  if (climbables) {
    for (const s of climbables) {
      if (s.shape !== 'box') continue;
      const boxTop = s.cy + s.hy;
      const boxBottom = s.cy - s.hy;
      // Only blocks if wall spans the creature's strike altitude
      if (boxTop < ay + 0.4 || boxBottom > ay + 1.8) continue;
      if (segmentIntersectsBoxXZ(ax, az, bx, bz, s, 0.05)) {
        return true;
      }
    }
  }

  if (obstacles) {
    const segX = bx - ax;
    const segZ = bz - az;
    const segLenSq = segX * segX + segZ * segZ;
    if (segLenSq > 0.25) {
      for (const o of obstacles) {
        if (o.radius < 0.55) continue; // Only thick trunks/pillars/boulders block a bite line
        const t = Math.max(0, Math.min(1, ((o.x - ax) * segX + (o.z - az) * segZ) / segLenSq));
        if (t <= 0.12 || t >= 0.88) continue;
        const cx = ax + segX * t;
        const cz = az + segZ * t;
        const distSq = (cx - o.x) * (cx - o.x) + (cz - o.z) * (cz - o.z);
        const effR = o.radius * 0.82;
        if (distSq < effR * effR) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * Pure domain rule deciding whether a creature can physically reach & attack a target snake.
 * Enforces climbing surface boundaries (e.g. an Ancient River Caiman cannot attack a snake on a tree or wall),
 * vertical height reach limits, and solid wall/trunk line-of-sight blocking.
 */
export function evaluateCreatureAttackReachability(
  input: TargetReachabilityInput,
): TargetReachabilityResult {
  const boundary = CREATURE_BOUNDARIES[input.creatureKind];
  const horizDist = Math.hypot(input.targetX - input.creatureX, input.targetZ - input.creatureZ);
  const verticalGap = input.targetY - input.creatureY;

  if (boundary.habitatMode === 'aquatic_only') {
    return { canReachPerch: false, canAttackNow: false, reason: 'outside_aquatic_domain' };
  }

  // 1. Climbable surface boundary check (trees, walls, ruins, boulders, branches, wood)
  if (!boundary.canFlyOverObstacles && input.targetIsClimbing && input.targetClimbSurfaceKind) {
    const canClimbThatSurface = boundary.climbableSurfaces.includes(input.targetClimbSurfaceKind);
    // If creature cannot climb this surface at all (e.g. Caiman/Crocodile vs Tree/Wall/Ruin),
    // any climb elevation >= 0.45m safely removes the snake from its physical reach!
    if (!canClimbThatSurface && (input.targetElevationAboveGround >= 0.45 || verticalGap > boundary.maxVerticalAttackReach)) {
      return {
        canReachPerch: false,
        canAttackNow: false,
        reason: 'cannot_climb_surface',
      };
    }
  }

  // 2. Vertical height reach boundary (even if not climbing, e.g., airborne drop-ambush or high ledge)
  if (!boundary.canFlyOverObstacles) {
    if (
      verticalGap > boundary.maxVerticalAttackReach ||
      input.targetElevationAboveGround > boundary.maxVerticalAttackReach + 0.25
    ) {
      return {
        canReachPerch: false,
        canAttackNow: false,
        reason: 'out_of_vertical_reach',
      };
    }
    if (verticalGap < -(boundary.maxVerticalAttackReach + 1.2)) {
      return {
        canReachPerch: false,
        canAttackNow: false,
        reason: 'out_of_vertical_reach',
      };
    }
  } else {
    // Aerial creatures swoop down and need to be close vertically at the moment of impact
    if (Math.abs(verticalGap) > 2.6 && horizDist <= input.attackRange) {
      return {
        canReachPerch: true,
        canAttackNow: false,
        reason: 'out_of_vertical_reach',
      };
    }
  }

  // 3. Solid wall / thick trunk obstruction check for ground creatures
  if (
    !boundary.canFlyOverObstacles &&
    horizDist > 0.4 &&
    segmentBlockedByTrunkOrWall(
      input.creatureX,
      input.creatureY,
      input.creatureZ,
      input.targetX,
      input.targetZ,
      input.obstacles,
      input.climbables,
    )
  ) {
    return {
      canReachPerch: false,
      canAttackNow: false,
      reason: 'blocked_by_wall',
    };
  }

  // 4. Horizontal strike range check
  if (horizDist > input.attackRange) {
    return {
      canReachPerch: true,
      canAttackNow: false,
      reason: 'out_of_range',
    };
  }

  return {
    canReachPerch: true,
    canAttackNow: true,
  };
}

export interface MovementBoundaryParams {
  creatureKind: CreatureKind;
  prevX: number;
  prevZ: number;
  x: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  waterLevel: number;
  obstacles: readonly CircularObstacle[];
  climbables: readonly ClimbableSurface[];
}

export interface MovementBoundaryOutput {
  x: number;
  z: number;
  yaw: number;
  hitBoundary: boolean;
}

/**
 * Enforces spatial movement boundaries for a creature on every simulation step:
 * - World perimeter & ecological home-range leash
 * - Aquatic / semi-aquatic river & dry-land water-depth boundaries
 * - Solid collision pushout against tree trunks, boulders, stone walls, and ruins
 */
export function enforceCreatureMovementBoundaries(
  params: MovementBoundaryParams,
): MovementBoundaryOutput {
  const boundary = CREATURE_BOUNDARIES[params.creatureKind];
  let { x, z, yaw } = params;
  let hitBoundary = false;

  // Aerial creatures only respect outer world radius & wide home leash
  if (boundary.canFlyOverObstacles) {
    const rad = Math.hypot(x, z);
    if (rad > PLAYABLE_RADIUS - 4) {
      x *= (PLAYABLE_RADIUS - 4) / rad;
      z *= (PLAYABLE_RADIUS - 4) / rad;
      hitBoundary = true;
    }
    return { x, z, yaw, hitBoundary };
  }

  // 1. World perimeter boundary
  const worldRad = Math.hypot(x, z);
  const maxWorldR = PLAYABLE_RADIUS - 4;
  if (worldRad > maxWorldR) {
    x *= maxWorldR / worldRad;
    z *= maxWorldR / worldRad;
    yaw += Math.PI * 0.65;
    hitBoundary = true;
  }

  // 2. Habitat / water boundaries
  if (boundary.habitatMode === 'aquatic_only') {
    const biomeHere = getBiomeAt(x, z);
    if (biomeHere !== 'mangrove_lagoon') {
      const riverOffset = boundary.maxRiverOffset ?? 5.2;
      const rCenter = getRiverCenterX(z);
      if (x < rCenter - riverOffset || x > rCenter + riverOffset) {
        x = Math.max(rCenter - riverOffset, Math.min(rCenter + riverOffset, x));
        yaw += Math.PI * 0.6;
        hitBoundary = true;
      }
      if (z < -150 || z > 140) {
        z = Math.max(-150, Math.min(140, z));
        yaw += Math.PI * 0.7;
        hitBoundary = true;
      }
    }
  } else {
    // Dry land creatures refuse to walk into deep water beyond their wading limit
    const gnd = groundHeightAt(x, z);
    const waterDepth = params.waterLevel - gnd;
    if (waterDepth > boundary.maxWaterDepth) {
      const prevDepth = params.waterLevel - groundHeightAt(params.prevX, params.prevZ);
      if (prevDepth <= waterDepth) {
        x = params.prevX;
        z = params.prevZ;
        yaw += Math.PI * 0.75;
        hitBoundary = true;
      }
    }

    // River-tethered semi-aquatic creatures (Ancient River Caiman, Crocodile, Terrapin) stay near water/swamp/lagoon
    if (boundary.maxRiverOffset !== undefined) {
      const rCenter = getRiverCenterX(z);
      const biomeAtNext = getBiomeAt(x, z);
      const isWetBiome =
        biomeAtNext === 'swamp' ||
        biomeAtNext === 'riverlands' ||
        biomeAtNext === 'mangrove_lagoon';
      const distFromRiver = Math.abs(x - rCenter);
      if (!isWetBiome && distFromRiver > boundary.maxRiverOffset) {
        const pullDir = x > rCenter ? -1 : 1;
        x = rCenter - pullDir * boundary.maxRiverOffset;
        yaw = Math.atan2(rCenter - x, params.homeZ - z);
        hitBoundary = true;
      }
    }
  }

  // 3. Home ecological territory leash (hard cap at maxRoamRadius * 1.35)
  const hardLeash = boundary.maxRoamRadius * 1.35;
  const dhx = x - params.homeX;
  const dhz = z - params.homeZ;
  const distHome = Math.hypot(dhx, dhz);
  if (distHome > hardLeash) {
    const scale = hardLeash / distHome;
    x = params.homeX + dhx * scale;
    z = params.homeZ + dhz * scale;
    yaw = Math.atan2(params.homeX - x, params.homeZ - z);
    hitBoundary = true;
  }

  // 4. Solid circular obstacles (tree trunks, pillars, boulders)
  const rCol = boundary.collisionRadius;
  for (let i = 0; i < params.obstacles.length; i++) {
    const obs = params.obstacles[i];
    const dx = x - obs.x;
    const dz = z - obs.z;
    const minDist = obs.radius + rCol;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;
      x = obs.x + nx * minDist;
      z = obs.z + nz * minDist;
      hitBoundary = true;
    }
  }

  // 5. Solid oriented rectangular structures (stone ruin walls, walls, wooden structures)
  for (let i = 0; i < params.climbables.length; i++) {
    const s = params.climbables[i];
    if (s.shape !== 'box') continue;
    // Skip elevated bridges/roofs high above ground
    if (s.cy - s.hy > groundHeightAt(s.cx, s.cz) + 1.4) continue;

    const cos = Math.cos(-s.rotY);
    const sin = Math.sin(-s.rotY);
    const rx = x - s.cx;
    const rz = z - s.cz;
    const lx = rx * cos - rz * sin;
    const lz = rx * sin + rz * cos;

    const clampedX = Math.max(-s.hx, Math.min(s.hx, lx));
    const clampedZ = Math.max(-s.hz, Math.min(s.hz, lz));
    const dx = lx - clampedX;
    const dz = lz - clampedZ;
    const distSq = dx * dx + dz * dz;

    if (distSq < rCol * rCol) {
      let pushLx = 0;
      let pushLz = 0;
      if (distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = rCol - dist;
        pushLx = (dx / dist) * push;
        pushLz = (dz / dist) * push;
      } else {
        // Inside box: push out along shallowest axis
        const penX = s.hx - Math.abs(lx);
        const penZ = s.hz - Math.abs(lz);
        if (penX < penZ) {
          pushLx = (lx >= 0 ? 1 : -1) * (penX + rCol);
        } else {
          pushLz = (lz >= 0 ? 1 : -1) * (penZ + rCol);
        }
      }
      const wCos = Math.cos(s.rotY);
      const wSin = Math.sin(s.rotY);
      x += pushLx * wCos - pushLz * wSin;
      z += pushLx * wSin + pushLz * wCos;
      hitBoundary = true;
    }
  }

  return { x, z, yaw, hitBoundary };
}
