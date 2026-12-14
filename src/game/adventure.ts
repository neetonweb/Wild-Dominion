import { getRiverCenterX } from './terrain';
import type { BiomeId, CreatureKind, SpeciesId } from './types';

export interface BiomeBossDefinition {
  kind: CreatureKind;
  biome: BiomeId;
  name: string;
  title: string;
  spawnX: number;
  spawnZ: number;
  perkName: string;
  perkSummary: string;
}

export const BIOME_BOSS_DEFINITIONS: BiomeBossDefinition[] = [
  {
    kind: 'boss_jaguar',
    biome: 'jungle',
    name: 'Shadow Jaguar',
    title: 'Emerald Jungle Guardian',
    spawnX: -14,
    spawnZ: -44,
    perkName: 'Jungle Stalker',
    perkSummary: '+20% Ambush & Drop-Ambush Damage',
  },
  {
    kind: 'boss_caiman',
    biome: 'riverlands',
    name: 'Ancient River Caiman',
    title: 'Riverlands Sovereign',
    spawnX: getRiverCenterX(34) - 2.2,
    spawnZ: 34,
    perkName: 'River Sovereign',
    perkSummary: '+22% Swim Speed & Faster Hydration',
  },
  {
    kind: 'boss_titan_boa',
    biome: 'swamp',
    name: 'Swamp Titan Boa',
    title: 'Murky Swamp Matriarch',
    spawnX: -36,
    spawnZ: 92,
    perkName: 'Titan Coil',
    perkSummary: '+35 Max Health & +15% Constriction',
  },
  {
    kind: 'boss_pharaoh_cobra',
    biome: 'desert',
    name: 'Dune Pharaoh Cobra',
    title: 'Sunscorched Desert Warden',
    spawnX: -96,
    spawnZ: -24,
    perkName: 'Sunscale',
    perkSummary: '+15% Strike Damage & Heat Endurance',
  },
  {
    kind: 'boss_golden_roc',
    biome: 'mountains',
    name: 'Golden Canyon Hawk',
    title: 'Highland Cliffs Apex',
    spawnX: 102,
    spawnZ: -78,
    perkName: 'Skywatcher',
    perkSummary: '+12% Move Speed & +35% Scent Duration',
  },
  {
    kind: 'boss_clouded_leopard',
    biome: 'bamboo_forest',
    name: 'Jade Clouded Leopard',
    title: 'Bamboo Grove Stalker',
    spawnX: 132,
    spawnZ: 12,
    perkName: 'Jade Agility',
    perkSummary: '+14% Turn Agility & +22% Stamina Regen',
  },
  {
    kind: 'boss_horned_viper',
    biome: 'red_canyon',
    name: 'Crimson Horned Viper',
    title: 'Badlands Mesa Sovereign',
    spawnX: -84,
    spawnZ: -128,
    perkName: 'Crimson Fang',
    perkSummary: '+14% Strike Damage & +15% Lunge Reach',
  },
  {
    kind: 'boss_magma_komodo',
    biome: 'volcanic_caldera',
    name: 'Obsidian Magma Monitor',
    title: 'Caldera Ember Titan',
    spawnX: -14,
    spawnZ: -142,
    perkName: 'Basalt Scales',
    perkSummary: '+45 Max Health & +15% Constriction',
  },
  {
    kind: 'boss_sea_krait',
    biome: 'mangrove_lagoon',
    name: 'Tidal Reef Krait',
    title: 'Mangrove Lagoon Sovereign',
    spawnX: 96,
    spawnZ: 114,
    perkName: 'Tidal Surge',
    perkSummary: '+20% Swim Speed & +25% Hydration Regen',
  },
  {
    kind: 'boss_savanna_lion',
    biome: 'savanna',
    name: 'Sunmane Savanna Lion',
    title: 'Golden Savanna Apex',
    spawnX: -134,
    spawnZ: 78,
    perkName: 'Apex Stride',
    perkSummary: '+10% Move Speed & +15% Ambush Damage',
  },
];

export const BIOME_BOSS_BY_BIOME: Record<BiomeId, BiomeBossDefinition> = {
  jungle: BIOME_BOSS_DEFINITIONS[0],
  riverlands: BIOME_BOSS_DEFINITIONS[1],
  swamp: BIOME_BOSS_DEFINITIONS[2],
  desert: BIOME_BOSS_DEFINITIONS[3],
  mountains: BIOME_BOSS_DEFINITIONS[4],
  bamboo_forest: BIOME_BOSS_DEFINITIONS[5],
  red_canyon: BIOME_BOSS_DEFINITIONS[6],
  volcanic_caldera: BIOME_BOSS_DEFINITIONS[7],
  mangrove_lagoon: BIOME_BOSS_DEFINITIONS[8],
  savanna: BIOME_BOSS_DEFINITIONS[9],
};

export interface TerritoryPerkBonuses {
  ambushDamageMult: number;
  swimSpeedMult: number;
  hydrationRegenMult: number;
  bonusMaxHealth: number;
  constrictDamageMult: number;
  strikeDamageMult: number;
  strikeRangeMult: number;
  desertDrainMult: number;
  moveSpeedMult: number;
  turnSpeedMult: number;
  staminaRegenMult: number;
  scentDurationMult: number;
}

export function computeTerritoryPerkBonuses(
  claimedTerritories: readonly BiomeId[] = [],
): TerritoryPerkBonuses {
  const claimed = new Set(claimedTerritories);
  return {
    ambushDamageMult:
      (claimed.has('jungle') ? 1.2 : 1.0) * (claimed.has('savanna') ? 1.15 : 1.0),
    swimSpeedMult:
      (claimed.has('riverlands') ? 1.22 : 1.0) * (claimed.has('mangrove_lagoon') ? 1.2 : 1.0),
    hydrationRegenMult:
      (claimed.has('riverlands') ? 1.35 : 1.0) * (claimed.has('mangrove_lagoon') ? 1.25 : 1.0),
    bonusMaxHealth:
      (claimed.has('swamp') ? 35 : 0) + (claimed.has('volcanic_caldera') ? 45 : 0),
    constrictDamageMult:
      (claimed.has('swamp') ? 1.15 : 1.0) * (claimed.has('volcanic_caldera') ? 1.15 : 1.0),
    strikeDamageMult:
      (claimed.has('desert') ? 1.15 : 1.0) * (claimed.has('red_canyon') ? 1.14 : 1.0),
    strikeRangeMult: claimed.has('red_canyon') ? 1.15 : 1.0,
    desertDrainMult:
      (claimed.has('desert') ? 0.65 : 1.0) * (claimed.has('volcanic_caldera') ? 0.78 : 1.0),
    moveSpeedMult:
      (claimed.has('mountains') ? 1.12 : 1.0) * (claimed.has('savanna') ? 1.1 : 1.0),
    turnSpeedMult: claimed.has('bamboo_forest') ? 1.14 : 1.0,
    staminaRegenMult: claimed.has('bamboo_forest') ? 1.22 : 1.0,
    scentDurationMult: claimed.has('mountains') ? 1.35 : 1.0,
  };
}

// --- SCENT / HEAT-VISION TRACKING STATE MACHINE ---

export const SCENT_VISION_CONFIG = {
  baseDurationSec: 8.5,
  cooldownSec: 4.0,
  fadeInRate: 4.5,
  fadeOutRate: 2.8,
  revealRadius: 56,
} as const;

export interface ScentVisionState {
  active: boolean;
  remainingSec: number;
  maxSec: number;
  cooldownSec: number;
  maxCooldownSec: number;
  intensity: number;
}

export function createInitialScentVisionState(): ScentVisionState {
  return {
    active: false,
    remainingSec: 0,
    maxSec: SCENT_VISION_CONFIG.baseDurationSec,
    cooldownSec: 0,
    maxCooldownSec: SCENT_VISION_CONFIG.cooldownSec,
    intensity: 0,
  };
}

export function activateScentVision(
  state: ScentVisionState,
  durationMult = 1.0,
): { activated: boolean; state: ScentVisionState } {
  // Allow early toggle-off while active so players are never stuck in thermal view
  if (state.active) {
    return {
      activated: false,
      state: {
        ...state,
        active: false,
        remainingSec: 0,
        cooldownSec: Math.min(state.maxCooldownSec, 1.8),
      },
    };
  }
  if (state.cooldownSec > 0.01) {
    return { activated: false, state };
  }
  const duration = Math.round(SCENT_VISION_CONFIG.baseDurationSec * Math.max(0.5, durationMult) * 10) / 10;
  return {
    activated: true,
    state: {
      active: true,
      remainingSec: duration,
      maxSec: duration,
      cooldownSec: 0,
      maxCooldownSec: SCENT_VISION_CONFIG.cooldownSec,
      intensity: Math.max(state.intensity, 0.15),
    },
  };
}

export function stepScentVision(state: ScentVisionState, dt: number): ScentVisionState {
  const safeDt = Math.max(0, Math.min(0.1, dt));
  let { active, remainingSec, cooldownSec, intensity } = state;

  if (active) {
    remainingSec = Math.max(0, remainingSec - safeDt);
    intensity = Math.min(1, intensity + SCENT_VISION_CONFIG.fadeInRate * safeDt);
    if (remainingSec <= 0) {
      active = false;
      cooldownSec = state.maxCooldownSec;
    }
  } else {
    if (cooldownSec > 0) {
      cooldownSec = Math.max(0, cooldownSec - safeDt);
    }
    intensity = Math.max(0, intensity - SCENT_VISION_CONFIG.fadeOutRate * safeDt);
  }

  return {
    ...state,
    active,
    remainingSec,
    cooldownSec,
    intensity,
  };
}

// --- CANOPY DROP-AMBUSH EVALUATION & BALLISTIC POUNCE ARC ---

export interface DropAmbushCandidate {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  isBoss: boolean;
  aerial: boolean;
}

export interface DropAmbushEvaluation {
  targetId: number;
  name: string;
  x: number;
  y: number;
  z: number;
  horizontalDistance: number;
  elevationDrop: number;
  multiplier: number;
  isBoss: boolean;
}

export const DROP_AMBUSH_MIN_ELEVATION = 1.4;
export const DROP_AMBUSH_MAX_RANGE = 12.5;

export function evaluateCanopyDropAmbush(params: {
  isClimbing: boolean;
  playerX: number;
  playerY: number;
  playerZ: number;
  elevationAboveGround: number;
  species: SpeciesId;
  claimedTerritories?: readonly BiomeId[];
  candidates: readonly DropAmbushCandidate[];
}): DropAmbushEvaluation | null {
  if (!params.isClimbing || params.elevationAboveGround < DROP_AMBUSH_MIN_ELEVATION) {
    return null;
  }

  let best: DropAmbushCandidate | null = null;
  let bestDist = DROP_AMBUSH_MAX_RANGE;

  for (const c of params.candidates) {
    if (c.aerial && c.y > params.playerY + 1.5) continue;
    const elevDrop = params.playerY - c.y;
    if (elevDrop < 0.75) continue;
    const hDist = Math.hypot(c.x - params.playerX, c.z - params.playerZ);
    if (hDist <= bestDist) {
      bestDist = hDist;
      best = c;
    }
  }

  if (!best) return null;

  const elevationDrop = Math.max(0.75, params.playerY - best.y);
  const bonuses = computeTerritoryPerkBonuses(params.claimedTerritories);
  // Scales smoothly from 2.4x at 1.4m up to 3.2x from high branches, plus Python & Jungle Guardian mastery
  const heightBonus = Math.min(0.8, Math.max(0, (elevationDrop - 1.4) * 0.14));
  const speciesBonus =
    params.species === 'python' || params.species === 'storm_viper'
      ? 1.22
      : params.species === 'titanoboa'
        ? 1.15
        : params.species === 'king_cobra'
          ? 1.08
          : 1.0;
  const rawMult = (2.4 + heightBonus) * speciesBonus * bonuses.ambushDamageMult;
  const multiplier = Math.round(Math.min(4.2, rawMult) * 10) / 10;

  return {
    targetId: best.id,
    name: best.name,
    x: best.x,
    y: best.y,
    z: best.z,
    horizontalDistance: Math.round(bestDist * 10) / 10,
    elevationDrop: Math.round(elevationDrop * 10) / 10,
    multiplier,
    isBoss: best.isBoss,
  };
}

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * Computes a dramatic smooth parabolic drop-ambush trajectory from perched start to prey impact point.
 */
export function samplePounceArc(
  start: Vec3Like,
  end: Vec3Like,
  t: number,
  extraArcLift = 1.25,
): Vec3Like {
  const clampedT = Math.max(0, Math.min(1, t));
  if (clampedT <= 0) return { x: start.x, y: start.y, z: start.z };
  if (clampedT >= 1) return { x: end.x, y: end.y, z: end.z };
  // Ease slightly faster into the strike impact for predatory snap
  const horizT = clampedT * clampedT * (2.2 - 1.2 * clampedT);
  const clampedHoriz = Math.max(0, Math.min(1, horizT));
  const x = start.x + (end.x - start.x) * clampedHoriz;
  const z = start.z + (end.z - start.z) * clampedHoriz;
  const linearY = start.y + (end.y - start.y) * clampedT;
  const arcLift = Math.sin(clampedT * Math.PI) * extraArcLift;
  return {
    x,
    y: linearY + arcLift,
    z,
  };
}
