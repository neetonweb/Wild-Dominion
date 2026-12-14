import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SURVIVAL_CONFIG,
  applyEmergencyRegurgitate,
  computeFeedingHunger,
  computeHungerStaminaModifiers,
  computeStaminaFatigueModifiers,
  isSwimmingAgainstRiverCurrent,
  shouldAutoRegurgitateOnHit,
  stepVitals,
} from './survival';
import { getRiverCenterX } from './terrain';

test('SURVIVAL_CONFIG enforces exact Hungry (+15% climb/ambush) and Starving (-15% sprint) numbers', () => {
  const hungry = computeHungerStaminaModifiers(35, 100, 100);
  assert.equal(hungry.tier, 'hungry');
  assert.equal(hungry.effectiveMaxStamina, 75);
  assert.equal(hungry.staminaRegenMult, 0.8);
  assert.equal(hungry.climbStaminaCostMult, 1.15);
  assert.equal(hungry.dropAmbushStaminaCostMult, 1.15);

  const starving = computeHungerStaminaModifiers(18, 100, 100);
  assert.equal(starving.tier, 'starving');
  assert.equal(starving.effectiveMaxStamina, 50);
  assert.equal(starving.staminaRegenMult, 0.6);
  assert.equal(starving.sprintSpeedMult, 0.85);
});

test('Overfed state activates past 100% up to 125%, applies movement/climbing penalties, and grants active digestion XP + 50% faster HP regen', () => {
  const fed = computeFeedingHunger(92, 100, 28);
  assert.equal(fed.isOverfed, true);
  assert.equal(fed.enteredOverfed, true);
  assert.equal(fed.hunger, 120);

  const capped = computeFeedingHunger(115, 100, 40);
  assert.equal(capped.hunger, 125, 'Overfed must cap cleanly at 125%');

  const overMods = computeHungerStaminaModifiers(120, 100, 100);
  assert.equal(overMods.tier, 'overfed');
  assert.equal(overMods.sprintSpeedMult, 0.8, 'Overfed sprint speed should be reduced by 20%');
  assert.equal(overMods.climbStaminaCostMult, 1.3, 'Overfed climbing stamina cost should increase by 30%');
  assert.equal(overMods.dropAmbushDisabledByOverfed, true);

  const fatigueOverfed = computeStaminaFatigueModifiers({
    stamina: 95,
    hunger: 118,
    maxHunger: 100,
    isExhausted: false,
    sprintLocked: false,
  });
  assert.equal(fatigueOverfed.canDropAmbush, false, 'Canopy Drop-Ambush must be disabled while Overfed');

  // Compare active digestion (moving) vs stealth/resting digestion vs normal well-fed HP regen
  const normalHeal = stepVitals({
    health: 60,
    maxHealth: 100,
    hunger: 85,
    maxHunger: 100,
    stamina: 100,
    maxStamina: 100,
    isSprinting: false,
    isMoving: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  const overfedMoving = stepVitals({
    health: 60,
    maxHealth: 100,
    hunger: 120,
    maxHunger: 100,
    stamina: 100,
    maxStamina: 100,
    isSprinting: false,
    isMoving: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  const overfedStealth = stepVitals({
    health: 60,
    maxHealth: 100,
    hunger: 120,
    maxHunger: 100,
    stamina: 100,
    maxStamina: 100,
    isSprinting: false,
    isMoving: true,
    isStealth: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });

  assert.ok(
    overfedMoving.health - 60 > (normalHeal.health - 60) * 1.45,
    'Overfed should boost health regen by 50%',
  );
  assert.ok(overfedMoving.digestionXpGain > 0, 'Active movement while Overfed should still digest & award XP');
  assert.ok(
    overfedStealth.digestionXpGain > overfedMoving.digestionXpGain * 1.4,
    'Stealth/resting should boost digestion XP rate',
  );
  assert.ok(
    overfedStealth.hunger < overfedMoving.hunger,
    'Stealth/resting should digest the full belly faster (~6s vs ~10s)',
  );
});

test('Emergency Regurgitate clears Overfed penalties and drops hunger to 40%; auto-regurgitate ignores tiny grazes', () => {
  const purged = applyEmergencyRegurgitate(122, 100);
  assert.equal(purged.regurgitated, true);
  assert.equal(purged.hunger, 40);

  const notOverfed = applyEmergencyRegurgitate(85, 100);
  assert.equal(notOverfed.regurgitated, false);
  assert.equal(notOverfed.hunger, 85);

  // Small graze while healthy should NOT waste the feast
  assert.equal(shouldAutoRegurgitateOnHit(120, 100, 6, 94, 100), false);
  // Heavy predator blow (>= 20% max HP) or low HP hit (< 45%) SHOULD auto-regurgitate to save the snake
  assert.equal(shouldAutoRegurgitateOnHit(120, 100, 24, 76, 100), true);
  assert.equal(shouldAutoRegurgitateOnHit(120, 100, 10, 40, 100), true);
});

test('hitting 0% stamina triggers snappy winded recovery delay and upstream swimming burns extra energy', () => {
  const hitZero = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 75,
    maxHunger: 100,
    stamina: 0.4,
    maxStamina: 100,
    isSprinting: true,
    isMoving: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.equal(hitZero.stamina, 0);
  assert.ok(
    hitZero.recoveryDelayTimer >= SURVIVAL_CONFIG.stamina.zeroStaminaRecoveryDelaySec - 0.1,
    'Hitting 0% stamina must trigger winded recovery delay',
  );

  // During the winded delay, stamina stays paused at 0 and extra calories are drawn
  const paused = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 75,
    maxHunger: 100,
    stamina: 0,
    maxStamina: 100,
    isSprinting: false,
    isMoving: false,
    recoveryDelayTimer: 1.2,
    exhaustedTimer: 3.0,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.equal(paused.stamina, 0, 'Stamina must wait through the winded recovery delay');
  assert.ok(paused.hunger < 75 - 0.04, 'Winded recovery delay should draw extra calories');

  // River flows North (-Z) -> South (+Z); swimming northward (-Z) is upstream against current
  const riverX = getRiverCenterX(0);
  assert.equal(isSwimmingAgainstRiverCurrent(riverX, 0, 0, -1, true), true);
  assert.equal(isSwimmingAgainstRiverCurrent(riverX, 0, 0, 1, true), false);

  const downstream = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 75,
    maxHunger: 100,
    stamina: 80,
    maxStamina: 100,
    isSprinting: true,
    isMoving: true,
    isSwimming: true,
    isSwimmingAgainstCurrent: false,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  const upstream = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 75,
    maxHunger: 100,
    stamina: 80,
    maxStamina: 100,
    isSprinting: true,
    isMoving: true,
    isSwimming: true,
    isSwimmingAgainstCurrent: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.ok(upstream.stamina < downstream.stamina, 'Swimming upstream against river current should drain more stamina');
  assert.ok(upstream.hunger < downstream.hunger, 'Swimming upstream against river current should burn more calories');
});
