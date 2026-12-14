import * as THREE from 'three';
import type { EnvironmentState } from '../environment';
import { PLAYABLE_RADIUS, WATER_LEVEL, groundHeightAt, isPointInWater } from '../terrain';

const STAR_COUNT = 420;
const FIREFLY_COUNT = 110;
const POLLEN_COUNT = 75;
const CLOUD_COUNT = 34;
const PUDDLE_COUNT = 38;
const BUTTERFLY_COUNT = 18;
const AMBIENT_BIRD_COUNT = 7;

interface CloudSlot {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  speedMult: number;
}

interface FireflySlot {
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  radius: number;
}

interface PuddleSlot {
  x: number;
  y: number;
  z: number;
  maxScale: number;
  rot: number;
}

interface ButterflySlot {
  baseX: number;
  baseY: number;
  baseZ: number;
  radius: number;
  speed: number;
  phase: number;
  flapSpeed: number;
}

interface AmbientBirdSlot {
  centerX: number;
  centerZ: number;
  altitude: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
  scale: number;
}

/**
 * 3D Celestial, Atmospheric & Ambient Ecosystem Rig:
 * Procedural horizon-gradient sky dome, Sun & Moon discs, night starfield,
 * drifting tinted clouds, subtle filtered jungle sunlight shafts, fluttering
 * butterflies, distant soaring canopy birds, drifting sunlit pollen, nocturnal
 * fireflies, rain-formed reflective ground puddles, and branching lightning bolts.
 */
export class AtmosphereSystem {
  public readonly group = new THREE.Group();

  private readonly skyDome: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;

  private readonly sunMesh: THREE.Mesh;
  private readonly sunMat: THREE.MeshBasicMaterial;
  private readonly moonMesh: THREE.Mesh;
  private readonly moonMat: THREE.MeshBasicMaterial;

  private readonly starPoints: THREE.Points;
  private readonly starMat: THREE.PointsMaterial;

  private readonly cloudInst: THREE.InstancedMesh;
  private readonly cloudMat: THREE.MeshStandardMaterial;
  private readonly clouds: CloudSlot[] = [];

  private readonly sunShaftGroup = new THREE.Group();
  private readonly sunShaftMat: THREE.ShaderMaterial;
  private readonly sunShaftMeshes: THREE.Mesh[] = [];

  private readonly fireflyPoints: THREE.Points;
  private readonly fireflyMat: THREE.PointsMaterial;
  private readonly fireflies: FireflySlot[] = [];
  private readonly fireflyPosArr: Float32Array;

  private readonly pollenPoints: THREE.Points;
  private readonly pollenMat: THREE.PointsMaterial;
  private readonly pollens: FireflySlot[] = [];
  private readonly pollenPosArr: Float32Array;

  private readonly butterflyLeftInst: THREE.InstancedMesh;
  private readonly butterflyRightInst: THREE.InstancedMesh;
  private readonly butterflyMat: THREE.MeshBasicMaterial;
  private readonly butterflies: ButterflySlot[] = [];

  private readonly birdLeftInst: THREE.InstancedMesh;
  private readonly birdRightInst: THREE.InstancedMesh;
  private readonly birdBodyInst: THREE.InstancedMesh;
  private readonly birdMat: THREE.MeshStandardMaterial;
  private readonly ambientBirds: AmbientBirdSlot[] = [];

  private readonly puddleInst: THREE.InstancedMesh;
  private readonly puddleMat: THREE.MeshPhysicalMaterial;
  private readonly puddles: PuddleSlot[] = [];

  private readonly lightningBolt: THREE.LineSegments;
  private readonly lightningMat: THREE.LineBasicMaterial;

  private readonly dummy = new THREE.Object3D();
  private readonly dummySub = new THREE.Object3D();
  private readonly tmpCol = new THREE.Color();
  private readonly zenithDay = new THREE.Color(0x3b7aa8);
  private readonly zenithGolden = new THREE.Color(0x52648f);
  private readonly zenithTwilight = new THREE.Color(0x1b2442);
  private readonly zenithNight = new THREE.Color(0x07101c);
  private readonly zenithBlood = new THREE.Color(0x2a0810);
  private readonly zenithStorm = new THREE.Color(0x2a373f);
  private readonly cloudDay = new THREE.Color(0xf4f0e4);
  private readonly cloudWarm = new THREE.Color(0xe89c62);
  private readonly cloudStorm = new THREE.Color(0x455056);
  private readonly cloudNight = new THREE.Color(0x283645);
  private readonly cloudBlood = new THREE.Color(0x6b2024);
  private readonly moonSilver = new THREE.Color(0xdbe8f8);
  private readonly moonBlood = new THREE.Color(0xe83b2e);
  private readonly fireflyLime = new THREE.Color(0xd9f578);
  private readonly fireflyEmber = new THREE.Color(0xff5a36);
  private readonly shaftWarm = new THREE.Color(0xffdfa3);
  private readonly shaftGold = new THREE.Color(0xffb463);
  private readonly sunDirVec = new THREE.Vector3(0.4, 0.7, -0.5);
  private elapsed = 0;

  constructor() {
    let seed = 7717;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // 0. Procedural Atmospheric Horizon-Gradient Sky Dome
    const skyGeo = new THREE.SphereGeometry(195, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x3f7ea8) },
        uHorizonColor: { value: new THREE.Color(0x98c2b3) },
        uSunDir: { value: new THREE.Vector3(0.4, 0.65, -0.45).normalize() },
        uSunGlowColor: { value: new THREE.Color(0xffe5ae) },
        uSunGlowStrength: { value: 0.35 },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenithColor;
        uniform vec3 uHorizonColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunGlowColor;
        uniform float uSunGlowStrength;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          float grad = pow(h, 0.56);
          vec3 col = mix(uHorizonColor, uZenithColor, grad);
          // Warm scattering glow around the sun near horizon and clear sky
          float sunDot = max(0.0, dot(normalize(vDir), normalize(uSunDir)));
          float halo = pow(sunDot, 7.0) * 0.42 + pow(sunDot, 42.0) * 0.55;
          col += uSunGlowColor * halo * uSunGlowStrength * smoothstep(-0.08, 0.12, vDir.y);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -10;
    this.group.add(this.skyDome);

    // 1. Sun & Moon discs
    const sunGeo = new THREE.SphereGeometry(6.5, 16, 12);
    this.sunMat = new THREE.MeshBasicMaterial({
      color: 0xfff0c2,
      fog: false,
      transparent: true,
      opacity: 0.95,
    });
    this.sunMesh = new THREE.Mesh(sunGeo, this.sunMat);
    this.group.add(this.sunMesh);

    const moonGeo = new THREE.SphereGeometry(4.4, 14, 12);
    this.moonMat = new THREE.MeshBasicMaterial({
      color: 0xdbe8f8,
      fog: false,
      transparent: true,
      opacity: 0.9,
    });
    this.moonMesh = new THREE.Mesh(moonGeo, this.moonMat);
    this.group.add(this.moonMesh);

    // 2. Night Starfield
    const starGeo = new THREE.BufferGeometry();
    const starPos = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(0.14 + rand() * 0.86);
      const r = 165;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xe6f0ff,
      size: 1.5,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.starPoints.frustumCulled = false;
    this.group.add(this.starPoints);

    // 3. Drifting Volumetric Cloud Deck
    const cloudGeo = new THREE.IcosahedronGeometry(6.5, 1);
    cloudGeo.scale(1.8, 0.36, 1.15);
    this.cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf4f0e4,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.72,
      fog: true,
    });
    this.cloudInst = new THREE.InstancedMesh(cloudGeo, this.cloudMat, CLOUD_COUNT);
    this.cloudInst.frustumCulled = false;
    for (let i = 0; i < CLOUD_COUNT; i++) {
      this.clouds.push({
        x: (rand() - 0.5) * 280,
        y: 44 + rand() * 24,
        z: (rand() - 0.5) * 280,
        sx: 0.9 + rand() * 1.6,
        sy: 0.7 + rand() * 0.8,
        sz: 0.9 + rand() * 1.4,
        speedMult: 0.65 + rand() * 0.75,
      });
    }
    this.group.add(this.cloudInst);

    // 4. Subtle Filtered Sunlight Shafts (God-Rays) through the Jungle Canopy
    const shaftGeo = new THREE.CylinderGeometry(0.65, 2.85, 16.5, 12, 1, true);
    shaftGeo.translate(0, -8.25, 0);
    this.sunShaftMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xffdfa3) },
        uOpacity: { value: 0.08 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalV = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          // Soft fade at top canopy entry, soft fade before ground, soft cylindrical edge falloff
          float vertFade = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float edge = abs(dot(normalize(vNormalV), normalize(vViewPos)));
          float radialFade = pow(edge, 1.65);
          float alpha = vertFade * radialFade * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    const shaftCoords: Array<[number, number]> = [
      [-6.5, -1.5],
      [6.8, -5.5],
      [-5.2, -13.5],
      [5.6, -17.5],
      [-3.5, -24.5],
      [4.2, -28.0],
      [-12.5, -6.5],
      [13.5, -11.0],
      [-9.5, 8.5],
      [10.2, 6.2],
      [-15.5, 18.0],
      [17.5, -2.0],
    ];
    for (const [sx, sz] of shaftCoords) {
      const mesh = new THREE.Mesh(shaftGeo, this.sunShaftMat);
      mesh.position.set(sx, groundHeightAt(sx, sz) + 15.2, sz);
      mesh.renderOrder = 3;
      this.sunShaftGroup.add(mesh);
      this.sunShaftMeshes.push(mesh);
    }
    this.group.add(this.sunShaftGroup);

    // 5. Nocturnal Jungle Fireflies
    const ffGeo = new THREE.BufferGeometry();
    this.fireflyPosArr = new Float32Array(FIREFLY_COUNT * 3);
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 5 + Math.sqrt(rand()) * 68;
      const fx = Math.cos(ang) * dist;
      const fz = Math.sin(ang) * dist;
      const fy = Math.max(WATER_LEVEL + 0.6, groundHeightAt(fx, fz) + 0.8 + rand() * 2.4);
      this.fireflies.push({
        baseX: fx,
        baseY: fy,
        baseZ: fz,
        phase: rand() * Math.PI * 2,
        speed: 0.7 + rand() * 1.1,
        radius: 0.8 + rand() * 1.8,
      });
      this.fireflyPosArr[i * 3] = fx;
      this.fireflyPosArr[i * 3 + 1] = fy;
      this.fireflyPosArr[i * 3 + 2] = fz;
    }
    ffGeo.setAttribute('position', new THREE.BufferAttribute(this.fireflyPosArr, 3));
    this.fireflyMat = new THREE.PointsMaterial({
      color: 0xd9f578,
      size: 0.28,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireflyPoints = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflyPoints.frustumCulled = false;
    this.group.add(this.fireflyPoints);

    // 6. Sunlit Jungle Floating Pollen / Spore Motes (Daytime Atmosphere)
    const pollenGeo = new THREE.BufferGeometry();
    this.pollenPosArr = new Float32Array(POLLEN_COUNT * 3);
    for (let i = 0; i < POLLEN_COUNT; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 3 + Math.sqrt(rand()) * 36;
      const px = Math.cos(ang) * dist;
      const pz = -6 + Math.sin(ang) * dist;
      const py = Math.max(WATER_LEVEL + 0.5, groundHeightAt(px, pz) + 0.65 + rand() * 3.8);
      this.pollens.push({
        baseX: px,
        baseY: py,
        baseZ: pz,
        phase: rand() * Math.PI * 2,
        speed: 0.35 + rand() * 0.55,
        radius: 0.6 + rand() * 1.4,
      });
      this.pollenPosArr[i * 3] = px;
      this.pollenPosArr[i * 3 + 1] = py;
      this.pollenPosArr[i * 3 + 2] = pz;
    }
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(this.pollenPosArr, 3));
    this.pollenMat = new THREE.PointsMaterial({
      color: 0xf6ecc2,
      size: 0.14,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.pollenPoints = new THREE.Points(pollenGeo, this.pollenMat);
    this.pollenPoints.frustumCulled = false;
    this.group.add(this.pollenPoints);

    // 7. Fluttering Jungle Butterflies (Morpho-Blue & Golden Tropical Butterflies)
    const wingGeo = new THREE.PlaneGeometry(0.24, 0.19);
    wingGeo.rotateX(-Math.PI / 2);
    wingGeo.translate(0.12, 0, 0); // pivot cleanly at thorax centerline
    this.butterflyMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.butterflyLeftInst = new THREE.InstancedMesh(wingGeo, this.butterflyMat, BUTTERFLY_COUNT);
    this.butterflyRightInst = new THREE.InstancedMesh(wingGeo, this.butterflyMat, BUTTERFLY_COUNT);
    this.butterflyLeftInst.frustumCulled = false;
    this.butterflyRightInst.frustumCulled = false;

    const bPalette = [0x4cc4f0, 0xf2ca52, 0xeb9b46, 0x8be2b6];
    for (let i = 0; i < BUTTERFLY_COUNT; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 3.5 + Math.sqrt(rand()) * 28;
      const bx = Math.cos(ang) * dist;
      const bz = -6 + Math.sin(ang) * dist;
      const by = Math.max(WATER_LEVEL + 0.7, groundHeightAt(bx, bz) + 0.85 + rand() * 1.9);
      this.butterflies.push({
        baseX: bx,
        baseY: by,
        baseZ: bz,
        radius: 1.4 + rand() * 2.6,
        speed: 0.55 + rand() * 0.65,
        phase: rand() * Math.PI * 2,
        flapSpeed: 9.5 + rand() * 5.0,
      });
      this.tmpCol.setHex(bPalette[i % bPalette.length]);
      this.butterflyLeftInst.setColorAt(i, this.tmpCol);
      this.butterflyRightInst.setColorAt(i, this.tmpCol);
    }
    if (this.butterflyLeftInst.instanceColor) this.butterflyLeftInst.instanceColor.needsUpdate = true;
    if (this.butterflyRightInst.instanceColor) this.butterflyRightInst.instanceColor.needsUpdate = true;
    this.group.add(this.butterflyLeftInst, this.butterflyRightInst);

    // 8. Distant Soaring Ambient Canopy Birds (High Overhead Gliding)
    const birdWingGeo = new THREE.ConeGeometry(0.28, 1.35, 3);
    birdWingGeo.rotateZ(-Math.PI / 2);
    birdWingGeo.scale(1.0, 0.16, 0.85);
    birdWingGeo.translate(0.62, 0, 0);
    const birdBodyGeo = new THREE.ConeGeometry(0.16, 0.85, 5);
    birdBodyGeo.rotateX(Math.PI / 2);
    this.birdMat = new THREE.MeshStandardMaterial({
      color: 0x26322d,
      roughness: 0.75,
      metalness: 0.05,
    });
    this.birdLeftInst = new THREE.InstancedMesh(birdWingGeo, this.birdMat, AMBIENT_BIRD_COUNT);
    this.birdRightInst = new THREE.InstancedMesh(birdWingGeo, this.birdMat, AMBIENT_BIRD_COUNT);
    this.birdBodyInst = new THREE.InstancedMesh(birdBodyGeo, this.birdMat, AMBIENT_BIRD_COUNT);
    this.birdLeftInst.frustumCulled = false;
    this.birdRightInst.frustumCulled = false;
    this.birdBodyInst.frustumCulled = false;

    for (let i = 0; i < AMBIENT_BIRD_COUNT; i++) {
      this.ambientBirds.push({
        centerX: (rand() - 0.5) * 44,
        centerZ: (rand() - 0.5) * 44 - 8,
        altitude: 22 + rand() * 14,
        rx: 20 + rand() * 24,
        rz: 18 + rand() * 22,
        speed: 0.16 + rand() * 0.12,
        phase: rand() * Math.PI * 2,
        scale: 0.78 + rand() * 0.42,
      });
    }
    this.group.add(this.birdLeftInst, this.birdRightInst, this.birdBodyInst);

    // 9. Lowland Reflective Rain Puddles
    const puddleGeo = new THREE.CircleGeometry(1, 14);
    puddleGeo.rotateX(-Math.PI / 2);
    this.puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b595c,
      roughness: 0.06,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.puddleInst = new THREE.InstancedMesh(puddleGeo, this.puddleMat, PUDDLE_COUNT);
    this.puddleInst.frustumCulled = false;

    let attempts = 0;
    while (this.puddles.length < PUDDLE_COUNT && attempts < 400) {
      attempts++;
      const ang = rand() * Math.PI * 2;
      const r = 6 + Math.sqrt(rand()) * (PLAYABLE_RADIUS - 14);
      const px = Math.cos(ang) * r;
      const pz = Math.sin(ang) * r;
      if (isPointInWater(px, pz)) continue;
      const py = groundHeightAt(px, pz);
      if (py > 2.2) continue;
      this.puddles.push({
        x: px,
        y: py + 0.038,
        z: pz,
        maxScale: 1.4 + rand() * 2.4,
        rot: rand() * Math.PI * 2,
      });
    }
    this.group.add(this.puddleInst);

    // 10. Jagged Branching Storm Lightning Bolt
    const boltVerts = new Float32Array([
      // Main trunk segments (top y=62 down to ground y=0)
      0, 62, 0, -2.2, 52, 0.8,
      -2.2, 52, 0.8, 1.8, 42, -0.5,
      1.8, 42, -0.5, -3.1, 31, 0.9,
      -3.1, 31, 0.9, 1.4, 21, -0.4,
      1.4, 21, -0.4, -1.6, 10, 0.5,
      -1.6, 10, 0.5, 0.4, 0, 0,
      // Upper fork branch
      -2.2, 52, 0.8, -7.8, 41, 2.2,
      -7.8, 41, 2.2, -10.4, 33, 2.8,
      // Mid fork branch
      1.8, 42, -0.5, 7.2, 31, -1.8,
      7.2, 31, -1.8, 9.6, 23, -2.4,
      // Lower fork branch
      -3.1, 31, 0.9, -7.2, 20, 1.5,
    ]);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(boltVerts, 3));
    this.lightningMat = new THREE.LineBasicMaterial({
      color: 0xeef7ff,
      transparent: true,
      opacity: 0,
      fog: false,
    });
    this.lightningBolt = new THREE.LineSegments(boltGeo, this.lightningMat);
    this.lightningBolt.visible = false;
    this.group.add(this.lightningBolt);
  }

  public update(
    dt: number,
    env: EnvironmentState,
    anchorX: number,
    anchorZ: number,
    weatherEffectsEnabled: boolean,
    horizonColor?: THREE.Color,
  ): void {
    this.elapsed += dt;

    const dayFactor = Math.max(0, Math.min(1, (env.sunElevation + 0.12) / 0.65));
    const warmT = Math.exp(-Math.pow((env.sunElevation - 0.12) / 0.22, 2));
    const twilightT = Math.exp(-Math.pow((env.worldHour - 19.8) / 1.2, 2));

    // 0. Update Procedural Sky Gradient Dome
    this.skyDome.position.set(anchorX, 0, anchorZ);
    if (horizonColor) {
      this.skyMat.uniforms.uHorizonColor.value.copy(horizonColor);
    }
    this.tmpCol
      .copy(this.zenithNight)
      .lerp(this.zenithDay, dayFactor)
      .lerp(this.zenithGolden, warmT * 0.55)
      .lerp(this.zenithTwilight, twilightT * 0.5)
      .lerp(this.zenithStorm, Math.min(0.85, env.rainIntensity * 0.65 + env.cloudCover * 0.3));
    const bloodT = env.bloodMoonIntensity;
    if (bloodT > 0.01) {
      this.tmpCol.lerp(this.zenithBlood, bloodT * 0.82);
    }
    if (env.lightningFlash > 0.1) {
      this.tmpCol.lerp(this.cloudDay, env.lightningFlash * 0.6);
    }
    this.skyMat.uniforms.uZenithColor.value.copy(this.tmpCol);

    // 1. Sun & Moon discs
    const skyDist = 148;
    const sunX = anchorX + env.sunAzimuth * skyDist;
    const sunY = env.sunElevation * skyDist;
    const sunZ = anchorZ - 42;
    this.sunMesh.position.set(sunX, sunY, sunZ);
    this.sunMesh.visible = sunY > -14;
    this.sunMat.color.setHex(0xfff4d4).lerp(this.cloudWarm, warmT * 0.72);
    this.sunMat.opacity = Math.max(0.08, (1 - env.cloudCover * 0.75) * Math.min(1, (sunY + 14) / 24));

    this.sunDirVec.set(env.sunAzimuth * skyDist, sunY, -42).normalize();
    this.skyMat.uniforms.uSunDir.value.copy(this.sunDirVec);
    this.skyMat.uniforms.uSunGlowColor.value.copy(this.sunMat.color);
    this.skyMat.uniforms.uSunGlowStrength.value =
      Math.max(0, dayFactor * (1 - env.cloudCover * 0.75) * (0.4 + warmT * 0.55));

    const moonX = anchorX - env.sunAzimuth * skyDist;
    const moonY = Math.max(-env.sunElevation * skyDist, bloodT > 0.1 ? 38 * bloodT : -99);
    const moonZ = anchorZ + 38;
    this.moonMesh.position.set(moonX, moonY, moonZ);
    this.moonMesh.visible = moonY > -12 || bloodT > 0.15;
    this.moonMesh.scale.setScalar(1 + bloodT * 0.45);
    this.moonMat.color.copy(this.moonSilver).lerp(this.moonBlood, bloodT);
    this.moonMat.opacity = Math.max(
      bloodT * 0.85,
      Math.max(0.1, (1 - env.cloudCover * 0.65) * Math.min(1, (moonY + 12) / 22)),
    );

    // 2. Stars
    this.starPoints.position.set(anchorX, 0, anchorZ);
    this.starPoints.visible = env.starVisibility > 0.02;
    this.starMat.opacity = env.starVisibility * 0.92;

    // 3. Filtered Canopy Sunlight Shafts (peak in morning/golden hour/mist, off at night/storm)
    const mistBoost = env.weather === 'morning_mist' ? 1.38 : 1.0;
    const shaftStrength =
      dayFactor *
      Math.max(0, 1 - env.rainIntensity * 1.4 - Math.max(0, env.cloudCover - 0.55) * 1.5) *
      (0.55 + warmT * 0.55) *
      mistBoost;
    this.sunShaftGroup.visible = weatherEffectsEnabled && shaftStrength > 0.08;
    if (this.sunShaftGroup.visible) {
      this.sunShaftMat.uniforms.uOpacity.value = Math.min(0.11, shaftStrength * 0.082);
      this.sunShaftMat.uniforms.uColor.value.copy(this.shaftWarm).lerp(this.shaftGold, warmT * 0.75);
      const tiltZ = -env.sunAzimuth * 0.28;
      const tiltX = 0.16;
      for (let i = 0; i < this.sunShaftMeshes.length; i++) {
        const m = this.sunShaftMeshes[i];
        m.rotation.set(tiltX, 0, tiltZ + Math.sin(this.elapsed * 0.35 + i) * 0.025);
      }
    }

    // 4. Drifting Clouds
    this.cloudInst.visible = weatherEffectsEnabled && env.cloudCover > 0.05;
    if (this.cloudInst.visible) {
      const windDrift = (1.4 + env.windStrength * 9.5) * dt;
      this.tmpCol
        .copy(this.cloudNight)
        .lerp(this.cloudDay, dayFactor)
        .lerp(this.cloudWarm, warmT * 0.65)
        .lerp(this.cloudStorm, env.rainIntensity * 0.78 + env.cloudCover * 0.22);
      if (bloodT > 0.01) {
        this.tmpCol.lerp(this.cloudBlood, bloodT * 0.65);
      }
      if (env.lightningFlash > 0.15) {
        this.tmpCol.lerp(this.cloudDay, env.lightningFlash * 0.8);
      }
      this.cloudMat.color.copy(this.tmpCol);
      this.cloudMat.opacity = Math.min(0.88, 0.25 + env.cloudCover * 0.6);

      const scaleByCover = 0.55 + env.cloudCover * 0.72;
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        c.x += windDrift * c.speedMult;
        if (c.x > 140) c.x -= 280;
        this.dummy.position.set(anchorX + c.x, c.y, anchorZ + c.z);
        this.dummy.rotation.set(0, i * 0.4, 0);
        this.dummy.scale.set(c.sx * scaleByCover, c.sy * scaleByCover, c.sz * scaleByCover);
        this.dummy.updateMatrix();
        this.cloudInst.setMatrixAt(i, this.dummy.matrix);
      }
      this.cloudInst.instanceMatrix.needsUpdate = true;
    }

    // 5. Nocturnal Jungle Fireflies (shift into drifting crimson embers during Blood Moon!)
    const emberFactor = Math.max(env.fireflyFactor, bloodT * 0.85);
    this.fireflyPoints.visible = weatherEffectsEnabled && emberFactor > 0.04;
    if (this.fireflyPoints.visible) {
      this.fireflyMat.color.copy(this.fireflyLime).lerp(this.fireflyEmber, bloodT);
      this.fireflyMat.opacity = emberFactor * (0.72 + Math.sin(this.elapsed * 3.2) * 0.22);
      const posAttr = this.fireflyPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.fireflies.length; i++) {
        const f = this.fireflies[i];
        const t = this.elapsed * f.speed + f.phase;
        this.fireflyPosArr[i * 3] = f.baseX + Math.cos(t) * f.radius;
        this.fireflyPosArr[i * 3 + 1] = f.baseY + Math.sin(t * 1.7) * 0.45;
        this.fireflyPosArr[i * 3 + 2] = f.baseZ + Math.sin(t * 0.9) * f.radius;
      }
      posAttr.needsUpdate = true;
    }

    // 6. Daytime Sunlit Jungle Pollen Motes
    const pollenAlpha = dayFactor * Math.max(0, 1 - env.rainIntensity * 2.0);
    this.pollenPoints.visible = weatherEffectsEnabled && pollenAlpha > 0.12;
    if (this.pollenPoints.visible) {
      this.pollenMat.opacity = pollenAlpha * 0.46;
      const posAttr = this.pollenPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.pollens.length; i++) {
        const p = this.pollens[i];
        const t = this.elapsed * p.speed + p.phase;
        this.pollenPosArr[i * 3] = p.baseX + Math.cos(t) * p.radius + Math.sin(this.elapsed * 0.4) * env.windStrength * 1.2;
        this.pollenPosArr[i * 3 + 1] = p.baseY + Math.sin(t * 1.25) * 0.42;
        this.pollenPosArr[i * 3 + 2] = p.baseZ + Math.sin(t * 0.85) * p.radius;
      }
      posAttr.needsUpdate = true;
    }

    // 7. Fluttering Jungle Butterflies (calm daylight only)
    const showButterflies = weatherEffectsEnabled && dayFactor > 0.35 && env.rainIntensity < 0.15;
    this.butterflyLeftInst.visible = showButterflies;
    this.butterflyRightInst.visible = showButterflies;
    if (showButterflies) {
      for (let i = 0; i < this.butterflies.length; i++) {
        const b = this.butterflies[i];
        const t = this.elapsed * b.speed + b.phase;
        const bx = b.baseX + Math.cos(t) * b.radius;
        const bz = b.baseZ + Math.sin(t * 1.35) * b.radius * 0.85;
        const by = b.baseY + Math.sin(t * 2.4) * 0.38;
        const heading = Math.atan2(-Math.sin(t) * b.radius, Math.cos(t * 1.35) * b.radius * 1.15);
        const flap = Math.sin(this.elapsed * b.flapSpeed + b.phase) * 0.92;

        // Right wing (+X)
        this.dummy.position.set(bx, by, bz);
        this.dummy.rotation.set(0, heading, flap);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.butterflyRightInst.setMatrixAt(i, this.dummy.matrix);

        // Left wing (mirrored across thorax)
        this.dummySub.position.set(bx, by, bz);
        this.dummySub.rotation.set(0, heading, -flap);
        this.dummySub.scale.set(-1, 1, 1);
        this.dummySub.updateMatrix();
        this.butterflyLeftInst.setMatrixAt(i, this.dummySub.matrix);
      }
      this.butterflyLeftInst.instanceMatrix.needsUpdate = true;
      this.butterflyRightInst.instanceMatrix.needsUpdate = true;
    }

    // 8. Distant Ambient Soaring Canopy Birds
    const showBirds = weatherEffectsEnabled && dayFactor > 0.12 && env.rainIntensity < 0.55;
    this.birdLeftInst.visible = showBirds;
    this.birdRightInst.visible = showBirds;
    this.birdBodyInst.visible = showBirds;
    if (showBirds) {
      for (let i = 0; i < this.ambientBirds.length; i++) {
        const bd = this.ambientBirds[i];
        const t = this.elapsed * bd.speed + bd.phase;
        const bx = anchorX * 0.35 + bd.centerX + Math.cos(t) * bd.rx;
        const bz = anchorZ * 0.35 + bd.centerZ + Math.sin(t) * bd.rz;
        const by = bd.altitude + Math.sin(t * 2.0) * 1.4;
        const vx = -Math.sin(t) * bd.rx;
        const vz = Math.cos(t) * bd.rz;
        const heading = Math.atan2(vx, vz);
        // Gentle slow soaring wingbeats punctuated by long glides
        const beatCycle = Math.max(0, Math.sin(this.elapsed * 0.55 + bd.phase));
        const wingFlap = Math.sin(this.elapsed * 6.2 + bd.phase) * 0.38 * beatCycle;

        this.dummy.position.set(bx, by, bz);
        this.dummy.rotation.set(0, heading, 0.14);
        this.dummy.scale.setScalar(bd.scale);
        this.dummy.updateMatrix();
        this.birdBodyInst.setMatrixAt(i, this.dummy.matrix);

        this.dummySub.position.set(bx, by, bz);
        this.dummySub.rotation.set(0, heading, 0.14 + wingFlap);
        this.dummySub.scale.set(bd.scale, bd.scale, bd.scale);
        this.dummySub.updateMatrix();
        this.birdRightInst.setMatrixAt(i, this.dummySub.matrix);

        this.dummySub.rotation.set(0, heading, 0.14 - wingFlap);
        this.dummySub.scale.set(-bd.scale, bd.scale, bd.scale);
        this.dummySub.updateMatrix();
        this.birdLeftInst.setMatrixAt(i, this.dummySub.matrix);
      }
      this.birdBodyInst.instanceMatrix.needsUpdate = true;
      this.birdLeftInst.instanceMatrix.needsUpdate = true;
      this.birdRightInst.instanceMatrix.needsUpdate = true;
    }

    // 9. Rain-formed Ground Puddles
    const puddleFactor = Math.max(0, Math.min(1, (env.surfaceWetness - 0.18) / 0.65));
    this.puddleInst.visible = weatherEffectsEnabled && puddleFactor > 0.02;
    if (this.puddleInst.visible) {
      this.puddleMat.opacity = puddleFactor * 0.62;
      for (let i = 0; i < this.puddles.length; i++) {
        const p = this.puddles[i];
        const s = p.maxScale * (0.35 + puddleFactor * 0.65);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(0, p.rot, 0);
        this.dummy.scale.set(s, 1, s * 0.78);
        this.dummy.updateMatrix();
        this.puddleInst.setMatrixAt(i, this.dummy.matrix);
      }
      this.puddleInst.instanceMatrix.needsUpdate = true;
    }

    // 10. Branching Storm Lightning Bolt Spike
    if (weatherEffectsEnabled && env.lightningFlash > 0.32) {
      if (!this.lightningBolt.visible) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 56 + Math.random() * 42;
        this.lightningBolt.position.set(anchorX + Math.cos(ang) * dist, 2, anchorZ + Math.sin(ang) * dist);
        this.lightningBolt.rotation.y = Math.random() * Math.PI * 2;
      }
      this.lightningBolt.visible = true;
      this.lightningMat.opacity = Math.min(0.98, env.lightningFlash * 1.25);
    } else {
      this.lightningBolt.visible = false;
    }
  }

  public dispose(): void {
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    this.sunMesh.geometry.dispose();
    this.sunMat.dispose();
    this.moonMesh.geometry.dispose();
    this.moonMat.dispose();
    this.starPoints.geometry.dispose();
    this.starMat.dispose();
    this.cloudInst.geometry.dispose();
    this.cloudMat.dispose();
    if (this.sunShaftMeshes.length > 0) this.sunShaftMeshes[0].geometry.dispose();
    this.sunShaftMat.dispose();
    this.fireflyPoints.geometry.dispose();
    this.fireflyMat.dispose();
    this.pollenPoints.geometry.dispose();
    this.pollenMat.dispose();
    this.butterflyLeftInst.geometry.dispose();
    this.butterflyMat.dispose();
    this.birdLeftInst.geometry.dispose();
    this.birdBodyInst.geometry.dispose();
    this.birdMat.dispose();
    this.puddleInst.geometry.dispose();
    this.puddleMat.dispose();
    this.lightningBolt.geometry.dispose();
    this.lightningMat.dispose();
  }
}
