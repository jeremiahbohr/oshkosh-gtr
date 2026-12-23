/**
 * TitletownBuilders — Authentic 3D Titletown District & Green-and-Gold Lambeau Perimeter Neighborhoods.
 *
 * Renders:
 * 1. Titletown District (west of Lambeau Field across Ridge Road):
 *    - Ariens Hill: iconic curved dark-wood & glass `46 Below` warming lodge with snow-covered
 *      3-lane tubing slope, limestone summit & `ARIENS HILL` sign, black safety netting, climb stairs,
 *      and animated yellow snow tubes sliding down!
 *    - Hy-Vee Plaza Ice Rink & Ice Trail: glossy reflective ice pond + loop, black metal handrails,
 *      giant sparkling golden-lit holiday pine tree on snowy island, white-lit winter trees,
 *      brick Admissions hut, Leinenkugel's Beer Garden fire pits, and gliding 3D skaters!
 *    - Play 60 / Titletown Playground & 40-Yard Dash: Swiss-cheese climbing arches, cushioned
 *      green/gold/terracotta play pads, timed 40-yard dash turf strip, and tall Playground Slide Tower!
 *    - Titletown Community Football Field (yard lines, yellow goalposts, stadium lights) +
 *      TitletownHomes modern townhomes + Lodge Kohler + Hinterland Brewery!
 * 2. Perimeter Green & Gold Game-Day Residential Neighborhoods (`LAMBEAU_NEIGHBORHOOD_HOMES`):
 *    - Blender Wisconsin homes painted in Packers Green & Gold + waving game-day porch flags
 *    - Game-day cars parked right on the front lawns with `$20 / $25 PARKING` hand-painted yard signs
 *    - Animated fans sitting in folding lawn chairs in the driveways beside coolers drinking a beer!
 */

import * as THREE from 'three';
import {
  LAMBEAU_NEIGHBORHOOD_HOMES,
  TITLETOWN_ZONE,
} from '../engine/LambeauBlueprint';
import type { AssetRegistry } from './AssetRegistry';
import type { CityTexturePack } from './ProceduralTextures';

export interface TitletownRig {
  group: THREE.Group;
  skaters: Array<{
    root: THREE.Group;
    centerX: number;
    centerZ: number;
    radiusX: number;
    radiusZ: number;
    phase: number;
    speed: number;
  }>;
  tubers: Array<{
    root: THREE.Group;
    laneX: number;
    startZ: number;
    endZ: number;
    topY: number;
    phase: number;
    speed: number;
  }>;
  beerChairGuys: Array<{
    rightArm: THREE.Group;
    head: THREE.Object3D;
    phase: number;
  }>;
  flags: Array<{
    mesh: THREE.Mesh;
    phase: number;
  }>;
  twinkleLights: THREE.MeshBasicMaterial[];
}

function makeSignTexture(
  bg: string,
  border: string,
  topText: string,
  subText = '',
  textCol = '#ffffff',
  subCol = '#facc15',
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = border;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 144);
  ctx.fillStyle = textCol;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = subText ? '900 44px "Segoe UI", Impact, sans-serif' : '900 56px "Segoe UI", Impact, sans-serif';
  ctx.fillText(topText, 256, subText ? 64 : 82, 468);
  if (subText) {
    ctx.fillStyle = subCol;
    ctx.font = '800 26px "Segoe UI", sans-serif';
    ctx.fillText(subText, 256, 118, 468);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeFootballFieldTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Alternating mowed green turf stripes
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1f6e3a' : '#257c42';
    ctx.fillRect((i * 1024) / 12, 0, 1024 / 12 + 1, 512);
  }

  // Gold endzones (left & right)
  ctx.fillStyle = '#eab308';
  ctx.fillRect(16, 16, 86, 480);
  ctx.fillRect(922, 16, 86, 480);

  // Endzone "TITLETOWN" text
  ctx.save();
  ctx.fillStyle = '#14532d';
  ctx.font = '900 36px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(59, 256);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('TITLETOWN', 0, 0);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#14532d';
  ctx.font = '900 36px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(965, 256);
  ctx.rotate(Math.PI / 2);
  ctx.fillText('TITLETOWN', 0, 0);
  ctx.restore();

  // Crisp white sidelines & yard lines
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(16, 16, 992, 480);
  const fieldStart = 102;
  const fieldSpan = 820;
  for (let i = 0; i <= 10; i++) {
    const x = fieldStart + (i / 10) * fieldSpan;
    ctx.lineWidth = i === 0 || i === 10 ? 5 : 3;
    ctx.beginPath();
    ctx.moveTo(x, 16);
    ctx.lineTo(x, 496);
    ctx.stroke();
  }
  // Hash marks & yard numbers
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 22px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  const nums = ['10', '20', '30', '40', '50', '40', '30', '20', '10'];
  nums.forEach((n, idx) => {
    const x = fieldStart + ((idx + 1) / 10) * fieldSpan;
    ctx.fillText(n, x, 72);
    ctx.fillText(n, x, 456);
  });

  // Midfield gold-ringed green G-style Titletown emblem
  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.ellipse(512, 256, 56, 38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 8;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px Impact, sans-serif';
  ctx.fillText('TT', 512, 260);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeDashTrackTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f6c39';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 236, 492);
  // Two racing lanes
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(128, 12);
  ctx.lineTo(128, 500);
  ctx.stroke();
  ctx.setLineDash([]);
  // Yard marks
  ctx.fillStyle = '#facc15';
  ctx.font = '900 24px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('FINISH', 128, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 20px sans-serif';
  [10, 20, 30, 40].forEach((yd, idx) => {
    const y = 110 + idx * 96;
    ctx.fillRect(14, y, 228, 3);
    ctx.fillText(`${yd} YD`, 128, y - 10);
  });
  ctx.fillStyle = '#facc15';
  ctx.fillText('40-YD DASH', 128, 488);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeIceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, '#dbeeff');
  g.addColorStop(0.5, '#eef7ff');
  g.addColorStop(1, '#cfe6fa');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Subtle skate blade carve arcs
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 42; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    ctx.beginPath();
    ctx.arc(x, y, 14 + (i % 24), 0.2, 2.2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function makeLawnParkingSignTexture(price: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 240, 144);
  ctx.fillStyle = '#14532d';
  ctx.font = '900 54px Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`$${price}`, 128, 58);
  ctx.fillStyle = '#ca8a04';
  ctx.font = '900 32px Impact, sans-serif';
  ctx.fillText('PARKING', 128, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a lightweight, crisp game-day car parked on a front lawn (shared geometries for 60 FPS!). */
function buildStaticLawnCar(
  colorHex: string,
  isTruck: boolean,
  wheelMat: THREE.MeshStandardMaterial,
  glassMat: THREE.MeshPhysicalMaterial,
): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.42,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 });
  const len = isTruck ? 54 : 48;
  const wid = 24;

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(len, 9, wid), bodyMat);
  chassis.position.y = 7.5;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  if (isTruck) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(22, 9.5, wid - 2.5), bodyMat);
    cab.position.set(6, 16, 0);
    cab.castShadow = true;
    const win = new THREE.Mesh(new THREE.BoxGeometry(22.6, 6.2, wid - 3.6), glassMat);
    win.position.set(6, 16.2, 0);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(21, 2.2, wid - 4), trimMat);
    bed.position.set(-14, 11.4, 0);
    g.add(cab, win, bed);
  } else {
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(25, 8.2, wid - 3), bodyMat);
    cabin.position.set(-2, 15.2, 0);
    cabin.castShadow = true;
    const win = new THREE.Mesh(new THREE.BoxGeometry(25.6, 5.4, wid - 4.2), glassMat);
    win.position.set(-2, 15.4, 0);
    g.add(cabin, win);
  }

  // Headlights & taillights
  const hlMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
  const tlMat = new THREE.MeshBasicMaterial({ color: '#dc2626' });
  const hl = new THREE.Mesh(new THREE.BoxGeometry(1, 2.5, wid - 4), hlMat);
  hl.position.set(len * 0.5 + 0.1, 8, 0);
  const tl = new THREE.Mesh(new THREE.BoxGeometry(1, 2.5, wid - 4), tlMat);
  tl.position.set(-len * 0.5 - 0.1, 8, 0);
  g.add(hl, tl);

  // 4 tires
  for (const wx of [-len * 0.31, len * 0.31]) {
    for (const wz of [-wid * 0.48, wid * 0.48]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 3.2, 10), wheelMat);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, 4.4, wz);
      g.add(wheel);
    }
  }
  return g;
}

/**
 * Builds an authentic Green Bay game-day homeowner sitting in a folding lawn chair
 * in his driveway next to a cooler, holding up a cold beer can!
 */
function buildDrivewayBeerChairGuy(
  seed: number,
): { group: THREE.Group; rightArm: THREE.Group; head: THREE.Object3D } {
  const group = new THREE.Group();
  const isGreenJersey = seed % 2 === 0;
  const wearCheesehead = seed % 3 === 0;

  const frameMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.65, roughness: 0.35 });
  const chairMat = new THREE.MeshStandardMaterial({
    color: isGreenJersey ? '#eab308' : '#15803d',
    roughness: 0.78,
  });
  const jerseyMat = new THREE.MeshStandardMaterial({
    color: isGreenJersey ? '#15803d' : '#eab308',
    roughness: 0.72,
  });
  const jeansMat = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({
    color: seed % 4 === 0 ? '#d8a482' : '#f1c29b',
    roughness: 0.62,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.8 });
  const beerCanMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.75,
    roughness: 0.25,
  });
  const beerLabelMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? '#eab308' : '#1d4ed8',
    roughness: 0.4,
  });

  // 1. Folding lawn chair (frame, seat, backrest, armrests)
  const seat = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.1, 10), chairMat);
  seat.position.set(0, 6.2, 0);
  seat.castShadow = true;
  const back = new THREE.Mesh(new THREE.BoxGeometry(10.5, 10.5, 1.2), chairMat);
  back.position.set(0, 11.4, -4.6);
  back.rotation.x = -0.18;
  back.castShadow = true;
  group.add(seat, back);

  for (const sx of [-5.2, 5.2]) {
    const legF = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 6.4, 6), frameMat);
    legF.position.set(sx, 3.1, 4.2);
    const legB = legF.clone();
    legB.position.z = -4.2;
    const armRest = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 10.2), chairMat);
    armRest.position.set(sx, 10.4, -0.2);
    const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 4.5, 6), frameMat);
    armPost.position.set(sx, 8.2, 4.2);
    group.add(legF, legB, armRest, armPost);
  }

  // 2. Seated Fan Body (jeans thighs/calves, sneakers, jersey torso, head + optional Cheesehead!)
  for (const lx of [-2.2, 2.2]) {
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.8, 8.5), jeansMat);
    thigh.position.set(lx, 8.0, 3.8);
    const shin = new THREE.Mesh(new THREE.BoxGeometry(2.8, 7.2, 2.8), jeansMat);
    shin.position.set(lx, 3.8, 7.6);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.8, 4.8), shoeMat);
    shoe.position.set(lx, 0.9, 9.0);
    group.add(thigh, shin, shoe);
  }

  const torso = new THREE.Mesh(new THREE.BoxGeometry(7.8, 9.2, 4.6), jerseyMat);
  torso.position.set(0, 13.0, -1.4);
  torso.rotation.x = -0.1;
  torso.castShadow = true;
  // White jersey stripe accent
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(8.0, 1.4, 4.8),
    new THREE.MeshStandardMaterial({ color: isGreenJersey ? '#facc15' : '#14532d', roughness: 0.7 }),
  );
  stripe.position.set(0, 14.4, -1.4);
  group.add(torso, stripe);

  // Left arm resting casually on chair armrest
  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.3, 7.2), jerseyMat);
  leftArm.position.set(-4.9, 11.8, 1.2);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(1.2, 7, 6), skinMat);
  leftHand.position.set(-4.9, 11.4, 5.0);
  group.add(leftArm, leftHand);

  // Right arm (pivoting at shoulder to raise & sip beer can!)
  const rightArm = new THREE.Group();
  rightArm.position.set(4.8, 15.6, -1.0);
  const upperArm = new THREE.Mesh(new THREE.BoxGeometry(2.3, 5.5, 2.3), jerseyMat);
  upperArm.position.set(0, -2.4, 0.8);
  upperArm.rotation.x = -0.5;
  const forearm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.0, 5.4), skinMat);
  forearm.position.set(0, -4.0, 4.0);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(1.25, 7, 6), skinMat);
  hand.position.set(0, -3.9, 6.8);
  // Cold Wisconsin beer can in hand!
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.8, 8), beerCanMat);
  can.position.set(0, -2.7, 7.2);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 1.5, 8), beerLabelMat);
  label.position.set(0, -2.7, 7.2);
  rightArm.add(upperArm, forearm, hand, can, label);
  group.add(rightArm);

  // Head + Packers cap or Cheesehead wedge!
  const head = new THREE.Group();
  head.position.set(0, 19.6, -1.2);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(2.7, 10, 8), skinMat);
  skull.castShadow = true;
  head.add(skull);
  if (wearCheesehead) {
    const chShape = new THREE.Shape();
    chShape.moveTo(-3.4, 0);
    chShape.lineTo(3.4, 0);
    chShape.lineTo(0.4, 3.6);
    chShape.closePath();
    const chGeo = new THREE.ExtrudeGeometry(chShape, { depth: 3.4, bevelEnabled: false });
    chGeo.center();
    const wedge = new THREE.Mesh(
      chGeo,
      new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.55 }),
    );
    wedge.position.set(0, 3.0, 0.2);
    wedge.rotation.y = Math.PI / 2;
    head.add(wedge);
  } else {
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(2.8, 2.9, 1.5, 10),
      new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.75 }),
    );
    cap.position.set(0, 1.9, 0);
    const brim = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 0.45, 2.4),
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.75 }),
    );
    brim.position.set(0, 1.4, 2.4);
    head.add(cap, brim);
  }
  group.add(head);

  // 3. Tailgate Beverage Cooler sitting right beside his lawn chair!
  const coolerMat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? '#dc2626' : '#15803d',
    roughness: 0.52,
  });
  const lidMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
  const cooler = new THREE.Mesh(new THREE.BoxGeometry(9.5, 6.8, 6.2), coolerMat);
  cooler.position.set(11.0, 3.4, 2.2);
  cooler.rotation.y = -0.25;
  cooler.castShadow = true;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(9.9, 1.3, 6.6), lidMat);
  lid.position.set(11.0, 7.3, 2.2);
  lid.rotation.y = -0.25;
  group.add(cooler, lid);

  return { group, rightArm, head };
}

/**
 * Builds the complete Titletown District (Ariens Hill, Hy-Vee Plaza Ice Rink, Play 60 Playground,
 * Football Field, Lodge Kohler, Hinterland, TitletownHomes) AND the surrounding Green & Gold
 * game-day residential neighborhoods with lawn-parked cars & driveway beer-chair guys!
 */
export function buildTitletownAndNeighborhood(
  textures: CityTexturePack,
  assets: AssetRegistry | null,
): TitletownRig {
  const group = new THREE.Group();
  const skaters: TitletownRig['skaters'] = [];
  const tubers: TitletownRig['tubers'] = [];
  const beerChairGuys: TitletownRig['beerChairGuys'] = [];
  const flags: TitletownRig['flags'] = [];
  const twinkleLights: THREE.MeshBasicMaterial[] = [];

  const T = TITLETOWN_ZONE;

  // Shared materials
  const plazaStoneMat = new THREE.MeshStandardMaterial({
    color: '#d4cec3',
    map: textures.sidewalkMap,
    roughness: 0.82,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#3b2b23', roughness: 0.78 });
  const limestoneMat = new THREE.MeshStandardMaterial({
    color: '#ddd7cb',
    map: textures.limestoneMap,
    roughness: 0.84,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    color: '#8c4432',
    map: textures.brickMap,
    roughness: 0.84,
  });
  const greenMat = new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.62 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.42, metalness: 0.22 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.72, roughness: 0.36 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1e3a5f',
    emissive: '#fef3c7',
    emissiveIntensity: 0.25,
    roughness: 0.12,
    metalness: 0.18,
    clearcoat: 0.9,
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.72 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });

  // ============================================================================
  // 1. TITLETOWN DISTRICT BASE PLAZA & WELCOME MONUMENT
  // ============================================================================
  const ttBase = new THREE.Mesh(
    new THREE.PlaneGeometry(T.maxX - T.minX, T.maxY - T.minY),
    new THREE.MeshStandardMaterial({ color: '#2b5e36', map: textures.grassMap, roughness: 0.9 }),
  );
  ttBase.rotation.x = -Math.PI / 2;
  ttBase.position.set((T.minX + T.maxX) * 0.5, 0.06, (T.minY + T.maxY) * 0.5);
  ttBase.receiveShadow = true;
  group.add(ttBase);

  // Central promenade & Ridge Road welcome plaza pavers
  const southPlaza = new THREE.Mesh(new THREE.PlaneGeometry(1940, 880), plazaStoneMat);
  southPlaza.rotation.x = -Math.PI / 2;
  southPlaza.position.set(2120, 0.14, 3140);
  southPlaza.receiveShadow = true;
  group.add(southPlaza);

  const spineWalk = new THREE.Mesh(new THREE.PlaneGeometry(180, 2400), plazaStoneMat);
  spineWalk.rotation.x = -Math.PI / 2;
  spineWalk.position.set(2880, 0.13, 2350);
  spineWalk.receiveShadow = true;
  group.add(spineWalk);

  // Iconic "TITLETOWN" Monument Sign facing Ridge Road & Lambeau Field!
  const ttSignTex = makeSignTexture('#14532d', '#facc15', 'TITLETOWN', 'PLAYGROUND • ICE RINK • ARIENS HILL');
  const monBase = new THREE.Mesh(new THREE.BoxGeometry(28, 12, 160), limestoneMat);
  monBase.position.set(3165, 6, 2540);
  const monBoard = new THREE.Mesh(new THREE.BoxGeometry(10, 38, 150), greenMat);
  monBoard.position.set(3165, 31, 2540);
  const monFaceE = new THREE.Mesh(
    new THREE.PlaneGeometry(144, 34),
    new THREE.MeshBasicMaterial({ map: ttSignTex }),
  );
  monFaceE.rotation.y = Math.PI / 2;
  monFaceE.position.set(3170.6, 31, 2540);
  const monFaceW = monFaceE.clone();
  monFaceW.rotation.y = -Math.PI / 2;
  monFaceW.position.x = 3159.4;
  group.add(monBase, monBoard, monFaceE, monFaceW);

  // ============================================================================
  // 2. TITLETOWN COMMUNITY FOOTBALL FIELD + TITLETOWNHOMES + LODGE KOHLER + HINTERLAND
  // ============================================================================
  const ff = T.footballFieldRect;
  const fieldMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(ff.w, ff.h),
    new THREE.MeshStandardMaterial({ map: makeFootballFieldTexture(), roughness: 0.88 }),
  );
  fieldMesh.rotation.x = -Math.PI / 2;
  fieldMesh.position.set(ff.x + ff.w * 0.5, 0.22, ff.y + ff.h * 0.5);
  fieldMesh.receiveShadow = true;
  group.add(fieldMesh);

  // Yellow NFL Goalposts at West & East Endzones
  for (const gx of [ff.x + 28, ff.x + ff.w - 28]) {
    const gz = ff.y + ff.h * 0.5;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, 22, 8), goldMat);
    post.position.set(gx, 11, gz);
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 46, 8), goldMat);
    cross.rotation.x = Math.PI / 2;
    cross.position.set(gx, 22, gz);
    const upL = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 38, 8), goldMat);
    upL.position.set(gx, 41, gz - 23);
    const upR = upL.clone();
    upR.position.z = gz + 23;
    group.add(post, cross, upL, upR);
  }

  // Modern 3-Story TitletownHomes Row overlooking the north side of the field (photo-1.jpg!)
  const th = T.townhomesRect;
  const thUnitCount = 7;
  const thUnitW = th.w / thUnitCount;
  const thWhiteMat = new THREE.MeshStandardMaterial({ color: '#e8eaee', roughness: 0.65 });
  const thDarkMat = new THREE.MeshStandardMaterial({ color: '#2b323d', roughness: 0.68 });
  for (let i = 0; i < thUnitCount; i++) {
    const ux = th.x + thUnitW * (i + 0.5);
    const uz = th.y + th.h * 0.5;
    const unit = new THREE.Mesh(
      new THREE.BoxGeometry(thUnitW - 10, 74, th.h - 14),
      i % 2 === 0 ? thWhiteMat : thDarkMat,
    );
    unit.position.set(ux, 37, uz);
    unit.castShadow = true;
    unit.receiveShadow = true;
    const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(thUnitW - 6, 5, th.h - 8), thDarkMat);
    roofTrim.position.set(ux, 76, uz);
    const winBand1 = new THREE.Mesh(new THREE.BoxGeometry(thUnitW - 34, 16, 3), glassMat);
    winBand1.position.set(ux, 24, uz + (th.h - 14) * 0.5 + 0.5);
    const winBand2 = winBand1.clone();
    winBand2.position.y = 52;
    group.add(unit, roofTrim, winBand1, winBand2);
  }

  // Lodge Kohler (NE Titletown corner facing Lambeau Field)
  const lk = T.lodgeKohlerRect;
  const lkCx = lk.x + lk.w * 0.5;
  const lkCz = lk.y + lk.h * 0.5;
  const lkBody = new THREE.Mesh(new THREE.BoxGeometry(lk.w, 126, lk.h), limestoneMat);
  lkBody.position.set(lkCx, 63, lkCz);
  lkBody.castShadow = true;
  lkBody.receiveShadow = true;
  const lkCrown = new THREE.Mesh(new THREE.BoxGeometry(lk.w + 14, 10, lk.h + 14), darkWoodMat);
  lkCrown.position.set(lkCx, 130, lkCz);
  const lkGlass = new THREE.Mesh(new THREE.BoxGeometry(lk.w + 3, 86, lk.h - 46), glassMat);
  lkGlass.position.set(lkCx, 64, lkCz);
  const lkSignTex = makeSignTexture('#1e293b', '#facc15', 'LODGE KOHLER', 'TITLETOWN LUXURY HOTEL');
  const lkSign = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 42),
    new THREE.MeshBasicMaterial({ map: lkSignTex }),
  );
  lkSign.rotation.y = Math.PI / 2;
  lkSign.position.set(lkCx + lk.w * 0.5 + 2, 112, lkCz);
  group.add(lkBody, lkCrown, lkGlass, lkSign);

  // Hinterland Brewery & Taproom (SE Titletown corner facing Ridge Rd)
  const hb = T.hinterlandRect;
  const hbCx = hb.x + hb.w * 0.5;
  const hbCz = hb.y + hb.h * 0.5;
  const hbBody = new THREE.Mesh(new THREE.BoxGeometry(hb.w, 66, hb.h), brickMat);
  hbBody.position.set(hbCx, 33, hbCz);
  hbBody.castShadow = true;
  hbBody.receiveShadow = true;
  const hbRoof = new THREE.Mesh(new THREE.BoxGeometry(hb.w + 16, 8, hb.h + 16), darkIronMat);
  hbRoof.position.set(hbCx, 69, hbCz);
  const hbWindow = new THREE.Mesh(new THREE.BoxGeometry(hb.w + 3, 28, hb.h - 60), glassMat);
  hbWindow.position.set(hbCx, 26, hbCz);
  const hbSignTex = makeSignTexture('#291d18', '#f59e0b', 'HINTERLAND', 'CRAFT BREWERY & WOOD-FIRED GRILL');
  const hbSign = new THREE.Mesh(
    new THREE.PlaneGeometry(175, 42),
    new THREE.MeshBasicMaterial({ map: hbSignTex }),
  );
  hbSign.rotation.y = Math.PI / 2;
  hbSign.position.set(hbCx + hb.w * 0.5 + 2.5, 52, hbCz);
  group.add(hbBody, hbRoof, hbWindow, hbSign);

  // ============================================================================
  // 3. PLAY 60 / TITLETOWN PLAYGROUND, SWISS-CHEESE CLIMBERS, 40-YARD DASH & SLIDE TOWER
  // ============================================================================
  const pg = T.playgroundRect;
  const pgCx = pg.x + pg.w * 0.5;
  const pgCz = pg.y + pg.h * 0.5;

  // Rubberized green, gold & terracotta play pads (photo-1.jpg!)
  const pgPadGreen = new THREE.Mesh(
    new THREE.PlaneGeometry(pg.w, pg.h),
    new THREE.MeshStandardMaterial({ color: '#3b8c60', roughness: 0.88 }),
  );
  pgPadGreen.rotation.x = -Math.PI / 2;
  pgPadGreen.position.set(pgCx, 0.2, pgCz);
  pgPadGreen.receiveShadow = true;
  group.add(pgPadGreen);

  const pgGoldInlay = new THREE.Mesh(
    new THREE.PlaneGeometry(420, 320),
    new THREE.MeshStandardMaterial({ color: '#e5b935', roughness: 0.86 }),
  );
  pgGoldInlay.rotation.x = -Math.PI / 2;
  pgGoldInlay.position.set(pgCx + 210, 0.25, pgCz + 30);
  const pgTerraInlay = new THREE.Mesh(
    new THREE.CircleGeometry(170, 22),
    new THREE.MeshStandardMaterial({ color: '#b86246', roughness: 0.88 }),
  );
  pgTerraInlay.rotation.x = -Math.PI / 2;
  pgTerraInlay.position.set(pgCx - 280, 0.25, pgCz - 20);
  group.add(pgGoldInlay, pgTerraInlay);

  // Iconic Giant Swiss-Cheese Climbing Walls (photo-1.jpg left side!)
  const cheeseMat = new THREE.MeshStandardMaterial({ color: '#e8b930', roughness: 0.58 });
  const cheeseHoleMat = new THREE.MeshStandardMaterial({ color: '#8f6510', roughness: 0.8 });
  for (const [cx, cz, rot] of [
    [pg.x + 220, pgCz - 60, 0.28],
    [pg.x + 350, pgCz + 80, -0.35],
    [pg.x + 470, pgCz - 90, 0.15],
  ] as Array<[number, number, number]>) {
    const cw = new THREE.Group();
    cw.position.set(cx, 0, cz);
    cw.rotation.y = rot;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(64, 34, 8), cheeseMat);
    slab.position.y = 17;
    slab.castShadow = true;
    cw.add(slab);
    for (const [hx, hy, hr] of [
      [-18, 22, 5.2],
      [6, 13, 6.2],
      [20, 25, 4.4],
    ]) {
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 9.2, 10), cheeseHoleMat);
      hole.rotation.x = Math.PI / 2;
      hole.position.set(hx, hy, 0);
      cw.add(hole);
    }
    group.add(cw);
  }

  // Football-inspired monkey bars & arched climbing frames (photo-1.jpg bottom right!)
  for (let i = 0; i < 4; i++) {
    const ax = pgCx + 110 + i * 74;
    const az = pgCz + 160;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(24, 2.2, 8, 16, Math.PI), goldMat);
    arch.position.set(ax, 2, az);
    arch.rotation.y = i % 2 === 0 ? 0.25 : -0.25;
    arch.castShadow = true;
    group.add(arch);
  }

  // PLAYGROUND SPEED SLIDE TOWER (Interactive POI at 1960, 2280!)
  const slideTower = new THREE.Group();
  slideTower.position.set(1960, 0, 2200);
  const deckH = 44;
  for (const sx of [-22, 22]) {
    for (const sz of [-22, 22]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, deckH + 22, 8), greenMat);
      leg.position.set(sx, (deckH + 22) * 0.5, sz);
      leg.castShadow = true;
      slideTower.add(leg);
    }
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(52, 4, 52), goldMat);
  deck.position.y = deckH;
  deck.castShadow = true;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(42, 18, 4), greenMat);
  canopy.rotation.y = Math.PI / 4;
  canopy.position.y = deckH + 30;
  canopy.castShadow = true;
  // Climb stairs on back (-Z)
  for (let st = 0; st < 8; st++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(20, 2.5, 6), darkIronMat);
    step.position.set(0, 4 + st * 5.2, -26 - (7 - st) * 5.5);
    slideTower.add(step);
  }
  // Sweeping Speed Slide Chute descending south (+Z) straight to the POI pad!
  const chuteMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    roughness: 0.22,
    metalness: 0.18,
  });
  const chute = new THREE.Mesh(new THREE.BoxGeometry(18, 3.5, 96), chuteMat);
  chute.position.set(0, deckH * 0.52, 60);
  chute.rotation.x = 0.48;
  chute.castShadow = true;
  for (const railSide of [-9.5, 9.5]) {
    const sideRail = new THREE.Mesh(new THREE.BoxGeometry(2.4, 8, 96), greenMat);
    sideRail.position.set(railSide, deckH * 0.52 + 3.2, 60);
    sideRail.rotation.x = 0.48;
    slideTower.add(sideRail);
  }
  const slideLanding = new THREE.Mesh(
    new THREE.PlaneGeometry(54, 54),
    new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 }),
  );
  slideLanding.rotation.x = -Math.PI / 2;
  slideLanding.position.set(0, 0.35, 112);
  slideTower.add(deck, canopy, chute, slideLanding);
  group.add(slideTower);

  // 40-Yard Dash Timed Turf Track (photo-1.jpg right edge!)
  const dt = T.dashTrackRect;
  const dashMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(dt.w, dt.h),
    new THREE.MeshStandardMaterial({ map: makeDashTrackTexture(), roughness: 0.86 }),
  );
  dashMesh.rotation.x = -Math.PI / 2;
  dashMesh.position.set(dt.x + dt.w * 0.5, 0.24, dt.y + dt.h * 0.5);
  group.add(dashMesh);
  // Start & Finish timing gates
  for (const gz of [dt.y + 20, dt.y + dt.h - 20]) {
    const gL = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 28, 8), darkIronMat);
    gL.position.set(dt.x + 8, 14, gz);
    const gR = gL.clone();
    gR.position.x = dt.x + dt.w - 8;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(dt.w, 6, 4), greenMat);
    bar.position.set(dt.x + dt.w * 0.5, 28, gz);
    group.add(gL, gR, bar);
  }

  // ============================================================================
  // 4. HY-VEE PLAZA ICE SKATING RINK, GIANT GOLDEN HOLIDAY TREE & WINTER LIGHTS (photo-2.jpg!)
  // ============================================================================
  const ir = T.iceRinkRect;
  const irCx = ir.x + ir.w * 0.5;
  const irCz = ir.y + ir.h * 0.5;
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: '#e0f2fe',
    map: makeIceTexture(),
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.85,
  });

  // Main ice skating oval pond + curb border
  const icePond = new THREE.Mesh(new THREE.CylinderGeometry(310, 310, 0.8, 36), iceMat);
  icePond.scale.set(1.06, 1, 1.04);
  icePond.position.set(irCx, 0.42, irCz);
  icePond.receiveShadow = true;
  group.add(icePond);

  // Curved black metal perimeter rink handrails (photo-2.jpg!)
  const railSegs = 28;
  for (let i = 0; i < railSegs; i++) {
    const a0 = (i / railSegs) * Math.PI * 2;
    const a1 = ((i + 1) / railSegs) * Math.PI * 2;
    // Leave clean skate-entry gate gap on the south side near Admissions!
    if (a0 > 1.35 && a0 < 1.82) continue;
    const x0 = irCx + Math.cos(a0) * 332;
    const z0 = irCz + Math.sin(a0) * 326;
    const x1 = irCx + Math.cos(a1) * 332;
    const z1 = irCz + Math.sin(a1) * 326;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 10, 6), darkIronMat);
    post.position.set(x0, 5, z0);
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(segLen, 1.2, 1.2), darkIronMat);
    bar.position.set((x0 + x1) * 0.5, 9.6, (z0 + z1) * 0.5);
    bar.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    group.add(post, bar);
  }

  // Snowy Center Island + Giant Sparkling Golden-Lit Holiday Pine Tree (photo-2.jpg!)
  const island = new THREE.Mesh(new THREE.CylinderGeometry(74, 80, 4, 20), snowMat);
  island.position.set(irCx - 90, 2, irCz - 40);
  island.receiveShadow = true;
  group.add(island);

  const treeGroup = new THREE.Group();
  treeGroup.position.set(irCx - 90, 4, irCz - 40);
  const pineTrunk = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 18, 8), darkWoodMat);
  pineTrunk.position.y = 9;
  treeGroup.add(pineTrunk);
  const goldGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fde047').multiplyScalar(1.9),
  });
  twinkleLights.push(goldGlowMat);
  const warmWhiteGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fffbeb').multiplyScalar(1.85),
  });
  twinkleLights.push(warmWhiteGlowMat);
  const pineLeafMat = new THREE.MeshStandardMaterial({
    color: '#184e2e',
    emissive: '#f59e0b',
    emissiveIntensity: 0.36,
    roughness: 0.72,
  });
  for (let tier = 0; tier < 5; tier++) {
    const r = 42 - tier * 7.5;
    const h = 24 - tier * 2;
    const ty = 20 + tier * 14.5;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), pineLeafMat);
    cone.position.y = ty;
    cone.castShadow = true;
    treeGroup.add(cone);
    // Sparkling golden light rings wrapping the tree
    for (let li = 0; li < 10; li++) {
      const la = (li / 10) * Math.PI * 2 + tier * 0.5;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(1.9, 6, 5),
        li % 2 === 0 ? goldGlowMat : warmWhiteGlowMat,
      );
      bulb.position.set(Math.cos(la) * (r * 0.78), ty - h * 0.18, Math.sin(la) * (r * 0.78));
      treeGroup.add(bulb);
    }
  }
  const starTop = new THREE.Mesh(new THREE.OctahedronGeometry(6.5, 0), goldGlowMat);
  starTop.position.y = 94;
  treeGroup.add(starTop);
  group.add(treeGroup);

  // Illuminated White-Lit Winter Trees lining Hy-Vee Plaza (photo-2.jpg!)
  for (let ti = 0; ti < 7; ti++) {
    const tx = irCx - 290 + ti * 102;
    const tz = ir.y - 26;
    const litTree = new THREE.Group();
    litTree.position.set(tx, 0, tz);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.4, 18, 6), darkWoodMat);
    tr.position.y = 9;
    litTree.add(tr);
    for (let b = 0; b < 5; b++) {
      const ba = (b / 5) * Math.PI * 2;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.5, 22, 6), warmWhiteGlowMat);
      br.position.set(Math.cos(ba) * 6, 24, Math.sin(ba) * 6);
      br.rotation.z = -Math.cos(ba) * 0.45;
      br.rotation.x = Math.sin(ba) * 0.45;
      litTree.add(br);
    }
    group.add(litTree);
  }

  // 6 Animated 3D Ice Skaters smoothly gliding around the rink!
  const skaterCoats = ['#dc2626', '#15803d', '#2563eb', '#eab308', '#9333ea', '#0ea5e9'];
  for (let si = 0; si < 6; si++) {
    const sk = new THREE.Group();
    const coat = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 4.4, 11.5, 8),
      new THREE.MeshStandardMaterial({ color: skaterCoats[si], roughness: 0.7 }),
    );
    coat.position.y = 11.5;
    coat.castShadow = true;
    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 6.2, 3.2),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 }),
    );
    legs.position.y = 3.2;
    const hd = new THREE.Mesh(
      new THREE.SphereGeometry(2.7, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#f1c29b', roughness: 0.6 }),
    );
    hd.position.y = 19.6;
    const beanie = new THREE.Mesh(
      new THREE.SphereGeometry(2.9, 8, 6),
      new THREE.MeshStandardMaterial({ color: si % 2 === 0 ? '#facc15' : '#14532d', roughness: 0.8 }),
    );
    beanie.scale.set(1, 0.7, 1);
    beanie.position.y = 21.4;
    sk.add(coat, legs, hd, beanie);
    group.add(sk);
    skaters.push({
      root: sk,
      centerX: irCx + 36,
      centerZ: irCz + 16,
      radiusX: 145 + (si % 3) * 44,
      radiusZ: 140 + ((si + 1) % 3) * 42,
      phase: (si / 6) * Math.PI * 2,
      speed: 0.34 + (si % 3) * 0.08,
    });
  }

  // Brick Admissions & Skate Rental Hut + Leinenkugel's Beer Garden Fire Pits
  const adm = T.admissionsRect;
  const admCx = adm.x + adm.w * 0.5;
  const admCz = adm.y + adm.h * 0.5;
  const admBody = new THREE.Mesh(new THREE.BoxGeometry(adm.w, 36, adm.h), brickMat);
  admBody.position.set(admCx, 18, admCz);
  admBody.castShadow = true;
  const admRoof = new THREE.Mesh(new THREE.BoxGeometry(adm.w + 14, 5, adm.h + 14), darkIronMat);
  admRoof.position.set(admCx, 38, admCz);
  const admSignTex = makeSignTexture('#1e293b', '#38bdf8', 'SKATE & TUBE RENTALS', 'HY-VEE PLAZA ADMISSIONS');
  const admSign = new THREE.Mesh(
    new THREE.PlaneGeometry(148, 30),
    new THREE.MeshBasicMaterial({ map: admSignTex }),
  );
  admSign.position.set(admCx, 27, admCz - adm.h * 0.5 - 1.2);
  admSign.rotation.y = Math.PI;
  group.add(admBody, admRoof, admSign);

  // Warm Glowing Fire Pits beside the rink
  const fireGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fb923c').multiplyScalar(2.1) });
  for (const [fx, fz] of [
    [irCx + 360, irCz - 120],
    [irCx + 360, irCz + 80],
    [1860, 3240],
  ]) {
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(11, 13, 6, 12), limestoneMat);
    pit.position.set(fx, 3, fz);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(6, 11, 7), fireGlowMat);
    flame.position.set(fx, 10, fz);
    group.add(pit, flame);
  }

  // ============================================================================
  // 5. ARIENS HILL — ICONIC 46-FT SNOW TUBING HILL & `46 BELOW` WARMING LODGE (photo-3.jpg!)
  // ============================================================================
  const ah = T.ariensHillRect;
  const ahCx = ah.x + ah.w * 0.5;
  const hillTopY = 128;
  const hillTopZ = ah.y + 135;
  const hillBotZ = ah.y + 625;
  const slopeRun = hillBotZ - hillTopZ; // 490 units long!

  // Architectural dark-wood & glass `46 Below` warming lodge tucked right beneath the curved hill!
  const lodgeW = 360;
  const lodgeD = 260;
  const lodge = new THREE.Mesh(new THREE.BoxGeometry(lodgeW, hillTopY - 8, lodgeD), darkWoodMat);
  lodge.position.set(ahCx - 45, (hillTopY - 8) * 0.5, ah.y + 145);
  lodge.castShadow = true;
  lodge.receiveShadow = true;
  const lodgeGlassE = new THREE.Mesh(new THREE.BoxGeometry(4, 52, 165), glassMat);
  lodgeGlassE.position.set(ahCx - 45 + lodgeW * 0.5 + 1, 56, ah.y + 145);
  const lodgeGlassW = lodgeGlassE.clone();
  lodgeGlassW.position.x = ahCx - 45 - lodgeW * 0.5 - 1;
  group.add(lodge, lodgeGlassE, lodgeGlassW);

  // Iconic Limestone Summit Box + Bold Black-and-White "ARIENS HILL" Sign crowning the top (photo-3.jpg!)
  const summitBox = new THREE.Mesh(new THREE.BoxGeometry(220, 34, 96), limestoneMat);
  summitBox.position.set(ahCx - 45, hillTopY + 15, hillTopZ - 26);
  summitBox.castShadow = true;
  const ariensSignTex = makeSignTexture('#0f172a', '#f8fafc', '⚙ ARIENS | HILL', '46-FT TUBING • 46 BELOW LODGE', '#ffffff', '#e2e8f0');
  const ariensSignBox = new THREE.Mesh(new THREE.BoxGeometry(210, 44, 18), darkIronMat);
  ariensSignBox.position.set(ahCx - 45, hillTopY + 52, hillTopZ - 14);
  const ariensSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(204, 40),
    new THREE.MeshBasicMaterial({ map: ariensSignTex }),
  );
  ariensSignFace.position.set(ahCx - 45, hillTopY + 52, hillTopZ - 4.5);
  const ariensSignBack = ariensSignFace.clone();
  ariensSignBack.rotation.y = Math.PI;
  ariensSignBack.position.z = hillTopZ - 23.5;
  group.add(summitBox, ariensSignBox, ariensSignFace, ariensSignBack);

  // Sweeping Curved Snow-Covered 3-Lane Tubing Slope (smooth parabolic profile from summit down to plaza!)
  const slopeW = 320;
  const slopeSteps = 12;
  const laneDividerMat = new THREE.MeshStandardMaterial({ color: '#dbeafe', roughness: 0.8 });
  const netMat = new THREE.MeshStandardMaterial({
    color: '#0f172a',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
  });

  const hillHeightAt = (t: number): number => {
    // Smooth architectural swoop matching photo-3.jpg!
    return hillTopY * Math.pow(1 - t, 1.55);
  };

  for (let i = 0; i < slopeSteps; i++) {
    const t0 = i / slopeSteps;
    const t1 = (i + 1) / slopeSteps;
    const z0 = hillTopZ + t0 * slopeRun;
    const z1 = hillTopZ + t1 * slopeRun;
    const y0 = hillHeightAt(t0);
    const y1 = hillHeightAt(t1);
    const segLen = Math.hypot(z1 - z0, y0 - y1) + 4;
    const ang = Math.atan2(y0 - y1, z1 - z0);
    const midZ = (z0 + z1) * 0.5;
    const midY = (y0 + y1) * 0.5;

    // Snow deck slab
    const snowSlab = new THREE.Mesh(new THREE.BoxGeometry(slopeW, 12, segLen), snowMat);
    snowSlab.position.set(ahCx - 45, midY - 4, midZ);
    snowSlab.rotation.x = ang;
    snowSlab.castShadow = true;
    snowSlab.receiveShadow = true;
    group.add(snowSlab);

    // Side dark-wood structural support wall under the snow hill
    if (midY > 14) {
      const sideSupport = new THREE.Mesh(new THREE.BoxGeometry(slopeW - 14, midY - 4, z1 - z0 + 2), darkWoodMat);
      sideSupport.position.set(ahCx - 45, (midY - 4) * 0.5, midZ);
      group.add(sideSupport);
    }

    // 2 raised snow berms dividing the 3 tubing lanes
    for (const dx of [-slopeW * 0.17, slopeW * 0.17]) {
      const berm = new THREE.Mesh(new THREE.BoxGeometry(10, 5.5, segLen), laneDividerMat);
      berm.position.set(ahCx - 45 + dx, midY + 3.2, midZ);
      berm.rotation.x = ang;
      group.add(berm);
    }

    // Black safety netting on left & right hill edges
    for (const side of [-1, 1]) {
      const net = new THREE.Mesh(new THREE.PlaneGeometry(segLen, 14), netMat);
      net.rotation.y = Math.PI / 2;
      net.position.set(ahCx - 45 + side * (slopeW * 0.5 + 1), midY + 9, midZ);
      group.add(net);
    }
  }

  // Snowy landing apron at bottom of Ariens Hill
  const snowApron = new THREE.Mesh(new THREE.PlaneGeometry(slopeW + 70, 170), snowMat);
  snowApron.rotation.x = -Math.PI / 2;
  snowApron.position.set(ahCx - 45, 0.28, hillBotZ + 65);
  snowApron.receiveShadow = true;
  group.add(snowApron);

  // Wooden climb staircase hugging the east side of Ariens Hill (photo-3.jpg!)
  for (let st = 0; st < 18; st++) {
    const t = st / 18;
    const sz = hillTopZ + t * slopeRun;
    const sy = hillHeightAt(t) + 2;
    const tread = new THREE.Mesh(new THREE.BoxGeometry(30, 3, 28), darkIronMat);
    tread.position.set(ahCx - 45 + slopeW * 0.5 + 20, sy, sz);
    group.add(tread);
  }

  // 3 Animated Bright Yellow Snow Tubes with Riders zooming down Ariens Hill!
  const tubeMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 });
  const tubeLaneOffsets = [-slopeW * 0.33, 0, slopeW * 0.33];
  tubeLaneOffsets.forEach((lx, idx) => {
    const tGrp = new THREE.Group();
    const donut = new THREE.Mesh(new THREE.TorusGeometry(9.5, 4.2, 8, 16), tubeMat);
    donut.rotation.x = Math.PI / 2;
    donut.position.y = 4.2;
    donut.castShadow = true;
    const riderBody = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 4.0, 9.5, 8),
      new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? '#15803d' : '#dc2626', roughness: 0.7 }),
    );
    riderBody.position.set(0, 10, -1);
    const riderHead = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#f1c29b', roughness: 0.6 }),
    );
    riderHead.position.set(0, 17, -1);
    tGrp.add(donut, riderBody, riderHead);
    group.add(tGrp);
    tubers.push({
      root: tGrp,
      laneX: ahCx - 45 + lx,
      startZ: hillTopZ + 12,
      endZ: hillBotZ + 115,
      topY: hillTopY,
      phase: idx * 0.33,
      speed: 0.21 + idx * 0.025,
    });
  });

  // ============================================================================
  // 6. PERIMETER GREEN & GOLD GAME-DAY NEIGHBORHOOD HOUSES, LAWN CARS & BEER CHAIR GUYS!
  // ============================================================================
  const lawnCarColors = [
    '#15803d',
    '#b91c1c',
    '#1d4ed8',
    '#eab308',
    '#334155',
    '#e2e8f0',
    '#7c2d12',
    '#0f766e',
  ];
  const parkingSignMats: Record<20 | 25 | 30, THREE.MeshBasicMaterial> = {
    20: new THREE.MeshBasicMaterial({ map: makeLawnParkingSignTexture(20), side: THREE.DoubleSide }),
    25: new THREE.MeshBasicMaterial({ map: makeLawnParkingSignTexture(25), side: THREE.DoubleSide }),
    30: new THREE.MeshBasicMaterial({ map: makeLawnParkingSignTexture(30), side: THREE.DoubleSide }),
  };
  const yardLawnMat = new THREE.MeshStandardMaterial({
    color: '#5a9464',
    map: textures.grassMap,
    roughness: 0.92,
  });
  const yardDriveMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.84 });
  const yardFenceMat = new THREE.MeshStandardMaterial({ color: '#8a6f54', roughness: 0.88 });
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.6, roughness: 0.35 });

  for (const hm of LAMBEAU_NEIGHBORHOOD_HOMES) {
    const lotRotY =
      hm.facing === 'north'
        ? Math.PI
        : hm.facing === 'east'
          ? Math.PI / 2
          : hm.facing === 'west'
            ? -Math.PI / 2
            : 0;
    const lotW = hm.facing === 'east' || hm.facing === 'west' ? hm.h : hm.w;
    const lotD = hm.facing === 'east' || hm.facing === 'west' ? hm.w : hm.h;

    const homeRoot = new THREE.Group();
    homeRoot.position.set(hm.x, 0, hm.y);

    // Oriented lot container (+Z = street front)
    const lot = new THREE.Group();
    lot.rotation.y = lotRotY;

    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(lotW + 38, lotD + 56), yardLawnMat);
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, 0.16, 4);
    lawn.receiveShadow = true;
    lot.add(lawn);

    // Clone Packers Green & Gold Wisconsin Blender home (with attached or detached garage!)
    const glbHouse = assets?.cloneHouse(hm.variantIndex, lotW, lotD, hm.facing, {
      seed: hm.seed,
      preferWisconsin: true,
      packersTheme: true,
      wearLevel: hm.seed % 9 === 0 ? 0.45 : 0,
    });

    let driveX = lotW * 0.28;
    let driveFrontZ = lotD * 0.28;
    if (glbHouse) {
      if (typeof glbHouse.userData.garageX === 'number') driveX = glbHouse.userData.garageX;
      if (typeof glbHouse.userData.garageFrontZ === 'number') driveFrontZ = glbHouse.userData.garageFrontZ;
      homeRoot.add(glbHouse);
    } else {
      const fb = new THREE.Mesh(
        new THREE.BoxGeometry(lotW * 0.78, 44, lotD * 0.7),
        hm.seed % 2 === 0 ? greenMat : goldMat,
      );
      fb.position.y = 22;
      lot.add(fb);
    }

    // Concrete Driveway extending straight to attached or detached garage
    const curbZ = lotD * 0.5 + 26;
    const driveLen = Math.max(26, curbZ - driveFrontZ + 4);
    const drive = new THREE.Mesh(new THREE.PlaneGeometry(28, driveLen), yardDriveMat);
    drive.rotation.x = -Math.PI / 2;
    drive.position.set(driveX, 0.24, (curbZ + driveFrontZ) * 0.5 - 1);
    lot.add(drive);

    // Backyard wooden fence
    const backFence = new THREE.Mesh(new THREE.BoxGeometry(lotW + 24, 6.8, 1.8), yardFenceMat);
    backFence.position.set(0, 3.4, -(lotD * 0.5 + 18));
    lot.add(backFence);

    // Front-porch waving Green & Gold Game-Day Flag!
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 16, 6), flagPoleMat);
    pole.position.set(-lotW * 0.22, 17, lotD * 0.34);
    pole.rotation.x = 0.55;
    const flagMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(11, 7),
      new THREE.MeshStandardMaterial({
        color: hm.seed % 2 === 0 ? '#facc15' : '#15803d',
        side: THREE.DoubleSide,
        roughness: 0.65,
      }),
    );
    flagMesh.position.set(-lotW * 0.22, 22, lotD * 0.34 + 5.5);
    lot.add(pole, flagMesh);
    flags.push({ mesh: flagMesh, phase: (hm.seed % 100) * 0.1 });

    // Game-day cars parked right on the front grass lawn!
    if (hm.lawnCarCount >= 1) {
      const c1 = buildStaticLawnCar(
        lawnCarColors[hm.seed % lawnCarColors.length],
        hm.seed % 3 === 0,
        wheelMat,
        glassMat,
      );
      c1.position.set(-lotW * 0.24, 0.2, lotD * 0.5 + 6);
      c1.rotation.y = Math.PI * 0.5 + ((hm.seed % 5) - 2) * 0.08;
      lot.add(c1);
    }
    if (hm.lawnCarCount >= 2) {
      const c2 = buildStaticLawnCar(
        lawnCarColors[(hm.seed + 3) % lawnCarColors.length],
        (hm.seed + 1) % 3 === 0,
        wheelMat,
        glassMat,
      );
      c2.position.set(-lotW * 0.54, 0.2, lotD * 0.42);
      c2.rotation.y = Math.PI * 0.5 + 0.12;
      lot.add(c2);
    }

    // Hand-painted "$20 / $25 / $30 PARKING" yard sign staked right near the curb!
    if (hm.hasParkingSign) {
      const stake = new THREE.Mesh(new THREE.BoxGeometry(0.9, 9, 0.9), darkWoodMat);
      stake.position.set(-lotW * 0.04, 4.5, curbZ - 4);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(13, 8.2), parkingSignMats[hm.parkingPrice]);
      board.position.set(-lotW * 0.04, 10.5, curbZ - 3.4);
      lot.add(stake, board);
    }

    // Guy sitting in a folding lawn chair in his driveway beside a cooler drinking a cold beer!
    if (hm.hasDrivewayBeerGuy) {
      const guy = buildDrivewayBeerChairGuy(hm.seed);
      guy.group.position.set(driveX - 4, 0.25, curbZ - 16);
      guy.group.rotation.y = ((hm.seed % 5) - 2) * 0.14;
      lot.add(guy.group);
      beerChairGuys.push({
        rightArm: guy.rightArm,
        head: guy.head,
        phase: hm.variantIndex * 1.13,
      });
    }

    homeRoot.add(lot);
    group.add(homeRoot);
  }

  return { group, skaters, tubers, beerChairGuys, flags, twinkleLights };
}
