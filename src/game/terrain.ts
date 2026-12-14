import type { BiomeId, SanctuarySpec } from './types';

// Greatly enlarged open-world wilderness (>4x playable area) housing all 10 interconnected biomes
export const PLAYABLE_RADIUS = 220;
export const WORLD_RADIUS = 295;
export const WATER_LEVEL = -0.35;

export const ALL_BIOME_IDS: readonly BiomeId[] = [
  'jungle',
  'riverlands',
  'swamp',
  'desert',
  'mountains',
  'bamboo_forest',
  'red_canyon',
  'volcanic_caldera',
  'mangrove_lagoon',
  'savanna',
] as const;

export interface BiomeInfo {
  id: BiomeId;
  name: string;
  subtitle: string;
  groundHex: number;
  accentHex: number;
  fogHex: number;
  mapHex: string;
}

export const BIOME_INFO: Record<BiomeId, BiomeInfo> = {
  jungle: {
    id: 'jungle',
    name: 'Emerald Jungle',
    subtitle: 'Dense Canopy & Sunken Ruins',
    groundHex: 0x3b5830,
    accentHex: 0x2a4424,
    fogHex: 0x8fb59a,
    mapHex: '#2f5a33',
  },
  riverlands: {
    id: 'riverlands',
    name: 'Azure Riverlands',
    subtitle: 'Winding Channels & Waterfall Basin',
    groundHex: 0x4b6a3b,
    accentHex: 0x2e6e72,
    fogHex: 0x8eb8ba,
    mapHex: '#2d6d76',
  },
  swamp: {
    id: 'swamp',
    name: 'Misty Swamp',
    subtitle: 'Cypress Marshes & Dark Shallows',
    groundHex: 0x354229,
    accentHex: 0x26311e,
    fogHex: 0x6f7f6b,
    mapHex: '#3c4a2e',
  },
  desert: {
    id: 'desert',
    name: 'Sunbaked Dunes',
    subtitle: 'Red Sandstone & Hidden Oasis',
    groundHex: 0xb9945c,
    accentHex: 0x9c7542,
    fogHex: 0xc9b389,
    mapHex: '#a5844c',
  },
  mountains: {
    id: 'mountains',
    name: 'Highland Cliffs',
    subtitle: 'Terraced Ridges & Cave Sanctuaries',
    groundHex: 0x666a61,
    accentHex: 0x4b514a,
    fogHex: 0x919ea5,
    mapHex: '#5c635f',
  },
  bamboo_forest: {
    id: 'bamboo_forest',
    name: 'Jade Bamboo Grove',
    subtitle: 'Soaring Culms & Whispering Mist',
    groundHex: 0x4a6f36,
    accentHex: 0x6c8c3e,
    fogHex: 0x9ac0a2,
    mapHex: '#4f7c3c',
  },
  red_canyon: {
    id: 'red_canyon',
    name: 'Crimson Badlands',
    subtitle: 'Terracotta Mesas & Sun-Carved Arches',
    groundHex: 0xa65236,
    accentHex: 0x7e3722,
    fogHex: 0xc88d72,
    mapHex: '#9d4c33',
  },
  volcanic_caldera: {
    id: 'volcanic_caldera',
    name: 'Obsidian Caldera',
    subtitle: 'Basalt Spires & Glowing Ember Crags',
    groundHex: 0x2d2a2d,
    accentHex: 0x5c2b22,
    fogHex: 0x6f6266,
    mapHex: '#3b3338',
  },
  mangrove_lagoon: {
    id: 'mangrove_lagoon',
    name: 'Tidal Mangrove Coast',
    subtitle: 'Turquoise Shallows & Stilt-Root Channels',
    groundHex: 0x597352,
    accentHex: 0x2e8282,
    fogHex: 0x8cc3c4,
    mapHex: '#367d7b',
  },
  savanna: {
    id: 'savanna',
    name: 'Golden Savanna',
    subtitle: 'Amber Grasslands & Flat-Topped Acacias',
    groundHex: 0xa68f45,
    accentHex: 0x7a6930,
    fogHex: 0xc7bc8c,
    mapHex: '#9e8944',
  },
};

export const SANCTUARIES: SanctuarySpec[] = [
  {
    id: 'temple_hollow',
    name: 'Sunken Temple Shrine',
    biome: 'jungle',
    x: 0,
    z: -34,
    rewardSkin: 'jade_temple',
    xpBonus: 85,
  },
  {
    id: 'oasis_cavern',
    name: 'Golden Oasis Grotto',
    biome: 'desert',
    x: -112,
    z: -48,
    rewardSkin: 'obsidian_gold',
    xpBonus: 120,
  },
  {
    id: 'highland_den',
    name: 'Eagle Crest Cave',
    biome: 'mountains',
    x: 98,
    z: -86,
    rewardSkin: 'coral_viper',
    xpBonus: 135,
  },
  {
    id: 'bamboo_shrine',
    name: 'Jade Mist Sanctuary',
    biome: 'bamboo_forest',
    x: 152,
    z: 18,
    rewardSkin: 'jade_temple',
    xpBonus: 150,
  },
  {
    id: 'caldera_vault',
    name: 'Obsidian Hearth Grotto',
    biome: 'volcanic_caldera',
    x: -16,
    z: -164,
    rewardSkin: 'obsidian_gold',
    xpBonus: 175,
  },
];

// Deterministic smooth pseudo-noise for terrain without external deps
function hash2(x: number, z: number): number {
  const n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function smoothNoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm(x: number, z: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 3; i++) {
    v += amp * (smoothNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.07;
    amp *= 0.48;
  }
  return v;
}

/**
 * Winding river meanders from the North-East highlands (+36, -185) through the central
 * jungle flank (+24, 0) down into the South-West Misty Swamp (-58, +185).
 */
export function getRiverCenterX(z: number): number {
  return 24 + Math.sin(z * 0.028) * 16 - Math.max(0, z - 15) * 0.44 + Math.max(0, -z - 40) * 0.14;
}

export function getRiverHalfWidth(z: number): number {
  const basin = Math.exp(-((z + 4) * (z + 4)) / 520) * 4.8;
  const marsh = z > 40 ? Math.min(8.5, (z - 40) * 0.08) : 0;
  return 6.5 + basin + marsh;
}

export function getRiverSignedDistance(x: number, z: number): number {
  const cx = getRiverCenterX(z);
  const hw = getRiverHalfWidth(z);
  return Math.abs(x - cx) - hw;
}

/**
 * Desert oasis pools: inner oasis at (-54, -38) and grand deep-dune oasis at (-118, -32)
 */
export function getOasisDistance(x: number, z: number): number {
  const d1 = Math.hypot(x - -54, z - -38) - 8.2;
  const d2 = Math.hypot(x - -118, z - -32) - 10.5;
  return Math.min(d1, d2);
}

/**
 * Tidal Mangrove Coast shallow lagoon channels in the South-East outer sector.
 */
export function getLagoonChannelDepth(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < 68 || x < 20 || z < 28) return 0;
  const deg = (Math.atan2(z, x) * 180) / Math.PI;
  if (deg < 24 || deg > 78) return 0;
  const sectorMask =
    smoothstep(24, 34, deg) *
    smoothstep(78, 68, deg) *
    smoothstep(68, 92, r) *
    smoothstep(PLAYABLE_RADIUS - 4, PLAYABLE_RADIUS - 26, r);
  const channelWave = smoothNoise(x * 0.045 + 3.1, z * 0.045 - 2.4);
  return sectorMask * smoothstep(0.46, 0.76, channelWave);
}

interface SectorDef {
  biome: BiomeId;
  centerDeg: number;
  halfSpanDeg: number;
}

// 8 balanced outer compass sectors encircling central Emerald Jungle & Azure Riverlands
const OUTER_SECTORS: readonly SectorDef[] = [
  { biome: 'volcanic_caldera', centerDeg: -84, halfSpanDeg: 20 }, // -104° .. -64° (North)
  { biome: 'mountains', centerDeg: -42, halfSpanDeg: 22 },        //  -64° .. -20° (North-East)
  { biome: 'bamboo_forest', centerDeg: 3, halfSpanDeg: 23 },      //  -20° .. +26° (East)
  { biome: 'mangrove_lagoon', centerDeg: 50, halfSpanDeg: 24 },   //  +26° .. +74° (South-East)
  { biome: 'swamp', centerDeg: 100, halfSpanDeg: 26 },            //  +74° .. +126° (South-West)
  { biome: 'savanna', centerDeg: 149, halfSpanDeg: 23 },          // +126° .. +172° (West-South-West)
  { biome: 'desert', centerDeg: -164, halfSpanDeg: 24 },          // +172° .. -140° (West)
  { biome: 'red_canyon', centerDeg: -122, halfSpanDeg: 18 },      // -140° .. -104° (North-West)
];

function angularDiffDeg(a: number, b: number): number {
  let d = ((a - b + 180) % 360 + 360) % 360 - 180;
  if (d < -180) d += 360;
  return Math.abs(d);
}

export function getBiomeAt(x: number, z: number): BiomeId {
  // Winding Riverlands corridor runs north-to-south through the valley
  const riverDist = getRiverSignedDistance(x, z);
  if (riverDist < 9.5 && z > -175 && z < 165) {
    return 'riverlands';
  }

  // Core starting Emerald Jungle around spawn (0, 6) and Sunken Temple (0, -34)
  const distFromCenter = Math.hypot(x, z + 6);
  if (distFromCenter < 48) {
    return 'jungle';
  }

  // Resolve cleanly into one of the 8 surrounding compass biomes
  const deg = (Math.atan2(z, x) * 180) / Math.PI;
  let bestBiome: BiomeId = 'jungle';
  let bestRatio = Infinity;
  for (const s of OUTER_SECTORS) {
    const ratio = angularDiffDeg(deg, s.centerDeg) / s.halfSpanDeg;
    if (ratio < bestRatio) {
      bestRatio = ratio;
      bestBiome = s.biome;
    }
  }
  return bestBiome;
}

export function getBiomeWeights(x: number, z: number): Record<BiomeId, number> {
  const w: Record<BiomeId, number> = {
    jungle: 0.005,
    riverlands: 0,
    swamp: 0,
    desert: 0,
    mountains: 0,
    bamboo_forest: 0,
    red_canyon: 0,
    volcanic_caldera: 0,
    mangrove_lagoon: 0,
    savanna: 0,
  };

  // Smooth river corridor weight
  const riverDist = getRiverSignedDistance(x, z);
  const riverZMask = smoothstep(-195, -165, z) * smoothstep(185, 155, z);
  w.riverlands = Math.max(0, 1 - Math.max(0, riverDist) / 16) * riverZMask;

  // Radial blend from central Emerald Jungle into outer 8 biomes
  const distFromCenter = Math.hypot(x, z + 6);
  const outerMask = smoothstep(38, 66, distFromCenter);
  const centerJungle = 1 - outerMask;

  const deg = (Math.atan2(z, x) * 180) / Math.PI;
  let outerSum = 0;
  for (const s of OUTER_SECTORS) {
    const d = angularDiffDeg(deg, s.centerDeg);
    const blendEdge = s.halfSpanDeg + 9;
    const innerEdge = Math.max(0, s.halfSpanDeg - 9);
    const sectorWeight = smoothstep(blendEdge, innerEdge, d);
    w[s.biome] = sectorWeight * outerMask;
    outerSum += w[s.biome];
  }

  if (outerSum > 0.0001) {
    const scale = outerMask / outerSum;
    for (const s of OUTER_SECTORS) {
      w[s.biome] *= scale;
    }
  }

  w.jungle = Math.max(0.02, centerJungle * (1 - w.riverlands * 0.72));

  let sum = 0;
  for (const id of ALL_BIOME_IDS) sum += w[id];
  for (const id of ALL_BIOME_IDS) w[id] /= sum;
  return w;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Continuous deterministic ground height at any world (x, z) across all 10 biomes.
 * Preserves the flat welcoming spawn clearing & temple trail around (0, 8) -> (0, -34),
 * recessed riverbed & oases, mangrove tidal channels, rolling dunes, bamboo terraces,
 * stepped red-canyon mesas, volcanic caldera ridges, and natural outer canyon rim beyond PLAYABLE_RADIUS.
 */
export function groundHeightAt(x: number, z: number): number {
  const w = getBiomeWeights(x, z);
  const n1 = fbm(x * 0.02, z * 0.02);
  const n2 = fbm(x * 0.058 + 17.3, z * 0.058 - 9.1);

  // Distinct geomorphology for each of the 10 biomes
  const jungleH = 0.55 + n1 * 1.15 + n2 * 0.28;
  const riverBankH = 0.25 + n1 * 0.45;
  const swampH = -0.16 + n1 * 0.52 + n2 * 0.16;
  const desertH = 1.15 + Math.sin(x * 0.08 + z * 0.038) * 1.35 + n1 * 0.95;
  const mountainH = 2.6 + Math.max(0, n1 + 0.35) * 6.2 + n2 * 0.95;

  // 5 New Biomes:
  // Jade Bamboo Grove: gentle tiered misty terraces
  const bambooH = 1.1 + Math.sin((x + z * 0.4) * 0.06) * 0.85 + n1 * 1.4 + n2 * 0.22;
  // Crimson Badlands: stepped red sandstone mesas & canyon floors
  const mesaRaw = Math.max(0, n1 + 0.28);
  const mesaStep = Math.floor(mesaRaw * 3.2) * 1.35 + smoothstep(0.25, 0.65, (mesaRaw * 3.2) % 1) * 1.35;
  const redCanyonH = 1.35 + mesaStep * 1.15 + n2 * 0.42;
  // Obsidian Caldera: rugged dark basalt ridges & sunken crater bowls
  const calderaCrater = Math.sin(Math.hypot(x + 12, z + 150) * 0.085) * 1.8;
  const calderaH = 2.1 + Math.abs(n1) * 4.8 + calderaCrater + n2 * 0.75;
  // Tidal Mangrove Coast: low warm sandbars & tidal mudflats
  const mangroveH = 0.12 + n1 * 0.62 + n2 * 0.18;
  // Golden Savanna: sweeping sunlit plains with occasional rocky kopje rises
  const savannaH = 0.85 + n1 * 0.95 + Math.max(0, n2 - 0.25) * 2.2;

  let h =
    jungleH * w.jungle +
    riverBankH * w.riverlands +
    swampH * w.swamp +
    desertH * w.desert +
    mountainH * w.mountains +
    bambooH * w.bamboo_forest +
    redCanyonH * w.red_canyon +
    calderaH * w.volcanic_caldera +
    mangroveH * w.mangrove_lagoon +
    savannaH * w.savanna;

  // Carve the winding river channel cleanly below WATER_LEVEL
  const riverDist = getRiverSignedDistance(x, z);
  if (riverDist < 7.5) {
    const carve = smoothstep(7.5, -2.5, riverDist);
    const riverbedY = -1.65 + n2 * 0.18;
    h = h * (1 - carve) + riverbedY * carve;
  }

  // Carve desert oasis pools
  const oasisDist = getOasisDistance(x, z);
  if (oasisDist < 5.5) {
    const carve = smoothstep(5.5, -2.2, oasisDist);
    h = h * (1 - carve) + -1.25 * carve;
  }

  // Carve shallow turquoise tidal channels inside Tidal Mangrove Coast
  const lagoonT = getLagoonChannelDepth(x, z);
  if (lagoonT > 0.01) {
    const lagoonBedY = -1.15 + n2 * 0.16;
    h = h * (1 - lagoonT) + lagoonBedY * lagoonT;
  }

  // Deep Tidal Mangrove Refuge Basin at (94, 102) that survives peak drought recession
  const mangrovePoolDist = Math.hypot(x - 94, z - 102) - 9.5;
  if (mangrovePoolDist < 5.5) {
    const carve = smoothstep(5.5, -2.2, mangrovePoolDist);
    h = h * (1 - carve) + -1.28 * carve;
  }

  // Flatten spawn clearing & ceremonial mossy trail from (0, 12) to (0, -36)
  if (Math.abs(x) < 16 && z < 18 && z > -42) {
    const trailMask =
      smoothstep(16, 6, Math.abs(x)) *
      smoothstep(18, 10, z) *
      smoothstep(-42, -32, z);
    const trailHeight = 0.45 + Math.sin(z * 0.08) * 0.12;
    h = h * (1 - trailMask) + trailHeight * trailMask;
  }

  // Natural outer canyon rim beyond playable radius (no box walls!)
  const radial = Math.hypot(x, z);
  if (radial > PLAYABLE_RADIUS - 8) {
    const rimT = smoothstep(PLAYABLE_RADIUS - 8, WORLD_RADIUS - 14, radial);
    const ridgeNoise = 1 + smoothNoise(x * 0.045, z * 0.045) * 0.85;
    h += rimT * rimT * 28 * ridgeNoise;
  }

  return h;
}

export function isPointInWater(x: number, z: number): boolean {
  return groundHeightAt(x, z) < WATER_LEVEL - 0.05;
}

export function getSurfaceHeightAt(x: number, z: number): number {
  const g = groundHeightAt(x, z);
  return Math.max(g, WATER_LEVEL);
}

/**
 * Checks if a coordinate lies on the central spawn vista corridor or near sanctuaries
 * that must stay clear of blocking tree trunks or rocks.
 */
export function isSpawnVistaCorridor(x: number, z: number): boolean {
  if (Math.abs(x) < 7.5 && z <= 14 && z >= -40) return true;
  for (const s of SANCTUARIES) {
    if (Math.hypot(x - s.x, z - s.z) < 8.5) return true;
  }
  return false;
}
