import React, { useState } from 'react';
import {
  WEATHER_SPECS,
  formatWorldClock,
  type GameSettings,
  type GraphicsPresetId,
  type SeasonId,
  type WeatherId,
} from '../game/environment';
import { ALL_BIOME_IDS } from '../game/terrain';
import type { HudState } from '../game/types';

interface StatusModalsProps {
  hud: HudState;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleMute: () => void;
  onOpenAchievements: () => void;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onSelectGraphicsPreset: (preset: GraphicsPresetId) => void;
  onSetWorldHour: (hour: number) => void;
  onSetSeasonOverride: (season: SeasonId | 'auto') => void;
  onSetBloodMoonOverride: (mode: 'auto' | 'on' | 'off') => void;
  onSetDroughtOverride: (mode: 'auto' | 'on' | 'off') => void;
}

const TIME_SCALES: Array<{ label: string; value: GameSettings['timeScale'] }> = [
  { label: '1x', value: 1 },
  { label: '4x', value: 4 },
  { label: '12x', value: 12 },
  { label: '30x', value: 30 },
];

const TIME_PRESETS: Array<{ label: string; hour: number }> = [
  { label: 'Sunrise', hour: 6.0 },
  { label: 'Morning', hour: 9.0 },
  { label: 'Afternoon', hour: 13.5 },
  { label: 'Golden Hour', hour: 17.0 },
  { label: 'Sunset', hour: 18.75 },
  { label: 'Twilight', hour: 20.0 },
  { label: 'Midnight', hour: 0.25 },
];

const WEATHER_ORDER: WeatherId[] = [
  'clear',
  'partly_cloudy',
  'overcast',
  'morning_mist',
  'dense_fog',
  'light_rain',
  'heavy_rain',
  'thunderstorm',
  'windstorm',
];

const GRAPHICS_PRESETS: Array<{ id: GraphicsPresetId; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const StatusModals: React.FC<StatusModalsProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
  onToggleMute,
  onOpenAchievements,
  onUpdateSettings,
  onSelectGraphicsPreset,
  onSetWorldHour,
  onSetSeasonOverride,
  onSetBloodMoonOverride,
  onSetDroughtOverride,
}) => {
  const [tab, setTab] = useState<'pause' | 'environment' | 'settings'>('pause');
  const [seasonSelection, setSeasonSelection] = useState<SeasonId | 'auto'>('auto');
  const [bloodMoonMode, setBloodMoonMode] = useState<'auto' | 'on' | 'off'>('auto');
  const droughtMode: 'auto' | 'on' | 'off' =
    hud.droughtOverride === null ? 'auto' : hud.droughtOverride ? 'on' : 'off';

  if (hud.phase === 'paused') {
    const s = hud.settings;
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(6, 12, 8, 0.76)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Game Paused"
      >
        <div
          className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 rounded-sm border border-[#b69a60]/45 shadow-[0_20px_50px_rgba(0,0,0,0.7)]"
          style={{ backgroundColor: '#0e1912' }}
        >
          {/* Header & Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-2xl font-bold tracking-wider text-[#f4efe0] leading-tight">
                {tab === 'pause' ? 'Paused' : tab === 'environment' ? 'Environment' : 'Settings'}
              </h2>
              <p className="text-xs text-[#b5b4a4] mt-0.5">
                Day {hud.dayNumber} · <span className="font-mono-num">{formatWorldClock(hud.worldHour)}</span> · {hud.weatherLabel}
              </p>
            </div>

            <div className="flex items-center border border-[#b69a60]/30 rounded-sm overflow-hidden">
              {(['pause', 'environment', 'settings'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                    tab === t
                      ? 'bg-[#c9a350] text-[#0c140e] font-semibold'
                      : 'bg-[#122017] text-[#cfcbb8] hover:text-[#f4efe0]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* PAUSE TAB */}
          {tab === 'pause' && (
            <>
              <div className="text-xs text-[#c7b88d] mb-3">
                Level {hud.level} {hud.stage.label}
                {hud.equippedTitle ? ` · ${hud.equippedTitle}` : ''} · {hud.preyHunted} Prey Hunted · {hud.seasonLabel}
              </div>

              <div className="space-y-2.5 mb-5 text-xs text-[#d1cfc0] border-y border-[#b69a60]/20 py-4">
                <div className="flex justify-between">
                  <span className="text-[#9fa392]">Move / Steer</span>
                  <span>W A S D or Arrow Keys</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fa392]">Camera / Zoom</span>
                  <span>Drag Mouse · Scroll Wheel</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fa392]">Strike / Lock Target</span>
                  <span>Left Click (F) · Right Click (Q)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fa392]">Sprint / Stealth / Feed or Drink</span>
                  <span>
                    Shift or Space ({s.sprintMode === 'toggle' ? 'Toggle' : 'Hold'}) · Ctrl / Z · E
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fa392]">Climb / Skip / Drop-Ambush / Nests</span>
                  <span>C · X · Click or C · E</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fa392]">Scent & Heat-Vision Tracking</span>
                  <span>V</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9fa392]">Evolution, Skins & Apex Guardians</span>
                  <span>Tab</span>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onResume}
                  className="w-full py-2.5 px-4 bg-[#c9a350] hover:bg-[#dcb968] text-[#0c140e] font-display font-bold text-sm tracking-widest uppercase rounded-sm cursor-pointer"
                >
                  Resume Hunt
                </button>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    data-testid="pause-achievements-btn"
                    onClick={onOpenAchievements}
                    className="py-2 px-2 text-xs font-medium text-[#e6cf8e] border border-[#b69a60]/45 hover:border-[#e4c678] rounded-sm cursor-pointer"
                  >
                    Achievements
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="py-2 px-2 text-xs font-medium text-[#e5dec8] border border-[#b69a60]/35 hover:border-[#d6ba78] rounded-sm cursor-pointer"
                  >
                    {hud.muted ? 'Audio Off' : 'Audio On'}
                  </button>
                  <button
                    type="button"
                    onClick={onRestart}
                    className="py-2 px-2 text-xs font-medium text-[#e5dec8] border border-[#b69a60]/35 hover:border-[#d6ba78] rounded-sm cursor-pointer"
                  >
                    Restart
                  </button>
                  <button
                    type="button"
                    onClick={onReturnTitle}
                    className="py-2 px-2 text-xs font-medium text-[#e5dec8] border border-[#b69a60]/35 hover:border-[#d6ba78] rounded-sm cursor-pointer"
                  >
                    Title
                  </button>
                </div>
              </div>
            </>
          )}

          {/* ENVIRONMENT TAB */}
          {tab === 'environment' && (
            <div className="space-y-4">
              {/* Time Scale */}
              <div className="border-t border-[#b69a60]/20 pt-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#d9c48b]">
                    World Clock Speed
                  </span>
                  <span className="font-mono-num text-xs text-[#aeb5a3]">
                    {formatWorldClock(hud.worldHour)} · {hud.dayPhaseLabel}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {TIME_SCALES.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateSettings({ timeScale: opt.value })}
                      className={`py-1.5 text-xs font-mono-num font-medium rounded-sm border transition-colors cursor-pointer ${
                        s.timeScale === opt.value
                          ? 'bg-[#c9a350] text-[#0c140e] border-[#e6c46a] font-bold'
                          : 'bg-[#122017] text-[#dcd6c2] border-[#b69a60]/30 hover:border-[#d6ba78]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Jump Time of Day */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#d9c48b] mb-2">
                  Jump Time of Day
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                  {TIME_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onSetWorldHour(preset.hour)}
                      className="py-1.5 px-2 text-[11px] font-medium rounded-sm bg-[#122017] text-[#e0dac6] border border-[#b69a60]/30 hover:border-[#d6ba78] hover:bg-[#192c1f] transition-colors cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weather Control */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#d9c48b]">
                    Weather Condition
                  </span>
                  <span className="text-[11px] text-[#9fa897]">
                    Wetness {Math.round(hud.surfaceWetness * 100)}%
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ weatherLock: 'auto' })}
                    className={`py-1.5 px-2 text-[11px] font-medium rounded-sm border transition-colors cursor-pointer ${
                      s.weatherLock === 'auto'
                        ? 'bg-[#c9a350] text-[#0c140e] border-[#e6c46a] font-semibold'
                        : 'bg-[#122017] text-[#dcd6c2] border-[#b69a60]/30 hover:border-[#d6ba78]'
                    }`}
                  >
                    Auto Dynamic
                  </button>
                  {WEATHER_ORDER.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => onUpdateSettings({ weatherLock: w })}
                      className={`py-1.5 px-2 text-[11px] font-medium rounded-sm border transition-colors cursor-pointer ${
                        s.weatherLock === w
                          ? 'bg-[#c9a350] text-[#0c140e] border-[#e6c46a] font-semibold'
                          : 'bg-[#122017] text-[#dcd6c2] border-[#b69a60]/30 hover:border-[#d6ba78]'
                      }`}
                    >
                      {WEATHER_SPECS[w].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tropical Season */}
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#d9c48b] mb-2">
                  Tropical Season
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'monsoon', label: 'Monsoon' },
                      { id: 'transitional', label: 'Transitional' },
                      { id: 'dry', label: 'Dry' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSeasonSelection(opt.id);
                        onSetSeasonOverride(opt.id);
                      }}
                      className={`py-1.5 px-2 text-[11px] font-medium rounded-sm border transition-colors cursor-pointer ${
                        seasonSelection === opt.id
                          ? 'bg-[#c9a350] text-[#0c140e] border-[#e6c46a] font-semibold'
                          : 'bg-[#122017] text-[#dcd6c2] border-[#b69a60]/30 hover:border-[#d6ba78]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Crimson Eclipse (Blood Moon) Event */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#f07b6e]">
                    Crimson Eclipse · Blood Moon
                  </span>
                  <span className="text-[11px] text-[#aeb5a3]">
                    {hud.bloodMoonActive ? 'Active (+50% Predator XP)' : 'Every 3rd Night'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto (3rd Night)' },
                      { id: 'on', label: 'Summon Blood Moon' },
                      { id: 'off', label: 'Calm Moon' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`blood-moon-${opt.id}-btn`}
                      onClick={() => {
                        setBloodMoonMode(opt.id);
                        onSetBloodMoonOverride(opt.id);
                      }}
                      className={`py-1.5 px-2 text-[11px] font-medium rounded-sm border transition-colors cursor-pointer ${
                        bloodMoonMode === opt.id
                          ? opt.id === 'on'
                            ? 'bg-[#c94238] text-[#fff6f2] border-[#f27c72] font-semibold'
                            : 'bg-[#c9a350] text-[#0c140e] border-[#e6c46a] font-semibold'
                          : 'bg-[#122017] text-[#dcd6c2] border-[#b69a60]/30 hover:border-[#d6ba78]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Great Drought Event */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#f0b454]">
                    Great Drought · Water Scarcity
                  </span>
                  <span className="text-[11px] text-[#aeb5a3]">
                    {hud.droughtActive ? 'Active (Wildlife Crowding)' : 'Natural in Dry Season'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto (Dry)' },
                      { id: 'on', label: 'Trigger Drought' },
                      { id: 'off', label: 'End / Monsoon' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`drought-${opt.id}-btn`}
                      onClick={() => onSetDroughtOverride(opt.id)}
                      className={`py-1.5 px-2 text-[11px] font-medium rounded-sm border transition-colors cursor-pointer ${
                        droughtMode === opt.id
                          ? opt.id === 'on'
                            ? 'bg-[#c97a28] text-[#fff7eb] border-[#f4bc68] font-semibold'
                            : 'bg-[#c9a350] text-[#0c140e] border-[#e6c46a] font-semibold'
                          : 'bg-[#122017] text-[#dcd6c2] border-[#b69a60]/30 hover:border-[#d6ba78]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onResume}
                className="w-full py-2.5 px-4 bg-[#c9a350] hover:bg-[#dcb968] text-[#0c140e] font-display font-bold text-sm tracking-widest uppercase rounded-sm cursor-pointer"
              >
                Resume Hunt
              </button>
            </div>
          )}

          {/* SETTINGS TAB */}
          {tab === 'settings' && (
            <div className="space-y-4">
              {/* Graphics Presets */}
              <div className="border-t border-[#b69a60]/20 pt-3.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#d9c48b] mb-2">
                  Graphics Quality
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {GRAPHICS_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectGraphicsPreset(p.id)}
                      className={`py-1.5 text-xs font-medium rounded-sm border transition-colors cursor-pointer ${
                        s.graphicsPreset === p.id
                          ? 'bg-[#c9a350] text-[#0c140e] border-[#e6c46a] font-semibold'
                          : 'bg-[#122017] text-[#dcd6c2] border-[#b69a60]/30 hover:border-[#d6ba78]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ shadowsEnabled: !s.shadowsEnabled })}
                  className="flex items-center justify-between px-3 py-2 text-xs rounded-sm bg-[#122017] border border-[#b69a60]/30 hover:border-[#d6ba78] text-[#e5dec8] cursor-pointer"
                >
                  <span>Shadows</span>
                  <span className={s.shadowsEnabled ? 'text-[#87d698] font-semibold' : 'text-[#9ea392]'}>
                    {s.shadowsEnabled ? 'On' : 'Off'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ weatherEffects: !s.weatherEffects })}
                  className="flex items-center justify-between px-3 py-2 text-xs rounded-sm bg-[#122017] border border-[#b69a60]/30 hover:border-[#d6ba78] text-[#e5dec8] cursor-pointer"
                >
                  <span>Weather FX</span>
                  <span className={s.weatherEffects ? 'text-[#87d698] font-semibold' : 'text-[#9ea392]'}>
                    {s.weatherEffects ? 'On' : 'Off'}
                  </span>
                </button>
              </div>

              {/* Sprint Input Mode */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#d9c48b]">
                    Sprint Input
                  </span>
                  <span className="text-[11px] text-[#9fa897]">
                    {s.sprintMode === 'toggle'
                      ? 'Tap Shift/Space · 2-key steering'
                      : 'Hold Shift/Space while moving'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'toggle', label: 'Toggle (Recommended)' },
                      { id: 'hold', label: 'Hold to Sprint' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`sprint-mode-${opt.id}`}
                      onClick={() => onUpdateSettings({ sprintMode: opt.id })}
                      className={`py-1.5 px-2 text-xs font-medium rounded-sm border transition-colors cursor-pointer ${
                        s.sprintMode === opt.id
                          ? 'bg-[#c9a350] text-[#0c140e] border-[#e6c46a] font-semibold'
                          : 'bg-[#122017] text-[#dcd6c2] border-[#b69a60]/30 hover:border-[#d6ba78]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Audio Volume */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-[#d1cfc0]">Master Audio Volume</span>
                  <span className="font-mono-num text-[#d9c48b]">{Math.round(s.audioVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(s.audioVolume * 100)}
                  onChange={(e) => onUpdateSettings({ audioVolume: Number(e.target.value) / 100 })}
                  className="w-full accent-[#c9a350] cursor-pointer"
                />
              </div>

              {/* Camera Sensitivity */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-[#d1cfc0]">Camera Orbit Sensitivity</span>
                  <span className="font-mono-num text-[#d9c48b]">{s.cameraSensitivity.toFixed(1)}x</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={200}
                  step={10}
                  value={Math.round(s.cameraSensitivity * 100)}
                  onChange={(e) => onUpdateSettings({ cameraSensitivity: Number(e.target.value) / 100 })}
                  className="w-full accent-[#c9a350] cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={onResume}
                className="w-full py-2.5 px-4 bg-[#c9a350] hover:bg-[#dcb968] text-[#0c140e] font-display font-bold text-sm tracking-widest uppercase rounded-sm cursor-pointer"
              >
                Resume Hunt
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (hud.phase === 'gameover' && hud.runSummary) {
    const s = hud.runSummary;
    return (
      <div
        className="fixed inset-0 z-30 flex items-center justify-center p-4"
        style={{ backgroundColor: 'rgba(8, 10, 8, 0.78)' }}
        role="dialog"
        aria-modal="true"
        aria-label="Game Over"
      >
        <div
          className="w-full max-w-md p-6 rounded-sm border border-[#c9624f]/50 shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
          style={{ backgroundColor: '#121713' }}
        >
          <h2 className="font-display text-2xl font-bold tracking-wider text-[#f3e6d4] mb-1">
            Claimed by the Wild
          </h2>
          <p className="text-xs text-[#d68c7c] mb-2">{s.causeOfDeath}</p>
          {(s.equippedTitle || (s.achievementsUnlocked ?? 0) > 0) && (
            <p className="text-xs text-[#c8bf9f] mb-4 font-mono-num">
              {s.equippedTitle && (
                <span className="font-sans text-[#e6cf8e] font-semibold">
                  {s.equippedTitle}
                </span>
              )}
              {s.equippedTitle && (s.achievementsUnlocked ?? 0) > 0 ? ' · ' : ''}
              {(s.achievementsUnlocked ?? 0) > 0
                ? `${s.achievementsUnlocked} Milestones Unlocked`
                : ''}
            </p>
          )}
          {!s.equippedTitle && !(s.achievementsUnlocked ?? 0) && <div className="mb-3" />}

          <div className="grid grid-cols-3 gap-3 mb-6 border-y border-[#b69a60]/20 py-4">
            <div>
              <div className="text-[11px] text-[#9ea392]">Level</div>
              <div className="font-mono-num text-xl font-bold text-[#f4efe0]">{s.level}</div>
              <div className="text-[10px] text-[#c7b585] truncate">{s.stageLabel}</div>
            </div>
            <div>
              <div className="text-[11px] text-[#9ea392]">Prey Hunted</div>
              <div className="font-mono-num text-xl font-bold text-[#f4efe0]">{s.preyHunted}</div>
              <div className="text-[10px] text-[#a8ad9d]">
                {s.biomesDiscovered}/{ALL_BIOME_IDS.length} Biomes · {s.territoriesClaimed}/{ALL_BIOME_IDS.length} Claimed
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#9ea392]">Survived</div>
              <div className="font-mono-num text-xl font-bold text-[#f4efe0]">
                {formatDuration(s.survivalSeconds)}
              </div>
              <div className="text-[10px] text-[#d6ba78]">Best Lvl {s.bestLevel}</div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 px-4 bg-[#c9a350] hover:bg-[#dcb968] text-[#0c140e] font-display font-bold text-sm tracking-widest uppercase rounded-sm cursor-pointer"
            >
              Try Again
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2 px-4 text-xs font-medium text-[#d8d3c0] border border-[#b69a60]/30 hover:border-[#d6ba78] rounded-sm cursor-pointer"
            >
              Return to Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
