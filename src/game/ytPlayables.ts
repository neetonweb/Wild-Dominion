import {
  mergeAchievementProgress,
  parseAchievementProgress,
  type AchievementProgressState,
} from './achievements';
import type { GameSettings } from './environment';
import { SKIN_PATTERNS } from './rules';
import type { SkinPatternId } from './types';

export interface YouTubePlayablesSdk {
  SDK_VERSION?: string;
  IN_PLAYABLES_ENV?: boolean;
  game?: {
    firstFrameReady?: () => void;
    gameReady?: () => void;
    saveData?: (data: string) => Promise<void>;
    loadData?: () => Promise<string>;
  };
  engagement?: {
    sendScore?: (score: { value: number }) => Promise<void>;
  };
  system?: {
    isAudioEnabled?: () => boolean;
    onAudioEnabledChange?: (cb: (isAudioEnabled: boolean) => void) => (() => void) | void;
    onPause?: (cb: () => void) => (() => void) | void;
    onResume?: (cb: () => void) => (() => void) | void;
    getLanguage?: () => Promise<string>;
  };
}

declare global {
  interface Window {
    ytgame?: YouTubePlayablesSdk;
  }
}

export interface PlayablesSavePayload {
  v: 1;
  bestLevel: number;
  unlockedSkins: SkinPatternId[];
  cameraZoomOut: boolean;
  settings?: Partial<GameSettings>;
  achievements?: AchievementProgressState;
}

export interface PlayablesLifecycleHandlers {
  onAudioEnabledChange: (isAudioEnabled: boolean) => void;
  onPause: () => void;
  onResume: () => void;
}

export interface RunScoreInput {
  level: number;
  preyHunted: number;
  predatorsDefeated: number;
  territoriesClaimed: number;
  survivalSeconds: number;
}

export const PLAYABLES_MAX_SAVE_BYTES = 500 * 1024; // Well below YouTube's 3 MiB hard cap

export function computeRunScore(input: RunScoreInput): number {
  const levelPts = Math.max(1, Math.floor(input.level)) * 100;
  const preyPts = Math.max(0, Math.floor(input.preyHunted)) * 25;
  const predatorPts = Math.max(0, Math.floor(input.predatorsDefeated)) * 150;
  const territoryPts = Math.max(0, Math.floor(input.territoriesClaimed)) * 250;
  const survivalPts = Math.max(0, Math.floor(input.survivalSeconds));
  return Math.max(0, Math.floor(levelPts + preyPts + predatorPts + territoryPts + survivalPts));
}

export function serializePlayablesSave(payload: PlayablesSavePayload): string {
  const validSkins = Array.from(
    new Set(payload.unlockedSkins.filter((s): s is SkinPatternId => s in SKIN_PATTERNS)),
  );
  const normalized: PlayablesSavePayload = {
    v: 1,
    bestLevel: Math.max(1, Math.floor(Number.isFinite(payload.bestLevel) ? payload.bestLevel : 1)),
    unlockedSkins: validSkins.length > 0 ? validSkins : ['emerald_canopy'],
    cameraZoomOut: Boolean(payload.cameraZoomOut),
    ...(payload.settings ? { settings: payload.settings } : {}),
    ...(payload.achievements ? { achievements: payload.achievements } : {}),
  };
  const json = JSON.stringify(normalized);
  if (json.length > PLAYABLES_MAX_SAVE_BYTES) {
    return JSON.stringify({
      v: 1,
      bestLevel: normalized.bestLevel,
      unlockedSkins: normalized.unlockedSkins,
      cameraZoomOut: normalized.cameraZoomOut,
    });
  }
  return json;
}

export function parsePlayablesSave(raw: string | null | undefined): PlayablesSavePayload | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed) as Partial<PlayablesSavePayload> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    const bestLevelRaw = Number(parsed.bestLevel);
    const bestLevel = Number.isFinite(bestLevelRaw) && bestLevelRaw >= 1 ? Math.floor(bestLevelRaw) : 1;
    const rawSkins = Array.isArray(parsed.unlockedSkins) ? parsed.unlockedSkins : [];
    const unlockedSkins = Array.from(
      new Set(rawSkins.filter((s): s is SkinPatternId => typeof s === 'string' && s in SKIN_PATTERNS)),
    );
    if (!unlockedSkins.includes('emerald_canopy')) {
      unlockedSkins.unshift('emerald_canopy');
    }
    const settings =
      parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : undefined;
    const achievements =
      parsed.achievements && typeof parsed.achievements === 'object'
        ? parseAchievementProgress(parsed.achievements)
        : undefined;
    return {
      v: 1,
      bestLevel,
      unlockedSkins,
      cameraZoomOut: Boolean(parsed.cameraZoomOut),
      ...(settings ? { settings } : {}),
      ...(achievements ? { achievements } : {}),
    };
  } catch {
    return null;
  }
}

export function mergePlayablesSave(
  local: PlayablesSavePayload,
  cloud: PlayablesSavePayload,
): PlayablesSavePayload {
  const skinSet = new Set<SkinPatternId>([...local.unlockedSkins, ...cloud.unlockedSkins]);
  skinSet.add('emerald_canopy');
  const mergedAchievements =
    local.achievements && cloud.achievements
      ? mergeAchievementProgress(local.achievements, cloud.achievements)
      : cloud.achievements ?? local.achievements;
  return {
    v: 1,
    bestLevel: Math.max(local.bestLevel, cloud.bestLevel),
    unlockedSkins: Array.from(skinSet),
    cameraZoomOut: cloud.cameraZoomOut || local.cameraZoomOut,
    settings:
      local.settings || cloud.settings
        ? { ...(local.settings ?? {}), ...(cloud.settings ?? {}) }
        : undefined,
    ...(mergedAchievements ? { achievements: mergedAchievements } : {}),
  };
}

export interface YouTubePlayablesBridge {
  isSdkLoaded: () => boolean;
  isInPlayablesEnv: () => boolean;
  signalFirstFrameReady: () => boolean;
  signalGameReady: () => boolean;
  isHostAudioEnabled: () => boolean;
  subscribeLifecycle: (handlers: PlayablesLifecycleHandlers) => () => void;
  loadCloudSave: () => Promise<PlayablesSavePayload | null>;
  saveCloudSave: (payload: PlayablesSavePayload) => Promise<boolean>;
  sendScore: (value: number) => Promise<boolean>;
}

function defaultGetSdk(): YouTubePlayablesSdk | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.ytgame;
}

export function createYouTubePlayablesBridge(
  getSdk: () => YouTubePlayablesSdk | undefined = defaultGetSdk,
): YouTubePlayablesBridge {
  let firstFrameSent = false;
  let gameReadySent = false;

  const isSdkLoaded = (): boolean => Boolean(getSdk());

  const isInPlayablesEnv = (): boolean => Boolean(getSdk()?.IN_PLAYABLES_ENV);

  const signalFirstFrameReady = (): boolean => {
    if (firstFrameSent) return false;
    firstFrameSent = true;
    const sdk = getSdk();
    try {
      sdk?.game?.firstFrameReady?.();
      return Boolean(sdk?.game?.firstFrameReady);
    } catch {
      return false;
    }
  };

  const signalGameReady = (): boolean => {
    if (gameReadySent) return false;
    if (!firstFrameSent) {
      signalFirstFrameReady();
    }
    gameReadySent = true;
    const sdk = getSdk();
    try {
      sdk?.game?.gameReady?.();
      return Boolean(sdk?.game?.gameReady);
    } catch {
      return false;
    }
  };

  const isHostAudioEnabled = (): boolean => {
    if (!isInPlayablesEnv()) return true;
    const sdk = getSdk();
    try {
      if (typeof sdk?.system?.isAudioEnabled === 'function') {
        return Boolean(sdk.system.isAudioEnabled());
      }
    } catch {
      // Fallback to audio enabled outside Playables
    }
    return true;
  };

  const subscribeLifecycle = (handlers: PlayablesLifecycleHandlers): (() => void) => {
    if (!isInPlayablesEnv()) return () => {};
    const sdk = getSdk();
    const unsubs: Array<() => void> = [];

    const safeSub = (fn: (() => void) | void) => {
      if (typeof fn === 'function') {
        unsubs.push(fn);
      }
    };

    try {
      if (typeof sdk?.system?.onAudioEnabledChange === 'function') {
        safeSub(
          sdk.system.onAudioEnabledChange((enabled) => {
            handlers.onAudioEnabledChange(Boolean(enabled));
          }),
        );
      }
    } catch {
      // Ignore host subscription error
    }

    try {
      if (typeof sdk?.system?.onPause === 'function') {
        safeSub(sdk.system.onPause(() => handlers.onPause()));
      }
    } catch {
      // Ignore host subscription error
    }

    try {
      if (typeof sdk?.system?.onResume === 'function') {
        safeSub(sdk.system.onResume(() => handlers.onResume()));
      }
    } catch {
      // Ignore host subscription error
    }

    return () => {
      for (const unsub of unsubs) {
        try {
          unsub();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  };

  const loadCloudSave = async (): Promise<PlayablesSavePayload | null> => {
    if (!isInPlayablesEnv()) return null;
    const sdk = getSdk();
    if (typeof sdk?.game?.loadData !== 'function') return null;
    try {
      const raw = await sdk.game.loadData();
      return parsePlayablesSave(raw);
    } catch {
      return null;
    }
  };

  const saveCloudSave = async (payload: PlayablesSavePayload): Promise<boolean> => {
    if (!isInPlayablesEnv()) return false;
    const sdk = getSdk();
    if (typeof sdk?.game?.saveData !== 'function') return false;
    try {
      const serialized = serializePlayablesSave(payload);
      await sdk.game.saveData(serialized);
      return true;
    } catch {
      return false;
    }
  };

  const sendScore = async (value: number): Promise<boolean> => {
    if (!isInPlayablesEnv()) return false;
    const sdk = getSdk();
    if (typeof sdk?.engagement?.sendScore !== 'function') return false;
    const safeVal = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0));
    try {
      await sdk.engagement.sendScore({ value: safeVal });
      return true;
    } catch {
      return false;
    }
  };

  return {
    isSdkLoaded,
    isInPlayablesEnv,
    signalFirstFrameReady,
    signalGameReady,
    isHostAudioEnabled,
    subscribeLifecycle,
    loadCloudSave,
    saveCloudSave,
    sendScore,
  };
}
