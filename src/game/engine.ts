import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  computeAggregateAchievementBonuses,
  createInitialAchievementProgress,
  evaluateAchievements,
  getEquippedTitleLabel,
  parseAchievementProgress,
  type AchievementId,
  type AchievementProgressState,
  type AchievementStats,
  type AggregateAchievementBonuses,
} from './achievements';
import {
  BIOME_BOSS_BY_BIOME,
  BIOME_BOSS_DEFINITIONS,
  SCENT_VISION_CONFIG,
  activateScentVision,
  createInitialScentVisionState,
  evaluateCanopyDropAmbush,
  samplePounceArc,
  stepScentVision,
  type DropAmbushEvaluation,
  type ScentVisionState,
} from './adventure';
import { WildAudioEngine } from './audio';
import {
  applyClimbingSpineFromTrail,
  beginClimbFromContact,
  detectClimbableSurface,
  recordSpineTrailSample,
  stepClimbingMotion,
  type ActiveClimbState,
  type ClimbPathSample,
  type ClimbableSurface,
  type SurfaceContact,
} from './climbing';
import {
  CREATURE_BOUNDARIES,
  enforceCreatureMovementBoundaries,
  evaluateCreatureAttackReachability,
} from './creatureBoundaries';
import {
  DROUGHT_WATER_REFUGES,
  computeDroughtHydrationMultiplier,
  getNearestWaterRefuge,
  isNearSanctuaryShade,
  selectDroughtCullIds,
  shouldCrowdWaterRefuge,
} from './drought';
import {
  applySprintTogglePress,
  computePlayerMovementAxes,
  createInitialSprintToggleState,
  resolveMovementAction,
  stepSprintToggleState,
  type SprintToggleState,
} from './input';
import {
  MOBILE_CAMERA_CONFIG,
  computeCameraViewProfile,
  computePinchZoomDistance,
} from './mobileInput';
import {
  computeRunScore,
  createYouTubePlayablesBridge,
  mergePlayablesSave,
  type YouTubePlayablesBridge,
} from './ytPlayables';
import {
  CREATURE_SPECS,
  PREDATION_SCALING_CONFIG,
  SKIN_PATTERNS,
  SPECIES_SPECS,
  SURVIVAL_CONFIG,
  advanceSpineSegments,
  applyEmergencyRegurgitate,
  applyXpGain,
  buildLevelCompletionAlert,
  canSnakeEatCreature,
  computeActionEnergyCost,
  computeEffectiveStats,
  computeFeedingHunger,
  computeHungerStaminaModifiers,
  computeNormalizedSnakeSize,
  computeStaminaFatigueModifiers,
  evaluatePredatorThreat,
  getGrowthStageForLevel,
  getXpForNextLevel,
  isSwimmingAgainstRiverCurrent,
  shouldAutoRegurgitateOnHit,
  stepVitals,
  updateSprintLock,
  type HungerTierId,
  type PredatorThreatEvaluation,
  type StaminaFatigueModifiers,
} from './rules';
import {
  LEVIATHAN_SPAWN,
  LORE_MONOLITHS,
  computeAscendedBossStats,
  computeClutchSiblingHatchStates,
  createInitialWorldEventState,
  evaluateMythicEvolutionUnlock,
  shouldAwakenLeviathan,
  stepWorldEventTimer,
  type SiblingEggState,
  type WorldEventState,
} from './storyEvents';
import {
  BIOME_INFO,
  PLAYABLE_RADIUS,
  SANCTUARIES,
  WATER_LEVEL,
  getBiomeAt,
  getRiverCenterX,
  getSurfaceHeightAt,
  groundHeightAt,
  isPointInWater,
} from './terrain';
import {
  DEFAULT_GAME_SETTINGS,
  SEASON_SPECS,
  WEATHER_SPECS,
  applyGraphicsPreset,
  createInitialEnvironmentState,
  stepEnvironment,
  type EnvironmentState,
  type GameSettings,
  type GraphicsPresetId,
  type SeasonId,
} from './environment';
import { AtmosphereSystem } from './three/atmosphere';
import { EggHatchNest } from './three/eggHatchModel';
import { ParticleSystem } from './three/particlePool';
import { ScentTrailSystem, type ScentTone } from './three/scentSystem';
import { createSnakeRig, type SnakeRig } from './three/snakeModel';
import { createCreatureVisual, type CreatureVisual } from './three/wildlifeModels';
import { buildWildWorld, type BuiltWorld } from './three/worldBuilder';
import type {
  BiomeId,
  BossHudState,
  ChallengeStatus,
  CreatureKind,
  DropAmbushHud,
  GamePhase,
  HudState,
  LockedTargetHud,
  MinimapEntity,
  RunSummary,
  SkinPatternId,
  SpeciesId,
  SpinePoint,
  WorldAlert,
} from './types';

interface WildlifeActor {
  id: number;
  kind: CreatureKind;
  visual: CreatureVisual;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  homeX: number;
  homeZ: number;
  state: 'wander' | 'flee' | 'windup' | 'attack' | 'recover' | 'downed' | 'consumed';
  stateTimer: number;
  animPhase: number;
  hitFlash: number;
  hopHeight: number;
  orbitAngle: number;
  targetX: number;
  targetZ: number;
  downedTimer: number;
  enragedTriggered: boolean;
  roarCooldown: number;
  scentDropTimer: number;
  ascendedTier: number;
  damageMult: number;
  speedMult: number;
  provokedTimer: number;
  droughtSuppressed?: boolean;
}

interface ActivePounceState {
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetId: number;
  elapsed: number;
  duration: number;
  multiplier: number;
  impactApplied: boolean;
}

const STORAGE_BEST_LEVEL = 'serpent_wild_best_level_v1';
const STORAGE_SKINS = 'serpent_wild_skins_v1';
const STORAGE_SETTINGS = 'serpent_wild_settings_v1';
const STORAGE_ZOOM_OUT = 'serpent_wild_zoom_out_v1';
const STORAGE_ACHIEVEMENTS = 'serpent_wild_achievements_v1';

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _skySunrise = new THREE.Color(0xdc9b78);
const _skyDay = new THREE.Color(0x8ec2b7);
const _skyGolden = new THREE.Color(0xdba063);
const _skyTwilight = new THREE.Color(0x3a4361);
const _skyNight = new THREE.Color(0x101c26);
const _skyRain = new THREE.Color(0x4a5f63);
const _skyMist = new THREE.Color(0xaec4bc);
const _skyFlash = new THREE.Color(0xddeeff);
const _sunDay = new THREE.Color(0xfff1d6);
const _sunDusk = new THREE.Color(0xff964c);
const _sunNight = new THREE.Color(0x7c9ec9);
const _skyBlood = new THREE.Color(0x3a1018);
const _sunBlood = new THREE.Color(0xd9483b);
const _hemiSkyDay = new THREE.Color(0xbbe0ef);
const _hemiSkyNight = new THREE.Color(0x324869);
const _hemiSkyBlood = new THREE.Color(0x6e242c);
const _skyDrought = new THREE.Color(0xd6b47a);
const _sunDrought = new THREE.Color(0xffca7a);
const _hemiSkyDrought = new THREE.Color(0xe6c896);
const _tmpCol = new THREE.Color();

export interface EngineCallbacks {
  onHudUpdate: (hud: HudState) => void;
}

export class WildDominionEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly world: BuiltWorld;
  private readonly eggNest: EggHatchNest;
  private readonly snakeRig: SnakeRig;
  private readonly particles: ParticleSystem;
  private readonly scentTrails: ScentTrailSystem;
  private readonly atmosphere: AtmosphereSystem;
  private readonly audio = new WildAudioEngine();

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;

  private readonly actors: WildlifeActor[] = [];
  private nextActorId = 1;
  private frameId = 0;
  private destroyed = false;
  private lastTimeMs = 0;

  // Game State Machine
  private phase: GamePhase = 'title';
  private evolutionOpen = false;
  private runSummary: RunSummary | null = null;
  private alertSeq = 1;
  private activeAlert: WorldAlert | null = null;
  private alertTimer = 0;
  private alertQueue: Array<{ alert: WorldAlert; durationSec: number }> = [];

  // Egg Hatching Opening Sequence State
  private readonly eggNestX = 0;
  private readonly eggNestZ = 6;
  private hatchElapsed = 0;
  private readonly hatchDuration = 3.6;
  private hatchCrackStage = 0;
  private hatchCaption: string | null = null;
  private tooLargeAlertCooldown = 0;

  // Player Survival & Growth State
  private level = 1;
  private xp = 0;
  private xpToNext = getXpForNextLevel(1);
  private health = 100;
  private maxHealth = 100;
  private hunger = 100;
  private readonly maxHunger = 100;
  private hydration = 100;
  private readonly maxHydration = 100;
  private stamina = 100;
  private readonly maxStamina = 100;
  private exhaustedTimer = 0;
  private recoveryDelayTimer = 0;
  private sprintLocked = false;
  private sprintToggle: SprintToggleState = createInitialSprintToggleState();
  private isActivelySprinting = false;
  private lastForwardTapMs = 0;
  private staminaBlockedFlashTimer = 0;
  private isSwimmingAgainstCurrent = false;
  private digestionXpBuffer = 0;
  private lastSprintTapMs = 0;
  private overfedAlertCooldown = 0;
  private activeStrikeDamageMult = 1.0;
  private activeStrikeLungeMult = 1.0;
  private activeStrikeRecoveryMult = 1.0;
  private starvationWarned = false;
  private species: SpeciesId = 'wild';
  private skin: SkinPatternId = 'emerald_canopy';
  private unlockedSkins: Set<SkinPatternId> = new Set(['emerald_canopy']);
  private discoveredBiomes: Set<BiomeId> = new Set(['jungle']);
  private discoveredSanctuaries: Set<string> = new Set();
  private currentBiome: BiomeId = 'jungle';
  private preyHunted = 0;
  private predatorsDefeated = 0;
  private survivalSeconds = 0;
  private bestLevel = 1;

  // Player Physics & Kinematics
  private playerX = 0;
  private playerY = 0.5;
  private playerZ = 6;
  private playerYaw = Math.PI; // Facing -Z straight down the open temple vista!
  private currentSpeed = 0;
  private distanceTraveled = 0;
  private segments: SpinePoint[] = [];
  private isStealth = false;
  private isConcealed = false;
  private isSwimming = false;
  private wasSwimming = false;
  private swimWetness = 0;
  private swimRippleTimer = 0;
  private isConstricting = false;
  private constrictTimer = 0;
  private playerHitFlash = 0;
  private tongueTimer = 1.6;
  private tongueOut = 0;

  // Advanced 3D Climbing, Canopy Drop-Ambush, Scent Vision & Biome Dominion
  private readonly climbSurfaceMap = new Map<string, ClimbableSurface>();
  private climbState: ActiveClimbState | null = null;
  private detectedClimbContact: SurfaceContact | null = null;
  private dismissedClimbSurfaceId: string | null = null;
  private climbDismountCooldown = 0;
  private approachLiftAlpha = 0;
  private spineTrail: ClimbPathSample[] = [];
  private nestsRaided = 0;
  private scentVision: ScentVisionState = createInitialScentVisionState();
  private scentBeaconTimer = 0;
  private pounceState: ActivePounceState | null = null;
  private currentDropAmbush: DropAmbushEvaluation | null = null;
  private dropAmbushesLanded = 0;
  private claimedTerritories: Set<BiomeId> = new Set();

  // Story, Mystery & Endgame State (Relics, Blood Moon, Ascended Bosses, Leviathan, Clutch Rival, World Events)
  private discoveredRelics: Set<string> = new Set();
  private bossDefeatCounts: Partial<Record<BiomeId, number>> = {};
  private leviathanAwakened = false;
  private leviathanDefeated = false;
  private survivedHighlandStorm = false;
  private survivedBloodMoon = false;
  private bloodMoonExposureSec = 0;
  private rivalSiblingSpawned = false;
  private lastLeftSiblingEgg: SiblingEggState = 'intact';
  private lastRightSiblingEgg: SiblingEggState = 'intact';
  private worldEvent: WorldEventState = createInitialWorldEventState();
  private lastBloodMoonActive = false;
  private lastDroughtActive = false;
  private turfWarTimer = 0;

  // Combat & Game Feel
  private strikeState: 'idle' | 'windup' | 'active' | 'recover' = 'idle';
  private strikeTimer = 0;
  private strikeBufferTimer = 0;
  private strikeHitApplied = false;
  private hitstopTimer = 0;
  private cameraTrauma = 0;
  private evolutionCineTimer = 0;
  private defeatBeatTimer = 0;
  private pendingDeathCause = '';
  private lockedActorId: number | null = null;

  // Camera State
  private camOrbitYaw = 0;
  private camOrbitPitch = 0.34;
  private camDistance = 5.8;
  private currentCamDistance = 5.8;
  private cameraZoomOut = false;
  private camPos = new THREE.Vector3(0, 5.5, 16);
  private camTarget = new THREE.Vector3(0, 1.2, 2);
  private isDraggingCamera = false;
  private cameraPointerId: number | null = null;
  private cameraDragDistance = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly canvasTouchPointers = new Map<number, { x: number; y: number }>();
  private lastPinchSpanPx: number | null = null;
  private titleTourAngle = 0;

  // Stage 1 Dynamic Environment Simulation & Settings
  private env: EnvironmentState = createInitialEnvironmentState();
  private settings: GameSettings = { ...DEFAULT_GAME_SETTINGS };
  private seasonOverride: SeasonId | null = null;
  private envElapsed = 0;
  private lastAnnouncedWeather = this.env.weather;
  private lastAnnouncedSeason = this.env.season;

  // Input State (separated held vs edge-triggered)
  private readonly keysHeld = new Set<string>();
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualSprint = false;
  private hudSyncAccumulator = 0;

  private readonly playables: YouTubePlayablesBridge = createYouTubePlayablesBridge();
  private unsubscribePlayables: (() => void) | null = null;
  private pausedByHost = false;
  private achievementProgress: AchievementProgressState = createInitialAchievementProgress();
  private achievementBonuses: AggregateAchievementBonuses = computeAggregateAchievementBonuses([]);

  private readonly resizeObserver: ResizeObserver;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, autostart: boolean) {
    this.container = container;
    this.callbacks = callbacks;

    // Load persisted best level & unlocked rare skins from localStorage
    try {
      const savedBest = Number(localStorage.getItem(STORAGE_BEST_LEVEL) || '1');
      if (Number.isFinite(savedBest) && savedBest > 1) this.bestLevel = savedBest;
      const savedSkins = JSON.parse(localStorage.getItem(STORAGE_SKINS) || '[]');
      if (Array.isArray(savedSkins)) {
        for (const s of savedSkins) {
          if (s in SKIN_PATTERNS) this.unlockedSkins.add(s as SkinPatternId);
        }
      }
      const savedSettings = JSON.parse(localStorage.getItem(STORAGE_SETTINGS) || 'null');
      if (savedSettings && typeof savedSettings === 'object') {
        this.settings = { ...DEFAULT_GAME_SETTINGS, ...savedSettings };
      }
      const savedZoom = localStorage.getItem(STORAGE_ZOOM_OUT);
      if (savedZoom === '1') {
        this.cameraZoomOut = true;
      }
      const savedAchievements = localStorage.getItem(STORAGE_ACHIEVEMENTS);
      if (savedAchievements) {
        this.achievementProgress = parseAchievementProgress(savedAchievements);
      }
      if (this.bestLevel > this.achievementProgress.stats.bestLevel) {
        this.achievementProgress.stats.bestLevel = this.bestLevel;
        this.achievementProgress = evaluateAchievements(this.achievementProgress).next;
      }
      this.achievementBonuses = computeAggregateAchievementBonuses(
        this.achievementProgress.unlockedIds,
      );
    } catch {
      // Ignore storage errors
    }
    this.audio.setVolume(this.settings.audioVolume);

    // Sync initial host audio state & subscribe to YouTube Playables lifecycle hooks
    if (!this.playables.isHostAudioEnabled()) {
      this.audio.setMuted(true);
    }
    this.unsubscribePlayables = this.playables.subscribeLifecycle({
      onAudioEnabledChange: (enabled) => {
        this.audio.setMuted(!enabled);
        this.emitHud(true);
      },
      onPause: () => {
        this.keysHeld.clear();
        this.virtualMoveX = 0;
        this.virtualMoveY = 0;
        this.virtualSprint = false;
        this.audio.setPaused(true);
        if (this.phase === 'playing') {
          this.pausedByHost = true;
          this.evolutionOpen = false;
          this.setPhase('paused');
        }
      },
      onResume: () => {
        this.lastTimeMs = performance.now();
        if (this.pausedByHost && this.phase === 'paused') {
          this.pausedByHost = false;
          this.setPhase('playing');
        } else if (this.phase !== 'paused' && this.phase !== 'gameover') {
          this.audio.setPaused(false);
        }
      },
    });

    // Software WebGL probe (renderer string only, never userAgent)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param) || '');
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'game-canvas');
    container.appendChild(this.renderer.domElement);

    // Scene, Environment IBL, and Atmospheric Horizon Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x98c2b3);
    this.scene.fog = new THREE.FogExp2(0x98c2b3, 0.0085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.15, 260);

    // Warm Sunlight + Cool Sky/Ground Hemisphere + Subtle Rim Light
    this.hemiLight = new THREE.HemisphereLight(0xbbe0ef, 0x3b4d2c, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d2, 2.05);
    this.sunLight.position.set(32, 48, 22);
    this.sunLight.castShadow = !this.isSoftwareGl;
    if (!this.isSoftwareGl) {
      this.sunLight.shadow.mapSize.set(1024, 1024);
      const d = 46;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 140;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.025;
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88c4cc, 0.45);
    this.rimLight.position.set(-28, 18, -32);
    this.scene.add(this.rimLight);

    // Build World, Player Snake Rig, and Pooled Particles
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.world = buildWildWorld(maxAniso, this.isSoftwareGl);
    for (const surf of this.world.climbables) {
      this.climbSurfaceMap.set(surf.id, surf);
    }
    this.scene.add(this.world.group);

    this.eggNest = new EggHatchNest(this.isSoftwareGl);
    this.eggNest.group.position.set(
      this.eggNestX,
      groundHeightAt(this.eggNestX, this.eggNestZ),
      this.eggNestZ,
    );
    this.scene.add(this.eggNest.group);

    this.snakeRig = createSnakeRig(this.species, this.skin, maxAniso, this.isSoftwareGl);
    this.scene.add(this.snakeRig.root);

    this.particles = new ParticleSystem();
    this.scene.add(this.particles.group);

    this.scentTrails = new ScentTrailSystem();
    this.scene.add(this.scentTrails.group);

    this.atmosphere = new AtmosphereSystem();
    this.scene.add(this.atmosphere.group);

    // Apply initial graphics settings (shadows, draw distance)
    this.applySettingsToRenderer();

    // Initialize player & living wildlife population
    this.resetWorldState();

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.bindInputListeners();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Initial phase
    if (autostart) {
      this.startGame(false);
      const qs = new URLSearchParams(window.location.search);
      const qLevel = qs.get('level');
      if (qLevel !== null) {
        const parsedLvl = Math.max(1, Math.min(40, Math.floor(Number(qLevel))));
        if (Number.isFinite(parsedLvl) && parsedLvl > 1) {
          this.level = parsedLvl;
          this.xp = 0;
          this.xpToNext = getXpForNextLevel(this.level);
          const qSpecies = qs.get('species') as SpeciesId | null;
          if (qSpecies && SPECIES_SPECS[qSpecies]) {
            this.species = qSpecies;
          }
          const st = this.getEffectiveStats();
          this.maxHealth = st.maxHealth;
          this.health = st.maxHealth;
          this.snakeRig.applyAppearance(
            this.species,
            this.skin,
            this.renderer.capabilities.getMaxAnisotropy(),
          );
          this.resizeSpineTo(st.segmentCount, st.segmentSpacing);
        }
      }
      const qHunger = qs.get('hunger');
      if (qHunger !== null) {
        const parsed = Number(qHunger);
        if (Number.isFinite(parsed)) {
          const maxCap = this.maxHunger * SURVIVAL_CONFIG.hunger.overfedMaxRatio;
          this.hunger = Math.max(0, Math.min(maxCap, parsed));
          const mods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
          this.stamina = Math.min(this.stamina, mods.effectiveMaxStamina);
        }
      }
      const qStamina = qs.get('stamina');
      if (qStamina !== null) {
        const parsed = Number(qStamina);
        if (Number.isFinite(parsed)) {
          const mods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
          this.stamina = Math.max(0, Math.min(mods.effectiveMaxStamina, parsed));
          if (this.stamina <= 8) {
            this.exhaustedTimer = 3.5;
          }
          this.sprintLocked = updateSprintLock(false, this.stamina, this.exhaustedTimer > 0);
        }
      }
      if (qs.get('lockPredator') === '1') {
        const predKind = (qs.get('predatorKind') as CreatureKind | null) ?? 'rival_snake';
        const px = this.playerX + Math.sin(this.playerYaw) * 9.5;
        const pz = this.playerZ + Math.cos(this.playerYaw) * 9.5;
        const spawned = this.spawnCreatureAt(
          CREATURE_SPECS[predKind] ? predKind : 'rival_snake',
          px,
          pz,
        );
        this.lockedActorId = spawned.id;
      }
      const qSeedPrey = qs.get('seedPrey');
      if (qSeedPrey !== null) {
        const parsedPrey = Number(qSeedPrey);
        if (Number.isFinite(parsedPrey) && parsedPrey > 0) {
          this.preyHunted += Math.floor(parsedPrey);
          this.recordAchievementUpdate((s) => {
            s.preyHunted += Math.floor(parsedPrey);
          });
        }
      }
    } else {
      this.setPhase('title');
      this.updateTitleTour(0.016);
    }

    const initStats = this.getEffectiveStats();
    this.maxHealth = initStats.maxHealth;
    this.health = Math.min(this.maxHealth, Math.max(this.health, this.maxHealth));

    this.emitHud(true);
    this.renderer.render(this.scene, this.camera);
    this.playables.signalFirstFrameReady();
    this.playables.signalGameReady();
    void this.hydrateFromPlayablesCloud();
    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private persistAchievementsLocal(): void {
    try {
      localStorage.setItem(STORAGE_ACHIEVEMENTS, JSON.stringify(this.achievementProgress));
    } catch {
      // Ignore storage errors
    }
  }

  private recordAchievementUpdate(mutator: (stats: AchievementStats) => void): void {
    const prevMaxHealthBonus = this.achievementBonuses.maxHealthFlat;
    const nextStats: AchievementStats = {
      ...this.achievementProgress.stats,
      discoveredBiomes: [...this.achievementProgress.stats.discoveredBiomes],
      discoveredSanctuaries: [...this.achievementProgress.stats.discoveredSanctuaries],
      discoveredRelics: [...this.achievementProgress.stats.discoveredRelics],
      claimedTerritories: [...this.achievementProgress.stats.claimedTerritories],
    };
    mutator(nextStats);
    const evalRes = evaluateAchievements({
      ...this.achievementProgress,
      stats: nextStats,
    });
    this.achievementProgress = evalRes.next;
    this.achievementBonuses = computeAggregateAchievementBonuses(
      this.achievementProgress.unlockedIds,
    );

    const hpBonusDelta = this.achievementBonuses.maxHealthFlat - prevMaxHealthBonus;
    if (hpBonusDelta > 0) {
      this.maxHealth = this.getEffectiveStats().maxHealth;
      this.health = Math.min(this.maxHealth, this.health + hpBonusDelta);
    }

    this.persistAchievementsLocal();
    this.persistPlayablesCloud();

    for (const def of evalRes.newlyUnlocked) {
      if (this.phase === 'playing') {
        this.audio.playDiscovery();
        this.particles.emitBurst(
          this.playerX,
          this.playerY + 0.9,
          this.playerZ,
          0xe8c468,
          20,
          4.8,
          0.95,
          3.4,
        );
        const titleLine = `Milestone Unlocked: ${def.name}`;
        const subLine = `Title "${def.titleReward}" · ${def.bonusLabel}`;
        if (this.activeAlert) {
          this.queueAlert(titleLine, subLine, 'evolution', 5.4);
        } else {
          this.pushAlert(titleLine, subLine, 'evolution', 5.4);
        }
      }
    }
    this.emitHud(true);
  }

  public equipTitle(titleId: AchievementId | null): void {
    if (titleId !== null && !this.achievementProgress.unlockedIds.includes(titleId)) {
      return;
    }
    this.achievementProgress = {
      ...this.achievementProgress,
      equippedTitleId: titleId,
    };
    this.persistAchievementsLocal();
    this.persistPlayablesCloud();
    this.emitHud(true);
  }

  private persistPlayablesCloud(): void {
    void this.playables.saveCloudSave({
      v: 1,
      bestLevel: this.bestLevel,
      unlockedSkins: Array.from(this.unlockedSkins),
      cameraZoomOut: this.cameraZoomOut,
      settings: this.settings,
      achievements: this.achievementProgress,
    });
  }

  private async hydrateFromPlayablesCloud(): Promise<void> {
    const cloud = await this.playables.loadCloudSave();
    if (!cloud || this.destroyed) return;
    const merged = mergePlayablesSave(
      {
        v: 1,
        bestLevel: this.bestLevel,
        unlockedSkins: Array.from(this.unlockedSkins),
        cameraZoomOut: this.cameraZoomOut,
        settings: this.settings,
        achievements: this.achievementProgress,
      },
      cloud,
    );
    this.bestLevel = merged.bestLevel;
    for (const skin of merged.unlockedSkins) {
      this.unlockedSkins.add(skin);
    }
    this.cameraZoomOut = merged.cameraZoomOut;
    if (merged.achievements) {
      this.achievementProgress = merged.achievements;
      this.achievementBonuses = computeAggregateAchievementBonuses(
        this.achievementProgress.unlockedIds,
      );
      this.maxHealth = this.getEffectiveStats().maxHealth;
    }
    if (merged.settings) {
      this.settings = { ...DEFAULT_GAME_SETTINGS, ...this.settings, ...merged.settings };
      this.applySettingsToRenderer();
      this.audio.setVolume(this.settings.audioVolume);
    }
    try {
      localStorage.setItem(STORAGE_BEST_LEVEL, String(this.bestLevel));
      localStorage.setItem(STORAGE_SKINS, JSON.stringify(Array.from(this.unlockedSkins)));
      localStorage.setItem(STORAGE_ACHIEVEMENTS, JSON.stringify(this.achievementProgress));
      localStorage.setItem(STORAGE_ZOOM_OUT, this.cameraZoomOut ? '1' : '0');
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }
    this.emitHud(true);
  }

  private setPhase(next: GamePhase): void {
    this.phase = next;
    document.body.dataset.state = next;
    this.audio.setPaused(next === 'paused' || next === 'gameover');
    if (next !== 'playing') {
      this.keysHeld.clear();
      this.sprintToggle = createInitialSprintToggleState();
      this.isActivelySprinting = false;
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      this.virtualSprint = false;
      this.isDraggingCamera = false;
      this.cameraPointerId = null;
      this.cameraDragDistance = 0;
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    }
    this.emitHud(true);
  }

  private getXpFraction(): number {
    return Math.min(0.999, this.xp / Math.max(1, this.xpToNext));
  }

  private getEffectiveStats() {
    const base = computeEffectiveStats(
      this.level,
      this.species,
      this.getXpFraction(),
      Array.from(this.claimedTerritories),
    );
    const b = this.achievementBonuses;
    const speedMult = 1 + b.moveSpeedPct;
    return {
      ...base,
      maxHealth: base.maxHealth + b.maxHealthFlat,
      strikeDamage: Math.round(base.strikeDamage * (1 + b.strikeDamagePct)),
      baseSpeed: base.baseSpeed * speedMult,
      sprintSpeed: base.sprintSpeed * speedMult,
      stealthSpeed: base.stealthSpeed * speedMult,
      swimSpeed: base.swimSpeed * speedMult,
      staminaRegen: base.staminaRegen * (1 + b.staminaRegenPct),
      stealthDetectionMult: base.stealthDetectionMult / (1 + b.stealthBonusPct),
    };
  }

  private getNormalizedSnakeSize(): number {
    return computeNormalizedSnakeSize(this.level, this.species, this.getXpFraction());
  }

  private applyPredatorHit(
    actor: WildlifeActor,
    spec: (typeof CREATURE_SPECS)[CreatureKind],
    threat: PredatorThreatEvaluation,
    attackNoun: 'ambush' | 'strike',
  ): void {
    const hitDamage = threat.canExecuteTakedown ? threat.takedownDamage : threat.scaledDamage;
    if (hitDamage <= 0) {
      // Outclassed small predator's strike harmlessly glances off massive scales
      this.particles.emitBurst(this.playerX, this.playerY + 0.35, this.playerZ, 0xc9d49c, 6, 2.4, 0.4, 4.5);
      if (this.overfedAlertCooldown <= 0) {
        this.overfedAlertCooldown = 4.5;
        this.pushAlert(
          'Scales Deflected Strike',
          `${spec.name} is too small to pierce your scales`,
          'hunt',
          2.6,
        );
      }
      return;
    }

    if (threat.canExecuteTakedown) {
      // Heavy predation takedown / grapple impact when predator vastly outweighs the snake
      const awayX = this.playerX - actor.x;
      const awayZ = this.playerZ - actor.z;
      const awayDist = Math.hypot(awayX, awayZ) || 1;
      const shove = spec.isBoss ? 2.1 : 1.5;
      this.playerX += (awayX / awayDist) * shove;
      this.playerZ += (awayZ / awayDist) * shove;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.32);
      this.damagePlayer(hitDamage, `${spec.name} takedown`);
    } else {
      this.damagePlayer(hitDamage, `${spec.name} ${attackNoun}`);
    }
  }

  public startGame(fromUserGesture = true): void {
    if (fromUserGesture) {
      this.audio.unlock();
    }
    if (this.phase === 'gameover' || this.hatchElapsed >= this.hatchDuration) {
      this.resetWorldState();
    }
    this.evolutionOpen = false;
    this.runSummary = null;
    this.keysHeld.clear();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    // Begin the cinematic egg-cracking & hatchling emergence opening
    this.hatchElapsed = 0;
    this.hatchCrackStage = 0;
    this.hatchCaption = 'A serpent egg stirs in the moss...';
    this.eggNest.setProgress(0, 0);
    this.lastLeftSiblingEgg = 'intact';
    this.lastRightSiblingEgg = 'intact';
    this.eggNest.setSiblingStates('intact', 'intact', 0);
    this.snakeRig.root.visible = false;
    this.camOrbitYaw = 0;
    this.camOrbitPitch = 0.34;
    this.camDistance = 5.8;
    const nestY = groundHeightAt(this.eggNestX, this.eggNestZ);
    this.camPos.set(this.eggNestX + 1.05, nestY + 0.92, this.eggNestZ + 2.55);
    this.camTarget.set(this.eggNestX, nestY + 0.44, this.eggNestZ);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
    this.setPhase('hatching');
  }

  public skipHatching(): void {
    if (this.phase !== 'hatching') return;
    this.finishHatchingSequence();
  }

  private finishHatchingSequence(): void {
    this.hatchElapsed = this.hatchDuration;
    this.hatchCaption = null;
    this.eggNest.setProgress(1, 0);
    this.snakeRig.root.visible = true;

    // Position the tiny newborn hatchling cleanly outside its cracked eggshell facing the clearing
    this.playerX = this.eggNestX;
    this.playerZ = this.eggNestZ - 2.35;
    this.playerY = getSurfaceHeightAt(this.playerX, this.playerZ);
    this.playerYaw = Math.PI;
    this.currentSpeed = 0;
    this.positionHatchlingOutOfEgg(1.0);

    const stats = this.getEffectiveStats();
    const desiredDist = this.camDistance + stats.bodyRadius * 4.5;
    const horizDist = Math.cos(this.camOrbitPitch) * desiredDist;
    const vertDist = Math.sin(this.camOrbitPitch) * desiredDist + 1.1;
    this.camPos.set(
      this.playerX - Math.sin(this.playerYaw) * horizDist,
      this.playerY + vertDist,
      this.playerZ - Math.cos(this.playerYaw) * horizDist,
    );
    this.camTarget.set(
      this.playerX + Math.sin(this.playerYaw) * 2.4,
      this.playerY + 0.95 + stats.bodyRadius * 0.6,
      this.playerZ + Math.cos(this.playerYaw) * 2.4,
    );
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.setPhase('playing');
    this.syncClutchSiblingEggs(this.envElapsed);
    this.pushAlert(
      'Newborn Hatchling',
      'Hunt tiny beetles & crickets to grow — creatures bigger than you cannot be eaten',
      'discovery',
    );
  }

  private syncClutchSiblingEggs(timeSec: number): void {
    const states = computeClutchSiblingHatchStates({
      phase: this.phase,
      level: this.level,
      rivalSiblingSpawned: this.rivalSiblingSpawned,
      survivalSeconds: this.survivalSeconds,
    });
    const nestY = groundHeightAt(this.eggNestX, this.eggNestZ);
    const nearNest = Math.hypot(this.playerX - this.eggNestX, this.playerZ - this.eggNestZ) < 28;

    if (states.leftSibling === 'hatched' && this.lastLeftSiblingEgg !== 'hatched' && nearNest) {
      this.particles.emitBurst(this.eggNestX - 0.5, nestY + 0.34, this.eggNestZ + 0.22, 0xede2c7, 6, 1.8, 0.22, 7.5);
      this.audio.playEggCrack(true);
    }
    if (states.rightSibling === 'hatched' && this.lastRightSiblingEgg !== 'hatched' && nearNest) {
      this.particles.emitBurst(this.eggNestX + 0.52, nestY + 0.32, this.eggNestZ + 0.16, 0xede2c7, 6, 1.8, 0.22, 7.5);
      this.audio.playEggCrack(true);
    }

    this.lastLeftSiblingEgg = states.leftSibling;
    this.lastRightSiblingEgg = states.rightSibling;
    this.eggNest.setSiblingStates(states.leftSibling, states.rightSibling, timeSec);
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetWorldState();
    this.startGame();
  }

  public togglePause(): void {
    this.pausedByHost = false;
    if (this.phase === 'playing') {
      this.evolutionOpen = false;
      this.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.setPhase('playing');
    }
  }

  public returnToTitle(): void {
    this.evolutionOpen = false;
    this.resetWorldState();
    this.setPhase('title');
  }

  public toggleEvolutionMenu(): void {
    if (this.phase !== 'playing') return;
    this.evolutionOpen = !this.evolutionOpen;
    if (this.evolutionOpen) {
      this.keysHeld.clear();
    }
    this.emitHud(true);
  }

  public closeEvolutionMenu(): void {
    if (!this.evolutionOpen) return;
    this.evolutionOpen = false;
    this.emitHud(true);
  }

  public selectSpecies(nextSpecies: SpeciesId): void {
    const spec = SPECIES_SPECS[nextSpecies];
    if (this.level < spec.unlockLevel) return;
    if (nextSpecies === 'titanoboa' || nextSpecies === 'storm_viper') {
      const mythic = evaluateMythicEvolutionUnlock(nextSpecies, {
        level: this.level,
        claimedTerritories: Array.from(this.claimedTerritories),
        survivedHighlandStorm: this.survivedHighlandStorm,
        survivedBloodMoon: this.survivedBloodMoon,
        leviathanDefeated: this.leviathanDefeated,
      });
      if (!mythic.unlocked) return;
    }
    if (this.species === nextSpecies) return;
    this.species = nextSpecies;
    const stats = this.getEffectiveStats();
    const ratio = this.health / Math.max(1, this.maxHealth);
    this.maxHealth = stats.maxHealth;
    this.health = Math.min(this.maxHealth, Math.max(this.health, Math.round(this.maxHealth * ratio) + 18));
    this.snakeRig.applyAppearance(this.species, this.skin, this.renderer.capabilities.getMaxAnisotropy());
    this.resizeSpineTo(stats.segmentCount, stats.segmentSpacing);
    this.evolutionCineTimer = 2.0;
    this.evolutionOpen = false;
    this.audio.playEvolution();
    this.particles.emitBurst(this.playerX, this.playerY + 0.8, this.playerZ, 0xe8c468, 26, 5.8, 1.1, 3.2);
    this.pushAlert(`Evolved: ${spec.name}`, spec.accentTrait, 'evolution');
    this.emitHud(true);
  }

  public selectSkin(nextSkin: SkinPatternId): void {
    if (!this.unlockedSkins.has(nextSkin)) return;
    this.skin = nextSkin;
    this.snakeRig.applyAppearance(this.species, this.skin, this.renderer.capabilities.getMaxAnisotropy());
    this.particles.emitBurst(this.playerX, this.playerY + 0.6, this.playerZ, 0x89d9a4, 14, 4.0, 0.9, 4.5);
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud(true);
  }

  public toggleCameraZoomOut(): void {
    this.cameraZoomOut = !this.cameraZoomOut;
    try {
      localStorage.setItem(STORAGE_ZOOM_OUT, this.cameraZoomOut ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    this.persistPlayablesCloud();
    this.emitHud(true);
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    const weatherChanged =
      partial.weatherLock !== undefined && partial.weatherLock !== this.settings.weatherLock;
    if (partial.sprintMode !== undefined && partial.sprintMode !== this.settings.sprintMode) {
      this.sprintToggle = createInitialSprintToggleState();
      this.isActivelySprinting = false;
    }
    this.settings = { ...this.settings, ...partial };
    this.applySettingsToRenderer();
    this.audio.setVolume(this.settings.audioVolume);
    if (weatherChanged) {
      this.activeAlert = null;
      this.alertTimer = 0;
      stepEnvironment(this.env, 0.016, 0.25, this.settings.weatherLock, this.seasonOverride);
      // Immediately converge ~80% toward manually chosen weather so rain, fog, wind & wetness respond cleanly on click
      const targetSpec = WEATHER_SPECS[this.env.weather];
      this.env.rainIntensity = targetSpec.rainIntensity;
      this.env.windStrength = targetSpec.windStrength;
      this.env.cloudCover = targetSpec.cloudCover;
      this.env.fogDensity = targetSpec.fogDensity;
      this.env.surfaceWetness =
        targetSpec.rainIntensity > 0.1
          ? Math.max(this.env.surfaceWetness, Math.min(0.92, 0.35 + targetSpec.rainIntensity * 0.6))
          : targetSpec.rainIntensity === 0 && this.env.weather === 'clear'
            ? 0.05
            : this.env.surfaceWetness;
      this.lastAnnouncedWeather = this.env.weather;
      this.syncAtmosphereVisuals(0.016);
      this.particles.update(
        0.016,
        this.playerX,
        this.playerY,
        this.playerZ,
        this.env.rainIntensity,
        this.env.windStrength,
        this.settings.weatherEffects,
        this.getCurrentWaterLevel(),
      );
      if (this.phase === 'paused') {
        this.renderer.render(this.scene, this.camera);
      }
    }
    try {
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }
    this.persistPlayablesCloud();
    this.emitHud(true);
  }

  public setGraphicsPreset(preset: GraphicsPresetId): void {
    this.settings = applyGraphicsPreset(this.settings, preset);
    this.applySettingsToRenderer();
    try {
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }
    this.persistPlayablesCloud();
    this.emitHud(true);
  }

  public setWorldHour(hour: number): void {
    this.env.worldHour = ((hour % 24) + 24) % 24;
    stepEnvironment(this.env, 0.016, 0.25, this.settings.weatherLock, this.seasonOverride);
    this.syncAtmosphereVisuals(0.016);
    if (this.phase === 'paused') {
      this.renderer.render(this.scene, this.camera);
    }
    this.emitHud(true);
  }

  public setSeasonOverride(season: SeasonId | null): void {
    this.seasonOverride = season;
    if (season) {
      this.env.season = season;
      this.env.seasonLabel = SEASON_SPECS[season].label;
      this.lastAnnouncedSeason = season;
    }
    stepEnvironment(this.env, 0.016, 0.25, this.settings.weatherLock, this.seasonOverride);
    this.syncAtmosphereVisuals(0.016);
    if (this.phase === 'paused') {
      this.renderer.render(this.scene, this.camera);
    }
    this.emitHud(true);
  }

  public setBloodMoonOverride(override: boolean | null): void {
    this.env.bloodMoonOverride = override;
    if (override === true) {
      // Shift cleanly to twilight/night when summoning Blood Moon so the crimson eclipse shines immediately
      if (this.env.worldHour > 6 && this.env.worldHour < 19.2) {
        this.env.worldHour = 21.6;
      }
      this.env.bloodMoonActive = true;
      this.env.bloodMoonIntensity = 1.0;
    } else if (override === false) {
      this.env.bloodMoonActive = false;
      this.env.bloodMoonIntensity = 0;
    }
    stepEnvironment(this.env, 0.016, 0.25, this.settings.weatherLock, this.seasonOverride, Math.random, this.level);
    this.syncAtmosphereVisuals(0.016);
    if (this.phase === 'paused') {
      this.renderer.render(this.scene, this.camera);
    }
    this.emitHud(true);
  }

  public setDroughtOverride(override: boolean | null): void {
    this.env.droughtOverride = override;
    if (override === true) {
      this.env.droughtActive = true;
      this.env.droughtIntensity = Math.max(this.env.droughtIntensity, 0.88);
      this.env.waterLevelOffset = Math.min(this.env.waterLevelOffset, -0.52);
      this.env.surfaceWetness = 0;
      if (this.settings.weatherLock === 'auto') {
        this.env.weather = 'clear';
        this.env.weatherLabel = WEATHER_SPECS.clear.label;
        this.env.rainIntensity = 0;
      }
      this.handleDroughtTransition();
    } else if (override === false) {
      this.env.droughtActive = false;
      this.handleDroughtTransition();
    }
    stepEnvironment(this.env, 0.016, 0.25, this.settings.weatherLock, this.seasonOverride, Math.random, this.level);
    if (override === null) {
      this.handleDroughtTransition();
    }
    this.syncAtmosphereVisuals(0.016);
    if (this.phase === 'paused') {
      this.renderer.render(this.scene, this.camera);
    }
    this.emitHud(true);
  }

  private handleDroughtTransition(): void {
    if (this.env.droughtActive && !this.lastDroughtActive) {
      this.lastDroughtActive = true;
      const activeActors = this.actors.filter((a) => !a.droughtSuppressed && a.state !== 'consumed');
      const culledIds = selectDroughtCullIds(activeActors);

      for (const a of this.actors) {
        if (culledIds.has(a.id)) {
          a.droughtSuppressed = true;
          a.state = 'consumed';
          a.visual.group.visible = false;
          continue;
        }
        // Gently gather far-off surviving wildlife toward the edges of the 6 deep water refuges
        // (only out of immediate camera view so there is never visible pop-in)
        if (!a.droughtSuppressed && a.state === 'wander' && shouldCrowdWaterRefuge(a.kind)) {
          const distToPlayer = Math.hypot(a.x - this.playerX, a.z - this.playerZ);
          if (distToPlayer > 52) {
            const { refuge, distance } = getNearestWaterRefuge(a.x, a.z);
            if (distance > refuge.radius + 14) {
              const spec = CREATURE_SPECS[a.kind];
              const ang = Math.random() * Math.PI * 2;
              const ringR = spec.aquatic
                ? Math.random() * 4.5
                : spec.isPredator
                  ? refuge.radius + 3 + Math.random() * 7
                  : refuge.radius * 0.72 + Math.random() * 6;
              const tx = refuge.x + Math.cos(ang) * ringR;
              const tz = refuge.z + Math.sin(ang) * ringR;
              if (Math.hypot(tx - this.playerX, tz - this.playerZ) > 38) {
                a.x = tx;
                a.z = tz;
                a.y = spec.aquatic
                  ? this.getCurrentWaterLevel() - 0.22
                  : this.getDynamicSurfaceY(tx, tz);
                a.visual.group.position.set(a.x, a.y, a.z);
              }
            }
          }
        }
      }

      if (this.phase === 'playing' || this.phase === 'paused') {
        this.pushAlert(
          'THE GREAT DROUGHT',
          'Waters recede & wildlife crowd the 6 deep refuges · Shelter in Sanctuaries for shade',
          'danger',
          7.4,
        );
      }
    } else if (!this.env.droughtActive && this.lastDroughtActive) {
      this.lastDroughtActive = false;
      if (this.phase === 'playing') {
        this.recordAchievementUpdate((s) => {
          s.droughtsSurvived += 1;
        });
      }

      // Monsoon Break: trigger restorative storm rain and rebound suppressed wildlife herds
      if (this.settings.weatherLock === 'auto') {
        this.env.weather = 'thunderstorm';
        this.env.weatherLabel = WEATHER_SPECS.thunderstorm.label;
        this.env.nextWeatherTimer = 55;
        this.env.lightningFlash = 0.85;
        this.env.thunderPendingDelay = 0.42;
        this.lastAnnouncedWeather = 'thunderstorm';
      }

      for (const a of this.actors) {
        if (a.droughtSuppressed) {
          a.droughtSuppressed = false;
          this.respawnActor(a);
        }
      }

      if (this.phase === 'playing' || this.phase === 'paused') {
        this.pushAlert(
          'MONSOON BREAK!',
          'Storm rains end the Great Drought · Rivers rise & wildlife herds return',
          'discovery',
          7.2,
        );
      }
    }
  }

  private applySettingsToRenderer(): void {
    const allowShadows = !this.isSoftwareGl && this.settings.shadowsEnabled;
    this.renderer.shadowMap.enabled = allowShadows;
    this.sunLight.castShadow = allowShadows;
    this.camera.far = Math.max(180, Math.min(380, this.settings.drawDistance));
    this.camera.updateProjectionMatrix();
  }

  private getCurrentWaterLevel(): number {
    return WATER_LEVEL + this.env.waterLevelOffset;
  }

  private isWaterAt(x: number, z: number): boolean {
    return groundHeightAt(x, z) < this.getCurrentWaterLevel() - 0.05;
  }

  private getDynamicSurfaceY(x: number, z: number): number {
    return Math.max(groundHeightAt(x, z), this.getCurrentWaterLevel());
  }

  // Mobile virtual input API
  public setVirtualMove(dx: number, dy: number): void {
    this.virtualMoveX = THREE.MathUtils.clamp(dx, -1, 1);
    this.virtualMoveY = THREE.MathUtils.clamp(dy, -1, 1);
  }

  public setVirtualSprint(active: boolean): void {
    const justPressed = active && !this.virtualSprint;
    this.virtualSprint = active;
    if (justPressed && this.phase === 'playing' && !this.evolutionOpen) {
      // Double-tap Dash/Sprint while Overfed triggers Emergency Regurgitate escape!
      const now = performance.now();
      if (
        this.hunger > this.maxHunger &&
        now - this.lastSprintTapMs <= SURVIVAL_CONFIG.overfed.doubleTapSprintWindowMs
      ) {
        this.lastSprintTapMs = 0;
        this.triggerRegurgitate(false);
        return;
      }
      this.lastSprintTapMs = now;
      if (!this.getStaminaFatigue().canSprint) {
        this.triggerStaminaBlockedFeedback();
      }
    }
  }

  public toggleStealth(): void {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    this.isStealth = !this.isStealth;
    this.emitHud(true);
  }

  public triggerScentVision(): void {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    this.audio.unlock();
    const stats = this.getEffectiveStats();
    const res = activateScentVision(this.scentVision, stats.perks.scentDurationMult);
    this.scentVision = res.state;
    if (res.activated) {
      this.tongueOut = 1;
      this.audio.playScentPulse();
      // Immediately seed glowing scent wisps on nearby wildlife, nests, and shrines so the pulse feels instant!
      this.seedImmediateScentPulse();
    }
    this.emitHud(true);
  }

  private seedImmediateScentPulse(): void {
    const r = SCENT_VISION_CONFIG.revealRadius;
    for (const a of this.actors) {
      if (a.state === 'consumed') continue;
      if (Math.hypot(a.x - this.playerX, a.z - this.playerZ) > r) continue;
      const spec = CREATURE_SPECS[a.kind];
      const tone = this.getActorScentTone(a);
      const dropSize = spec.isBoss ? 1.4 : spec.isPredator ? 1.05 : spec.bodySize < 0.4 ? 0.56 : 0.82;
      this.scentTrails.recordDrop(a.x, a.y + 0.12, a.z, tone, 7.5, dropSize);
    }
    for (const s of SANCTUARIES) {
      if (this.discoveredSanctuaries.has(s.id)) continue;
      const sy = groundHeightAt(s.x, s.z);
      this.scentTrails.recordDrop(s.x, sy + 0.6, s.z, 'sanctuary', 8.5, 1.55);
    }
    for (const nest of this.world.nests) {
      if (nest.raided) continue;
      if (Math.hypot(nest.x - this.playerX, nest.z - this.playerZ) < r) {
        this.scentTrails.recordDrop(nest.x, nest.y + 0.2, nest.z, 'nest', 7.5, 1.15);
      }
    }
  }

  private getActorScentTone(actor: WildlifeActor): ScentTone {
    const spec = CREATURE_SPECS[actor.kind];
    if (spec.isBoss) return 'boss';
    if (spec.isPredator) return 'predator';
    const check = canSnakeEatCreature(this.level, this.species, actor.kind, this.getXpFraction());
    return check.canEat ? 'prey' : 'large_prey';
  }

  public triggerStrike(): void {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    this.audio.unlock();
    if (this.pounceState) return;
    const fatigue = this.getStaminaFatigue();
    // Perched above a valid target? Launch a devastating ballistic Canopy Drop-Ambush (requires stamina)!
    if (this.climbState) {
      const ambush = this.evaluateDropAmbushNow();
      if (ambush) {
        if (!fatigue.canDropAmbush) {
          this.triggerStaminaBlockedFeedback();
          return;
        }
        this.launchCanopyDropAmbush(ambush);
        return;
      }
    }
    if (!fatigue.canStrike) {
      this.triggerStaminaBlockedFeedback();
      return;
    }
    this.strikeBufferTimer = 0.24;
  }

  public triggerTargetLock(): void {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    this.cycleTargetLock();
  }

  public triggerInteract(): void {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    this.audio.unlock();
    this.performInteract();
  }

  /** Emergency Regurgitate ([R], double-tap Sprint, mobile Purge, or heavy predator hit): clears Overfed instantly. */
  public triggerRegurgitate(auto = false): boolean {
    if (this.phase !== 'playing' || this.evolutionOpen) return false;
    const res = applyEmergencyRegurgitate(this.hunger, this.maxHunger);
    if (!res.regurgitated) return false;

    this.hunger = res.hunger;
    this.digestionXpBuffer = 0;
    const mods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
    this.stamina = Math.min(this.stamina, mods.effectiveMaxStamina);
    this.audio.playSplash();
    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);
    this.particles.emitBurst(
      this.playerX + fwdX * 0.7,
      this.playerY + 0.25,
      this.playerZ + fwdZ * 0.7,
      0xc7b870,
      14,
      3.8,
      0.7,
      7.5,
    );
    this.pushAlert(
      auto ? 'Panic Regurgitation' : 'Meal Regurgitated',
      `Full agility restored · Hunger dropped to ${Math.round(this.hunger)}%`,
      'danger',
      3.2,
    );
    this.emitHud(true);
    return true;
  }

  private evaluateDropAmbushNow(): DropAmbushEvaluation | null {
    if (!this.climbState) return null;
    const elev = Math.max(0, this.playerY - groundHeightAt(this.playerX, this.playerZ));
    const candidates = this.actors
      .filter((a) => a.state !== 'downed' && a.state !== 'consumed')
      .map((a) => {
        const spec = CREATURE_SPECS[a.kind];
        return {
          id: a.id,
          name: spec.name,
          x: a.x,
          y: a.y,
          z: a.z,
          isBoss: Boolean(spec.isBoss),
          aerial: spec.aerial,
        };
      });
    return evaluateCanopyDropAmbush({
      isClimbing: true,
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      elevationAboveGround: elev,
      species: this.species,
      claimedTerritories: Array.from(this.claimedTerritories),
      candidates,
    });
  }

  private launchCanopyDropAmbush(ambush: DropAmbushEvaluation): void {
    if (!this.climbState || this.pounceState) return;
    if (!this.getStaminaFatigue().canDropAmbush) {
      this.triggerStaminaBlockedFeedback();
      return;
    }
    this.playerYaw = Math.atan2(ambush.x - this.playerX, ambush.z - this.playerZ);
    const startX = this.playerX;
    const startY = this.playerY;
    const startZ = this.playerZ;
    this.climbState = null;
    this.currentDropAmbush = null;
    this.climbDismountCooldown = 0.65;
    this.dismissedClimbSurfaceId = null;
    this.isSwimming = false;
    const ambushCost = computeActionEnergyCost('drop_ambush', this.hunger, this.maxHunger, this.maxStamina);
    this.stamina = Math.max(0, this.stamina - ambushCost.staminaCost);
    this.hunger = Math.max(0, this.hunger - ambushCost.hungerCost);
    if (this.stamina <= SURVIVAL_CONFIG.stamina.exhaustionTriggerThreshold) {
      this.exhaustedTimer = Math.max(this.exhaustedTimer, SURVIVAL_CONFIG.stamina.exhaustedWindowSec);
    }
    if (this.stamina <= SURVIVAL_CONFIG.stamina.zeroStaminaDelayThreshold) {
      this.recoveryDelayTimer = Math.max(
        this.recoveryDelayTimer,
        SURVIVAL_CONFIG.stamina.zeroStaminaRecoveryDelaySec,
      );
    }
    this.sprintLocked = updateSprintLock(
      this.sprintLocked,
      this.stamina,
      this.exhaustedTimer > 0 || this.recoveryDelayTimer > 0,
    );

    this.pounceState = {
      startX,
      startY,
      startZ,
      targetX: ambush.x,
      targetY: ambush.y,
      targetZ: ambush.z,
      targetId: ambush.targetId,
      elapsed: 0,
      duration: 0.34,
      multiplier: ambush.multiplier,
      impactApplied: false,
    };

    this.audio.playDropAmbush();
    this.particles.emitBurst(startX, startY, startZ, 0x9ec47c, 10, 3.6, 0.55, 6.0);
    this.emitHud(true);
  }

  /** Explicit user-initiated Climb action (C key, HUD Climb button, or mobile Climb/Drop). */
  public triggerClimbAction(): void {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    this.audio.unlock();
    if (this.pounceState) return;
    if (!this.climbState) {
      if (this.detectedClimbContact) {
        this.dismissedClimbSurfaceId = null;
        this.enterClimb(this.detectedClimbContact);
      }
      return;
    }

    // 1. If an unraided bird nest is right beside the snake, raid it!
    for (const nest of this.world.nests) {
      if (nest.raided) continue;
      if (Math.hypot(nest.x - this.playerX, nest.y - this.playerY, nest.z - this.playerZ) < 3.4) {
        this.raidNest(nest);
        return;
      }
    }

    // 2. If valid Canopy Drop-Ambush prey/boss is below, launch a ballistic aerial pounce strike!
    const ambush = this.evaluateDropAmbushNow();
    if (ambush) {
      this.launchCanopyDropAmbush(ambush);
      return;
    }

    // 3. Try grabbing onto an adjacent branch / beam / ledge ahead!
    const stats = this.getEffectiveStats();
    const bodyOffset = stats.bodyRadius * 0.78;
    const alt = detectClimbableSurface(
      this.world.climbables,
      { x: this.playerX, y: this.playerY, z: this.playerZ },
      this.playerYaw,
      bodyOffset,
      2.6,
      this.climbState.surfaceId,
    );
    if (alt) {
      this.enterClimb(alt);
      return;
    }

    // 4. Otherwise safely release grip and descend smoothly to ground
    this.exitClimb(false);
  }

  /** Explicit user choice to decline climbing the currently detected surface until leaving and returning. */
  public dismissClimbPrompt(): void {
    if (this.phase !== 'playing' || this.climbState || !this.detectedClimbContact) return;
    this.dismissedClimbSurfaceId = this.detectedClimbContact.surface.id;
    this.emitHud(true);
  }

  private enterClimb(contact: SurfaceContact): void {
    this.climbState = beginClimbFromContact(contact, this.playerYaw);
    this.detectedClimbContact = null;
    this.dismissedClimbSurfaceId = null;
    this.isSwimming = false;
    this.wasSwimming = false;
    this.playerX = contact.pos.x;
    this.playerY = contact.pos.y;
    this.playerZ = contact.pos.z;
    this.playerYaw = Math.atan2(this.climbState.tangent.x, this.climbState.tangent.z);
    recordSpineTrailSample(
      this.spineTrail,
      this.climbState.pos,
      this.climbState.normal,
      this.climbState.tangent,
      0.04,
      46,
    );
    this.particles.emitBurst(contact.pos.x, contact.pos.y, contact.pos.z, 0x7c6848, 6, 2.2, 0.45, 5.0);
    this.emitHud(true);
  }

  private exitClimb(ambushDrop: boolean): void {
    if (!this.climbState) return;
    const n = this.climbState.normal;
    // Step slightly outward from trunk/wall so obstacle collision won't immediately jam
    this.playerX += n.x * 0.48;
    this.playerZ += n.z * 0.48;
    const gnd = this.getDynamicSurfaceY(this.playerX, this.playerZ);
    this.playerY = gnd;
    if (ambushDrop) {
      this.currentSpeed = this.getEffectiveStats().sprintSpeed * 1.15;
    } else {
      this.currentSpeed = 1.6;
    }
    this.climbState = null;
    this.climbDismountCooldown = 0.48;
    this.dismissedClimbSurfaceId = null;
    recordSpineTrailSample(
      this.spineTrail,
      { x: this.playerX, y: this.playerY, z: this.playerZ },
      { x: 0, y: 1, z: 0 },
      { x: Math.sin(this.playerYaw), y: 0, z: Math.cos(this.playerYaw) },
      0.04,
      46,
    );
    this.emitHud(true);
  }

  private resetWorldState(): void {
    this.level = 1;
    this.xp = 0;
    this.xpToNext = getXpForNextLevel(1);
    this.species = 'wild';
    this.maxHealth = computeEffectiveStats(1, 'wild').maxHealth;
    this.health = this.maxHealth;
    this.hunger = 100;
    this.hydration = 100;
    this.stamina = 100;
    this.exhaustedTimer = 0;
    this.recoveryDelayTimer = 0;
    this.sprintLocked = false;
    this.sprintToggle = createInitialSprintToggleState();
    this.isActivelySprinting = false;
    this.lastForwardTapMs = 0;
    this.staminaBlockedFlashTimer = 0;
    this.isSwimmingAgainstCurrent = false;
    this.digestionXpBuffer = 0;
    this.lastSprintTapMs = 0;
    this.overfedAlertCooldown = 0;
    this.activeStrikeDamageMult = 1.0;
    this.activeStrikeLungeMult = 1.0;
    this.activeStrikeRecoveryMult = 1.0;
    this.starvationWarned = false;
    this.currentBiome = 'jungle';
    this.discoveredBiomes = new Set(['jungle']);
    this.discoveredSanctuaries = new Set();
    this.preyHunted = 0;
    this.predatorsDefeated = 0;
    this.nestsRaided = 0;
    this.dropAmbushesLanded = 0;
    this.claimedTerritories = new Set();
    this.discoveredRelics = new Set();
    this.bossDefeatCounts = {};
    this.leviathanAwakened = false;
    this.leviathanDefeated = false;
    this.survivedHighlandStorm = false;
    this.survivedBloodMoon = false;
    this.bloodMoonExposureSec = 0;
    this.rivalSiblingSpawned = false;
    this.lastLeftSiblingEgg = 'intact';
    this.lastRightSiblingEgg = 'intact';
    this.worldEvent = createInitialWorldEventState();
    this.lastBloodMoonActive = false;
    this.lastDroughtActive = false;
    this.turfWarTimer = 0;
    this.scentVision = createInitialScentVisionState();
    this.scentBeaconTimer = 0;
    this.scentTrails.clear();
    this.pounceState = null;
    this.currentDropAmbush = null;
    this.survivalSeconds = 0;
    this.isStealth = false;
    this.isConcealed = false;
    this.isSwimming = false;
    this.wasSwimming = false;
    this.swimWetness = 0;
    this.swimRippleTimer = 0;
    this.isConstricting = false;
    this.constrictTimer = 0;
    this.climbState = null;
    this.detectedClimbContact = null;
    this.dismissedClimbSurfaceId = null;
    this.climbDismountCooldown = 0;
    this.approachLiftAlpha = 0;
    this.strikeState = 'idle';
    this.strikeTimer = 0;
    this.strikeBufferTimer = 0;
    this.hitstopTimer = 0;
    this.cameraTrauma = 0;
    this.evolutionCineTimer = 0;
    this.defeatBeatTimer = 0;
    this.pendingDeathCause = '';
    this.lockedActorId = null;
    this.activeAlert = null;
    this.alertTimer = 0;
    this.alertQueue = [];
    this.runSummary = null;
    this.env = createInitialEnvironmentState();
    this.lastAnnouncedWeather = this.env.weather;
    this.lastAnnouncedSeason = this.env.season;
    this.syncAtmosphereVisuals(0.016);

    // Reset all sanctuary sky-beams and ancient monolith runes
    for (const node of this.world.sanctuaryNodes) {
      node.beamMesh.visible = false;
    }
    for (const mono of this.world.monolithNodes) {
      mono.runeMat.color.setHex(0x7df7e8);
      mono.runeMat.emissive.setHex(0x26bfa8);
      mono.runeMat.emissiveIntensity = 0.65;
    }

    // Reset all canopy bird nests
    for (const nest of this.world.nests) {
      nest.raided = false;
      nest.eggsGroup.visible = true;
    }

    // Reset egg nest & hatching state back to intact sunlit clutch
    this.hatchElapsed = 0;
    this.hatchCrackStage = 0;
    this.hatchCaption = null;
    this.tooLargeAlertCooldown = 0;
    this.eggNest.setProgress(0, 0);
    this.eggNest.setSiblingStates('intact', 'intact', 0);

    // Spawn inside the egg clutch on the sunlit open jungle clearing facing straight down trail toward temple arch
    this.playerX = this.eggNestX;
    this.playerZ = this.eggNestZ - 1.65;
    this.playerY = getSurfaceHeightAt(this.playerX, this.playerZ);
    this.playerYaw = Math.PI; // -Z direction
    this.currentSpeed = 0;
    this.distanceTraveled = 0;

    const stats = this.getEffectiveStats();
    this.segments = [];
    this.spineTrail = [];
    for (let i = 0; i < stats.segmentCount; i++) {
      const sz = this.playerZ + i * stats.segmentSpacing;
      const sx = Math.sin(i * 0.55) * 0.12;
      const sy = getSurfaceHeightAt(sx, sz);
      this.segments.push({
        x: sx,
        y: sy,
        z: sz,
        yaw: this.playerYaw,
        nx: 0,
        ny: 1,
        nz: 0,
        tx: Math.sin(this.playerYaw),
        ty: 0,
        tz: Math.cos(this.playerYaw),
      });
    }
    // Seed 3D spine trail tail-to-head so immediate climbing wraps the existing body seamlessly
    for (let i = this.segments.length - 1; i >= 0; i--) {
      const seg = this.segments[i];
      recordSpineTrailSample(
        this.spineTrail,
        { x: seg.x, y: seg.y, z: seg.z },
        { x: 0, y: 1, z: 0 },
        { x: Math.sin(this.playerYaw), y: 0, z: Math.cos(this.playerYaw) },
        0.02,
        46,
      );
    }

    this.snakeRig.applyAppearance(this.species, this.skin, this.renderer.capabilities.getMaxAnisotropy());
    this.snakeRig.updateGeometry(
      this.segments,
      stats.bodyRadius,
      stats.headScale,
      this.species,
      0,
      0,
      false,
      0,
    );
    // Snake stays tucked inside the intact egg until it cracks open
    this.snakeRig.root.visible = false;

    // Clear and respawn living multi-biome wildlife
    for (const a of this.actors) {
      this.scene.remove(a.visual.group);
    }
    this.actors.length = 0;
    this.spawnInitialEcosystem();
  }

  private resizeSpineTo(targetCount: number, spacing: number): void {
    while (this.segments.length < targetCount) {
      const tail = this.segments[this.segments.length - 1];
      const nx = tail.x - Math.sin(tail.yaw) * spacing;
      const nz = tail.z - Math.cos(tail.yaw) * spacing;
      this.segments.push({
        x: nx,
        y: getSurfaceHeightAt(nx, nz),
        z: nz,
        yaw: tail.yaw,
      });
    }
    if (this.segments.length > targetCount) {
      this.segments.length = targetCount;
    }
  }

  private spawnInitialEcosystem(): void {
    // Tiny starter insects right around the cracked egg clearing (suitable prey for Level 1 hatchling!)
    this.spawnCreatureAt('beetle', -1.8, 1.9);
    this.spawnCreatureAt('cricket', 1.7, 1.4);
    this.spawnCreatureAt('beetle', -2.6, -0.8);
    this.spawnCreatureAt('cricket', 2.4, -1.6);
    this.spawnCreatureAt('beetle', 0.4, -3.2);
    this.spawnCreatureAt('cricket', -3.4, 2.8);
    // Additional insects around jungle & swamp fringes so small hatchlings always find prey
    this.spawnCreatureAt('beetle', -6.5, 4.5);
    this.spawnCreatureAt('cricket', 6.2, 2.5);
    this.spawnCreatureAt('beetle', -8.0, -6.5);
    this.spawnCreatureAt('cricket', 7.5, -9.0);

    // Starter welcoming jungle prey along the opening vista & flanking clearings (larger than Lvl 1 hatchling)
    this.spawnCreatureAt('frog', -3.6, -4.5);
    this.spawnCreatureAt('rabbit', 4.2, -7.5);
    this.spawnCreatureAt('bird', -2.8, -14.0);
    this.spawnCreatureAt('rabbit', 5.5, -16.5);
    this.spawnCreatureAt('deer', -11.5, -18.5);
    this.spawnCreatureAt('deer', 13.0, -26.0);

    // Riverlands fish & turtles across the expanded winding channel
    for (const rz of [-110, -76, -42, -24, -8, 8, 22, 36, 68, 98]) {
      const rx = getRiverCenterX(rz) + (Math.random() - 0.5) * 4;
      this.spawnCreatureAt('fish', rx, rz);
    }
    this.spawnCreatureAt('turtle', getRiverCenterX(-12) - 6.5, -12);
    this.spawnCreatureAt('turtle', getRiverCenterX(14) + 6.5, 14);
    this.spawnCreatureAt('turtle', getRiverCenterX(62) - 7.0, 62);

    // Swamp frogs & ambush crocodiles
    this.spawnCreatureAt('frog', -18, 42);
    this.spawnCreatureAt('frog', -32, 54);
    this.spawnCreatureAt('frog', -44, 112);
    this.spawnCreatureAt('crocodile', -14, 52);
    this.spawnCreatureAt('crocodile', getRiverCenterX(44) - 4, 44);
    this.spawnCreatureAt('crocodile', -42, 118);

    // Desert lizards & twin oasis wildlife
    this.spawnCreatureAt('lizard', -38, -22);
    this.spawnCreatureAt('lizard', -52, -30);
    this.spawnCreatureAt('lizard', -86, -18);
    this.spawnCreatureAt('lizard', -126, -38);
    this.spawnCreatureAt('frog', -48, -36);
    this.spawnCreatureAt('frog', -112, -30);

    // Highland goats & circling eagles
    this.spawnCreatureAt('goat', 48, -32);
    this.spawnCreatureAt('goat', 68, -56);
    this.spawnCreatureAt('goat', 112, -92);
    this.spawnCreatureAt('eagle', 44, -44);
    this.spawnCreatureAt('eagle', 92, -68);

    // 5 NEW BIOMES WILDLIFE ECOSYSTEMS:
    // Jade Bamboo Grove (East)
    this.spawnCreatureAt('beetle', 82, 8);
    this.spawnCreatureAt('frog', 94, -12);
    this.spawnCreatureAt('bird', 108, 16);
    this.spawnCreatureAt('rabbit', 118, -4);
    this.spawnCreatureAt('deer', 142, 22);
    this.spawnCreatureAt('rival_snake', 124, -18);

    // Crimson Badlands (North-West)
    this.spawnCreatureAt('cricket', -54, -84);
    this.spawnCreatureAt('lizard', -68, -98);
    this.spawnCreatureAt('lizard', -92, -116);
    this.spawnCreatureAt('goat', -74, -134);
    this.spawnCreatureAt('eagle', -80, -110);
    this.spawnCreatureAt('rival_snake', -62, -118);

    // Obsidian Caldera (North)
    this.spawnCreatureAt('lizard', -6, -98);
    this.spawnCreatureAt('lizard', 12, -126);
    this.spawnCreatureAt('goat', -24, -132);
    this.spawnCreatureAt('eagle', 4, -148);
    this.spawnCreatureAt('rival_snake', -22, -116);

    // Tidal Mangrove Coast (South-East)
    this.spawnCreatureAt('frog', 64, 72);
    this.spawnCreatureAt('turtle', 78, 92);
    this.spawnCreatureAt('fish', 92, 106);
    this.spawnCreatureAt('fish', 108, 122);
    this.spawnCreatureAt('bird', 86, 82);
    this.spawnCreatureAt('crocodile', 104, 98);

    // Golden Savanna (West-South-West)
    this.spawnCreatureAt('cricket', -86, 48);
    this.spawnCreatureAt('rabbit', -102, 58);
    this.spawnCreatureAt('lizard', -118, 46);
    this.spawnCreatureAt('deer', -126, 72);
    this.spawnCreatureAt('bird', -144, 64);
    this.spawnCreatureAt('eagle', -116, 84);
    this.spawnCreatureAt('rival_snake', -96, 76);

    // Territorial Rival Snakes across classic outer zones
    this.spawnCreatureAt('rival_snake', -26, -34);
    this.spawnCreatureAt('rival_snake', 28, -48);
    this.spawnCreatureAt('rival_snake', -38, 32);

    // 10 Biome Apex Guardians (one legendary territory boss per ecosystem)
    for (const boss of BIOME_BOSS_DEFINITIONS) {
      this.spawnCreatureAt(boss.kind, boss.spawnX, boss.spawnZ);
    }
  }

  private spawnCreatureAt(kind: CreatureKind, x: number, z: number): WildlifeActor {
    const spec = CREATURE_SPECS[kind];
    const visual = createCreatureVisual(kind, this.isSoftwareGl);
    const y = spec.aerial
      ? groundHeightAt(x, z) + 9.5
      : spec.aquatic
        ? WATER_LEVEL - 0.22
        : getSurfaceHeightAt(x, z);

    const actor: WildlifeActor = {
      id: this.nextActorId++,
      kind,
      visual,
      x,
      y,
      z,
      vx: 0,
      vz: 0,
      yaw: Math.random() * Math.PI * 2,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      homeX: x,
      homeZ: z,
      state: 'wander',
      stateTimer: 1.5 + Math.random() * 2.5,
      animPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      hopHeight: 0,
      orbitAngle: Math.random() * Math.PI * 2,
      targetX: x,
      targetZ: z,
      downedTimer: 0,
      enragedTriggered: false,
      roarCooldown: 0,
      scentDropTimer: Math.random() * 0.6,
      ascendedTier: 0,
      damageMult: 1,
      speedMult: 1,
      provokedTimer: 0,
    };

    visual.group.position.set(x, y, z);
    visual.group.rotation.y = actor.yaw;
    this.scene.add(visual.group);
    this.actors.push(actor);
    return actor;
  }

  private pushAlert(
    title: string,
    subtitle: string | undefined,
    tone: WorldAlert['tone'],
    durationSec = 6.5,
    detail?: string,
  ): void {
    this.activeAlert = {
      id: this.alertSeq++,
      title,
      subtitle,
      detail,
      tone,
    };
    this.alertTimer = durationSec;
    this.emitHud(true);
  }

  private queueAlert(
    title: string,
    subtitle: string | undefined,
    tone: WorldAlert['tone'],
    durationSec = 7.0,
    detail?: string,
  ): void {
    if (!this.activeAlert) {
      this.pushAlert(title, subtitle, tone, durationSec, detail);
      return;
    }
    this.alertQueue.push({
      alert: {
        id: this.alertSeq++,
        title,
        subtitle,
        detail,
        tone,
      },
      durationSec,
    });
  }

  private scheduleNextFrame(): void {
    if (this.destroyed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.destroyed) return;
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    const poll = () => {
      if (this.destroyed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.destroyed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    this.updateFrame(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  }

  private updateFrame(dt: number): void {
    // Animate water surface & sanctuary crystals in all non-paused states
    if (this.phase !== 'paused' && !this.evolutionOpen) {
      this.world.waterBump.offset.x = (this.world.waterBump.offset.x + dt * 0.06) % 1;
      this.world.waterBump.offset.y = (this.world.waterBump.offset.y - dt * 0.11) % 1;
      const t = performance.now() * 0.001;
      for (const node of this.world.sanctuaryNodes) {
        node.crystalMesh.rotation.y = t * 1.1;
        node.crystalMesh.position.y = node.baseY + Math.sin(t * 2.2) * 0.18;
        if (node.beamMesh.visible) {
          node.beamMesh.rotation.y = t * 0.85;
          const beamPulse = 0.88 + Math.sin(t * 3.1) * 0.16;
          node.beamMesh.scale.set(beamPulse, 1, beamPulse);
        }
      }
      for (const mono of this.world.monolithNodes) {
        mono.runeMesh.rotation.z = t * 0.75;
        mono.runeMesh.position.y = mono.baseY + Math.sin(t * 1.9 + mono.x) * 0.12;
        const read = this.discoveredRelics.has(mono.id);
        mono.haloRing.scale.setScalar(read ? 1.15 : 0.96 + Math.sin(t * 2.4 + mono.z) * 0.08);
      }
    }

    if (this.phase === 'title') {
      this.updateTitleTour(dt);
      this.updateAtmosphere(dt * 0.35);
      this.particles.update(
        dt,
        this.playerX,
        this.playerY,
        this.playerZ,
        this.env.rainIntensity,
        this.env.windStrength,
        this.settings.weatherEffects,
        this.getCurrentWaterLevel(),
      );
      return;
    }

    if (this.phase === 'hatching') {
      this.updateHatching(dt);
      this.updateAtmosphere(dt * 0.45);
      this.particles.update(
        dt,
        this.eggNestX,
        groundHeightAt(this.eggNestX, this.eggNestZ),
        this.eggNestZ,
        this.env.rainIntensity,
        this.env.windStrength,
        this.settings.weatherEffects,
        this.getCurrentWaterLevel(),
      );
      return;
    }

    if (this.phase === 'paused' || this.evolutionOpen) {
      return;
    }

    // Decay hit flashes, alerts, cooldowns, and camera trauma in real dt even during hitstop
    if (this.tooLargeAlertCooldown > 0) {
      this.tooLargeAlertCooldown = Math.max(0, this.tooLargeAlertCooldown - dt);
    }
    if (this.alertTimer > 0) {
      this.alertTimer -= dt;
      if (this.alertTimer <= 0) {
        const nextQueued = this.alertQueue.shift();
        if (nextQueued) {
          this.activeAlert = nextQueued.alert;
          this.alertTimer = nextQueued.durationSec;
        } else {
          this.activeAlert = null;
        }
        this.emitHud(true);
      }
    }
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
    this.playerHitFlash = Math.max(0, this.playerHitFlash - dt * 4.5);

    if (this.defeatBeatTimer > 0) {
      this.defeatBeatTimer -= dt;
      this.updateGameplayCamera(dt);
      this.particles.update(
        dt,
        this.playerX,
        this.playerY,
        this.playerZ,
        this.env.rainIntensity,
        this.env.windStrength,
        this.settings.weatherEffects,
        this.getCurrentWaterLevel(),
      );
      if (this.defeatBeatTimer <= 0) {
        this.finalizeGameOver();
      }
      return;
    }

    if (this.phase === 'gameover') {
      this.particles.update(dt, this.playerX, this.playerY, this.playerZ, 0, 0.1, false, this.getCurrentWaterLevel());
      return;
    }

    // Sim-level hitstop pause for crisp impact weight
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateGameplayCamera(dt);
      return;
    }

    this.survivalSeconds += dt;
    this.scentVision = stepScentVision(this.scentVision, dt);
    this.updateAtmosphere(dt);

    // Track mythic evolution & wildlife survival milestones (Highland Storm & Crimson Blood Moon)
    if (this.currentBiome === 'mountains' && this.env.weather === 'thunderstorm' && !this.survivedHighlandStorm) {
      this.survivedHighlandStorm = true;
      this.recordAchievementUpdate((s) => {
        s.highlandStormsSurvived += 1;
      });
    }
    if (this.env.bloodMoonActive) {
      this.bloodMoonExposureSec += dt;
      if (this.bloodMoonExposureSec >= 8 && !this.survivedBloodMoon) {
        this.survivedBloodMoon = true;
        this.recordAchievementUpdate((s) => {
          s.bloodMoonsSurvived += 1;
        });
      }
    }

    // Emergent World Events (Great River Migration & Predator Turf Wars)
    if (this.survivalSeconds > 45) {
      const evStep = stepWorldEventTimer(this.worldEvent, dt, Math.random());
      this.worldEvent = evStep.state;
      if (evStep.triggeredEvent === 'great_migration') {
        this.pushAlert(
          'Great River Migration',
          'Herds of stags and hares surge along the Azure Riverlands',
          'discovery',
          5.8,
        );
      } else if (evStep.triggeredEvent === 'predator_turf_war') {
        this.pushAlert(
          'Predator Turf War',
          'Rival hunters clash across the wilds · Ambush the weakened victor',
          'danger',
          5.8,
        );
      }
    }

    this.updatePlayer(dt);
    this.updateWildlife(dt);
    this.updateSanctuaries();
    this.syncClutchSiblingEggs(this.envElapsed);

    // Periodic thermal/scent beacons on shrines, nests, ancient lore monoliths & ghostly ancestral trails
    if (this.scentVision.intensity > 0.12) {
      this.scentBeaconTimer -= dt;
      if (this.scentBeaconTimer <= 0) {
        this.scentBeaconTimer = 0.72;
        for (const s of SANCTUARIES) {
          if (this.discoveredSanctuaries.has(s.id)) continue;
          const sy = groundHeightAt(s.x, s.z);
          this.scentTrails.recordDrop(s.x, sy + 0.5, s.z, 'sanctuary', 3.4, 1.45);
        }
        for (const m of LORE_MONOLITHS) {
          if (this.discoveredRelics.has(m.id)) continue;
          const my = groundHeightAt(m.x, m.z);
          this.scentTrails.recordDrop(m.x, my + 0.85, m.z, 'ancestral', 3.6, 1.5);
        }
        for (const nest of this.world.nests) {
          if (nest.raided) continue;
          if (Math.hypot(nest.x - this.playerX, nest.z - this.playerZ) < SCENT_VISION_CONFIG.revealRadius) {
            this.scentTrails.recordDrop(nest.x, nest.y + 0.2, nest.z, 'nest', 3.0, 1.05);
          }
        }

        // Ghostly Ancestral Trails: during Night, Dense Fog, or Blood Moon, guide the serpent toward the nearest unread Monolith or Sanctuary
        const mysticalNight =
          this.env.nocturnalFactor > 0.45 ||
          this.env.weather === 'dense_fog' ||
          this.env.bloodMoonActive;
        if (mysticalNight) {
          let goalX: number | null = null;
          let goalZ: number | null = null;
          let bestDist = Infinity;
          for (const m of LORE_MONOLITHS) {
            if (this.discoveredRelics.has(m.id)) continue;
            const d = Math.hypot(m.x - this.playerX, m.z - this.playerZ);
            if (d > 5 && d < bestDist) {
              bestDist = d;
              goalX = m.x;
              goalZ = m.z;
            }
          }
          if (goalX === null) {
            for (const s of SANCTUARIES) {
              if (this.discoveredSanctuaries.has(s.id)) continue;
              const d = Math.hypot(s.x - this.playerX, s.z - this.playerZ);
              if (d > 6 && d < bestDist) {
                bestDist = d;
                goalX = s.x;
                goalZ = s.z;
              }
            }
          }
          if (goalX !== null && goalZ !== null && bestDist > 5) {
            const dirX = (goalX - this.playerX) / bestDist;
            const dirZ = (goalZ - this.playerZ) / bestDist;
            for (let step = 1; step <= 4; step++) {
              const dist = Math.min(bestDist - 1.5, step * 4.5);
              if (dist <= 2) continue;
              const tx = this.playerX + dirX * dist;
              const tz = this.playerZ + dirZ * dist;
              const ty = this.getDynamicSurfaceY(tx, tz);
              this.scentTrails.recordDrop(tx, ty + 0.45, tz, 'ancestral', 3.2, 1.05 - step * 0.08);
            }
          }
        }

        // Great Drought Water-Scent Guidance: pulse cerulean water beacons & guide trail toward nearest Water Refuge
        if (this.env.droughtActive) {
          for (const ref of DROUGHT_WATER_REFUGES) {
            const ry = this.getDynamicSurfaceY(ref.x, ref.z);
            this.scentTrails.recordDrop(ref.x, ry + 0.75, ref.z, 'water', 3.8, 1.65);
          }
          const { refuge, distance } = getNearestWaterRefuge(this.playerX, this.playerZ);
          if (distance > 8) {
            const dirX = (refuge.x - this.playerX) / distance;
            const dirZ = (refuge.z - this.playerZ) / distance;
            for (let step = 1; step <= 4; step++) {
              const dist = Math.min(distance - 2, step * 5.0);
              if (dist <= 2) continue;
              const tx = this.playerX + dirX * dist;
              const tz = this.playerZ + dirZ * dist;
              const ty = this.getDynamicSurfaceY(tx, tz);
              this.scentTrails.recordDrop(tx, ty + 0.45, tz, 'water', 3.2, 1.15 - step * 0.08);
            }
          }
        }
      }
    }
    this.scentTrails.update(dt, this.scentVision.intensity, this.envElapsed);

    this.particles.update(
      dt,
      this.playerX,
      this.playerY,
      this.playerZ,
      this.env.rainIntensity,
      this.env.windStrength,
      this.settings.weatherEffects,
      this.getCurrentWaterLevel(),
    );
    this.updateGameplayCamera(dt);

    // Throttle HUD state pushes to ~10 Hz
    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.1) {
      this.hudSyncAccumulator = 0;
      this.emitHud(false);
    }
  }

  private updateTitleTour(dt: number): void {
    this.titleTourAngle += dt * 0.28;
    const nestY = groundHeightAt(this.eggNestX, this.eggNestZ);
    // Keep the hero serpent egg & sibling clutch intact & gently alive in the foreground
    this.eggNest.setProgress(0, this.titleTourAngle * 3.0);
    this.eggNest.setSiblingStates('intact', 'intact', this.titleTourAngle * 3.0);
    this.snakeRig.root.visible = false;

    const swayAngle = Math.sin(this.titleTourAngle) * 0.42;
    const dist = 3.25;
    const cx = this.eggNestX + Math.sin(swayAngle) * dist;
    const cz = this.eggNestZ + Math.cos(swayAngle) * dist;
    const cy = Math.max(groundHeightAt(cx, cz) + 0.85, nestY + 1.18 + Math.sin(this.titleTourAngle * 1.4) * 0.12);
    this.camera.position.set(cx, cy, cz);
    this.camera.lookAt(this.eggNestX, nestY + 0.56, this.eggNestZ - 1.2);

    // Ambient wildlife grazing motion in the sunlit clearing behind the clutch
    for (const a of this.actors) {
      if (a.kind === 'deer' || a.kind === 'rabbit' || a.kind === 'bird' || a.kind === 'beetle' || a.kind === 'cricket') {
        a.animPhase += dt * 2.2;
        if (a.visual.tail) a.visual.tail.rotation.y = Math.sin(a.animPhase) * 0.25;
      }
    }
  }

  private positionHatchlingOutOfEgg(emergeT: number): void {
    const stats = this.getEffectiveStats();
    const nestY = groundHeightAt(this.eggNestX, this.eggNestZ);
    const s = emergeT * emergeT * (3 - 2 * emergeT); // smoothstep

    // Head moves smoothly from inside the cracked shell cup (z = 6.0) well out onto the clearing grass (z = 3.65)
    const headZ = THREE.MathUtils.lerp(this.eggNestZ - 0.04, this.eggNestZ - 2.35, s);
    const headX = this.eggNestX + Math.sin(s * Math.PI * 1.8) * 0.24;
    const rimArc = Math.sin(Math.min(1, s * 1.4) * Math.PI) * 0.32;
    const groundY = getSurfaceHeightAt(headX, headZ);
    const headY = THREE.MathUtils.lerp(nestY + 0.38, groundY, Math.min(1, s * 1.2)) + rimArc * (1 - s * 0.8);

    this.playerX = headX;
    this.playerY = headY;
    this.playerZ = headZ;
    this.playerYaw = Math.PI + Math.cos(s * Math.PI * 1.8) * 0.22 * (1 - s * 0.5);

    // Arrange segments trailing gracefully out of the cracked eggshell cup onto the sunlit grass
    for (let i = 0; i < this.segments.length; i++) {
      const clampedZ = Math.min(this.eggNestZ + 0.08, headZ + i * stats.segmentSpacing);
      const insideEgg = clampedZ > this.eggNestZ - 0.34;
      const sx = insideEgg
        ? this.eggNestX + Math.sin(i * 0.9) * 0.09
        : this.eggNestX + Math.sin(i * 0.62 + s * 3.6) * 0.16;
      const sy = insideEgg
        ? nestY + 0.26 + Math.max(0, 0.14 - i * 0.012)
        : getSurfaceHeightAt(sx, clampedZ);
      const seg = this.segments[i];
      seg.x = sx;
      seg.y = sy;
      seg.z = clampedZ;
      seg.yaw = this.playerYaw;
      seg.nx = 0;
      seg.ny = 1;
      seg.nz = 0;
      seg.tx = Math.sin(this.playerYaw);
      seg.ty = 0;
      seg.tz = Math.cos(this.playerYaw);
    }

    // Keep spine trail synced for immediate opt-in climbing later
    this.spineTrail.length = 0;
    for (let i = this.segments.length - 1; i >= 0; i--) {
      const seg = this.segments[i];
      recordSpineTrailSample(
        this.spineTrail,
        { x: seg.x, y: seg.y, z: seg.z },
        { x: 0, y: 1, z: 0 },
        { x: Math.sin(this.playerYaw), y: 0, z: Math.cos(this.playerYaw) },
        0.02,
        46,
      );
    }

    this.snakeRig.updateGeometry(
      this.segments,
      stats.bodyRadius,
      stats.headScale,
      this.species,
      0,
      this.tongueOut,
      false,
      0,
      false,
      Math.max(0, (1 - s) * 0.55),
      this.envElapsed,
      0.55, // Newly hatched scales glisten slightly with egg moisture!
      0.4,
    );
  }

  private updateHatching(dt: number): void {
    this.hatchElapsed += dt;
    const p = Math.min(1, this.hatchElapsed / this.hatchDuration);
    const nestY = groundHeightAt(this.eggNestX, this.eggNestZ);

    this.eggNest.setProgress(p, this.hatchElapsed);
    this.eggNest.setSiblingStates(p > 0.65 ? 'cracking' : 'intact', 'intact', this.hatchElapsed);

    // Stage 1: Wobble & initial hairline shell cracks
    if (p < 0.34) {
      const nextCaption = 'A serpent egg stirs in the moss...';
      if (this.hatchCaption !== nextCaption) {
        this.hatchCaption = nextCaption;
        this.emitHud(true);
      }
      if (p >= 0.14 && this.hatchCrackStage < 1) {
        this.hatchCrackStage = 1;
        this.audio.playEggCrack(false);
        this.particles.emitBurst(this.eggNestX, nestY + 0.45, this.eggNestZ, 0xefe6cf, 4, 1.4, 0.20, 7.5);
      }
      this.snakeRig.root.visible = false;
    } else if (p < 0.60) {
      // Stage 2: Shell cracks wide open & shards burst outward; tiny emerald hatchling rises up!
      const nextCaption = 'The shell cracks open...';
      if (this.hatchCaption !== nextCaption) {
        this.hatchCaption = nextCaption;
        this.emitHud(true);
      }
      if (this.hatchCrackStage < 2) {
        this.hatchCrackStage = 2;
        this.audio.playEggCrack(true);
        this.cameraTrauma = 0.22;
        this.particles.emitBurst(this.eggNestX, nestY + 0.52, this.eggNestZ, 0xf3ead4, 7, 2.2, 0.24, 8.5);
      }
      if (p >= 0.42) {
        this.snakeRig.root.visible = true;
        this.tongueOut = Math.max(0, Math.sin((p - 0.42) * 26));
        this.positionHatchlingOutOfEgg((p - 0.42) * 0.42);
      }
    } else {
      // Stage 3: Tiny emerald hatchling slithers cleanly out onto the sunlit clearing grass
      const nextCaption = 'A tiny hatchling emerges — hunt small prey to grow';
      if (this.hatchCaption !== nextCaption) {
        this.hatchCaption = nextCaption;
        this.emitHud(true);
      }
      this.snakeRig.root.visible = true;
      const emergeT = 0.08 + ((p - 0.60) / 0.40) * 0.92;
      this.tongueTimer -= dt;
      if (this.tongueTimer <= 0) {
        this.tongueOut = 1;
        this.tongueTimer = 1.2;
      }
      this.tongueOut = Math.max(0, this.tongueOut - dt * 3.0);
      this.positionHatchlingOutOfEgg(Math.min(1, emergeT));
    }

    // Smooth cinematic camera transition: clear three-quarter angle on egg -> seamless behind-the-snake angle
    const stats = this.getEffectiveStats();
    const desiredDist = this.camDistance + stats.bodyRadius * 4.5;
    const horizDist = Math.cos(this.camOrbitPitch) * desiredDist;
    const vertDist = Math.sin(this.camOrbitPitch) * desiredDist + 1.1;

    const finalX = this.eggNestX;
    const finalZ = this.eggNestZ - 2.35;
    const finalY = getSurfaceHeightAt(finalX, finalZ);

    const playCamX = finalX - Math.sin(Math.PI) * horizDist;
    const playCamY = finalY + vertDist;
    const playCamZ = finalZ - Math.cos(Math.PI) * horizDist;

    const playTgtX = finalX + Math.sin(Math.PI) * 2.4;
    const playTgtY = finalY + 0.95 + stats.bodyRadius * 0.6;
    const playTgtZ = finalZ + Math.cos(Math.PI) * 2.4;

    if (p < 0.60) {
      const zoomT = p / 0.60;
      _vecA.set(
        THREE.MathUtils.lerp(this.eggNestX + 1.15, this.eggNestX + 1.05, zoomT),
        nestY + THREE.MathUtils.lerp(1.08, 1.22, zoomT),
        this.eggNestZ + THREE.MathUtils.lerp(2.55, 2.05, zoomT),
      );
      _vecB.set(this.eggNestX, nestY + 0.42, this.eggNestZ - 0.22);
    } else {
      const pullT = (p - 0.60) / 0.40;
      const ease = pullT * pullT * (3 - 2 * pullT);
      _vecA.set(
        THREE.MathUtils.lerp(this.eggNestX + 1.05, playCamX, ease),
        THREE.MathUtils.lerp(nestY + 1.22, playCamY, ease),
        THREE.MathUtils.lerp(this.eggNestZ + 2.05, playCamZ, ease),
      );
      _vecB.set(
        THREE.MathUtils.lerp(this.eggNestX, playTgtX, ease),
        THREE.MathUtils.lerp(nestY + 0.42, playTgtY, ease),
        THREE.MathUtils.lerp(this.eggNestZ - 0.22, playTgtZ, ease),
      );
    }

    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.2);
    const shake = this.cameraTrauma * this.cameraTrauma;
    this.camPos.lerp(_vecA, 1 - Math.exp(-9 * dt));
    this.camTarget.lerp(_vecB, 1 - Math.exp(-10 * dt));
    this.camera.position.set(
      this.camPos.x + (Math.random() - 0.5) * shake * 0.3,
      this.camPos.y + (Math.random() - 0.5) * shake * 0.25,
      this.camPos.z,
    );
    this.camera.lookAt(this.camTarget);

    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.1) {
      this.hudSyncAccumulator = 0;
      this.emitHud(true);
    }

    if (p >= 1) {
      this.finishHatchingSequence();
    }
  }

  private updateAtmosphere(dt: number): void {
    this.envElapsed += dt;
    stepEnvironment(
      this.env,
      dt,
      this.phase === 'playing' ? this.settings.timeScale : 1,
      this.settings.weatherLock,
      this.seasonOverride,
      Math.random,
      this.level,
    );

    // Announce significant weather or season changes unobtrusively during gameplay
    if (this.phase === 'playing') {
      this.handleDroughtTransition();

      if (this.env.weather !== this.lastAnnouncedWeather) {
        this.lastAnnouncedWeather = this.env.weather;
        if (this.env.weather === 'thunderstorm') {
          this.pushAlert('Tropical Thunderstorm', 'Lightning & rising rivers · Reduced visibility', 'danger');
        } else if (this.env.weather === 'dense_fog') {
          this.pushAlert('Dense Jungle Fog', 'Low visibility favors ambush hunting', 'discovery');
        } else if (this.env.weather === 'heavy_rain') {
          this.pushAlert('Heavy Monsoon Rain', 'Water levels rising · Ground slick', 'discovery');
        } else if (this.env.weather === 'windstorm') {
          this.pushAlert('Tropical Windstorm', 'Fierce gusts sweep the canopy', 'discovery');
        }
      }
      if (this.env.season !== this.lastAnnouncedSeason) {
        this.lastAnnouncedSeason = this.env.season;
        this.pushAlert(this.env.seasonLabel, SEASON_SPECS[this.env.season].description, 'discovery');
      }

      // Crimson Eclipse / Blood Moon Onset Announcement
      if (this.env.bloodMoonActive && !this.lastBloodMoonActive) {
        this.lastBloodMoonActive = true;
        this.audio.playBloodMoonOmen();
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.28);
        this.pushAlert(
          'Crimson Eclipse · Blood Moon',
          'Predators enter Lunar Frenzy (+50% XP) · Scent Vision reveals ancestral trails',
          'danger',
          6.8,
        );
      } else if (!this.env.bloodMoonActive && this.lastBloodMoonActive) {
        this.lastBloodMoonActive = false;
      }

      // Thunder boom + wildlife startle reaction!
      if (this.env.thunderJustStruck) {
        this.audio.playThunder();
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.36);
        for (const a of this.actors) {
          if (a.state === 'wander' && !CREATURE_SPECS[a.kind].isPredator) {
            if (Math.hypot(a.x - this.playerX, a.z - this.playerZ) < 42) {
              a.state = 'flee';
              a.stateTimer = 2.4;
            }
          }
        }
      }
    }

    this.syncAtmosphereVisuals(dt);
  }

  private syncAtmosphereVisuals(dt: number): void {
    const sunElev = this.env.sunElevation;
    const sunAzim = this.env.sunAzimuth;
    const isNightCast = sunElev < -0.05;

    // Smoothly track either the Sun (day) or the Moon (night) as directional shadow caster
    const lightAzim = isNightCast ? -sunAzim : sunAzim;
    const lightElev = isNightCast ? Math.max(0.24, -sunElev) : Math.max(0.18, sunElev);

    this.sunLight.position.set(
      this.playerX + lightAzim * 52,
      Math.max(12, lightElev * 64 + 8),
      this.playerZ + (isNightCast ? 24 : -18),
    );
    this.sunLight.target.position.set(this.playerX, this.playerY, this.playerZ);

    // Rich 8-phase sky & fog color choreography
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.1) / 0.65, 0, 1);
    const sunriseT = Math.exp(-Math.pow((this.env.worldHour - 6.3) / 1.1, 2));
    const goldenT = Math.exp(-Math.pow((this.env.worldHour - 17.6) / 1.3, 2));
    const twilightT = Math.exp(-Math.pow((this.env.worldHour - 20.0) / 1.1, 2));

    _tmpCol.copy(_skyNight).lerp(_skyDay, dayFactor);
    _tmpCol.lerp(_skySunrise, sunriseT * 0.62);
    _tmpCol.lerp(_skyGolden, goldenT * 0.68);
    _tmpCol.lerp(_skyTwilight, twilightT * 0.55);

    const biomeFog = BIOME_INFO[this.currentBiome].fogHex;
    _tmpCol.lerp(new THREE.Color(biomeFog), 0.18 * dayFactor);

    if (this.env.weather === 'morning_mist' || this.env.weather === 'dense_fog') {
      _tmpCol.lerp(_skyMist, 0.45 * (0.35 + dayFactor * 0.65));
    }
    if (this.env.rainIntensity > 0.05 || this.env.cloudCover > 0.65) {
      const stormBlend = Math.min(0.7, this.env.rainIntensity * 0.58 + Math.max(0, this.env.cloudCover - 0.55) * 0.35);
      _tmpCol.lerp(_skyRain, stormBlend);
    }
    if (this.env.bloodMoonIntensity > 0.01) {
      _tmpCol.lerp(_skyBlood, this.env.bloodMoonIntensity * 0.78);
    }
    const droughtT = this.env.droughtIntensity;
    if (droughtT > 0.01) {
      _tmpCol.lerp(_skyDrought, droughtT * (0.22 + dayFactor * 0.34));
    }
    if (this.env.lightningFlash > 0.05) {
      _tmpCol.lerp(_skyFlash, this.env.lightningFlash * 0.72);
    }

    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(_tmpCol);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(_tmpCol);
      this.scene.fog.density =
        this.env.fogDensity *
        (1 + this.env.nocturnalFactor * 0.18 + this.env.bloodMoonIntensity * 0.14 + droughtT * 0.24);
    }

    // Light colors & intensities (sunlight vs cool nocturnal moonlight + Blood Moon crimson + Drought amber heat haze)
    const ws = WEATHER_SPECS[this.env.weather];
    const bloodT = this.env.bloodMoonIntensity;
    if (isNightCast) {
      this.sunLight.color.copy(_sunNight).lerp(_sunBlood, bloodT * 0.85);
      this.sunLight.intensity =
        (0.36 + bloodT * 0.28) * (0.65 + 0.35 * ws.sunDampen) + this.env.lightningFlash * 3.0;
    } else {
      this.sunLight.color
        .copy(_sunDay)
        .lerp(_sunDusk, Math.max(sunriseT, goldenT) * 0.72)
        .lerp(_sunDrought, droughtT * 0.42)
        .lerp(_sunBlood, bloodT * 0.75);
      this.sunLight.intensity =
        (0.42 + dayFactor * 1.78 + droughtT * 0.22) * ws.sunDampen + this.env.lightningFlash * 2.8;
    }

    this.hemiLight.color
      .copy(_hemiSkyNight)
      .lerp(_hemiSkyDay, dayFactor)
      .lerp(_hemiSkyDrought, droughtT * dayFactor * 0.45)
      .lerp(_hemiSkyBlood, bloodT * 0.72);
    this.hemiLight.groundColor.setRGB(
      0.08 + dayFactor * 0.15 + bloodT * 0.14 + droughtT * 0.07,
      0.12 + dayFactor * 0.21 - bloodT * 0.05 + droughtT * 0.01,
      0.11 + dayFactor * 0.09 - bloodT * 0.04 - droughtT * 0.05,
    );
    this.hemiLight.intensity =
      (0.24 + dayFactor * 0.76 + bloodT * 0.18) * (0.74 + 0.26 * ws.sunDampen) + this.env.lightningFlash * 0.85;
    this.rimLight.intensity = 0.18 + dayFactor * 0.36 + bloodT * 0.25;
    this.renderer.toneMappingExposure =
      0.84 + dayFactor * 0.26 + bloodT * 0.12 + droughtT * 0.05 + this.env.lightningFlash * 0.24;

    // Update dynamic river water level, Fresnel sky reflections, terrain wet sheen, parched drought tint, wind sway, and celestial dome
    this.world.waterMesh.position.y = this.getCurrentWaterLevel();
    this.world.updateEnvironment(
      this.envElapsed,
      this.env.surfaceWetness,
      this.env.windStrength,
      this.env.season,
      _tmpCol,
      this.env.waterLevelOffset,
      this.env.droughtIntensity,
    );
    this.atmosphere.update(
      dt,
      this.env,
      this.playerX,
      this.playerZ,
      this.settings.weatherEffects,
      _tmpCol,
    );

    this.audio.setWeatherAmbience(
      this.env.rainIntensity,
      this.env.windStrength,
      this.isSwimming,
      this.env.nocturnalFactor,
    );
  }

  private updatePlayer(dt: number): void {
    const stats = this.getEffectiveStats();
    this.climbDismountCooldown = Math.max(0, this.climbDismountCooldown - dt);

    // Tick blocked-stamina visual flash & keep sprint lockout hysteresis synced
    if (this.staminaBlockedFlashTimer > 0) {
      this.staminaBlockedFlashTimer = Math.max(0, this.staminaBlockedFlashTimer - dt);
    }
    if (this.overfedAlertCooldown > 0) {
      this.overfedAlertCooldown = Math.max(0, this.overfedAlertCooldown - dt);
    }
    this.sprintLocked = updateSprintLock(
      this.sprintLocked,
      this.stamina,
      this.exhaustedTimer > 0 || this.recoveryDelayTimer > 0,
    );
    const fatigue = this.getStaminaFatigue();

    // Movement & Sprint / Stealth input (Toggle Sprint default + optional Hold Sprint in Settings)
    const moveAxes = computePlayerMovementAxes({
      heldCodes: this.keysHeld,
      virtualMoveX: this.virtualMoveX,
      virtualMoveY: this.virtualMoveY,
      virtualSprint: this.virtualSprint,
      sprintMode: this.settings.sprintMode,
      sprintToggled: this.sprintToggle.active,
      stealthToggled: this.isStealth,
      canSprint: fatigue.canSprint,
    });
    const forwardInput = moveAxes.forwardInput;
    const turnInput = moveAxes.turnInput;
    const bodyOffset = stats.bodyRadius * 0.78;

    // Step Toggle Sprint auto-disengage (graceful stop timeout, instant off on stealth/reverse/exhaustion)
    if (this.sprintToggle.active) {
      const prevActive = this.sprintToggle.active;
      this.sprintToggle = stepSprintToggleState(this.sprintToggle, {
        canSprint: fatigue.canSprint,
        stealthActive: moveAxes.stealthActive,
        forwardInput,
        turnInput,
        dt,
      });
      if (prevActive !== this.sprintToggle.active) {
        this.emitHud(true);
      }
    }

    // Periodic forked tongue flick (active both climbing & on ground)
    this.tongueTimer -= dt;
    if (this.tongueTimer <= 0) {
      this.tongueOut = 1;
      this.tongueTimer = 1.8 + Math.random() * 2.2;
    }
    this.tongueOut = Math.max(0, this.tongueOut - dt * 3.0);

    // --- BRANCH 0: BALLISTIC CANOPY DROP-AMBUSH POUNCE ---
    if (this.pounceState) {
      const p = this.pounceState;
      const targetActor = this.actors.find(
        (a) => a.id === p.targetId && a.state !== 'downed' && a.state !== 'consumed',
      );
      if (targetActor) {
        p.targetX = targetActor.x;
        p.targetY = targetActor.y;
        p.targetZ = targetActor.z;
      }
      p.elapsed += dt;
      const t = Math.min(1, p.elapsed / p.duration);
      const arcPos = samplePounceArc(
        { x: p.startX, y: p.startY, z: p.startZ },
        { x: p.targetX, y: p.targetY + 0.15, z: p.targetZ },
        t,
        1.35,
      );
      const prevX = this.playerX;
      const prevY = this.playerY;
      const prevZ = this.playerZ;
      this.playerX = arcPos.x;
      this.playerY = arcPos.y;
      this.playerZ = arcPos.z;
      const dx = this.playerX - prevX;
      const dy = this.playerY - prevY;
      const dz = this.playerZ - prevZ;
      const stepLen = Math.hypot(dx, dy, dz) || 0.001;
      this.playerYaw = Math.atan2(p.targetX - p.startX, p.targetZ - p.startZ);
      this.currentSpeed = stepLen / Math.max(0.001, dt);
      this.distanceTraveled += stepLen;

      recordSpineTrailSample(
        this.spineTrail,
        { x: this.playerX, y: this.playerY, z: this.playerZ },
        { x: 0, y: 1, z: 0 },
        { x: dx / stepLen, y: dy / stepLen, z: dz / stepLen },
        0.05,
        Math.max(36, stats.segmentCount * stats.segmentSpacing * 1.6),
      );
      applyClimbingSpineFromTrail(
        this.segments,
        this.spineTrail,
        stats.segmentSpacing,
        this.distanceTraveled * 2.2,
        0.02,
      );

      this.snakeRig.updateGeometry(
        this.segments,
        stats.bodyRadius,
        stats.headScale,
        this.species,
        Math.min(1, t * 1.4),
        1,
        false,
        this.playerHitFlash,
        true,
        0,
        this.envElapsed,
        Math.max(this.env.surfaceWetness, this.swimWetness),
        this.currentSpeed,
      );

      if (t >= 0.92 && !p.impactApplied) {
        p.impactApplied = true;
        const impactTarget =
          targetActor ??
          this.actors.find(
            (a) =>
              a.state !== 'downed' &&
              a.state !== 'consumed' &&
              Math.hypot(a.x - this.playerX, a.z - this.playerZ) < 4.5,
          );
        const curGround = this.getDynamicSurfaceY(this.playerX, this.playerZ);
        this.particles.emitBurst(this.playerX, curGround + 0.35, this.playerZ, 0xe8c468, 22, 6.2, 0.9, 6.2);
        this.particles.emitRipple(this.playerX, curGround + 0.06, this.playerZ, 3.4, 0xefd38b, 0.72);
        if (impactTarget) {
          this.dropAmbushesLanded += 1;
          this.recordAchievementUpdate((s) => {
            s.dropAmbushesLanded += 1;
          });
          const ambushDmg = Math.round(stats.strikeDamage * p.multiplier);
          this.applyDamageToActor(impactTarget, ambushDmg, {
            canConstrict: stats.stage.canConstrict,
            isDropAmbush: true,
            ambushMultiplier: p.multiplier,
          });
        }
      }

      if (t >= 1) {
        this.pounceState = null;
        this.playerY = this.getDynamicSurfaceY(this.playerX, this.playerZ);
        this.currentSpeed = stats.baseSpeed * 0.65;
        this.emitHud(true);
      }
      return;
    }

    // --- BRANCH A: ACTIVE 3D CLIMBING MODE ---
    if (this.climbState) {
      const climbHungerMods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
      const wantsFastClimb =
        (this.settings.sprintMode === 'toggle'
          ? this.sprintToggle.active || this.virtualSprint
          : this.keysHeld.has('ShiftLeft') ||
            this.keysHeld.has('ShiftRight') ||
            this.virtualSprint) && fatigue.canSprint;
      this.isActivelySprinting = wantsFastClimb && Math.abs(forwardInput) + Math.abs(turnInput) > 0.05;
      const baseClimbSpeed = stats.baseSpeed * 0.62 * fatigue.landSpeedMult;
      const climbSpeed = wantsFastClimb
        ? baseClimbSpeed * 1.58 * climbHungerMods.sprintSpeedMult
        : baseClimbSpeed;

      const stepRes = stepClimbingMotion({
        state: this.climbState,
        surfaceMap: this.climbSurfaceMap,
        forwardInput,
        lateralInput: turnInput,
        climbSpeed,
        isFastClimb: wantsFastClimb,
        bodyOffset,
        groundSampler: (gx, gz) => this.getDynamicSurfaceY(gx, gz),
        dt,
      });

      if (stepRes.dismounted) {
        this.exitClimb(false);
        return;
      }

      if (stepRes.transferredTo) {
        this.emitHud(true);
      }

      this.playerX = this.climbState.pos.x;
      this.playerY = this.climbState.pos.y;
      this.playerZ = this.climbState.pos.z;
      this.playerYaw = Math.atan2(this.climbState.tangent.x, this.climbState.tangent.z);
      this.currentSpeed = stepRes.movedDistance / Math.max(0.001, dt);
      this.distanceTraveled += stepRes.movedDistance;
      this.isSwimming = false;

      // Elevated canopy concealment & Drop-Ambush readiness evaluation
      const elev = this.playerY - groundHeightAt(this.playerX, this.playerZ);
      this.isConcealed = elev > 2.4 && (this.climbState.isResting || !wantsFastClimb);
      this.currentDropAmbush = this.evaluateDropAmbushNow();

      // Subtle bark/dust grip particles while actively climbing
      if (stepRes.movedDistance > 0.06 && Math.random() < (wantsFastClimb ? 0.3 : 0.08)) {
        const barkCol = this.climbState.kind === 'ruin' || this.climbState.kind === 'wall' || this.climbState.kind === 'rock' ? 0x8a8778 : 0x6b5134;
        this.particles.emitBurst(this.playerX, this.playerY, this.playerZ, barkCol, 1, 1.5, 0.38, 6.0);
      }

      // Record exact 3D surface-hugging head path & pull front/middle/tail along full path!
      recordSpineTrailSample(
        this.spineTrail,
        this.climbState.pos,
        this.climbState.normal,
        this.climbState.tangent,
        0.07,
        Math.max(36, stats.segmentCount * stats.segmentSpacing * 1.6),
      );
      const gripWaveAmp = Math.min(0.045, stepRes.movedDistance * 0.45);
      applyClimbingSpineFromTrail(
        this.segments,
        this.spineTrail,
        stats.segmentSpacing,
        this.distanceTraveled * 2.4,
        gripWaveAmp,
      );

      this.swimWetness = Math.max(0, this.swimWetness - dt * 0.08);
      this.snakeRig.updateGeometry(
        this.segments,
        stats.bodyRadius,
        stats.headScale,
        this.species,
        0,
        this.tongueOut,
        this.isConcealed,
        this.playerHitFlash,
        true,
        0,
        this.envElapsed,
        Math.max(this.env.surfaceWetness, this.swimWetness),
        this.currentSpeed,
      );

      // Step Hydration & Survival Vitals (Shift fast climbing consumes stamina; resting on branch recovers it!)
      const seasonDrainMult = SEASON_SPECS[this.env.season].hydrationDrainMult;
      const inShade = isNearSanctuaryShade(this.playerX, this.playerZ);
      if (this.env.rainIntensity > 0.25) {
        this.hydration = Math.min(this.maxHydration, this.hydration + 5.5 * this.env.rainIntensity * dt);
      } else if (inShade) {
        this.hydration = Math.min(this.maxHydration, this.hydration + 3.5 * dt);
      } else {
        const droughtMult = computeDroughtHydrationMultiplier(
          this.env.droughtIntensity,
          false,
          stats.perks.desertDrainMult,
        );
        const moveExtra = wantsFastClimb ? 1.55 : stepRes.movedDistance > 0.005 ? 1.05 : 0.55;
        this.hydration = Math.max(0, this.hydration - 0.42 * seasonDrainMult * droughtMult * moveExtra * dt);
      }

      const vitals = stepVitals({
        health: this.health,
        maxHealth: this.maxHealth,
        hunger: this.hunger,
        maxHunger: this.maxHunger,
        stamina: this.stamina,
        maxStamina: this.maxStamina,
        isSprinting: this.climbState.isFastClimbing,
        isMoving: stepRes.movedDistance > 0.004,
        staminaRegenRate: stats.staminaRegen * (this.climbState.isResting ? 1.1 : 0.85),
        isClimbing: true,
        isRestingOnBranch: this.climbState.isResting,
        isConcealed: this.isConcealed,
        exhaustedTimer: this.exhaustedTimer,
        recoveryDelayTimer: this.recoveryDelayTimer,
        dt,
      });
      this.health = vitals.health;
      this.hunger = vitals.hunger;
      this.stamina = vitals.stamina;
      this.exhaustedTimer = vitals.exhaustedTimer;
      this.recoveryDelayTimer = vitals.recoveryDelayTimer;
      this.isSwimmingAgainstCurrent = false;
      this.sprintLocked = updateSprintLock(this.sprintLocked, this.stamina, vitals.isExhausted);
      this.applyDigestionXp(vitals.digestionXpGain);
      this.checkStarvationAlert(vitals.hungerTier, vitals.effectiveMaxStamina);
      if (vitals.dead) {
        this.triggerPlayerDefeat('Starvation in the canopy');
      }
      return;
    }

    // --- BRANCH B: GROUND & SWIMMING LOCOMOTION (explicit opt-in climbing only; never auto-climbs) ---
    this.currentDropAmbush = null;
    const wantsSprint = moveAxes.wantsSprint;
    this.isActivelySprinting = wantsSprint;
    const activeStealth = moveAxes.stealthActive;

    // Smooth steering (works identically left & right while sprinting, walking, or swimming)
    if (Math.abs(turnInput) > 0.02) {
      const turnRate = stats.turnSpeed * fatigue.turnSpeedMult * (activeStealth ? 0.85 : 1.0);
      this.playerYaw += turnInput * turnRate * dt;
    }

    // Determine target speed using dynamic rain-swollen river level
    const curWaterY = this.getCurrentWaterLevel();
    this.isSwimming = this.isWaterAt(this.playerX, this.playerZ);
    if (this.isSwimming && !this.wasSwimming) {
      // Water entry splash + expanding entry ripple rings
      this.audio.playSplash();
      this.particles.emitBurst(this.playerX, curWaterY + 0.15, this.playerZ, 0xa8e2e8, 14, 3.8, 0.72, 8.5);
      this.particles.emitRipple(this.playerX, curWaterY + 0.045, this.playerZ, 2.2 + stats.bodyRadius * 2.0, 0xdff6f7, 1.05);
      this.particles.emitRipple(this.playerX, curWaterY + 0.048, this.playerZ, 1.2 + stats.bodyRadius, 0xffffff, 0.65);
    } else if (!this.isSwimming && this.wasSwimming) {
      // Water exit splash droplets & bank ripple
      this.audio.playSplash();
      this.particles.emitBurst(this.playerX, curWaterY + 0.18, this.playerZ, 0xa8e2e8, 10, 3.1, 0.6, 8.8);
      this.particles.emitRipple(this.playerX, curWaterY + 0.045, this.playerZ, 1.75 + stats.bodyRadius, 0xd8f1f4, 0.88);
    }
    this.wasSwimming = this.isSwimming;
    if (this.isSwimming) {
      this.swimWetness = 1.0;
    } else {
      this.swimWetness = Math.max(0, this.swimWetness - dt * 0.075);
    }

    const moveHungerMods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
    const baseFatigueMult = this.isSwimming ? fatigue.swimSpeedMult : fatigue.landSpeedMult;
    let maxSpd = (this.isSwimming ? stats.swimSpeed : stats.baseSpeed) * baseFatigueMult;
    if (wantsSprint) {
      maxSpd = (this.isSwimming ? stats.swimSpeed * 1.4 : stats.sprintSpeed) * moveHungerMods.sprintSpeedMult;
    } else if (activeStealth) {
      maxSpd = stats.stealthSpeed * Math.min(1, baseFatigueMult + 0.12);
    }

    let targetSpeed = 0;
    const driveForward = moveAxes.effectiveForwardDrive;
    if (driveForward > 0.05) {
      targetSpeed = maxSpd * Math.min(1, driveForward);
    } else if (driveForward < -0.05) {
      targetSpeed = -stats.baseSpeed * 0.45 * baseFatigueMult * Math.min(1, -driveForward);
    }

    // Strike lunge burst forward impulse (gated & weakened by stamina fatigue)
    if (this.strikeBufferTimer > 0) {
      this.strikeBufferTimer -= dt;
      if (this.strikeState === 'idle') {
        if (fatigue.canStrike) {
          this.beginStrike(fatigue);
        } else {
          this.strikeBufferTimer = 0;
          this.triggerStaminaBlockedFeedback();
        }
      }
    }

    let strikeAlpha = 0;
    if (this.strikeState !== 'idle') {
      this.strikeTimer -= dt;
      if (this.strikeState === 'windup') {
        strikeAlpha = 0.35;
        if (this.strikeTimer <= 0) {
          this.strikeState = 'active';
          this.strikeTimer = 0.14;
          this.strikeHitApplied = false;
          this.audio.playStrike(stats.stage.canConstrict);
        }
      } else if (this.strikeState === 'active') {
        strikeAlpha = 1.0;
        targetSpeed = Math.max(targetSpeed, stats.sprintSpeed * 1.42 * this.activeStrikeLungeMult);
        if (!this.strikeHitApplied) {
          const effectiveDamage = Math.max(1, Math.round(stats.strikeDamage * this.activeStrikeDamageMult));
          const effectiveRange = stats.strikeRange * (0.85 + 0.15 * this.activeStrikeLungeMult);
          this.resolveStrikeHit(effectiveDamage, effectiveRange, stats.stage.canConstrict);
        }
        if (this.strikeTimer <= 0) {
          this.strikeState = 'recover';
          this.strikeTimer = 0.22 * this.activeStrikeRecoveryMult;
        }
      } else if (this.strikeState === 'recover') {
        const recoverDur = Math.max(0.1, 0.22 * this.activeStrikeRecoveryMult);
        strikeAlpha = Math.max(0, this.strikeTimer / recoverDur) * 0.5;
        if (this.strikeTimer <= 0) {
          this.strikeState = 'idle';
        }
      }
    }

    if (this.constrictTimer > 0) {
      this.constrictTimer -= dt;
      this.isConstricting = this.constrictTimer > 0;
    }

    // Smooth velocity damping
    const accel = 1 - Math.exp(-10 * dt);
    this.currentSpeed += (targetSpeed - this.currentSpeed) * accel;

    // Advance position & resolve obstacle / world rim collisions
    let nx = this.playerX + Math.sin(this.playerYaw) * this.currentSpeed * dt;
    let nz = this.playerZ + Math.cos(this.playerYaw) * this.currentSpeed * dt;

    // Soft natural canyon rim boundary
    const radial = Math.hypot(nx, nz);
    if (radial > PLAYABLE_RADIUS) {
      const clampScale = PLAYABLE_RADIUS / radial;
      nx *= clampScale;
      nz *= clampScale;
    }

    // Smooth circle-sliding obstacle resolution
    const snakeColRadius = stats.bodyRadius + 0.35;
    for (const obs of this.world.obstacles) {
      const dx = nx - obs.x;
      const dz = nz - obs.z;
      const minDist = obs.radius + snakeColRadius;
      const distSq = dx * dx + dz * dz;
      if (distSq < minDist * minDist && distSq > 1e-6) {
        const dist = Math.sqrt(distSq);
        const push = minDist - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      }
    }

    const moved = Math.hypot(nx - this.playerX, nz - this.playerZ);
    this.playerX = nx;
    this.playerZ = nz;
    this.playerY = this.isSwimming
      ? curWaterY - 0.08
      : groundHeightAt(this.playerX, this.playerZ);
    this.distanceTraveled += moved;

    // Detect nearby climbable tree trunks, branches, fallen logs, rocks, ruins, walls, and wooden structures
    // Climbing is strictly opt-in: we only offer a choice prompt and never auto-climb onto any object.
    const climbDetectDist = Math.max(2.25, bodyOffset + 1.85);
    if (!this.isSwimming && this.climbDismountCooldown <= 0) {
      this.detectedClimbContact = detectClimbableSurface(
        this.world.climbables,
        { x: this.playerX, y: this.playerY, z: this.playerZ },
        this.playerYaw,
        bodyOffset,
        climbDetectDist,
      );
    } else {
      this.detectedClimbContact = null;
    }

    // Clear dismissed memory once the player moves away from or switches to another climbable object
    if (
      this.dismissedClimbSurfaceId &&
      (!this.detectedClimbContact || this.detectedClimbContact.surface.id !== this.dismissedClimbSurfaceId)
    ) {
      this.dismissedClimbSurfaceId = null;
    }

    // Subtle curiosity head-lift when an un-dismissed climbable surface is in reach (never auto-latches)
    const offerActive = Boolean(
      this.detectedClimbContact && this.detectedClimbContact.surface.id !== this.dismissedClimbSurfaceId,
    );
    const targetLift =
      offerActive && this.detectedClimbContact
        ? Math.max(0.14, (1 - this.detectedClimbContact.distance / climbDetectDist) * 0.45)
        : 0;
    this.approachLiftAlpha = THREE.MathUtils.damp(this.approachLiftAlpha, targetLift, 10, dt);

    // Check bush / cave / water stealth concealment
    let inCover = this.isSwimming;
    if (!inCover) {
      for (const b of this.world.bushZones) {
        const dx = this.playerX - b.x;
        const dz = this.playerZ - b.z;
        if (dx * dx + dz * dz <= b.radius * b.radius) {
          inCover = true;
          break;
        }
      }
    }
    this.isConcealed = inCover && (activeStealth || this.currentSpeed < stats.baseSpeed * 0.65);

    // Subtle trail particles & expanding water wake ripples when sprinting or swimming
    if (this.isSwimming) {
      const rippleRate = 1.15 + Math.abs(this.currentSpeed) * 0.55;
      this.swimRippleTimer -= dt * rippleRate;
      if (this.swimRippleTimer <= 0) {
        this.swimRippleTimer = 0.28;
        this.particles.emitRipple(
          this.playerX,
          curWaterY + 0.046,
          this.playerZ,
          1.35 + stats.bodyRadius * 2.4 + Math.abs(this.currentSpeed) * 0.14,
          0xdaf4f5,
          0.95,
        );
        if (this.segments.length > 5 && Math.abs(this.currentSpeed) > 1.0) {
          const midSeg = this.segments[Math.min(this.segments.length - 1, 5)];
          if (this.isWaterAt(midSeg.x, midSeg.z)) {
            this.particles.emitRipple(
              midSeg.x,
              curWaterY + 0.044,
              midSeg.z,
              1.05 + stats.bodyRadius * 1.8,
              0xc9ebee,
              0.82,
            );
          }
        }
      }
    }
    if (moved > 0.08 && Math.random() < (wantsSprint ? 0.35 : 0.1)) {
      const pColor = this.isSwimming ? 0xa3dce3 : 0x6f684e;
      this.particles.emitBurst(this.playerX, this.playerY + 0.12, this.playerZ, pColor, 1, 1.8, 0.45, 5.5);
    }

    // Record ground head trail so transitioning onto a climbable surface keeps the tail seamless!
    recordSpineTrailSample(
      this.spineTrail,
      { x: this.playerX, y: this.playerY, z: this.playerZ },
      { x: 0, y: 1, z: 0 },
      { x: Math.sin(this.playerYaw), y: 0, z: Math.cos(this.playerYaw) },
      0.08,
      Math.max(36, stats.segmentCount * stats.segmentSpacing * 1.6),
    );

    // Check if tail is still finishing its slide down from a climb
    const tailStillElevated =
      this.segments.length > 1 &&
      this.segments[this.segments.length - 1].y >
        this.getDynamicSurfaceY(
          this.segments[this.segments.length - 1].x,
          this.segments[this.segments.length - 1].z,
        ) +
          0.35;

    const slitherAmp = Math.min(0.065, Math.abs(this.currentSpeed) * 0.0075);
    if (tailStillElevated) {
      applyClimbingSpineFromTrail(
        this.segments,
        this.spineTrail,
        stats.segmentSpacing,
        this.distanceTraveled * 2.1,
        slitherAmp * 0.8,
      );
    } else {
      advanceSpineSegments(
        this.segments,
        this.playerX,
        this.playerY,
        this.playerZ,
        this.playerYaw,
        stats.segmentSpacing,
        (sx, sz) => (this.isWaterAt(sx, sz) ? curWaterY - 0.08 : groundHeightAt(sx, sz)),
        this.distanceTraveled * 2.1,
        slitherAmp,
      );
      for (const seg of this.segments) {
        seg.nx = 0;
        seg.ny = 1;
        seg.nz = 0;
        seg.tx = Math.sin(seg.yaw);
        seg.ty = 0;
        seg.tz = Math.cos(seg.yaw);
      }
    }

    this.snakeRig.updateGeometry(
      this.segments,
      stats.bodyRadius,
      stats.headScale,
      this.species,
      strikeAlpha,
      this.tongueOut,
      activeStealth || this.isConcealed,
      this.playerHitFlash,
      false,
      this.approachLiftAlpha,
      this.envElapsed,
      Math.max(this.env.surfaceWetness, this.swimWetness),
      this.currentSpeed,
    );

    // Track Biome Discovery
    const biome = getBiomeAt(this.playerX, this.playerZ);
    if (biome !== this.currentBiome) {
      this.currentBiome = biome;
      if (!this.discoveredBiomes.has(biome)) {
        this.discoveredBiomes.add(biome);
        this.audio.playDiscovery();
        this.pushAlert(`Discovered ${BIOME_INFO[biome].name}`, BIOME_INFO[biome].subtitle, 'discovery', 4.8);
        this.grantXp(45, true);
        this.recordAchievementUpdate((s) => {
          if (!s.discoveredBiomes.includes(biome)) {
            s.discoveredBiomes.push(biome);
          }
        });
      }
      this.emitHud(true);
    }

    // Step Tropical Hydration (recharges in water, rainfall, or Sanctuary shade; accelerated by Great Drought)
    const seasonDrainMult = SEASON_SPECS[this.env.season].hydrationDrainMult;
    const inSanctuaryShade = isNearSanctuaryShade(this.playerX, this.playerZ);
    if (this.isSwimming) {
      this.hydration = Math.min(this.maxHydration, this.hydration + 16 * stats.perks.hydrationRegenMult * dt);
    } else if (this.env.rainIntensity > 0.25) {
      this.hydration = Math.min(this.maxHydration, this.hydration + 5.5 * this.env.rainIntensity * dt);
    } else if (inSanctuaryShade) {
      this.hydration = Math.min(this.maxHydration, this.hydration + 3.5 * dt);
    } else {
      const aridFactor =
        this.currentBiome === 'volcanic_caldera'
          ? 1.65
          : this.currentBiome === 'desert'
            ? 1.55
            : this.currentBiome === 'red_canyon'
              ? 1.4
              : this.currentBiome === 'savanna'
                ? 1.2
                : 1.0;
      const desertExtra = aridFactor > 1.0 ? aridFactor * stats.perks.desertDrainMult : 1.0;
      const droughtMult = computeDroughtHydrationMultiplier(
        this.env.droughtIntensity,
        false,
        stats.perks.desertDrainMult,
      );
      const moveExtra = wantsSprint ? 1.7 : moved > 0.01 ? 1.15 : 0.7;
      const achHydrationMult = 1 - this.achievementBonuses.hydrationDrainReductionPct;
      this.hydration = Math.max(
        0,
        this.hydration -
          0.48 * seasonDrainMult * desertExtra * droughtMult * moveExtra * achHydrationMult * dt,
      );
    }

    // Detect upstream river swimming against current for realistic water exertion
    const moveDirSign = this.currentSpeed >= 0 ? 1 : -1;
    this.isSwimmingAgainstCurrent = isSwimmingAgainstRiverCurrent(
      this.playerX,
      this.playerZ,
      Math.sin(this.playerYaw) * moveDirSign,
      Math.cos(this.playerYaw) * moveDirSign,
      this.isSwimming && moved > 0.015,
    );

    // Step Survival Vitals (low hydration slightly slows stamina recovery; hunger caps stamina & exertion burns calories)
    const prevHunger = this.hunger;
    const hydrationStaminaMult = this.hydration < 20 ? 0.65 : 1.0;
    const vitals = stepVitals({
      health: this.health,
      maxHealth: this.maxHealth,
      hunger: this.hunger,
      maxHunger: this.maxHunger,
      stamina: this.stamina,
      maxStamina: this.maxStamina,
      isSprinting: wantsSprint,
      isMoving: moved > 0.01,
      staminaRegenRate: stats.staminaRegen * hydrationStaminaMult,
      isSwimming: this.isSwimming,
      isSwimmingAgainstCurrent: this.isSwimmingAgainstCurrent,
      isStealth: activeStealth,
      isConcealed: this.isConcealed,
      exhaustedTimer: this.exhaustedTimer,
      recoveryDelayTimer: this.recoveryDelayTimer,
      dt,
    });
    this.health = vitals.health;
    const rawHungerLoss = Math.max(0, prevHunger - vitals.hunger);
    this.hunger =
      rawHungerLoss > 0 && this.achievementBonuses.hungerDrainReductionPct > 0
        ? Math.min(prevHunger, vitals.hunger + rawHungerLoss * this.achievementBonuses.hungerDrainReductionPct)
        : vitals.hunger;
    this.stamina = vitals.stamina;
    this.exhaustedTimer = vitals.exhaustedTimer;
    this.recoveryDelayTimer = vitals.recoveryDelayTimer;
    this.sprintLocked = updateSprintLock(this.sprintLocked, this.stamina, vitals.isExhausted);
    this.applyDigestionXp(vitals.digestionXpGain);
    this.checkStarvationAlert(vitals.hungerTier, vitals.effectiveMaxStamina);

    if (vitals.dead) {
      this.triggerPlayerDefeat('Starvation in the wild');
    }
  }

  private applyDigestionXp(xpDelta: number): void {
    if (xpDelta <= 0 || this.level >= 99) return;
    this.digestionXpBuffer += xpDelta;
    if (this.digestionXpBuffer >= 1) {
      const whole = Math.floor(this.digestionXpBuffer);
      this.digestionXpBuffer -= whole;
      this.grantXp(whole);
    }
  }

  private notifyOverfedIfEntered(enteredOverfed: boolean): void {
    if (!enteredOverfed || this.overfedAlertCooldown > 0) return;
    this.overfedAlertCooldown = 14;
    this.pushAlert(
      'Full Belly — Overfed',
      'HP regen +50% & bonus XP while digesting · Sprint -20% · Press [R] to regurgitate',
      'hunt',
      4.0,
    );
  }

  private getStaminaFatigue(): StaminaFatigueModifiers {
    return computeStaminaFatigueModifiers({
      stamina: this.stamina,
      maxStamina: this.maxStamina,
      hunger: this.hunger,
      maxHunger: this.maxHunger,
      isExhausted: this.exhaustedTimer > 0 || this.recoveryDelayTimer > 0,
      sprintLocked: this.sprintLocked,
    });
  }

  private triggerStaminaBlockedFeedback(): void {
    this.staminaBlockedFlashTimer = 0.45;
    this.emitHud(true);
  }

  private checkStarvationAlert(
    hungerTier: HungerTierId,
    effectiveMaxStamina: number,
  ): void {
    const hungerFrac = this.hunger / Math.max(1, this.maxHunger);
    if (hungerTier === 'starving' && !this.starvationWarned) {
      this.starvationWarned = true;
      this.pushAlert(
        'Starving — Low Energy',
        `Stamina capped at ${effectiveMaxStamina} · Hunt prey or raid a nest [E]`,
        'danger',
        4.2,
      );
    } else if (hungerFrac > 0.35 && this.starvationWarned) {
      this.starvationWarned = false;
    }
  }

  private beginStrike(fatigue: StaminaFatigueModifiers): void {
    this.strikeBufferTimer = 0;
    this.strikeState = 'windup';
    this.activeStrikeDamageMult = fatigue.strikeDamageMult;
    this.activeStrikeLungeMult = fatigue.strikeLungeMult;
    this.activeStrikeRecoveryMult = fatigue.strikeRecoveryMult;
    this.strikeTimer = 0.07 * fatigue.strikeRecoveryMult;
    const strikeCost = computeActionEnergyCost('strike', this.hunger, this.maxHunger, this.maxStamina);
    this.stamina = Math.max(0, this.stamina - strikeCost.staminaCost);
    this.hunger = Math.max(0, this.hunger - strikeCost.hungerCost);
    if (this.stamina <= SURVIVAL_CONFIG.stamina.exhaustionTriggerThreshold) {
      this.exhaustedTimer = Math.max(this.exhaustedTimer, SURVIVAL_CONFIG.stamina.exhaustedWindowSec);
    }
    if (this.stamina <= SURVIVAL_CONFIG.stamina.zeroStaminaDelayThreshold) {
      this.recoveryDelayTimer = Math.max(
        this.recoveryDelayTimer,
        SURVIVAL_CONFIG.stamina.zeroStaminaRecoveryDelaySec,
      );
    }
    this.sprintLocked = updateSprintLock(
      this.sprintLocked,
      this.stamina,
      this.exhaustedTimer > 0 || this.recoveryDelayTimer > 0,
    );

    // Gently steer toward locked target if nearby
    if (this.lockedActorId !== null) {
      const target = this.actors.find((a) => a.id === this.lockedActorId && a.state !== 'downed' && a.state !== 'consumed');
      if (target) {
        const dist = Math.hypot(target.x - this.playerX, target.z - this.playerZ);
        if (dist < 10) {
          this.playerYaw = Math.atan2(target.x - this.playerX, target.z - this.playerZ);
        }
      }
    }
  }

  private resolveStrikeHit(baseDamage: number, strikeRange: number, canConstrict: boolean): void {
    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);

    let bestTarget: WildlifeActor | null = null;
    let bestDist = strikeRange + 0.8;

    for (const actor of this.actors) {
      if (actor.state === 'downed' || actor.state === 'consumed') continue;
      const spec = CREATURE_SPECS[actor.kind];
      // Can only strike aerial raptors when they swoop low
      if (spec.aerial && actor.y - this.playerY > 3.5) continue;

      const dx = actor.x - this.playerX;
      const dz = actor.z - this.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist > bestDist) continue;

      const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, dist);
      if (dot < 0.2 && dist > 1.8) continue;

      bestDist = dist;
      bestTarget = actor;
    }

    if (!bestTarget) return;
    this.strikeHitApplied = true;
    this.applyDamageToActor(bestTarget, baseDamage, {
      canConstrict,
      isDropAmbush: false,
      ambushMultiplier: 1.0,
    });
  }

  private applyDamageToActor(
    bestTarget: WildlifeActor,
    rawDamage: number,
    opts: { canConstrict: boolean; isDropAmbush: boolean; ambushMultiplier: number },
  ): void {
    const spec = CREATURE_SPECS[bestTarget.kind];
    const stats = this.getEffectiveStats();
    const sizeCheck = canSnakeEatCreature(
      this.level,
      this.species,
      bestTarget.kind,
      this.getXpFraction(),
    );

    let dmg = rawDamage;
    if (!opts.isDropAmbush && this.isConcealed) {
      dmg = Math.round(
        dmg * (this.species === 'python' ? 2.0 : 1.45) * stats.perks.ambushDamageMult,
      );
    }
    if (opts.canConstrict && (spec.maxHp >= 50 || this.species === 'anaconda')) {
      dmg = Math.round(dmg * 1.25 * stats.perks.constrictDamageMult);
      this.isConstricting = true;
      this.constrictTimer = 0.85;
    }
    // Regular non-boss prey larger than the hatchling resist tiny strikes; Apex Bosses take full challenge damage!
    if (!spec.isBoss && !sizeCheck.canEat) {
      dmg = Math.max(4, Math.round(dmg * 0.35));
    }

    bestTarget.hp -= dmg;
    bestTarget.hitFlash = 1.0;
    if (spec.isPredator) {
      bestTarget.provokedTimer = PREDATION_SCALING_CONFIG.provokedRetaliationSec;
    }

    // Trigger Boss Enraged phase below 50% HP
    if (spec.isBoss && bestTarget.hp > 0 && bestTarget.hp <= bestTarget.maxHp * 0.5 && !bestTarget.enragedTriggered) {
      bestTarget.enragedTriggered = true;
      this.audio.playBossRoar();
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.42);
      this.particles.emitBurst(bestTarget.x, bestTarget.y + 0.9, bestTarget.z, 0xe84a36, 22, 6.2, 0.95, 4.5);
      this.pushAlert(
        `${spec.name} Enraged!`,
        'Apex fury awakened — watch for faster lunges',
        'danger',
      );
    }

    // Knockback impulse (bosses are heavier and resist pushback slightly)
    const kDist = Math.max(0.1, Math.hypot(bestTarget.x - this.playerX, bestTarget.z - this.playerZ));
    const knockForce = spec.isBoss ? 3.2 : 7.5;
    bestTarget.vx = ((bestTarget.x - this.playerX) / kDist) * knockForce;
    bestTarget.vz = ((bestTarget.z - this.playerZ) / kDist) * knockForce;

    const killed = bestTarget.hp <= 0;
    this.hitstopTimer = opts.isDropAmbush ? 0.068 : killed ? 0.055 : 0.032;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + (opts.isDropAmbush ? 0.65 : killed ? 0.55 : 0.3));
    this.audio.playHit(killed || opts.isDropAmbush);
    this.particles.emitBurst(
      bestTarget.x,
      bestTarget.y + 0.5,
      bestTarget.z,
      opts.isDropAmbush ? 0xf2cd6d : killed ? 0xe69f3a : 0xd9c28a,
      opts.isDropAmbush ? 22 : killed ? 18 : 10,
      opts.isDropAmbush ? 6.4 : killed ? 5.6 : 4.0,
      killed || opts.isDropAmbush ? 1.0 : 0.72,
    );

    if (killed) {
      bestTarget.hp = 0;
      bestTarget.state = 'downed';
      bestTarget.downedTimer = 14.0;
      if (this.lockedActorId === bestTarget.id) this.lockedActorId = null;

      if (bestTarget.kind === 'boss_leviathan') {
        this.handleLeviathanDefeated(bestTarget);
      } else if (spec.isBoss && spec.bossBiome) {
        this.handleBossDefeated(bestTarget, spec.bossBiome);
      } else if (!sizeCheck.canEat) {
        this.pushAlert(
          `${spec.name} Too Large to Eat`,
          `Bigger than you · Grow to Level ${sizeCheck.requiredLevel} to swallow`,
          'danger',
        );
      } else if (spec.maxHp <= 35) {
        this.consumeActor(bestTarget);
        if (opts.isDropAmbush) {
          this.pushAlert(
            `Canopy Drop-Ambush! (${opts.ambushMultiplier.toFixed(1)}x)`,
            `${spec.name} struck from above and devoured`,
            'hunt',
          );
        }
      } else {
        this.pushAlert(
          opts.isDropAmbush ? `Canopy Drop-Ambush! (${opts.ambushMultiplier.toFixed(1)}x)` : `${spec.name} Subdued`,
          `${spec.name} felled · Press E nearby to feed`,
          'hunt',
        );
      }
    } else {
      if (opts.isDropAmbush) {
        this.pushAlert(
          `Canopy Drop-Ambush! (${opts.ambushMultiplier.toFixed(1)}x)`,
          `Dealt ${dmg} ambush damage to ${spec.name}`,
          'hunt',
        );
      } else if (!spec.isBoss && !sizeCheck.canEat && this.tooLargeAlertCooldown <= 0) {
        this.tooLargeAlertCooldown = 2.4;
        this.pushAlert(
          'Too Large to Eat',
          `${spec.name} is bigger than you · Eat smaller prey until Level ${sizeCheck.requiredLevel}`,
          'danger',
        );
      }
      if (!spec.isPredator) {
        bestTarget.state = 'flee';
        bestTarget.stateTimer = 4.5;
      }
    }
    this.emitHud(true);
  }

  private handleLeviathanDefeated(bossActor: WildlifeActor): void {
    const spec = CREATURE_SPECS.boss_leviathan;
    bossActor.state = 'consumed';
    bossActor.visual.group.visible = false;
    this.predatorsDefeated += 1;
    this.leviathanDefeated = true;
    this.unlockSkin('celestial_sovereign');
    this.recordAchievementUpdate((s) => {
      s.predatorsDefeated += 1;
      s.leviathanDefeated += 1;
    });

    this.hunger = this.maxHunger;
    this.health = this.maxHealth;
    this.stamina = this.maxStamina;
    this.exhaustedTimer = 0;
    this.sprintLocked = false;
    this.audio.playEvolution();
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.72);
    this.particles.emitBurst(bossActor.x, bossActor.y + 1.2, bossActor.z, 0x62f5c8, 42, 8.2, 1.45, 3.0);

    const bloodBonus = this.env.bloodMoonActive ? 1.5 : 1.0;
    const totalXp = Math.round(spec.xpReward * bloodBonus);

    this.pushAlert(
      'WILD DOMINION CROWNED',
      `The Obsidian Leviathan vanquished · Unlocked "Celestial Sovereign" skin (+${totalXp} XP)`,
      'evolution',
      7.5,
      'The ten wild realms and the Sunken Shrine bow to the Sovereign Serpent.',
    );
    this.grantXp(totalXp, true);
  }

  private awakenObsidianLeviathan(): void {
    if (this.leviathanAwakened) return;
    this.leviathanAwakened = true;
    for (const node of this.world.sanctuaryNodes) {
      node.beamMesh.visible = true;
    }
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.65);
    this.audio.playBossRoar();
    const lev = this.spawnCreatureAt('boss_leviathan', LEVIATHAN_SPAWN.x, LEVIATHAN_SPAWN.z);
    this.particles.emitBurst(lev.x, lev.y + 1.4, lev.z, 0x62f5c8, 36, 7.6, 1.35, 3.2);
    this.queueAlert(
      'THE OBSIDIAN LEVIATHAN AWAKENS',
      'All three Sanctuaries ignite emerald beams · The Primordial Broodmother awaits at the Sunken Temple Shrine',
      'danger',
      7.5,
      'Return to the ancient jungle temple archway (center-north) to claim ultimate dominion.',
    );
  }

  private handleBossDefeated(bossActor: WildlifeActor, biome: BiomeId): void {
    const spec = CREATURE_SPECS[bossActor.kind];
    const bossDef = BIOME_BOSS_BY_BIOME[biome];
    const newlyClaimed = !this.claimedTerritories.has(biome);
    this.claimedTerritories.add(biome);

    const prevDefeats = this.bossDefeatCounts[biome] ?? 0;
    this.bossDefeatCounts[biome] = prevDefeats + 1;

    bossActor.state = 'consumed';
    bossActor.visual.group.visible = false;
    this.predatorsDefeated += 1;
    this.recordAchievementUpdate((s) => {
      s.predatorsDefeated += 1;
      if (!s.claimedTerritories.includes(biome)) {
        s.claimedTerritories.push(biome);
      }
    });

    const scaled = computeAscendedBossStats({
      baseName: spec.name,
      baseMaxHp: spec.maxHp,
      baseDamage: spec.attackDamage,
      baseXp: spec.xpReward,
      defeatCount: bossActor.ascendedTier,
    });
    const bloodBonus = this.env.bloodMoonActive ? 1.5 : 1.0;
    const xpEarned = Math.round(scaled.xpReward * bloodBonus);

    // Update max health immediately if Swamp Titan Coil was just claimed!
    const nextStats = this.getEffectiveStats();
    this.maxHealth = nextStats.maxHealth;
    const bossFeed = computeFeedingHunger(this.hunger, this.maxHunger, spec.hungerRestore);
    this.hunger = bossFeed.hunger;
    this.health = Math.min(this.maxHealth, this.health + spec.healthRestore + (newlyClaimed ? 35 : 0));
    const bossEatMods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
    this.stamina = Math.min(bossEatMods.effectiveMaxStamina, this.maxStamina);
    this.exhaustedTimer = 0;
    this.recoveryDelayTimer = 0;
    this.sprintLocked = updateSprintLock(this.sprintLocked, this.stamina, false);

    this.audio.playEvolution();
    this.particles.emitBurst(bossActor.x, bossActor.y + 0.9, bossActor.z, 0xf2cd6d, 34, 7.2, 1.25, 3.5);

    this.pushAlert(
      newlyClaimed
        ? `Territory Claimed: ${BIOME_INFO[biome].name}`
        : `${scaled.displayName} Vanquished`,
      newlyClaimed
        ? `Unlocked ${bossDef.perkName} (${bossDef.perkSummary}) · +${xpEarned} XP`
        : `+${xpEarned} XP · Next rematch returns even fiercer`,
      'evolution',
      5.5,
    );
    this.grantXp(xpEarned, true);

    // Check if all 5 Biome Territories have been claimed -> awaken The Obsidian Leviathan!
    if (shouldAwakenLeviathan(Array.from(this.claimedTerritories), this.leviathanAwakened)) {
      this.awakenObsidianLeviathan();
    }

    // Boss respawns after 90s as an Ascended / Scarred rematch guardian!
    window.setTimeout(() => {
      if (!this.destroyed) {
        this.respawnActor(bossActor);
      }
    }, 90000);
  }

  private raidNest(nest: BuiltWorld['nests'][number]): void {
    if (nest.raided) return;
    nest.raided = true;
    nest.eggsGroup.visible = false;
    this.nestsRaided += 1;
    this.recordAchievementUpdate((s) => {
      s.nestsRaided += 1;
    });
    const nestFeed = computeFeedingHunger(this.hunger, this.maxHunger, nest.hungerRestore);
    this.hunger = nestFeed.hunger;
    this.health = Math.min(this.maxHealth, this.health + 14);
    const nestEatMods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
    this.stamina = Math.min(nestEatMods.effectiveMaxStamina, this.stamina + 25);
    this.exhaustedTimer *= 0.4;
    this.recoveryDelayTimer = 0;
    this.sprintLocked = updateSprintLock(this.sprintLocked, this.stamina, this.exhaustedTimer > 0);
    this.audio.playEat();
    this.particles.emitBurst(nest.x, nest.y + 0.25, nest.z, 0xe8dfa8, 16, 4.0, 0.85, 5.5);
    const leveledUp = this.grantXp(nest.xpReward);
    if (!leveledUp) {
      if (nestFeed.enteredOverfed) {
        this.notifyOverfedIfEntered(true);
      } else {
        this.pushAlert(`${nest.label} Raided`, `+${nest.xpReward} XP · Eggs devoured`, 'hunt');
      }
    }
  }

  private performInteract(): void {
    // 0. Inspect nearby Ancient Serpent Lore Monolith!
    for (const m of LORE_MONOLITHS) {
      if (this.discoveredRelics.has(m.id)) continue;
      if (Math.hypot(m.x - this.playerX, m.z - this.playerZ) < 4.8) {
        this.discoveredRelics.add(m.id);
        const node = this.world.monolithNodes.find((n) => n.id === m.id);
        if (node) {
          node.runeMat.color.setHex(0xf2cd6d);
          node.runeMat.emissive.setHex(0xe0a944);
          node.runeMat.emissiveIntensity = 1.25;
        }
        this.audio.playMonolithChime();
        this.particles.emitBurst(m.x, groundHeightAt(m.x, m.z) + 2.2, m.z, 0x5ef5e8, 26, 5.2, 1.1, 3.2);
        this.pushAlert(
          `Ancient Relic: ${m.title}`,
          `${m.inscription}`,
          'discovery',
          7.5,
          `Relic ${this.discoveredRelics.size}/${LORE_MONOLITHS.length} recorded in Codex · +${m.xpReward} XP`,
        );
        this.grantXp(m.xpReward, true);
        this.recordAchievementUpdate((s) => {
          if (!s.discoveredRelics.includes(m.id)) {
            s.discoveredRelics.push(m.id);
          }
        });
        this.emitHud(true);
        return;
      }
    }

    // 1. Raid nearby elevated bird nest!
    for (const nest of this.world.nests) {
      if (nest.raided) continue;
      if (Math.hypot(nest.x - this.playerX, nest.y - this.playerY, nest.z - this.playerZ) < 3.5) {
        this.raidNest(nest);
        return;
      }
    }

    // 2. Feed on nearest downed prey carcass
    let nearestDowned: WildlifeActor | null = null;
    let bestDist = 4.6;
    for (const a of this.actors) {
      if (a.state !== 'downed') continue;
      const d = Math.hypot(a.x - this.playerX, a.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        nearestDowned = a;
      }
    }
    if (nearestDowned) {
      const sizeCheck = canSnakeEatCreature(
        this.level,
        this.species,
        nearestDowned.kind,
        this.getXpFraction(),
      );
      if (!sizeCheck.canEat) {
        this.pushAlert(
          'Too Large to Swallow',
          `${CREATURE_SPECS[nearestDowned.kind].name} is bigger than you · Grow to Level ${sizeCheck.requiredLevel}`,
          'danger',
        );
        return;
      }
      this.consumeActor(nearestDowned);
      return;
    }

    // 3. Drink from river/oasis to recover hydration, stamina & slight health
    const curWaterY = this.getCurrentWaterLevel();
    if (!this.climbState && (this.isSwimming || groundHeightAt(this.playerX, this.playerZ) < curWaterY + 0.65)) {
      this.hydration = Math.min(this.maxHydration, this.hydration + 45);
      const drinkMods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
      this.stamina = Math.min(drinkMods.effectiveMaxStamina, this.stamina + 35);
      this.sprintLocked = updateSprintLock(this.sprintLocked, this.stamina, this.exhaustedTimer > 0);
      this.health = Math.min(this.maxHealth, this.health + 8);
      this.audio.playSplash();
      this.particles.emitBurst(this.playerX, curWaterY + 0.2, this.playerZ, 0x8be2e8, 10, 3.0, 0.65);
      this.emitHud(true);
    }
  }

  private consumeActor(actor: WildlifeActor): void {
    const spec = CREATURE_SPECS[actor.kind];
    actor.state = 'consumed';
    actor.visual.group.visible = false;

    const mealFeed = computeFeedingHunger(this.hunger, this.maxHunger, spec.hungerRestore);
    this.hunger = mealFeed.hunger;
    this.health = Math.min(this.maxHealth, this.health + spec.healthRestore);
    const mealMods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
    this.stamina = Math.min(mealMods.effectiveMaxStamina, this.stamina + 20);
    this.exhaustedTimer *= 0.4;
    this.recoveryDelayTimer = 0;
    this.sprintLocked = updateSprintLock(this.sprintLocked, this.stamina, this.exhaustedTimer > 0);
    if (spec.isPredator) {
      this.predatorsDefeated += 1;
      this.recordAchievementUpdate((s) => {
        s.predatorsDefeated += 1;
      });
    } else {
      this.preyHunted += 1;
      this.recordAchievementUpdate((s) => {
        s.preyHunted += 1;
      });
    }

    this.audio.playEat();
    this.particles.emitBurst(actor.x, actor.y + 0.4, actor.z, 0x7be08a, 14, 4.2, 0.85, 5.0);
    const bloodBonus = this.env.bloodMoonActive && spec.isPredator ? 1.5 : 1.0;
    const leveledUp = this.grantXp(Math.round(spec.xpReward * bloodBonus));
    if (!leveledUp) {
      this.notifyOverfedIfEntered(mealFeed.enteredOverfed);
    }

    // Schedule ecosystem respawn far from player so the wild stays alive
    window.setTimeout(() => {
      if (!this.destroyed) {
        this.respawnActor(actor);
      }
    }, actor.kind === 'rival_sibling' ? 45000 : 11000);
  }

  private respawnActor(actor: WildlifeActor): void {
    if (actor.droughtSuppressed) return;
    const spec = CREATURE_SPECS[actor.kind];
    if (spec.isBoss && spec.bossBiome) {
      const defeats = this.bossDefeatCounts[spec.bossBiome] ?? 0;
      const asc = computeAscendedBossStats({
        baseName: spec.name,
        baseMaxHp: spec.maxHp,
        baseDamage: spec.attackDamage,
        baseXp: spec.xpReward,
        defeatCount: defeats,
      });
      actor.ascendedTier = asc.ascendedTier;
      actor.maxHp = asc.maxHp;
      actor.hp = asc.maxHp;
      actor.damageMult = asc.attackDamage / Math.max(1, spec.attackDamage);
      actor.speedMult = asc.speedMult;
      actor.visual.bodyMesh.scale.setScalar(spec.scale * asc.scaleMult);
    } else {
      actor.ascendedTier = 0;
      actor.maxHp = spec.maxHp;
      actor.hp = spec.maxHp;
      actor.damageMult = 1;
      actor.speedMult = 1;
      actor.visual.bodyMesh.scale.setScalar(spec.scale);
    }
    actor.state = 'wander';
    actor.stateTimer = 2.0;
    actor.hitFlash = 0;
    actor.downedTimer = 0;
    actor.enragedTriggered = false;
    actor.roarCooldown = 0;
    actor.visual.bodyMesh.rotation.z = 0;
    actor.visual.group.visible = true;

    // Slight jitter near its biome home, keeping clear of player
    const angle = Math.random() * Math.PI * 2;
    const nx = THREE.MathUtils.clamp(actor.homeX + Math.cos(angle) * 6, -PLAYABLE_RADIUS + 8, PLAYABLE_RADIUS - 8);
    const nz = THREE.MathUtils.clamp(actor.homeZ + Math.sin(angle) * 6, -PLAYABLE_RADIUS + 8, PLAYABLE_RADIUS - 8);
    actor.x = spec.aquatic ? getRiverCenterX(nz) : nx;
    actor.z = nz;
    const curWaterY = this.getCurrentWaterLevel();
    actor.y = spec.aerial
      ? groundHeightAt(actor.x, actor.z) + 9.5
      : spec.aquatic
        ? curWaterY - 0.22
        : this.getDynamicSurfaceY(actor.x, actor.z);
    actor.visual.group.position.set(actor.x, actor.y, actor.z);
  }

  private grantXp(amount: number, queueIfBusy = false): boolean {
    const boostedAmount =
      amount > 0 ? Math.max(1, Math.round(amount * (1 + this.achievementBonuses.xpGainPct))) : amount;
    const res = applyXpGain(this.level, this.xp, boostedAmount);
    this.level = res.level;
    this.xp = res.xp;
    this.xpToNext = res.xpToNext;

    if (this.level > this.bestLevel) {
      this.bestLevel = this.level;
      try {
        localStorage.setItem(STORAGE_BEST_LEVEL, String(this.bestLevel));
      } catch {
        // Ignore storage errors
      }
      this.recordAchievementUpdate((s) => {
        s.bestLevel = Math.max(s.bestLevel, this.bestLevel);
      });
      void this.playables.sendScore(
        computeRunScore({
          level: this.level,
          preyHunted: this.preyHunted,
          predatorsDefeated: this.predatorsDefeated,
          territoriesClaimed: this.claimedTerritories.size,
          survivalSeconds: this.survivalSeconds,
        }),
      );
    }

    if (this.level >= 5 && !this.unlockedSkins.has('sunlit_ochre')) {
      this.unlockSkin('sunlit_ochre');
    }

    // Spawn the scarred Clutch Rival sibling when the serpent reaches Level 4!
    if (this.level >= 4 && !this.rivalSiblingSpawned) {
      this.rivalSiblingSpawned = true;
      this.syncClutchSiblingEggs(this.envElapsed);
      const rx = THREE.MathUtils.clamp(this.playerX + 18, -PLAYABLE_RADIUS + 14, PLAYABLE_RADIUS - 14);
      const rz = THREE.MathUtils.clamp(this.playerZ - 14, -PLAYABLE_RADIUS + 14, PLAYABLE_RADIUS - 14);
      this.spawnCreatureAt('rival_sibling', rx, rz);
      this.queueAlert(
        'Clutch Rival Emerges',
        'A scarred serpent from your clutch now hunts the wilds and contests your prey',
        'danger',
        6.4,
      );
    }

    const statsAfterXp = this.getEffectiveStats();
    this.resizeSpineTo(statsAfterXp.segmentCount, statsAfterXp.segmentSpacing);

    if (res.leveledUp) {
      this.maxHealth = statsAfterXp.maxHealth;
      this.health = Math.min(this.maxHealth, this.health + 28);
      this.audio.playLevelUp();
      this.particles.emitBurst(this.playerX, this.playerY + 0.8, this.playerZ, 0xe8c468, 20, 5.0, 1.0, 4.0);

      const banner = buildLevelCompletionAlert({
        previousLevel: res.previousLevel,
        newLevel: this.level,
        xpToNext: this.xpToNext,
        stageChanged: res.stageChanged,
        newStage: res.newStage,
        species: this.species,
      });
      if (queueIfBusy && this.activeAlert) {
        this.queueAlert(banner.title, banner.subtitle, banner.tone, 7.2, banner.detail);
      } else {
        this.pushAlert(banner.title, banner.subtitle, banner.tone, 7.2, banner.detail);
      }
    }
    this.emitHud(true);
    return res.leveledUp;
  }

  private unlockSkin(skinId: SkinPatternId): void {
    this.unlockedSkins.add(skinId);
    try {
      localStorage.setItem(STORAGE_SKINS, JSON.stringify(Array.from(this.unlockedSkins)));
    } catch {
      // Ignore storage errors
    }
    this.persistPlayablesCloud();
  }

  private updateSanctuaries(): void {
    for (const s of SANCTUARIES) {
      if (this.discoveredSanctuaries.has(s.id)) continue;
      const d = Math.hypot(this.playerX - s.x, this.playerZ - s.z);
      if (d < 5.2) {
        this.discoveredSanctuaries.add(s.id);
        this.unlockSkin(s.rewardSkin);
        this.audio.playDiscovery();
        this.particles.emitBurst(s.x, groundHeightAt(s.x, s.z) + 1.4, s.z, 0x6ef0b4, 24, 5.5, 1.1, 3.0);
        this.pushAlert(
          `Sanctuary Discovered: ${s.name}`,
          `Unlocked "${SKIN_PATTERNS[s.rewardSkin].name}" skin (+${s.xpBonus} XP)`,
          'discovery',
          4.8,
        );
        this.grantXp(s.xpBonus, true);
        this.recordAchievementUpdate((st) => {
          if (!st.discoveredSanctuaries.includes(s.id)) {
            st.discoveredSanctuaries.push(s.id);
          }
        });
      }
    }
  }

  private updateWildlife(dt: number): void {
    const stats = this.getEffectiveStats();
    const curWaterY = this.getCurrentWaterLevel();
    const nocturnal = this.env.nocturnalFactor;
    const baseStealthMult =
      (this.isConcealed ? 0.34 : this.isStealth ? 0.62 : 1.0) *
      stats.stealthDetectionMult *
      this.env.visibilityMult;

    // Crowd attack token limit (max 2 concurrent predator attacks)
    let activePredatorAttacks = 0;
    for (const a of this.actors) {
      if (a.state === 'windup' || a.state === 'attack') activePredatorAttacks++;
    }

    for (const a of this.actors) {
      if (a.state === 'consumed') continue;
      const spec = CREATURE_SPECS[a.kind];

      // Decay hit flash & blend Scent/Heat-Vision thermal glow cleanly
      if (a.hitFlash > 0) {
        a.hitFlash = Math.max(0, a.hitFlash - dt * 5.0);
      }
      if (a.roarCooldown > 0) {
        a.roarCooldown = Math.max(0, a.roarCooldown - dt);
      }
      const scentDist = Math.hypot(this.playerX - a.x, this.playerZ - a.z);
      const scentGlow =
        this.scentVision.intensity > 0.01 && scentDist < SCENT_VISION_CONFIG.revealRadius
          ? this.scentVision.intensity * Math.max(0.25, 1 - scentDist / SCENT_VISION_CONFIG.revealRadius)
          : 0;
      const thermalR = spec.isBoss ? 1.05 : spec.isPredator ? 0.95 : 0.85;
      const thermalG = spec.isBoss ? 0.32 : spec.isPredator ? 0.28 : 0.66;
      const thermalB = spec.isBoss ? 0.14 : spec.isPredator ? 0.08 : 0.14;
      for (let i = 0; i < a.visual.flashMaterials.length; i++) {
        const mat = a.visual.flashMaterials[i];
        const base = a.visual.baseEmissives[i];
        mat.emissive.setRGB(
          base.r + a.hitFlash * 0.85 + scentGlow * thermalR * 0.72,
          base.g + a.hitFlash * 0.5 + scentGlow * thermalG * 0.68,
          base.b + a.hitFlash * 0.4 + scentGlow * thermalB * 0.45,
        );
      }

      // KO topple & edible carcass window
      if (a.state === 'downed') {
        a.downedTimer -= dt;
        a.visual.telegraphRing.visible = false;
        a.visual.bodyMesh.rotation.z = THREE.MathUtils.damp(a.visual.bodyMesh.rotation.z, Math.PI * 0.48, 8, dt);
        a.vx *= Math.exp(-8 * dt);
        a.vz *= Math.exp(-8 * dt);
        a.x += a.vx * dt;
        a.z += a.vz * dt;
        a.y = this.getDynamicSurfaceY(a.x, a.z);
        a.visual.group.position.set(a.x, a.y, a.z);

        // Auto-consume if slithering right over an edible carcass (strictly size-gated)
        if (Math.hypot(a.x - this.playerX, a.z - this.playerZ) < 2.0) {
          const sizeCheck = canSnakeEatCreature(this.level, this.species, a.kind, this.getXpFraction());
          if (sizeCheck.canEat) {
            this.consumeActor(a);
            continue;
          } else if (this.tooLargeAlertCooldown <= 0) {
            this.tooLargeAlertCooldown = 2.6;
            this.pushAlert(
              'Too Large to Eat',
              `${spec.name} is bigger than you · Grow to Level ${sizeCheck.requiredLevel}`,
              'danger',
            );
          }
        }
        if (a.downedTimer <= 0) {
          a.state = 'consumed';
          a.visual.group.visible = false;
          window.setTimeout(() => {
            if (!this.destroyed) this.respawnActor(a);
          }, 9000);
        }
        continue;
      }

      const dxToPlayer = this.playerX - a.x;
      const dzToPlayer = this.playerZ - a.z;
      const distToPlayer = Math.hypot(dxToPlayer, dzToPlayer);
      // Nocturnal hunters (crocodiles, rival snakes, bosses) grow bolder at night & surge during Blood Moon!
      const isNocturnalSpecies =
        a.kind === 'crocodile' ||
        a.kind === 'rival_snake' ||
        a.kind === 'rival_sibling' ||
        a.kind === 'frog' ||
        spec.isBoss;
      const bloodMoonFrenzy = this.env.bloodMoonActive && spec.isPredator ? 1.18 : 1.0;
      const circadianAlertMult =
        (isNocturnalSpecies ? 1.0 + nocturnal * 0.28 : 1.0 - nocturnal * 0.32) *
        (this.env.bloodMoonActive && spec.isPredator ? 1.25 : 1.0);
      const circadianSpeedMult =
        (isNocturnalSpecies ? 1.0 + nocturnal * 0.16 : 1.0 - nocturnal * 0.42) *
        bloodMoonFrenzy *
        a.speedMult;
      const effectiveDetect = spec.detectRadius * baseStealthMult * circadianAlertMult;

      // Telegraph ring default hidden
      let showTelegraph = false;

      const playerClimbKind = this.climbState ? this.climbState.kind : null;
      const playerElevAboveGround = Math.max(
        0,
        this.playerY - groundHeightAt(this.playerX, this.playerZ),
      );
      const prevX = a.x;
      const prevZ = a.z;

      if (!spec.isPredator) {
        // --- PREY BEHAVIORS ---
        const boundary = CREATURE_BOUNDARIES[a.kind];
        if (distToPlayer < effectiveDetect) {
          a.state = 'flee';
          a.stateTimer = 2.6;
        }

        if (a.state === 'flee') {
          a.stateTimer -= dt;
          const fleeYaw = Math.atan2(-dxToPlayer, -dzToPlayer) + Math.sin(a.animPhase * 1.4) * 0.45;
          a.yaw = lerpAngle(a.yaw, fleeYaw, 1 - Math.exp(-7 * dt));
          const spd = spec.fleeSpeed;
          a.vx = THREE.MathUtils.lerp(a.vx, Math.sin(a.yaw) * spd, 1 - Math.exp(-8 * dt));
          a.vz = THREE.MathUtils.lerp(a.vz, Math.cos(a.yaw) * spd, 1 - Math.exp(-8 * dt));
          if (a.stateTimer <= 0 && distToPlayer > spec.detectRadius * 1.3) {
            a.state = 'wander';
            a.stateTimer = 2.5;
          }
        } else {
          a.stateTimer -= dt;
          const migrating =
            this.worldEvent.activeEvent === 'great_migration' &&
            (a.kind === 'deer' || a.kind === 'rabbit');
          const droughtCrowding =
            this.env.droughtIntensity > 0.25 && shouldCrowdWaterRefuge(a.kind);
          const nearestRefuge = droughtCrowding ? getNearestWaterRefuge(a.x, a.z) : null;
          let atWateringHole = false;

          if (droughtCrowding && nearestRefuge) {
            const targetRing = spec.aquatic ? 5.5 : nearestRefuge.refuge.radius + 3.5;
            if (nearestRefuge.distance > targetRing) {
              const toWaterYaw = Math.atan2(
                nearestRefuge.refuge.x - a.x,
                nearestRefuge.refuge.z - a.z,
              );
              a.yaw = lerpAngle(a.yaw, toWaterYaw, 1 - Math.exp(-3.2 * dt));
            } else {
              atWateringHole = true;
              if (a.stateTimer <= 0) {
                a.stateTimer = 2.0 + Math.random() * 2.8;
                a.yaw += (Math.random() - 0.5) * 2.2;
              }
            }
          } else if (migrating) {
            const targetRiverX = getRiverCenterX(a.z - 8);
            const migYaw = Math.atan2(targetRiverX - a.x, -8);
            a.yaw = lerpAngle(a.yaw, migYaw, 1 - Math.exp(-3.5 * dt));
          } else if (a.stateTimer <= 0) {
            a.stateTimer = 2.2 + Math.random() * 3.0;
            const toHomeX = a.homeX - a.x;
            const toHomeZ = a.homeZ - a.z;
            if (Math.hypot(toHomeX, toHomeZ) > boundary.maxRoamRadius * 0.85) {
              a.yaw = Math.atan2(toHomeX, toHomeZ) + (Math.random() - 0.5) * 0.7;
            } else {
              a.yaw += (Math.random() - 0.5) * 2.4;
            }
          }
          const restingAtNight =
            !migrating && !droughtCrowding && !isNocturnalSpecies && nocturnal > 0.65 && a.stateTimer < 2.2;
          const drinkingPause = atWateringHole && a.stateTimer < 1.3;
          const wanderSpd =
            restingAtNight || drinkingPause || (!migrating && !droughtCrowding && spec.policy === 'prey_graze' && a.stateTimer < 1.1)
              ? 0
              : spec.speed * (migrating || (droughtCrowding && !atWateringHole) ? 0.92 : 0.55) * circadianSpeedMult;
          a.vx = THREE.MathUtils.lerp(a.vx, Math.sin(a.yaw) * wanderSpd, 1 - Math.exp(-5 * dt));
          a.vz = THREE.MathUtils.lerp(a.vz, Math.cos(a.yaw) * wanderSpd, 1 - Math.exp(-5 * dt));
        }

        // Apply motion & enforce per-creature habitat, water, tree, and wall boundaries
        a.x += a.vx * dt;
        a.z += a.vz * dt;

        const preyRefuge =
          this.env.droughtIntensity > 0.25 && shouldCrowdWaterRefuge(a.kind)
            ? getNearestWaterRefuge(a.x, a.z).refuge
            : null;
        const bounded = enforceCreatureMovementBoundaries({
          creatureKind: a.kind,
          prevX,
          prevZ,
          x: a.x,
          z: a.z,
          yaw: a.yaw,
          homeX: preyRefuge ? preyRefuge.x : a.homeX,
          homeZ: preyRefuge ? preyRefuge.z : a.homeZ,
          waterLevel: curWaterY,
          obstacles: this.world.obstacles,
          climbables: this.world.climbables,
        });
        a.x = bounded.x;
        a.z = bounded.z;
        a.yaw = bounded.yaw;

        if (spec.aquatic) {
          a.y = curWaterY - 0.22;
        } else {
          const baseY = this.getDynamicSurfaceY(a.x, a.z);
          if (spec.policy === 'prey_hop') {
            const spd = Math.hypot(a.vx, a.vz);
            const hopAmp = a.kind === 'cricket' ? 0.34 : 0.55;
            a.hopHeight = spd > 0.4 ? Math.abs(Math.sin(a.animPhase * 2.2)) * hopAmp : 0;
          } else {
            a.hopHeight = 0;
          }
          a.y = baseY + a.hopHeight;
        }
      } else {
        // --- PREDATOR & RIVAL BEHAVIORS (respecting per-creature climb, vertical reach, size scaling & intimidation!) ---
        const openingGrace = this.survivalSeconds < 12;
        if (a.provokedTimer > 0) a.provokedTimer = Math.max(0, a.provokedTimer - dt);
        const bossEnragedMult =
          (spec.isBoss && a.enragedTriggered ? 1.28 : 1.0) * bloodMoonFrenzy * a.speedMult;
        const playerSnakeSize = this.getNormalizedSnakeSize();
        const threat = evaluatePredatorThreat({
          kind: a.kind,
          baseAttackDamage: spec.attackDamage,
          snakeSize: playerSnakeSize,
          ascendedTier: a.ascendedTier,
          isBoss: Boolean(spec.isBoss),
          extraDamageMult: a.damageMult * (this.env.bloodMoonActive ? 1.15 : 1.0),
          bloodMoonActive: this.env.bloodMoonActive,
          isProvoked: a.provokedTimer > 0,
          fallbackBodySize: spec.bodySize,
        });
        const boundary = CREATURE_BOUNDARIES[a.kind];
        const reach = evaluateCreatureAttackReachability({
          creatureKind: a.kind,
          creatureX: a.x,
          creatureY: a.y,
          creatureZ: a.z,
          attackRange: spec.attackRange,
          targetX: this.playerX,
          targetY: this.playerY,
          targetZ: this.playerZ,
          targetIsClimbing: Boolean(this.climbState),
          targetClimbSurfaceKind: playerClimbKind,
          targetElevationAboveGround: playerElevAboveGround,
          obstacles: this.world.obstacles,
          climbables: this.world.climbables,
        });

        if (spec.policy === 'predator_swoop') {
          // HIGHLAND EAGLE & GOLDEN CANYON HAWK: Aerial predator that swoops on smaller prey,
          // but stays aloft cautiously when intimidated by an oversized giant serpent (unless provoked/Blood Moon).
          const groundY = groundHeightAt(a.x, a.z);
          if (a.state === 'wander') {
            a.orbitAngle += dt * 0.55 * bossEnragedMult;
            a.x = a.homeX + Math.cos(a.orbitAngle) * 16;
            a.z = a.homeZ + Math.sin(a.orbitAngle) * 16;
            a.yaw = Math.atan2(-Math.sin(a.orbitAngle), Math.cos(a.orbitAngle));
            const waryAlt = threat.isIntimidated && distToPlayer < effectiveDetect ? 13.5 : 10.5;
            a.y = THREE.MathUtils.damp(a.y, groundY + waryAlt, 3, dt);

            if (
              !openingGrace &&
              !threat.isIntimidated &&
              threat.canPerformFullAttack &&
              !this.isConcealed &&
              reach.canReachPerch &&
              distToPlayer < effectiveDetect &&
              activePredatorAttacks < 2
            ) {
              a.state = 'windup';
              a.stateTimer = 0.65 / bossEnragedMult;
              a.targetX = this.playerX;
              a.targetZ = this.playerZ;
              activePredatorAttacks++;
              if (spec.isBoss && a.roarCooldown <= 0) {
                a.roarCooldown = 9.0;
                this.audio.playBossRoar();
              } else {
                this.audio.playPredatorTelegraph(true);
              }
            }
          } else if (a.state === 'windup') {
            if (threat.isIntimidated) {
              a.state = 'wander';
              a.stateTimer = 1.6;
            } else {
              showTelegraph = true;
              a.stateTimer -= dt;
              a.targetX = THREE.MathUtils.lerp(a.targetX, this.playerX, dt * 3 * bossEnragedMult);
              a.targetZ = THREE.MathUtils.lerp(a.targetZ, this.playerZ, dt * 3 * bossEnragedMult);
              a.yaw = Math.atan2(a.targetX - a.x, a.targetZ - a.z);
              a.y = THREE.MathUtils.damp(a.y, Math.max(groundY + 7.2, this.playerY + 4.8), 4, dt);
              if (a.stateTimer <= 0) {
                a.state = 'attack';
                a.stateTimer = 0.75;
              }
            }
          } else if (a.state === 'attack') {
            showTelegraph = true;
            a.stateTimer -= dt;
            const dx = a.targetX - a.x;
            const dz = a.targetZ - a.z;
            const d = Math.hypot(dx, dz) || 1;
            a.x += (dx / d) * spec.fleeSpeed * bossEnragedMult * dt;
            a.z += (dz / d) * spec.fleeSpeed * bossEnragedMult * dt;
            a.yaw = Math.atan2(dx, dz);
            // Swoop down to either ground level or an elevated tree/wall perch if the snake is climbing!
            const swoopTargetY = Math.max(groundHeightAt(a.x, a.z) + 0.9, this.playerY + 0.35);
            a.y = THREE.MathUtils.damp(a.y, swoopTargetY, 9, dt);

            const strikeReach = evaluateCreatureAttackReachability({
              creatureKind: a.kind,
              creatureX: a.x,
              creatureY: a.y,
              creatureZ: a.z,
              attackRange: spec.attackRange,
              targetX: this.playerX,
              targetY: this.playerY,
              targetZ: this.playerZ,
              targetIsClimbing: Boolean(this.climbState),
              targetClimbSurfaceKind: playerClimbKind,
              targetElevationAboveGround: playerElevAboveGround,
            });
            if (strikeReach.canAttackNow) {
              this.applyPredatorHit(a, spec, threat, 'ambush');
              a.state = 'recover';
              a.stateTimer = 2.8 / bossEnragedMult;
            } else if (a.stateTimer <= 0 || d < 1.5) {
              a.state = 'recover';
              a.stateTimer = 2.6 / bossEnragedMult;
            }
          } else {
            a.stateTimer -= dt;
            a.x += Math.sin(a.yaw) * spec.speed * dt;
            a.z += Math.cos(a.yaw) * spec.speed * dt;
            a.y = THREE.MathUtils.damp(a.y, groundHeightAt(a.x, a.z) + 10.5, 2.5, dt);
            if (a.stateTimer <= 0) a.state = 'wander';
          }
        } else {
          // GROUND / SEMI-AQUATIC PREDATORS & BOSSES (Ancient River Caiman, Crocodile, Jaguar, Titan Boa, Cobra, Viper)
          const predCrowding =
            this.env.droughtIntensity > 0.25 && shouldCrowdWaterRefuge(a.kind);
          const predRefuge = predCrowding ? getNearestWaterRefuge(a.x, a.z) : null;
          if (a.state === 'wander') {
            a.stateTimer -= dt;
            if (predCrowding && predRefuge && predRefuge.distance > predRefuge.refuge.radius + 9) {
              const stalkYaw = Math.atan2(
                predRefuge.refuge.x - a.x,
                predRefuge.refuge.z - a.z,
              );
              a.yaw = lerpAngle(a.yaw, stalkYaw, 1 - Math.exp(-3.0 * dt));
            } else if (a.stateTimer <= 0) {
              a.stateTimer = 2.2 + Math.random() * 2.5;
              const anchorX = predRefuge ? predRefuge.refuge.x : a.homeX;
              const anchorZ = predRefuge ? predRefuge.refuge.z : a.homeZ;
              const toAnchor = Math.hypot(anchorX - a.x, anchorZ - a.z);
              const roamLimit = predRefuge ? predRefuge.refuge.radius + 10 : boundary.maxRoamRadius * 0.85;
              a.yaw =
                toAnchor > roamLimit
                  ? Math.atan2(anchorX - a.x, anchorZ - a.z)
                  : a.yaw + (Math.random() - 0.5) * 2.0;
            }
            const patrolSpd = spec.speed * (predCrowding ? 0.68 : 0.55);
            a.vx = Math.sin(a.yaw) * patrolSpd;
            a.vz = Math.cos(a.yaw) * patrolSpd;
            a.x += a.vx * dt;
            a.z += a.vz * dt;

            if (!openingGrace && distToPlayer < effectiveDetect) {
              if (threat.isIntimidated) {
                // Outclassed smaller ground predator retreats / keeps wary distance from a giant snake
                const awayYaw = Math.atan2(-dxToPlayer, -dzToPlayer);
                a.yaw = lerpAngle(a.yaw, awayYaw, 1 - Math.exp(-7 * dt));
                const retreatSpd = spec.speed * 0.92;
                a.vx = Math.sin(a.yaw) * retreatSpd;
                a.vz = Math.cos(a.yaw) * retreatSpd;
                a.x += a.vx * dt;
                a.z += a.vz * dt;
              } else if (!reach.canReachPerch) {
                // Snake is safely on a tree, wall, or high perch this predator cannot climb:
                // Pace restlessly outside the base instead of attacking or clipping through the structure!
                const standoff = spec.attackRange + 1.5;
                const desiredYaw =
                  distToPlayer > standoff
                    ? Math.atan2(dxToPlayer, dzToPlayer)
                    : Math.atan2(dxToPlayer, dzToPlayer) + Math.PI * 0.55;
                a.yaw = lerpAngle(a.yaw, desiredYaw, 1 - Math.exp(-5 * dt));
                const paceSpd = spec.speed * 0.48;
                a.vx = Math.sin(a.yaw) * paceSpd;
                a.vz = Math.cos(a.yaw) * paceSpd;
                a.x += a.vx * dt;
                a.z += a.vz * dt;
              } else if (activePredatorAttacks < 2) {
                const chaseYaw =
                  spec.policy === 'rival_flank' && distToPlayer > 5.5
                    ? Math.atan2(dxToPlayer, dzToPlayer) + 0.45
                    : Math.atan2(dxToPlayer, dzToPlayer);
                a.yaw = lerpAngle(a.yaw, chaseYaw, 1 - Math.exp(-6 * dt));
                a.x += Math.sin(a.yaw) * spec.speed * bossEnragedMult * dt;
                a.z += Math.cos(a.yaw) * spec.speed * bossEnragedMult * dt;

                if (distToPlayer < spec.attackRange + 3.2) {
                  a.state = 'windup';
                  a.stateTimer = 0.55 / bossEnragedMult;
                  a.targetX = this.playerX;
                  a.targetZ = this.playerZ;
                  activePredatorAttacks++;
                  if (spec.isBoss && a.roarCooldown <= 0) {
                    a.roarCooldown = 8.5;
                    this.audio.playBossRoar();
                  } else {
                    this.audio.playPredatorTelegraph(false);
                  }
                }
              }
            }
          } else if (a.state === 'windup') {
            if (!reach.canReachPerch || threat.isIntimidated) {
              // Player climbed onto an unreachable perch or intimidated the predator -> abort attack!
              a.state = 'wander';
              a.stateTimer = 1.1;
              if (a.visual.jaw) a.visual.jaw.rotation.x = 0;
            } else {
              showTelegraph = true;
              a.stateTimer -= dt;
              a.yaw = lerpAngle(a.yaw, Math.atan2(dxToPlayer, dzToPlayer), 1 - Math.exp(-10 * dt));
              if (a.visual.jaw) a.visual.jaw.rotation.x = 0.55;
              if (a.stateTimer <= 0) {
                a.state = 'attack';
                a.stateTimer = 0.42;
                const lungeMult = threat.canExecuteTakedown ? 1.2 : threat.canPerformFullAttack ? 1.15 : 0.92;
                a.vx = Math.sin(a.yaw) * spec.fleeSpeed * lungeMult * bossEnragedMult;
                a.vz = Math.cos(a.yaw) * spec.fleeSpeed * lungeMult * bossEnragedMult;
              }
            }
          } else if (a.state === 'attack') {
            showTelegraph = true;
            a.stateTimer -= dt;
            a.x += a.vx * dt;
            a.z += a.vz * dt;

            // Enforce solid tree/wall/habitat boundaries BEFORE checking whether the bite lands
            const boundedAttack = enforceCreatureMovementBoundaries({
              creatureKind: a.kind,
              prevX,
              prevZ,
              x: a.x,
              z: a.z,
              yaw: a.yaw,
              homeX: a.homeX,
              homeZ: a.homeZ,
              waterLevel: curWaterY,
              obstacles: this.world.obstacles,
              climbables: this.world.climbables,
            });
            a.x = boundedAttack.x;
            a.z = boundedAttack.z;

            const impactReach = evaluateCreatureAttackReachability({
              creatureKind: a.kind,
              creatureX: a.x,
              creatureY: a.y,
              creatureZ: a.z,
              attackRange: spec.attackRange,
              targetX: this.playerX,
              targetY: this.playerY,
              targetZ: this.playerZ,
              targetIsClimbing: Boolean(this.climbState),
              targetClimbSurfaceKind: playerClimbKind,
              targetElevationAboveGround: playerElevAboveGround,
              obstacles: this.world.obstacles,
              climbables: this.world.climbables,
            });

            if (impactReach.canAttackNow) {
              this.applyPredatorHit(a, spec, threat, 'strike');
              a.state = 'recover';
              a.stateTimer = 1.6 / bossEnragedMult;
            } else if (!impactReach.canReachPerch || boundedAttack.hitBoundary || a.stateTimer <= 0) {
              a.state = 'recover';
              a.stateTimer = 1.3 / bossEnragedMult;
            }
          } else {
            a.stateTimer -= dt;
            if (a.visual.jaw) a.visual.jaw.rotation.x = 0;
            if (a.stateTimer <= 0) a.state = 'wander';
          }

          const boundedGround = enforceCreatureMovementBoundaries({
            creatureKind: a.kind,
            prevX,
            prevZ,
            x: a.x,
            z: a.z,
            yaw: a.yaw,
            homeX: predRefuge ? predRefuge.refuge.x : a.homeX,
            homeZ: predRefuge ? predRefuge.refuge.z : a.homeZ,
            waterLevel: curWaterY,
            obstacles: this.world.obstacles,
            climbables: this.world.climbables,
          });
          a.x = boundedGround.x;
          a.z = boundedGround.z;
          a.yaw = boundedGround.yaw;
          a.y = this.getDynamicSurfaceY(a.x, a.z);
        }
      }

      // Periodically leave invisible scent trail drops behind living wildlife (revealed when Scent Vision activates!)
      const speedNow = Math.hypot(a.vx, a.vz);
      a.scentDropTimer -= dt;
      if (a.scentDropTimer <= 0 && distToPlayer < SCENT_VISION_CONFIG.revealRadius + 10) {
        a.scentDropTimer = spec.isBoss ? 0.42 : speedNow > 0.6 ? 0.55 : 1.15;
        this.scentTrails.recordDrop(
          a.x,
          a.y,
          a.z,
          this.getActorScentTone(a),
          spec.isBoss ? 11.5 : 8.5,
          spec.isBoss ? 1.35 : spec.isPredator ? 1.02 : spec.bodySize < 0.4 ? 0.52 : 0.78,
        );
      }

      // Sync creature transform & gait animation to distance traveled
      const bossEnrageAnim = spec.isBoss && a.enragedTriggered ? 1.28 : 1.0;
      a.animPhase += dt * (2.5 + speedNow * 1.4) * bossEnrageAnim;
      a.visual.group.position.set(a.x, a.y, a.z);
      a.visual.group.rotation.y = a.yaw;

      // Ground shadow stays flush on ground even when eagle flies or frog hops
      const gnd = this.getDynamicSurfaceY(a.x, a.z);
      a.visual.shadowMesh.position.y = gnd - a.y + 0.035;

      // Subtle golden/crimson/emerald ancestral aura ring under Biome Apex Bosses, Leviathan, and Clutch Rival
      if (a.visual.bossAuraRing) {
        a.visual.bossAuraRing.position.y = gnd - a.y + 0.055;
        const auraMat = a.visual.bossAuraRing.material as THREE.MeshBasicMaterial;
        const pulse = 1.0 + Math.sin(this.envElapsed * (a.enragedTriggered ? 5.5 : 2.6)) * 0.09;
        a.visual.bossAuraRing.scale.setScalar(
          spec.scale * (a.kind === 'boss_leviathan' ? 1.48 : 1.32) * pulse,
        );
        auraMat.color.setHex(
          a.kind === 'boss_leviathan'
            ? a.enragedTriggered
              ? 0xff4d6d
              : 0x56f0c4
            : a.kind === 'rival_sibling'
              ? 0xf08c3a
              : a.enragedTriggered || a.ascendedTier > 0
                ? 0xe84a36
                : 0xe6b84c,
        );
        auraMat.opacity = a.enragedTriggered || a.ascendedTier > 0 ? 0.62 : 0.42;
      }

      // Subtle expanding water ripples around swimming/wading wildlife near the player
      if (
        !spec.aerial &&
        distToPlayer < 46 &&
        speedNow > 0.35 &&
        this.isWaterAt(a.x, a.z) &&
        Math.random() < dt * (spec.aquatic ? 1.8 : 2.6)
      ) {
        this.particles.emitRipple(a.x, curWaterY + 0.044, a.z, 0.85 + spec.scale * 0.9, 0xcdebee, 0.85);
      }

      // Telegraph ring visual
      a.visual.telegraphRing.visible = showTelegraph;
      if (showTelegraph) {
        a.visual.telegraphRing.position.y = gnd - a.y + 0.07;
        const mat = a.visual.telegraphRing.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.65;
        const pulse = 1.0 + Math.sin(performance.now() * 0.022) * 0.14;
        a.visual.telegraphRing.scale.setScalar(spec.scale * 1.55 * pulse);
      }

      // Gait limbs / wings / tail animation
      a.visual.limbs.forEach((limb, idx) => {
        limb.rotation.x = Math.sin(a.animPhase + idx * Math.PI) * (speedNow > 0.3 ? 0.5 : 0.05);
      });
      a.visual.wings.forEach((wing, idx) => {
        const s = idx === 0 ? -1 : 1;
        wing.rotation.z = s * Math.sin(a.animPhase * 1.6) * (spec.aerial ? 0.42 : speedNow > 2 ? 0.6 : 0.08);
      });
      if (a.visual.tail) {
        a.visual.tail.rotation.y = Math.sin(a.animPhase * 1.4) * 0.28;
      }
    }

    // Emergent World Ecosystem: Clutch Rival hunts nearby prey & Predator Turf War clashes
    this.turfWarTimer -= dt;
    if (this.turfWarTimer <= 0) {
      this.turfWarTimer = 1.45;
      // 1. Clutch Rival opportunistically hunts nearby small prey
      const rival = this.actors.find(
        (x) => x.kind === 'rival_sibling' && x.state === 'wander',
      );
      if (rival) {
        for (const p of this.actors) {
          if (p.state !== 'wander' && p.state !== 'flee') continue;
          const pSpec = CREATURE_SPECS[p.kind];
          if (pSpec.isPredator || pSpec.maxHp > 55) continue;
          const d = Math.hypot(p.x - rival.x, p.z - rival.z);
          if (d < 8.5) {
            rival.yaw = Math.atan2(p.x - rival.x, p.z - rival.z);
            if (d < 3.4) {
              p.hp -= 24;
              p.hitFlash = 1;
              if (p.hp <= 0) {
                p.hp = 0;
                p.state = 'downed';
                p.downedTimer = 12;
              }
            }
            break;
          }
        }
      }

      // 2. Predator Turf War: non-boss ground predators clash when near each other!
      if (this.worldEvent.activeEvent === 'predator_turf_war') {
        const fighters = this.actors.filter(
          (x) =>
            (x.state === 'wander' || x.state === 'recover') &&
            CREATURE_SPECS[x.kind].isPredator &&
            !CREATURE_SPECS[x.kind].isBoss &&
            !CREATURE_SPECS[x.kind].aerial,
        );
        for (let i = 0; i < fighters.length; i++) {
          for (let j = i + 1; j < fighters.length; j++) {
            const a = fighters[i];
            const b = fighters[j];
            if (a.kind === b.kind) continue;
            const d = Math.hypot(a.x - b.x, a.z - b.z);
            if (d < 14) {
              a.yaw = Math.atan2(b.x - a.x, b.z - a.z);
              b.yaw = Math.atan2(a.x - b.x, a.z - b.z);
              if (d < 4.5) {
                const dmgA = Math.round(CREATURE_SPECS[a.kind].attackDamage * 0.45);
                const dmgB = Math.round(CREATURE_SPECS[b.kind].attackDamage * 0.45);
                b.hp = Math.max(8, b.hp - dmgA);
                a.hp = Math.max(8, a.hp - dmgB);
                a.hitFlash = 0.8;
                b.hitFlash = 0.8;
                this.particles.emitBurst((a.x + b.x) * 0.5, a.y + 0.5, (a.z + b.z) * 0.5, 0xd9a86c, 8, 3.6, 0.7);
              }
              break;
            }
          }
        }
      }
    }
  }

  private damagePlayer(amount: number, cause: string): void {
    if (this.phase !== 'playing' || this.defeatBeatTimer > 0) return;
    this.health = Math.max(0, this.health - amount);
    this.playerHitFlash = 1.0;
    this.hitstopTimer = 0.048;
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.68);
    this.audio.playHurt();
    this.particles.emitBurst(this.playerX, this.playerY + 0.5, this.playerZ, 0xd9483b, 14, 5.2, 0.85);
    if (this.health <= 0) {
      this.triggerPlayerDefeat(cause);
    } else if (
      shouldAutoRegurgitateOnHit(this.hunger, this.maxHunger, amount, this.health, this.maxHealth)
    ) {
      // Heavy predator hit while Overfed triggers automatic panic regurgitation to restore escape speed!
      this.triggerRegurgitate(true);
    }
    this.emitHud(true);
  }

  private triggerPlayerDefeat(cause: string): void {
    if (this.defeatBeatTimer > 0 || this.phase === 'gameover') return;
    this.pendingDeathCause = cause;
    this.defeatBeatTimer = 0.55;
    this.cameraTrauma = 0.85;
    this.audio.playHurt();
  }

  private finalizeGameOver(): void {
    const stage = getGrowthStageForLevel(this.level);
    this.runSummary = {
      level: this.level,
      stageLabel: stage.label,
      speciesName: SPECIES_SPECS[this.species].name,
      preyHunted: this.preyHunted,
      predatorsDefeated: this.predatorsDefeated,
      biomesDiscovered: this.discoveredBiomes.size,
      sanctuariesFound: this.discoveredSanctuaries.size,
      territoriesClaimed: this.claimedTerritories.size,
      survivalSeconds: Math.round(this.survivalSeconds),
      bestLevel: this.bestLevel,
      causeOfDeath: this.pendingDeathCause || 'Overcome by the wild',
      equippedTitle: getEquippedTitleLabel(
        this.achievementProgress.equippedTitleId,
        this.achievementProgress.unlockedIds,
      ),
      achievementsUnlocked: this.achievementProgress.unlockedIds.length,
    };
    void this.playables.sendScore(
      computeRunScore({
        level: this.level,
        preyHunted: this.preyHunted,
        predatorsDefeated: this.predatorsDefeated,
        territoriesClaimed: this.claimedTerritories.size,
        survivalSeconds: this.survivalSeconds,
      }),
    );
    this.setPhase('gameover');
  }

  private cycleTargetLock(): void {
    const candidates = this.actors
      .filter((a) => a.state !== 'downed' && a.state !== 'consumed')
      .map((a) => ({ a, d: Math.hypot(a.x - this.playerX, a.z - this.playerZ) }))
      .filter((item) => item.d < 28)
      .sort((x, y) => x.d - y.d);

    if (candidates.length === 0) {
      this.lockedActorId = null;
      this.emitHud(true);
      return;
    }

    const curIdx = candidates.findIndex((c) => c.a.id === this.lockedActorId);
    const next = candidates[(curIdx + 1) % candidates.length];
    this.lockedActorId = next.a.id;
    this.emitHud(true);
  }

  private updateGameplayCamera(dt: number): void {
    const stats = this.getEffectiveStats();

    // Cinematic 360° orbit briefly when evolving species
    if (this.evolutionCineTimer > 0) {
      this.evolutionCineTimer -= dt;
      const angle = this.playerYaw + (2.0 - this.evolutionCineTimer) * 2.4;
      const r = 6.2 + stats.bodyRadius * 4;
      _vecA.set(
        this.playerX + Math.sin(angle) * r,
        this.playerY + 2.8,
        this.playerZ + Math.cos(angle) * r,
      );
      this.camPos.lerp(_vecA, 1 - Math.exp(-8 * dt));
      _vecB.set(this.playerX, this.playerY + 0.9, this.playerZ);
      this.camTarget.lerp(_vecB, 1 - Math.exp(-10 * dt));
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

    // Dynamic FOV kick during sprint & close-up during strike
    const isSprinting = this.isActivelySprinting;
    const baseTargetFov = this.strikeState === 'active' ? 50 : isSprinting ? 63 : 56;
    const viewProfile = computeCameraViewProfile({
      aspect: this.camera.aspect,
      baseFov: baseTargetFov,
      baseDistance: this.camDistance,
      basePitch: this.camOrbitPitch,
      zoomOut: this.cameraZoomOut,
      isClimbing: Boolean(this.climbState),
    });
    const nextFov = THREE.MathUtils.damp(this.camera.fov, viewProfile.targetFov, 7, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.05) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }

    // Gently re-center manual orbit yaw behind snake on ground (while climbing, let player look freely down/around!)
    if (!this.isDraggingCamera && !this.climbState && Math.abs(this.currentSpeed) > 1.2) {
      this.camOrbitYaw = THREE.MathUtils.damp(this.camOrbitYaw, 0, 1.35, dt);
    }

    // When climbing steep vertical trunks/walls, orbit around the outward surface normal so the coiled body stays clearly visible!
    const climbNormal = this.climbState ? this.climbState.normal : null;
    const isVerticalClimb = Boolean(climbNormal && Math.abs(climbNormal.y) < 0.72);
    const baseCamYaw =
      isVerticalClimb && climbNormal
        ? Math.atan2(-climbNormal.x, -climbNormal.z)
        : this.playerYaw;
    const totalYaw = baseCamYaw + this.camOrbitYaw;
    const strikePullIn = this.strikeState === 'active' ? 0.78 : 1.0;
    const climbPullOut = this.climbState ? 1.08 : 1.0;
    const desiredBaseDist =
      (viewProfile.targetDistance + stats.bodyRadius * 4.5) * strikePullIn * climbPullOut;
    this.currentCamDistance = THREE.MathUtils.damp(this.currentCamDistance, desiredBaseDist, 7.5, dt);

    const effectivePitch = viewProfile.targetPitch;
    const horizDist = Math.cos(effectivePitch) * this.currentCamDistance;
    const vertDist = Math.sin(effectivePitch) * this.currentCamDistance + (this.climbState ? 0.65 : 1.1);

    // Aim cleanly at the snake head/upper coils; offset slightly outward on vertical surfaces so target never sits inside bark
    if (this.climbState && climbNormal) {
      _vecB.set(
        this.playerX + climbNormal.x * 0.45,
        this.playerY + 0.15,
        this.playerZ + climbNormal.z * 0.45,
      );
    } else {
      _vecB.set(
        this.playerX + Math.sin(this.playerYaw) * 2.4,
        this.playerY + 0.95 + stats.bodyRadius * 0.6,
        this.playerZ + Math.cos(this.playerYaw) * 2.4,
      );
    }

    _vecA.set(
      this.playerX - Math.sin(totalYaw) * horizDist,
      this.playerY + vertDist,
      this.playerZ - Math.cos(totalYaw) * horizDist,
    );

    // Pull camera in if obstructed by temple ruins / sanctuaries (skip false self-clip against the climbed surface)
    _rayDir.subVectors(_vecA, _vecB);
    const rayLen = _rayDir.length();
    if (rayLen > 0.5 && this.world.cameraOccluders.length > 0) {
      _rayDir.divideScalar(rayLen);
      _raycaster.set(_vecB, _rayDir);
      _raycaster.near = this.climbState ? 1.1 : 0.1;
      _raycaster.far = rayLen;
      const hits = _raycaster.intersectObjects(this.world.cameraOccluders, true);
      if (hits.length > 0 && hits[0].distance < rayLen - 0.4) {
        _vecA.copy(_vecB).addScaledVector(_rayDir, Math.max(3.2, hits[0].distance - 0.55));
      }
    }

    // Never clip beneath terrain surface
    const minCamY = getSurfaceHeightAt(_vecA.x, _vecA.z) + 1.15;
    if (_vecA.y < minCamY) _vecA.y = minCamY;

    const posAlpha = 1 - Math.exp(-8.5 * dt);
    const tgtAlpha = 1 - Math.exp(-11.0 * dt);
    this.camPos.lerp(_vecA, posAlpha);
    this.camTarget.lerp(_vecB, tgtAlpha);

    // Trauma-squared camera shake
    const shake = this.cameraTrauma * this.cameraTrauma;
    const shakeX = (Math.random() - 0.5) * shake * 0.55;
    const shakeY = (Math.random() - 0.5) * shake * 0.45;
    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camTarget);
  }

  private computeLockedTargetHud(): LockedTargetHud | null {
    if (this.lockedActorId === null) return null;
    const actor = this.actors.find(
      (a) => a.id === this.lockedActorId && a.state !== 'downed' && a.state !== 'consumed',
    );
    if (!actor) {
      this.lockedActorId = null;
      return null;
    }
    const dist = Math.hypot(actor.x - this.playerX, actor.z - this.playerZ);
    if (dist > 34) {
      this.lockedActorId = null;
      return null;
    }
    const spec = CREATURE_SPECS[actor.kind];
    const sizeCheck = canSnakeEatCreature(
      this.level,
      this.species,
      actor.kind,
      this.getXpFraction(),
    );
    const predThreat = spec.isPredator
      ? evaluatePredatorThreat({
          kind: actor.kind,
          baseAttackDamage: spec.attackDamage,
          snakeSize: this.getNormalizedSnakeSize(),
          ascendedTier: actor.ascendedTier,
          isBoss: Boolean(spec.isBoss),
          extraDamageMult: actor.damageMult,
          bloodMoonActive: this.env.bloodMoonActive,
          isProvoked: actor.provokedTimer > 0,
          fallbackBodySize: spec.bodySize,
        })
      : null;
    _vecC.set(actor.x, actor.y + spec.scale * 1.15, actor.z).project(this.camera);
    const visible = _vecC.z >= -1 && _vecC.z <= 1;
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      name: spec.name,
      hp: Math.ceil(actor.hp),
      maxHp: actor.maxHp,
      isPredator: spec.isPredator,
      screenX: (_vecC.x * 0.5 + 0.5) * rect.width,
      screenY: (-_vecC.y * 0.5 + 0.5) * rect.height,
      visible,
      distance: Math.round(dist),
      tooLarge: !sizeCheck.canEat,
      requiredLevel: sizeCheck.requiredLevel,
      predatorSize: predThreat?.predatorSize,
      threatLevel: predThreat?.threatLevel,
      threatLabel: predThreat?.threatLabel,
      isIntimidated: predThreat?.isIntimidated,
    };
  }

  private computeInteractPrompt(): string | null {
    for (const m of LORE_MONOLITHS) {
      if (this.discoveredRelics.has(m.id)) continue;
      if (Math.hypot(m.x - this.playerX, m.z - this.playerZ) < 4.8) {
        return `Inspect ${m.title} [E]`;
      }
    }
    for (const nest of this.world.nests) {
      if (nest.raided) continue;
      if (Math.hypot(nest.x - this.playerX, nest.y - this.playerY, nest.z - this.playerZ) < 3.5) {
        return `Raid ${nest.label} [E]`;
      }
    }
    for (const a of this.actors) {
      if (a.state !== 'downed') continue;
      if (Math.hypot(a.x - this.playerX, a.z - this.playerZ) < 4.6) {
        const sizeCheck = canSnakeEatCreature(this.level, this.species, a.kind, this.getXpFraction());
        if (!sizeCheck.canEat) {
          return `${CREATURE_SPECS[a.kind].name} Too Large · Need Lvl ${sizeCheck.requiredLevel}`;
        }
        return `Feed on ${CREATURE_SPECS[a.kind].name} [E]`;
      }
    }
    const curWaterY = this.getCurrentWaterLevel();
    const drinkStaminaCap = computeHungerStaminaModifiers(
      this.hunger,
      this.maxHunger,
      this.maxStamina,
    ).effectiveMaxStamina;
    if (
      !this.climbState &&
      (this.isSwimming || groundHeightAt(this.playerX, this.playerZ) < curWaterY + 0.65) &&
      (this.stamina < drinkStaminaCap - 10 || this.hydration < 85)
    ) {
      return 'Drink Water [E]';
    }
    return null;
  }

  private computeSafeFromPredatorLabel(): string | null {
    if (!this.climbState) return null;
    const elev = Math.max(0, this.playerY - groundHeightAt(this.playerX, this.playerZ));
    if (elev < 0.45) return null;

    let bestName: string | null = null;
    let bestScore = Infinity;
    for (const a of this.actors) {
      if (a.state === 'consumed' || a.state === 'downed') continue;
      const spec = CREATURE_SPECS[a.kind];
      if (!spec.isPredator) continue;
      const dist = Math.hypot(a.x - this.playerX, a.z - this.playerZ);
      if (dist > 18) continue;

      const reach = evaluateCreatureAttackReachability({
        creatureKind: a.kind,
        creatureX: a.x,
        creatureY: a.y,
        creatureZ: a.z,
        attackRange: spec.attackRange,
        targetX: this.playerX,
        targetY: this.playerY,
        targetZ: this.playerZ,
        targetIsClimbing: true,
        targetClimbSurfaceKind: this.climbState.kind,
        targetElevationAboveGround: elev,
        obstacles: this.world.obstacles,
        climbables: this.world.climbables,
      });

      if (!reach.canReachPerch) {
        // Prioritize nearby Apex Bosses first, then nearest ground predator
        const score = spec.isBoss ? dist * 0.5 : dist;
        if (score < bestScore) {
          bestScore = score;
          bestName = spec.name;
        }
      }
    }
    return bestName;
  }

  private computeActiveBossHud(): BossHudState | null {
    let closest: WildlifeActor | null = null;
    let bestDist = Infinity;
    for (const a of this.actors) {
      if (a.state === 'consumed' || a.state === 'downed') continue;
      const spec = CREATURE_SPECS[a.kind];
      if (!spec.isBoss) continue;
      const d = Math.hypot(a.x - this.playerX, a.z - this.playerZ);
      const revealRadius = a.kind === 'boss_leviathan' ? 46 : a.hp < a.maxHp ? 42 : 28;
      if (d <= revealRadius && d < bestDist) {
        bestDist = d;
        closest = a;
      }
    }
    if (!closest) return null;
    const spec = CREATURE_SPECS[closest.kind];
    const asc =
      closest.ascendedTier > 0
        ? computeAscendedBossStats({
            baseName: spec.name,
            baseMaxHp: spec.maxHp,
            baseDamage: spec.attackDamage,
            baseXp: spec.xpReward,
            defeatCount: closest.ascendedTier,
          })
        : null;
    const bossThreat = evaluatePredatorThreat({
      kind: closest.kind,
      baseAttackDamage: spec.attackDamage,
      snakeSize: this.getNormalizedSnakeSize(),
      ascendedTier: closest.ascendedTier,
      isBoss: true,
      extraDamageMult: closest.damageMult,
      bloodMoonActive: this.env.bloodMoonActive,
      isProvoked: closest.provokedTimer > 0,
      fallbackBodySize: spec.bodySize,
    });
    return {
      kind: closest.kind,
      name: asc ? asc.displayName : spec.name,
      title: spec.bossTitle ?? 'Biome Guardian',
      biome: spec.bossBiome ?? 'jungle',
      hp: Math.ceil(closest.hp),
      maxHp: closest.maxHp,
      enraged: closest.enragedTriggered,
      distance: Math.round(bestDist),
      ascendedTier: closest.ascendedTier,
      predatorSize: bossThreat.predatorSize,
      threatLevel: bossThreat.threatLevel,
      threatLabel: bossThreat.threatLabel,
    };
  }

  private computeDropAmbushHud(): DropAmbushHud | null {
    const ambush = this.currentDropAmbush;
    if (!ambush || !this.climbState) return null;
    _vecC.set(ambush.x, ambush.y + 1.15, ambush.z).project(this.camera);
    const visible = _vecC.z >= -1 && _vecC.z <= 1;
    const rect = this.renderer.domElement.getBoundingClientRect();
    return {
      name: ambush.name,
      distance: ambush.horizontalDistance,
      elevation: ambush.elevationDrop,
      multiplier: ambush.multiplier,
      screenX: (_vecC.x * 0.5 + 0.5) * rect.width,
      screenY: (-_vecC.y * 0.5 + 0.5) * rect.height,
      visible,
      isBoss: ambush.isBoss,
    };
  }

  private buildChallenges(): ChallengeStatus[] {
    return [
      {
        id: 'hunt_5',
        title: 'Hunt 5 wild prey',
        current: Math.min(5, this.preyHunted),
        target: 5,
        completed: this.preyHunted >= 5,
      },
      {
        id: 'drop_ambush_2',
        title: 'Land 2 canopy drop-ambushes',
        current: Math.min(2, this.dropAmbushesLanded),
        target: 2,
        completed: this.dropAmbushesLanded >= 2,
      },
      {
        id: 'biomes_5',
        title: 'Explore 5 of 10 ecosystems',
        current: Math.min(5, this.discoveredBiomes.size),
        target: 5,
        completed: this.discoveredBiomes.size >= 5,
      },
      {
        id: 'sanctuary_1',
        title: 'Uncover a hidden sanctuary',
        current: Math.min(1, this.discoveredSanctuaries.size),
        target: 1,
        completed: this.discoveredSanctuaries.size >= 1,
      },
      {
        id: 'territories_5',
        title: 'Claim 5 biome territories',
        current: Math.min(5, this.claimedTerritories.size),
        target: 5,
        completed: this.claimedTerritories.size >= 5,
      },
    ];
  }

  private emitHud(force: boolean): void {
    if (!force && this.phase === 'title') return;
    const stage = getGrowthStageForLevel(this.level);

    const minimapEntities: MinimapEntity[] = [];
    for (const a of this.actors) {
      if (a.state === 'consumed') continue;
      const spec = CREATURE_SPECS[a.kind];
      minimapEntities.push({
        x: a.x,
        z: a.z,
        kind:
          a.kind === 'boss_leviathan'
            ? 'leviathan'
            : spec.isBoss
              ? 'boss'
              : a.kind === 'rival_snake' || a.kind === 'rival_sibling'
                ? 'rival'
                : spec.isPredator
                  ? 'predator'
                  : 'prey',
        discovered: spec.bossBiome ? this.claimedTerritories.has(spec.bossBiome) : undefined,
      });
    }
    for (const s of SANCTUARIES) {
      minimapEntities.push({
        x: s.x,
        z: s.z,
        kind: 'sanctuary',
        discovered: this.discoveredSanctuaries.has(s.id),
      });
    }
    for (const m of LORE_MONOLITHS) {
      minimapEntities.push({
        x: m.x,
        z: m.z,
        kind: 'relic',
        discovered: this.discoveredRelics.has(m.id),
      });
    }
    if (this.env.droughtActive) {
      for (const ref of DROUGHT_WATER_REFUGES) {
        minimapEntities.push({
          x: ref.x,
          z: ref.z,
          kind: 'water_refuge',
        });
      }
    }

    const nearestWater = getNearestWaterRefuge(this.playerX, this.playerZ);
    const inSanctuaryShade = isNearSanctuaryShade(this.playerX, this.playerZ);

    const mythicCheckCtx = {
      level: this.level,
      claimedTerritories: Array.from(this.claimedTerritories),
      survivedHighlandStorm: this.survivedHighlandStorm,
      survivedBloodMoon: this.survivedBloodMoon,
      leviathanDefeated: this.leviathanDefeated,
    };
    const canEvolveMythic =
      this.species !== 'titanoboa' &&
      this.species !== 'storm_viper' &&
      (evaluateMythicEvolutionUnlock('titanoboa', mythicCheckCtx).unlocked ||
        evaluateMythicEvolutionUnlock('storm_viper', mythicCheckCtx).unlocked);

    const hudHungerMods = computeHungerStaminaModifiers(this.hunger, this.maxHunger, this.maxStamina);
    const hudFatigue = this.getStaminaFatigue();
    const overfedSpan = Math.max(1, this.maxHunger * (SURVIVAL_CONFIG.hunger.overfedMaxRatio - 1));
    const overfedProgress = Math.max(0, Math.min(1, (this.hunger - this.maxHunger) / overfedSpan));

    this.callbacks.onHudUpdate({
      phase: this.phase,
      health: Math.round(this.health),
      maxHealth: Math.round(this.maxHealth),
      hunger: Math.round(this.hunger),
      maxHunger: this.maxHunger,
      hydration: Math.round(this.hydration),
      maxHydration: this.maxHydration,
      stamina: Math.round(this.stamina),
      maxStamina: this.maxStamina,
      effectiveMaxStamina: hudHungerMods.effectiveMaxStamina,
      hungerTier: hudHungerMods.tier,
      isOverfed: hudHungerMods.isOverfed,
      overfedProgress,
      isExhausted: this.exhaustedTimer > 0 || this.recoveryDelayTimer > 0,
      isWindedDelay: this.recoveryDelayTimer > 0,
      isSwimmingAgainstCurrent: this.isSwimmingAgainstCurrent,
      staminaFatigueTier: hudFatigue.tier,
      canSprint: hudFatigue.canSprint,
      isSprinting: this.isActivelySprinting,
      sprintToggled: this.sprintToggle.active,
      canStrike: hudFatigue.canStrike,
      canDropAmbush: hudFatigue.canDropAmbush,
      staminaBlockedFlash: this.staminaBlockedFlashTimer > 0,
      xp: Math.round(this.xp),
      xpToNext: Math.round(this.xpToNext),
      level: this.level,
      stage,
      species: this.species,
      skin: this.skin,
      unlockedSkins: Array.from(this.unlockedSkins),
      biome: this.currentBiome,
      discoveredBiomes: Array.from(this.discoveredBiomes),
      discoveredSanctuaries: Array.from(this.discoveredSanctuaries),
      claimedTerritories: Array.from(this.claimedTerritories),
      discoveredRelics: Array.from(this.discoveredRelics),
      bloodMoonActive: this.env.bloodMoonActive,
      bloodMoonIntensity: this.env.bloodMoonIntensity,
      droughtActive: this.env.droughtActive,
      droughtIntensity: this.env.droughtIntensity,
      droughtOverride: this.env.droughtOverride,
      inSanctuaryShade,
      nearestWaterRefugeName: this.env.droughtActive ? nearestWater.refuge.name : null,
      nearestWaterRefugeDist: Math.round(nearestWater.distance),
      activeWorldEvent: this.worldEvent.label,
      leviathanAwakened: this.leviathanAwakened,
      leviathanDefeated: this.leviathanDefeated,
      survivedHighlandStorm: this.survivedHighlandStorm,
      survivedBloodMoon: this.survivedBloodMoon,
      rivalSiblingActive: this.actors.some(
        (a) => a.kind === 'rival_sibling' && a.state !== 'consumed',
      ),
      timeOfDay: this.env.worldHour / 24,
      worldHour: this.env.worldHour,
      dayNumber: this.env.dayNumber,
      dayPhase: this.env.dayPhase,
      dayPhaseLabel: this.env.dayPhaseLabel,
      season: this.env.season,
      seasonLabel: this.env.seasonLabel,
      weather: this.env.weather,
      weatherLabel: this.env.weatherLabel,
      surfaceWetness: this.env.surfaceWetness,
      waterLevelOffset: this.env.waterLevelOffset,
      settings: { ...this.settings },
      isStealth:
        !this.climbState &&
        (this.isStealth || this.keysHeld.has('ControlLeft') || this.keysHeld.has('ControlRight')),
      isConcealed: this.isConcealed,
      isSwimming: this.isSwimming,
      isConstricting: this.isConstricting,
      isClimbing: Boolean(this.climbState),
      isRestingOnBranch: Boolean(this.climbState?.isResting),
      climbSurfaceLabel: this.climbState ? this.climbState.label : null,
      climbSurfaceKind: this.climbState ? this.climbState.kind : null,
      nearbyClimbPrompt:
        this.phase === 'playing' &&
        !this.climbState &&
        this.detectedClimbContact &&
        this.detectedClimbContact.surface.id !== this.dismissedClimbSurfaceId
          ? this.detectedClimbContact.surface.label
          : null,
      elevationAboveGround: Math.max(
        0,
        Math.round((this.playerY - groundHeightAt(this.playerX, this.playerZ)) * 10) / 10,
      ),
      safeFromPredatorLabel: this.phase === 'playing' ? this.computeSafeFromPredatorLabel() : null,
      nestsRaided: this.nestsRaided,
      dropAmbushesLanded: this.dropAmbushesLanded,
      scentVision: { ...this.scentVision },
      dropAmbushTarget: this.phase === 'playing' ? this.computeDropAmbushHud() : null,
      activeBoss: this.phase === 'playing' ? this.computeActiveBossHud() : null,
      canEvolveNew: (this.level >= 3 && this.species === 'wild') || canEvolveMythic,
      interactPrompt: this.phase === 'playing' ? this.computeInteractPrompt() : null,
      lockedTarget: this.phase === 'playing' ? this.computeLockedTargetHud() : null,
      preyHunted: this.preyHunted,
      predatorsDefeated: this.predatorsDefeated,
      survivalSeconds: Math.floor(this.survivalSeconds),
      bestLevel: this.bestLevel,
      muted: this.audio.isMuted(),
      evolutionOpen: this.evolutionOpen,
      challenges: this.buildChallenges(),
      alert: this.activeAlert,
      runSummary: this.runSummary,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      minimapEntities,
      hatchProgress: Math.min(1, this.hatchElapsed / this.hatchDuration),
      hatchCaption: this.hatchCaption,
      snakeSize: this.getNormalizedSnakeSize(),
      cameraZoomOut: this.cameraZoomOut,
      achievements: this.achievementProgress,
      achievementBonuses: this.achievementBonuses,
      equippedTitle: getEquippedTitleLabel(
        this.achievementProgress.equippedTitleId,
        this.achievementProgress.unlockedIds,
      ),
    });
  }

  private canonicalKeyToken(e: KeyboardEvent): string {
    if (e.code) return e.code;
    const action = resolveMovementAction('', e.key);
    if (action === 'forward') return 'KeyW';
    if (action === 'backward') return 'KeyS';
    if (action === 'left') return 'KeyA';
    if (action === 'right') return 'KeyD';
    if (action === 'sprint') return 'ShiftLeft';
    if (action === 'stealth') return 'ControlLeft';
    return e.key;
  }

  private readonly onKeyDown = (e: KeyboardEvent) => {
    const token = this.canonicalKeyToken(e);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(token)) {
      e.preventDefault();
    }

    // Title screen Start handshake (Enter / Space)
    if (this.phase === 'title' && (token === 'Enter' || token === 'Space')) {
      this.startGame();
      return;
    }

    // Allow skipping the hatching intro on replay (Enter / Space)
    if (this.phase === 'hatching' && !e.repeat && (token === 'Enter' || token === 'Space')) {
      this.skipHatching();
      return;
    }

    if (token === 'KeyM' && !e.repeat) {
      this.toggleMute();
      return;
    }

    if ((token === 'Escape' || token === 'KeyP') && !e.repeat) {
      if (this.evolutionOpen) {
        this.closeEvolutionMenu();
      } else if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
      }
      return;
    }

    if (token === 'Tab' && !e.repeat) {
      if (this.phase === 'playing') {
        this.toggleEvolutionMenu();
      }
      return;
    }

    if (this.phase !== 'playing' || this.evolutionOpen) return;

    this.keysHeld.add(token);

    if (!e.repeat) {
      const now = performance.now();
      if (token === 'KeyW' || token === 'ArrowUp') {
        // Double-tapping W / ArrowUp toggles Sprint ON for effortless 2-key W+A / Up+Left steering
        if (now - this.lastForwardTapMs <= 300 && this.getStaminaFatigue().canSprint && !this.isStealth) {
          this.sprintToggle = { active: true, hasMoved: true, idleTimer: 0 };
          this.lastForwardTapMs = 0;
          this.emitHud(true);
        } else {
          this.lastForwardTapMs = now;
        }
      } else if (token === 'KeyF') {
        this.triggerStrike();
      } else if (token === 'KeyV') {
        this.triggerScentVision();
      } else if (token === 'KeyE') {
        this.triggerInteract();
      } else if (token === 'KeyQ') {
        this.triggerTargetLock();
      } else if (token === 'KeyZ') {
        this.toggleStealth();
        if (this.isStealth) {
          this.sprintToggle = createInitialSprintToggleState();
          this.isActivelySprinting = false;
        }
      } else if (token === 'KeyR') {
        if (this.hunger > this.maxHunger) {
          this.triggerRegurgitate(false);
        }
      } else if (token === 'KeyC') {
        if (this.climbState) {
          if (this.currentDropAmbush) {
            this.launchCanopyDropAmbush(this.currentDropAmbush);
          } else {
            this.exitClimb(false);
          }
        } else if (this.detectedClimbContact) {
          this.triggerClimbAction();
        }
      } else if (token === 'KeyX' && !this.climbState && this.detectedClimbContact) {
        this.dismissClimbPrompt();
      } else if (token === 'Space' && this.climbState) {
        this.triggerClimbAction();
      } else if (
        (token === 'ShiftLeft' || token === 'ShiftRight') &&
        this.climbState &&
        this.settings.sprintMode === 'toggle'
      ) {
        const res = applySprintTogglePress(
          this.sprintToggle,
          this.getStaminaFatigue().canSprint,
          false,
        );
        this.sprintToggle = res.next;
        if (res.blocked) this.triggerStaminaBlockedFeedback();
        this.emitHud(true);
      } else if ((token === 'Space' || token === 'ShiftLeft' || token === 'ShiftRight') && !this.climbState) {
        if (
          this.hunger > this.maxHunger &&
          now - this.lastSprintTapMs <= SURVIVAL_CONFIG.overfed.doubleTapSprintWindowMs
        ) {
          this.lastSprintTapMs = 0;
          this.sprintToggle = createInitialSprintToggleState();
          this.isActivelySprinting = false;
          this.triggerRegurgitate(false);
        } else {
          this.lastSprintTapMs = now;
          if (this.settings.sprintMode === 'toggle') {
            const stealthNow =
              this.isStealth ||
              this.keysHeld.has('ControlLeft') ||
              this.keysHeld.has('ControlRight');
            const res = applySprintTogglePress(
              this.sprintToggle,
              this.getStaminaFatigue().canSprint,
              stealthNow,
            );
            this.sprintToggle = res.next;
            if (res.blocked) {
              this.triggerStaminaBlockedFeedback();
            }
            this.emitHud(true);
          } else if (!this.getStaminaFatigue().canSprint) {
            this.triggerStaminaBlockedFeedback();
          }
        }
      }
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    const token = this.canonicalKeyToken(e);
    this.keysHeld.delete(token);
  };

  private readonly onWindowBlur = () => {
    this.keysHeld.clear();
    this.sprintToggle = createInitialSprintToggleState();
    this.isActivelySprinting = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualSprint = false;
    this.isDraggingCamera = false;
    this.cameraPointerId = null;
    this.cameraDragDistance = 0;
  };

  private readonly onVisibilityChange = () => {
    if (document.hidden) {
      this.keysHeld.clear();
      this.sprintToggle = createInitialSprintToggleState();
      this.isActivelySprinting = false;
      this.virtualMoveX = 0;
      this.virtualMoveY = 0;
      this.virtualSprint = false;
      this.isDraggingCamera = false;
      this.cameraPointerId = null;
      this.cameraDragDistance = 0;
    }
  };

  private readonly onPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    if (e.target !== this.renderer.domElement) return;
    this.audio.unlock();

    if (e.button === 2) {
      this.triggerTargetLock();
      return;
    }

    if (e.pointerType === 'touch') {
      this.canvasTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.canvasTouchPointers.size === 2) {
        const pts = Array.from(this.canvasTouchPointers.values());
        this.lastPinchSpanPx = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        // Pause single-finger orbit during two-finger pinch-to-zoom
        this.isDraggingCamera = false;
        this.cameraPointerId = null;
        this.cameraDragDistance = 99;
        return;
      }
    }

    if (e.button === 0 && this.cameraPointerId === null) {
      this.isDraggingCamera = true;
      this.cameraPointerId = e.pointerId;
      this.cameraDragDistance = 0;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (this.phase !== 'playing' || this.evolutionOpen) return;

    if (e.pointerType === 'touch' && this.canvasTouchPointers.has(e.pointerId)) {
      this.canvasTouchPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.canvasTouchPointers.size === 2) {
        const pts = Array.from(this.canvasTouchPointers.values());
        const nextSpan = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (this.lastPinchSpanPx !== null && nextSpan > 10) {
          this.camDistance = computePinchZoomDistance(
            this.camDistance,
            this.lastPinchSpanPx,
            nextSpan,
          );
        }
        this.lastPinchSpanPx = nextSpan;
        this.cameraDragDistance = 99;
        return;
      }
    }

    if (!this.isDraggingCamera || this.cameraPointerId !== e.pointerId) {
      return;
    }
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.cameraDragDistance += Math.hypot(dx, dy);
    const sens = this.settings.cameraSensitivity;
    this.camOrbitYaw -= dx * 0.0065 * sens;
    // Expanded vertical look-down range when perched high on tree trunks, branches, or ruins
    const minPitch = this.climbState ? -0.45 : 0.14;
    const maxPitch = this.climbState ? 1.24 : 0.92;
    this.camOrbitPitch = THREE.MathUtils.clamp(this.camOrbitPitch + dy * 0.0045 * sens, minPitch, maxPitch);
  };

  private readonly onPointerUp = (e: PointerEvent) => {
    if (this.canvasTouchPointers.has(e.pointerId)) {
      this.canvasTouchPointers.delete(e.pointerId);
      if (this.canvasTouchPointers.size < 2) {
        this.lastPinchSpanPx = null;
      }
    }
    if (this.isDraggingCamera && this.cameraPointerId === e.pointerId) {
      this.isDraggingCamera = false;
      this.cameraPointerId = null;
    }
  };

  private readonly onCanvasClick = (e: MouseEvent) => {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    if (e.target !== this.renderer.domElement) return;
    if (this.cameraDragDistance > 10) {
      this.cameraDragDistance = 0;
      return;
    }
    if (e.button === 0) {
      this.triggerStrike();
    }
  };

  private readonly onContextMenu = (e: MouseEvent) => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private readonly onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing' || this.evolutionOpen) return;
    this.camDistance = THREE.MathUtils.clamp(
      this.camDistance + e.deltaY * 0.005,
      MOBILE_CAMERA_CONFIG.minDistance,
      MOBILE_CAMERA_CONFIG.maxDistance,
    );
  };

  private bindInputListeners(): void {
    window.addEventListener('keydown', this.onKeyDown, { capture: true });
    window.addEventListener('keyup', this.onKeyUp, { capture: true });
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    const dom = this.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('click', this.onCanvasClick);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public dispose(): void {
    this.destroyed = true;
    this.unsubscribePlayables?.();
    this.unsubscribePlayables = null;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown, { capture: true });
    window.removeEventListener('keyup', this.onKeyUp, { capture: true });
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('click', this.onCanvasClick);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('wheel', this.onWheel);

    this.world.dispose();
    this.eggNest.dispose();
    this.atmosphere.dispose();
    this.snakeRig.dispose();
    this.particles.dispose();
    this.scentTrails.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}
