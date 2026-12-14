import * as THREE from 'three';
import type { SkinPatternSpec, SpeciesSpec } from '../types';

export interface ScaleTexturePair {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export function createSnakeScaleTextures(
  skin: SkinPatternSpec,
  species: SpeciesSpec,
  maxAnisotropy: number,
): ScaleTexturePair {
  const size = 512;

  // Color albedo canvas
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  // Blend species base tint subtly with selected skin pattern
  const primary =
    skin.id === 'emerald_canopy' && species.id !== 'wild'
      ? species.primaryColor
      : skin.primaryColor;
  const secondary =
    skin.id === 'emerald_canopy' && species.id !== 'wild'
      ? species.secondaryColor
      : skin.secondaryColor;
  const belly =
    skin.id === 'emerald_canopy' && species.id !== 'wild'
      ? species.bellyColor
      : skin.bellyColor;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, size, size);

  // Subtle dorsal-to-ventral gradient across V (bottom ~18% lighter ventral belly scutes)
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0.0, secondary);
  grad.addColorStop(0.22, primary);
  grad.addColorStop(0.74, primary);
  grad.addColorStop(0.85, belly);
  grad.addColorStop(1.0, belly);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Species / Skin pattern markings (dorsal + flanks)
  ctx.save();
  if (skin.patternType === 'bands') {
    ctx.fillStyle = secondary;
    for (let x = 0; x < size; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 44, 0);
      ctx.quadraticCurveTo(x + 54, size * 0.4, x + 40, size * 0.8);
      ctx.lineTo(x + 4, size * 0.8);
      ctx.quadraticCurveTo(x - 6, size * 0.4, x, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(238, 212, 138, 0.32)';
    for (let x = 44; x < size; x += 96) {
      ctx.fillRect(x, 0, 8, size * 0.78);
    }
  } else if (skin.patternType === 'reticulated') {
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 11;
    for (let x = -size; x < size * 2; x += 84) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + size * 0.74, size * 0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + size * 0.74, 0);
      ctx.lineTo(x, size * 0.8);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(232, 208, 140, 0.24)';
    ctx.lineWidth = 3;
    for (let x = -size + 6; x < size * 2; x += 84) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + size * 0.74, size * 0.8);
      ctx.stroke();
    }
  } else if (skin.patternType === 'jade_scales') {
    ctx.fillStyle = secondary;
    for (let y = 22; y < size * 0.78; y += 52) {
      for (let x = 28; x < size; x += 68) {
        const ox = x + (Math.floor(y / 52) % 2) * 34;
        ctx.beginPath();
        ctx.ellipse(ox, y, 24, 14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(206, 184, 102, 0.36)';
    ctx.lineWidth = 3;
    for (let y = 22; y < size * 0.78; y += 52) {
      for (let x = 28; x < size; x += 68) {
        const ox = x + (Math.floor(y / 52) % 2) * 34;
        ctx.beginPath();
        ctx.arc(ox, y, 11, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  } else {
    // Organic diamond dorsal saddles with subtle pale rim accents
    for (let x = 24; x < size; x += 102) {
      ctx.fillStyle = secondary;
      ctx.beginPath();
      ctx.moveTo(x + 32, 12);
      ctx.lineTo(x + 74, size * 0.38);
      ctx.lineTo(x + 32, size * 0.68);
      ctx.lineTo(x - 10, size * 0.38);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(232, 218, 165, 0.24)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Side flank ocelli spots
      ctx.fillStyle = 'rgba(18, 28, 16, 0.32)';
      ctx.beginPath();
      ctx.ellipse(x + 82, size * 0.62, 14, 9, 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Bump & Roughness canvases
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d')!;
  // Interstitial skin seams are rougher (#d8d8d8); raised scale crowns are glossier (#585858)
  rCtx.fillStyle = '#d4d4d4';
  rCtx.fillRect(0, 0, size, size);

  // Overlapping keeled dorsal & lateral scales (top 82% of texture)
  const scaleW = 24;
  const scaleH = 20;
  const dorsalLimitY = size * 0.83;
  for (let row = 0; row < Math.ceil(dorsalLimitY / scaleH) + 1; row++) {
    const y = row * scaleH;
    const offset = (row % 2) * (scaleW * 0.5);
    for (let col = -1; col < Math.ceil(size / scaleW) + 1; col++) {
      const x = col * scaleW + offset;
      const rx = scaleW * 0.52;
      const ry = scaleH * 0.58;

      // Subtle overlapping diamond-rounded reptile scale outline in color
      ctx.strokeStyle = 'rgba(8, 14, 9, 0.34)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();

      // Subtle top crown sheen + central dorsal keel ridge
      ctx.strokeStyle = 'rgba(255, 250, 232, 0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(x, y - 1.5, rx * 0.72, ry * 0.65, 0, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 252, 238, 0.11)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(x, y - ry * 0.45);
      ctx.lineTo(x, y + ry * 0.5);
      ctx.stroke();

      // Bump height dome + central keel highlight
      const bg = bCtx.createRadialGradient(x, y - 2, 1.5, x, y, rx * 1.05);
      bg.addColorStop(0, '#f2f2f2');
      bg.addColorStop(0.55, '#b6b6b6');
      bg.addColorStop(0.88, '#585858');
      bg.addColorStop(1, '#222222');
      bCtx.fillStyle = bg;
      bCtx.beginPath();
      bCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();

      // Roughness map: scale centers catch sun/rain sheen cleanly
      const rg = rCtx.createRadialGradient(x, y - 2, 1, x, y, rx);
      rg.addColorStop(0, '#525252');
      rg.addColorStop(0.68, '#7a7a7a');
      rg.addColorStop(1, '#d8d8d8');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.ellipse(x, y, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  // Ventral belly scute plates (bottom 17% of texture)
  const scuteH = 18;
  for (let y = Math.floor(dorsalLimitY); y < size; y += scuteH) {
    ctx.strokeStyle = 'rgba(42, 36, 22, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();

    bCtx.fillStyle = '#c8c8c8';
    bCtx.fillRect(0, y + 2, size, scuteH - 4);
    bCtx.fillStyle = '#363636';
    bCtx.fillRect(0, y, size, 2);

    rCtx.fillStyle = '#6c6c6c';
    rCtx.fillRect(0, y + 2, size, scuteH - 3);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = Math.min(8, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = Math.min(8, maxAnisotropy);

  return { map, bumpMap, roughnessMap };
}

export function createTerrainColorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Neutral high-value organic base so biome vertex colors carry rich hues cleanly
  ctx.fillStyle = '#d9dbd2';
  ctx.fillRect(0, 0, size, size);

  let seed = 88;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Broad dappled soil / moss / humus blotches (tiled wrap-friendly)
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 28;
    const v = Math.floor(178 + rand() * 68);
    const warm = Math.floor((rand() - 0.5) * 18);
    ctx.fillStyle = `rgba(${Math.min(255, v + warm)},${Math.min(255, v + 5)},${Math.max(120, v - 10)},0.20)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Scattered fallen forest leaf litter & organic twigs
  for (let i = 0; i < 520; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 2.5 + rand() * 5.2;
    const ry = 1.2 + rand() * 2.5;
    const rot = rand() * Math.PI;
    const v = Math.floor(148 + rand() * 64);
    ctx.fillStyle = `rgba(${v + 16},${v + 2},${Math.max(90, v - 22)},0.28)`;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine organic grass blades & moss fibers
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 8;
    const ang = rand() * Math.PI * 2;
    const v = Math.floor(145 + rand() * 98);
    ctx.strokeStyle = `rgba(${v - 4},${Math.min(255, v + 10)},${Math.max(100, v - 12)},0.30)`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Tiny earth pebbles / mineral grit specks
  for (let i = 0; i < 700; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 2.2;
    const v = Math.floor(132 + rand() * 90);
    ctx.fillStyle = `rgba(${v},${v},${v - 6},0.28)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createLeafCanopyTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  // Deep shaded under-canopy backdrop so bright foreground leaves pop with 3D depth
  ctx.fillStyle = '#73826d';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#383838';
  bCtx.fillRect(0, 0, size, size);

  let seed = 314;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Three layered passes: deep shadow leaves -> mid foliage -> sunlit canopy fronds with midribs
  for (let pass = 0; pass < 3; pass++) {
    const count = pass === 0 ? 520 : pass === 1 ? 680 : 480;
    for (let i = 0; i < count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = (pass === 0 ? 11 : pass === 1 ? 9 : 7) + rand() * 14;
      const ry = rx * (0.34 + rand() * 0.24);
      const rot = rand() * Math.PI;
      const baseL = pass === 0 ? 115 : pass === 1 ? 168 : 208;
      const l = Math.min(252, Math.floor(baseL + rand() * 44));

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.fillStyle = `rgb(${Math.max(60, l - 14)}, ${Math.min(255, l + 12)}, ${Math.max(55, l - 22)})`;
      ctx.beginPath();
      ctx.moveTo(-rx, 0);
      ctx.quadraticCurveTo(0, -ry, rx, 0);
      ctx.quadraticCurveTo(0, ry, -rx, 0);
      ctx.closePath();
      ctx.fill();

      // Subtle central leaf midrib vein on mid & top leaves
      if (pass > 0) {
        ctx.strokeStyle = `rgba(${Math.min(255, l + 24)}, ${Math.min(255, l + 28)}, ${l - 4}, 0.35)`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-rx * 0.78, 0);
        ctx.lineTo(rx * 0.78, 0);
        ctx.stroke();
      }
      ctx.restore();

      const bv = Math.min(250, Math.floor((pass === 0 ? 75 : pass === 1 ? 138 : 192) + rand() * 54));
      bCtx.save();
      bCtx.translate(x, y);
      bCtx.rotate(rot);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.beginPath();
      bCtx.moveTo(-rx * 0.92, 0);
      bCtx.quadraticCurveTo(0, -ry * 0.92, rx * 0.92, 0);
      bCtx.quadraticCurveTo(0, ry * 0.92, -rx * 0.92, 0);
      bCtx.closePath();
      bCtx.fill();
      bCtx.restore();
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = Math.min(4, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = Math.min(4, maxAnisotropy);

  return { map, bumpMap };
}

export function createBarkTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  ctx.fillStyle = '#5c4631';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#7c7c7c';
  bCtx.fillRect(0, 0, size, size);

  let seed = 519;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Vertical fibrous bark ridges and deep dark furrows
  for (let i = 0; i < 190; i++) {
    const x = rand() * size;
    const w = 1.5 + rand() * 5.5;
    const ridge = rand() > 0.42;
    const v = ridge ? Math.floor(96 + rand() * 36) : Math.floor(42 + rand() * 28);
    ctx.fillStyle = `rgb(${v + 12}, ${v - 2}, ${Math.max(18, v - 18)})`;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    const wave = (rand() - 0.5) * 8;
    ctx.quadraticCurveTo(x + wave, size * 0.5, x + (rand() - 0.5) * 4, size);
    ctx.lineTo(x + w, size);
    ctx.quadraticCurveTo(x + wave + w, size * 0.5, x + w, 0);
    ctx.closePath();
    ctx.fill();

    const bv = ridge ? Math.floor(155 + rand() * 80) : Math.floor(32 + rand() * 45);
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(x, 0, w, size);
  }

  // Horizontal knot rings & tropical bark lichen/moss flecks
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 8;
    if (rand() < 0.55) {
      // Soft jungle moss clinging to bark crevices
      ctx.fillStyle = `rgba(66, 98, 48, ${0.14 + rand() * 0.24})`;
    } else {
      // Pale bark lichen patch
      ctx.fillStyle = `rgba(148, 146, 122, ${0.1 + rand() * 0.16})`;
    }
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.8, r * 1.25, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 3);
  map.anisotropy = Math.min(4, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 3);
  bumpMap.anisotropy = Math.min(4, maxAnisotropy);

  return { map, bumpMap };
}

export function createTerrainBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // Broad soil clods & shallow depressions
  for (let i = 0; i < 500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 5 + rand() * 16;
    const v = Math.floor(96 + rand() * 68);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine pebbles, leaf edges, and grass grain
  for (let i = 0; i < 3200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 1 + rand() * 4.5;
    const v = Math.floor(72 + rand() * 140);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(32, 32);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

export function createStoneTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d')!;

  ctx.fillStyle = '#75756a';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#8a8a8a';
  bCtx.fillRect(0, 0, size, size);

  // Carved stone blocks & moss crevices
  let seed = 109;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + offset;
      const shade = Math.floor(104 + rand() * 26);
      ctx.fillStyle = `rgb(${shade}, ${shade - 2}, ${shade - 10})`;
      ctx.fillRect(x + 2, y + 2, 60, 60);

      bCtx.fillStyle = `rgb(${shade + 40}, ${shade + 40}, ${shade + 40})`;
      bCtx.fillRect(x + 3, y + 3, 58, 58);
    }
  }

  // Moss patches near joints
  for (let i = 0; i < 280; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2 + rand() * 11;
    ctx.fillStyle = `rgba(52, 88, 42, ${0.15 + rand() * 0.25})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.anisotropy = Math.min(8, maxAnisotropy);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  bumpMap.anisotropy = Math.min(8, maxAnisotropy);

  return { map, bumpMap };
}

export function createWaterBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  const pi2 = Math.PI * 2;
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      const u = (x / size) * pi2;
      const v = (y / size) * pi2;
      // Seamless multi-frequency directional river ripples
      const w1 = Math.sin(u * 3 + Math.sin(v * 2) * 1.2) * 0.42;
      const w2 = Math.cos(v * 5 - u * 2) * 0.34;
      const w3 = Math.sin(u * 7 + v * 6) * 0.24;
      const val = Math.floor(128 + (w1 + w2 + w3) * 62);
      ctx.fillStyle = `rgb(${val},${val},${val})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  tex.anisotropy = Math.min(4, maxAnisotropy);
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.08,
    size / 2,
    size / 2,
    size * 0.48,
  );
  grad.addColorStop(0, 'rgba(6, 12, 8, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 12, 8, 0.32)');
  grad.addColorStop(1, 'rgba(6, 12, 8, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
