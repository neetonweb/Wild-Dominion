import React, { useState } from 'react';
import {
  ACHIEVEMENT_DEFINITIONS,
  formatActiveBonusSummary,
  getAchievementProgressSnapshot,
  getEquippedTitleLabel,
  type AchievementCategory,
  type AchievementId,
  type AchievementProgressState,
  type AggregateAchievementBonuses,
} from '../game/achievements';

interface AchievementsViewProps {
  achievements: AchievementProgressState;
  bonuses: AggregateAchievementBonuses;
  onEquipTitle: (titleId: AchievementId | null) => void;
}

const CATEGORY_TABS: Array<{ id: 'all' | AchievementCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'hunting', label: 'Hunting' },
  { id: 'exploration', label: 'Exploration' },
  { id: 'survival', label: 'Survival' },
  { id: 'dominion', label: 'Dominion' },
];

const CATEGORY_LABELS: Record<AchievementCategory, string> = {
  hunting: 'Hunting',
  exploration: 'Exploration',
  survival: 'Survival',
  dominion: 'Dominion',
};

export const AchievementsView: React.FC<AchievementsViewProps> = ({
  achievements,
  bonuses,
  onEquipTitle,
}) => {
  const [filter, setFilter] = useState<'all' | AchievementCategory>('all');
  const snapshot = getAchievementProgressSnapshot(achievements);
  const filtered =
    filter === 'all' ? snapshot : snapshot.filter((item) => item.definition.category === filter);
  const equippedTitle = getEquippedTitleLabel(
    achievements.equippedTitleId,
    achievements.unlockedIds,
  );
  const bonusSummary = formatActiveBonusSummary(bonuses);

  return (
    <div data-testid="achievements-view" className="space-y-5">
      {/* Active Serpent Title & Cumulative Passive Bonus Ledger */}
      <div className="pb-4 border-b border-[#b69a60]/20 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium text-[#a9ae9a]">
              Equipped Serpent Title ·{' '}
              <span className="font-mono-num text-[#d8bc79]">
                {achievements.unlockedIds.length}/{ACHIEVEMENT_DEFINITIONS.length} Milestones Unlocked
              </span>
            </div>
            <div
              data-testid="codex-equipped-title"
              className="font-display text-lg font-bold tracking-wide text-[#f5e7be] mt-0.5"
            >
              {equippedTitle ?? 'No Title Equipped'}
            </div>
          </div>
          {equippedTitle && (
            <button
              type="button"
              data-testid="clear-title-btn"
              onClick={() => onEquipTitle(null)}
              className="px-3 py-1.5 text-xs font-medium text-[#d5cfbc] border border-[#b69a60]/30 hover:border-[#d6ba78] rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Clear Title
            </button>
          )}
        </div>

        <div data-testid="active-bonuses-summary" className="text-xs leading-relaxed">
          <span className="text-[#9ea796] font-medium">Active Passive Bonuses: </span>
          {bonusSummary.length > 0 ? (
            <span className="text-[#8be0a2] font-mono-num">
              {bonusSummary.join(' · ')}
            </span>
          ) : (
            <span className="text-[#8e9588]">
              Complete wildlife milestones below to unlock permanent stat bonuses and equippable titles.
            </span>
          )}
        </div>
      </div>

      {/* Category Filter Segmented Control */}
      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORY_TABS.map((cat) => (
          <button
            key={cat.id}
            type="button"
            data-testid={`achievement-filter-${cat.id}`}
            onClick={() => setFilter(cat.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              filter === cat.id
                ? 'bg-[#c9a350] text-[#0c140e] font-semibold'
                : 'bg-[#121f17] text-[#c7c4b4] hover:text-white border border-[#b69a60]/20'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Wildlife Milestones Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {filtered.map((item) => {
          const def = item.definition;
          const isEquipped = achievements.equippedTitleId === def.id && item.unlocked;
          return (
            <div
              key={def.id}
              data-testid={`achievement-card-${def.id}`}
              data-unlocked={item.unlocked ? 'true' : 'false'}
              className={`p-4 rounded-sm border flex flex-col justify-between gap-3 transition-colors ${
                item.unlocked
                  ? 'border-[#7fd494]/45 bg-[#14251b]'
                  : 'border-[#b69a60]/20 bg-[#111d16]'
              }`}
            >
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <h3 className="font-display text-sm font-bold text-[#f3ecd8] leading-snug">
                    {def.name}
                  </h3>
                  <span
                    className={`font-mono-num text-xs shrink-0 ${
                      item.unlocked ? 'text-[#7fd494] font-semibold' : 'text-[#c9b37c]'
                    }`}
                  >
                    {Math.min(item.current, item.target)}/{item.target}
                  </span>
                </div>

                <div className="text-[11px] text-[#95a08e] mb-1.5">
                  {CATEGORY_LABELS[def.category]} · {item.unlocked ? 'Unlocked' : 'In Progress'}
                </div>

                <p className="text-xs text-[#c9c6b7] leading-relaxed mb-2.5">
                  {def.description}
                </p>

                {/* Milestone Progress Bar */}
                <div className="w-full h-1.5 bg-[#1b2920] rounded-[2px] overflow-hidden mb-2.5">
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${Math.round(item.ratio * 100)}%`,
                      backgroundColor: item.unlocked ? '#6bc984' : '#c9a350',
                    }}
                  />
                </div>

                {/* Unboxed Reward Metadata */}
                <div className="text-[11px] leading-snug text-[#d9c284]">
                  Title: <span className="font-semibold text-[#f4e5bc]">{def.titleReward}</span>
                  {' · '}
                  <span className={item.unlocked ? 'text-[#8ce0a2]' : 'text-[#b7bcab]'}>
                    {def.bonusLabel}
                  </span>
                </div>
              </div>

              {item.unlocked ? (
                <button
                  type="button"
                  data-testid={`equip-title-${def.id}`}
                  disabled={isEquipped}
                  onClick={() => onEquipTitle(def.id)}
                  className={`w-full py-2 px-3 text-xs font-semibold rounded-sm transition-colors whitespace-nowrap ${
                    isEquipped
                      ? 'bg-[#264231] text-[#9fe0ae] cursor-default'
                      : 'bg-[#c9a350] hover:bg-[#dcb968] text-[#0c140e] cursor-pointer'
                  }`}
                >
                  {isEquipped ? 'Title Equipped' : `Equip "${def.titleReward}"`}
                </button>
              ) : (
                <div className="text-[11px] text-[#7f887b] pt-1 border-t border-[#b69a60]/10">
                  Complete milestone to unlock title & passive bonus
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface AchievementsModalProps extends AchievementsViewProps {
  onClose: () => void;
}

export const AchievementsModal: React.FC<AchievementsModalProps> = ({
  achievements,
  bonuses,
  onEquipTitle,
  onClose,
}) => {
  return (
    <div
      data-testid="achievements-modal"
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(6, 12, 8, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Wildlife Achievements and Titles"
    >
      <div
        className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-sm border border-[#b69a60]/45 shadow-[0_20px_50px_rgba(0,0,0,0.72)]"
        style={{ backgroundColor: '#0e1912' }}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#b69a60]/25">
          <div>
            <h2 className="font-display text-xl font-bold tracking-wider text-[#f3ecd8]">
              Wildlife Achievements & Titles
            </h2>
            <p className="text-xs text-[#b7b6a4] mt-0.5">
              Permanent passive bonuses stack across all unlocked milestones
            </p>
          </div>
          <button
            type="button"
            data-testid="close-achievements-btn"
            onClick={onClose}
            aria-label="Close Achievements"
            className="px-3 py-1.5 text-xs font-medium text-[#e5dec8] border border-[#b69a60]/35 hover:border-[#d6ba78] rounded-sm cursor-pointer whitespace-nowrap"
          >
            Close
          </button>
        </div>

        <div className="p-6 overflow-y-auto wild-scroll">
          <AchievementsView
            achievements={achievements}
            bonuses={bonuses}
            onEquipTitle={onEquipTitle}
          />
        </div>
      </div>
    </div>
  );
};
