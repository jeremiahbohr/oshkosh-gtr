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
    crestFrac?: number;
  }>;
  crowdVisitors: Array<{
    root: THREE.Group;
    phase: number;
    baseY: number;
    bobAmp: number;
    swayAmp: number;
    baseRotY: number;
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
  const crowdVisitors: TitletownRig['crowdVisitors'] = [];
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
  const warmPaverMat = new THREE.MeshStandardMaterial({
    color: '#c9bfb0',
    map: textures.sidewalkMap,
    roughness: 0.84,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#3b2b23', roughness: 0.78 });
  const cedarMat = new THREE.MeshStandardMaterial({ color: '#9c683d', roughness: 0.72 });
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
    emissiveIntensity: 0.28,
    roughness: 0.12,
    metalness: 0.18,
    clearcoat: 0.9,
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.66 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });

  const goldGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fde047').multiplyScalar(1.95),
  });
  twinkleLights.push(goldGlowMat);
  const warmWhiteGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fffbeb').multiplyScalar(1.9),
  });
  twinkleLights.push(warmWhiteGlowMat);
  const fireGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fb923c').multiplyScalar(2.15),
  });
  twinkleLights.push(fireGlowMat);

  // ============================================================================
  // 1. COMPACT, COZY TITLETOWN DISTRICT PAVED PLAZA & RIDGE ROAD MONUMENT
  // ============================================================================
  const ttBase = new THREE.Mesh(
    new THREE.PlaneGeometry(T.maxX - T.minX, T.maxY - T.minY),
    new THREE.MeshStandardMaterial({ color: '#2b5e36', map: textures.grassMap, roughness: 0.9 }),
  );
  ttBase.rotation.x = -Math.PI / 2;
  ttBase.position.set((T.minX + T.maxX) * 0.5, 0.06, (T.minY + T.maxY) * 0.5);
  ttBase.receiveShadow = true;
  group.add(ttBase);

  // Warm stone Hy-Vee Plaza & Beer Garden pedestrian square wrapping Ariens Hill, Ice Rink, Admissions & Hinterland
  const southPlaza = new THREE.Mesh(new THREE.PlaneGeometry(1310, 1120), plazaStoneMat);
  southPlaza.rotation.x = -Math.PI / 2;
  southPlaza.position.set(2530, 0.14, 3010);
  southPlaza.receiveShadow = true;
  group.add(southPlaza);

  // Cozy Ridge Road promenade spine connecting Lodge Kohler, 40-Yd Dash, Titletown Sign, Hy-Vee Plaza & Hinterland
  const spineWalk = new THREE.Mesh(new THREE.PlaneGeometry(250, 2400), warmPaverMat);
  spineWalk.rotation.x = -Math.PI / 2;
  spineWalk.position.set(3065, 0.13, 2350);
  spineWalk.receiveShadow = true;
  group.add(spineWalk);

  // Cross-promenade walk linking Play 60 Playground, Football Field & Ridge Road
  const midWalk = new THREE.Mesh(new THREE.PlaneGeometry(1290, 96), warmPaverMat);
  midWalk.rotation.x = -Math.PI / 2;
  midWalk.position.set(2530, 0.15, 2445);
  midWalk.receiveShadow = true;
  group.add(midWalk);

  // Iconic "TITLETOWN" Monument Sign facing Ridge Road & Lambeau West Gate!
  const ttSignTex = makeSignTexture('#14532d', '#facc15', 'TITLETOWN', 'PLAYGROUND • ICE RINK • ARIENS HILL');
  const monBase = new THREE.Mesh(new THREE.BoxGeometry(26, 12, 148), limestoneMat);
  monBase.position.set(3176, 6, 2540);
  monBase.castShadow = true;
  const monBoard = new THREE.Mesh(new THREE.BoxGeometry(10, 36, 140), greenMat);
  monBoard.position.set(3176, 30, 2540);
  monBoard.castShadow = true;
  const monFaceE = new THREE.Mesh(
    new THREE.PlaneGeometry(134, 32),
    new THREE.MeshBasicMaterial({ map: ttSignTex }),
  );
  monFaceE.rotation.y = Math.PI / 2;
  monFaceE.position.set(3181.6, 30, 2540);
  const monFaceW = monFaceE.clone();
  monFaceW.rotation.y = -Math.PI / 2;
  monFaceW.position.x = 3170.4;
  group.add(monBase, monBoard, monFaceE, monFaceW);

  // ============================================================================
  // 2. COMMUNITY FOOTBALL FIELD + BLENDER TITLETOWNHOMES + LODGE KOHLER + HINTERLAND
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
  for (const gx of [ff.x + 24, ff.x + ff.w - 24]) {
    const gz = ff.y + ff.h * 0.5;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.7, 20, 8), goldMat);
    post.position.set(gx, 10, gz);
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 42, 8), goldMat);
    cross.rotation.x = Math.PI / 2;
    cross.position.set(gx, 20, gz);
    const upL = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 34, 8), goldMat);
    upL.position.set(gx, 37, gz - 21);
    const upR = upL.clone();
    upR.position.z = gz + 21;
    group.add(post, cross, upL, upR);
  }

  // Blender 4.0 Contemporary 3-Story TitletownHomes Row overlooking Football Field!
  const th = T.townhomesRect;
  const thCx = th.x + th.w * 0.5;
  const thCz = th.y + th.h * 0.5;
  const thGlb = assets?.cloneTitletownAsset('titletown_townhomes', th.w, th.h, 106, 0);
  if (thGlb) {
    thGlb.position.set(thCx, 0, thCz);
    group.add(thGlb);
  } else {
    const fallbackTh = new THREE.Mesh(new THREE.BoxGeometry(th.w, 82, th.h), limestoneMat);
    fallbackTh.position.set(thCx, 41, thCz);
    group.add(fallbackTh);
  }

  // Blender 4.0 Lodge Kohler Boutique Hotel (NE Titletown corner facing Lambeau Field!)
  const lk = T.lodgeKohlerRect;
  const lkCx = lk.x + lk.w * 0.5;
  const lkCz = lk.y + lk.h * 0.5;
  const lkH = 164;
  const lkGlb = assets?.cloneTitletownAsset('titletown_lodge_kohler', lk.w, lk.h, lkH, 0);
  if (lkGlb) {
    lkGlb.position.set(lkCx, 0, lkCz);
    group.add(lkGlb);
  } else {
    const fallbackLk = new THREE.Mesh(new THREE.BoxGeometry(lk.w, lkH, lk.h), limestoneMat);
    fallbackLk.position.set(lkCx, lkH * 0.5, lkCz);
    group.add(fallbackLk);
  }
  // Crisp LODGE KOHLER architectural sign facing Ridge Road & Lambeau
  const lkSignTex = makeSignTexture('#1e293b', '#facc15', 'LODGE KOHLER', 'TITLETOWN BOUTIQUE HOTEL');
  const lkSign = new THREE.Mesh(
    new THREE.PlaneGeometry(150, 34),
    new THREE.MeshBasicMaterial({ map: lkSignTex }),
  );
  lkSign.rotation.y = Math.PI / 2;
  lkSign.position.set(lkCx + lk.w * 0.44 + 4, lkH * 0.82, lkCz);
  group.add(lkSign);

  // Blender 4.0 Hinterland Craft Brewery & Taproom (SE Titletown corner beside Hy-Vee Plaza!)
  const hb = T.hinterlandRect;
  const hbCx = hb.x + hb.w * 0.5;
  const hbCz = hb.y + hb.h * 0.5;
  const hbH = 114;
  const hbGlb = assets?.cloneTitletownAsset('titletown_hinterland', hb.w, hb.h, hbH, 0);
  if (hbGlb) {
    hbGlb.position.set(hbCx, 0, hbCz);
    group.add(hbGlb);
  } else {
    const fallbackHb = new THREE.Mesh(new THREE.BoxGeometry(hb.w, hbH, hb.h), brickMat);
    fallbackHb.position.set(hbCx, hbH * 0.5, hbCz);
    group.add(fallbackHb);
  }
  const hbSignTex = makeSignTexture('#291d18', '#f59e0b', 'HINTERLAND', 'CRAFT BREWERY • WOOD-FIRED GRILL');
  const hbSignE = new THREE.Mesh(
    new THREE.PlaneGeometry(148, 34),
    new THREE.MeshBasicMaterial({ map: hbSignTex }),
  );
  hbSignE.rotation.y = Math.PI / 2;
  hbSignE.position.set(hbCx + hb.w * 0.49 + 2, hbH * 0.62, hbCz);
  const hbSignW = hbSignE.clone();
  hbSignW.rotation.y = -Math.PI / 2;
  hbSignW.position.x = hbCx - hb.w * 0.49 - 2;
  group.add(hbSignE, hbSignW);

  // ============================================================================
  // 3. BLENDER 4.0 PLAY 60 PLAYGROUND, S-CURVE SPEED SLIDE TOWER & 40-YARD DASH
  // ============================================================================
  const pg = T.playgroundRect;
  const pgCx = pg.x + pg.w * 0.5;
  const pgCz = pg.y + pg.h * 0.5;

  // Cushioned Green, Gold & Terracotta Playground Turf Surfacing
  const pgPadGreen = new THREE.Mesh(
    new THREE.PlaneGeometry(pg.w, pg.h),
    new THREE.MeshStandardMaterial({ color: '#378259', roughness: 0.88 }),
  );
  pgPadGreen.rotation.x = -Math.PI / 2;
  pgPadGreen.position.set(pgCx, 0.2, pgCz);
  pgPadGreen.receiveShadow = true;
  group.add(pgPadGreen);

  const pgGoldInlay = new THREE.Mesh(
    new THREE.PlaneGeometry(290, 260),
    new THREE.MeshStandardMaterial({ color: '#e2b636', roughness: 0.86 }),
  );
  pgGoldInlay.rotation.x = -Math.PI / 2;
  pgGoldInlay.position.set(pgCx + 175, 0.25, pgCz + 12);
  const pgTerraInlay = new THREE.Mesh(
    new THREE.CircleGeometry(142, 22),
    new THREE.MeshStandardMaterial({ color: '#b56045', roughness: 0.88 }),
  );
  pgTerraInlay.rotation.x = -Math.PI / 2;
  pgTerraInlay.position.set(pgCx - 210, 0.25, pgCz - 10);
  group.add(pgGoldInlay, pgTerraInlay);

  // Mount Sculpted Blender 4.0 Play 60 Playground (Speed Slide Tower + S-Curve Chute + Swiss Cheese + Football Arches)
  const pgGlb = assets?.cloneTitletownAsset('titletown_playground', 690, 515, 118, 0);
  if (pgGlb) {
    pgGlb.position.set(pgCx, 0.24, pgCz - 14);
    group.add(pgGlb);
  } else {
    const fallbackPg = new THREE.Mesh(new THREE.BoxGeometry(120, 68, 120), goldMat);
    fallbackPg.position.set(pgCx, 34, pgCz);
    group.add(fallbackPg);
  }
  // Crisp Play 60 Speed Slide landing mat right at the POI (2300, 2320)
  const slideLanding = new THREE.Mesh(
    new THREE.PlaneGeometry(62, 54),
    new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 }),
  );
  slideLanding.rotation.x = -Math.PI / 2;
  slideLanding.position.set(2300, 0.29, 2320);
  group.add(slideLanding);

  // 40-Yard Dash Timed Turf Track tucked snugly between Playground & Ridge Road Promenade!
  const dt = T.dashTrackRect;
  const dashMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(dt.w, dt.h),
    new THREE.MeshStandardMaterial({ map: makeDashTrackTexture(), roughness: 0.86 }),
  );
  dashMesh.rotation.x = -Math.PI / 2;
  dashMesh.position.set(dt.x + dt.w * 0.5, 0.24, dt.y + dt.h * 0.5);
  group.add(dashMesh);
  for (const gz of [dt.y + 18, dt.y + dt.h - 18]) {
    const gL = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.0, 26, 8), darkIronMat);
    gL.position.set(dt.x + 8, 13, gz);
    const gR = gL.clone();
    gR.position.x = dt.x + dt.w - 8;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(dt.w, 5.5, 4), greenMat);
    bar.position.set(dt.x + dt.w * 0.5, 26, gz);
    group.add(gL, gR, bar);
  }

  // ============================================================================
  // 4. COZY HY-VEE PLAZA ICE SKATING RINK, GIANT GOLDEN TREE & BLENDER PAVILION/BEER GARDEN
  // ============================================================================
  const ir = T.iceRinkRect;
  const irCx = ir.x + ir.w * 0.5; // 2650
  const irCz = ir.y + ir.h * 0.5; // 2770
  const rinkR = T.iceRinkRadius; // 215 (compact & intimate!)
  const iceMat = new THREE.MeshPhysicalMaterial({
    color: '#e0f2fe',
    map: makeIceTexture(),
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    envMapIntensity: 1.9,
  });

  // Low limestone curb rim + glossy reflective ice pond
  const rinkCurb = new THREE.Mesh(new THREE.CylinderGeometry(rinkR + 12, rinkR + 14, 1.4, 36), limestoneMat);
  rinkCurb.scale.set(1.04, 1, 1.02);
  rinkCurb.position.set(irCx, 0.25, irCz);
  rinkCurb.receiveShadow = true;
  const icePond = new THREE.Mesh(new THREE.CylinderGeometry(rinkR, rinkR, 0.9, 36), iceMat);
  icePond.scale.set(1.04, 1, 1.02);
  icePond.position.set(irCx, 0.52, irCz);
  icePond.receiveShadow = true;
  group.add(rinkCurb, icePond);

  // Curved black iron perimeter rink handrails with open skate-entry gate facing south!
  const railSegs = 28;
  for (let i = 0; i < railSegs; i++) {
    const a0 = (i / railSegs) * Math.PI * 2;
    const a1 = ((i + 1) / railSegs) * Math.PI * 2;
    if (a0 > 1.32 && a0 < 1.84) continue;
    const rx = rinkR + 11;
    const rz = rinkR + 7;
    const x0 = irCx + Math.cos(a0) * rx;
    const z0 = irCz + Math.sin(a0) * rz;
    const x1 = irCx + Math.cos(a1) * rx;
    const z1 = irCz + Math.sin(a1) * rz;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 9.5, 6), darkIronMat);
    post.position.set(x0, 4.75, z0);
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(segLen, 1.15, 1.15), darkIronMat);
    bar.position.set((x0 + x1) * 0.5, 9.2, (z0 + z1) * 0.5);
    bar.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    group.add(post, bar);
  }

  // Snowy Center Island + Giant Sparkling Golden-Lit Holiday Pine Tree!
  const islandX = irCx - 54;
  const islandZ = irCz - 26;
  const island = new THREE.Mesh(new THREE.CylinderGeometry(52, 58, 3.8, 20), snowMat);
  island.position.set(islandX, 2, islandZ);
  island.receiveShadow = true;
  group.add(island);

  const treeGroup = new THREE.Group();
  treeGroup.position.set(islandX, 3.8, islandZ);
  const pineTrunk = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 6.2, 16, 8), darkWoodMat);
  pineTrunk.position.y = 8;
  treeGroup.add(pineTrunk);
  const pineLeafMat = new THREE.MeshStandardMaterial({
    color: '#184e2e',
    emissive: '#f59e0b',
    emissiveIntensity: 0.4,
    roughness: 0.7,
  });
  for (let tier = 0; tier < 5; tier++) {
    const r = 36 - tier * 6.4;
    const h = 22 - tier * 1.8;
    const ty = 18 + tier * 13.5;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 12), pineLeafMat);
    cone.position.y = ty;
    cone.castShadow = true;
    treeGroup.add(cone);
    for (let li = 0; li < 12; li++) {
      const la = (li / 12) * Math.PI * 2 + tier * 0.45;
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(1.75, 6, 5),
        li % 2 === 0 ? goldGlowMat : warmWhiteGlowMat,
      );
      bulb.position.set(Math.cos(la) * (r * 0.78), ty - h * 0.18, Math.sin(la) * (r * 0.78));
      treeGroup.add(bulb);
    }
  }
  const starTop = new THREE.Mesh(new THREE.OctahedronGeometry(6.0, 0), goldGlowMat);
  starTop.position.y = 86;
  treeGroup.add(starTop);
  group.add(treeGroup);

  // Illuminated White-Lit Winter Trees tightly framing Hy-Vee Plaza!
  const litTreeCoords: Array<[number, number]> = [
    [2435, 2505],
    [2530, 2495],
    [2640, 2495],
    [2750, 2495],
    [2855, 2505],
    [2935, 2610],
    [2935, 2760],
    [2935, 2915],
  ];
  for (const [tx, tz] of litTreeCoords) {
    const litTree = new THREE.Group();
    litTree.position.set(tx, 0, tz);
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 16, 6), darkWoodMat);
    tr.position.y = 8;
    litTree.add(tr);
    for (let b = 0; b < 5; b++) {
      const ba = (b / 5) * Math.PI * 2;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.35, 19, 6), warmWhiteGlowMat);
      br.position.set(Math.cos(ba) * 5.2, 21.5, Math.sin(ba) * 5.2);
      br.rotation.z = -Math.cos(ba) * 0.45;
      br.rotation.x = Math.sin(ba) * 0.45;
      litTree.add(br);
    }
    group.add(litTree);
  }

  // 10 Animated 3D Ice Skaters gliding smoothly around the compact Hy-Vee Plaza rink!
  const skaterCoats = [
    '#dc2626',
    '#15803d',
    '#2563eb',
    '#eab308',
    '#9333ea',
    '#0ea5e9',
    '#f97316',
    '#059669',
    '#e11d48',
    '#1d4ed8',
  ];
  const skaterLegGeo = new THREE.BoxGeometry(3.8, 5.8, 3.0);
  const skaterCoatGeo = new THREE.CylinderGeometry(3.0, 4.1, 10.8, 8);
  const skaterHeadGeo = new THREE.SphereGeometry(2.5, 8, 6);
  const skaterPantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.8 });
  const skinToneMats = [
    new THREE.MeshStandardMaterial({ color: '#f1c29b', roughness: 0.6 }),
    new THREE.MeshStandardMaterial({ color: '#d8a482', roughness: 0.62 }),
    new THREE.MeshStandardMaterial({ color: '#b97e56', roughness: 0.64 }),
  ];

  for (let si = 0; si < 10; si++) {
    const sk = new THREE.Group();
    const coat = new THREE.Mesh(
      skaterCoatGeo,
      new THREE.MeshStandardMaterial({ color: skaterCoats[si], roughness: 0.68 }),
    );
    coat.position.y = 11.0;
    coat.castShadow = true;
    const legs = new THREE.Mesh(skaterLegGeo, skaterPantsMat);
    legs.position.y = 3.0;
    const hd = new THREE.Mesh(skaterHeadGeo, skinToneMats[si % skinToneMats.length]);
    hd.position.y = 18.8;
    const beanie = new THREE.Mesh(
      skaterHeadGeo,
      new THREE.MeshStandardMaterial({ color: si % 2 === 0 ? '#facc15' : '#14532d', roughness: 0.8 }),
    );
    beanie.scale.set(1.06, 0.72, 1.06);
    beanie.position.y = 20.5;
    sk.add(coat, legs, hd, beanie);
    group.add(sk);
    skaters.push({
      root: sk,
      centerX: irCx + 22,
      centerZ: irCz + 10,
      radiusX: 98 + (si % 4) * 28,
      radiusZ: 96 + ((si + 1) % 4) * 27,
      phase: (si / 10) * Math.PI * 2,
      speed: (si % 2 === 0 ? 1 : -1) * (0.36 + (si % 3) * 0.09),
    });
  }

  // Blender 4.0 Hy-Vee Plaza Brick Admissions Pavilion + Leinenkugel's Beer Garden Pergola!
  const adm = T.admissionsRect;
  const admCx = adm.x + adm.w * 0.5; // 2500
  const admCz = adm.y + adm.h * 0.5; // 3360
  const admH = 92;
  const admGlb = assets?.cloneTitletownAsset('titletown_hyvee_plaza', adm.w, adm.h, admH, 0);
  if (admGlb) {
    admGlb.position.set(admCx, 0, admCz);
    group.add(admGlb);
  } else {
    const fallbackAdm = new THREE.Mesh(new THREE.BoxGeometry(adm.w * 0.45, 42, adm.h * 0.7), brickMat);
    fallbackAdm.position.set(admCx - adm.w * 0.22, 21, admCz);
    group.add(fallbackAdm);
  }
  const admSignTex = makeSignTexture('#1e293b', '#38bdf8', 'SKATE & TUBE RENTALS', 'HY-VEE PLAZA ADMISSIONS');
  const admSign = new THREE.Mesh(
    new THREE.PlaneGeometry(142, 28),
    new THREE.MeshBasicMaterial({ map: admSignTex }),
  );
  // Facing north (-Z) toward the Ice Rink & Ariens Hill landing plaza!
  admSign.position.set(admCx - adm.w * 0.22, 54, admCz - adm.h * 0.34 - 2);
  admSign.rotation.y = Math.PI;
  group.add(admSign);

  const bgSignTex = makeSignTexture('#3b2214', '#facc15', "LEINENKUGEL'S BEER GARDEN", 'FIRE PITS • WARM COCOA • BREWS');
  const bgSign = new THREE.Mesh(
    new THREE.PlaneGeometry(148, 26),
    new THREE.MeshBasicMaterial({ map: bgSignTex }),
  );
  bgSign.position.set(admCx + adm.w * 0.25, 56, admCz - adm.h * 0.38 - 2);
  bgSign.rotation.y = Math.PI;
  group.add(bgSign);

  // Additional Cozy Stone Fire Pits & Timber Benches dotting the bustling Hy-Vee Plaza!
  for (const [fx, fz] of [
    [2420, 3130],
    [2810, 3075],
    [2895, 2970],
  ]) {
    const pit = new THREE.Mesh(new THREE.CylinderGeometry(11, 13, 6.2, 12), limestoneMat);
    pit.position.set(fx, 3.1, fz);
    pit.castShadow = true;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(6.2, 11, 7), fireGlowMat);
    flame.position.set(fx, 10.2, fz);
    group.add(pit, flame);
  }

  // Overhead Warm String-Light Catenary Garlands crisscrossing Hy-Vee Plaza & Promenade!
  const stringSpans: Array<[[number, number], [number, number]]> = [
    [[2395, 3030], [2865, 3030]],
    [[2395, 3215], [2865, 3215]],
    [[2395, 3030], [2395, 3215]],
    [[2865, 3030], [2865, 3215]],
    [[2955, 2500], [3160, 2500]],
    [[2955, 2750], [3160, 2750]],
    [[2955, 3010], [3160, 3010]],
  ];
  const poleH = 44;
  const placedPoles = new Set<string>();
  const bulbGeo = new THREE.SphereGeometry(1.65, 6, 5);
  const wireMat = new THREE.MeshBasicMaterial({ color: '#1e293b' });
  for (const [[x0, z0], [x1, z1]] of stringSpans) {
    for (const [px, pz] of [[x0, z0], [x1, z1]]) {
      const k = `${px},${pz}`;
      if (!placedPoles.has(k)) {
        placedPoles.add(k);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, poleH, 6), darkIronMat);
        pole.position.set(px, poleH * 0.5, pz);
        pole.castShadow = true;
        group.add(pole);
      }
    }
    const spanDist = Math.hypot(x1 - x0, z1 - z0);
    const bulbCount = Math.max(5, Math.floor(spanDist / 34));
    for (let bi = 1; bi < bulbCount; bi++) {
      const u = bi / bulbCount;
      const sag = Math.sin(u * Math.PI) * 7.5;
      const bx = x0 + (x1 - x0) * u;
      const bz = z0 + (z1 - z0) * u;
      const by = poleH - 1.5 - sag;
      const bMesh = new THREE.Mesh(bulbGeo, bi % 2 === 0 ? warmWhiteGlowMat : goldGlowMat);
      bMesh.position.set(bx, by, bz);
      group.add(bMesh);
    }
    const cord = new THREE.Mesh(new THREE.BoxGeometry(spanDist, 0.45, 0.45), wireMat);
    cord.position.set((x0 + x1) * 0.5, poleH - 3.5, (z0 + z1) * 0.5);
    cord.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    group.add(cord);
  }

  // ============================================================================
  // 5. BLENDER 4.0 ARIENS HILL — 46-FT CURVED SNOW TUBING HILL & `46 BELOW` WARMING LODGE
  // ============================================================================
  const ah = T.ariensHillRect;
  const ahCx = ah.x + ah.w * 0.5; // 2130
  const ahCz = ah.y + ah.h * 0.5; // 2770
  const ahW = 500;
  const ahD = 540;
  const ahH = 170;

  const ahGlb = assets?.cloneTitletownAsset('titletown_ariens_hill', ahW, ahD, ahH, 0);
  if (ahGlb) {
    ahGlb.position.set(ahCx, 0, ahCz);
    group.add(ahGlb);
  } else {
    const fallbackAh = new THREE.Mesh(new THREE.BoxGeometry(ahW, 110, ahD), darkWoodMat);
    fallbackAh.position.set(ahCx, 55, ahCz);
    group.add(fallbackAh);
  }

  // Exact normalized geometry anchors matching `build_ariens_hill()` in generate_titletown_assets.py!
  const slopeCenterX = ahCx - 0.167 * ahW; // center.x = 0.556 / size.x = 3.327
  const slopeWidth = 0.646 * ahW; // slope_w = 2.15 / size.x = 3.327
  const slopeStartZ = ahCz - 0.403 * ahD;
  const slopeBotZ = ahCz + 0.500 * ahD;
  const slopeTopY = 0.679 * ahH;

  // Crisp Bold "ARIENS | HILL" Marquee Plaque mounted flush on the Blender summit sign parapet!
  const ariensSignTex = makeSignTexture(
    '#0f172a',
    '#f8fafc',
    '⚙ ARIENS | HILL',
    '46-FT TUBING • 46 BELOW LODGE',
    '#ffffff',
    '#e2e8f0',
  );
  const ariensSignW = 0.385 * ahW;
  const ariensSignH = 0.155 * ahH;
  const ariensSignY = 0.91 * ahH;
  const ariensSignFrontZ = ahCz - 0.332 * ahD + 2.5;
  const ariensSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(ariensSignW, ariensSignH),
    new THREE.MeshBasicMaterial({ map: ariensSignTex }),
  );
  ariensSignFace.position.set(slopeCenterX, ariensSignY, ariensSignFrontZ);
  const ariensSignBack = ariensSignFace.clone();
  ariensSignBack.rotation.y = Math.PI;
  ariensSignBack.position.z = ahCz - 0.398 * ahD - 2.5;
  group.add(ariensSignFace, ariensSignBack);

  // Snowy runout landing apron cleanly connecting the foot of the Blender snow deck to the Tubing POI!
  const snowApron = new THREE.Mesh(new THREE.PlaneGeometry(slopeWidth + 36, 185), snowMat);
  snowApron.rotation.x = -Math.PI / 2;
  snowApron.position.set(slopeCenterX, 0.24, slopeBotZ + 82);
  snowApron.receiveShadow = true;
  group.add(snowApron);

  // 3 Animated Bright Yellow Snow Tubes with Riders zooming straight down the 3 Blender tubing lanes!
  const tubeMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.32 });
  const tubeLaneOffsets = [-slopeWidth * 0.33, 0, slopeWidth * 0.33];
  tubeLaneOffsets.forEach((lx, idx) => {
    const tGrp = new THREE.Group();
    const donut = new THREE.Mesh(new THREE.TorusGeometry(9.0, 3.9, 8, 16), tubeMat);
    donut.rotation.x = Math.PI / 2;
    donut.position.y = 4.0;
    donut.castShadow = true;
    const riderBody = new THREE.Mesh(
      new THREE.CylinderGeometry(3.0, 3.8, 9.2, 8),
      new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? '#15803d' : '#dc2626', roughness: 0.68 }),
    );
    riderBody.position.set(0, 9.8, -1);
    const riderHead = new THREE.Mesh(skaterHeadGeo, skinToneMats[idx % skinToneMats.length]);
    riderHead.position.set(0, 16.5, -1);
    tGrp.add(donut, riderBody, riderHead);
    group.add(tGrp);
    tubers.push({
      root: tGrp,
      laneX: slopeCenterX + lx,
      startZ: slopeStartZ + 12,
      endZ: slopeBotZ + 125,
      topY: slopeTopY,
      phase: idx * 0.33,
      speed: 0.21 + idx * 0.025,
      crestFrac: 0.14,
    });
  });

  // ============================================================================
  // 5B. BUSTLING TITLETOWN CROWDS (~42 LIVELY VISITORS!) & COZY LANDSCAPING
  // ============================================================================
  const crowdJacketColors = [
    '#15803d',
    '#eab308',
    '#14532d',
    '#dc2626',
    '#1d4ed8',
    '#f97316',
    '#facc15',
    '#334155',
    '#0f766e',
    '#7c3aed',
  ];
  const crowdCoatMats = crowdJacketColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72 }),
  );
  const crowdTorsoGeo = new THREE.CylinderGeometry(2.9, 3.9, 10.6, 8);
  const crowdLegGeo = new THREE.BoxGeometry(3.8, 6.4, 2.8);
  const crowdArmGeo = new THREE.BoxGeometry(1.8, 7.2, 1.8);
  const cupMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });

  const spawnCrowdVisitor = (
    vx: number,
    vz: number,
    rotY: number,
    idx: number,
    opts?: { coatColor?: number; isKid?: boolean; holdingCup?: boolean; bobAmp?: number },
  ): void => {
    const v = new THREE.Group();
    const sc = opts?.isKid ? 0.72 : 0.96 + (idx % 3) * 0.04;
    const coatMat = crowdCoatMats[(opts?.coatColor ?? idx) % crowdCoatMats.length];

    const legs = new THREE.Mesh(crowdLegGeo, skaterPantsMat);
    legs.position.y = 3.2;
    const torso = new THREE.Mesh(crowdTorsoGeo, coatMat);
    torso.position.y = 11.4;
    torso.castShadow = true;
    const armL = new THREE.Mesh(crowdArmGeo, coatMat);
    armL.position.set(-4.1, 11.4, 0.3);
    armL.rotation.z = 0.12;
    const armR = new THREE.Mesh(crowdArmGeo, coatMat);
    armR.position.set(4.1, 11.6, opts?.holdingCup ? 1.8 : 0.3);
    armR.rotation.x = opts?.holdingCup ? -0.65 : 0;
    const head = new THREE.Mesh(skaterHeadGeo, skinToneMats[idx % skinToneMats.length]);
    head.position.y = 19.2;
    const hat = new THREE.Mesh(
      skaterHeadGeo,
      new THREE.MeshStandardMaterial({ color: idx % 2 === 0 ? '#facc15' : '#14532d', roughness: 0.78 }),
    );
    hat.scale.set(1.06, 0.7, 1.06);
    hat.position.y = 20.9;
    v.add(legs, torso, armL, armR, head, hat);

    if (opts?.holdingCup) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 0.8, 2.6, 7), cupMat);
      cup.position.set(4.1, 12.6, 4.6);
      v.add(cup);
    }

    v.scale.setScalar(sc);
    v.position.set(vx, 0.18, vz);
    v.rotation.y = rotY;
    group.add(v);
    crowdVisitors.push({
      root: v,
      phase: idx * 0.87,
      baseY: 0.18,
      bobAmp: opts?.bobAmp ?? 0.55,
      swayAmp: 0.08 + (idx % 3) * 0.03,
      baseRotY: rotY,
    });
  };

  let cIdx = 0;
  // A. Rinkside Cheering Spectators & Skater Families (10)
  const rinkSpectators: Array<[number, number, number, boolean]> = [
    [2510, 3008, Math.PI, false],
    [2535, 3018, Math.PI - 0.3, true],
    [2755, 3002, Math.PI + 0.2, false],
    [2782, 2992, Math.PI + 0.45, false],
    [2892, 2860, -Math.PI * 0.65, false],
    [2896, 2825, -Math.PI * 0.5, true],
    [2898, 2705, -Math.PI * 0.45, false],
    [2410, 2915, Math.PI * 0.65, false],
    [2540, 2530, 0.15, false],
    [2725, 2528, -0.2, false],
  ];
  for (const [x, z, r, kid] of rinkSpectators) {
    spawnCrowdVisitor(x, z, r, cIdx++, { isKid: kid, holdingCup: !kid && cIdx % 2 === 0 });
  }

  // B. Leinenkugel's Beer Garden, Fire Pits & Hinterland Patio Crowd (10)
  const beerGardenCrowd: Array<[number, number, number]> = [
    [2400, 3115, 0.8],
    [2442, 3118, -0.9],
    [2422, 3155, Math.PI],
    [2790, 3060, 0.7],
    [2832, 3068, -1.1],
    [2812, 3102, Math.PI - 0.2],
    [2610, 3235, 0.3],
    [2655, 3228, -0.4],
    [2855, 3220, Math.PI * 0.45],
    [2860, 3270, Math.PI * 0.55],
  ];
  for (const [x, z, r] of beerGardenCrowd) {
    spawnCrowdVisitor(x, z, r, cIdx++, { holdingCup: true, bobAmp: 0.45 });
  }

  // C. Ariens Hill Tubing Spectators & 46 Below Warming Lodge Terrace Crowd (8)
  const ariensCrowd: Array<[number, number, number, boolean]> = [
    [1940, 3125, 0.5, false],
    [1965, 3165, 0.7, true],
    [2190, 3110, -0.8, false],
    [2215, 3148, -0.6, false],
    [2370, 2865, 1.2, false],
    [2375, 2915, 0.9, false],
    [2355, 2965, 0.3, false],
    [2330, 3005, -0.2, true],
  ];
  for (const [x, z, r, kid] of ariensCrowd) {
    spawnCrowdVisitor(x, z, r, cIdx++, { isKid: kid, holdingCup: !kid });
  }

  // D. Play 60 Playground Families & Kids (7)
  const playgroundCrowd: Array<[number, number, number, boolean]> = [
    [2065, 2245, 0.4, true],
    [2095, 2270, -0.6, false],
    [2230, 2345, 2.8, false],
    [2365, 2338, -2.7, true],
    [2510, 2230, -0.8, true],
    [2550, 2265, -1.2, false],
    [2730, 2120, 1.5, false],
  ];
  for (const [x, z, r, kid] of playgroundCrowd) {
    spawnCrowdVisitor(x, z, r, cIdx++, { isKid: kid, bobAmp: kid ? 1.25 : 0.45 });
  }

  // E. Live Pickup Touch-Football Players on Titletown Community Football Field (8 — 4 Green vs 4 Gold!)
  const fieldPlayers: Array<[number, number, number, number]> = [
    [2240, 1540, Math.PI * 0.5, 0],
    [2240, 1615, Math.PI * 0.5, 0],
    [2180, 1575, Math.PI * 0.5, 0],
    [2225, 1465, Math.PI * 0.5, 0],
    [2365, 1540, -Math.PI * 0.5, 1],
    [2365, 1615, -Math.PI * 0.5, 1],
    [2430, 1575, -Math.PI * 0.5, 1],
    [2390, 1475, -Math.PI * 0.5, 1],
  ];
  for (const [x, z, r, teamColor] of fieldPlayers) {
    spawnCrowdVisitor(x, z, r, cIdx++, { coatColor: teamColor, bobAmp: 1.35 });
  }

  // Cozy Timber Benches & Cedar Planters lining the Ridge Road Titletown Promenade & Lodge Kohler Garden
  for (const [bx, bz, rot] of [
    [2965, 2445, 0],
    [3090, 2445, 0],
    [2960, 2670, Math.PI * 0.5],
    [2960, 2865, Math.PI * 0.5],
    [2890, 1620, 0],
    [3050, 1620, 0],
  ]) {
    const bench = new THREE.Group();
    bench.position.set(bx, 0, bz);
    bench.rotation.y = rot;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(26, 2.2, 8.5), cedarMat);
    seat.position.y = 6.2;
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(26, 7.2, 2.0), cedarMat);
    back.position.set(0, 10.6, -3.5);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 6.2, 7.6), darkIronMat);
    legL.position.set(-10, 3.1, 0);
    const legR = legL.clone();
    legR.position.x = 10;
    bench.add(seat, back, legL, legR);
    group.add(bench);
  }

  // Lush Mature Green Titletown Park Trees framing Playground, Townhomes, Football Field & Lodge Kohler (matching real Titletown!)
  const parkTrunkMat = new THREE.MeshStandardMaterial({ color: '#4a3728', roughness: 0.88 });
  const parkCanopyMatA = new THREE.MeshStandardMaterial({ color: '#2b6a30', roughness: 0.8 });
  const parkCanopyMatB = new THREE.MeshStandardMaterial({ color: '#357a38', roughness: 0.82 });
  const canopyGeo = new THREE.IcosahedronGeometry(16, 1);
  const titletownParkTrees: Array<[number, number, number]> = [
    [1925, 1825, 1.1],
    [2080, 1815, 0.95],
    [2695, 1820, 1.05],
    [1915, 2120, 1.0],
    [1930, 2390, 1.12],
    [2730, 2380, 1.0],
    [2825, 1520, 1.15],
    [3095, 1540, 1.05],
    [2865, 1745, 0.95],
    [1955, 1340, 0.88],
    [2680, 1340, 0.92],
  ];
  titletownParkTrees.forEach(([tx, tz, sc], ti) => {
    const tGrp = new THREE.Group();
    tGrp.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.6, 22, 7), parkTrunkMat);
    trunk.position.y = 11;
    trunk.castShadow = true;
    tGrp.add(trunk);
    const cMat = ti % 2 === 0 ? parkCanopyMatA : parkCanopyMatB;
    for (const [ox, oy, oz, rSc] of [
      [0, 30, 0, 1.0],
      [-10, 25, 6, 0.72],
      [10, 26, -5, 0.74],
      [2, 36, 5, 0.68],
    ]) {
      const puff = new THREE.Mesh(canopyGeo, cMat);
      puff.position.set(ox, oy, oz);
      puff.scale.set(rSc, rSc * 0.82, rSc);
      puff.castShadow = true;
      puff.receiveShadow = true;
      tGrp.add(puff);
    }
    tGrp.scale.setScalar(sc);
    group.add(tGrp);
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

  return { group, skaters, tubers, crowdVisitors, beerChairGuys, flags, twinkleLights };
}
