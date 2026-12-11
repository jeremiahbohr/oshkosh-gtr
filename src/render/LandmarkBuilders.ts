/**
 * LandmarkBuilders — Handcrafted 3D singular landmarks for Leonida Bay.
 *
 * Builds:
 * - Prominent Vault Plaza Water Fountain (multi-tier limestone basin, glowing cyan water, spout)
 * - Enterable Neon Mart Grocery Store (open glass double-doors, lit interior produce & drink aisles,
 *   checkout counter, illuminated storefront awning, and marked paved parking lot)
 * - Closed-Off Street Market (striped food/farmers' market stalls, fruit crates, warm string lights)
 * - Winding Southwest Cypress River & 3 elevated concrete/neon bridges
 * - Central City Park (lush lawn, winding path, duck pond & gazebo)
 * - Ocean Strip Wooden Pier, beach umbrellas, lifeguard towers, Marina containers/cranes & pools
 * - Uniformed Neon PD Officers (navy uniform, cap, glowing cyan badge)
 */

import * as THREE from 'three';
import type { GroceryShellSpec } from '../engine/CityBlueprints';
import { type CityMap, ELEVATED_BRIDGE_DECK_Y } from '../engine/CityMap';
import {
  LAMBEAU_APPROACH,
  LAMBEAU_CORNHOLE_COURTS,
  LAMBEAU_ENCLAVE,
  LAMBEAU_PARKING_STALLS,
  LAMBEAU_RV_SLOTS,
  LAMBEAU_TAILGATE_PARTIES,
} from '../engine/LambeauBlueprint';
import type {
  BeachProp,
  BridgeZone,
  DynamicPropEntity,
  GasStationSpec,
  MarketStall,
  ParkingLotSpec,
  ParkZone,
  PierSpec,
  ResidentialPool,
  WaterFountainSpec,
} from '../shared/types';
import type { AssetRegistry } from './AssetRegistry';
import { buildTier3Character, type CharacterVisual } from './MeshBuilders';
import {
  type CityTexturePack,
  createBridgeFishMuralTexture,
  createGasPylonTexture,
  createLambeauGateBannerTexture,
  createLambeauStadiumMarqueeTexture,
  createNeonSignTexture,
  createOshkoshMarinaSignTexture,
  createShippingContainerTexture,
  createStopSignTexture,
  createTailgateFoodSignTexture,
  createWallPaintedSignTexture,
} from './ProceduralTextures';

/**
 * Builds a double-faced sign board using back-to-back `THREE.FrontSide` planes so lettering
 * ALWAYS reads forwards left-to-right from BOTH sides — never mirrored!
 */
function createDoubleFacedSign(
  tex: THREE.CanvasTexture,
  width: number,
  height: number,
  transparent = false,
): THREE.Group {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent, side: THREE.FrontSide });
  const geo = new THREE.PlaneGeometry(width, height);
  const front = new THREE.Mesh(geo, mat);
  front.position.z = 0.25;
  const back = new THREE.Mesh(geo, mat);
  back.position.z = -0.25;
  back.rotation.y = Math.PI;
  grp.add(front, back);
  return grp;
}

/**
 * Grand landscaped Vault Plaza Water Fountain (eliminates bare concrete void with mosaic tiles,
 * 4 lush landscaped planters, plaza lamps, and a prominent 68u-tall 3-tier fountain with 8 arched jets!).
 */
export function buildVaultWaterFountain(
  fountain: WaterFountainSpec,
  textures?: CityTexturePack,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(fountain.x, 0, fountain.y);

  const stoneMat = new THREE.MeshStandardMaterial({
    color: '#e5dfd4',
    map: textures?.limestoneMap,
    bumpMap: textures?.limestoneBump,
    bumpScale: 0.8,
    roughness: 0.58,
    metalness: 0.08,
  });
  const warmStoneMat = new THREE.MeshStandardMaterial({
    color: '#cfc7b8',
    map: textures?.limestoneMap,
    bumpMap: textures?.limestoneBump,
    bumpScale: 0.7,
    roughness: 0.65,
  });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: '#0e7490',
    emissive: '#0891b2',
    emissiveIntensity: 0.28,
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
    transparent: true,
    opacity: 0.88,
  });
  const cyanNeonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8').multiplyScalar(1.35),
  });
  const pinkNeonMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#f59e0b').multiplyScalar(1.25),
  });

  // 1. Tier 4 natural weathered limestone civic plaza deck (no legacy purple concrete!)
  const outerPlaza = new THREE.Mesh(
    new THREE.CircleGeometry(fountain.outerRadius + 185, 48),
    new THREE.MeshStandardMaterial({
      color: '#aba498',
      map: textures?.limestoneMap,
      bumpMap: textures?.limestoneBump,
      bumpScale: 0.65,
      roughness: 0.78,
    }),
  );
  outerPlaza.rotation.x = -Math.PI / 2;
  outerPlaza.position.y = 0.24;
  outerPlaza.receiveShadow = true;

  const innerPlazaRing = new THREE.Mesh(
    new THREE.RingGeometry(fountain.outerRadius + 6, fountain.outerRadius + 78, 48),
    new THREE.MeshStandardMaterial({
      color: '#c9c1b2',
      map: textures?.sidewalkMap,
      bumpMap: textures?.sidewalkBump,
      bumpScale: 0.5,
      roughness: 0.72,
    }),
  );
  innerPlazaRing.rotation.x = -Math.PI / 2;
  innerPlazaRing.position.y = 0.29;
  innerPlazaRing.receiveShadow = true;

  // Radial travertine walkway spokes extending out toward the 4 avenues
  const spokeMat = new THREE.MeshStandardMaterial({
    color: '#d4ccc0',
    map: textures?.limestoneMap,
    roughness: 0.72,
  });
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.PlaneGeometry(58, 340), spokeMat);
    spoke.rotation.x = -Math.PI / 2;
    spoke.rotation.z = (i * Math.PI) / 4;
    spoke.position.y = 0.31;
    group.add(spoke);
  }
  group.add(outerPlaza, innerPlazaRing);

  // 2. Four lush landscaped flowerbed planters with tropical shrubs, blooms & glowing borders!
  const planterSoilMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.9 });
  const shrubMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 });
  const bloomColors = ['#ff3ea5', '#facc15', '#38bdf8', '#fb7185'];
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const px = Math.cos(a) * (fountain.outerRadius + 108);
    const pz = Math.sin(a) * (fountain.outerRadius + 108);
    const planter = new THREE.Group();
    planter.position.set(px, 0, pz);

    const wall = new THREE.Mesh(new THREE.CylinderGeometry(36, 38, 7, 16), warmStoneMat);
    wall.position.y = 3.5;
    wall.castShadow = true;
    const turf = new THREE.Mesh(new THREE.CircleGeometry(33, 16), planterSoilMat);
    turf.rotation.x = -Math.PI / 2;
    turf.position.y = 7.2;

    for (let s = 0; s < 5; s++) {
      const sa = (s / 5) * Math.PI * 2;
      const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(9 + (s % 2) * 3, 1), shrubMat);
      shrub.position.set(Math.cos(sa) * 15, 11, Math.sin(sa) * 15);
      const bloom = new THREE.Mesh(
        new THREE.SphereGeometry(2.6, 6, 6),
        new THREE.MeshBasicMaterial({ color: bloomColors[(i + s) % bloomColors.length] }),
      );
      bloom.position.set(Math.cos(sa) * 18, 15, Math.sin(sa) * 18);
      planter.add(shrub, bloom);
    }

    // Decorative plaza light globe beside each planter
    const lampPole = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.4, 28, 8),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7 }),
    );
    lampPole.position.set(0, 14, 0);
    const lampGlobe = new THREE.Mesh(
      new THREE.SphereGeometry(3.8, 10, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#fef08a').multiplyScalar(1.6) }),
    );
    lampGlobe.position.set(0, 29, 0);

    planter.add(wall, turf, lampPole, lampGlobe);
    group.add(planter);
  }

  // 3. Prominent stepped stone fountain steps & grand outer basin wall
  const stepBase = new THREE.Mesh(
    new THREE.CylinderGeometry(fountain.outerRadius + 10, fountain.outerRadius + 16, 4.5, 36),
    warmStoneMat,
  );
  stepBase.position.y = 2.25;
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(fountain.outerRadius - 8, 8.5, 12, 42),
    stoneMat,
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 7.5;
  rim.castShadow = true;

  const glowRing = new THREE.Mesh(
    new THREE.TorusGeometry(fountain.basinRadius - 4, 1.8, 6, 42),
    cyanNeonMat,
  );
  glowRing.rotation.x = Math.PI / 2;
  glowRing.position.y = 6.2;

  const waterSurface = new THREE.Mesh(new THREE.CircleGeometry(fountain.basinRadius, 36), waterMat);
  waterSurface.rotation.x = -Math.PI / 2;
  waterSurface.position.y = 6.0;

  // 4. Grand 3-Tier Ornate Central Pedestal (68 units tall — visible down the avenue!)
  const basePedestal = new THREE.Mesh(new THREE.CylinderGeometry(20, 28, 20, 16), stoneMat);
  basePedestal.position.y = 10;
  basePedestal.castShadow = true;
  const bowl1 = new THREE.Mesh(new THREE.CylinderGeometry(40, 16, 8, 20), stoneMat);
  bowl1.position.y = 24;
  bowl1.castShadow = true;
  const bowl1Glow = new THREE.Mesh(new THREE.TorusGeometry(39, 1.3, 6, 24), pinkNeonMat);
  bowl1Glow.rotation.x = Math.PI / 2;
  bowl1Glow.position.y = 27.5;

  const midPillar = new THREE.Mesh(new THREE.CylinderGeometry(10, 14, 20, 14), stoneMat);
  midPillar.position.y = 36;
  const bowl2 = new THREE.Mesh(new THREE.CylinderGeometry(24, 9, 6, 18), stoneMat);
  bowl2.position.y = 48;
  const topSpire = new THREE.Mesh(new THREE.CylinderGeometry(4, 7, 14, 12), stoneMat);
  topSpire.position.y = 57;
  const finial = new THREE.Mesh(new THREE.ConeGeometry(5.5, 13, 12), cyanNeonMat);
  finial.position.y = 68;

  // 5. Eight Graceful Arching Translucent Water Jets spraying inward into the tiers!
  const jetMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.62,
  });
  for (let j = 0; j < 8; j++) {
    const a = (j / 8) * Math.PI * 2;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(Math.cos(a) * (fountain.basinRadius - 10), 6.5, Math.sin(a) * (fountain.basinRadius - 10)),
      new THREE.Vector3(Math.cos(a) * (fountain.basinRadius * 0.5), 42, Math.sin(a) * (fountain.basinRadius * 0.5)),
      new THREE.Vector3(Math.cos(a) * 24, 25, Math.sin(a) * 24),
    );
    const jetMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 1.35, 6, false), jetMat);
    group.add(jetMesh);
  }

  // Translucent waterfall curtains cascading off Bowl 1 & Bowl 2
  const cascade1 = new THREE.Mesh(
    new THREE.CylinderGeometry(37, 46, 20, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#67e8f9',
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  cascade1.position.y = 15;
  const cascade2 = new THREE.Mesh(
    new THREE.CylinderGeometry(22, 31, 22, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#a5f3fc',
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  cascade2.position.y = 36;

  group.add(
    stepBase,
    rim,
    glowRing,
    waterSurface,
    basePedestal,
    bowl1,
    bowl1Glow,
    midPillar,
    bowl2,
    topSpire,
    finial,
    cascade1,
    cascade2,
  );
  return group;
}

/**
 * Brightly-lit Enterable Neon Mart Supermarket:
 * - High ceiling with glowing white fluorescent LED ceiling strips
 * - 4 clear walkable shopping aisles stocked with colorful products + hanging aisle signs
 * - Dedicated backlit icy-blue Glass-Door Freezer & Cooler section along the back wall
 * - Fresh Produce Island right inside the open automatic glass doors
 * - Clear 2-Lane Checkout Line (conveyor belts, glowing green POS registers, LANE 1 / LANE 2 signs & cashier!)
 */
export function buildEnterableGroceryStore(
  g: GroceryShellSpec,
  lot: ParkingLotSpec | undefined,
  assets?: AssetRegistry,
  textures?: CityTexturePack,
): THREE.Group {
  const group = new THREE.Group();

  const wallH = 74;
  const wt = g.wallThickness;
  const extWallMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });
  const interiorTileMat = new THREE.MeshStandardMaterial({
    color: '#f1f5f9',
    roughness: 0.25,
    metalness: 0.08,
  });
  const neonGreenMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#34d399').multiplyScalar(1.45),
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.08,
    transparent: true,
    opacity: 0.3,
  });

  // Bright polished supermarket tiled floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(g.w - 6, g.h - 6), interiorTileMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(g.x + g.w / 2, 0.58, g.y + g.h / 2);
  floor.receiveShadow = true;
  group.add(floor);

  // Exterior & interior perimeter walls (open 128u glass double-doorway on South wall!)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(g.w, wallH, wt), extWallMat);
  backWall.position.set(g.x + g.w / 2, wallH / 2, g.y + wt / 2);
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(wt, wallH, g.h), extWallMat);
  westWall.position.set(g.x + wt / 2, wallH / 2, g.y + g.h / 2);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(wt, wallH, g.h), extWallMat);
  eastWall.position.set(g.x + g.w - wt / 2, wallH / 2, g.y + g.h / 2);

  const leftW = g.doorCenterX - g.doorWidth / 2 - g.x;
  const rightW = g.x + g.w - (g.doorCenterX + g.doorWidth / 2);
  const frontLeft = new THREE.Mesh(new THREE.BoxGeometry(leftW, wallH, wt), extWallMat);
  frontLeft.position.set(g.x + leftW / 2, wallH / 2, g.y + g.h - wt / 2);
  const frontRight = new THREE.Mesh(new THREE.BoxGeometry(rightW, wallH, wt), extWallMat);
  frontRight.position.set(g.doorCenterX + g.doorWidth / 2 + rightW / 2, wallH / 2, g.y + g.h - wt / 2);

  const winL = new THREE.Mesh(new THREE.BoxGeometry(leftW * 0.76, 28, wt + 2), glassMat);
  winL.position.set(g.x + leftW / 2, 20, g.y + g.h - wt / 2);
  const winR = new THREE.Mesh(new THREE.BoxGeometry(rightW * 0.76, 28, wt + 2), glassMat);
  winR.position.set(g.doorCenterX + g.doorWidth / 2 + rightW / 2, 20, g.y + g.h - wt / 2);

  const transom = new THREE.Mesh(new THREE.BoxGeometry(g.doorWidth, 24, 4), glassMat);
  transom.position.set(g.doorCenterX, wallH - 12, g.y + g.h - wt / 2);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(g.w + 16, 6, g.h + 16),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 }),
  );
  roof.position.set(g.x + g.w / 2, wallH + 3, g.y + g.h / 2);
  const awning = new THREE.Mesh(new THREE.BoxGeometry(g.w + 22, 3.5, 22), neonGreenMat);
  awning.position.set(g.x + g.w / 2, wallH - 2, g.y + g.h + 8);

  const signTex = createNeonSignTexture('NEON MART • SUPERMARKET', '#34d399');
  const sign = createDoubleFacedSign(signTex, 340, 48);
  sign.position.set(g.doorCenterX, wallH + 28, g.y + g.h + 12);

  group.add(backWall, westWall, eastWall, frontLeft, frontRight, winL, winR, transom, roof, awning, sign);

  // 1. Bright Fluorescent Supermarket Ceiling Light Strips & Overhead Lights
  const ledStripMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffffff').multiplyScalar(1.35),
  });
  for (let i = 0; i < 5; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(g.w - 48, 2.2, 6), ledStripMat);
    strip.position.set(g.x + g.w / 2, wallH - 3, g.y + 46 + i * 72);
    group.add(strip);
  }
  for (const lxFrac of [0.22, 0.5, 0.78]) {
    const ceilingLight = new THREE.PointLight('#fffdf8', 115, 420, 1.2);
    ceilingLight.position.set(g.x + g.w * lxFrac, wallH - 10, g.y + g.h * 0.48);
    group.add(ceilingLight);
  }

  // 2. Back-Wall Specialty Counters: BAKERY (West) | MEAT & BUTCHER (Center) | HOT DELI (East)
  const oakWoodMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.75 });
  const butcherRedMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.6 });
  const deliSteelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.8, roughness: 0.25 });

  // 2a. FRESH BAKERY (g.x + 115)
  const bakeryX = g.x + 115;
  const bakeryZ = g.y + wt + 32;
  const bakeryCase = new THREE.Mesh(new THREE.BoxGeometry(118, 12, 26), oakWoodMat);
  bakeryCase.position.set(bakeryX, 6, bakeryZ);
  const pastryTop = new THREE.Mesh(new THREE.BoxGeometry(114, 10, 22), glassMat);
  pastryTop.position.set(bakeryX, 17, bakeryZ);
  const loafMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.6 });
  for (let p = -2; p <= 2; p++) {
    const loaf = new THREE.Mesh(new THREE.BoxGeometry(12, 5, 8), loafMat);
    loaf.position.set(bakeryX + p * 20, 14.5, bakeryZ);
    group.add(loaf);
  }
  const bakerySign = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 20),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('FRESH BAKERY', '#fbbf24') }),
  );
  bakerySign.position.set(bakeryX, 42, g.y + wt + 10);
  group.add(bakeryCase, pastryTop, bakerySign);

  // 2b. MEAT & BUTCHER (g.x + 330)
  const meatX = g.x + 330;
  const meatZ = g.y + wt + 32;
  const meatBase = new THREE.Mesh(new THREE.BoxGeometry(132, 12, 26), butcherRedMat);
  meatBase.position.set(meatX, 6, meatZ);
  const meatGlass = new THREE.Mesh(new THREE.BoxGeometry(128, 9, 20), glassMat);
  meatGlass.position.set(meatX, 16, meatZ);
  const cutMat = new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.5 });
  for (let m = -2; m <= 2; m++) {
    const cut = new THREE.Mesh(new THREE.BoxGeometry(14, 2.8, 10), cutMat);
    cut.position.set(meatX + m * 22, 13.5, meatZ);
    group.add(cut);
  }
  const meatSign = new THREE.Mesh(
    new THREE.PlaneGeometry(125, 20),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('MEAT & BUTCHER', '#fb7185') }),
  );
  meatSign.position.set(meatX, 42, g.y + wt + 10);
  group.add(meatBase, meatGlass, meatSign);

  // 2c. HOT DELI COUNTER (g.x + 540)
  const deliX = g.x + 540;
  const deliZ = g.y + wt + 32;
  const deliBase = new THREE.Mesh(new THREE.BoxGeometry(118, 12, 26), deliSteelMat);
  deliBase.position.set(deliX, 6, deliZ);
  const deliHood = new THREE.Mesh(
    new THREE.BoxGeometry(110, 5, 20),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fb923c').multiplyScalar(1.4) }),
  );
  deliHood.position.set(deliX, 24, deliZ - 4);
  const deliSign = new THREE.Mesh(
    new THREE.PlaneGeometry(115, 20),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('HOT DELI & SUBS', '#34d399') }),
  );
  deliSign.position.set(deliX, 42, g.y + wt + 10);
  group.add(deliBase, deliHood, deliSign);

  // 3. East-Wall Glass-Door Freezer & Cold Drink Aisle (near g.x + 585, g.y + 225)
  const freezerHeader = createDoubleFacedSign(
    createNeonSignTexture('FROZEN & ICE CREAM', '#38bdf8'),
    135,
    18,
  );
  freezerHeader.position.set(g.x + g.w - wt - 18, 42, g.y + 225);
  freezerHeader.rotation.y = -Math.PI / 2;
  group.add(freezerHeader);

  if (assets?.has('mkt_freezers_standing')) {
    for (let f = 0; f < 4; f++) {
      const freezer = assets.cloneMarketProp('mkt_freezers_standing', 32, -Math.PI / 2);
      if (freezer) {
        freezer.position.set(g.x + g.w - wt - 16, 0.6, g.y + 135 + f * 58);
        group.add(freezer);
      }
    }
    const chestFreezer = assets.cloneMarketProp('mkt_freezer', 16, Math.PI / 2);
    if (chestFreezer) {
      chestFreezer.position.set(g.x + 545, 0.6, g.y + 225);
      group.add(chestFreezer);
    }
  } else {
    const freezerFrameMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.4, roughness: 0.3 });
    const freezerBackMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc' });
    for (let f = 0; f < 4; f++) {
      const fz = g.y + 135 + f * 56;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(16, 32, 48), freezerFrameMat);
      cab.position.set(g.x + g.w - wt - 9, 16, fz);
      const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(17, 24, 42), freezerBackMat);
      doorGlow.position.set(g.x + g.w - wt - 10, 16, fz);
      group.add(cab, doorGlow);
    }
  }

  // 4. Center Stocked Supermarket Aisles (SNACKS & CEREAL, COLD BEVERAGES, PANTRY)
  const aisleXs = [g.x + 260, g.x + 415];
  const aisleNames = ['SNACKS & CEREAL', 'COLD BEVERAGES'];
  aisleXs.forEach((ax, idx) => {
    if (assets?.has('mkt_shelf_boxes')) {
      for (let s = 0; s < 3; s++) {
        const key = (idx + s) % 2 === 0 ? 'mkt_shelf_boxes' : 'mkt_shelf_bags';
        const shelf = assets.cloneMarketProp(key, 26, Math.PI / 2);
        if (shelf) {
          shelf.position.set(ax, 0.6, g.y + 150 + s * 46);
          group.add(shelf);
        }
      }
    } else {
      const shelfMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.6 });
      const shelfBody = new THREE.Mesh(new THREE.BoxGeometry(22, 24, 130), shelfMat);
      shelfBody.position.set(ax, 12, g.y + 196);
      group.add(shelfBody);
    }
    const aisleSign = createDoubleFacedSign(createNeonSignTexture(aisleNames[idx], '#facc15'), 78, 15);
    aisleSign.position.set(ax, 42, g.y + 200);
    group.add(aisleSign);
  });

  // 5. Fresh Produce Island + Shopping Carts near Entrance (g.x + 485, g.y + 305)
  if (assets?.has('mkt_display_fruit')) {
    const fruitDisp1 = assets.cloneMarketProp('mkt_display_fruit', 18, 0);
    const fruitDisp2 = assets.cloneMarketProp('mkt_display_fruit', 18, Math.PI);
    if (fruitDisp1) {
      fruitDisp1.position.set(g.x + 475, 0.6, g.y + 300);
      group.add(fruitDisp1);
    }
    if (fruitDisp2) {
      fruitDisp2.position.set(g.x + 515, 0.6, g.y + 300);
      group.add(fruitDisp2);
    }
    for (let c = 0; c < 4; c++) {
      const cart = assets.cloneMarketProp('mkt_shopping_cart', 15, -Math.PI / 2);
      if (cart) {
        cart.position.set(g.x + 280 + c * 16, 0.6, g.y + 345);
        group.add(cart);
      }
    }
  } else {
    const island = new THREE.Mesh(new THREE.BoxGeometry(58, 9, 28), oakWoodMat);
    island.position.set(g.x + 485, 4.5, g.y + 305);
    group.add(island);
  }
  const prodSign = createDoubleFacedSign(createNeonSignTexture('FRESH PRODUCE', '#4ade80'), 88, 15);
  prodSign.position.set(g.x + 485, 36, g.y + 305);
  group.add(prodSign);

  // 6. 2-Lane Checkout Line on West Front + Adult Cashier
  const beltMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 });
  const counterMat = new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.4 });
  for (let lane = 0; lane < 2; lane++) {
    const lx = g.x + 76 + lane * 76;
    const lz = g.y + 290;
    const base = new THREE.Mesh(new THREE.BoxGeometry(20, 11, 74), counterMat);
    base.position.set(lx, 5.5, lz);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(12, 1.2, 50), beltMat);
    belt.position.set(lx, 11.4, lz + 6);
    const glbReg = assets?.cloneMarketProp('mkt_cash_register', 9, 0);
    if (glbReg) {
      glbReg.position.set(lx + 2, 11, lz - 18);
      group.add(glbReg);
    }
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.8, 0.8, 22, 6),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7 }),
    );
    pole.position.set(lx, 22, lz - 26);
    const laneSign = createDoubleFacedSign(createNeonSignTexture(`LANE ${lane + 1}`, '#facc15'), 24, 10);
    laneSign.position.set(lx, 34, lz - 26);
    group.add(base, belt, pole, laneSign);
  }

  if (textures) {
    const cashier = buildTier3Character('cashier_mart', false, false, '#059669', '#f8fafc', textures);
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 7.6, 4.6),
      new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.7 }),
    );
    apron.position.set(0.6, 15.8, 0);
    cashier.torsoGroup.add(apron);
    cashier.group.position.set(g.x + 178, 0.5, g.y + 275);
    cashier.group.rotation.y = Math.PI;
    group.add(cashier.group);
  }

  if (lot) {
    group.add(buildParkingLotMesh(lot));
  }

  return group;
}

export function buildParkingLotMesh(lot: ParkingLotSpec): THREE.Group {
  const group = new THREE.Group();
  const tarmac = new THREE.Mesh(
    new THREE.PlaneGeometry(lot.w, lot.h),
    new THREE.MeshStandardMaterial({ color: '#181a28', roughness: 0.72 }),
  );
  tarmac.rotation.x = -Math.PI / 2;
  tarmac.position.set(lot.x + lot.w / 2, 0.34, lot.y + lot.h / 2);
  tarmac.receiveShadow = true;
  group.add(tarmac);

  const lineMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
  const spacing = lot.w / (lot.stallCount + 1);
  for (let i = 1; i <= lot.stallCount; i++) {
    const lx = lot.x + i * spacing;
    const stripe = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 72), lineMat);
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.set(lx, 0.42, lot.y + 62);
    group.add(stripe);
  }
  return group;
}

/**
 * Closed-off Pedestrian Street Market with unmistakable visual distinction between:
 * - PRODUCE VENDORS (slanted wooden fruit/veggie display racks, 3D apple/citrus/melon pyramids, chalkboard signs)
 * - PREPARED FOOD VENDORS (stainless-steel sizzling grills, heat lamps, glass sneeze-guards, ketchup/mustard bottles,
 *   takeout trays, chef in white apron & hat, plus high-top bistro dining tables with stools!)
 */
export function buildStreetMarket(
  stalls: MarketStall[],
  assets?: AssetRegistry,
  textures?: CityTexturePack,
): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.6 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.82, roughness: 0.25 });
  const grillHotMat = new THREE.MeshBasicMaterial({ color: '#fb923c' });
  const glassGuardMat = new THREE.MeshPhysicalMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.36,
    roughness: 0.1,
  });

  const fruitCols = ['#ef4444', '#f97316', '#22c55e', '#facc15', '#a855f7'];

  for (let i = 0; i < stalls.length; i++) {
    const s = stalls[i];
    const booth = new THREE.Group();
    booth.userData.stallId = s.id;
    booth.position.set(s.x, 0, s.y);
    booth.rotation.y = s.angle;

    // Hidden charred scorch crater shown automatically if a grenade blows this stall up!
    const scorch = new THREE.Mesh(
      new THREE.CircleGeometry(28, 16),
      new THREE.MeshBasicMaterial({
        color: '#0c0a09',
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.set(s.x, 0.42, s.y);
    scorch.visible = false;
    scorch.userData.scorchForStallId = s.id;
    group.add(scorch);

    const isFood = s.vendorKind !== 'produce';
    const stallW = isFood ? 68 : 52;
    const stallD = isFood ? 32 : 28;
    for (const [px, pz] of [
      [-stallW * 0.44, -stallD * 0.4],
      [stallW * 0.44, -stallD * 0.4],
      [-stallW * 0.44, stallD * 0.4],
      [stallW * 0.44, stallD * 0.4],
    ]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 25, 6), poleMat);
      post.position.set(px, 12.5, pz);
      booth.add(post);
    }

    // Wide striped eatery canopy roof + prominent custom fascia & glowing side menu board
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(stallW, 2.4, stallD),
      new THREE.MeshStandardMaterial({
        color: s.canopyColor,
        emissive: s.canopyColor,
        emissiveIntensity: 0.24,
        roughness: 0.55,
      }),
    );
    canopy.position.set(0, 25.5, 0);
    canopy.rotation.x = 0.14;
    canopy.castShadow = true;

    const lowLabel = s.label.toUpperCase();
    const signTheme =
      s.vendorKind === 'produce'
        ? 'produce'
        : lowLabel.includes('TACO') || lowLabel.includes('EMPANADA')
          ? 'tacos'
          : lowLabel.includes('KEBAB') || lowLabel.includes('SHAWARMA') || lowLabel.includes('AREPA')
            ? 'kebabs'
            : 'burgers';
    const signSub =
      s.vendorKind === 'produce'
        ? 'FARM-FRESH FRUIT & GREENS'
        : 'FRESH GRILLED TO ORDER';
    const signTex = createTailgateFoodSignTexture(s.label, signSub, signTheme);
    const fasciaSign = createDoubleFacedSign(signTex, isFood ? 62 : 48, isFood ? 13 : 10);
    fasciaSign.position.set(0, 22.8, stallD * 0.48);
    booth.add(canopy, fasciaSign);

    if (s.vendorKind === 'produce') {
      // PRODUCE VENDOR: Real `.glb` fruit display racks + vibrant produce mounds + vendor!
      const glbFruit1 = assets?.cloneMarketProp('mkt_display_fruit', 14, 0);
      const glbFruit2 = assets?.cloneMarketProp('mkt_display_fruit', 14, 0);
      if (glbFruit1 && glbFruit2) {
        glbFruit1.position.set(-11, 0, 2);
        glbFruit2.position.set(11, 0, 2);
        booth.add(glbFruit1, glbFruit2);
      } else {
        const rack = new THREE.Mesh(new THREE.BoxGeometry(46, 8, 16), woodMat);
        rack.position.set(0, 4, 2);
        rack.rotation.x = 0.18;
        booth.add(rack);

        for (let b = -1; b <= 1; b++) {
          const bin = new THREE.Mesh(new THREE.BoxGeometry(13, 3.2, 12), woodMat);
          bin.position.set(b * 15, 9.2, 2);
          booth.add(bin);
          const fCol = fruitCols[(i + b + 5) % fruitCols.length];
          const fMat = new THREE.MeshStandardMaterial({ color: fCol, roughness: 0.45 });
          for (let f = 0; f < 5; f++) {
            const item = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), fMat);
            item.position.set(
              b * 15 + ((f % 3) - 1) * 3.4,
              11.4 + (f >= 3 ? 2.1 : 0),
              2 + (f % 2 === 0 ? -2.2 : 2.2),
            );
            booth.add(item);
          }
        }
      }

      if (textures) {
        const vendor = buildTier3Character(`produce_vendor_${i}`, false, false, '#15803d', '#fef08a', textures);
        vendor.group.position.set(0, 0, -9);
        vendor.group.rotation.y = Math.PI / 2;
        booth.add(vendor.group);
      }
    } else {
      // PROMINENT PREPARED FOOD EATERY: Wide steel service counter, twin grills, menu board, 2 employees & non-blocking patrons!
      const counter = new THREE.Mesh(new THREE.BoxGeometry(62, 10, 18), steelMat);
      counter.position.set(0, 5, 1);
      const grill = new THREE.Mesh(new THREE.BoxGeometry(28, 1.5, 11), grillHotMat);
      grill.position.set(-12, 10.6, -1);
      const sneezeGuard = new THREE.Mesh(new THREE.BoxGeometry(58, 6.5, 1.2), glassGuardMat);
      sneezeGuard.position.set(0, 13.5, 8.5);
      const heatLamp = new THREE.Mesh(
        new THREE.BoxGeometry(52, 1.2, 2.4),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9e00').multiplyScalar(1.7) }),
      );
      heatLamp.position.set(0, 21.5, 2);

      const menuTex = createTailgateFoodSignTexture(s.label, 'HOT PLATES & ICE COLD DRINKS', 'menu');
      const menuBoard = createDoubleFacedSign(menuTex, 28, 8.5);
      menuBoard.position.set(-22, 18.2, 14.5);
      menuBoard.rotation.y = 0.28;
      booth.add(menuBoard);

      const glbBread = assets?.cloneMarketProp('mkt_display_bread', 13, 0);
      if (glbBread) {
        glbBread.position.set(21, 0, 12);
        booth.add(glbBread);
      }

      const ketchup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 1.0, 4.2, 6),
        new THREE.MeshBasicMaterial({ color: '#ef4444' }),
      );
      ketchup.position.set(14, 12.1, 4.5);
      const mustard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 1.0, 4.2, 6),
        new THREE.MeshBasicMaterial({ color: '#facc15' }),
      );
      mustard.position.set(17.5, 12.1, 4.5);
      const takeoutBox = new THREE.Mesh(
        new THREE.BoxGeometry(7, 2.6, 5.5),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 }),
      );
      takeoutBox.position.set(6, 11.4, 4);

      if (textures) {
        // Two aproned culinary employees working side-by-side behind the wide service counter
        const chef = buildTier3Character(`food_chef_${i}`, false, false, '#f8fafc', '#fb923c', textures);
        const toque = new THREE.Mesh(
          new THREE.CylinderGeometry(1.7, 1.4, 2.2, 10),
          new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }),
        );
        toque.position.y = 25.4;
        chef.torsoGroup.add(toque);
        chef.group.position.set(-12, 0, -10);
        chef.group.rotation.y = Math.PI / 2;

        const cashier = buildTier3Character(`food_cashier_${i}`, false, false, '#1e293b', s.canopyColor, textures);
        cashier.group.position.set(14, 0, -10);
        cashier.group.rotation.y = Math.PI / 2;
        booth.add(chef.group, cashier.group);

        // Two patrons queued off to the left side & diners eating at the side table (zero doorway interference)
        const q1 = buildTier3Character(`mkt_q1_${i}`, false, false, '#38bdf8', '#f8fafc', textures, undefined, 'midtown_commercial');
        q1.group.position.set(-28, 0, 17);
        q1.group.rotation.y = -0.35;
        const q2 = buildTier3Character(`mkt_q2_${i}`, false, false, '#f43f5e', '#fef08a', textures, undefined, 'ocean_strip');
        q2.group.position.set(-34, 0, 23);
        q2.group.rotation.y = -0.35;
        booth.add(q1.group, q2.group);

        const eater = buildTier3Character(`mkt_eat_${i}`, false, false, '#a855f7', '#ffffff', textures, undefined, 'palm_heights');
        eater.group.position.set(36, 0, 20);
        eater.group.rotation.y = Math.PI;
        booth.add(eater.group);
      }

      const tBase = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 3.2, 10, 8), poleMat);
      tBase.position.set(29, 5, 20);
      const tTop = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 1.2, 12), woodMat);
      tTop.position.set(29, 10.4, 20);
      booth.add(tBase, tTop);

      booth.add(counter, grill, sneezeGuard, heatLamp, ketchup, mustard, takeoutBox);
    }

    group.add(booth);
  }

  // Warm golden overhead festival string lights zig-zagging down the pedestrianized market street
  const bulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fde047').multiplyScalar(1.85),
  });
  const bulbGeo = new THREE.SphereGeometry(2.2, 6, 6);
  for (let x = 4870; x <= 5410; x += 45) {
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(x, 34 + Math.sin(x * 0.04) * 3, 2040 + Math.cos(x * 0.05) * 32);
    group.add(bulb);
  }

  const archTex = createNeonSignTexture('FARMERS & FOOD MARKET', '#facc15');
  for (const ax of [4832, 5448]) {
    const archSign = createDoubleFacedSign(archTex, 132, 26);
    archSign.position.set(ax, 42, 2040);
    archSign.rotation.y = Math.PI / 2;
    group.add(archSign);
  }

  return group;
}

/** Dedicated flowing river texture with directional whitewater current lines. */
export function createFlowingRiverTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#07415c');
  grad.addColorStop(0.5, '#0e7490');
  grad.addColorStop(1, '#07415c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal current streaks & foam ribbons that scroll downstream cleanly!
  for (let i = 0; i < 38; i++) {
    const x = (i * 53) % 256;
    const y = 16 + ((i * 37) % 224);
    const len = 28 + ((i * 19) % 52);
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(186, 230, 253, 0.55)' : 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = i % 4 === 0 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + Math.sin(i) * 3);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds the winding river channel and raised arched concrete/steel bridges with underpass fish murals. */
export function buildCypressRiverAndBridges(
  city: CityMap,
  oceanTex: THREE.CanvasTexture,
): THREE.Group {
  const { riverPoints, riverHalfWidth: halfWidth, bridges } = city;
  const group = new THREE.Group();

  const waterMat = new THREE.MeshPhysicalMaterial({
    map: oceanTex,
    color: '#0e7490',
    roughness: 0.16,
    metalness: 0.4,
    clearcoat: 0.9,
    emissive: '#083344',
    emissiveIntensity: 0.35,
  });
  const bankMat = new THREE.MeshStandardMaterial({ color: '#3b2f45', roughness: 0.9 });

  for (let i = 0; i < riverPoints.length - 1; i++) {
    const a = riverPoints[i];
    const b = riverPoints[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y) + 60;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;

    // Sandy/rocky riverbanks framing the channel
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(len, halfWidth * 2 + 44), bankMat);
    bank.rotation.x = -Math.PI / 2;
    bank.rotation.z = -angle;
    bank.position.set(mx, 0.18, my);
    group.add(bank);

    // Shimmering river channel
    const channel = new THREE.Mesh(new THREE.PlaneGeometry(len, halfWidth * 2), waterMat);
    channel.rotation.x = -Math.PI / 2;
    channel.rotation.z = -angle;
    channel.position.set(mx, 0.24, my);
    group.add(channel);
  }

  // Elevated arched concrete/steel bridges with clear navigable channels underneath & illuminated Carp/Walleye/Sturgeon murals
  const deckMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.68 });
  const pierConcreteMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.78 });
  const steelGirderMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.36 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.3 });
  const neonRailMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8').multiplyScalar(1.45),
  });
  const coveLightMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });

  const mountWallMural = (
    parent: THREE.Group,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    rotY: number,
    muralMat: THREE.MeshStandardMaterial,
  ): void => {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), muralMat);
    plane.position.set(x, y, z);
    plane.rotation.y = rotY;
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, w), coveLightMat);
    led.position.set(x + (rotY > 0 ? 0.5 : -0.5), y + h * 0.5 + 0.85, 0);
    parent.add(plane, led);
  };

  let bridgeIdx = 0;
  for (const br of bridges) {
    if (br.isDrawbridge || !city.isElevatedBridge(br)) {
      continue;
    }
    const p = city.getBridgeProfile(br);
    const crossW = p.crossHalf * 2;
    const variant = bridgeIdx++;
    const muralTex = createBridgeFishMuralTexture(variant);
    const muralMat = new THREE.MeshStandardMaterial({
      map: muralTex,
      emissiveMap: muralTex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.5,
      roughness: 0.56,
    });

    const brGroup = new THREE.Group();
    brGroup.position.set(br.x, 0, br.y);

    // Local X = along bridge travel (-halfTotal .. +halfTotal); Local Z = across bridge (-crossHalf .. +crossHalf)
    const spanGroup = new THREE.Group();
    spanGroup.rotation.y = p.isEastWest ? 0 : -Math.PI / 2;
    brGroup.add(spanGroup);

    const elevAt = (s: number): number => {
      const a = Math.abs(s);
      if (a <= p.halfFlat) return p.deckY;
      if (a >= p.halfTotal) return 0;
      const u = 1 - (a - p.halfFlat) / Math.max(1, p.halfTotal - p.halfFlat);
      return p.deckY * (u * u * (3 - 2 * u));
    };

    // 1. Central elevated span deck (top y = 29.92 under asphalt, soffit underside y = 27.92)
    const flatLen = p.halfFlat * 2;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(flatLen, 2.0, crossW), deckMat);
    deck.position.set(0, p.deckY - 1.08, 0);
    deck.receiveShadow = true;
    deck.castShadow = true;
    spanGroup.add(deck);

    // Steel I-beam fascia girders & underside ribs framing the underpass ceiling
    for (const zSign of [-1, 1]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(flatLen, 2.8, 3.4), steelGirderMat);
      girder.position.set(0, p.deckY - 1.25, zSign * (p.crossHalf - 1.6));
      spanGroup.add(girder);
    }
    const ribCount = Math.max(4, Math.floor(flatLen / 46));
    for (let r = 0; r <= ribCount; r++) {
      const rx = -p.halfFlat + 14 + (r / Math.max(1, ribCount)) * (flatLen - 28);
      const rib = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, crossW - 6), steelGirderMat);
      rib.position.set(rx, p.soffitY - 0.45, 0);
      spanGroup.add(rib);
    }

    // Overhead recessed soffit fish mural visible when looking upward beneath the bridge
    const soffitPanelLen = Math.min(180, flatLen * 0.72);
    const soffitMural = new THREE.Mesh(
      new THREE.PlaneGeometry(crossW * 0.84, soffitPanelLen),
      muralMat,
    );
    soffitMural.rotation.x = Math.PI / 2;
    soffitMural.rotation.z = Math.PI / 2;
    soffitMural.position.set(0, p.soffitY - 0.14, 0);
    spanGroup.add(soffitMural);

    // Central raised guardrails along both sides of flat span
    for (const zSign of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(flatLen, 8.2, 3.6), railMat);
      rail.position.set(0, p.deckY + 4.1, zSign * (p.crossHalf - 2.0));
      const strip = new THREE.Mesh(new THREE.BoxGeometry(flatLen, 1.4, 4.2), neonRailMat);
      strip.position.set(0, p.deckY + 8.35, zSign * (p.crossHalf - 2.0));
      spanGroup.add(rail, strip);
    }

    // 2. Solid sloped approach ramps, concrete retaining skirts & sloped guardrails on both ends
    const rampLen = p.halfTotal - p.halfFlat;
    const rampSegs = 10;
    const ds = rampLen / rampSegs;
    for (const sideSign of [-1, 1]) {
      for (let k = 0; k < rampSegs; k++) {
        const s0 = sideSign * (p.halfFlat + k * ds);
        const s1 = sideSign * (p.halfFlat + (k + 1) * ds);
        const sA = Math.min(s0, s1);
        const sB = Math.max(s0, s1);
        const yA = elevAt(sA);
        const yB = elevAt(sB);
        const sMid = (sA + sB) * 0.5;
        const yMid = (yA + yB) * 0.5;
        const dxSpan = sB - sA;
        const dySpan = yB - yA;
        const segLen = Math.hypot(dxSpan, dySpan);
        const pitch = Math.atan2(dySpan, dxSpan);

        const slab = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.8, 2.0, crossW), deckMat);
        slab.position.set(sMid, yMid - 1.08, 0);
        slab.rotation.z = pitch;
        slab.receiveShadow = true;
        spanGroup.add(slab);

        const skirtH = Math.max(0.8, yMid + 0.4);
        const skirt = new THREE.Mesh(new THREE.BoxGeometry(dxSpan + 0.4, skirtH, crossW * 0.94), pierConcreteMat);
        skirt.position.set(sMid, -1.5 + skirtH * 0.5, 0);
        spanGroup.add(skirt);

        for (const zSign of [-1, 1]) {
          const rMesh = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.6, 8.2, 3.6), railMat);
          rMesh.position.set(sMid, yMid + 4.1, zSign * (p.crossHalf - 2.0));
          rMesh.rotation.z = pitch;
          const sMesh = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.6, 1.4, 4.2), neonRailMat);
          sMesh.position.set(sMid, yMid + 8.35, zSign * (p.crossHalf - 2.0));
          sMesh.rotation.z = pitch;
          spanGroup.add(rMesh, sMesh);
        }
      }
    }

    // 3. Solid concrete bank abutment walls + channel murals of Carp, Walleye & Lake Sturgeon!
    const muralW = crossW * 0.9;
    const muralH = 22.0;
    const muralY = 15.2;
    if (br.id === 'oshkosh_i41_causeway') {
      // Wide Lake Butte des Morts causeway with 3 navigable boat channels & painted piers on all channels
      for (const px of [-p.halfFlat - 6, p.halfFlat + 6]) {
        const abut = new THREE.Mesh(new THREE.BoxGeometry(12, 30.2, crossW * 0.96), pierConcreteMat);
        abut.position.set(px, 13.6, 0);
        spanGroup.add(abut);
      }
      mountWallMural(spanGroup, -p.halfFlat + 0.35, muralY, 0, muralW, muralH, Math.PI / 2, muralMat);
      mountWallMural(spanGroup, p.halfFlat - 0.35, muralY, 0, muralW, muralH, -Math.PI / 2, muralMat);
      for (const mx of [-165, 165]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(14, 30.2, crossW * 0.9), pierConcreteMat);
        pier.position.set(mx, 13.6, 0);
        spanGroup.add(pier);
        mountWallMural(spanGroup, mx - 7.35, muralY, 0, crossW * 0.84, muralH, -Math.PI / 2, muralMat);
        mountWallMural(spanGroup, mx + 7.35, muralY, 0, crossW * 0.84, muralH, Math.PI / 2, muralMat);
      }
    } else {
      for (const px of [-p.halfFlat - 7, p.halfFlat + 7]) {
        const abut = new THREE.Mesh(new THREE.BoxGeometry(14, 30.2, crossW * 0.96), pierConcreteMat);
        abut.position.set(px, 13.6, 0);
        spanGroup.add(abut);
      }
      mountWallMural(spanGroup, -p.halfFlat + 0.35, muralY, 0, muralW, muralH, Math.PI / 2, muralMat);
      mountWallMural(spanGroup, p.halfFlat - 0.35, muralY, 0, muralW, muralH, -Math.PI / 2, muralMat);
    }

    group.add(brGroup);
  }

  return group;
}

export interface DrawbridgeVisualRig {
  group: THREE.Group;
  northLeafPivot: THREE.Group;
  southLeafPivot: THREE.Group;
  northGatePivot: THREE.Group;
  southGatePivot: THREE.Group;
  beaconMats: THREE.MeshBasicMaterial[];
  bargeGroup: THREE.Group;
}

/** Builds Oshkosh's elevated animated Main St double-leaf Fox River bascule drawbridge, fish murals, gates & river barge. */
export function buildOshkoshDrawbridgeRig(
  br: BridgeZone,
  textures: CityTexturePack,
  city: CityMap,
): DrawbridgeVisualRig {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    map: textures.concreteMap,
    roughness: 0.8,
  });
  const asphaltMat = new THREE.MeshStandardMaterial({
    color: '#2d3340',
    map: textures.asphaltMap,
    roughness: 0.82,
  });
  const trussMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.65,
    roughness: 0.36,
  });
  const brickHouseMat = new THREE.MeshStandardMaterial({
    color: '#8c4432',
    map: textures.brickMap,
    roughness: 0.82,
  });
  const stripeMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
  const gateRedMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.4 });
  const gateWhiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
  const beaconMatA = new THREE.MeshBasicMaterial({ color: '#450a0a' });
  const beaconMatB = new THREE.MeshBasicMaterial({ color: '#450a0a' });
  const coveLightMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });

  const muralTex = createBridgeFishMuralTexture(1);
  const muralMat = new THREE.MeshStandardMaterial({
    map: muralTex,
    emissiveMap: muralTex,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.5,
    roughness: 0.55,
  });

  const roadW = 148;
  const p = city.getBridgeProfile(br);
  const halfFlat = p.halfFlat; // 110
  const halfTotal = p.halfTotal; // 225
  const rampLen = halfTotal - halfFlat;
  const deckY = ELEVATED_BRIDGE_DECK_Y; // 30

  // Tall riverbank concrete abutments supporting the hinge line at br.y ± 110 + sloped ramp approaches + fish murals
  for (const s of [-1, 1]) {
    const abutWallZ = br.y + s * (halfFlat + 7);
    const abutment = new THREE.Mesh(new THREE.BoxGeometry(br.w, 30.6, 14), concreteMat);
    abutment.position.set(br.x, 13.8, abutWallZ);
    abutment.receiveShadow = true;
    group.add(abutment);

    // Channel-facing Carp, Walleye & Lake Sturgeon mural on each inner abutment pier wall
    const muralW = br.w * 0.9;
    const muralH = 22.0;
    const mural = new THREE.Mesh(new THREE.PlaneGeometry(muralW, muralH), muralMat);
    mural.position.set(br.x, 15.2, br.y + s * (halfFlat - 0.35));
    mural.rotation.y = s < 0 ? 0 : Math.PI;
    const coveLed = new THREE.Mesh(new THREE.BoxGeometry(muralW, 0.7, 0.9), coveLightMat);
    coveLed.position.set(br.x, 27.1, br.y + s * (halfFlat - 0.7));
    group.add(mural, coveLed);

    // Sloped approach concrete decks & retaining skirts connecting street level (br.y ± 225) to hinge level (y = 30)
    const rampSegs = 10;
    const dz = rampLen / rampSegs;
    for (let k = 0; k < rampSegs; k++) {
      const z0 = br.y + s * (halfFlat + k * dz);
      const z1 = br.y + s * (halfFlat + (k + 1) * dz);
      const y0 = city.getBridgeDeckElevation(br.x, z0);
      const y1 = city.getBridgeDeckElevation(br.x, z1);
      const zMid = (z0 + z1) * 0.5;
      const yMid = (y0 + y1) * 0.5;
      const segLen = Math.hypot(z1 - z0, y1 - y0);
      const pitchX = -Math.atan2(y1 - y0, z1 - z0);

      const deckSeg = new THREE.Mesh(new THREE.BoxGeometry(br.w, 2.0, segLen + 0.8), concreteMat);
      deckSeg.position.set(br.x, yMid - 1.08, zMid);
      deckSeg.rotation.x = pitchX;
      deckSeg.receiveShadow = true;

      const skirtH = Math.max(0.8, yMid + 0.4);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(br.w * 0.94, skirtH, dz + 0.4), concreteMat);
      skirt.position.set(br.x, -1.5 + skirtH * 0.5, zMid);

      group.add(deckSeg, skirt);

      for (const sx of [-1, 1]) {
        const rMesh = new THREE.Mesh(new THREE.BoxGeometry(3.8, 8.2, segLen + 0.6), trussMat);
        rMesh.position.set(br.x + sx * (br.w * 0.5 - 2.0), yMid + 4.1, zMid);
        rMesh.rotation.x = pitchX;
        const cMesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.4, segLen + 0.6), stripeMat);
        cMesh.position.set(br.x + sx * (br.w * 0.5 - 2.0), yMid + 8.35, zMid);
        cMesh.rotation.x = pitchX;
        group.add(rMesh, cMesh);
      }
    }

    // Warning beacon stanchions mounted flush on the sloped approach near physics barrier line
    const postZ = br.y + s * (br.h * 0.5 - 8);
    const postGroundY = city.getBridgeDeckElevation(br.x, postZ);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 22, 8), trussMat);
    post.position.set(br.x - roadW * 0.52, postGroundY + 11, postZ);
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 10, 8),
      s < 0 ? beaconMatA : beaconMatB,
    );
    globe.position.set(br.x - roadW * 0.52, postGroundY + 22.8, postZ);
    group.add(post, globe);
  }

  // Elevated Bridge Tender Control House tower on the NE abutment overlooking the elevated span
  const tenderPedestal = new THREE.Mesh(new THREE.BoxGeometry(28, deckY, 34), concreteMat);
  tenderPedestal.position.set(br.x + br.w * 0.5 + 14, deckY * 0.5, br.y - 135);
  const tenderHouse = new THREE.Mesh(new THREE.BoxGeometry(28, 30, 34), brickHouseMat);
  tenderHouse.position.set(br.x + br.w * 0.5 + 14, deckY + 15, br.y - 135);
  tenderHouse.castShadow = true;
  const tenderRoof = new THREE.Mesh(new THREE.ConeGeometry(24, 10, 4), trussMat);
  tenderRoof.rotation.y = Math.PI / 4;
  tenderRoof.position.set(br.x + br.w * 0.5 + 14, deckY + 34, br.y - 135);
  const tenderGlass = new THREE.Mesh(
    new THREE.BoxGeometry(30, 8, 26),
    new THREE.MeshPhysicalMaterial({ color: '#1e293b', emissive: '#fde68a', emissiveIntensity: 0.45, roughness: 0.1 }),
  );
  tenderGlass.position.set(br.x + br.w * 0.5 + 14, deckY + 23, br.y - 135);
  group.add(tenderPedestal, tenderHouse, tenderRoof, tenderGlass);

  // Elevated Twin Bascule Leaves (each 110u long meeting cleanly over center at br.y at deckY = 30!)
  const buildLeaf = (dir: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(br.x, deckY + 0.08, br.y + dir * halfFlat);

    const leafLen = halfFlat;
    const midZ = -dir * (leafLen * 0.5);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(roadW, 1.4, leafLen), asphaltMat);
    deck.position.set(0, -0.65, midZ);
    deck.receiveShadow = true;
    pivot.add(deck);

    // Underside steel box deck + overhead fish mural beneath the lifting span
    const soffitPlate = new THREE.Mesh(new THREE.BoxGeometry(roadW + 10, 0.9, leafLen), trussMat);
    soffitPlate.position.set(0, -1.65, midZ);
    pivot.add(soffitPlate);

    const leafUnderMural = new THREE.Mesh(new THREE.PlaneGeometry(roadW * 0.88, leafLen * 0.84), muralMat);
    leafUnderMural.rotation.x = Math.PI / 2;
    leafUnderMural.position.set(0, -2.14, midZ);
    pivot.add(leafUnderMural);

    // Side steel box girders & angled truss rails rising with the leaf!
    for (const sx of [-1, 1]) {
      const girder = new THREE.Mesh(new THREE.BoxGeometry(6, 7.5, leafLen), trussMat);
      girder.position.set(sx * (roadW * 0.5 + 3), 2.8, midZ);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, leafLen * 0.92), stripeMat);
      rail.position.set(sx * (roadW * 0.5 + 3), 7.2, midZ);
      pivot.add(girder, rail);
    }

    // Centerline amber dashes directly attached to the lifting road leaf
    for (const frac of [0.22, 0.56, 0.86]) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 20), stripeMat);
      dash.position.set(0, 0.16, -dir * (leafLen * frac));
      pivot.add(dash);
    }

    group.add(pivot);
    return pivot;
  };

  const northLeafPivot = buildLeaf(-1);
  const southLeafPivot = buildLeaf(1);

  // Striped railroad-style crossing barrier arms on north & south approaches matching bridge ramp elevation
  const buildGate = (zPos: number): THREE.Group => {
    const gateGroundY = city.getBridgeDeckElevation(br.x, zPos);
    const gateBase = new THREE.Group();
    gateBase.position.set(br.x - roadW * 0.52, gateGroundY + 10, zPos);

    const armLen = roadW * 0.96;
    for (let s = 0; s < 8; s++) {
      const segLen = armLen / 8;
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, 2.6, 2.6),
        s % 2 === 0 ? gateRedMat : gateWhiteMat,
      );
      seg.position.set((s + 0.5) * segLen, 0, 0);
      gateBase.add(seg);
    }
    // Start raised straight up (+PI/2) so traffic flows freely; rotates down to 0 when warning active
    gateBase.rotation.z = Math.PI * 0.48;
    group.add(gateBase);
    return gateBase;
  };

  const northGatePivot = buildGate(br.y - br.h * 0.5 - 6);
  const southGatePivot = buildGate(br.y + br.h * 0.5 + 6);

  // Fox River Pusher Tugboat & Timber/Bulk Cargo Barge passing beneath the lifted drawbridge
  const bargeGroup = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.65 });
  const bargeDeckMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72 });
  const cabinMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
  const tugHull = new THREE.Mesh(new THREE.BoxGeometry(62, 10, 30), hullMat);
  tugHull.position.set(-46, 3.5, 0);
  const wheelhouse = new THREE.Mesh(new THREE.BoxGeometry(26, 16, 20), cabinMat);
  wheelhouse.position.set(-44, 16, 0);
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 11, 8), stripeMat);
  stack.position.set(-56, 18, 0);
  const cargoBarge = new THREE.Mesh(new THREE.BoxGeometry(118, 9, 36), bargeDeckMat);
  cargoBarge.position.set(48, 3.2, 0);
  const cargoLoad = new THREE.Mesh(
    new THREE.BoxGeometry(92, 9, 26),
    new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.85 }),
  );
  cargoLoad.position.set(48, 10, 0);
  bargeGroup.add(tugHull, wheelhouse, stack, cargoBarge, cargoLoad);
  bargeGroup.visible = false;
  group.add(bargeGroup);

  return {
    group,
    northLeafPivot,
    southLeafPivot,
    northGatePivot,
    southGatePivot,
    beaconMats: [beaconMatA, beaconMatB],
    bargeGroup,
  };
}

/** Builds Central City Park: lush green lawn, duck pond, and glowing pavilion gazebo. */
export function buildCentralPark(park: ParkZone): THREE.Group {
  const group = new THREE.Group();

  // Elliptical emerald grass lawn
  const lawn = new THREE.Mesh(
    new THREE.CircleGeometry(1, 42),
    new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.92 }),
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.scale.set(park.radiusX, park.radiusY, 1);
  lawn.position.set(park.x, 0.34, park.y);
  lawn.receiveShadow = true;
  group.add(lawn);

  // Glistening Park Duck Pond
  const pond = new THREE.Mesh(
    new THREE.CircleGeometry(park.pondRadius, 32),
    new THREE.MeshPhysicalMaterial({
      color: '#0e7490',
      roughness: 0.14,
      metalness: 0.3,
      clearcoat: 1.0,
    }),
  );
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(park.pondX, 0.42, park.pondY);
  group.add(pond);

  return group;
}

/** Builds the narrow raised timber Ocean Strip boardwalk with wood planks, pilings, stairs, rails & globe lamps. */
export function buildOceanBoardwalk(city: CityMap, textures: CityTexturePack): THREE.Group {
  const group = new THREE.Group();
  const bwWidth = city.beachStartX - city.boardwalkStartX;
  const bwCenterX = (city.boardwalkStartX + city.beachStartX) / 2;
  const zStart = 320;
  const zEnd = 5200;
  const len = zEnd - zStart;
  const zCenter = (zStart + zEnd) / 2;

  const woodMap = textures.boardwalkMap.clone();
  woodMap.needsUpdate = true;
  woodMap.repeat.set(1, 165);
  const woodBump = textures.boardwalkBump.clone();
  woodBump.needsUpdate = true;
  woodBump.repeat.set(1, 165);

  const deckMat = new THREE.MeshStandardMaterial({
    map: woodMap,
    bumpMap: woodBump,
    bumpScale: 0.4,
    emissive: '#3e2f1e',
    emissiveIntensity: 0.22,
    roughness: 0.78,
  });
  const fasciaMat = new THREE.MeshStandardMaterial({ color: '#9c7a4f', roughness: 0.85 });
  const railWoodMat = new THREE.MeshStandardMaterial({ color: '#b89568', roughness: 0.8 });
  const lampPostMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.65, roughness: 0.35 });
  const globeMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fde68a').multiplyScalar(1.55),
  });

  // Top surface sits flush at y = 0.55 so walking on it never clips boots
  const deck = new THREE.Mesh(new THREE.BoxGeometry(bwWidth, 1.1, len), deckMat);
  deck.position.set(bwCenterX, 0.0, zCenter);
  deck.receiveShadow = true;
  group.add(deck);

  // Dark weathered timber stringer beams framing both sides
  for (const edgeX of [city.boardwalkStartX + 0.8, city.beachStartX - 0.8]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.7, len), fasciaMat);
    beam.position.set(edgeX, -0.25, zCenter);
    group.add(beam);
  }

  const isOpenAccess = (z: number): boolean =>
    Math.abs(z - city.pier.y) < 52 || city.horizontalRoads.some((hy) => Math.abs(z - hy) < 58);

  // Step-down wooden stairs onto golden sand at every avenue crosswalk
  for (const hy of city.horizontalRoads) {
    if (hy < zStart || hy > zEnd) continue;
    const step1 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.7, 94), railWoodMat);
    step1.position.set(city.beachStartX + 2.7, -0.05, hy);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.4, 94), railWoodMat);
    step2.position.set(city.beachStartX + 7.6, -0.22, hy);
    group.add(step1, step2);
  }

  // Pilings, railings, coastal globe lamps & wooden ocean benches along closed spans
  const railX = city.beachStartX - 1.4;
  for (let z = zStart; z < zEnd; z += 140) {
    const zNext = Math.min(zEnd, z + 140);
    const zMid = (z + zNext) / 2;

    const piling = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 8, 7), fasciaMat);
    piling.position.set(city.beachStartX - 1.2, -3.6, z);
    group.add(piling);

    if (isOpenAccess(zMid)) continue;

    const spanLen = zNext - z;
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.2, 1.6), railWoodMat);
    post.position.set(railX, 3.6, z + 2);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, spanLen), railWoodMat);
    topRail.position.set(railX, 6.6, zMid);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, spanLen), railWoodMat);
    midRail.position.set(railX, 4.0, zMid);
    group.add(post, topRail, midRail);

    if (Math.floor((z - zStart) / 140) % 2 === 0) {
      const lamp = new THREE.Group();
      lamp.position.set(city.boardwalkStartX + 3.2, 0.55, zMid);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.1, 21, 8), lampPostMat);
      pole.position.y = 10.5;
      const globe = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8), globeMat);
      globe.position.y = 21.8;
      lamp.add(pole, globe);
      group.add(lamp);

      // Ocean-facing wooden bench tucked neatly along the plank promenade
      const bench = new THREE.Group();
      bench.position.set(city.boardwalkStartX + 4.4, 0.55, zMid + 32);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.8, 13), railWoodMat);
      seat.position.y = 2.6;
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 3.2, 13), railWoodMat);
      back.position.set(-1.6, 4.4, 0);
      bench.add(seat, back);
      group.add(bench);
    }
  }

  return group;
}

/** Builds the wooden Ocean Pier, residential backyard pools, beach umbrellas, containers & cranes. */
export function buildWorldPropsAndPier(
  pier: PierSpec,
  pools: ResidentialPool[],
  props: BeachProp[],
  textures?: CityTexturePack,
): THREE.Group {
  const group = new THREE.Group();

  // 1. Wooden Ocean Pier extending seamlessly from the coastal boardwalk over the Atlantic waves
  let deckMat: THREE.MeshStandardMaterial;
  if (textures) {
    const pierMap = textures.boardwalkMap.clone();
    pierMap.needsUpdate = true;
    pierMap.repeat.set(24, 3);
    const pierBump = textures.boardwalkBump.clone();
    pierBump.needsUpdate = true;
    pierBump.repeat.set(24, 3);
    deckMat = new THREE.MeshStandardMaterial({
      map: pierMap,
      bumpMap: pierBump,
      bumpScale: 0.4,
      emissive: '#3e2f1e',
      emissiveIntensity: 0.22,
      roughness: 0.78,
    });
  } else {
    deckMat = new THREE.MeshStandardMaterial({ color: '#dec296', roughness: 0.78 });
  }
  const railMat = new THREE.MeshStandardMaterial({ color: '#b89568', roughness: 0.8 });
  const pilingMat = new THREE.MeshStandardMaterial({ color: '#7c5c38', roughness: 0.88 });

  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(pier.length, 1.1, pier.width), deckMat);
  pierDeck.position.set(pier.x + pier.length / 2, 0.0, pier.y);
  pierDeck.receiveShadow = true;
  group.add(pierDeck);

  // Side wooden railings running out the full length of the Ocean Pier
  for (const zSign of [-1, 1]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(pier.length - 8, 1.2, 1.6), railMat);
    sideRail.position.set(pier.x + pier.length / 2, 6.2, pier.y + zSign * (pier.width / 2 - 2));
    group.add(sideRail);
  }

  for (let x = pier.x + 40; x <= pier.x + pier.length - 20; x += 95) {
    for (const zOff of [-pier.width / 2 + 4, pier.width / 2 - 4]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 18, 8), pilingMat);
      piling.position.set(x, -4, pier.y + zOff);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(2.3, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9e00').multiplyScalar(1.6) }),
      );
      lamp.position.set(x, 10.5, pier.y + zOff);
      group.add(piling, lamp);
    }
  }

  // 2. Palm Heights backyard glowing turquoise swimming pools
  const poolWaterMat = new THREE.MeshPhysicalMaterial({
    color: '#06b6d4',
    emissive: '#0891b2',
    emissiveIntensity: 0.35,
    roughness: 0.1,
    clearcoat: 1.0,
  });
  const poolDeckMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.7 });
  for (const pool of pools) {
    const border = new THREE.Mesh(new THREE.PlaneGeometry(pool.w + 10, pool.h + 10), poolDeckMat);
    border.rotation.x = -Math.PI / 2;
    border.position.set(pool.x + pool.w / 2, 0.32, pool.y + pool.h / 2);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(pool.w, pool.h), poolWaterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(pool.x + pool.w / 2, 0.4, pool.y + pool.h / 2);
    group.add(border, water);
  }

  // 3. Static heavy environmental props (containers, cranes, gazebos, bollards — umbrellas, chairs, benches, lifeguard towers & tailgate setups are dynamic!)
  for (const pr of props) {
    if (
      pr.kind === 'umbrella' ||
      pr.kind === 'lifeguard' ||
      pr.kind === 'beach_chair' ||
      pr.kind === 'bench' ||
      pr.kind === 'tailgate_canopy' ||
      pr.kind === 'tailgate_grill_prop' ||
      pr.kind === 'tailgate_cooler' ||
      pr.kind === 'tailgate_table' ||
      pr.kind === 'tailgate_speaker' ||
      pr.kind === 'tailgate_chair'
    ) {
      continue;
    }
    const obj = new THREE.Group();
    obj.position.set(pr.x, 0, pr.y);
    obj.rotation.y = pr.angle;

    if (pr.kind === 'container') {
      const tiers = Math.max(1, pr.stackHeight ?? 1);
      const tierColors = [
        pr.color,
        '#1d4ed8',
        '#c2410c',
        '#047857',
        '#b91c1c',
        '#0f766e',
      ];
      const brands = [
        pr.label ?? 'BOHR BAY FREIGHT',
        'PORT MARINA',
        'ATLANTIC LINE',
        'VICE CARGO',
        'OCEANIC 40FT',
        'BAYSIDE LOGISTICS',
      ];
      const metalDarkMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.75, roughness: 0.35 });
      const lockBarMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.88, roughness: 0.22 });

      for (let t = 0; t < tiers; t++) {
        const tierColor = t === 0 ? pr.color : tierColors[(Math.abs(Math.round(pr.x)) + t) % tierColors.length];
        const tierBrand = t === 0 ? (pr.label ?? 'BOHR BAY FREIGHT') : brands[(Math.abs(Math.round(pr.y)) + t) % brands.length];
        const serial = `MSCU ${184000 + ((Math.round(pr.x) * 7 + t * 131) % 799999)}`;
        const tex = createShippingContainerTexture(tierBrand, tierColor, serial);

        const bodyMat = new THREE.MeshStandardMaterial({
          color: '#ffffff',
          map: tex,
          roughness: 0.56,
          metalness: 0.32,
        });
        const endMat = new THREE.MeshStandardMaterial({
          color: tierColor,
          roughness: 0.58,
          metalness: 0.38,
        });

        const unitH = 26;
        const cy = unitH / 2 + t * unitH;
        const jx = t === 0 ? 0 : ((t % 2 === 0 ? 1 : -1) * 0.7);
        const jz = t === 0 ? 0 : (((Math.round(pr.x) + t) % 2 === 0 ? 1 : -1) * 0.5);

        const box = new THREE.Mesh(
          new THREE.BoxGeometry(84, unitH - 0.3, 36),
          [endMat, endMat, endMat, endMat, bodyMat, bodyMat],
        );
        box.position.set(jx, cy, jz);
        box.castShadow = true;
        box.receiveShadow = true;
        obj.add(box);

        // Dark corner twist-lock castings + double vertical steel end-door locking rods
        for (const sx of [-41.4, 41.4]) {
          for (const sz of [-17.4, 17.4]) {
            const corner = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 2.0), metalDarkMat);
            corner.position.set(jx + sx, cy + unitH / 2 - 1.2, jz + sz);
            obj.add(corner);
          }
          for (const rz of [-6.5, 6.5]) {
            const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, unitH - 3, 6), lockBarMat);
            rod.position.set(jx + sx + (sx > 0 ? 0.5 : -0.5), cy, jz + rz);
            obj.add(rod);
          }
        }
      }
    } else if (pr.kind === 'crane') {
      const mat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.42, metalness: 0.52 });
      const darkSteel = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.65 });
      const cabGlass = new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', emissive: '#38bdf8', emissiveIntensity: 0.25, roughness: 0.1, clearcoat: 1 });
      const beaconMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });

      const tower = new THREE.Mesh(new THREE.BoxGeometry(16, 148, 16), mat);
      tower.position.y = 74;
      tower.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(20, 14, 16), darkSteel);
      cab.position.set(8, 128, 0);
      const cabWin = new THREE.Mesh(new THREE.BoxGeometry(8, 9, 14.5), cabGlass);
      cabWin.position.set(14.8, 128.5, 0);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(156, 12, 12), mat);
      boom.position.set(42, 144, 0);
      const counterWeight = new THREE.Mesh(new THREE.BoxGeometry(24, 15, 16), darkSteel);
      counterWeight.position.set(-28, 144, 0);
      const trolley = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 14), darkSteel);
      trolley.position.set(78, 136, 0);
      const spreader = new THREE.Mesh(new THREE.BoxGeometry(42, 4, 20), mat);
      spreader.position.set(78, 98, 0);
      for (const cx of [62, 94]) {
        const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 38, 6), darkSteel);
        cable.position.set(cx, 117, 0);
        obj.add(cable);
      }
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 8), beaconMat);
      beacon.position.set(0, 152, 0);
      obj.add(tower, cab, cabWin, boom, counterWeight, trolley, spreader, beacon);
    } else if (pr.kind === 'bollard') {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(3.2, 3.6, 14, 8),
        new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7 }),
      );
      post.position.y = 7;
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(3.4, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(pr.color).multiplyScalar(1.6) }),
      );
      tip.position.y = 14.2;
      obj.add(post, tip);
    } else if (pr.kind === 'gazebo') {
      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(36, 38, 3, 8),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.6 }),
      );
      deck.position.y = 1.5;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(42, 18, 8),
        new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.5 }),
      );
      roof.position.y = 35;
      obj.add(deck, roof);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 1.5, 25, 6),
          new THREE.MeshStandardMaterial({ color: '#f8fafc' }),
        );
        col.position.set(Math.cos(a) * 30, 14, Math.sin(a) * 30);
        obj.add(col);
      }
    }

    group.add(obj);
  }

  return group;
}

/** Uniformed Neon PD Officer with dark navy uniform, peaked police cap & glowing cyan badge. */
export function buildUniformedOfficer(textures: CityTexturePack): CharacterVisual {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.45;
  group.add(shadow);

  const uniformMat = new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.6 });
  const badgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#38bdf8').multiplyScalar(1.7) });
  const skinMat = new THREE.MeshStandardMaterial({ color: '#e8b892', roughness: 0.65 });

  const buildLeg = (zOffset: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 10.5, zOffset);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(1.9, 6.2, 6, 8), uniformMat);
    leg.position.y = -4.6;
    pivot.add(leg);
    return pivot;
  };

  const leftLeg = buildLeg(-2.5);
  const rightLeg = buildLeg(2.5);
  group.add(leftLeg, rightLeg);

  const torsoGroup = new THREE.Group();
  group.add(torsoGroup);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 3.6, 10.6, 10), uniformMat);
  torso.scale.set(0.74, 1, 1.15);
  torso.position.y = 15.6;
  const badge = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 2.0), badgeMat);
  badge.position.set(3.2, 17.5, -1.8);
  torsoGroup.add(torso, badge);

  const buildArm = (zOffset: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(0, 19.6, zOffset);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, 5.4, 6, 8), uniformMat);
    arm.position.y = -4.0;
    pivot.add(arm);
    return pivot;
  };
  const leftArm = buildArm(-5.5);
  const rightArm = buildArm(5.5);
  torsoGroup.add(leftArm, rightArm);

  const head = new THREE.Mesh(new THREE.SphereGeometry(3.2, 12, 10), skinMat);
  head.position.y = 24.6;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.2, 2.2, 10), uniformMat);
  cap.position.y = 27.6;
  const brim = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.6, 5.2), badgeMat);
  brim.position.set(2.4, 26.8, 0);
  torsoGroup.add(head, cap, brim);

  return { group, torsoGroup, leftLeg, rightLeg, leftArm, rightArm };
}

export interface TrafficLightVisual {
  nodeId: string;
  nsRed: THREE.MeshBasicMaterial;
  nsYellow: THREE.MeshBasicMaterial;
  nsGreen: THREE.MeshBasicMaterial;
  ewRed: THREE.MeshBasicMaterial;
  ewYellow: THREE.MeshBasicMaterial;
  ewGreen: THREE.MeshBasicMaterial;
}

/**
 * Builds functioning 3D cantilevered Traffic Signal poles at major intersections AND crisp
 * red octagonal 3D STOP Signs at Palm Heights & residential side-street intersections.
 */
export function buildIntersectionTrafficControls(city: CityMap): {
  group: THREE.Group;
  trafficLights: TrafficLightVisual[];
} {
  const group = new THREE.Group();
  const trafficLights: TrafficLightVisual[] = [];

  const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.75, roughness: 0.35 });
  const housingMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.45, roughness: 0.55 });
  const galvMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.88, roughness: 0.24 });
  const stopTex = createStopSignTexture();
  const stopFaceMat = new THREE.MeshStandardMaterial({
    map: stopTex,
    transparent: true,
    alphaTest: 0.4,
    roughness: 0.42,
    side: THREE.FrontSide,
  });

  const lensGeo = new THREE.CircleGeometry(1.85, 10);
  const stopGeo = new THREE.PlaneGeometry(14, 14);
  const stopBackMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.65, roughness: 0.4 });

  for (const node of city.intersections) {
    if (node.control === 'traffic_light') {
      const nsRed = new THREE.MeshBasicMaterial({ color: '#3b0a0a' });
      const nsYellow = new THREE.MeshBasicMaterial({ color: '#3b2406' });
      const nsGreen = new THREE.MeshBasicMaterial({ color: '#052e16' });
      const ewRed = new THREE.MeshBasicMaterial({ color: '#3b0a0a' });
      const ewYellow = new THREE.MeshBasicMaterial({ color: '#3b2406' });
      const ewGreen = new THREE.MeshBasicMaterial({ color: '#052e16' });

      // Two diagonal corners of the major intersection box
      const corners: Array<{ dx: number; dz: number; armX: number; armZ: number }> = [
        { dx: -78, dz: -78, armX: 40, armZ: 40 },
        { dx: 78, dz: 78, armX: -40, armZ: -40 },
      ];

      for (const c of corners) {
        const assembly = new THREE.Group();
        assembly.position.set(node.x + c.dx, 0, node.y + c.dz);

        const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.85, 52, 8), poleMat);
        pole.position.y = 26;
        pole.castShadow = true;
        assembly.add(pole);

        // Horizontal mast arms reaching over both lane directions
        const armNS = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(c.armX), 1.4, 1.4), poleMat);
        armNS.position.set(c.armX * 0.5, 48, 0);
        assembly.add(armNS);

        const armEW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, Math.abs(c.armZ)), poleMat);
        armEW.position.set(0, 48, c.armZ * 0.5);
        assembly.add(armEW);

        // N-S facing signal head hanging over the E-W arm
        const boxNS = new THREE.Mesh(new THREE.BoxGeometry(4.8, 13.8, 4.4), housingMat);
        boxNS.position.set(c.armX * 0.85, 43.5, 0);
        assembly.add(boxNS);
        for (const faceDir of [-1, 1]) {
          const r = new THREE.Mesh(lensGeo, nsRed);
          r.position.set(c.armX * 0.85, 47.4, faceDir * 2.3);
          if (faceDir < 0) r.rotation.y = Math.PI;
          const y = new THREE.Mesh(lensGeo, nsYellow);
          y.position.set(c.armX * 0.85, 43.5, faceDir * 2.3);
          if (faceDir < 0) y.rotation.y = Math.PI;
          const g = new THREE.Mesh(lensGeo, nsGreen);
          g.position.set(c.armX * 0.85, 39.6, faceDir * 2.3);
          if (faceDir < 0) g.rotation.y = Math.PI;
          assembly.add(r, y, g);
        }

        // E-W facing signal head hanging over the N-S arm
        const boxEW = new THREE.Mesh(new THREE.BoxGeometry(4.4, 13.8, 4.8), housingMat);
        boxEW.position.set(0, 43.5, c.armZ * 0.85);
        assembly.add(boxEW);
        for (const faceDir of [-1, 1]) {
          const r = new THREE.Mesh(lensGeo, ewRed);
          r.position.set(faceDir * 2.3, 47.4, c.armZ * 0.85);
          r.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
          const y = new THREE.Mesh(lensGeo, ewYellow);
          y.position.set(faceDir * 2.3, 43.5, c.armZ * 0.85);
          y.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
          const g = new THREE.Mesh(lensGeo, ewGreen);
          g.position.set(faceDir * 2.3, 39.6, c.armZ * 0.85);
          g.rotation.y = faceDir > 0 ? Math.PI / 2 : -Math.PI / 2;
          assembly.add(r, y, g);
        }

        group.add(assembly);
      }

      trafficLights.push({
        nodeId: node.id,
        nsRed,
        nsYellow,
        nsGreen,
        ewRed,
        ewYellow,
        ewGreen,
      });
    } else if (node.control === 'stop_sign') {
      // Crisp red octagonal 3D STOP signs on corners of Palm Heights & residential feeder intersections!
      const off = node.district === 'palm_heights' ? 50 : 66;
      const signs: Array<{ dx: number; dz: number; rotY: number }> = [
        { dx: off, dz: off, rotY: 0 },
        { dx: -off, dz: -off, rotY: Math.PI },
        { dx: -off, dz: off, rotY: -Math.PI / 2 },
        { dx: off, dz: -off, rotY: Math.PI / 2 },
      ];

      for (const s of signs) {
        const postGrp = new THREE.Group();
        postGrp.position.set(node.x + s.dx, 0, node.y + s.dz);

        // Galvanized steel metal pole stopping cleanly below the octagon face (zero overlap!)
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 20.2, 8), galvMat);
        post.position.y = 10.1;
        post.castShadow = true;

        const signBoard = new THREE.Mesh(stopGeo, stopFaceMat);
        signBoard.position.y = 26.5;
        signBoard.rotation.y = s.rotY;
        signBoard.translateZ(0.85);

        const backPlate = new THREE.Mesh(new THREE.CircleGeometry(6.2, 8), stopBackMat);
        backPlate.position.set(0, 26.5, 0);
        backPlate.rotation.y = s.rotY + Math.PI;
        backPlate.translateZ(0.35);

        postGrp.add(post, signBoard, backPlate);
        group.add(postGrp);
      }
    }
  }

  return { group, trafficLights };
}

export {
  buildCornerStoreInterior,
  buildDinerInterior,
  buildGasStationInterior,
  buildGunShopInterior,
  buildJonJonHouseInterior,
  buildParkingGarageInterior,
} from './InteriorBuilders';

/** Builds a unique branded district Gas Station (Kwik Trip, Eleventy Seven, Suncoast, Harbor Diesel, Cypress Express). */
export function buildGasStation(spec: GasStationSpec, textures?: CityTexturePack): THREE.Group {
  const group = new THREE.Group();

  // Tier 4 oil-stained poured concrete forecourt slab covering the parcel (drives straight into pump bays)
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(spec.w, spec.h),
    new THREE.MeshStandardMaterial({
      color: '#9aa2ad',
      map: textures?.garageSlabMap ?? textures?.concreteMap,
      bumpMap: textures?.concreteBump,
      bumpScale: 0.75,
      roughness: 0.78,
    }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(spec.x + spec.w / 2, 0.34, spec.y + spec.h / 2);
  pad.receiveShadow = true;
  group.add(pad);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: spec.primaryColor,
    roughness: 0.36,
    metalness: 0.18,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: spec.secondaryColor,
    map: textures?.brickMap ?? textures?.stuccoMap,
    bumpMap: textures?.brickBump ?? textures?.stuccoBump,
    bumpScale: 0.65,
    roughness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({ color: spec.accentColor, roughness: 0.42 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.72, roughness: 0.28 });
  const winGlowMat = new THREE.MeshPhysicalMaterial({
    color: '#1e293b',
    emissive: '#fef3c7',
    emissiveIntensity: 0.36,
    roughness: 0.08,
    metalness: 0.25,
    clearcoat: 1.0,
    envMapIntensity: 1.9,
  });

  // 1. Human-Scale Convenience Store Building (`spec.storeRect`, 46u tall with integrated brand fascia!)
  const sr = spec.storeRect;
  const storeH = 46;
  const storeBody = new THREE.Mesh(new THREE.BoxGeometry(sr.w, storeH, sr.h), secondaryMat);
  storeBody.position.set(sr.x + sr.w / 2, storeH / 2, sr.y + sr.h / 2);
  storeBody.castShadow = true;
  storeBody.receiveShadow = true;

  // Brand fascia band wrapping all 4 walls (+ tri-stripe for Eleventy Seven!)
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(sr.w + 4, 8.5, sr.h + 4), primaryMat);
  fascia.position.set(sr.x + sr.w / 2, storeH - 4.5, sr.y + sr.h / 2);
  const accentBand = new THREE.Mesh(new THREE.BoxGeometry(sr.w + 4.8, 3.0, sr.h + 4.8), accentMat);
  accentBand.position.set(
    sr.x + sr.w / 2,
    spec.layout === 'corner_l' ? storeH - 10.5 : storeH - 0.4,
    sr.y + sr.h / 2,
  );

  // Integrated fascia lettering printed directly onto the convenience store front (NO generic rooftop box!)
  const frontDir = spec.pumpY > sr.y + sr.h / 2 ? 1 : -1;
  const doorFaceZ = frontDir > 0 ? sr.y + sr.h + 0.5 : sr.y - 0.5;
  const storeWindows = new THREE.Mesh(new THREE.BoxGeometry(sr.w * 0.78, 20, 1.5), winGlowMat);
  storeWindows.position.set(sr.x + sr.w / 2, 16, doorFaceZ);

  const fasciaNameTex = createWallPaintedSignTexture(spec.name, 1, spec.accentColor);
  const fasciaName = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(sr.w * 0.68, 128), 11),
    new THREE.MeshBasicMaterial({ map: fasciaNameTex, transparent: true, side: THREE.FrontSide }),
  );
  fasciaName.position.set(sr.x + sr.w / 2, storeH - 4.5, doorFaceZ + frontDir * 2.1);
  if (frontDir < 0) fasciaName.rotation.y = Math.PI;

  // 2x wider, unmistakably distinct illuminated double glass storefront entrance doors facing the pumps!
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.16 });
  const doorX = spec.cashierX;
  const doorZ = doorFaceZ + frontDir * 0.6;
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(36, 29, 2.2), chromeMat);
  doorFrame.position.set(doorX, 14.5, doorZ);
  const doorGlass = new THREE.Mesh(
    new THREE.BoxGeometry(32, 26, 2.6),
    new THREE.MeshPhysicalMaterial({
      color: '#1e3a5f',
      emissive: '#fef3c7',
      emissiveIntensity: 0.42,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
    }),
  );
  doorGlass.position.set(doorX, 14.5, doorZ);
  const doorMullion = new THREE.Mesh(new THREE.BoxGeometry(1.4, 27, 3.0), chromeMat);
  doorMullion.position.set(doorX, 14.5, doorZ);
  const pushBarL = new THREE.Mesh(new THREE.BoxGeometry(11, 1.1, 3.4), chromeMat);
  pushBarL.position.set(doorX - 8, 13.0, doorZ);
  const pushBarR = pushBarL.clone();
  pushBarR.position.x = doorX + 8;
  const doorCanopy = new THREE.Mesh(new THREE.BoxGeometry(42, 2.2, 10), accentMat);
  doorCanopy.position.set(doorX, 30.8, doorZ + frontDir * 4.5);
  const openTex = createNeonSignTexture('OPEN • ENTER', '#22c55e');
  const openSign = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 5.6),
    new THREE.MeshBasicMaterial({ map: openTex, side: THREE.FrontSide }),
  );
  openSign.position.set(doorX, 33.8, doorZ + frontDir * 1.6);
  if (frontDir < 0) openSign.rotation.y = Math.PI;
  const welcomeMat = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 12),
    new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.92 }),
  );
  welcomeMat.rotation.x = -Math.PI / 2;
  welcomeMat.position.set(doorX, 0.44, doorZ + frontDir * 8.5);

  group.add(
    storeBody,
    fascia,
    accentBand,
    storeWindows,
    fasciaName,
    doorFrame,
    doorGlass,
    doorMullion,
    pushBarL,
    pushBarR,
    doorCanopy,
    openSign,
    welcomeMat,
  );

  // Separate Illuminated Roadside Gas Price Monument Pylon in the parking lot ($3.50–$4.95 randomized prices!)
  const pylonX = spec.x + 18;
  const pylonZ = frontDir > 0 ? spec.y + spec.h - 16 : spec.y + 16;
  const pylonTex = createGasPylonTexture(spec);
  const pylonFaceMat = new THREE.MeshBasicMaterial({ map: pylonTex, side: THREE.FrontSide });
  const pylonPostGeo = new THREE.CylinderGeometry(1.5, 1.9, 28, 8);
  const postL = new THREE.Mesh(pylonPostGeo, darkMetalMat);
  postL.position.set(pylonX - 10, 14, pylonZ);
  const postR = new THREE.Mesh(pylonPostGeo, darkMetalMat);
  postR.position.set(pylonX + 10, 14, pylonZ);
  const pylonBox = new THREE.Mesh(new THREE.BoxGeometry(30, 58, 5.2), darkMetalMat);
  pylonBox.position.set(pylonX, 53, pylonZ);
  pylonBox.castShadow = true;
  const pylonGeo = new THREE.PlaneGeometry(28.5, 56);
  const pylonFront = new THREE.Mesh(pylonGeo, pylonFaceMat);
  pylonFront.position.set(pylonX, 53, pylonZ + 2.75);
  const pylonBack = new THREE.Mesh(pylonGeo, pylonFaceMat);
  pylonBack.position.set(pylonX, 53, pylonZ - 2.75);
  pylonBack.rotation.y = Math.PI;
  const pylonBase = new THREE.Mesh(
    new THREE.BoxGeometry(34, 4.5, 12),
    new THREE.MeshStandardMaterial({ color: '#64748b', map: textures?.concreteMap, roughness: 0.85 }),
  );
  pylonBase.position.set(pylonX, 2.25, pylonZ);
  group.add(postL, postR, pylonBase, pylonBox, pylonFront, pylonBack);

  // 2. Fuel Pump Helper
  const addPumpIsland = (ix: number, iz: number, pumpsCount: number): void => {
    const island = new THREE.Mesh(new THREE.BoxGeometry(58, 2.2, 14), secondaryMat);
    island.position.set(ix, 1.1, iz);
    group.add(island);
    const step = pumpsCount > 1 ? 26 : 0;
    for (let k = 0; k < pumpsCount; k++) {
      const px = ix + (k - (pumpsCount - 1) / 2) * step;
      const body = new THREE.Mesh(new THREE.BoxGeometry(8.5, 13, 6.2), primaryMat);
      body.position.set(px, 8.7, iz);
      const top = new THREE.Mesh(new THREE.BoxGeometry(9.2, 2.4, 6.8), accentMat);
      top.position.set(px, 16, iz);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(5.5, 3.6, 6.6), winGlowMat);
      screen.position.set(px, 10.5, iz);
      group.add(body, top, screen);
    }
  };

  // 3. Unique Canopy & Layout Architecture per Gas Station!
  const canopyGroup = new THREE.Group();
  canopyGroup.position.set(spec.pumpX, 0, spec.pumpY);
  const canopyH = spec.layout === 'truck_bay' ? 48 : 42;
  const canopyW = spec.layout === 'parallel_dual' || spec.layout === 'truck_bay' ? 148 : 118;
  const canopyD = spec.layout === 'corner_l' ? 92 : 76;

  if (spec.layout === 'angled_surf') {
    canopyGroup.rotation.y = 0.24;
  }

  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(canopyW, 5.5, canopyD), secondaryMat);
  roofSlab.position.y = canopyH;
  roofSlab.castShadow = true;
  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(canopyW + 3, 2.6, canopyD + 3), primaryMat);
  roofTrim.position.y = canopyH + 2.5;
  canopyGroup.add(roofSlab, roofTrim);

  if (spec.layout === 'drive_thru') {
    const gable = new THREE.Mesh(new THREE.ConeGeometry(canopyD * 0.55, 14, 4), accentMat);
    gable.rotation.y = Math.PI / 4;
    gable.scale.set(1.6, 1, 1);
    gable.position.y = canopyH + 9;
    canopyGroup.add(gable);
  }

  const ceilingGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(canopyW * 0.75, canopyD * 0.65),
    new THREE.MeshBasicMaterial({ color: '#fffdf5', side: THREE.DoubleSide }),
  );
  ceilingGlow.rotation.x = Math.PI / 2;
  ceilingGlow.position.y = canopyH - 2.9;
  canopyGroup.add(ceilingGlow);

  for (const cx of [-canopyW * 0.36, canopyW * 0.36]) {
    for (const cz of [-canopyD * 0.32, canopyD * 0.32]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.2, canopyH, 8), secondaryMat);
      col.position.set(cx, canopyH / 2, cz);
      canopyGroup.add(col);
    }
  }
  group.add(canopyGroup);

  if (spec.layout === 'parallel_dual') {
    addPumpIsland(spec.pumpX - 38, spec.pumpY, 2);
    addPumpIsland(spec.pumpX + 38, spec.pumpY, 2);
  } else if (spec.layout === 'corner_l') {
    addPumpIsland(spec.pumpX, spec.pumpY - 18, 2);
    addPumpIsland(spec.pumpX, spec.pumpY + 22, 1);
  } else if (spec.layout === 'angled_surf') {
    addPumpIsland(spec.pumpX - 24, spec.pumpY, 2);
    // Colorful outdoor surfboard rack beside the pumps!
    const rackColors = ['#06b6d4', '#ff3ea5', '#facc15'];
    for (let b = 0; b < 3; b++) {
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(4, 18, 1.4),
        new THREE.MeshStandardMaterial({ color: rackColors[b], roughness: 0.35 }),
      );
      board.position.set(spec.pumpX + 46 + b * 6, 9, spec.pumpY);
      board.rotation.x = 0.15;
      group.add(board);
    }
  } else if (spec.layout === 'truck_bay') {
    addPumpIsland(spec.pumpX, spec.pumpY, 2);
    // Industrial oil drums beside the harbor diesel bay
    for (let d = 0; d < 3; d++) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 8.5, 10), accentMat);
      drum.position.set(spec.x + 28 + d * 8, 4.25, spec.pumpY + 34);
      group.add(drum);
    }
  } else {
    addPumpIsland(spec.pumpX, spec.pumpY, 2);
  }

  return group;
}

/** Builds a spinning coastal boardwalk Ferris Wheel landmark with 12 pastel passenger gondolas. */
export function buildCoastalFerrisWheel(x: number, z: number): {
  group: THREE.Group;
  wheel: THREE.Group;
} {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const deckMat = new THREE.MeshStandardMaterial({ color: '#d4b689', roughness: 0.8 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', metalness: 0.5, roughness: 0.35 });
  const rimNeonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3ea5').multiplyScalar(1.3) });
  const hubY = 92;
  const radius = 68;

  const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(84, 3, 84), deckMat);
  baseDeck.position.y = 1.5;
  group.add(baseDeck);

  // Two sturdy A-frame support legs
  for (const zSide of [-12, 12]) {
    for (const xTilt of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 98, 8), steelMat);
      leg.position.set(xTilt * 22, hubY / 2, zSide);
      leg.rotation.z = xTilt * 0.44;
      group.add(leg);
    }
  }

  const wheel = new THREE.Group();
  wheel.position.set(0, hubY, 0);

  for (const zOff of [-6, 6]) {
    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(radius, 1.8, 8, 32), rimNeonMat);
    outerRim.position.z = zOff;
    const innerRim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.56, 1.2, 6, 24), steelMat);
    innerRim.position.z = zOff;
    wheel.add(outerRim, innerRim);
  }

  const gondolaColors = ['#38bdf8', '#facc15', '#34d399', '#f472b6'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const gx = Math.cos(a) * radius;
    const gy = Math.sin(a) * radius;

    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, radius * 2, 6), steelMat);
    spoke.rotation.z = a;
    wheel.add(spoke);

    const gondola = new THREE.Mesh(
      new THREE.BoxGeometry(8, 9, 10),
      new THREE.MeshStandardMaterial({ color: gondolaColors[i % gondolaColors.length], roughness: 0.4 }),
    );
    gondola.position.set(gx, gy, 0);
    wheel.add(gondola);
  }

  const axle = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 28, 12), steelMat);
  axle.rotation.x = Math.PI / 2;
  wheel.add(axle);

  group.add(wheel);
  return { group, wheel };
}

/** Builds a tall red-and-white striped Marina Headland Lighthouse with rotating searchlight beam. */
export function buildMarinaLighthouse(x: number, z: number): {
  group: THREE.Group;
  beam: THREE.Object3D;
} {
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const stoneMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.62 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.75, roughness: 0.35 });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(28, 34, 14, 10), stoneMat);
  plinth.position.y = 7;
  group.add(plinth);

  const rings = 5;
  const ringH = 22;
  for (let i = 0; i < rings; i++) {
    const rBot = 17 - i * 1.4;
    const rTop = 17 - (i + 1) * 1.4;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBot, ringH, 14),
      i % 2 === 0 ? whiteMat : redMat,
    );
    seg.position.y = 14 + ringH / 2 + i * ringH;
    seg.castShadow = true;
    group.add(seg);
  }

  const topY = 14 + rings * ringH;
  const balcony = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 11.5, 4, 14), ironMat);
  balcony.position.y = topY + 2;
  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(8.5, 8.5, 14, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fef08a').multiplyScalar(1.8) }),
  );
  lantern.position.y = topY + 11;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(10.5, 11, 12), redMat);
  cap.position.y = topY + 23;
  group.add(balcony, lantern, cap);

  const beam = new THREE.Group();
  beam.position.set(0, topY + 11, 0);
  const beamMat = new THREE.MeshBasicMaterial({
    color: '#fef08a',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  for (const dir of [-1, 1]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(34, 240, 12, 1, true), beamMat);
    cone.rotation.z = (dir * Math.PI) / 2;
    cone.position.x = dir * 120;
    beam.add(cone);
  }
  group.add(beam);

  return { group, beam };
}

/** Builds a launchable 3D beach/street prop (umbrella, lounger + cooler, lifeguard tower, or bench). */
export function buildDynamicPropMesh(
  kind: DynamicPropEntity['kind'],
  color: string,
): THREE.Group {
  const obj = new THREE.Group();
  if (kind === 'umbrella') {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.7, 0.7, 16, 6),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.5 }),
    );
    pole.position.y = 8;
    const top = new THREE.Mesh(
      new THREE.ConeGeometry(13, 5.2, 8),
      new THREE.MeshStandardMaterial({ color, roughness: 0.58 }),
    );
    top.position.y = 16.5;
    top.castShadow = true;
    obj.add(pole, top);
  } else if (kind === 'beach_chair') {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
    const fabricMat = new THREE.MeshStandardMaterial({ color, roughness: 0.65 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.2, 14), fabricMat);
    seat.position.set(0, 2.6, 0);
    const back = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.2, 7.5), fabricMat);
    back.position.set(0, 5.4, -7.2);
    back.rotation.x = -0.58;
    const legF = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 1.1), frameMat);
    legF.position.set(0, 1.2, 5.2);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 1.1), frameMat);
    legB.position.set(0, 1.2, -5.2);
    const cooler = new THREE.Mesh(
      new THREE.BoxGeometry(5.2, 4.2, 4.0),
      new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.4 }),
    );
    cooler.position.set(6.4, 2.1, 1.2);
    const coolerLid = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.9, 4.3), frameMat);
    coolerLid.position.set(6.4, 4.4, 1.2);
    obj.add(seat, back, legF, legB, cooler, coolerLid);
  } else if (kind === 'lifeguard') {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(20, 14, 20),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 }),
    );
    cabin.position.y = 19;
    cabin.castShadow = true;
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(17, 7, 4),
      new THREE.MeshStandardMaterial({ color: '#ff3ea5', roughness: 0.5 }),
    );
    roof.position.y = 29;
    roof.rotation.y = Math.PI / 4;
    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(16, 12, 16),
      new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.8 }),
    );
    legs.position.y = 6;
    obj.add(legs, cabin, roof);
  } else if (kind === 'tailgate_canopy') {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.72, roughness: 0.35 });
    const tentMat = new THREE.MeshStandardMaterial({ color, roughness: 0.68 });
    const roof = new THREE.Mesh(new THREE.ConeGeometry(32, 11.5, 4), tentMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 28.5;
    roof.castShadow = true;
    const valance = new THREE.Mesh(
      new THREE.BoxGeometry(44, 3.2, 44),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72 }),
    );
    valance.position.y = 22.8;
    obj.add(roof, valance);
    for (const lx of [-20, 20]) {
      for (const lz of [-20, 20]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 22.5, 6), steelMat);
        leg.position.set(lx, 11.25, lz);
        obj.add(leg);
      }
    }
  } else if (kind === 'tailgate_grill_prop') {
    const weberMat = new THREE.MeshPhysicalMaterial({ color: '#111827', roughness: 0.24, clearcoat: 0.8 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.75, roughness: 0.3 });
    const emberMat = new THREE.MeshBasicMaterial({ color: '#f97316' });
    const bratMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.52 });
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 12, 8, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5),
      weberMat,
    );
    bowl.position.y = 10.2;
    const lid = new THREE.Mesh(
      new THREE.SphereGeometry(5.7, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
      weberMat,
    );
    lid.position.set(4.6, 12.4, -1.2);
    lid.rotation.z = -1.05;
    const coals = new THREE.Mesh(new THREE.CircleGeometry(4.8, 12), emberMat);
    coals.rotation.x = -Math.PI / 2;
    coals.position.y = 9.9;
    obj.add(bowl, lid, coals);
    for (let l = 0; l < 3; l++) {
      const a = (l / 3) * Math.PI * 2;
      const gLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 8.6, 6), steelMat);
      gLeg.position.set(Math.cos(a) * 3.4, 4.3, Math.sin(a) * 3.4);
      obj.add(gLeg);
    }
    for (let b = -2; b <= 2; b++) {
      const brat = new THREE.Mesh(new THREE.CapsuleGeometry(0.58, 3.2, 4, 6), bratMat);
      brat.rotation.z = Math.PI / 2;
      brat.position.set(0, 10.7, b * 1.5);
      obj.add(brat);
    }
  } else if (kind === 'tailgate_cooler') {
    const coolerMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(11.4, 7.2, 7.4), coolerMat);
    body.position.y = 3.6;
    body.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(12.0, 1.5, 7.9), whiteMat);
    lid.position.y = 7.7;
    obj.add(body, lid);
  } else if (kind === 'tailgate_table') {
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.62 });
    const trimMat = new THREE.MeshStandardMaterial({ color, roughness: 0.68 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.65, roughness: 0.35 });
    const cupMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(26, 1.4, 12), whiteMat);
    top.position.y = 9.2;
    top.castShadow = true;
    const runner = new THREE.Mesh(new THREE.BoxGeometry(24, 0.35, 5.2), trimMat);
    runner.position.y = 10.0;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(22, 8.8, 1.4), steelMat);
    legs.position.y = 4.4;
    obj.add(top, runner, legs);
    for (let c = 0; c < 4; c++) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.6, 2.2, 7), cupMat);
      cup.position.set(-8 + c * 5.2, 11.2, (c % 2 === 0 ? -1 : 1) * 2.4);
      obj.add(cup);
    }
  } else if (kind === 'tailgate_speaker') {
    const cabMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });
    const grillMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.55, roughness: 0.4 });
    const glowMat = new THREE.MeshBasicMaterial({ color });
    const standMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 4.2, 6.2, 8), standMat);
    base.position.y = 3.1;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(9.2, 12.8, 7.6), cabMat);
    cab.position.y = 11.6;
    cab.castShadow = true;
    const face = new THREE.Mesh(new THREE.BoxGeometry(8.2, 11.6, 0.5), grillMat);
    face.position.set(0, 11.6, 3.9);
    const woofer = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.42, 8, 16), glowMat);
    woofer.position.set(0, 9.6, 4.2);
    const tweeter = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.28, 6, 12), glowMat);
    tweeter.position.set(0, 14.8, 4.2);
    obj.add(base, cab, face, woofer, tweeter);
  } else if (kind === 'tailgate_chair') {
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.68, roughness: 0.35 });
    const fabricMat = new THREE.MeshStandardMaterial({ color, roughness: 0.72 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.1, 7.2), fabricMat);
    seat.position.y = 4.2;
    const back = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.4, 1.1), fabricMat);
    back.position.set(0, 7.2, -3.2);
    back.rotation.x = -0.18;
    for (const sx of [-3.2, 3.2]) {
      const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 4.4, 5), steelMat);
      legF.position.set(sx, 2.2, 2.8);
      const legB = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 7.2, 5), steelMat);
      legB.position.set(sx, 3.6, -2.8);
      obj.add(legF, legB);
    }
    obj.add(seat, back);
  } else {
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.7, roughness: 0.35 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(24, 2.2, 7.2), woodMat);
    seat.position.y = 4.5;
    const back = new THREE.Mesh(new THREE.BoxGeometry(24, 4.8, 1.4), woodMat);
    back.position.set(0, 8.0, -3.2);
    for (const lx of [-10, 10]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.2, 7.6), ironMat);
      leg.position.set(lx, 2.6, 0);
      obj.add(leg);
    }
    obj.add(seat, back);
  }
  return obj;
}

export interface LambeauNorthRig {
  group: THREE.Group;
  tailgaters: Array<{
    root: THREE.Group;
    torso: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    baseY: number;
    baseRotY: number;
    phase: number;
    style: 'cheer' | 'drink' | 'drunk' | 'dance' | 'toss';
  }>;
  grillSmokes: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    baseZ: number;
    phase: number;
  }>;
  cornholeCourts: Array<{
    cx: number;
    cz: number;
    bags: Array<{
      mesh: THREE.Mesh;
      isGreen: boolean;
      fromX: number;
      fromZ: number;
      targetBoardX: number;
      targetSide: -1 | 1;
      state: 'queued' | 'flying' | 'hole_drop' | 'landed';
      outcome: 'hole' | 'board' | 'ground';
      flightT: number;
      endX: number;
      endY: number;
      endZ: number;
      slideX: number;
      tiltZ: number;
      stackIndex: number;
    }>;
    activeIdx: number;
    cooldown: number;
  }>;
  flags: Array<{
    mesh: THREE.Mesh;
    phase: number;
  }>;
  drunkGrillmaster: {
    root: THREE.Group;
    torso: THREE.Group;
    rightArm: THREE.Group;
    baseRotY: number;
  } | null;
  fireworks: Array<{
    baseX: number;
    baseZ: number;
    phase: number;
    particles: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }>;
  }>;
  redrawJumbotron: (step: number) => void;
}

/**
 * Builds the non-interactive Lambeau North Football Stadium Bowl + Giant Cheesehead,
 * complete 4-sided perimeter fence with single South Entry Gate Archway, narrow North Jackson
 * spigot guardrails, striped parking lot, Weber kettle grills with bratwursts, cornhole/bags
 * courts, and 48+ animated green-and-gold tailgaters.
 */
export function buildLambeauNorthComplex(textures: CityTexturePack): LambeauNorthRig {
  const group = new THREE.Group();
  const tailgaters: LambeauNorthRig['tailgaters'] = [];
  const grillSmokes: LambeauNorthRig['grillSmokes'] = [];
  const cornholeCourts: LambeauNorthRig['cornholeCourts'] = [];
  const flags: LambeauNorthRig['flags'] = [];
  const fireworks: LambeauNorthRig['fireworks'] = [];
  let drunkGrillmaster: LambeauNorthRig['drunkGrillmaster'] = null;

  const E = LAMBEAU_ENCLAVE;
  const A = LAMBEAU_APPROACH;

  const greenSteelMat = new THREE.MeshStandardMaterial({
    color: '#14532d',
    map: textures.corrugatedMetalMap,
    bumpMap: textures.corrugatedMetalBump,
    bumpScale: 0.65,
    roughness: 0.54,
    metalness: 0.32,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    color: '#8c4432',
    map: textures.brickMap,
    bumpMap: textures.brickBump,
    bumpScale: 0.85,
    roughness: 0.84,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.38,
    metalness: 0.25,
  });
  const cheddarMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    emissive: '#d97706',
    emissiveIntensity: 0.32,
    roughness: 0.45,
  });
  const cheeseHoleMat = new THREE.MeshStandardMaterial({
    color: '#a16207',
    roughness: 0.72,
  });
  const darkArchMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.8 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.34 });
  const fencePanelMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.62,
    roughness: 0.46,
    transparent: true,
    opacity: 0.78,
  });
  const floodGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fef9c3').multiplyScalar(2.0),
  });
  const whitePaintMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });

  // 1. Instanced white parking stall dividers matching every LAMBEAU_PARKING_STALLS bay (1 draw call!)
  const stallBarGeo = new THREE.PlaneGeometry(2.4, 52);
  const stallDummy = new THREE.Object3D();
  const stallInst = new THREE.InstancedMesh(stallBarGeo, whitePaintMat, LAMBEAU_PARKING_STALLS.length);
  LAMBEAU_PARKING_STALLS.forEach((stItem, idx) => {
    const isEW = Math.abs(Math.cos(stItem.angle)) > 0.5;
    stallDummy.position.set(
      stItem.x + (isEW ? 0 : -29),
      0.38,
      stItem.y + (isEW ? -30 : 0),
    );
    stallDummy.rotation.set(-Math.PI / 2, 0, isEW ? Math.PI / 2 : 0);
    stallDummy.updateMatrix();
    stallInst.setMatrixAt(idx, stallDummy.matrix);
  });
  stallInst.instanceMatrix.needsUpdate = true;
  group.add(stallInst);

  // 2. Towering Non-Interactive Football Stadium Bowl overlooking the entire tailgate lot
  const st = E.stadiumRect;
  const stCx = st.x + st.w * 0.5;
  const stCz = st.y + st.h * 0.5;
  const stadiumGroup = new THREE.Group();
  stadiumGroup.position.set(stCx, 0, stCz);

  const lowerBowl = new THREE.Mesh(new THREE.BoxGeometry(st.w * 0.96, 62, st.h * 0.92), brickMat);
  lowerBowl.position.y = 31;
  lowerBowl.castShadow = true;
  lowerBowl.receiveShadow = true;
  stadiumGroup.add(lowerBowl);

  for (let i = -9; i <= 9; i++) {
    const arch = new THREE.Mesh(new THREE.BoxGeometry(58, 34, 8), darkArchMat);
    arch.position.set(i * 108, 22, st.h * 0.46 + 1);
    stadiumGroup.add(arch);
  }

  const upperBowl = new THREE.Mesh(new THREE.BoxGeometry(st.w * 0.92, 118, st.h * 0.84), greenSteelMat);
  upperBowl.position.y = 62 + 59;
  upperBowl.castShadow = true;
  stadiumGroup.add(upperBowl);

  for (const sideX of [-1, 1]) {
    const wing = new THREE.Mesh(
      new THREE.CylinderGeometry(st.h * 0.42, st.h * 0.46, 174, 18),
      greenSteelMat,
    );
    wing.position.set(sideX * (st.w * 0.44), 87, 0);
    wing.castShadow = true;
    stadiumGroup.add(wing);
  }

  const goldBandLow = new THREE.Mesh(new THREE.BoxGeometry(st.w * 0.96, 9, st.h * 0.91), goldMat);
  goldBandLow.position.y = 65;
  const goldBandTop = new THREE.Mesh(new THREE.BoxGeometry(st.w * 0.93, 12, st.h * 0.86), goldMat);
  goldBandTop.position.y = 178;
  stadiumGroup.add(goldBandLow, goldBandTop);

  // Dynamic Animated Game-Day Jumbotron CanvasTexture (north scoreboard + south plaza ribbon)
  const jumboCanvas = document.createElement('canvas');
  jumboCanvas.width = 512;
  jumboCanvas.height = 128;
  const jumboCtx = jumboCanvas.getContext('2d')!;
  const jumboTex = new THREE.CanvasTexture(jumboCanvas);
  jumboTex.colorSpace = THREE.SRGBColorSpace;
  let lastJumboStep = -1;
  const redrawJumbotron = (step: number): void => {
    const s = ((Math.floor(step) % 4) + 4) % 4;
    if (s === lastJumboStep) return;
    lastJumboStep = s;
    const msgs: Array<[string, string]> = [
      ['TOUCHDOWN! GREEN & GOLD', 'HOME 28  •  VISITORS 10'],
      ['LAMBEAU NORTH STADIUM', 'GAME DAY • LOUDEST LOT IN WI'],
      ['MAKE SOME NOISE!!', '3RD & GOAL • RED ZONE'],
      ['WISCONSIN TAILGATE TRADITION', 'GRAB A FREE BRAT @ RV ROW'],
    ];
    const [topTxt, subTxt] = msgs[s];
    const jGrad = jumboCtx.createLinearGradient(0, 0, 512, 128);
    jGrad.addColorStop(0, '#0b3d1e');
    jGrad.addColorStop(0.5, '#14532d');
    jGrad.addColorStop(1, '#0b3d1e');
    jumboCtx.fillStyle = jGrad;
    jumboCtx.fillRect(0, 0, 512, 128);
    jumboCtx.fillStyle = 'rgba(250, 204, 21, 0.14)';
    for (let yx = 32; yx < 512; yx += 64) {
      jumboCtx.fillRect(yx, 10, 2, 108);
    }
    jumboCtx.strokeStyle = '#facc15';
    jumboCtx.lineWidth = 6;
    jumboCtx.strokeRect(5, 5, 502, 118);
    jumboCtx.fillStyle = s % 2 === 0 ? '#facc15' : '#4ade80';
    jumboCtx.font = '900 32px "Segoe UI", system-ui, sans-serif';
    jumboCtx.textAlign = 'center';
    jumboCtx.textBaseline = 'middle';
    jumboCtx.fillText(topTxt, 256, 46);
    jumboCtx.fillStyle = '#f8fafc';
    jumboCtx.font = '800 22px "Segoe UI", system-ui, sans-serif';
    jumboCtx.fillText(subTxt, 256, 92);
    jumboTex.needsUpdate = true;
  };
  redrawJumbotron(0);
  const jumboMat = new THREE.MeshBasicMaterial({ map: jumboTex });

  const scoreboard = new THREE.Mesh(new THREE.BoxGeometry(620, 44, 24), darkArchMat);
  scoreboard.position.set(0, 206, -st.h * 0.25);
  const northJumboScreen = new THREE.Mesh(new THREE.PlaneGeometry(590, 38), jumboMat);
  northJumboScreen.position.set(0, 206, -st.h * 0.25 + 13);
  const scoreboardRim = new THREE.Mesh(new THREE.BoxGeometry(632, 6, 28), goldMat);
  scoreboardRim.position.set(0, 230, -st.h * 0.25);
  const southPlazaScreen = new THREE.Mesh(new THREE.PlaneGeometry(440, 28), jumboMat);
  southPlazaScreen.position.set(0, 174, st.h * 0.42 + 4);
  stadiumGroup.add(scoreboard, northJumboScreen, scoreboardRim, southPlazaScreen);

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(7, 10, 95, 8), steelMat);
      mast.position.set(sx * (st.w * 0.42), 215, sz * (st.h * 0.34));
      const bank = new THREE.Mesh(new THREE.BoxGeometry(74, 28, 12), floodGlowMat);
      bank.position.set(sx * (st.w * 0.42), 266, sz * (st.h * 0.34));
      bank.rotation.x = sz > 0 ? 0.22 : -0.15;
      stadiumGroup.add(mast, bank);
    }
  }

  // GIANT 3D CHEESEHEAD / SWISS CHEESE WEDGE SYMBOL crowning the south stadium rim!
  const cheeseShape = new THREE.Shape();
  cheeseShape.moveTo(-130, 0);
  cheeseShape.lineTo(130, 0);
  cheeseShape.lineTo(18, 118);
  cheeseShape.closePath();
  const cheeseGeo = new THREE.ExtrudeGeometry(cheeseShape, {
    depth: 56,
    bevelEnabled: true,
    bevelThickness: 5,
    bevelSize: 4,
    bevelSegments: 2,
  });
  cheeseGeo.center();
  const cheeseWedge = new THREE.Mesh(cheeseGeo, cheddarMat);
  cheeseWedge.position.set(0, 242, st.h * 0.38);
  cheeseWedge.castShadow = true;
  stadiumGroup.add(cheeseWedge);

  const cheeseHoles: Array<[number, number, number]> = [
    [-58, 224, 15],
    [12, 252, 18],
    [62, 220, 14],
    [-16, 214, 11],
    [24, 280, 10],
    [-42, 256, 12],
  ];
  for (const [hx, hy, hr] of cheeseHoles) {
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 6, 14), cheeseHoleMat);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(hx, hy, st.h * 0.38 + 30);
    stadiumGroup.add(hole);
  }

  const stadiumSign = createLambeauStadiumMarqueeTexture();
  const signFrame = new THREE.Mesh(new THREE.BoxGeometry(538, 66, 8), goldMat);
  signFrame.position.set(0, 126, st.h * 0.42);
  const signInnerTrim = new THREE.Mesh(new THREE.BoxGeometry(526, 60, 9), greenSteelMat);
  signInnerTrim.position.set(0, 126, st.h * 0.42 + 0.5);
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 56),
    new THREE.MeshBasicMaterial({ map: stadiumSign }),
  );
  signMesh.position.set(0, 126, st.h * 0.42 + 5.6);
  const signTopRail = new THREE.Mesh(new THREE.BoxGeometry(542, 4, 10), floodGlowMat);
  signTopRail.position.set(0, 160, st.h * 0.42 + 2);
  const signBotRail = signTopRail.clone();
  signBotRail.position.y = 92;
  stadiumGroup.add(signFrame, signInnerTrim, signMesh, signTopRail, signBotRail);

  group.add(stadiumGroup);

  // 3. Complete 4-Sided Perimeter Fence (single entry/exit opening at South Gate x = 3960..4280, z = 2760)
  const addFenceRun = (x0: number, z0: number, x1: number, z1: number): void => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    if (len < 10) return;
    const angle = Math.atan2(dz, dx);
    const mx = (x0 + x1) * 0.5;
    const mz = (z0 + z1) * 0.5;

    const panel = new THREE.Mesh(new THREE.BoxGeometry(len, 18, 2.2), fencePanelMat);
    panel.position.set(mx, 9, mz);
    panel.rotation.y = -angle;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 1.8, 3.2), steelMat);
    topRail.position.set(mx, 18.2, mz);
    topRail.rotation.y = -angle;
    group.add(panel, topRail);

    const postCount = Math.max(2, Math.floor(len / 95));
    for (let i = 0; i <= postCount; i++) {
      const t = i / postCount;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 20, 6), steelMat);
      post.position.set(x0 + dx * t, 10, z0 + dz * t);
      group.add(post);
    }
  };
  addFenceRun(E.minX, E.minY, E.maxX, E.minY);
  addFenceRun(E.minX, E.minY, E.minX, E.maxY);
  addFenceRun(E.maxX, E.minY, E.maxX, E.maxY);
  addFenceRun(E.minX, E.maxY, A.minX, E.maxY);
  addFenceRun(A.maxX, E.maxY, E.maxX, E.maxY);

  // Single South Stadium Entry Gate Archway & Twin Gatehouses at (4120, 2760)
  for (const side of [-1, 1]) {
    const gx = E.gateX + side * 165;
    const booth = new THREE.Mesh(new THREE.BoxGeometry(34, 24, 34), brickMat);
    booth.position.set(gx, 12, E.maxY);
    const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(42, 4, 42), greenSteelMat);
    boothRoof.position.set(gx, 25.5, E.maxY);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(14, 58, 14), greenSteelMat);
    pillar.position.set(gx, 29, E.maxY);
    group.add(booth, boothRoof, pillar);
  }
  const gateBeam = new THREE.Mesh(new THREE.BoxGeometry(350, 14, 14), greenSteelMat);
  gateBeam.position.set(E.gateX, 55, E.maxY);
  const gateTrim = new THREE.Mesh(new THREE.BoxGeometry(354, 3.2, 16), goldMat);
  gateTrim.position.set(E.gateX, 63, E.maxY);
  const gateTex = createLambeauGateBannerTexture('LAMBEAU NORTH • GAME DAY GATE');
  const gateSignFront = new THREE.Mesh(
    new THREE.PlaneGeometry(316, 14),
    new THREE.MeshBasicMaterial({ map: gateTex }),
  );
  gateSignFront.position.set(E.gateX, 55, E.maxY + 7.5);
  const gateSignBack = gateSignFront.clone();
  gateSignBack.rotation.y = Math.PI;
  gateSignBack.position.z = E.maxY - 7.5;
  group.add(gateBeam, gateTrim, gateSignFront, gateSignBack);

  // 4. Short North Jackson Approach Steel Highway Guardrails (z = 2820..4060)
  const approachLen = A.southEndY - A.gateY;
  const approachMidZ = A.gateY + approachLen * 0.5;
  for (const gx of [A.minX - 6, A.maxX + 6]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 4.5, approachLen), steelMat);
    rail.position.set(gx, 5.2, approachMidZ);
    group.add(rail);
    for (let pz = A.gateY + 40; pz <= A.southEndY - 20; pz += 110) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(3.6, 8.5, 3.6), steelMat);
      post.position.set(gx, 4.25, pz);
      group.add(post);
    }
  }

  // 5. Tailgate Party Clusters: 30 Varied Size Parties with Sculpted Tier-3 Fans, Drunks, Speaker Dancers & Smoke!
  // (Canopies, Weber Grills, Coolers, Folding Tables, Chairs & PA Speakers are live smashable DynamicProps!)
  const canopyGreenMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.72 });
  const canopyGoldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.68 });
  const weberBlackMat = new THREE.MeshPhysicalMaterial({ color: '#111827', roughness: 0.22, clearcoat: 0.85 });
  const emberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#f97316').multiplyScalar(1.9) });
  const bratMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.55 });
  const smokeMat = new THREE.MeshBasicMaterial({
    color: '#e2e8f0',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const tableWhiteMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 });
  const cupMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 });
  const apronMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
  const woodBenchMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.76 });

  const spawnTailgater = (
    x: number,
    z: number,
    facingY: number,
    style: 'cheer' | 'drink' | 'drunk' | 'dance' | 'toss',
    seedIdx: number,
    hasCheesehead = false,
    yBase = 0,
  ): CharacterVisual => {
    const vis = buildTier3Character(
      `lam_fan_${seedIdx}`,
      false,
      false,
      seedIdx % 3 === 0 ? '#eab308' : '#15803d',
      seedIdx % 3 === 0 ? '#14532d' : '#facc15',
      textures,
      undefined,
      'lambeau_north',
      false,
      false,
      false,
      { role: 'pack', hasCheesehead },
    );
    vis.group.position.set(x, yBase, z);
    vis.group.rotation.y = facingY;

    if (style === 'drink' || style === 'drunk' || style === 'cheer') {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.68, 2.4, 8), cupMat);
      cup.position.set(0.45, -4.5, 0);
      (vis.rightElbow ?? vis.rightArm).add(cup);
    }

    group.add(vis.group);
    tailgaters.push({
      root: vis.group,
      torso: vis.torsoGroup,
      leftArm: vis.leftArm,
      rightArm: vis.rightArm,
      baseY: yBase,
      baseRotY: facingY,
      phase: seedIdx * 1.37,
      style,
    });
    return vis;
  };

  let fanIdx = 0;
  LAMBEAU_TAILGATE_PARTIES.forEach((pt, idx) => {
    // Rising smoke column where a smashable Weber grill stands
    if (pt.hasGrill) {
      const gx = 28;
      const gz = 14;
      for (let s = 0; s < 3; s++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.6 + s * 0.6, 8, 6), smokeMat);
        puff.position.set(pt.x + gx, 14 + s * 5, pt.z + gz);
        group.add(puff);
        grillSmokes.push({
          mesh: puff,
          baseX: pt.x + gx,
          baseZ: pt.z + gz,
          phase: idx * 1.1 + s * 2.1,
        });
      }
    }

    // Subtle ground speaker bass mat on loudspeaker parties
    if (pt.hasSpeaker) {
      const bassRing = new THREE.Mesh(
        new THREE.RingGeometry(15, 17.5, 20),
        new THREE.MeshBasicMaterial({
          color: idx % 2 === 0 ? '#22c55e' : '#facc15',
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
        }),
      );
      bassRing.rotation.x = -Math.PI / 2;
      bassRing.position.set(pt.x - 20, 0.4, pt.z - 12);
      group.add(bassRing);
    }

    // Smoke puffs & speaker bass rings stay in landmark scenery while every partygoer is a live interactive NpcEntity!
  });

  // 6. Upgraded Believable 3D Cornhole / Bags Courts (angled birch frame, rear legs, hole recess & chalk boxes)
  const birchWoodMat = new THREE.MeshStandardMaterial({ color: '#d4a373', roughness: 0.72 });
  LAMBEAU_CORNHOLE_COURTS.forEach(([cx, cz], cIdx) => {
    const isPlayable = cIdx >= 2;
    if (isPlayable) {
      const courtGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(92, 34),
        new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.2 }),
      );
      courtGlow.rotation.x = -Math.PI / 2;
      courtGlow.position.set(cx, 0.36, cz);
      group.add(courtGlow);
    }
    for (const side of [-1, 1]) {
      const bx = cx + side * 28;
      const boardGrp = new THREE.Group();
      boardGrp.position.set(bx, 0, cz);
      // Birch plywood outer frame + painted Green & Gold deck surface sloping DOWN toward center (cx)
      const deckTilt = new THREE.Group();
      deckTilt.position.y = 3.2;
      deckTilt.rotation.z = side < 0 ? -0.24 : 0.24;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(16, 1.3, 9.2), birchWoodMat);
      const topPaint = new THREE.Mesh(
        new THREE.BoxGeometry(14.8, 0.25, 8.2),
        side < 0 ? canopyGreenMat : canopyGoldMat,
      );
      topPaint.position.y = 0.7;
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 1.5, 12), darkArchMat);
      hole.position.set(side * 3.8, 0.65, 0);
      const holeRim = new THREE.Mesh(
        new THREE.RingGeometry(1.75, 2.1, 14),
        new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }),
      );
      holeRim.rotation.x = -Math.PI / 2;
      holeRim.position.set(side * 3.8, 0.85, 0);
      deckTilt.add(frame, topPaint, hole, holeRim);
      boardGrp.add(deckTilt);

      for (const lz of [-3.4, 3.4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 4.3, 6), birchWoodMat);
        leg.position.set(side * 5.8, 2.15, lz);
        boardGrp.add(leg);
      }
      group.add(boardGrp);
    }

    // 8 Plump Beanbags per court (4 Forest Green left player vs 4 Packers Gold right player)
    const bagGeo = new THREE.BoxGeometry(2.2, 0.9, 2.2);
    const bagGreenMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.78 });
    const bagGoldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.72 });
    const bags: LambeauNorthRig['cornholeCourts'][number]['bags'] = [];
    for (let bi = 0; bi < 8; bi++) {
      const isGreen = bi % 2 === 0;
      const fromX = isGreen ? cx - 38 : cx + 38;
      const fromZ = cz + (isGreen ? 7 : -7);
      const targetBoardX = isGreen ? cx + 28 : cx - 28;
      const targetSide: -1 | 1 = isGreen ? 1 : -1;
      const stackIndex = Math.floor(bi / 2);
      const bagMesh = new THREE.Mesh(bagGeo, isGreen ? bagGreenMat : bagGoldMat);
      bagMesh.position.set(fromX, 0.48 + stackIndex * 0.92, fromZ);
      bagMesh.castShadow = true;
      group.add(bagMesh);
      bags.push({
        mesh: bagMesh,
        isGreen,
        fromX,
        fromZ,
        targetBoardX,
        targetSide,
        state: 'queued',
        outcome: 'board',
        flightT: 0,
        endX: targetBoardX,
        endY: 4.5,
        endZ: cz,
        slideX: 0,
        tiltZ: 0,
        stackIndex,
      });
    }
    cornholeCourts.push({
      cx,
      cz,
      bags,
      activeIdx: 0,
      cooldown: 0.4 + cIdx * 0.55,
    });
  });

  // 7. Tier 4 RVs & Tailgate Party Buses (Clearcoat fiberglass, chrome luggage bays, dual AC/sat, panoramic cockpit glass, alloy wheels & camp setups!)
  const rvCreamMat = new THREE.MeshPhysicalMaterial({
    color: '#f4f6f9',
    roughness: 0.22,
    metalness: 0.12,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
  const rvBusGreenMat = new THREE.MeshPhysicalMaterial({
    color: '#15803d',
    roughness: 0.25,
    metalness: 0.22,
    clearcoat: 0.85,
  });
  const rvStripeGreenMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.4 });
  const rvStripeGoldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35, metalness: 0.25 });
  const rvSkirtMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.62, metalness: 0.35 });
  const rvChromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.16 });
  const rvGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#0b192e',
    roughness: 0.05,
    metalness: 0.3,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
  });
  const rvAmberLedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fbbf24').multiplyScalar(1.85) });
  const rvHeadLedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fffef2').multiplyScalar(1.9) });
  const rvTailLedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ef4444').multiplyScalar(1.85) });
  const tvFieldMat = new THREE.MeshBasicMaterial({ color: '#16a34a' });
  const campChairMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.72 });

  LAMBEAU_RV_SLOTS.forEach((slot, sIdx) => {
    const rvGrp = new THREE.Group();
    rvGrp.position.set(slot.x, 0, slot.y);
    rvGrp.rotation.y = slot.facing === 'west' ? Math.PI : 0;

    const isBus = slot.kind === 'bus';
    const bodyLen = slot.w * 0.92;
    const bodyD = slot.h * 0.62;
    const bodyH = isBus ? 29 : 34;
    const bodyCx = -14;

    // Main sculpted coach fuselage + rounded upper roof cap + dark lower luggage bay skirt
    const coach = new THREE.Mesh(
      new THREE.BoxGeometry(bodyLen, bodyH - 4, bodyD),
      isBus ? rvBusGreenMat : rvCreamMat,
    );
    coach.position.set(bodyCx, bodyH * 0.5 + 4, 0);
    coach.castShadow = true;
    coach.receiveShadow = true;

    const roofCrown = new THREE.Mesh(
      new THREE.BoxGeometry(bodyLen - 2, 3.2, bodyD - 2.4),
      isBus ? rvStripeGoldMat : rvCreamMat,
    );
    roofCrown.position.set(bodyCx, bodyH + 2.8, 0);

    const lowerSkirt = new THREE.Mesh(new THREE.BoxGeometry(bodyLen + 0.6, 5.2, bodyD + 0.4), rvSkirtMat);
    lowerSkirt.position.set(bodyCx, 6.2, 0);

    // Dual Green & Gold livery racing stripes wrapping body
    const stripeMain = new THREE.Mesh(
      new THREE.BoxGeometry(bodyLen + 1.0, 4.2, bodyD + 0.8),
      isBus ? rvStripeGoldMat : rvStripeGreenMat,
    );
    stripeMain.position.set(bodyCx, 14.8, 0);
    const stripeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(bodyLen + 1.1, 1.3, bodyD + 0.9),
      isBus ? rvStripeGreenMat : rvStripeGoldMat,
    );
    stripeTrim.position.set(bodyCx, 17.6, 0);
    rvGrp.add(coach, roofCrown, lowerSkirt, stripeMain, stripeTrim);

    // Chrome exterior luggage compartment doors along lower flanks (RVs) & side body molding
    for (const side of [-1, 1]) {
      const zFace = side * (bodyD * 0.5 + 0.25);
      for (const bx of [-42, -16, 10]) {
        const bayDoor = new THREE.Mesh(new THREE.BoxGeometry(19, 3.8, 0.35), rvChromeMat);
        bayDoor.position.set(bodyCx + bx, 6.4, zFace);
        const latch = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.45, 0.5), rvSkirtMat);
        latch.position.set(bodyCx + bx, 7.6, zFace);
        rvGrp.add(bayDoor, latch);
      }

      // Panoramic framed tinted side coach windows + dark mullions
      for (const wx of [-46, -24, -2, 20, 40]) {
        const winFrame = new THREE.Mesh(new THREE.BoxGeometry(15.5, 8.2, 0.3), rvSkirtMat);
        winFrame.position.set(bodyCx + wx, 24.5, zFace);
        const winGlass = new THREE.Mesh(new THREE.BoxGeometry(14.0, 6.8, 0.45), rvGlassMat);
        winGlass.position.set(bodyCx + wx, 24.5, zFace);
        rvGrp.add(winFrame, winGlass);
      }
    }

    // Entry door + porthole + chrome grab handle + pull-out step on camp side (+Z)
    const entryDoorX = bodyCx + bodyLen * 0.28;
    const doorRecess = new THREE.Mesh(new THREE.BoxGeometry(11, 22, 0.45), rvSkirtMat);
    doorRecess.position.set(entryDoorX, 16.5, bodyD * 0.5 + 0.25);
    const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(5.8, 6.8, 0.55), rvGlassMat);
    doorGlass.position.set(entryDoorX, 23.0, bodyD * 0.5 + 0.3);
    const grabHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 6.5, 6), rvChromeMat);
    grabHandle.position.set(entryDoorX + 6.5, 17.5, bodyD * 0.5 + 0.75);
    const dropStep = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.1, 4.2), rvChromeMat);
    dropStep.position.set(entryDoorX, 3.8, bodyD * 0.5 + 2.0);
    rvGrp.add(doorRecess, doorGlass, grabHandle, dropStep);

    // Front panoramic windshield, wiper blades, grille, headlights, bumpers, extended mirrors & roof clearance LEDs!
    const frontX = bodyCx + bodyLen * 0.5;
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.6, 10.8, bodyD * 0.84), rvGlassMat);
    windshield.position.set(frontX + 0.2, bodyH * 0.5 + 7.5, 0);
    windshield.rotation.z = 0.08;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, bodyD * 0.48), rvChromeMat);
    grille.position.set(frontX + 0.45, 10.5, 0);
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, bodyD + 1.8), rvChromeMat);
    frontBumper.position.set(frontX + 1.2, 5.2, 0);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.6, bodyD + 1.4), rvSkirtMat);
    rearBumper.position.set(bodyCx - bodyLen * 0.5 - 1.0, 5.2, 0);
    rvGrp.add(windshield, grille, frontBumper, rearBumper);

    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.4, 5.2), rvHeadLedMat);
      hl.position.set(frontX + 0.65, 9.8, side * (bodyD * 0.35));
      const tl = new THREE.Mesh(new THREE.BoxGeometry(1.0, 3.6, 4.6), rvTailLedMat);
      tl.position.set(bodyCx - bodyLen * 0.5 - 0.3, 10.2, side * (bodyD * 0.36));
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.8, 0.35), rvSkirtMat);
      wiper.position.set(frontX + 0.9, bodyH * 0.5 + 3.2, side * (bodyD * 0.22));
      wiper.rotation.x = 0.32;
      // Extended chrome RV side mirrors on tubular arms
      const mirrorArm = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 5.4, 6), rvChromeMat);
      mirrorArm.rotation.x = Math.PI / 2;
      mirrorArm.position.set(frontX - 2.0, bodyH * 0.5 + 5.8, side * (bodyD * 0.5 + 2.4));
      const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(2.2, 4.8, 1.2), rvChromeMat);
      mirrorHead.position.set(frontX - 1.8, bodyH * 0.5 + 5.2, side * (bodyD * 0.5 + 4.8));
      // Rear mudflap
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 6.2), rvSkirtMat);
      flap.position.set(bodyCx - bodyLen * 0.5 + 4.0, 2.6, side * (bodyD * 0.44));
      rvGrp.add(hl, tl, wiper, mirrorArm, mirrorHead, flap);
    }

    // 5 Amber cab clearance lights across front roofline
    for (let li = -2; li <= 2; li++) {
      const marker = new THREE.Mesh(new THREE.SphereGeometry(0.75, 6, 5), rvAmberLedMat);
      marker.position.set(frontX + 0.3, bodyH + 3.2, li * 6.4);
      rvGrp.add(marker);
    }

    // Rear chrome roof ladder on RVs
    const backX = bodyCx - bodyLen * 0.5 - 1.1;
    for (const lz of [-3.2, 3.2]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, bodyH - 4, 6), rvChromeMat);
      rail.position.set(backX, bodyH * 0.5 + 4.5, lz);
      rvGrp.add(rail);
    }
    for (let ry = 10; ry <= bodyH + 1; ry += 5.5) {
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 6.4, 6), rvChromeMat);
      rung.rotation.x = Math.PI / 2;
      rung.position.set(backX, ry, 0);
      rvGrp.add(rung);
    }

    // Dual Low-Profile Rooftop HVAC Shrouds + White Dome Satellite Dish
    for (const ax of [-32, 12]) {
      const acBase = new THREE.Mesh(new THREE.BoxGeometry(19, 3.6, 15), rvCreamMat);
      acBase.position.set(bodyCx + ax, bodyH + 5.8, 0);
      const acVent = new THREE.Mesh(new THREE.BoxGeometry(16, 1.1, 13), rvSkirtMat);
      acVent.position.set(bodyCx + ax, bodyH + 7.2, 0);
      rvGrp.add(acBase, acVent);
    }
    const satDome = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      rvCreamMat,
    );
    satDome.position.set(bodyCx - 8, bodyH + 4.2, 10);
    rvGrp.add(satDome);

    // Tier 4 Wheel Wells + Thick Treaded Tires + Bright 5-Spoke Chrome Alloy Wheels on both sides!
    for (const wx of [-bodyLen * 0.32 + bodyCx, bodyCx, bodyLen * 0.26 + bodyCx]) {
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.2, bodyD + 3.0, 16), darkArchMat);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(wx, 7.2, 0);
      rvGrp.add(tire);
      for (const side of [-1, 1]) {
        const zWheel = side * (bodyD * 0.5 + 1.56);
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 0.45, 14), rvChromeMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.set(wx, 7.2, zWheel);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.75, 10), rvSkirtMat);
        hub.rotation.x = Math.PI / 2;
        hub.position.set(wx, 7.2, zWheel);
        const fenderArch = new THREE.Mesh(
          new THREE.TorusGeometry(7.9, 0.95, 6, 14, Math.PI),
          rvSkirtMat,
        );
        fenderArch.position.set(wx, 7.2, side * (bodyD * 0.5 + 0.55));
        rvGrp.add(rim, hub, fenderArch);
      }
    }

    if (isBus) {
      // Rooftop observation deck rails, stanchions, Packers cooler & cheering fan!
      for (const side of [-1, 1]) {
        const topRail = new THREE.Mesh(new THREE.BoxGeometry(bodyLen * 0.74, 1.3, 1.3), goldMat);
        topRail.position.set(bodyCx, bodyH + 12.2, side * bodyD * 0.42);
        rvGrp.add(topRail);
        for (const sx of [-44, -18, 8, 34]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 8.8, 6), rvChromeMat);
          post.position.set(bodyCx + sx, bodyH + 7.8, side * bodyD * 0.42);
          rvGrp.add(post);
        }
      }
      const roofFacingY = slot.facing === 'west' ? Math.PI : 0;
      const roofX = slot.x + (slot.facing === 'west' ? 20 : -20);
      spawnTailgater(roofX, slot.y, roofFacingY, 'cheer', fanIdx++, true, bodyH + 4);
    } else {
      // Cab-over Class-C fiberglass sleeper overhang + front clearance nose
      const cabBunk = new THREE.Mesh(new THREE.BoxGeometry(28, 13.5, bodyD * 0.95), rvCreamMat);
      cabBunk.position.set(frontX - 6, bodyH + 0.8, 0);
      const bunkTrim = new THREE.Mesh(new THREE.BoxGeometry(29, 2.2, bodyD * 0.98), rvStripeGreenMat);
      bunkTrim.position.set(frontX - 6, bodyH - 4.8, 0);
      rvGrp.add(cabBunk, bunkTrim);
    }

    // Roll-out Striped Green & Gold Canvas Awning + Aluminum Support Poles anchored to RV body!
    const awW = bodyLen * 0.58;
    const awD = 25;
    const awCx = bodyCx - 6;
    const awZ = bodyD * 0.5 + awD * 0.5;
    const stripeCount = 5;
    for (let st = 0; st < stripeCount; st++) {
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(awW / stripeCount - 0.3, 0.9, awD),
        (st + sIdx) % 2 === 0 ? canopyGreenMat : canopyGoldMat,
      );
      band.position.set(awCx - awW * 0.5 + (st + 0.5) * (awW / stripeCount), 26.8, awZ);
      band.rotation.x = 0.16;
      rvGrp.add(band);
    }
    const rollerTube = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, awW + 1, 8), rvChromeMat);
    rollerTube.rotation.z = Math.PI / 2;
    rollerTube.position.set(awCx, 24.8, bodyD * 0.5 + awD - 0.5);
    const valance = new THREE.Mesh(new THREE.BoxGeometry(awW, 2.4, 0.6), canopyGoldMat);
    valance.position.set(awCx, 23.6, bodyD * 0.5 + awD - 0.4);
    rvGrp.add(rollerTube, valance);
    for (const ax of [awCx - awW * 0.44, awCx + awW * 0.44]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 22, 6), rvChromeMat);
      pole.position.set(ax, 15.2, bodyD * 0.5 + awD * 0.58);
      pole.rotation.x = -0.38;
      rvGrp.add(pole);
    }

    // Outdoor Patio Camp: Table w/ Cups & Cooler, Live Football TV Screen, Burn Barrel & 2 Folding Chairs!
    const patioX = bodyLen * 0.5 + 4;
    const tvTable = new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, 9), tableWhiteMat);
    tvTable.position.set(patioX, 3.75, 16);
    const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 10, 16), darkArchMat);
    tvFrame.position.set(patioX, 13.5, 16);
    const tvScreen = new THREE.Mesh(new THREE.PlaneGeometry(14, 8.2), tvFieldMat);
    tvScreen.rotation.y = Math.PI / 2;
    tvScreen.position.set(patioX + 1.2, 13.5, 16);
    const tvStripe = new THREE.Mesh(new THREE.PlaneGeometry(12.6, 0.55), tableWhiteMat);
    tvStripe.rotation.y = Math.PI / 2;
    tvStripe.position.set(patioX + 1.3, 13.5, 16);
    const patioCooler = new THREE.Mesh(new THREE.BoxGeometry(8, 6.2, 6), cupMat);
    patioCooler.position.set(patioX - 4, 3.1, 4);
    const coolerLid = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.2, 6.4), tableWhiteMat);
    coolerLid.position.set(patioX - 4, 6.6, 4);
    for (const cy of [-2.2, 2.2]) {
      const patioCup = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.6, 2.2, 8), cupMat);
      patioCup.position.set(patioX + 2.5, 8.6, 16 + cy * 1.4);
      rvGrp.add(patioCup);
    }
    for (const cz of [-6, 30]) {
      const chairSeat = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.9, 6.5), campChairMat);
      chairSeat.position.set(patioX + 12, 4.4, cz);
      const chairBack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.8, 6.5), campChairMat);
      chairBack.position.set(patioX + 14.8, 7.6, cz);
      chairBack.rotation.z = -0.18;
      rvGrp.add(chairSeat, chairBack);
    }
    const burnBarrel = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 9.5, 10), steelMat);
    burnBarrel.position.set(patioX + 6, 4.75, -18);
    const barrelGlow = new THREE.Mesh(new THREE.CircleGeometry(3.8, 10), emberMat);
    barrelGlow.rotation.x = -Math.PI / 2;
    barrelGlow.position.set(patioX + 6, 9.6, -18);
    rvGrp.add(tvTable, tvFrame, tvScreen, tvStripe, patioCooler, coolerLid, burnBarrel, barrelGlow);

    group.add(rvGrp);
  });

  // 8. Prominent Tailgate Brat Haus Pavilions (Gordy's at 1120,1250 + Titletown Curds & Brats at 3680,1250)
  // Wide striped storefront, custom marquees & menu boards, 3 sculpted employees, side queue & picnic-table diners!
  const buildTailgateEateryPavilion = (
    cx: number,
    poiZ: number,
    marqueeText: string,
    menuText: string,
    hasTipsyGordy: boolean,
    seedBase: number,
  ): void => {
    const boothZ = poiZ - 26;
    const pav = new THREE.Group();
    pav.position.set(cx, 0, boothZ);

    // Wide paved wood-trimmed patio deck & 6 sturdy posts
    const patioDeck = new THREE.Mesh(new THREE.BoxGeometry(148, 0.8, 42), brickMat);
    patioDeck.position.set(0, 0.4, 10);
    pav.add(patioDeck);
    for (const px of [-66, 0, 66]) {
      for (const pz of [-12, 18]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 30, 8), steelMat);
        post.position.set(px, 15, pz);
        pav.add(post);
      }
    }

    // Wide pitched striped canopy roof + illuminated under-eave marquee header & hanging menu board
    const mainRoof = new THREE.Mesh(new THREE.BoxGeometry(142, 3.2, 36), canopyGreenMat);
    mainRoof.position.set(0, 31, 3);
    mainRoof.rotation.x = 0.12;
    mainRoof.castShadow = true;
    const roofStripe = new THREE.Mesh(new THREE.BoxGeometry(144, 1.8, 6.5), goldMat);
    roofStripe.position.set(0, 30, 19);
    const frontLightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(132, 1.2, 1.6),
      new THREE.MeshBasicMaterial({ color: '#fef08a' }),
    );
    frontLightStrip.position.set(0, 27.8, 18.5);

    const marqueeTheme = hasTipsyGordy ? 'brats' : 'curds';
    const marqueeTex = createTailgateFoodSignTexture(
      marqueeText,
      hasTipsyGordy ? 'FREE WISCONSIN BRATS • COLD BEER' : 'FRIED CHEESE CURDS • GRILLED BRATS',
      marqueeTheme,
    );
    const marqueeSign = createDoubleFacedSign(marqueeTex, 114, 22);
    marqueeSign.position.set(0, 42, 17);

    const menuTex = createTailgateFoodSignTexture(
      hasTipsyGordy ? "GORDY'S MENU" : 'TITLETOWN MENU',
      menuText,
      'menu',
    );
    const menuSign = createDoubleFacedSign(menuTex, 44, 13);
    menuSign.position.set(-46, 25.5, 19);
    menuSign.rotation.y = 0.22;
    pav.add(mainRoof, roofStripe, frontLightStrip, marqueeSign, menuSign);

    // Wide 92u Steel Service Counter + Twin Smoking Brat Grills + Coolers + Kegs + Condiment Station
    const counter = new THREE.Mesh(new THREE.BoxGeometry(92, 10.5, 16), steelMat);
    counter.position.set(0, 5.25, 2);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(94, 1.4, 18), woodBenchMat);
    counterTop.position.set(0, 10.9, 2);
    pav.add(counter, counterTop);

    for (const gx of [-18, 18]) {
      const grillBox = new THREE.Mesh(new THREE.BoxGeometry(22, 9.5, 12), weberBlackMat);
      grillBox.position.set(gx, 5.25, -4);
      const coals = new THREE.Mesh(new THREE.PlaneGeometry(19, 9), emberMat);
      coals.rotation.x = -Math.PI / 2;
      coals.position.set(gx, 10.3, -4);
      pav.add(grillBox, coals);
      for (let b = -3; b <= 3; b++) {
        const brat = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 4.2, 4, 6), bratMat);
        brat.rotation.z = Math.PI / 2;
        brat.position.set(gx, 11.0, -4 + b * 1.35);
        pav.add(brat);
      }
      for (let s = 0; s < 3; s++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(2.8 + s * 0.7, 8, 6), smokeMat);
        puff.position.set(cx + gx, 16 + s * 5, boothZ - 4);
        group.add(puff);
        grillSmokes.push({
          mesh: puff,
          baseX: cx + gx,
          baseZ: boothZ - 4,
          phase: seedBase + gx + s * 1.8,
        });
      }
    }

    // Stacked tailgate kegs & condiment bottles along counter
    for (const kx of [-36, -29]) {
      const keg = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 9, 12), steelMat);
      keg.position.set(kx, 4.5, 12);
      pav.add(keg);
    }
    const mustard = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 4.4, 6), goldMat);
    mustard.position.set(-4, 13.6, 8);
    const ketchup = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 4.4, 6), cupMat);
    ketchup.position.set(0, 13.6, 8);
    const tray = new THREE.Mesh(new THREE.BoxGeometry(10, 1.6, 6), tableWhiteMat);
    tray.position.set(32, 12.2, 7);
    pav.add(mustard, ketchup, tray);

    // 3 Tier-3/4 Sculpted Employees behind the wide service counter!
    if (hasTipsyGordy) {
      const gVis = buildTier3Character(
        'gordy_grillmaster_tier3',
        false,
        false,
        '#15803d',
        '#facc15',
        textures,
        undefined,
        'lambeau_north',
        false,
        false,
        false,
        { role: 'pack', hasCheesehead: true },
      );
      gVis.group.position.set(cx, 0, boothZ - 8);
      const gRotY = -Math.PI / 2;
      gVis.group.rotation.y = gRotY;
      const gApron = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8.2, 5.2), apronMat);
      gApron.position.set(1.9, 13.8, 0);
      gVis.torsoGroup.add(gApron);
      const gCup = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.7, 2.4, 8), cupMat);
      gCup.position.set(0.45, -4.5, 0);
      (gVis.rightElbow ?? gVis.rightArm).add(gCup);
      group.add(gVis.group);
      drunkGrillmaster = {
        root: gVis.group,
        torso: gVis.torsoGroup,
        rightArm: gVis.rightArm,
        baseRotY: gRotY,
      };
    }

    const empOffsets = hasTipsyGordy ? [-26, 26] : [-26, 0, 26];
    empOffsets.forEach((ex, ei) => {
      const emp = buildTier3Character(
        `eatery_emp_${seedBase}_${ei}`,
        false,
        false,
        ei % 2 === 0 ? '#14532d' : '#eab308',
        '#f8fafc',
        textures,
        undefined,
        'lambeau_north',
      );
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.9, 8.2, 5.2), apronMat);
      apron.position.set(1.85, 13.8, 0);
      emp.torsoGroup.add(apron);
      emp.group.position.set(ex, 0, -9);
      emp.group.rotation.y = -Math.PI / 2;
      pav.add(emp.group);
    });

    // 2 Outdoor Picnic Tables to the right (x = +60) for interactive tailgaters to gather around!
    for (const [tx, tz] of [
      [62, 26],
      [96, 26],
    ]) {
      const pTop = new THREE.Mesh(new THREE.BoxGeometry(22, 1.4, 11), woodBenchMat);
      pTop.position.set(tx, 8.8, tz);
      const pBenchF = new THREE.Mesh(new THREE.BoxGeometry(22, 1.1, 4.2), woodBenchMat);
      pBenchF.position.set(tx, 4.6, tz + 9.2);
      const pBenchB = pBenchF.clone();
      pBenchB.position.z = tz - 9.2;
      const pLeg = new THREE.Mesh(new THREE.BoxGeometry(18, 8.2, 2.2), steelMat);
      pLeg.position.set(tx, 4.1, tz);
      pav.add(pTop, pBenchF, pBenchB, pLeg);
    }

    group.add(pav);
  };

  buildTailgateEateryPavilion(
    1120,
    1250,
    "GORDY'S FREE BRATS & GRILL",
    'FREE SIZZLING BRATS • +25 HP',
    true,
    100,
  );
  buildTailgateEateryPavilion(
    3680,
    1250,
    'TITLETOWN CURDS & BRATS',
    'HOT CHEESE CURDS • COLD BREWS',
    false,
    200,
  );

  // 9. 12 Tall Aluminum Flag Poles with Fluttering Green & Gold Pennants
  const flagCoords: Array<[number, number]> = [
    [2175, 2820],
    [2625, 2820],
    [2175, 2700],
    [2625, 2700],
    [1240, 1280],
    [1980, 1280],
    [2820, 1280],
    [3560, 1280],
    [810, 680],
    [810, 1080],
    [3930, 680],
    [3930, 1080],
  ];
  flagCoords.forEach(([fx, fz], fIdx) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.7, 76, 8), steelMat);
    pole.position.set(fx, 38, fz);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(2.3, 8, 6), goldMat);
    finial.position.set(fx, 76.5, fz);
    const flagMat = fIdx % 2 === 0 ? canopyGreenMat : canopyGoldMat;
    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 13),
      new THREE.MeshStandardMaterial({
        color: flagMat.color,
        roughness: 0.65,
        side: THREE.DoubleSide,
      }),
    );
    banner.position.set(fx + 12, 68, fz);
    group.add(pole, finial, banner);
    flags.push({ mesh: banner, phase: fIdx * 0.9 });
  });

  // 10. Pre-allocated Stadium Fireworks Starburst Clusters behind the bowl rim!
  const fwPositions: Array<[number, number]> = [
    [1650, 620],
    [2120, 620],
    [2680, 620],
    [3150, 620],
  ];
  const fwColors = ['#4ade80', '#facc15', '#ffffff'];
  fwPositions.forEach(([fx, fz], fwIdx) => {
    const particles: Array<{ mesh: THREE.Mesh; vx: number; vy: number; vz: number }> = [];
    for (let pIdx = 0; pIdx < 10; pIdx++) {
      const col = fwColors[(fwIdx + pIdx) % fwColors.length];
      const sparkMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(col).multiplyScalar(2.4),
        transparent: true,
        opacity: 0,
      });
      const spark = new THREE.Mesh(new THREE.SphereGeometry(2.6, 6, 5), sparkMat);
      spark.visible = false;
      group.add(spark);
      const phi = (pIdx / 10) * Math.PI * 2;
      const theta = ((pIdx % 3) - 1) * 0.55;
      particles.push({
        mesh: spark,
        vx: Math.cos(phi) * Math.cos(theta) * 95,
        vy: Math.sin(theta) * 85 + 24,
        vz: Math.sin(phi) * Math.cos(theta) * 95,
      });
    }
    fireworks.push({ baseX: fx, baseZ: fz, phase: fwIdx * 0.25, particles });
  });

  return {
    group,
    tailgaters,
    grillSmokes,
    cornholeCourts,
    flags,
    drunkGrillmaster,
    fireworks,
    redrawJumbotron,
  };
}

/**
 * Overhead Green & Gold highway portal gantry + glowing pavement stripe marking
 * drive-through zone checkpoints between Oshkosh City and Lambeau North Stadium.
 */
export function buildNorthJacksonPortalGantry(
  x: number,
  z: number,
  label: string,
  accentHex = '#4ade80',
): THREE.Group {
  const group = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.72, roughness: 0.34 });
  const boardMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.55 });
  const trimMat = new THREE.MeshBasicMaterial({ color: accentHex });

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(8, 54, 8), steelMat);
    leg.position.set(x + side * 92, 27, z);
    group.add(leg);
  }
  const board = new THREE.Mesh(new THREE.BoxGeometry(198, 22, 6), boardMat);
  board.position.set(x, 48, z);
  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(204, 3, 7), trimMat);
  topTrim.position.set(x, 60.5, z);

  const signTex = createLambeauGateBannerTexture(label);
  const frontSign = new THREE.Mesh(
    new THREE.PlaneGeometry(186, 18),
    new THREE.MeshBasicMaterial({ map: signTex }),
  );
  frontSign.position.set(x, 48, z + 3.4);
  const backSign = frontSign.clone();
  backSign.rotation.y = Math.PI;
  backSign.position.z = z - 3.4;

  const thresholdLine = new THREE.Mesh(new THREE.PlaneGeometry(156, 12), trimMat);
  thresholdLine.rotation.x = -Math.PI / 2;
  thresholdLine.position.set(x, 0.36, z);

  group.add(board, topTrim, frontSign, backSign, thresholdLine);
  return group;
}

interface EaaDisplayPlaneSpec {
  x: number;
  z: number;
  rotY: number;
  variant: 'high_wing' | 'cub' | 'warbird' | 'biplane' | 'sport' | 'racer';
  primaryHex: string;
  accentHex: string;
  metallic?: boolean;
  blades: 2 | 3 | 4;
}

/**
 * Builds the non-interactive EAA Airfield Museum ramp apron, taxiway connector,
 * striped windsock mast, and 6 distinct parked display airplanes in Oshkosh.
 */
export function buildEaaParkedAirplanes(textures: CityTexturePack): THREE.Group {
  const group = new THREE.Group();

  // 1. Concrete Museum Ramp Apron (south of EAA Airplane Museum hangar, east of main runway)
  const apronMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    map: textures.concreteMap,
    bumpMap: textures.concreteBump,
    bumpScale: 0.55,
    roughness: 0.88,
  });
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(940, 940), apronMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(1820, 0.25, 4740);
  apron.receiveShadow = true;

  const taxiway = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), apronMat);
  taxiway.rotation.x = -Math.PI / 2;
  taxiway.position.set(1310, 0.25, 4740);
  taxiway.receiveShadow = true;
  group.add(apron, taxiway);

  // Taxiway yellow centerline + display tie-down guide stripes
  const taxiYellowMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
  const taxiLineH = new THREE.Mesh(new THREE.PlaneGeometry(240, 5), taxiYellowMat);
  taxiLineH.rotation.x = -Math.PI / 2;
  taxiLineH.position.set(1360, 0.29, 4740);
  const apronSpine = new THREE.Mesh(new THREE.PlaneGeometry(5, 760), taxiYellowMat);
  apronSpine.rotation.x = -Math.PI / 2;
  apronSpine.position.set(1790, 0.29, 4730);
  group.add(taxiLineH, apronSpine);

  // Airfield windsock pole on northwest apron grass verge
  const mastMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45, metalness: 0.4 });
  const windsockOrangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.65 });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 34, 8), mastMat);
  mast.position.set(1345, 17, 4240);
  mast.castShadow = true;
  const crossArm = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 9, 6), mastMat);
  crossArm.rotation.z = Math.PI / 2;
  crossArm.position.set(1349.5, 33.4, 4240);
  group.add(mast, crossArm);
  for (let si = 0; si < 4; si++) {
    const segR1 = 2.6 - si * 0.35;
    const segR2 = 2.25 - si * 0.35;
    const coneSeg = new THREE.Mesh(
      new THREE.CylinderGeometry(segR2, segR1, 4.2, 10),
      si % 2 === 0 ? windsockOrangeMat : mastMat,
    );
    coneSeg.rotation.z = -Math.PI / 2 + 0.14;
    coneSeg.position.set(1355 + si * 4.1, 32.8 - si * 0.55, 4240);
    group.add(coneSeg);
  }

  // Shared aircraft hardware materials
  const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
  const strutMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.26 });
  const propMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.35 });
  const propTipMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: '#0b192e',
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
  });
  const navRedMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const navGreenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
  const safetyConeMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.65 });

  const tireGeo = new THREE.CylinderGeometry(1.75, 1.75, 1.25, 12);
  tireGeo.rotateX(Math.PI / 2);
  const tailWheelGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.7, 10);
  tailWheelGeo.rotateX(Math.PI / 2);
  const coneGeo = new THREE.ConeGeometry(1.8, 4.5, 8);
  const coneBaseGeo = new THREE.BoxGeometry(3.6, 0.5, 3.6);

  const specs: EaaDisplayPlaneSpec[] = [
    // Row 1 (North row south of EAA Museum hangar)
    { x: 1560, z: 4420, rotY: 0.24, variant: 'high_wing', primaryHex: '#f8fafc', accentHex: '#b91c1c', blades: 2 },
    { x: 2020, z: 4420, rotY: -0.18, variant: 'cub', primaryHex: '#facc15', accentHex: '#111827', blades: 2 },
    // Row 2 (Center row aligned with runway taxiway)
    { x: 1560, z: 4730, rotY: -0.14, variant: 'warbird', primaryHex: '#cbd5e1', accentHex: '#dc2626', metallic: true, blades: 4 },
    { x: 2020, z: 4730, rotY: 0.22, variant: 'biplane', primaryHex: '#1e3a8a', accentHex: '#f59e0b', blades: 2 },
    // Row 3 (South row)
    { x: 1560, z: 5040, rotY: 0.16, variant: 'sport', primaryHex: '#f1f5f9', accentHex: '#0284c7', blades: 3 },
    { x: 2020, z: 5040, rotY: -0.26, variant: 'racer', primaryHex: '#ea580c', accentHex: '#f8fafc', blades: 3 },
  ];

  for (const s of specs) {
    // Painted ramp T-mark tie-down scaled underneath each 3x aircraft
    const tBar = new THREE.Mesh(new THREE.PlaneGeometry(6, 74), taxiYellowMat);
    tBar.rotation.x = -Math.PI / 2;
    tBar.position.set(s.x, 0.29, s.z);
    const tStem = new THREE.Mesh(new THREE.PlaneGeometry(68, 6), taxiYellowMat);
    tStem.rotation.x = -Math.PI / 2;
    tStem.position.set(s.x, 0.29, s.z);
    group.add(tBar, tStem);

    // Pair of safety ramp cones framing the full-scale wingtips
    for (const czOff of [-88, 88]) {
      const cone = new THREE.Mesh(coneGeo, safetyConeMat);
      cone.position.set(s.x + 22, 2.5, s.z + czOff);
      const base = new THREE.Mesh(coneBaseGeo, tireMat);
      base.position.set(s.x + 22, 0.5, s.z + czOff);
      group.add(cone, base);
    }

    const planeRoot = new THREE.Group();
    planeRoot.position.set(s.x, 0, s.z);
    planeRoot.rotation.y = s.rotY;
    planeRoot.scale.setScalar(3.0);

    const airframe = new THREE.Group();
    const isTaildragger = s.variant === 'cub' || s.variant === 'warbird' || s.variant === 'biplane';
    airframe.position.y = isTaildragger ? 5.6 : 6.1;
    airframe.rotation.z = isTaildragger ? 0.14 : 0;

    const bodyMat = s.metallic
      ? new THREE.MeshPhysicalMaterial({
          color: s.primaryHex,
          metalness: 0.88,
          roughness: 0.2,
          clearcoat: 0.85,
          envMapIntensity: 1.9,
        })
      : new THREE.MeshPhysicalMaterial({
          color: s.primaryHex,
          metalness: 0.14,
          roughness: 0.24,
          clearcoat: 0.92,
          clearcoatRoughness: 0.1,
        });
    const trimMat = new THREE.MeshStandardMaterial({
      color: s.accentHex,
      roughness: 0.34,
      metalness: s.metallic ? 0.45 : 0.15,
    });

    // Fuselage nose, main cabin body & tapered rear tailboom
    const fwdBody = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.0, 14, 14), bodyMat);
    fwdBody.rotation.z = -Math.PI / 2;
    fwdBody.position.set(6, 0, 0);
    fwdBody.scale.set(1.0, 1.0, 0.88);
    fwdBody.castShadow = true;

    const cowlBand = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 4.6, 14), trimMat);
    cowlBand.rotation.z = -Math.PI / 2;
    cowlBand.position.set(14.5, -0.1, 0);
    cowlBand.castShadow = true;

    const rearBoom = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 1.45, 21, 14), bodyMat);
    rearBoom.rotation.z = -Math.PI / 2;
    rearBoom.position.set(-11, 0.25, 0);
    rearBoom.scale.set(1.0, 1.0, 0.85);
    rearBoom.castShadow = true;

    const cheatLine = new THREE.Mesh(new THREE.BoxGeometry(28, 1.15, 7.25), trimMat);
    cheatLine.position.set(-2, -0.2, 0);

    // Tail empennage: horizontal stabilizer + vertical fin + accent rudder flash
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.65, 19), bodyMat);
    hStab.position.set(-18.5, 0.75, 0);
    hStab.castShadow = true;

    const vFin = new THREE.Mesh(new THREE.BoxGeometry(7.2, 8.2, 0.75), bodyMat);
    vFin.position.set(-17.8, 4.6, 0);
    vFin.rotation.z = 0.26;
    vFin.castShadow = true;

    const rudderAccent = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7.2, 0.84), trimMat);
    rudderAccent.position.set(-20.2, 4.6, 0);
    rudderAccent.rotation.z = 0.22;

    airframe.add(fwdBody, cowlBand, rearBoom, cheatLine, hStab, vFin, rudderAccent);

    // Propeller spinner & blades mounted at nose (+X)
    const spinner = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.4, 12), strutMat);
    spinner.rotation.z = -Math.PI / 2;
    spinner.position.set(18.2, -0.1, 0);
    airframe.add(spinner);

    for (let bi = 0; bi < s.blades; bi++) {
      const ang = (bi * Math.PI * 2) / s.blades + 0.35;
      const bladeWrap = new THREE.Group();
      bladeWrap.position.set(17.1, -0.1, 0);
      bladeWrap.rotation.x = ang;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 9.2, 1.05), propMat);
      blade.position.y = 4.2;
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.1, 1.08), propTipMat);
      tip.position.y = 8.4;
      bladeWrap.add(blade, tip);
      airframe.add(bladeWrap);
    }

    // Wing & cockpit layout tailored by aircraft variant
    if (s.variant === 'biplane') {
      // Twin stacked upper & lower wings with wingtip stripes & dual N-struts
      const topWing = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.8, 48), bodyMat);
      topWing.position.set(4.5, 6.4, 0);
      topWing.castShadow = true;
      const botWing = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.8, 44), bodyMat);
      botWing.position.set(3.2, -1.5, 0);
      botWing.castShadow = true;
      const topStripe = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.88, 48.2), trimMat);
      topStripe.position.set(6.5, 6.4, 0);
      airframe.add(topWing, botWing, topStripe);

      for (const side of [-1, 1]) {
        for (const ox of [2.5, 6.5]) {
          const interStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 8.2, 6), strutMat);
          interStrut.position.set(ox, 2.45, side * 16.5);
          airframe.add(interStrut);
        }
        const cabane = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 4.6, 6), strutMat);
        cabane.position.set(4.5, 4.2, side * 2.4);
        airframe.add(cabane);
      }
      const windscreen = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 4.6), canopyMat);
      windscreen.position.set(2.4, 3.6, 0);
      windscreen.rotation.z = -0.45;
      airframe.add(windscreen);
    } else if (s.variant === 'high_wing' || s.variant === 'cub') {
      const span = s.variant === 'cub' ? 50 : 54;
      const mainWing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.95, span), bodyMat);
      mainWing.position.set(3.2, 4.2, 0);
      mainWing.castShadow = true;
      const wingAccent = new THREE.Mesh(new THREE.BoxGeometry(9.7, 1.0, 4.5), trimMat);
      wingAccent.position.set(3.2, 4.2, -span * 0.44);
      const wingAccentR = wingAccent.clone();
      wingAccentR.position.z = span * 0.44;

      const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.6, 5.8), canopyMat);
      cabinGlass.position.set(4.6, 2.1, 0);
      airframe.add(mainWing, wingAccent, wingAccentR, cabinGlass);

      // Diagonal wing lift struts
      for (const side of [-1, 1]) {
        const wingStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 13.5, 6), strutMat);
        wingStrut.position.set(3.2, 1.2, side * 9.5);
        wingStrut.rotation.x = side * 1.1;
        airframe.add(wingStrut);
      }
    } else {
      // Low-wing Warbird, Sport Cruiser, and Experimental Racer
      const span = s.variant === 'warbird' ? 54 : s.variant === 'racer' ? 44 : 50;
      for (const side of [-1, 1]) {
        const halfWing = new THREE.Mesh(
          new THREE.BoxGeometry(s.variant === 'warbird' ? 10.2 : 8.8, 0.9, span / 2),
          bodyMat,
        );
        halfWing.position.set(3.2, -1.2, side * (span / 4 + 1.4));
        halfWing.rotation.x = -side * 0.06;
        halfWing.castShadow = true;
        airframe.add(halfWing);

        if (s.variant === 'sport') {
          const winglet = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 0.7), trimMat);
          winglet.position.set(2.2, 0.9, side * (span / 2 + 1.2));
          winglet.rotation.x = side * 0.28;
          airframe.add(winglet);
        }
      }

      const canopy = new THREE.Mesh(new THREE.CapsuleGeometry(2.7, 6.2, 6, 12), canopyMat);
      canopy.rotation.z = Math.PI / 2;
      canopy.scale.set(0.82, 1.0, 0.92);
      canopy.position.set(1.8, 3.2, 0);
      airframe.add(canopy);
    }

    // Wingtip red/green navigation beacons
    const halfSpanPos = s.variant === 'biplane' ? 24 : s.variant === 'racer' ? 23 : 26.5;
    const tipY = s.variant === 'biplane' ? 6.4 : s.variant === 'high_wing' || s.variant === 'cub' ? 4.2 : -0.4;
    const redBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), navRedMat);
    redBeacon.position.set(4.5, tipY, -halfSpanPos);
    const greenBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), navGreenMat);
    greenBeacon.position.set(4.5, tipY, halfSpanPos);
    airframe.add(redBeacon, greenBeacon);

    planeRoot.add(airframe);

    // Undercarriage: Landing gear struts & grounded rubber tires on pavement
    const mainGearX = isTaildragger ? 7.5 : -0.5;
    for (const side of [-1, 1]) {
      const wheelZ = side * 6.8;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 6.8, 6), strutMat);
      leg.position.set(mainGearX, 3.8, side * 4.5);
      leg.rotation.x = -side * 0.52;
      const wheel = new THREE.Mesh(tireGeo, tireMat);
      wheel.position.set(mainGearX, 1.95, wheelZ);
      wheel.castShadow = true;
      planeRoot.add(leg, wheel);

      if (s.variant === 'sport' || s.variant === 'racer') {
        const wheelPant = new THREE.Mesh(new THREE.CapsuleGeometry(1.4, 3.2, 5, 8), trimMat);
        wheelPant.rotation.z = Math.PI / 2;
        wheelPant.position.set(mainGearX, 2.0, wheelZ);
        planeRoot.add(wheelPant);
      }
    }

    if (isTaildragger) {
      const tailLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.4, 6), strutMat);
      tailLeg.position.set(-18.5, 2.0, 0);
      const tWheel = new THREE.Mesh(tailWheelGeo, tireMat);
      tWheel.position.set(-18.5, 1.1, 0);
      planeRoot.add(tailLeg, tWheel);
    } else {
      const noseLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 5.2, 6), strutMat);
      noseLeg.position.set(11.8, 3.6, 0);
      const nWheel = new THREE.Mesh(tireGeo, tireMat);
      nWheel.scale.set(0.8, 0.8, 0.85);
      nWheel.position.set(11.8, 1.65, 0);
      planeRoot.add(noseLeg, nWheel);
    }

    group.add(planeRoot);
  }

  return group;
}

export interface OshkoshMarinaRig {
  group: THREE.Group;
  update: (t: number) => void;
}

/**
 * Builds Oshkosh Marina Cove at the SE Fox River mouth / Lake Winnebago plus Menominee Pier:
 * - Main timber pier & 5 south slip finger piers with copper-capped pilings, cleats, life rings & lanterns
 * - Harbormaster Boathouse & Bait Shack (live bait tanks, ice chest, fuel pedestal & boat trailer)
 * - Bespoke wooden "OSHKOSH MARINA" archway sign (transparent canvas background)
 * - 2 gently bobbing moored sailboats + flashing harbor breakwater light & red channel buoy
 */
export function buildOshkoshMarinaComplex(textures: CityTexturePack): OshkoshMarinaRig {
  const group = new THREE.Group();

  const pierMat = new THREE.MeshStandardMaterial({
    color: '#8c6239',
    map: textures.boardwalkMap,
    bumpMap: textures.boardwalkBump,
    bumpScale: 0.45,
    roughness: 0.84,
  });
  const pilingMat = new THREE.MeshStandardMaterial({ color: '#4d352a', roughness: 0.9 });
  const cedarWallMat = new THREE.MeshStandardMaterial({
    color: '#9c7853',
    map: textures.woodPlankMap,
    roughness: 0.78,
  });
  const navyTrimMat = new THREE.MeshStandardMaterial({ color: '#133554', roughness: 0.56 });
  const metalRoofMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.62,
    roughness: 0.38,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.82, roughness: 0.25 });
  const cleatMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.86, roughness: 0.22 });
  const orangeBuoyMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.48 });
  const redBuoyMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.46 });
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.24, clearcoat: 0.7 });
  const sailMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.86, side: THREE.DoubleSide });
  const lanternGlowMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
  const greenChannelMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
  const redChannelMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });

  // 1. Main Harbor Timber Pier (`7640, 4820`, width 500 -> 7390..7890)
  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(500, 2.2, 32), pierMat);
  mainDeck.position.set(7640, 1.1, 4820);
  mainDeck.castShadow = true;
  mainDeck.receiveShadow = true;
  const edgeTrimN = new THREE.Mesh(new THREE.BoxGeometry(500, 1.2, 2.2), navyTrimMat);
  edgeTrimN.position.set(7640, 2.4, 4804.5);
  const edgeTrimS = new THREE.Mesh(new THREE.BoxGeometry(500, 1.2, 2.2), navyTrimMat);
  edgeTrimS.position.set(7640, 2.4, 4835.5);
  group.add(mainDeck, edgeTrimN, edgeTrimS);

  for (let px = 7420; px <= 7860; px += 70) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.0, 7.5, 8), navyTrimMat);
    bollard.position.set(px, 5.2, 4807);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 8), lanternGlowMat);
    globe.position.set(px, 9.4, 4807);
    const cleat = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.8, 1.2), cleatMat);
    cleat.position.set(px + 22, 2.5, 4833);
    group.add(bollard, globe, cleat);
  }

  // Twin orange life-preserver safety posts on main pier
  for (const lx of [7475, 7795]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.5, 1.4), whiteMat);
    post.position.set(lx, 5.8, 4807);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.55, 8, 14), orangeBuoyMat);
    ring.position.set(lx, 7.2, 4808.2);
    group.add(post, ring);
  }

  // 2. Five South Boat-Slip Finger Piers (`x = 7440, 7530, 7620, 7710, 7800`, z = 4834..4902)
  for (const sx of [7440, 7530, 7620, 7710, 7800]) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(12, 1.8, 68), pierMat);
    finger.position.set(sx, 0.9, 4868);
    finger.castShadow = true;
    finger.receiveShadow = true;
    group.add(finger);

    for (const pz of [4854, 4901]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.4, 12, 8), pilingMat);
      piling.position.set(sx, 3.2, pz);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(2.25, 2.25, 0.8, 8), brassMat);
      cap.position.set(sx, 9.2, pz);
      group.add(piling, cap);
    }
    const fCleat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 3.2), cleatMat);
    fCleat.position.set(sx - 4.2, 2.1, 4878);
    group.add(fCleat);
  }

  // 3. Harbor Breakwater Beacon (Pier Head East) & Bobbing Red Channel Buoy
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 22, 8), whiteMat);
  tower.position.set(7886, 12, 4820);
  const channelGreen = new THREE.Mesh(new THREE.SphereGeometry(2.0, 10, 8), greenChannelMat);
  channelGreen.position.set(7886, 24, 4820);
  group.add(tower, channelGreen);

  const buoyGrp = new THREE.Group();
  buoyGrp.position.set(7908, 0.4, 5065);
  const buoyHull = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.0, 3.4, 12), redBuoyMat);
  buoyHull.position.y = 1.6;
  const buoyCage = new THREE.Mesh(new THREE.ConeGeometry(2.6, 8.5, 4), redBuoyMat);
  buoyCage.position.y = 7.4;
  const channelRed = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), redChannelMat);
  channelRed.position.y = 12.2;
  buoyGrp.add(buoyHull, buoyCage, channelRed);
  group.add(buoyGrp);

  // 4. Menominee Park Wooden Fishing & Boat Pier (`7918, 3150`, w = 72, d = 24)
  const menPier = new THREE.Mesh(new THREE.BoxGeometry(72, 2.0, 26), pierMat);
  menPier.position.set(7918, 1.0, 3150);
  menPier.castShadow = true;
  menPier.receiveShadow = true;
  group.add(menPier);
  for (const mx of [7948]) {
    for (const mz of [3139, 3161]) {
      const mPile = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.1, 11, 8), pilingMat);
      mPile.position.set(mx, 2.8, mz);
      group.add(mPile);
    }
  }
  const mPost = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 9, 8), navyTrimMat);
  mPost.position.set(7944, 6.2, 3140);
  const mLamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), lanternGlowMat);
  mLamp.position.set(7944, 11.2, 3140);
  group.add(mPost, mLamp);

  // 5. Harbormaster Boathouse & Bait Shack (`x: 7520, z: 4748`)
  const bhX = 7520;
  const bhZ = 4748;
  const shackBody = new THREE.Mesh(new THREE.BoxGeometry(92, 24, 48), cedarWallMat);
  shackBody.position.set(bhX, 12, bhZ);
  shackBody.castShadow = true;
  shackBody.receiveShadow = true;
  const shackRoof = new THREE.Mesh(new THREE.ConeGeometry(1, 16, 4), metalRoofMat);
  shackRoof.rotation.y = Math.PI / 4;
  shackRoof.scale.set(98 * 0.7071, 1, 56 * 0.7071);
  shackRoof.position.set(bhX, 32, bhZ);
  shackRoof.castShadow = true;
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(98, 1.6, 22), pierMat);
  porchDeck.position.set(bhX, 0.8, bhZ + 33);
  const baitDoor = new THREE.Mesh(new THREE.BoxGeometry(14, 18, 1.8), navyTrimMat);
  baitDoor.position.set(bhX, 9.5, bhZ + 24.5);
  const shackWin = new THREE.Mesh(
    new THREE.BoxGeometry(24, 10, 1.6),
    new THREE.MeshBasicMaterial({ color: '#fde68a' }),
  );
  shackWin.position.set(bhX + 26, 13, bhZ + 24.5);
  const fuelPedestal = new THREE.Mesh(new THREE.BoxGeometry(5.5, 11, 4.5), redBuoyMat);
  fuelPedestal.position.set(7430, 5.5, 4798);
  const iceChest = new THREE.Mesh(new THREE.BoxGeometry(13, 8.5, 8.2), whiteMat);
  iceChest.position.set(bhX - 28, 5.2, bhZ + 28);
  const liveTank = new THREE.Mesh(
    new THREE.BoxGeometry(10, 6.5, 7.5),
    new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 }),
  );
  liveTank.position.set(bhX + 34, 4.2, bhZ + 28);
  group.add(shackBody, shackRoof, porchDeck, baitDoor, shackWin, fuelPedestal, iceChest, liveTank);

  // Wooden Oshkosh Marina Sign facing South & West harbor approaches
  const signTex = createOshkoshMarinaSignTexture();
  const signGrp = createDoubleFacedSign(signTex, 82, 28);
  signGrp.position.set(bhX, 26, bhZ + 26);
  group.add(signGrp);

  // Parked tandem boat trailer near launch apron (`7385, 4725`)
  const trFrame = new THREE.Mesh(new THREE.BoxGeometry(34, 1.5, 16), cleatMat);
  trFrame.position.set(7390, 3.2, 4728);
  group.add(trFrame);
  for (const tz of [4719, 4737]) {
    const trWheel = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 3.2, 2.0, 10),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 }),
    );
    trWheel.rotation.x = Math.PI / 2;
    trWheel.position.set(7388, 3.2, tz);
    group.add(trWheel);
  }

  // 6. Two Scenery Sailboats gently rocking on Lake Winnebago & Slip 3
  const sailboats: Array<{ grp: THREE.Group; phase: number }> = [];
  const buildSailboat = (sx: number, sz: number, rotY: number, phase: number): void => {
    const sb = new THREE.Group();
    sb.position.set(sx, 0.8, sz);
    sb.rotation.y = rotY;
    const hull = new THREE.Mesh(new THREE.BoxGeometry(58, 7.5, 20), whiteMat);
    hull.position.y = 4.2;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(10.5, 18, 4), whiteMat);
    bow.rotation.z = -Math.PI / 2;
    bow.rotation.x = Math.PI / 4;
    bow.scale.set(0.75, 1, 1);
    bow.position.set(36, 4.4, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(58.5, 1.6, 20.4), navyTrimMat);
    stripe.position.y = 6.2;
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(24, 4.4, 12), whiteMat);
    cabin.position.set(-2, 9.8, 0);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.95, 58, 8), cleatMat);
    mast.position.set(4, 34, 0);
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 28, 6), cleatMat);
    boom.rotation.z = Math.PI / 2;
    boom.position.set(-10, 15.5, 0);
    const furledSail = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.85, 26, 6), sailMat);
    furledSail.rotation.z = Math.PI / 2;
    furledSail.position.set(-10, 16.5, 0);
    sb.add(hull, bow, stripe, cabin, mast, boom, furledSail);
    group.add(sb);
    sailboats.push({ grp: sb, phase });
  };
  buildSailboat(7665, 4892, Math.PI / 2, 0.4);
  buildSailboat(7990, 4560, 0.35, 1.9);

  const update = (t: number): void => {
    for (const s of sailboats) {
      s.grp.position.y = 0.8 + Math.sin(t * 1.4 + s.phase) * 0.65;
      s.grp.rotation.z = Math.sin(t * 1.1 + s.phase) * 0.035;
      s.grp.rotation.x = Math.cos(t * 1.3 + s.phase) * 0.025;
    }
    buoyGrp.position.y = 0.4 + Math.sin(t * 2.1) * 0.55;
    buoyGrp.rotation.z = Math.sin(t * 1.8) * 0.09;
    const pulse = Math.sin(t * 4.5) > 0;
    greenChannelMat.color.set('#22c55e').multiplyScalar(pulse ? 2.2 : 0.45);
    redChannelMat.color.set('#ef4444').multiplyScalar(!pulse ? 2.2 : 0.45);
  };

  return { group, update };
}
