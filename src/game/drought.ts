import type { SeasonId } from './environment';
import { getRiverCenterX, SANCTUARIES } from './terrain';
import type { BiomeId, CreatureKind } from './types';

export interface WaterRefugeSpec {
  id: string;
  name: string;
  biome: BiomeId;
  x: number;
  z: number;
  radius: number;
}

/**
 * Six deep permanent water basins scattered across the 10-biome world that remain
 * submerged even when the Great Drought lowers regional water levels by -0.52m.
 * Surviving wildlife crowd these refuges to drink and hunt during drought.
 */
export const DROUGHT_WATER_REFUGES: readonly WaterRefugeSpec[] = [
  {
    id: 'waterfall_pool',
    name: 'Waterfall Plunge Pool',
    biome: 'riverlands',
    x: getRiverCenterX(-74),
    z: -74,
    radius: 15,
  },
  {
    id: 'central_basin',
    name: 'Deep River Basin',
    biome: 'riverlands',
    x: getRiverCenterX(-4),
    z: -4,
    radius: 17,
  },
  {
    id: 'southern_bayou',
    name: 'Misty Bayou Basin',
    biome: 'swamp',
    x: getRiverCenterX(104),
    z: 104,
    radius: 16,
  },
  {
    id: 'inner_oasis',
    name: 'Sunbaked Oasis',
    biome: 'desert',
    x: -54,
    z: -38,
    radius: 12,
  },
  {
    id: 'deep_oasis',
    name: 'Grand Dune Oasis',
    biome: 'desert',
    x: -118,
    z: -32,
    radius: 14,
  },
  {
    id: 'mangrove_basin',
    name: 'Tidal Mangrove Basin',
    biome: 'mangrove_lagoon',
    x: 94,
    z: 102,
    radius: 15,
  },
];

export type DroughtSpeciesGroup =
  | 'herbivore'
  | 'water_dependent'
  | 'resilient_prey'
  | 'predator'
  | 'boss';

const HERBIVORE_KINDS = new Set<CreatureKind>(['deer', 'rabbit', 'goat', 'bird']);
const WATER_DEPENDENT_KINDS = new Set<CreatureKind>(['frog', 'turtle', 'fish']);
const RESILIENT_PREY_KINDS = new Set<CreatureKind>(['beetle', 'cricket', 'lizard']);
const PREDATOR_KINDS = new Set<CreatureKind>([
  'crocodile',
  'eagle',
  'rival_snake',
  'rival_sibling',
]);

export function getDroughtSpeciesGroup(kind: CreatureKind): DroughtSpeciesGroup {
  if (kind.startsWith('boss_')) return 'boss';
  if (HERBIVORE_KINDS.has(kind)) return 'herbivore';
  if (WATER_DEPENDENT_KINDS.has(kind)) return 'water_dependent';
  if (RESILIENT_PREY_KINDS.has(kind)) return 'resilient_prey';
  if (PREDATOR_KINDS.has(kind)) return 'predator';
  return 'resilient_prey';
}

/**
 * Fraction of the species' baseline population that endures the Great Drought.
 * Herbivores & water-dependent fauna decline noticeably (~40-45% drop) while
 * hardy insects, lizards, apex predators, and biome bosses remain intact so
 * Level 1-3 Hatchlings never soft-lock.
 */
export function getDroughtSurvivalRatio(kind: CreatureKind): number {
  const group = getDroughtSpeciesGroup(kind);
  if (group === 'herbivore') return 0.58;
  if (group === 'water_dependent') return 0.55;
  return 1.0;
}

/**
 * Determines whether a creature migrates and crowds around the nearest remaining
 * water refuge during a severe drought.
 */
export function shouldCrowdWaterRefuge(kind: CreatureKind): boolean {
  const group = getDroughtSpeciesGroup(kind);
  // Biome bosses remain territorial guardians; tiny beetles/crickets stay near foliage/ground
  if (group === 'boss') return false;
  if (kind === 'beetle' || kind === 'cricket') return false;
  return true;
}

/**
 * Natural Great Drought occurs during the Dry Season once the player has had
 * early-game breathing room (Day 2+ or Level 3+).
 */
export function shouldTriggerNaturalDrought(
  season: SeasonId,
  dayNumber: number,
  playerLevel: number,
): boolean {
  return season === 'dry' && (dayNumber >= 2 || playerLevel >= 3);
}

/**
 * Additional water-level recession (in meters) caused by peak drought.
 * Lowers regional water by up to -0.52m, drying shallow marshes and stream margins
 * while leaving the 6 deep Water Refuges swimmable.
 */
export function computeDroughtWaterOffset(droughtIntensity: number): number {
  const clamped = Math.max(0, Math.min(1, droughtIntensity));
  return -0.52 * clamped;
}

export function getNearestWaterRefuge(
  x: number,
  z: number,
): { refuge: WaterRefugeSpec; distance: number } {
  let best = DROUGHT_WATER_REFUGES[0];
  let bestDist = Infinity;
  for (const refuge of DROUGHT_WATER_REFUGES) {
    const d = Math.hypot(x - refuge.x, z - refuge.z);
    if (d < bestDist) {
      bestDist = d;
      best = refuge;
    }
  }
  return { refuge: best, distance: bestDist };
}

/**
 * Sheltering inside any Sanctuary shrine or cave shields the serpent from scorching drought heat.
 */
export function isNearSanctuaryShade(x: number, z: number, radius = 9.0): boolean {
  for (const sanctuary of SANCTUARIES) {
    if (Math.hypot(x - sanctuary.x, z - sanctuary.z) <= radius) {
      return true;
    }
  }
  return false;
}

/**
 * Hydration drain multiplier during drought.
 * Returns 0 while sheltering inside Sanctuary shade; otherwise accelerates thirst up to +85%
 * at peak drought, mitigated by desert-adapted scale perks (Sunscale / Basalt Scales).
 */
export function computeDroughtHydrationMultiplier(
  droughtIntensity: number,
  inSanctuaryShade: boolean,
  desertDrainMult = 1.0,
): number {
  if (inSanctuaryShade) return 0;
  const clamped = Math.max(0, Math.min(1, droughtIntensity));
  if (clamped <= 0.001) return 1.0;
  const perkMitigation = Math.max(0.45, Math.min(1.25, desertDrainMult));
  return 1.0 + 0.85 * clamped * perkMitigation;
}

/**
 * Deterministically selects excess herbivores and water-dependent wildlife to migrate away /
 * perish when the Great Drought sets in. Always preserves at least 1 individual of each
 * species, and never culls hardy starter prey (beetles, crickets, lizards), predators, or bosses.
 */
export function selectDroughtCullIds<T extends { id: number; kind: CreatureKind }>(
  actors: readonly T[],
): Set<number> {
  const grouped = new Map<CreatureKind, T[]>();
  for (const actor of actors) {
    const list = grouped.get(actor.kind);
    if (list) list.push(actor);
    else grouped.set(actor.kind, [actor]);
  }

  const culled = new Set<number>();
  for (const [kind, list] of grouped.entries()) {
    const ratio = getDroughtSurvivalRatio(kind);
    if (ratio >= 0.999 || list.length <= 1) continue;
    const keepCount = Math.max(1, Math.round(list.length * ratio));
    const sorted = [...list].sort((a, b) => a.id - b.id);
    for (let i = keepCount; i < sorted.length; i++) {
      culled.add(sorted[i].id);
    }
  }
  return culled;
}
