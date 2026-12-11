/**
 * LambeauBlueprint — Dedicated modular zone (`CityId = 'lambeau_north'`, 4800 × 4400)
 * for the gated Lambeau North Football Stadium & Tailgate Compound.
 *
 * Loaded seamlessly when driving north through the North Jackson portal in Oshkosh:
 * - Short scenic North Jackson approach road flanked by solid steel guardrails
 * - Single Game Day Entry Gate opening into a fenced 3800 × 2500 stadium compound
 * - Expansive striped tailgate lot, circulation aisles, and non-interactive Stadium Bowl
 * - South return portal automatically loads the player back onto North Jackson in Oshkosh
 * - Pure headless data with zero Three.js, DOM, or Audio imports
 */

import { createSeededRng, dist, pointInRect } from '../shared/math';
import type { BeachProp, PointOfInterest, PalmTree, RoadIntersection, RoadSegment } from '../shared/types';
import { type CityBlueprintData, distToSegment } from './CityBlueprints';

export const LAMBEAU_WORLD_WIDTH = 4800;
export const LAMBEAU_WORLD_HEIGHT = 4400;

export const LAMBEAU_ENCLAVE = {
  minX: 500,
  maxX: 4300,
  minY: 320,
  maxY: 2820,
  gateX: 2400,
  gateHalfW: 160,
  stadiumRect: { x: 1240, y: 400, w: 2320, h: 820 },
} as const;

export const LAMBEAU_APPROACH = {
  centerX: 2400,
  minX: 2240,
  maxX: 2560,
  gateY: 2820,
  southEndY: 4060,
} as const;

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
  { id: 'rv_w1', kind: 'rv', x: 680, y: 580, w: 170, h: 76, facing: 'east', accent: '#16a34a' },
  { id: 'rv_w2', kind: 'rv', x: 680, y: 770, w: 170, h: 76, facing: 'east', accent: '#eab308' },
  { id: 'rv_w3', kind: 'rv', x: 680, y: 960, w: 170, h: 76, facing: 'east', accent: '#15803d' },
  { id: 'rv_w4', kind: 'rv', x: 680, y: 1150, w: 170, h: 76, facing: 'east', accent: '#facc15' },
  { id: 'bus_e1', kind: 'bus', x: 4060, y: 580, w: 176, h: 76, facing: 'west', accent: '#15803d' },
  { id: 'rv_e2', kind: 'rv', x: 4060, y: 770, w: 176, h: 76, facing: 'west', accent: '#facc15' },
  { id: 'bus_e3', kind: 'bus', x: 4060, y: 960, w: 176, h: 76, facing: 'west', accent: '#14532d' },
  { id: 'rv_e4', kind: 'rv', x: 4060, y: 1150, w: 176, h: 76, facing: 'west', accent: '#16a34a' },
];

export const LAMBEAU_CORNHOLE_COURTS: ReadonlyArray<[number, number]> = [
  [1610, 1770],
  [3190, 1770],
  [1610, 2190],
  [3190, 2190],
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

export const LAMBEAU_TAILGATE_PARTIES: LambeauTailgateParty[] = [
  // NW Quadrant (6 parties — varied small truck-bed, medium, and large canopies)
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

  // West & East outer flank columns
  for (let y = 1480; y <= 2480; y += 60) {
    raw.push({ x: 630, y, angle: 0 });
    raw.push({ x: 775, y, angle: Math.PI });
    raw.push({ x: 4025, y, angle: 0 });
    raw.push({ x: 4170, y, angle: Math.PI });
  }

  const filtered = raw.filter((s) => {
    if (s.x > 1010 && s.x < 1260 && s.y > 1180 && s.y < 1330) return false;
    if (LAMBEAU_TAILGATE_PARTIES.some((pt) => dist(s.x, s.y, pt.x, pt.z) < 62)) return false;
    if (LAMBEAU_CORNHOLE_COURTS.some(([cx, cy]) => dist(s.x, s.y, cx, cy) < 82)) return false;
    return true;
  });

  // Pack ~90% of painted stalls (~240 parked tailgate rides) with only ~10% visibly open slots!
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
    { x: 2310, y: 2740 },
    { x: 2490, y: 2740 },
    { x: 2490, y: 2600 },
    { x: 2310, y: 2600 },
  ],
  [
    { x: 880, y: 1290 },
    { x: 880, y: 2480 },
    { x: 1040, y: 2480 },
    { x: 1040, y: 1290 },
  ],
  [
    { x: 3760, y: 1290 },
    { x: 3920, y: 1290 },
    { x: 3920, y: 2480 },
    { x: 3760, y: 2480 },
  ],
  [
    { x: 1240, y: 1340 },
    { x: 2360, y: 1340 },
    { x: 2360, y: 1460 },
    { x: 1240, y: 1460 },
  ],
  [
    { x: 2440, y: 1340 },
    { x: 3560, y: 1340 },
    { x: 3560, y: 1460 },
    { x: 2440, y: 1460 },
  ],
];

export function isPointInPlayableLambeauLand(x: number, y: number): boolean {
  if (y < LAMBEAU_ENCLAVE.maxY) {
    return (
      x >= LAMBEAU_ENCLAVE.minX + 36 &&
      x <= LAMBEAU_ENCLAVE.maxX - 36 &&
      y >= LAMBEAU_ENCLAVE.minY + 36 &&
      !pointInRect(
        x,
        y,
        LAMBEAU_ENCLAVE.stadiumRect.x,
        LAMBEAU_ENCLAVE.stadiumRect.y,
        LAMBEAU_ENCLAVE.stadiumRect.w,
        LAMBEAU_ENCLAVE.stadiumRect.h,
      )
    );
  }
  return (
    x >= LAMBEAU_APPROACH.minX + 16 &&
    x <= LAMBEAU_APPROACH.maxX - 16 &&
    y <= LAMBEAU_APPROACH.southEndY - 30
  );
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

  // Short North Jackson approach road leading straight up to the single Game Day Entry Gate
  addNode('lam_south_portal', LAMBEAU_APPROACH.centerX, 4040, 'none', 0);
  addNode('lam_approach_mid', LAMBEAU_APPROACH.centerX, 3440, 'none', 0);
  addNode('lam_gate', LAMBEAU_ENCLAVE.gateX, LAMBEAU_ENCLAVE.maxY, 'none', 0);

  // Internal Lambeau North tailgate parking lot circulation loop
  addNode('lam_lot_sw', 960, 2540, 'stop_sign', 0);
  addNode('lam_lot_s', LAMBEAU_ENCLAVE.gateX, 2540, 'stop_sign', 1.5);
  addNode('lam_lot_se', 3840, 2540, 'stop_sign', 3.0);
  addNode('lam_lot_w', 960, 2000, 'stop_sign', 0.8);
  addNode('lam_lot_c', LAMBEAU_ENCLAVE.gateX, 2000, 'stop_sign', 2.2);
  addNode('lam_lot_e', 3840, 2000, 'stop_sign', 3.6);
  addNode('lam_lot_nw', 960, 1400, 'stop_sign', 1.2);
  addNode('lam_lot_n', LAMBEAU_ENCLAVE.gateX, 1400, 'stop_sign', 2.6);
  addNode('lam_lot_ne', 3840, 1400, 'stop_sign', 4.0);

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

  link('lam_south_portal', 'lam_approach_mid', 140, 1.0);
  link('lam_approach_mid', 'lam_gate', 140, 1.0);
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

  // 4-sided perimeter fence (ONLY gate opening at x = 2240..2560, y = 2820) + approach guardrails + stadium bowl
  const extraColliders = [
    { x: 480, y: 304, w: 3840, h: 32 },
    { x: 480, y: 304, w: 32, h: 2548 },
    { x: 4288, y: 304, w: 32, h: 2548 },
    { x: 480, y: 2816, w: 1760, h: 32 },
    { x: 2560, y: 2816, w: 1760, h: 32 },
    // Narrow North Jackson approach guardrails & south return cap
    { x: 2204, y: 2820, w: 36, h: 1260 },
    { x: 2560, y: 2820, w: 36, h: 1260 },
    { x: 2204, y: 4080, w: 392, h: 32 },
    // Non-interactive Stadium Bowl solid collider
    { ...LAMBEAU_ENCLAVE.stadiumRect },
    // RV Row & Tailgate Bus hulls (block driving & security line-of-sight)
    ...LAMBEAU_RV_SLOTS.map((s) => ({
      x: s.x - s.w * 0.5,
      y: s.y - s.h * 0.5,
      w: s.w,
      h: s.h,
    })),
  ];

  const pois: PointOfInterest[] = [
    {
      id: 'lam_poi_oshkosh_south',
      kind: 'highway_gate',
      name: 'NORTH JACKSON SOUTH — OSHKOSH',
      subtitle: 'Drive South to Return to Oshkosh City',
      x: LAMBEAU_APPROACH.centerX,
      y: 3980,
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
      x: 1120,
      y: 1250,
      radius: 54,
      color: '#fb923c',
    },
    {
      id: 'lam_poi_cornhole_west',
      kind: 'cornhole_court',
      name: 'TAILGATE CORNHOLE COURT',
      subtitle: 'Play Bags ($20 → Win $65 + 45 Rep • Free Practice)',
      x: 1610,
      y: 2190,
      radius: 56,
      color: '#facc15',
    },
    {
      id: 'lam_poi_cornhole_east',
      kind: 'cornhole_court',
      name: 'TAILGATE CORNHOLE COURT',
      subtitle: 'Play Bags ($20 → Win $65 + 45 Rep • Free Practice)',
      x: 3190,
      y: 2190,
      radius: 56,
      color: '#facc15',
    },
  ];

  // Northern pine forest perimeter framing the fenced compound & scenic North Jackson approach (strictly clear of roads)
  for (let attempt = 0; attempt < 420 && palms.length < 145; attempt++) {
    const tx = Math.round(140 + rng() * (LAMBEAU_WORLD_WIDTH - 280));
    const ty = Math.round(140 + rng() * (LAMBEAU_WORLD_HEIGHT - 280));
    const outsideCompound =
      tx < LAMBEAU_ENCLAVE.minX - 60 ||
      tx > LAMBEAU_ENCLAVE.maxX + 60 ||
      ty < LAMBEAU_ENCLAVE.minY - 60 ||
      (ty > LAMBEAU_ENCLAVE.maxY + 70 &&
        (tx < LAMBEAU_APPROACH.minX - 70 || tx > LAMBEAU_APPROACH.maxX + 70));
    if (!outsideCompound) continue;
    const touchesRoad = segments.some((seg) => {
      const a = nodeMap.get(seg.fromId);
      const b = nodeMap.get(seg.toId);
      return Boolean(a && b && distToSegment(tx, ty, a.x, a.y, b.x, b.y) < seg.width * 0.5 + 34);
    });
    if (touchesRoad) continue;
    palms.push({
      x: tx,
      y: ty,
      radius: 18 + rng() * 12,
      phase: rng() * Math.PI * 2,
      kind: rng() < 0.72 ? 'pine' : 'park_tree',
    });
  }

  // Populate smashable dynamic tailgate props for all 30 tailgate parties (fly through the air on vehicle impact!)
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
    safehouseSpawn: { x: LAMBEAU_APPROACH.centerX, y: 3680 },
    safehousePorch: { x: LAMBEAU_APPROACH.centerX, y: 3680 },
    policeHqSpawn: { x: LAMBEAU_APPROACH.centerX, y: 3560 },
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
