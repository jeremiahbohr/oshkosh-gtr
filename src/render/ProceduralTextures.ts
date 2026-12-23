/**
 * ProceduralTextures — Generates PBR texture maps (diffuse, roughness, bump, emissive)
 * and a twilight Vice City PMREM environment map once at startup.
 *
 * Gives cars realistic clearcoat reflections, streets wet-asphalt sheen, and skyscrapers
 * architectural glass/mullion depth while staying 100% self-contained with zero external images.
 */

import * as THREE from 'three';
import type { AvatarFaceStyle, AvatarGender, CityId, GasStationSpec } from '../shared/types';

export interface FacadeMaterialSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roomGrid: [number, number];
}

export interface CityTexturePack {
  facades: FacadeMaterialSet[];
  asphaltMap: THREE.CanvasTexture;
  asphaltRoughness: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  asphaltNormal: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  sidewalkNormal: THREE.CanvasTexture;
  boardwalkMap: THREE.CanvasTexture;
  boardwalkBump: THREE.CanvasTexture;
  boardwalkNormal: THREE.CanvasTexture;
  brickMap: THREE.CanvasTexture;
  brickBump: THREE.CanvasTexture;
  brickNormal: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  concreteNormal: THREE.CanvasTexture;
  stuccoMap: THREE.CanvasTexture;
  stuccoBump: THREE.CanvasTexture;
  stuccoNormal: THREE.CanvasTexture;
  limestoneMap: THREE.CanvasTexture;
  limestoneBump: THREE.CanvasTexture;
  limestoneNormal: THREE.CanvasTexture;
  corrugatedMetalMap: THREE.CanvasTexture;
  corrugatedMetalBump: THREE.CanvasTexture;
  corrugatedMetalNormal: THREE.CanvasTexture;
  palmBarkMap: THREE.CanvasTexture;
  palmBarkBump: THREE.CanvasTexture;
  palmBarkNormal: THREE.CanvasTexture;
  carGrilleMap: THREE.CanvasTexture;
  carLicensePlateMap: THREE.CanvasTexture;
  carTireTreadMap: THREE.CanvasTexture;
  fabricWeaveBump: THREE.CanvasTexture;
  denimMap: THREE.CanvasTexture;
  characterFaceMap: THREE.CanvasTexture;
  interiorTileMap: THREE.CanvasTexture;
  interiorTileRoughness: THREE.CanvasTexture;
  dinerCheckeredMap: THREE.CanvasTexture;
  woodPlankMap: THREE.CanvasTexture;
  woodPlankBump: THREE.CanvasTexture;
  ceilingGridMap: THREE.CanvasTexture;
  ceilingGridEmissive: THREE.CanvasTexture;
  interiorWallMap: THREE.CanvasTexture;
  interiorWallBump: THREE.CanvasTexture;
  garageSlabMap: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  cloudTexture: THREE.CanvasTexture;
  sandMap: THREE.CanvasTexture;
  sandNormal: THREE.CanvasTexture;
  oceanMap: THREE.CanvasTexture;
  waterNormalMap: THREE.CanvasTexture;
  leafCanopyMap: THREE.CanvasTexture;
  palmFrondMap: THREE.CanvasTexture;
  skyDome: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  underglowAlpha: THREE.CanvasTexture;
  headlightGlow: THREE.CanvasTexture;
}

/**
 * Converts a tileable grayscale height/bump canvas into a crisp wrap-safe Sobel tangent-space
 * normal map (`THREE.NoColorSpace` linear RGB). Optionally injects subtle per-pane architectural
 * glass warpage so skyscraper reflections shimmer organically from window to window.
 */
export function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength = 2.4,
  repeatX = 1,
  repeatY = 1,
  glassPaneWarp = false,
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const c = sampleH(x, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      let dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      let dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;

      // Subtle architectural curtain-wall glass pillow/warp inside recessed glass panes
      if (glassPaneWarp && c < 0.22) {
        const cellX = (x % 52) / 52 - 0.5;
        const cellY = (y % 38) / 38 - 0.5;
        const paneSeed = Math.sin(Math.floor(x / 52) * 12.9898 + Math.floor(y / 38) * 78.233);
        dx += cellX * 0.08 + paneSeed * 0.032;
        dy += cellY * 0.08 - paneSeed * 0.026;
      }

      let nx = -dx;
      let ny = dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  const tex = new THREE.CanvasTexture(outCanvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Updates anisotropic filtering across all tiled ground, road, and facade PBR textures. */
export function applyTexturePackAnisotropy(
  pack: CityTexturePack,
  anisotropy: number,
  maxSupported = 16,
): void {
  const target = Math.max(1, Math.min(anisotropy, maxSupported));
  const list: THREE.Texture[] = [
    pack.asphaltMap,
    pack.asphaltRoughness,
    pack.asphaltBump,
    pack.asphaltNormal,
    pack.sidewalkMap,
    pack.sidewalkBump,
    pack.sidewalkNormal,
    pack.boardwalkMap,
    pack.boardwalkBump,
    pack.boardwalkNormal,
    pack.brickMap,
    pack.brickBump,
    pack.brickNormal,
    pack.concreteMap,
    pack.concreteBump,
    pack.concreteNormal,
    pack.stuccoMap,
    pack.stuccoBump,
    pack.stuccoNormal,
    pack.limestoneMap,
    pack.limestoneBump,
    pack.limestoneNormal,
    pack.corrugatedMetalMap,
    pack.corrugatedMetalBump,
    pack.corrugatedMetalNormal,
    pack.grassMap,
    pack.grassNormal,
    pack.sandMap,
    pack.sandNormal,
    pack.waterNormalMap,
  ];
  for (const f of pack.facades) {
    list.push(f.map, f.roughnessMap, f.emissiveMap, f.bumpMap, f.normalMap);
  }
  for (const tex of list) {
    if (tex.anisotropy !== target) {
      tex.anisotropy = target;
      tex.needsUpdate = true;
    }
  }
}

export function createCityTextures(): CityTexturePack {
  const asphalt = createWetAsphaltPack();
  const sidewalk = createSidewalkPack();
  const boardwalk = createBoardwalkWoodPack();
  const brick = createBrickWallPack();
  const concrete = createArchitecturalConcretePack();
  const stucco = createMiamiStuccoPack();
  const limestone = createLimestonePack();
  const corrugated = createCorrugatedMetalPack();
  const palmBark = createPalmBarkPack();
  const interiorTile = createInteriorTilePack();
  const woodPlank = createWoodPlankPack();
  const ceilingGrid = createCeilingGridPack();
  const interiorWall = createInteriorWallPack();
  const grassMap = createTropicalGrassTexture();
  const sandMap = createSandTexture();

  return {
    facades: [
      // 0: Silver/Blue Mirror Curtain-Wall Glass
      createSkyscraperFacadePack({
        pattern: 'curtain_wall',
        concreteColor: '#1e3a5f',
        trimColor: '#94a3b8',
        glassTop: '#16324f',
        glassBottom: '#2b5876',
        warmRoom: '#e0f2fe',
        accentA: '#fef3c7',
        accentB: '#7dd3fc',
        hasNeonBands: false,
        seedOffset: 11,
      }),
      // 1: Champagne Limestone Art Deco Ribs
      createSkyscraperFacadePack({
        pattern: 'art_deco_ribs',
        concreteColor: '#9c8d79',
        trimColor: '#c8bba7',
        glassTop: '#1c2434',
        glassBottom: '#2a3447',
        warmRoom: '#fef08a',
        accentA: '#fed7aa',
        accentB: '#bae6fd',
        hasNeonBands: false,
        seedOffset: 23,
      }),
      // 2: Emerald & Chrome Corporate Ribbon
      createSkyscraperFacadePack({
        pattern: 'ribbon_modern',
        concreteColor: '#0e3b38',
        trimColor: '#cbd5e1',
        glassTop: '#0b2928',
        glassBottom: '#164e4a',
        warmRoom: '#d1fae5',
        accentA: '#fef9c3',
        accentB: '#5eead4',
        hasNeonBands: false,
        seedOffset: 37,
      }),
      // 3: Bronze & Smoked Glass Modernist (Seagram-inspired)
      createSkyscraperFacadePack({
        pattern: 'curtain_wall',
        concreteColor: '#33261f',
        trimColor: '#695245',
        glassTop: '#1f1612',
        glassBottom: '#3c2c22',
        warmRoom: '#fde68a',
        accentA: '#fdba74',
        accentB: '#fef3c7',
        hasNeonBands: false,
        seedOffset: 49,
      }),
      // 4: Precast Concrete Brutalist Ribbon
      createSkyscraperFacadePack({
        pattern: 'ribbon_modern',
        concreteColor: '#64748b',
        trimColor: '#94a3b8',
        glassTop: '#0f172a',
        glassBottom: '#1e293b',
        warmRoom: '#fef3c7',
        accentA: '#e2e8f0',
        accentB: '#93c5fd',
        hasNeonBands: false,
        seedOffset: 61,
      }),
      // 5: Terracotta & Sandstone Masonry
      createSkyscraperFacadePack({
        pattern: 'masonry_paired',
        concreteColor: '#6b382d',
        trimColor: '#b4947a',
        glassTop: '#18181b',
        glassBottom: '#27272a',
        warmRoom: '#fde68a',
        accentA: '#fed7aa',
        accentB: '#fef9c3',
        hasNeonBands: false,
        seedOffset: 73,
      }),
      // 6: Obsidian Slate & Gold Executive
      createSkyscraperFacadePack({
        pattern: 'art_deco_ribs',
        concreteColor: '#18181b',
        trimColor: '#3f3f46',
        glassTop: '#09090b',
        glassBottom: '#1c1917',
        warmRoom: '#fcd34d',
        accentA: '#f59e0b',
        accentB: '#fef3c7',
        hasNeonBands: true,
        bandColor: '#f59e0b',
        seedOffset: 89,
      }),
      // 7: Restrained Vice Twilight Indigo
      createSkyscraperFacadePack({
        pattern: 'vice_grid',
        concreteColor: '#151c36',
        trimColor: '#242f54',
        glassTop: '#0a1026',
        glassBottom: '#141e3d',
        warmRoom: '#ffe6a7',
        accentA: '#00f0ff',
        accentB: '#ff2e93',
        hasNeonBands: true,
        bandColor: '#00f0ff',
        seedOffset: 101,
      }),
      // 8: Miami Off-White Coastal Deco
      createSkyscraperFacadePack({
        pattern: 'masonry_paired',
        concreteColor: '#cbd5e1',
        trimColor: '#e2e8f0',
        glassTop: '#0f293a',
        glassBottom: '#164e63',
        warmRoom: '#fef9c3',
        accentA: '#99f6e4',
        accentB: '#fecdd3',
        hasNeonBands: false,
        seedOffset: 113,
      }),
    ],
    asphaltMap: asphalt.map,
    asphaltRoughness: asphalt.roughness,
    asphaltBump: asphalt.bump,
    asphaltNormal: heightCanvasToNormalTexture(asphalt.bump.image as HTMLCanvasElement, 2.2, 4, 1),
    sidewalkMap: sidewalk.map,
    sidewalkBump: sidewalk.bump,
    sidewalkNormal: heightCanvasToNormalTexture(sidewalk.bump.image as HTMLCanvasElement, 2.6, 64, 54),
    boardwalkMap: boardwalk.map,
    boardwalkBump: boardwalk.bump,
    boardwalkNormal: heightCanvasToNormalTexture(boardwalk.bump.image as HTMLCanvasElement, 2.8, 1, 1),
    brickMap: brick.map,
    brickBump: brick.bump,
    brickNormal: heightCanvasToNormalTexture(brick.bump.image as HTMLCanvasElement, 3.0, 3, 3),
    concreteMap: concrete.map,
    concreteBump: concrete.bump,
    concreteNormal: heightCanvasToNormalTexture(concrete.bump.image as HTMLCanvasElement, 2.5, 3, 2),
    stuccoMap: stucco.map,
    stuccoBump: stucco.bump,
    stuccoNormal: heightCanvasToNormalTexture(stucco.bump.image as HTMLCanvasElement, 2.2, 2, 2),
    limestoneMap: limestone.map,
    limestoneBump: limestone.bump,
    limestoneNormal: heightCanvasToNormalTexture(limestone.bump.image as HTMLCanvasElement, 2.8, 3, 3),
    corrugatedMetalMap: corrugated.map,
    corrugatedMetalBump: corrugated.bump,
    corrugatedMetalNormal: heightCanvasToNormalTexture(corrugated.bump.image as HTMLCanvasElement, 3.4, 3, 2),
    palmBarkMap: palmBark.map,
    palmBarkBump: palmBark.bump,
    palmBarkNormal: heightCanvasToNormalTexture(palmBark.bump.image as HTMLCanvasElement, 3.1, 1, 5),
    carGrilleMap: createCarGrilleTexture(),
    carLicensePlateMap: createLicensePlateTexture(),
    carTireTreadMap: createCarTireTreadTexture(),
    fabricWeaveBump: createFabricWeaveBump(),
    denimMap: createDenimTexture(),
    characterFaceMap: createCharacterFaceTexture(),
    interiorTileMap: interiorTile.map,
    interiorTileRoughness: interiorTile.roughness,
    dinerCheckeredMap: createDinerCheckeredTexture(),
    woodPlankMap: woodPlank.map,
    woodPlankBump: woodPlank.bump,
    ceilingGridMap: ceilingGrid.map,
    ceilingGridEmissive: ceilingGrid.emissive,
    interiorWallMap: interiorWall.map,
    interiorWallBump: interiorWall.bump,
    garageSlabMap: createGarageSlabTexture(),
    grassMap,
    grassNormal: heightCanvasToNormalTexture(grassMap.image as HTMLCanvasElement, 2.4, 26, 26),
    cloudTexture: createCloudPuffTexture(),
    sandMap,
    sandNormal: heightCanvasToNormalTexture(sandMap.image as HTMLCanvasElement, 2.1, 8, 36),
    oceanMap: createOceanTexture(),
    waterNormalMap: createWaterWaveNormalTexture(),
    leafCanopyMap: createBotanicalLeafClusterTexture(),
    palmFrondMap: createPalmFrondCutoutTexture(),
    skyDome: createViceSkyTexture(),
    contactShadow: createContactShadowTexture(),
    underglowAlpha: createUnderglowAlphaTexture(),
    headlightGlow: createHeadlightConeTexture(),
  };
}

/**
 * Generates a realistic coastal Miami sky + warm city horizon PMREM environment probe so
 * metallic cars, glass windshields, wet rain-slick asphalt, and skyscrapers catch crisp
 * realistic sky & warm city reflections (eliminating flat neon stripe artifacts!).
 */
export function createViceEnvironmentMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Natural coastal sky + warm city horizon dome
  const envCanvas = document.createElement('canvas');
  envCanvas.width = 256;
  envCanvas.height = 128;
  const ectx = envCanvas.getContext('2d')!;
  const eg = ectx.createLinearGradient(0, 0, 0, 128);
  eg.addColorStop(0.0, '#1e3a5f');
  eg.addColorStop(0.32, '#4b79a1');
  eg.addColorStop(0.49, '#e2c29d');
  eg.addColorStop(0.55, '#3b4252');
  eg.addColorStop(1.0, '#161a22');
  ectx.fillStyle = eg;
  ectx.fillRect(0, 0, 256, 128);
  const envTex = new THREE.CanvasTexture(envCanvas);
  envTex.colorSpace = THREE.SRGBColorSpace;

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(50, 24, 16),
    new THREE.MeshBasicMaterial({ map: envTex, side: THREE.BackSide }),
  );
  envScene.add(dome);

  // Warm sunlight specular lobe + subtle urban streetlight bounce strips
  const sunStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 18),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff1d6').multiplyScalar(2.4) }),
  );
  sunStrip.position.set(42, 16, -8);
  sunStrip.lookAt(0, 0, 0);
  envScene.add(sunStrip);

  const skyBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#93c5fd').multiplyScalar(1.3) }),
  );
  skyBounce.position.set(-34, 20, 18);
  skyBounce.lookAt(0, 0, 0);
  envScene.add(skyBounce);

  const cityGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(48, 7),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fbbf24').multiplyScalar(1.15) }),
  );
  cityGlow.position.set(-20, 4, -36);
  cityGlow.lookAt(0, 0, 0);
  envScene.add(cityGlow);

  const rt = pmrem.fromScene(envScene, 0.04);
  envTex.dispose();
  pmrem.dispose();
  return rt.texture;
}

type FacadePattern =
  | 'curtain_wall'
  | 'art_deco_ribs'
  | 'ribbon_modern'
  | 'masonry_paired'
  | 'vice_grid';

interface FacadePackOptions {
  pattern: FacadePattern;
  concreteColor: string;
  trimColor: string;
  glassTop: string;
  glassBottom: string;
  warmRoom: string;
  accentA: string;
  accentB: string;
  hasNeonBands: boolean;
  bandColor?: string;
  seedOffset: number;
}

function createSkyscraperFacadePack(opts: FacadePackOptions): FacadeMaterialSet {
  const {
    pattern,
    concreteColor,
    trimColor,
    glassTop,
    glassBottom,
    warmRoom,
    accentA,
    accentB,
    hasNeonBands,
    bandColor,
    seedOffset,
  } = opts;
  const W = 512;
  const H = 512;

  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = W;
  diffCanvas.height = H;
  const dctx = diffCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rctx = roughCanvas.getContext('2d')!;

  const emisCanvas = document.createElement('canvas');
  emisCanvas.width = W;
  emisCanvas.height = H;
  const ectx = emisCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bctx = bumpCanvas.getContext('2d')!;

  // Base masonry / metal cladding with micro-grain weathering & architectural depth
  dctx.fillStyle = concreteColor;
  dctx.fillRect(0, 0, W, H);
  rctx.fillStyle = pattern === 'curtain_wall' ? '#4a4a4a' : '#d2d2d2';
  rctx.fillRect(0, 0, W, H);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);
  bctx.fillStyle = '#9a9a9a';
  bctx.fillRect(0, 0, W, H);

  let seed = seedOffset * 131 + concreteColor.charCodeAt(1) * 97;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Subtle stone/concrete micro-texture + vertical rainwater weathering streaks
  for (let i = 0; i < 2400; i++) {
    const gx = Math.floor(rand() * W);
    const gy = Math.floor(rand() * H);
    dctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.06)';
    dctx.fillRect(gx, gy, 3, 2);
    bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#858585';
    bctx.fillRect(gx, gy, 3, 2);
  }
  if (pattern !== 'curtain_wall') {
    for (let s = 0; s < 38; s++) {
      const sx = rand() * W;
      const sy = rand() * H;
      const sh = 18 + rand() * 55;
      dctx.fillStyle = 'rgba(15, 18, 26, 0.09)';
      dctx.fillRect(sx, sy, 2 + rand() * 3, sh);
    }
  }

  const paintGlass = (
    wx: number,
    wy: number,
    ww: number,
    wh: number,
    litThreshold: number,
    withBlind = true,
  ): void => {
    // Deep recessed glass plane in bump map + mirror-gloss specular roughness
    bctx.fillStyle = '#242424';
    bctx.fillRect(wx, wy, ww, wh);
    bctx.fillStyle = '#e0e0e0';
    bctx.fillRect(wx - 1, wy + wh, ww + 2, 2); // protruding window sill catches sun!
    rctx.fillStyle = '#121212';
    rctx.fillRect(wx, wy, ww, wh);

    const glassGrad = dctx.createLinearGradient(wx, wy, wx, wy + wh);
    glassGrad.addColorStop(0, glassTop);
    glassGrad.addColorStop(0.55, glassBottom);
    glassGrad.addColorStop(1, glassTop);
    dctx.fillStyle = glassGrad;
    dctx.fillRect(wx, wy, ww, wh);

    // Subtle diagonal coastal sky reflection streak across glass pane
    dctx.fillStyle = 'rgba(219, 234, 254, 0.12)';
    dctx.beginPath();
    dctx.moveTo(wx, wy + wh * 0.45);
    dctx.lineTo(wx + ww * 0.65, wy);
    dctx.lineTo(wx + ww, wy);
    dctx.lineTo(wx + ww * 0.25, wy + wh);
    dctx.lineTo(wx, wy + wh);
    dctx.closePath();
    dctx.fill();

    const roll = rand();
    if (roll > litThreshold) {
      const roomColor =
        roll < 0.78 ? warmRoom : roll < 0.92 ? accentA : accentB;
      const alpha = 0.36 + rand() * 0.44;
      const blindDrop = withBlind && rand() < 0.42 ? wh * (0.24 + rand() * 0.28) : 0;

      // Interior room gradient (brighter ceiling fluorescent strip + softer lower wall/desk depth!)
      const roomGrad = dctx.createLinearGradient(wx, wy + blindDrop, wx, wy + wh);
      roomGrad.addColorStop(0, roomColor);
      roomGrad.addColorStop(0.28, roomColor);
      roomGrad.addColorStop(1, 'rgba(20, 24, 34, 0.72)');
      dctx.fillStyle = roomGrad;
      dctx.globalAlpha = alpha;
      dctx.fillRect(wx + 1, wy + blindDrop + 1, ww - 2, wh - blindDrop - 2);
      dctx.globalAlpha = 1;

      // Crisp ceiling light strip inside office
      dctx.fillStyle = '#ffffff';
      dctx.globalAlpha = alpha * 0.55;
      dctx.fillRect(wx + 3, wy + blindDrop + 2, Math.max(2, ww - 6), 2);
      dctx.globalAlpha = 1;

      // Subtle desk/partition silhouette at bottom of office window
      if (ww >= 18 && rand() < 0.55) {
        dctx.fillStyle = 'rgba(15, 20, 30, 0.55)';
        dctx.fillRect(wx + 2, wy + wh - Math.max(3, wh * 0.22), ww * (0.35 + rand() * 0.35), wh * 0.2);
      }

      ectx.fillStyle = roomColor;
      ectx.globalAlpha = alpha * 0.65;
      ectx.fillRect(wx + 1, wy + blindDrop + 1, ww - 2, wh - blindDrop - 2);
      ectx.globalAlpha = 1;

      // Venetian blind horizontal slats on top drop
      if (blindDrop > 3) {
        dctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
        for (let by = wy + 2; by < wy + blindDrop; by += 3) {
          dctx.fillRect(wx + 1, by, ww - 2, 1.2);
        }
      }
    }

    // Top lintel ambient-occlusion recess shadow inside every window frame
    dctx.fillStyle = 'rgba(4, 7, 15, 0.52)';
    dctx.fillRect(wx, wy, ww, Math.max(2, wh * 0.14));
    dctx.fillStyle = 'rgba(4, 7, 15, 0.32)';
    dctx.fillRect(wx, wy, 1.5, wh);
  };

  if (pattern === 'curtain_wall') {
    const cols = 10;
    const rows = 14;
    const cellW = W / cols;
    const cellH = H / rows;
    for (let r = 0; r < rows; r++) {
      // Structural spandrel floor slab band + aluminum mullion
      dctx.fillStyle = concreteColor;
      dctx.fillRect(0, r * cellH, W, 6.5);
      dctx.fillStyle = trimColor;
      dctx.fillRect(0, r * cellH + 5.5, W, 2.2);
      bctx.fillStyle = '#e8e8e8';
      bctx.fillRect(0, r * cellH, W, 7);
      for (let c = 0; c < cols; c++) {
        dctx.fillStyle = trimColor;
        dctx.fillRect(c * cellW, r * cellH, 3.6, cellH);
        bctx.fillStyle = '#dcdcdc';
        bctx.fillRect(c * cellW, r * cellH, 3.6, cellH);
        paintGlass(c * cellW + 4, r * cellH + 8, cellW - 5, cellH - 9, 0.56);
      }
    }
  } else if (pattern === 'art_deco_ribs') {
    const cols = 8;
    const rows = 14;
    const cellW = W / cols;
    const cellH = H / rows;
    // Fluted full-height limestone/slate pilasters with deep stone relief
    for (let c = 0; c < cols; c++) {
      dctx.fillStyle = trimColor;
      dctx.fillRect(c * cellW, 0, 18, H);
      dctx.fillStyle = 'rgba(255,255,255,0.16)';
      dctx.fillRect(c * cellW + 2, 0, 4, H);
      dctx.fillStyle = 'rgba(0,0,0,0.22)';
      dctx.fillRect(c * cellW + 15, 0, 3, H);
      bctx.fillStyle = '#f0f0f0';
      bctx.fillRect(c * cellW, 0, 18, H);
    }
    for (let r = 0; r < rows; r++) {
      dctx.fillStyle = concreteColor;
      dctx.fillRect(0, r * cellH, W, 8);
      dctx.fillStyle = 'rgba(0,0,0,0.25)';
      dctx.fillRect(0, r * cellH + 7, W, 2);
      bctx.fillStyle = '#d4d4d4';
      bctx.fillRect(0, r * cellH, W, 8);
      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + 20;
        const wy = r * cellH + 9;
        const ww = cellW - 24;
        const wh = cellH - 12;
        paintGlass(wx, wy, ww, wh, 0.48, false);
      }
    }
  } else if (pattern === 'ribbon_modern') {
    const rows = 12;
    const cellH = H / rows;
    for (let r = 0; r < rows; r++) {
      const bandTop = r * cellH;
      // Heavy architectural spandrel ledge catching sunlight + shadow underneath
      dctx.fillStyle = trimColor;
      dctx.fillRect(0, bandTop, W, 14);
      dctx.fillStyle = 'rgba(255,255,255,0.22)';
      dctx.fillRect(0, bandTop, W, 3);
      dctx.fillStyle = concreteColor;
      dctx.fillRect(0, bandTop + 14, W, 4);
      bctx.fillStyle = '#efefef';
      bctx.fillRect(0, bandTop, W, 15);
      for (let seg = 0; seg < 4; seg++) {
        const wx = seg * 128 + 3;
        const ww = 122;
        paintGlass(wx, bandTop + 18, ww, cellH - 20, 0.46, true);
        dctx.fillStyle = '#0f172a';
        dctx.fillRect(wx + ww * 0.5, bandTop + 18, 2.5, cellH - 20);
        bctx.fillStyle = '#cccccc';
        bctx.fillRect(wx + ww * 0.5, bandTop + 18, 2.5, cellH - 20);
      }
    }
  } else if (pattern === 'masonry_paired') {
    const bays = 6;
    const rows = 12;
    const bayW = W / bays;
    const cellH = H / rows;
    for (let r = 0; r < rows; r++) {
      const y0 = r * cellH;
      dctx.fillStyle = trimColor;
      dctx.fillRect(0, y0, W, 5);
      bctx.fillStyle = '#dedede';
      bctx.fillRect(0, y0, W, 5);
      for (let b = 0; b < bays; b++) {
        const bx = b * bayW;
        // Stone cornice sill under each paired bay
        dctx.fillStyle = trimColor;
        dctx.fillRect(bx + 9, y0 + cellH - 6, bayW - 18, 4);
        bctx.fillStyle = '#ececec';
        bctx.fillRect(bx + 9, y0 + cellH - 6, bayW - 18, 4);
        const subW = (bayW - 26) / 2;
        paintGlass(bx + 11, y0 + 8, subW, cellH - 15, 0.5, false);
        paintGlass(bx + 15 + subW, y0 + 8, subW, cellH - 15, 0.5, false);
      }
    }
  } else {
    // vice_grid (restrained)
    const cols = 8;
    const rows = 16;
    const cellW = W / cols;
    const cellH = H / rows;
    dctx.fillStyle = trimColor;
    bctx.fillStyle = '#dddddd';
    for (let x = 0; x < W; x += 64) {
      dctx.fillRect(x, 0, 8, H);
      bctx.fillRect(x, 0, 8, H);
    }
    for (let r = 0; r < rows; r++) {
      dctx.fillStyle = trimColor;
      dctx.fillRect(0, r * cellH, W, 5);
      bctx.fillStyle = '#dddddd';
      bctx.fillRect(0, r * cellH, W, 5);
      for (let c = 0; c < cols; c++) {
        const wx = c * cellW + 10;
        const wy = r * cellH + 8;
        const ww = cellW - 20;
        const wh = cellH - 13;
        paintGlass(wx, wy, ww, wh, 0.46, true);
        dctx.fillStyle = 'rgba(8, 10, 22, 0.7)';
        dctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      }
    }
  }

  if (hasNeonBands) {
    const trim = bandColor ?? accentA;
    dctx.fillStyle = trim;
    dctx.fillRect(0, 6, W, 4);
    ectx.fillStyle = trim;
    ectx.fillRect(0, 6, W, 4);
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const emissiveMap = new THREE.CanvasTexture(emisCanvas);
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const normalMap = heightCanvasToNormalTexture(bumpCanvas, 2.7, 1, 1, true);

  for (const t of [map, roughnessMap, emissiveMap, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  const roomGrid: [number, number] =
    pattern === 'curtain_wall'
      ? [10, 14]
      : pattern === 'art_deco_ribs'
        ? [8, 14]
        : pattern === 'ribbon_modern'
          ? [8, 12]
          : pattern === 'masonry_paired'
            ? [6, 12]
            : [8, 16];

  return { map, roughnessMap, emissiveMap, bumpMap, normalMap, roomGrid };
}

/**
 * Generates a tileable 256×256 multi-octave Gerstner/capillary wave tangent-space normal map
 * for lakes, rivers, and oceans (sampled in dual counter-scrolling layers by RealisticWater).
 */
function createWaterWaveNormalTexture(): THREE.CanvasTexture {
  const S = 256;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = S;
  hCanvas.height = S;
  const ctx = hCanvas.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const d = img.data;

  const TAU = Math.PI * 2;
  for (let y = 0; y < S; y++) {
    const v = (y / S) * TAU;
    for (let x = 0; x < S; x++) {
      const u = (x / S) * TAU;
      // Exact integer-periodic wave harmonics so wrapping across tile boundaries is 100% seamless
      let h = 0;
      h += Math.sin(u * 3 + v * 2) * 0.28;
      h += Math.cos(u * 5 - v * 4 + 0.7) * 0.21;
      h += Math.sin(u * 8 + v * 7 - 1.3) * 0.15;
      h += Math.cos(u * 13 - v * 11 + 2.1) * 0.10;
      h += Math.sin(u * 19 + v * 17 + 0.4) * 0.06;
      h += Math.cos(u * 29 - v * 23 - 0.9) * 0.04;
      const val = Math.max(0, Math.min(255, Math.round((h * 0.5 + 0.5) * 255)));
      const idx = (y * S + x) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return heightCanvasToNormalTexture(hCanvas, 2.8, 1, 1, false);
}

/**
 * Alpha-cutout botanical leaf cluster bough texture (`alphaTest: 0.4`) for realistic airy tree crowns.
 * Painted in neutral bright foliage white-green variations so material `.color` can tint oaks,
 * spring maples, evergreens, winter frost, or violet jacaranda blossoms cleanly!
 */
function createBotanicalLeafClusterTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  // Thin woody twig stems radiating from center
  ctx.strokeStyle = 'rgba(120, 110, 92, 0.92)';
  ctx.lineWidth = 3;
  for (let b = 0; b < 7; b++) {
    const ang = (b / 7) * Math.PI * 2 + 0.22;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.quadraticCurveTo(
      128 + Math.cos(ang + 0.18) * 52,
      128 + Math.sin(ang + 0.18) * 52,
      128 + Math.cos(ang) * 96,
      128 + Math.sin(ang) * 96,
    );
    ctx.stroke();
  }

  // Layered individual pointed botanical leaves with sunlit edge highlight & center midrib
  let seed = 9187;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 118; i++) {
    const r = Math.pow(rand(), 0.58) * 102;
    const theta = rand() * Math.PI * 2;
    const lx = 128 + Math.cos(theta) * r;
    const ly = 128 + Math.sin(theta) * r;
    const leafAng = theta + (rand() - 0.5) * 1.15;
    const leafLen = 17 + rand() * 14;
    const leafW = 7.5 + rand() * 5.5;
    const shade = Math.round(176 + rand() * 76);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(leafAng);
    ctx.fillStyle = `rgba(${Math.round(shade * 0.92)}, ${shade}, ${Math.round(shade * 0.88)}, 0.98)`;
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.45, 0);
    ctx.quadraticCurveTo(0, -leafW, leafLen * 0.55, 0);
    ctx.quadraticCurveTo(0, leafW, -leafLen * 0.45, 0);
    ctx.closePath();
    ctx.fill();

    // Crisp leaf vein highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-leafLen * 0.35, 0);
    ctx.lineTo(leafLen * 0.42, 0);
    ctx.stroke();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Alpha-cutout feathered tropical palm frond pinnae texture (`alphaTest: 0.38`) so palm leaves
 * read as individual wind-feathered leaflets instead of solid rectangular boxes.
 */
function createPalmFrondCutoutTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Central woody rachis spine tapering toward tip (+X)
  ctx.fillStyle = '#c8d6a8';
  ctx.beginPath();
  ctx.moveTo(0, 60);
  ctx.lineTo(W - 6, 63.2);
  ctx.lineTo(W - 6, 64.8);
  ctx.lineTo(0, 68);
  ctx.closePath();
  ctx.fill();

  // 28 pairs of individual tapered palm pinnae leaflets sweeping outward & forward
  const pairs = 28;
  for (let i = 0; i < pairs; i++) {
    const t = i / (pairs - 1);
    const x0 = 6 + t * (W - 18);
    const envelope = Math.sin(Math.pow(t, 0.65) * Math.PI * 0.96);
    const bladeLen = 12 + envelope * 48;
    const sweep = 10 + t * 18;
    const shade = Math.round(192 + ((i * 19) % 54));

    for (const side of [-1, 1]) {
      ctx.fillStyle = `rgb(${Math.round(shade * 0.88)}, ${shade}, ${Math.round(shade * 0.84)})`;
      ctx.beginPath();
      ctx.moveTo(x0, 64 + side * 1.5);
      ctx.quadraticCurveTo(
        x0 + sweep * 0.45,
        64 + side * (bladeLen * 0.68),
        x0 + sweep,
        64 + side * bladeLen,
      );
      ctx.quadraticCurveTo(
        x0 + sweep * 0.62 + 3.4,
        64 + side * (bladeLen * 0.52),
        x0 + 4.4,
        64 + side * 1.5,
      );
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWetAsphaltPack(): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const S = 512;
  const dCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  dCanvas.width = rCanvas.width = bCanvas.width = S;
  dCanvas.height = rCanvas.height = bCanvas.height = S;

  const dctx = dCanvas.getContext('2d')!;
  const rctx = rCanvas.getContext('2d')!;
  const bctx = bCanvas.getContext('2d')!;

  // Authentic weathered dark-charcoal GTA asphalt (zero stretched blue stripes!)
  dctx.fillStyle = '#25282e';
  dctx.fillRect(0, 0, S, S);
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, S, S);

  // Subtle longitudinal tire-wear tracks along both driving lanes
  for (const laneY of [S * 0.28, S * 0.72]) {
    const grad = dctx.createLinearGradient(0, laneY - 36, 0, laneY + 36);
    grad.addColorStop(0, 'rgba(12, 14, 18, 0)');
    grad.addColorStop(0.5, 'rgba(12, 14, 18, 0.28)');
    grad.addColorStop(1, 'rgba(12, 14, 18, 0)');
    dctx.fillStyle = grad;
    dctx.fillRect(0, laneY - 36, S, 72);

    const rgrad = rctx.createLinearGradient(0, laneY - 32, 0, laneY + 32);
    rgrad.addColorStop(0, 'rgba(110, 110, 110, 0)');
    rgrad.addColorStop(0.5, 'rgba(95, 95, 95, 0.45)');
    rgrad.addColorStop(1, 'rgba(110, 110, 110, 0)');
    rctx.fillStyle = rgrad;
    rctx.fillRect(0, laneY - 32, S, 64);
  }

  // Subtle tar-sealed cracks & weathered asphalt patches (activates glossy puddles during rainstorms!)
  for (let i = 0; i < 14; i++) {
    const px = (i * 197 + 40) % S;
    const py = (i * 139 + 60) % S;
    const rx = 28 + ((i * 29) % 44);
    const ry = 22 + ((i * 19) % 36);
    const rg = rctx.createRadialGradient(px, py, 3, px, py, Math.max(rx, ry));
    rg.addColorStop(0, 'rgba(42, 42, 42, 0.65)');
    rg.addColorStop(1, 'rgba(180, 180, 180, 0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, (i * 0.7) % Math.PI, 0, Math.PI * 2);
    rctx.fill();
  }

  // Fine mineral stone aggregate micro-grain (high-density realistic tarmac speckle)
  for (let i = 0; i < 7500; i++) {
    const x = (i * 97 + (i % 7) * 13) % S;
    const y = (i * 193 + (i % 11) * 17) % S;
    const bright = i % 3 === 0;
    dctx.fillStyle = bright ? 'rgba(220,226,235,0.065)' : 'rgba(8,10,14,0.11)';
    dctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = bright ? '#aeaeae' : '#525252';
    bctx.fillRect(x, y, 2, 2);
  }

  // Faint realistic tar crack lines
  dctx.strokeStyle = 'rgba(10, 12, 16, 0.45)';
  dctx.lineWidth = 1.4;
  for (let c = 0; c < 6; c++) {
    let cx = (c * 113 + 30) % S;
    let cy = (c * 83 + 50) % S;
    dctx.beginPath();
    dctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += 18 + ((c * 17 + s * 23) % 24);
      cy += ((s % 2 === 0 ? 1 : -1) * (6 + ((c + s) % 10)));
      dctx.lineTo(cx, cy);
    }
    dctx.stroke();
  }

  const map = new THREE.CanvasTexture(dCanvas);
  const roughness = new THREE.CanvasTexture(rCanvas);
  const bump = new THREE.CanvasTexture(bCanvas);

  for (const t of [map, roughness, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 1);
    t.anisotropy = 4;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, roughness, bump };
}

function createSidewalkPack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const dCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  dCanvas.width = bCanvas.width = S;
  dCanvas.height = bCanvas.height = S;

  const dctx = dCanvas.getContext('2d')!;
  const bctx = bCanvas.getContext('2d')!;

  // Realistic weathered light-grey Miami concrete sidewalks (NO more purple ground!)
  dctx.fillStyle = '#8e9299';
  dctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#929292';
  bctx.fillRect(0, 0, S, S);

  // Subtle concrete aggregate speckle
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % S;
    const y = (i * 137) % S;
    dctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(25,28,34,0.08)';
    dctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = i % 2 === 0 ? '#a4a4a4' : '#787878';
    bctx.fillRect(x, y, 2, 2);
  }

  // Concrete expansion slab joints & subtle per-slab tone variation
  dctx.strokeStyle = 'rgba(42, 46, 54, 0.55)';
  dctx.lineWidth = 2.5;
  bctx.strokeStyle = '#2d2d2d';
  bctx.lineWidth = 2.5;

  for (let y = 0; y < S; y += 64) {
    for (let x = 0; x < S; x += 64) {
      dctx.fillStyle = (x + y) % 128 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(20,24,30,0.04)';
      dctx.fillRect(x + 2, y + 2, 60, 60);
      dctx.strokeRect(x + 1, y + 1, 62, 62);
      bctx.strokeRect(x + 1, y + 1, 62, 62);
    }
  }

  const map = new THREE.CanvasTexture(dCanvas);
  const bump = new THREE.CanvasTexture(bCanvas);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(64, 54);
    t.anisotropy = 4;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

function createSandTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  // Warm sunlit golden Vice Beach sand (replaces purple sand!)
  ctx.fillStyle = '#d7be8f';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 2200; i++) {
    const x = (i * 89) % 256;
    const y = (i * 151) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 248, 228, 0.14)' : 'rgba(148, 118, 72, 0.12)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Soft wind-swept coastal sand ripples
  ctx.strokeStyle = 'rgba(255, 245, 220, 0.18)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 16) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin(x * 0.06 + y) * 3;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOceanTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rich coastal turquoise-cobalt Atlantic gradient
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, '#0a4a68');
  grad.addColorStop(0.5, '#0e6a87');
  grad.addColorStop(1, '#083a56');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Soft natural sea swells & sunlit crests (no neon cyan stripes)
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
  ctx.lineWidth = 2.2;
  for (let y = 10; y < 256; y += 18) {
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 16) {
      const wy = y + Math.sin((x / 256) * Math.PI * 4 + y) * 3.5;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 32);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createViceSkyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#050516');
  grad.addColorStop(0.26, '#120b32');
  grad.addColorStop(0.44, '#361358');
  grad.addColorStop(0.53, '#a6206e');
  grad.addColorStop(0.6, '#ff597b');
  grad.addColorStop(0.67, '#ff9c47');
  grad.addColorStop(0.74, '#24123d');
  grad.addColorStop(1.0, '#0a0719');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle twilight horizon clouds
  for (let i = 0; i < 14; i++) {
    const cx = (i * 93) % 512;
    const cy = 235 + ((i * 29) % 70);
    const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 55);
    cg.addColorStop(0, 'rgba(255, 160, 180, 0.22)');
    cg.addColorStop(1, 'rgba(255, 160, 180, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - 55, cy - 18, 110, 36);
  }

  // Stars in upper night sky
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 200; i++) {
    const x = (i * 197) % 512;
    const y = (i * 83) % 205;
    ctx.globalAlpha = 0.2 + ((i * 17) % 10) * 0.075;
    ctx.fillRect(x, y, i % 6 === 0 ? 2 : 1, i % 6 === 0 ? 2 : 1);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial ground shadow blob for cars and pedestrians. */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(2, 2, 10, 0.78)');
  grad.addColorStop(0.6, 'rgba(2, 2, 10, 0.42)');
  grad.addColorStop(1, 'rgba(2, 2, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Luminance alpha mask (white center -> black edge) for soft radial neon underglow pools. */
function createUnderglowAlphaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, 128, 128);
  const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 62);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.55, '#999999');
  grad.addColorStop(1, '#000000');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Soft forward-fading headlight light cone projected onto the wet street. */
function createHeadlightConeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 64, 128, 64);
  grad.addColorStop(0, 'rgba(255, 250, 230, 0.42)');
  grad.addColorStop(0.55, 'rgba(220, 245, 255, 0.16)');
  grad.addColorStop(1, 'rgba(220, 245, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.lineTo(128, 4);
  ctx.lineTo(128, 124);
  ctx.lineTo(0, 84);
  ctx.closePath();
  ctx.fill();
  return new THREE.CanvasTexture(canvas);
}

export function createNeonSignTexture(text: string, accentColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(7, 5, 20, 0.94)';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.shadowColor = accentColor;
  ctx.shadowBlur = 22;
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66, 468);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Crisp octagonal red STOP sign texture with reflective white border & bold lettering. */
export function createStopSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const drawOct = (radius: number, fill: string, stroke?: string, lw = 0): void => {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const x = 128 + Math.cos(a) * radius;
      const y = 128 + Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke && lw > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.stroke();
    }
  };

  drawOct(120, '#b91c1c', '#f8fafc', 12);
  drawOct(106, '#dc2626');

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('STOP', 128, 132);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Weathered coastal cedar/teak boardwalk plank diffuse + bump map pack. */
function createBoardwalkWoodPack(): {
  map: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
} {
  const size = 256;
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = size;
  diffCanvas.height = size;
  const dctx = diffCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;

  const plankPalette = ['#e8d1ab', '#dec296', '#f2ddba', '#d4b689'];
  const rows = 16;
  const rowH = size / rows;

  bctx.fillStyle = '#d4d4d4';
  bctx.fillRect(0, 0, size, size);

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const baseCol = plankPalette[(r * 7 + 3) % plankPalette.length];
    dctx.fillStyle = baseCol;
    dctx.fillRect(0, y, size, rowH);

    // Subtle sunlit cedar wood grain fibers running across each slat
    for (let g = 0; g < 6; g++) {
      dctx.fillStyle = g % 2 === 0 ? 'rgba(90, 56, 26, 0.14)' : 'rgba(255, 248, 232, 0.22)';
      dctx.fillRect(0, y + 2 + ((g * 3) % (rowH - 4)), size, 1.4);
    }

    // Staggered vertical plank butt-joint + iron nail pairs
    const splitX = ((r * 89 + 44) % (size - 32)) + 16;
    dctx.fillStyle = 'rgba(78, 52, 28, 0.75)';
    dctx.fillRect(0, y + rowH - 2, size, 2);
    dctx.fillRect(splitX, y, 2, rowH);

    bctx.fillStyle = '#222222';
    bctx.fillRect(0, y + rowH - 2, size, 2);
    bctx.fillRect(splitX, y, 2, rowH);

    dctx.fillStyle = '#473322';
    for (const nx of [splitX - 6, splitX + 7]) {
      dctx.fillRect(nx, y + 4, 2, 2);
      dctx.fillRect(nx, y + rowH - 6, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bump = new THREE.CanvasTexture(bumpCanvas);
  bump.wrapS = THREE.RepeatWrapping;
  bump.wrapT = THREE.RepeatWrapping;

  return { map, bump };
}

/** Tier 4 weathered masonry brick diffuse + mortar bump pack for urban lofts & corner stores. */
function createBrickWallPack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const dCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  dCanvas.width = bCanvas.width = S;
  dCanvas.height = bCanvas.height = S;
  const dctx = dCanvas.getContext('2d')!;
  const bctx = bCanvas.getContext('2d')!;

  // Warm mortar backing
  dctx.fillStyle = '#9b8f82';
  dctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#383838';
  bctx.fillRect(0, 0, S, S);

  const brickTones = ['#b8b1a8', '#c8c2b8', '#a8a096', '#d1cbc2', '#9d958c'];
  const rows = 16;
  const cols = 8;
  const rh = S / rows;
  const cw = S / cols;

  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offset + 2;
      const by = r * rh + 2;
      const tone = brickTones[(r * 7 + (c + 3) * 11) % brickTones.length];
      dctx.fillStyle = tone;
      dctx.fillRect(bx, by, cw - 3, rh - 3);
      bctx.fillStyle = '#cccccc';
      bctx.fillRect(bx, by, cw - 3, rh - 3);
    }
  }

  const map = new THREE.CanvasTexture(dCanvas);
  const bump = new THREE.CanvasTexture(bCanvas);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Tier 4 poured architectural concrete panels with formwork joints & subtle weathering. */
function createArchitecturalConcretePack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const dCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  dCanvas.width = bCanvas.width = S;
  dCanvas.height = bCanvas.height = S;
  const dctx = dCanvas.getContext('2d')!;
  const bctx = bCanvas.getContext('2d')!;

  dctx.fillStyle = '#bfc4cc';
  dctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#9c9c9c';
  bctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 2400; i++) {
    const x = (i * 83) % S;
    const y = (i * 149) % S;
    dctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(20,24,32,0.08)';
    dctx.fillRect(x, y, 2, 2);
    bctx.fillStyle = i % 2 === 0 ? '#adadad' : '#7d7d7d';
    bctx.fillRect(x, y, 2, 2);
  }

  // Formwork seams & tie-rod dots
  dctx.strokeStyle = 'rgba(40,46,56,0.38)';
  dctx.lineWidth = 2;
  bctx.strokeStyle = '#3a3a3a';
  bctx.lineWidth = 2;
  for (let y = 0; y < S; y += 64) {
    for (let x = 0; x < S; x += 128) {
      dctx.strokeRect(x + 1, y + 1, 126, 62);
      bctx.strokeRect(x + 1, y + 1, 126, 62);
      dctx.fillStyle = 'rgba(30,36,44,0.45)';
      dctx.fillRect(x + 14, y + 14, 3, 3);
      dctx.fillRect(x + 110, y + 14, 3, 3);
      dctx.fillRect(x + 14, y + 48, 3, 3);
      dctx.fillRect(x + 110, y + 48, 3, 3);
    }
  }

  const map = new THREE.CanvasTexture(dCanvas);
  const bump = new THREE.CanvasTexture(bCanvas);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Tier 4 warm Miami plaster/stucco texture for Art Deco hotels, diners & neighborhood shops. */
function createMiamiStuccoPack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const dCanvas = document.createElement('canvas');
  const bCanvas = document.createElement('canvas');
  dCanvas.width = bCanvas.width = S;
  dCanvas.height = bCanvas.height = S;
  const dctx = dCanvas.getContext('2d')!;
  const bctx = bCanvas.getContext('2d')!;

  dctx.fillStyle = '#e5e2dc';
  dctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#8e8e8e';
  bctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 3600; i++) {
    const x = (i * 67) % S;
    const y = (i * 127) % S;
    const w = 2 + (i % 3);
    dctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(60,55,48,0.07)';
    dctx.fillRect(x, y, w, 2);
    bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#6c6c6c';
    bctx.fillRect(x, y, w, 2);
  }

  const map = new THREE.CanvasTexture(dCanvas);
  const bump = new THREE.CanvasTexture(bCanvas);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Tier 4 lush subtropical Bermuda lawn turf texture for Palm Heights & Central Park. */
function createTropicalGrassTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#2d6a3e';
  ctx.fillRect(0, 0, S, S);

  // Subtle alternating lawn-mower stripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  for (let x = 0; x < S; x += 64) {
    ctx.fillRect(x, 0, 32, S);
  }

  for (let i = 0; i < 4200; i++) {
    const x = (i * 97) % S;
    const y = (i * 163) % S;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(134, 239, 172, 0.14)' : 'rgba(20, 56, 30, 0.18)';
    ctx.fillRect(x, y, 2, 4);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tier 4 soft painted volumetric cumulus cloud puff sprite for the drifting 3D sky deck. */
function createCloudPuffTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  const puffs: Array<[number, number, number, number]> = [
    [128, 134, 68, 0.72],
    [82, 146, 54, 0.62],
    [176, 144, 56, 0.64],
    [104, 114, 52, 0.68],
    [152, 118, 48, 0.66],
    [128, 152, 62, 0.52],
  ];
  for (const [px, py, r, alpha] of puffs) {
    const g = ctx.createRadialGradient(px, py - r * 0.15, r * 0.12, px, py, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.6, `rgba(241, 245, 249, ${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(226, 232, 240, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tier 4 weathered ashlar limestone block diffuse + mortar bump pack (Civic towers, Beaux-Arts, Vault Plaza). */
function createLimestonePack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const dC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  dC.width = bC.width = S;
  dC.height = bC.height = S;
  const dctx = dC.getContext('2d')!;
  const bctx = bC.getContext('2d')!;

  dctx.fillStyle = '#a89f90';
  dctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, S, S);

  const tones = ['#d7cfc0', '#cec5b5', '#ded7c9', '#c6bcab', '#d2c9b9'];
  const rows = 8;
  const cols = 4;
  const rh = S / rows;
  const cw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + off + 2;
      const by = r * rh + 2;
      dctx.fillStyle = tones[(r * 5 + (c + 2) * 7) % tones.length];
      dctx.fillRect(bx, by, cw - 3, rh - 3);
      bctx.fillStyle = '#cccccc';
      bctx.fillRect(bx, by, cw - 3, rh - 3);
    }
  }
  for (let i = 0; i < 1800; i++) {
    const x = (i * 73) % S;
    const y = (i * 139) % S;
    dctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(40,34,26,0.08)';
    dctx.fillRect(x, y, 2, 2);
  }

  const map = new THREE.CanvasTexture(dC);
  const bump = new THREE.CanvasTexture(bC);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    t.anisotropy = 4;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Tier 4 ribbed corrugated steel siding for Marina warehouses & industrial docks. */
function createCorrugatedMetalPack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const dC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  dC.width = bC.width = S;
  dC.height = bC.height = S;
  const dctx = dC.getContext('2d')!;
  const bctx = bC.getContext('2d')!;

  for (let x = 0; x < S; x++) {
    const wave = Math.sin((x / S) * Math.PI * 2 * 18) * 0.5 + 0.5;
    const shade = Math.round(78 + wave * 54);
    dctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 18})`;
    dctx.fillRect(x, 0, 1, S);
    const bVal = Math.round(55 + wave * 180);
    bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bctx.fillRect(x, 0, 1, S);
  }
  // Horizontal steel sheet overlap seams + light rust/weathering streaks
  dctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  dctx.fillRect(0, 126, S, 3);
  dctx.fillRect(0, 252, S, 3);
  for (let i = 0; i < 24; i++) {
    const rx = (i * 47 + 13) % S;
    const ry = (i * 89) % S;
    dctx.fillStyle = 'rgba(146, 64, 14, 0.16)';
    dctx.fillRect(rx, ry, 5, 22 + (i % 20));
  }

  const map = new THREE.CanvasTexture(dC);
  const bump = new THREE.CanvasTexture(bC);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 2);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Tier 4 fibrous ringed tropical palm bark diffuse + bump pack. */
function createPalmBarkPack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 128;
  const dC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  dC.width = bC.width = S;
  dC.height = bC.height = S;
  const dctx = dC.getContext('2d')!;
  const bctx = bC.getContext('2d')!;

  dctx.fillStyle = '#7c624c';
  dctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, S, S);

  for (let y = 0; y < S; y += 12) {
    dctx.fillStyle = '#5c4635';
    dctx.fillRect(0, y, S, 3);
    dctx.fillStyle = '#9c836a';
    dctx.fillRect(0, y + 3, S, 3);
    bctx.fillStyle = '#303030';
    bctx.fillRect(0, y, S, 3);
    bctx.fillStyle = '#dddddd';
    bctx.fillRect(0, y + 3, S, 4);
  }
  for (let i = 0; i < 600; i++) {
    dctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(28,20,14,0.14)';
    dctx.fillRect((i * 31) % S, (i * 53) % S, 2, 5);
  }

  const map = new THREE.CanvasTexture(dC);
  const bump = new THREE.CanvasTexture(bC);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 5);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Tier 4 metallic honeycomb radiator grille texture for all cars. */
function createCarGrilleTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S / 2;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d14';
  ctx.fillRect(0, 0, S, S / 2);

  // Chrome surround bezel
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, S - 4, S / 2 - 4);

  // Dark gunmetal honeycomb mesh bars
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  for (let y = 8; y < S / 2 - 6; y += 7) {
    ctx.beginPath();
    ctx.moveTo(5, y);
    ctx.lineTo(S - 5, y);
    ctx.stroke();
  }
  for (let x = 8; x < S - 6; x += 10) {
    ctx.beginPath();
    ctx.moveTo(x, 5);
    ctx.lineTo(x, S / 2 - 5);
    ctx.stroke();
  }
  // Subtle chrome center emblem
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(S / 2, S / 4, 5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tier 4 crisp San Bohr coastal license plate texture for front/rear bumpers. */
function createLicensePlateTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, '#f8fafc');
  grad.addColorStop(0.75, '#e2e8f0');
  grad.addColorStop(1, '#bae6fd');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 64);

  ctx.strokeStyle = '#0f766e';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 122, 58);

  ctx.fillStyle = '#ea580c';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SAN BOHR', 64, 17);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 26px monospace';
  ctx.fillText('VC-742', 64, 46);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tier 4 grooved rubber tire tread texture. */
function createCarTireTreadTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#14171e';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = '#090b0f';
  for (let y = 0; y < S; y += 12) {
    ctx.fillRect(0, y, S, 4);
    for (let x = 0; x < S; x += 24) {
      ctx.fillRect(x + ((y / 12) % 2) * 8, y + 4, 12, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tier 4 woven cotton/leather fabric bump map so character clothes never look like smooth plastic. */
function createFabricWeaveBump(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 4) {
    for (let x = 0; x < S; x += 4) {
      const diag = (x + y) % 8 === 0;
      ctx.fillStyle = diag ? '#a6a6a6' : '#646464';
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Subtle garment seam lines
  ctx.fillStyle = '#404040';
  ctx.fillRect(62, 0, 2, S);
  ctx.fillRect(0, 118, S, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/** Tier 4 stitched denim/chino weave diffuse texture (tinted by character pants color). */
function createDenimTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#dedede';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 37) % S;
    const y = (i * 61) % S;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(x, y, 2, 3);
  }
  // Outer trouser seam + subtle knee fade
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(0, 0, 4, S);
  ctx.fillRect(S - 4, 0, 4, S);
  const grad = ctx.createRadialGradient(S / 2, S * 0.52, 4, S / 2, S * 0.52, 34);
  grad.addColorStop(0, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const faceTextureCache = new Map<string, THREE.CanvasTexture>();

export function getCharacterFaceTexture(
  style: AvatarFaceStyle = 'classic',
  gender: AvatarGender = 'male',
): THREE.CanvasTexture {
  const key = `${gender}_${style}`;
  const existing = faceTextureCache.get(key);
  if (existing) return existing;
  const tex = createCharacterFaceTexture(style, gender);
  faceTextureCache.set(key, tex);
  return tex;
}

/**
 * Tier 4 neutral-toned sculpted human face texture (tinted by skinColor on each character!).
 * Mapped cleanly onto the front hemisphere of each adult avatar's sculpted head.
 */
function createCharacterFaceTexture(
  style: AvatarFaceStyle = 'classic',
  gender: AvatarGender = 'male',
): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const isFemale = gender === 'female';

  // White neutral base so `material.color = skinColor` tints naturally with full lighting!
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, S, S);

  // Subtle cheekbone & jawline ambient shading
  const shadeGrad = ctx.createRadialGradient(128, 118, 22, 128, 128, 115);
  shadeGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  shadeGrad.addColorStop(0.75, style === 'sharp' ? 'rgba(72, 46, 32, 0.18)' : 'rgba(90, 58, 42, 0.10)');
  shadeGrad.addColorStop(1, style === 'sharp' ? 'rgba(42, 26, 18, 0.34)' : 'rgba(55, 34, 24, 0.24)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, S, S);

  if (style === 'soft' || isFemale) {
    const blushAlpha = style === 'glam' ? 0.28 : isFemale ? 0.2 : 0.16;
    for (const cx of [78, 178]) {
      const blush = ctx.createRadialGradient(cx, 146, 4, cx, 146, 28);
      blush.addColorStop(0, `rgba(218, 92, 98, ${blushAlpha})`);
      blush.addColorStop(1, 'rgba(218, 92, 98, 0)');
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(cx, 146, 28, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (style === 'sharp' || style === 'glam') {
    // Sculpted angular cheekbone contours
    ctx.strokeStyle = isFemale ? 'rgba(95, 52, 42, 0.22)' : 'rgba(52, 32, 22, 0.28)';
    ctx.lineWidth = isFemale ? 7 : 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(58, 140);
    ctx.lineTo(92, 162);
    ctx.moveTo(198, 140);
    ctx.lineTo(164, 162);
    ctx.stroke();

    if (!isFemale) {
      // Subtle masculine 5-o'clock jaw contour on Square Jaw
      ctx.fillStyle = 'rgba(40, 30, 26, 0.16)';
      ctx.beginPath();
      ctx.moveTo(64, 158);
      ctx.lineTo(84, 218);
      ctx.lineTo(172, 218);
      ctx.lineTo(192, 158);
      ctx.quadraticCurveTo(128, 182, 64, 158);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Eyes, eyeshadow, lashes & brows
  for (const ex of [92, 164]) {
    const isLeft = ex < 128;
    const sock = ctx.createRadialGradient(ex, 114, 4, ex, 114, 23);
    sock.addColorStop(
      0,
      style === 'glam'
        ? 'rgba(130, 58, 130, 0.34)'
        : isFemale
          ? 'rgba(110, 62, 54, 0.2)'
          : 'rgba(65, 42, 30, 0.24)',
    );
    sock.addColorStop(1, 'rgba(65, 42, 30, 0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.arc(ex, 114, 23, 0, Math.PI * 2);
    ctx.fill();

    // Sclera (eye white)
    const eyeH = style === 'sharp' && !isFemale ? 5.2 : isFemale || style === 'soft' ? 8.6 : 7;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, 116, isFemale ? 13.5 : 13, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris + pupil + specular catchlight
    ctx.fillStyle = style === 'glam' ? '#1e4e5f' : '#3b2f2f';
    ctx.beginPath();
    ctx.arc(ex, 116, isFemale || style === 'soft' ? 6.6 : 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, 116, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 2, 114, 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Upper eyelid lash line + winged lashes for female styles
    ctx.strokeStyle = 'rgba(18, 14, 14, 0.92)';
    ctx.lineWidth = style === 'glam' ? 4.4 : isFemale ? 3.8 : 3;
    ctx.beginPath();
    ctx.ellipse(ex, 115, isFemale ? 13.5 : 13, eyeH - 0.5, 0, Math.PI * 1.04, Math.PI * 1.96);
    ctx.stroke();

    if (isFemale) {
      const wingDir = isLeft ? -1 : 1;
      const wingLen = style === 'glam' ? 10 : style === 'sharp' ? 7 : 4.5;
      ctx.lineWidth = style === 'glam' ? 3.4 : 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex + wingDir * 12, 113);
      ctx.lineTo(ex + wingDir * (12 + wingLen), 108);
      ctx.stroke();
    }

    // Expressive sculpted eyebrow
    ctx.strokeStyle = 'rgba(30, 22, 18, 0.84)';
    ctx.lineWidth = isFemale ? (style === 'glam' ? 3.6 : 3.2) : style === 'sharp' || style === 'bearded' ? 6.4 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isFemale) {
      const archY = style === 'sharp' || style === 'glam' ? 88 : 91;
      ctx.moveTo(ex - 15, 99);
      ctx.quadraticCurveTo(ex + (isLeft ? -3 : 3), archY, ex + 15, 97);
    } else if (style === 'sharp') {
      const innerX = isLeft ? ex + 15 : ex - 15;
      const outerX = isLeft ? ex - 17 : ex + 17;
      ctx.moveTo(outerX, 95);
      ctx.lineTo(ex, 94);
      ctx.lineTo(innerX, 103);
    } else if (style === 'soft') {
      ctx.moveTo(ex - 15, 101);
      ctx.quadraticCurveTo(ex, 91, ex + 15, 100);
    } else {
      ctx.moveTo(ex - 15, 99);
      ctx.quadraticCurveTo(ex, 94, ex + 15, 99);
    }
    ctx.stroke();
  }

  // Nose bridge highlight & nostril shadows
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(124.5, 116, isFemale ? 6 : 8, 28);
  ctx.fillStyle = 'rgba(70, 42, 30, 0.34)';
  ctx.beginPath();
  ctx.arc(122, 146, isFemale ? 2.5 : 3.2, 0, Math.PI * 2);
  ctx.arc(134, 146, isFemale ? 2.5 : 3.2, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'bearded' && !isFemale) {
    // Sculpted dark beard along jaw, chin & upper-lip mustache
    ctx.fillStyle = 'rgba(24, 18, 16, 0.68)';
    ctx.beginPath();
    ctx.moveTo(60, 148);
    ctx.quadraticCurveTo(70, 226, 128, 236);
    ctx.quadraticCurveTo(186, 226, 196, 148);
    ctx.quadraticCurveTo(176, 178, 154, 178);
    ctx.lineTo(154, 164);
    ctx.quadraticCurveTo(128, 152, 102, 164);
    ctx.lineTo(102, 178);
    ctx.quadraticCurveTo(80, 178, 60, 148);
    ctx.closePath();
    ctx.fill();
  }

  // Natural or bold contoured mouth & lips
  ctx.fillStyle =
    style === 'glam'
      ? 'rgba(190, 24, 62, 0.88)'
      : isFemale && style === 'sharp'
        ? 'rgba(175, 58, 78, 0.78)'
        : isFemale
          ? 'rgba(182, 76, 86, 0.72)'
          : style === 'soft'
            ? 'rgba(155, 76, 72, 0.58)'
            : 'rgba(128, 66, 60, 0.52)';
  ctx.beginPath();
  ctx.ellipse(
    128,
    173,
    isFemale ? 17 : 18,
    isFemale ? (style === 'glam' ? 7.2 : 6.5) : 5.0,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.strokeStyle = isFemale ? 'rgba(95, 22, 36, 0.68)' : 'rgba(65, 32, 28, 0.65)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(111, 173);
  ctx.quadraticCurveTo(128, isFemale ? 176.5 : 175.5, 145, 173);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tier 4 commercial waxed linoleum tile floor + gloss roughness pack (Gas Stations & Bodegas). */
function createInteriorTilePack(): {
  map: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const S = 256;
  const dC = document.createElement('canvas');
  const rC = document.createElement('canvas');
  dC.width = rC.width = S;
  dC.height = rC.height = S;
  const dctx = dC.getContext('2d')!;
  const rctx = rC.getContext('2d')!;

  const tiles = 4;
  const tw = S / tiles;
  const palette = ['#e4dfd5', '#dbd5ca', '#e9e4db', '#d4cec2'];
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const col = palette[(tx * 3 + ty * 5) % palette.length];
      dctx.fillStyle = col;
      dctx.fillRect(tx * tw, ty * tw, tw, tw);

      // Glossy waxed tile center, slightly rougher near edges/grout
      rctx.fillStyle = (tx + ty) % 2 === 0 ? '#3e3e3e' : '#525252';
      rctx.fillRect(tx * tw + 2, ty * tw + 2, tw - 4, tw - 4);
    }
  }
  // Terrazzo speckles & subtle shoe scuff marks
  for (let i = 0; i < 1400; i++) {
    const x = (i * 59) % S;
    const y = (i * 113) % S;
    dctx.fillStyle = i % 3 === 0 ? 'rgba(100,116,139,0.22)' : 'rgba(120,104,88,0.16)';
    dctx.fillRect(x, y, 2, 2);
  }
  // Crisp dark grout lines
  dctx.strokeStyle = 'rgba(71, 85, 105, 0.48)';
  dctx.lineWidth = 2;
  rctx.strokeStyle = '#d8d8d8';
  rctx.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    const p = i * tw;
    dctx.beginPath();
    dctx.moveTo(p, 0);
    dctx.lineTo(p, S);
    dctx.moveTo(0, p);
    dctx.lineTo(S, p);
    dctx.stroke();

    rctx.beginPath();
    rctx.moveTo(p, 0);
    rctx.lineTo(p, S);
    rctx.moveTo(0, p);
    rctx.lineTo(S, p);
    rctx.stroke();
  }

  const map = new THREE.CanvasTexture(dC);
  const roughness = new THREE.CanvasTexture(rC);
  for (const t of [map, roughness]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(7, 6);
    t.anisotropy = 4;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, roughness };
}

/** Tier 4 retro glossy black-and-white checkered terrazzo tile for Chrome Diners. */
function createDinerCheckeredTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const cells = 4;
  const cw = S / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const dark = (x + y) % 2 === 0;
      ctx.fillStyle = dark ? '#1f2430' : '#f1ede6';
      ctx.fillRect(x * cw, y * cw, cw, cw);
      // Subtle specular terrazzo marble fleck
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)';
      for (let k = 0; k < 20; k++) {
        ctx.fillRect(x * cw + ((k * 17) % (cw - 4)), y * cw + ((k * 29) % (cw - 4)), 3, 2);
      }
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * cw + 1, y * cw + 1, cw - 2, cw - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(7, 5);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Tier 4 satin oak hardwood plank diffuse + bump pack (Gun Shop & Safehouse Villa). */
function createWoodPlankPack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const dC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  dC.width = bC.width = S;
  dC.height = bC.height = S;
  const dctx = dC.getContext('2d')!;
  const bctx = bC.getContext('2d')!;

  const tones = ['#8b5e3c', '#7c5132', '#996a45', '#6e462a', '#855838'];
  const rows = 8;
  const rh = S / rows;
  bctx.fillStyle = '#c8c8c8';
  bctx.fillRect(0, 0, S, S);
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    dctx.fillStyle = tones[(r * 3 + 1) % tones.length];
    dctx.fillRect(0, y, S, rh);
    for (let g = 0; g < 10; g++) {
      dctx.fillStyle = g % 2 === 0 ? 'rgba(40, 22, 10, 0.16)' : 'rgba(255, 225, 190, 0.10)';
      dctx.fillRect(0, y + ((g * 3 + r) % (rh - 2)), S, 1.5);
    }
    const split = ((r * 79 + 33) % (S - 32)) + 16;
    dctx.fillStyle = 'rgba(28, 16, 8, 0.65)';
    dctx.fillRect(0, y + rh - 2, S, 2);
    dctx.fillRect(split, y, 2, rh);
    bctx.fillStyle = '#282828';
    bctx.fillRect(0, y + rh - 2, S, 2);
    bctx.fillRect(split, y, 2, rh);
  }

  const map = new THREE.CanvasTexture(dC);
  const bump = new THREE.CanvasTexture(bC);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 5);
    t.anisotropy = 4;
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Tier 4 commercial dropped acoustic ceiling tile grid with glowing recessed fluorescent troffers. */
function createCeilingGridPack(): {
  map: THREE.CanvasTexture;
  emissive: THREE.CanvasTexture;
} {
  const S = 256;
  const dC = document.createElement('canvas');
  const eC = document.createElement('canvas');
  dC.width = eC.width = S;
  dC.height = eC.height = S;
  const dctx = dC.getContext('2d')!;
  const ectx = eC.getContext('2d')!;

  dctx.fillStyle = '#e5e7eb';
  dctx.fillRect(0, 0, S, S);
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, S, S);

  // Acoustic ceiling pinhole speckles
  for (let i = 0; i < 1200; i++) {
    dctx.fillStyle = 'rgba(100, 116, 139, 0.16)';
    dctx.fillRect((i * 43) % S, (i * 89) % S, 2, 2);
  }

  // Aluminum T-bar drop-ceiling grid
  dctx.strokeStyle = '#9ca3af';
  dctx.lineWidth = 3;
  for (let i = 0; i <= 4; i++) {
    const p = i * 64;
    dctx.beginPath();
    dctx.moveTo(p, 0);
    dctx.lineTo(p, S);
    dctx.moveTo(0, p);
    dctx.lineTo(S, p);
    dctx.stroke();
  }

  // Two recessed 2x4 glowing fluorescent light panels per tile repeat!
  const panels: Array<[number, number, number, number]> = [
    [68, 68, 120, 56],
    [68, 196, 120, 56],
  ];
  for (const [px, py, pw, ph] of panels) {
    dctx.fillStyle = '#fffbeb';
    dctx.fillRect(px, py, pw, ph);
    dctx.strokeStyle = '#cbd5e1';
    dctx.lineWidth = 2;
    dctx.strokeRect(px, py, pw, ph);
    ectx.fillStyle = '#fefce8';
    ectx.fillRect(px + 2, py + 2, pw - 4, ph - 4);
  }

  const map = new THREE.CanvasTexture(dC);
  const emissive = new THREE.CanvasTexture(eC);
  for (const t of [map, emissive]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 3);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}

/** Tier 4 interior painted drywall + lower tile wainscoting + dark vinyl baseboard pack. */
function createInteriorWallPack(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 256;
  const dC = document.createElement('canvas');
  const bC = document.createElement('canvas');
  dC.width = bC.width = S;
  dC.height = bC.height = S;
  const dctx = dC.getContext('2d')!;
  const bctx = bC.getContext('2d')!;

  // Upper painted plaster drywall
  dctx.fillStyle = '#ece9e1';
  dctx.fillRect(0, 0, S, 168);
  bctx.fillStyle = '#888888';
  bctx.fillRect(0, 0, S, 168);
  for (let i = 0; i < 1400; i++) {
    const x = (i * 71) % S;
    const y = (i * 107) % 168;
    dctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(40,40,40,0.05)';
    dctx.fillRect(x, y, 2, 2);
  }

  // Chair rail trim band
  dctx.fillStyle = '#cbd5e1';
  dctx.fillRect(0, 166, S, 8);
  bctx.fillStyle = '#ebebeb';
  bctx.fillRect(0, 166, S, 8);

  // Lower subway ceramic tile wainscoting
  dctx.fillStyle = '#dde2e8';
  dctx.fillRect(0, 174, S, 64);
  bctx.fillStyle = '#b8b8b8';
  bctx.fillRect(0, 174, S, 64);
  dctx.strokeStyle = 'rgba(100, 116, 139, 0.36)';
  dctx.lineWidth = 1.5;
  bctx.strokeStyle = '#444444';
  bctx.lineWidth = 2;
  for (let ty = 174; ty < 238; ty += 16) {
    dctx.beginPath();
    dctx.moveTo(0, ty);
    dctx.lineTo(S, ty);
    dctx.stroke();
    bctx.beginPath();
    bctx.moveTo(0, ty);
    bctx.lineTo(S, ty);
    bctx.stroke();
    const off = ((ty - 174) / 16) % 2 === 0 ? 0 : 16;
    for (let tx = off; tx < S; tx += 32) {
      dctx.beginPath();
      dctx.moveTo(tx, ty);
      dctx.lineTo(tx, ty + 16);
      dctx.stroke();
      bctx.beginPath();
      bctx.moveTo(tx, ty);
      bctx.lineTo(tx, ty + 16);
      bctx.stroke();
    }
  }

  // Dark commercial rubber kick-baseboard
  dctx.fillStyle = '#272c38';
  dctx.fillRect(0, 238, S, 18);
  bctx.fillStyle = '#cccccc';
  bctx.fillRect(0, 238, S, 18);

  const map = new THREE.CanvasTexture(dC);
  const bump = new THREE.CanvasTexture(bC);
  for (const t of [map, bump]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.repeat.set(4, 1);
  }
  map.colorSpace = THREE.SRGBColorSpace;
  return { map, bump };
}

/** Tier 4 oil-stained poured concrete garage slab texture with expansion joints & tire tracks. */
function createGarageSlabTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6c727c';
  ctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 2800; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(15,20,28,0.09)';
    ctx.fillRect((i * 83) % S, (i * 151) % S, 2, 2);
  }
  // Subtle dark engine oil stains & rubber tire scuffs
  for (const [ox, oy, r] of [
    [68, 92, 22],
    [186, 174, 26],
    [140, 56, 15],
  ]) {
    const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, r);
    g.addColorStop(0, 'rgba(16, 18, 24, 0.36)');
    g.addColorStop(1, 'rgba(16, 18, 24, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(30, 36, 46, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, S - 2, S - 2);
  ctx.beginPath();
  ctx.moveTo(0, S / 2);
  ctx.lineTo(S, S / 2);
  ctx.moveTo(S / 2, 0);
  ctx.lineTo(S / 2, S);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 6);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type InteractiveSignStyle =
  | 'diner'
  | 'supper_club'
  | 'tavern'
  | 'bodega'
  | 'gun_shop'
  | 'boutique'
  | 'arcade'
  | 'parking'
  | 'grocery'
  | 'garage';

/**
 * Custom elevated signage with bespoke artwork, shapes, and typography for INTERACTIVE shops.
 * Gives players a crisp visual distinction between enterable venues and decorative buildings!
 */
export function createInteractiveShopSignTexture(
  label: string,
  style: InteractiveSignStyle,
  accentColor: string,
): THREE.CanvasTexture {
  const W = 512;
  const H = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  if (style === 'supper_club') {
    // Classic Wisconsin Supper Club Art-Deco Marquee with a glowing Old Fashioned cocktail glass!
    const grad = ctx.createLinearGradient(0, 12, W, H - 12);
    grad.addColorStop(0, '#450a0a');
    grad.addColorStop(0.5, '#7f1d1d');
    grad.addColorStop(1, '#3b0712');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(14, 14, W - 28, H - 28, 22);
    ctx.fill();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(26, 26, W - 52, H - 52);

    // Custom Old Fashioned Cocktail Illustration on the left (rocks glass + amber drink + ice + orange slice + cherry pick)
    ctx.save();
    ctx.translate(82, H * 0.54);
    // Cocktail garnish wooden/gold spear + bright red maraschino cherry
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-14, -44);
    ctx.lineTo(14, 6);
    ctx.stroke();
    // Orange slice wedge on rim
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(20, -24, 15, -Math.PI * 0.85, Math.PI * 0.35);
    ctx.fill();
    ctx.fillStyle = '#fed7aa';
    ctx.beginPath();
    ctx.arc(20, -24, 10, -Math.PI * 0.8, Math.PI * 0.3);
    ctx.fill();
    // Maraschino cherry
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(-5, -24, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fecaca';
    ctx.beginPath();
    ctx.arc(-7.5, -26.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Rich amber bourbon/brandy Old Fashioned liquid
    const drinkG = ctx.createLinearGradient(0, -14, 0, 28);
    drinkG.addColorStop(0, '#f59e0b');
    drinkG.addColorStop(0.6, '#b45309');
    drinkG.addColorStop(1, '#78350f');
    ctx.fillStyle = drinkG;
    ctx.beginPath();
    ctx.moveTo(-26, -12);
    ctx.lineTo(26, -12);
    ctx.lineTo(22, 26);
    ctx.lineTo(-22, 26);
    ctx.closePath();
    ctx.fill();

    // Translucent ice cubes floating in glass
    ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.fillRect(-16, -9, 13, 13);
    ctx.fillRect(2, -6, 12, 12);
    // Heavy crystal rocks glass outline & thick glass bottom
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-29, -24);
    ctx.lineTo(-23, 32);
    ctx.lineTo(23, 32);
    ctx.lineTo(29, -24);
    ctx.stroke();
    ctx.fillStyle = 'rgba(241, 245, 249, 0.45)';
    ctx.fillRect(-23, 26, 46, 6);
    ctx.restore();

    ctx.fillStyle = '#fffbeb';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 12;
    ctx.font = '900 32px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.59, H * 0.42, W - 154);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde047';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText('★  OLD FASHIONEDS • STEAKS • FRIDAY FISH FRY  ★', W * 0.59, H * 0.72, W - 154);
  } else if (style === 'tavern') {
    // Authentic Deb's Spare Time Bowling-League + Cold Draft Tavern Marquee (Beer Mug + 2 Bowling Pins!)
    const grad = ctx.createLinearGradient(0, 12, W, H - 12);
    grad.addColorStop(0, '#3b1506');
    grad.addColorStop(0.5, '#6e262b');
    grad.addColorStop(1, '#291a12');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(14, 16, W - 28, H - 32, 20);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(24, 26, W - 48, H - 52);

    // Two bowling pins ("Spare Time" bowling league tribute) + frothy amber beer mug on left!
    const drawPin = (px: number, py: number, rot: number) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(-5, 28);
      ctx.bezierCurveTo(-11, 14, -9, -4, -3.8, -14);
      ctx.bezierCurveTo(-2.5, -21, -5, -28, 0, -30);
      ctx.bezierCurveTo(5, -28, 2.5, -21, 3.8, -14);
      ctx.bezierCurveTo(9, -4, 11, 14, 5, 28);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-4.3, -15, 8.6, 3.6);
      ctx.fillRect(-3.8, -10, 7.6, 2.4);
      ctx.restore();
    };
    drawPin(56, H * 0.56, -0.18);
    drawPin(82, H * 0.54, 0.14);

    // Frothy golden beer glass beside the bowling pins
    ctx.save();
    ctx.translate(114, H * 0.56);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(13, 2, 9, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(-12, -12, 24, 34, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-6, -14, 7, 0, Math.PI * 2);
    ctx.arc(2, -16, 8, 0, Math.PI * 2);
    ctx.arc(9, -13, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#fffbeb';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 8;
    ctx.font = '900 32px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.62, H * 0.42, W - 178);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde047';
    ctx.font = '800 15px "Segoe UI", sans-serif';
    ctx.fillText('★  FRIDAY FISH FRY • GALLON PITCHERS • POOL  ★', W * 0.62, H * 0.72, W - 178);
  } else if (style === 'diner') {
    // Mid-Century Googie Chrome Diner Marquee (swept pastel plaque, atomic starburst & neon bulbs!)
    const grad = ctx.createLinearGradient(0, 14, W, H - 14);
    grad.addColorStop(0, '#0d9488');
    grad.addColorStop(0.5, '#0f766e');
    grad.addColorStop(1, '#115e59');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(34, 22);
    ctx.lineTo(W - 14, 14);
    ctx.lineTo(W - 34, H - 22);
    ctx.lineTo(14, H - 14);
    ctx.closePath();
    ctx.fill();

    // Brushed chrome double trim border + marquee bulbs
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 30, W - 72, H - 60);

    // Atomic mid-century starburst emblem on left
    ctx.save();
    ctx.translate(78, H / 2);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? 30 : 18;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Retro slanted cursive/display lettering
    ctx.fillStyle = '#fffbeb';
    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 14;
    ctx.font = 'italic 900 40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.56, H * 0.44, W - 150);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde047';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('★  COFFEE • BURGERS • OPEN 24 HRS  ★', W * 0.56, H * 0.74);
  } else if (style === 'bodega') {
    // Classic Neighborhood Deli / Bodega Heritage Crest (warm cream banner + crimson/forest stripes!)
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.roundRect(14, 18, W - 28, H - 36, 20);
    ctx.fill();

    // Heritage awning top/bottom accent stripes
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(24, 24, W - 48, 18);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(24, H - 42, W - 48, 18);

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(14, 18, W - 28, H - 36, 20);
    ctx.stroke();

    // Cute sandwich / coffee badge circle on left
    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.arc(72, H / 2, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = '900 26px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('24H', 72, H / 2 + 1);

    ctx.fillStyle = '#7f1d1d';
    ctx.font = '900 40px Georgia, serif';
    ctx.fillText(label.toUpperCase(), W * 0.57, H * 0.46, W - 150);

    ctx.fillStyle = '#14532d';
    ctx.font = '800 17px "Segoe UI", sans-serif';
    ctx.fillText('FRESH DELI  •  COFFEE  •  SNACKS', W * 0.57, H * 0.72);
  } else if (style === 'gun_shop') {
    // Brushed Steel & Crimson Tactical Armory Emblem with Crosshair Reticle
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#27272a');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.fillRect(10, 14, W - 20, H - 28);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 7;
    ctx.strokeRect(14, 18, W - 28, H - 36);

    // Precision crosshair artwork on left
    ctx.save();
    ctx.translate(76, H / 2);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-42, 0);
    ctx.lineTo(42, 0);
    ctx.moveTo(0, -42);
    ctx.lineTo(0, 42);
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 38px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.57, H * 0.43, W - 150);

    ctx.fillStyle = '#facc15';
    ctx.font = '800 18px monospace';
    ctx.fillText('FIREARMS  •  AMMO  •  BODY ARMOR', W * 0.57, H * 0.73);
  } else if (style === 'parking') {
    // Architectural Civic Multi-Deck Parking Sign with bold blue P circle
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(12, 16, W - 24, H - 32, 16);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(78, H / 2, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 60px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('P', 78, H / 2 + 3);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 34px "Segoe UI", sans-serif';
    ctx.fillText(label.toUpperCase(), W * 0.58, H * 0.44, W - 155);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('3-DECK PUBLIC PARKING  •  ENTER', W * 0.58, H * 0.72);
  } else if (style === 'boutique') {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#1a092e');
    grad.addColorStop(0.5, '#4a154b');
    grad.addColorStop(1, '#240b36');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(10, 14, W - 20, H - 28, 18);
    ctx.fill();

    // Subtle Art Deco champagne sunburst & hairline gold filigree
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(14, 18, W - 28, H - 36, 14);
    ctx.clip();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.16)';
    ctx.lineWidth = 3;
    for (let ray = -6; ray <= 6; ray++) {
      ctx.beginPath();
      ctx.moveTo(W * 0.5, H * 1.1);
      ctx.lineTo(W * 0.5 + ray * 68, -10);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(12, 16, W - 24, H - 32, 16);
    ctx.stroke();
    ctx.strokeStyle = '#f9a8d4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(20, 24, W - 40, H - 48, 12);
    ctx.stroke();

    // Diamond Deco accents left & right
    ctx.fillStyle = '#fde68a';
    for (const dx of [46, W - 46]) {
      ctx.save();
      ctx.translate(dx, H * 0.5);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-8, -8, 16, 16);
      ctx.restore();
    }

    ctx.fillStyle = '#fffbeb';
    ctx.shadowColor = '#f472b6';
    ctx.shadowBlur = 16;
    ctx.font = 'italic 900 40px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.5, H * 0.43, W - 120);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 16px "Segoe UI", sans-serif';
    ctx.fillText('◆  HAUTE COUTURE • EYEWEAR • 50% OFF STYLES  ◆', W * 0.5, H * 0.74, W - 80);
  } else if (style === 'arcade') {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#1e0638');
    grad.addColorStop(0.5, '#3b0764');
    grad.addColorStop(1, '#701a75');
    ctx.fillStyle = grad;
    ctx.fillRect(10, 14, W - 20, H - 28);

    // Diagonal synthwave rays & boardwalk sunset orb behind lettering
    ctx.save();
    ctx.beginPath();
    ctx.rect(14, 18, W - 28, H - 36);
    ctx.clip();
    const sunG = ctx.createLinearGradient(0, 20, 0, 130);
    sunG.addColorStop(0, '#fde047');
    sunG.addColorStop(0.55, '#fb7185');
    sunG.addColorStop(1, '#ff3ea5');
    ctx.fillStyle = sunG;
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.56, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    for (let k = -4; k <= 8; k++) {
      ctx.fillRect(k * 76, 0, 24, H);
    }
    ctx.restore();

    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 5.5;
    ctx.strokeRect(14, 18, W - 28, H - 36);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(22, 26, W - 44, H - 52);

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = '#090218';
    ctx.shadowBlur = 12;
    ctx.font = '900 36px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.5, H * 0.43, W - 70);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#67e8f9';
    ctx.font = '900 17px "Segoe UI", sans-serif';
    ctx.fillText('★  SKEEBALL • STAR VIPER • BREAKOUT • WIN $5!  ★', W * 0.5, H * 0.74, W - 64);
  } else {
    // Custom Grocery / Garage interactive marquee
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.roundRect(12, 16, W - 24, H - 32, 18);
    ctx.fill();
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W / 2, H / 2, W - 56);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * High-contrast suburban big-box & corporate retail fascia sign textures for Oshkosh South Retail Ave
 * (Best Buy-style price tag, Target-style bullseye, BP-style sunburst, Culver's-style custard script, etc.).
 */
export function createCorporateRetailSignTexture(
  id: string,
  label: string,
  primaryHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const W = 512;
  const H = 160;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Subtle modern corporate architectural signage plate
  ctx.fillStyle = primaryHex;
  ctx.beginPath();
  ctx.roundRect(10, 14, W - 20, H - 28, 16);
  ctx.fill();
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 6;
  ctx.stroke();

  if (id === 'osh_retail_tech') {
    // Angled bright yellow retail price tag badge + black bold lettering (Best Buy aesthetic)
    ctx.save();
    ctx.translate(82, H / 2);
    ctx.rotate(-0.14);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(-48, -40);
    ctx.lineTo(32, -40);
    ctx.lineTo(52, 0);
    ctx.lineTo(32, 40);
    ctx.lineTo(-48, 40);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.arc(30, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.font = '900 26px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TECH', -6, 2);
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.62, H * 0.5, W - 180);
  } else if (id === 'osh_retail_bullseye') {
    // Bold concentric crimson & pure-white bullseye rings (Target aesthetic)
    const cx = 78;
    const cy = H / 2;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(cx, cy, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#dc2626';
    ctx.font = '900 36px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.61, H * 0.5, W - 170);
  } else if (id === 'osh_retail_fuel') {
    // Green & Gold 12-ray sunburst Helios badge (BP aesthetic)
    ctx.save();
    ctx.translate(78, H / 2);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#86efac';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(14, -44);
      ctx.lineTo(-14, -44);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W * 0.61, H * 0.44, W - 170);
    ctx.fillStyle = '#fde047';
    ctx.font = '800 17px "Segoe UI", sans-serif';
    ctx.fillText('REGULAR  3.39   •   FRESH MART', W * 0.61, H * 0.72, W - 170);
  } else if (id === 'osh_retail_custard') {
    // Royal blue oval script platter (Culver's aesthetic)
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(W / 2, H / 2, W * 0.43, H * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'italic 900 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('FRESH CUSTARD & BURGERS', W / 2, H * 0.44, W * 0.76);
    ctx.fillStyle = '#2563eb';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText('★  BUTTERBURGERS • CONCRETE MIXERS • DRIVE-THRU  ★', W / 2, H * 0.71, W * 0.78);
  } else {
    // Stencil / crisp chain retail marquee
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px "Arial Black", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), W / 2, H * 0.46, W - 64);
    ctx.fillStyle = accentHex === '#ffffff' || accentHex === '#f8fafc' ? '#fde047' : accentHex;
    ctx.font = '800 17px "Segoe UI", sans-serif';
    ctx.fillText('OPEN DAILY  •  SOUTH DEVELOPMENT PLAZA', W / 2, H * 0.74, W - 64);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Classic vintage rectangular Pepsi-style hanging tavern sign for Deb's Spare Time exterior.
 */
export function createDebsPepsiStyleSignTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 220;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Outer silver/cream frame
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(4, 4, W - 8, H - 8);
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Upper vintage tri-color Pepsi-style panel (Red left, White center circle, Blue right)
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(10, 10, (W - 20) * 0.5, 118);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(10 + (W - 20) * 0.5, 10, (W - 20) * 0.5, 118);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(W / 2, 69, 44, 0, Math.PI * 2);
  ctx.fill();
  // Red & blue wave halves inside classic globe crest
  ctx.save();
  ctx.beginPath();
  ctx.arc(W / 2, 69, 38, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(W / 2, 54, 42, 0, Math.PI, true);
  ctx.fill();
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.arc(W / 2, 84, 42, 0, Math.PI, false);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(W / 2 - 42, 62, 84, 14);
  ctx.restore();

  ctx.fillStyle = '#1d4ed8';
  ctx.font = '900 18px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COLD SODA', W / 2, 69);

  // Divider bar + warm cream lower text panel ("SPARE TIME")
  ctx.fillStyle = '#78350f';
  ctx.fillRect(10, 128, W - 20, 4);
  ctx.fillStyle = '#1f2937';
  ctx.font = 'italic 900 30px Georgia, serif';
  ctx.fillText('SPARE TIME', W / 2, 162, W - 28);
  ctx.fillStyle = '#991b1b';
  ctx.font = '800 14px "Segoe UI", sans-serif';
  ctx.fillText('COCKTAILS & FISH FRY', W / 2, 194, W - 28);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Glowing rainbow-themed neon window beer sign (arched rainbow tubes over frosted beer mug & "BEER").
 */
export function createRainbowBeerNeonTexture(): THREE.CanvasTexture {
  const W = 256;
  const H = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(10, 12, 20, 0.72)';
  ctx.beginPath();
  ctx.roundRect(10, 10, W - 20, H - 20, 18);
  ctx.fill();

  const rainbowCols = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7'];
  rainbowCols.forEach((col, i) => {
    ctx.strokeStyle = col;
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.66, 86 - i * 8, Math.PI * 1.05, Math.PI * -0.05);
    ctx.stroke();
  });

  ctx.shadowColor = '#fde047';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#fffbeb';
  ctx.font = '900 38px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('COLD BEER', W / 2, H * 0.62, W - 46);
  ctx.shadowColor = '#22d3ee';
  ctx.fillStyle = '#67e8f9';
  ctx.font = '800 16px "Segoe UI", sans-serif';
  ctx.fillText('★  ON TAP ALL NIGHT  ★', W / 2, H * 0.82);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Authentic Wisconsin framed brewery plaque / Friday Fish Fry chalkboard texture for Deb's walls.
 */
export function createWisconsinBeerPlaqueTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
): THREE.CanvasTexture {
  const W = 256;
  const H = 176;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, W - 12, H - 12);
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, W - 28, H - 28);

  ctx.fillStyle = accentHex;
  ctx.font = 'italic 900 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, W / 2, H * 0.42, W - 36);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 17px "Segoe UI", sans-serif';
  ctx.fillText(subtitle, W / 2, H * 0.72, W - 36);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Animated classic 80s/90s MTV music-video broadcast shared across Deb's Spare Time wall TVs.
 */
export function createClassicMtvCanvas(): {
  texture: THREE.CanvasTexture;
  redraw: (t: number) => void;
} {
  const W = 256;
  const H = 160;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;

  const tracks = [
    ['DIRE STRAITS', 'MONEY FOR NOTHING (1985)'],
    ['A-HA', 'TAKE ON ME (1985)'],
    ['NIRVANA', 'SMELLS LIKE TEEN SPIRIT (1991)'],
    ['DURAN DURAN', 'HUNGRY LIKE THE WOLF (1982)'],
  ] as const;

  let lastFrameBucket = -1;
  const redraw = (t: number) => {
    const bucket = Math.floor(t * 15);
    if (bucket === lastFrameBucket) return;
    lastFrameBucket = bucket;

    const beat = Math.abs(Math.sin(t * 6.5));
    const trackIdx = Math.floor(t / 8) % tracks.length;
    const [artist, song] = tracks[trackIdx];

    // Stage gradient background + sweeping 80s spotlights
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, trackIdx % 2 === 0 ? '#1e0b38' : '#0b2239');
    g.addColorStop(0.55, '#3b0764');
    g.addColorStop(1, '#09090b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Sweeping translucent colored stage beams
    ctx.save();
    for (const [bx, col, ph] of [
      [56, 'rgba(236, 72, 153, 0.34)', 0],
      [128, 'rgba(34, 211, 238, 0.32)', 1.7],
      [200, 'rgba(250, 204, 21, 0.3)', 3.1],
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(bx, 0);
      const sway = Math.sin(t * 2.4 + ph) * 58;
      ctx.lineTo(bx + sway - 36, H);
      ctx.lineTo(bx + sway + 36, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Animated stage equalizer bars behind silhouetted rocker
    for (let bi = 0; bi < 16; bi++) {
      const bh = 16 + Math.abs(Math.sin(t * 8 + bi * 0.7)) * 46;
      ctx.fillStyle = bi % 3 === 0 ? '#f43f5e' : bi % 3 === 1 ? '#22d3ee' : '#facc15';
      ctx.fillRect(18 + bi * 14, H - 16 - bh, 9, bh);
    }

    // Rock guitarist + microphone silhouette bouncing to the beat
    ctx.fillStyle = '#09090b';
    const hop = beat * 8;
    ctx.beginPath();
    ctx.arc(128, 74 - hop, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(114, 84 - hop, 28, 44);
    // Electric guitar silhouette held diagonally
    ctx.save();
    ctx.translate(128, 102 - hop);
    ctx.rotate(-0.35 + Math.sin(t * 9) * 0.08);
    ctx.fillRect(-34, -5, 66, 9);
    ctx.fillRect(-20, -10, 22, 18);
    ctx.restore();

    // CRT VHS scanlines
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

    // Classic bold upper-right "MTV CLASSIC" corner watermark bug
    ctx.fillStyle = '#facc15';
    ctx.font = '900 22px Impact, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('M', W - 26, 8);
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 11px "Arial Black", sans-serif';
    ctx.fillText('TV', W - 10, 18);

    // Lower-left retro white chyron credits
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(8, H - 38, 186, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`♪ ${artist}`, 13, H - 34);
    ctx.fillStyle = '#fde047';
    ctx.fillText(song, 13, H - 20);

    texture.needsUpdate = true;
  };
  redraw(0);
  return { texture, redraw };
}

/**
 * Generates bespoke Italian pizzeria signage with hand-illustrated pizza slice art
 * and crisp rounded transparent edges (zero black rectangle backgrounds).
 */
export function createPizzaShopSignTexture(
  label: string,
  accentHex: string,
  variant: number,
): THREE.CanvasTexture {
  const W = 512;
  const H = 176;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // Warm Italian-tricolor framed pizzeria oval/pill sign
  const bg = ctx.createLinearGradient(0, 12, W, H - 12);
  bg.addColorStop(0, variant % 2 === 0 ? '#7c2d12' : '#450a0a');
  bg.addColorStop(0.5, '#991b1b');
  bg.addColorStop(1, '#7c2d12');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(12, 14, W - 24, H - 28, 26);
  ctx.fill();

  // Crisp green & white Italian border trim + golden inner outline
  ctx.strokeStyle = '#16a34a';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(22, 24, W - 44, H - 48, 18);
  ctx.stroke();

  // Illustrated gooey golden pepperoni pizza slice on left
  ctx.save();
  ctx.translate(78, H * 0.54);
  ctx.rotate(-0.18);
  // Crisp toasted outer crust
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(0, -18, 42, Math.PI * 0.28, Math.PI * 0.72);
  ctx.lineTo(0, 38);
  ctx.closePath();
  ctx.fill();
  // Melted mozzarella triangle
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.moveTo(-25, -20);
  ctx.lineTo(25, -20);
  ctx.lineTo(0, 36);
  ctx.closePath();
  ctx.fill();
  // Pepperoni medallions + green basil speck
  ctx.fillStyle = '#dc2626';
  for (const [px, py, pr] of [
    [-9, -10, 6.5],
    [10, -8, 6.0],
    [0, 12, 6.2],
  ]) {
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#15803d';
  ctx.beginPath();
  ctx.arc(-2, 0, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#fffbeb';
  ctx.shadowColor = '#000000';
  ctx.shadowBlur = 8;
  ctx.font = '900 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.toUpperCase(), W * 0.59, H * 0.42, W - 156);

  ctx.shadowBlur = 0;
  ctx.fillStyle = accentHex === '#ffffff' || accentHex === '#f8fafc' ? '#fde047' : '#fed7aa';
  ctx.font = '800 16px "Segoe UI", sans-serif';
  ctx.fillText('★  HAND-TOSSED • BRICK OVEN • HOT DELIVERY  ★', W * 0.59, H * 0.72, W - 156);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Red-and-white overhead hanging aisle marker plaques for Bullseye Market aisles (1..12).
 */
export function createBullseyeAisleSignTexture(aisleNum: number, category: string): THREE.CanvasTexture {
  const W = 256;
  const H = 140;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(8, 8, W - 16, H - 16, 16);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(14, 14, W - 28, 44);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(8, 8, W - 16, H - 16, 16);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`AISLE ${aisleNum}`, W / 2, 36);

  ctx.fillStyle = '#111827';
  ctx.font = '800 24px "Segoe UI", sans-serif';
  ctx.fillText(category.toUpperCase(), W / 2, 96, W - 36);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Starbucks-inspired emerald circular coffee emblem + menu banner for Northwoods Roast Café inside Bullseye.
 */
export function createStarbucksStyleCafeSignTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 176;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = '#064e3b';
  ctx.beginPath();
  ctx.roundRect(10, 14, W - 20, H - 28, 20);
  ctx.fill();
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 5;
  ctx.stroke();

  // Emerald circle coffee crest on left
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.arc(82, H / 2, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.stroke();
  // Steaming coffee cup silhouette inside emblem
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(67, H / 2 - 12, 30, 28);
  ctx.fillRect(64, H / 2 - 18, 36, 6);
  ctx.strokeStyle = '#a7f3d0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(101, H / 2 + 2, 7, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NORTHWOODS ROAST CAFÉ', W * 0.59, H * 0.42, W - 160);
  ctx.fillStyle = '#a7f3d0';
  ctx.font = '800 17px "Segoe UI", sans-serif';
  ctx.fillText('ESPRESSO • ICED LATTES • FRESH PASTRIES', W * 0.59, H * 0.72, W - 160);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Transparent-background architectural signage printed DIRECTLY ONTO non-interactive building walls
 * (vintage brick ghost signs, brushed brass plaques, coastal painted murals — zero generic black boxes!).
 */
export function createWallPaintedSignTexture(
  label: string,
  styleVariant: number,
  accentColor: string,
): THREE.CanvasTexture {
  const W = 512;
  const H = 160;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const mode = Math.abs(styleVariant) % 4;
  const upper = label.toUpperCase();

  if (mode === 0) {
    // Vintage Painted Brick Ghost-Sign Mural (cream/ochre lettering + ornamental sunburst filigree!)
    ctx.strokeStyle = 'rgba(245, 232, 200, 0.78)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(44, 28);
    ctx.lineTo(W - 44, 28);
    ctx.moveTo(44, H - 28);
    ctx.lineTo(W - 44, H - 28);
    ctx.stroke();

    // Ornamental diamond crest center-top
    ctx.fillStyle = 'rgba(245, 200, 120, 0.85)';
    ctx.beginPath();
    ctx.moveTo(W / 2, 14);
    ctx.lineTo(W / 2 + 12, 28);
    ctx.lineTo(W / 2, 42);
    ctx.lineTo(W / 2 - 12, 28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(248, 240, 220, 0.9)';
    ctx.shadowColor = 'rgba(20, 14, 8, 0.65)';
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 3;
    ctx.font = '900 46px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(upper, W / 2, H * 0.54, W - 70);
  } else if (mode === 1) {
    // Brushed Architectural Brass / Chrome Dimensional Wall Lettering (executive Art Deco!)
    ctx.fillStyle = 'rgba(226, 232, 240, 0.95)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 4;
    ctx.shadowBlur = 4;
    ctx.font = '800 42px "Trebuchet MS", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(upper.split('').join(' '), W / 2, H * 0.48, W - 56);

    ctx.shadowBlur = 0;
    ctx.fillStyle = accentColor;
    ctx.fillRect(W * 0.22, H * 0.74, W * 0.56, 5);
  } else if (mode === 2) {
    // Mid-Century Coastal Painted Stucco Script + Wave Brush Flourish!
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(56, H * 0.78);
    ctx.quadraticCurveTo(W * 0.35, H * 0.64, W * 0.55, H * 0.78);
    ctx.quadraticCurveTo(W * 0.75, H * 0.9, W - 56, H * 0.72);
    ctx.stroke();

    ctx.fillStyle = '#fffbeb';
    ctx.shadowColor = 'rgba(15, 23, 42, 0.78)';
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 3;
    ctx.font = 'italic 900 48px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(upper, W / 2, H * 0.44, W - 64);
  } else {
    // Bold Industrial Stencil & Circular District Emblem
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(68, H / 2, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(68, H / 2, 16, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowOffsetX = 3;
    ctx.shadowOffsetY = 3;
    ctx.font = '900 44px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(upper, 118, H / 2 + 2, W - 138);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Tall illuminated Roadside Gas Station Monument Pylon texture with custom brand artwork
 * at top and glowing digital LED fuel prices ($3.50–$4.95) below!
 */
export function createGasPylonTexture(spec: GasStationSpec): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // Brushed metallic monument body
  ctx.fillStyle = '#1e2430';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Top 42%: Custom Illuminated Brand Header with Unique Artwork
  ctx.fillStyle = spec.primaryColor;
  ctx.fillRect(10, 10, W - 20, 194);
  ctx.fillStyle = spec.accentColor;
  ctx.fillRect(10, 186, W - 20, 18);

  // Brand emblem icon
  ctx.save();
  ctx.translate(W / 2, 72);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.primaryColor;
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.quadraticCurveTo(22, 4, 0, 26);
  ctx.quadraticCurveTo(-22, 4, 0, -24);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowOffsetY = 2;
  ctx.font = '900 30px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.name, W / 2, 148, W - 32);
  ctx.shadowOffsetY = 0;

  // Bottom 58%: Dark LED Fuel Price Display Matrix
  ctx.fillStyle = '#090d14';
  ctx.fillRect(16, 218, W - 32, 232);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 218, W - 32, 232);

  const rows: Array<{ label: string; price: number; color: string; y: number }> = [
    { label: 'UNLEADED', price: spec.fuelPrices.regular, color: '#4ade80', y: 264 },
    { label: 'PLUS 89', price: spec.fuelPrices.mid, color: '#facc15', y: 338 },
    { label: 'PREMIUM', price: spec.fuelPrices.premium, color: '#fb7185', y: 412 },
  ];

  for (const row of rows) {
    ctx.fillStyle = '#111827';
    ctx.fillRect(24, row.y - 30, W - 48, 60);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(row.label, 32, row.y);

    // Glowing LED price numerals (`$3.89⁹`)
    ctx.fillStyle = row.color;
    ctx.shadowColor = row.color;
    ctx.shadowBlur = 10;
    ctx.font = '900 32px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${row.price.toFixed(2)}`, W - 44, row.y + 2);
    ctx.font = '800 16px monospace';
    ctx.fillText('9', W - 30, row.y - 8);
    ctx.shadowBlur = 0;
  }

  // Bottom footer bar
  ctx.fillStyle = spec.accentColor;
  ctx.fillRect(16, 462, W - 32, 34);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 15px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OPEN 24 HRS • FOOD MART', W / 2, 480);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export type ArcadeArtKind =
  | 'hero_mural'
  | 'poster_skeeball'
  | 'poster_starviper'
  | 'poster_breakout'
  | 'prize_marquee'
  | 'exterior_marquee'
  | 'vertical_blade'
  | 'exit_boardwalk';

/**
 * Generates custom-illustrated, brightly styled neon boardwalk artwork for arcade murals,
 * mini-game posters, exterior marquee & vertical blade signs (zero plain black-box block text!).
 */
export function createArcadeArtTexture(kind: ArcadeArtKind): THREE.CanvasTexture {
  const isBlade = kind === 'vertical_blade';
  const isWide = kind === 'hero_mural' || kind === 'exterior_marquee' || kind === 'prize_marquee' || kind === 'exit_boardwalk';
  const W = isBlade ? 160 : isWide ? 768 : 512;
  const H = isBlade ? 512 : isWide ? 256 : 320;

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const drawSynthBackdrop = (topCol: string, midCol: string, botCol: string, sunX: number, sunY: number, sunR: number) => {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, topCol);
    bg.addColorStop(0.55, midCol);
    bg.addColorStop(1, botCol);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Striped synthwave sunset orb
    const sunG = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
    sunG.addColorStop(0, '#fef08a');
    sunG.addColorStop(0.5, '#fb7185');
    sunG.addColorStop(1, '#c026d3');
    ctx.fillStyle = sunG;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
    ctx.fill();

    // Horizon stripes cutting sun
    ctx.fillStyle = midCol;
    for (let sy = sunY + sunR * 0.08; sy < sunY + sunR; sy += Math.max(6, sunR * 0.16)) {
      ctx.fillRect(sunX - sunR - 4, sy, sunR * 2 + 8, Math.max(2.5, (sy - sunY) * 0.07));
    }

    // Perspective neon laser grid along lower 32%
    const horizon = H * 0.68;
    ctx.fillStyle = '#0f0728';
    ctx.fillRect(0, horizon, W, H - horizon);
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.55)';
    ctx.lineWidth = 2;
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(W * 0.5 + i * 28, horizon);
      ctx.lineTo(W * 0.5 + i * 118, H);
      ctx.stroke();
    }
    for (let r = 0; r < 5; r++) {
      const y = horizon + Math.pow(r / 4, 1.55) * (H - horizon);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  };

  const drawPalmSilhouette = (bx: number, by: number, scale: number, dir: 1 | -1) => {
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(dir * scale, scale);
    ctx.fillStyle = '#070312';
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.quadraticCurveTo(8, -48, 22, -96);
    ctx.lineTo(29, -94);
    ctx.quadraticCurveTo(16, -46, 5, 0);
    ctx.closePath();
    ctx.fill();
    for (let f = 0; f < 6; f++) {
      const ang = -Math.PI + f * 0.52;
      ctx.save();
      ctx.translate(25, -94);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(22, -12, 46, 4);
      ctx.quadraticCurveTo(22, 2, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  };

  if (kind === 'hero_mural' || kind === 'exterior_marquee') {
    drawSynthBackdrop('#16083a', '#4c1d95', '#831843', W * 0.5, H * 0.52, H * 0.38);
    drawPalmSilhouette(58, H, 1.35, 1);
    drawPalmSilhouette(W - 58, H, 1.35, -1);

    // Art Deco scalloped gold & cyan arch border
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(20, 20, W - 40, H - 40);

    // Sunburst corner triangles
    ctx.fillStyle = '#ff3ea5';
    for (const cx of [32, W - 32]) {
      for (const cy of [32, H - 32]) {
        ctx.beginPath();
        ctx.arc(cx, cy, 10, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff3ea5';
    ctx.shadowBlur = 22;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 900 54px Impact, "Arial Black", sans-serif';
    ctx.fillText('BOARDWALK NEON ARCADE', W * 0.5, H * 0.39, W - 90);
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 22px "Segoe UI", sans-serif';
    ctx.fillText('★  SKEEBALL  •  STAR VIPER  •  CYBER BREAKOUT  •  WIN $5!  ★', W * 0.5, H * 0.72, W - 80);
  } else if (kind === 'poster_skeeball') {
    drawSynthBackdrop('#1e1b4b', '#312e81', '#0f172a', W * 0.5, H * 0.36, 74);
    // Illustrated concentric skee-ball target cups
    const cups: Array<[number, string, string]> = [
      [82, '#f97316', '10'],
      [62, '#34d399', '20'],
      [44, '#a855f7', '30'],
      [27, '#38bdf8', '40'],
      [14, '#facc15', '50'],
    ];
    for (const [r, col] of cups) {
      ctx.fillStyle = '#090414';
      ctx.beginPath();
      ctx.arc(W * 0.5, H * 0.5, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    for (const sx of [W * 0.24, W * 0.76]) {
      ctx.fillStyle = '#090414';
      ctx.beginPath();
      ctx.arc(sx, H * 0.28, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ff3ea5';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('100', sx, H * 0.295);
    }
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 32px Impact, "Arial Black", sans-serif';
    ctx.fillText('BOARDWALK SKEE-BALL', W * 0.5, H * 0.82);
    ctx.fillStyle = '#67e8f9';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText('ROLL FOR 100 CUPS • WIN UP TO $8!', W * 0.5, H * 0.92);
  } else if (kind === 'poster_starviper') {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 16, W * 0.5, H * 0.45, W * 0.7);
    bg.addColorStop(0, '#3b0764');
    bg.addColorStop(0.55, '#170a36');
    bg.addColorStop(1, '#05020e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#f8fafc';
    for (let i = 0; i < 48; i++) {
      ctx.fillRect((i * 89) % W, (i * 53) % H, i % 4 === 0 ? 3 : 2, i % 4 === 0 ? 3 : 2);
    }
    // Illustrated alien formation + Gold UFO
    for (let i = 0; i < 4; i++) {
      const ax = 110 + i * 96;
      ctx.fillStyle = i % 2 === 0 ? '#ff3ea5' : '#00f0ff';
      ctx.beginPath();
      ctx.moveTo(ax, 108);
      ctx.lineTo(ax - 22, 82);
      ctx.lineTo(ax + 22, 82);
      ctx.closePath();
      ctx.fill();
    }
    // Hero Star Viper starfighter
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.moveTo(W * 0.5, 130);
    ctx.lineTo(W * 0.5 + 48, 210);
    ctx.lineTo(W * 0.5, 194);
    ctx.lineTo(W * 0.5 - 48, 210);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff3ea5';
    ctx.fillRect(W * 0.5 - 4, 52, 8, 72);

    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.textAlign = 'center';
    ctx.shadowColor = '#00f0ff';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#fef08a';
    ctx.font = 'italic 900 38px Impact, "Arial Black", sans-serif';
    ctx.fillText("STAR VIPER '84", W * 0.5, H * 0.81);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ff3ea5';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText('SWOOPING WAVES • TRIPLE LASER • WIN $5', W * 0.5, H * 0.91);
  } else if (kind === 'poster_breakout') {
    drawSynthBackdrop('#09132e', '#1e1b4b', '#060318', W * 0.5, H * 0.42, 66);
    const cols = ['#ff3ea5', '#facc15', '#34d399', '#00f0ff'];
    cols.forEach((col, r) => {
      ctx.fillStyle = col;
      for (let b = 0; b < 5; b++) {
        ctx.fillRect(58 + b * 82, 48 + r * 24, 72, 16);
      }
    });
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(W * 0.54, 178, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(W * 0.34, 214, 164, 16);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px Impact, "Arial Black", sans-serif';
    ctx.fillText('CYBER BREAKOUT', W * 0.5, H * 0.83);
    ctx.fillStyle = '#34d399';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText('SHATTER THE NEON GRID • $1 PLAY', W * 0.5, H * 0.93);
  } else if (kind === 'prize_marquee') {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#4c0519');
    grad.addColorStop(0.5, '#7e22ce');
    grad.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 44px Impact, "Arial Black", sans-serif';
    ctx.fillText('★ TICKET PRIZES • SLUSHIES • TOKENS ★', W * 0.5, H * 0.42, W - 64);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#67e8f9';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillText('$1 CREDITS  •  ICE-COLD SLUSHIES $10  •  CASHOUT WINNINGS', W * 0.5, H * 0.74, W - 64);
  } else if (kind === 'vertical_blade') {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#be185d');
    grad.addColorStop(0.5, '#4c1d95');
    grad.addColorStop(1, '#0e7490');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, W - 16, H - 16);
    const letters = ['A', 'R', 'C', 'A', 'D', 'E'];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 56px Impact, "Arial Black", sans-serif';
    letters.forEach((ch, idx) => {
      const y = 68 + idx * 66;
      ctx.shadowColor = idx % 2 === 0 ? '#00f0ff' : '#ff3ea5';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ch, W * 0.5, y);
    });
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#facc15';
    ctx.font = '900 22px sans-serif';
    ctx.fillText('★ $1 PLAY ★', W * 0.5, H - 38);
  } else {
    // exit_boardwalk
    drawSynthBackdrop('#064e3b', '#0f766e', '#1e1b4b', W * 0.5, H * 0.5, H * 0.34);
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 7;
    ctx.strokeRect(10, 10, W - 20, H - 20);
    ctx.textAlign = 'center';
    ctx.shadowColor = '#047857';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ecfdf5';
    ctx.font = '900 48px Impact, "Arial Black", sans-serif';
    ctx.fillText('EXIT TO BOARDWALK  ➜', W * 0.5, H * 0.44, W - 70);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#a7f3d0';
    ctx.font = '800 22px "Segoe UI", sans-serif';
    ctx.fillText('OCEAN STRIP  •  VICE BEACH  •  PALM PROMENADE', W * 0.5, H * 0.74, W - 70);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates custom illuminated cabinet header marquees for every playable 3D arcade unit.
 */
export function createCabinetMarqueeTexture(
  title: string,
  primary: string,
  secondary: string,
  motif: 'skeeball' | 'starviper' | 'breakout' | 'brawler',
): THREE.CanvasTexture {
  const W = 256;
  const H = 96;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, primary);
  grad.addColorStop(0.55, '#1e1b4b');
  grad.addColorStop(1, secondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  if (motif === 'starviper') {
    ctx.beginPath();
    ctx.moveTo(28, 72);
    ctx.lineTo(44, 24);
    ctx.lineTo(60, 72);
    ctx.fill();
  } else if (motif === 'breakout') {
    for (let i = 0; i < 4; i++) ctx.fillRect(14 + i * 20, 22, 16, 10);
  } else {
    ctx.beginPath();
    ctx.arc(36, 48, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = primary;
  ctx.shadowBlur = 10;
  ctx.font = 'italic 900 28px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.toUpperCase(), W * 0.54, H * 0.52, W - 40);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type BoutiqueArtKind =
  | 'exterior_marquee'
  | 'vertical_blade'
  | 'lookbook_sunset'
  | 'lookbook_midnight'
  | 'lookbook_eyewear'
  | 'brand_crest'
  | 'exit_arch'
  | 'threshold_runner'
  | 'runway_floor';

const boutiqueArtCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates custom Art Deco luxury couture artwork, fashion lookbook murals,
 * illuminated monogram crests, marbled flooring & marquee signage for Vice Threads Boutique.
 */
export function createBoutiqueArtTexture(
  kind: BoutiqueArtKind,
  cityId: CityId = 'leonida_bay',
): THREE.CanvasTexture {
  const cacheKey = `${kind}:${cityId}`;
  const cached = boutiqueArtCache.get(cacheKey);
  if (cached) return cached;

  let W = 512;
  let H = 640;
  if (kind === 'exterior_marquee') {
    W = 1024;
    H = 300;
  } else if (kind === 'vertical_blade') {
    W = 256;
    H = 768;
  } else if (kind === 'brand_crest') {
    W = 768;
    H = 320;
  } else if (kind === 'exit_arch' || kind === 'threshold_runner') {
    W = 512;
    H = 128;
  } else if (kind === 'runway_floor') {
    W = 512;
    H = 512;
  }

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const drawDecoSunburst = (cx: number, cy: number, radius: number, rayCount: number, strokeCol: string) => {
    ctx.save();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2;
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
      ctx.stroke();
    }
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius * (r / 4), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  };

  const drawGoldFiligreeFrame = (pad: number) => {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 7;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(pad + 10, pad + 10, W - (pad + 10) * 2, H - (pad + 10) * 2);
    // Art Deco stepped corners
    ctx.fillStyle = '#fbbf24';
    const cs = 16;
    for (const [x, y] of [
      [pad, pad],
      [W - pad - cs, pad],
      [pad, H - pad - cs],
      [W - pad - cs, H - pad - cs],
    ]) {
      ctx.fillRect(x, y, cs, cs);
    }
  };

  const drawCoutureHangerIcon = (cx: number, cy: number, scale: number, col: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -18, 7, Math.PI, Math.PI * 0.25);
    ctx.lineTo(0, -8);
    ctx.lineTo(34, 14);
    ctx.lineTo(-34, 14);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  if (kind === 'exterior_marquee') {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#140821');
    bg.addColorStop(0.5, '#3b0a45');
    bg.addColorStop(1, '#1c0b2b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    drawDecoSunburst(W * 0.5, H * 0.52, W * 0.45, 28, 'rgba(251, 191, 36, 0.16)');
    drawGoldFiligreeFrame(10);
    drawCoutureHangerIcon(110, H * 0.48, 1.35, '#fbbf24');
    drawCoutureHangerIcon(W - 110, H * 0.48, 1.35, '#fbbf24');

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#f472b6';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'italic 900 76px Georgia, "Times New Roman", serif';
    ctx.fillText('VICE THREADS', W * 0.5, H * 0.39, W - 260);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#fde68a';
    ctx.font = '800 22px "Segoe UI", sans-serif';
    ctx.fillText(
      `${cityId === 'leonida_bay' ? 'SAN BOHR CITY' : 'OSHKOSH'}  •  HAUTE COUTURE & EYEWEAR`,
      W * 0.5,
      H * 0.67,
      W - 180,
    );

    // Rose-gold sale banner pill at bottom center
    ctx.fillStyle = '#be185d';
    ctx.beginPath();
    ctx.roundRect(W * 0.3, H * 0.78, W * 0.4, 34, 17);
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    ctx.font = '900 17px "Segoe UI", sans-serif';
    ctx.fillText('★  SEASON SALE — 50% OFF STYLES  ★', W * 0.5, H * 0.78 + 18);
  } else if (kind === 'vertical_blade') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b092c');
    bg.addColorStop(0.5, '#50075e');
    bg.addColorStop(1, '#1b092c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    drawGoldFiligreeFrame(10);

    // Top VT crest medallion
    ctx.fillStyle = '#4a154b';
    ctx.beginPath();
    ctx.arc(W * 0.5, 64, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'italic 900 28px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VT', W * 0.5, 65);

    const letters = ['C', 'O', 'U', 'T', 'U', 'R', 'E'];
    ctx.font = '900 58px Georgia, "Times New Roman", serif';
    letters.forEach((ch, idx) => {
      const y = 148 + idx * 78;
      ctx.shadowColor = idx % 2 === 0 ? '#f472b6' : '#fbbf24';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#fffbeb';
      ctx.fillText(ch, W * 0.5, y);
      if (idx < letters.length - 1) {
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#fbbf24';
        ctx.save();
        ctx.translate(W * 0.5, y + 39);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();
      }
    });

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#f9a8d4';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillText('◆ 50% OFF ◆', W * 0.5, H - 46);
  } else if (kind === 'lookbook_sunset') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#3b0764');
    bg.addColorStop(0.45, '#db2777');
    bg.addColorStop(1, '#f59e0b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Sun behind fashion model
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.44, 138, 0, Math.PI * 2);
    ctx.fill();

    // Stylized high-fashion silhouette in white tailored blazer & coral collar
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.28, 32, 0, Math.PI * 2);
    ctx.fill();
    // Stylized oversized shades bar
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(W * 0.5 - 22, H * 0.27, 44, 9);
    // White tailored suit shoulders
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(W * 0.3, H * 0.72);
    ctx.lineTo(W * 0.34, H * 0.38);
    ctx.lineTo(W * 0.66, H * 0.38);
    ctx.lineTo(W * 0.7, H * 0.72);
    ctx.closePath();
    ctx.fill();
    // Coral V lapel shirt
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.moveTo(W * 0.44, H * 0.38);
    ctx.lineTo(W * 0.56, H * 0.38);
    ctx.lineTo(W * 0.5, H * 0.56);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(20, 8, 33, 0.86)';
    ctx.fillRect(0, H * 0.74, W, H * 0.26);
    drawGoldFiligreeFrame(12);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'italic 900 38px Georgia, serif';
    ctx.fillText("RESORT '86", W * 0.5, H * 0.83);
    ctx.fillStyle = '#f9a8d4';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('OCEAN STRIP LINEN EDITION  •  $90', W * 0.5, H * 0.91);
  } else if (kind === 'lookbook_midnight') {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#090517');
    bg.addColorStop(0.55, '#1e1b4b');
    bg.addColorStop(1, '#4c1d95');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    drawDecoSunburst(W * 0.5, H * 0.4, 210, 18, 'rgba(56, 189, 248, 0.2)');

    // Moto leather jacket silhouette with ice collar & chrome zip
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(W * 0.27, H * 0.72);
    ctx.lineTo(W * 0.33, H * 0.34);
    ctx.lineTo(W * 0.67, H * 0.34);
    ctx.lineTo(W * 0.73, H * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Crisp white tee V & chrome diagonal zip
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(W * 0.43, H * 0.34);
    ctx.lineTo(W * 0.57, H * 0.34);
    ctx.lineTo(W * 0.5, H * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(W * 0.54, H * 0.36);
    ctx.lineTo(W * 0.54, H * 0.7);
    ctx.stroke();

    ctx.fillStyle = 'rgba(10, 6, 24, 0.88)';
    ctx.fillRect(0, H * 0.74, W, H * 0.26);
    drawGoldFiligreeFrame(12);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'italic 900 36px Georgia, serif';
    ctx.fillText('MIDNIGHT VELOCITY', W * 0.5, H * 0.83);
    ctx.fillStyle = '#67e8f9';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('MOTO LEATHER & SILK  •  FROM $70', W * 0.5, H * 0.91);
  } else if (kind === 'lookbook_eyewear') {
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.38, 20, W * 0.5, H * 0.38, W * 0.72);
    bg.addColorStop(0, '#fef3c7');
    bg.addColorStop(0.55, '#d97706');
    bg.addColorStop(1, '#3b0a45');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    drawDecoSunburst(W * 0.5, H * 0.4, 240, 24, 'rgba(255, 255, 255, 0.22)');

    // Oversized Gold Aviator Sunglasses Illustration
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(W * 0.24, H * 0.35);
    ctx.lineTo(W * 0.76, H * 0.35);
    ctx.stroke();

    for (const lx of [W * 0.36, W * 0.64]) {
      const lensG = ctx.createLinearGradient(lx, H * 0.34, lx, H * 0.56);
      lensG.addColorStop(0, '#1e1b4b');
      lensG.addColorStop(0.55, '#be185d');
      lensG.addColorStop(1, '#f59e0b');
      ctx.fillStyle = lensG;
      ctx.beginPath();
      ctx.roundRect(lx - 72, H * 0.35, 144, 112, [18, 18, 48, 48]);
      ctx.fill();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 6;
      ctx.stroke();
      // Diagonal glint highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(lx - 42, H * 0.42);
      ctx.lineTo(lx + 10, H * 0.38);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(26, 9, 46, 0.9)';
    ctx.fillRect(0, H * 0.74, W, H * 0.26);
    drawGoldFiligreeFrame(12);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'italic 900 36px Georgia, serif';
    ctx.fillText('SOLARIS OPTICS', W * 0.5, H * 0.83);
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 18px "Segoe UI", sans-serif';
    ctx.fillText('POLARIZED DESIGNER SHADES  •  $32', W * 0.5, H * 0.91);
  } else if (kind === 'brand_crest') {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1b092c');
    bg.addColorStop(0.5, '#3b0a45');
    bg.addColorStop(1, '#1b092c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Art Deco diamond lattice background
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.lineWidth = 2;
    for (let x = -H; x < W + H; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + H, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    drawGoldFiligreeFrame(10);

    // Center illuminated VT crest
    ctx.fillStyle = '#240b36';
    ctx.beginPath();
    ctx.arc(W * 0.5, H * 0.34, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'italic 900 44px Georgia, serif';
    ctx.fillText('VT', W * 0.5, H * 0.34);

    ctx.shadowColor = '#f472b6';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'italic 900 46px Georgia, serif';
    ctx.fillText('VICE THREADS ATELIER', W * 0.5, H * 0.68, W - 90);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde68a';
    ctx.font = '700 20px "Segoe UI", sans-serif';
    ctx.fillText('BESPOKE TAILORING  •  EYEWEAR  •  50% OFF SALE', W * 0.5, H * 0.85, W - 90);
  } else if (kind === 'exit_arch' || kind === 'threshold_runner') {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#1b092c');
    bg.addColorStop(0.5, '#4a154b');
    bg.addColorStop(1, '#1b092c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2;
    ctx.strokeRect(13, 13, W - 26, H - 26);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'italic 900 34px Georgia, serif';
    ctx.fillText(
      kind === 'exit_arch' ? 'EXIT TO OCEAN STRIP  ➜' : 'VICE THREADS  •  COUTURE',
      W * 0.5,
      H * 0.4,
      W - 44,
    );
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText(
      kind === 'exit_arch'
        ? 'DESIGNER STYLES • FITTING SALON'
        : '★  ENTER — 50% OFF DESIGNER FITS & $32 SHADES  ★',
      W * 0.5,
      H * 0.74,
      W - 40,
    );
  } else {
    // runway_floor — champagne veined white marble with inlaid brass Art Deco trim
    ctx.fillStyle = '#f5efe6';
    ctx.fillRect(0, 0, W, H);

    // Delicate champagne & dove-grey diagonal marble veining
    ctx.strokeStyle = 'rgba(180, 155, 128, 0.26)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 88) % W, 0);
      ctx.bezierCurveTo(
        ((i * 88 + 90) % W),
        H * 0.35,
        ((i * 88 + 20) % W),
        H * 0.65,
        ((i * 88 + 140) % W),
        H,
      );
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(217, 179, 114, 0.22)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i * 96) % H);
      ctx.bezierCurveTo(W * 0.35, (i * 96 + 40) % H, W * 0.7, (i * 96 - 30 + H) % H, W, (i * 96 + 52) % H);
      ctx.stroke();
    }

    // Fine inlaid brushed-brass geometric grid & corner diamonds
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);
    ctx.beginPath();
    ctx.moveTo(W * 0.5, 24);
    ctx.lineTo(W - 24, H * 0.5);
    ctx.lineTo(W * 0.5, H - 24);
    ctx.lineTo(24, H * 0.5);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (kind === 'runway_floor') {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 3);
  }
  boutiqueArtCache.set(cacheKey, tex);
  return tex;
}

const shopCanopyTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates an inviting custom illustrated canopy fascia badge above shop doorways
 * (replaces generic dark `OPEN • ENTER` strips on Diners, Bodegas, Gun Shops & Boutiques).
 */
export function createShopDoorCanopyTexture(
  label: string,
  accentColor: string,
  theme: 'diner' | 'bodega' | 'gun_shop' | 'boutique' = 'bodega',
): THREE.CanvasTexture {
  const key = `${theme}|${label}|${accentColor}`;
  const cached = shopCanopyTexCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  if (theme === 'diner') {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0f766e');
    grad.addColorStop(0.5, '#115e59');
    grad.addColorStop(1, '#134e4a');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(4, 4, W - 8, H - 8, 18);
    ctx.fill();

    // Brushed chrome double border & atomic starburst flanks
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(6, 6, W - 12, H - 12, 16);
    ctx.stroke();
    ctx.strokeStyle = '#fb7185';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(16, 16, W - 32, H - 32);

    for (const sx of [48, W - 48]) {
      ctx.save();
      ctx.translate(sx, H * 0.5);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? 16 : 9;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#fb7185';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'italic 900 32px Georgia, serif';
    ctx.fillText(label.toUpperCase(), W * 0.5, H * 0.39, W - 140);
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fde047';
    ctx.font = '800 17px "Segoe UI", sans-serif';
    ctx.fillText('★  OPEN 24H  •  BOOTHS & COFFEE  ★', W * 0.5, H * 0.74, W - 120);
  } else if (theme === 'gun_shop') {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#18181b');
    grad.addColorStop(0.5, '#3f1018');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, W - 12, H - 12);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, W - 28, H - 28);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 34px Impact, "Arial Black", sans-serif';
    ctx.fillText(label.toUpperCase(), W * 0.5, H * 0.38, W - 70);
    ctx.fillStyle = '#facc15';
    ctx.font = '800 16px monospace';
    ctx.fillText('◈  ARMORY OPEN  •  AMMO & ARMOR  ◈', W * 0.5, H * 0.73, W - 64);
  } else if (theme === 'boutique') {
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#1b092c');
    grad.addColorStop(0.5, '#4a154b');
    grad.addColorStop(1, '#1b092c');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(4, 4, W - 8, H - 8, 16);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fffbeb';
    ctx.font = 'italic 900 32px Georgia, serif';
    ctx.fillText(label.toUpperCase(), W * 0.5, H * 0.38, W - 64);
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText('◆  ENTER BOUTIQUE  •  50% OFF  ◆', W * 0.5, H * 0.74, W - 64);
  } else {
    // bodega — heritage cream & awnings stripes
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.roundRect(4, 4, W - 8, H - 8, 16);
    ctx.fill();
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(14, 12, W - 28, 10);
    ctx.fillStyle = '#15803d';
    ctx.fillRect(14, H - 22, W - 28, 10);
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.roundRect(6, 6, W - 12, H - 12, 14);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7f1d1d';
    ctx.font = '900 32px Georgia, serif';
    ctx.fillText(label.toUpperCase(), W * 0.5, H * 0.42, W - 64);
    ctx.fillStyle = '#14532d';
    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillText('★  OPEN 24H  •  FRESH DELI & DRINKS  ★', W * 0.5, H * 0.72, W - 64);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  shopCanopyTexCache.set(key, tex);
  return tex;
}

const shopBladeTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates a tall projecting vertical Googie / Art Deco neon roadside blade sign
 * for Diners, Corner Bodegas, and Gun Shops so interactive doors stand out down the street.
 */
export function createShopVerticalBladeTexture(
  text: string,
  primaryColor: string,
  accentColor: string,
  subText: string,
): THREE.CanvasTexture {
  const key = `${text}|${primaryColor}|${accentColor}|${subText}`;
  const cached = shopBladeTexCache.get(key);
  if (cached) return cached;

  const W = 192;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#090f20');
  grad.addColorStop(0.5, primaryColor);
  grad.addColorStop(1, '#090f20');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(6, 6, W - 12, H - 12, 22);
  ctx.fill();

  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(8, 8, W - 16, H - 16, 20);
  ctx.stroke();

  ctx.strokeStyle = '#fffbeb';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(18, 18, W - 36, H - 36, 14);
  ctx.stroke();

  // Top starburst / arrow emblem
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(W * 0.5, 48, 14, 0, Math.PI * 2);
  ctx.fill();

  const chars = text.toUpperCase().replace(/\s+/g, '').slice(0, 6).split('');
  const stepY = chars.length > 0 ? Math.min(62, 315 / chars.length) : 60;
  const startY = 104 + (315 - stepY * Math.max(0, chars.length - 1)) * 0.5;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 54px Impact, "Arial Black", sans-serif';
  chars.forEach((ch, idx) => {
    const y = startY + idx * stepY;
    ctx.shadowColor = accentColor;
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(ch, W * 0.5, y);
  });

  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fde047';
  ctx.font = '900 22px "Segoe UI", sans-serif';
  ctx.fillText(subText.toUpperCase(), W * 0.5, H - 46, W - 34);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  shopBladeTexCache.set(key, tex);
  return tex;
}

const containerTexCache = new Map<string, THREE.CanvasTexture>();

/**
 * Generates corrugated steel intermodal shipping container textures with bold freight
 * line stencils (`BOHR BAY FREIGHT`, `PORT MARINA`, `VICE CARGO`, etc.) and ISO serial markings.
 */
export function createShippingContainerTexture(
  brand: string,
  baseColor: string,
  serial: string,
): THREE.CanvasTexture {
  const key = `${brand}|${baseColor}|${serial}`;
  const cached = containerTexCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, W, H);

  // Corrugated vertical steel flutes
  for (let x = 18; x < W - 18; x += 14) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.fillRect(x, 12, 5, H - 24);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(x + 5, 12, 3, H - 24);
  }

  // Heavy top & bottom structural steel rails + corner post frames
  ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillRect(0, H - 16, W, 16);
  ctx.fillRect(0, 0, 18, H);
  ctx.fillRect(W - 18, 0, 18, H);

  // Subtle weathered cargo scuffing near bottom rail
  const scuff = ctx.createLinearGradient(0, H - 56, 0, H);
  scuff.addColorStop(0, 'rgba(20, 14, 10, 0)');
  scuff.addColorStop(1, 'rgba(38, 22, 14, 0.38)');
  ctx.fillStyle = scuff;
  ctx.fillRect(0, H - 56, W, 56);

  // Contrast placard band behind bold shipping-line typography
  ctx.fillStyle = 'rgba(9, 14, 26, 0.66)';
  ctx.fillRect(36, 74, W - 150, 96);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 74, W - 150, 96);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 38px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(brand.toUpperCase(), 52, 112, W - 184);

  ctx.fillStyle = '#fde047';
  ctx.font = '800 17px monospace';
  ctx.fillText('MARITIME INTERMODAL  •  40FT HC', 52, 148, W - 184);

  // Right-hand ISO container number & hazmat/weight specs block
  ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
  ctx.font = '900 16px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(serial.toUpperCase(), W - 30, 44);
  ctx.font = '700 12px monospace';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.fillText('MAX GR  32,500 KG', W - 30, 68);
  ctx.fillText('TARE     3,900 KG', W - 30, 84);
  ctx.fillText('CU.CAP  76.4 CU.M', W - 30, 100);

  // Corner twist-lock hazard stripes
  ctx.fillStyle = '#facc15';
  ctx.fillRect(W - 44, H - 36, 22, 14);
  ctx.fillStyle = '#111827';
  ctx.fillRect(W - 38, H - 36, 5, 14);
  ctx.fillRect(W - 28, H - 36, 5, 14);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  containerTexCache.set(key, tex);
  return tex;
}


function drawCanvasFootball(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  tilt = -0.25,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.fillStyle = '#7c2d12';
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  for (const sx of [-rx * 0.56, rx * 0.56]) {
    ctx.beginPath();
    ctx.moveTo(sx, -ry * 0.65);
    ctx.lineTo(sx, ry * 0.65);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-rx * 0.32, 0);
  ctx.lineTo(rx * 0.32, 0);
  ctx.stroke();
  for (let lx = -rx * 0.24; lx <= rx * 0.24; lx += rx * 0.16) {
    ctx.beginPath();
    ctx.moveTo(lx, -ry * 0.26);
    ctx.lineTo(lx, ry * 0.26);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCanvasBeerMug(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(18, 2, 11, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.stroke();
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.fillRect(-16, -16, 34, 42);
  ctx.strokeRect(-16, -16, 34, 42);
  ctx.fillStyle = '#fefce8';
  for (const [fx, fy, fr] of [
    [-10, -18, 9],
    [1, -22, 11],
    [12, -18, 9],
    [-4, -13, 8],
    [8, -12, 8],
  ]) {
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCanvasBratBun(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.rotate(-0.18);
  ctx.fillStyle = '#eab308';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(0, 4, 34, 15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath();
  ctx.roundRect(-36, -10, 72, 18, 9);
  ctx.fill();
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  for (let gx = -24; gx <= 24; gx += 12) {
    ctx.beginPath();
    ctx.moveTo(gx, -8);
    ctx.lineTo(gx + 5, 6);
    ctx.stroke();
  }
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-26, -2);
  for (let x = -22; x <= 26; x += 8) {
    ctx.lineTo(x, x % 16 === 0 ? -7 : 3);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 3;
  for (const sx of [-12, 6, 20]) {
    ctx.beginPath();
    ctx.moveTo(sx, -16);
    ctx.quadraticCurveTo(sx - 6, -26, sx + 3, -34);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCanvasCurdsBasket(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-34, 2);
  ctx.lineTo(34, 2);
  ctx.lineTo(24, 26);
  ctx.lineTo(-24, 26);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  for (let x = -22; x <= 14; x += 14) {
    ctx.fillRect(x, 6, 7, 7);
    ctx.fillRect(x + 7, 15, 7, 7);
  }
  const curds: Array<[number, number, number]> = [
    [-18, -4, 8],
    [-4, -6, 9],
    [10, -5, 8],
    [22, -2, 7],
    [-11, -14, 8],
    [3, -16, 9],
    [16, -13, 7],
  ];
  for (const [bx, by, br] of curds) {
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** Championship enameled Stadium Marquee banner (forest green, gold trim, marquee bulbs & footballs — zero black rectangle). */
export function createLambeauStadiumMarqueeTexture(): THREE.CanvasTexture {
  const W = 1024;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0a361b');
  grad.addColorStop(0.5, '#155e30');
  grad.addColorStop(1, '#0b3d1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = 'rgba(250, 204, 21, 0.06)';
  for (let x = -H; x < W + H; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 22, 0);
    ctx.lineTo(x - 60, H);
    ctx.lineTo(x - 82, H);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 3;
  ctx.strokeRect(22, 22, W - 44, H - 44);

  for (let bx = 40; bx <= W - 40; bx += 34) {
    for (const by of [14, H - 14]) {
      ctx.fillStyle = bx % 68 === 40 ? '#fef9c3' : '#facc15';
      ctx.beginPath();
      ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCanvasFootball(ctx, 108, H * 0.54, 48, 28, -0.22);
  drawCanvasFootball(ctx, W - 108, H * 0.54, 48, 28, 0.22);

  ctx.fillStyle = '#fde047';
  ctx.font = '900 26px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EST. 1957  •  TITLETOWN NORTH  •  GREEN & GOLD', W / 2, 54);

  ctx.font = '900 72px Impact, "Arial Black", sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#062814';
  ctx.strokeText('LAMBEAU NORTH STADIUM', W / 2, 148, 690);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ca8a04';
  ctx.strokeText('LAMBEAU NORTH STADIUM', W / 2, 145, 690);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('LAMBEAU NORTH STADIUM', W / 2, 145, 690);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(190, H - 50, W - 380, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Green & gold enameled overhead highway/gate banner (zero black background). */
export function createLambeauGateBannerTexture(text: string): THREE.CanvasTexture {
  const W = 1024;
  const H = 192;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#166534');
  grad.addColorStop(0.5, '#14532d');
  grad.addColorStop(1, '#0f3f22');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillRect(0, H - 16, W, 16);
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 22, W - 28, H - 44);

  drawCanvasFootball(ctx, 84, H / 2, 34, 20, -0.2);
  drawCanvasFootball(ctx, W - 84, H / 2, 34, 20, 0.2);

  ctx.font = '900 54px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 8;
  ctx.strokeText(text, W / 2, H / 2 + 2, 740);
  ctx.fillStyle = '#fef9c3';
  ctx.fillText(text, W / 2, H / 2 + 2, 740);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Illustrated wooden/checkered tailgate & food-stall sign matching what's on sale (zero black rectangle). */
export function createTailgateFoodSignTexture(
  title: string,
  subtitle: string,
  theme: 'brats' | 'curds' | 'menu' | 'tacos' | 'kebabs' | 'burgers' | 'produce',
): THREE.CanvasTexture {
  const W = 768;
  const H = 224;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  const isLightBoard = theme === 'curds' || theme === 'menu' || theme === 'produce';
  const bgTop =
    theme === 'curds'
      ? '#fef3c7'
      : theme === 'menu'
        ? '#ecfdf5'
        : theme === 'produce'
          ? '#fef9c3'
          : theme === 'tacos'
            ? '#9a3412'
            : theme === 'kebabs'
              ? '#0f766e'
              : '#7c3f1d';
  const bgBot =
    theme === 'curds'
      ? '#fde68a'
      : theme === 'menu'
        ? '#d1fae5'
        : theme === 'produce'
          ? '#fde047'
          : theme === 'tacos'
            ? '#7c2d12'
            : theme === 'kebabs'
              ? '#115e59'
              : '#5c2d14';

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(1, bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (!isLightBoard) {
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.lineWidth = 3;
    for (const py of [56, 112, 168]) {
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(W, py);
      ctx.stroke();
    }
  }

  const tileW = 24;
  for (let x = 0; x < W; x += tileW) {
    const even = Math.floor(x / tileW) % 2 === 0;
    const c1 = theme === 'menu' ? '#15803d' : theme === 'produce' ? '#16a34a' : '#dc2626';
    const c2 = theme === 'menu' ? '#facc15' : '#fef9c3';
    ctx.fillStyle = even ? c1 : c2;
    ctx.fillRect(x, 0, tileW, 16);
    ctx.fillStyle = even ? c2 : c1;
    ctx.fillRect(x, H - 16, tileW, 16);
  }

  ctx.strokeStyle = isLightBoard ? '#14532d' : '#facc15';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 22, W - 20, H - 44);

  if (theme === 'brats') {
    drawCanvasBratBun(ctx, 84, H * 0.52, 1.05);
    drawCanvasBeerMug(ctx, W - 82, H * 0.54, 1.08);
  } else if (theme === 'curds') {
    drawCanvasCurdsBasket(ctx, 84, H * 0.54, 1.05);
    drawCanvasBeerMug(ctx, W - 82, H * 0.54, 1.05);
  } else if (theme === 'menu') {
    drawCanvasBratBun(ctx, 76, H * 0.52, 0.85);
    drawCanvasCurdsBasket(ctx, W - 76, H * 0.54, 0.85);
  } else if (theme === 'tacos') {
    ctx.save();
    ctx.translate(82, H * 0.56);
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.arc(0, -8, 28, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(-8, -12, 9, 0, Math.PI * 2);
    ctx.arc(10, -10, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 14, 34, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    drawCanvasBeerMug(ctx, W - 80, H * 0.54, 0.95);
  } else if (theme === 'kebabs') {
    ctx.save();
    ctx.translate(82, H * 0.52);
    ctx.rotate(-0.35);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-42, 0);
    ctx.lineTo(42, 0);
    ctx.stroke();
    const bits: Array<[number, string]> = [
      [-24, '#7c2d12'],
      [-10, '#ef4444'],
      [4, '#7c2d12'],
      [18, '#22c55e'],
      [30, '#facc15'],
    ];
    for (const [bx, col] of bits) {
      ctx.fillStyle = col;
      ctx.fillRect(bx - 5, -9, 11, 18);
    }
    ctx.restore();
    drawCanvasBeerMug(ctx, W - 80, H * 0.54, 0.95);
  } else if (theme === 'produce') {
    for (const [fx, fy, fr, col] of [
      [62, H * 0.58, 16, '#ef4444'],
      [88, H * 0.56, 17, '#f97316'],
      [108, H * 0.62, 14, '#22c55e'],
      [W - 108, H * 0.6, 15, '#eab308'],
      [W - 84, H * 0.54, 17, '#ef4444'],
      [W - 60, H * 0.6, 15, '#16a34a'],
    ] as Array<[number, number, number, string]>) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.save();
    ctx.translate(82, H * 0.52);
    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.ellipse(0, -10, 30, 14, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(-32, -8, 64, 5);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-29, -3, 58, 5);
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(-31, 2, 62, 11);
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(-28, 13, 56, 9);
    ctx.restore();
    drawCanvasCurdsBasket(ctx, W - 80, H * 0.54, 0.9);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 44px Impact, "Arial Black", sans-serif';
  if (isLightBoard) {
    ctx.fillStyle = '#14532d';
    ctx.fillText(title, W / 2, subtitle ? 92 : H / 2, 480);
  } else {
    ctx.strokeStyle = '#2d1607';
    ctx.lineWidth = 7;
    ctx.strokeText(title, W / 2, subtitle ? 90 : H / 2, 480);
    ctx.fillStyle = '#fef9c3';
    ctx.fillText(title, W / 2, subtitle ? 90 : H / 2, 480);
  }

  if (subtitle) {
    ctx.font = '900 23px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = isLightBoard ? '#b91c1c' : '#fde047';
    ctx.fillText(subtitle, W / 2, 152, 480);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Rounded wooden harbor archway sign for Oshkosh Marina Cove (transparent background). */
export function createOshkoshMarinaSignTexture(): THREE.CanvasTexture {
  const W = 512;
  const H = 176;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const grad = ctx.createLinearGradient(0, 10, 0, H - 10);
  grad.addColorStop(0, '#0f2942');
  grad.addColorStop(0.55, '#133554');
  grad.addColorStop(1, '#091b2e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(12, 14, W - 24, H - 28, 22);
  ctx.fill();

  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(22, 24, W - 44, H - 48, 15);
  ctx.stroke();

  ctx.save();
  ctx.translate(72, H * 0.5);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(0, -28, 7, 0, Math.PI * 2);
  ctx.moveTo(0, -21);
  ctx.lineTo(0, 26);
  ctx.moveTo(-16, -6);
  ctx.lineTo(16, -6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 4, 24, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 40px Georgia, serif';
  ctx.fillStyle = '#fef3c7';
  ctx.fillText('OSHKOSH MARINA', W * 0.56, 70, 355);

  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('BOAT SLIPS • BAIT & TACKLE • WINNEBAGO', W * 0.56, 118, 365);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Crisp tournament bristle dartboard face for tavern wall cabinets. */
export function createDartboardTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const cx = S / 2;
  const cy = S / 2;

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, S, S);

  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.arc(cx, cy, 120, 0, Math.PI * 2);
  ctx.fill();

  const nums = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  for (let i = 0; i < 20; i++) {
    const a0 = -Math.PI / 2 + ((i - 0.5) / 20) * Math.PI * 2;
    const a1 = -Math.PI / 2 + ((i + 0.5) / 20) * Math.PI * 2;
    const even = i % 2 === 0;

    // Outer double ring
    ctx.fillStyle = even ? '#dc2626' : '#16a34a';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 94, a0, a1);
    ctx.closePath();
    ctx.fill();

    // Outer single bed
    ctx.fillStyle = even ? '#111827' : '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 84, a0, a1);
    ctx.closePath();
    ctx.fill();

    // Treble ring
    ctx.fillStyle = even ? '#dc2626' : '#16a34a';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 56, a0, a1);
    ctx.closePath();
    ctx.fill();

    // Inner single bed
    ctx.fillStyle = even ? '#111827' : '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 46, a0, a1);
    ctx.closePath();
    ctx.fill();

    // Rim numbers
    const mid = (a0 + a1) * 0.5;
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(nums[i]), cx + Math.cos(mid) * 107, cy + Math.sin(mid) * 107);
  }

  // Wire spiders + double/inner bullseyes
  ctx.fillStyle = '#16a34a';
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Framed brushed-silver vintage pub mirror with gold filigree border & brewery typography. */
export function createPubMirrorTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const W = 256;
  const H = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const glassGrad = ctx.createLinearGradient(0, 0, W, H);
  glassGrad.addColorStop(0, '#64748b');
  glassGrad.addColorStop(0.32, '#cbd5e1');
  glassGrad.addColorStop(0.54, '#e2e8f0');
  glassGrad.addColorStop(0.76, '#94a3b8');
  glassGrad.addColorStop(1, '#475569');
  ctx.fillStyle = glassGrad;
  ctx.fillRect(0, 0, W, H);

  // Diagonal mirror sheen streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.beginPath();
  ctx.moveTo(28, 0);
  ctx.lineTo(78, 0);
  ctx.lineTo(192, H);
  ctx.lineTo(142, H);
  ctx.closePath();
  ctx.fill();

  // Ornate inner gold-leaf border
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 2;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1e293b';
  ctx.font = '900 22px Georgia, serif';
  ctx.fillText(title, W / 2, H * 0.42, W - 44);
  ctx.fillStyle = '#991b1b';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.fillText(subtitle, W / 2, H * 0.64, W - 44);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const bridgeFishMuralCache = new Map<number, THREE.CanvasTexture>();

/** Creates an illuminated panoramic concrete underpass mural of Wisconsin Walleye, Lake Sturgeon & Carp. */
export function createBridgeFishMuralTexture(variant = 0): THREE.CanvasTexture {
  const key = ((Math.floor(variant) % 3) + 3) % 3;
  const cached = bridgeFishMuralCache.get(key);
  if (cached) return cached;

  const W = 1024;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  const bgPalettes = [
    ['#0b253c', '#0e4d64', '#134e4a'],
    ['#0f1f3d', '#155e75', '#0e7490'],
    ['#0b2c35', '#0f5257', '#14532d'],
  ] as const;
  const pal = bgPalettes[key];

  // Layered underwater concrete mural backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, pal[0]);
  bg.addColorStop(0.55, pal[1]);
  bg.addColorStop(1, pal[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical concrete expansion seams & masonry speckle so it reads as painted pier art
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 3;
  for (let sx = 128; sx < W; sx += 128) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, H);
    ctx.stroke();
  }

  // Sunlit caustic beams angled down from top of water mural
  for (let r = 0; r < 6; r++) {
    const rx = 70 + r * 170 + key * 22;
    const beam = ctx.createLinearGradient(rx, 0, rx + 50, H * 0.72);
    beam.addColorStop(0, 'rgba(186, 230, 253, 0.2)');
    beam.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(rx, 0);
    ctx.lineTo(rx + 68, 0);
    ctx.lineTo(rx + 120, H * 0.78);
    ctx.lineTo(rx + 25, H * 0.78);
    ctx.closePath();
    ctx.fill();
  }

  // Flowing painted river currents
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.24)';
  ctx.lineWidth = 3;
  for (let row = 0; row < 4; row++) {
    const baseY = 44 + row * 46;
    ctx.beginPath();
    for (let px = 0; px <= W; px += 32) {
      const py = baseY + Math.sin(px * 0.015 + row * 1.3 + key) * 9;
      if (px === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Swaying aquatic river weeds along lower riverbanks
  for (let i = 0; i < 38; i++) {
    const wx = 14 + i * 27 + ((i * 7 + key * 5) % 11);
    const wh = 26 + ((i * 19 + key * 13) % 34);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(74, 222, 128, 0.55)' : 'rgba(22, 163, 74, 0.6)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(wx, H);
    ctx.quadraticCurveTo(wx + (i % 2 === 0 ? 12 : -10), H - wh * 0.55, wx + (i % 2 === 0 ? -5 : 7), H - wh);
    ctx.stroke();
  }

  // Framed top & bottom painted mural borders
  ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
  ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
  ctx.fillRect(0, H - 6, W, 6);

  // Rising pearl bubbles across the scene
  const bubbleClusters = [95, 295, 420, 625, 740, 945];
  for (const bx of bubbleClusters) {
    for (let k = 0; k < 4; k++) {
      const cy = 42 + k * 42 + (k % 2) * 8;
      const br = 3.2 + (k % 3) * 1.4;
      ctx.beginPath();
      ctx.arc(bx + (k % 2 ? 7 : -5), cy, br, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.36)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  const drawLabel = (text: string, x: number, y: number, accent: string): void => {
    ctx.font = '900 17px "Segoe UI", Arial, sans-serif';
    const tw = ctx.measureText(text).width + 26;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - tw * 0.5, y - 13, tw, 26, 8);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  };

  // --- 1. WALLEYE (Golden-olive predator with twin dorsal fins, glassy eye & white lower tail tip!) ---
  const drawWalleye = (cx: number, cy: number, flipX = 1): void => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flipX, 1);

    // Spiny front dorsal & soft rear dorsal + lower fins
    ctx.fillStyle = '#a16207';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-18, -26);
    ctx.lineTo(-10, -56);
    ctx.lineTo(18, -54);
    ctx.lineTo(36, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(42, -23);
    ctx.lineTo(52, -46);
    ctx.lineTo(74, -40);
    ctx.lineTo(78, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Forked caudal tail fin + signature bright white tip on bottom lobe
    ctx.beginPath();
    ctx.moveTo(86, -8);
    ctx.lineTo(128, -36);
    ctx.lineTo(114, 0);
    ctx.lineTo(128, 36);
    ctx.lineTo(86, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(116, 22);
    ctx.lineTo(128, 36);
    ctx.lineTo(106, 28);
    ctx.closePath();
    ctx.fill();

    // Pectoral & anal fins
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(42, 20);
    ctx.lineTo(66, 42);
    ctx.lineTo(76, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sleek torpedo body
    const bodyGrad = ctx.createLinearGradient(0, -34, 0, 32);
    bodyGrad.addColorStop(0, '#3f6212');
    bodyGrad.addColorStop(0.45, '#ca8a04');
    bodyGrad.addColorStop(0.78, '#fde047');
    bodyGrad.addColorStop(1, '#fef9c3');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-104, 2);
    ctx.quadraticCurveTo(-52, -36, 24, -26);
    ctx.quadraticCurveTo(68, -20, 92, -7);
    ctx.lineTo(92, 9);
    ctx.quadraticCurveTo(58, 28, -10, 28);
    ctx.quadraticCurveTo(-68, 28, -104, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dark vertical saddle bars along upper flank
    ctx.fillStyle = 'rgba(20, 83, 45, 0.55)';
    for (const bx of [-42, -16, 10, 38, 62]) {
      ctx.beginPath();
      ctx.ellipse(bx, -10, 8, 16, 0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gill curve & pectoral fin
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(-62, 3, 18, -0.7, 0.9);
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.ellipse(-44, 14, 15, 7, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Characteristic large glassy silver/white walleye eye!
    ctx.beginPath();
    ctx.arc(-80, -4, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-79, -4, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = '#94a3b8';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-82, -7, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();
  };

  // --- 2. LAKE STURGEON (Prehistoric slate armored hero with upturned snout, barbels, bony scutes & shark tail!) ---
  const drawSturgeon = (cx: number, cy: number, flipX = 1): void => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flipX, 1);

    // Sweeping asymmetrical heterocercal tail + rear dorsal & ventral fins
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(106, -6);
    ctx.quadraticCurveTo(148, -28, 174, -54);
    ctx.lineTo(144, -2);
    ctx.lineTo(154, 24);
    ctx.lineTo(108, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Far-back single dorsal fin
    ctx.beginPath();
    ctx.moveTo(56, -20);
    ctx.lineTo(74, -44);
    ctx.lineTo(94, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pelvic & anal fins
    ctx.beginPath();
    ctx.moveTo(64, 14);
    ctx.lineTo(80, 36);
    ctx.lineTo(92, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hanging sensory barbels beneath pointed shovel snout
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.6;
    for (const bx of [-136, -126, -116, -108]) {
      ctx.beginPath();
      ctx.moveTo(bx, 11);
      ctx.quadraticCurveTo(bx - 4, 26, bx + 2, 34);
      ctx.stroke();
    }

    // Elongated armored body with distinct slightly upturned shovel snout
    const sGrad = ctx.createLinearGradient(0, -30, 0, 28);
    sGrad.addColorStop(0, '#334155');
    sGrad.addColorStop(0.55, '#64748b');
    sGrad.addColorStop(0.84, '#cbd5e1');
    sGrad.addColorStop(1, '#f1f5f9');
    ctx.fillStyle = sGrad;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-162, -3);
    ctx.quadraticCurveTo(-132, -16, -92, -22);
    ctx.quadraticCurveTo(-18, -32, 62, -22);
    ctx.lineTo(116, -7);
    ctx.lineTo(116, 8);
    ctx.quadraticCurveTo(42, 22, -48, 22);
    ctx.quadraticCurveTo(-108, 20, -138, 12);
    ctx.lineTo(-162, -3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dorsal bony diamond scutes (prehistoric ridge armor plates!)
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.6;
    for (const sx of [-78, -54, -30, -6, 18, 42]) {
      ctx.beginPath();
      ctx.moveTo(sx - 8, -24);
      ctx.lineTo(sx, -34);
      ctx.lineTo(sx + 8, -24);
      ctx.lineTo(sx, -18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Lateral flank diamond bony scutes row
    for (let i = 0; i < 9; i++) {
      const lx = -72 + i * 21;
      const ly = -2 + Math.sin(i * 0.25) * 3;
      ctx.beginPath();
      ctx.moveTo(lx - 7, ly);
      ctx.lineTo(lx, ly - 6);
      ctx.lineTo(lx + 7, ly);
      ctx.lineTo(lx, ly + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Swept pectoral wing fin & gill curve
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(-88, 12);
    ctx.quadraticCurveTo(-68, 42, -36, 36);
    ctx.quadraticCurveTo(-50, 14, -68, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Small amber sturgeon eye
    ctx.beginPath();
    ctx.arc(-118, -5, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-118, -5, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    ctx.restore();
  };

  // --- 3. COMMON CARP (Deep bronze-gold heavy body, bold scale lattice, orange fins & barbels!) ---
  const drawCarp = (cx: number, cy: number, flipX = 1): void => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flipX, 1);

    // Long flowing dorsal fin & broad copper-orange caudal tail
    ctx.fillStyle = '#c2410c';
    ctx.strokeStyle = '#27170b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-26, -34);
    ctx.lineTo(-10, -58);
    ctx.quadraticCurveTo(34, -52, 62, -38);
    ctx.lineTo(66, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(80, -10);
    ctx.lineTo(122, -38);
    ctx.quadraticCurveTo(106, 0, 122, 38);
    ctx.lineTo(80, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Orange pelvic & anal fins
    ctx.beginPath();
    ctx.moveTo(-24, 34);
    ctx.lineTo(-4, 52);
    ctx.lineTo(14, 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(38, 24);
    ctx.lineTo(64, 46);
    ctx.lineTo(72, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fleshy carp whisker barbels at mouth
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-98, 8);
    ctx.quadraticCurveTo(-110, 22, -98, 28);
    ctx.moveTo(-92, 12);
    ctx.quadraticCurveTo(-102, 24, -90, 30);
    ctx.stroke();

    // Deep arched bronze-gold body
    const cGrad = ctx.createLinearGradient(0, -40, 0, 40);
    cGrad.addColorStop(0, '#78350f');
    cGrad.addColorStop(0.35, '#d97706');
    cGrad.addColorStop(0.7, '#f59e0b');
    cGrad.addColorStop(1, '#fef3c7');
    ctx.fillStyle = cGrad;
    ctx.strokeStyle = '#27170b';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-102, 4);
    ctx.quadraticCurveTo(-56, -44, 16, -36);
    ctx.quadraticCurveTo(64, -28, 86, -10);
    ctx.lineTo(86, 12);
    ctx.quadraticCurveTo(46, 38, -20, 38);
    ctx.quadraticCurveTo(-70, 36, -102, 4);
    ctx.closePath();
    ctx.fill();

    // Clip to body and paint bold carp scale arcs!
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.55)';
    ctx.lineWidth = 1.6;
    for (let sx = -52; sx <= 78; sx += 14) {
      const rowOff = (Math.floor(sx / 14) % 2) * 7;
      for (let sy = -36 + rowOff; sy <= 36; sy += 14) {
        ctx.beginPath();
        ctx.arc(sx, sy, 8.5, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Re-stroke bold outer silhouette
    ctx.strokeStyle = '#27170b';
    ctx.lineWidth = 2.8;
    ctx.stroke();

    // Gill plate & bronze-orange pectoral fin
    ctx.beginPath();
    ctx.arc(-58, 4, 21, -0.75, 0.9);
    ctx.stroke();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.ellipse(-42, 18, 16, 9, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Warm golden carp eye
    ctx.beginPath();
    ctx.arc(-78, -6, 7.2, 0, Math.PI * 2);
    ctx.fillStyle = '#fde047';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-79, -6, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    ctx.restore();
  };

  drawWalleye(175, 118, key === 2 ? -1 : 1);
  drawSturgeon(512, 116, key === 1 ? -1 : 1);
  drawCarp(845, 120, key === 0 ? -1 : 1);

  drawLabel('WALLEYE', 175, 214, '#fde047');
  drawLabel('LAKE STURGEON', 512, 214, '#38bdf8');
  drawLabel('CARP', 845, 214, '#fb923c');

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  bridgeFishMuralCache.set(key, tex);
  return tex;
}
