import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LORE_MONOLITHS,
  computeAscendedBossStats,
  computeClutchSiblingHatchStates,
  createInitialWorldEventState,
  evaluateMythicEvolutionUnlock,
  shouldAwakenLeviathan,
  stepWorldEventTimer,
} from './storyEvents';
import { PLAYABLE_RADIUS, getBiomeAt } from './terrain';

test('all 10 Lore Monoliths cover every biome cleanly inside playable bounds', () => {
  assert.equal(LORE_MONOLITHS.length, 10);
  const biomes = new Set(LORE_MONOLITHS.map((m) => m.biome));
  assert.equal(biomes.size, 10);
  for (const m of LORE_MONOLITHS) {
    assert.equal(
      getBiomeAt(m.x, m.z),
      m.biome,
      `Monolith ${m.id} at (${m.x}, ${m.z}) must lie inside ${m.biome}`,
    );
    assert.ok(Math.hypot(m.x, m.z) < PLAYABLE_RADIUS - 12);
    assert.ok(m.inscription.length > 25);
  }
});

test('Ascended Guardian rematches escalate HP, damage, scale, speed, and title', () => {
  const base = computeAscendedBossStats({
    baseName: 'Ancient River Caiman',
    baseMaxHp: 380,
    baseDamage: 28,
    baseXp: 320,
    defeatCount: 0,
  });
  assert.equal(base.ascendedTier, 0);
  assert.equal(base.displayName, 'Ancient River Caiman');
  assert.equal(base.maxHp, 380);

  const asc1 = computeAscendedBossStats({
    baseName: 'Ancient River Caiman',
    baseMaxHp: 380,
    baseDamage: 28,
    baseXp: 320,
    defeatCount: 1,
  });
  assert.equal(asc1.ascendedTier, 1);
  assert.equal(asc1.displayName, 'Ascended Ancient River Caiman');
  assert.ok(asc1.maxHp > base.maxHp);
  assert.ok(asc1.attackDamage > base.attackDamage);
  assert.ok(asc1.scaleMult > 1.05);
  assert.ok(asc1.xpReward > base.xpReward);
});

test('Obsidian Leviathan awakens once any 5 unique biome territories are claimed', () => {
  assert.equal(shouldAwakenLeviathan(['jungle', 'riverlands', 'swamp', 'desert'], false), false);
  assert.equal(
    shouldAwakenLeviathan(
      ['jungle', 'bamboo_forest', 'red_canyon', 'volcanic_caldera', 'savanna'],
      false,
    ),
    true,
  );
  assert.equal(
    shouldAwakenLeviathan(['jungle', 'riverlands', 'swamp', 'desert', 'mountains'], true),
    false,
  );
});

test('Mythic Tier-2 evolutions unlock via level and exploration/survival milestones', () => {
  const lockedTitan = evaluateMythicEvolutionUnlock('titanoboa', {
    level: 10,
    claimedTerritories: ['riverlands', 'swamp'],
    survivedHighlandStorm: false,
    survivedBloodMoon: false,
    leviathanDefeated: false,
  });
  assert.equal(lockedTitan.unlocked, false);

  const unlockedTitan = evaluateMythicEvolutionUnlock('titanoboa', {
    level: 12,
    claimedTerritories: ['riverlands', 'swamp'],
    survivedHighlandStorm: false,
    survivedBloodMoon: false,
    leviathanDefeated: false,
  });
  assert.equal(unlockedTitan.unlocked, true);

  const unlockedStorm = evaluateMythicEvolutionUnlock('storm_viper', {
    level: 12,
    claimedTerritories: [],
    survivedHighlandStorm: false,
    survivedBloodMoon: true,
    leviathanDefeated: false,
  });
  assert.equal(unlockedStorm.unlocked, true);
});

test('emergent world event scheduler triggers Great Migration or Turf War cleanly', () => {
  let state = createInitialWorldEventState();
  let triggered: string | null = null;
  for (let i = 0; i < 200; i++) {
    const step = stepWorldEventTimer(state, 0.25, 0.25);
    state = step.state;
    if (step.triggeredEvent) {
      triggered = step.triggeredEvent;
      break;
    }
  }
  assert.equal(triggered, 'great_migration');
  assert.equal(state.activeEvent, 'great_migration');
  assert.equal(state.label, 'Great River Migration');
});

test('clutch sibling eggs crack and hatch cleanly so no egg stays intact once siblings emerge', () => {
  assert.deepEqual(
    computeClutchSiblingHatchStates({
      phase: 'title',
      level: 1,
      rivalSiblingSpawned: false,
      survivalSeconds: 0,
    }),
    { leftSibling: 'intact', rightSibling: 'intact' },
  );

  assert.deepEqual(
    computeClutchSiblingHatchStates({
      phase: 'playing',
      level: 1,
      rivalSiblingSpawned: false,
      survivalSeconds: 5,
    }),
    { leftSibling: 'cracking', rightSibling: 'intact' },
  );

  assert.deepEqual(
    computeClutchSiblingHatchStates({
      phase: 'playing',
      level: 2,
      rivalSiblingSpawned: false,
      survivalSeconds: 10,
    }),
    { leftSibling: 'hatched', rightSibling: 'cracking' },
  );

  assert.deepEqual(
    computeClutchSiblingHatchStates({
      phase: 'playing',
      level: 4,
      rivalSiblingSpawned: true,
      survivalSeconds: 90,
    }),
    { leftSibling: 'hatched', rightSibling: 'hatched' },
  );
});

