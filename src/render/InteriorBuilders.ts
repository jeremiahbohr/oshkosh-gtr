/**
 * InteriorBuilders — All 6 enterable indoor 3D room environments for Bohr Bay.
 *
 * Extracted from LandmarkBuilders.ts to give enterable interiors (Safehouse Villa,
 * Gas Stations, Corner Bodegas, Gun Shop, Retro Diners, and the 3-Story Parking Garage)
 * a dedicated, self-contained home.
 */

import * as THREE from 'three';
import {
  ARCADE_INTERIOR,
  BOUTIQUE_INTERIOR,
  BOUTIQUE_OUTFITS,
  BULLSEYE_INTERIOR,
  CORNER_STORE_INTERIOR,
  DEBS_TAVERN_INTERIOR,
  DINER_INTERIOR,
  GAS_STATION_INTERIOR,
  GUN_SHOP_INTERIOR,
  JON_JON_HOUSE_INTERIOR,
  PARKING_GARAGE_INTERIOR,
} from '../engine/Catalog';
import type { CityId } from '../shared/types';
import {
  type CityTexturePack,
  createArcadeArtTexture,
  createBoutiqueArtTexture,
  createBullseyeAisleSignTexture,
  createCabinetMarqueeTexture,
  createClassicMtvCanvas,
  createDartboardTexture,
  createNeonSignTexture,
  createPubMirrorTexture,
  createRainbowBeerNeonTexture,
  createStarbucksStyleCafeSignTexture,
  createWisconsinBeerPlaqueTexture,
} from './ProceduralTextures';
import { buildBullseyeStoreDetail } from './BullseyeStore';
import { AISLE_CATEGORIES } from './BullseyeStoreArt';

const isOshkoshCity = (cityId: CityId): boolean =>
  cityId === 'oshkosh' || cityId === 'lambeau_north';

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
 * Builds Jon Jon's cozy 3-room modern Miami interior (Living Room, Kitchenette & Bedroom)
 * with warm hardwood floors, leather sectional, Vice TV, glowing rug, save desk, and nap bed!
 */
export function buildJonJonHouseInterior(
  textures?: CityTexturePack,
  cityId: CityId = 'leonida_bay',
): THREE.Group {
  const I = JON_JON_HOUSE_INTERIOR;
  const group = new THREE.Group();
  const w = I.maxX - I.minX;
  const d = I.maxY - I.minY;
  const h = 62;

  const floorMat = new THREE.MeshPhysicalMaterial({
    color: '#c29b76',
    map: textures?.woodPlankMap,
    bumpMap: textures?.woodPlankBump,
    bumpScale: 0.65,
    roughness: 0.36,
    clearcoat: 0.45,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.15,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#ece8df',
    map: textures?.interiorWallMap,
    bumpMap: textures?.interiorWallBump,
    bumpScale: 0.45,
    roughness: 0.78,
  });
  const accentWallMat = new THREE.MeshStandardMaterial({
    color: '#2c3a4f',
    map: textures?.stuccoMap,
    bumpMap: textures?.stuccoBump,
    bumpScale: 0.45,
    roughness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45 });
  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: '#523320',
    map: textures?.woodPlankMap,
    bumpMap: textures?.woodPlankBump,
    bumpScale: 0.5,
    roughness: 0.52,
  });
  const leatherMat = new THREE.MeshPhysicalMaterial({
    color: '#1f2430',
    bumpMap: textures?.fabricWeaveBump,
    bumpScale: 0.25,
    roughness: 0.42,
    clearcoat: 0.35,
  });
  const graniteMat = new THREE.MeshPhysicalMaterial({
    color: '#334155',
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 0.85,
  });

  // Warm hardwood floor + subtle ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 16, d + 16), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(I.centerX, 0.1, I.centerY);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 16, d + 16),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.9, side: THREE.DoubleSide }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(I.centerX, h, I.centerY);
  group.add(ceiling);

  // Outer perimeter walls (North, South, West, East)
  const northWall = new THREE.Mesh(new THREE.BoxGeometry(w + 12, h, 8), accentWallMat);
  northWall.position.set(I.centerX, h / 2, I.minY - 4);
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(w + 12, h, 8), wallMat);
  southWall.position.set(I.centerX, h / 2, I.maxY + 4);
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(8, h, d + 12), wallMat);
  westWall.position.set(I.minX - 4, h / 2, I.centerY);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(8, h, d + 12), wallMat);
  eastWall.position.set(I.maxX + 4, h / 2, I.centerY);
  group.add(northWall, southWall, westWall, eastWall);

  // Interior partition wall separating Bedroom (west) from Living Room (east) with open doorway!
  const partNorthLen = I.doorwayMinY - I.minY;
  const partNorth = new THREE.Mesh(new THREE.BoxGeometry(6, h, partNorthLen), wallMat);
  partNorth.position.set(I.partitionX, h / 2, I.minY + partNorthLen / 2);
  const partSouthLen = I.maxY - I.doorwayMaxY;
  const partSouth = new THREE.Mesh(new THREE.BoxGeometry(6, h, partSouthLen), wallMat);
  partSouth.position.set(I.partitionX, h / 2, I.doorwayMaxY + partSouthLen / 2);
  const doorwayHeader = new THREE.Mesh(new THREE.BoxGeometry(6, 22, I.doorwayMaxY - I.doorwayMinY), wallMat);
  doorwayHeader.position.set(I.partitionX, h - 11, (I.doorwayMinY + I.doorwayMaxY) / 2);
  group.add(partNorth, partSouth, doorwayHeader);

  // Glowing Front Exit Door on south wall + welcome mat
  const frontDoor = new THREE.Mesh(new THREE.BoxGeometry(24, 34, 3), woodDarkMat);
  frontDoor.position.set(I.exitDoor.x, 17, I.maxY - 1);
  const exitSignTex = createNeonSignTexture(
    isOshkoshCity(cityId) ? 'EXIT TO OSHKOSH' : 'EXIT TO PALM HEIGHTS',
    '#00f0ff',
  );
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 9),
    new THREE.MeshBasicMaterial({ map: exitSignTex }),
  );
  exitSign.position.set(I.exitDoor.x, 40, I.maxY - 2.5);
  exitSign.rotation.y = Math.PI;
  const welcomeMat = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 16),
    new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.9 }),
  );
  welcomeMat.rotation.x = -Math.PI / 2;
  welcomeMat.position.set(I.exitDoor.x, 0.35, I.maxY - 12);
  group.add(frontDoor, exitSign, welcomeMat);

  // ROOM 1: LIVING ROOM (center-east: rug, leather L-couch, coffee table, big TV & Save Console Desk!)
  const livingRug = new THREE.Mesh(
    new THREE.PlaneGeometry(92, 66),
    new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.92 }),
  );
  livingRug.rotation.x = -Math.PI / 2;
  livingRug.position.set(-2355, 0.3, -2405);
  group.add(livingRug);

  // Leather couch facing north toward the widescreen TV
  const couchSeat = new THREE.Mesh(new THREE.BoxGeometry(58, 9, 22), leatherMat);
  couchSeat.position.set(-2355, 4.5, -2380);
  const couchBack = new THREE.Mesh(new THREE.BoxGeometry(58, 13, 6), leatherMat);
  couchBack.position.set(-2355, 11.5, -2371);
  const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(34, 6.5, 16), woodDarkMat);
  coffeeTable.position.set(-2355, 3.25, -2408);
  group.add(couchSeat, couchBack, coffeeTable);

  // Media console + POWERED-OFF widescreen OLED TV (sleek obsidian black glass + tiny red standby dot!)
  const mediaStand = new THREE.Mesh(new THREE.BoxGeometry(62, 10, 14), woodDarkMat);
  mediaStand.position.set(-2365, 5, I.minY + 12);
  const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(46, 25, 2.2), trimMat);
  tvFrame.position.set(-2365, 28, I.minY + 3.5);
  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 21),
    new THREE.MeshPhysicalMaterial({
      color: '#060910',
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
    }),
  );
  tvScreen.position.set(-2365, 28, I.minY + 4.8);
  const standbyDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 6, 6),
    new THREE.MeshBasicMaterial({ color: '#ef4444' }),
  );
  standbyDot.position.set(-2346, 16.5, I.minY + 4.9);
  const soundbar = new THREE.Mesh(new THREE.BoxGeometry(28, 2.6, 4), trimMat);
  soundbar.position.set(-2365, 11.4, I.minY + 12);
  group.add(mediaStand, tvFrame, tvScreen, standbyDot, soundbar);

  // Framed Exterior Windows with Venetian Blinds / Shades (3 warm daylight-lit windows around the home!)
  const addWindowWithBlinds = (wx: number, wy: number, wz: number, rotY: number) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.rotation.y = rotY;
    const outerFrame = new THREE.Mesh(new THREE.BoxGeometry(36, 24, 2.2), wallMat);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(40, 2.0, 4.5), woodDarkMat);
    sill.position.set(0, -12.5, 1.2);
    const glassGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(32, 20),
      new THREE.MeshBasicMaterial({ color: '#bae6fd' }),
    );
    glassGlow.position.z = 1.2;
    wg.add(outerFrame, sill, glassGlow);
    // Horizontal Venetian blind slats
    const blindMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.5 });
    for (let s = 0; s < 6; s++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(31, 1.2, 0.6), blindMat);
      slat.position.set(0, 7.5 - s * 2.4, 1.65);
      slat.rotation.x = 0.28;
      wg.add(slat);
    }
    group.add(wg);
  };
  addWindowWithBlinds(-2292, 32, I.maxY - 1.5, Math.PI); // Living room south front window
  addWindowWithBlinds(I.maxX - 1.5, 34, -2315, -Math.PI / 2); // Dining/Kitchen east window
  addWindowWithBlinds(I.minX + 1.5, 32, -2425, Math.PI / 2); // Bedroom west window

  // Framed Canvas Wall Art (3 stylish framed pieces across Living Room & Bedroom walls!)
  const addFramedArt = (ax: number, ay: number, az: number, rotY: number, bgHex: string, accentHex: string) => {
    const ag = new THREE.Group();
    ag.position.set(ax, ay, az);
    ag.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(22, 16, 1.4), trimMat);
    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(18.5, 12.5),
      new THREE.MeshStandardMaterial({ color: bgHex, roughness: 0.7 }),
    );
    canvas.position.z = 0.8;
    const horizon = new THREE.Mesh(
      new THREE.CircleGeometry(3.6, 16),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.55 }),
    );
    horizon.position.set(-2, 1.2, 0.9);
    const bar = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 3.2),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 }),
    );
    bar.position.set(0, -3.5, 0.92);
    ag.add(frame, canvas, horizon, bar);
    group.add(ag);
  };
  addFramedArt(-2310, 32, I.minY + 2.5, 0, '#f97316', '#fde047'); // Sunset print in Living Room
  addFramedArt(I.partitionX + 2.5, 32, -2340, Math.PI / 2, '#0284c7', '#f472b6'); // Ocean art on Living divider wall
  addFramedArt(I.partitionX - 2.5, 32, -2465, -Math.PI / 2, '#0f766e', '#fbbf24'); // Palm art in Bedroom

  // Living Room Bookshelf + Floor Lamp + Indoor Potted Plant
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(24, 34, 9), woodDarkMat);
  shelf.position.set(I.partitionX + 16, 17, I.minY + 9);
  const bookCols = ['#ef4444', '#38bdf8', '#facc15', '#10b981', '#a855f7'];
  for (let row = 0; row < 3; row++) {
    for (let bk = 0; bk < 5; bk++) {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 5.5, 6),
        new THREE.MeshStandardMaterial({ color: bookCols[(row + bk) % bookCols.length], roughness: 0.7 }),
      );
      book.position.set(I.partitionX + 9 + bk * 3.4, 9 + row * 9.5, I.minY + 10);
      group.add(book);
    }
  }
  const fLampPole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.8, 28, 8), graniteMat);
  fLampPole.position.set(-2418, 14, -2374);
  const fLampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(4.5, 6.2, 8, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fef3c7').multiplyScalar(1.25) }),
  );
  fLampShade.position.set(-2418, 30, -2374);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 3.0, 7, 8), woodDarkMat);
  pot.position.set(-2255, 3.5, I.maxY - 22);
  const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.7 });
  for (let lf = 0; lf < 5; lf++) {
    const a = (lf / 5) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(9, 0.8, 2.6), leafMat);
    leaf.position.set(-2255 + Math.cos(a) * 4, 9.5, I.maxY - 22 + Math.sin(a) * 4);
    leaf.rotation.y = -a;
    leaf.rotation.z = 0.45;
    group.add(leaf);
  }
  group.add(shelf, fLampPole, fLampShade, pot);

  // Save & Laptop Desk (northeast corner)
  const desk = new THREE.Mesh(new THREE.BoxGeometry(36, 12, 18), woodDarkMat);
  desk.position.set(I.saveDeskSpot.x, 6, I.saveDeskSpot.y - 14);
  const laptop = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.8, 7),
    new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8 }),
  );
  laptop.position.set(I.saveDeskSpot.x, 12.5, I.saveDeskSpot.y - 14);
  const laptopScreen = new THREE.Mesh(
    new THREE.BoxGeometry(10, 6.5, 0.6),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  laptopScreen.position.set(I.saveDeskSpot.x, 15.8, I.saveDeskSpot.y - 17.5);
  const saveRing = new THREE.Mesh(
    new THREE.RingGeometry(10, 13, 24),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide }),
  );
  saveRing.rotation.x = -Math.PI / 2;
  saveRing.position.set(I.saveDeskSpot.x, 0.4, I.saveDeskSpot.y + 4);
  group.add(desk, laptop, laptopScreen, saveRing);

  // ROOM 2: KITCHENETTE (granite counter, upper cabinets, microwave, coffee maker, toaster, sink & bar stools!)
  const counter = new THREE.Mesh(new THREE.BoxGeometry(20, 16, 78), graniteMat);
  counter.position.set(I.maxX - 14, 8, -2365);
  const fridge = new THREE.Mesh(
    new THREE.BoxGeometry(20, 38, 22),
    new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.25 }),
  );
  fridge.position.set(I.maxX - 14, 19, -2420);
  const upperCab = new THREE.Mesh(new THREE.BoxGeometry(13, 14, 72), woodDarkMat);
  upperCab.position.set(I.maxX - 8, 41, -2365);

  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.2 });
  // Stainless sink & gooseneck faucet
  const sinkBasin = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 16), chromeMat);
  sinkBasin.position.set(I.maxX - 14, 16.4, -2368);
  const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 5.5, 8), chromeMat);
  faucet.position.set(I.maxX - 8, 19, -2368);

  // Stainless Countertop Microwave with glowing green clock readout
  const microwave = new THREE.Mesh(new THREE.BoxGeometry(10, 7, 14), chromeMat);
  microwave.position.set(I.maxX - 12, 19.6, -2392);
  const microDoor = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.2, 9.5), trimMat);
  microDoor.position.set(I.maxX - 17.2, 19.6, -2393);
  const microClock = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 1.5, 2.5),
    new THREE.MeshBasicMaterial({ color: '#34d399' }),
  );
  microClock.position.set(I.maxX - 17.2, 20.8, -2386);

  // Coffee Maker with glass carafe + warm amber power LED
  const coffeeBody = new THREE.Mesh(new THREE.BoxGeometry(6.5, 8.2, 6.5), trimMat);
  coffeeBody.position.set(I.maxX - 12, 20.1, -2346);
  const carafe = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 2.4, 4.2, 10),
    new THREE.MeshPhysicalMaterial({ color: '#1c1917', roughness: 0.1, clearcoat: 1 }),
  );
  carafe.position.set(I.maxX - 14.5, 18.4, -2346);

  // Chrome 2-Slice Toaster
  const toaster = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.6, 7.2), chromeMat);
  toaster.position.set(I.maxX - 12, 18.3, -2332);

  // Twin Kitchen Bar Stools along counter front
  for (const sz of [-2352, -2382]) {
    const stoolPed = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.8, 10, 8), chromeMat);
    stoolPed.position.set(I.maxX - 30, 5, sz);
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 2.2, 12), leatherMat);
    cushion.position.set(I.maxX - 30, 10.8, sz);
    group.add(stoolPed, cushion);
  }
  group.add(
    counter,
    fridge,
    upperCab,
    sinkBasin,
    faucet,
    microwave,
    microDoor,
    microClock,
    coffeeBody,
    carafe,
    toaster,
  );

  // ROOM 3: BEDROOM (west room: cozy platform bed, teal duvet, pillows, glowing warm lamp & nap marker!)
  const bedRug = new THREE.Mesh(
    new THREE.PlaneGeometry(78, 86),
    new THREE.MeshStandardMaterial({ color: '#312e81', roughness: 0.92 }),
  );
  bedRug.rotation.x = -Math.PI / 2;
  bedRug.position.set(-2510, 0.3, -2425);

  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(44, 6, 56), woodDarkMat);
  bedFrame.position.set(-2522, 3, -2435);
  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(40, 5.5, 52),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 }),
  );
  mattress.position.set(-2522, 8.5, -2435);
  const duvet = new THREE.Mesh(
    new THREE.BoxGeometry(41, 6.2, 36),
    new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.82 }),
  );
  duvet.position.set(-2522, 9.0, -2427);
  const pillowL = new THREE.Mesh(
    new THREE.BoxGeometry(15, 3.2, 9),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.8 }),
  );
  pillowL.position.set(-2532, 12.2, -2454);
  const pillowR = pillowL.clone();
  pillowR.position.x = -2512;
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(46, 22, 4), woodDarkMat);
  headboard.position.set(-2522, 11, -2464);

  // Glowing bedside lamp + pulsing gold Nap ring beside the bed
  const nightstand = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 14), woodDarkMat);
  nightstand.position.set(-2485, 5, -2456);
  const lampShade = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 5.0, 6.5, 10),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#fde68a').multiplyScalar(1.4) }),
  );
  lampShade.position.set(-2485, 16, -2456);
  const napRing = new THREE.Mesh(
    new THREE.RingGeometry(11, 14, 24),
    new THREE.MeshBasicMaterial({ color: '#fbbf24', side: THREE.DoubleSide }),
  );
  napRing.rotation.x = -Math.PI / 2;
  napRing.position.set(I.bedSpot.x + 26, 0.4, I.bedSpot.y + 18);

  const napSignTex = createNeonSignTexture('BED — NAP (+6H)', '#fbbf24');
  const napSign = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 8.5),
    new THREE.MeshBasicMaterial({ map: napSignTex }),
  );
  napSign.position.set(-2522, 32, I.minY + 4.8);

  // Armored Palm Heights Home Safe Vault in bedroom south-west alcove (`I.safeSpot`)
  const safeSteelMat = new THREE.MeshPhysicalMaterial({
    color: '#1e293b',
    metalness: 0.78,
    roughness: 0.28,
    clearcoat: 0.35,
  });
  const chromeSafeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.16 });
  const safeBody = new THREE.Mesh(new THREE.BoxGeometry(16, 22, 16), safeSteelMat);
  safeBody.position.set(-2548, 11, -2324);
  const safeDoor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 19, 13.5), safeSteelMat);
  safeDoor.position.set(-2539.5, 11, -2324);
  const dialRing = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 1.4, 14), chromeSafeMat);
  dialRing.rotation.z = Math.PI / 2;
  dialRing.position.set(-2538.2, 14.2, -2324);
  const handleBarA = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.4, 0.8), chromeSafeMat);
  handleBarA.position.set(-2537.5, 10.2, -2324);
  const handleBarB = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 4.4), chromeSafeMat);
  handleBarB.position.set(-2537.5, 10.2, -2324);
  const ledPad = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 2.4, 3.2),
    new THREE.MeshBasicMaterial({ color: '#34d399' }),
  );
  ledPad.position.set(-2538.2, 17.5, -2320.5);
  const safeRing = new THREE.Mesh(
    new THREE.RingGeometry(9, 12, 24),
    new THREE.MeshBasicMaterial({ color: '#34d399', side: THREE.DoubleSide }),
  );
  safeRing.rotation.x = -Math.PI / 2;
  safeRing.position.set(I.safeSpot.x, 0.4, I.safeSpot.y);
  const safeSignTex = createNeonSignTexture('HOME SAFE • VAULT', '#34d399');
  const safeSign = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 7),
    new THREE.MeshBasicMaterial({ map: safeSignTex }),
  );
  safeSign.rotation.y = Math.PI / 2;
  safeSign.position.set(-2559.5, 29, -2324);

  group.add(
    bedRug,
    bedFrame,
    mattress,
    duvet,
    pillowL,
    pillowR,
    headboard,
    nightstand,
    lampShade,
    napRing,
    napSign,
    safeBody,
    safeDoor,
    dialRing,
    handleBarA,
    handleBarB,
    ledPad,
    safeRing,
    safeSign,
  );

  // Warm interior ceiling lighting so Jon Jon's house feels cozy & inviting at any hour!
  const livingLight = new THREE.PointLight('#fff1d6', 240, 340, 1.35);
  livingLight.position.set(-2340, 48, -2395);
  const bedLight = new THREE.PointLight('#fde68a', 200, 260, 1.4);
  bedLight.position.set(-2510, 46, -2420);
  group.add(livingLight, bedLight);

  return group;
}

function addShopRoomShell(
  group: THREE.Group,
  I: { minX: number; maxX: number; minY: number; maxY: number; ceilingY: number },
  floorColor: string,
  wallColor: string,
  trimColor: string,
  textures?: CityTexturePack,
  useConcreteWalls = false,
): void {
  const w = I.maxX - I.minX;
  const d = I.maxY - I.minY;
  const cx = (I.minX + I.maxX) / 2;
  const cy = (I.minY + I.maxY) / 2;
  const h = I.ceilingY;

  const floorMat = new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.68, metalness: 0.08 });
  const wallMat = new THREE.MeshStandardMaterial({
    color: wallColor,
    map: useConcreteWalls ? textures?.concreteMap : textures?.interiorWallMap,
    bumpMap: useConcreteWalls ? textures?.concreteBump : textures?.interiorWallBump,
    bumpScale: useConcreteWalls ? 0.85 : 0.6,
    roughness: 0.72,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.38, metalness: 0.28 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0.05, cy);
  floor.receiveShadow = true;

  // Tier 4 suspended commercial acoustic ceiling grid with recessed glowing fluorescent light troffers!
  const ceilMat = textures
    ? new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        map: textures.ceilingGridMap,
        emissive: '#fefce8',
        emissiveMap: textures.ceilingGridEmissive,
        emissiveIntensity: 0.95,
        roughness: 0.82,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9, side: THREE.DoubleSide });

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), ceilMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(cx, h, cy);

  const wallN = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), wallMat);
  wallN.position.set(cx, h / 2, I.minY + 1);
  wallN.receiveShadow = true;
  const wallS = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), wallMat);
  wallS.position.set(cx, h / 2, I.maxY - 1);
  wallS.receiveShadow = true;
  const wallW = new THREE.Mesh(new THREE.BoxGeometry(4, h, d), wallMat);
  wallW.position.set(I.minX + 1, h / 2, cy);
  wallW.receiveShadow = true;
  const wallE = new THREE.Mesh(new THREE.BoxGeometry(4, h, d), wallMat);
  wallE.position.set(I.maxX - 1, h / 2, cy);
  wallE.receiveShadow = true;

  // Full 4-wall commercial baseboard & upper soffit crown trim
  const plinthN = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2, 5.2), trimMat);
  plinthN.position.set(cx, 1.6, I.minY + 1.5);
  const plinthW = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, d), trimMat);
  plinthW.position.set(I.minX + 1.5, 1.6, cy);
  const plinthE = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, d), trimMat);
  plinthE.position.set(I.maxX - 1.5, 1.6, cy);
  const crownN = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, 5.4), trimMat);
  crownN.position.set(cx, h - 1.2, I.minY + 1.6);
  const crownW = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.4, d), trimMat);
  crownW.position.set(I.minX + 1.6, h - 1.2, cy);
  const crownE = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.4, d), trimMat);
  crownE.position.set(I.maxX - 1.6, h - 1.2, cy);
  group.add(floor, ceil, wallN, wallS, wallW, wallE, plinthN, plinthW, plinthE, crownN, crownW, crownE);
}

function addGlassExitDoor(group: THREE.Group, doorX: number, wallMaxY: number): void {
  const frameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.6, roughness: 0.35 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.12,
    metalness: 0.1,
    transparent: true,
    opacity: 0.52,
  });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(28, 30, 5.2), frameMat);
  frame.position.set(doorX, 15, wallMaxY - 1.5);
  const pane = new THREE.Mesh(new THREE.BoxGeometry(22, 26, 5.8), glassMat);
  pane.position.set(doorX, 15, wallMaxY - 1.5);
  const mullion = new THREE.Mesh(new THREE.BoxGeometry(1.4, 27, 6.2), frameMat);
  mullion.position.set(doorX, 15, wallMaxY - 1.5);

  const exitTex = createNeonSignTexture('EXIT', '#22c55e');
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 4.8),
    new THREE.MeshBasicMaterial({ map: exitTex }),
  );
  exitSign.rotation.y = Math.PI;
  exitSign.position.set(doorX, 34, wallMaxY - 3.6);
  group.add(frame, pane, mullion, exitSign);
}

function addSubtleCashRegister(
  group: THREE.Group,
  x: number,
  topY: number,
  z: number,
  glowColor = '#34d399',
): void {
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.42, metalness: 0.55 });
  const drawer = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.6, 8.2), bodyMat);
  drawer.position.set(x, topY + 1.3, z);
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.2, 5.4), bodyMat);
  terminal.position.set(x, topY + 4.4, z + 0.4);
  const screenMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 0.85,
    roughness: 0.2,
  });
  const screen = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.4, 0.5), screenMat);
  screen.position.set(x, topY + 5.2, z + 3.2);
  const keyGlow = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 2.2), screenMat);
  keyGlow.position.set(x, topY + 2.8, z + 3.4);
  const softGlow = new THREE.PointLight(glowColor, 20, 42, 1.5);
  softGlow.position.set(x, topY + 7, z + 6);
  group.add(drawer, terminal, screen, keyGlow, softGlow);
}

function createTobaccoBackwallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 192);

  // Header strip
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(0, 0, 256, 30);
  ctx.fillStyle = '#fef08a';
  ctx.font = '900 15px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TOBACCO • LOTTO • SCRATCH-OFFS', 128, 15);

  // 5 neat spring-loaded shelves of iconic red, gold, green (menthol), blue & silver packs
  const brandCols = ['#dc2626', '#eab308', '#16a34a', '#2563eb', '#e2e8f0', '#ea580c'];
  for (let r = 0; r < 5; r++) {
    const sy = 38 + r * 29;
    ctx.fillStyle = '#334155';
    ctx.fillRect(6, sy + 22, 244, 4);
    for (let col = 0; col < 11; col++) {
      const px = 10 + col * 21.5;
      ctx.fillStyle = brandCols[(r * 3 + col) % brandCols.length];
      ctx.fillRect(px, sy + 2, 17, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px + 2, sy + 5, 13, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLottoTicketCaseTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 96;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 192, 96);
  const ticketCols = ['#facc15', '#ec4899', '#22c55e', '#38bdf8', '#f97316', '#a855f7'];
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 6; col++) {
      ctx.fillStyle = ticketCols[(r * 2 + col) % ticketCols.length];
      ctx.fillRect(8 + col * 30, 10 + r * 42, 24, 34);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(11 + col * 30, 15 + r * 42, 18, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(11 + col * 30, 28 + r * 42, 18, 10);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRetailShelfTexture(theme: 'snacks' | 'bodega'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = theme === 'snacks' ? '#1e293b' : '#451a03';
  ctx.fillRect(0, 0, 256, 256);

  const palette =
    theme === 'snacks'
      ? ['#ef4444', '#facc15', '#38bdf8', '#22c55e', '#f97316', '#a855f7']
      : ['#eab308', '#dc2626', '#16a34a', '#0ea5e9', '#d97706', '#f43f5e'];

  const rows = 4;
  const rowH = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const baseY = r * rowH;
    // Shelf backing shadow + metallic shelf lip + price tag strip
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(4, baseY + 6, 248, rowH - 14);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, baseY + rowH - 8, 256, 8);
    // Tiny yellow price tags along the lip
    ctx.fillStyle = '#fde047';
    for (let tx = 10; tx < 246; tx += 38) {
      ctx.fillRect(tx, baseY + rowH - 6, 14, 4);
    }
    // Colorful stocked packages (chip bags, boxes, jars, cans)
    let x = 8;
    let idx = r * 7;
    while (x < 242) {
      const w = 14 + ((idx * 13) % 14);
      const h = 24 + ((idx * 17) % 18);
      ctx.fillStyle = palette[idx % palette.length];
      ctx.fillRect(x, baseY + rowH - 8 - h, w, h);
      // White label band on package
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.fillRect(x + 2, baseY + rowH - 8 - h + 6, Math.max(4, w - 4), 6);
      x += w + 4;
      idx++;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCoolerDoorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#e0f2fe');
  bg.addColorStop(1, '#bae6fd');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 256);

  const drinkCols = ['#ef4444', '#22c55e', '#3b82f6', '#f59e0b', '#ec4899', '#06b6d4'];
  for (let r = 0; r < 5; r++) {
    const sy = 26 + r * 44;
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(8, sy + 28, 112, 4);
    for (let col = 0; col < 5; col++) {
      ctx.fillStyle = drinkCols[(r + col) % drinkCols.length];
      ctx.fillRect(14 + col * 20, sy + 4, 13, 24);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(17 + col * 20, sy + 2, 7, 3);
    }
  }
  // Chrome door frame & vertical handle
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 248);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(108, 96, 6, 64);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTileFloorTexture(baseHex: string, groutHex: string, repeatX = 8, repeatY = 6): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  // Subtle speckled terrazzo/linoleum grain
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 64; i++) {
    ctx.fillRect((i * 37) % 124, (i * 53) % 124, 3, 3);
  }
  ctx.strokeStyle = groutHex;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 62, 62);
  ctx.strokeRect(65, 1, 62, 62);
  ctx.strokeRect(1, 65, 62, 62);
  ctx.strokeRect(65, 65, 62, 62);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPromoPosterTexture(
  headline: string,
  subline: string,
  bgHex: string,
  accentHex: string,
  bannerLabel = 'SAN BOHR SPECIAL',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 236, 300);

  // Top accent ribbon
  ctx.fillStyle = accentHex;
  ctx.fillRect(16, 20, 224, 52);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 24px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(bannerLabel, 128, 47);

  // Main promo headline
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px "Segoe UI", sans-serif';
  const words = headline.split(' ');
  const mid = Math.ceil(words.length / 2);
  ctx.fillText(words.slice(0, mid).join(' '), 128, 136);
  if (words.length > 1) {
    ctx.fillText(words.slice(mid).join(' '), 128, 178);
  }

  // Price / callout pill
  ctx.fillStyle = accentHex;
  ctx.fillRect(36, 226, 184, 54);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 26px "Segoe UI", sans-serif';
  ctx.fillText(subline, 128, 254);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Adds bright front storefront glass windows + hanging window promo posters flanking the south entrance door! */
function addStorefrontWindowsAndAds(
  group: THREE.Group,
  bounds: { minX: number; maxX: number; maxY: number },
  doorX: number,
  leftAd: [string, string, string, string],
  rightAd: [string, string, string, string],
  withSecurityBars = false,
  bannerLabel = 'SAN BOHR SPECIAL',
): void {
  const frameMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.25 });
  const glassMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(withSecurityBars ? '#bae6fd' : '#e0f2fe').multiplyScalar(0.85),
  });
  const wallZ = bounds.maxY - 3.0;

  const leftSpan = Math.max(24, doorX - 24 - (bounds.minX + 12));
  const leftCx = bounds.minX + 12 + leftSpan / 2;
  const rightSpan = Math.max(24, bounds.maxX - 12 - (doorX + 24));
  const rightCx = doorX + 24 + rightSpan / 2;

  for (const [cx, span, ad] of [
    [leftCx, leftSpan, leftAd],
    [rightCx, rightSpan, rightAd],
  ] as Array<[number, number, [string, string, string, string]]>) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(span, 24, 1.4), glassMat);
    win.position.set(cx, 22, wallZ);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(span + 4, 2.2, 3.2), frameMat);
    sill.position.set(cx, 9.5, wallZ);
    const header = new THREE.Mesh(new THREE.BoxGeometry(span + 4, 2.4, 3.2), frameMat);
    header.position.set(cx, 34.5, wallZ);
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(1.6, 25, 2.2), frameMat);
    mullion.position.set(cx, 22, wallZ);
    group.add(win, sill, header, mullion);

    if (withSecurityBars) {
      const barMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.8, roughness: 0.3 });
      for (let bx = cx - span / 2 + 6; bx <= cx + span / 2 - 6; bx += 10) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 24, 6), barMat);
        bar.position.set(bx, 22, wallZ - 0.9);
        group.add(bar);
      }
    }

    // Hanging storefront promo poster readable forwards from both inside & through the glass!
    const posterTex = createPromoPosterTexture(ad[0], ad[1], ad[2], ad[3], bannerLabel);
    const poster = createDoubleFacedSign(posterTex, 16, 20);
    poster.rotation.y = Math.PI;
    poster.position.set(cx - span * 0.22, 22, wallZ - 1.5);
    group.add(poster);
  }
}

function addCeilingLightPanels(
  group: THREE.Group,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  ceilingY: number,
  color = '#f8fafc',
): void {
  const panelMat = new THREE.MeshBasicMaterial({ color });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.6, roughness: 0.4 });
  const cx = (minX + maxX) / 2;
  const cz = (minY + maxY) / 2;
  for (const ox of [-58, 58]) {
    for (const oz of [-36, 36]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(38, 1.4, 14), frameMat);
      frame.position.set(cx + ox, ceilingY - 1.2, cz + oz);
      const lens = new THREE.Mesh(new THREE.PlaneGeometry(34, 10), panelMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(cx + ox, ceilingY - 2.0, cz + oz);
      group.add(frame, lens);
    }
  }
}

/** Builds Jon Jon's enterable convenience store interior shared by all 5 district Gas Stations. */
export function buildGasStationInterior(
  textures?: CityTexturePack,
  cityId: CityId = 'leonida_bay',
): THREE.Group {
  const I = GAS_STATION_INTERIOR;
  const group = new THREE.Group();
  const isOsh = isOshkoshCity(cityId);
  const promoBanner = isOsh ? 'OSHKOSH SPECIAL' : 'SAN BOHR SPECIAL';
  addShopRoomShell(group, I, '#cbd5e1', '#f3f1ec', '#334155', textures);
  addGlassExitDoor(group, I.exitDoor.x, I.maxY);
  addCeilingLightPanels(group, I.minX, I.maxX, I.minY, I.maxY, I.ceilingY, '#f8fafc');
  addStorefrontWindowsAndAds(
    group,
    I,
    I.exitDoor.x,
    ['HOT DOGS & COFFEE', 'ONLY $8!', '#991b1b', '#facc15'],
    ['ICE COLD SLUSHIES', '2 FOR $5', '#0c4a6e', '#38bdf8'],
    false,
    promoBanner,
  );

  // Tier 4 glossy waxed commercial terrazzo/linoleum tile floor reflecting overhead fluorescents!
  const tileFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(I.maxX - I.minX - 4, I.maxY - I.minY - 4),
    new THREE.MeshPhysicalMaterial({
      map: textures?.interiorTileMap ?? createTileFloorTexture('#e2e8f0', '#94a3b8', 10, 8),
      roughnessMap: textures?.interiorTileRoughness,
      roughness: 0.34,
      clearcoat: 0.78,
      clearcoatRoughness: 0.16,
      envMapIntensity: 1.4,
    }),
  );
  tileFloor.rotation.x = -Math.PI / 2;
  tileFloor.position.set(I.centerX, 0.12, I.centerY);
  tileFloor.receiveShadow = true;
  group.add(tileFloor);

  const counterMat = new THREE.MeshStandardMaterial({
    color: '#475569',
    map: textures?.concreteMap,
    roughness: 0.48,
  });
  const laminateMat = new THREE.MeshPhysicalMaterial({
    color: '#1e293b',
    roughness: 0.24,
    clearcoat: 0.65,
    envMapIntensity: 1.2,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.92,
    roughness: 0.16,
    envMapIntensity: 1.7,
  });
  const shelfTex = createRetailShelfTexture('snacks');
  const coolerTex = createCoolerDoorTexture();

  // West-wall promo advertisements & stocked snack shelf (no bare walls!)
  const ad1 = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 22),
    new THREE.MeshBasicMaterial({
      map: createPromoPosterTexture('FUEL REWARDS CLUB', 'SAVE 15¢/GAL', '#14532d', '#4ade80', promoBanner),
    }),
  );
  ad1.rotation.y = Math.PI / 2;
  ad1.position.set(I.minX + 3.4, 29, I.centerY + 46);
  const ad2 = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 22),
    new THREE.MeshBasicMaterial({
      map: createPromoPosterTexture('FRESH BAKERY & DONUTS', 'HOT ALL DAY', '#7c2d12', '#fbbf24', promoBanner),
    }),
  );
  ad2.rotation.y = Math.PI / 2;
  ad2.position.set(I.minX + 3.4, 29, I.centerY + 12);
  const westWallShelf = new THREE.Mesh(
    new THREE.BoxGeometry(8, 20, 48),
    new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.5 }),
  );
  westWallShelf.position.set(I.minX + 7, 10, I.centerY + 42);
  group.add(ad1, ad2, westWallShelf);

  // 1. Checkout Counter, Subtly Glowing Cash Register, Impulse Candy Rack & Cigarette Backwall
  const chk = I.obstacles[0];
  const chkCx = (chk.minX + chk.maxX) / 2;
  const chkCz = (chk.minY + chk.maxY) / 2;
  const checkoutBase = new THREE.Mesh(
    new THREE.BoxGeometry(chk.maxX - chk.minX, 15, chk.maxY - chk.minY),
    counterMat,
  );
  checkoutBase.position.set(chkCx, 7.5, chkCz);
  const checkoutTop = new THREE.Mesh(
    new THREE.BoxGeometry(chk.maxX - chk.minX + 2, 1.5, chk.maxY - chk.minY + 2),
    laminateMat,
  );
  checkoutTop.position.set(chkCx, 15.75, chkCz);
  // Impulse candy & gum display rack on front of checkout counter
  const candyRack = new THREE.Mesh(
    new THREE.BoxGeometry(30, 8, 4),
    new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.5 }),
  );
  candyRack.position.set(chkCx + 14, 11, chk.maxY + 2.2);
  // Lotto / magazine stand beside checkout
  const magStand = new THREE.Mesh(
    new THREE.BoxGeometry(16, 16, 6),
    new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.55 }),
  );
  magStand.position.set(I.minX + 10, 8, chkCz + 38);
  magStand.rotation.y = Math.PI / 2;
  group.add(checkoutBase, checkoutTop, candyRack, magStand);
  addSubtleCashRegister(group, I.registerSpot.x, 16.5, chkCz + 3, '#34d399');

  // Countertop acrylic Scratch-Off Lottery Ticket Dispenser Case right beside the register!
  const lottoCase = new THREE.Mesh(
    new THREE.BoxGeometry(20, 7.5, 9),
    new THREE.MeshStandardMaterial({
      map: createLottoTicketCaseTexture(),
      emissive: '#facc15',
      emissiveIntensity: 0.14,
      roughness: 0.25,
    }),
  );
  lottoCase.position.set(chkCx + 18, 20.2, chkCz + 1);
  group.add(lottoCase);

  // Iconic Gas Station Cashier Backwall: Wall of Cigarettes, Lotto Jackpot LED Board & Promo Posters!
  const tobaccoRack = new THREE.Mesh(
    new THREE.BoxGeometry(74, 26, 4.5),
    new THREE.MeshStandardMaterial({
      map: createTobaccoBackwallTexture(),
      emissive: '#fef3c7',
      emissiveIntensity: 0.16,
      roughness: 0.35,
    }),
  );
  tobaccoRack.position.set(chkCx, 24, I.minY + 4.5);

  const jackpotSign = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 9),
    new THREE.MeshBasicMaterial({
      map: createNeonSignTexture(
        isOsh ? 'OSHKOSH LOTTO • JACKPOT $420M' : 'SAN BOHR LOTTO • JACKPOT $420M',
        '#facc15',
      ),
    }),
  );
  jackpotSign.position.set(chkCx, 43, I.minY + 4.2);

  const backAdLeft = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 20),
    new THREE.MeshBasicMaterial({
      map: createPromoPosterTexture('SCRATCH & WIN CASH!', 'TICKETS $2-$20', '#581c87', '#facc15', promoBanner),
    }),
  );
  backAdLeft.position.set(I.minX + 12, 24, I.minY + 4.2);
  group.add(tobaccoRack, jackpotSign, backAdLeft);

  // 2. Steaming Hot Dog Roller, Coffee Station & Twin Glowing Slushie Machines (east wall)
  const hd = I.obstacles[1];
  const hdCx = (hd.minX + hd.maxX) / 2;
  const hdCz = (hd.minY + hd.maxY) / 2;
  const hdBase = new THREE.Mesh(
    new THREE.BoxGeometry(hd.maxX - hd.minX, 15, hd.maxY - hd.minY),
    counterMat,
  );
  hdBase.position.set(hdCx, 7.5, hdCz);
  const hdTop = new THREE.Mesh(
    new THREE.BoxGeometry(hd.maxX - hd.minX + 2, 1.4, hd.maxY - hd.minY + 2),
    chromeMat,
  );
  hdTop.position.set(hdCx, 15.7, hdCz);
  const rollerHousing = new THREE.Mesh(new THREE.BoxGeometry(16, 4.2, 22), chromeMat);
  rollerHousing.position.set(hdCx - 2, 18.5, hdCz - 16);
  const dogMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.35 });
  for (let i = 0; i < 5; i++) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 11, 8), chromeMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(hdCx - 2, 20.8, hdCz - 24 + i * 4);
    const dog = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 4.8, 4, 8), dogMat);
    dog.rotation.z = Math.PI / 2;
    dog.position.set(hdCx - 2, 21.6, hdCz - 24 + i * 4);
    group.add(roller, dog);
  }
  const sneezeGuard = new THREE.Mesh(
    new THREE.BoxGeometry(15, 7, 21),
    new THREE.MeshPhysicalMaterial({ color: '#fffbeb', transparent: true, opacity: 0.3, roughness: 0.1 }),
  );
  sneezeGuard.position.set(hdCx - 2, 24, hdCz - 16);
  const heatBar = new THREE.Mesh(
    new THREE.BoxGeometry(2.5, 1.2, 19),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#f59e0b').multiplyScalar(1.35) }),
  );
  heatBar.position.set(hdCx - 2, 27.6, hdCz - 16);
  const heatLight = new THREE.PointLight('#ffb020', 26, 48, 1.4);
  heatLight.position.set(hdCx - 8, 28, hdCz - 16);

  // Twin Stainless Coffee Urns (Regular, Decaf, Dark Roast) + Cup Stack & Colorful Slushie Machine Domes
  const urnColors = ['#b45309', '#f97316', '#334155'];
  for (let u = 0; u < 3; u++) {
    const czOff = 2 + u * 7.2;
    const urn = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, 9.5, 10), chromeMat);
    urn.position.set(hdCx + 1.5, 21.2, hdCz + czOff);
    const labelBand = new THREE.Mesh(
      new THREE.CylinderGeometry(2.72, 2.72, 2.2, 10),
      new THREE.MeshStandardMaterial({ color: urnColors[u], roughness: 0.4 }),
    );
    labelBand.position.set(hdCx + 1.5, 22.0, hdCz + czOff);
    const spigot = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.9), laminateMat);
    spigot.position.set(hdCx - 1.6, 18.4, hdCz + czOff);
    group.add(urn, labelBand, spigot);
  }
  // Stacked white paper coffee cups & lid caddy
  const cupMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
  const cupStack = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.3, 6.2, 8), cupMat);
  cupStack.position.set(hdCx - 5.5, 19.5, hdCz + 8);
  const lidStack = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 4.4, 8), laminateMat);
  lidStack.position.set(hdCx - 5.5, 18.6, hdCz + 13);
  group.add(cupStack, lidStack);

  const slushColors = ['#ef4444', '#38bdf8', '#22c55e'];
  for (let s = 0; s < 3; s++) {
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.3, 6.5, 10),
      new THREE.MeshStandardMaterial({
        color: slushColors[s],
        emissive: slushColors[s],
        emissiveIntensity: 0.25,
        roughness: 0.2,
      }),
    );
    tank.position.set(hdCx - 2, 20.5, hdCz + 25 + s * 5.2);
    group.add(tank);
  }

  const rollerSignTex = createNeonSignTexture('HOT DOG ROLLER $8 • FRESH COFFEE • SLUSHIES', '#f59e0b');
  const rollerSign = new THREE.Mesh(new THREE.PlaneGeometry(66, 9), new THREE.MeshBasicMaterial({ map: rollerSignTex }));
  rollerSign.rotation.y = -Math.PI / 2;
  rollerSign.position.set(I.maxX - 3.6, 37, hdCz);
  group.add(hdBase, hdTop, rollerHousing, sneezeGuard, heatBar, heatLight, rollerSign);

  // 3. Densely Stocked Center Snack Gondola (with procedural product shelves) + Overhead Aisle Sign
  const sn = I.obstacles[2];
  const snW = sn.maxX - sn.minX;
  const snD = sn.maxY - sn.minY;
  const snCx = (sn.minX + sn.maxX) / 2;
  const snCz = (sn.minY + sn.maxY) / 2;
  const stockedMat = new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.5 });
  const snBody = new THREE.Mesh(new THREE.BoxGeometry(snW, 24, snD), [
    stockedMat,
    stockedMat,
    laminateMat,
    laminateMat,
    stockedMat,
    stockedMat,
  ]);
  snBody.position.set(snCx, 12, snCz);
  const aisleSignTex = createNeonSignTexture('SNACKS • CHIPS • COLD DRINKS', '#38bdf8');
  const aisleSign = createDoubleFacedSign(aisleSignTex, 36, 7);
  aisleSign.position.set(snCx, 38, snCz);
  group.add(snBody, aisleSign);

  // 4. Backlit Glass Beverage Cooler Wall (north wall — 4 detailed cooler doors!)
  const coolerMat = new THREE.MeshStandardMaterial({
    map: coolerTex,
    emissive: '#38bdf8',
    emissiveMap: coolerTex,
    emissiveIntensity: 0.35,
    roughness: 0.16,
  });
  for (let i = 0; i < 4; i++) {
    const cooler = new THREE.Mesh(new THREE.BoxGeometry(25, 36, 10), [
      laminateMat,
      laminateMat,
      laminateMat,
      laminateMat,
      coolerMat,
      laminateMat,
    ]);
    cooler.position.set(-2415 + i * 28, 18, I.minY + 7);
    group.add(cooler);
  }

  // Bright convenience-store overhead ceiling lights
  const l1 = new THREE.PointLight('#f8fafc', 225, 320, 1.3);
  l1.position.set(-2400, 46, -1200);
  const l2 = new THREE.PointLight('#fef3c7', 165, 240, 1.35);
  l2.position.set(-2460, 44, -1230);
  group.add(l1, l2);

  return group;
}

/** Builds the cozy neighborhood Bodega / Corner Store interior with Deli Counter, Slicer, Stocked Aisles & Register. */
export function buildCornerStoreInterior(
  textures?: CityTexturePack,
  cityId: CityId = 'leonida_bay',
): THREE.Group {
  const I = CORNER_STORE_INTERIOR;
  const group = new THREE.Group();
  const promoBanner = isOshkoshCity(cityId) ? 'OSHKOSH SPECIAL' : 'SAN BOHR SPECIAL';
  addShopRoomShell(group, I, '#a16244', '#f7ecd5', '#522c16', textures);
  addGlassExitDoor(group, I.exitDoor.x, I.maxY);
  addCeilingLightPanels(group, I.minX, I.maxX, I.minY, I.maxY, I.ceilingY, '#ffedd5');
  addStorefrontWindowsAndAds(
    group,
    I,
    I.exitDoor.x,
    ['FRESH DELI SUBS', 'ONLY $12!', '#14532d', '#4ade80'],
    ['LOTTO & COLD DRINKS', 'OPEN 24 HRS', '#7c2d12', '#facc15'],
    false,
    promoBanner,
  );

  // Tier 4 warm glazed ceramic bodega floor tile with waxed sheen
  const bodegaFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(I.maxX - I.minX - 4, I.maxY - I.minY - 4),
    new THREE.MeshPhysicalMaterial({
      color: '#e5cdb2',
      map: textures?.interiorTileMap ?? createTileFloorTexture('#d6b99c', '#9a7b5c', 9, 7),
      roughnessMap: textures?.interiorTileRoughness,
      roughness: 0.4,
      clearcoat: 0.55,
      clearcoatRoughness: 0.24,
      envMapIntensity: 1.2,
    }),
  );
  bodegaFloor.rotation.x = -Math.PI / 2;
  bodegaFloor.position.set(I.centerX, 0.12, I.centerY);
  bodegaFloor.receiveShadow = true;
  group.add(bodegaFloor);

  // West-wall neighborhood promo poster above the produce crates
  const bodegaAd = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 22),
    new THREE.MeshBasicMaterial({
      map: createPromoPosterTexture('CHOPPED CHEESE & SUBS', 'MADE FRESH', '#991b1b', '#fde047', promoBanner),
    }),
  );
  bodegaAd.rotation.y = Math.PI / 2;
  bodegaAd.position.set(I.minX + 3.4, 28, 30);
  group.add(bodegaAd);

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#9c6644',
    map: textures?.woodPlankMap,
    bumpMap: textures?.woodPlankBump,
    bumpScale: 0.55,
    roughness: 0.58,
  });
  const tileMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.36 });
  const graniteMat = new THREE.MeshPhysicalMaterial({ color: '#1e293b', roughness: 0.2, clearcoat: 0.8 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.92, roughness: 0.16 });
  const bodegaShelfTex = createRetailShelfTexture('bodega');
  const coolerTex = createCoolerDoorTexture();

  // 1. Bodega Checkout Counter, Subtly Glowing Cash Register & Countertop Candy Jars
  const chk = I.obstacles[0];
  const chkCx = (chk.minX + chk.maxX) / 2;
  const chkCz = (chk.minY + chk.maxY) / 2;
  const chkBody = new THREE.Mesh(
    new THREE.BoxGeometry(chk.maxX - chk.minX, 15, chk.maxY - chk.minY),
    woodMat,
  );
  chkBody.position.set(chkCx, 7.5, chkCz);
  const chkTop = new THREE.Mesh(
    new THREE.BoxGeometry(chk.maxX - chk.minX + 2, 1.5, chk.maxY - chk.minY + 2),
    graniteMat,
  );
  chkTop.position.set(chkCx, 15.75, chkCz);
  for (let j = 0; j < 3; j++) {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.4, 1.4, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: ['#ef4444', '#facc15', '#22c55e'][j], roughness: 0.3 }),
    );
    jar.position.set(chkCx + 12 + j * 4.5, 18.2, chkCz + 3);
    group.add(jar);
  }
  group.add(chkBody, chkTop);
  addSubtleCashRegister(group, I.registerSpot.x, 16.5, chkCz + 3, '#f59e0b');

  // 2. Fresh Deli Sandwich Display Counter + Chrome Meat Slicer + Chalkboard Deli Menu (east wall)
  const dl = I.obstacles[1];
  const dlCx = (dl.minX + dl.maxX) / 2;
  const dlCz = (dl.minY + dl.maxY) / 2;
  const dlBase = new THREE.Mesh(
    new THREE.BoxGeometry(dl.maxX - dl.minX, 14, dl.maxY - dl.minY),
    tileMat,
  );
  dlBase.position.set(dlCx, 7, dlCz);
  const dlCase = new THREE.Mesh(
    new THREE.BoxGeometry(16, 10, dl.maxY - dl.minY - 22),
    new THREE.MeshPhysicalMaterial({ color: '#fef9c3', transparent: true, opacity: 0.4, roughness: 0.1 }),
  );
  dlCase.position.set(dlCx - 4, 19, dlCz - 6);
  const subColors = ['#eab308', '#84cc16', '#f97316', '#ef4444'];
  for (let s = 0; s < 5; s++) {
    const sub = new THREE.Mesh(
      new THREE.BoxGeometry(8, 2.4, 7.5),
      new THREE.MeshStandardMaterial({ color: subColors[s % subColors.length], roughness: 0.6 }),
    );
    sub.position.set(dlCx - 4, 16 + (s % 2) * 3.2, dlCz - 28 + s * 11);
    group.add(sub);
  }
  // Chrome Deli Meat Slicer on south end of deli counter
  const slicerBase = new THREE.Mesh(new THREE.BoxGeometry(9, 2.2, 10), chromeMat);
  slicerBase.position.set(dlCx - 2, 15.1, dlCz + 28);
  const slicerBlade = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.7, 14), chromeMat);
  slicerBlade.rotation.z = Math.PI / 3;
  slicerBlade.position.set(dlCx - 2, 18.8, dlCz + 28);
  group.add(slicerBase, slicerBlade);

  const deliLight = new THREE.PointLight('#fde68a', 26, 52, 1.4);
  deliLight.position.set(dlCx - 12, 26, dlCz);
  const isOsh = isOshkoshCity(cityId);
  const deliSignTex = createNeonSignTexture(
    isOsh ? 'CORNER STORE DELI • SUBS $12 • COFFEE' : 'BODEGA DELI • SUBS $12 • COFFEE',
    '#22c55e',
  );
  const deliSign = new THREE.Mesh(new THREE.PlaneGeometry(46, 9), new THREE.MeshBasicMaterial({ map: deliSignTex }));
  deliSign.rotation.y = -Math.PI / 2;
  deliSign.position.set(I.maxX - 3.6, 35, dlCz);
  group.add(dlBase, dlCase, deliLight, deliSign);

  // 3. Densely Packed Shelving Maze (3 tightly spaced double-sided aisles, end-cap soda stacks & hanging aisle signs!)
  const stockedBodegaMat = new THREE.MeshStandardMaterial({ map: bodegaShelfTex, roughness: 0.55 });
  const snackShelfTex = createRetailShelfTexture('snacks');
  const stockedSnackMat = new THREE.MeshStandardMaterial({ map: snackShelfTex, roughness: 0.52 });
  const aisleLabels = ['AISLE 1 • SNACKS', 'AISLE 2 • GROCERY', 'AISLE 3 • DRINKS'];
  const endCapColors = ['#dc2626', '#2563eb', '#16a34a', '#ea580c'];

  for (let ai = 2; ai < I.obstacles.length; ai++) {
    const sh = I.obstacles[ai];
    const shW = sh.maxX - sh.minX;
    const shD = sh.maxY - sh.minY;
    const shCx = (sh.minX + sh.maxX) / 2;
    const shCz = (sh.minY + sh.maxY) / 2;
    const sideMat = ai % 2 === 0 ? stockedBodegaMat : stockedSnackMat;

    const shBody = new THREE.Mesh(new THREE.BoxGeometry(shW, 25, shD), [
      sideMat,
      sideMat,
      woodMat,
      woodMat,
      sideMat,
      sideMat,
    ]);
    shBody.position.set(shCx, 12.5, shCz);
    shBody.castShadow = true;
    shBody.receiveShadow = true;
    group.add(shBody);

    // Top overstock cardboard boxes piled high like a real crowded neighborhood store!
    for (let bx = 0; bx < 2; bx++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(shW * 0.78, 5.2, 11),
        new THREE.MeshStandardMaterial({ color: bx === 0 ? '#a16207' : '#b45309', roughness: 0.88 }),
      );
      box.position.set(shCx, 27.6, shCz - 14 + bx * 26);
      group.add(box);
    }

    // Stacked beverage 12-pack floor display at the south end-cap of each aisle
    const packCol = endCapColors[(ai - 2) % endCapColors.length];
    const packMat = new THREE.MeshStandardMaterial({ color: packCol, roughness: 0.45 });
    for (let st = 0; st < 2; st++) {
      const caseBox = new THREE.Mesh(new THREE.BoxGeometry(shW * 0.82, 5.2, 7.5), packMat);
      caseBox.position.set(shCx, 2.6 + st * 5.2, sh.maxY + 4.0);
      group.add(caseBox);
    }

    // Hanging overhead aisle sign suspended from ceiling (readable forwards from both sides!)
    const signTex = createNeonSignTexture(
      aisleLabels[ai - 2] ?? (isOsh ? 'CORNER STORE AISLE' : 'BODEGA AISLE'),
      '#facc15',
    );
    const hangSign = createDoubleFacedSign(signTex, 24, 5.2);
    hangSign.position.set(shCx, 37, shCz);
    const wire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 12, 5),
      chromeMat,
    );
    wire.position.set(shCx, 44, shCz);
    group.add(hangSign, wire);
  }

  // Ice freezer chest along south-east wall & newspaper/magazine rack along south-west wall
  const iceChest = new THREE.Mesh(
    new THREE.BoxGeometry(24, 18, 14),
    new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', roughness: 0.25, clearcoat: 0.7 }),
  );
  iceChest.position.set(I.maxX - 16, 9, I.maxY - 12);
  const iceSign = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 5.5),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('BAGGED ICE $3', '#38bdf8') }),
  );
  iceSign.rotation.y = Math.PI;
  iceSign.position.set(I.maxX - 16, 13, I.maxY - 19.2);

  const magRack = new THREE.Mesh(
    new THREE.BoxGeometry(22, 16, 10),
    stockedSnackMat,
  );
  magRack.position.set(I.minX + 18, 8, I.maxY - 10);
  group.add(iceChest, iceSign, magRack);

  // Wooden fruit/produce crates along west wall (packed row of 5 crates!)
  const fruitCols = ['#ef4444', '#facc15', '#22c55e', '#f97316', '#a855f7'];
  for (let p = 0; p < 5; p++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(11, 7.5, 13), woodMat);
    crate.position.set(I.minX + 8, 3.75, 4 + p * 14.5);
    const fruit = new THREE.Mesh(
      new THREE.BoxGeometry(9, 2.8, 11),
      new THREE.MeshStandardMaterial({ color: fruitCols[p % fruitCols.length], roughness: 0.58 }),
    );
    fruit.position.set(I.minX + 8, 8.2, 4 + p * 14.5);
    group.add(crate, fruit);
  }

  const coolerMat = new THREE.MeshStandardMaterial({
    map: coolerTex,
    emissive: '#38bdf8',
    emissiveMap: coolerTex,
    emissiveIntensity: 0.28,
    roughness: 0.18,
  });
  for (let i = 0; i < 3; i++) {
    const cooler = new THREE.Mesh(new THREE.BoxGeometry(25, 34, 9), [
      graniteMat,
      graniteMat,
      graniteMat,
      graniteMat,
      coolerMat,
      graniteMat,
    ]);
    cooler.position.set(-2415 + i * 28, 17, I.minY + 7);
    group.add(cooler);
  }

  const warmCeilingLight = new THREE.PointLight('#ffedd5', 225, 300, 1.3);
  warmCeilingLight.position.set(-2400, 44, -5);
  group.add(warmCeilingLight);

  return group;
}

/** Builds a sculpted 3D mounted rifle/shotgun/pistol silhouette for San Bohr Gun & Tactical's wall racks. */
function buildMountedWallGun(kind: 'pistol' | 'shotgun' | 'rifle' | 'smg'): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.88, roughness: 0.24 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.55 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.6 });

  if (kind === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.6, 1.2), steelMat);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(1.8, 3.6, 1.1), darkMat);
    grip.position.set(-2.2, -2.0, 0);
    grip.rotation.z = 0.22;
    g.add(slide, grip);
  } else if (kind === 'shotgun') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 17, 8), steelMat);
    barrel.rotation.z = Math.PI / 2;
    const pump = new THREE.Mesh(new THREE.BoxGeometry(5.5, 1.5, 1.5), woodMat);
    pump.position.set(1.5, -0.7, 0);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(6.5, 2.4, 1.4), woodMat);
    stock.position.set(-7.5, -1.0, 0);
    stock.rotation.z = 0.14;
    g.add(barrel, pump, stock);
  } else if (kind === 'smg') {
    const rec = new THREE.Mesh(new THREE.BoxGeometry(9.5, 2.2, 1.5), steelMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 5, 8), steelMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(6.5, 0.2, 0);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(1.4, 5.2, 1.1), darkMat);
    mag.position.set(1.2, -3.2, 0);
    mag.rotation.z = -0.15;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.4, 1.2), darkMat);
    grip.position.set(-2.5, -2.4, 0);
    grip.rotation.z = 0.2;
    g.add(rec, barrel, mag, grip);
  } else {
    // M4 Carbine
    const rec = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.4, 1.5), darkMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 10, 8), steelMat);
    barrel.rotation.z = Math.PI / 2;
    barrel.position.set(9.2, 0.3, 0);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.6, 1.4), darkMat);
    stock.position.set(-8.0, -0.4, 0);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.6, 1.1), steelMat);
    mag.position.set(1.6, -3.0, 0);
    mag.rotation.z = -0.18;
    const optic = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.2, 1.1), steelMat);
    optic.position.set(0, 1.7, 0);
    g.add(rec, barrel, stock, mag, optic);
  }
  return g;
}

/** Builds the city-localized Gun & Tactical interior with glass display counter & sculpted 3D wall weapon racks. */
export function buildGunShopInterior(
  textures?: CityTexturePack,
  cityId: CityId = 'leonida_bay',
): THREE.Group {
  const I = GUN_SHOP_INTERIOR;
  const group = new THREE.Group();
  const isOsh = isOshkoshCity(cityId);
  const promoBanner = isOsh ? 'OSHKOSH SPECIAL' : 'SAN BOHR SPECIAL';
  addShopRoomShell(group, I, '#334155', '#475569', '#991b1b', textures, true);
  addGlassExitDoor(group, I.exitDoor.x, I.maxY);
  addCeilingLightPanels(group, I.minX, I.maxX, I.minY, I.maxY, I.ceilingY, '#fef3c7');
  addStorefrontWindowsAndAds(
    group,
    I,
    I.exitDoor.x,
    ['TACTICAL AMMO SALE', '20% OFF ALL!', '#7f1d1d', '#facc15'],
    ['KEVLAR BODY ARMOR', 'IN STOCK $160', '#0f172a', '#ef4444'],
    true,
    promoBanner,
  );

  // Tier 4 satin oak hardwood plank gun-shop floor with warm tactical gallery sheen
  const gunFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(I.maxX - I.minX - 4, I.maxY - I.minY - 4),
    new THREE.MeshPhysicalMaterial({
      color: '#a97b54',
      map: textures?.woodPlankMap ?? createTileFloorTexture('#334155', '#1e293b', 9, 7),
      bumpMap: textures?.woodPlankBump,
      bumpScale: 0.65,
      roughness: 0.42,
      clearcoat: 0.45,
      envMapIntensity: 1.15,
    }),
  );
  gunFloor.rotation.x = -Math.PI / 2;
  gunFloor.position.set(I.centerX, 0.12, I.centerY);
  gunFloor.receiveShadow = true;
  group.add(gunFloor);

  const oakMat = new THREE.MeshStandardMaterial({
    color: '#6b3e22',
    map: textures?.woodPlankMap,
    bumpMap: textures?.woodPlankBump,
    bumpScale: 0.5,
    roughness: 0.5,
  });
  const gunMetalMat = new THREE.MeshStandardMaterial({ color: '#141a24', metalness: 0.88, roughness: 0.24 });
  const displayGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#e2e8f0',
    transparent: true,
    opacity: 0.34,
    roughness: 0.06,
    clearcoat: 1.0,
    envMapIntensity: 1.8,
  });

  // 1. Long Glass Weapon Display Counter with 3D pistols, rifles & price cards inside
  const gc = I.obstacles[0];
  const gcW = gc.maxX - gc.minX;
  const gcD = gc.maxY - gc.minY;
  const gcCx = (gc.minX + gc.maxX) / 2;
  const gcCz = (gc.minY + gc.maxY) / 2;
  const baseCabinet = new THREE.Mesh(new THREE.BoxGeometry(gcW, 11, gcD), oakMat);
  baseCabinet.position.set(gcCx, 5.5, gcCz);
  const velvetTray = new THREE.Mesh(
    new THREE.BoxGeometry(gcW - 6, 0.8, gcD - 4),
    new THREE.MeshStandardMaterial({ color: '#7f1d1d', roughness: 0.9 }),
  );
  velvetTray.position.set(gcCx, 11.4, gcCz);
  const showcaseGlass = new THREE.Mesh(new THREE.BoxGeometry(gcW - 4, 6.2, gcD - 2), displayGlassMat);
  showcaseGlass.position.set(gcCx, 14.1, gcCz);

  const counterGuns: Array<'pistol' | 'smg' | 'shotgun' | 'rifle'> = [
    'pistol',
    'pistol',
    'smg',
    'shotgun',
    'rifle',
    'smg',
    'pistol',
  ];
  for (let i = -3; i <= 3; i++) {
    const gun = buildMountedWallGun(counterGuns[i + 3]);
    gun.rotation.x = -Math.PI / 2;
    gun.position.set(gcCx + i * 22, 12.6, gcCz);
    group.add(gun);
  }
  addSubtleCashRegister(group, gcCx - 54, 17.2, gcCz + 4, '#ef4444');
  const counterLight = new THREE.PointLight('#fef3c7', 40, 95, 1.35);
  counterLight.position.set(gcCx, 30, gcCz + 8);
  group.add(baseCabinet, velvetTray, showcaseGlass, counterLight);

  // 2. North Wall Illuminated Pegboard with 2 Tiers of Sculpted 3D Firearms
  const pegboard = new THREE.Mesh(
    new THREE.BoxGeometry(176, 28, 3),
    new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.72 }),
  );
  pegboard.position.set(-2400, 23, I.minY + 4);
  const redAccentBar = new THREE.Mesh(
    new THREE.BoxGeometry(178, 1.8, 3.6),
    new THREE.MeshBasicMaterial({ color: '#ef4444' }),
  );
  redAccentBar.position.set(-2400, 37.5, I.minY + 4.4);
  group.add(pegboard, redAccentBar);

  const topRow: Array<'rifle' | 'shotgun' | 'rifle' | 'shotgun' | 'rifle'> = [
    'rifle',
    'shotgun',
    'rifle',
    'shotgun',
    'rifle',
  ];
  topRow.forEach((kind, idx) => {
    const gun = buildMountedWallGun(kind);
    gun.position.set(-2464 + idx * 32, 29, I.minY + 6.4);
    group.add(gun);
  });
  const botRow: Array<'pistol' | 'smg' | 'pistol' | 'smg' | 'pistol' | 'smg'> = [
    'pistol',
    'smg',
    'pistol',
    'smg',
    'pistol',
    'smg',
  ];
  botRow.forEach((kind, idx) => {
    const gun = buildMountedWallGun(kind);
    gun.position.set(-2468 + idx * 27, 17, I.minY + 6.4);
    group.add(gun);
  });

  const shopSignTex = createNeonSignTexture(
    isOsh ? 'OSHKOSH GUN & TACTICAL' : 'SAN BOHR GUN & TACTICAL',
    '#ef4444',
  );
  const shopSign = new THREE.Mesh(
    new THREE.PlaneGeometry(82, 12),
    new THREE.MeshBasicMaterial({ map: shopSignTex }),
  );
  shopSign.position.set(-2400, 44, I.minY + 4.8);
  group.add(shopSign);

  // 3. West Wall Tactical Kevlar Armor Display Stands & Olive-Drab Ammo Crates
  const vestMat = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.55 });
  const plateMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45 });
  for (const vz of [1162, 1198, 1234]) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 3.2, 16, 8), gunMetalMat);
    stand.position.set(I.minX + 8, 8, vz);
    const vest = new THREE.Mesh(new THREE.BoxGeometry(5.2, 13, 10.5), vestMat);
    vest.position.set(I.minX + 8, 21, vz);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(5.8, 7.5, 6.8), plateMat);
    plate.position.set(I.minX + 8, 21.5, vz);
    group.add(stand, vest, plate);
  }

  // East wall bullseye range target poster
  const targetBoard = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 22, 16),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.8 }),
  );
  targetBoard.position.set(I.maxX - 3.6, 26, 1198);
  const bullOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(5.5, 5.5, 1.8, 16),
    new THREE.MeshBasicMaterial({ color: '#0f172a' }),
  );
  bullOuter.rotation.z = Math.PI / 2;
  bullOuter.position.set(I.maxX - 4.0, 26, 1198);
  const bullInner = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.2, 2.0, 14),
    new THREE.MeshBasicMaterial({ color: '#ef4444' }),
  );
  bullInner.rotation.z = Math.PI / 2;
  bullInner.position.set(I.maxX - 4.2, 26, 1198);
  group.add(targetBoard, bullOuter, bullInner);

  const crateMat = new THREE.MeshStandardMaterial({ color: '#365314', roughness: 0.78 });
  for (const cx of [-2495, -2305]) {
    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(18, 10, 18), crateMat);
    crate1.position.set(cx, 5, 1236);
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(15, 8, 15), crateMat);
    crate2.position.set(cx, 14, 1236);
    crate2.rotation.y = 0.25;
    group.add(crate1, crate2);
  }

  const ceilingLight = new THREE.PointLight('#fff1d6', 245, 320, 1.3);
  ceilingLight.position.set(-2400, 48, 1200);
  group.add(ceilingLight);

  return group;
}

function createCheckeredDinerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const cells = 8;
  const step = 256 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#f8fafc' : '#1e293b';
      ctx.fillRect(x * step, y * step, step, step);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds the overhauled Retro Chrome Diner / Supper Club interior (panoramic windows, 4 vinyl booths, kitchen pass-through & jukebox). */
export function buildDinerInterior(
  textures?: CityTexturePack,
  cityId: CityId = 'leonida_bay',
): THREE.Group {
  const I = DINER_INTERIOR;
  const group = new THREE.Group();
  const isOsh = isOshkoshCity(cityId);
  const promoBanner = isOsh ? 'OSHKOSH SPECIAL' : 'SAN BOHR SPECIAL';
  addShopRoomShell(group, I, '#f8fafc', '#fdf6e7', '#0f766e', textures);
  addGlassExitDoor(group, I.exitDoor.x, I.maxY);
  addStorefrontWindowsAndAds(
    group,
    I,
    I.exitDoor.x,
    ['ALL DAY BREAKFAST', 'PANCAKES $8', '#0f766e', '#fde047'],
    ['CLASSIC MILKSHAKES', 'OPEN 24 HOURS', '#9d174d', '#f9a8d4'],
    false,
    promoBanner,
  );

  // Tier 4 glossy checkered terrazzo diner floor reflecting booth pendant lights & chrome!
  const checkerFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(I.maxX - I.minX - 4, I.maxY - I.minY - 4),
    new THREE.MeshPhysicalMaterial({
      map: textures?.dinerCheckeredMap ?? createCheckeredDinerTexture(),
      roughness: 0.24,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.45,
    }),
  );
  checkerFloor.rotation.x = -Math.PI / 2;
  checkerFloor.position.set(I.centerX, 0.12, I.centerY);
  checkerFloor.receiveShadow = true;
  group.add(checkerFloor);

  const vinylRedMat = new THREE.MeshPhysicalMaterial({
    color: '#cc1f28',
    roughness: 0.3,
    clearcoat: 0.62,
    clearcoatRoughness: 0.24,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e6edf5',
    metalness: 0.94,
    roughness: 0.14,
    envMapIntensity: 1.85,
  });
  const tealMat = new THREE.MeshPhysicalMaterial({ color: '#0f766e', roughness: 0.34, clearcoat: 0.4 });
  const formicaMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.18, clearcoat: 0.72 });
  const warmGlassMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fde68a').multiplyScalar(0.88),
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5 });

  // Panoramic street-facing Diner Windows along West & East booth walls (with chrome mullions & teal trim)
  for (const wallX of [I.minX + 3.0, I.maxX - 3.0]) {
    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(1.4, 22, 146), warmGlassMat);
    winGlass.position.set(wallX, 28, 2422);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 152), chromeMat);
    sill.position.set(wallX, 16.5, 2422);
    const header = new THREE.Mesh(new THREE.BoxGeometry(3.4, 4.5, 152), tealMat);
    header.position.set(wallX, 40.5, 2422);
    group.add(winGlass, sill, header);

    // Vertical chrome window mullions
    for (let mz = 2354; mz <= 2490; mz += 34) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(2.4, 23, 1.8), chromeMat);
      mullion.position.set(wallX, 28, mz);
      group.add(mullion);
    }
  }

  // Chrome & turquoise trim strip across the north wall
  const stripN = new THREE.Mesh(new THREE.BoxGeometry(I.maxX - I.minX - 6, 3.2, 2), tealMat);
  stripN.position.set(I.centerX, 22, I.minY + 3.2);
  group.add(stripN);

  // 1. North Chrome Lunch Counter, 7 Red Vinyl Stools, Pie Case, Coffee Station & Kitchen Pass-Through!
  const lc = I.obstacles[0];
  const lcW = lc.maxX - lc.minX;
  const lcD = lc.maxY - lc.minY;
  const lcCx = (lc.minX + lc.maxX) / 2;
  const lcCz = (lc.minY + lc.maxY) / 2;
  const counterBody = new THREE.Mesh(new THREE.BoxGeometry(lcW, 15, lcD), tealMat);
  counterBody.position.set(lcCx, 7.5, lcCz);
  const counterTrim = new THREE.Mesh(new THREE.BoxGeometry(lcW + 1, 1.6, lcD + 1), chromeMat);
  counterTrim.position.set(lcCx, 10, lcCz);
  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(lcW + 3, 1.8, lcD + 3), chromeMat);
  counterTop.position.set(lcCx, 15.9, lcCz);
  group.add(counterBody, counterTrim, counterTop);

  // Chrome Pie Dome, Milkshake Mixer & Coffee Warmer on the lunch counter
  const pieDome = new THREE.Mesh(
    new THREE.SphereGeometry(5.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.42, roughness: 0.1 }),
  );
  pieDome.position.set(lcCx - 58, 16.8, lcCz);
  const pieBase = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 4.4, 1.4, 12),
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.65 }),
  );
  pieBase.position.set(lcCx - 58, 17.5, lcCz);
  const coffeePot = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 5.2, 10), darkMetalMat);
  coffeePot.position.set(lcCx + 58, 19.4, lcCz);
  const mixer = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 8.2, 10), tealMat);
  mixer.position.set(lcCx + 44, 20.9, lcCz);
  group.add(pieDome, pieBase, coffeePot, mixer);

  // 7 Red Vinyl Chrome Stools
  for (let s = -3; s <= 3; s++) {
    const sx = lcCx + s * 25;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.8, 10, 8), chromeMat);
    ped.position.set(sx, 5, lc.maxY + 9);
    const cushion = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 2.6, 12), vinylRedMat);
    cushion.position.set(sx, 11, lc.maxY + 9);
    group.add(ped, cushion);
  }

  // Kitchen Pass-Through Window behind the lunch counter with Short-Order Cook & Stainless Hood!
  const passFrame = new THREE.Mesh(new THREE.BoxGeometry(82, 18, 4), chromeMat);
  passFrame.position.set(I.centerX, 24, I.minY + 3.5);
  const passGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(74, 13),
    new THREE.MeshBasicMaterial({ color: '#fef08a' }),
  );
  passGlow.position.set(I.centerX, 24, I.minY + 5.7);
  const passShelf = new THREE.Mesh(new THREE.BoxGeometry(78, 1.6, 8), chromeMat);
  passShelf.position.set(I.centerX, 15.2, I.minY + 7);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(86, 7, 14), chromeMat);
  hood.position.set(I.centerX, 36, I.minY + 9);
  group.add(passFrame, passGlow, passShelf, hood);

  // 2. Row of 4 Red Vinyl Window Booths (2 West, 2 East) with Tabletop Clutter, Pendant Lamps & Ambient Patrons!
  const plateMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25 });
  const mugMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.3 });
  const mustardMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 });
  const menuMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });

  for (let bi = 0; bi < 4; bi++) {
    const tb = I.obstacles[bi + 1];
    const tbW = tb.maxX - tb.minX;
    const tbD = tb.maxY - tb.minY;
    const tbCx = (tb.minX + tb.maxX) / 2;
    const tbCz = (tb.minY + tb.maxY) / 2;
    const isWest = bi < 2;

    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 4.5, 11.5, 8), chromeMat);
    pedestal.position.set(tbCx, 5.75, tbCz);
    const tabletop = new THREE.Mesh(new THREE.BoxGeometry(tbW, 1.6, tbD), formicaMat);
    tabletop.position.set(tbCx, 12.2, tbCz);
    const tableRim = new THREE.Mesh(new THREE.BoxGeometry(tbW + 1.2, 1.2, tbD + 1.2), chromeMat);
    tableRim.position.set(tbCx, 12.0, tbCz);

    // Rich tabletop clutter: ketchup, mustard, chrome napkin dispenser, menu stand & coffee mug
    const wallEdgeX = isWest ? tb.minX + 6 : tb.maxX - 6;
    const ketchup = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 3.5, 8), vinylRedMat);
    ketchup.position.set(wallEdgeX, 14.7, tbCz - 3);
    const mustard = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 3.5, 8), mustardMat);
    mustard.position.set(wallEdgeX, 14.7, tbCz + 1);
    const napkin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.6, 2.2), chromeMat);
    napkin.position.set(wallEdgeX + (isWest ? 4.5 : -4.5), 14.8, tbCz);
    const menu = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4.4, 3.6), menuMat);
    menu.position.set(wallEdgeX + (isWest ? 4.5 : -4.5), 15.2, tbCz - 4.2);
    const mug = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.0, 2.2, 8), mugMat);
    mug.position.set(tbCx + (isWest ? 8 : -8), 14.1, tbCz + 3.2);
    group.add(ketchup, mustard, napkin, menu, mug);

    // North & South facing red vinyl booth benches
    for (const zDir of [-1, 1]) {
      const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(tbW, 6.2, 12), vinylRedMat);
      benchSeat.position.set(tbCx, 3.1, tbCz + zDir * 16.5);
      const benchBack = new THREE.Mesh(new THREE.BoxGeometry(tbW, 15, 3.2), vinylRedMat);
      benchBack.position.set(tbCx, 9.5, tbCz + zDir * 21.5);
      group.add(benchSeat, benchBack);
    }

    // Hanging retro brass/chrome pendant lamp over every booth
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 22, 6), chromeMat);
    cord.position.set(tbCx, 45, tbCz);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(5.5, 4.2, 12), tealMat);
    shade.position.set(tbCx, 34, tbCz);
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#fef08a' }),
    );
    bulb.position.set(tbCx, 32, tbCz);
    group.add(pedestal, tabletop, tableRim, cord, shade, bulb);

    // Decorative tabletop plate at front booths (diners themselves spawn dynamically as Tier-3 NPCs!)
    if (bi === 0 || bi === 3) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.8, 0.6, 12), plateMat);
      plate.position.set(tbCx, 13.3, tbCz + 4);
      group.add(plate);
    }
  }

  // 3. Glowing Retro Jukebox (northeast corner), Menu Board & Diner Neon Banner
  const jukeBody = new THREE.Mesh(
    new THREE.BoxGeometry(16, 26, 13),
    new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.45 }),
  );
  jukeBody.position.set(I.maxX - 18, 13, I.minY + 18);
  const jukeArch = new THREE.Mesh(
    new THREE.BoxGeometry(13, 18, 14),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3ea5').multiplyScalar(1.25) }),
  );
  jukeArch.position.set(I.maxX - 18, 15, I.minY + 18);

  const dinerSignTex = createNeonSignTexture(
    isOsh ? 'MAIN STREET SUPPER CLUB • OSHKOSH' : 'STARLIGHT DINER • OPEN 24H',
    '#ff3ea5',
  );
  const dinerSign = new THREE.Mesh(
    new THREE.PlaneGeometry(86, 12),
    new THREE.MeshBasicMaterial({ map: dinerSignTex }),
  );
  dinerSign.position.set(I.centerX, 46, I.minY + 4.8);

  const menuBoardTex = createNeonSignTexture('BURGERS $14 • PANCAKES $8 • SHAKES $6', '#38bdf8');
  const menuBoard = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 9),
    new THREE.MeshBasicMaterial({ map: menuBoardTex }),
  );
  menuBoard.position.set(I.minX + 68, 43, I.minY + 4.8);
  group.add(jukeBody, jukeArch, dinerSign, menuBoard);

  // Warm cozy diner lighting (3 well-placed lights instead of 6 separate booth lights for fast indoor FPS!)
  const lMain = new THREE.PointLight('#fff1d6', 250, 380, 1.3);
  lMain.position.set(I.centerX, 48, I.centerY);
  const lWest = new THREE.PointLight('#fde68a', 95, 190, 1.35);
  lWest.position.set(-2510, 36, 2422);
  const lEast = new THREE.PointLight('#fde68a', 95, 190, 1.35);
  lEast.position.set(-2290, 36, 2422);
  group.add(lMain, lWest, lEast);

  return group;
}

/**
 * Builds the 3-Story Interactive Parking Garage interior (`parking_garage`):
 * - Level 1 (z=0), Level 2 (z=26), and Level 3 VIP Rooftop Showcase (z=52)
 * - Wide drivable sloped concrete ramps connecting all 3 decks
 * - Striped parking bays, concrete pillars, yellow safety curbs, glowing green EXIT archway
 *   and a golden VIP spotlight over the city's rare bright yellow Solaris Apex GT!
 */
export function buildParkingGarageInterior(textures?: CityTexturePack): THREE.Group {
  const G = PARKING_GARAGE_INTERIOR;
  const group = new THREE.Group();
  const w = G.maxX - G.minX;
  const d = G.maxY - G.minY;

  const concreteMat = new THREE.MeshStandardMaterial({
    color: '#9ca3af',
    map: textures?.garageSlabMap ?? textures?.concreteMap,
    bumpMap: textures?.concreteBump,
    bumpScale: 0.85,
    roughness: 0.84,
  });
  const darkAsphaltMat = new THREE.MeshStandardMaterial({
    color: '#7c8490',
    map: textures?.garageSlabMap ?? textures?.concreteMap,
    bumpMap: textures?.concreteBump,
    bumpScale: 0.8,
    roughness: 0.8,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#6b7280',
    map: textures?.concreteMap,
    bumpMap: textures?.concreteBump,
    bumpScale: 0.95,
    roughness: 0.86,
  });
  const yellowMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
  const stripeMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });

  // Outer perimeter garage walls & open-air night/day ceiling frame
  const wallH = G.ceilingY;
  const northW = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, 6), wallMat);
  northW.position.set(G.centerX, wallH / 2, G.minY - 3);
  const southW = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, 6), wallMat);
  southW.position.set(G.centerX, wallH / 2, G.maxY + 3);
  const westW = new THREE.Mesh(new THREE.BoxGeometry(6, wallH, d), wallMat);
  westW.position.set(G.minX - 3, wallH / 2, G.centerY);
  const eastW = new THREE.Mesh(new THREE.BoxGeometry(6, wallH, d), wallMat);
  eastW.position.set(G.maxX + 3, wallH / 2, G.centerY);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w, d), wallMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(G.centerX, G.ceilingY, G.centerY);
  group.add(northW, southW, westW, eastW, ceiling);

  // Level 1 Ground Concrete Deck (z = 0)
  const deck1 = new THREE.Mesh(new THREE.PlaneGeometry(w, d), darkAsphaltMat);
  deck1.rotation.x = -Math.PI / 2;
  deck1.position.set(G.centerX, 0, G.centerY);
  deck1.receiveShadow = true;
  group.add(deck1);

  // Level 2 Mid Deck (z = 56, 56u of open headroom! Leaves south-east ramp1 & north-east ramp2 clear!)
  const deck2Main = new THREE.Mesh(new THREE.BoxGeometry(w - 220, 2.4, d - 12), concreteMat);
  deck2Main.position.set(G.minX + (w - 220) / 2 + 4, 54.8, G.centerY);
  const deck2EastLanding = new THREE.Mesh(new THREE.BoxGeometry(215, 2.4, 140), concreteMat);
  deck2EastLanding.position.set(G.maxX - 110, 54.8, G.centerY);
  group.add(deck2Main, deck2EastLanding);

  // Level 3 Open-Air VIP Showcase Deck (z = 112, high headroom!)
  const deck3Main = new THREE.Mesh(new THREE.BoxGeometry(w - 220, 2.4, d - 12), concreteMat);
  deck3Main.position.set(G.minX + (w - 220) / 2 + 4, 110.8, G.centerY);
  const vipCarpet = new THREE.Mesh(
    new THREE.PlaneGeometry(98, 66),
    new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.65 }),
  );
  vipCarpet.rotation.x = -Math.PI / 2;
  vipCarpet.position.set(-2540, 112.18, 3500);
  const vipBorder = new THREE.Mesh(
    new THREE.RingGeometry(38, 42, 32),
    new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }),
  );
  vipBorder.rotation.x = -Math.PI / 2;
  vipBorder.position.set(-2540, 112.22, 3500);
  group.add(deck3Main, vipCarpet, vipBorder);

  // Wide Drivable Sloped Concrete Ramps (Ramp 1: L1->L2, Ramp 2: L2->L3)
  const addRamp = (
    r: { minX: number; maxX: number; minY: number; maxY: number; zStart: number; zEnd: number },
    riseEast: boolean,
  ): void => {
    const run = r.maxX - r.minX;
    const rise = r.zEnd - r.zStart;
    const hyp = Math.hypot(run, rise);
    const slopeAng = Math.atan2(rise, run);
    const rampMesh = new THREE.Mesh(
      new THREE.BoxGeometry(hyp, 2.4, r.maxY - r.minY),
      concreteMat,
    );
    rampMesh.position.set((r.minX + r.maxX) / 2, (r.zStart + r.zEnd) / 2 - 1.2, (r.minY + r.maxY) / 2);
    rampMesh.rotation.z = riseEast ? slopeAng : -slopeAng;
    group.add(rampMesh);

    // Yellow ramp guide stripes along ramp edges
    for (const zEdge of [r.minY + 3, r.maxY - 3]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(hyp, 1.2, 2.4), yellowMat);
      curb.position.set((r.minX + r.maxX) / 2, (r.zStart + r.zEnd) / 2 + 0.4, zEdge);
      curb.rotation.z = riseEast ? slopeAng : -slopeAng;
      group.add(curb);
    }
  };
  addRamp(G.ramp1, true);
  addRamp(G.ramp2, false);

  // Perimeter Structural Concrete Columns ONLY (keeps center driving aisles 100% obstacle-free!)
  for (const cx of [-2645, -2400, -2155]) {
    for (const cz of [3435, 3765]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(10, wallH, 10), concreteMat);
      col.position.set(cx, wallH / 2, cz);
      const band1 = new THREE.Mesh(new THREE.BoxGeometry(10.6, 5, 10.6), yellowMat);
      band1.position.set(cx, 8, cz);
      const band2 = band1.clone();
      band2.position.y = 64;
      const band3 = band1.clone();
      band3.position.y = 120;
      group.add(col, band1, band2, band3);
    }
  }

  // Painted white parking stall lines for all spawned car bays
  for (const sp of G.carSpawns) {
    const stallL = new THREE.Mesh(new THREE.PlaneGeometry(3, 56), stripeMat);
    stallL.rotation.x = -Math.PI / 2;
    stallL.position.set(sp.x - 22, sp.z + 0.16, sp.y);
    const stallR = stallL.clone();
    stallR.position.x = sp.x + 22;
    group.add(stallL, stallR);
  }

  // Huge Unmistakable Glowing Green EXIT TO STREET Lane & Archway on Level 1 (south-west)
  const exitPad = new THREE.Mesh(
    new THREE.PlaneGeometry(110, 96),
    new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.22 }),
  );
  exitPad.rotation.x = -Math.PI / 2;
  exitPad.position.set(G.exitZone.x + 20, 0.25, G.exitZone.y);
  const exitArch = new THREE.Mesh(
    new THREE.BoxGeometry(12, 34, 96),
    new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.28 }),
  );
  exitArch.position.set(G.minX + 6, 17, G.exitZone.y);
  const exitSign = new THREE.Mesh(
    new THREE.PlaneGeometry(76, 14),
    new THREE.MeshBasicMaterial({
      map: createNeonSignTexture('← EXIT TO STREET • DRIVE OR WALK OUT', '#22c55e'),
    }),
  );
  exitSign.rotation.y = Math.PI / 2;
  exitSign.position.set(G.minX + 14, 34, G.exitZone.y);

  // Clear directional level signs on every deck facing INWARD so navigation is effortless!
  const l1Sign = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 11),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('LEVEL 1 • ← EXIT  |  UP RAMP →', '#38bdf8') }),
  );
  l1Sign.rotation.y = Math.PI;
  l1Sign.position.set(-2440, 34, G.maxY - 6);
  const l2Sign = new THREE.Mesh(
    new THREE.PlaneGeometry(68, 11),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('LEVEL 2 • ↓ SOUTH RAMP TO EXIT  |  ↑ NORTH RAMP VIP', '#38bdf8') }),
  );
  l2Sign.rotation.y = Math.PI;
  l2Sign.position.set(-2440, 90, G.maxY - 6);
  const vipSign = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 12),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('LEVEL 3 VIP • SOLARIS APEX GT • ↓ EAST RAMP OUT', '#facc15') }),
  );
  vipSign.position.set(-2540, 146, G.minY + 6);
  group.add(exitPad, exitArch, exitSign, l1Sign, l2Sign, vipSign);

  // Bright overhead lighting across all 3 high-ceiling decks + golden VIP spotlight
  const gL1 = new THREE.PointLight('#e2e8f0', 260, 480, 1.2);
  gL1.position.set(-2440, 46, 3600);
  const gL2 = new THREE.PointLight('#e2e8f0', 260, 480, 1.2);
  gL2.position.set(-2440, 102, 3600);
  const gL3 = new THREE.PointLight('#fef08a', 300, 440, 1.15);
  gL3.position.set(-2540, 168, 3500);
  group.add(gL1, gL2, gL3);

  return group;
}

type ArcadeScreenTheme = 'starviper' | 'breakout' | 'skeeball' | 'brawler';

function createArcadeCarpetTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#09071a';
  ctx.fillRect(0, 0, S, S);

  // Subtle dark confetti weave + glowing 80s neon geometric patterns
  const neonPalette = ['#00f0ff', '#ff3ea5', '#facc15', '#a855f7', '#34d399'];
  for (let i = 0; i < 42; i++) {
    const x = ((i * 73 + 19) % (S - 20)) + 10;
    const y = ((i * 113 + 37) % (S - 20)) + 10;
    const col = neonPalette[i % neonPalette.length];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((i * 0.7) % (Math.PI * 2));
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(6, 5);
      ctx.lineTo(-6, 5);
      ctx.closePath();
      ctx.stroke();
    } else if (i % 3 === 1) {
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 1.4);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-7, 2);
      ctx.lineTo(-2, -3);
      ctx.lineTo(3, 2);
      ctx.lineTo(8, -3);
      ctx.stroke();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createArcadeScreenTexture(theme: ArcadeScreenTheme): THREE.CanvasTexture {
  const W = 128;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#050816';
  ctx.fillRect(0, 0, W, H);

  if (theme === 'starviper') {
    ctx.fillStyle = '#07031a';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#e2e8f0';
    for (let i = 0; i < 20; i++) ctx.fillRect((i * 47) % W, (i * 29) % H, 2, 2);
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = c % 2 === 0 ? '#ff3ea5' : '#a855f7';
      ctx.fillRect(16 + c * 26, 26, 14, 10);
      ctx.fillStyle = '#00f0ff';
      ctx.fillRect(18 + c * 26, 44, 12, 9);
    }
    ctx.fillStyle = '#00f0ff';
    ctx.beginPath();
    ctx.moveTo(64, 92);
    ctx.lineTo(78, 114);
    ctx.lineTo(50, 114);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(62, 64, 4, 18);
  } else if (theme === 'breakout') {
    const rows = ['#ef4444', '#f97316', '#facc15', '#34d399', '#38bdf8'];
    rows.forEach((col, r) => {
      ctx.fillStyle = col;
      for (let b = 0; b < 6; b++) {
        ctx.fillRect(10 + b * 18, 18 + r * 10, 15, 7);
      }
    });
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(68, 86, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#00f0ff';
    ctx.fillRect(44, 112, 40, 6);
  } else if (theme === 'skeeball') {
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.moveTo(40, 68);
    ctx.lineTo(88, 68);
    ctx.lineTo(116, 128);
    ctx.lineTo(12, 128);
    ctx.closePath();
    ctx.fill();
    for (const [r, col] of [
      [26, '#f97316'],
      [18, '#38bdf8'],
      [9, '#facc15'],
    ] as Array<[number, string]>) {
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(64, 42, r, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(10, 12, 42, 8);
    ctx.fillStyle = '#ff3ea5';
    ctx.fillRect(76, 12, 42, 8);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(26, 62, 18, 42);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(82, 58, 18, 46);
  }

  // CRT scanline vignette & bright score header
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  ctx.fillStyle = '#00f0ff';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('1P 04820', 8, 11);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildArcadeCabinet(
  x: number,
  z: number,
  rotY: number,
  bodyColor: string,
  marqueeColor: string,
  theme: ArcadeScreenTheme,
  title: string,
): THREE.Group {
  const cab = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.3,
    clearcoat: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(10.5, 13.5, 10.2), bodyMat);
  base.position.y = 6.75;

  // Front coin-return door panel with twin amber coin slots
  const coinDoor = new THREE.Mesh(new THREE.BoxGeometry(4.4, 5.4, 0.5), trimMat);
  coinDoor.position.set(0, 6.2, 5.2);
  for (const sx of [-1.0, 1.0]) {
    const slot = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 1.4, 0.3),
      new THREE.MeshBasicMaterial({ color: '#f97316' }),
    );
    slot.position.set(sx, 7.0, 5.5);
    cab.add(slot);
  }

  const ctrlDeck = new THREE.Mesh(new THREE.BoxGeometry(10.8, 2.2, 5.4), trimMat);
  ctrlDeck.position.set(0, 13.8, 4.4);
  ctrlDeck.rotation.x = 0.22;

  // Dual joysticks & 4 brightly lit arcade push buttons
  for (const jx of [-2.9, 1.2]) {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 1.8, 6),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8 }),
    );
    stick.position.set(jx, 15.2, 4.9);
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.7, 8, 8),
      new THREE.MeshBasicMaterial({ color: jx < 0 ? '#00f0ff' : '#ff3ea5' }),
    );
    ball.position.set(jx, 16.0, 4.9);
    cab.add(stick, ball);
  }
  const btnColors = ['#ef4444', '#facc15', '#34d399', '#38bdf8'];
  btnColors.forEach((col, i) => {
    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.35, 8),
      new THREE.MeshBasicMaterial({ color: col }),
    );
    btn.position.set(-1.3 + (i % 2) * 1.1 + (i >= 2 ? 4.1 : 0), 14.8, 4.7 + (i % 2) * 0.7);
    cab.add(btn);
  });

  const upper = new THREE.Mesh(new THREE.BoxGeometry(10.5, 14.2, 7.6), bodyMat);
  upper.position.set(0, 20.4, -1.2);

  // Side accent T-molding rails
  for (const side of [-5.28, 5.28]) {
    const tMold = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 25.5, 0.6),
      new THREE.MeshBasicMaterial({ color: marqueeColor }),
    );
    tMold.position.set(side, 13.5, 4.8);
    cab.add(tMold);
  }

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(8.2, 7.6),
    new THREE.MeshBasicMaterial({ map: createArcadeScreenTexture(theme) }),
  );
  screen.position.set(0, 19.0, 2.75);
  screen.rotation.x = -0.18;

  const marquee = new THREE.Mesh(
    new THREE.BoxGeometry(9.8, 3.3, 2.4),
    new THREE.MeshBasicMaterial({ color: bodyColor }),
  );
  marquee.position.set(0, 25.8, 2.4);
  const marqueeArt = new THREE.Mesh(
    new THREE.PlaneGeometry(9.2, 3.0),
    new THREE.MeshBasicMaterial({
      map: createCabinetMarqueeTexture(title, bodyColor, marqueeColor, theme),
    }),
  );
  marqueeArt.position.set(0, 25.8, 3.66);

  cab.add(base, coinDoor, ctrlDeck, upper, screen, marquee, marqueeArt);
  cab.position.set(x, 0, z);
  cab.rotation.y = rotY;
  return cab;
}

/**
 * Builds the 3D Vice Threads Boutique interior (`boutique`) — champagne marble floor,
 * brass hanging outfit rack, central glass eyewear counter, and lit fitting room mirror!
 */
export function buildBoutiqueInterior(
  textures?: CityTexturePack,
  cityId: CityId = 'leonida_bay',
): THREE.Group {
  const I = BOUTIQUE_INTERIOR;
  const group = new THREE.Group();
  const w = I.maxX - I.minX;
  const d = I.maxY - I.minY;
  const h = I.ceilingY;

  const marbleFloorTex = createBoutiqueArtTexture('runway_floor');
  const floorMat = new THREE.MeshPhysicalMaterial({
    color: '#fffcf7',
    map: marbleFloorTex,
    roughness: 0.16,
    metalness: 0.06,
    clearcoat: 0.85,
    envMapIntensity: 1.4,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#f3ebe0',
    map: textures?.interiorWallMap,
    bumpMap: textures?.interiorWallBump,
    bumpScale: 0.28,
    roughness: 0.62,
  });
  const plumVelvetMat = new THREE.MeshStandardMaterial({ color: '#3b0a45', roughness: 0.72 });
  const obsidianMat = new THREE.MeshPhysicalMaterial({ color: '#140c1f', roughness: 0.2, clearcoat: 0.82 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#eab308',
    metalness: 0.88,
    roughness: 0.2,
    envMapIntensity: 1.8,
  });
  const roseGoldMat = new THREE.MeshStandardMaterial({
    color: '#f4a28c',
    metalness: 0.82,
    roughness: 0.24,
  });
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#3e2723', roughness: 0.55 });
  const vanityBulbMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });

  // Champagne veined marble salon floor + plush plum & gold runway catwalk
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 14, d + 14), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(I.centerX, 0.1, I.centerY);
  group.add(floor);

  const runwayTrim = new THREE.Mesh(
    new THREE.PlaneGeometry(68, 174),
    brassMat,
  );
  runwayTrim.rotation.x = -Math.PI / 2;
  runwayTrim.position.set(I.centerX, 0.16, I.centerY + 4);
  const runwayCarpet = new THREE.Mesh(
    new THREE.PlaneGeometry(62, 168),
    plumVelvetMat,
  );
  runwayCarpet.rotation.x = -Math.PI / 2;
  runwayCarpet.position.set(I.centerX, 0.21, I.centerY + 4);
  group.add(runwayTrim, runwayCarpet);

  // Glowing recessed champagne edge LEDs flanking the catwalk runway
  const runwayLeds: Array<{ mat: THREE.MeshBasicMaterial; phase: number }> = [];
  for (let zi = 0; zi < 10; zi++) {
    const lz = 4722 + zi * 17;
    for (const lx of [I.centerX - 33, I.centerX + 33]) {
      const ledMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.25, 9), ledMat);
      strip.position.set(lx, 0.24, lz);
      group.add(strip);
      runwayLeds.push({ mat: ledMat, phase: zi * 0.55 });
    }
  }

  // Coffered couture ceiling with recessed warm cove molding
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 14, d + 14),
    new THREE.MeshStandardMaterial({ color: '#e9dfd3', roughness: 0.78, side: THREE.DoubleSide }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(I.centerX, h, I.centerY);
  const cofferFrame = new THREE.Mesh(
    new THREE.BoxGeometry(w - 40, 2.2, d - 40),
    new THREE.MeshStandardMaterial({ color: '#240b36', roughness: 0.55 }),
  );
  cofferFrame.position.set(I.centerX, h - 0.9, I.centerY);
  const coveGlowMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
  const coveN = new THREE.Mesh(new THREE.BoxGeometry(w - 36, 0.9, 1.4), coveGlowMat);
  coveN.position.set(I.centerX, h - 1.6, I.minY + 19);
  const coveS = coveN.clone();
  coveS.position.z = I.maxY - 19;
  const coveW = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, d - 36), coveGlowMat);
  coveW.position.set(I.minX + 19, h - 1.6, I.centerY);
  const coveE = coveW.clone();
  coveE.position.x = I.maxX - 19;
  group.add(ceiling, cofferFrame, coveN, coveS, coveW, coveE);

  // Perimeter walls + deep obsidian marble plinth + brass chair rail + fluted Art Deco pilasters
  const nWall = new THREE.Mesh(new THREE.BoxGeometry(w + 12, h, 8), plumVelvetMat);
  nWall.position.set(I.centerX, h / 2, I.minY - 4);
  const sWall = new THREE.Mesh(new THREE.BoxGeometry(w + 12, h, 8), wallMat);
  sWall.position.set(I.centerX, h / 2, I.maxY + 4);
  const wWall = new THREE.Mesh(new THREE.BoxGeometry(8, h, d + 12), wallMat);
  wWall.position.set(I.minX - 4, h / 2, I.centerY);
  const eWall = new THREE.Mesh(new THREE.BoxGeometry(8, h, d + 12), wallMat);
  eWall.position.set(I.maxX + 4, h / 2, I.centerY);
  group.add(nWall, sWall, wWall, eWall);

  // Obsidian baseboard + brass dado trim along walls
  const addWallTrim = (len: number, px: number, pz: number, alongX: boolean) => {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? len : 1.6, 5.5, alongX ? 1.6 : len),
      obsidianMat,
    );
    base.position.set(px, 2.75, pz);
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(alongX ? len : 1.8, 1.4, alongX ? 1.8 : len),
      brassMat,
    );
    rail.position.set(px, 13.5, pz);
    group.add(base, rail);
  };
  addWallTrim(w, I.centerX, I.minY + 0.6, true);
  addWallTrim(w, I.centerX, I.maxY - 0.6, true);
  addWallTrim(d, I.minX + 0.6, I.centerY, false);
  addWallTrim(d, I.maxX - 0.6, I.centerY, false);

  for (const px of [I.minX + 4, I.minX + 94, I.centerX - 38, I.centerX + 38, I.maxX - 4]) {
    for (const pz of [I.minY + 1.8, I.maxY - 1.8]) {
      const pil = new THREE.Mesh(new THREE.BoxGeometry(4.2, h, 2.4), roseGoldMat);
      pil.position.set(px, h / 2, pz);
      group.add(pil);
    }
  }

  // Checkout Atelier Counter (`[-2515..-2432, 4738..4756]`) with fluted ribs, POS, gift bags & orchid vase
  const checkoutBody = new THREE.Mesh(new THREE.BoxGeometry(83, 17, 17), obsidianMat);
  checkoutBody.position.set(-2473.5, 8.5, 4747);
  const checkoutTop = new THREE.Mesh(new THREE.BoxGeometry(85, 1.8, 19.5), brassMat);
  checkoutTop.position.set(-2473.5, 17.8, 4747);
  group.add(checkoutBody, checkoutTop);
  for (let ri = -36; ri <= 36; ri += 7.2) {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 16, 8), roseGoldMat);
    rib.position.set(-2473.5 + ri, 8.5, 4755.8);
    group.add(rib);
  }
  const posBase = new THREE.Mesh(new THREE.BoxGeometry(9, 1.6, 7), brassMat);
  posBase.position.set(-2466, 19.4, 4747);
  const posScreen = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 5.8, 1.2),
    new THREE.MeshBasicMaterial({ color: '#f9a8d4' }),
  );
  posScreen.position.set(-2466, 22.8, 4746);
  posScreen.rotation.x = -0.25;
  const giftBag1 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 6.2, 2.6), plumVelvetMat);
  giftBag1.position.set(-2494, 21.8, 4747);
  giftBag1.rotation.y = 0.22;
  const giftBag2 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.4, 2.4), roseGoldMat);
  giftBag2.position.set(-2487, 21.4, 4746.5);
  giftBag2.rotation.y = -0.18;
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.3, 5.5, 10), brassMat);
  vase.position.set(-2445, 21.4, 4747);
  const blossom = new THREE.Mesh(
    new THREE.DodecahedronGeometry(2.6, 0),
    new THREE.MeshStandardMaterial({ color: '#fdf2f8', roughness: 0.4 }),
  );
  blossom.position.set(-2445, 25.5, 4747);
  group.add(posBase, posScreen, giftBag1, giftBag2, vase, blossom);

  // Backlit Atelier Brand Crest Mural on North Wall behind Stylist
  const crestFrame = new THREE.Mesh(new THREE.BoxGeometry(78, 33, 2.4), brassMat);
  crestFrame.position.set(-2472, 33, I.minY + 1.4);
  const crestFace = new THREE.Mesh(
    new THREE.PlaneGeometry(74, 30),
    new THREE.MeshBasicMaterial({ map: createBoutiqueArtTexture('brand_crest', cityId), side: THREE.FrontSide }),
  );
  crestFace.position.set(-2472, 33, I.minY + 2.8);
  group.add(crestFrame, crestFace);

  // Center Illuminated Eyewear & Luxury Watch Vitrine (`[-2418..-2382, 4785..4820]`)
  const islandPedestal = new THREE.Mesh(new THREE.BoxGeometry(36, 13.5, 35), obsidianMat);
  islandPedestal.position.set(-2400, 6.75, 4802.5);
  const islandBrassTrim = new THREE.Mesh(new THREE.BoxGeometry(37.5, 1.6, 36.5), brassMat);
  islandBrassTrim.position.set(-2400, 13.6, 4802.5);
  const velvetPad = new THREE.Mesh(new THREE.BoxGeometry(31, 0.8, 30), plumVelvetMat);
  velvetPad.position.set(-2400, 14.6, 4802.5);
  const glassDome = new THREE.Mesh(
    new THREE.BoxGeometry(35, 7.5, 34),
    new THREE.MeshPhysicalMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.28,
      roughness: 0.05,
      clearcoat: 1.0,
    }),
  );
  glassDome.position.set(-2400, 18.4, 4802.5);
  group.add(islandPedestal, islandBrassTrim, velvetPad, glassDome);

  // Miniature Sculpted Designer Sunglasses & Gold Watch Risers inside Vitrine
  const lensMat = new THREE.MeshPhysicalMaterial({ color: '#1e1b4b', metalness: 0.55, roughness: 0.1, clearcoat: 1 });
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const sx = -2407 + col * 14;
      const sz = 4795 + row * 14;
      const riser = new THREE.Mesh(new THREE.BoxGeometry(8.5, 1.6, 6.5), walnutMat);
      riser.position.set(sx, 15.6, sz);
      const lensL = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.4, 0.5, 10), lensMat);
      lensL.position.set(sx - 1.9, 16.9, sz);
      const lensR = lensL.clone();
      lensR.position.x = sx + 1.9;
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.35, 0.4), brassMat);
      bridge.position.set(sx, 17.0, sz - 0.8);
      group.add(riser, lensL, lensR, bridge);
    }
  }

  // East Designer Collection Rack (`[-2312..-2280, 4735..4835]`) with Sculpted Tailored Garments on Hangers
  const rackBase = new THREE.Mesh(new THREE.BoxGeometry(31, 4.2, 98), walnutMat);
  rackBase.position.set(-2296, 2.1, 4785);
  const rackRail = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 94, 10), brassMat);
  rackRail.rotation.x = Math.PI / 2;
  rackRail.position.set(-2296, 30.5, 4785);
  const rackHeader = new THREE.Mesh(new THREE.BoxGeometry(8, 2.8, 96), obsidianMat);
  rackHeader.position.set(-2296, 34, 4785);
  const rackLedStrip = new THREE.Mesh(new THREE.BoxGeometry(6, 0.7, 94), vanityBulbMat);
  rackLedStrip.position.set(-2296, 32.3, 4785);
  const postN = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 31, 10), brassMat);
  postN.position.set(-2296, 19.5, 4739);
  const postS = postN.clone();
  postS.position.z = 4831;
  group.add(rackBase, rackRail, rackHeader, rackLedStrip, postN, postS);

  BOUTIQUE_OUTFITS.forEach((outfit, idx) => {
    const gz = 4747 + idx * 15;
    const outfitGrp = new THREE.Group();
    outfitGrp.position.set(-2296, 0, gz);

    // Brass coat hanger triangle & hook
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.22, 6, 12, Math.PI * 1.4), brassMat);
    hook.position.set(0, 30.8, 0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.55, 0.65), brassMat);
    bar.position.set(0, 28.4, 0);

    // Sculpted tailored jacket shoulders & body (flared tapered silhouette) + inner collared shirt + pants
    const jMat = new THREE.MeshStandardMaterial({ color: outfit.jacketColor, roughness: 0.52 });
    const sMat = new THREE.MeshStandardMaterial({ color: outfit.shirtColor, roughness: 0.65 });
    const pMat = new THREE.MeshStandardMaterial({ color: outfit.pantsColor, roughness: 0.68 });

    const shoulders = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.8, 12.5, 10), jMat);
    shoulders.scale.set(1.25, 1.0, 0.46);
    shoulders.position.set(0, 22.2, 0);

    const lapelShirt = new THREE.Mesh(new THREE.BoxGeometry(2.8, 10.5, 4.4), sMat);
    lapelShirt.position.set(0, 22.8, 0);

    const foldedPants = new THREE.Mesh(new THREE.BoxGeometry(7.6, 8.2, 3.2), pMat);
    foldedPants.position.set(0, 12.2, 0);

    // Folded sweater / accessory stack neatly arranged on lower walnut shelf below each garment
    const stackBottom = new THREE.Mesh(new THREE.BoxGeometry(11, 1.8, 8.5), sMat);
    stackBottom.position.set(0, 5.1, 0);
    const stackTop = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.4, 7.8), jMat);
    stackTop.position.set(0, 6.7, 0);

    outfitGrp.add(hook, bar, shoulders, lapelShirt, foldedPants, stackBottom, stackTop);
    group.add(outfitGrp);
  });

  // Backlit East Wall Accessory Niche Shelves (flush inside East wall behind rack)
  for (let ni = 0; ni < 3; ni++) {
    const nz = 4752 + ni * 33;
    const nicheFrame = new THREE.Mesh(new THREE.BoxGeometry(2.2, 18, 22), brassMat);
    nicheFrame.position.set(I.maxX - 1.1, 28, nz);
    const nicheGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(19, 15),
      new THREE.MeshBasicMaterial({ color: '#fef3c7', side: THREE.FrontSide }),
    );
    nicheGlow.rotation.y = -Math.PI / 2;
    nicheGlow.position.set(I.maxX - 2.3, 28, nz);
    const clutch = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 4.2, 6.5),
      ni % 2 === 0 ? plumVelvetMat : roseGoldMat,
    );
    clutch.position.set(I.maxX - 3.0, 23.2, nz);
    group.add(nicheFrame, nicheGlow, clutch);
  }

  // West VIP Fitting Room Alcove (`mirrorSpot: (-2476, 4815)`): Arched Hollywood Bulb Mirror & Velvet Curtains
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 35, 25), brassMat);
  mirrorFrame.position.set(I.minX + 2.4, 21.5, 4815);
  const mirrorArch = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 12.5, 3.2, 18, 1, false, 0, Math.PI), brassMat);
  mirrorArch.rotation.z = Math.PI / 2;
  mirrorArch.rotation.y = Math.PI / 2;
  mirrorArch.position.set(I.minX + 2.4, 39, 4815);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 31),
    new THREE.MeshPhysicalMaterial({ color: '#dbeafe', metalness: 0.72, roughness: 0.08, clearcoat: 1 }),
  );
  mirrorGlass.rotation.y = Math.PI / 2;
  mirrorGlass.position.set(I.minX + 4.2, 21.5, 4815);
  group.add(mirrorFrame, mirrorArch, mirrorGlass);

  // 12 Warm glowing Hollywood vanity bulbs ringing the mirror
  for (let bi = 0; bi < 6; bi++) {
    const by = 10 + bi * 5.2;
    for (const bz of [4804.2, 4825.8]) {
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), vanityBulbMat);
      bulb.position.set(I.minX + 4.3, by, bz);
      group.add(bulb);
    }
  }

  // Pleated velvet fitting curtains flanking mirror (`z = 4796` and `z = 4834`)
  for (const cz of [4796, 4834]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 16, 8), brassMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(I.minX + 8.5, 40, cz);
    group.add(rod);
    for (let pi = 0; pi < 3; pi++) {
      const pleat = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.5, 39, 10), plumVelvetMat);
      pleat.position.set(I.minX + 4.5 + pi * 3.2, 19.8, cz);
      group.add(pleat);
    }
  }

  // Framed Editorial Lookbook Murals with Overhead Brass Gallery Lights
  const addEditorialMural = (
    artKind: 'lookbook_sunset' | 'lookbook_midnight' | 'lookbook_eyewear',
    x: number,
    z: number,
    rotY: number,
  ) => {
    const mGrp = new THREE.Group();
    mGrp.position.set(x, 28.5, z);
    mGrp.rotation.y = rotY;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(28, 34, 2.0), brassMat);
    const canvas = new THREE.Mesh(
      new THREE.PlaneGeometry(25, 31),
      new THREE.MeshBasicMaterial({ map: createBoutiqueArtTexture(artKind), side: THREE.FrontSide }),
    );
    canvas.position.z = 1.15;
    const lampArm = new THREE.Mesh(new THREE.BoxGeometry(10, 1.4, 3.2), brassMat);
    lampArm.position.set(0, 18.2, 2.2);
    const lampGlow = new THREE.Mesh(new THREE.BoxGeometry(9, 0.7, 1.8), vanityBulbMat);
    lampGlow.position.set(0, 17.4, 2.8);
    mGrp.add(frame, canvas, lampArm, lampGlow);
    group.add(mGrp);
  };
  addEditorialMural('lookbook_sunset', -2348, I.minY + 2.2, 0);
  addEditorialMural('lookbook_midnight', I.minX + 2.2, 4766, Math.PI / 2);
  addEditorialMural('lookbook_eyewear', I.minX + 2.2, 4864, Math.PI / 2);
  addEditorialMural('lookbook_sunset', -2328, I.maxY - 2.2, Math.PI);

  // Floor Trigger Rings (`rackSpot`, `mirrorSpot`) + Chic Boutique Exit Doors
  const rackPad = new THREE.Mesh(
    new THREE.RingGeometry(9, 13, 24),
    new THREE.MeshBasicMaterial({ color: '#fde68a', side: THREE.DoubleSide }),
  );
  rackPad.rotation.x = -Math.PI / 2;
  rackPad.position.set(I.rackSpot.x, 0.35, I.rackSpot.y);

  const mirrorPad = new THREE.Mesh(
    new THREE.RingGeometry(8, 12, 24),
    new THREE.MeshBasicMaterial({ color: '#f472b6', side: THREE.DoubleSide }),
  );
  mirrorPad.rotation.x = -Math.PI / 2;
  mirrorPad.position.set(I.mirrorSpot.x, 0.35, I.mirrorSpot.y);

  const exitFrame = new THREE.Mesh(new THREE.BoxGeometry(29, 34, 3.6), brassMat);
  exitFrame.position.set(I.exitDoor.x, 17, I.maxY - 1.2);
  const exitGlass = new THREE.Mesh(
    new THREE.BoxGeometry(24, 30.5, 4.0),
    new THREE.MeshPhysicalMaterial({
      color: '#1b092c',
      emissive: '#f472b6',
      emissiveIntensity: 0.35,
      roughness: 0.08,
      clearcoat: 1,
    }),
  );
  exitGlass.position.set(I.exitDoor.x, 16.2, I.maxY - 1.2);
  const exitMullion = new THREE.Mesh(new THREE.BoxGeometry(1.4, 30.5, 4.4), brassMat);
  exitMullion.position.set(I.exitDoor.x, 16.2, I.maxY - 1.2);
  const exitSign = createDoubleFacedSign(createBoutiqueArtTexture('exit_arch'), 44, 11);
  exitSign.position.set(I.exitDoor.x, 38, I.maxY - 3.2);
  group.add(rackPad, mirrorPad, exitFrame, exitGlass, exitMullion, exitSign);

  // Grand Suspended Tiered Crystal & Brass Chandelier over Center Salon
  const chandelierPivot = new THREE.Group();
  chandelierPivot.position.set(I.centerX, h - 9, I.centerY);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 10, 10), brassMat);
  stem.position.y = 6;
  const hoopOuter = new THREE.Mesh(new THREE.TorusGeometry(16, 0.9, 10, 28), brassMat);
  hoopOuter.rotation.x = Math.PI / 2;
  const hoopInner = new THREE.Mesh(new THREE.TorusGeometry(9.5, 0.75, 8, 22), brassMat);
  hoopInner.rotation.x = Math.PI / 2;
  hoopInner.position.y = -3.8;
  chandelierPivot.add(stem, hoopOuter, hoopInner);

  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: '#fffbeb',
    emissive: '#fde68a',
    emissiveIntensity: 0.85,
    roughness: 0.06,
    metalness: 0.15,
    clearcoat: 1,
  });
  for (let ci = 0; ci < 12; ci++) {
    const ca = (ci / 12) * Math.PI * 2;
    const prism = new THREE.Mesh(new THREE.OctahedronGeometry(1.5, 0), crystalMat);
    prism.scale.set(0.7, 2.2, 0.7);
    prism.position.set(Math.cos(ca) * 15.8, -2.5, Math.sin(ca) * 15.8);
    chandelierPivot.add(prism);
  }
  const coreDrop = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), crystalMat);
  coreDrop.scale.set(0.85, 2.4, 0.85);
  coreDrop.position.y = -6.2;
  chandelierPivot.add(coreDrop);
  group.add(chandelierPivot);

  // Warm Boutique Spotlight Cones & Point Lights
  const spotConeMat = new THREE.MeshBasicMaterial({
    color: '#fde68a',
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const coneGeo = new THREE.ConeGeometry(18, 42, 16, 1, true);
  const runwaySpot = new THREE.Mesh(coneGeo, spotConeMat);
  runwaySpot.position.set(I.centerX, 25, I.centerY);
  const rackSpotCone = new THREE.Mesh(coneGeo, spotConeMat);
  rackSpotCone.position.set(I.rackSpot.x + 14, 25, I.rackSpot.y);
  group.add(runwaySpot, rackSpotCone);

  const lightMain = new THREE.PointLight('#fffbeb', 310, 460, 1.15);
  lightMain.position.set(I.centerX, 43, I.centerY);
  const lightRack = new THREE.PointLight('#f9a8d4', 190, 290, 1.25);
  lightRack.position.set(I.rackSpot.x, 37, I.rackSpot.y);
  const lightMirror = new THREE.PointLight('#fde68a', 190, 280, 1.25);
  lightMirror.position.set(I.mirrorSpot.x, 35, I.mirrorSpot.y);
  group.add(lightMain, lightRack, lightMirror);

  // Subtle living runway animation: shimmering chandelier spin, runway edge LED wave, warm light breathe
  group.userData.boutiqueAnim = (t: number) => {
    chandelierPivot.rotation.y = t * 0.24;
    crystalMat.emissiveIntensity = 0.72 + Math.sin(t * 2.6) * 0.22;
    lightMain.intensity = 295 + Math.sin(t * 2.2) * 28;
    lightRack.intensity = 175 + Math.cos(t * 3.1) * 24;
    spotConeMat.opacity = 0.075 + Math.sin(t * 2.0) * 0.025;
    for (const led of runwayLeds) {
      const glow = Math.sin(t * 4.2 - led.phase) > -0.2;
      led.mat.color.set(glow ? '#fde68a' : '#701a75');
    }
  };

  return group;
}

/**
 * Builds the loud, vibrant 3D Boardwalk Neon Arcade interior (`arcade`):
 * - Custom illustrated neon murals, game posters & cabinet marquees
 * - 3 side-by-side 3D Maple Skee-Ball alleys on the East wall
 * - North-West Neon Air Hockey rink with animated puck
 * - 11 upright CRT cabinets with lit marquee headers
 * - Spinning ceiling disco/spotlight rigs & chasing marquee bulbs
 */
export function buildArcadeInterior(textures?: CityTexturePack): THREE.Group {
  const I = ARCADE_INTERIOR;
  const group = new THREE.Group();
  const w = I.maxX - I.minX;
  const d = I.maxY - I.minY;
  const h = I.ceilingY;

  const floorMat = new THREE.MeshStandardMaterial({
    map: createArcadeCarpetTexture(),
    roughness: 0.78,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#171c3a',
    map: textures?.interiorWallMap,
    bumpMap: textures?.interiorWallBump,
    bumpScale: 0.4,
    roughness: 0.68,
  });
  const neonPink = new THREE.MeshBasicMaterial({ color: '#ff3ea5' });
  const neonCyan = new THREE.MeshBasicMaterial({ color: '#00f0ff' });
  const neonGold = new THREE.MeshBasicMaterial({ color: '#facc15' });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.22 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + 14, d + 14), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(I.centerX, 0.1, I.centerY);
  group.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(w + 14, d + 14),
    new THREE.MeshStandardMaterial({ color: '#070a14', roughness: 0.9, side: THREE.DoubleSide }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(I.centerX, h, I.centerY);
  group.add(ceiling);

  // Dark ceiling beams + parallel suspended cyan/pink neon tubes
  for (let bz = I.minY + 38; bz < I.maxY - 24; bz += 52) {
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(w - 16, 3, 4),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }),
    );
    beam.position.set(I.centerX, h - 1.5, bz);
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, w - 50, 8),
      bz % 104 < 52 ? neonCyan : neonPink,
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.set(I.centerX, h - 4, bz);
    group.add(beam, tube);
  }

  const nWall = new THREE.Mesh(new THREE.BoxGeometry(w + 12, h, 8), wallMat);
  nWall.position.set(I.centerX, h / 2, I.minY - 4);
  const sWall = new THREE.Mesh(new THREE.BoxGeometry(w + 12, h, 8), wallMat);
  sWall.position.set(I.centerX, h / 2, I.maxY + 4);
  const wWall = new THREE.Mesh(new THREE.BoxGeometry(8, h, d + 12), wallMat);
  wWall.position.set(I.minX - 4, h / 2, I.centerY);
  const eWall = new THREE.Mesh(new THREE.BoxGeometry(8, h, d + 12), wallMat);
  eWall.position.set(I.maxX + 4, h / 2, I.centerY);
  group.add(nWall, sWall, wWall, eWall);

  // Vibrant double-rail neon wainscoting around walls
  const stripN = new THREE.Mesh(new THREE.BoxGeometry(w - 14, 1.5, 1.5), neonPink);
  stripN.position.set(I.centerX, h - 8, I.minY + 1);
  const stripW = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.5, d - 14), neonCyan);
  stripW.position.set(I.minX + 1, h - 8, I.centerY);
  const stripE = stripW.clone();
  stripE.position.x = I.maxX - 1;
  const stripMidW = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, d - 14), neonGold);
  stripMidW.position.set(I.minX + 1, 14, I.centerY);
  const stripMidE = stripMidW.clone();
  stripMidE.position.x = I.maxX - 1;
  group.add(stripN, stripW, stripE, stripMidW, stripMidE);

  // Custom Illustrated Framed Murals & Game Posters across all 4 walls
  const addFramedArt = (
    tex: THREE.CanvasTexture,
    pw: number,
    ph: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
    frameCol = '#facc15',
  ) => {
    const fg = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(pw + 3.2, ph + 3.2, 1.4),
      new THREE.MeshBasicMaterial({ color: frameCol }),
    );
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(pw, ph),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    art.position.z = 0.85;
    fg.add(frame, art);
    fg.position.set(x, y, z);
    fg.rotation.y = rotY;
    group.add(fg);
  };

  // Hero panoramic mural over Prize / NW corner + North-West game art
  addFramedArt(createArcadeArtTexture('hero_mural'), 96, 26, -2420, 39, I.minY + 1.2, 0, '#ff3ea5');
  addFramedArt(createArcadeArtTexture('prize_marquee'), 78, 16, -2308, 43, I.minY + 1.2, 0, '#facc15');
  // Giant Skee-Ball poster mounted cleanly above the 3 East alleys
  addFramedArt(createArcadeArtTexture('poster_skeeball'), 54, 24, I.maxX - 1.2, 39, 6020, -Math.PI / 2, '#facc15');
  // Star Viper & Cyber Breakout framed posters flanking the West wall & South entry wall
  addFramedArt(createArcadeArtTexture('poster_starviper'), 36, 20, I.minX + 1.2, 38, 5974, Math.PI / 2, '#00f0ff');
  addFramedArt(createArcadeArtTexture('poster_breakout'), 36, 20, I.minX + 1.2, 38, 6034, Math.PI / 2, '#ff3ea5');
  addFramedArt(createArcadeArtTexture('poster_starviper'), 42, 22, -2488, 34, I.maxY - 1.2, Math.PI, '#00f0ff');
  addFramedArt(createArcadeArtTexture('poster_skeeball'), 42, 22, -2310, 34, I.maxY - 1.2, Math.PI, '#ff3ea5');

  // North-East Token & Prize Counter (`[-2355..-2265, 5930..5948]`) + stocked Glass Trophy Case + Slushie Machine
  const prizeCounter = new THREE.Mesh(
    new THREE.BoxGeometry(90, 14, 18),
    new THREE.MeshPhysicalMaterial({ color: '#312e81', roughness: 0.3, clearcoat: 0.6 }),
  );
  prizeCounter.position.set(-2310, 7, 5939);
  const glassFrontCase = new THREE.Mesh(
    new THREE.BoxGeometry(58, 9, 17.4),
    new THREE.MeshPhysicalMaterial({ color: '#a5f3fc', transparent: true, opacity: 0.32, roughness: 0.08 }),
  );
  glassFrontCase.position.set(-2325, 18.5, 5939);
  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(92, 1.6, 19),
    new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.25 }),
  );
  counterTop.position.set(-2310, 23.8, 5939);
  group.add(prizeCounter, glassFrontCase, counterTop);

  const prizeCols = ['#ff3ea5', '#00f0ff', '#facc15', '#34d399', '#a855f7'];
  for (let pi = 0; pi < 5; pi++) {
    const displayTrophy = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 1.0, 4.6, 8),
      new THREE.MeshBasicMaterial({ color: prizeCols[pi] }),
    );
    displayTrophy.position.set(-2346 + pi * 10.5, 16.8, 5939);
    const plushBox = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 5.5, 5.5),
      new THREE.MeshStandardMaterial({ color: prizeCols[(pi + 2) % 5], roughness: 0.7 }),
    );
    plushBox.position.set(-2342 + pi * 15, 29, I.minY + 6);
    group.add(displayTrophy, plushBox);
  }
  const backShelf = new THREE.Mesh(
    new THREE.BoxGeometry(78, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: '#4c1d95', roughness: 0.45 }),
  );
  backShelf.position.set(-2310, 25, I.minY + 6);
  group.add(backShelf);

  // Twin Glowing Slushie Machine on east end of counter
  const slushBody = new THREE.Mesh(new THREE.BoxGeometry(11, 10, 10), chromeMat);
  slushBody.position.set(-2276, 29.5, 5938);
  const tankBlue = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.0, 5.5, 10),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
  );
  tankBlue.position.set(-2278.5, 31.5, 5941.5);
  const tankPink = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.0, 5.5, 10),
    new THREE.MeshBasicMaterial({ color: '#ff3ea5' }),
  );
  tankPink.position.set(-2273.5, 31.5, 5941.5);
  group.add(slushBody, tankBlue, tankPink);

  // West Cabinet Wall (5 detailed upright CRT units facing East with custom lit headers)
  const westCabs: Array<[number, string, string, ArcadeScreenTheme, string]> = [
    [5948, '#dc2626', '#facc15', 'starviper', "STAR VIPER '84"],
    [5970, '#2563eb', '#00f0ff', 'breakout', 'CYBER BREAKOUT'],
    [5992, '#7c3aed', '#ff3ea5', 'skeeball', 'BOARDWALK SKEE-BALL'],
    [6014, '#d97706', '#fb7185', 'brawler', 'NEON BRAWLER'],
    [6036, '#0d9488', '#facc15', 'starviper', 'VIPER DELUXE'],
  ];
  for (const [cz, bc, mc, theme, title] of westCabs) {
    group.add(buildArcadeCabinet(-2518, cz, Math.PI / 2, bc, mc, theme, title));
  }

  // Center Island: 6 back-to-back cabinets + Custom Illustrated Overhead Canopy
  const islandCabs: Array<[number, number, number, string, string, ArcadeScreenTheme, string]> = [
    [-2428, 5974, -Math.PI / 2, '#be185d', '#fde047', 'breakout', 'CYBER BREAKOUT'],
    [-2428, 5990, -Math.PI / 2, '#1d4ed8', '#00f0ff', 'starviper', "STAR VIPER '84"],
    [-2428, 6006, -Math.PI / 2, '#6d28d9', '#ff3ea5', 'brawler', 'CYBER FIST'],
    [-2410, 5974, Math.PI / 2, '#0f766e', '#34d399', 'skeeball', 'SKEE MASTER'],
    [-2410, 5990, Math.PI / 2, '#b91c1c', '#facc15', 'starviper', "STAR VIPER '84"],
    [-2410, 6006, Math.PI / 2, '#4338ca', '#ff3ea5', 'breakout', 'CYBER BREAKOUT'],
  ];
  for (const [cx, cz, ry, bc, mc, theme, title] of islandCabs) {
    group.add(buildArcadeCabinet(cx, cz, ry, bc, mc, theme, title));
  }
  const islandArch = createDoubleFacedSign(createArcadeArtTexture('poster_starviper'), 46, 14);
  islandArch.rotation.y = Math.PI / 2;
  islandArch.position.set(-2419, 36, 5990);
  group.add(islandArch);

  // North-West Corner Neon Air Hockey Table (`[-2480..-2422, 5904..5932]`, played by Patrons 3 & 4!)
  const airTable = new THREE.Mesh(
    new THREE.BoxGeometry(54, 10.5, 24),
    new THREE.MeshPhysicalMaterial({ color: '#0f172a', roughness: 0.3, clearcoat: 0.65 }),
  );
  airTable.position.set(-2451, 5.25, 5918);
  const rinkTop = new THREE.Mesh(
    new THREE.PlaneGeometry(49, 20),
    new THREE.MeshBasicMaterial({ color: '#e0f2fe' }),
  );
  rinkTop.rotation.x = -Math.PI / 2;
  rinkTop.position.set(-2451, 10.65, 5918);
  const rinkLine = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 20), neonPink);
  rinkLine.rotation.x = -Math.PI / 2;
  rinkLine.position.set(-2451, 10.72, 5918);
  const malletW = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.3, 1.6, 12),
    neonCyan,
  );
  malletW.position.set(-2470, 11.4, 5918);
  const malletE = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.3, 1.6, 12),
    neonPink,
  );
  malletE.position.set(-2432, 11.4, 5918);
  const hockeyPuck = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.35, 0.65, 12),
    neonGold,
  );
  hockeyPuck.position.set(-2451, 10.98, 5918);
  const hockeyBridge = new THREE.Mesh(new THREE.BoxGeometry(4, 5, 26), neonCyan);
  hockeyBridge.position.set(-2451, 19.5, 5918);
  group.add(airTable, rinkTop, rinkLine, malletW, malletE, hockeyPuck, hockeyBridge);

  // East Wall: 3 Side-by-Side 3D Maple Skee-Ball Alleys (`[-2292..-2256, 5975..6065]`, facing West!)
  const mapleMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.42 });
  const cabinetDarkMat = new THREE.MeshStandardMaterial({ color: '#1e1b4b', roughness: 0.45 });
  const railRedMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 });
  const skeeTargetTex = createArcadeArtTexture('poster_skeeball');
  const laneZCenters = [5990, 6020, 6050];

  laneZCenters.forEach((lz, laneIdx) => {
    const laneGrp = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(34, 4.5, 22), cabinetDarkMat);
    base.position.set(-2274, 2.25, lz);
    const mapleBed = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2, 18), mapleMat);
    mapleBed.position.set(-2278, 5.1, lz);
    const rampLip = new THREE.Mesh(new THREE.BoxGeometry(6, 2.4, 18), railRedMat);
    rampLip.position.set(-2265, 6.2, lz);
    rampLip.rotation.z = 0.32;

    for (const sz of [-9.4, 9.4]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(28, 3.0, 1.4), railRedMat);
      rail.position.set(-2277, 6.4, lz + sz);
      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(28, 0.7, 1.6),
        laneIdx % 2 === 0 ? neonCyan : neonPink,
      );
      trim.position.set(-2277, 8.2, lz + sz);
      laneGrp.add(rail, trim);
    }

    const backboard = new THREE.Mesh(new THREE.BoxGeometry(10, 20, 21), cabinetDarkMat);
    backboard.position.set(-2260, 14, lz);
    const targetFace = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 17),
      new THREE.MeshBasicMaterial({ map: skeeTargetTex }),
    );
    targetFace.rotation.y = -Math.PI / 2;
    targetFace.position.set(-2265.2, 14.5, lz);

    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(12, 3.2, 22),
      laneIdx === 1 ? neonGold : neonPink,
    );
    canopy.position.set(-2261, 25.5, lz);

    // 3 wooden/ivory skee-balls waiting in each return chute
    for (let bi = 0; bi < 3; bi++) {
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 10, 10),
        new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.25 }),
      );
      ball.position.set(-2289 + bi * 2.2, 6.4, lz - 6.8);
      laneGrp.add(ball);
    }

    laneGrp.add(base, mapleBed, rampLip, backboard, targetFace, canopy);
    group.add(laneGrp);
  });

  // Glowing floor trigger rings + Exit Door
  const cabPad = new THREE.Mesh(
    new THREE.RingGeometry(10, 14, 20),
    new THREE.MeshBasicMaterial({ color: '#00f0ff', side: THREE.DoubleSide }),
  );
  cabPad.rotation.x = -Math.PI / 2;
  cabPad.position.set(I.cabinetSpot.x, 0.35, I.cabinetSpot.y);

  const eastPad = new THREE.Mesh(
    new THREE.RingGeometry(9, 13, 20),
    new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }),
  );
  eastPad.rotation.x = -Math.PI / 2;
  eastPad.position.set(I.eastSpot.x, 0.35, I.eastSpot.y);

  const prizePad = new THREE.Mesh(
    new THREE.RingGeometry(9, 13, 20),
    new THREE.MeshBasicMaterial({ color: '#ff3ea5', side: THREE.DoubleSide }),
  );
  prizePad.rotation.x = -Math.PI / 2;
  prizePad.position.set(I.prizeSpot.x, 0.35, I.prizeSpot.y);

  const exitDoor = new THREE.Mesh(
    new THREE.BoxGeometry(24, 32, 3),
    new THREE.MeshBasicMaterial({ color: '#34d399' }),
  );
  exitDoor.position.set(I.exitDoor.x, 16, I.maxY - 1);
  const exitSign = createDoubleFacedSign(createArcadeArtTexture('exit_boardwalk'), 46, 11);
  exitSign.position.set(I.exitDoor.x, 37, I.maxY - 3);
  group.add(cabPad, eastPad, prizePad, exitDoor, exitSign);

  // Chasing Marquee Bulb Strip along North Hero Wall & East Skee-Ball Header
  const chaseBulbs: Array<{ mat: THREE.MeshBasicMaterial; phase: number; baseHex: string }> = [];
  const bulbColors = ['#facc15', '#ff3ea5', '#00f0ff'];
  for (let i = 0; i < 16; i++) {
    const colHex = bulbColors[i % bulbColors.length];
    const bMat = new THREE.MeshBasicMaterial({ color: colHex });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 8), bMat);
    if (i < 10) {
      bulb.position.set(-2492 + i * 20, 52.5, I.minY + 2.4);
    } else {
      bulb.position.set(I.maxX - 3.5, 52.5, 5976 + (i - 10) * 16);
    }
    group.add(bulb);
    chaseBulbs.push({ mat: bMat, phase: i * 0.65, baseHex: colHex });
  }

  // Spinning Disco / Spotlight Beams Casting Translucent Neon Cones Across the Floor
  const discoRigs: Array<{ pivot: THREE.Group; speed: number; light: THREE.PointLight }> = [];
  const createDiscoRig = (rx: number, rz: number, c1: string, c2: string, spinSpeed: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(rx, h - 5, rz);

    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(3.8, 1),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.96, roughness: 0.1 }),
    );
    pivot.add(orb);

    const coneMat1 = new THREE.MeshBasicMaterial({
      color: c1,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coneMat2 = new THREE.MeshBasicMaterial({
      color: c2,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const coneGeo = new THREE.ConeGeometry(16, 48, 14, 1, true);
    const beam1 = new THREE.Mesh(coneGeo, coneMat1);
    beam1.position.set(11, -21, 0);
    beam1.rotation.z = 0.52;
    const beam2 = new THREE.Mesh(coneGeo, coneMat2);
    beam2.position.set(-11, -21, 0);
    beam2.rotation.z = -0.52;

    const spotLight = new THREE.PointLight(c1, 210, 260, 1.15);
    spotLight.position.set(12, -16, 0);
    pivot.add(beam1, beam2, spotLight);
    group.add(pivot);
    discoRigs.push({ pivot, speed: spinSpeed, light: spotLight });
  };
  createDiscoRig(-2452, 5972, '#ff3ea5', '#00f0ff', 1.45);
  createDiscoRig(-2338, 6018, '#facc15', '#a855f7', -1.85);

  const lCenter = new THREE.PointLight('#c4b5fd', 270, 440, 1.2);
  lCenter.position.set(I.centerX, 46, I.centerY);
  const lPink = new THREE.PointLight('#ff3ea5', 220, 280, 1.25);
  lPink.position.set(I.prizeSpot.x, 36, I.prizeSpot.y);
  const lCyan = new THREE.PointLight('#00f0ff', 220, 280, 1.25);
  lCyan.position.set(I.cabinetSpot.x, 36, I.cabinetSpot.y);
  const lGold = new THREE.PointLight('#facc15', 210, 260, 1.25);
  lGold.position.set(I.eastSpot.x, 36, I.eastSpot.y);
  group.add(lCenter, lPink, lCyan, lGold);

  // Per-frame animated interior disco spotlights, chasing bulbs & air hockey puck!
  group.userData.arcadeAnim = (t: number) => {
    for (const rig of discoRigs) {
      rig.pivot.rotation.y = t * rig.speed;
      rig.light.intensity = 175 + Math.sin(t * 7 + rig.speed) * 65;
    }
    for (const b of chaseBulbs) {
      const on = Math.sin(t * 9.5 - b.phase) > -0.15;
      b.mat.color.set(on ? b.baseHex : '#1e1b4b');
    }
    lPink.intensity = 185 + Math.sin(t * 5.4) * 55;
    lCyan.intensity = 185 + Math.cos(t * 4.8) * 55;
    hockeyPuck.position.x = -2451 + Math.sin(t * 3.8) * 16;
    hockeyPuck.position.z = 5918 + Math.cos(t * 5.2) * 6.5;
  };

  return group;
}

/**
 * 7. Enterable Bullseye Market Store Interior (`bullseye_market`):
 * Bright 600x440 Target-style department store featuring 12 tight stocked shopping aisles
 * with overhead aisle signs, red endcaps, a Starbucks-style Northwoods Roast Café counter,
 * emerald pastry showcase, self-checkout lanes, and crisp retail LED ceiling lighting.
 */
export function buildBullseyeMarketInterior(textures: CityTexturePack): THREE.Group {
  const I = BULLSEYE_INTERIOR;
  const w = I.maxX - I.minX;
  const d = I.maxY - I.minY;
  const ceilY = I.ceilingY;
  const group = new THREE.Group();

  const tileFloorMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    map: textures.concreteMap,
    roughness: 0.35,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    map: textures.stuccoMap,
    roughness: 0.65,
  });
  const targetRedMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    roughness: 0.42,
    metalness: 0.15,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.65,
    roughness: 0.3,
  });
  const darkSlateMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 });
  const cafeEmeraldMat = new THREE.MeshStandardMaterial({ color: '#065f46', roughness: 0.55 });
  const walnutMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.62 });
  const quartzMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.25 });
  const brightLedMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

  // Polished tile retail floor + red perimeter floor border & bright white ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tileFloorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(I.centerX, 0, I.centerY);
  floor.receiveShadow = true;

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(w, d), wallMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(I.centerX, ceilY, I.centerY);
  group.add(floor, ceiling);

  // Exterior enclosure walls + vibrant signature red mid-wall stripe
  const makeWall = (ww: number, wh: number, wd: number, wx: number, wy: number, wz: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(ww, wh, wd), wallMat);
    m.position.set(wx, wy, wz);
    group.add(m);
  };
  makeWall(w + 6, ceilY, 3, I.centerX, ceilY / 2, I.minY - 1.5);
  makeWall(w + 6, ceilY, 3, I.centerX, ceilY / 2, I.maxY + 1.5);
  makeWall(3, ceilY, d + 6, I.minX - 1.5, ceilY / 2, I.centerY);
  makeWall(3, ceilY, d + 6, I.maxX + 1.5, ceilY / 2, I.centerY);

  const stripeN = new THREE.Mesh(new THREE.BoxGeometry(w, 6, 0.8), targetRedMat);
  stripeN.position.set(I.centerX, 38, I.minY + 0.5);
  const stripeS = stripeN.clone();
  stripeS.position.z = I.maxY - 0.5;
  const stripeW = new THREE.Mesh(new THREE.BoxGeometry(0.8, 6, d), targetRedMat);
  stripeW.position.set(I.minX + 0.5, 38, I.centerY);
  const stripeE = stripeW.clone();
  stripeE.position.x = I.maxX - 0.5;
  group.add(stripeN, stripeS, stripeW, stripeE);

  // Overhead retail LED tube fixtures along the ceiling grid
  for (let lx = -2620; lx <= -2180; lx += 110) {
    for (const lz of [6060, 6190, 6320]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(10, 1.4, 88), brightLedMat);
      strip.position.set(lx, ceilY - 1.5, lz);
      group.add(strip);
    }
  }

  // Stocked shelving (products match each aisle sign), cooler & freezer walls,
  // and the red three-station self-checkout bank — see BullseyeStore.ts
  buildBullseyeStoreDetail(group, I);

  // 12 Overhead Hanging Red-and-White Aisle Markers (`AISLE 1`..`AISLE 12`)
  const aisleNames = AISLE_CATEGORIES;
  I.aisleXs.forEach((ax, ai) => {
    const sign = createDoubleFacedSign(
      createBullseyeAisleSignTexture(ai + 1, aisleNames[ai] ?? 'Deals'),
      26,
      14,
      true,
    );
    sign.position.set(ax, 42, 6276);
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 22, 6), steelMat);
    wire.position.set(ax, 53, 6276);
    group.add(sign, wire);
  });

  // Front-West Starbucks-style Café Counter (`NORTHWOODS ROAST CAFÉ`: x = -2682..-2556, z = 6344..6366)
  const cafeBack = new THREE.Mesh(new THREE.BoxGeometry(126, 36, 4), cafeEmeraldMat);
  cafeBack.position.set(-2619, 18, 6320);
  const cafeSign = createDoubleFacedSign(createStarbucksStyleCafeSignTexture(), 84, 29, true);
  cafeSign.position.set(-2619, 43, 6323);
  const cafeBarBody = new THREE.Mesh(new THREE.BoxGeometry(126, 16, 20), walnutMat);
  cafeBarBody.position.set(-2619, 8, 6355);
  const cafeBarTop = new THREE.Mesh(new THREE.BoxGeometry(129, 1.8, 23), quartzMat);
  cafeBarTop.position.set(-2619, 16.9, 6355);
  const espresso = new THREE.Mesh(new THREE.BoxGeometry(16, 9, 10), steelMat);
  espresso.position.set(-2648, 22, 6354);
  const pastryCase = new THREE.Mesh(
    new THREE.BoxGeometry(28, 10, 14),
    new THREE.MeshPhysicalMaterial({
      color: '#ecfdf5',
      transparent: true,
      opacity: 0.42,
      roughness: 0.08,
      clearcoat: 1.0,
    }),
  );
  pastryCase.position.set(-2594, 22, 6355);
  const pastryTray = new THREE.Mesh(
    new THREE.BoxGeometry(24, 2.2, 10),
    new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.5 }),
  );
  pastryTray.position.set(-2594, 19, 6355);
  group.add(cafeBack, cafeSign, cafeBarBody, cafeBarTop, espresso, pastryCase, pastryTray);

  // Cafe green patio-style tables & stools near café pick-up spot
  for (const tx of [-2672, -2572]) {
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 1.4, 14), cafeEmeraldMat);
    tbl.position.set(tx, 14, 6394);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 14, 8), darkSlateMat);
    stem.position.set(tx, 7, 6394);
    group.add(tbl, stem);
  }

  // Front Exit Double Sliding Automatic Doors (`exitDoor = -2400, 6408`)
  const exitHeader = new THREE.Mesh(new THREE.BoxGeometry(58, 34, 3), targetRedMat);
  exitHeader.position.set(I.exitDoor.x, 17, I.maxY - 1.2);
  const exitGlass = new THREE.Mesh(
    new THREE.BoxGeometry(46, 26, 3.6),
    new THREE.MeshPhysicalMaterial({ color: '#bae6fd', roughness: 0.08, clearcoat: 1.0 }),
  );
  exitGlass.position.set(I.exitDoor.x, 13, I.maxY - 1.2);
  const exitSign = createDoubleFacedSign(
    createNeonSignTexture('EXIT TO STREET • BULLSEYE MARKET', '#dc2626'),
    52,
    11,
  );
  exitSign.position.set(I.exitDoor.x, 38, I.maxY - 3.0);
  group.add(exitHeader, exitGlass, exitSign);

  // Crisp bright overhead store lighting (zero dim corners!)
  for (const lx of [-2560, -2400, -2240]) {
    for (const lz of [6080, 6220, 6340]) {
      const pt = new THREE.PointLight('#fffbeb', 175, 340, 1.15);
      pt.position.set(lx, ceilY - 8, lz);
      group.add(pt);
    }
  }

  return group;
}

/**
 * Builds Deb's Spare Time — iconic cozy dark-nighttime Wisconsin corner tavern!
 * Features dark oak walls & ceiling, separate wrap-around bar w/ Packers fridge &
 * Christmas string lights, dark vinyl booths, oak high-tops, corner pool table,
 * classic MTV TVs on every wall, rainbow beer neon window, and gallon beer pitchers.
 */
export function buildDebsTavernInterior(textures?: CityTexturePack): THREE.Group {
  const I = DEBS_TAVERN_INTERIOR;
  const group = new THREE.Group();
  const w = I.maxX - I.minX;
  const d = I.maxY - I.minY;
  const h = I.ceilingY;
  const cx = I.centerX;
  const cz = I.centerY;

  // --- Rich Tactile Dive-Bar Materials ---
  const woodFloorMat = new THREE.MeshPhysicalMaterial({
    color: '#6b452c',
    map: textures?.woodPlankMap ?? textures?.boardwalkMap,
    bumpMap: textures?.woodPlankBump ?? textures?.boardwalkBump,
    bumpScale: 0.42,
    roughness: 0.42,
    metalness: 0.05,
    clearcoat: 0.32,
    clearcoatRoughness: 0.36,
  });
  const darkWainscotMat = new THREE.MeshStandardMaterial({
    color: '#472817',
    map: textures?.woodPlankMap,
    bumpMap: textures?.woodPlankBump,
    bumpScale: 0.35,
    roughness: 0.58,
  });
  const upperWallMat = new THREE.MeshStandardMaterial({
    color: '#3b241b',
    map: textures?.brickMap ?? textures?.interiorWallMap,
    normalMap: textures?.brickNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.84,
  });
  const tinCeilingMat = new THREE.MeshStandardMaterial({
    color: '#251a15',
    metalness: 0.42,
    roughness: 0.52,
    side: THREE.DoubleSide,
  });
  const mahoganyMat = new THREE.MeshPhysicalMaterial({
    color: '#4e2412',
    map: textures?.woodPlankMap,
    roughness: 0.24,
    clearcoat: 0.68,
    clearcoatRoughness: 0.18,
  });
  const oakTableMat = new THREE.MeshPhysicalMaterial({
    color: '#b87b3b',
    map: textures?.woodPlankMap,
    roughness: 0.22,
    clearcoat: 0.72,
    clearcoatRoughness: 0.14,
  });
  const oxbloodLeatherMat = new THREE.MeshPhysicalMaterial({
    color: '#4c1418',
    roughness: 0.34,
    clearcoat: 0.46,
    clearcoatRoughness: 0.28,
  });
  const oxbloodTuftMat = new THREE.MeshPhysicalMaterial({
    color: '#5f1b20',
    roughness: 0.32,
    clearcoat: 0.5,
    clearcoatRoughness: 0.24,
  });
  const darkLeatherMat = new THREE.MeshPhysicalMaterial({
    color: '#261412',
    roughness: 0.36,
    clearcoat: 0.42,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#dbe4ef', metalness: 0.9, roughness: 0.16 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: '#171516', metalness: 0.72, roughness: 0.36 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#d9a441', metalness: 0.88, roughness: 0.22 });
  const copperShadeMat = new THREE.MeshPhysicalMaterial({
    color: '#b45309',
    metalness: 0.65,
    roughness: 0.26,
    clearcoat: 0.5,
    side: THREE.DoubleSide,
  });
  const frostedDividerMat = new THREE.MeshPhysicalMaterial({
    color: '#fde68a',
    emissive: '#f59e0b',
    emissiveIntensity: 0.12,
    roughness: 0.22,
    metalness: 0.05,
    transparent: true,
    opacity: 0.36,
  });
  const nightGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#070b14',
    emissive: '#111c33',
    emissiveIntensity: 0.48,
    roughness: 0.08,
    metalness: 0.45,
    clearcoat: 1.0,
  });
  const beerAmberMat = new THREE.MeshPhysicalMaterial({
    color: '#d97706',
    emissive: '#b45309',
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.88,
    roughness: 0.08,
    clearcoat: 0.95,
  });
  const foamMat = new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.42 });
  const warmBulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffdf9e').multiplyScalar(1.35) });
  const coasterMat = new THREE.MeshStandardMaterial({ color: '#e7d5b5', roughness: 0.9 });
  const votiveGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#f59e0b',
    emissive: '#ff8c00',
    emissiveIntensity: 1.25,
    roughness: 0.14,
    transparent: true,
    opacity: 0.86,
  });
  const candleFlames: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];

  // Shared micro-geometries for tabletop life
  const pitcherJugGeo = new THREE.CylinderGeometry(1.55, 1.38, 3.8, 12);
  const pitcherFoamGeo = new THREE.CylinderGeometry(1.48, 1.52, 0.48, 12);
  const pitcherHandleGeo = new THREE.TorusGeometry(0.92, 0.19, 6, 10, Math.PI);
  const pintGeo = new THREE.CylinderGeometry(0.68, 0.52, 2.3, 10);
  const pintFoamGeo = new THREE.CylinderGeometry(0.66, 0.68, 0.3, 10);
  const coasterGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.12, 10);
  const votiveGeo = new THREE.CylinderGeometry(0.65, 0.55, 1.35, 8);
  const flameGeo = new THREE.ConeGeometry(0.24, 0.65, 6);
  const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3b0').multiplyScalar(1.6) });

  const addGallonPitcher = (px: number, py: number, pz: number): void => {
    const pGrp = new THREE.Group();
    const jug = new THREE.Mesh(pitcherJugGeo, beerAmberMat);
    jug.position.y = 1.9;
    const foam = new THREE.Mesh(pitcherFoamGeo, foamMat);
    foam.position.y = 3.92;
    const handle = new THREE.Mesh(pitcherHandleGeo, chromeMat);
    handle.rotation.z = -Math.PI / 2;
    handle.position.set(1.55, 2.0, 0);
    pGrp.add(jug, foam, handle);
    pGrp.position.set(px, py, pz);
    group.add(pGrp);
  };

  const addPintAndCoaster = (px: number, py: number, pz: number): void => {
    const coaster = new THREE.Mesh(coasterGeo, coasterMat);
    coaster.position.set(px, py + 0.06, pz);
    const pint = new THREE.Mesh(pintGeo, beerAmberMat);
    pint.position.set(px, py + 1.25, pz);
    const foam = new THREE.Mesh(pintFoamGeo, foamMat);
    foam.position.set(px, py + 2.48, pz);
    group.add(coaster, pint, foam);
  };

  const addVotiveCandle = (px: number, py: number, pz: number, phase: number): void => {
    const cup = new THREE.Mesh(votiveGeo, votiveGlassMat);
    cup.position.set(px, py + 0.68, pz);
    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(px, py + 1.55, pz);
    group.add(cup, flame);
    candleFlames.push({ mesh: flame, baseY: py + 1.55, phase });
  };

  const addCondimentCaddy = (cxPos: number, cyPos: number, czPos: number): void => {
    const caddy = new THREE.Group();
    const tray = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.75, 3.4), mahoganyMat);
    const ketchup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.62, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }),
    );
    ketchup.position.set(-1.0, 1.55, -0.5);
    const mustard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.62, 2.2, 8),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.35 }),
    );
    mustard.position.set(1.0, 1.45, -0.45);
    const hotSauce = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.38, 1.9, 6),
      new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.25 }),
    );
    hotSauce.position.set(0, 1.3, -0.8);
    const napkins = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 1.9, 1.05),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 }),
    );
    napkins.position.set(0, 1.25, 0.85);
    caddy.add(tray, ketchup, mustard, hotSauce, napkins);
    caddy.position.set(cxPos, cyPos, czPos);
    group.add(caddy);
  };

  // 1. COMPACT TAVERN SHELL (304 × 270, low 40-unit timber-beamed & coffered tin ceiling!)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), woodFloorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, 0.06, cz);
  floor.receiveShadow = true;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tinCeilingMat);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(cx, h, cz);
  group.add(floor, ceil);

  // Scuffed burgundy & brass welcome mat right inside the tavern front door
  const welcomeMat = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.3, 16),
    new THREE.MeshStandardMaterial({ color: '#451217', roughness: 0.96 }),
  );
  welcomeMat.position.set(I.exitDoor.x, 0.2, I.maxY - 14);
  const welcomeTrim = new THREE.Mesh(new THREE.BoxGeometry(35.4, 0.22, 17.4), brassMat);
  welcomeTrim.position.set(I.exitDoor.x, 0.14, I.maxY - 14);
  group.add(welcomeTrim, welcomeMat);

  // Heavy dark timber rafters + transverse coffer ribs creating a snug low tavern ceiling
  for (let bx = I.minX + 34; bx <= I.maxX - 34; bx += 59) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.8, 3.0, d - 4), mahoganyMat);
    beam.position.set(bx, h - 1.5, cz);
    group.add(beam);
  }
  for (let bz = I.minY + 48; bz <= I.maxY - 48; bz += 68) {
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 2.2, 3.4), mahoganyMat);
    crossBeam.position.set(cx, h - 1.1, bz);
    group.add(crossBeam);
  }

  // Slowly spinning vintage brass-and-mahogany ceiling fan in the heart of the pub!
  const ceilingFan = new THREE.Group();
  const fanRod = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 7.5, 8), brassMat);
  fanRod.position.y = -3.75;
  const fanHousing = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.2, 2.6, 12), brassMat);
  fanHousing.position.y = -7.8;
  const fanGlobe = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 8), warmBulbMat);
  fanGlobe.position.y = -10.0;
  const fanBlades = new THREE.Group();
  fanBlades.position.y = -7.6;
  for (let fb = 0; fb < 4; fb++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.y = (fb * Math.PI) / 2;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(16, 0.35, 3.4), mahoganyMat);
    blade.position.x = 10.5;
    blade.rotation.x = 0.12;
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 1.4), brassMat);
    bracket.position.x = 3.8;
    bladePivot.add(blade, bracket);
    fanBlades.add(bladePivot);
  }
  ceilingFan.add(fanRod, fanHousing, fanGlobe, fanBlades);
  ceilingFan.position.set(cx, h - 0.5, 7432);
  group.add(ceilingFan);

  // Walls + ribbed mahogany wainscoting + crown molding
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), upperWallMat);
  wallN.position.set(cx, h / 2, I.minY + 1);
  const wallS = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), upperWallMat);
  wallS.position.set(cx, h / 2, I.maxY - 1);
  const wallW = new THREE.Mesh(new THREE.BoxGeometry(4, h, d), upperWallMat);
  wallW.position.set(I.minX + 1, h / 2, cz);
  const wallE = new THREE.Mesh(new THREE.BoxGeometry(4, h, d), upperWallMat);
  wallE.position.set(I.maxX - 1, h / 2, cz);
  group.add(wallN, wallS, wallW, wallE);

  const wainH = 16;
  const wainN = new THREE.Mesh(new THREE.BoxGeometry(w - 4, wainH, 4.8), darkWainscotMat);
  wainN.position.set(cx, wainH / 2, I.minY + 1.4);
  const wainS = new THREE.Mesh(new THREE.BoxGeometry(w - 4, wainH, 4.8), darkWainscotMat);
  wainS.position.set(cx, wainH / 2, I.maxY - 1.4);
  const wainW = new THREE.Mesh(new THREE.BoxGeometry(4.8, wainH, d - 4), darkWainscotMat);
  wainW.position.set(I.minX + 1.4, wainH / 2, cz);
  const wainE = new THREE.Mesh(new THREE.BoxGeometry(4.8, wainH, d - 4), darkWainscotMat);
  wainE.position.set(I.maxX - 1.4, wainH / 2, cz);

  const railN = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 1.8, 5.8), mahoganyMat);
  railN.position.set(cx, wainH + 0.6, I.minY + 1.7);
  const railS = new THREE.Mesh(new THREE.BoxGeometry(w - 4, 1.8, 5.8), mahoganyMat);
  railS.position.set(cx, wainH + 0.6, I.maxY - 1.7);
  const railW = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.8, d - 4), mahoganyMat);
  railW.position.set(I.minX + 1.7, wainH + 0.6, cz);
  const railE = new THREE.Mesh(new THREE.BoxGeometry(5.8, 1.8, d - 4), mahoganyMat);
  railE.position.set(I.maxX - 1.7, wainH + 0.6, cz);
  group.add(wainN, wainS, wainW, wainE, railN, railS, railW, railE);

  // Nighttime leaded tavern windows with glowing neon beer signs tucked into every wall!
  const rainbowTex = createRainbowBeerNeonTexture();
  const streetWinGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#091224',
    emissive: '#1e293b',
    emissiveIntensity: 0.5,
    roughness: 0.08,
    metalness: 0.45,
    clearcoat: 1.0,
  });

  const addTavernNightWindow = (
    wx: number,
    wz: number,
    rotY: number,
    ww: number,
    neonTex?: THREE.CanvasTexture,
  ): void => {
    const wg = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(ww + 5, 16, 2.8), mahoganyMat);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(ww, 13, 3.2), streetWinGlassMat);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 7, 1.8, 4.4), mahoganyMat);
    sill.position.y = -8.2;
    for (const mx of [-ww * 0.25, 0, ww * 0.25]) {
      const mull = new THREE.Mesh(new THREE.BoxGeometry(1.1, 13, 3.4), mahoganyMat);
      mull.position.x = mx;
      wg.add(mull);
    }
    if (neonTex) {
      const nSign = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(30, ww * 0.58), 10.5),
        new THREE.MeshBasicMaterial({ map: neonTex }),
      );
      nSign.position.z = 1.9;
      wg.add(nSign);
    }
    wg.add(frame, glass, sill);
    wg.position.set(wx, 25.5, wz);
    wg.rotation.y = rotY;
    group.add(wg);
  };

  // West booth-wall windows (iconic Rainbow "COLD BEER" neon right over Booth 2!)
  addTavernNightWindow(I.minX + 2.8, 7448, Math.PI / 2, 74, rainbowTex);
  addTavernNightWindow(I.minX + 2.8, 7316, Math.PI / 2, 46, createNeonSignTexture('COLD BEER', '#38bdf8'));
  // South street windows flanking the wood-and-glass front door
  addTavernNightWindow(-2482, I.maxY - 2.8, Math.PI, 68, createNeonSignTexture('SPARE TIME', '#f472b6'));
  addTavernNightWindow(-2318, I.maxY - 2.8, Math.PI, 68, createNeonSignTexture('ON TAP', '#f59e0b'));
  // East window over Booth 5-6
  addTavernNightWindow(I.maxX - 2.8, 7448, -Math.PI / 2, 68, createNeonSignTexture('OLD FASHIONEDS', '#fbbf24'));

  // Heavy mahogany Tavern Entrance / Exit Door (`-2400, 7535`)
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(30, 30, 4.2), mahoganyMat);
  doorFrame.position.set(I.exitDoor.x, 15, I.maxY - 1.8);
  const doorBody = new THREE.Mesh(new THREE.BoxGeometry(25, 27, 2.8), darkWainscotMat);
  doorBody.position.set(I.exitDoor.x, 13.5, I.maxY - 1.6);
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 3.2), nightGlassMat);
  doorGlass.position.set(I.exitDoor.x, 19.5, I.maxY - 1.5);
  const exitSign = createDoubleFacedSign(createNeonSignTexture('EXIT TO STREET', '#22c55e'), 30, 7.2);
  exitSign.position.set(I.exitDoor.x, 34, I.maxY - 4.0);
  group.add(doorFrame, doorBody, doorGlass, exitSign);

  // 2. COZY NW WRAP-AROUND MAHOGANY BAR (`-2538..-2388, 7296..7348`)
  const barSkirtFront = new THREE.Mesh(new THREE.BoxGeometry(142, 16.5, 13), darkWainscotMat);
  barSkirtFront.position.set(-2463, 8.25, 7338);
  const barTopFront = new THREE.Mesh(new THREE.BoxGeometry(150, 2.2, 18.5), mahoganyMat);
  barTopFront.position.set(-2463, 17.2, 7338);
  const barPaddedEdge = new THREE.Mesh(new THREE.BoxGeometry(150.5, 1.4, 2.2), oxbloodLeatherMat);
  barPaddedEdge.position.set(-2463, 17.5, 7347.2);

  const barSkirtEast = new THREE.Mesh(new THREE.BoxGeometry(13, 16.5, 48), darkWainscotMat);
  barSkirtEast.position.set(-2396, 8.25, 7320);
  const barTopEast = new THREE.Mesh(new THREE.BoxGeometry(18.5, 2.2, 54), mahoganyMat);
  barTopEast.position.set(-2396, 17.2, 7320);

  const barStep = new THREE.Mesh(new THREE.BoxGeometry(156, 1.3, 21), darkSteelMat);
  barStep.position.set(-2463, 0.65, 7348);
  const barRailFront = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 148, 8), brassMat);
  barRailFront.rotation.z = Math.PI / 2;
  barRailFront.position.set(-2463, 3.0, 7347);
  group.add(barSkirtFront, barTopFront, barPaddedEdge, barSkirtEast, barTopEast, barStep, barRailFront);

  // Draft beer tap tower (4 brass handles + glowing badges), vintage register, pickled eggs jar & pitchers!
  const draftTower = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 7.0, 10), brassMat);
  draftTower.position.set(-2476, 21.8, 7336);
  const draftCross = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 11, 10), brassMat);
  draftCross.rotation.z = Math.PI / 2;
  draftCross.position.set(-2476, 24.8, 7336);
  group.add(draftTower, draftCross);
  for (const [ti, tx] of ([-2480, -2477.3, -2474.7, -2472] as const).entries()) {
    const tap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.34, 0.22, 3.4, 6),
      ti % 2 === 0 ? oxbloodLeatherMat : brassMat,
    );
    tap.position.set(tx, 26.5, 7336);
    group.add(tap);
  }
  const register = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.8, 6.2), brassMat);
  register.position.set(-2426, 20.4, 7336);
  group.add(register);

  // Iconic dive-bar jar of pickled eggs & bowl of pull-tabs on the bar!
  const eggJar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.25, 1.25, 3.0, 10),
    new THREE.MeshPhysicalMaterial({ color: '#fef3c7', roughness: 0.14, transparent: true, opacity: 0.82 }),
  );
  eggJar.position.set(-2440, 19.8, 7336);
  const pullTabBowl = new THREE.Mesh(
    new THREE.CylinderGeometry(2.1, 1.4, 1.6, 10),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 }),
  );
  pullTabBowl.position.set(-2406, 19.1, 7336);
  group.add(eggJar, pullTabBowl);

  addGallonPitcher(-2514, 18.3, 7337);
  addGallonPitcher(-2456, 18.3, 7338);
  addGallonPitcher(-2396, 18.3, 7324);
  addPintAndCoaster(-2500, 18.3, 7342);
  addPintAndCoaster(-2412, 18.3, 7342);
  addVotiveCandle(-2446, 18.3, 7341, 0.5);
  addVotiveCandle(-2490, 18.3, 7341, 2.1);

  // Backbar: Stainless Double Beer Cooler w/ Packers "G" magnet + Backlit 3-Tier Bottle Display & Bowling Trophies!
  const beerFridge = new THREE.Mesh(new THREE.BoxGeometry(36, 28, 14), chromeMat);
  beerFridge.position.set(-2520, 14, 7275);
  const fridgeSplit = new THREE.Mesh(new THREE.BoxGeometry(0.7, 26, 0.7), darkSteelMat);
  fridgeSplit.position.set(-2520, 14, 7282.2);
  const packersCrest = new THREE.Mesh(
    new THREE.CircleGeometry(2.8, 16),
    new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.4 }),
  );
  packersCrest.position.set(-2530, 22, 7282.4);
  const packersRing = new THREE.Mesh(
    new THREE.RingGeometry(1.8, 2.45, 16),
    new THREE.MeshBasicMaterial({ color: '#facc15' }),
  );
  packersRing.position.set(-2530, 22, 7282.6);
  group.add(beerFridge, fridgeSplit, packersCrest, packersRing);

  const backbarWallCab = new THREE.Mesh(new THREE.BoxGeometry(92, 32, 12), mahoganyMat);
  backbarWallCab.position.set(-2448, 16, 7274);
  const backbarGlowStrip = new THREE.Mesh(
    new THREE.BoxGeometry(86, 11, 0.8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff9d2e').multiplyScalar(0.95) }),
  );
  backbarGlowStrip.position.set(-2448, 20.5, 7280.2);
  const backbarMirror = new THREE.Mesh(
    new THREE.PlaneGeometry(82, 10),
    new THREE.MeshBasicMaterial({ map: createPubMirrorTexture("DEB'S SPARE TIME", 'OSHKOSH • EST. 1978') }),
  );
  backbarMirror.position.set(-2448, 28.5, 7280.4);
  group.add(backbarWallCab, backbarGlowStrip, backbarMirror);

  // 3 stepped rows of glowing jewel-toned liquor bottles!
  const bottleColors = ['#d97706', '#15803d', '#b91c1c', '#f59e0b', '#0284c7', '#a855f7', '#fbbf24'];
  const bottleGeo = new THREE.CylinderGeometry(0.72, 0.92, 3.8, 8);
  for (let tier = 0; tier < 2; tier++) {
    for (let i = 0; i < 12; i++) {
      const col = bottleColors[(i + tier * 3) % bottleColors.length];
      const bMat = new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.1,
        clearcoat: 0.95,
        emissive: col,
        emissiveIntensity: 0.38,
      });
      const bottle = new THREE.Mesh(bottleGeo, bMat);
      bottle.position.set(-2487 + i * 6.8 + tier * 1.6, 17.5 + tier * 3.0, 7281.2 - tier * 1.4);
      group.add(bottle);
    }
  }

  // Vintage Bowling Pins & Golden League Trophy Cup perched proudly atop the backbar!
  const pinMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.22, clearcoat: 0.85 });
  const pinStripeMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
  for (const px of [-2482, -2476, -2418, -2412]) {
    const pinBody = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 3.8, 8), pinMat);
    pinBody.position.set(px, 34.0, 7278);
    const pinNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.45, 8), pinStripeMat);
    pinNeck.position.set(px, 35.1, 7278);
    const pinHead = new THREE.Mesh(new THREE.SphereGeometry(0.56, 8, 6), pinMat);
    pinHead.position.set(px, 36.1, 7278);
    group.add(pinBody, pinNeck, pinHead);
  }
  const trophyCup = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.7, 3.4, 10), brassMat);
  trophyCup.position.set(-2448, 34.8, 7278);
  const trophyBase = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 2.6), mahoganyMat);
  trophyBase.position.set(-2448, 32.7, 7278);
  group.add(trophyBase, trophyCup);

  // Bar Soffit Valance carrying Twinkling Christmas Lights & Vintage Wisconsin Beer Pennants!
  const barSoffit = new THREE.Mesh(new THREE.BoxGeometry(156, 3.8, 12), mahoganyMat);
  barSoffit.position.set(-2463, 32.5, 7338);
  const barSoffitEast = new THREE.Mesh(new THREE.BoxGeometry(12, 3.8, 74), mahoganyMat);
  barSoffitEast.position.set(-2395, 32.5, 7304);
  const cornerPost = new THREE.Mesh(new THREE.BoxGeometry(5.2, h, 5.2), mahoganyMat);
  cornerPost.position.set(-2395, h / 2, 7338);
  group.add(barSoffit, barSoffitEast, cornerPost);

  // Hanging vintage felt dive-bar pennants along the bar valance!
  const pennantColors = ['#14532d', '#facc15', '#991b1b', '#1e3a8a', '#b45309'];
  for (let p = 0; p < 10; p++) {
    const pen = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 5.8, 3),
      new THREE.MeshStandardMaterial({ color: pennantColors[p % pennantColors.length], roughness: 0.85 }),
    );
    pen.rotation.x = Math.PI;
    pen.position.set(-2530 + p * 14.5, 28.2, 7344.2);
    group.add(pen);
  }

  // Twinkling multicolored Christmas lights wrapping the bar valance + warm Edison catenary ceiling strands!
  const bulbGeo = new THREE.SphereGeometry(0.78, 7, 6);
  const bulbColors = ['#ef4444', '#22c55e', '#38bdf8', '#facc15', '#ec4899', '#fb923c'];
  const christmasBulbs: THREE.MeshBasicMaterial[] = [];
  for (let i = 0; i < 20; i++) {
    const col = bulbColors[i % bulbColors.length];
    const mat = new THREE.MeshBasicMaterial({ color: col });
    christmasBulbs.push(mat);
    const bulb = new THREE.Mesh(bulbGeo, mat);
    const bx = -2538 + i * 7.6;
    const droop = Math.sin((i % 4) * (Math.PI / 3)) * 1.6;
    bulb.position.set(bx, 30.2 - droop, 7344.6);
    group.add(bulb);
  }
  for (let j = 0; j < 8; j++) {
    const col = bulbColors[(j + 2) % bulbColors.length];
    const mat = new THREE.MeshBasicMaterial({ color: col });
    christmasBulbs.push(mat);
    const bulb = new THREE.Mesh(bulbGeo, mat);
    bulb.position.set(-2388.4, 30.2 - Math.sin((j % 4) * (Math.PI / 3)) * 1.5, 7334 - j * 8.2);
    group.add(bulb);
  }

  // Warm overhead Edison fairy-bulb catenary strings crisscrossing the cozy tavern floor!
  const edisonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd584').multiplyScalar(1.4) });
  const addCatenaryString = (x0: number, z0: number, x1: number, z1: number, count: number): void => {
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const sag = Math.sin(t * Math.PI) * 3.8;
      const b = new THREE.Mesh(bulbGeo, edisonMat);
      b.position.set(x0 + (x1 - x0) * t, h - 3.0 - sag, z0 + (z1 - z0) * t);
      group.add(b);
    }
  };
  addCatenaryString(I.minX + 12, 7376, I.maxX - 12, 7496, 13);
  addCatenaryString(I.maxX - 12, 7376, I.minX + 12, 7496, 13);

  // Swivel oxblood-leather barstools tightly lining the bar
  const addBarStool = (sx: number, sz: number, faceAngle: number): void => {
    const st = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 2.9, 0.9, 10), darkSteelMat);
    base.position.y = 0.45;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 10.6, 10), darkSteelMat);
    stem.position.y = 5.8;
    const footRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.2, 6, 12), brassMat);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.y = 3.9;
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.2, 1.7, 12), oxbloodLeatherMat);
    seat.position.y = 11.6;
    const back = new THREE.Mesh(new THREE.BoxGeometry(5.8, 5.2, 1.25), darkLeatherMat);
    back.position.set(0, 14.6, 2.4);
    st.add(base, stem, footRing, seat, back);
    st.position.set(sx, 0, sz);
    st.rotation.y = faceAngle;
    group.add(st);
  };

  for (const sx of [-2524, -2500, -2476, -2452, -2428, -2404]) {
    addBarStool(sx, 7354, 0);
  }
  addBarStool(-2380, 7310, Math.PI / 2);
  addBarStool(-2380, 7332, Math.PI / 2);

  // 3. CORNER POOL TABLE ALCOVE (NE at -2292, 7312) + 3-Panel Stained-Glass Tiffany Billiards Lamp!
  const ptX = I.poolTableCenter.x;
  const ptZ = I.poolTableCenter.y;
  const poolBase = new THREE.Mesh(new THREE.BoxGeometry(52, 9.2, 30), mahoganyMat);
  poolBase.position.set(ptX, 9.0, ptZ);
  const poolFelt = new THREE.Mesh(
    new THREE.BoxGeometry(45, 0.9, 23),
    new THREE.MeshStandardMaterial({ color: '#157a3c', roughness: 0.92 }),
  );
  poolFelt.position.set(ptX, 14.2, ptZ);
  const poolBorder = new THREE.Mesh(new THREE.BoxGeometry(54, 1.9, 32), mahoganyMat);
  poolBorder.position.set(ptX, 13.8, ptZ);
  group.add(poolBase, poolBorder, poolFelt);
  for (const lx of [-21, 21]) {
    for (const lz of [-11, 11]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.35, 7.6, 8), mahoganyMat);
      leg.position.set(ptX + lx, 3.8, ptZ + lz);
      group.add(leg);
    }
  }
  for (const [bx, bz, c] of [
    [-11, 0, '#f8fafc'],
    [9, -2.6, '#eab308'],
    [11, 0.9, '#dc2626'],
    [13, -0.9, '#090d16'],
    [13, 2.7, '#2563eb'],
    [15, -1.8, '#f97316'],
  ] as const) {
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.78, 8, 8),
      new THREE.MeshPhysicalMaterial({ color: c, clearcoat: 1.0, roughness: 0.08 }),
    );
    ball.position.set(ptX + bx, 15.2, ptZ + bz);
    group.add(ball);
  }
  // 3-panel stained-glass emerald & amber billiards pendant bar hanging low over the pool felt!
  const billiardBar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 34, 8), brassMat);
  billiardBar.rotation.z = Math.PI / 2;
  billiardBar.position.set(ptX, 31.5, ptZ);
  group.add(billiardBar);
  for (const ox of [-12, 0, 12]) {
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(5.6, 4.2, 8, 1, true),
      new THREE.MeshStandardMaterial({
        color: ox === 0 ? '#b45309' : '#14532d',
        emissive: ox === 0 ? '#f59e0b' : '#15803d',
        emissiveIntensity: 0.45,
        roughness: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    shade.position.set(ptX + ox, 29.2, ptZ);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), warmBulbMat);
    bulb.position.set(ptX + ox, 28.0, ptZ);
    group.add(shade, bulb);
  }
  for (const cxOff of [-10, 10]) {
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 8.5, 6), brassMat);
    chain.position.set(ptX + cxOff, 35.8, ptZ);
    group.add(chain);
  }

  // 4. CONTINUOUS BACK-TO-BACK COZY BOOTH BANKS (3 West + 3 East = 6 Booths, Zero Dead Inches!)
  const boothZCenters = [7406, 7448, 7490] as const;
  const dividerZs = [7385, 7427, 7469, 7511] as const;

  const buildBackToBackBoothBank = (bankX: number, wallSide: -1 | 1): void => {
    const boothW = 42;
    const aisleEdgeX = bankX - wallSide * (boothW * 0.5);

    // 4 continuous shared double-sided tufted mahogany divider walls (zero gaps between booths!)
    for (const dz of dividerZs) {
      // Main shared backrest core
      const dividerCore = new THREE.Mesh(new THREE.BoxGeometry(boothW + 2, 16.5, 4.2), mahoganyMat);
      dividerCore.position.set(bankX, 8.25, dz);
      // Warm varnished mahogany top cap rail
      const capRail = new THREE.Mesh(new THREE.BoxGeometry(boothW + 3.2, 1.5, 5.4), mahoganyMat);
      capRail.position.set(bankX, 17.0, dz);
      // Brass end finial post along the aisle edge
      const brassPost = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.75, 22.5, 8), brassMat);
      brassPost.position.set(aisleEdgeX, 11.25, dz);
      const brassKnob = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), brassMat);
      brassKnob.position.set(aisleEdgeX, 22.8, dz);
      // Etched frosted-glass privacy screen rising between back-to-back booths!
      const frostedPane = new THREE.Mesh(new THREE.BoxGeometry(boothW - 3, 5.2, 0.65), frostedDividerMat);
      frostedPane.position.set(bankX, 20.2, dz);
      const topBrassBar = new THREE.Mesh(new THREE.BoxGeometry(boothW + 1, 0.6, 1.0), brassMat);
      topBrassBar.position.set(bankX, 22.9, dz);
      group.add(dividerCore, capRail, brassPost, brassKnob, frostedPane, topBrassBar);
    }

    // 3 tightly nestled booths sharing those divider walls
    boothZCenters.forEach((bz, idx) => {
      // Cast-iron table pedestal + lacquered oak tabletop with brass edge trim
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 3.8, 11.6, 10), darkSteelMat);
      ped.position.set(bankX, 5.8, bz);
      const top = new THREE.Mesh(new THREE.BoxGeometry(boothW, 2.0, 16), oakTableMat);
      top.position.set(bankX, 12.6, bz);
      const brassRim = new THREE.Mesh(new THREE.BoxGeometry(boothW + 0.6, 0.7, 16.5), brassMat);
      brassRim.position.set(bankX, 12.6, bz);
      group.add(ped, top, brassRim);

      // Rich tabletop life: gallon pitcher, pints, coasters, condiment caddy, flickering votive candle!
      addGallonPitcher(bankX - wallSide * 5.5, 13.6, bz - 1.2);
      addCondimentCaddy(bankX + wallSide * 13.5, 13.6, bz);
      addPintAndCoaster(bankX - wallSide * 12, 13.6, bz + 4.4);
      addVotiveCandle(bankX + wallSide * 2.5, 13.6, bz + 2.4, idx * 1.9 + (wallSide > 0 ? 3.1 : 0));

      // Plush channel-tufted oxblood-leather benches flush against both shared divider backs!
      for (const dir of [-1, 1]) {
        const seatBase = new THREE.Mesh(new THREE.BoxGeometry(boothW, 5.2, 10.6), mahoganyMat);
        seatBase.position.set(bankX, 2.6, bz + dir * 13.6);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(boothW - 0.6, 3.0, 10.8), oxbloodLeatherMat);
        cushion.position.set(bankX, 6.7, bz + dir * 13.5);
        // 3 plush horizontal tufted backrest bolsters hugging the shared divider!
        for (let r = 0; r < 3; r++) {
          const bolster = new THREE.Mesh(new THREE.BoxGeometry(boothW - 0.8, 2.6, 2.4), oxbloodTuftMat);
          bolster.position.set(bankX, 9.6 + r * 2.65, bz + dir * 18.2);
          group.add(bolster);
        }
        group.add(seatBase, cushion);
      }

      // Low-hanging hammered copper pendant shade lamp directly over every booth!
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 13, 6), brassMat);
      cord.position.set(bankX, 33.5, bz);
      const shade = new THREE.Mesh(new THREE.ConeGeometry(6.2, 4.2, 12, 1, true), copperShadeMat);
      shade.position.set(bankX, 26.8, bz);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.15, 8, 6), warmBulbMat);
      bulb.position.set(bankX, 25.5, bz);
      group.add(cord, shade, bulb);
    });
  };

  buildBackToBackBoothBank(-2526, -1); // West wall: Booths 1, 2, 3
  buildBackToBackBoothBank(-2274, 1); // East wall: Booths 4, 5, 6

  // 5. FOUR COMPACT CENTRAL PUB HIGH-TOPS (maximizing the heart of the floor!)
  const addHighTopSet = (tx: number, tz: number, hasPitcher: boolean, candlePhase: number): void => {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 5.8, 1.4, 10), darkSteelMat);
    base.position.set(tx, 0.7, tz);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 16.0, 10), darkSteelMat);
    col.position.set(tx, 9.2, tz);
    const footRing = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.35, 6, 14), brassMat);
    footRing.rotation.x = Math.PI / 2;
    footRing.position.set(tx, 4.4, tz);
    const top = new THREE.Mesh(new THREE.BoxGeometry(22, 2.0, 20), oakTableMat);
    top.position.set(tx, 17.8, tz);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(22.6, 0.65, 20.6), brassMat);
    rim.position.set(tx, 17.8, tz);
    group.add(base, col, footRing, top, rim);

    if (hasPitcher) addGallonPitcher(tx + 2.2, 18.8, tz - 1.5);
    else addPintAndCoaster(tx + 2.5, 18.8, tz - 1.2);
    addCondimentCaddy(tx - 4.4, 18.8, tz + 3.0);
    addVotiveCandle(tx + 3.5, 18.8, tz + 3.5, candlePhase);
    addBarStool(tx - 14.5, tz, -Math.PI / 2);
    addBarStool(tx + 14.5, tz, Math.PI / 2);
  };
  addHighTopSet(-2444, 7416, true, 0.9);
  addHighTopSet(-2444, 7464, true, 2.4);
  addHighTopSet(-2356, 7416, false, 3.8);
  addHighTopSet(-2356, 7464, true, 5.2);

  // 6. CLASSIC MTV WALL TVS, PUB MIRRORS, DARTBOARD CABINET, JUKEBOX & POETIC WISCONSIN MEMORABILIA!
  const mtvPrimary = createClassicMtvCanvas();
  const mtvSecondary = createClassicMtvCanvas();
  const tvScreenMat1 = new THREE.MeshBasicMaterial({ map: mtvPrimary.texture });
  const tvScreenMat2 = new THREE.MeshBasicMaterial({ map: mtvSecondary.texture });

  const addWallTv = (x: number, y: number, z: number, rotY: number, useAlt: boolean): void => {
    const tvGrp = new THREE.Group();
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(22, 13.5, 2.2), darkSteelMat);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(19.6, 11.2),
      useAlt ? tvScreenMat2 : tvScreenMat1,
    );
    screen.position.z = 1.2;
    tvGrp.add(chassis, screen);
    tvGrp.position.set(x, y, z);
    tvGrp.rotation.y = rotY;
    tvGrp.rotation.x = 0.08;
    group.add(tvGrp);
  };
  addWallTv(-2506, 31, I.minY + 3.8, 0, false);
  addWallTv(-2292, 31.5, I.minY + 3.8, 0, true);
  addWallTv(I.maxX - 3.8, 30.5, 7312, -Math.PI / 2, false);
  addWallTv(I.minX + 3.8, 31, 7376, Math.PI / 2, true);

  const addPlaque = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    pw: number,
    ph: number,
    title: string,
    sub: string,
    bg: string,
    acc: string,
  ): void => {
    const pMat = new THREE.MeshBasicMaterial({
      map: createWisconsinBeerPlaqueTexture(title, sub, bg, acc),
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(pw + 1.8, ph + 1.8, 1.2), mahoganyMat);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), pMat);
    face.position.z = 0.72;
    const pGrp = new THREE.Group();
    pGrp.add(frame, face);
    pGrp.position.set(x, y, z);
    pGrp.rotation.y = rotY;
    group.add(pGrp);
  };
  addPlaque(I.minX + 3.8, 25, 7396, Math.PI / 2, 22, 14, 'CLASSIC AMBER', 'ON TAP IN GALLONS', '#7c2d12', '#fbbf24');
  addPlaque(I.minX + 3.8, 25, 7500, Math.PI / 2, 22, 14, 'MILWAUKEE LAGER', 'COLD PITCHERS $10', '#1e3a8a', '#f8fafc');
  addPlaque(I.maxX - 3.8, 25, 7500, -Math.PI / 2, 22, 14, 'FRIDAY FISH FRY', 'PERCH • WHITEFISH • COD', '#0f172a', '#22c55e');
  addPlaque(-2448, 25, I.maxY - 3.8, Math.PI, 26, 13, 'WINNEBAGO FRESH', 'SERVED HOT SINCE 1978', '#14532d', '#facc15');

  // Curated vintage framed photo clusters tucked along booth walls so every inch tells a story
  const photoColors = ['#d6c5a7', '#a89f91', '#8d7b68', '#c9b79c'];
  const addPhotoCluster = (x: number, z: number, rotY: number): void => {
    const cg = new THREE.Group();
    const layout = [
      [-6.5, 2.8, 6.2, 5.0],
      [1.2, 3.2, 5.4, 6.6],
      [7.4, 2.2, 5.0, 4.4],
      [-4.2, -3.2, 5.6, 4.6],
      [3.8, -3.4, 6.6, 4.8],
    ] as const;
    layout.forEach(([ox, oy, fw, fh], i) => {
      const f = new THREE.Mesh(new THREE.BoxGeometry(fw + 1.0, fh + 1.0, 0.7), mahoganyMat);
      f.position.set(ox, oy, 0);
      const img = new THREE.Mesh(
        new THREE.PlaneGeometry(fw, fh),
        new THREE.MeshStandardMaterial({ color: photoColors[i % photoColors.length], roughness: 0.75 }),
      );
      img.position.set(ox, oy, 0.42);
      cg.add(f, img);
    });
    cg.position.set(x, 24.5, z);
    cg.rotation.y = rotY;
    group.add(cg);
  };
  addPhotoCluster(I.minX + 3.6, 7352, Math.PI / 2);
  addPhotoCluster(I.maxX - 3.6, 7406, -Math.PI / 2);

  // Etched brass-trimmed pub mirrors
  const addPubMirror = (x: number, y: number, z: number, rotY: number, title: string, sub: string): void => {
    const mTex = createPubMirrorTexture(title, sub);
    const mGrp = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(26, 18, 1.4), mahoganyMat);
    const brassTrim = new THREE.Mesh(new THREE.BoxGeometry(23.8, 15.8, 1.6), brassMat);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(22, 14.2), new THREE.MeshBasicMaterial({ map: mTex }));
    glass.position.z = 0.88;
    mGrp.add(frame, brassTrim, glass);
    mGrp.position.set(x, y, z);
    mGrp.rotation.y = rotY;
    group.add(mGrp);
  };
  addPubMirror(-2292, 23, I.minY + 3.8, 0, 'SPARE TIME', 'BOWLING LEAGUE EST. 1978');
  addPubMirror(-2356, 25, I.maxY - 3.8, Math.PI, 'NIGHTLY PITCHERS', "DEB'S CORNER TAVERN");

  // Open-door Mahogany Dartboard Cabinet on East wall beside Pool alcove + floor oche throw line!
  const dartTex = createDartboardTexture();
  const dartMat = new THREE.MeshBasicMaterial({ map: dartTex });
  const dGrp = new THREE.Group();
  const backBox = new THREE.Mesh(new THREE.BoxGeometry(19, 19, 2.0), darkWainscotMat);
  const board = new THREE.Mesh(new THREE.CircleGeometry(7.6, 24), dartMat);
  board.position.z = 1.12;
  for (const dx of [-11.5, 11.5]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(4.8, 19, 1.0), mahoganyMat);
    door.position.set(dx, 0, 1.2);
    const chalk = new THREE.Mesh(new THREE.BoxGeometry(3.6, 12, 0.35), darkSteelMat);
    chalk.position.set(dx, 0, 1.8);
    dGrp.add(door, chalk);
  }
  const hood = new THREE.Mesh(new THREE.BoxGeometry(9, 1.4, 3.8), brassMat);
  hood.position.set(0, 10.6, 2.2);
  const hoodGlow = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.45, 2.0), warmBulbMat);
  hoodGlow.position.set(0, 9.7, 2.2);
  dGrp.add(backBox, board, hood, hoodGlow);
  dGrp.position.set(I.maxX - 3.8, 24.5, 7362);
  dGrp.rotation.y = -Math.PI / 2;
  group.add(dGrp);

  const ocheLine = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 16), brassMat);
  ocheLine.position.set(I.maxX - 46, 0.14, 7362);
  group.add(ocheLine);

  // Pool Cue Rack mounted on East wall beside the pool table
  const cueRack = new THREE.Group();
  const rackPlate = new THREE.Mesh(new THREE.BoxGeometry(18, 2.0, 1.2), mahoganyMat);
  rackPlate.position.y = 20;
  const rackBase = new THREE.Mesh(new THREE.BoxGeometry(18, 1.6, 2.2), mahoganyMat);
  rackBase.position.y = 4;
  cueRack.add(rackPlate, rackBase);
  for (let c = -3; c <= 3; c++) {
    const cue = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 17, 6), oakTableMat);
    cue.position.set(c * 2.1, 12.5, 0.7);
    cueRack.add(cue);
  }
  cueRack.position.set(I.maxX - 3.8, 5, 7286);
  cueRack.rotation.y = -Math.PI / 2;
  group.add(cueRack);

  // Glowing Wurlitzer Retro Jukebox tucked flush on North wall (`-2352, 7277` matching obstacle)
  const juke = new THREE.Group();
  const jukeCab = new THREE.Mesh(new THREE.BoxGeometry(18, 24, 14), mahoganyMat);
  jukeCab.position.y = 12;
  const jukeArch = new THREE.Mesh(
    new THREE.CylinderGeometry(9, 9, 14.5, 16, 1, false, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ec4899').multiplyScalar(1.25) }),
  );
  jukeArch.rotation.z = Math.PI / 2;
  jukeArch.rotation.y = Math.PI / 2;
  jukeArch.position.y = 24;
  const jukeInnerArch = new THREE.Mesh(
    new THREE.CylinderGeometry(6.8, 6.8, 14.8, 14, 1, false, 0, Math.PI),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#f59e0b').multiplyScalar(1.2) }),
  );
  jukeInnerArch.rotation.z = Math.PI / 2;
  jukeInnerArch.rotation.y = Math.PI / 2;
  jukeInnerArch.position.y = 24;
  const jukeGrill = new THREE.Mesh(
    new THREE.BoxGeometry(12, 13, 1.0),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#38bdf8').multiplyScalar(1.1) }),
  );
  jukeGrill.position.set(0, 13, 7.2);
  const jukeRibs = new THREE.Mesh(new THREE.BoxGeometry(12.6, 1.0, 1.4), brassMat);
  jukeRibs.position.set(0, 13, 7.4);
  juke.add(jukeCab, jukeArch, jukeInnerArch, jukeGrill, jukeRibs);
  juke.position.set(-2352, 0, 7277);
  group.add(juke);

  // Upper Wall Neon Accents (tucked neatly near timber ceiling)
  const addWallNeonSign = (x: number, y: number, z: number, rotY: number, label: string, color: string): void => {
    const sign = createDoubleFacedSign(createNeonSignTexture(label, color), 28, 8);
    sign.position.set(x, y, z);
    sign.rotation.y = rotY;
    group.add(sign);
  };
  addWallNeonSign(I.maxX - 3.8, 34, 7282, -Math.PI / 2, 'MILLER • PABST', '#ef4444');
  addWallNeonSign(I.maxX - 3.8, 34, 7496, -Math.PI / 2, 'COLD GALLONS', '#38bdf8');
  addWallNeonSign(-2532, 34, I.minY + 3.8, 0, 'BOWLING • POOL', '#facc15');

  // Warm Brass Wall Sconces between booths & doorways
  for (const [sx, sz] of [
    [I.minX + 5.0, 7427],
    [I.minX + 5.0, 7469],
    [I.maxX - 5.0, 7427],
    [I.maxX - 5.0, 7469],
    [-2518, I.maxY - 5.0],
    [-2282, I.maxY - 5.0],
  ] as const) {
    const backplate = new THREE.Mesh(new THREE.BoxGeometry(2.0, 4.6, 2.0), brassMat);
    backplate.position.set(sx, 22, sz);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(1.25, 8, 6), warmBulbMat);
    bulb.position.set(sx, 24.4, sz);
    group.add(backplate, bulb);
  }

  // 7. INTIMATE LAYERED DIVE-BAR LIGHTING (warm amber tungsten pools + emerald pool glow + soft neon!)
  const barWarmLight = new THREE.PointLight('#ffae42', 115, 195, 1.35);
  barWarmLight.position.set(-2460, 27, 7326);
  const poolEmeraldLight = new THREE.PointLight('#b8f7c4', 95, 150, 1.4);
  poolEmeraldLight.position.set(ptX, 26, ptZ);
  const centerWarmLight = new THREE.PointLight('#f59e0b', 95, 210, 1.35);
  centerWarmLight.position.set(cx, 31, 7440);
  const westBoothGlow = new THREE.PointLight('#ff9a3c', 78, 145, 1.45);
  westBoothGlow.position.set(-2512, 24, 7448);
  const eastBoothGlow = new THREE.PointLight('#ff9a3c', 78, 145, 1.45);
  eastBoothGlow.position.set(-2288, 24, 7448);
  const jukeboxNeonGlow = new THREE.PointLight('#ec4899', 54, 115, 1.5);
  jukeboxNeonGlow.position.set(-2352, 22, 7292);
  group.add(
    barWarmLight,
    poolEmeraldLight,
    centerWarmLight,
    westBoothGlow,
    eastBoothGlow,
    jukeboxNeonGlow,
  );

  // Live animation updater: twinkling Christmas bulbs, flickering votive candles, spinning ceiling fan & classic MTV!
  let lastMtvDraw = -1;
  group.userData.debsAnim = (t: number) => {
    fanBlades.rotation.y = t * 1.15;
    for (let i = 0; i < christmasBulbs.length; i++) {
      const phase = Math.sin(t * 3.1 + i * 0.85);
      const base = new THREE.Color(bulbColors[i % bulbColors.length]);
      christmasBulbs[i].color.copy(base).multiplyScalar(phase > -0.25 ? 1.2 : 0.28);
    }
    for (const f of candleFlames) {
      const flicker = 0.86 + Math.sin(t * 11.5 + f.phase) * 0.1 + Math.sin(t * 19.3 + f.phase * 2.1) * 0.06;
      f.mesh.scale.set(0.92 + flicker * 0.1, flicker, 0.92 + flicker * 0.1);
      f.mesh.position.y = f.baseY + (flicker - 0.95) * 0.25;
    }
    if (t - lastMtvDraw > 0.08) {
      lastMtvDraw = t;
      mtvPrimary.redraw(t);
      mtvSecondary.redraw(t + 4.7);
    }
  };

  return group;
}

