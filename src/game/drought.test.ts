import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDroughtHydrationMultiplier,
  computeDroughtWaterOffset,
  DROUGHT_WATER_REFUGES,
  getDroughtSpeciesGroup,
  getDroughtSurvivalRatio,
  getNearestWaterRefuge,
  isNearSanctuaryShade,
  selectDroughtCullIds,
  shouldCrowdWaterRefuge,
  shouldTriggerNaturalDrought,
} from './drought';
import { createInitialEnvironmentState, stepEnvironment } from './environment';
import { groundHeightAt, PLAYABLE_RADIUS, SANCTUARIES, WATER_LEVEL } from './terrain';
import type { CreatureKind } from './types';

test('all drought water refuges sit inside playable bounds and stay submerged at peak drought', () => {
  assert.ok(DROUGHT_WATER_REFUGES.length >= 5);
  const peakDroughtWaterY = WATER_LEVEL + computeDroughtWaterOffset(1.0);
  for (const refuge of DROUGHT_WATER_REFUGES) {
    const radial = Math.hypot(refuge.x, refuge.z);
    assert.ok(
      radial < PLAYABLE_RADIUS - 15,
      `Refuge ${refuge.id} radial ${radial.toFixed(1)} must sit well inside playable radius`,
    );
    const bedY = groundHeightAt(refuge.x, refuge.z);
    assert.ok(
      bedY < peakDroughtWaterY - 0.15,
      `Refuge ${refuge.id} bedY (${bedY.toFixed(2)}) must remain submerged below peak drought water (${peakDroughtWaterY.toFixed(2)})`,
    );
  }
});

test('natural drought respects Dry Season and protects Day 1 Level 1-2 Hatchlings', () => {
  assert.equal(shouldTriggerNaturalDrought('monsoon', 5, 10), false);
  assert.equal(shouldTriggerNaturalDrought('transitional', 5, 10), false);
  assert.equal(shouldTriggerNaturalDrought('dry', 1, 1), false);
  assert.equal(shouldTriggerNaturalDrought('dry', 1, 2), false);
  assert.equal(shouldTriggerNaturalDrought('dry', 1, 3), true);
  assert.equal(shouldTriggerNaturalDrought('dry', 2, 1), true);
});

test('selective drought culling reduces herbivores and water-dependent fauna while preserving starter prey and bosses', () => {
  const sampleActors: Array<{ id: number; kind: CreatureKind }> = [];
  let nextId = 1;
  const pushMany = (kind: CreatureKind, count: number) => {
    for (let i = 0; i < count; i++) {
      sampleActors.push({ id: nextId++, kind });
    }
  };
  pushMany('deer', 10);
  pushMany('rabbit', 10);
  pushMany('frog', 10);
  pushMany('fish', 10);
  pushMany('beetle', 8);
  pushMany('cricket', 8);
  pushMany('lizard', 6);
  pushMany('crocodile', 5);
  pushMany('boss_jaguar', 1);

  const culled = selectDroughtCullIds(sampleActors);

  const survivorsByKind = (kind: CreatureKind) =>
    sampleActors.filter((a) => a.kind === kind && !culled.has(a.id)).length;

  // Herbivores (~58% survive) and water-dependent (~55% survive) drop significantly
  assert.equal(survivorsByKind('deer'), 6);
  assert.equal(survivorsByKind('rabbit'), 6);
  assert.equal(survivorsByKind('frog'), 6);
  assert.equal(survivorsByKind('fish'), 6);

  // Resilient hatchling prey, predators, and bosses are never culled
  assert.equal(survivorsByKind('beetle'), 8);
  assert.equal(survivorsByKind('cricket'), 8);
  assert.equal(survivorsByKind('lizard'), 6);
  assert.equal(survivorsByKind('crocodile'), 5);
  assert.equal(survivorsByKind('boss_jaguar'), 1);

  // Even if only 1 herbivore exists, species is never wiped out
  const singleDeerCull = selectDroughtCullIds([{ id: 99, kind: 'deer' }]);
  assert.equal(singleDeerCull.size, 0);
});

test('species grouping, crowding filter, refuge lookup, and sanctuary shade work as designed', () => {
  assert.equal(getDroughtSpeciesGroup('deer'), 'herbivore');
  assert.equal(getDroughtSpeciesGroup('frog'), 'water_dependent');
  assert.equal(getDroughtSpeciesGroup('beetle'), 'resilient_prey');
  assert.equal(getDroughtSpeciesGroup('crocodile'), 'predator');
  assert.equal(getDroughtSpeciesGroup('boss_savanna_lion'), 'boss');
  assert.ok(getDroughtSurvivalRatio('goat') < 0.7);
  assert.equal(getDroughtSurvivalRatio('lizard'), 1.0);

  assert.equal(shouldCrowdWaterRefuge('deer'), true);
  assert.equal(shouldCrowdWaterRefuge('crocodile'), true);
  assert.equal(shouldCrowdWaterRefuge('beetle'), false);
  assert.equal(shouldCrowdWaterRefuge('boss_jaguar'), false);

  const nearestToDesert = getNearestWaterRefuge(-116, -34);
  assert.equal(nearestToDesert.refuge.id, 'deep_oasis');
  assert.ok(nearestToDesert.distance < 5);

  const shrine = SANCTUARIES[0];
  assert.equal(isNearSanctuaryShade(shrine.x + 2, shrine.z - 2), true);
  assert.equal(isNearSanctuaryShade(shrine.x + 25, shrine.z + 25), false);

  // Sanctuary shade pauses hydration drain completely
  assert.equal(computeDroughtHydrationMultiplier(1.0, true, 1.0), 0);
  // Peak drought accelerates thirst significantly, while desert perks dampen it
  const normalDrain = computeDroughtHydrationMultiplier(1.0, false, 1.0);
  const desertAdaptedDrain = computeDroughtHydrationMultiplier(1.0, false, 0.55);
  assert.ok(normalDrain > 1.7);
  assert.ok(desertAdaptedDrain < normalDrain && desertAdaptedDrain > 1.2);
});

test('stepEnvironment ramps drought intensity, drops water level, and blocks automatic rain', () => {
  const env = createInitialEnvironmentState();
  env.droughtOverride = true;
  env.weather = 'heavy_rain';
  env.surfaceWetness = 0.8;

  for (let i = 0; i < 400; i++) {
    stepEnvironment(env, 0.05, 1, 'auto', null, () => 0.5, 5);
  }

  assert.equal(env.droughtActive, true);
  assert.ok(env.droughtIntensity > 0.9, `Expected droughtIntensity > 0.9, got ${env.droughtIntensity}`);
  assert.ok(env.waterLevelOffset < -0.45, `Expected recessed water level < -0.45, got ${env.waterLevelOffset}`);
  assert.ok(env.surfaceWetness < 0.05, `Expected parched surface wetness, got ${env.surfaceWetness}`);
  assert.notEqual(env.weather, 'heavy_rain');
  assert.notEqual(env.weather, 'light_rain');
  assert.notEqual(env.weather, 'thunderstorm');
});
