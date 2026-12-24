/**
 * LambeauBlueprint — Expanded modular zone (`CityId = 'lambeau_north'`, 8200 × 6000)
 * for Lambeau Field, the Titletown District, and surrounding Green & Gold game-day neighborhoods.
 *
 * Layout (mirrors real Green Bay geography):
 * - Lambeau Field & Tailgate Compound (`3800 × 2500`, preserved in full at x=3400..7200, y=1100..3600)
 * - Titletown District directly west across Ridge Road (x=1080..3180, y=1100..3600):
 *     • Titletown Community Football Field & TitletownHomes
 *     • Play 60 / Titletown Playground, 40-Yard Dash & Speed Slide (playable mini-game)
 *     • Hy-Vee Plaza Ice Skating Rink, Ice Trail & Giant Lit Holiday Tree (playable mini-game)
 *     • Ariens Hill 46-ft Snow Tubing Slope & 46 Below Warming Lodge (playable mini-game)
 *     • Lodge Kohler & Hinterland Brewery
 * - Surrounding Green & Gold perimeter residential rows (North, South, East, West)
 *   featuring Packers-painted houses, game-day cars parked on front lawns ($20 PARKING),
 *   and fans sitting in folding lawn chairs in the driveways drinking a beer!
 * - Pure headless data with zero Three.js, DOM, or Audio imports.
 */

import { createSeededRng, dist, pointInRect } from '../shared/math';
import type { BeachProp, PointOfInterest, PalmTree, RoadIntersection, RoadSegment } from '../shared/types';
import { type CityBlueprintData, distToSegment } from './CityBlueprints';

export const LAMBEAU_WORLD_WIDTH = 8200;
export const LAMBEAU_WORLD_HEIGHT = 6000;

// Offset applied to preserve the original 3800 × 2500 stadium & tailgate compound identically inside the expanded zone
export const LAMBEAU_OFFSET_X = 2900;
export const LAMBEAU_OFFSET_Y = 780;

export const LAMBEAU_ENCLAVE = {
  minX: 500 + LAMBEAU_OFFSET_X, // 3400
  maxX: 4300 + LAMBEAU_OFFSET_X, // 7200
  minY: 320 + LAMBEAU_OFFSET_Y, // 1100
  maxY: 2820 + LAMBEAU_OFFSET_Y, // 3600
  gateX: 2400 + LAMBEAU_OFFSET_X, // 5300
  gateHalfW: 160,
  westGateY: 2540,
  westGateHalfW: 120,
  eastGateY: 2540,
  eastGateHalfW: 110,
  stadiumRect: {
    x: 1240 + LAMBEAU_OFFSET_X, // 4140
    y: 400 + LAMBEAU_OFFSET_Y, // 1180
    w: 2320,
    h: 820,
  },
} as const;

export const LAMBEAU_APPROACH = {
  centerX: LAMBEAU_ENCLAVE.gateX, // 5300
  minX: LAMBEAU_ENCLAVE.gateX - 160, // 5140
  maxX: LAMBEAU_ENCLAVE.gateX + 160, // 5460
  gateY: LAMBEAU_ENCLAVE.maxY, // 3600
  southEndY: 5560,
} as const;

export const TITLETOWN_ZONE = {
  minX: 1860,
  maxX: 3200,
  minY: 1120,
  maxY: 3580,
  westRoadX: 1660,
  ridgeRoadX: 3300,
  iceRinkRadius: 215,
  // Compact, cozy, walkable sub-zones packed cheek-to-jowl like real Titletown across Ridge Road
  townhomesRect: { x: 1890, y: 1140, w: 800, h: 170 },
  lodgeKohlerRect: { x: 2780, y: 1150, w: 390, h: 270 },
  footballFieldRect: { x: 1890, y: 1360, w: 860, h: 430 },
  playgroundRect: { x: 1890, y: 1840, w: 820, h: 560 },
  dashTrackRect: { x: 2760, y: 1840, w: 150, h: 550 },
  ariensHillRect: { x: 1875, y: 2490, w: 510, h: 560 },
  iceRinkRect: { x: 2420, y: 2540, w: 460, h: 460 },
  admissionsRect: { x: 2220, y: 3250, w: 560, h: 220 },
  hinterlandRect: { x: 2880, y: 3120, w: 300, h: 310 },
} as const;

export interface LambeauNeighborhoodHome {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  facing: 'north' | 'south' | 'east' | 'west';
  variantIndex: number;
  seed: number;
  lawnCarCount: number;
  hasDrivewayBeerGuy: boolean;
  hasParkingSign: boolean;
  parkingPrice: 20 | 25 | 30;
}

function buildLambeauNeighborhoodHomes(): LambeauNeighborhoodHome[] {
  const homes: LambeauNeighborhoodHome[] = [];
  let idx = 0;

  const pushHome = (
    x: number,
    y: number,
    w: number,
    h: number,
    facing: 'north' | 'south' | 'east' | 'west',
  ): void => {
    const seed = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(idx + 17, 83492791)) >>> 0;
    const lawnCarCount = seed % 5 === 0 ? 0 : seed % 3 === 0 ? 2 : 1;
    const hasDrivewayBeerGuy = (seed >>> 3) % 4 !== 0; // ~75% have a fan chilling with a beer in a lawn chair!
    const hasParkingSign = lawnCarCount > 0;
    const prices: Array<20 | 25 | 30> = [20, 20, 25, 30];
    homes.push({
      id: `lam_home_${idx + 1}`,
      x,
      y,
      w,
      h,
      facing,
      variantIndex: idx,
      seed,
      lawnCarCount,
      hasDrivewayBeerGuy,
      hasParkingSign,
      parkingPrice: prices[(seed >>> 6) % prices.length],
    });
    idx++;
  };

  // 1. North Row 1 — facing south onto Lombardi Ave (y = 960)
  for (let x = 1880; x <= 7120; x += 335) {
    if (Math.abs(x - TITLETOWN_ZONE.ridgeRoadX) < 165) continue;
    pushHome(x, 760, 128, 165, 'south');
  }
  // 2. North Row 2 — facing north onto North Outer St (y = 480)
  for (let x = 1900; x <= 7080; x += 370) {
    pushHome(x, 290, 128, 160, 'north');
  }

  // 3. West Perimeter Row — tightly framing Titletown across West Perimeter Ave (x = 1660)
  for (let y = 1220; y <= 3460; y += 315) {
    pushHome(1420, y, 160, 126, 'east');
  }
  // 3b. West Outer Row — second row behind West Perimeter (facing east)
  for (let y = 1360; y <= 3320; y += 390) {
    pushHome(1140, y, 150, 122, 'east');
  }

  // 4. East Perimeter Row (Armed Forces Dr) — facing west onto East Perimeter Ave (x = 7420)
  for (let y = 1220; y <= 3460; y += 315) {
    if (Math.abs(y - LAMBEAU_ENCLAVE.eastGateY) < 140) continue;
    pushHome(7660, y, 160, 126, 'west');
  }
  // 4b. East Outer Row — second row behind East Perimeter (facing west)
  for (let y = 1360; y <= 3320; y += 390) {
    pushHome(7920, y, 150, 122, 'west');
  }

  // 5. South Perimeter Row 1 — facing north onto Valley View Rd (y = 3740), flanking Approach Road (x = 5300)
  for (let x = 1880; x <= 4860; x += 340) {
    if (Math.abs(x - TITLETOWN_ZONE.ridgeRoadX) < 165) continue;
    pushHome(x, 3970, 128, 165, 'north');
  }
  for (let x = 5740; x <= 7140; x += 340) {
    pushHome(x, 3970, 128, 165, 'north');
  }

  // 6. South Perimeter Row 2 — facing south onto South Outer Ave (y = 4460), flanking Approach Road
  for (let x = 1900; x <= 4820; x += 365) {
    pushHome(x, 4680, 128, 165, 'south');
  }
  for (let x = 5760; x <= 7120; x += 365) {
    pushHome(x, 4680, 128, 165, 'south');
  }

  return homes;
}

export const LAMBEAU_NEIGHBORHOOD_HOMES: LambeauNeighborhoodHome[] = buildLambeauNeighborhoodHomes();

export interface LambeauRvSlot {
  id: string;
  kind: 'rv' | 'bus';
  x: number;
  y: number;
  w: number;
  h: number;
  facing: 'east' | 'west';
  accent: string;
}

export const LAMBEAU_RV_SLOTS: LambeauRvSlot[] = [
  { id: 'rv_w1', kind: 'rv', x: 680 + LAMBEAU_OFFSET_X, y: 580 + LAMBEAU_OFFSET_Y, w: 170, h: 76, facing: 'east', accent: '#16a34a' },
  { id: 'rv_w2', kind: 'rv', x: 680 + LAMBEAU_OFFSET_X, y: 770 + LAMBEAU_OFFSET_Y, w: 170, h: 76, facing: 'east', accent: '#eab308' },
  { id: 'rv_w3', kind: 'rv', x: 680 + LAMBEAU_OFFSET_X, y: 960 + LAMBEAU_OFFSET_Y, w: 170, h: 76, facing: 'east', accent: '#15803d' },
  { id: 'rv_w4', kind: 'rv', x: 680 + LAMBEAU_OFFSET_X, y: 1150 + LAMBEAU_OFFSET_Y, w: 170, h: 76, facing: 'east', accent: '#facc15' },
  { id: 'bus_e1', kind: 'bus', x: 4060 + LAMBEAU_OFFSET_X, y: 580 + LAMBEAU_OFFSET_Y, w: 176, h: 76, facing: 'west', accent: '#15803d' },
  { id: 'rv_e2', kind: 'rv', x: 4060 + LAMBEAU_OFFSET_X, y: 770 + LAMBEAU_OFFSET_Y, w: 176, h: 76, facing: 'west', accent: '#facc15' },
  { id: 'bus_e3', kind: 'bus', x: 4060 + LAMBEAU_OFFSET_X, y: 960 + LAMBEAU_OFFSET_Y, w: 176, h: 76, facing: 'west', accent: '#14532d' },
  { id: 'rv_e4', kind: 'rv', x: 4060 + LAMBEAU_OFFSET_X, y: 1150 + LAMBEAU_OFFSET_Y, w: 176, h: 76, facing: 'west', accent: '#16a34a' },
];

export const LAMBEAU_CORNHOLE_COURTS: ReadonlyArray<[number, number]> = [
  [1610 + LAMBEAU_OFFSET_X, 1770 + LAMBEAU_OFFSET_Y],
  [3190 + LAMBEAU_OFFSET_X, 1770 + LAMBEAU_OFFSET_Y],
  [1610 + LAMBEAU_OFFSET_X, 2190 + LAMBEAU_OFFSET_Y],
  [3190 + LAMBEAU_OFFSET_X, 2190 + LAMBEAU_OFFSET_Y],
];

export interface LambeauTailgateParty {
  id: string;
  x: number;
  z: number;
  size: 'small' | 'medium' | 'large';
  fanCount: number;
  drunkCount: number;
  hasCanopy: boolean;
  canopyColor: string;
  hasGrill: boolean;
  hasSpeaker: boolean;
  cheeseheadRatio: number;
}

const RAW_TAILGATE_PARTIES: LambeauTailgateParty[] = [
  // NW Quadrant (6 parties)
  { id: 'party_01', x: 1180, z: 1830, size: 'large', fanCount: 7, drunkCount: 2, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.45 },
  { id: 'party_02', x: 1365, z: 1795, size: 'small', fanCount: 3, drunkCount: 1, hasCanopy: false, canopyColor: '#eab308', hasGrill: true, hasSpeaker: false, cheeseheadRatio: 0.35 },
  { id: 'party_03', x: 1475, z: 1855, size: 'medium', fanCount: 5, drunkCount: 1, hasCanopy: true, canopyColor: '#eab308', hasGrill: false, hasSpeaker: true, cheeseheadRatio: 0.4 },
  { id: 'party_04', x: 1825, z: 1810, size: 'large', fanCount: 7, drunkCount: 2, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.5 },
  { id: 'party_05', x: 2015, z: 1785, size: 'medium', fanCount: 4, drunkCount: 1, hasCanopy: true, canopyColor: '#166534', hasGrill: true, hasSpeaker: false, cheeseheadRatio: 0.4 },
  { id: 'party_06', x: 2210, z: 1835, size: 'small', fanCount: 3, drunkCount: 1, hasCanopy: false, canopyColor: '#eab308', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.35 },

  // NE Quadrant (6 parties)
  { id: 'party_07', x: 2605, z: 1830, size: 'large', fanCount: 6, drunkCount: 2, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.45 },
  { id: 'party_08', x: 2790, z: 1785, size: 'small', fanCount: 3, drunkCount: 0, hasCanopy: false, canopyColor: '#eab308', hasGrill: true, hasSpeaker: false, cheeseheadRatio: 0.3 },
  { id: 'party_09', x: 2965, z: 1850, size: 'medium', fanCount: 5, drunkCount: 1, hasCanopy: true, canopyColor: '#eab308', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.4 },
  { id: 'party_10', x: 3390, z: 1835, size: 'large', fanCount: 8, drunkCount: 2, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.55 },
  { id: 'party_11', x: 3560, z: 1785, size: 'medium', fanCount: 4, drunkCount: 1, hasCanopy: true, canopyColor: '#eab308', hasGrill: false, hasSpeaker: false, cheeseheadRatio: 0.35 },
  { id: 'party_12', x: 3710, z: 1840, size: 'small', fanCount: 2, drunkCount: 1, hasCanopy: false, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.5 },

  // SW Quadrant (5 parties)
  { id: 'party_13', x: 1170, z: 2180, size: 'medium', fanCount: 5, drunkCount: 1, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.45 },
  { id: 'party_14', x: 1365, z: 2200, size: 'small', fanCount: 3, drunkCount: 1, hasCanopy: false, canopyColor: '#eab308', hasGrill: true, hasSpeaker: false, cheeseheadRatio: 0.35 },
  { id: 'party_15', x: 1840, z: 2190, size: 'large', fanCount: 7, drunkCount: 2, hasCanopy: true, canopyColor: '#eab308', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.5 },
  { id: 'party_16', x: 2030, z: 2165, size: 'medium', fanCount: 4, drunkCount: 1, hasCanopy: true, canopyColor: '#166534', hasGrill: false, hasSpeaker: false, cheeseheadRatio: 0.4 },
  { id: 'party_17', x: 2210, z: 2205, size: 'small', fanCount: 3, drunkCount: 1, hasCanopy: false, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.4 },

  // SE Quadrant (5 parties)
  { id: 'party_18', x: 2600, z: 2180, size: 'large', fanCount: 6, drunkCount: 2, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.45 },
  { id: 'party_19', x: 2790, z: 2210, size: 'small', fanCount: 3, drunkCount: 0, hasCanopy: false, canopyColor: '#eab308', hasGrill: true, hasSpeaker: false, cheeseheadRatio: 0.3 },
  { id: 'party_20', x: 2980, z: 2175, size: 'medium', fanCount: 5, drunkCount: 1, hasCanopy: true, canopyColor: '#eab308', hasGrill: false, hasSpeaker: true, cheeseheadRatio: 0.45 },
  { id: 'party_21', x: 3420, z: 2195, size: 'large', fanCount: 7, drunkCount: 2, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.5 },
  { id: 'party_22', x: 3655, z: 2175, size: 'medium', fanCount: 4, drunkCount: 1, hasCanopy: true, canopyColor: '#eab308', hasGrill: true, hasSpeaker: false, cheeseheadRatio: 0.35 },

  // North Stadium Apron (5 parties east of Gordy's Brat Haus)
  { id: 'party_23', x: 1460, z: 1282, size: 'large', fanCount: 6, drunkCount: 2, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.5 },
  { id: 'party_24', x: 1760, z: 1285, size: 'medium', fanCount: 4, drunkCount: 1, hasCanopy: true, canopyColor: '#eab308', hasGrill: false, hasSpeaker: false, cheeseheadRatio: 0.4 },
  { id: 'party_25', x: 2060, z: 1282, size: 'medium', fanCount: 5, drunkCount: 1, hasCanopy: true, canopyColor: '#166534', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.45 },
  { id: 'party_26', x: 2860, z: 1282, size: 'large', fanCount: 6, drunkCount: 2, hasCanopy: true, canopyColor: '#eab308', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.5 },
  { id: 'party_27', x: 3260, z: 1285, size: 'medium', fanCount: 4, drunkCount: 1, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: false, cheeseheadRatio: 0.4 },

  // RV Row, Bus Row & South Apron Party Camps (3 parties)
  { id: 'party_28', x: 880, z: 770, size: 'large', fanCount: 7, drunkCount: 2, hasCanopy: false, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.5 },
  { id: 'party_29', x: 3880, z: 770, size: 'large', fanCount: 7, drunkCount: 2, hasCanopy: false, canopyColor: '#eab308', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.5 },
  { id: 'party_30', x: 1220, z: 2740, size: 'medium', fanCount: 5, drunkCount: 2, hasCanopy: true, canopyColor: '#15803d', hasGrill: true, hasSpeaker: true, cheeseheadRatio: 0.45 },
];

export const LAMBEAU_TAILGATE_PARTIES: LambeauTailgateParty[] = RAW_TAILGATE_PARTIES.map((p) => ({
  ...p,
  x: p.x + LAMBEAU_OFFSET_X,
  z: p.z + LAMBEAU_OFFSET_Y,
}));

export interface LambeauParkingStall {
  id: string;
  x: number;
  y: number;
  angle: number;
  occupied: boolean;
}

function buildLambeauParkingStalls(): LambeauParkingStall[] {
  const raw: Array<{ x: number; y: number; angle: number }> = [];

  // 4 densely striped interior rows across NW/NE/SW/SE tailgate quadrants
  for (const row of [
    { y: 1555, angle: Math.PI / 2 },
    { y: 1665, angle: -Math.PI / 2 },
    { y: 2315, angle: Math.PI / 2 },
    { y: 2425, angle: -Math.PI / 2 },
  ]) {
    for (let x = 1090; x <= 2270; x += 58) raw.push({ x, y: row.y, angle: row.angle });
    for (let x = 2530; x <= 3710; x += 58) raw.push({ x, y: row.y, angle: row.angle });
  }

  // South perimeter tailgate rows (west & east of Game Day Gate)
  for (let x = 640; x <= 2160; x += 62) {
    raw.push({ x, y: 2675, angle: -Math.PI / 2 });
  }
  for (let x = 2640; x <= 4160; x += 62) {
    raw.push({ x, y: 2675, angle: -Math.PI / 2 });
  }

  // West & East outer flank columns (leaving clear passage for West/East gates near y=1760 local / 2540 world)
  for (let y = 1480; y <= 2480; y += 60) {
    if (Math.abs(y + LAMBEAU_OFFSET_Y - LAMBEAU_ENCLAVE.westGateY) < 115) continue;
    raw.push({ x: 630, y, angle: 0 });
    raw.push({ x: 775, y, angle: Math.PI });
    raw.push({ x: 4025, y, angle: 0 });
    raw.push({ x: 4170, y, angle: Math.PI });
  }

  const shifted = raw.map((s) => ({
    x: s.x + LAMBEAU_OFFSET_X,
    y: s.y + LAMBEAU_OFFSET_Y,
    angle: s.angle,
  }));

  const filtered = shifted.filter((s) => {
    if (
      s.x > 1010 + LAMBEAU_OFFSET_X &&
      s.x < 1260 + LAMBEAU_OFFSET_X &&
      s.y > 1180 + LAMBEAU_OFFSET_Y &&
      s.y < 1330 + LAMBEAU_OFFSET_Y
    ) {
      return false;
    }
    if (LAMBEAU_TAILGATE_PARTIES.some((pt) => dist(s.x, s.y, pt.x, pt.z) < 62)) return false;
    if (LAMBEAU_CORNHOLE_COURTS.some(([cx, cy]) => dist(s.x, s.y, cx, cy) < 82)) return false;
    return true;
  });

  // Pack ~90% of painted stalls (~230 parked tailgate rides) with only ~10% visibly open slots!
  return filtered.map((s, idx) => ({
    id: `lam_stall_${idx + 1}`,
    x: s.x,
    y: s.y,
    angle: s.angle,
    occupied: idx % 10 !== 4,
  }));
}

export const LAMBEAU_PARKING_STALLS: LambeauParkingStall[] = buildLambeauParkingStalls();

export const LAMBEAU_SECURITY_PATROL_ROUTES: Array<Array<{ x: number; y: number }>> = [
  [
    { x: 2310 + LAMBEAU_OFFSET_X, y: 2740 + LAMBEAU_OFFSET_Y },
    { x: 2490 + LAMBEAU_OFFSET_X, y: 2740 + LAMBEAU_OFFSET_Y },
    { x: 2490 + LAMBEAU_OFFSET_X, y: 2600 + LAMBEAU_OFFSET_Y },
    { x: 2310 + LAMBEAU_OFFSET_X, y: 2600 + LAMBEAU_OFFSET_Y },
  ],
  [
    { x: 880 + LAMBEAU_OFFSET_X, y: 1290 + LAMBEAU_OFFSET_Y },
    { x: 880 + LAMBEAU_OFFSET_X, y: 2480 + LAMBEAU_OFFSET_Y },
    { x: 1040 + LAMBEAU_OFFSET_X, y: 2480 + LAMBEAU_OFFSET_Y },
    { x: 1040 + LAMBEAU_OFFSET_X, y: 1290 + LAMBEAU_OFFSET_Y },
  ],
  [
    { x: 3760 + LAMBEAU_OFFSET_X, y: 1290 + LAMBEAU_OFFSET_Y },
    { x: 3920 + LAMBEAU_OFFSET_X, y: 1290 + LAMBEAU_OFFSET_Y },
    { x: 3920 + LAMBEAU_OFFSET_X, y: 2480 + LAMBEAU_OFFSET_Y },
    { x: 3760 + LAMBEAU_OFFSET_X, y: 2480 + LAMBEAU_OFFSET_Y },
  ],
  [
    { x: 1240 + LAMBEAU_OFFSET_X, y: 1340 + LAMBEAU_OFFSET_Y },
    { x: 2360 + LAMBEAU_OFFSET_X, y: 1340 + LAMBEAU_OFFSET_Y },
    { x: 2360 + LAMBEAU_OFFSET_X, y: 1460 + LAMBEAU_OFFSET_Y },
    { x: 1240 + LAMBEAU_OFFSET_X, y: 1460 + LAMBEAU_OFFSET_Y },
  ],
  [
    { x: 2440 + LAMBEAU_OFFSET_X, y: 1340 + LAMBEAU_OFFSET_Y },
    { x: 3560 + LAMBEAU_OFFSET_X, y: 1340 + LAMBEAU_OFFSET_Y },
    { x: 3560 + LAMBEAU_OFFSET_X, y: 1460 + LAMBEAU_OFFSET_Y },
    { x: 2440 + LAMBEAU_OFFSET_X, y: 1460 + LAMBEAU_OFFSET_Y },
  ],
];

export function isPointInPlayableLambeauLand(x: number, y: number): boolean {
  if (x < 960 || x > LAMBEAU_WORLD_WIDTH - 220 || y < 220 || y > LAMBEAU_APPROACH.southEndY - 30) {
    return false;
  }
  if (
    pointInRect(
      x,
      y,
      LAMBEAU_ENCLAVE.stadiumRect.x,
      LAMBEAU_ENCLAVE.stadiumRect.y,
      LAMBEAU_ENCLAVE.stadiumRect.w,
      LAMBEAU_ENCLAVE.stadiumRect.h,
    )
  ) {
    return false;
  }
  if (y > 4940 && (x < LAMBEAU_APPROACH.minX + 12 || x > LAMBEAU_APPROACH.maxX - 12)) {
    return false;
  }
  return true;
}

export function buildLambeauBlueprint(seed = 9202027): CityBlueprintData {
  const rng = createSeededRng(seed);
  const intersections: RoadIntersection[] = [];
  const nodeMap = new Map<string, RoadIntersection>();
  const segments: RoadSegment[] = [];
  const palms: PalmTree[] = [];

  const addNode = (
    id: string,
    x: number,
    y: number,
    control: RoadIntersection['control'],
    signalOffset = 0,
  ): void => {
    const node: RoadIntersection = {
      id,
      x,
      y,
      neighbors: [],
      district: 'lambeau_north',
      control,
      signalOffset,
    };
    intersections.push(node);
    nodeMap.set(id, node);
  };

  const link = (fromId: string, toId: string, width: number, trafficWeight: number): void => {
    const a = nodeMap.get(fromId);
    const b = nodeMap.get(toId);
    if (!a || !b) return;
    if (!a.neighbors.includes(toId)) a.neighbors.push(toId);
    if (!b.neighbors.includes(fromId)) b.neighbors.push(fromId);
    segments.push({
      id: `lam_${fromId}__${toId}`,
      fromId,
      toId,
      width,
      trafficWeight,
      speedLimit: width >= 134 ? 380 : 300,
      isBridge: false,
      curbColor: '#16a34a',
    });
  };

  // --- 1. South Approach Road from Oshkosh (North Jackson -> Valley View -> Lambeau Game Day Gate) ---
  addNode('lam_south_portal', LAMBEAU_APPROACH.centerX, 5520, 'none', 0);
  addNode('lam_approach_s2', LAMBEAU_APPROACH.centerX, 4460, 'stop_sign', 0.5);
  addNode('lam_approach_vv', LAMBEAU_APPROACH.centerX, 3740, 'traffic_light', 1.0);
  addNode('lam_gate', LAMBEAU_ENCLAVE.gateX, LAMBEAU_ENCLAVE.maxY, 'none', 0);

  // --- 2. Internal Lambeau Tailgate Parking Lot Circulation Loop (preserved 100%) ---
  const ox = LAMBEAU_OFFSET_X;
  const oy = LAMBEAU_OFFSET_Y;
  addNode('lam_lot_sw', 960 + ox, 2540 + oy, 'stop_sign', 0);
  addNode('lam_lot_s', LAMBEAU_ENCLAVE.gateX, 2540 + oy, 'stop_sign', 1.5);
  addNode('lam_lot_se', 3840 + ox, 2540 + oy, 'stop_sign', 3.0);
  addNode('lam_lot_w', 960 + ox, 2000 + oy, 'stop_sign', 0.8);
  addNode('lam_lot_c', LAMBEAU_ENCLAVE.gateX, 2000 + oy, 'stop_sign', 2.2);
  addNode('lam_lot_e', 3840 + ox, 2000 + oy, 'stop_sign', 3.6);
  addNode('lam_lot_nw', 960 + ox, 1400 + oy, 'stop_sign', 1.2);
  addNode('lam_lot_n', LAMBEAU_ENCLAVE.gateX, 1400 + oy, 'stop_sign', 2.6);
  addNode('lam_lot_ne', 3840 + ox, 1400 + oy, 'stop_sign', 4.0);

  // West & East Compound Connector Gates (linking Lambeau Tailgate Lot <-> Ridge Road / Titletown & East Neighborhood)
  addNode('lam_gate_w', LAMBEAU_ENCLAVE.minX, LAMBEAU_ENCLAVE.westGateY, 'none', 0);
  addNode('lam_gate_e', LAMBEAU_ENCLAVE.maxX, LAMBEAU_ENCLAVE.eastGateY, 'none', 0);

  // --- 3. Perimeter Streets: Lombardi Ave (North), Ridge Road (Titletown Divider), Valley View (South), West/East Perimeter ---
  const wx = TITLETOWN_ZONE.westRoadX; // 1660 (tightly bordering compact Titletown!)
  // Lombardi Ave (y = 960)
  addNode('lomb_w', wx, 960, 'stop_sign', 0.4);
  addNode('lomb_ridge', TITLETOWN_ZONE.ridgeRoadX, 960, 'traffic_light', 1.2);
  addNode('lomb_mid', LAMBEAU_ENCLAVE.gateX, 960, 'stop_sign', 2.0);
  addNode('lomb_e', 7420, 960, 'stop_sign', 2.8);

  // North Outer Residential Street (y = 480)
  addNode('n2_w', wx, 480, 'stop_sign', 0.2);
  addNode('n2_ridge', TITLETOWN_ZONE.ridgeRoadX, 480, 'stop_sign', 1.4);
  addNode('n2_e', 7420, 480, 'stop_sign', 2.6);

  // Ridge Road Mid-Junction (between Titletown & Lambeau West Gate)
  addNode('ridge_mid', TITLETOWN_ZONE.ridgeRoadX, LAMBEAU_ENCLAVE.westGateY, 'stop_sign', 1.0);
  addNode('ridge_vv', TITLETOWN_ZONE.ridgeRoadX, 3740, 'traffic_light', 2.2);

  // Valley View Rd / Mike McCarthy Way (y = 3740)
  addNode('vv_w', wx, 3740, 'stop_sign', 0.6);
  addNode('vv_e', 7420, 3740, 'stop_sign', 3.2);

  // East Perimeter Ave (Armed Forces Dr, x = 7420) mid-junction
  addNode('east_mid', 7420, LAMBEAU_ENCLAVE.eastGateY, 'stop_sign', 1.8);

  // West Perimeter Ave (x = 1660) mid-junction
  addNode('west_mid', wx, LAMBEAU_ENCLAVE.westGateY, 'stop_sign', 1.6);

  // South Outer Residential Street (y = 4460)
  addNode('s2_w', wx, 4460, 'stop_sign', 0.8);
  addNode('s2_ridge', TITLETOWN_ZONE.ridgeRoadX, 4460, 'stop_sign', 2.0);
  addNode('s2_e', 7420, 4460, 'stop_sign', 3.0);

  // Approach & Internal Tailgate Lot links
  link('lam_south_portal', 'lam_approach_s2', 140, 1.0);
  link('lam_approach_s2', 'lam_approach_vv', 140, 1.0);
  link('lam_approach_vv', 'lam_gate', 140, 1.0);
  link('lam_gate', 'lam_lot_s', 136, 0.95);
  link('lam_lot_s', 'lam_lot_c', 124, 0.8);
  link('lam_lot_c', 'lam_lot_n', 124, 0.8);
  link('lam_lot_sw', 'lam_lot_s', 118, 0.7);
  link('lam_lot_s', 'lam_lot_se', 118, 0.7);
  link('lam_lot_w', 'lam_lot_c', 110, 0.6);
  link('lam_lot_c', 'lam_lot_e', 110, 0.6);
  link('lam_lot_nw', 'lam_lot_n', 120, 0.75);
  link('lam_lot_n', 'lam_lot_ne', 120, 0.75);
  link('lam_lot_sw', 'lam_lot_w', 116, 0.65);
  link('lam_lot_w', 'lam_lot_nw', 116, 0.65);
  link('lam_lot_se', 'lam_lot_e', 116, 0.65);
  link('lam_lot_e', 'lam_lot_ne', 116, 0.65);

  // Compound West/East Gates -> Ridge Road & Armed Forces Dr
  link('lam_lot_w', 'lam_gate_w', 112, 0.65);
  link('lam_gate_w', 'ridge_mid', 112, 0.65);
  link('lam_lot_e', 'lam_gate_e', 112, 0.65);
  link('lam_gate_e', 'east_mid', 112, 0.65);

  // Lombardi Ave & North Outer Street
  link('lomb_w', 'lomb_ridge', 124, 0.8);
  link('lomb_ridge', 'lomb_mid', 128, 0.85);
  link('lomb_mid', 'lomb_e', 128, 0.85);
  link('n2_w', 'n2_ridge', 102, 0.45);
  link('n2_ridge', 'n2_e', 102, 0.45);
  link('lomb_w', 'n2_w', 102, 0.45);
  link('lomb_ridge', 'n2_ridge', 108, 0.55);
  link('lomb_e', 'n2_e', 102, 0.45);

  // Ridge Road (North-South spine between Titletown & Lambeau)
  link('lomb_ridge', 'ridge_mid', 126, 0.85);
  link('ridge_mid', 'ridge_vv', 126, 0.85);
  link('ridge_vv', 's2_ridge', 108, 0.55);

  // Valley View Rd & South Outer Street
  link('vv_w', 'ridge_vv', 124, 0.8);
  link('ridge_vv', 'lam_approach_vv', 128, 0.9);
  link('lam_approach_vv', 'vv_e', 124, 0.8);
  link('s2_w', 's2_ridge', 102, 0.45);
  link('s2_ridge', 'lam_approach_s2', 102, 0.45);
  link('lam_approach_s2', 's2_e', 102, 0.45);
  link('vv_w', 's2_w', 102, 0.45);
  link('vv_e', 's2_e', 102, 0.45);

  // West & East Perimeter Avenues
  link('lomb_w', 'west_mid', 112, 0.65);
  link('west_mid', 'vv_w', 112, 0.65);
  link('lomb_e', 'east_mid', 114, 0.65);
  link('east_mid', 'vv_e', 114, 0.65);

  // --- 4. Colliders: Compound Fence (with South, West & East Gates), Stadium Bowl, Titletown Buildings & Perimeter Homes ---
  const E = LAMBEAU_ENCLAVE;
  const A = LAMBEAU_APPROACH;
  const T = TITLETOWN_ZONE;

  const extraColliders = [
    // North fence of Lambeau compound
    { x: E.minX - 16, y: E.minY - 16, w: E.maxX - E.minX + 32, h: 30 },
    // West fence (split for Ridge Road / Titletown West Gate!)
    { x: E.minX - 16, y: E.minY - 16, w: 30, h: E.westGateY - E.westGateHalfW - E.minY + 16 },
    {
      x: E.minX - 16,
      y: E.westGateY + E.westGateHalfW,
      w: 30,
      h: E.maxY - (E.westGateY + E.westGateHalfW) + 16,
    },
    // East fence (split for East Perimeter Gate!)
    { x: E.maxX - 14, y: E.minY - 16, w: 30, h: E.eastGateY - E.eastGateHalfW - E.minY + 16 },
    {
      x: E.maxX - 14,
      y: E.eastGateY + E.eastGateHalfW,
      w: 30,
      h: E.maxY - (E.eastGateY + E.eastGateHalfW) + 16,
    },
    // South fence (split for South Game Day Gate!)
    { x: E.minX - 16, y: E.maxY - 14, w: A.minX - E.minX + 16, h: 30 },
    { x: A.maxX, y: E.maxY - 14, w: E.maxX - A.maxX + 16, h: 30 },
    // South highway approach guardrails south of South Outer Street (y = 4860..5560)
    { x: A.minX - 34, y: 4860, w: 34, h: 720 },
    { x: A.maxX, y: 4860, w: 34, h: 720 },
    { x: A.minX - 34, y: 5580, w: 392, h: 32 },
    // Non-interactive Stadium Bowl solid collider
    { ...E.stadiumRect },
    // RV Row & Tailgate Bus hulls
    ...LAMBEAU_RV_SLOTS.map((s) => ({
      x: s.x - s.w * 0.5,
      y: s.y - s.h * 0.5,
      w: s.w,
      h: s.h,
    })),
    // Titletown Major Buildings (Townhomes, Lodge Kohler, Hinterland Brewery, Admissions Pavilion, Ariens Hill Core)
    { ...T.townhomesRect },
    { ...T.lodgeKohlerRect },
    { ...T.hinterlandRect },
    // Admissions Brick Lodge (left half of admissionsRect; right Beer Garden pergola remains walkable!)
    { x: T.admissionsRect.x + 8, y: T.admissionsRect.y + 18, w: T.admissionsRect.w * 0.46, h: T.admissionsRect.h - 36 },
    // Ariens Hill structural hull & 46 Below Lodge (leaving southern snow landing apron open for Tubing POI!)
    { x: T.ariensHillRect.x + 10, y: T.ariensHillRect.y + 10, w: T.ariensHillRect.w - 20, h: 420 },
    // Perimeter Green & Gold Houses solid footprints
    ...LAMBEAU_NEIGHBORHOOD_HOMES.map((hm) => ({
      x: hm.x - hm.w * 0.45,
      y: hm.y - hm.h * 0.45,
      w: hm.w * 0.9,
      h: hm.h * 0.9,
    })),
  ];

  // --- 5. Interactive POIs (Return Portal, Gordy's Brats, Cornhole Courts, + 3 Titletown Mini-Games!) ---
  const pois: PointOfInterest[] = [
    {
      id: 'lam_poi_oshkosh_south',
      kind: 'highway_gate',
      name: 'NORTH JACKSON SOUTH — OSHKOSH',
      subtitle: 'Drive South to Return to Oshkosh City',
      x: A.centerX,
      y: 5470,
      radius: 74,
      color: '#f59e0b',
      targetCityId: 'oshkosh',
      targetSpawn: { x: 4120, y: 1040, angle: Math.PI / 2 },
      autoTriggerOnEnter: true,
    },
    {
      id: 'lam_poi_free_brats',
      kind: 'tailgate_grill',
      name: "GORDY'S RV ROW BRAT GRILL",
      subtitle: 'Grab a Free Sizzling Brat (+25 HP & +30 Energy)',
      x: 1120 + ox,
      y: 1250 + oy,
      radius: 54,
      color: '#fb923c',
    },
    {
      id: 'lam_poi_cornhole_west',
      kind: 'cornhole_court',
      name: 'TAILGATE CORNHOLE COURT',
      subtitle: 'Play Bags ($20 → Win $65 + 45 Rep • Free Practice)',
      x: 1610 + ox,
      y: 2190 + oy,
      radius: 56,
      color: '#facc15',
    },
    {
      id: 'lam_poi_cornhole_east',
      kind: 'cornhole_court',
      name: 'TAILGATE CORNHOLE COURT',
      subtitle: 'Play Bags ($20 → Win $65 + 45 Rep • Free Practice)',
      x: 3190 + ox,
      y: 2190 + oy,
      radius: 56,
      color: '#facc15',
    },
    // TITLETOWN MINI-GAME 1: ARIENS HILL SNOW TUBING / SLEDDING
    {
      id: 'lam_poi_ariens_tubing',
      kind: 'ariens_tubing',
      name: 'ARIENS HILL — SNOW TUBING',
      subtitle: 'Blast Down the 46-ft Tubing Slope! (Free or $10 Pass → Win $50 + 40 Rep)',
      x: 2070,
      y: 3180,
      radius: 66,
      color: '#38bdf8',
    },
    // TITLETOWN MINI-GAME 2: HY-VEE PLAZA ICE SKATING RINK
    {
      id: 'lam_poi_titletown_skating',
      kind: 'titletown_skating',
      name: 'HY-VEE PLAZA — ICE SKATING',
      subtitle: 'Glide & Spin Around the Titletown Ice Loop! (Win $50 + 40 Rep)',
      x: 2650,
      y: 3015,
      radius: 68,
      color: '#93c5fd',
    },
    // TITLETOWN MINI-GAME 3: PLAY 60 PLAYGROUND SPEED SLIDE
    {
      id: 'lam_poi_titletown_slide',
      kind: 'titletown_slide',
      name: 'TITLETOWN PLAYGROUND SLIDE',
      subtitle: 'Climb the Play 60 Tower & Carve the Speed Chute! (Win $35 + 30 Rep)',
      x: 2300,
      y: 2320,
      radius: 64,
      color: '#4ade80',
    },
  ];

  // --- 6. Perimeter Northern Pines & Park Trees (strictly clear of roads, stadium, Titletown plazas & houses) ---
  for (let attempt = 0; attempt < 720 && palms.length < 210; attempt++) {
    const tx = Math.round(860 + rng() * (LAMBEAU_WORLD_WIDTH - 1080));
    const ty = Math.round(110 + rng() * (LAMBEAU_WORLD_HEIGHT - 220));
    // Keep inside compound, Titletown park core, and house footprints clear
    const insideCompound =
      tx >= E.minX - 40 && tx <= E.maxX + 40 && ty >= E.minY - 40 && ty <= E.maxY + 40;
    const insideTitletown =
      tx >= T.minX - 20 && tx <= T.maxX + 20 && ty >= T.minY - 20 && ty <= T.maxY + 20;
    if (insideCompound || insideTitletown) continue;
    const touchesHome = LAMBEAU_NEIGHBORHOOD_HOMES.some(
      (hm) => Math.abs(tx - hm.x) < hm.w * 0.85 && Math.abs(ty - hm.y) < hm.h * 0.85,
    );
    if (touchesHome) continue;
    const touchesRoad = segments.some((seg) => {
      const a = nodeMap.get(seg.fromId);
      const b = nodeMap.get(seg.toId);
      return Boolean(a && b && distToSegment(tx, ty, a.x, a.y, b.x, b.y) < seg.width * 0.5 + 36);
    });
    if (touchesRoad) continue;
    palms.push({
      x: tx,
      y: ty,
      radius: 18 + rng() * 12,
      phase: rng() * Math.PI * 2,
      kind: rng() < 0.7 ? 'pine' : 'park_tree',
    });
  }

  // --- 7. Smashable Dynamic Tailgate Props for all 30 Tailgate Parties ---
  const props: BeachProp[] = [];
  LAMBEAU_TAILGATE_PARTIES.forEach((pt, idx) => {
    if (pt.hasCanopy) {
      props.push({ x: pt.x, y: pt.z, kind: 'tailgate_canopy', color: pt.canopyColor, angle: 0 });
    }
    props.push({
      x: pt.x,
      y: pt.z,
      kind: 'tailgate_table',
      color: idx % 2 === 0 ? '#15803d' : '#eab308',
      angle: 0,
    });
    props.push({
      x: pt.x - 16,
      y: pt.z + 10,
      kind: 'tailgate_cooler',
      color: idx % 3 === 0 ? '#eab308' : '#dc2626',
      angle: (idx % 4) * 0.4,
    });
    props.push({
      x: pt.x + 17,
      y: pt.z - 12,
      kind: 'tailgate_chair',
      color: idx % 2 === 0 ? '#15803d' : '#eab308',
      angle: 0.45,
    });
    if (pt.size === 'large') {
      props.push({
        x: pt.x - 17,
        y: pt.z - 13,
        kind: 'tailgate_chair',
        color: idx % 2 === 0 ? '#eab308' : '#15803d',
        angle: -0.5,
      });
    }
    if (pt.hasGrill) {
      props.push({ x: pt.x + 28, y: pt.z + 14, kind: 'tailgate_grill_prop', color: '#111827', angle: 0 });
    }
    if (pt.hasSpeaker) {
      props.push({
        x: pt.x - 20,
        y: pt.z - 12,
        kind: 'tailgate_speaker',
        color: idx % 2 === 0 ? '#15803d' : '#facc15',
        angle: 0.3,
      });
    }
  });

  return {
    cityId: 'lambeau_north',
    width: LAMBEAU_WORLD_WIDTH,
    height: LAMBEAU_WORLD_HEIGHT,
    intersections,
    segments,
    buildings: [],
    extraColliders,
    palms,
    pois,
    bridges: [],
    fountain: { x: -5000, y: -5000, outerRadius: 1, basinRadius: 0 },
    park: { x: -5000, y: -5000, radiusX: 0, radiusY: 0, pondX: -5000, pondY: -5000, pondRadius: 0 },
    extraParks: [],
    lakes: [],
    riverPoints: [],
    riverHalfWidth: 0,
    grocery: { x: -5000, y: -5000, w: 10, h: 10, doorCenterX: -4995, doorWidth: 4, wallThickness: 2 },
    parkingLots: [],
    marketStalls: [],
    residentialPools: [],
    gasStations: [],
    props,
    pier: { x: -5000, y: -5000, width: 10, length: 10 },
    safehouseSpawn: { x: TITLETOWN_ZONE.ridgeRoadX, y: 3020 },
    safehousePorch: { x: TITLETOWN_ZONE.ridgeRoadX, y: 3020 },
    policeHqSpawn: { x: A.centerX, y: 4920 },
    hasOceanBeach: false,
    hasBoardwalk: false,
    hasPier: false,
    hasFountain: false,
    hasStreetMarket: false,
    hasGroceryShell: false,
    waterStartX: LAMBEAU_WORLD_WIDTH,
    beachStartX: LAMBEAU_WORLD_WIDTH,
    boardwalkStartX: LAMBEAU_WORLD_WIDTH,
  };
}
