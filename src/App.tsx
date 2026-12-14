import { useEffect, useRef, useState } from 'react';
import { AchievementsModal } from './components/AchievementsView';
import { EvolutionModal } from './components/EvolutionModal';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { StatusModals } from './components/StatusModals';
import { TitleOverlay } from './components/TitleOverlay';
import {
  ACHIEVEMENT_DEFINITIONS,
  computeAggregateAchievementBonuses,
  createInitialAchievementProgress,
} from './game/achievements';
import { createInitialScentVisionState } from './game/adventure';
import { WildDominionEngine } from './game/engine';
import { DEFAULT_GAME_SETTINGS, createInitialEnvironmentState } from './game/environment';
import { GROWTH_STAGES, getXpForNextLevel } from './game/rules';
import type { HudState } from './game/types';

const INITIAL_ENV = createInitialEnvironmentState();

const INITIAL_HUD: HudState = {
  phase: 'title',
  health: 100,
  maxHealth: 100,
  hunger: 100,
  maxHunger: 100,
  hydration: 100,
  maxHydration: 100,
  stamina: 100,
  maxStamina: 100,
  effectiveMaxStamina: 100,
  hungerTier: 'well_fed',
  isOverfed: false,
  overfedProgress: 0,
  isExhausted: false,
  isWindedDelay: false,
  isSwimmingAgainstCurrent: false,
  staminaFatigueTier: 'fresh',
  canSprint: true,
  isSprinting: false,
  sprintToggled: false,
  canStrike: true,
  canDropAmbush: true,
  staminaBlockedFlash: false,
  xp: 0,
  xpToNext: getXpForNextLevel(1),
  level: 1,
  stage: GROWTH_STAGES[0],
  species: 'wild',
  skin: 'emerald_canopy',
  unlockedSkins: ['emerald_canopy'],
  biome: 'jungle',
  discoveredBiomes: ['jungle'],
  discoveredSanctuaries: [],
  claimedTerritories: [],
  discoveredRelics: [],
  bloodMoonActive: false,
  bloodMoonIntensity: 0,
  droughtActive: false,
  droughtIntensity: 0,
  droughtOverride: null,
  inSanctuaryShade: false,
  nearestWaterRefugeName: null,
  nearestWaterRefugeDist: 0,
  activeWorldEvent: null,
  leviathanAwakened: false,
  leviathanDefeated: false,
  survivedHighlandStorm: false,
  survivedBloodMoon: false,
  rivalSiblingActive: false,
  timeOfDay: INITIAL_ENV.worldHour / 24,
  worldHour: INITIAL_ENV.worldHour,
  dayNumber: INITIAL_ENV.dayNumber,
  dayPhase: INITIAL_ENV.dayPhase,
  dayPhaseLabel: INITIAL_ENV.dayPhaseLabel,
  season: INITIAL_ENV.season,
  seasonLabel: INITIAL_ENV.seasonLabel,
  weather: INITIAL_ENV.weather,
  weatherLabel: INITIAL_ENV.weatherLabel,
  surfaceWetness: INITIAL_ENV.surfaceWetness,
  waterLevelOffset: INITIAL_ENV.waterLevelOffset,
  settings: { ...DEFAULT_GAME_SETTINGS },
  isStealth: false,
  isConcealed: false,
  isSwimming: false,
  isConstricting: false,
  isClimbing: false,
  isRestingOnBranch: false,
  climbSurfaceLabel: null,
  climbSurfaceKind: null,
  nearbyClimbPrompt: null,
  elevationAboveGround: 0,
  safeFromPredatorLabel: null,
  nestsRaided: 0,
  dropAmbushesLanded: 0,
  scentVision: createInitialScentVisionState(),
  dropAmbushTarget: null,
  activeBoss: null,
  canEvolveNew: false,
  interactPrompt: null,
  lockedTarget: null,
  preyHunted: 0,
  predatorsDefeated: 0,
  survivalSeconds: 0,
  bestLevel: 1,
  muted: false,
  evolutionOpen: false,
  challenges: [],
  alert: null,
  runSummary: null,
  playerX: 0,
  playerZ: 6,
  playerYaw: Math.PI,
  minimapEntities: [],
  hatchProgress: 0,
  hatchCaption: null,
  snakeSize: 1.0,
  cameraZoomOut: false,
  achievements: createInitialAchievementProgress(),
  achievementBonuses: computeAggregateAchievementBonuses([]),
  equippedTitle: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WildDominionEngine | null>(null);
  const [hud, setHud] = useState<HudState>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [achievementsOpen, setAchievementsOpen] = useState(false);

  useEffect(() => {
    if (hud.phase !== 'title' && hud.phase !== 'paused') {
      setAchievementsOpen(false);
    }
  }, [hud.phase]);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const params = new URLSearchParams(window.location.search);
    const autostart = params.get('autostart') === '1';

    try {
      const engine = new WildDominionEngine(
        mount,
        {
          onHudUpdate: (nextHud) => setHud(nextHud),
        },
        autostart,
      );
      engineRef.current = engine;
    } catch (err) {
      setWebglError(err instanceof Error ? err.message : 'Unable to initialize 3D WebGL context.');
    }

    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main
      data-phase={hud.phase}
      data-player-x={hud.playerX.toFixed(2)}
      data-player-z={hud.playerZ.toFixed(2)}
      data-stamina={hud.stamina}
      data-hunger={hud.hunger}
      data-overfed={hud.isOverfed ? 'true' : 'false'}
      data-snake-size={hud.snakeSize.toFixed(1)}
      data-zoom-out={hud.cameraZoomOut ? 'true' : 'false'}
      data-fatigue-tier={hud.staminaFatigueTier}
      data-can-sprint={hud.canSprint ? 'true' : 'false'}
      data-sprint-mode={hud.settings.sprintMode}
      data-sprint-toggled={hud.sprintToggled ? 'true' : 'false'}
      data-is-sprinting={hud.isSprinting ? 'true' : 'false'}
      data-can-strike={hud.canStrike ? 'true' : 'false'}
      data-achievements-unlocked={hud.achievements.unlockedIds.length}
      data-equipped-title={hud.equippedTitle ?? ''}
      className="relative w-screen h-screen overflow-hidden bg-[#0b130f]"
    >
      {/* Dedicated isolated WebGL canvas mount so React HUD updates never tear down Three.js */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
      />

      {webglError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#0b130f]">
          <div className="max-w-md p-6 border border-[#b69a60]/40 bg-[#121e16] rounded-sm text-center">
            <h1 className="font-display text-xl font-bold text-[#f3ecd8] mb-2">
              3D Graphics Unavailable
            </h1>
            <p className="text-sm text-[#c7c4b4]">{webglError}</p>
          </div>
        </div>
      )}

      {!webglError && hud.phase === 'title' && (
        <TitleOverlay
          bestLevel={hud.bestLevel}
          equippedTitle={hud.equippedTitle}
          achievementsUnlocked={hud.achievements.unlockedIds.length}
          achievementsTotal={ACHIEVEMENT_DEFINITIONS.length}
          muted={hud.muted}
          onStart={() => engineRef.current?.startGame()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onOpenAchievements={() => setAchievementsOpen(true)}
        />
      )}

      {!webglError && hud.phase === 'hatching' && (
        <div
          data-testid="hatch-overlay"
          className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-end items-center pb-16 sm:pb-12 px-6"
        >
          {hud.hatchCaption && (
            <p className="font-display text-sm sm:text-xl font-medium tracking-wide text-[#f3ecd8] text-center hud-text-shadow">
              {hud.hatchCaption}
            </p>
          )}
          <button
            type="button"
            tabIndex={-1}
            data-testid="skip-hatch-btn"
            onClick={(e) => {
              e.currentTarget.blur();
              engineRef.current?.skipHatching();
            }}
            className="pointer-events-auto fixed bottom-4 right-4 sm:bottom-5 sm:right-5 px-3.5 py-2 sm:px-3 sm:py-1.5 rounded-sm border border-[#b69a60]/35 text-xs font-medium tracking-wider uppercase text-[#dfd8c4] hover:border-[#d6ba78]/75 hover:text-[#f5efdc] transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(11, 20, 14, 0.72)' }}
          >
            Skip<span className="hidden sm:inline"> [Space]</span>
          </button>
        </div>
      )}

      {!webglError && hud.phase === 'playing' && (
        <>
          <GameHud
            hud={hud}
            onToggleEvolution={() => engineRef.current?.toggleEvolutionMenu()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onTogglePause={() => engineRef.current?.togglePause()}
            onTriggerScentVision={() => engineRef.current?.triggerScentVision()}
            onToggleCameraZoomOut={() => engineRef.current?.toggleCameraZoomOut()}
            onAcceptClimb={() => engineRef.current?.triggerClimbAction()}
            onDeclineClimb={() => engineRef.current?.dismissClimbPrompt()}
          />
          {!hud.evolutionOpen && (
            <MobileControls
              isStealth={hud.isStealth}
              isClimbing={hud.isClimbing}
              canClimb={Boolean(hud.nearbyClimbPrompt)}
              hasInteract={Boolean(hud.interactPrompt)}
              scentActive={hud.scentVision.active}
              canSprint={hud.canSprint}
              canStrike={hud.canStrike}
              isOverfed={hud.isOverfed}
              onMove={(dx, dy) => engineRef.current?.setVirtualMove(dx, dy)}
              onStrike={() => engineRef.current?.triggerStrike()}
              onSprintChange={(active) => engineRef.current?.setVirtualSprint(active)}
              onToggleStealth={() => engineRef.current?.toggleStealth()}
              onTriggerScent={() => engineRef.current?.triggerScentVision()}
              onInteract={() => engineRef.current?.triggerInteract()}
              onClimbAction={() => engineRef.current?.triggerClimbAction()}
              onRegurgitate={() => engineRef.current?.triggerRegurgitate(false)}
            />
          )}
          {hud.evolutionOpen && (
            <EvolutionModal
              hud={hud}
              onSelectSpecies={(s) => engineRef.current?.selectSpecies(s)}
              onSelectSkin={(skin) => engineRef.current?.selectSkin(skin)}
              onEquipTitle={(titleId) => engineRef.current?.equipTitle(titleId)}
              onClose={() => engineRef.current?.closeEvolutionMenu()}
            />
          )}
        </>
      )}

      {!webglError && (hud.phase === 'paused' || hud.phase === 'gameover') && !achievementsOpen && (
        <StatusModals
          hud={hud}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={() => engineRef.current?.restartGame()}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onOpenAchievements={() => setAchievementsOpen(true)}
          onUpdateSettings={(partial) => engineRef.current?.updateSettings(partial)}
          onSelectGraphicsPreset={(preset) => engineRef.current?.setGraphicsPreset(preset)}
          onSetWorldHour={(hour) => engineRef.current?.setWorldHour(hour)}
          onSetSeasonOverride={(season) =>
            engineRef.current?.setSeasonOverride(season === 'auto' ? null : season)
          }
          onSetBloodMoonOverride={(mode) =>
            engineRef.current?.setBloodMoonOverride(
              mode === 'auto' ? null : mode === 'on',
            )
          }
          onSetDroughtOverride={(mode) =>
            engineRef.current?.setDroughtOverride(
              mode === 'auto' ? null : mode === 'on',
            )
          }
        />
      )}

      {!webglError && achievementsOpen && (hud.phase === 'title' || hud.phase === 'paused') && (
        <AchievementsModal
          achievements={hud.achievements}
          bonuses={hud.achievementBonuses}
          onEquipTitle={(titleId) => engineRef.current?.equipTitle(titleId)}
          onClose={() => setAchievementsOpen(false)}
        />
      )}
    </main>
  );
}
