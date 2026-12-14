import { getRiverCenterX, getRiverSignedDistance } from './terrain';

/**
 * Single centralized configuration for the two-way Survival Loop:
 * Hunger <-> Stamina <-> Hydration <-> Health & Overfed Digestion.
 * Tweak any balance parameter here without hunting through engine code.
 */
export const SURVIVAL_CONFIG = {
  // 1. Hunger -> Stamina & Movement (Starvation Penalty)
  hunger: {
    normalMinRatio: 0.5,             // > 50% Hunger: full 100% stamina & normal speeds
    hungryMinRatio: 0.25,            // 25%–50% Hunger: Hungry tier
    overfedEntryRatio: 0.85,         // Feeding when >= 85% Hunger can push into Overfed
    overfedMaxRatio: 1.25,           // Max Overfed capacity (125%)

    hungryStaminaCapRatio: 0.75,     // Max usable stamina capped at 75%
    hungryStaminaRegenMult: 0.8,     // -20% stamina regen
    hungryClimbAmbushCostMult: 1.15, // +15% stamina cost for climbing & canopy drop-ambush
    hungrySprintSpeedMult: 0.96,     // Slight tiredness while hungry
    hungryExertionHungerMult: 1.25,  // Exertion burns calories faster while hungry

    starvingStaminaCapRatio: 0.5,    // Max usable stamina capped at 50%
    starvingStaminaRegenMult: 0.6,   // -40% stamina regen
    starvingActionCostMult: 1.25,    // +25% high-effort action stamina cost
    starvingSprintSpeedMult: 0.85,   // -15% sprint speed when starving
    starvingExertionHungerMult: 1.45,
    starvingHealthDrainMinPerSec: 0.45,
    starvingHealthDrainMaxPerSec: 1.45,
    zeroHungerHealthDrainPerSec: 3.8,
  },

  // 2. Stamina Usage -> Hunger Drain (Energy Burn) & Exhaustion
  stamina: {
    // Active hunger burn per second across environments
    idleHungerDrainPerSec: 0.24,
    branchRestHungerDrainPerSec: 0.16,
    landMoveHungerDrainPerSec: 0.58,
    landSprintHungerDrainPerSec: 1.6,
    climbMoveHungerDrainPerSec: 0.8,
    climbFastHungerDrainPerSec: 1.9,
    swimIdleHungerDrainPerSec: 0.22,
    swimMoveHungerDrainPerSec: 0.42,
    swimSprintHungerDrainPerSec: 0.98,
    swimAgainstCurrentHungerMult: 1.35,  // Swimming upstream against river current burns +35% calories
    swimAgainstCurrentStaminaMult: 1.22, // Swimming upstream uses +22% stamina

    // Stamina drain per second during sustained high-effort movement
    landSprintStaminaPerSec: 25,
    starvingSprintStaminaMult: 1.15,
    climbFastStaminaPerSec: 29,
    swimSprintStaminaPerSec: 16.5,

    // Burst action base costs
    strikeBaseStaminaCost: 10,
    strikeBaseHungerCost: 0.65,
    dropAmbushBaseStaminaCost: 12,
    dropAmbushBaseHungerCost: 1.15,

    // Exhaustion & snappy recovery delay when hitting 0% stamina
    exhaustionTriggerThreshold: 8,        // Near-zero exertion triggers winded calorie draw
    zeroStaminaDelayThreshold: 0.5,       // Hitting 0% triggers brief winded regen delay
    zeroStaminaRecoveryDelaySec: 1.8,     // Snappy 1.8s winded pause (punishes spam without dead feeling)
    exhaustedWindowSec: 3.6,              // Duration of extra calorie cost while catching breath
    exhaustedRecoveryHungerPerSec: 0.9,   // Extra hunger cost per second while recovering

    // Low-stamina physical fatigue & sprint lockout hysteresis
    sprintLockTrigger: 10,
    sprintResumeThreshold: 22,
    tiredThreshold: 25,
    landTiredSpeedMult: 0.8,
    landExhaustedSpeedMult: 0.67,
    swimTiredSpeedMult: 0.9,
    swimExhaustedSpeedMult: 0.85,
    turnTiredMult: 0.88,
    turnExhaustedMult: 0.78,
    tiredStrikeLungeMult: 0.62,
    tiredStrikeDamageMult: 0.74,
    tiredStrikeRecoveryMult: 1.25,
    exhaustedStrikeLungeMult: 0.58,
    exhaustedStrikeDamageMult: 0.7,
    exhaustedStrikeRecoveryMult: 1.32,
  },

  // 3. Overfed / Full Belly State (Snappy ~9–11s active digestion; optional 1.8x fast-digest while resting/stealth)
  overfed: {
    sprintSpeedMult: 0.8,            // -20% sprint speed while Overfed
    climbStaminaCostMult: 1.3,       // +30% climbing stamina cost while Overfed
    disableDropAmbush: true,         // Canopy Drop-Ambush disabled until hunger <= 100%
    healthRegenMult: 1.5,            // +50% health regeneration while Overfed
    baseHealthRegenPerSec: 1.8,
    digestionRateActivePerSec: 2.35, // ~10.6s from 125% -> 100% while exploring/swimming/moving
    digestionRateRestMult: 1.8,      // ~5.9s if resting still, concealed, or perched on branch
    digestionXpPerSec: 2.4,          // Steady passive XP/Evolution gain while digesting (active play included!)
    digestionXpStealthRestMult: 1.5, // +50% XP rate when moving in stealth or resting
    regurgitateHungerRatio: 0.4,     // Emergency Regurgitate drops Hunger to 40%
    autoRegurgitateDamageFrac: 0.2,  // Auto-regurgitate only on heavy predator hits (>=20% maxHP)
    autoRegurgitateLowHpFrac: 0.45,  // ...or when hit below 45% HP while Overfed
    doubleTapSprintWindowMs: 340,    // Double-tap Sprint window to trigger panic regurgitate
  },
} as const;

export type HungerTierId = 'overfed' | 'well_fed' | 'hungry' | 'starving';

export interface HungerStaminaModifiers {
  tier: HungerTierId;
  isOverfed: boolean;
  staminaCapRatio: number;
  effectiveMaxStamina: number;
  staminaRegenMult: number;
  /** Multiplier on burst strike & general action stamina costs */
  actionStaminaCostMult: number;
  /** Multiplier on climbing stamina cost (includes +15% when hungry, +30% when overfed) */
  climbStaminaCostMult: number;
  /** Multiplier on Canopy Drop-Ambush stamina cost (+15% hungry, +25% starving) */
  dropAmbushStaminaCostMult: number;
  /** Multiplier on sprint speed (-20% overfed, -15% starving) */
  sprintSpeedMult: number;
  exertionHungerMult: number;
  dropAmbushDisabledByOverfed: boolean;
}

/**
 * Four-tier reptilian Hunger -> Stamina & Movement relationship:
 * - Overfed (> 100%): 100% stamina cap, -20% sprint speed, +30% climb stamina cost, Drop-Ambush disabled
 * - Normal (50%–100%): 100% stamina cap, normal regen & speeds
 * - Hungry (25%–50%): 75% stamina cap, -20% regen, +15% climb/drop-ambush cost
 * - Starving (< 25%): 50% stamina cap, -40% regen, -15% sprint speed, gradual Health drain
 */
export function computeHungerStaminaModifiers(
  hunger: number,
  maxHunger: number,
  maxStamina = 100,
): HungerStaminaModifiers {
  const cfg = SURVIVAL_CONFIG.hunger;
  const over = SURVIVAL_CONFIG.overfed;
  const ratio = Math.max(0, hunger / Math.max(1, maxHunger));

  if (ratio > 1.0001) {
    return {
      tier: 'overfed',
      isOverfed: true,
      staminaCapRatio: 1.0,
      effectiveMaxStamina: maxStamina,
      staminaRegenMult: 1.0,
      actionStaminaCostMult: 1.0,
      climbStaminaCostMult: over.climbStaminaCostMult,
      dropAmbushStaminaCostMult: over.climbStaminaCostMult,
      sprintSpeedMult: over.sprintSpeedMult,
      exertionHungerMult: 1.0,
      dropAmbushDisabledByOverfed: over.disableDropAmbush,
    };
  }

  if (ratio > cfg.normalMinRatio) {
    return {
      tier: 'well_fed',
      isOverfed: false,
      staminaCapRatio: 1.0,
      effectiveMaxStamina: maxStamina,
      staminaRegenMult: 1.0,
      actionStaminaCostMult: 1.0,
      climbStaminaCostMult: 1.0,
      dropAmbushStaminaCostMult: 1.0,
      sprintSpeedMult: 1.0,
      exertionHungerMult: 1.0,
      dropAmbushDisabledByOverfed: false,
    };
  }

  if (ratio >= cfg.hungryMinRatio) {
    return {
      tier: 'hungry',
      isOverfed: false,
      staminaCapRatio: cfg.hungryStaminaCapRatio,
      effectiveMaxStamina: Math.round(maxStamina * cfg.hungryStaminaCapRatio),
      staminaRegenMult: cfg.hungryStaminaRegenMult,
      actionStaminaCostMult: cfg.hungryClimbAmbushCostMult,
      climbStaminaCostMult: cfg.hungryClimbAmbushCostMult,
      dropAmbushStaminaCostMult: cfg.hungryClimbAmbushCostMult,
      sprintSpeedMult: cfg.hungrySprintSpeedMult,
      exertionHungerMult: cfg.hungryExertionHungerMult,
      dropAmbushDisabledByOverfed: false,
    };
  }

  return {
    tier: 'starving',
    isOverfed: false,
    staminaCapRatio: cfg.starvingStaminaCapRatio,
    effectiveMaxStamina: Math.round(maxStamina * cfg.starvingStaminaCapRatio),
    staminaRegenMult: cfg.starvingStaminaRegenMult,
    actionStaminaCostMult: cfg.starvingActionCostMult,
    climbStaminaCostMult: cfg.starvingActionCostMult,
    dropAmbushStaminaCostMult: cfg.starvingActionCostMult,
    sprintSpeedMult: cfg.starvingSprintSpeedMult,
    exertionHungerMult: cfg.starvingExertionHungerMult,
    dropAmbushDisabledByOverfed: false,
  };
}

/**
 * Computes stamina + calorie cost for burst actions (strike & canopy drop-ambush).
 */
export function computeActionEnergyCost(
  action: 'strike' | 'drop_ambush',
  hunger: number,
  maxHunger: number,
  maxStamina = 100,
): { staminaCost: number; hungerCost: number } {
  const mods = computeHungerStaminaModifiers(hunger, maxHunger, maxStamina);
  const st = SURVIVAL_CONFIG.stamina;
  const baseStamina =
    action === 'drop_ambush' ? st.dropAmbushBaseStaminaCost : st.strikeBaseStaminaCost;
  const baseHunger =
    action === 'drop_ambush' ? st.dropAmbushBaseHungerCost : st.strikeBaseHungerCost;
  const costMult =
    action === 'drop_ambush' ? mods.dropAmbushStaminaCostMult : mods.actionStaminaCostMult;
  return {
    staminaCost: Math.round(baseStamina * costMult * 10) / 10,
    hungerCost: mods.isOverfed ? 0 : Math.round(baseHunger * mods.exertionHungerMult * 100) / 100,
  };
}

/**
 * Computes resulting hunger when feeding on prey or raiding a nest.
 * Eating near full (>= 85%) or devouring a large meal pushes hunger into Overfed (up to 125%).
 */
export function computeFeedingHunger(
  currentHunger: number,
  maxHunger: number,
  hungerRestore: number,
): { hunger: number; enteredOverfed: boolean; isOverfed: boolean } {
  const cfg = SURVIVAL_CONFIG.hunger;
  const wasOverfed = currentHunger > maxHunger;
  const maxAllowed =
    currentHunger >= maxHunger * cfg.overfedEntryRatio ||
    currentHunger + hungerRestore > maxHunger
      ? maxHunger * cfg.overfedMaxRatio
      : maxHunger;
  const nextHunger = Math.min(maxAllowed, Math.max(0, currentHunger + hungerRestore));
  const isOverfed = nextHunger > maxHunger;
  return {
    hunger: nextHunger,
    enteredOverfed: !wasOverfed && isOverfed,
    isOverfed,
  };
}

/**
 * Emergency Regurgitate: immediately dumps an Overfed meal to clear movement/climbing penalties,
 * dropping Hunger to 40%.
 */
export function applyEmergencyRegurgitate(
  currentHunger: number,
  maxHunger: number,
): { regurgitated: boolean; hunger: number } {
  if (currentHunger <= maxHunger) {
    return { regurgitated: false, hunger: currentHunger };
  }
  return {
    regurgitated: true,
    hunger: Math.round(maxHunger * SURVIVAL_CONFIG.overfed.regurgitateHungerRatio),
  };
}

/**
 * Auto-regurgitate only on heavy predator blows or when already low on health so small grazes
 * never accidentally waste a player's feast.
 */
export function shouldAutoRegurgitateOnHit(
  currentHunger: number,
  maxHunger: number,
  damageAmount: number,
  remainingHealth: number,
  maxHealth: number,
): boolean {
  if (currentHunger <= maxHunger || remainingHealth <= 0) return false;
  const over = SURVIVAL_CONFIG.overfed;
  const heavyHit = damageAmount >= maxHealth * over.autoRegurgitateDamageFrac;
  const lowHp = remainingHealth <= maxHealth * over.autoRegurgitateLowHpFrac;
  return heavyHit || lowHp;
}

/**
 * Pure check for whether a swimming snake is pushing upstream against the river's north-to-south flow.
 */
export function isSwimmingAgainstRiverCurrent(
  x: number,
  z: number,
  moveDirX: number,
  moveDirZ: number,
  isSwimming: boolean,
): boolean {
  if (!isSwimming) return false;
  // River channel spans roughly inside signed distance <= 1.2m
  if (getRiverSignedDistance(x, z) > 1.2) return false;
  const moveLen = Math.hypot(moveDirX, moveDirZ);
  if (moveLen < 0.05) return false;

  // River flows from North-East highlands (-Z) down toward South-West swamp (+Z)
  const dxFlow = getRiverCenterX(z + 2) - getRiverCenterX(z - 2);
  const dzFlow = 4;
  const flowLen = Math.hypot(dxFlow, dzFlow) || 1;
  const dot = (moveDirX / moveLen) * (dxFlow / flowLen) + (moveDirZ / moveLen) * (dzFlow / flowLen);
  return dot < -0.35;
}

export type StaminaFatigueTier = 'fresh' | 'tired' | 'exhausted';

export interface StaminaFatigueInput {
  stamina: number;
  maxStamina?: number;
  hunger: number;
  maxHunger: number;
  isExhausted: boolean;
  sprintLocked: boolean;
}

export interface StaminaFatigueModifiers {
  tier: StaminaFatigueTier;
  canSprint: boolean;
  canStrike: boolean;
  canDropAmbush: boolean;
  landSpeedMult: number;
  swimSpeedMult: number;
  turnSpeedMult: number;
  strikeLungeMult: number;
  strikeDamageMult: number;
  strikeRecoveryMult: number;
  sprintResumeThreshold: number;
  strikeMinStamina: number;
  dropAmbushMinStamina: number;
}

/**
 * Hysteresis latch for sprint & fast-climb lockouts so players cannot stutter-sprint
 * on fumes: once stamina drops to <= 10, sprinting stays locked until stamina climbs
 * back to >= 22 (well below the starving cap of 50 so players never deadlock).
 */
export function updateSprintLock(
  prevLocked: boolean,
  stamina: number,
  isExhausted: boolean,
  resumeThreshold: number = SURVIVAL_CONFIG.stamina.sprintResumeThreshold,
): boolean {
  if (stamina <= SURVIVAL_CONFIG.stamina.sprintLockTrigger || (isExhausted && stamina < 14)) {
    return true;
  }
  if (prevLocked) {
    return stamina < resumeThreshold;
  }
  return false;
}

/**
 * Computes physical movement & hunting penalties when stamina runs low or the snake is winded,
 * and respects Overfed Drop-Ambush lockout.
 */
export function computeStaminaFatigueModifiers(
  input: StaminaFatigueInput,
): StaminaFatigueModifiers {
  const st = SURVIVAL_CONFIG.stamina;
  const maxStamina = input.maxStamina ?? 100;
  const hungerMods = computeHungerStaminaModifiers(input.hunger, input.maxHunger, maxStamina);
  const strikeCost = computeActionEnergyCost('strike', input.hunger, input.maxHunger, maxStamina).staminaCost;
  const ambushCost = computeActionEnergyCost('drop_ambush', input.hunger, input.maxHunger, maxStamina).staminaCost;

  const sprintResumeThreshold = st.sprintResumeThreshold;
  const strikeMinStamina = Math.max(12, Math.ceil(strikeCost));
  const dropAmbushMinStamina = Math.max(14, Math.ceil(ambushCost));
  const ambushAllowedByHunger = !hungerMods.dropAmbushDisabledByOverfed;

  const exhausted = input.stamina < st.sprintLockTrigger || input.isExhausted;
  if (exhausted) {
    const recoveryStrikeFloor = Math.max(16, strikeMinStamina);
    return {
      tier: 'exhausted',
      canSprint: false,
      canStrike: input.stamina >= recoveryStrikeFloor,
      canDropAmbush: false,
      landSpeedMult: st.landExhaustedSpeedMult,
      swimSpeedMult: st.swimExhaustedSpeedMult,
      turnSpeedMult: st.turnExhaustedMult,
      strikeLungeMult: st.exhaustedStrikeLungeMult,
      strikeDamageMult: st.exhaustedStrikeDamageMult,
      strikeRecoveryMult: st.exhaustedStrikeRecoveryMult,
      sprintResumeThreshold,
      strikeMinStamina: recoveryStrikeFloor,
      dropAmbushMinStamina,
    };
  }

  const tired = input.stamina < st.tiredThreshold || input.sprintLocked;
  if (tired) {
    return {
      tier: 'tired',
      canSprint: !input.sprintLocked && input.stamina > st.sprintLockTrigger,
      canStrike: input.stamina >= strikeMinStamina,
      canDropAmbush: ambushAllowedByHunger && input.stamina >= dropAmbushMinStamina,
      landSpeedMult: st.landTiredSpeedMult,
      swimSpeedMult: st.swimTiredSpeedMult,
      turnSpeedMult: st.turnTiredMult,
      strikeLungeMult: st.tiredStrikeLungeMult,
      strikeDamageMult: st.tiredStrikeDamageMult,
      strikeRecoveryMult: st.tiredStrikeRecoveryMult,
      sprintResumeThreshold,
      strikeMinStamina,
      dropAmbushMinStamina,
    };
  }

  return {
    tier: 'fresh',
    canSprint: true,
    canStrike: input.stamina >= strikeMinStamina,
    canDropAmbush: ambushAllowedByHunger && input.stamina >= dropAmbushMinStamina,
    landSpeedMult: 1.0,
    swimSpeedMult: 1.0,
    turnSpeedMult: 1.0,
    strikeLungeMult: 1.0,
    strikeDamageMult: 1.0,
    strikeRecoveryMult: 1.0,
    sprintResumeThreshold,
    strikeMinStamina,
    dropAmbushMinStamina,
  };
}

export interface VitalsInput {
  health: number;
  maxHealth: number;
  hunger: number;
  maxHunger: number;
  stamina: number;
  maxStamina: number;
  isSprinting: boolean;
  isMoving: boolean;
  staminaRegenRate: number;
  dt: number;
  isSwimming?: boolean;
  isSwimmingAgainstCurrent?: boolean;
  isClimbing?: boolean;
  isRestingOnBranch?: boolean;
  isStealth?: boolean;
  isConcealed?: boolean;
  exhaustedTimer?: number;
  recoveryDelayTimer?: number;
}

export interface VitalsOutput {
  health: number;
  hunger: number;
  stamina: number;
  effectiveMaxStamina: number;
  hungerTier: HungerTierId;
  isOverfed: boolean;
  digestionXpGain: number;
  exhaustedTimer: number;
  recoveryDelayTimer: number;
  isExhausted: boolean;
  starving: boolean;
  dead: boolean;
}

export function stepVitals(input: VitalsInput): VitalsOutput {
  const dt = Math.max(0, Math.min(0.05, input.dt));
  const cfgH = SURVIVAL_CONFIG.hunger;
  const cfgS = SURVIVAL_CONFIG.stamina;
  const cfgO = SURVIVAL_CONFIG.overfed;

  let { health, hunger, stamina } = input;
  let exhaustedTimer = Math.max(0, (input.exhaustedTimer ?? 0) - dt);
  let recoveryDelayTimer = Math.max(0, (input.recoveryDelayTimer ?? 0) - dt);

  const mods = computeHungerStaminaModifiers(hunger, input.maxHunger, input.maxStamina);
  const isSwimming = Boolean(input.isSwimming);
  const againstCurrent = isSwimming && Boolean(input.isSwimmingAgainstCurrent) && input.isMoving;
  const isClimbing = Boolean(input.isClimbing);
  const isRestingOnBranch = Boolean(input.isRestingOnBranch);
  const isStealthOrRest =
    Boolean(input.isStealth) ||
    Boolean(input.isConcealed) ||
    isRestingOnBranch ||
    !input.isMoving;

  // 1. Stamina Drain, 0% Winded Recovery Delay & Soft-Capped Regeneration
  const currentStaminaMult = againstCurrent ? cfgS.swimAgainstCurrentStaminaMult : 1.0;
  let extraRecoveryHunger = 0;

  if (input.isSprinting && input.isMoving) {
    const staminaBurn = isSwimming
      ? cfgS.swimSprintStaminaPerSec * currentStaminaMult
      : isClimbing
        ? cfgS.climbFastStaminaPerSec * mods.climbStaminaCostMult
        : cfgS.landSprintStaminaPerSec *
          (mods.tier === 'starving' ? cfgS.starvingSprintStaminaMult : 1.0);
    stamina = Math.max(0, stamina - staminaBurn * dt);
    if (stamina <= cfgS.exhaustionTriggerThreshold) {
      exhaustedTimer = Math.max(exhaustedTimer, cfgS.exhaustedWindowSec);
    }
    if (stamina <= cfgS.zeroStaminaDelayThreshold) {
      recoveryDelayTimer = Math.max(recoveryDelayTimer, cfgS.zeroStaminaRecoveryDelaySec);
    }
  } else if (isClimbing && input.isMoving && mods.isOverfed) {
    // Normal climbing while Overfed imposes light extra exertion on stamina (+30% climb effort)
    const overfedClimbDrag = 5.5 * (mods.climbStaminaCostMult - 1.0);
    stamina = Math.max(0, stamina - overfedClimbDrag * dt);
    if (stamina <= cfgS.zeroStaminaDelayThreshold) {
      recoveryDelayTimer = Math.max(recoveryDelayTimer, cfgS.zeroStaminaRecoveryDelaySec);
    }
  } else if (recoveryDelayTimer > 0) {
    // Brief snappy winded delay after hitting 0% stamina; body draws calories while catching breath
    extraRecoveryHunger += cfgS.exhaustedRecoveryHungerPerSec;
  } else {
    const regenMult = isRestingOnBranch ? 1.35 : input.isMoving ? 0.85 : 1.2;
    if (stamina < mods.effectiveMaxStamina) {
      stamina = Math.min(
        mods.effectiveMaxStamina,
        stamina + input.staminaRegenRate * mods.staminaRegenMult * regenMult * dt,
      );
      if (exhaustedTimer > 0) {
        extraRecoveryHunger += cfgS.exhaustedRecoveryHungerPerSec;
      }
    } else if (stamina > mods.effectiveMaxStamina) {
      // Gently bleed excess stamina down to the hunger soft-cap instead of snapping abruptly
      stamina = Math.max(mods.effectiveMaxStamina, stamina - 18 * dt);
    }
  }

  // 2. Hunger Drain vs. Active Overfed Digestion
  let digestionXpGain = 0;
  if (mods.isOverfed) {
    // Passive hunger drain pauses while Overfed; belly digests smoothly toward 100%
    // Active play still digests & grants XP; resting/stealth accelerates it optionally!
    const digestMult = isStealthOrRest ? cfgO.digestionRateRestMult : 1.0;
    hunger = Math.max(input.maxHunger, hunger - cfgO.digestionRateActivePerSec * digestMult * dt);
    const xpMult = isStealthOrRest ? cfgO.digestionXpStealthRestMult : 1.0;
    digestionXpGain = cfgO.digestionXpPerSec * xpMult * dt;
  } else {
    let hungerDrain: number;
    if (isRestingOnBranch && !input.isMoving) {
      hungerDrain = cfgS.branchRestHungerDrainPerSec;
    } else if (isClimbing) {
      hungerDrain = input.isSprinting
        ? cfgS.climbFastHungerDrainPerSec * mods.exertionHungerMult
        : input.isMoving
          ? cfgS.climbMoveHungerDrainPerSec * mods.exertionHungerMult
          : cfgS.idleHungerDrainPerSec;
    } else if (isSwimming) {
      const currentHungerMult = againstCurrent ? cfgS.swimAgainstCurrentHungerMult : 1.0;
      hungerDrain = input.isSprinting
        ? cfgS.swimSprintHungerDrainPerSec * mods.exertionHungerMult * currentHungerMult
        : input.isMoving
          ? cfgS.swimMoveHungerDrainPerSec * currentHungerMult
          : cfgS.swimIdleHungerDrainPerSec;
    } else {
      hungerDrain = input.isSprinting
        ? cfgS.landSprintHungerDrainPerSec * mods.exertionHungerMult
        : input.isMoving
          ? cfgS.landMoveHungerDrainPerSec
          : cfgS.idleHungerDrainPerSec;
    }
    hunger = Math.max(0, hunger - (hungerDrain + extraRecoveryHunger) * dt);
  }

  // 3. Gradual Starvation Drain vs. Normal / Overfed (+50%) Health Regeneration
  const hungerPct = hunger / Math.max(1, input.maxHunger);
  const starving = hunger <= 0.01;
  if (starving) {
    health = Math.max(0, health - cfgH.zeroHungerHealthDrainPerSec * dt);
  } else if (hungerPct < cfgH.hungryMinRatio) {
    const deficit = 1 - hungerPct / cfgH.hungryMinRatio;
    const drain =
      cfgH.starvingHealthDrainMinPerSec +
      deficit * (cfgH.starvingHealthDrainMaxPerSec - cfgH.starvingHealthDrainMinPerSec);
    health = Math.max(0, health - drain * dt);
  } else if (mods.isOverfed && health < input.maxHealth) {
    health = Math.min(
      input.maxHealth,
      health + cfgO.baseHealthRegenPerSec * cfgO.healthRegenMult * dt,
    );
  } else if (hungerPct > 0.6 && health < input.maxHealth) {
    health = Math.min(input.maxHealth, health + cfgO.baseHealthRegenPerSec * dt);
  }

  const nextMods = computeHungerStaminaModifiers(hunger, input.maxHunger, input.maxStamina);

  return {
    health,
    hunger,
    stamina,
    effectiveMaxStamina: nextMods.effectiveMaxStamina,
    hungerTier: nextMods.tier,
    isOverfed: nextMods.isOverfed,
    digestionXpGain,
    exhaustedTimer,
    recoveryDelayTimer,
    isExhausted: exhaustedTimer > 0 || recoveryDelayTimer > 0,
    starving,
    dead: health <= 0,
  };
}
