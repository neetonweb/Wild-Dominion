import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WATER_LEVEL,
  PLAYABLE_RADIUS,
  getBiomeAt,
  getRiverCenterX,
  groundHeightAt,
  isPointInWater,
  isSpawnVistaCorridor,
} from './terrain';
import {
  advanceSpineSegments,
  applyXpGain,
  buildLevelCompletionAlert,
  canSnakeEatCreature,
  computeActionEnergyCost,
  computeEffectiveStats,
  computeHungerStaminaModifiers,
  computeStaminaFatigueModifiers,
  getGrowthStageForLevel,
  getSegmentRadiusProfile,
  getSnakeSizeScore,
  stepVitals,
  updateSprintLock,
} from './rules';
import type { SpinePoint } from './types';

test('terrain spawn area is clear, dry, and inside Emerald Jungle', () => {
  assert.equal(getBiomeAt(0, 6), 'jungle');
  assert.equal(isSpawnVistaCorridor(0, 0), true);
  assert.equal(isSpawnVistaCorridor(0, -24), true);
  assert.equal(isPointInWater(0, 6), false);
  const spawnY = groundHeightAt(0, 6);
  assert.ok(spawnY > WATER_LEVEL + 0.2, `Expected dry spawn ground, got ${spawnY}`);
});

test('all ten biomes are reachable across the greatly enlarged interconnected world', () => {
  assert.ok(PLAYABLE_RADIUS >= 200, `Expected enlarged map radius >= 200, got ${PLAYABLE_RADIUS}`);
  assert.equal(getBiomeAt(0, 0), 'jungle');
  assert.equal(getBiomeAt(getRiverCenterX(0), 0), 'riverlands');
  assert.equal(getBiomeAt(-55, -35), 'desert');
  assert.equal(getBiomeAt(62, -45), 'mountains');
  assert.equal(getBiomeAt(-30, 58), 'swamp');
  assert.equal(getBiomeAt(132, 12), 'bamboo_forest');
  assert.equal(getBiomeAt(-84, -128), 'red_canyon');
  assert.equal(getBiomeAt(-14, -142), 'volcanic_caldera');
  assert.equal(getBiomeAt(96, 114), 'mangrove_lagoon');
  assert.equal(getBiomeAt(-134, 78), 'savanna');
});

test('river channel dips below water level and outer perimeter rises naturally', () => {
  const riverX = getRiverCenterX(0);
  assert.equal(isPointInWater(riverX, 0), true);
  const innerY = groundHeightAt(0, 6);
  const rimY = groundHeightAt(PLAYABLE_RADIUS + 40, 0);
  assert.ok(rimY > innerY + 6, `Expected natural outer canyon rim > inner terrain (${rimY} vs ${innerY})`);
});

test('growth stages and XP level-up thresholds progress cleanly', () => {
  assert.equal(getGrowthStageForLevel(1).id, 'baby');
  assert.equal(getGrowthStageForLevel(6).id, 'young');
  assert.equal(getGrowthStageForLevel(16).id, 'adult');
  assert.equal(getGrowthStageForLevel(31).id, 'giant');
  assert.equal(getGrowthStageForLevel(52).id, 'apex');

  const res = applyXpGain(1, 0, 120);
  assert.equal(res.previousLevel, 1);
  assert.equal(res.leveledUp, true);
  assert.ok(res.level >= 2);
  assert.ok(res.xp < res.xpToNext);
});

test('level completion banner announces completed level and which level comes next', () => {
  // Single level completion: Level 1 -> Level 2
  const lv1 = applyXpGain(1, 0, 60);
  const banner1 = buildLevelCompletionAlert({
    previousLevel: lv1.previousLevel,
    newLevel: lv1.level,
    xpToNext: lv1.xpToNext,
    stageChanged: lv1.stageChanged,
    newStage: lv1.newStage,
    species: 'wild',
  });
  assert.equal(banner1.title, 'Level 1 Complete!');
  assert.equal(banner1.subtitle, 'Next Level: Level 2 · Hatchling');
  assert.match(banner1.detail, /Level 2/);

  // Evolution unlock at Level 3
  const lv2 = applyXpGain(2, 0, 90);
  const banner2 = buildLevelCompletionAlert({
    previousLevel: lv2.previousLevel,
    newLevel: lv2.level,
    xpToNext: lv2.xpToNext,
    stageChanged: lv2.stageChanged,
    newStage: lv2.newStage,
    species: 'wild',
  });
  assert.equal(banner2.title, 'Level 2 Complete!');
  assert.equal(banner2.subtitle, 'Next Level: Level 3 · Hatchling');
  assert.match(banner2.detail, /Evolution unlocked/i);

  // Stage transition at Level 6 (Juvenile)
  const lv5 = applyXpGain(5, 0, 260);
  const banner5 = buildLevelCompletionAlert({
    previousLevel: lv5.previousLevel,
    newLevel: lv5.level,
    xpToNext: lv5.xpToNext,
    stageChanged: lv5.stageChanged,
    newStage: lv5.newStage,
    species: 'anaconda',
  });
  assert.equal(banner5.title, 'Level 5 Complete!');
  assert.equal(banner5.subtitle, 'Next Level: Level 6 · Juvenile');
  assert.match(banner5.detail, /New Growth Stage/);

  // Multi-level jump from a big reward: Level 1 -> Level 3
  const multi = applyXpGain(1, 0, 150);
  assert.equal(multi.level, 3);
  const bannerMulti = buildLevelCompletionAlert({
    previousLevel: multi.previousLevel,
    newLevel: multi.level,
    xpToNext: multi.xpToNext,
    stageChanged: multi.stageChanged,
    newStage: multi.newStage,
    species: 'wild',
  });
  assert.equal(bannerMulti.title, 'Levels 1–2 Complete!');
  assert.equal(bannerMulti.subtitle, 'Next Level: Level 3 · Hatchling');
});

test('hatchling starts genuinely tiny and grows visibly with every suitable meal', () => {
  const newborn = computeEffectiveStats(1, 'wild', 0);
  const halfLevel1 = computeEffectiveStats(1, 'wild', 0.5);
  const level3 = computeEffectiveStats(3, 'wild', 0);
  const juvenile = computeEffectiveStats(6, 'wild', 0);

  assert.ok(newborn.bodyRadius <= 0.12, `Expected tiny hatchling radius, got ${newborn.bodyRadius}`);
  assert.ok(newborn.headScale <= 0.55, `Expected tiny hatchling headScale, got ${newborn.headScale}`);
  assert.ok(halfLevel1.bodyRadius > newborn.bodyRadius, 'Eating partial XP should visibly increase girth');
  assert.ok(halfLevel1.headScale > newborn.headScale, 'Eating partial XP should visibly increase head scale');
  assert.ok(level3.bodyRadius > halfLevel1.bodyRadius * 1.3);
  assert.ok(juvenile.bodyRadius > newborn.bodyRadius * 2.4);
  assert.ok(getSnakeSizeScore(2, 'wild') > getSnakeSizeScore(1, 'wild'));
});

test('tiny hatchling can only eat prey smaller than itself and unlocks larger prey as it grows', () => {
  // Level 1 newborn hatchling: CAN eat tiny insects, CANNOT eat larger creatures
  assert.equal(canSnakeEatCreature(1, 'wild', 'beetle').canEat, true);
  assert.equal(canSnakeEatCreature(1, 'wild', 'cricket').canEat, true);

  const frogL1 = canSnakeEatCreature(1, 'wild', 'frog');
  assert.equal(frogL1.canEat, false);
  assert.equal(frogL1.requiredLevel, 2);

  assert.equal(canSnakeEatCreature(1, 'wild', 'lizard').canEat, false);
  assert.equal(canSnakeEatCreature(1, 'wild', 'rabbit').canEat, false);
  assert.equal(canSnakeEatCreature(1, 'wild', 'bird').canEat, false);
  assert.equal(canSnakeEatCreature(1, 'wild', 'deer').canEat, false);
  assert.equal(canSnakeEatCreature(1, 'wild', 'crocodile').canEat, false);

  // After growing to Level 2, frogs become edible while rabbits & deer stay too large
  assert.equal(canSnakeEatCreature(2, 'wild', 'frog').canEat, true);
  assert.equal(canSnakeEatCreature(2, 'wild', 'rabbit').canEat, false);

  // Level 5 unlocks rabbits; Adult Level 16 unlocks deer; Level 24 unlocks crocodile
  assert.equal(canSnakeEatCreature(5, 'wild', 'rabbit').canEat, true);
  assert.equal(canSnakeEatCreature(16, 'wild', 'deer').canEat, true);
  assert.equal(canSnakeEatCreature(16, 'wild', 'crocodile').canEat, false);
  assert.equal(canSnakeEatCreature(24, 'wild', 'crocodile').canEat, true);
});

test('evolution species apply distinct functional stat modifiers', () => {
  const anaconda = computeEffectiveStats(8, 'anaconda');
  const cobra = computeEffectiveStats(8, 'king_cobra');
  const python = computeEffectiveStats(8, 'python');
  const mamba = computeEffectiveStats(8, 'black_mamba');

  assert.ok(anaconda.swimSpeed > mamba.swimSpeed, 'Anaconda should swim fastest');
  assert.ok(anaconda.maxHealth > mamba.maxHealth, 'Anaconda should have higher vitality');
  assert.ok(cobra.strikeDamage > mamba.strikeDamage, 'King Cobra should hit hardest');
  assert.ok(cobra.strikeRange > anaconda.strikeRange, 'King Cobra should have longest strike reach');
  assert.ok(mamba.baseSpeed > python.baseSpeed, 'Black Mamba should move fastest on land');
  assert.ok(python.stealthDetectionMult < cobra.stealthDetectionMult, 'Python should have best stealth');
});

test('vitals drain hunger, recover stamina, and reach defeat when starving', () => {
  const sprinting = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 50,
    maxHunger: 100,
    stamina: 80,
    maxStamina: 100,
    isSprinting: true,
    isMoving: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.ok(sprinting.stamina < 80);
  assert.ok(sprinting.hunger < 50);
  assert.equal(sprinting.dead, false);

  const starvingDeath = stepVitals({
    health: 0.1,
    maxHealth: 100,
    hunger: 0,
    maxHunger: 100,
    stamina: 100,
    maxStamina: 100,
    isSprinting: false,
    isMoving: false,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.equal(starvingDeath.starving, true);
  assert.equal(starvingDeath.dead, true);
});

test('low hunger reduces max stamina cap, slows regen, penalizes high-effort moves, and drains health gradually', () => {
  const wellFed = computeHungerStaminaModifiers(80, 100, 100);
  const hungry = computeHungerStaminaModifiers(38, 100, 100);
  const starving = computeHungerStaminaModifiers(18, 100, 100);

  assert.equal(wellFed.tier, 'well_fed');
  assert.equal(wellFed.effectiveMaxStamina, 100);
  assert.equal(wellFed.staminaRegenMult, 1.0);

  assert.equal(hungry.tier, 'hungry');
  assert.equal(hungry.effectiveMaxStamina, 75);
  assert.equal(hungry.staminaRegenMult, 0.8);

  assert.equal(starving.tier, 'starving');
  assert.equal(starving.effectiveMaxStamina, 50);
  assert.equal(starving.staminaRegenMult, 0.6);
  assert.ok(starving.sprintSpeedMult < 0.92);

  // High-stamina actions cost more stamina & calories when hungry/starving
  const fedDrop = computeActionEnergyCost('drop_ambush', 85, 100);
  const starvingDrop = computeActionEnergyCost('drop_ambush', 15, 100);
  assert.ok(starvingDrop.staminaCost > fedDrop.staminaCost);
  assert.ok(starvingDrop.hungerCost > fedDrop.hungerCost);

  // Stamina regeneration caps at 50 when starving and recovers slower than when well-fed
  const fedRec = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 80,
    maxHunger: 100,
    stamina: 20,
    maxStamina: 100,
    isSprinting: false,
    isMoving: false,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  const starvingRec = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 18,
    maxHunger: 100,
    stamina: 20,
    maxStamina: 100,
    isSprinting: false,
    isMoving: false,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.ok(starvingRec.stamina < fedRec.stamina, 'Starving regen should be slower than well-fed');
  assert.equal(starvingRec.effectiveMaxStamina, 50);
  assert.ok(starvingRec.health < 100 && starvingRec.health > 99.5, 'Below 25% hunger should drain health gradually, not instantly');
});

test('swimming saves calories vs land sprint, branch resting conserves energy, and exhaustion adds recovery hunger cost', () => {
  const landSprint = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 70,
    maxHunger: 100,
    stamina: 80,
    maxStamina: 100,
    isSprinting: true,
    isMoving: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  const swimSprint = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 70,
    maxHunger: 100,
    stamina: 80,
    maxStamina: 100,
    isSprinting: true,
    isMoving: true,
    isSwimming: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.ok(swimSprint.stamina > landSprint.stamina, 'Swimming sprint should use less stamina than land sprint');
  assert.ok(swimSprint.hunger > landSprint.hunger, 'Swimming sprint should burn fewer calories than land sprint');

  const branchRest = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 70,
    maxHunger: 100,
    stamina: 40,
    maxStamina: 100,
    isSprinting: false,
    isMoving: false,
    isClimbing: true,
    isRestingOnBranch: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  const landIdle = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 70,
    maxHunger: 100,
    stamina: 40,
    maxStamina: 100,
    isSprinting: false,
    isMoving: false,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.ok(branchRest.hunger > landIdle.hunger, 'Branch resting should conserve calories better');
  assert.ok(branchRest.stamina > landIdle.stamina, 'Branch resting should recover stamina faster');

  // Exhaustion triggers when stamina bottoms out and costs extra calories while recovering
  const bottomedOut = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 70,
    maxHunger: 100,
    stamina: 6,
    maxStamina: 100,
    isSprinting: true,
    isMoving: true,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.equal(bottomedOut.isExhausted, true);
  assert.ok(bottomedOut.exhaustedTimer > 3.5);

  const exhaustedRec = stepVitals({
    health: 100,
    maxHealth: 100,
    hunger: 70,
    maxHunger: 100,
    stamina: 20,
    maxStamina: 100,
    isSprinting: false,
    isMoving: false,
    exhaustedTimer: 3.5,
    staminaRegenRate: 22,
    dt: 0.05,
  });
  assert.ok(exhaustedRec.hunger < landIdle.hunger, 'Recovering from exhaustion should draw extra calories');
});

test('low stamina locks sprint with hysteresis, slows movement, and gates or weakens strikes and drop-ambushes', () => {
  // Hysteresis latch prevents stutter-sprinting until stamina climbs back to >= 22
  let locked = updateSprintLock(false, 9, false);
  assert.equal(locked, true, 'Dropping to <= 10 stamina must engage sprint lockout');
  locked = updateSprintLock(locked, 15, false);
  assert.equal(locked, true, 'Sprint must remain locked at 15 stamina');
  locked = updateSprintLock(locked, 21.5, false);
  assert.equal(locked, true, 'Sprint must remain locked just below 22 stamina');
  locked = updateSprintLock(locked, 22.5, false);
  assert.equal(locked, false, 'Sprint unlocks once stamina recovers to >= 22');

  // Exhausted snake (< 10 stamina) cannot sprint, strike, or drop-ambush, and crawls noticeably slower on land than in water
  const exhausted = computeStaminaFatigueModifiers({
    stamina: 6,
    hunger: 80,
    maxHunger: 100,
    isExhausted: true,
    sprintLocked: true,
  });
  assert.equal(exhausted.tier, 'exhausted');
  assert.equal(exhausted.canSprint, false);
  assert.equal(exhausted.canStrike, false);
  assert.equal(exhausted.canDropAmbush, false);
  assert.ok(exhausted.landSpeedMult <= 0.7, 'Exhausted land crawl should be significantly slower');
  assert.ok(exhausted.swimSpeedMult > exhausted.landSpeedMult, 'Buoyant swimming should retain more speed than land crawl');

  // Tired zone (10-25 stamina, sprint locked): no sprint, weakened strike lunge/damage, slower base movement
  const tired = computeStaminaFatigueModifiers({
    stamina: 18,
    hunger: 80,
    maxHunger: 100,
    isExhausted: false,
    sprintLocked: true,
  });
  assert.equal(tired.tier, 'tired');
  assert.equal(tired.canSprint, false);
  assert.equal(tired.canStrike, true);
  assert.ok(tired.landSpeedMult < 0.85);
  assert.ok(tired.strikeLungeMult < 0.7, 'Tired strike lunge should be clearly weaker');
  assert.ok(tired.strikeDamageMult < 0.8, 'Tired strike damage should be clearly reduced');
  assert.ok(tired.strikeRecoveryMult > 1.15, 'Tired strike should have sluggish windup/recovery');

  // Starving snake (50 stamina cap) can still recover past 25 and hunt/sprint normally without deadlocking
  const starvingRecovered = computeStaminaFatigueModifiers({
    stamina: 32,
    hunger: 18,
    maxHunger: 100,
    isExhausted: false,
    sprintLocked: false,
  });
  assert.equal(starvingRecovered.tier, 'fresh');
  assert.equal(starvingRecovered.canSprint, true);
  assert.equal(starvingRecovered.canStrike, true);
  assert.equal(starvingRecovered.canDropAmbush, true);
});

test('spine kinematics preserve exact arc-length segment spacing and tapered profile', () => {
  const spacing = 0.45;
  const segments: SpinePoint[] = Array.from({ length: 14 }, (_, i) => ({
    x: 0,
    y: 0.5,
    z: i * spacing,
    yaw: Math.PI,
  }));

  for (let step = 0; step < 30; step++) {
    const headX = Math.sin(step * 0.12) * 1.4;
    const headZ = -step * 0.25;
    advanceSpineSegments(segments, headX, 0.5, headZ, Math.PI, spacing, () => 0.5, step * 0.3, 0.04);
  }

  for (let i = 1; i < segments.length; i++) {
    const d = Math.hypot(segments[i].x - segments[i - 1].x, segments[i].z - segments[i - 1].z);
    assert.ok(Math.abs(d - spacing) < 1e-4, `Segment ${i} spacing drifted: ${d}`);
  }

  const midRadius = getSegmentRadiusProfile(4, 14, 0.3, 'wild');
  const tailRadius = getSegmentRadiusProfile(13, 14, 0.3, 'wild');
  assert.ok(midRadius > tailRadius * 2, 'Tail should taper gracefully thinner than torso');
});
