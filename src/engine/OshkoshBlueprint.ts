/**
 * OshkoshBlueprint — Declarative master plan for the 9200 × 7000 Oshkosh, WI open world.
 *
 * Key geographic structure:
 * - Lake Butte des Morts along NW border abutting Knapp St (x = 3260) cleanly — zero dead concrete!
 * - Full-shoreline Menominee Park (Murdock Ave -> SE Fox River Mouth) + Lagoon + Oshkosh Marina Cove
 * - Diagonal Fox River winding NW -> SE from Lake Butte des Morts through Downtown Main St Drawbridge
 * - 8 main-city districts (West Side, EAA Grounds, Fox Riverfront & Campus, Athens + 5-Story Condo,
 *   Downtown Main St + Drawbridge, Brooklyn, East Lakefront, South Park)
 * - North Jackson St Stadium Portal (`osh_poi_lambeau_north`) automatically loads the dedicated
 *   modular `lambeau_north` zone when driving north!
 * - Pure headless data with zero Three.js, DOM, or Audio imports
 */

import { createSeededRng, dist, pointInRect } from '../shared/math';
import type {
  BridgeZone,
  Building,
  BuildingArchetype,
  DistrictId,
  GasStationSpec,
  PalmTree,
  ParkZone,
  PointOfInterest,
  RoadIntersection,
  RoadSegment,
  Vec2,
  WaterLakeZone,
} from '../shared/types';
import { type CityBlueprintData, distToSegment } from './CityBlueprints';
import { addFoxValleyCampus } from './FoxValleyCampus';
import { buildFoxRiverPoints } from './FoxRiverPath';

export const OSHKOSH_WIDTH = 9200;
export const OSHKOSH_HEIGHT = 7000;

/** Smooth diagonal Fox River course through every river bridge (see FoxRiverPath). */
export const OSHKOSH_RIVER_POINTS: Vec2[] = buildFoxRiverPoints();
export const OSHKOSH_RIVER_HALF_WIDTH = 108;

/**
 * The river's old right-angle course. The procedural fill below still steers clear of it so the
 * city keeps exactly the same buildings and trees it always had (the fill draws from one random
 * sequence, so any change would reshuffle every block). Nothing that fill places sits in the new
 * river; see the check after the fill.
 */
const LAYOUT_RIVER_POINTS: Vec2[] = [
  { x: 2780, y: 1660 },
  { x: 2840, y: 2200 },
  { x: 2880, y: 2850 },
  { x: 3680, y: 2860 },
  { x: 3720, y: 3520 },
  { x: 4560, y: 3540 },
  { x: 4600, y: 4210 },
  { x: 5420, y: 4220 },
  { x: 6180, y: 4220 },
  { x: 6220, y: 4940 },
  { x: 7980, y: 4950 },
];

export const OSHKOSH_LAKES: WaterLakeZone[] = [
  {
    id: 'lake_butte_des_morts',
    name: 'LAKE BUTTE DES MORTS',
    shape: 'rect',
    x: 0,
    y: 840,
    w: 3150,
    h: 860,
    maxDepth: 3.8,
    color: '#1e5b7a',
  },
  {
    id: 'lake_winnebago',
    name: 'LAKE WINNEBAGO',
    shape: 'rect',
    x: 7920,
    y: 0,
    w: 1280,
    h: 7000,
    maxDepth: 4.2,
    color: '#195473',
  },
  {
    id: 'menominee_lagoon',
    name: 'MENOMINEE LAGOON',
    shape: 'ellipse',
    x: 7660,
    y: 2880,
    w: 240,
    h: 520,
    maxDepth: 2.1,
    color: '#0e7490',
  },
];

export function isPointInPlayableOshkoshLand(x: number, y: number): boolean {
  if (y < 1010) {
    return y >= 700 && x >= 3976 && x <= 4264;
  }
  return x >= 300 && x <= 8000 && y <= OSHKOSH_HEIGHT - 440;
}

export function getOshkoshDistrictForPoint(x: number, y: number): DistrictId {
  // North Jackson portal mouth leading out to the dedicated Lambeau North Stadium zone
  if (y < 1040 && x >= 3900 && x <= 4340) return 'lambeau_north';
  // Distinctly separate far-west EAA Airfield Grounds (zero residential housing inside)
  if (x < 2360 && y >= 3840 && y < 5620) return 'eaa_grounds';
  if (x < 2800 && y < 3840) return 'west_suburbs';
  // Campus sits centrally on the immediate north bank of the Fox River
  if ((x >= 2800 && x < 4140 && y < 2520) || (x >= 2800 && x < 4560 && y >= 2520 && y < 3540)) {
    return 'fox_riverfront';
  }
  // Athens sits north-central & overlooks the east bend of the Fox River
  if ((x >= 4140 && x < 5460 && y >= 1140 && y < 2520) || (x >= 4560 && x < 4920 && y >= 2520 && y < 3440)) {
    return 'athens';
  }
  // Downtown Main St sits east of Campus, set back a few blocks from the main riverfront campus quad
  if (x >= 4920 && x < 5860 && y >= 2520 && y < 3980) return 'downtown_oshkosh';
  // Brooklyn sits immediately south across the Fox River crossing
  if (x >= 4140 && x < 6180 && y >= 4220 && y < 5340) return 'brooklyn';
  if ((x >= 5460 && y < 2520) || (x >= 5860 && y < 3980) || (x >= 6180 && y < 5340)) return 'east_lakefront';
  return 'south_park';
}

const OSHKOSH_BRICK_BODIES: Record<DistrictId, string[]> = {
  palm_heights: ['#6e4a35'],
  downtown_neon: ['#6b3428'],
  midtown_commercial: ['#7c3f2e'],
  ocean_strip: ['#6e4a35'],
  marina_bay: ['#5c2e24'],
  west_parkway: ['#64748b'],
  downtown_oshkosh: ['#7a3428', '#8c4432', '#9c7853', '#5c3329'],
  brooklyn: ['#783526', '#8a432d', '#623127', '#84593e'],
  athens: ['#cbd5e1', '#94a3b8', '#b89f82', '#64748b'],
  eaa_grounds: ['#475569', '#334155', '#64748b'],
  lambeau_north: ['#1f3d2b', '#263849', '#2b4734'],
  east_lakefront: ['#7c5842', '#52606d', '#8a6c4b', '#4d6153'],
  west_suburbs: ['#6b7280', '#7e6956', '#556674', '#746c5c'],
  south_park: ['#62453a', '#4f5d6b', '#745643', '#546453'],
  fox_riverfront: ['#27272a', '#643228', '#33302c', '#7c4030'],
};

const OSHKOSH_ACCENTS: Record<DistrictId, string[]> = {
  palm_heights: ['#fbbf24'],
  downtown_neon: ['#38bdf8'],
  midtown_commercial: ['#34d399'],
  ocean_strip: ['#fbbf24'],
  marina_bay: ['#a855f7'],
  west_parkway: ['#38bdf8'],
  downtown_oshkosh: ['#f59e0b', '#fbbf24', '#ef4444', '#38bdf8'],
  brooklyn: ['#fb923c', '#f59e0b', '#fde047', '#ef4444'],
  athens: ['#38bdf8', '#f59e0b', '#e2e8f0', '#fbbf24'],
  eaa_grounds: ['#facc15', '#38bdf8', '#ef4444'],
  lambeau_north: ['#22c55e', '#facc15', '#4ade80'],
  east_lakefront: ['#fbbf24', '#38bdf8', '#f59e0b'],
  west_suburbs: ['#fb923c', '#38bdf8', '#facc15'],
  south_park: ['#a3e635', '#f59e0b', '#38bdf8'],
  fox_riverfront: ['#facc15', '#f59e0b', '#e2e8f0'],
};

export function buildOshkoshBlueprint(seed = 9202026): CityBlueprintData {
  const rng = createSeededRng(seed);

  const intersections: RoadIntersection[] = [];
  const nodeMap = new Map<string, RoadIntersection>();
  const segments: RoadSegment[] = [];
  const buildings: Building[] = [];
  const extraColliders: Array<{ x: number; y: number; w: number; h: number }> = [];
  const palms: PalmTree[] = [];
  const pois: PointOfInterest[] = [];
  const bridges: BridgeZone[] = [];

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
      district: getOshkoshDistrictForPoint(x, y),
      control,
      signalOffset,
    };
    intersections.push(node);
    nodeMap.set(id, node);
  };

  // Expanded 9 × 8 Midwest street grid in 9200 × 7000 Oshkosh
  const allXs = [640, 1520, 2400, 3260, 4120, 5020, 5820, 6560, 7240] as const;
  const mainY = [
    1140, // Murdock Ave (starts at Knapp St x=3260 abutting Lake Butte des Morts)
    1860, // New York Ave
    2520, // Irving Ave
    3180, // Waugoo / Athens
    3840, // Otter / Downtown
    4580, // Brooklyn 6th Ave
    5320, // W 9th Ave
    6120, // Southbrook / Osborn
  ] as const;

  const isInsideEaaRunwayCutout = (xi: number, yi: number): boolean => xi <= 1 && yi === 5;

  // I-41 North Causeway approach (dry shore north of Lake Butte des Morts)
  addNode('i41_north', 640, 740, 'none', 0);

  // North Jackson St Stadium Portal -> drive through to load dedicated Lambeau North zone!
  addNode('lambeau_north_gate', 4120, 700, 'none', 0);

  // Main street grid nodes (Lake Butte des Morts covers x <= 3150, y = 840..1700)
  for (let yi = 0; yi < mainY.length; yi++) {
    const y = mainY[yi];
    for (let xi = 0; xi < allXs.length; xi++) {
      const x = allXs[xi];
      if (yi === 0 && x <= 3150) continue; // Only start Murdock Ave right east of Lake Butte des Morts (Knapp St x=3260)
      if (isInsideEaaRunwayCutout(xi, yi) && xi === 1) continue;
      const isMajor =
        x === 640 ||
        x === 4120 ||
        x === 5020 ||
        yi === 1 ||
        yi === 3 ||
        yi === 4 ||
        yi === 5 ||
        yi === 6 ||
        yi === 7;
      addNode(
        `g_${xi}_${yi}`,
        x,
        y,
        isMajor ? 'traffic_light' : 'stop_sign',
        xi * 2.1 + yi * 3.3,
      );
    }
  }

  // Dedicated South I-41 border approach at (640, 6460)
  addNode('i41_south', 640, 6460, 'none', 0);

  const link = (
    fromId: string,
    toId: string,
    width: number,
    trafficWeight: number,
    isBridge = false,
  ): void => {
    const a = nodeMap.get(fromId);
    const b = nodeMap.get(toId);
    if (!a || !b) return;
    if (!a.neighbors.includes(toId)) a.neighbors.push(toId);
    if (!b.neighbors.includes(fromId)) b.neighbors.push(fromId);
    segments.push({
      id: `os_${fromId}__${toId}`,
      fromId,
      toId,
      width,
      trafficWeight,
      speedLimit: width >= 144 ? 430 : 335,
      isBridge,
      curbColor: isBridge ? '#f59e0b' : '#64748b',
    });
  };

  // I-41 vertical highway corridor (causeway across Lake Butte des Morts + southbound gate)
  link('i41_north', 'g_0_1', 156, 1.35, true);
  for (let yi = 1; yi < mainY.length - 1; yi++) {
    link(`g_0_${yi}`, `g_0_${yi + 1}`, 156, 1.3);
  }
  link('g_0_7', 'i41_south', 156, 1.25);

  // North Jackson St approach north from Murdock Ave (g_4_0) to Lambeau North Stadium Portal
  link('g_4_0', 'lambeau_north_gate', 140, 1.0);

  // East-West avenues across all mainY rows (make southern-most shopping avenue yi===7 high-capacity/high-traffic)
  for (let yi = 0; yi < mainY.length; yi++) {
    const startXi = yi === 0 ? 3 : 0;
    const w = yi === 7 ? 148 : yi === 1 || yi === 3 || yi === 4 ? 136 : yi === 5 ? 128 : 118;
    const baseTw = yi === 7 ? 1.65 : yi === 3 || yi === 4 || yi === 5 ? 1.35 : 0.95;

    for (let xi = startXi; xi < allXs.length - 1; xi++) {
      if (yi === 5 && xi <= 1) continue; // Keep EAA apron open between I-41 & x=2400 along Brooklyn Ave

      const isRiverCross =
        (yi === 1 && xi === 2) ||
        (yi === 2 && xi === 2) ||
        (yi === 3 && xi === 3) ||
        (yi === 4 && xi === 4) ||
        (yi === 5 && xi === 6);

      const colTw = xi >= 4 && xi <= 5 ? baseTw + 0.2 : baseTw;
      link(`g_${xi}_${yi}`, `g_${xi + 1}_${yi}`, w, colTw, isRiverCross);
    }
  }

  // North-South streets across allXs columns (xi = 1..8)
  for (let xi = 1; xi < allXs.length; xi++) {
    const startYi = xi <= 2 ? 1 : 0;
    const colW = xi === 5 ? 148 : xi === 4 ? 136 : xi >= 7 ? 112 : 122;
    const colTw = xi === 4 || xi === 5 ? 1.45 : xi === 6 ? 1.15 : 0.9;

    for (let yi = startYi; yi < mainY.length - 1; yi++) {
      if (xi === 1 && (yi === 4 || yi === 5)) continue;

      const isRiverCross =
        (xi === 3 && yi === 2) ||
        (xi === 4 && yi === 3) ||
        (xi === 5 && yi === 4) ||
        (xi === 6 && yi === 4) ||
        (xi === 7 && yi === 5) ||
        (xi === 8 && yi === 5);

      link(`g_${xi}_${yi}`, `g_${xi}_${yi + 1}`, colW, colTw, isRiverCross);
    }
  }

  // Solid Bridges keeping I-41 causeway, every Fox River crossing, and Oshkosh Marina pier dry
  bridges.push(
    { id: 'oshkosh_i41_causeway', x: 640, y: 1270, w: 230, h: 980, angle: 0 },
    { id: 'oshkosh_ny_river_bridge', x: 2802, y: 1860, w: 360, h: 196, angle: 0 },
    { id: 'oshkosh_irving_river_bridge', x: 2860, y: 2520, w: 360, h: 196, angle: 0 },
    { id: 'oshkosh_knapp_river_bridge', x: 3260, y: 2855, w: 196, h: 360, angle: 0 },
    { id: 'oshkosh_athens_river_bridge', x: 3700, y: 3180, w: 360, h: 196, angle: 0 },
    { id: 'oshkosh_jackson_bridge', x: 4120, y: 3530, w: 204, h: 360, angle: 0 },
    { id: 'oshkosh_otter_river_bridge', x: 4578, y: 3840, w: 360, h: 196, angle: 0 },
    { id: 'oshkosh_main_drawbridge', x: 5020, y: 4215, w: 212, h: 380, angle: 0, isDrawbridge: true },
    { id: 'oshkosh_jefferson_bridge', x: 5820, y: 4220, w: 196, h: 360, angle: 0 },
    { id: 'oshkosh_brooklyn_east_bridge', x: 6200, y: 4580, w: 360, h: 196, angle: 0 },
    { id: 'oshkosh_bowen_bridge', x: 6560, y: 4942, w: 196, h: 360, angle: 0 },
    { id: 'oshkosh_marina_mouth_bridge', x: 7240, y: 4946, w: 196, h: 360, angle: 0 },
    { id: 'oshkosh_marina_dock', x: 7640, y: 4820, w: 500, h: 64, angle: 0 },
    { id: 'oshkosh_marina_finger_0', x: 7440, y: 4868, w: 12, h: 68, angle: 0 },
    { id: 'oshkosh_marina_finger_1', x: 7530, y: 4868, w: 12, h: 68, angle: 0 },
    { id: 'oshkosh_marina_finger_2', x: 7620, y: 4868, w: 12, h: 68, angle: 0 },
    { id: 'oshkosh_marina_finger_3', x: 7710, y: 4868, w: 12, h: 68, angle: 0 },
    { id: 'oshkosh_marina_finger_4', x: 7800, y: 4868, w: 12, h: 68, angle: 0 },
    { id: 'oshkosh_menominee_pier', x: 7918, y: 3150, w: 72, h: 28, angle: 0 },
  );

  // North city border barriers, Harbormaster Boathouse & North Jackson portal funnel leading cleanly to Lambeau North
  extraColliders.push(
    { x: 7472, y: 4722, w: 96, h: 52 },
    { x: 0, y: 760, w: 500, h: 36 },
    { x: 490, y: 660, w: 300, h: 36 },
    { x: 780, y: 760, w: 2380, h: 36 },
    { x: 3140, y: 990, w: 820, h: 36 },
    { x: 4280, y: 990, w: 3640, h: 36 },
    { x: 3924, y: 660, w: 36, h: 366 },
    { x: 4280, y: 660, w: 36, h: 366 },
    { x: 3924, y: 640, w: 392, h: 32 },
  );

  // Full-shoreline Menominee Park (Murdock -> SE Fox River Mouth) & South Park
  const park: ParkZone = {
    x: 7630,
    y: 2960,
    radiusX: 290,
    radiusY: 1820,
    pondX: 7660,
    pondY: 2880,
    pondRadius: 145,
  };
  const extraParks: ParkZone[] = [
    {
      x: 3680,
      y: 5720,
      radiusX: 380,
      radiusY: 300,
      pondX: 3680,
      pondY: 5720,
      pondRadius: 120,
    },
  ];

  // Safehouse & Police HQ anchors
  const safehousePorch: Vec2 = { x: 6900, y: 2005 };
  const safehouseSpawn: Vec2 = { x: 6900, y: 1860 };
  const policeHqSpawn: Vec2 = { x: 5020, y: 3420 };

  const addLandmark = (b: Building, poi?: PointOfInterest): void => {
    buildings.push(b);
    if (poi) pois.push(poi);
  };

  // East Side Character Safehouse
  addLandmark(
    {
      id: 'osh_safehouse',
      x: 6800,
      y: 2020,
      w: 200,
      h: 150,
      height: 58,
      district: 'east_lakefront',
      archetype: 'villa_modern',
      primaryColor: '#8c5a3c',
      neonAccent: '#fbbf24',
      roofStyle: 'villa',
      label: 'EAST SIDE SAFEHOUSE',
      facing: 'north',
      isInteractive: true,
    },
    {
      id: 'osh_poi_safehouse',
      kind: 'safehouse',
      name: 'EAST SIDE SAFEHOUSE',
      subtitle: 'Home Safe Vault, Nap (+50% Energy), Wardrobe & Save',
      x: safehousePorch.x,
      y: safehousePorch.y,
      radius: 48,
      color: '#fbbf24',
    },
  );

  // Athens Signature Landmark — Contemporary 5-Story Riverfront Condo (east bend of Fox River)
  buildings.push({
    id: 'osh_athens_condo',
    x: 4620,
    y: 3260,
    w: 240,
    h: 120,
    height: 118,
    district: 'athens',
    archetype: 'beaux_arts',
    primaryColor: '#d6cfc2',
    neonAccent: '#f59e0b',
    roofStyle: 'flat',
    label: 'ATHENS RIVERFRONT CONDOS',
    facing: 'south',
  });

  // Fox Valley Campus hall, quad, Tri Delt house and Weber Hall are added at the end (see
  // addFoxValleyCampus), so the procedural blocks and trees elsewhere stay exactly as they were.
  // A stand-in box keeps the old campus footprint reserved while the city fills in.
  buildings.push({
    id: 'osh_campus_reserved',
    x: 3560,
    y: 3265,
    w: 260,
    h: 135,
    height: 82,
    district: 'fox_riverfront',
    archetype: 'beaux_arts',
    primaryColor: '#1e1b18',
    neonAccent: '#facc15',
    roofStyle: 'flat',
    facing: 'south',
  });

  // Deb's Spare Time — standalone corner neighborhood tavern on the western edge of East Lakefront
  addLandmark(
    {
      id: 'osh_debs_spare_time',
      x: 5930,
      y: 2045,
      w: 185,
      h: 135,
      height: 44,
      district: 'east_lakefront',
      archetype: 'brick_loft',
      primaryColor: '#b5a37e',
      neonAccent: '#fbbf24',
      roofStyle: 'flat',
      label: "DEB'S SPARE TIME",
      facing: 'west',
      doorSides: ['west'],
      isInteractive: true,
    },
    {
      id: 'osh_poi_debs',
      kind: 'debs_door',
      stationId: 'debs_spare_time',
      name: "DEB'S SPARE TIME",
      subtitle: 'Enter Neighborhood Tavern • Friday Fish Fry, Gallon Pitchers & Pool',
      x: 5905,
      y: 2112,
      radius: 44,
      color: '#fbbf24',
      exitAngle: Math.PI,
    },
  );

  // EAA Airfield Grounds Signature Hangar & Airplane Museum (isolated far-west district)
  buildings.push({
    id: 'osh_eaa_museum',
    x: 1740,
    y: 4060,
    w: 340,
    h: 190,
    height: 64,
    district: 'eaa_grounds',
    archetype: 'warehouse_industrial',
    primaryColor: '#475569',
    neonAccent: '#facc15',
    roofStyle: 'warehouse',
    label: 'EAA AIRPLANE MUSEUM',
  });

  // Oshkosh PD HQ near Main St & Downtown
  addLandmark(
    {
      id: 'osh_pd_hq',
      x: 5180,
      y: 3320,
      w: 260,
      h: 200,
      height: 108,
      district: 'downtown_oshkosh',
      archetype: 'beaux_arts',
      primaryColor: '#475569',
      neonAccent: '#38bdf8',
      roofStyle: 'flat',
      label: 'OSHKOSH PD HQ',
      isInteractive: true,
    },
    {
      id: 'osh_poi_pd_hq',
      kind: 'police_hq',
      name: 'OSHKOSH PD HQ',
      subtitle: 'Respawn Hub',
      x: 5150,
      y: 3420,
      radius: 46,
      color: '#38bdf8',
    },
  );

  // Midwest Auto Shop (South Side)
  addLandmark(
    {
      id: 'osh_auto_shop',
      x: 4320,
      y: 5500,
      w: 240,
      h: 180,
      height: 64,
      district: 'south_park',
      archetype: 'warehouse_industrial',
      primaryColor: '#52525b',
      neonAccent: '#f59e0b',
      roofStyle: 'warehouse',
      label: 'FOX VALLEY AUTO WORKS',
      isInteractive: true,
    },
    {
      id: 'osh_poi_garage',
      kind: 'garage',
      name: 'FOX VALLEY AUTO & PAINT',
      subtitle: 'Repaint, Repair, Armor & Clear Wanted Heat ($120–$480)',
      x: 4440,
      y: 5710,
      radius: 56,
      color: '#f59e0b',
    },
  );

  // Northwoods Armory (Downtown Main St)
  addLandmark(
    {
      id: 'osh_armory',
      x: 5160,
      y: 3600,
      w: 220,
      h: 160,
      height: 68,
      district: 'downtown_oshkosh',
      archetype: 'brick_loft',
      primaryColor: '#7c3428',
      neonAccent: '#fbbf24',
      roofStyle: 'flat',
      label: 'NORTHWOODS ARMORY',
      isInteractive: true,
    },
    {
      id: 'osh_poi_armory',
      kind: 'armory',
      name: 'NORTHWOODS TACTICAL & ARMS',
      subtitle: 'Weapons, Ammo & Kevlar Armor',
      x: 5135,
      y: 3680,
      radius: 46,
      color: '#facc15',
    },
  );

  // Main Street Supper Club (Downtown East — a few blocks from the central north-bank Campus)
  addLandmark(
    {
      id: 'osh_main_diner',
      x: 5480,
      y: 3600,
      w: 220,
      h: 150,
      height: 54,
      district: 'downtown_oshkosh',
      archetype: 'retro_diner',
      primaryColor: '#7f1d1d',
      neonAccent: '#fbbf24',
      roofStyle: 'flat',
      label: 'MAIN STREET SUPPER CLUB',
      isInteractive: true,
    },
    {
      id: 'osh_poi_diner',
      kind: 'diner_door',
      stationId: 'diner_main_st',
      name: 'MAIN STREET SUPPER CLUB',
      subtitle: 'Enter Supper Club • Old Fashioneds, Steaks & Friday Fish Fry',
      x: 5460,
      y: 3675,
      radius: 44,
      color: '#fde047',
      exitAngle: Math.PI,
    },
  );

  // Interactive Target-style Bullseye Market store + 8 South Shopping Avenue corporate retail fronts (y = 6120)
  const southRetailSpecs: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    height: number;
    primaryColor: string;
    neonAccent: string;
    label: string;
    isInteractive?: boolean;
  }> = [
    { id: 'osh_retail_tech', x: 1040, y: 6245, w: 380, h: 180, height: 56, primaryColor: '#1d4ed8', neonAccent: '#facc15', label: 'MEGA TECH SUPERSTORE' },
    { id: 'osh_retail_bullseye', x: 1740, y: 6245, w: 420, h: 185, height: 58, primaryColor: '#f8fafc', neonAccent: '#dc2626', label: 'BULLSEYE MARKET', isInteractive: true },
    { id: 'osh_retail_fuel', x: 2560, y: 6255, w: 280, h: 165, height: 42, primaryColor: '#16a34a', neonAccent: '#facc15', label: 'SUNBURST FUEL & MART' },
    { id: 'osh_retail_custard', x: 3260, y: 6260, w: 240, h: 150, height: 44, primaryColor: '#1e3a8a', neonAccent: '#f8fafc', label: 'CUSTARD & BURGERS' },
    { id: 'osh_retail_lumber', x: 4040, y: 6245, w: 420, h: 185, height: 60, primaryColor: '#ea580c', neonAccent: '#f8fafc', label: 'MIDWEST HOME & LUMBER' },
    { id: 'osh_retail_coffee', x: 4940, y: 6255, w: 340, h: 160, height: 46, primaryColor: '#1f2937', neonAccent: '#10b981', label: 'NORTHWOODS ROAST & PLAZA' },
    { id: 'osh_retail_outdoor', x: 5760, y: 6245, w: 410, h: 180, height: 58, primaryColor: '#991b1b', neonAccent: '#facc15', label: 'VALLEY OUTDOOR & SUPPLY' },
    { id: 'osh_retail_pharmacy', x: 6560, y: 6255, w: 300, h: 160, height: 48, primaryColor: '#7c2d12', neonAccent: '#ef4444', label: 'CORNERSTONE PHARMACY' },
  ];
  for (const rs of southRetailSpecs) {
    buildings.push({
      id: rs.id,
      x: rs.x,
      y: rs.y,
      w: rs.w,
      h: rs.h,
      height: rs.height,
      district: 'south_park',
      archetype: 'strip_mall',
      primaryColor: rs.primaryColor,
      neonAccent: rs.neonAccent,
      roofStyle: 'flat',
      label: rs.label,
      facing: 'north',
      isInteractive: rs.isInteractive,
    });
  }
  pois.push({
    id: 'osh_poi_bullseye_door',
    kind: 'bullseye_door',
    stationId: 'bullseye_south_ave',
    name: 'BULLSEYE MARKET',
    subtitle: 'Enter Store • 12 Aisles & Northwoods Roast Café',
    x: 1950,
    y: 6220,
    radius: 52,
    color: '#dc2626',
    exitAngle: -Math.PI / 2,
  });

  // Six uniquely named Oshkosh Pizza Places across Campus (interactive delivery job), neighborhoods & business districts
  addLandmark(
    {
      id: 'osh_pizza_campus',
      x: 3420,
      y: 2615,
      w: 175,
      h: 115,
      height: 50,
      district: 'fox_riverfront',
      archetype: 'brick_loft',
      primaryColor: '#9a3412',
      neonAccent: '#f97316',
      roofStyle: 'flat',
      label: 'TITAN SLICE PIZZA',
      facing: 'north',
      isInteractive: true,
    },
    {
      id: 'osh_poi_campus_pizza',
      kind: 'pizza_job',
      stationId: 'pizza_titan_slice',
      name: 'TITAN SLICE PIZZA',
      subtitle: 'Work 60s Campus Pizza Delivery Shift (Earn Legit Cash)',
      x: 3508,
      y: 2592,
      radius: 50,
      color: '#f97316',
    },
  );
  const ambientPizzaShops: Array<{
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    height: number;
    district: DistrictId;
    label: string;
    accent: string;
  }> = [
    { id: 'osh_pizza_downtown', x: 5490, y: 3310, w: 185, h: 130, height: 54, district: 'downtown_oshkosh', label: 'MAIN ST BRICK OVEN', accent: '#ef4444' },
    { id: 'osh_pizza_brooklyn', x: 5450, y: 4725, w: 185, h: 130, height: 52, district: 'brooklyn', label: 'BROOKLYN DEEP DISH', accent: '#fb923c' },
    { id: 'osh_pizza_westside', x: 1680, y: 2665, w: 175, h: 125, height: 46, district: 'west_suburbs', label: 'WEST SIDE PIE HOUSE', accent: '#f59e0b' },
    { id: 'osh_pizza_lakefront', x: 6700, y: 2665, w: 175, h: 125, height: 46, district: 'east_lakefront', label: 'WINNEBAGO WOOD-FIRED PIZZA', accent: '#22c55e' },
    { id: 'osh_pizza_south', x: 4320, y: 5760, w: 185, h: 125, height: 48, district: 'south_park', label: 'WISCO CHEESE PIE CO.', accent: '#facc15' },
  ];
  for (const pz of ambientPizzaShops) {
    buildings.push({
      id: pz.id,
      x: pz.x,
      y: pz.y,
      w: pz.w,
      h: pz.h,
      height: pz.height,
      district: pz.district,
      archetype: 'brick_loft',
      primaryColor: '#7c2d12',
      neonAccent: pz.accent,
      roofStyle: 'flat',
      label: pz.label,
    });
  }

  // Brooklyn Neighborhood Market & Corner Shop
  addLandmark(
    {
      id: 'osh_brooklyn_market',
      x: 5180,
      y: 4720,
      w: 210,
      h: 150,
      height: 56,
      district: 'brooklyn',
      archetype: 'corner_store',
      primaryColor: '#783526',
      neonAccent: '#fb923c',
      roofStyle: 'flat',
      label: 'BROOKLYN SOUTH MAIN MARKET',
      isInteractive: true,
    },
    {
      id: 'osh_poi_brooklyn_market',
      kind: 'corner_store_door',
      stationId: 'cs_brooklyn',
      name: 'BROOKLYN SOUTH MAIN MARKET',
      subtitle: 'Enter Store • Coffee, Snacks & Quick Hold-Up',
      x: 5155,
      y: 4795,
      radius: 44,
      color: '#fb923c',
      exitAngle: Math.PI,
    },
  );

  // Authentic Wisconsin Kwik Trip forecourt & c-store in Athens commercial corridor
  const gasStations: GasStationSpec[] = [
    {
      id: 'gs_osh_kwik_trip',
      name: 'KWIK TRIP OSHKOSH',
      district: 'athens',
      x: 4240,
      y: 1980,
      w: 270,
      h: 210,
      layout: 'parallel_dual',
      primaryColor: '#dc2626',
      secondaryColor: '#f8fafc',
      accentColor: '#991b1b',
      pumpX: 4375,
      pumpY: 2120,
      storeRect: { x: 4250, y: 1988, w: 250, h: 72 },
      cashierX: 4375,
      cashierY: 2068,
      cashierAngle: Math.PI / 2,
      registerX: 4375,
      registerY: 2080,
      fuelPrices: { regular: 3.39, mid: 3.59, premium: 3.79 },
    },
  ];
  pois.push(
    {
      id: 'osh_poi_kwik_pump',
      kind: 'gas_station',
      stationId: 'gs_osh_kwik_trip',
      name: 'KWIK TRIP FUEL PUMPS',
      subtitle: 'Fill Tank & Nitro ($3.39/gal)',
      x: 4375,
      y: 2120,
      radius: 54,
      color: '#ef4444',
    },
    {
      id: 'osh_poi_kwik_door',
      kind: 'gas_store_door',
      stationId: 'gs_osh_kwik_trip',
      name: 'KWIK TRIP CONVENIENCE STORE',
      subtitle: 'Enter Store • Glazers, Hot Dogs & Hold-Up',
      x: 4375,
      y: 2068,
      radius: 42,
      color: '#f87171',
      exitAngle: Math.PI / 2,
    },
    {
      id: 'osh_poi_marina_bait',
      kind: 'market_stall',
      name: 'OSHKOSH MARINA BAIT & SNACKS',
      subtitle: 'Coffee, Smoked Whitefish Dip & Boat Slips ($12)',
      x: 7520,
      y: 4780,
      radius: 26,
      color: '#38bdf8',
      itemCost: 12,
      energyGain: 45,
      healthGain: 30,
      itemActionLabel: 'MARINA COFFEE & SMOKED WHITEFISH DIP',
    },
  );

  // Drive-through North Jackson portal -> loads dedicated modular Lambeau & Titletown District
  pois.push({
    id: 'osh_poi_lambeau_north',
    kind: 'highway_gate',
    name: 'NORTH JACKSON — LAMBEAU FIELD & TITLETOWN',
    subtitle: 'Drive North to Enter Lambeau Field, Titletown District & Tailgate Lot',
    x: 4120,
    y: 760,
    radius: 74,
    color: '#4ade80',
    targetCityId: 'lambeau_north',
    targetSpawn: { x: 5300, y: 5060, angle: -Math.PI / 2 },
    autoTriggerOnEnter: true,
  });

  // I-41 Southbound Highway Border Connector to San Bohr City
  pois.push({
    id: 'osh_poi_i41_south',
    kind: 'highway_gate',
    name: 'I-41 SOUTH — SAN BOHR CITY',
    subtitle: 'Press [E] on I-41 Border Gate to Travel to San Bohr City',
    x: 640,
    y: 6440,
    radius: 58,
    color: '#00f0ff',
    targetCityId: 'leonida_bay',
  });

  // Procedural block filler helper respecting parks, runways, river, lakes & existing landmarks
  const isClearOfCoreZones = (rx: number, ry: number, rw: number, rh: number): boolean => {
    const cx = rx + rw * 0.5;
    const cy = ry + rh * 0.5;
    const district = getOshkoshDistrictForPoint(cx, cy);
    if (district === 'eaa_grounds' || district === 'lambeau_north') return false;
    if (cx > 7280 && cy > 1080 && cy < 4840) return false;

    if (dist(cx, cy, safehousePorch.x, safehousePorch.y) < 280) return false;
    // Keep Deb's Spare Time standing out slightly on its own at the western edge of East Lakefront residential
    if (dist(cx, cy, 6022, 2112) < 235) return false;
    // Keep the riverbank by the Athens bridge open (the old campus hall spot)
    if (dist(cx, cy, 3690, 3332) < 235) return false;
    for (const ep of extraParks) {
      if (dist(cx, cy, ep.x, ep.y) < 390) return false;
    }
    if (pointInRect(cx, cy, 4190, 1930, 380, 320)) return false;

    for (const lake of OSHKOSH_LAKES) {
      if (lake.shape === 'rect') {
        if (
          rx < lake.x + lake.w + 48 &&
          rx + rw + 48 > lake.x &&
          ry < lake.y + lake.h + 48 &&
          ry + rh + 48 > lake.y
        ) {
          return false;
        }
      }
    }
    for (let i = 0; i < LAYOUT_RIVER_POINTS.length - 1; i++) {
      const a = LAYOUT_RIVER_POINTS[i];
      const b = LAYOUT_RIVER_POINTS[i + 1];
      if (distToSegment(cx, cy, a.x, a.y, b.x, b.y) < Math.max(rw, rh) * 0.5 + OSHKOSH_RIVER_HALF_WIDTH + 66) {
        return false;
      }
    }
    for (const b of buildings) {
      if (
        rx < b.x + b.w + 22 &&
        rx + rw + 22 > b.x &&
        ry < b.y + b.h + 22 &&
        ry + rh + 22 > b.y
      ) {
        return false;
      }
    }
    return true;
  };

  // Every dry city block framed inside the 9 × 8 main-city road grid
  const colBlocks: Array<[number, number]> = [
    [760, 1400],
    [1640, 2280],
    [2520, 3140],
    [3380, 4000],
    [4240, 4880],
    [5140, 5700],
    [5940, 6440],
    [6680, 7120],
  ];
  const rowBlocks: Array<[number, number]> = [
    [1260, 1740],
    [1980, 2400],
    [2640, 3060],
    [3300, 3720],
    [3960, 4460],
    [4700, 5200],
    [5440, 6000],
  ];

  let bIdx = 1;
  for (const [x0, x1] of colBlocks) {
    for (const [y0, y1] of rowBlocks) {
      const bw = x1 - x0;
      const bh = y1 - y0;
      if (bw < 180 || bh < 180) continue;
      const d = getOshkoshDistrictForPoint((x0 + x1) * 0.5, (y0 + y1) * 0.5);
      if (d === 'eaa_grounds' || d === 'lambeau_north') continue;

      const isBrooklyn = d === 'brooklyn';
      const isDowntown = d === 'downtown_oshkosh';
      const isAthens = d === 'athens';
      const isResidential = d === 'east_lakefront' || d === 'west_suburbs' || d === 'south_park';

      const cols = isBrooklyn ? 4 : isDowntown ? 3 : isAthens ? 2 : isResidential ? 3 : 2;
      const rows = 2;
      const marginX = isBrooklyn ? 12 : 14;
      const marginY = 14;
      const cellW = (bw - marginX * 2) / cols;
      const cellH = (bh - marginY * 2) / rows;

      for (let ci = 0; ci < cols; ci++) {
        for (let ri = 0; ri < rows; ri++) {
          const pad = isBrooklyn ? 12 : isDowntown ? 12 : isAthens ? 15 : 18;
          const w = Math.round(cellW - pad * 2);
          const h = Math.round(cellH - pad * 2);
          if (w < 68 || h < 68) continue;
          const bx = Math.round(x0 + marginX + ci * cellW + pad);
          const by = Math.round(y0 + marginY + ri * cellH + pad);
          if (!isClearOfCoreZones(bx, by, w, h)) continue;

          const bodyPal = OSHKOSH_BRICK_BODIES[d];
          const neonPal = OSHKOSH_ACCENTS[d];
          let archetype: BuildingArchetype = 'brick_loft';
          let height = 56 + rng() * 44;
          let roofStyle: Building['roofStyle'] = 'flat';

          if (isResidential) {
            archetype = rng() < 0.55 ? 'villa_modern' : 'villa_mediterranean';
            height = 38 + rng() * 24;
            roofStyle = 'villa';
          } else if (d === 'brooklyn') {
            archetype = rng() < 0.72 ? 'brick_loft' : 'corner_store';
            height = 46 + rng() * 34;
          } else if (d === 'athens') {
            archetype = rng() < 0.55 ? 'beaux_arts' : 'brick_loft';
            height = 54 + rng() * 42;
          } else if (d === 'fox_riverfront') {
            archetype = rng() < 0.5 ? 'beaux_arts' : 'brick_loft';
            height = 68 + rng() * 46;
          } else if (d === 'downtown_oshkosh') {
            archetype = rng() < 0.22 ? 'civic_theater' : 'brick_loft';
            height = 64 + rng() * 68;
          }

          buildings.push({
            id: `osh_b_${bIdx++}`,
            x: bx,
            y: by,
            w,
            h,
            height,
            district: d,
            archetype,
            primaryColor: bodyPal[Math.floor(rng() * bodyPal.length)],
            neonAccent: neonPal[Math.floor(rng() * neonPal.length)],
            roofStyle,
            label: archetype === 'corner_store' ? 'CORNER STORE' : undefined,
          });
        }
      }
    }
  }

  // Scatter northern pines & oak shade trees in Oshkosh & along Menominee Park (zero palms!)
  const tryPushTree = (tx: number, ty: number, minR: number, maxR: number): void => {
    if (tx > 720 && tx < 2260 && ty > 3920 && ty < 5240) return; // EAA runway clear
    if (tx < 3160 && ty < 1760) return; // Keep Lake Butte des Morts shore & north void clear
    for (const lake of OSHKOSH_LAKES) {
      if (lake.shape === 'rect' && pointInRect(tx, ty, lake.x - 40, lake.y - 40, lake.w + 80, lake.h + 80)) {
        return;
      }
      if (lake.shape === 'ellipse' && dist(tx, ty, lake.x, lake.y) < lake.w * 0.55) {
        return;
      }
    }
    for (let ri = 0; ri < LAYOUT_RIVER_POINTS.length - 1; ri++) {
      const a = LAYOUT_RIVER_POINTS[ri];
      const b = LAYOUT_RIVER_POINTS[ri + 1];
      if (distToSegment(tx, ty, a.x, a.y, b.x, b.y) < OSHKOSH_RIVER_HALF_WIDTH + 38) {
        return;
      }
    }
    for (const seg of segments) {
      const a = nodeMap.get(seg.fromId);
      const b = nodeMap.get(seg.toId);
      if (a && b && distToSegment(tx, ty, a.x, a.y, b.x, b.y) < seg.width * 0.5 + maxR + 14) {
        return;
      }
    }
    if (intersections.some((n) => dist(tx, ty, n.x, n.y) < 92)) return;
    if (bridges.some((br) => pointInRect(tx, ty, br.x - br.w * 0.5 - 24, br.y - br.h * 0.5 - 24, br.w + 48, br.h + 48))) {
      return;
    }
    if (buildings.some((b) => pointInRect(tx, ty, b.x - 22, b.y - 22, b.w + 44, b.h + 44))) return;
    if (pois.some((p) => dist(tx, ty, p.x, p.y) < 42)) return;
    palms.push({
      x: Math.round(tx),
      y: Math.round(ty),
      radius: minR + rng() * (maxR - minR),
      phase: rng() * Math.PI * 2,
      kind: rng() < 0.55 ? 'pine' : 'park_tree',
    });
  };

  for (let i = 0; i < 360 && palms.length < 220; i++) {
    tryPushTree(740 + rng() * 6980, 1040 + rng() * 5240, 16, 26);
  }
  // Lush pine & oak tree grove along the full-shoreline Menominee Park promenade
  for (let i = 0; i < 80 && palms.length < 285; i++) {
    tryPushTree(7360 + rng() * 510, 1200 + rng() * 3540, 17, 28);
  }

  // The fill above steered clear of the river's old course; drop anything that would stand in
  // (or right on the bank of) the river's real course. Today that is nothing.
  const nearRiver = (x: number, y: number, clearance: number): boolean => {
    for (let ri = 0; ri < OSHKOSH_RIVER_POINTS.length - 1; ri++) {
      const a = OSHKOSH_RIVER_POINTS[ri];
      const b = OSHKOSH_RIVER_POINTS[ri + 1];
      if (distToSegment(x, y, a.x, a.y, b.x, b.y) < OSHKOSH_RIVER_HALF_WIDTH + clearance) return true;
    }
    return false;
  };
  for (let i = buildings.length - 1; i >= 0; i--) {
    const b = buildings[i];
    const corners = [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x, b.y + b.h],
      [b.x + b.w, b.y + b.h],
      [b.x + b.w * 0.5, b.y + b.h * 0.5],
    ];
    if (corners.some(([x, y]) => nearRiver(x, y, 16))) buildings.splice(i, 1);
  }
  for (let i = palms.length - 1; i >= 0; i--) {
    if (nearRiver(palms[i].x, palms[i].y, palms[i].radius)) palms.splice(i, 1);
  }

  addFoxValleyCampus(buildings, palms, extraColliders, pois);

  // Dummy out unused Bohr Bay coastal features
  const fountain = { x: -500, y: -500, outerRadius: 1, basinRadius: 0 };
  const grocery = { x: -500, y: -500, w: 10, h: 10, doorCenterX: -495, doorWidth: 4, wallThickness: 2 };
  const pier = { x: -500, y: -500, width: 10, length: 10 };

  return {
    cityId: 'oshkosh',
    width: OSHKOSH_WIDTH,
    height: OSHKOSH_HEIGHT,
    intersections,
    segments,
    buildings,
    extraColliders,
    palms,
    pois,
    bridges,
    fountain,
    park,
    extraParks,
    lakes: OSHKOSH_LAKES,
    riverPoints: OSHKOSH_RIVER_POINTS,
    riverHalfWidth: OSHKOSH_RIVER_HALF_WIDTH,
    grocery,
    parkingLots: [],
    marketStalls: [],
    residentialPools: [],
    gasStations,
    props: [],
    pier,
    safehouseSpawn,
    safehousePorch,
    policeHqSpawn,
    hasOceanBeach: false,
    hasBoardwalk: false,
    hasPier: false,
    hasFountain: false,
    hasStreetMarket: false,
    hasGroceryShell: false,
    waterStartX: 8300,
    beachStartX: 8300,
    boardwalkStartX: 9200,
  };
}
