/**
 * CityBlueprints — Declarative master plan for the 7800 × 6000 Leonida Bay open world.
 *
 * Ousterhout design principle (separating world layout from spatial queries):
 * - Defines asymmetric district grids, curved parkway & park roads, the winding Cypress
 *   River with 3 solid bridges, and singular handcrafted landmarks (Vault Water Fountain,
 *   Enterable Neon Mart Grocery + Parking Lot, Closed-Off Street Market, Central Park,
 *   Residential Villas with Pools, Ocean Pier, Marina Port, and Neon PD HQ).
 * - Adding a future landmark or neighborhood is localized here without touching physics
 *   or rendering logic.
 */

import { createSeededRng, dist, pointInRect } from '../shared/math';
import type {
  BeachProp,
  BridgeZone,
  Building,
  BuildingArchetype,
  CityId,
  DistrictId,
  GasStationSpec,
  MarketStall,
  PalmTree,
  ParkingLotSpec,
  ParkZone,
  PierSpec,
  PointOfInterest,
  ResidentialPool,
  RoadIntersection,
  RoadSegment,
  Vec2,
  WaterFountainSpec,
  WaterLakeZone,
} from '../shared/types';

export const WORLD_WIDTH = 7800;
export const WORLD_HEIGHT = 6000;
export const BOARDWALK_START_X = 6408;
export const BEACH_START_X = 6434; // Authentic ~26u coastal wood boardwalk (~1/4 previous width)
export const WATER_START_X = 6780;

/** Asymmetric avenues & boulevards (varied block lengths — no monotone uniform grid!). */
export const MAIN_VERTICAL_X = [520, 1180, 1920, 2860, 3780, 4740, 5540, 6260] as const;
export const MAIN_HORIZONTAL_Y = [520, 1180, 2040, 2920, 3980, 4980] as const;

/** Winding Southwest Cypress River polyline (cuts West Parkway from Downtown & Marina). */
export const CYPRESS_RIVER_POINTS: Vec2[] = [
  { x: 0, y: 3320 },
  { x: 520, y: 3500 },
  { x: 1360, y: 3820 },
  { x: 1620, y: 4240 },
  { x: 1920, y: 4540 },
  { x: 2240, y: 5080 },
  { x: 2560, y: 6000 },
];
export const CYPRESS_RIVER_HALF_WIDTH = 108;

export interface GroceryShellSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  doorCenterX: number;
  doorWidth: number;
  /** Door is along the south face (`y + h`) opening onto the marked parking lot. */
  wallThickness: number;
}

export interface CityBlueprintData {
  cityId?: CityId;
  width?: number;
  height?: number;
  intersections: RoadIntersection[];
  segments: RoadSegment[];
  buildings: Building[];
  /** Extra solid collision rectangles (grocery interior walls, market bollards, containers). */
  extraColliders: Array<{ x: number; y: number; w: number; h: number }>;
  palms: PalmTree[];
  pois: PointOfInterest[];
  bridges: BridgeZone[];
  fountain: WaterFountainSpec;
  park: ParkZone;
  extraParks?: ParkZone[];
  lakes?: WaterLakeZone[];
  riverPoints?: Vec2[];
  riverHalfWidth?: number;
  grocery: GroceryShellSpec;
  parkingLots: ParkingLotSpec[];
  marketStalls: MarketStall[];
  residentialPools: ResidentialPool[];
  gasStations: GasStationSpec[];
  props: BeachProp[];
  pier: PierSpec;
  safehouseSpawn: Vec2;
  safehousePorch?: Vec2;
  policeHqSpawn: Vec2;
  hasOceanBeach?: boolean;
  hasBoardwalk?: boolean;
  hasPier?: boolean;
  hasFountain?: boolean;
  hasStreetMarket?: boolean;
  hasGroceryShell?: boolean;
  waterStartX?: number;
  beachStartX?: number;
  boardwalkStartX?: number;
}

const DISTRICT_NEONS: Record<DistrictId, string[]> = {
  palm_heights: ['#ffb020', '#2dd4bf', '#fb7185', '#f472b6'],
  downtown_neon: ['#00f0ff', '#a855f7', '#38bdf8', '#ff2e93'],
  midtown_commercial: ['#34d399', '#00f5d4', '#facc15', '#ff3ea5'],
  ocean_strip: ['#ff3ea5', '#00f5d4', '#ff9e00', '#f472b6'],
  marina_bay: ['#a855f7', '#38bdf8', '#facc15', '#fb7185'],
  west_parkway: ['#38bdf8', '#00f0ff', '#f59e0b', '#818cf8'],
  downtown_oshkosh: ['#f59e0b', '#ef4444', '#fde047', '#38bdf8'],
  brooklyn: ['#fb923c', '#f59e0b', '#fde047', '#ef4444'],
  athens: ['#38bdf8', '#f59e0b', '#e2e8f0', '#fbbf24'],
  eaa_grounds: ['#facc15', '#38bdf8', '#ef4444', '#e2e8f0'],
  lambeau_north: ['#22c55e', '#facc15', '#4ade80', '#fde047'],
  east_lakefront: ['#38bdf8', '#f59e0b', '#fbbf24', '#94a3b8'],
  west_suburbs: ['#fb923c', '#f59e0b', '#38bdf8', '#a3e635'],
  south_park: ['#84cc16', '#f59e0b', '#38bdf8', '#ef4444'],
  fox_riverfront: ['#facc15', '#f59e0b', '#38bdf8', '#e2e8f0'],
};

const DISTRICT_BODIES: Record<DistrictId, string[]> = {
  palm_heights: ['#312142', '#3c2544', '#28304a', '#3a2940'],
  downtown_neon: ['#141e38', '#2a2238', '#332924', '#1d2d3d', '#3a2736'],
  midtown_commercial: ['#2c2538', '#44322e', '#263a39', '#3d3748'],
  ocean_strip: ['#3c294f', '#3d334c', '#294052', '#47313d'],
  marina_bay: ['#212c40', '#382a2a', '#1d3238', '#2c2b3d'],
  west_parkway: ['#1f2d42', '#332c3d', '#243532', '#2d2638'],
  downtown_oshkosh: ['#6b3428', '#7c3f2e', '#8b5e3c', '#57362b'],
  brooklyn: ['#783526', '#8a432d', '#623127', '#84593e'],
  athens: ['#cbd5e1', '#94a3b8', '#b89f82', '#64748b'],
  eaa_grounds: ['#475569', '#334155', '#64748b', '#52525b'],
  lambeau_north: ['#1f3a2c', '#293548', '#1e3528', '#334155'],
  east_lakefront: ['#6e4a35', '#475569', '#785a3a', '#4a5d4e'],
  west_suburbs: ['#64748b', '#7c6552', '#52606d', '#73685a'],
  south_park: ['#5c4338', '#475569', '#6b4f3b', '#4d5c4e'],
  fox_riverfront: ['#5c2e24', '#27272a', '#6e3b2e', '#3f3f46'],
};

export function getDistrictForPoint(x: number, y: number): DistrictId {
  if (x >= 5500) return 'ocean_strip';
  if (y >= 3420 && x < 2450) return 'west_parkway';
  if (y >= 3880 && x >= 2450) return 'marina_bay';
  if (x < 2150 && y < 2900) return 'palm_heights';
  if (x >= 3720 && y < 3880) return 'midtown_commercial';
  return 'downtown_neon';
}

export function buildLeonidaBayBlueprint(seed = 3052026): CityBlueprintData {
  const rng = createSeededRng(seed);

  const intersections: RoadIntersection[] = [];
  const nodeMap = new Map<string, RoadIntersection>();
  const segments: RoadSegment[] = [];
  const buildings: Building[] = [];
  const extraColliders: Array<{ x: number; y: number; w: number; h: number }> = [];
  const palms: PalmTree[] = [];
  const pois: PointOfInterest[] = [];
  const parkingLots: ParkingLotSpec[] = [];
  const marketStalls: MarketStall[] = [];
  const residentialPools: ResidentialPool[] = [];
  const props: BeachProp[] = [];

  const addNode = (id: string, x: number, y: number): RoadIntersection => {
    const node: RoadIntersection = {
      id,
      x: Math.round(x),
      y: Math.round(y),
      neighbors: [],
      district: getDistrictForPoint(x, y),
      control: 'none',
      signalOffset: ((Math.round(x) + Math.round(y)) * 0.0028) % 18,
    };
    intersections.push(node);
    nodeMap.set(id, node);
    return node;
  };

  let segCounter = 1;
  const connect = (
    aId: string,
    bId: string,
    width: number,
    trafficWeight: number,
    opts: { isBridge?: boolean; isClosedMarket?: boolean; curbColor?: string } = {},
  ): void => {
    const a = nodeMap.get(aId);
    const b = nodeMap.get(bId);
    if (!a || !b) return;
    if (!opts.isClosedMarket) {
      if (!a.neighbors.includes(bId)) a.neighbors.push(bId);
      if (!b.neighbors.includes(aId)) b.neighbors.push(aId);
    }
    segments.push({
      id: `seg_${segCounter++}`,
      fromId: aId,
      toId: bId,
      width,
      trafficWeight: opts.isClosedMarket ? 0 : trafficWeight,
      speedLimit: width >= 150 ? 230 : width >= 120 ? 180 : 135,
      isBridge: opts.isBridge,
      isClosedMarket: opts.isClosedMarket,
      curbColor: opts.curbColor ?? (a.x >= 5500 ? '#ff3ea5' : '#00f0ff'),
    });
  };

  // 1. Asymmetric Primary Road Grid (skip nodes that fall directly inside Central Park or River)
  for (let xi = 0; xi < MAIN_VERTICAL_X.length; xi++) {
    for (let yi = 0; yi < MAIN_HORIZONTAL_Y.length; yi++) {
      const x = MAIN_VERTICAL_X[xi];
      const y = MAIN_HORIZONTAL_Y[yi];
      addNode(`g_${xi}_${yi}`, x, y);
    }
  }

  // Define 4 solid full-span elevated bridges across every Cypress River crossing
  const bridges: BridgeZone[] = [
    { id: 'br_west', x: 520, y: 3500, w: 164, h: 360, angle: 0 },
    { id: 'br_cross', x: 1460, y: 3980, w: 400, h: 164, angle: 0 },
    { id: 'br_central', x: 1920, y: 4590, w: 164, h: 590, angle: 0 },
    { id: 'br_south', x: 2180, y: 4980, w: 390, h: 164, angle: 0 },
  ];

  // Connect asymmetric grid with district-appropriate widths & traffic density
  for (let xi = 0; xi < MAIN_VERTICAL_X.length; xi++) {
    for (let yi = 0; yi < MAIN_HORIZONTAL_Y.length; yi++) {
      const x = MAIN_VERTICAL_X[xi];
      const y = MAIN_HORIZONTAL_Y[yi];
      const id = `g_${xi}_${yi}`;
      const district = getDistrictForPoint(x, y);

      if (xi < MAIN_VERTICAL_X.length - 1) {
        // Replace the straight grid road north of Central Park with the curved Park Crescent (no duplicate road under it!)
        if (yi === 1 && xi === 4) {
          // Handled cleanly by parkCurveNodes below
        } else {
          const nextId = `g_${xi + 1}_${yi}`;
          // Closed-Off Street Market on y=2040 between x=4740 and x=5540!
          const isMarketStreet = yi === 2 && xi === 5;
          const isRiverBridge = (yi === 4 && xi === 1) || (yi === 5 && xi === 2); // Both horizontal river crossings!
          const width =
            yi === 3 ? 162 : district === 'palm_heights' && yi <= 2 && xi <= 1 ? 86 : 132;
          const trafficWeight = isMarketStreet
            ? 0
            : district === 'palm_heights'
              ? 0.26
              : yi === 3
                ? 1.4
                : 0.95;

          connect(id, nextId, width, trafficWeight, {
            isBridge: isRiverBridge,
            isClosedMarket: isMarketStreet,
            curbColor: isMarketStreet ? '#facc15' : district === 'palm_heights' ? '#94a3b8' : undefined,
          });
        }
      }

      if (yi < MAIN_HORIZONTAL_Y.length - 1) {
        // Skip vertical grid segments replaced by Cypress Riverbank Parkway so NO grid road runs underneath the diagonal parkway!
        if ((xi === 1 && yi === 3) || (xi === 2 && yi === 3)) {
          // Handled cleanly via T-junctions on Cypress Riverbank Parkway below
        } else {
          const nextId = `g_${xi}_${yi + 1}`;
          const isRiverBridge = (xi === 0 && yi === 3) || (xi === 2 && yi === 4);
          const width =
            xi === 3
              ? 162
              : xi === 7
                ? 116
                : district === 'palm_heights' && xi <= 1 && yi <= 2
                  ? 86
                  : 132;
          const trafficWeight =
            district === 'palm_heights' && xi <= 1 && yi <= 2
              ? 0.26
              : xi === 3 || xi === 7
                ? 1.45
                : 0.95;
          connect(id, nextId, width, trafficWeight, {
            isBridge: isRiverBridge,
            curbColor: xi === 7 ? '#ff3ea5' : district === 'palm_heights' ? '#94a3b8' : undefined,
          });
        }
      }
    }
  }

  // 2. Curved Scenic Roads (replacing overlapped grid edges cleanly — ZERO grid roads underneath!)
  // 2a. Curved Cypress Riverbank Parkway sweeping along the northeast edge of Cypress River
  const riverCurveNodes = [
    addNode('rc_0', 840, 3220),
    addNode('rc_1', 1180, 3440),
    addNode('rc_2', 1920, 3980), // Ties cleanly into the real g_2_4 river-bridge junction!
  ];
  connect('g_0_3', riverCurveNodes[0].id, 118, 0.75, { curbColor: '#38bdf8' });
  connect(riverCurveNodes[0].id, riverCurveNodes[1].id, 118, 0.75, { curbColor: '#38bdf8' });
  connect(riverCurveNodes[1].id, 'g_2_4', 118, 0.75, { curbColor: '#38bdf8' });
  // Real clean T-junction feeders from the north grid into Cypress Riverbank Parkway
  connect('g_1_3', riverCurveNodes[1].id, 118, 0.65);
  connect('g_2_3', 'g_2_4', 118, 0.65);
  // Continue parkway cleanly from g_2_4 down the east bank to Marina corner g_3_5
  const riverSouth = addNode('rc_3', 2380, 4520);
  connect('g_2_4', riverSouth.id, 118, 0.75, { curbColor: '#38bdf8' });
  connect(riverSouth.id, 'g_3_5', 118, 0.75, { curbColor: '#38bdf8' });
  // Remove unused duplicate rc_2 node (g_2_4 already exists at 1920, 3980)
  intersections.splice(intersections.indexOf(riverCurveNodes[2]), 1);
  nodeMap.delete('rc_2');

  // 2b. Curved Park Crescent looping organically around the northern edge of Central City Park (sole road there!)
  const parkCurveNodes = [
    addNode('pc_0', 4020, 1280),
    addNode('pc_1', 4260, 1310),
    addNode('pc_2', 4500, 1280),
  ];
  connect('g_4_1', parkCurveNodes[0].id, 118, 0.7, { curbColor: '#34d399' });
  connect(parkCurveNodes[0].id, parkCurveNodes[1].id, 118, 0.7, { curbColor: '#34d399' });
  connect(parkCurveNodes[1].id, parkCurveNodes[2].id, 118, 0.7, { curbColor: '#34d399' });
  connect(parkCurveNodes[2].id, 'g_5_1', 118, 0.7, { curbColor: '#34d399' });

  // 2c. Assign realistic Intersection Controls:
  // - Palm Heights residential junctions & narrow side-street feeders -> STOP SIGNS
  // - Major multi-lane arterial junctions -> SYNCHRONIZED TRAFFIC LIGHTS
  for (const node of intersections) {
    if (node.neighbors.length <= 2) {
      node.control = 'none';
      continue;
    }
    const touching = segments.filter(
      (s) => !s.isClosedMarket && (s.fromId === node.id || s.toId === node.id),
    );
    const hasNarrowSideStreet = touching.some((s) => s.width <= 106);
    const hasMajorArterial = touching.some((s) => s.width >= 124);

    if (node.district === 'palm_heights' || (hasNarrowSideStreet && !hasMajorArterial)) {
      node.control = 'stop_sign';
    } else if (hasNarrowSideStreet && hasMajorArterial && node.x <= 2150) {
      // Residential side streets feeding into larger avenues get stop signs!
      node.control = 'stop_sign';
    } else {
      node.control = 'traffic_light';
    }
  }

  // 3. Singular Handcrafted Landmarks (reserved block zones!)
  // 3a. Vault Plaza & Prominent 3D Water Fountain (Downtown Neon center block: x=2860..3780, y=2040..2920)
  const fountain: WaterFountainSpec = {
    x: 3320,
    y: 2480,
    outerRadius: 118,
    basinRadius: 96,
  };
  // Plaza benches encircling the landscaped fountain plaza
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    props.push({
      x: fountain.x + Math.cos(a) * 168,
      y: fountain.y + Math.sin(a) * 168,
      kind: 'bench',
      color: '#38bdf8',
      angle: a + Math.PI / 2,
    });
  }

  // 3b. Central City Park (Midtown Commercial block: x=3780..4740, y=1180..2040)
  const park: ParkZone = {
    x: 4260,
    y: 1640,
    radiusX: 350,
    radiusY: 265,
    pondX: 4320,
    pondY: 1680,
    pondRadius: 96,
  };
  props.push({ x: 4070, y: 1580, kind: 'gazebo', color: '#34d399', angle: 0 });
  const treeSpecies: Array<PalmTree['kind']> = ['park_tree', 'cypress', 'jacaranda', 'pine', 'palm'];
  // Lush varied trees scattered inside Central City Park
  for (let i = 0; i < 20; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 115 + rng() * 195;
    const tx = park.x + Math.cos(a) * rad * 1.15;
    const ty = park.y + Math.sin(a) * rad * 0.85;
    if (dist(tx, ty, park.pondX, park.pondY) > park.pondRadius + 30 && dist(tx, ty, 4070, 1580) > 65) {
      palms.push({
        x: tx,
        y: ty,
        radius: 17 + rng() * 7,
        phase: rng() * Math.PI * 2,
        kind: treeSpecies[Math.floor(rng() * 4)],
      });
    }
  }

  // 3c. Enlarged Enterable Neon Mart Supermarket + Parking Lot (Midtown block: x=3780..4740, y=2040..2920)
  const grocery: GroceryShellSpec = {
    x: 3910,
    y: 2125,
    w: 660,
    h: 380,
    doorCenterX: 4240,
    doorWidth: 128,
    wallThickness: 16,
  };
  // Visual shell building (marked `isEnterableShell` so collision uses split perimeter walls!)
  buildings.push({
    id: 'b_grocery_shell',
    x: grocery.x,
    y: grocery.y,
    w: grocery.w,
    h: grocery.h,
    height: 48,
    district: 'midtown_commercial',
    archetype: 'grocery',
    primaryColor: '#1e293b',
    neonAccent: '#34d399',
    roofStyle: 'grocery',
    label: 'NEON MART',
    isEnterableShell: true,
  });
  // Split solid walls around the open 128-unit wide glass doorway on the south wall!
  const wt = grocery.wallThickness;
  extraColliders.push(
    { x: grocery.x, y: grocery.y, w: grocery.w, h: wt }, // North back wall
    { x: grocery.x, y: grocery.y, w: wt, h: grocery.h }, // West wall
    { x: grocery.x + grocery.w - wt, y: grocery.y, w: wt, h: grocery.h }, // East wall
    {
      x: grocery.x,
      y: grocery.y + grocery.h - wt,
      w: grocery.doorCenterX - grocery.doorWidth / 2 - grocery.x,
      h: wt,
    }, // South-left front wall
    {
      x: grocery.doorCenterX + grocery.doorWidth / 2,
      y: grocery.y + grocery.h - wt,
      w: grocery.x + grocery.w - (grocery.doorCenterX + grocery.doorWidth / 2),
      h: wt,
    }, // South-right front wall
  );

  // Marked Grocery Parking Lot right south of the open entrance
  parkingLots.push({
    x: 3910,
    y: 2520,
    w: 660,
    h: 295,
    stallCount: 10,
  });

  // 3d. Closed-Off Street Market (North side = Produce Vendors, South side = Prepared Food Grills!)
  const produceColors = ['#16a34a', '#22c55e', '#84cc16', '#eab308', '#10b981'];
  const produceLabels = ['ORGANIC FRUIT', 'FARM VEGGIES', 'CITRUS GROVE', 'LOCAL PRODUCE', 'BERRIES'];
  const foodColors = ['#ef4444', '#ff3ea5', '#f97316', '#ec4899', '#e11d48'];
  const foodLabels = ['TACO GRILL', 'RAMEN & BAO', 'NEON BURGERS', 'CAFÉ ESPRESSO', 'EMPANADAS'];
  for (let i = 0; i < 5; i++) {
    const sx = 4910 + i * 115;
    marketStalls.push({
      id: `stall_${i * 2}`,
      x: sx,
      y: 1995,
      angle: 0,
      canopyColor: produceColors[i % produceColors.length],
      label: produceLabels[i % produceLabels.length],
      vendorKind: 'produce',
    });
    marketStalls.push({
      id: `stall_${i * 2 + 1}`,
      x: sx,
      y: 2085,
      angle: Math.PI,
      canopyColor: foodColors[i % foodColors.length],
      label: foodLabels[i % foodLabels.length],
      vendorKind: 'prepared_food',
    });
  }
  // Sturdy neon bollards closing both ends of the market street to cars (pedestrians slip right between!)
  for (const bx of [4828, 5452]) {
    for (const by of [2004, 2040, 2076]) {
      props.push({ x: bx, y: by, kind: 'bollard', color: '#facc15', angle: 0 });
      extraColliders.push({ x: bx - 5, y: by - 5, w: 10, h: 10 });
    }
  }

  // 3e. Wooden Ocean Pier jutting straight out from the coastal boardwalk over the Atlantic waves!
  const pier: PierSpec = {
    x: BEACH_START_X - 2,
    y: 2660,
    length: 740,
    width: 96,
  };

  // 3f. Neon PD Precinct HQ (Southwest across Cypress River: block x=520..1180, y=3980..4980)
  buildings.push({
    id: 'b_neon_pd_hq',
    x: 680,
    y: 4320,
    w: 320,
    h: 220,
    height: 110,
    district: 'west_parkway',
    archetype: 'stepped_plaza',
    primaryColor: '#13203d',
    neonAccent: '#38bdf8',
    roofStyle: 'helipad',
    label: 'NEON PD HQ',
  });
  parkingLots.push({ x: 680, y: 4580, w: 320, h: 220, stallCount: 5 });

  // 3g. Unique District Gas Stations (distinct architecture, color schemes, randomized $3.50–$4.95 fuel prices!)
  const rollFuelPrices = (): { regular: number; mid: number; premium: number } => {
    const reg = Math.round((3.5 + Math.random() * 1.05) * 100) / 100;
    const mid = Math.min(4.95, Math.round((reg + 0.2) * 100) / 100);
    const prem = Math.min(4.95, Math.round((reg + 0.4) * 100) / 100);
    return { regular: reg, mid, premium: prem };
  };
  const gasStations: GasStationSpec[] = [
    {
      id: 'gs_kwik_trip',
      name: 'KWIK TRIP',
      district: 'midtown_commercial',
      x: 3875,
      y: 3015,
      w: 270,
      h: 210,
      layout: 'parallel_dual',
      primaryColor: '#dc2626',
      secondaryColor: '#f8fafc',
      accentColor: '#991b1b',
      pumpX: 4010,
      pumpY: 3155,
      storeRect: { x: 3885, y: 3022, w: 250, h: 72 },
      cashierX: 4010,
      cashierY: 3104,
      cashierAngle: Math.PI / 2,
      registerX: 4010,
      registerY: 3116,
      fuelPrices: rollFuelPrices(),
    },
    {
      id: 'gs_eleventy_seven',
      name: 'ELEVENTY SEVEN',
      district: 'downtown_neon',
      x: 2495,
      y: 3015,
      w: 270,
      h: 210,
      layout: 'corner_l',
      primaryColor: '#16a34a',
      secondaryColor: '#ffffff',
      accentColor: '#f97316',
      pumpX: 2565,
      pumpY: 3165,
      storeRect: { x: 2575, y: 3022, w: 182, h: 76 },
      cashierX: 2666,
      cashierY: 3108,
      cashierAngle: Math.PI / 2,
      registerX: 2666,
      registerY: 3120,
      fuelPrices: rollFuelPrices(),
    },
    {
      id: 'gs_suncoast_fuel',
      name: 'SUNCOAST FUEL',
      district: 'ocean_strip',
      x: 5630,
      y: 3015,
      w: 250,
      h: 200,
      layout: 'angled_surf',
      primaryColor: '#eab308',
      secondaryColor: '#f8fafc',
      accentColor: '#06b6d4',
      pumpX: 5755,
      pumpY: 3155,
      storeRect: { x: 5640, y: 3022, w: 230, h: 68 },
      cashierX: 5755,
      cashierY: 3100,
      cashierAngle: Math.PI / 2,
      registerX: 5755,
      registerY: 3112,
      fuelPrices: rollFuelPrices(),
    },
    {
      id: 'gs_harbor_diesel',
      name: 'HARBOR DIESEL',
      district: 'marina_bay',
      x: 3875,
      y: 4070,
      w: 275,
      h: 210,
      layout: 'truck_bay',
      primaryColor: '#1e3a5f',
      secondaryColor: '#e2e8f0',
      accentColor: '#f59e0b',
      pumpX: 4012,
      pumpY: 4215,
      storeRect: { x: 3885, y: 4078, w: 255, h: 74 },
      cashierX: 4012,
      cashierY: 4162,
      cashierAngle: Math.PI / 2,
      registerX: 4012,
      registerY: 4174,
      fuelPrices: rollFuelPrices(),
    },
    {
      id: 'gs_cypress_express',
      name: 'CYPRESS EXPRESS',
      district: 'west_parkway',
      x: 1270,
      y: 4680,
      w: 260,
      h: 210,
      layout: 'drive_thru',
      primaryColor: '#2563eb',
      secondaryColor: '#f1f5f9',
      accentColor: '#ef4444',
      pumpX: 1400,
      pumpY: 4740,
      storeRect: { x: 1280, y: 4808, w: 240, h: 72 },
      cashierX: 1400,
      cashierY: 4798,
      cashierAngle: -Math.PI / 2,
      registerX: 1400,
      registerY: 4786,
      fuelPrices: rollFuelPrices(),
    },
  ];
  for (const gs of gasStations) {
    // Only the convenience store structure is solid so Jon Jon can drive right under pump canopies!
    extraColliders.push({ ...gs.storeRect });
  }

  // 3h. Singular Civic Clock Tower Landmark in Downtown block 2,1 & Leonida Gun & Tactical in 3,3
  buildings.push(
    {
      id: 'b_civic_clock_tower',
      x: 2480,
      y: 1265,
      w: 220,
      h: 220,
      height: 140,
      district: 'downtown_neon',
      archetype: 'clock_tower',
      primaryColor: '#e2ddd3',
      neonAccent: '#f59e0b',
      roofStyle: 'spire',
      label: 'CIVIC CLOCK TOWER',
    },
    {
      id: 'b_gun_shop',
      x: 3530,
      y: 3004,
      w: 160,
      h: 170,
      height: 64,
      district: 'downtown_neon',
      archetype: 'corner_store',
      primaryColor: '#291c22',
      neonAccent: '#ef4444',
      roofStyle: 'flat',
      label: 'SAN BOHR GUN & TACTICAL',
      facing: 'east',
      isInteractive: true,
      doorSides: ['east', 'north'],
    },
  );

  // Solid base colliders for the Coastal Ferris Wheel & Marina Lighthouse landmarks
  extraColliders.push(
    { x: 6483, y: 2473, w: 64, h: 44 }, // Coastal Ferris Wheel (6515, 2495)
    { x: 6090, y: 5100, w: 60, h: 60 }, // Marina Lighthouse stone plinth (6120, 5130)
  );

  // 4. Populate Asymmetric District Blocks (skipping reserved landmark blocks & river corridor!)
  let bCounter = 1;
  const reservedBlocks = new Set([
    '3,2', // Vault Plaza + Fountain
    '4,1', // Central City Park
    '4,2', // Neon Mart Grocery + Parking Lot
    '0,4', // Neon PD Precinct HQ
  ]);

  for (let bx = 0; bx < MAIN_VERTICAL_X.length - 1; bx++) {
    for (let by = 0; by < MAIN_HORIZONTAL_Y.length - 1; by++) {
      const key = `${bx},${by}`;
      if (reservedBlocks.has(key)) continue;

      // Keep commercial & oceanfront buildings tight to the real street sidewalk (~18u setback, no empty concrete desert!)
      const left = MAIN_VERTICAL_X[bx] + 84;
      const right = bx === 6 ? MAIN_VERTICAL_X[bx + 1] - 70 : MAIN_VERTICAL_X[bx + 1] - 84;
      const top = MAIN_HORIZONTAL_Y[by] + 84;
      const bottom = MAIN_HORIZONTAL_Y[by + 1] - 84;
      const bw = right - left;
      const bh = bottom - top;
      if (bw < 130 || bh < 130) continue;

      const cx = (left + right) / 2;
      const cy = (top + bottom) / 2;
      const district = getDistrictForPoint(cx, cy);

      // Keep Marina Bay Docks open courtyard for Turf Takedown + containers/cranes
      if (key === '5,4' || key === '6,4') {
        buildMarinaPortYard(
          left,
          top,
          bw,
          bh,
          buildings,
          extraColliders,
          props,
          rng,
          () => `b_${bCounter++}`,
        );
        continue;
      }

      // Palm Heights Residential: Dense single-family homes pulled tight up to ALL 4 street curbs!
      if (district === 'palm_heights') {
        const rLeft = MAIN_VERTICAL_X[bx] + 54;
        const rRight = MAIN_VERTICAL_X[bx + 1] - 54;
        const rTop = MAIN_HORIZONTAL_Y[by] + 54;
        const rBottom = MAIN_HORIZONTAL_Y[by + 1] - 54;
        buildResidentialBlock(
          rLeft,
          rTop,
          rRight - rLeft,
          rBottom - rTop,
          buildings,
          residentialPools,
          palms,
          rng,
          () => `b_${bCounter++}`,
          key === '0,1',
        );
        continue;
      }

      // Solid Party-Wall Downtown Blocks: flush building-to-building strips, corner stores & few alleys!
      if (district === 'downtown_neon') {
        buildSolidDowntownBlock(
          key,
          bx,
          by,
          left,
          top,
          bw,
          bh,
          buildings,
          gasStations,
          rng,
          () => `b_${bCounter++}`,
        );
        continue;
      }

      // Standard asymmetric multi-building blocks (tight to curbs, crisp alleys, zero empty voids!)
      const alley = 30;
      const splitX = left + bw * (0.44 + rng() * 0.12);
      const splitY = top + bh * (0.44 + rng() * 0.12);
      const quads = [
        { x: left, y: top, w: splitX - left - alley / 2, h: splitY - top - alley / 2 },
        { x: splitX + alley / 2, y: top, w: right - (splitX + alley / 2), h: splitY - top - alley / 2 },
        { x: left, y: splitY + alley / 2, w: splitX - left - alley / 2, h: bottom - (splitY + alley / 2) },
        {
          x: splitX + alley / 2,
          y: splitY + alley / 2,
          w: right - (splitX + alley / 2),
          h: bottom - (splitY + alley / 2),
        },
      ];

      for (let q = 0; q < quads.length; q++) {
        const rect = quads[q];
        if (rect.w < 75 || rect.h < 75) continue;
        // Skip any building footprint overlapping the winding Cypress River!
        if (rectNearRiver(rect.x, rect.y, rect.w, rect.h)) continue;
        // Reserve Civic Clock Tower plot & each district's Gas Station parcel
        if (key === '2,1' && q === 1) continue;
        if (gasStations.some((gs) => rectsOverlap(rect.x, rect.y, rect.w, rect.h, gs.x - 10, gs.y - 10, gs.w + 20, gs.h + 20))) {
          continue;
        }

        const neons = DISTRICT_NEONS[district];
        const bodies = DISTRICT_BODIES[district];

        // Dramatic district-based height variance!
        const height =
          district === 'ocean_strip'
            ? 68 + rng() * 105 // Mid-tall Art Deco beach hotels
            : district === 'midtown_commercial'
              ? 54 + rng() * 76
              : district === 'marina_bay'
                ? 42 + rng() * 52
                : 58 + rng() * 78;

        const roofStyles: Building['roofStyle'][] =
          district === 'marina_bay'
            ? ['warehouse', 'flat']
            : ['flat', 'skylight', 'helipad'];

        const label =
          key === '6,2' && q === 0
            ? 'NEON HOTEL'
            : key === '6,1' && q === 0
              ? 'SUNSET PALMS'
              : undefined;

        const archetype: BuildingArchetype = pickArchetype(district, height, rng);

        buildings.push({
          id: `b_${bCounter++}`,
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          w: Math.round(rect.w),
          h: Math.round(rect.h),
          height: Math.round(height),
          district,
          archetype,
          primaryColor: bodies[Math.floor(rng() * bodies.length)],
          neonAccent: neons[Math.floor(rng() * neons.length)],
          roofStyle: roofStyles[Math.floor(rng() * roofStyles.length)],
          label,
        });
      }
    }
  }

  // Add framing skyscrapers at corners of Vault Plaza (keeping the central fountain wide open!)
  buildings.push(
    {
      id: `b_${bCounter++}`,
      x: 2975,
      y: 2150,
      w: 155,
      h: 155,
      height: 295,
      district: 'downtown_neon',
      archetype: 'glass_spire',
      primaryColor: '#11182c',
      neonAccent: '#00f0ff',
      roofStyle: 'spire',
      label: 'VAULT PLAZA',
    },
    {
      id: `b_${bCounter++}`,
      x: 3515,
      y: 2150,
      w: 155,
      h: 155,
      height: 335,
      district: 'downtown_neon',
      archetype: 'stepped_plaza',
      primaryColor: '#151c36',
      neonAccent: '#a855f7',
      roofStyle: 'helipad',
    },
  );

  // 4b. Outer Palm Heights perimeter single-family rows (eliminates empty bare concrete across west & north residential streets!)
  const outerStucco = ['#f8fafc', '#fde68a', '#fecdd3', '#bae6fd', '#fed7aa', '#d1fae5'];
  const outerNeons = ['#ffb020', '#2dd4bf', '#f472b6', '#38bdf8'];
  // North edge facing south onto y = 520 street (Palm Heights NW corridor)
  for (let hx = 590; hx <= 1850; hx += 84) {
    if (Math.abs(hx - 1180) < 62) continue;
    buildings.push({
      id: `b_${bCounter++}`,
      x: hx,
      y: 392,
      w: 62,
      h: 56,
      height: Math.round(22 + rng() * 7),
      district: 'palm_heights',
      archetype: rng() < 0.45 ? 'villa_modern' : 'villa_mediterranean',
      primaryColor: outerStucco[Math.floor(rng() * outerStucco.length)],
      neonAccent: outerNeons[Math.floor(rng() * outerNeons.length)],
      roofStyle: 'villa',
      facing: 'south',
    });
  }
  // West edge facing east onto x = 520 street (Palm Heights west side)
  for (let hy = 590; hy <= 2840; hy += 86) {
    if (Math.abs(hy - 1180) < 62 || Math.abs(hy - 2040) < 62) continue;
    buildings.push({
      id: `b_${bCounter++}`,
      x: 392,
      y: hy,
      w: 58,
      h: 62,
      height: Math.round(22 + rng() * 7),
      district: 'palm_heights',
      archetype: rng() < 0.45 ? 'villa_modern' : 'villa_mediterranean',
      primaryColor: outerStucco[Math.floor(rng() * outerStucco.length)],
      neonAccent: outerNeons[Math.floor(rng() * outerNeons.length)],
      roofStyle: 'villa',
      facing: 'east',
    });
  }

  // 4c. Coastal Boardwalk Frontage Shops, Cafes & Boutique Inns (just 4u west of the wooden boardwalk!)
  const frontageLabels = ['SURF SHACK', 'PIER ARCADE', 'SUNSET CAFE', 'BEACH GRILL', 'PALM INN'];
  const frontageBodies = ['#2d204a', '#242d4c', '#382246', '#1e3547'];
  const frontageNeons = ['#ff3ea5', '#00f5d4', '#facc15', '#38bdf8'];
  let frontageIdx = 0;
  for (let by = 0; by < MAIN_HORIZONTAL_Y.length - 1; by++) {
    const marginTop = by === 3 ? 90 : 72;
    const marginBottom = by + 1 === 3 ? 90 : 72;
    const spanTop = MAIN_HORIZONTAL_Y[by] + marginTop;
    const spanBottom = MAIN_HORIZONTAL_Y[by + 1] - marginBottom;
    let curY = spanTop;
    while (curY + 95 <= spanBottom) {
      const bh = Math.min(138 + Math.floor(rng() * 52), spanBottom - curY);
      // Leave wide open ocean-view entrance corridor straight onto Ocean Pier
      if (curY + bh > pier.y - 115 && curY < pier.y + 115) {
        curY += bh + 22;
        continue;
      }
      buildings.push({
        id: `b_${bCounter++}`,
        x: 6328,
        y: Math.round(curY),
        w: 76,
        h: Math.round(bh - 10),
        height: Math.round(26 + rng() * 22),
        district: 'ocean_strip',
        archetype: frontageIdx % 2 === 0 ? 'strip_mall' : 'art_deco_hotel',
        primaryColor: frontageBodies[frontageIdx % frontageBodies.length],
        neonAccent: frontageNeons[frontageIdx % frontageNeons.length],
        roofStyle: frontageIdx % 3 === 0 ? 'skylight' : 'flat',
        label: frontageLabels[frontageIdx % frontageLabels.length],
        facing: 'east',
      });
      frontageIdx++;
      curY += bh + 18;
    }
  }

  // 4d. Solid Outer-Roadside Urban Frontage (tight 20u sidewalk setback — zero walk-through boxes!)
  const pushOuterBuilding = (
    bx: number,
    by: number,
    bw: number,
    bh: number,
    district: DistrictId,
    facing: Building['facing'],
    tallBias = false,
  ): void => {
    const neons = DISTRICT_NEONS[district];
    const bodies = DISTRICT_BODIES[district];
    const height = tallBias
      ? Math.round(120 + rng() * 120)
      : district === 'downtown_neon'
        ? Math.round(110 + rng() * 125)
        : Math.round(62 + rng() * 82);
    const archetype = pickArchetype(district, height, rng);
    buildings.push({
      id: `b_${bCounter++}`,
      x: Math.round(bx),
      y: Math.round(by),
      w: Math.round(bw),
      h: Math.round(bh),
      height,
      district,
      archetype,
      primaryColor: bodies[Math.floor(rng() * bodies.length)],
      neonAccent: neons[Math.floor(rng() * neons.length)],
      roofStyle: height > 165 ? 'helipad' : 'flat',
      facing,
    });
  };

  // South Outer Avenue (y = 4980): solid curb-side buildings along y = 5066 (skipping Cypress River & Lighthouse)
  let sxCursor = 460;
  while (sxCursor < 5950) {
    const bw = Math.min(Math.round(148 + rng() * 68), 5950 - sxCursor);
    const bh = Math.round(132 + rng() * 12);
    if (bw >= 110 && !rectNearRiver(sxCursor, 5066, bw, bh)) {
      pushOuterBuilding(sxCursor, 5066, bw, bh, getDistrictForPoint(sxCursor + bw / 2, 4920), 'north');
    }
    sxCursor += bw + Math.round(16 + rng() * 4);
  }

  // North Outer Avenue east of Palm Heights (y = 520): solid curb-side buildings ending at y = 434
  let nxCursor = 2005;
  while (nxCursor < 6260) {
    const bw = Math.min(Math.round(148 + rng() * 68), 6260 - nxCursor);
    const bh = Math.round(132 + rng() * 12);
    const distAt = nxCursor + bw / 2 < 3780 ? 'downtown_neon' : getDistrictForPoint(nxCursor + bw / 2, 600);
    if (bw >= 110) {
      pushOuterBuilding(
        nxCursor,
        434 - bh,
        bw,
        bh,
        distAt,
        'south',
        distAt === 'downtown_neon',
      );
    }
    nxCursor += bw + Math.round(16 + rng() * 4);
  }

  // West Outer Avenue south of Palm Heights (x = 520): solid curb-side buildings ending at x = 434
  let wyCursor = 3010;
  while (wyCursor < 4890) {
    const bh = Math.min(Math.round(148 + rng() * 68), 4890 - wyCursor);
    const bw = Math.round(132 + rng() * 12);
    const bx = 434 - bw;
    if (bh >= 110 && !rectNearRiver(bx, wyCursor, bw, bh)) {
      pushOuterBuilding(bx, wyCursor, bw, bh, 'west_parkway', 'east');
    }
    wyCursor += bh + Math.round(16 + rng() * 4);
  }

  // 5. Ocean Strip Palm Promenade, Beach Umbrellas & Lifeguard Towers
  for (let y = 580; y <= 4920; y += 165) {
    if (Math.abs(y - pier.y) < 110) continue;
    if (MAIN_HORIZONTAL_Y.some((hy) => Math.abs(y - hy) < 95)) continue;
    palms.push({
      x: BEACH_START_X + 26 + (rng() - 0.5) * 8,
      y: y + (rng() - 0.5) * 18,
      radius: 19 + rng() * 6,
      phase: rng() * Math.PI * 2,
      kind: 'palm',
    });
  }
  const umbrellaColors = ['#ff3ea5', '#00f5d4', '#facc15', '#38bdf8'];
  for (let y = 620; y <= 4900; y += 280) {
    if (Math.abs(y - pier.y) < 150) continue;
    const uX = BEACH_START_X + 95 + rng() * 115;
    const uCol = umbrellaColors[Math.floor(rng() * umbrellaColors.length)];
    props.push(
      {
        x: uX,
        y,
        kind: 'umbrella',
        color: uCol,
        angle: rng() * Math.PI * 2,
      },
      {
        x: uX + 16,
        y: y + 10,
        kind: 'beach_chair',
        color: umbrellaColors[(Math.floor(rng() * umbrellaColors.length) + 1) % umbrellaColors.length],
        angle: Math.PI / 2 + (rng() - 0.5) * 0.35,
      },
    );
    if (y % 840 < 280) {
      props.push({
        x: BEACH_START_X + 235,
        y: y + 110,
        kind: 'lifeguard',
        color: '#f8fafc',
        angle: 0,
      });
    }
  }

  // 6. Points of Interest across the expanded 6-district Leonida Bay!
  const safehouseSpawn: Vec2 = { x: 1180, y: 1180 };
  const policeHqSpawn: Vec2 = { x: 840, y: 4920 };

  pois.push(
    {
      id: 'poi_safehouse',
      kind: 'safehouse',
      name: 'PALM HEIGHTS SAFEHOUSE',
      subtitle: 'Enter Your Villa • Nap (+50% Energy), Wardrobe & Save',
      x: 1052,
      y: 1242,
      radius: 48,
      color: '#00f0ff',
    },
    {
      id: 'poi_i41_north_gate',
      kind: 'highway_gate',
      name: 'I-41 NORTHBOUND — OSHKOSH, WI',
      subtitle: 'Drive Up to Border Gate & Press [E] to Travel to Oshkosh',
      x: 520,
      y: 4980,
      radius: 58,
      color: '#f59e0b',
    },
    {
      id: 'poi_grocery',
      kind: 'grocery',
      name: 'HOT DELI COUNTER',
      subtitle: 'Order Hot Deli Sub & Soup ($24)',
      x: grocery.x + 540,
      y: grocery.y + 92,
      radius: 46,
      color: '#34d399',
      itemCost: 24,
      energyGain: 65,
      healthGain: 45,
      itemActionLabel: 'HOT DELI SUB & SOUP (-$24)',
    },
    {
      id: 'poi_grocery_bakery',
      kind: 'grocery',
      name: 'FRESH BAKERY',
      subtitle: 'Grab Warm Croissant & Glazers ($14)',
      x: grocery.x + 115,
      y: grocery.y + 92,
      radius: 44,
      color: '#fbbf24',
      itemCost: 14,
      energyGain: 35,
      healthGain: 20,
      itemActionLabel: 'FRESH BAKERY PASTRIES (-$14)',
    },
    {
      id: 'poi_grocery_meat',
      kind: 'grocery',
      name: 'MEAT & BUTCHER',
      subtitle: 'Grab Smoked Jerky & Butcher Pack ($26)',
      x: grocery.x + 330,
      y: grocery.y + 92,
      radius: 44,
      color: '#fb7185',
      itemCost: 26,
      energyGain: 55,
      healthGain: 50,
      itemActionLabel: 'SMOKED BUTCHER PACK (-$26)',
    },
    {
      id: 'poi_grocery_freezer',
      kind: 'grocery',
      name: 'FREEZER AISLE',
      subtitle: 'Reach In Freezer: Ice Cream & Cold Brew ($16)',
      x: grocery.x + 585,
      y: grocery.y + 225,
      radius: 44,
      color: '#38bdf8',
      itemCost: 16,
      energyGain: 45,
      healthGain: 15,
      itemActionLabel: 'FREEZER ICE CREAM & COLD BREW (-$16)',
    },
    {
      id: 'poi_grocery_produce',
      kind: 'grocery',
      name: 'PRODUCE ISLAND',
      subtitle: 'Pick Fresh Orchard Fruit Bowl ($12)',
      x: grocery.x + 485,
      y: grocery.y + 305,
      radius: 42,
      color: '#4ade80',
      itemCost: 12,
      energyGain: 30,
      healthGain: 30,
      itemActionLabel: 'FRESH ORCHARD FRUIT (-$12)',
    },
    {
      id: 'poi_grocery_snacks',
      kind: 'grocery',
      name: 'SNACK & CEREAL SHELF',
      subtitle: 'Grab Chips & Energy Drink Off Shelf ($18)',
      x: grocery.x + 260,
      y: grocery.y + 200,
      radius: 40,
      color: '#facc15',
      itemCost: 18,
      energyGain: 60,
      healthGain: 10,
      itemActionLabel: 'SHELF SNACKS & ENERGY DRINK (-$18)',
    },
    {
      id: 'poi_grocery_drinks',
      kind: 'grocery',
      name: 'COLD BEVERAGE SHELF',
      subtitle: 'Grab Sports Drink & Protein Bar ($15)',
      x: grocery.x + 415,
      y: grocery.y + 200,
      radius: 40,
      color: '#2dd4bf',
      itemCost: 15,
      energyGain: 50,
      healthGain: 20,
      itemActionLabel: 'SPORTS DRINK & PROTEIN BAR (-$15)',
    },
    {
      id: 'poi_garage',
      kind: 'garage',
      name: 'TURBO & NEON GARAGE',
      subtitle: 'Repair • Respray • Upgrades',
      x: 2860,
      y: 1320,
      radius: 52,
      color: '#00f0ff',
    },
    {
      id: 'poi_armory',
      kind: 'armory',
      name: 'SAN BOHR GUN & TACTICAL',
      subtitle: 'Enter Gun Shop • Buy Weapons, Ammo & Armor',
      x: 3706,
      y: 3089,
      radius: 44,
      color: '#ef4444',
      exitAngle: 0,
    },
    {
      id: 'poi_mission_courier',
      kind: 'mission_giver',
      name: 'NEON COURIER',
      subtitle: 'Citywide Express Run ($550)',
      x: 1994,
      y: 1280,
      radius: 48,
      color: '#00f5d4',
      missionId: 'neon_courier',
    },
    {
      id: 'poi_mission_vault',
      kind: 'mission_giver',
      name: 'VAULT CIRCUIT',
      subtitle: 'Fountain Plaza Heist + Escape ($1,100)',
      x: 3320,
      y: 2740,
      radius: 50,
      color: '#a855f7',
      missionId: 'vault_circuit',
    },
    {
      id: 'poi_mission_race',
      kind: 'mission_giver',
      name: 'STREET BLITZ',
      subtitle: 'Ocean Strip Coastal Race ($750)',
      x: 6202,
      y: 1450,
      radius: 48,
      color: '#facc15',
      missionId: 'street_blitz',
    },
    {
      id: 'poi_mission_marina',
      kind: 'mission_giver',
      name: 'TURF TAKEDOWN',
      subtitle: 'Clear Neon PD Port Lockdown ($900)',
      x: 5020,
      y: 4255,
      radius: 52,
      color: '#fb7185',
      missionId: 'marina_takedown',
    },
  );

  // Add all 10 individual interactive Street Market stalls & all 5 District Gas Stations!
  const stallItemOffers = [
    { cost: 12, energy: 30, health: 22, label: 'FRESH BERRY BOWL' },
    { cost: 14, energy: 35, health: 25, label: 'AVOCADO & TOMATO BOX' },
    { cost: 10, energy: 28, health: 18, label: 'FLORIDA CITRUS PRESS' },
    { cost: 13, energy: 32, health: 24, label: 'HONEYCOMB & MELON CUP' },
    { cost: 12, energy: 34, health: 22, label: 'STRAWBERRY SMOOTHIE' },
    { cost: 22, energy: 55, health: 42, label: 'STREET TACOS' },
    { cost: 24, energy: 60, health: 45, label: 'HOT RAMEN & BAO' },
    { cost: 22, energy: 58, health: 38, label: 'DOUBLE SMASH BURGER' },
    { cost: 14, energy: 65, health: 12, label: 'ICED ESPRESSO' },
    { cost: 18, energy: 45, health: 32, label: 'GOLDEN EMPANADAS' },
  ];
  for (let i = 0; i < marketStalls.length; i++) {
    const st = marketStalls[i];
    const isProduce = st.vendorKind === 'produce';
    const offer = stallItemOffers[(isProduce ? i % 5 : 5 + (i % 5))];
    pois.push({
      id: `poi_market_${i}`,
      kind: 'market_stall',
      stationId: st.id,
      name: st.label,
      subtitle: `Grab ${offer.label.toLowerCase()} ($${offer.cost})`,
      x: st.x,
      y: isProduce ? 2022 : 2058,
      radius: 40,
      color: st.canopyColor,
      itemCost: offer.cost,
      energyGain: offer.energy,
      healthGain: offer.health,
      itemActionLabel: `${offer.label} (-$${offer.cost})`,
    });
  }

  const stationSnackNames: Record<string, string> = {
    gs_kwik_trip: 'Glazers & Coffee',
    gs_eleventy_seven: 'Slushie & Hot Roller Bites',
    gs_suncoast_fuel: 'Chilled Coconut & Wrap',
    gs_harbor_diesel: 'Thermos Roast & Jerky',
    gs_cypress_express: 'Roadhouse Pretzel & Cola',
  };
  for (const gs of gasStations) {
    const snack = stationSnackNames[gs.id] ?? 'Fuel & Snack';
    pois.push(
      {
        id: `poi_${gs.id}`,
        kind: 'gas_station',
        name: gs.name,
        subtitle: `Refuel Car Nitro + ${snack} ($20)`,
        x: gs.pumpX,
        y: gs.pumpY,
        radius: 44,
        color: gs.primaryColor,
        itemCost: 20,
        energyGain: 45,
        healthGain: 25,
        itemActionLabel: `${gs.name} NITRO REFUEL & ${snack.toUpperCase()} (-$20)`,
      },
      {
        id: `poi_door_${gs.id}`,
        kind: 'gas_store_door',
        stationId: gs.id,
        name: `${gs.name} STORE`,
        subtitle: 'Enter Store • Buy Hot Dogs or Rob Register',
        x: gs.registerX,
        y: gs.registerY,
        radius: 44,
        color: gs.primaryColor,
        exitAngle: gs.cashierAngle,
      },
    );
  }

  // 7. Promote Beach Arcade (Ocean Strip) & Clothing Boutique (Midtown/Strip) before Bodega/Diner loop!
  const promotedVenueIds = new Set<string>();
  const arcadeCandidates = buildings
    .filter(
      (b) =>
        b.district === 'ocean_strip' &&
        b.id !== 'b_gun_shop' &&
        b.id !== 'b_grocery_shell' &&
        b.archetype !== 'retro_diner' &&
        b.archetype !== 'parking_garage',
    )
    .sort((a, z) => dist(a.x + a.w / 2, a.y + a.h / 2, 6180, 2350) - dist(z.x + z.w / 2, z.y + z.h / 2, 6180, 2350));
  for (const ab of arcadeCandidates) {
    const doors = findAllStreetFacingDoors(ab, buildings, extraColliders, pois, 2);
    if (doors.length > 0) {
      promotedVenueIds.add(ab.id);
      ab.archetype = 'corner_store';
      ab.height = Math.max(42, Math.min(64, ab.height));
      ab.label = 'BOARDWALK NEON ARCADE';
      ab.neonAccent = '#ff3ea5';
      ab.isInteractive = true;
      ab.doorSides = doors.map((d) => d.side);
      doors.forEach((door, di) => {
        pois.push({
          id: di === 0 ? `poi_arcade_${ab.id}` : `poi_arcade_${ab.id}_${di}`,
          kind: 'arcade_door',
          stationId: `arcade_${ab.id}`,
          name: 'BOARDWALK NEON ARCADE',
          subtitle: 'Enter Arcade • Play Retro Cabinets for Rep & Tickets',
          x: Math.round(door.x),
          y: Math.round(door.y),
          radius: 56,
          color: '#ff3ea5',
          exitAngle: door.exitAngle,
        });
      });
      break;
    }
  }

  const boutiqueCandidates = buildings
    .filter(
      (b) =>
        !promotedVenueIds.has(b.id) &&
        (b.district === 'midtown_commercial' || b.district === 'ocean_strip') &&
        b.id !== 'b_gun_shop' &&
        b.id !== 'b_grocery_shell' &&
        b.archetype !== 'retro_diner' &&
        b.archetype !== 'parking_garage',
    )
    .sort((a, z) => {
      const aPri = a.archetype === 'strip_mall' || a.archetype === 'corner_store' ? 0 : 1;
      const zPri = z.archetype === 'strip_mall' || z.archetype === 'corner_store' ? 0 : 1;
      if (aPri !== zPri) return aPri - zPri;
      return dist(a.x + a.w / 2, a.y + a.h / 2, 4300, 2900) - dist(z.x + z.w / 2, z.y + z.h / 2, 4300, 2900);
    });
  for (const bb of boutiqueCandidates) {
    const doors = findAllStreetFacingDoors(bb, buildings, extraColliders, pois, 2);
    if (doors.length > 0) {
      promotedVenueIds.add(bb.id);
      bb.archetype = 'corner_store';
      bb.height = Math.max(42, Math.min(64, bb.height));
      bb.label = 'VICE THREADS BOUTIQUE';
      bb.neonAccent = '#c084fc';
      bb.isInteractive = true;
      bb.doorSides = doors.map((d) => d.side);
      doors.forEach((door, di) => {
        pois.push({
          id: di === 0 ? `poi_boutique_${bb.id}` : `poi_boutique_${bb.id}_${di}`,
          kind: 'boutique_door',
          stationId: `boutique_${bb.id}`,
          name: 'VICE THREADS BOUTIQUE',
          subtitle: 'Enter Boutique • Designer Outfits, Shades & Wardrobe',
          x: Math.round(door.x),
          y: Math.round(door.y),
          radius: 56,
          color: '#c084fc',
          exitAngle: door.exitAngle,
        });
      });
      break;
    }
  }

  // Auto-generate unobstructed street-facing entrance doors for Corner Stores / Bodegas & Retro Diners
  const fallbackBodegaNames = [
    'MIDTOWN BODEGA',
    'BAYSIDE DELI',
    'SUNSET CORNER MART',
    'HARBOR BODEGA',
    'CYPRESS DELI',
    '24/7 BODEGA',
    'PALM GROCER & DELI',
    'CORNER SANDWICH SHOP',
  ];
  const fallbackDinerNames = [
    'STARLIGHT DINER',
    'SUNSET CHROME DINER',
    'PALM ROUTE DINER',
    'COASTAL SKILLET DINER',
    'MIDTOWN 24H DINER',
    'OCEANVIEW DINER',
  ];
  let fallbackBodegaIdx = 0;
  let fallbackDinerIdx = 0;
  for (const b of buildings) {
    if (promotedVenueIds.has(b.id)) continue;
    if (b.archetype === 'corner_store' && b.id !== 'b_gun_shop') {
      if (!b.label) {
        b.label = fallbackBodegaNames[fallbackBodegaIdx++ % fallbackBodegaNames.length];
      }
      // Support corner bodegas (including Harbor Bodega!) with up to 2 unobstructed street-facing entrances!
      const storeDoors = findAllStreetFacingDoors(b, buildings, extraColliders, pois, 2);
      if (storeDoors.length > 0) {
        b.isInteractive = true;
        b.doorSides = storeDoors.map((d) => d.side);
        storeDoors.forEach((door, di) => {
          pois.push({
            id: di === 0 ? `poi_cs_${b.id}` : `poi_cs_${b.id}_${di}`,
            kind: 'corner_store_door',
            stationId: `cs_${b.id}`,
            name: b.label!,
            subtitle: 'Enter Bodega • Deli Sandwich or Rob Register',
            x: Math.round(door.x),
            y: Math.round(door.y),
            radius: 54,
            color: b.neonAccent,
            exitAngle: door.exitAngle,
          });
        });
      }
    } else if (b.archetype === 'retro_diner') {
      if (!b.label) {
        b.label = fallbackDinerNames[fallbackDinerIdx++ % fallbackDinerNames.length];
      }
      // Support corner diners with up to 2 unobstructed street-facing entrances (e.g. Sunset Chrome Diner!)
      const dinerDoors = findAllStreetFacingDoors(b, buildings, extraColliders, pois, 2);
      if (dinerDoors.length > 0) {
        b.isInteractive = true;
        b.doorSides = dinerDoors.map((d) => d.side);
      }
      dinerDoors.forEach((door, di) => {
        pois.push({
          id: di === 0 ? `poi_diner_${b.id}` : `poi_diner_${b.id}_${di}`,
          kind: 'diner_door',
          stationId: `diner_${b.id}`,
          name: b.label!,
          subtitle: 'Enter Diner • Sit & Order Food or Hide from Police',
          x: Math.round(door.x),
          y: Math.round(door.y),
          radius: 54,
          color: '#14b8a6',
          exitAngle: door.exitAngle,
        });
      });
    } else if (b.id === 'b_gun_shop') {
      const gunDoors = findAllStreetFacingDoors(b, buildings, extraColliders, pois, 2);
      if (gunDoors.length > 0) {
        b.isInteractive = true;
        b.doorSides = gunDoors.map((d) => d.side);
        // Add a second entrance POI on the alternate corner street if unobstructed!
        for (const door of gunDoors) {
          if (!pois.some((p) => p.kind === 'armory' && dist(p.x, p.y, door.x, door.y) < 42)) {
            pois.push({
              id: `poi_armory_${door.side}`,
              kind: 'armory',
              name: 'SAN BOHR GUN & TACTICAL',
              subtitle: 'Enter Gun Shop • Buy Weapons & Ammo (50% OFF)',
              x: Math.round(door.x),
              y: Math.round(door.y),
              radius: 54,
              color: '#ef4444',
              exitAngle: door.exitAngle,
            });
          }
        }
      }
    }
  }

  // 7b. Designate ONE iconic, fully accessible interior Downtown Multi-Story Parking Garage (never on town edge!)
  const interiorGarages = buildings
    .filter(
      (b) =>
        b.archetype === 'parking_garage' &&
        b.x > 1100 &&
        b.x + b.w < 5600 &&
        b.y > 900 &&
        b.y + b.h < 4600,
    )
    .sort((a, z) => dist(a.x, a.y, 2860, 2040) - dist(z.x, z.y, 2860, 2040));

  for (const gb of interiorGarages) {
    const doors = findAllStreetFacingDoors(gb, buildings, extraColliders, pois, 2);
    if (doors.length > 0) {
      gb.label = 'SAN BOHR MULTI-DECK GARAGE';
      gb.isInteractive = true;
      gb.doorSides = doors.map((d) => d.side);
      doors.forEach((door, di) => {
        pois.push({
          id: di === 0 ? `poi_pg_${gb.id}` : `poi_pg_${gb.id}_${di}`,
          kind: 'parking_garage_door',
          stationId: `pg_${gb.id}`,
          name: 'SAN BOHR MULTI-DECK GARAGE',
          subtitle: 'Enter 3-Story Parking Garage (Walk or Drive In!)',
          x: Math.round(door.x),
          y: Math.round(door.y),
          radius: 64,
          color: '#38bdf8',
          exitAngle: door.exitAngle,
        });
      });
      break;
    }
  }

  return {
    cityId: 'leonida_bay',
    intersections,
    segments,
    buildings,
    extraColliders,
    palms,
    pois,
    bridges,
    fountain,
    park,
    riverPoints: CYPRESS_RIVER_POINTS,
    riverHalfWidth: CYPRESS_RIVER_HALF_WIDTH,
    grocery,
    parkingLots,
    marketStalls,
    residentialPools,
    gasStations,
    props,
    pier,
    safehouseSpawn,
    policeHqSpawn,
    hasOceanBeach: true,
    hasBoardwalk: true,
    hasPier: true,
    hasFountain: true,
    hasStreetMarket: true,
    hasGroceryShell: true,
    waterStartX: WATER_START_X,
    beachStartX: BEACH_START_X,
    boardwalkStartX: BOARDWALK_START_X,
  };
}

/**
 * Generates ultra-dense single-family residential blocks in Palm Heights (2x density!):
 * - Houses pack tightly along North & South street fronts PLUS West & East interior street fronts,
 *   eliminating giant empty concrete voids inside residential blocks!
 * - Front doors face their nearest street; fenced green backyards meet neatly in the interior!
 */
function buildResidentialBlock(
  left: number,
  top: number,
  bw: number,
  bh: number,
  buildings: Building[],
  pools: ResidentialPool[],
  palms: PalmTree[],
  rng: () => number,
  nextId: () => string,
  isJonJonBlock: boolean,
): void {
  const cols = Math.max(5, Math.min(8, Math.floor(bw / 76)));
  const lotW = bw / cols;

  const villaNeons = ['#ffb020', '#2dd4bf', '#f472b6', '#fb7185', '#38bdf8'];
  const pastelStucco = ['#fde68a', '#fed7aa', '#bae6fd', '#d1fae5', '#fecdd3', '#ddd6fe', '#cbd5e1', '#d9f99d'];
  const modernStucco = ['#f8fafc', '#e2e8f0', '#e5dec9', '#d6e4ea'];
  const resTrees: Array<PalmTree['kind']> = ['palm', 'park_tree', 'cypress', 'jacaranda', 'pine'];

  const frontYardSetback = 14;

  // 1. North & South street-facing rows (tight to the curb!)
  for (let c = 0; c < cols; c++) {
    const lotX = left + c * lotW;
    const hw = Math.round(clampVal(lotW - 14, 52, 68));
    const hh = Math.round(clampVal(hw * 0.9, 48, 60));
    const houseX = Math.round(lotX + (lotW - hw) / 2);

    for (let row = 0; row < 2; row++) {
      const facing: Building['facing'] = row === 0 ? 'north' : 'south';
      const houseY =
        row === 0
          ? Math.round(top + frontYardSetback)
          : Math.round(top + bh - frontYardSetback - hh);

      const isSafehouse = isJonJonBlock && c === cols - 1 && row === 0;
      const isModern = isSafehouse || rng() < 0.45;
      const homeHeight = isSafehouse ? 29 : Math.round(22 + rng() * 8);

      buildings.push({
        id: nextId(),
        x: isSafehouse ? houseX - 6 : houseX,
        y: houseY,
        w: isSafehouse ? Math.min(hw + 14, 80) : hw,
        h: isSafehouse ? hh + 8 : hh,
        height: homeHeight,
        district: 'palm_heights',
        archetype: isModern ? 'villa_modern' : 'villa_mediterranean',
        primaryColor: isSafehouse
          ? '#f8fafc'
          : isModern
            ? modernStucco[Math.floor(rng() * modernStucco.length)]
            : pastelStucco[Math.floor(rng() * pastelStucco.length)],
        neonAccent: isSafehouse ? '#00f0ff' : villaNeons[Math.floor(rng() * villaNeons.length)],
        roofStyle: 'villa',
        facing,
        label: isSafehouse ? 'SAFEHOUSE' : undefined,
      });

      if (rng() < 0.25 || isSafehouse) {
        const poolW = Math.round(Math.min(hw * 0.65, 42));
        const poolH = 22;
        const poolY = row === 0 ? houseY + hh + 14 : houseY - poolH - 14;
        pools.push({
          x: Math.round(houseX + (hw - poolW) / 2),
          y: Math.round(poolY),
          w: poolW,
          h: poolH,
        });
      }

      if ((c + row) % 2 === 0) {
        palms.push({
          x: houseX - 5,
          y: row === 0 ? top + 6 : top + bh - 6,
          radius: 11 + rng() * 3,
          phase: rng() * Math.PI * 2,
          kind: resTrees[Math.floor(rng() * resTrees.length)],
        });
      }
    }
  }

  // 2. West & East street-facing side rows + interior courtyard infill (eliminates all mid-block blank space!)
  const midStartY = top + 108;
  const midEndY = top + bh - 108;
  const midSpan = midEndY - midStartY;
  if (midSpan >= 90) {
    const sideRows = Math.max(2, Math.floor(midSpan / 88));
    const stepY = midSpan / sideRows;

    for (let r = 0; r < sideRows; r++) {
      const hy = Math.round(midStartY + r * stepY + (stepY - 58) / 2);
      const sw = 58;
      const sh = 56;

      // West-facing house on left street curb
      buildings.push({
        id: nextId(),
        x: Math.round(left + frontYardSetback),
        y: hy,
        w: sw,
        h: sh,
        height: Math.round(22 + rng() * 7),
        district: 'palm_heights',
        archetype: rng() < 0.45 ? 'villa_modern' : 'villa_mediterranean',
        primaryColor: pastelStucco[Math.floor(rng() * pastelStucco.length)],
        neonAccent: villaNeons[Math.floor(rng() * villaNeons.length)],
        roofStyle: 'villa',
        facing: 'west',
      });

      // East-facing house on right street curb
      buildings.push({
        id: nextId(),
        x: Math.round(left + bw - frontYardSetback - sw),
        y: hy,
        w: sw,
        h: sh,
        height: Math.round(22 + rng() * 7),
        district: 'palm_heights',
        archetype: rng() < 0.45 ? 'villa_modern' : 'villa_mediterranean',
        primaryColor: modernStucco[Math.floor(rng() * modernStucco.length)],
        neonAccent: villaNeons[Math.floor(rng() * villaNeons.length)],
        roofStyle: 'villa',
        facing: 'east',
      });

      // Cozy interior cul-de-sac duplex villas filling wide mid-block expanses so there are zero bare patches!
      if (bw > 380) {
        const innerCols = Math.max(2, Math.floor((bw - 180) / 105));
        const innerStep = (bw - 180) / innerCols;
        for (let ic = 0; ic < innerCols; ic++) {
          const ix = Math.round(left + 96 + ic * innerStep + (innerStep - 56) / 2);
          buildings.push({
            id: nextId(),
            x: ix,
            y: hy,
            w: 56,
            h: 52,
            height: Math.round(21 + rng() * 7),
            district: 'palm_heights',
            archetype: rng() < 0.5 ? 'villa_modern' : 'villa_mediterranean',
            primaryColor: pastelStucco[Math.floor(rng() * pastelStucco.length)],
            neonAccent: villaNeons[Math.floor(rng() * villaNeons.length)],
            roofStyle: 'villa',
            facing: r % 2 === 0 ? 'north' : 'south',
          });
        }
      }
    }
  }
}

function clampVal(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/** Generates Marina Bay container stacks, warehouses & harbor cranes. */
function buildMarinaPortYard(
  left: number,
  top: number,
  bw: number,
  bh: number,
  buildings: Building[],
  extraColliders: Array<{ x: number; y: number; w: number; h: number }>,
  props: BeachProp[],
  rng: () => number,
  nextId: () => string,
): void {
  buildings.push({
    id: nextId(),
    x: Math.round(left + 12),
    y: Math.round(top + 12),
    w: Math.round(Math.min(bw * 0.42, 230)),
    h: Math.round(Math.min(bh * 0.34, 155)),
    height: 48,
    district: 'marina_bay',
    archetype: 'warehouse_industrial',
    primaryColor: '#1b2438',
    neonAccent: '#a855f7',
    roofStyle: 'warehouse',
    label: 'MARINA PORT',
  });

  const stackSpecs: Array<{
    cx: number;
    cy: number;
    tiers: number;
    label: string;
    color: string;
  }> = [
    { cx: left + bw * 0.56, cy: top + 62, tiers: 3, label: 'BOHR BAY FREIGHT', color: '#b91c1c' },
    { cx: left + bw * 0.82, cy: top + 62, tiers: 2, label: 'PORT MARINA', color: '#1d4ed8' },
    { cx: left + bw * 0.56, cy: top + 168, tiers: 4, label: 'ATLANTIC LINE', color: '#c2410c' },
    { cx: left + bw * 0.82, cy: top + 168, tiers: 1, label: 'VICE CARGO', color: '#047857' },
    { cx: left + bw * 0.82, cy: top + 305, tiers: 3, label: 'OCEANIC 40FT', color: '#0f766e' },
    { cx: left + bw * 0.22, cy: top + 280, tiers: 2, label: 'BAYSIDE LOGISTICS', color: '#b45309' },
    { cx: left + bw * 0.56, cy: top + bh * 0.82, tiers: 4, label: 'VICE CARGO', color: '#334155' },
    { cx: left + bw * 0.82, cy: top + bh * 0.87, tiers: 2, label: 'BOHR BAY FREIGHT', color: '#7c2d12' },
  ];

  // Vary heights deterministically per yard while preserving uneven multi-tier silhouettes
  const yardShift = Math.round(rng() * 3);
  stackSpecs.forEach((st, idx) => {
    const variedTiers = Math.max(1, Math.min(4, ((st.tiers - 1 + ((idx + yardShift) % 2)) % 4) + 1));
    const cx = Math.round(st.cx);
    const cy = Math.round(st.cy);
    props.push({
      x: cx,
      y: cy,
      kind: 'container',
      color: st.color,
      angle: 0,
      stackHeight: idx % 3 === 0 ? st.tiers : variedTiers,
      label: st.label,
    });
    extraColliders.push({ x: cx - 42, y: cy - 18, w: 84, h: 36 });
  });

  props.push({
    x: left + bw * 0.28,
    y: top + bh * 0.72,
    kind: 'crane',
    color: '#facc15',
    angle: 0,
  });
  extraColliders.push({
    x: Math.round(left + bw * 0.28 - 10),
    y: Math.round(top + bh * 0.72 - 10),
    w: 20,
    h: 20,
  });
}

const DOWNTOWN_CORNER_STORES = [
  'CORNER BODEGA',
  'METRO DELI',
  'CITY ESPRESSO & DELI',
  "SAL'S PIZZA & SUBS",
  '24H BODEGA MART',
  'BROADWAY DELI',
  'BAKEHOUSE & DELI',
  'LATE NIGHT BODEGA',
];

function buildSolidDowntownBlock(
  key: string,
  bx: number,
  by: number,
  left: number,
  top: number,
  bw: number,
  bh: number,
  buildings: Building[],
  gasStations: GasStationSpec[],
  rng: () => number,
  nextId: () => string,
): void {
  // Most Downtown blocks are completely solid wall-to-wall (seam = 1u); ~1 in 4 includes a narrow 14u alley
  const seam = 1;
  const rowGap = (bx + by) % 4 === 0 ? 14 : 1;
  const topFrac = 0.44 + rng() * 0.12;
  const rowH0 = Math.round((bh - rowGap) * topFrac);
  const rowH1 = bh - rowGap - rowH0;
  const rows = [
    { y: top, h: rowH0 },
    { y: top + rowH0 + rowGap, h: rowH1 },
  ];

  const cols = bw >= 620 ? 4 : 3;
  const downtownPool: Array<{ arch: BuildingArchetype; minH: number; maxH: number }> = [
    { arch: 'slanted_tower', minH: 185, maxH: 325 },
    { arch: 'twin_spire', minH: 200, maxH: 335 },
    { arch: 'beaux_arts', minH: 90, maxH: 155 },
    { arch: 'glass_spire', minH: 210, maxH: 340 },
    { arch: 'beach_stucco', minH: 70, maxH: 128 },
    { arch: 'art_deco_hotel', minH: 120, maxH: 205 },
    { arch: 'stepped_plaza', minH: 155, maxH: 295 },
    { arch: 'civic_theater', minH: 76, maxH: 112 },
    { arch: 'parking_garage', minH: 60, maxH: 76 },
  ];

  const neons = DISTRICT_NEONS.downtown_neon;
  const bodies = DISTRICT_BODIES.downtown_neon;
  const csCol0 = (bx + by) % 2 === 0 ? 0 : cols - 1;
  const csCol1 = cols - 1 - csCol0;
  let lastArchetype: BuildingArchetype | null = null;
  let poolCursor = (bx * 3 + by * 5) % downtownPool.length;

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (row.h < 95) continue;

    // Partition block width into organic unequal building frontages totaling `bw - (cols - 1) * seam`
    const usableW = bw - (cols - 1) * seam;
    const weights: number[] = [];
    for (let c = 0; c < cols; c++) {
      const isCorner = (r === 0 && c === csCol0) || (r === 1 && (bx + by) % 3 !== 1 && c === csCol1);
      weights.push(isCorner ? 0.68 + rng() * 0.16 : 0.85 + rng() * 0.62);
    }
    const weightSum = weights.reduce((s, v) => s + v, 0);
    const colWidths: number[] = [];
    let used = 0;
    for (let c = 0; c < cols; c++) {
      const w =
        c === cols - 1
          ? usableW - used
          : Math.max(125, Math.round((weights[c] / weightSum) * usableW));
      colWidths.push(w);
      used += w;
    }

    let curX = left;
    for (let c = 0; c < cols; c++) {
      const pw = colWidths[c];
      const px = Math.round(curX);
      const py = Math.round(row.y);
      curX += pw + seam;

      if (pw < 85 || rectNearRiver(px, py, pw, row.h)) continue;
      // Reserve Civic Clock Tower plot in block 2,1, Leonida Gun & Tactical in block 3,3, & Gas Station parcels
      if (key === '2,1' && rectsOverlap(px, py, pw, row.h, 2470, 1255, 240, 240)) continue;
      if (key === '3,3' && rectsOverlap(px, py, pw, row.h, 3520, 2994, 185, 190)) continue;
      if (
        gasStations.some((gs) =>
          rectsOverlap(px, py, pw, row.h, gs.x - 10, gs.y - 10, gs.w + 20, gs.h + 20),
        )
      ) {
        continue;
      }

      const isCornerStore =
        (r === 0 && c === csCol0) || (r === 1 && (bx + by) % 3 !== 1 && c === csCol1);

      let archetype: BuildingArchetype;
      let height: number;
      let label: string | undefined;

      if (isCornerStore) {
        archetype = 'corner_store';
        height = Math.round(28 + rng() * 12);
        label = DOWNTOWN_CORNER_STORES[(bx * 5 + by * 3 + r + c) % DOWNTOWN_CORNER_STORES.length];
      } else {
        // Avoid repeating the same silhouette on adjacent touching lots
        let pickIdx = (poolCursor + Math.floor(rng() * 3)) % downtownPool.length;
        if (downtownPool[pickIdx].arch === lastArchetype) {
          pickIdx = (pickIdx + 1) % downtownPool.length;
        }
        poolCursor = (pickIdx + 2) % downtownPool.length;
        const spec = downtownPool[pickIdx];
        archetype = spec.arch;
        height = Math.round(spec.minH + rng() * (spec.maxH - spec.minH));
        if (key === '2,2' && r === 0 && c === 1) {
          label = 'PULSE TOWER';
        }
      }
      lastArchetype = archetype;

      const roofStyle: Building['roofStyle'] =
        height > 215 ? (rng() < 0.5 ? 'spire' : 'helipad') : 'flat';

      buildings.push({
        id: nextId(),
        x: px,
        y: py,
        w: pw,
        h: Math.round(row.h),
        height,
        district: 'downtown_neon',
        archetype,
        primaryColor: bodies[Math.floor(rng() * bodies.length)],
        neonAccent: neons[Math.floor(rng() * neons.length)],
        roofStyle,
        label,
      });
    }
  }
}

function pickArchetype(
  district: DistrictId,
  height: number,
  rng: () => number,
): BuildingArchetype {
  const r = rng();
  if (district === 'downtown_neon') {
    if (r < 0.2) return 'slanted_tower';
    if (r < 0.36) return 'twin_spire';
    if (r < 0.52) return 'beaux_arts';
    if (height > 215 && r < 0.68) return 'glass_spire';
    if (r < 0.8) return 'beach_stucco';
    if (r < 0.9) return 'art_deco_hotel';
    return 'stepped_plaza';
  }
  if (district === 'ocean_strip') {
    if (r < 0.36) return 'art_deco_hotel';
    if (r < 0.54) return 'retro_diner';
    if (r < 0.7) return 'corner_store';
    if (r < 0.84) return 'strip_mall';
    return r < 0.93 ? 'civic_theater' : 'beaux_arts';
  }
  if (district === 'midtown_commercial') {
    if (r < 0.24) return 'strip_mall';
    if (r < 0.44) return 'beach_stucco';
    if (r < 0.6) return 'corner_store';
    if (r < 0.74) return 'retro_diner';
    if (r < 0.87) return 'beaux_arts';
    return r < 0.94 ? 'parking_garage' : 'civic_theater';
  }
  if (district === 'marina_bay') {
    if (r < 0.42) return 'warehouse_industrial';
    if (r < 0.64) return 'beach_stucco';
    if (r < 0.78) return 'corner_store';
    if (r < 0.9) return 'parking_garage';
    return 'strip_mall';
  }
  if (r < 0.24) return 'strip_mall';
  if (r < 0.44) return 'beach_stucco';
  if (r < 0.6) return 'corner_store';
  if (r < 0.75) return 'retro_diner';
  if (r < 0.88) return 'parking_garage';
  return 'beaux_arts';
}

/** Picks an unobstructed, street-facing doorway spot 18u outside one of a building's 4 walls. */
function findAllStreetFacingDoors(
  b: Building,
  buildings: Building[],
  extraColliders: Array<{ x: number; y: number; w: number; h: number }>,
  pois: PointOfInterest[],
  maxDoors = 1,
): Array<{ x: number; y: number; exitAngle: number; side: 'north' | 'south' | 'east' | 'west' }> {
  const candidates: Array<{
    x: number;
    y: number;
    exitAngle: number;
    side: 'north' | 'south' | 'east' | 'west';
  }> = [
    { x: b.x + b.w / 2, y: b.y + b.h + 16, exitAngle: Math.PI / 2, side: 'south' },
    { x: b.x + b.w / 2, y: b.y - 16, exitAngle: -Math.PI / 2, side: 'north' },
    { x: b.x + b.w + 16, y: b.y + b.h / 2, exitAngle: 0, side: 'east' },
    { x: b.x - 16, y: b.y + b.h / 2, exitAngle: Math.PI, side: 'west' },
  ];

  const valid: Array<{
    x: number;
    y: number;
    exitAngle: number;
    side: 'north' | 'south' | 'east' | 'west';
    score: number;
  }> = [];
  for (const c of candidates) {
    if (c.x < 285 || c.x > 6410 || c.y < 285 || c.y > 5220) continue;
    if (buildings.some((o) => o.id !== b.id && pointInRect(c.x, c.y, o.x - 10, o.y - 10, o.w + 20, o.h + 20))) {
      continue;
    }
    if (extraColliders.some((col) => pointInRect(c.x, c.y, col.x - 10, col.y - 10, col.w + 20, col.h + 20))) {
      continue;
    }
    let nearRiver = false;
    for (let ri = 0; ri < CYPRESS_RIVER_POINTS.length - 1; ri++) {
      const ra = CYPRESS_RIVER_POINTS[ri];
      const rb = CYPRESS_RIVER_POINTS[ri + 1];
      if (distToSegment(c.x, c.y, ra.x, ra.y, rb.x, rb.y) <= CYPRESS_RIVER_HALF_WIDTH + 16) {
        nearRiver = true;
        break;
      }
    }
    if (nearRiver) continue;
    if (pois.some((p) => dist(c.x, c.y, p.x, p.y) < 22)) continue;

    let streetScore = Infinity;
    for (const vx of MAIN_VERTICAL_X) streetScore = Math.min(streetScore, Math.abs(c.x - vx));
    for (const hy of MAIN_HORIZONTAL_Y) streetScore = Math.min(streetScore, Math.abs(c.y - hy));
    valid.push({ ...c, score: streetScore });
  }

  valid.sort((a, z) => a.score - z.score);
  return valid.slice(0, maxDoors).map(({ x, y, exitAngle, side }) => ({ x, y, exitAngle, side }));
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function rectNearRiver(rx: number, ry: number, rw: number, rh: number): boolean {
  const cx = rx + rw / 2;
  const cy = ry + rh / 2;
  const margin = Math.max(rw, rh) * 0.5 + CYPRESS_RIVER_HALF_WIDTH + 60;
  for (let i = 0; i < CYPRESS_RIVER_POINTS.length - 1; i++) {
    const a = CYPRESS_RIVER_POINTS[i];
    const b = CYPRESS_RIVER_POINTS[i + 1];
    if (distToSegment(cx, cy, a.x, a.y, b.x, b.y) < margin) {
      return true;
    }
  }
  return false;
}

export function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function pointInBridgeOrPier(
  x: number,
  y: number,
  bridges: BridgeZone[],
  pier: PierSpec,
): boolean {
  for (const br of bridges) {
    if (pointInRect(x, y, br.x - br.w / 2, br.y - br.h / 2, br.w, br.h)) {
      return true;
    }
  }
  if (pointInRect(x, y, pier.x, pier.y - pier.width / 2, pier.length, pier.width)) {
    return true;
  }
  return false;
}
