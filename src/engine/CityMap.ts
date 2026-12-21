/**
 * CityMap — Deep spatial query module for the expanded 7800 × 6000 Leonida Bay city.
 *
 * Hides all building/collider tests, curved road-segment geometry, bridge deck checks,
 * water depth queries (Atlantic Ocean, Cypress River, Park Pond, Vault Fountain),
 * and traffic-weighted road/sidewalk sampling behind a clean semantic interface.
 */

import { angleDiff, clamp, dist, distSq, pointInRect, resolveCircleVsRect } from '../shared/math';
import type {
  BeachProp,
  BridgeZone,
  Building,
  CityId,
  DistrictId,
  GasStationSpec,
  LaneGuidance,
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
  WaterQueryResult,
} from '../shared/types';
import {
  BEACH_START_X,
  BOARDWALK_START_X,
  buildLeonidaBayBlueprint,
  CYPRESS_RIVER_HALF_WIDTH,
  CYPRESS_RIVER_POINTS,
  distToSegment,
  getDistrictForPoint,
  type GroceryShellSpec,
  MAIN_HORIZONTAL_Y,
  MAIN_VERTICAL_X,
  pointInBridgeOrPier,
  WATER_START_X,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './CityBlueprints';
import { buildLambeauBlueprint, isPointInPlayableLambeauLand } from './LambeauBlueprint';
import { buildOshkoshBlueprint, getOshkoshDistrictForPoint, isPointInPlayableOshkoshLand } from './OshkoshBlueprint';

export const ELEVATED_BRIDGE_DECK_Y = 30;
export const ELEVATED_BRIDGE_SOFFIT_Y = 28;
/**
 * How far up a person, car or plane can step onto a bridge deck from the height it is at now.
 * Coming up a ramp the deck rises a little each frame, so you stay on it; a swimmer or a boat
 * 30 below the deck is well out of reach, so it stays underneath.
 */
export const BRIDGE_STEP_UP = 10;

/**
 * Top surface of one building as it is actually drawn, sampled on a grid over its
 * footprint. The renderer measures it from the building's meshes (the drawn roofs sit well
 * above the gameplay `height` on most buildings), so planes crash into and land on what you see.
 */
export interface RoofField {
  /** World x/y of the grid's first cell corner (the building footprint's corner). */
  x0: number;
  y0: number;
  cellX: number;
  cellY: number;
  cols: number;
  rows: number;
  /** Highest drawn surface per cell, in world units (0 = nothing there). */
  top: Float32Array;
  /** 1 where that top is a level surface (a flat roof, a slab, a helipad), 0 for curves and slopes. */
  flat: Uint8Array;
}

/** Drawn surfaces lower than this count as the ground (steps, plinths, low planters). */
const ROOF_MIN_Z = 8;
/** Size (world units) of one patch of the building lookup grid used for roofs. */
const ROOF_GRID_CELL = 256;
const NO_BUILDINGS: readonly number[] = [];

export interface BridgeProfile {
  isEastWest: boolean;
  span: number;
  crossHalf: number;
  deckY: number;
  soffitY: number;
  halfFlat: number;
  halfTotal: number;
}

export class CityMap {
  readonly cityId: CityId;
  readonly width: number;
  readonly height: number;
  readonly boardwalkStartX: number;
  readonly beachStartX: number;
  readonly waterStartX: number;
  readonly roadWidth = 132;
  readonly sidewalkWidth = 24;
  readonly verticalRoads = MAIN_VERTICAL_X;
  readonly horizontalRoads = MAIN_HORIZONTAL_Y;
  readonly riverPoints: Vec2[];
  readonly riverHalfWidth: number;
  readonly lakes: WaterLakeZone[];
  readonly extraParks: ParkZone[];
  readonly safehousePorch: Vec2;
  readonly hasOceanBeach: boolean;
  readonly hasBoardwalk: boolean;
  readonly hasPier: boolean;
  readonly hasFountain: boolean;
  readonly hasStreetMarket: boolean;
  readonly hasGroceryShell: boolean;

  readonly intersections: RoadIntersection[];
  readonly intersectionMap = new Map<string, RoadIntersection>();
  readonly segments: RoadSegment[];
  readonly buildings: Building[];
  readonly extraColliders: Array<{ x: number; y: number; w: number; h: number }>;
  readonly palms: PalmTree[];
  readonly pois: PointOfInterest[];
  readonly bridges: BridgeZone[];
  readonly fountain: WaterFountainSpec;
  readonly park: ParkZone;
  readonly grocery: GroceryShellSpec;
  readonly parkingLots: ParkingLotSpec[];
  readonly marketStalls: MarketStall[];
  readonly residentialPools: ResidentialPool[];
  readonly gasStations: GasStationSpec[];
  readonly props: BeachProp[];
  readonly pier: PierSpec;

  readonly safehouseSpawn: Vec2;
  readonly policeHqSpawn: Vec2;

  /** Live drawbridge state synced each step by WorldSimulation (0 = closed flat, 1 = raised open). */
  drawbridgeOpenFraction = 0;
  /** True while warning/crossing gates are lowered on drawbridge approaches. */
  drawbridgeGatesDown = false;

  private readonly weightedDrivableSegments: Array<{ seg: RoadSegment; cumWeight: number }> = [];
  private totalTrafficWeight = 0;

  constructor(seed = 3052026, cityId: CityId = 'leonida_bay') {
    this.cityId = cityId;
    const bp =
      cityId === 'lambeau_north'
        ? buildLambeauBlueprint(seed)
        : cityId === 'oshkosh'
          ? buildOshkoshBlueprint(seed)
          : buildLeonidaBayBlueprint(seed);
    this.width = bp.width ?? WORLD_WIDTH;
    this.height = bp.height ?? WORLD_HEIGHT;
    this.boardwalkStartX = bp.boardwalkStartX ?? BOARDWALK_START_X;
    this.beachStartX = bp.beachStartX ?? BEACH_START_X;
    this.waterStartX = bp.waterStartX ?? WATER_START_X;
    this.riverPoints = bp.riverPoints ?? CYPRESS_RIVER_POINTS;
    this.riverHalfWidth = bp.riverHalfWidth ?? CYPRESS_RIVER_HALF_WIDTH;
    this.lakes = bp.lakes ?? [];
    this.extraParks = bp.extraParks ?? [];
    this.hasOceanBeach = bp.hasOceanBeach ?? cityId === 'leonida_bay';
    this.hasBoardwalk = bp.hasBoardwalk ?? cityId === 'leonida_bay';
    this.hasPier = bp.hasPier ?? cityId === 'leonida_bay';
    this.hasFountain = bp.hasFountain ?? cityId === 'leonida_bay';
    this.hasStreetMarket = bp.hasStreetMarket ?? cityId === 'leonida_bay';
    this.hasGroceryShell = bp.hasGroceryShell ?? cityId === 'leonida_bay';

    this.intersections = bp.intersections;
    for (const node of this.intersections) {
      this.intersectionMap.set(node.id, node);
    }
    this.segments = bp.segments;
    this.buildings = bp.buildings;
    this.extraColliders = bp.extraColliders;
    this.palms = bp.palms;
    this.pois = bp.pois;
    this.bridges = bp.bridges;
    this.fountain = bp.fountain;
    this.park = bp.park;
    this.grocery = bp.grocery;
    this.parkingLots = bp.parkingLots;
    this.marketStalls = bp.marketStalls;
    this.residentialPools = bp.residentialPools;
    this.gasStations = bp.gasStations;
    this.props = bp.props;
    this.pier = bp.pier;
    this.safehouseSpawn = bp.safehouseSpawn;
    this.safehousePorch = bp.safehousePorch ?? { x: 1052, y: 1242 };
    this.policeHqSpawn = bp.policeHqSpawn;

    // Precompute cumulative spawn weights so downtown/main corridors bustle while suburbs stay calm
    for (const seg of this.segments) {
      if (seg.trafficWeight > 0 && !seg.isClosedMarket) {
        this.totalTrafficWeight += seg.trafficWeight;
        this.weightedDrivableSegments.push({ seg, cumWeight: this.totalTrafficWeight });
      }
    }
  }

  getDistrictAt(x: number, y: number): DistrictId {
    if (this.cityId === 'lambeau_north') return 'lambeau_north';
    return this.cityId === 'oshkosh' ? getOshkoshDistrictForPoint(x, y) : getDistrictForPoint(x, y);
  }

  /**
   * Deterministic synchronized Traffic Light state for a major intersection.
   * 18-second full cycle: 7.2s N–S green, 1.8s N–S yellow, 7.2s E–W green, 1.8s E–W yellow.
   */
  getTrafficLightState(
    node: RoadIntersection,
    simTime: number,
  ): { ns: 'green' | 'yellow' | 'red'; ew: 'green' | 'yellow' | 'red' } {
    const cycle = 18.0;
    const t = (((simTime + node.signalOffset) % cycle) + cycle) % cycle;
    if (t < 7.2) return { ns: 'green', ew: 'red' };
    if (t < 9.0) return { ns: 'yellow', ew: 'red' };
    if (t < 16.2) return { ns: 'red', ew: 'green' };
    return { ns: 'red', ew: 'yellow' };
  }

  /**
   * Returns water presence & depth at `(x, y)` across the Atlantic Ocean, Cypress River,
   * Central Park Pond, and Vault Plaza Water Fountain. Bridges and the Ocean Pier stay dry!
   * Pass `fromZ` (the height of whoever is asking) to see the water under an elevated bridge
   * from below it: only a deck within reach of `fromZ` keeps you dry.
   */
  getWaterInfoAt(x: number, y: number, fromZ = Infinity): WaterQueryResult {
    // Elevated bridge decks & the wooden Ocean Pier keep cars and the protagonist dry
    const activePier = this.hasPier ? this.pier : { x: -9999, y: -9999, length: 0, width: 0 };
    let closedBridges =
      this.drawbridgeOpenFraction > 0.25
        ? this.bridges.filter(
            (br) =>
              !br.isDrawbridge ||
              (br.h >= br.w
                ? Math.abs(y - br.y) >= br.h * 0.28
                : Math.abs(x - br.x) >= br.w * 0.28),
          )
        : this.bridges;
    if (fromZ !== Infinity) {
      // Down at the water under an elevated bridge, the deck overhead doesn't keep you dry.
      closedBridges = closedBridges.filter((br) => {
        if (!this.isElevatedBridge(br)) return true;
        const elev = this.bridgeDeckAt(br, x, y);
        return elev < 0 || elev <= fromZ + BRIDGE_STEP_UP;
      });
    }
    if (pointInBridgeOrPier(x, y, closedBridges, activePier)) {
      return { inWater: false, depth: 0, kind: 'none' };
    }

    // 1. Prominent Vault Plaza Water Fountain (Leonida Bay)
    if (this.hasFountain) {
      const dFountain = dist(x, y, this.fountain.x, this.fountain.y);
      if (dFountain <= this.fountain.basinRadius) {
        return { inWater: true, depth: 1.5, kind: 'fountain' };
      }
    }

    // 2. Atlantic Oceanfront (open beach -> shallow surf -> deep ocean)
    if (this.hasOceanBeach && x >= this.waterStartX) {
      const depth = clamp((x - this.waterStartX) / 65, 0.35, 4.5);
      return { inWater: true, depth, kind: 'ocean' };
    }

    // 3. Freshwater Lakes & Lagoons (e.g. Lake Butte des Morts, Lake Winnebago, Menominee Lagoon)
    for (let i = 0; i < this.lakes.length; i++) {
      const lake = this.lakes[i];
      if (lake.shape === 'rect') {
        if (pointInRect(x, y, lake.x, lake.y, lake.w, lake.h)) {
          const edgeDist = Math.min(
            x - lake.x,
            lake.x + lake.w - x,
            y - lake.y,
            lake.y + lake.h - y,
          );
          const depth = clamp(0.45 + edgeDist / 65, 0.45, lake.maxDepth);
          return { inWater: true, depth, kind: 'ocean' };
        }
      } else {
        const rx = lake.w * 0.5;
        const ry = lake.h * 0.5;
        const nx = (x - lake.x) / Math.max(1, rx);
        const ny = (y - lake.y) / Math.max(1, ry);
        const norm2 = nx * nx + ny * ny;
        if (norm2 <= 1) {
          const depth = clamp(0.45 + (1 - Math.sqrt(norm2)) * (lake.maxDepth - 0.45), 0.45, lake.maxDepth);
          return { inWater: true, depth, kind: 'pond' };
        }
      }
    }

    // 4. Winding River (Cypress River in Leonida Bay / Fox River in Oshkosh)
    const riverDepth = this.getRiverDepthAt(x, y);
    if (riverDepth > 0) return { inWater: true, depth: riverDepth, kind: 'river' };

    // 5. Park Ponds (Central Park, Menominee Park, South Park)
    const parksToCheck = this.extraParks.length > 0 ? [this.park, ...this.extraParks] : [this.park];
    for (let i = 0; i < parksToCheck.length; i++) {
      const pk = parksToCheck[i];
      if (pk.pondRadius <= 0) continue;
      const dPond = dist(x, y, pk.pondX, pk.pondY);
      if (dPond <= pk.pondRadius) {
        const depth = clamp(0.5 + (1 - dPond / pk.pondRadius) * 1.4, 0.5, 1.9);
        return { inWater: true, depth, kind: 'pond' };
      }
    }

    return { inWater: false, depth: 0, kind: 'none' };
  }

  /**
   * Depth of the river at `(x, y)`, or 0 when the point is not in it. The river is a long
   * polyline (the Fox River has ~180 points), so each piece is skipped unless the point is
   * inside its padded bounding box.
   */
  private getRiverDepthAt(x: number, y: number): number {
    const hw = this.riverHalfWidth;
    const pts = this.riverPoints;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (x < Math.min(a.x, b.x) - hw || x > Math.max(a.x, b.x) + hw) continue;
      if (y < Math.min(a.y, b.y) - hw || y > Math.max(a.y, b.y) + hw) continue;
      const d = distToSegment(x, y, a.x, a.y, b.x, b.y);
      if (d <= hw) {
        const edgeFrac = 1 - d / hw;
        return clamp(0.45 + edgeFrac * 2.8, 0.45, 3.2);
      }
    }
    return 0;
  }

  /**
   * For a boat on the river: a point `lookahead` units further along the river's centre line, in
   * whichever direction (downstream or upstream) the boat is facing, so the boat can steer for it
   * and follow the bends. Null when the boat is not on the river or is pointed across it.
   */
  getRiverCourse(x: number, y: number, heading: number, lookahead: number): { x: number; y: number } | null {
    const pts = this.riverPoints;
    if (pts.length < 2) return null;
    let bestI = -1;
    let bestT = 0;
    let bestD = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1) continue;
      const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / len2, 0, 1);
      const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
      if (d < bestD) {
        bestD = d;
        bestI = i;
        bestT = t;
      }
    }
    if (bestI < 0 || bestD > this.riverHalfWidth + 10) return null;

    const a = pts[bestI];
    const b = pts[bestI + 1];
    const segAngle = Math.atan2(b.y - a.y, b.x - a.x);
    const downstream = Math.cos(heading - segAngle) >= 0;
    const flowAngle = downstream ? segAngle : segAngle + Math.PI;
    if (Math.abs(angleDiff(heading, flowAngle)) > 1.25) return null;

    // Walk along the centre line from the boat's spot
    let cx = a.x + (b.x - a.x) * bestT;
    let cy = a.y + (b.y - a.y) * bestT;
    let left = lookahead;
    let i = downstream ? bestI + 1 : bestI;
    const step = downstream ? 1 : -1;
    let dirX = Math.cos(flowAngle);
    let dirY = Math.sin(flowAngle);
    while (left > 0 && i >= 0 && i < pts.length) {
      const nx = pts[i].x;
      const ny = pts[i].y;
      const seg = Math.hypot(nx - cx, ny - cy);
      if (seg >= left) {
        return { x: cx + ((nx - cx) / seg) * left, y: cy + ((ny - cy) / seg) * left };
      }
      if (seg > 0.01) {
        dirX = (nx - cx) / seg;
        dirY = (ny - cy) / seg;
      }
      left -= seg;
      cx = nx;
      cy = ny;
      i += step;
    }
    // Past the river's end (out into a lake): carry straight on.
    return { x: cx + dirX * left, y: cy + dirY * left };
  }

  /**
   * Returns navigable open waterways for boats (Lake Winnebago, Fox River, Lake Butte des Morts,
   * and ocean surf) while keeping low timber marina/fishing piers dry so boats stay in open water
   * yet pass unobstructed beneath every elevated road/highway bridge!
   */
  getNavigableWaterAt(x: number, y: number): WaterQueryResult {
    const isLowPier = (id: string): boolean =>
      id === 'oshkosh_marina_dock' ||
      id.startsWith('oshkosh_marina_finger_') ||
      id === 'oshkosh_menominee_pier';

    for (let i = 0; i < this.bridges.length; i++) {
      const br = this.bridges[i];
      if (!isLowPier(br.id)) continue;
      if (pointInRect(x, y, br.x - br.w / 2, br.y - br.h / 2, br.w, br.h)) {
        return { inWater: false, depth: 0, kind: 'none' };
      }
    }

    if (this.hasOceanBeach && x >= this.waterStartX) {
      const depth = clamp((x - this.waterStartX) / 65, 0.35, 4.5);
      return { inWater: true, depth, kind: 'ocean' };
    }

    for (let i = 0; i < this.lakes.length; i++) {
      const lake = this.lakes[i];
      if (lake.shape !== 'rect') continue;
      if (pointInRect(x, y, lake.x, lake.y, lake.w, lake.h)) {
        const edgeDist = Math.min(
          x - lake.x,
          lake.x + lake.w - x,
          y - lake.y,
          lake.y + lake.h - y,
        );
        const depth = clamp(0.45 + edgeDist / 65, 0.45, lake.maxDepth);
        return { inWater: true, depth, kind: 'ocean' };
      }
    }

    const riverDepth = this.getRiverDepthAt(x, y);
    if (riverDepth > 0) return { inWater: true, depth: riverDepth, kind: 'river' };

    return { inWater: false, depth: 0, kind: 'none' };
  }

  /**
   * Finds the nearest dry timber dock, bridge pier, or shoreline walk spot when disembarking a boat.
   * Returns null when docked/anchored far out in open water (so player swims instead).
   */
  findNearestDryDockOrShore(x: number, y: number, maxRadius = 118): { x: number; y: number } | null {
    const radii = [28, 44, 62, 82, 102, maxRadius];
    for (const r of radii) {
      if (r > maxRadius) continue;
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        const px = x + Math.cos(ang) * r;
        const py = y + Math.sin(ang) * r;
        if (px < 280 || px > this.width - 140 || py < 280 || py > this.height - 280) continue;
        // Looked for from the boat, at water level: the river under a bridge deck isn't shore.
        if (this.getWaterInfoAt(px, py, 0).inWater) continue;
        if (this.pointInsideBuilding(px, py, 12)) continue;
        if (
          this.extraColliders.some((c) =>
            pointInRect(px, py, c.x - 10, c.y - 10, c.w + 20, c.h + 20),
          )
        ) {
          continue;
        }
        return { x: px, y: py };
      }
    }
    return null;
  }

  isOnRoad(x: number, y: number): boolean {
    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      if (seg.isClosedMarket) continue;
      const a = this.intersectionMap.get(seg.fromId);
      const b = this.intersectionMap.get(seg.toId);
      if (!a || !b) continue;
      if (distToSegment(x, y, a.x, a.y, b.x, b.y) <= seg.width / 2) {
        return true;
      }
    }
    return false;
  }

  /**
   * Computes gentle lane-centering guidance when driving roughly aligned with a road segment.
   * Returns null off-road, in closed markets, or when turning sharply across lanes (~> 27 deg).
   */
  getLaneGuidance(x: number, y: number, heading: number): LaneGuidance | null {
    let best: LaneGuidance | null = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.segments.length; i++) {
      const seg = this.segments[i];
      if (seg.isClosedMarket) continue;
      const a = this.intersectionMap.get(seg.fromId);
      const b = this.intersectionMap.get(seg.toId);
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;

      const ux = dx / len;
      const uy = dy / len;
      const relX = x - a.x;
      const relY = y - a.y;

      const proj = relX * ux + relY * uy;
      if (proj < -24 || proj > len + 24) continue;

      const perpDist = Math.abs(relX * -uy + relY * ux);
      if (perpDist > seg.width * 0.52) continue;

      const segAngle = Math.atan2(uy, ux);
      const fwdErr = Math.abs(angleDiff(heading, segAngle));
      const revErr = Math.abs(angleDiff(heading, segAngle + Math.PI));
      const dirSign = fwdErr <= revErr ? 1 : -1;

      const dirUx = ux * dirSign;
      const dirUy = uy * dirSign;
      const laneAngle = Math.atan2(dirUy, dirUx);
      const headingError = angleDiff(heading, laneAngle);
      if (Math.abs(headingError) > 0.48) continue;

      const rx = -dirUy;
      const ry = dirUx;
      const centerOffset = relX * rx + relY * ry;
      const laneOff = seg.width <= 96 ? 21 : 28;
      const targetLane = centerOffset >= -10 ? laneOff : -laneOff;
      const lateralError = centerOffset - targetLane;

      const score = Math.abs(headingError) * 120 + perpDist;
      if (score < bestScore) {
        bestScore = score;
        best = { laneAngle, lateralError, headingError };
      }
    }

    return best;
  }

  /**
   * Resolves a moving circle against solid buildings, grocery interior walls, bollards,
   * containers, and world outer bounds (keeping the ocean & river open for driving/swimming!).
   */
  resolveCircleCollision(
    x: number,
    y: number,
    radius: number,
  ): { x: number; y: number; collided: boolean; hitNormalX: number; hitNormalY: number } {
    let nx = x;
    let ny = y;
    let collided = false;
    let hitNormalX = 0;
    let hitNormalY = 0;

    // Outer world safety boundary (tight behind the outer-road building ring, while keeping the Atlantic Ocean open!)
    const minX = 270 + radius;
    const maxX = this.width - 120 - radius;
    const minY = 270 + radius;
    const maxY =
      (this.cityId === 'leonida_bay'
        ? 5230
        : this.cityId === 'lambeau_north'
          ? this.height - 260
          : this.height - 420) - radius;

    if (nx < minX) {
      nx = minX;
      collided = true;
      hitNormalX = 1;
    } else if (nx > maxX) {
      nx = maxX;
      collided = true;
      hitNormalX = -1;
    }
    if (ny < minY) {
      ny = minY;
      collided = true;
      hitNormalY = 1;
    } else if (ny > maxY) {
      ny = maxY;
      collided = true;
      hitNormalY = -1;
    }

    for (let pass = 0; pass < 2; pass++) {
      let passHit = false;

      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        if (b.isEnterableShell) continue; // Interior doorway handled by extraColliders
        if (
          nx + radius <= b.x ||
          nx - radius >= b.x + b.w ||
          ny + radius <= b.y ||
          ny - radius >= b.y + b.h
        ) {
          continue;
        }
        const res = resolveCircleVsRect(nx, ny, radius, b.x, b.y, b.w, b.h);
        if (res.hit) {
          nx += res.dx;
          ny += res.dy;
          collided = true;
          passHit = true;
          const mag = Math.hypot(res.dx, res.dy);
          if (mag > 1e-5) {
            hitNormalX = res.dx / mag;
            hitNormalY = res.dy / mag;
          }
        }
      }

      for (let i = 0; i < this.extraColliders.length; i++) {
        const c = this.extraColliders[i];
        if (
          nx + radius <= c.x ||
          nx - radius >= c.x + c.w ||
          ny + radius <= c.y ||
          ny - radius >= c.y + c.h
        ) {
          continue;
        }
        const res = resolveCircleVsRect(nx, ny, radius, c.x, c.y, c.w, c.h);
        if (res.hit) {
          nx += res.dx;
          ny += res.dy;
          collided = true;
          passHit = true;
          const mag = Math.hypot(res.dx, res.dy);
          if (mag > 1e-5) {
            hitNormalX = res.dx / mag;
            hitNormalY = res.dy / mag;
          }
        }
      }

      if (this.drawbridgeGatesDown) {
        for (let i = 0; i < this.bridges.length; i++) {
          const br = this.bridges[i];
          if (!br.isDrawbridge) continue;
          const barriers =
            br.h >= br.w
              ? [
                  { x: br.x - br.w * 0.48, y: br.y - br.h * 0.5 - 12, w: br.w * 0.96, h: 16 },
                  { x: br.x - br.w * 0.48, y: br.y + br.h * 0.5 - 4, w: br.w * 0.96, h: 16 },
                ]
              : [
                  { x: br.x - br.w * 0.5 - 12, y: br.y - br.h * 0.48, w: 16, h: br.h * 0.96 },
                  { x: br.x + br.w * 0.5 - 4, y: br.y - br.h * 0.48, w: 16, h: br.h * 0.96 },
                ];
          for (const c of barriers) {
            if (
              nx + radius <= c.x ||
              nx - radius >= c.x + c.w ||
              ny + radius <= c.y ||
              ny - radius >= c.y + c.h
            ) {
              continue;
            }
            const res = resolveCircleVsRect(nx, ny, radius, c.x, c.y, c.w, c.h);
            if (res.hit) {
              nx += res.dx;
              ny += res.dy;
              collided = true;
              passHit = true;
              const mag = Math.hypot(res.dx, res.dy);
              if (mag > 1e-5) {
                hitNormalX = res.dx / mag;
                hitNormalY = res.dy / mag;
              }
            }
          }
        }
      }

      if (!passHit) break;
    }

    return { x: nx, y: ny, collided, hitNormalX, hitNormalY };
  }

  rayHitsBuilding(x1: number, y1: number, x2: number, y2: number): boolean {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);

    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.isEnterableShell) continue;
      if (maxX < b.x || minX > b.x + b.w || maxY < b.y || minY > b.y + b.h) continue;
      if (segmentIntersectsRect(x1, y1, x2, y2, b.x, b.y, b.w, b.h)) return true;
    }
    return false;
  }

  /**
   * Checks whether sight between two points is blocked by any solid building OR tall opaque
   * structure in `extraColliders` (e.g. RVs, Tailgate Buses, or the Stadium Bowl, while seeing
   * through chain-link fences <= 36u thick).
   */
  rayHitsVisionBlocker(x1: number, y1: number, x2: number, y2: number): boolean {
    if (this.rayHitsBuilding(x1, y1, x2, y2)) return true;
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);

    for (let i = 0; i < this.extraColliders.length; i++) {
      const c = this.extraColliders[i];
      if (Math.min(c.w, c.h) < 48) continue;
      if (maxX < c.x || minX > c.x + c.w || maxY < c.y || minY > c.y + c.h) continue;
      if (segmentIntersectsRect(x1, y1, x2, y2, c.x, c.y, c.w, c.h)) return true;
    }
    return false;
  }

  /** Measured roof surfaces by building id, filled in by the renderer when it builds the city. */
  private roofFields = new Map<string, RoofField>();

  /** Stores the drawn roof surfaces the renderer measured (replaces any earlier set). */
  setRoofFields(fields: Map<string, RoofField>): void {
    this.roofFields = fields;
    this.roofGrid = null;
  }

  /**
   * Coarse grid of which buildings cover each patch of the map, so roof lookups (which planes and
   * the rooftop landing assist make many times a frame) only test nearby buildings.
   */
  private roofGrid: { x0: number; y0: number; cols: number; rows: number; cells: number[][]; count: number } | null =
    null;

  private buildingsAround(x: number, y: number, margin: number): readonly number[] | null {
    const PAD = 16;
    if (margin > PAD) return null;
    let g = this.roofGrid;
    if (!g || g.count !== this.buildings.length) {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (const b of this.buildings) {
        x0 = Math.min(x0, b.x - PAD);
        y0 = Math.min(y0, b.y - PAD);
        x1 = Math.max(x1, b.x + b.w + PAD);
        y1 = Math.max(y1, b.y + b.h + PAD);
      }
      if (!Number.isFinite(x0)) return null;
      const cols = Math.max(1, Math.ceil((x1 - x0) / ROOF_GRID_CELL));
      const rows = Math.max(1, Math.ceil((y1 - y0) / ROOF_GRID_CELL));
      const cells: number[][] = Array.from({ length: cols * rows }, () => []);
      this.buildings.forEach((b, i) => {
        const c0 = Math.floor((b.x - PAD - x0) / ROOF_GRID_CELL);
        const c1 = Math.floor((b.x + b.w + PAD - x0) / ROOF_GRID_CELL);
        const r0 = Math.floor((b.y - PAD - y0) / ROOF_GRID_CELL);
        const r1 = Math.floor((b.y + b.h + PAD - y0) / ROOF_GRID_CELL);
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells[r * cols + c].push(i);
      });
      g = { x0, y0, cols, rows, cells, count: this.buildings.length };
      this.roofGrid = g;
    }
    const c = Math.floor((x - g.x0) / ROOF_GRID_CELL);
    const r = Math.floor((y - g.y0) / ROOF_GRID_CELL);
    if (c < 0 || r < 0 || c >= g.cols || r >= g.rows) return NO_BUILDINGS;
    return g.cells[r * g.cols + c];
  }

  /**
   * Highest building surface (world units) within `margin` of this point, or 0 over open ground.
   * Uses the drawn roof where it was measured and the gameplay height otherwise. Used by airplanes
   * and by anyone standing on a roof.
   */
  getRoofHeightAt(x: number, y: number, margin = 0): number {
    let top = 0;
    const near = this.buildingsAround(x, y, margin);
    const n = near ? near.length : this.buildings.length;
    for (let k = 0; k < n; k++) {
      const b = this.buildings[near ? near[k] : k];
      if (!pointInRect(x, y, b.x - margin, b.y - margin, b.w + margin * 2, b.h + margin * 2)) continue;
      const field = this.roofFields.get(b.id);
      if (!field) {
        if (b.height > top) top = b.height;
        continue;
      }
      const c0 = clamp(Math.floor((x - margin - field.x0) / field.cellX), 0, field.cols - 1);
      const c1 = clamp(Math.floor((x + margin - field.x0) / field.cellX), 0, field.cols - 1);
      const r0 = clamp(Math.floor((y - margin - field.y0) / field.cellY), 0, field.rows - 1);
      const r1 = clamp(Math.floor((y + margin - field.y0) / field.cellY), 0, field.rows - 1);
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) {
          const z = field.top[r * field.cols + c];
          if (z > top) top = z;
        }
      }
    }
    return top >= ROOF_MIN_Z ? top : 0;
  }

  /**
   * True when a level roof big enough to stand a plane's wheels on surrounds this point: every
   * measured cell within `radius` is flat and within a few units of the same height. Buildings that
   * were never measured, pitched house roofs, barrel vaults and spires are not landable.
   */
  isFlatRoofAt(x: number, y: number, radius = 12): boolean {
    const z = this.getRoofHeightAt(x, y);
    if (z <= 0) return false;
    for (const [dx, dy] of [
      [0, 0],
      [radius, 0],
      [-radius, 0],
      [0, radius],
      [0, -radius],
    ]) {
      const px = x + dx;
      const py = y + dy;
      let found = false;
      const near = this.buildingsAround(px, py, 0);
      const n = near ? near.length : this.buildings.length;
      for (let k = 0; k < n; k++) {
        const b = this.buildings[near ? near[k] : k];
        if (!pointInRect(px, py, b.x, b.y, b.w, b.h)) continue;
        const field = this.roofFields.get(b.id);
        if (!field) return false;
        const c = clamp(Math.floor((px - field.x0) / field.cellX), 0, field.cols - 1);
        const r = clamp(Math.floor((py - field.y0) / field.cellY), 0, field.rows - 1);
        const idx = r * field.cols + c;
        if (!field.flat[idx] || Math.abs(field.top[idx] - z) > 3) return false;
        found = true;
        break;
      }
      if (!found) return false;
    }
    return true;
  }

  /**
   * Looks straight ahead of a plane for the nearest flat roof it could glide down onto, for the
   * rooftop landing assist. Returns how far ahead the usable roof starts (0 when the plane is
   * already over it), its height, the touchdown point to aim at (far enough in to reach on a
   * glide, early enough to leave room to stop, toward the middle when the path hugs one side) and
   * the direction to roll out in, which may be turned a little from the heading to run along the
   * roof.
   * Null when no flat roof below the plane is ahead, the roof is too short to stop on, the plane
   * is too high or too close to reach it, or something taller is in the way.
   */
  findRoofLandingAhead(
    x: number,
    y: number,
    z: number,
    angle: number,
    opts: { maxDist: number; maxAbove: number; maxGlide: number; stopRoom: number; lead: number },
  ): { edgeDist: number; aimDist: number; roofZ: number; aimX: number; aimY: number; dir: number } | null {
    const STEP = 16;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const levelWith = (px: number, py: number, roofZ: number, radius: number): boolean => {
      const r = this.getRoofHeightAt(px, py);
      return r > 0 && Math.abs(r - roofZ) <= 3 && this.isFlatRoofAt(px, py, radius);
    };
    // Directions to try for the landing run, nearest the current heading first: the assist can
    // turn the plane a little, so a roof crossed at an angle can still be landed along its length.
    const TURNS = [0, -0.12, 0.12, -0.24, 0.24];

    for (let d = 0; d <= opts.maxDist; d += STEP) {
      const ex = x + c * d;
      const ey = y + s * d;
      const r = this.getRoofHeightAt(ex, ey);
      const h = z - r;
      if (r <= 0 || h < 15 || h > opts.maxAbove || !this.isFlatRoofAt(ex, ey, 8)) continue;
      let straightRun = 0;
      for (const turn of TURNS) {
        // A roof starts here: walk its flat run in this direction.
        const dc = Math.cos(angle + turn);
        const ds = Math.sin(angle + turn);
        let run = 8;
        while (run < 480 && levelWith(ex + dc * run, ey + ds * run, r, 8)) run += 8;
        if (turn === 0) straightRun = run;
        // Aim a little past the edge, deeper on a high approach, always leaving room to stop.
        const latest = run - opts.stopRoom;
        if (latest < 28) continue;
        const into = Math.max(28, Math.min(h / Math.tan(opts.maxGlide) + opts.lead - d, latest));
        let ax = ex + dc * into;
        let ay = ey + ds * into;
        // Move the touchdown point toward the middle when the run hugs one side of the roof.
        let left = 0;
        let right = 0;
        for (let o = 8; o <= 96 && levelWith(ax - ds * o, ay + dc * o, r, 4); o += 8) right = o;
        for (let o = 8; o <= 96 && levelWith(ax + ds * o, ay - dc * o, r, 4); o += 8) left = o;
        const lateral = Math.min(left, right) < 32 ? (right - left) / 2 : 0;
        if (lateral !== 0) {
          // Only if the whole roll-out from the moved point is level roof too.
          const mx = ax - ds * lateral;
          const my = ay + dc * lateral;
          let ok = true;
          for (let k = 0; k <= opts.stopRoom && ok; k += 8) ok = levelWith(mx + dc * k, my + ds * k, r, 8);
          if (ok) {
            ax = mx;
            ay = my;
          }
        }
        const aimDist = Math.hypot(ax - x, ay - y);
        if (Math.atan2(h, aimDist) > opts.maxGlide) continue;
        // Nothing on the way to the touchdown point may stick up into the glide path.
        let clear = true;
        for (let t = STEP; t < aimDist; t += STEP) {
          const f = t / aimDist;
          const top = this.getRoofHeightAt(x + (ax - x) * f, y + (ay - y) * f);
          if (Math.abs(top - r) <= 3) continue;
          if (top > z - h * f - 6) {
            clear = false;
            break;
          }
        }
        if (!clear) return null;
        return { edgeDist: d, aimDist, roofZ: r, aimX: ax, aimY: ay, dir: angle + turn };
      }
      // Nothing fits from here; later points on this same stretch of roof only have less room.
      if (straightRun > STEP) d += Math.floor(straightRun / STEP) * STEP - STEP;
    }
    return null;
  }

  /** Surface a person or a parked plane at this point rests on: a roof, a bridge deck or the street. */
  getStandingSurfaceAt(x: number, y: number): number {
    return Math.max(this.getBridgeDeckElevation(x, y), this.getRoofHeightAt(x, y));
  }

  pointInsideBuilding(x: number, y: number, margin = 0): boolean {
    for (let i = 0; i < this.buildings.length; i++) {
      const b = this.buildings[i];
      if (b.isEnterableShell) continue;
      if (pointInRect(x, y, b.x - margin, b.y - margin, b.w + margin * 2, b.h + margin * 2)) {
        return true;
      }
    }
    return false;
  }

  getIntersection(id: string): RoadIntersection | undefined {
    return this.intersectionMap.get(id);
  }

  findNearestIntersection(x: number, y: number): RoadIntersection {
    let best = this.intersections[0];
    let bestD2 = Infinity;
    for (const node of this.intersections) {
      const d2 = distSq(x, y, node.x, node.y);
      if (d2 < bestD2) {
        bestD2 = d2;
        best = node;
      }
    }
    return best;
  }

  /**
   * Samples a drivable lane position weighted by road traffic prominence
   * (quiet in Palm Heights, bustling Downtown & Ocean Strip, zero cars in closed Market!).
   */
  sampleRoadSpawn(
    focusX: number,
    focusY: number,
    minDist: number,
    maxDist: number,
  ): { x: number; y: number; angle: number; targetNodeId: string; prevNodeId: string } | null {
    const minD2 = minDist * minDist;
    const maxD2 = maxDist * maxDist;

    for (let attempt = 0; attempt < 36; attempt++) {
      const pick = Math.random() * this.totalTrafficWeight;
      let seg = this.weightedDrivableSegments[0]?.seg;
      for (let i = 0; i < this.weightedDrivableSegments.length; i++) {
        if (pick <= this.weightedDrivableSegments[i].cumWeight) {
          seg = this.weightedDrivableSegments[i].seg;
          break;
        }
      }
      if (!seg) continue;

      const reverse = Math.random() < 0.5;
      const a = this.intersectionMap.get(reverse ? seg.toId : seg.fromId);
      const b = this.intersectionMap.get(reverse ? seg.fromId : seg.toId);
      if (!a || !b) continue;

      const t = 0.18 + Math.random() * 0.64;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;

      const laneOffset = Math.min(30, seg.width * 0.22);
      const rightX = -dy / len;
      const rightY = dx / len;
      const px = a.x + dx * t + rightX * laneOffset;
      const py = a.y + dy * t + rightY * laneOffset;

      const d2 = distSq(focusX, focusY, px, py);
      if (d2 >= minD2 && d2 <= maxD2) {
        if (this.getWaterInfoAt(px, py).inWater) continue;
        return {
          x: px,
          y: py,
          angle: Math.atan2(dy, dx),
          prevNodeId: a.id,
          targetNodeId: b.id,
        };
      }
    }
    return null;
  }

  /** Samples a safe dry sidewalk / market / park point near `(focusX, focusY)` for pedestrians. */
  sampleSidewalkSpawn(focusX: number, focusY: number, minDist: number, maxDist: number): Vec2 | null {
    for (let attempt = 0; attempt < 30; attempt++) {
      const angle = Math.random() * Math.PI * 2;
      const r = minDist + Math.random() * (maxDist - minDist);
      const maxSidewalkX = Math.min(this.width - 240, this.beachStartX + 180);
      const px = clamp(focusX + Math.cos(angle) * r, 320, maxSidewalkX);
      const py = clamp(
        focusY + Math.sin(angle) * r,
        320,
        this.cityId === 'leonida_bay'
          ? 5060
          : this.cityId === 'lambeau_north'
            ? this.height - 320
            : this.height - 560,
      );

      if (
        !this.isOnRoad(px, py) &&
        !this.pointInsideBuilding(px, py, 16) &&
        !this.getWaterInfoAt(px, py).inWater &&
        (this.cityId !== 'oshkosh' || isPointInPlayableOshkoshLand(px, py)) &&
        (this.cityId !== 'lambeau_north' || isPointInPlayableLambeauLand(px, py))
      ) {
        return { x: px, y: py };
      }
    }
    return null;
  }

  /** Returns false for low wooden marina docks/piers, true for elevated vehicle/pedestrian bridges. */
  isElevatedBridge(br: BridgeZone): boolean {
    return (
      br.id !== 'oshkosh_marina_dock' &&
      !br.id.startsWith('oshkosh_marina_finger_') &&
      br.id !== 'oshkosh_menominee_pier'
    );
  }

  /** Computes the arched clearance span and ramp geometry for any elevated bridge. */
  getBridgeProfile(br: BridgeZone): BridgeProfile {
    const isEastWest = br.w > br.h;
    const span = isEastWest ? br.w : br.h;
    const crossHalf = (isEastWest ? br.h : br.w) * 0.5;
    let halfFlat: number;
    let halfTotal: number;
    if (br.id === 'oshkosh_i41_causeway') {
      halfFlat = 400;
      halfTotal = 510;
    } else if (br.isDrawbridge) {
      halfFlat = 110;
      halfTotal = 225;
    } else if (br.id.startsWith('oshkosh_')) {
      halfFlat = 112;
      halfTotal = 222;
    } else {
      halfTotal = span * 0.5;
      halfFlat = Math.max(84, halfTotal - 82);
    }
    return {
      isEastWest,
      span,
      crossHalf,
      deckY: ELEVATED_BRIDGE_DECK_Y,
      soffitY: ELEVATED_BRIDGE_SOFFIT_Y,
      halfFlat,
      halfTotal,
    };
  }

  /**
   * Deck height of one elevated bridge (its span or a ramp) at `(x, y)`, or -1 when the point
   * is not over it. An open drawbridge has no span.
   */
  private bridgeDeckAt(br: BridgeZone, x: number, y: number): number {
    const p = this.getBridgeProfile(br);
    const along = Math.abs(p.isEastWest ? x - br.x : y - br.y);
    const across = Math.abs(p.isEastWest ? y - br.y : x - br.x);
    if (across > p.crossHalf + 6 || along >= p.halfTotal) return -1;
    if (br.isDrawbridge && this.drawbridgeOpenFraction > 0.25 && along < p.halfFlat) return -1;
    if (along <= p.halfFlat) return p.deckY;
    const rampLen = Math.max(1, p.halfTotal - p.halfFlat);
    const u = clamp(1 - (along - p.halfFlat) / rampLen, 0, 1);
    return p.deckY * (u * u * (3 - 2 * u));
  }

  /**
   * Returns top drivable/walkable deck Y at `(x, y)` across elevated bridges and ramps (`0` on normal roads).
   * With `fromZ` (the height of whoever is asking) only a deck within `stepUp` above it counts, so
   * a swimmer, a boat or a low plane under a bridge gets `0` (the water or ground below) instead of
   * being lifted onto the deck.
   */
  getBridgeDeckElevation(x: number, y: number, fromZ = Infinity, stepUp = BRIDGE_STEP_UP): number {
    let maxElev = 0;
    for (let i = 0; i < this.bridges.length; i++) {
      const br = this.bridges[i];
      if (!this.isElevatedBridge(br)) continue;
      const elev = this.bridgeDeckAt(br, x, y);
      if (elev > fromZ + stepUp) continue;
      if (elev > maxElev) maxElev = elev;
    }
    return maxElev;
  }

  /**
   * For something at `fromZ` underneath an elevated bridge (its deck out of reach above), the
   * height of the bridge's underside: the soffit under the span, or `0` under an approach ramp,
   * which is solid down to the ground. `Infinity` when no bridge is overhead.
   */
  getBridgeCeilingAt(x: number, y: number, fromZ: number, stepUp = BRIDGE_STEP_UP): number {
    let ceiling = Infinity;
    for (let i = 0; i < this.bridges.length; i++) {
      const br = this.bridges[i];
      if (!this.isElevatedBridge(br)) continue;
      const elev = this.bridgeDeckAt(br, x, y);
      if (elev < 0 || elev <= fromZ + stepUp) continue;
      const p = this.getBridgeProfile(br);
      const along = Math.abs(p.isEastWest ? x - br.x : y - br.y);
      const under = along <= p.halfFlat ? p.soffitY : 0;
      if (under < ceiling) ceiling = under;
    }
    return ceiling;
  }

  /** Computes forward pitch angle (radians, positive = nose up) on elevated bridge ramps. */
  getBridgePitchAt(x: number, y: number, angle: number): number {
    const step = 10;
    const fx = Math.cos(angle) * step;
    const fy = Math.sin(angle) * step;
    const eFwd = this.getBridgeDeckElevation(x + fx, y + fy);
    const eBack = this.getBridgeDeckElevation(x - fx, y - fy);
    return clamp(Math.atan2(eFwd - eBack, step * 2), -0.32, 0.32);
  }

  /** Detects whether a boat/camera at `(x, y)` is approaching or underneath an elevated bridge channel. */
  getBridgeUnderpassAt(
    x: number,
    y: number,
    approachMargin = 165,
  ): { bridge: BridgeZone; soffitY: number; blend: number } | null {
    let best: { bridge: BridgeZone; soffitY: number; blend: number } | null = null;
    for (let i = 0; i < this.bridges.length; i++) {
      const br = this.bridges[i];
      if (!this.isElevatedBridge(br)) continue;
      const p = this.getBridgeProfile(br);
      const along = Math.abs(p.isEastWest ? x - br.x : y - br.y);
      if (along > p.halfFlat + 24) continue;
      if (br.isDrawbridge && this.drawbridgeOpenFraction > 0.25 && along < p.halfFlat) {
        continue;
      }
      const across = Math.abs(p.isEastWest ? y - br.y : x - br.x);
      if (across > p.crossHalf + approachMargin) continue;
      let blend: number;
      if (across <= p.crossHalf + 18) {
        blend = 1;
      } else {
        const raw = clamp(1 - (across - (p.crossHalf + 18)) / Math.max(1, approachMargin - 18), 0, 1);
        blend = raw * raw * (3 - 2 * raw);
      }
      if (!best || blend > best.blend) {
        best = { bridge: br, soffitY: p.soffitY, blend };
      }
    }
    return best;
  }
}

function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  const checks: [number, number][] = [
    [-dx, x1 - rx],
    [dx, rx + rw - x1],
    [-dy, y1 - ry],
    [dy, ry + rh - y1],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-8) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}
