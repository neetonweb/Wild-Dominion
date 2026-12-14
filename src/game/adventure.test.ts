import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BIOME_BOSS_DEFINITIONS,
  SCENT_VISION_CONFIG,
  activateScentVision,
  computeTerritoryPerkBonuses,
  createInitialScentVisionState,
  evaluateCanopyDropAmbush,
  samplePounceArc,
  stepScentVision,
} from './adventure';
import { CREATURE_SPECS, computeEffectiveStats } from './rules';
import { ALL_BIOME_IDS, PLAYABLE_RADIUS, getBiomeAt } from './terrain';

test('Scent Vision activates, drains into cooldown, and recharges cleanly', () => {
  let state = createInitialScentVisionState();
  assert.equal(state.active, false);

  // Activate with Skywatcher duration multiplier (1.35x)
  const act = activateScentVision(state, 1.35);
  assert.equal(act.activated, true);
  state = act.state;
  assert.equal(state.active, true);
  assert.ok(state.remainingSec > SCENT_VISION_CONFIG.baseDurationSec);

  // Step halfway through active window -> intensity reaches 1.0
  for (let i = 0; i < 20; i++) state = stepScentVision(state, 0.1);
  assert.equal(state.active, true);
  assert.equal(state.intensity, 1);

  // Drain remaining duration -> transitions into cooldown
  for (let i = 0; i < 120; i++) state = stepScentVision(state, 0.1);
  assert.equal(state.active, false);
  assert.ok(state.cooldownSec > 0);

  // Cannot reactivate while cooling down
  const blocked = activateScentVision(state, 1.0);
  assert.equal(blocked.activated, false);

  // Step through cooldown -> ready again
  for (let i = 0; i < 50; i++) state = stepScentVision(state, 0.1);
  assert.equal(state.cooldownSec, 0);
  const reactivated = activateScentVision(state, 1.0);
  assert.equal(reactivated.activated, true);
});

test('Canopy Drop-Ambush requires climbing elevation and scales with height, species, and Jungle perk', () => {
  const prey = [
    { id: 1, name: 'Jungle Hare', x: 3, y: 0, z: 4, isBoss: false, aerial: false },
  ];

  // Grounded snake cannot drop-ambush
  const grounded = evaluateCanopyDropAmbush({
    isClimbing: false,
    playerX: 0,
    playerY: 4,
    playerZ: 0,
    elevationAboveGround: 4,
    species: 'wild',
    candidates: prey,
  });
  assert.equal(grounded, null);

  // Too low on trunk (< 1.4m) cannot drop-ambush
  const tooLow = evaluateCanopyDropAmbush({
    isClimbing: true,
    playerX: 0,
    playerY: 1.0,
    playerZ: 0,
    elevationAboveGround: 1.0,
    species: 'wild',
    candidates: prey,
  });
  assert.equal(tooLow, null);

  // Elevated wild serpent gets strong base drop-ambush multiplier (>= 2.4x)
  const baseAmbush = evaluateCanopyDropAmbush({
    isClimbing: true,
    playerX: 0,
    playerY: 3.5,
    playerZ: 0,
    elevationAboveGround: 3.5,
    species: 'wild',
    candidates: prey,
  });
  assert.ok(baseAmbush !== null);
  assert.equal(baseAmbush.targetId, 1);
  assert.ok(baseAmbush.multiplier >= 2.6);

  // Reticulated Python with Jungle Stalker territory perk gets even higher multiplier
  const pythonJungle = evaluateCanopyDropAmbush({
    isClimbing: true,
    playerX: 0,
    playerY: 5.0,
    playerZ: 0,
    elevationAboveGround: 5.0,
    species: 'python',
    claimedTerritories: ['jungle'],
    candidates: prey,
  });
  assert.ok(pythonJungle !== null);
  assert.ok(pythonJungle.multiplier > baseAmbush.multiplier);
});

test('Ballistic pounce arc starts at perch, lifts mid-air, and lands precisely on prey', () => {
  const start = { x: 2, y: 5, z: 1 };
  const end = { x: 8, y: 0.4, z: -3 };
  const p0 = samplePounceArc(start, end, 0, 1.35);
  const pMid = samplePounceArc(start, end, 0.5, 1.35);
  const p1 = samplePounceArc(start, end, 1, 1.35);

  assert.equal(p0.x, start.x);
  assert.equal(p0.y, start.y);
  assert.equal(p0.z, start.z);
  assert.ok(pMid.y > (start.y + end.y) * 0.5 + 1.0);
  assert.equal(p1.x, end.x);
  assert.equal(p1.y, end.y);
  assert.equal(p1.z, end.z);
});

test('All 10 Biome Apex Bosses occupy distinct biomes safely outside spawn clearing and grant stacking perks', () => {
  assert.equal(BIOME_BOSS_DEFINITIONS.length, 10);
  const biomes = new Set(BIOME_BOSS_DEFINITIONS.map((b) => b.biome));
  assert.equal(biomes.size, 10);

  for (const boss of BIOME_BOSS_DEFINITIONS) {
    const spec = CREATURE_SPECS[boss.kind];
    assert.ok(spec, `Missing CREATURE_SPECS entry for ${boss.kind}`);
    assert.equal(spec.isBoss, true);
    assert.equal(spec.bossBiome, boss.biome);
    assert.ok(spec.maxHp >= 300);

    assert.equal(
      getBiomeAt(boss.spawnX, boss.spawnZ),
      boss.biome,
      `${boss.name} at (${boss.spawnX}, ${boss.spawnZ}) must spawn inside ${boss.biome}`,
    );

    const radial = Math.hypot(boss.spawnX, boss.spawnZ);
    assert.ok(radial < PLAYABLE_RADIUS - 8, `${boss.name} must spawn inside playable arena`);
    const distFromSpawn = Math.hypot(boss.spawnX - 0, boss.spawnZ - 6);
    assert.ok(distFromSpawn >= 22, `${boss.name} must spawn well away from newborn egg clearing`);
  }

  // Verify all 10 Territory Perks stack cleanly into computeEffectiveStats
  const baseStats = computeEffectiveStats(8, 'wild', 0, []);
  const allPerks = computeTerritoryPerkBonuses(ALL_BIOME_IDS);
  const empoweredStats = computeEffectiveStats(8, 'wild', 0, ALL_BIOME_IDS);

  assert.equal(allPerks.bonusMaxHealth, 80);
  assert.ok(empoweredStats.maxHealth > baseStats.maxHealth);
  assert.ok(empoweredStats.strikeDamage > baseStats.strikeDamage);
  assert.ok(empoweredStats.strikeRange > baseStats.strikeRange);
  assert.ok(empoweredStats.baseSpeed > baseStats.baseSpeed);
  assert.ok(empoweredStats.turnSpeed > baseStats.turnSpeed);
  assert.ok(empoweredStats.staminaRegen > baseStats.staminaRegen);
  assert.ok(empoweredStats.swimSpeed > baseStats.swimSpeed);
  assert.ok(empoweredStats.perks.scentDurationMult > 1.2);
});
