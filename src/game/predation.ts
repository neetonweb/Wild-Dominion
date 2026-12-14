import type { CreatureKind, SpeciesId } from './types';

export type PredatorTier = 'small' | 'mid' | 'large' | 'apex';
export type ThreatLevelId = 'apex_threat' | 'dangerous' | 'rival' | 'outclassed';

export interface PredatorSizeProfile {
  /** Physical threat mass on the 1.0 (hatchling) .. 10.0 (primordial apex) scale */
  predatorSize: number;
  tier: PredatorTier;
}

export interface PredatorTierScalingRule {
  /** Lowest multiplier damage can shrink to even against a max-size snake */
  minDamageMult: number;
  /** Cap on damage boost against tiny hatchlings (prevents unfair instant one-shots) */
  maxDamageMult: number;
  /** Predator can execute heavy takedown/grapple finishers only when predatorSize / snakeSize >= threshold */
  lethalTakedownMinRatio: number;
  /** Extra damage multiplier applied when a predator lands a full takedown/grapple on a much smaller snake */
  takedownBonusMult: number;
  /** Whether this tier backs off / aborts unprovoked hunts once outclassed */
  canBeIntimidated: boolean;
  /** Size ratio (predatorSize / snakeSize) at or below which unprovoked predators become wary/intimidated */
  intimidatedAtRatio: number;
}

/**
 * Centralized, designer-friendly tuning table for all size-based predator damage,
 * takedown/grapple gating, and intimidation behavior in Serpent: Wild Dominion.
 *
 * All sizes share a clean 1.0 .. 10.0 biological scale:
 * - Level 1 Hatchling snakeSize = 1.0
 * - Full-grown Apex / Titanoboa snakeSize = 10.0
 */
export const PREDATION_SCALING_CONFIG = {
  snakeSize: {
    min: 1.0,
    max: 10.0,
    /** Smooth per-level increment before species bulk multiplier (~10.0 around Level 26) */
    perLevelGain: 0.36,
    speciesBulkMult: {
      wild: 1.0,
      black_mamba: 0.96,
      storm_viper: 1.02,
      king_cobra: 1.04,
      python: 1.08,
      anaconda: 1.14,
      titanoboa: 1.24,
    } as Record<SpeciesId, number>,
  },

  /**
   * Dedicated physical predatorSize values (1.0 .. 10.0), intentionally decoupled from
   * CreatureSpec.bodySize so defeated bosses remain consumable while keeping true apex mass.
   */
  predatorSizes: {
    rival_snake: { predatorSize: 3.4, tier: 'small' },
    eagle: { predatorSize: 4.0, tier: 'mid' },
    rival_sibling: { predatorSize: 4.8, tier: 'mid' },
    crocodile: { predatorSize: 7.2, tier: 'large' },
    boss_jaguar: { predatorSize: 7.8, tier: 'apex' },
    boss_clouded_leopard: { predatorSize: 7.9, tier: 'apex' },
    boss_golden_roc: { predatorSize: 8.1, tier: 'apex' },
    boss_pharaoh_cobra: { predatorSize: 8.3, tier: 'apex' },
    boss_horned_viper: { predatorSize: 8.4, tier: 'apex' },
    boss_sea_krait: { predatorSize: 8.5, tier: 'apex' },
    boss_titan_boa: { predatorSize: 8.8, tier: 'apex' },
    boss_savanna_lion: { predatorSize: 8.9, tier: 'apex' },
    boss_caiman: { predatorSize: 9.2, tier: 'apex' },
    boss_magma_komodo: { predatorSize: 9.5, tier: 'apex' },
    boss_leviathan: { predatorSize: 10.0, tier: 'apex' },
  } as Partial<Record<CreatureKind, PredatorSizeProfile>>,

  /** Bonus predatorSize added per Ascended Boss rematch tier (clamped to snakeSize.max) */
  ascendedTierSizeBonus: 0.35,

  /**
   * Smooth piecewise-linear multiplier curve keyed by `sizeRatio = predatorSize / snakeSize`.
   * Keep sorted ascending by ratio; values between points interpolate smoothly.
   */
  damageCurve: [
    { ratio: 0.34, mult: 0.0 },
    { ratio: 0.45, mult: 0.14 },
    { ratio: 0.62, mult: 0.38 },
    { ratio: 0.80, mult: 0.72 },
    { ratio: 1.00, mult: 1.00 },
    { ratio: 1.30, mult: 1.16 },
    { ratio: 1.80, mult: 1.38 },
    { ratio: 2.60, mult: 1.62 },
    { ratio: 4.00, mult: 1.80 },
  ] as readonly { ratio: number; mult: number }[],

  /** Per-tier floors, caps, takedown gating, and intimidation thresholds */
  tierRules: {
    small: {
      minDamageMult: 0.0,
      maxDamageMult: 1.55,
      lethalTakedownMinRatio: 1.95,
      takedownBonusMult: 1.15,
      canBeIntimidated: true,
      intimidatedAtRatio: 0.68,
    },
    mid: {
      minDamageMult: 0.08,
      maxDamageMult: 1.65,
      lethalTakedownMinRatio: 1.85,
      takedownBonusMult: 1.18,
      canBeIntimidated: true,
      intimidatedAtRatio: 0.66,
    },
    large: {
      minDamageMult: 0.35,
      maxDamageMult: 1.75,
      lethalTakedownMinRatio: 1.72,
      takedownBonusMult: 1.2,
      canBeIntimidated: false,
      intimidatedAtRatio: 0.0,
    },
    apex: {
      minDamageMult: 0.62,
      maxDamageMult: 1.85,
      lethalTakedownMinRatio: 1.62,
      takedownBonusMult: 1.22,
      canBeIntimidated: false,
      intimidatedAtRatio: 0.0,
    },
  } as Record<PredatorTier, PredatorTierScalingRule>,

  /** Seconds an intimidated predator will retaliate after being struck by the player */
  provokedRetaliationSec: 10.0,

  /** Minimum ratio for non-apex predators to commit to full lunge/swoop attacks without hesitation */
  fullAttackMinRatio: 0.72,
} as const;

export interface PredatorThreatEvaluation {
  snakeSize: number;
  predatorSize: number;
  tier: PredatorTier;
  sizeRatio: number;
  /** Final multiplier applied to the predator's base attack damage (after tier floor/cap) */
  damageMultiplier: number;
  /** Final integer damage dealt by a standard strike */
  scaledDamage: number;
  /** Final integer damage dealt when executing a full takedown/grapple on an undersized snake */
  takedownDamage: number;
  /** True when the predator is large enough relative to the snake to execute lethal takedowns/grapples */
  canExecuteTakedown: boolean;
  /** True when the predator feels confident performing full aggressive lunges/swoops */
  canPerformFullAttack: boolean;
  /** True when an outclassed small/mid predator backs off unless provoked or frenzied */
  isIntimidated: boolean;
  threatLevel: ThreatLevelId;
  threatLabel: string;
}

/**
 * Smooth biological combat size (1.0 .. 10.0) for the player snake based on level,
 * partial XP progress, and evolved species mass.
 */
export function computeNormalizedSnakeSize(
  level: number,
  speciesId: SpeciesId,
  xpFraction = 0,
): number {
  const cfg = PREDATION_SCALING_CONFIG.snakeSize;
  const smoothLvl = Math.max(1, level) + Math.max(0, Math.min(0.99, xpFraction));
  const raw = cfg.min + (smoothLvl - 1) * cfg.perLevelGain;
  const bulk = cfg.speciesBulkMult[speciesId] ?? 1.0;
  const clamped = Math.max(cfg.min, Math.min(cfg.max, raw * bulk));
  return Math.round(clamped * 100) / 100;
}

/**
 * Looks up a creature's predator threat profile on the 1.0 .. 10.0 scale.
 * Ascended boss rematches gain additional physical threat mass up to the 10.0 ceiling.
 */
export function getPredatorSizeProfile(
  kind: CreatureKind,
  ascendedTier = 0,
  fallbackBodySize = 3.0,
  isBoss = false,
): PredatorSizeProfile {
  const mapped = PREDATION_SCALING_CONFIG.predatorSizes[kind];
  const baseSize = mapped
    ? mapped.predatorSize
    : Math.max(1.5, Math.min(PREDATION_SCALING_CONFIG.snakeSize.max, fallbackBodySize));
  const tier: PredatorTier = mapped ? mapped.tier : isBoss ? 'apex' : baseSize >= 6.5 ? 'large' : baseSize >= 3.8 ? 'mid' : 'small';
  const bonus = Math.max(0, ascendedTier) * PREDATION_SCALING_CONFIG.ascendedTierSizeBonus;
  const predatorSize = Math.round(
    Math.min(PREDATION_SCALING_CONFIG.snakeSize.max, baseSize + bonus) * 100,
  ) / 100;
  return { predatorSize, tier };
}

/** Piecewise-linear interpolation along PREDATION_SCALING_CONFIG.damageCurve. */
export function samplePredationDamageCurve(sizeRatio: number): number {
  const pts = PREDATION_SCALING_CONFIG.damageCurve;
  if (sizeRatio <= pts[0].ratio) return pts[0].mult;
  const last = pts[pts.length - 1];
  if (sizeRatio >= last.ratio) return last.mult;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (sizeRatio >= a.ratio && sizeRatio <= b.ratio) {
      const t = (sizeRatio - a.ratio) / Math.max(1e-6, b.ratio - a.ratio);
      return a.mult + (b.mult - a.mult) * t;
    }
  }
  return 1.0;
}

export interface PredatorThreatInput {
  kind: CreatureKind;
  baseAttackDamage: number;
  snakeSize: number;
  ascendedTier?: number;
  isBoss?: boolean;
  /** Extra environmental or rematch multiplier (e.g., Blood Moon or Ascended boss damageMult) */
  extraDamageMult?: number;
  /** True during Blood Moon frenzy (overrides intimidation) */
  bloodMoonActive?: boolean;
  /** True if the player recently attacked this predator (overrides intimidation) */
  isProvoked?: boolean;
  fallbackBodySize?: number;
}

/**
 * Evaluates size-relative predator damage, takedown eligibility, intimidation state,
 * and human-readable threat classification.
 */
export function evaluatePredatorThreat(input: PredatorThreatInput): PredatorThreatEvaluation {
  const snakeSize = Math.max(
    PREDATION_SCALING_CONFIG.snakeSize.min,
    Math.min(PREDATION_SCALING_CONFIG.snakeSize.max, input.snakeSize),
  );
  const profile = getPredatorSizeProfile(
    input.kind,
    input.ascendedTier ?? 0,
    input.fallbackBodySize ?? 3.0,
    input.isBoss ?? false,
  );
  const rule = PREDATION_SCALING_CONFIG.tierRules[profile.tier];
  const sizeRatio = Math.round((profile.predatorSize / snakeSize) * 1000) / 1000;

  const rawMult = samplePredationDamageCurve(sizeRatio);
  const damageMultiplier =
    Math.round(Math.max(rule.minDamageMult, Math.min(rule.maxDamageMult, rawMult)) * 1000) / 1000;

  const extra = Math.max(0.1, input.extraDamageMult ?? 1.0);
  const rawScaled = input.baseAttackDamage * extra * damageMultiplier;
  const scaledDamage = damageMultiplier <= 0.001 ? 0 : Math.max(1, Math.round(rawScaled));

  const canExecuteTakedown = sizeRatio >= rule.lethalTakedownMinRatio;
  const takedownDamage = canExecuteTakedown
    ? Math.max(scaledDamage, Math.round(rawScaled * rule.takedownBonusMult))
    : scaledDamage;

  const intimidatedBySize =
    rule.canBeIntimidated && sizeRatio <= rule.intimidatedAtRatio;
  const isIntimidated =
    intimidatedBySize && !input.bloodMoonActive && !input.isProvoked;

  const canPerformFullAttack =
    profile.tier === 'apex' ||
    profile.tier === 'large' ||
    Boolean(input.bloodMoonActive) ||
    Boolean(input.isProvoked) ||
    sizeRatio >= PREDATION_SCALING_CONFIG.fullAttackMinRatio;

  let threatLevel: ThreatLevelId;
  let threatLabel: string;
  if (
    sizeRatio >= 1.75 ||
    (profile.tier === 'apex' && sizeRatio >= 1.2)
  ) {
    threatLevel = 'apex_threat';
    threatLabel = 'Apex Threat';
  } else if (sizeRatio >= 1.15 || profile.tier === 'apex') {
    threatLevel = 'dangerous';
    threatLabel = 'Dangerous';
  } else if (sizeRatio >= 0.78) {
    threatLevel = 'rival';
    threatLabel = 'Even Match';
  } else {
    threatLevel = 'outclassed';
    threatLabel = 'Outclassed';
  }

  return {
    snakeSize,
    predatorSize: profile.predatorSize,
    tier: profile.tier,
    sizeRatio,
    damageMultiplier,
    scaledDamage,
    takedownDamage,
    canExecuteTakedown,
    canPerformFullAttack,
    isIntimidated,
    threatLevel,
    threatLabel,
  };
}
