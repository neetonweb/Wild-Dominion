import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeRunScore,
  createYouTubePlayablesBridge,
  mergePlayablesSave,
  parsePlayablesSave,
  serializePlayablesSave,
  type YouTubePlayablesSdk,
} from './ytPlayables';

test('YouTube Playables bridge signals firstFrameReady and gameReady idempotently', () => {
  let firstFrameCalls = 0;
  let gameReadyCalls = 0;

  const mockSdk: YouTubePlayablesSdk = {
    IN_PLAYABLES_ENV: true,
    game: {
      firstFrameReady: () => {
        firstFrameCalls += 1;
      },
      gameReady: () => {
        gameReadyCalls += 1;
      },
    },
    system: {
      isAudioEnabled: () => false,
    },
  };

  const bridge = createYouTubePlayablesBridge(() => mockSdk);
  assert.equal(bridge.isSdkLoaded(), true);
  assert.equal(bridge.isInPlayablesEnv(), true);
  assert.equal(bridge.isHostAudioEnabled(), false);

  assert.equal(bridge.signalFirstFrameReady(), true);
  assert.equal(bridge.signalFirstFrameReady(), false, 'firstFrameReady should only fire once');
  assert.equal(bridge.signalGameReady(), true);
  assert.equal(bridge.signalGameReady(), false, 'gameReady should only fire once');
  assert.equal(firstFrameCalls, 1);
  assert.equal(gameReadyCalls, 1);
});

test('YouTube Playables bridge routes host audio, pause, resume, cloud saves, and score safely', async () => {
  const callbacks: {
    audioCb: ((enabled: boolean) => void) | null;
    pauseCb: (() => void) | null;
    resumeCb: (() => void) | null;
  } = {
    audioCb: null,
    pauseCb: null,
    resumeCb: null,
  };
  let unsubCount = 0;
  let savedBlob = '';
  let lastScore = -1;

  const mockSdk: YouTubePlayablesSdk = {
    IN_PLAYABLES_ENV: true,
    game: {
      saveData: async (data) => {
        savedBlob = data;
      },
      loadData: async () => savedBlob,
    },
    engagement: {
      sendScore: async ({ value }) => {
        lastScore = value;
      },
    },
    system: {
      isAudioEnabled: () => true,
      onAudioEnabledChange: (cb) => {
        callbacks.audioCb = cb;
        return () => {
          unsubCount += 1;
        };
      },
      onPause: (cb) => {
        callbacks.pauseCb = cb;
        return () => {
          unsubCount += 1;
        };
      },
      onResume: (cb) => {
        callbacks.resumeCb = cb;
        return () => {
          unsubCount += 1;
        };
      },
    },
  };

  const bridge = createYouTubePlayablesBridge(() => mockSdk);
  const events: string[] = [];
  const unsubscribe = bridge.subscribeLifecycle({
    onAudioEnabledChange: (enabled) => events.push(`audio:${enabled}`),
    onPause: () => events.push('pause'),
    onResume: () => events.push('resume'),
  });

  callbacks.audioCb?.(false);
  callbacks.pauseCb?.();
  callbacks.resumeCb?.();
  assert.deepEqual(events, ['audio:false', 'pause', 'resume']);

  const saved = await bridge.saveCloudSave({
    v: 1,
    bestLevel: 9,
    unlockedSkins: ['emerald_canopy', 'obsidian_gold'],
    cameraZoomOut: true,
  });
  assert.equal(saved, true);

  const loaded = await bridge.loadCloudSave();
  assert.ok(loaded);
  assert.equal(loaded.bestLevel, 9);
  assert.equal(loaded.cameraZoomOut, true);
  assert.ok(loaded.unlockedSkins.includes('obsidian_gold'));

  const scoreSent = await bridge.sendScore(
    computeRunScore({
      level: 6,
      preyHunted: 12,
      predatorsDefeated: 2,
      territoriesClaimed: 1,
      survivalSeconds: 95,
    }),
  );
  assert.equal(scoreSent, true);
  assert.equal(lastScore, 1545);

  unsubscribe();
  assert.equal(unsubCount, 3);
});

test('Playables save serialization & merging preserve best progress and reject invalid skins', () => {
  const serialized = serializePlayablesSave({
    v: 1,
    bestLevel: 4.9,
    unlockedSkins: ['emerald_canopy', 'not_a_real_skin' as never],
    cameraZoomOut: false,
  });
  const parsed = parsePlayablesSave(serialized);
  assert.ok(parsed);
  assert.equal(parsed.bestLevel, 4);
  assert.deepEqual(parsed.unlockedSkins, ['emerald_canopy']);

  const merged = mergePlayablesSave(
    {
      v: 1,
      bestLevel: 5,
      unlockedSkins: ['emerald_canopy', 'sunlit_ochre'],
      cameraZoomOut: false,
    },
    {
      v: 1,
      bestLevel: 8,
      unlockedSkins: ['emerald_canopy', 'jade_temple'],
      cameraZoomOut: true,
    },
  );
  assert.equal(merged.bestLevel, 8);
  assert.equal(merged.cameraZoomOut, true);
  assert.ok(merged.unlockedSkins.includes('sunlit_ochre'));
  assert.ok(merged.unlockedSkins.includes('jade_temple'));

  // Standalone fallback outside YouTube never throws and keeps audio enabled even if ytgame stub is present
  const standalone = createYouTubePlayablesBridge(() => undefined);
  assert.equal(standalone.isSdkLoaded(), false);
  assert.equal(standalone.isHostAudioEnabled(), true);
  assert.equal(standalone.signalGameReady(), false);

  let stubAudioFired = false;
  const outsideYoutubeStub = createYouTubePlayablesBridge(() => ({
    IN_PLAYABLES_ENV: false,
    system: {
      isAudioEnabled: () => false,
      onAudioEnabledChange: (cb) => {
        cb(false);
        return () => {};
      },
    },
  }));
  assert.equal(outsideYoutubeStub.isInPlayablesEnv(), false);
  assert.equal(outsideYoutubeStub.isHostAudioEnabled(), true);
  outsideYoutubeStub.subscribeLifecycle({
    onAudioEnabledChange: () => {
      stubAudioFired = true;
    },
    onPause: () => {},
    onResume: () => {},
  });
  assert.equal(stubAudioFired, false);
});
