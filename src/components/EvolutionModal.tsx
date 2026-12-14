import React, { useState } from 'react';
import { ACHIEVEMENT_DEFINITIONS, type AchievementId } from '../game/achievements';
import { BIOME_BOSS_DEFINITIONS } from '../game/adventure';
import { CREATURE_BOUNDARIES } from '../game/creatureBoundaries';
import { SKIN_PATTERNS, SPECIES_SPECS } from '../game/rules';
import { LORE_MONOLITHS, evaluateMythicEvolutionUnlock } from '../game/storyEvents';
import { ALL_BIOME_IDS, BIOME_INFO, SANCTUARIES } from '../game/terrain';
import type { HudState, SkinPatternId, SpeciesId } from '../game/types';
import { AchievementsView } from './AchievementsView';

interface EvolutionModalProps {
  hud: HudState;
  onSelectSpecies: (species: SpeciesId) => void;
  onSelectSkin: (skin: SkinPatternId) => void;
  onEquipTitle: (titleId: AchievementId | null) => void;
  onClose: () => void;
}

const EVOLVABLE_SPECIES: SpeciesId[] = [
  'anaconda',
  'king_cobra',
  'python',
  'black_mamba',
];

const MYTHIC_SPECIES: Array<'titanoboa' | 'storm_viper'> = [
  'titanoboa',
  'storm_viper',
];

const ALL_SKINS: SkinPatternId[] = [
  'emerald_canopy',
  'sunlit_ochre',
  'jade_temple',
  'obsidian_gold',
  'coral_viper',
  'celestial_sovereign',
];

const ALL_BIOMES = ALL_BIOME_IDS;

export const EvolutionModal: React.FC<EvolutionModalProps> = ({
  hud,
  onSelectSpecies,
  onSelectSkin,
  onEquipTitle,
  onClose,
}) => {
  const [tab, setTab] = useState<'species' | 'skins' | 'world' | 'achievements'>('species');

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 8, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Evolution and Wilderness Journal"
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-sm border border-[#b69a60]/45 shadow-[0_20px_50px_rgba(0,0,0,0.7)]"
        style={{ backgroundColor: '#0e1912' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#b69a60]/25">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wider text-[#f3ecd8]">
              Evolution & Dominion
            </h2>
            <p className="text-xs text-[#b7b6a4] mt-0.5">
              Level {hud.level} {hud.stage.label} · {SPECIES_SPECS[hud.species].name}
              {hud.equippedTitle ? ` · ${hud.equippedTitle}` : ''} · {hud.stage.abilitySummary}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Evolution menu"
            className="px-3 py-1.5 text-xs font-medium text-[#e5dec8] border border-[#b69a60]/35 hover:border-[#d6ba78] rounded-sm cursor-pointer whitespace-nowrap"
          >
            Close [Tab]
          </button>
        </div>

        {/* Segmented Navigation Tabs */}
        <div className="flex items-center gap-1 px-6 pt-3 pb-2 border-b border-[#b69a60]/15 overflow-x-auto">
          {(
            [
              ['species', 'Species Evolution'],
              ['skins', `Skin Patterns (${hud.unlockedSkins.length}/${ALL_SKINS.length})`],
              ['world', `Ecosystem (${hud.discoveredBiomes.length}/${ALL_BIOMES.length})`],
              [
                'achievements',
                `Achievements (${hud.achievements.unlockedIds.length}/${ACHIEVEMENT_DEFINITIONS.length})`,
              ],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`evolution-tab-${id}`}
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'bg-[#c9a350] text-[#0b130d]'
                  : 'text-[#c9c6b4] hover:text-white hover:bg-[#19281f]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div className="p-6 overflow-y-auto wild-scroll">
          {tab === 'species' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {EVOLVABLE_SPECIES.map((id) => {
                  const spec = SPECIES_SPECS[id];
                  const isActive = hud.species === id;
                  const locked = hud.level < spec.unlockLevel;
                  return (
                    <div
                      key={id}
                      className={`p-4 rounded-sm border flex flex-col justify-between transition-colors ${
                        isActive
                          ? 'border-[#d6ba78] bg-[#18291e]'
                          : 'border-[#b69a60]/25 bg-[#121f17]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <h3 className="font-display text-base font-bold text-[#f4eee0]">
                            {spec.name}
                          </h3>
                          <span
                            className="w-5 h-5 rounded-full border border-white/25 shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${spec.primaryColor} 50%, ${spec.secondaryColor} 50%)`,
                            }}
                            aria-hidden="true"
                          />
                        </div>
                        <p className="text-xs text-[#c7c5b6] leading-relaxed mb-3">
                          {spec.tagline}
                        </p>
                        <div className="text-[11px] font-medium text-[#d8bc79] mb-4">
                          {spec.accentTrait}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={locked || isActive}
                        onClick={() => onSelectSpecies(id)}
                        className={`w-full py-2 px-3 text-xs font-semibold rounded-sm transition-colors ${
                          isActive
                            ? 'bg-[#2a4232] text-[#a5d6b0] cursor-default'
                            : locked
                              ? 'bg-[#1a241d] text-[#7c8378] cursor-not-allowed'
                              : 'bg-[#c9a350] hover:bg-[#dcb968] text-[#0c140e] cursor-pointer'
                        }`}
                      >
                        {isActive
                          ? 'Active Species'
                          : locked
                            ? `Unlock at Level ${spec.unlockLevel}`
                            : `Evolve into ${spec.name}`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Secret Tier-2 Mythic Evolutions */}
              <div className="pt-4 border-t border-[#b69a60]/20">
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#62f5c8]">
                    Mythic Tier-2 Evolutions
                  </h3>
                  <span className="text-[11px] text-[#9ea89e]">
                    Unlocked at Level 12 via Wild Riddles
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {MYTHIC_SPECIES.map((id) => {
                    const spec = SPECIES_SPECS[id];
                    const isActive = hud.species === id;
                    const check = evaluateMythicEvolutionUnlock(id, {
                      level: hud.level,
                      claimedTerritories: hud.claimedTerritories,
                      survivedHighlandStorm: hud.survivedHighlandStorm,
                      survivedBloodMoon: hud.survivedBloodMoon,
                      leviathanDefeated: hud.leviathanDefeated,
                    });
                    const locked = !check.unlocked;
                    return (
                      <div
                        key={id}
                        data-testid={`mythic-card-${id}`}
                        className={`p-4 rounded-sm border flex flex-col justify-between transition-colors ${
                          isActive
                            ? 'border-[#62f5c8] bg-[#142925]'
                            : 'border-[#5ef5c8]/30 bg-[#101e1c]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <h4 className="font-display text-base font-bold text-[#e6faf3]">
                              {spec.name}
                            </h4>
                            <span
                              className="w-5 h-5 rounded-full border border-white/30 shrink-0"
                              style={{
                                background: `linear-gradient(135deg, ${spec.primaryColor} 50%, ${spec.secondaryColor} 50%)`,
                              }}
                              aria-hidden="true"
                            />
                          </div>
                          <p className="text-xs text-[#bdd1ca] leading-relaxed mb-2.5">
                            {spec.tagline}
                          </p>
                          <div className="text-[11px] font-medium text-[#70f2cb] mb-3">
                            {spec.accentTrait}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={locked || isActive}
                          onClick={() => onSelectSpecies(id)}
                          className={`w-full py-2 px-3 text-xs font-semibold rounded-sm transition-colors ${
                            isActive
                              ? 'bg-[#21453c] text-[#8ef7d8] cursor-default'
                              : locked
                                ? 'bg-[#162320] text-[#839690] cursor-not-allowed'
                                : 'bg-[#42d9ae] hover:bg-[#5ef0c5] text-[#091511] cursor-pointer'
                          }`}
                        >
                          {isActive
                            ? 'Active Mythic Form'
                            : locked
                              ? check.requirementText
                              : `Ascend to ${spec.name}`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'skins' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {ALL_SKINS.map((skinId) => {
                const skin = SKIN_PATTERNS[skinId];
                const unlocked = hud.unlockedSkins.includes(skinId);
                const active = hud.skin === skinId;
                return (
                  <div
                    key={skinId}
                    className={`p-4 rounded-sm border flex flex-col justify-between ${
                      active
                        ? 'border-[#d6ba78] bg-[#18291e]'
                        : 'border-[#b69a60]/25 bg-[#121f17]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <h3 className="font-display text-sm font-bold text-[#f4eee0]">
                          {skin.name}
                        </h3>
                        <div className="flex items-center gap-1" aria-hidden="true">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/20"
                            style={{ backgroundColor: skin.primaryColor }}
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/20"
                            style={{ backgroundColor: skin.secondaryColor }}
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/20"
                            style={{ backgroundColor: skin.bellyColor }}
                          />
                        </div>
                      </div>
                      <p className="text-xs text-[#c2c0b2] mb-3">{skin.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!unlocked || active}
                      onClick={() => onSelectSkin(skinId)}
                      className={`w-full py-2 px-3 text-xs font-semibold rounded-sm transition-colors ${
                        active
                          ? 'bg-[#2a4232] text-[#a5d6b0] cursor-default'
                          : !unlocked
                            ? 'bg-[#1a241d] text-[#83887e] cursor-not-allowed'
                            : 'bg-[#c9a350] hover:bg-[#dcb968] text-[#0c140e] cursor-pointer'
                      }`}
                    >
                      {active ? 'Equipped' : unlocked ? 'Equip Pattern' : skin.unlockHint}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'world' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#d6ba78] mb-2.5">
                  Biome Apex Guardians & Territory Perks ({hud.claimedTerritories.length}/{BIOME_BOSS_DEFINITIONS.length})
                </h3>
                <div className="space-y-2">
                  {BIOME_BOSS_DEFINITIONS.map((boss) => {
                    const claimed = hud.claimedTerritories.includes(boss.biome);
                    return (
                      <div
                        key={boss.kind}
                        className={`px-3.5 py-2.5 rounded-sm border flex items-center justify-between gap-3 ${
                          claimed
                            ? 'border-[#7fd494]/45 bg-[#15291d]'
                            : 'border-[#b69a60]/25 bg-[#121f17]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#f3ecd8]">
                            {boss.name}{' '}
                            <span className="text-[11px] font-normal text-[#b5b8a4]">
                              · {BIOME_INFO[boss.biome].name}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#d6ba78]">
                            {boss.perkName}: {boss.perkSummary}
                          </div>
                          <div className="text-[10px] text-[#9ea796] mt-0.5">
                            Boundary: {CREATURE_BOUNDARIES[boss.kind].summary}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            claimed ? 'text-[#7fd494]' : 'text-[#dfb35b]'
                          }`}
                        >
                          {claimed ? 'Claimed' : 'Guarded'}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Secret 6th Final Boss: The Obsidian Leviathan */}
                <div
                  data-testid="leviathan-status-card"
                  className={`mt-3 px-3.5 py-3 rounded-sm border flex items-center justify-between gap-3 ${
                    hud.leviathanDefeated
                      ? 'border-[#62f5c8]/60 bg-[#122a24]'
                      : hud.leviathanAwakened
                        ? 'border-[#e84a5f]/60 bg-[#251519]'
                        : 'border-[#5ef5c8]/25 bg-[#101c1a]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-display font-bold text-[#8ef7d8]">
                      The Obsidian Leviathan · Sunken Temple Shrine
                    </div>
                    <div className="text-[11px] text-[#bfd1c8] mt-0.5">
                      {hud.leviathanDefeated
                        ? 'Vanquished · Celestial Sovereign skin unlocked and Wild Dominion crowned.'
                        : hud.leviathanAwakened
                          ? 'AWAKENED at the ancient Jungle Temple Archway! Defeat the Primordial Broodmother.'
                          : 'Claim any 5 Biome Territories to ignite the Sanctuary beams and awaken the secret final boss.'}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 ${
                      hud.leviathanDefeated
                        ? 'text-[#62f5c8]'
                        : hud.leviathanAwakened
                          ? 'text-[#f26b5e]'
                          : 'text-[#8ba198]'
                    }`}
                  >
                    {hud.leviathanDefeated
                      ? 'Crowned'
                      : hud.leviathanAwakened
                        ? 'Awakened'
                        : `${Math.min(5, hud.claimedTerritories.length)}/5 Seals`}
                  </span>
                </div>
              </div>

              {/* Ancient Lore Monoliths Codex */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#62f5e8] mb-2.5">
                  Ancient Serpent Lore Monoliths ({hud.discoveredRelics.length}/{LORE_MONOLITHS.length})
                </h3>
                <div className="space-y-2">
                  {LORE_MONOLITHS.map((m) => {
                    const found = hud.discoveredRelics.includes(m.id);
                    return (
                      <div
                        key={m.id}
                        className={`px-3.5 py-2.5 rounded-sm border text-xs ${
                          found
                            ? 'border-[#62f5e8]/40 bg-[#112422]'
                            : 'border-[#b69a60]/20 bg-[#121f17]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#eef4e8]">
                            {m.title}{' '}
                            <span className="text-[11px] font-normal text-[#9fb2a8]">
                              · {BIOME_INFO[m.biome].name}
                            </span>
                          </span>
                          <span className={found ? 'text-[#62f5e8] font-medium' : 'text-[#898e82]'}>
                            {found ? 'Deciphered' : 'Unfound'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#bfc8be] mt-1 leading-relaxed italic">
                          {found
                            ? `"${m.inscription}"`
                            : 'Use Scent Vision [V] at night or in dense fog to follow cyan ancestral trails to this relic.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#d6ba78] mb-2.5">
                  Biomes Discovered ({hud.discoveredBiomes.length}/{ALL_BIOMES.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ALL_BIOMES.map((b) => {
                    const info = BIOME_INFO[b];
                    const found = hud.discoveredBiomes.includes(b);
                    return (
                      <div
                        key={b}
                        className="px-3.5 py-2.5 rounded-sm border border-[#b69a60]/20 bg-[#121f17] flex items-center justify-between"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#f1ebda]">{info.name}</div>
                          <div className="text-[11px] text-[#a5a998]">{info.subtitle}</div>
                        </div>
                        <span className={`text-xs font-medium ${found ? 'text-[#7fd494]' : 'text-[#787f73]'}`}>
                          {found ? 'Explored' : 'Uncharted'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#d6ba78] mb-2.5">
                  Hidden Sanctuaries ({hud.discoveredSanctuaries.length}/{SANCTUARIES.length})
                </h3>
                <div className="space-y-2">
                  {SANCTUARIES.map((s) => {
                    const found = hud.discoveredSanctuaries.includes(s.id);
                    return (
                      <div
                        key={s.id}
                        className="px-3.5 py-2 rounded-sm border border-[#b69a60]/20 bg-[#121f17] flex items-center justify-between text-xs"
                      >
                        <span className="text-[#eee8d5] font-medium">
                          {s.name} · {BIOME_INFO[s.biome].name}
                        </span>
                        <span className={found ? 'text-[#7fd494]' : 'text-[#898e82]'}>
                          {found ? 'Found' : 'Hidden'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#d6ba78] mb-2.5">
                  Optional Wilderness Challenges
                </h3>
                <div className="space-y-2">
                  {hud.challenges.map((c) => (
                    <div
                      key={c.id}
                      className="px-3.5 py-2 rounded-sm border border-[#b69a60]/20 bg-[#121f17] flex items-center justify-between text-xs"
                    >
                      <span className={c.completed ? 'text-[#8de0a0]' : 'text-[#e8e3d2]'}>
                        {c.title}
                      </span>
                      <span className="font-mono-num text-[#d6ba78]">
                        {c.current}/{c.target}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'achievements' && (
            <AchievementsView
              achievements={hud.achievements}
              bonuses={hud.achievementBonuses}
              onEquipTitle={onEquipTitle}
            />
          )}
        </div>
      </div>
    </div>
  );
};
