/**
 * Deep module managing ambient Bohr Bay civilian traffic, parked cars, and pedestrians.
 *
 * Balances district life:
 * - High civilian traffic ratio (26 active civilian vehicles weighted by road prominence:
 *   bustling Downtown & Ocean Strip, calm quiet Palm Heights residential lanes).
 * - Parks civilian cars in Neon Mart Grocery's parking lot and spawns shoppers inside the
 *   pedestrian-only Street Market!
 */

import { angleDiff, clamp, dist, distSq, lerp } from '../shared/math';
import type {
  CityId,
  DistrictId,
  GasStationSpec,
  NpcEntity,
  RoadIntersection,
  VehicleEntity,
  VehicleKind,
  WorldEvent,
} from '../shared/types';
import { EAA_PLANE_SLOTS, isBoatVehicle, isPlaneVehicle, VEHICLE_SPECS } from './Catalog';
import type { CityMap } from './CityMap';
import { FOX_VALLEY_CAMPUS } from './FoxValleyCampus';
import {
  LAMBEAU_CORNHOLE_COURTS,
  LAMBEAU_OFFSET_X,
  LAMBEAU_OFFSET_Y,
  LAMBEAU_PARKING_STALLS,
  LAMBEAU_SECURITY_PATROL_ROUTES,
  LAMBEAU_TAILGATE_PARTIES,
} from './LambeauBlueprint';
import { getVehicleCollisionRadius, stepVehiclePhysics } from './Physics';

function isResidentialDistrict(d: DistrictId): boolean {
  return d === 'palm_heights' || d === 'west_suburbs' || d === 'east_lakefront' || d === 'south_park';
}

/** True when an empty airplane is sitting at (or near) one of its EAA apron tie-down spots. */
function isNearEaaPlaneSlot(v: VehicleEntity): boolean {
  return EAA_PLANE_SLOTS.some((s) => distSq(v.x, v.y, s.x, s.y) < 260 * 260);
}

const TRAFFIC_KINDS: VehicleKind[] = [
  'neon_coupe',
  'cyber_muscle',
  'city_cab',
  'city_cab',
  'street_bike',
  'van_cargo',
  'suv_luxury',
  'suv_luxury',
  'compact_hatch',
  'compact_hatch',
  'pickup_truck',
  'pickup_truck',
  'vintage_convertible',
];

const DISTRICT_TRAFFIC_POOLS: Record<DistrictId, VehicleKind[]> = {
  ocean_strip: [
    'vintage_convertible',
    'vintage_convertible',
    'neon_coupe',
    'neon_coupe',
    'street_bike',
    'suv_luxury',
    'city_cab',
    'cyber_muscle',
  ],
  downtown_neon: [
    'city_cab',
    'city_cab',
    'suv_luxury',
    'suv_luxury',
    'neon_coupe',
    'compact_hatch',
    'cyber_muscle',
    'van_cargo',
  ],
  midtown_commercial: [
    'city_cab',
    'compact_hatch',
    'compact_hatch',
    'pickup_truck',
    'van_cargo',
    'suv_luxury',
    'cyber_muscle',
    'street_bike',
  ],
  marina_bay: [
    'pickup_truck',
    'pickup_truck',
    'pickup_truck',
    'van_cargo',
    'van_cargo',
    'cyber_muscle',
    'compact_hatch',
    'suv_luxury',
  ],
  west_parkway: [
    'pickup_truck',
    'pickup_truck',
    'van_cargo',
    'cyber_muscle',
    'city_cab',
    'compact_hatch',
    'suv_luxury',
    'street_bike',
  ],
  palm_heights: [
    'suv_luxury',
    'suv_luxury',
    'vintage_convertible',
    'vintage_convertible',
    'compact_hatch',
    'pickup_truck',
    'neon_coupe',
  ],
  downtown_oshkosh: [
    'pickup_truck',
    'pickup_truck',
    'suv_luxury',
    'compact_hatch',
    'city_cab',
    'cyber_muscle',
    'van_cargo',
  ],
  brooklyn: [
    'pickup_truck',
    'pickup_truck',
    'compact_hatch',
    'compact_hatch',
    'suv_luxury',
    'van_cargo',
    'city_cab',
  ],
  athens: [
    'suv_luxury',
    'suv_luxury',
    'compact_hatch',
    'city_cab',
    'cyber_muscle',
    'pickup_truck',
    'van_cargo',
  ],
  eaa_grounds: [
    'pickup_truck',
    'pickup_truck',
    'van_cargo',
    'suv_luxury',
    'suv_luxury',
    'compact_hatch',
  ],
  lambeau_north: [
    'pickup_truck',
    'pickup_truck',
    'pickup_truck',
    'suv_luxury',
    'suv_luxury',
    'cyber_muscle',
    'van_cargo',
  ],
  east_lakefront: [
    'pickup_truck',
    'pickup_truck',
    'suv_luxury',
    'compact_hatch',
    'compact_hatch',
    'van_cargo',
  ],
  west_suburbs: [
    'suv_luxury',
    'suv_luxury',
    'pickup_truck',
    'pickup_truck',
    'compact_hatch',
    'van_cargo',
  ],
  south_park: [
    'pickup_truck',
    'pickup_truck',
    'van_cargo',
    'compact_hatch',
    'cyber_muscle',
    'suv_luxury',
  ],
  fox_riverfront: [
    'compact_hatch',
    'compact_hatch',
    'pickup_truck',
    'city_cab',
    'suv_luxury',
    'van_cargo',
  ],
};

function pickDistrictVehicleKind(
  district: DistrictId,
  seed?: number,
  isRaining = false,
): VehicleKind {
  const basePool = DISTRICT_TRAFFIC_POOLS[district] ?? TRAFFIC_KINDS;
  const pool = isRaining ? basePool.filter((k) => k !== 'vintage_convertible') : basePool;
  const safePool = pool.length > 0 ? pool : TRAFFIC_KINDS.filter((k) => !isRaining || k !== 'vintage_convertible');
  const idx =
    seed !== undefined
      ? Math.abs(seed) % safePool.length
      : Math.floor(Math.random() * safePool.length);
  return safePool[idx];
}

interface CurbParkingSpot {
  id: string;
  x: number;
  y: number;
  angle: number;
  district: DistrictId;
}

/**
 * District-specific 24-hour parked unoccupied car occupancy curve (0..1):
 * - Palm Heights (residential): busy at night (19:00–07:00), sparse during workday (08:30–17:30).
 * - Downtown / Midtown / Ocean Strip: busy all day, stays active through ~midnight, tapers overnight.
 * - Marina Bay / West Parkway: busy during daytime work hours, quiet overnight.
 */
export function getParkedCarDensityForDistrict(district: DistrictId, timeOfDay: number): number {
  const h = ((timeOfDay % 24) + 24) % 24;

  if (isResidentialDistrict(district)) {
    if (h >= 19.5 || h < 6.5) return 0.88;
    if (h >= 6.5 && h < 9.0) return lerp(0.88, 0.25, (h - 6.5) / 2.5);
    if (h >= 9.0 && h < 17.0) return 0.25;
    return lerp(0.25, 0.88, (h - 17.0) / 2.5);
  }

  if (
    district === 'downtown_neon' ||
    district === 'midtown_commercial' ||
    district === 'ocean_strip' ||
    district === 'downtown_oshkosh' ||
    district === 'brooklyn' ||
    district === 'athens' ||
    district === 'lambeau_north'
  ) {
    if (h >= 7.5 && h < 18.0) return 0.86;
    if (h >= 18.0 && h < 24.0) return lerp(0.86, 0.68, (h - 18.0) / 6.0);
    if (h >= 0.0 && h < 1.5) return lerp(0.68, 0.24, h / 1.5);
    if (h >= 1.5 && h < 6.0) return 0.24;
    return lerp(0.24, 0.86, (h - 6.0) / 1.5);
  }

  // Marina Bay & West Parkway (daytime commercial/dock activity)
  if (h >= 7.0 && h < 18.0) return 0.8;
  if (h >= 18.0 && h < 20.5) return lerp(0.8, 0.25, (h - 18.0) / 2.5);
  if (h >= 5.5 && h < 7.0) return lerp(0.25, 0.8, (h - 5.5) / 1.5);
  return 0.25;
}

const PED_PALETTE = [
  { body: '#ff3ea5', accent: '#00f5d4' },
  { body: '#38bdf8', accent: '#facc15' },
  { body: '#a855f7', accent: '#ff9e00' },
  { body: '#10b981', accent: '#fef08a' },
  { body: '#fb7185', accent: '#e2e8f0' },
  { body: '#f59e0b', accent: '#38bdf8' },
];

/**
 * Realistic 24-hour vehicle and pedestrian density multiplier:
 * - Peaks from midday through evening (11:30–20:30)
 * - Thins sharply (without hitting zero) from midnight until 7:00 AM (00:00–07:00)
 */
export function getTrafficDensityMultiplier(timeOfDay: number): {
  vehicleMult: number;
  pedMult: number;
} {
  const h = ((timeOfDay % 24) + 24) % 24;
  if (h < 5.5) {
    return { vehicleMult: 0.28, pedMult: 0.18 };
  }
  if (h < 7.0) {
    const t = (h - 5.5) / 1.5;
    return { vehicleMult: lerp(0.28, 0.45, t), pedMult: lerp(0.18, 0.32, t) };
  }
  if (h < 11.5) {
    const t = (h - 7.0) / 4.5;
    return { vehicleMult: lerp(0.45, 1.0, t), pedMult: lerp(0.32, 1.0, t) };
  }
  if (h < 20.5) {
    return { vehicleMult: 1.05, pedMult: 1.05 };
  }
  const t = (h - 20.5) / 3.5;
  return { vehicleMult: lerp(1.05, 0.28, t), pedMult: lerp(1.05, 0.18, t) };
}

export class TrafficSystem {
  private nextId = 1;
  private readonly targetTrafficCount = 19;
  private readonly targetPedCount = 34;
  private curbSpots: CurbParkingSpot[] | null = null;
  private curbSpotsCityId: CityId | null = null;
  private parkedSyncTimer = 0;
  private lastDockWorkShift: boolean | null = null;
  private rivalryToastCooldown = 0;
  private intersectionHolder = new Map<string, string>();

  resetCityCache(): void {
    this.curbSpots = null;
    this.curbSpotsCityId = null;
    this.lastDockWorkShift = null;
    this.rivalryToastCooldown = 0;
    this.intersectionHolder.clear();
  }

  /** Spawns a gas station cashier at their storefront counter if one isn't already on shift. */
  spawnStationCashier(gs: GasStationSpec, npcs: NpcEntity[]): NpcEntity | null {
    const existing = npcs.find(
      (n) => n.role === 'cashier' && n.stationId === gs.id && n.health > 0,
    );
    if (existing) return null;
    const cashier: NpcEntity = {
      id: `cashier_${gs.id}_${this.nextId++}`,
      role: 'cashier',
      stationId: gs.id,
      x: gs.cashierX,
      y: gs.cashierY,
      z: 0,
      vx: 0,
      vy: 0,
      angle: gs.cashierAngle,
      health: 45,
      maxHealth: 45,
      color: gs.primaryColor,
      accentColor: gs.accentColor,
      state: 'wander',
      stateTimer: 99,
      fireCooldown: 0,
      walkPhase: 0,
    };
    npcs.push(cashier);
    return cashier;
  }

  /** Seeds initial cars, parked grocery cars, street market shoppers, station cashiers & Jon Jon's ride. */
  seedInitialPopulation(
    city: CityMap,
    focusX: number,
    focusY: number,
    vehicles: VehicleEntity[],
    npcs: NpcEntity[],
    timeOfDay = 19.2,
  ): void {
    // Park personal starter car right outside the protagonist's Safehouse (skip inside Lambeau zone)!
    if (city.cityId !== 'lambeau_north') {
      vehicles.push(
        city.cityId === 'oshkosh'
          ? this.createVehicle('pickup_truck', focusX + 44, focusY + 26, 0, 'none', '#991b1b', '#f59e0b')
          : this.createVehicle('neon_coupe', focusX + 44, focusY + 26, 0, 'none', '#ff2e93', '#00f0ff'),
      );
    }

    // Park civilian cars in Neon Mart Grocery Store's marked parking lot!
    const groceryLot = city.parkingLots[0];
    if (groceryLot) {
      const lotCars: Array<{ dx: number; dy: number; kind: VehicleKind }> = [
        { dx: 85, dy: 78, kind: 'cyber_muscle' },
        { dx: 210, dy: 78, kind: 'city_cab' },
        { dx: 415, dy: 78, kind: 'neon_coupe' },
        { dx: 150, dy: 245, kind: 'van_cargo' },
      ];
      for (const lc of lotCars) {
        vehicles.push(
          this.createVehicle(lc.kind, groceryLot.x + lc.dx, groceryLot.y + lc.dy, -Math.PI / 2, 'none'),
        );
      }
    }

    const h = ((timeOfDay % 24) + 24) % 24;
    const isLateNight = h >= 23.5 || h < 7.0;
    const { vehicleMult, pedMult } = getTrafficDensityMultiplier(timeOfDay);

    // Seed strolling shoppers right inside the Closed-Off Street Market (Bohr Bay only)
    const marketCount = city.hasStreetMarket ? (isLateNight ? 2 : 6) : 0;
    for (let i = 0; i < marketCount; i++) {
      const style = PED_PALETTE[i % PED_PALETTE.length];
      npcs.push({
        id: `ped_${this.nextId++}`,
        role: 'civilian',
        x: 4920 + i * 95,
        y: 2040 + (i % 2 === 0 ? -16 : 16),
        z: 0,
        vx: 0,
        vy: 0,
        angle: i % 2 === 0 ? 0 : Math.PI,
        health: 50,
        maxHealth: 50,
        color: style.body,
        accentColor: style.accent,
        state: 'wander',
        stateTimer: 3 + Math.random() * 4,
        fireCooldown: 0,
        walkPhase: Math.random() * 10,
        hasUmbrella: i % 3 !== 0,
      });
    }

    const baseTraffic = isResidentialDistrict(city.getDistrictAt(focusX, focusY))
      ? 11
      : this.targetTrafficCount;
    const initialTraffic = Math.max(4, Math.round(baseTraffic * vehicleMult));
    const initialPeds = Math.max(
      5,
      Math.round((this.targetPedCount + (city.cityId === 'lambeau_north' ? 12 : 0)) * pedMult),
    );
    const palmCap = Math.max(2, Math.round(4 * vehicleMult));

    for (
      let attempt = 0;
      attempt < initialTraffic * 5 &&
      vehicles.filter((v) => v.driver === 'traffic').length < initialTraffic;
      attempt++
    ) {
      this.trySpawnTrafficCar(city, focusX, focusY, 260, 1950, vehicles, palmCap);
    }
    for (
      let attempt = 0;
      attempt < initialPeds * 3 &&
      npcs.filter((n) => n.role === 'civilian').length < initialPeds;
      attempt++
    ) {
      this.trySpawnCivilian(city, focusX, focusY, 150, 1300, npcs, timeOfDay);
    }

    // Seed initial district-aware temporal parked unoccupied cars & daytime Palm Heights golf cart!
    this.stepParkedCars(city, vehicles, focusX, focusY, timeOfDay, true);
    this.stepLambeauTailgateVehicles(city, vehicles, focusX, focusY, true);
    this.seedLambeauSpecialNpcs(city, npcs);
    this.stepDaytimeGolfCart(city, vehicles, focusX, focusY, timeOfDay, true);
    this.stepOshkoshCybertruck(city, vehicles, focusX, focusY);
    this.stepOshkoshSouthCorridorTraffic(city, vehicles, focusX, focusY, false, true);
    this.stepOshkoshMarinaBoats(city, vehicles);
    this.stepEaaPlanes(city, vehicles);
    this.stepOshkoshFishermen(city, npcs, timeOfDay, false);
    this.stepFoxValleyStudents(city, npcs, focusX, focusY, timeOfDay, false);
    this.stepDockWorkers(city, npcs, focusX, focusY, timeOfDay);
  }

  createVehicle(
    kind: VehicleKind,
    x: number,
    y: number,
    angle: number,
    driver: VehicleEntity['driver'],
    forcedColor?: string,
    forcedNeon?: string,
  ): VehicleEntity {
    const spec = VEHICLE_SPECS[kind];
    const color =
      forcedColor ?? spec.palette[Math.floor(Math.random() * spec.palette.length)];
    return {
      id: `veh_${this.nextId++}`,
      kind,
      x,
      y,
      z: 0,
      vx: 0,
      vy: 0,
      angle,
      angularVelocity: 0,
      speed: 0,
      steerAngle: 0,
      health: spec.maxHealth,
      maxHealth: spec.maxHealth,
      color,
      neonColor: forcedNeon ?? spec.neonColor,
      driver,
      nitro: 100,
      sirenOn: driver === 'police',
      empDisabledTimer: 0,
      drifting: false,
      wrecked: false,
      sinking: false,
      targetNodeId: null,
      prevNodeId: null,
      laneOffset: 26,
      despawnTimer: 0,
      officersDeployed: false,
      stuckTimer: 0,
      crashDazeTimer: 0,
    };
  }

  /** Spawns a pulled-out or grappling driver beside a vehicle door. */
  spawnPulledDriver(
    x: number,
    y: number,
    awayAngle: number,
    isOfficer: boolean,
    npcs: NpcEntity[],
    opts: { fallen?: boolean; grappling?: boolean; panicking?: boolean } = {},
  ): NpcEntity {
    const style = PED_PALETTE[Math.floor(Math.random() * PED_PALETTE.length)];
    const npc: NpcEntity = {
      id: `${isOfficer ? 'cop' : 'ped'}_${this.nextId++}`,
      role: isOfficer ? 'officer' : 'civilian',
      x,
      y,
      z: 0,
      vx: opts.grappling ? 0 : Math.cos(awayAngle) * (opts.fallen ? 120 : 85),
      vy: opts.grappling ? 0 : Math.sin(awayAngle) * (opts.fallen ? 120 : 85),
      angle: awayAngle,
      health: isOfficer ? 85 : 50,
      maxHealth: isOfficer ? 85 : 50,
      color: isOfficer ? '#1e3a8a' : style.body,
      accentColor: isOfficer ? '#38bdf8' : style.accent,
      state: isOfficer ? 'pursue' : 'flee',
      stateTimer: 6.5,
      fireCooldown: 0.7,
      walkPhase: 0,
      fallTimer: opts.fallen ? 0.85 : 0,
      panicking: opts.panicking ?? !isOfficer,
      grappling: opts.grappling ?? false,
    };
    npcs.push(npc);
    return npc;
  }

  /** Ejects a terrified driver out of an occupied traffic car onto the pavement (e.g. when shot at!). */
  bailDriverFromCar(v: VehicleEntity, npcs: NpcEntity[]): void {
    if (v.driver !== 'traffic') return;
    v.driver = 'none';
    v.vx *= 0.35;
    v.vy *= 0.35;
    v.speed = Math.hypot(v.vx, v.vy);
    const bailAngle = v.angle - Math.PI / 2;
    this.spawnPulledDriver(
      v.x + Math.cos(bailAngle) * 32,
      v.y + Math.sin(bailAngle) * 32,
      bailAngle,
      false,
      npcs,
      { fallen: true, panicking: true },
    );
  }

  step(
    city: CityMap,
    focusX: number,
    focusY: number,
    vehicles: VehicleEntity[],
    npcs: NpcEntity[],
    dt: number,
    events: WorldEvent[],
    simTime = 0,
    timeOfDay = 19.2,
    isRaining = false,
    isSnowing = false,
    wantedStars = 0,
  ): void {
    this.maintainPopulations(city, focusX, focusY, vehicles, npcs, timeOfDay, isRaining, isSnowing);
    this.updateIntersectionHolders(city, vehicles, simTime);

    for (const v of vehicles) {
      if (v.driver === 'traffic') {
        this.stepTrafficVehicle(v, city, vehicles, focusX, focusY, dt, events, simTime);
      } else if (v.driver === 'none' && !isBoatVehicle(v.kind) && !v.sinking && !v.airborne) {
        // A plane left on a roof stays up there; everything else sits on the street or a bridge.
        v.z = isPlaneVehicle(v.kind) ? city.getStandingSurfaceAt(v.x, v.y) : city.getBridgeDeckElevation(v.x, v.y);
      }
    }

    for (const npc of npcs) {
      if (npc.isIndoor) continue;
      if (npc.role === 'civilian') {
        this.stepCivilian(npc, city, vehicles, focusX, focusY, dt, isRaining);
      } else if (npc.role === 'cashier') {
        if (npc.panicking || npc.state === 'flee' || (npc.fallTimer ?? 0) > 0) {
          this.stepCivilian(npc, city, vehicles, focusX, focusY, dt, isRaining);
        } else {
          npc.vx = 0;
          npc.vy = 0;
        }
      }
      npc.z = npc.isFisherman ? 0 : city.getBridgeDeckElevation(npc.x, npc.y);
    }

    if (city.cityId === 'lambeau_north') {
      this.stepLambeauTailgateLife(city, npcs, focusX, focusY, dt, events, isSnowing, wantedStars);
    }
  }

  /** Alerts nearby civilians (arms-up panic) AND scares occupied traffic drivers into bailing out! */
  alertCiviliansNear(
    npcs: NpcEntity[],
    x: number,
    y: number,
    radius: number,
    vehicles?: VehicleEntity[],
  ): void {
    const r2 = radius * radius;
    for (const npc of npcs) {
      if (npc.role !== 'civilian' || npc.state === 'stunned' || npc.grappling) continue;
      if (distSq(npc.x, npc.y, x, y) <= r2) {
        npc.state = 'flee';
        npc.panicking = true;
        npc.stateTimer = 6.0 + Math.random() * 2.5;
        npc.angle = Math.atan2(npc.y - y, npc.x - x) + (Math.random() - 0.5) * 0.5;
      }
    }

    // Firing near any occupied traffic car scares the driver into slamming brakes & falling out!
    if (vehicles) {
      const scareR2 = (radius * 0.85) ** 2;
      for (const v of vehicles) {
        if (v.driver !== 'traffic' || v.speed > 240) continue;
        if (distSq(v.x, v.y, x, y) <= scareR2) {
          this.bailDriverFromCar(v, npcs);
        }
      }
    }
  }

  private maintainPopulations(
    city: CityMap,
    focusX: number,
    focusY: number,
    vehicles: VehicleEntity[],
    npcs: NpcEntity[],
    timeOfDay: number,
    isRaining = false,
    isSnowing = false,
  ): void {
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      if (v.driver === 'player') continue;
      if (v.wrecked || v.sinking) {
        v.despawnTimer += 1 / 60;
        if (v.despawnTimer > 18) {
          vehicles.splice(i, 1);
          continue;
        }
      }
      if (v.driver === 'police') continue;
      const d = dist(focusX, focusY, v.x, v.y);
      if (
        isRaining &&
        v.kind === 'vintage_convertible' &&
        (v.driver === 'traffic' || (v.isParkedAmbient && v.driver === 'none')) &&
        d > 360
      ) {
        vehicles.splice(i, 1);
        continue;
      }
      if (v.driver === 'traffic' && v.corridorDir === undefined && (v.stuckTimer ?? 0) > 10.5 && d > 220) {
        vehicles.splice(i, 1);
        continue;
      }
      if (d > 2200 && v.driver === 'traffic' && v.corridorDir === undefined) {
        vehicles.splice(i, 1);
      } else if (
        v.driver === 'none' &&
        !isBoatVehicle(v.kind) &&
        !(isPlaneVehicle(v.kind) && isNearEaaPlaneSlot(v)) &&
        d > (v.parkingSpotId?.startsWith('lam_stall_') ? 5000 : 2800)
      ) {
        vehicles.splice(i, 1);
      }
    }

    const { vehicleMult, pedMult } = getTrafficDensityMultiplier(timeOfDay);
    const inPalm = isResidentialDistrict(city.getDistrictAt(focusX, focusY));
    const baseTraffic = inPalm ? 11 : this.targetTrafficCount;
    const desiredTraffic = Math.max(4, Math.round(baseTraffic * vehicleMult));
    const palmCap = Math.max(2, Math.round(4 * vehicleMult));

    const trafficCount = vehicles.filter(
      (v) =>
        v.driver === 'traffic' &&
        v.kind !== 'golf_cart' &&
        v.kind !== 'cyber_truck' &&
        v.corridorDir === undefined,
    ).length;
    if (trafficCount < desiredTraffic) {
      this.trySpawnTrafficCar(city, focusX, focusY, 720, 1950, vehicles, palmCap, isRaining);
    } else if (trafficCount > desiredTraffic) {
      const idx = vehicles.findIndex(
        (v) =>
          v.driver === 'traffic' &&
          v.kind !== 'golf_cart' &&
          v.kind !== 'cyber_truck' &&
          v.corridorDir === undefined &&
          dist(focusX, focusY, v.x, v.y) > 480,
      );
      if (idx >= 0) vehicles.splice(idx, 1);
    }

    for (let i = npcs.length - 1; i >= 0; i--) {
      const npc = npcs[i];
      const isSpecialTailgate =
        npc.tailgateRole === 'bears' || npc.tailgateRole === 'scalper' || Boolean(npc.partyAnchorX);
      if (npc.isIndoor || npc.role !== 'civilian' || npc.isDockWorker || npc.isFisherman || isSpecialTailgate) {
        continue;
      }
      if (
        dist(focusX, focusY, npc.x, npc.y) > 1550 ||
        (isRaining && npc.x >= city.boardwalkStartX - 10 && dist(focusX, focusY, npc.x, npc.y) > 360)
      ) {
        npcs.splice(i, 1);
      }
    }

    const weatherPedMult = isSnowing ? 0.36 : isRaining ? 0.45 : 1.0;
    const isLambeau = city.cityId === 'lambeau_north';
    const desiredPeds = Math.max(
      isRaining || isSnowing ? 3 : 5,
      Math.round((this.targetPedCount + (isLambeau ? 12 : 0)) * pedMult * weatherPedMult),
    );
    const pedCount = npcs.filter(
      (n) =>
        !n.isIndoor &&
        n.role === 'civilian' &&
        !n.isDockWorker &&
        !n.isFisherman &&
        !n.partyAnchorX &&
        n.tailgateRole !== 'bears' &&
        n.tailgateRole !== 'scalper',
    ).length;
    if (pedCount < desiredPeds) {
      this.trySpawnCivilian(city, focusX, focusY, 520, 1320, npcs, timeOfDay, isRaining);
    } else if (pedCount > desiredPeds) {
      // During rain, thin remaining beachgoers first before distant street pedestrians
      let idx = isRaining
        ? npcs.findIndex(
            (n) =>
              !n.isIndoor &&
              n.role === 'civilian' &&
              !n.isDockWorker &&
              !n.partyAnchorX &&
              n.tailgateRole !== 'bears' &&
              n.tailgateRole !== 'scalper' &&
              n.x >= city.boardwalkStartX - 10,
          )
        : -1;
      if (idx < 0) {
        idx = npcs.findIndex(
          (n) =>
            !n.isIndoor &&
            n.role === 'civilian' &&
            !n.isDockWorker &&
            !n.partyAnchorX &&
            n.tailgateRole !== 'bears' &&
            n.tailgateRole !== 'scalper' &&
            dist(focusX, focusY, n.x, n.y) > 480,
        );
      }
      if (idx >= 0) npcs.splice(idx, 1);
    }

    // Periodically rebalance district-specific parked unoccupied cars, golf cart & working-hours dock crew
    const h = ((timeOfDay % 24) + 24) % 24;
    const isWorkShift = h >= 6 && h < 19;
    if (this.lastDockWorkShift !== isWorkShift) {
      this.stepDockWorkers(city, npcs, focusX, focusY, timeOfDay);
    }
    // Continuous high-traffic southern retail corridor flow (zero interference with city traffic counts)
    this.stepOshkoshSouthCorridorTraffic(city, vehicles, focusX, focusY, isRaining, false);

    this.parkedSyncTimer += 1 / 60;
    if (this.parkedSyncTimer >= 1.5) {
      this.parkedSyncTimer = 0;
      this.stepParkedCars(city, vehicles, focusX, focusY, timeOfDay, false, isRaining);
      this.stepLambeauTailgateVehicles(city, vehicles, focusX, focusY, false, isRaining);
      this.stepDaytimeGolfCart(city, vehicles, focusX, focusY, timeOfDay, false);
      this.stepOshkoshCybertruck(city, vehicles, focusX, focusY);
      this.stepOshkoshMarinaBoats(city, vehicles);
      this.stepEaaPlanes(city, vehicles);
      this.stepOshkoshFishermen(city, npcs, timeOfDay, isRaining);
      this.stepFoxValleyStudents(city, npcs, focusX, focusY, timeOfDay, isRaining);
      this.stepDockWorkers(city, npcs, focusX, focusY, timeOfDay);
    }
  }

  /** Builds a deterministic set of safe curb-side parking bays across every district in the city. */
  private ensureCurbParkingSpots(city: CityMap): CurbParkingSpot[] {
    if (this.curbSpots && this.curbSpotsCityId === city.cityId) return this.curbSpots;
    this.curbSpotsCityId = city.cityId;
    const spots: CurbParkingSpot[] = [];
    const perDistrictCap: Record<DistrictId, number> = {
      palm_heights: 10,
      downtown_neon: 10,
      midtown_commercial: 8,
      ocean_strip: 8,
      marina_bay: 6,
      west_parkway: 4,
      downtown_oshkosh: 10,
      brooklyn: 9,
      athens: 8,
      eaa_grounds: 6,
      lambeau_north: 10,
      east_lakefront: 9,
      west_suburbs: 8,
      south_park: 7,
      fox_riverfront: 6,
    };
    const counts: Record<DistrictId, number> = {
      palm_heights: 0,
      downtown_neon: 0,
      midtown_commercial: 0,
      ocean_strip: 0,
      marina_bay: 0,
      west_parkway: 0,
      downtown_oshkosh: 0,
      brooklyn: 0,
      athens: 0,
      eaa_grounds: 0,
      lambeau_north: 0,
      east_lakefront: 0,
      west_suburbs: 0,
      south_park: 0,
      fox_riverfront: 0,
    };

    for (const seg of city.segments) {
      if (seg.isBridge || seg.isClosedMarket) continue;
      const a = city.getIntersection(seg.fromId);
      const b = city.getIntersection(seg.toId);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 340) continue;

      const angle = Math.atan2(dy, dx);
      const nx = -dy / len;
      const ny = dx / len;
      const curbOffset = seg.width * 0.5 + 14;

      for (const t of [0.34, 0.66]) {
        for (const side of [1, -1]) {
          const px = a.x + dx * t + nx * curbOffset * side;
          const py = a.y + dy * t + ny * curbOffset * side;
          const district = city.getDistrictAt(px, py);
          if (counts[district] >= perDistrictCap[district]) continue;
          if (city.pointInsideBuilding(px, py, 26)) continue;
          if (city.getWaterInfoAt(px, py).inWater) continue;
          if (city.intersections.some((n) => distSq(px, py, n.x, n.y) < 155 * 155)) continue;
          if (spots.some((s) => distSq(px, py, s.x, s.y) < 120 * 120)) continue;

          counts[district]++;
          spots.push({
            id: `curb_${district}_${counts[district]}`,
            x: px,
            y: py,
            angle: side === 1 ? angle : angle + Math.PI,
            district,
          });
        }
      }
    }

    this.curbSpots = spots;
    return spots;
  }

  /**
   * Maintains moderate unoccupied parked cars matching each district's 24-hour temporal curve:
   * - More parked in Palm Heights at night; more parked Downtown/business during the day & evening.
   * - Never pops/despawns parked cars right in front of the player unless `isInitial === true`.
   */
  private stepParkedCars(
    city: CityMap,
    vehicles: VehicleEntity[],
    focusX: number,
    focusY: number,
    timeOfDay: number,
    isInitial: boolean,
    isRaining = false,
  ): void {
    const spots = this.ensureCurbParkingSpots(city);
    const byDistrict = new Map<DistrictId, CurbParkingSpot[]>();
    for (const s of spots) {
      const list = byDistrict.get(s.district);
      if (list) list.push(s);
      else byDistrict.set(s.district, [s]);
    }

    for (const [district, dSpots] of byDistrict) {
      const density = getParkedCarDensityForDistrict(district, timeOfDay);
      const desired = Math.round(dSpots.length * density);
      const active = vehicles.filter(
        (v) =>
          v.isParkedAmbient &&
          !v.parkingSpotId?.startsWith('lam_stall_') &&
          !v.isIndoorGarage &&
          v.driver === 'none' &&
          !v.wrecked &&
          !v.sinking &&
          city.getDistrictAt(v.x, v.y) === district,
      );

      if (active.length < desired) {
        const occupiedIds = new Set(active.map((v) => v.parkingSpotId));
        let added = 0;
        for (const spot of dSpots) {
          if (active.length + added >= desired) break;
          if (occupiedIds.has(spot.id)) continue;
          if (!isInitial && dist(focusX, focusY, spot.x, spot.y) < 520) continue;
          if (vehicles.some((v) => distSq(v.x, v.y, spot.x, spot.y) < 70 * 70)) continue;

          const kind = pickDistrictVehicleKind(district, spot.id.length * 7 + added, isRaining);
          const car = this.createVehicle(kind, spot.x, spot.y, spot.angle, 'none');
          car.isParkedAmbient = true;
          car.parkingSpotId = spot.id;
          vehicles.push(car);
          added++;
        }
      } else if (active.length > desired) {
        let toRemove = active.length - desired;
        for (let i = vehicles.length - 1; i >= 0 && toRemove > 0; i--) {
          const v = vehicles[i];
          if (
            v.isParkedAmbient &&
            !v.parkingSpotId?.startsWith('lam_stall_') &&
            !v.isIndoorGarage &&
            v.driver === 'none' &&
            city.getDistrictAt(v.x, v.y) === district &&
            (isInitial || dist(focusX, focusY, v.x, v.y) > 580)
          ) {
            vehicles.splice(i, 1);
            toRemove--;
          }
        }
      }
    }
  }

  /** Populates the dedicated Lambeau North tailgate lot across ~90% of painted stalls (leaving ~10% empty spaces). */
  private stepLambeauTailgateVehicles(
    city: CityMap,
    vehicles: VehicleEntity[],
    focusX: number,
    focusY: number,
    isInitial: boolean,
    isRaining = false,
  ): void {
    if (city.cityId !== 'lambeau_north') return;

    const activeIds = new Set(
      vehicles
        .filter((v) => v.parkingSpotId?.startsWith('lam_stall_') && !v.wrecked && !v.sinking)
        .map((v) => v.parkingSpotId),
    );
    let cyberSpotIdx = LAMBEAU_PARKING_STALLS.findIndex(
      (s) =>
        s.occupied &&
        s.x >= 2100 + LAMBEAU_OFFSET_X &&
        s.x <= 2700 + LAMBEAU_OFFSET_X &&
        s.y >= 1500 + LAMBEAU_OFFSET_Y &&
        s.y <= 1700 + LAMBEAU_OFFSET_Y,
    );
    if (cyberSpotIdx < 0) cyberSpotIdx = LAMBEAU_PARKING_STALLS.findIndex((s) => s.occupied);
    let hasCybertruck = vehicles.some((v) => v.kind === 'cyber_truck' && !v.isIndoorGarage);

    for (let i = 0; i < LAMBEAU_PARKING_STALLS.length; i++) {
      const spot = LAMBEAU_PARKING_STALLS[i];
      if (!spot.occupied) continue;
      if (activeIds.has(spot.id)) continue;
      if (!isInitial && dist(focusX, focusY, spot.x, spot.y) < 380) continue;
      if (vehicles.some((v) => distSq(v.x, v.y, spot.x, spot.y) < 40 * 40)) continue;
      const useCyber = i === cyberSpotIdx && !hasCybertruck;
      if (useCyber) hasCybertruck = true;
      const kind = useCyber
        ? 'cyber_truck'
        : pickDistrictVehicleKind('lambeau_north', i * 5 + 3, isRaining);
      const car = this.createVehicle(kind, spot.x, spot.y, spot.angle, 'none');
      car.isParkedAmbient = true;
      car.parkingSpotId = spot.id;
      vehicles.push(car);
    }
  }

  /** Spawns and maintains strictly 1 ridiculous metallic CyberWedge EV cruising Oshkosh streets. */
  private stepOshkoshCybertruck(
    city: CityMap,
    vehicles: VehicleEntity[],
    focusX: number,
    focusY: number,
  ): void {
    if (city.cityId !== 'oshkosh') return;
    if (vehicles.some((v) => v.kind === 'cyber_truck' && !v.isIndoorGarage)) return;

    let bestSpawn: { x: number; y: number; angle: number; prevNodeId: string; targetNodeId: string } | null = null;
    let fallbackSpawn: { x: number; y: number; angle: number; prevNodeId: string; targetNodeId: string } | null = null;

    for (const seg of city.segments) {
      if (seg.isBridge || seg.isClosedMarket) continue;
      const a = city.getIntersection(seg.fromId);
      const b = city.getIntersection(seg.toId);
      if (!a || !b) continue;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      if (vehicles.some((v) => distSq(v.x, v.y, mx, my) < 140 * 140)) continue;
      const cand = {
        x: mx,
        y: my,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
        prevNodeId: a.id,
        targetNodeId: b.id,
      };
      if (!fallbackSpawn) fallbackSpawn = cand;
      const d = dist(focusX, focusY, mx, my);
      if (d >= 360 && d <= 1500) {
        bestSpawn = cand;
        break;
      }
    }

    const chosen = bestSpawn ?? fallbackSpawn;
    if (!chosen) return;
    const cyber = this.createVehicle('cyber_truck', chosen.x, chosen.y, chosen.angle, 'traffic');
    cyber.prevNodeId = chosen.prevNodeId;
    cyber.targetNodeId = chosen.targetNodeId;
    vehicles.push(cyber);
  }

  /**
   * Independent high-traffic southern-most retail avenue (`y = 6120`) in Oshkosh:
   * streams dedicated NPC commuters in both directions and despawns them cleanly off-map at the ends
   * without touching or depleting traffic counts in the rest of the city.
   */
  private stepOshkoshSouthCorridorTraffic(
    city: CityMap,
    vehicles: VehicleEntity[],
    focusX: number,
    focusY: number,
    isRaining = false,
    isInitial = false,
  ): void {
    if (city.cityId !== 'oshkosh') return;

    // Detach player-stolen / wrecked corridor vehicles and despawn off-map NPC commuters cleanly
    for (let i = vehicles.length - 1; i >= 0; i--) {
      const v = vehicles[i];
      if (v.corridorDir === undefined) continue;
      if (v.driver !== 'traffic') {
        v.corridorDir = undefined;
        continue;
      }
      if (v.wrecked || v.sinking || (v.stuckTimer ?? 0) > 10) {
        if (isInitial || dist(focusX, focusY, v.x, v.y) > 260) {
          vehicles.splice(i, 1);
        }
        continue;
      }
      const offEast = v.corridorDir === 1 && v.x >= 7205 && dist(v.x, v.y, 7240, 6120) < 64;
      const offWest = v.corridorDir === -1 && v.x <= 675 && dist(v.x, v.y, 640, 6120) < 64;
      if (offEast || offWest) {
        vehicles.splice(i, 1);
      }
    }

    const desiredCorridorCount = 18;
    const xs = [640, 1520, 2400, 3260, 4120, 5020, 5820, 6560, 7240];
    let current = vehicles.filter((v) => v.driver === 'traffic' && v.corridorDir !== undefined).length;
    let attempts = 0;

    while (current < desiredCorridorCount && attempts < 24) {
      attempts++;
      const dir: 1 | -1 = attempts % 2 === 0 ? 1 : -1;
      let spawnX: number;
      if (isInitial) {
        // Spread lively two-way commuter flow immediately along the full South Retail Ave on city load
        spawnX = 820 + ((attempts * 390) % 6240);
      } else {
        spawnX = dir === 1 ? 740 + (attempts % 3) * 40 : 7140 - (attempts % 3) * 40;
      }
      const laneY = 6120 + (dir === 1 ? 28 : -28);
      if (!isInitial && dist(focusX, focusY, spawnX, laneY) < 340) continue;
      if (vehicles.some((ov) => distSq(ov.x, ov.y, spawnX, laneY) < 185 * 185)) continue;

      let nextIdx = 0;
      if (dir === 1) {
        nextIdx = xs.findIndex((gx) => gx > spawnX);
        if (nextIdx < 0) nextIdx = xs.length - 1;
      } else {
        for (let k = xs.length - 1; k >= 0; k--) {
          if (xs[k] < spawnX) {
            nextIdx = k;
            break;
          }
        }
      }
      const prevIdx = clamp(nextIdx - dir, 0, xs.length - 1);

      const kind = pickDistrictVehicleKind('south_park', current * 7 + attempts, isRaining);
      const angle = dir === 1 ? 0 : Math.PI;
      const car = this.createVehicle(kind, spawnX, laneY, angle, 'traffic');
      car.corridorDir = dir;
      car.prevNodeId = `g_${prevIdx}_7`;
      car.targetNodeId = `g_${nextIdx}_7`;
      car.speed = 110;
      car.vx = Math.cos(angle) * 110;
      car.vy = Math.sin(angle) * 110;
      vehicles.push(car);
      current++;
    }
  }

  /**
   * Rare 1-per-city Palm Heights Residential Golf Cart:
   * - Cruises Palm Heights driven by an NPC strictly during daylight hours (07:00–19:00).
   * - Retires cleanly at night (unless Jon Jon stole it!).
   */
  private stepDaytimeGolfCart(
    city: CityMap,
    vehicles: VehicleEntity[],
    focusX: number,
    focusY: number,
    timeOfDay: number,
    isInitial: boolean,
  ): void {
    if (city.cityId !== 'leonida_bay') return;
    const h = ((timeOfDay % 24) + 24) % 24;
    const isDaylight = h >= 7.0 && h < 19.0;
    const existingIdx = vehicles.findIndex((v) => v.kind === 'golf_cart' && !v.isIndoorGarage);

    if (!isDaylight) {
      if (existingIdx >= 0) {
        const cart = vehicles[existingIdx];
        if (cart.driver === 'traffic' && (isInitial || dist(focusX, focusY, cart.x, cart.y) > 560)) {
          vehicles.splice(existingIdx, 1);
        }
      }
      return;
    }

    if (existingIdx >= 0) return;

    // Sample a quiet Palm Heights residential road segment for the daytime golf cart!
    for (const seg of city.segments) {
      if (seg.isBridge || seg.isClosedMarket) continue;
      const a = city.getIntersection(seg.fromId);
      const b = city.getIntersection(seg.toId);
      if (!a || !b) continue;
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      if (city.getDistrictAt(mx, my) !== 'palm_heights') continue;
      if (vehicles.some((v) => distSq(v.x, v.y, mx, my) < 110 * 110)) continue;

      const angle = Math.atan2(b.y - a.y, b.x - a.x);
      const cart = this.createVehicle('golf_cart', mx, my, angle, 'traffic');
      cart.prevNodeId = a.id;
      cart.targetNodeId = b.id;
      vehicles.push(cart);
      break;
    }
  }

  private trySpawnTrafficCar(
    city: CityMap,
    focusX: number,
    focusY: number,
    minDist: number,
    maxDist: number,
    vehicles: VehicleEntity[],
    palmCap = 4,
    isRaining = false,
  ): void {
    const spawn = city.sampleRoadSpawn(focusX, focusY, minDist, maxDist);
    if (!spawn) return;

    if (
      isResidentialDistrict(city.getDistrictAt(spawn.x, spawn.y)) &&
      vehicles.filter(
        (v) => v.driver === 'traffic' && isResidentialDistrict(city.getDistrictAt(v.x, v.y)),
      ).length >= palmCap
    ) {
      return;
    }

    for (const v of vehicles) {
      if (distSq(v.x, v.y, spawn.x, spawn.y) < 210 * 210) return;
    }

    for (const node of city.intersections) {
      if (distSq(spawn.x, spawn.y, node.x, node.y) < 185 * 185) return;
    }

    const spawnDistrict = city.getDistrictAt(spawn.x, spawn.y);
    const kind = pickDistrictVehicleKind(spawnDistrict, undefined, isRaining);
    const car = this.createVehicle(kind, spawn.x, spawn.y, spawn.angle, 'traffic');
    car.prevNodeId = spawn.prevNodeId;
    car.targetNodeId = spawn.targetNodeId;
    vehicles.push(car);
  }

  private trySpawnCivilian(
    city: CityMap,
    focusX: number,
    focusY: number,
    minDist: number,
    maxDist: number,
    npcs: NpcEntity[],
    timeOfDay = 19.2,
    isRaining = false,
  ): void {
    let pt: { x: number; y: number } | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const cand = city.sampleSidewalkSpawn(focusX, focusY, minDist, maxDist);
      if (!cand) continue;
      // Zero pedestrians spawn on beach sand or boardwalk during a rainstorm
      if (isRaining && cand.x >= city.boardwalkStartX - 10) continue;
      pt = cand;
      break;
    }
    if (!pt) return;

    const h = ((timeOfDay % 24) + 24) % 24;
    if (h >= 23 || h < 7) {
      const nearGas = city.gasStations.some((gs) => distSq(pt.x, pt.y, gs.pumpX, gs.pumpY) < 185 * 185);
      if (nearGas && Math.random() < 0.85) return;
    }

    const districtTheme = city.getDistrictAt(pt.x, pt.y);
    const style = PED_PALETTE[Math.floor(Math.random() * PED_PALETTE.length)];
    const isLambeauZone = city.cityId === 'lambeau_north';
    const packGreen = Math.random() < 0.7;
    npcs.push({
      id: `ped_${this.nextId++}`,
      role: 'civilian',
      x: pt.x,
      y: pt.y,
      z: 0,
      vx: 0,
      vy: 0,
      angle: Math.random() * Math.PI * 2,
      health: 50,
      maxHealth: 50,
      color: isLambeauZone ? (packGreen ? '#15803d' : '#facc15') : style.body,
      accentColor: isLambeauZone ? (packGreen ? '#facc15' : '#14532d') : style.accent,
      state: 'wander',
      stateTimer: 2 + Math.random() * 4,
      fireCooldown: 0,
      walkPhase: Math.random() * 10,
      districtTheme,
      hasUmbrella: Math.random() < 0.65,
      ...(isLambeauZone
        ? {
            tailgateRole: 'pack' as const,
            hasCheesehead: Math.random() < 0.36,
            tossCooldown: Math.random() * 6,
          }
        : {}),
    });
  }

  /** Seeds Bears fans, ambient ticket scalpers, and live patrolling Stadium Security in Lambeau. */
  private seedLambeauSpecialNpcs(city: CityMap, npcs: NpcEntity[]): void {
    if (city.cityId !== 'lambeau_north') return;
    this.stepLambeauTailgateLife(
      city,
      npcs,
      2400 + LAMBEAU_OFFSET_X,
      1980 + LAMBEAU_OFFSET_Y,
      0,
      [],
      false,
      0,
    );
  }

  /**
   * Maintains Lambeau's immersive tailgate cast:
   * - 6 visiting Bears fans (Navy & Orange) engaged in harmless rivalry tosses with Cheeseheads
   * - 4 ambient Ticket Scalpers pacing around the South Gate & Stadium Plaza
   * - 5 live uniformed Stadium Security officers patrolling aisle loops at 0★
   */
  private stepLambeauTailgateLife(
    city: CityMap,
    npcs: NpcEntity[],
    focusX: number,
    focusY: number,
    dt: number,
    events: WorldEvent[],
    isSnowing: boolean,
    wantedStars: number,
  ): void {
    this.rivalryToastCooldown = Math.max(0, this.rivalryToastCooldown - dt);

    // 1. Visiting Chicago Bears fans (2 groups of 3 inside tailgate lot)
    const bearsAnchors: Array<{ x: number; y: number }> = [
      { x: 2040 + LAMBEAU_OFFSET_X, y: 1840 + LAMBEAU_OFFSET_Y },
      { x: 3340 + LAMBEAU_OFFSET_X, y: 2140 + LAMBEAU_OFFSET_Y },
    ];
    const existingBears = npcs.filter((n) => n.tailgateRole === 'bears' && n.health > 0);
    for (let i = existingBears.length; i < 6; i++) {
      const anchor = bearsAnchors[i < 3 ? 0 : 1];
      const ang = (i % 3) * ((Math.PI * 2) / 3);
      const safe = city.resolveCircleCollision(anchor.x + Math.cos(ang) * 44, anchor.y + Math.sin(ang) * 44, 10);
      npcs.push({
        id: `bears_${this.nextId++}`,
        role: 'civilian',
        tailgateRole: 'bears',
        districtTheme: 'lambeau_north',
        x: safe.x,
        y: safe.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: ang + Math.PI,
        health: 55,
        maxHealth: 55,
        color: '#0b162a',
        accentColor: '#ea580c',
        state: 'wander',
        stateTimer: 1.5 + Math.random() * 2,
        fireCooldown: 0,
        walkPhase: Math.random() * 8,
        patrolIndex: i < 3 ? 0 : 1,
        tossCooldown: Math.random() * 4,
      });
    }

    // 2. Ambient Ticket Scalpers patrolling gate curbs & north stadium apron (non-interactive)
    const scalperSpots: Array<{ x: number; y: number }> = [
      { x: 2260 + LAMBEAU_OFFSET_X, y: 2700 + LAMBEAU_OFFSET_Y },
      { x: 2540 + LAMBEAU_OFFSET_X, y: 2700 + LAMBEAU_OFFSET_Y },
      { x: 2080 + LAMBEAU_OFFSET_X, y: 1300 + LAMBEAU_OFFSET_Y },
      { x: 2720 + LAMBEAU_OFFSET_X, y: 1300 + LAMBEAU_OFFSET_Y },
    ];
    const existingScalpers = npcs.filter((n) => n.tailgateRole === 'scalper' && n.health > 0);
    for (let i = existingScalpers.length; i < scalperSpots.length; i++) {
      const sp = scalperSpots[i];
      npcs.push({
        id: `scalper_${this.nextId++}`,
        role: 'civilian',
        tailgateRole: 'scalper',
        districtTheme: 'lambeau_north',
        x: sp.x,
        y: sp.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: Math.random() * Math.PI * 2,
        health: 50,
        maxHealth: 50,
        color: '#1e293b',
        accentColor: '#fde047',
        state: 'wander',
        stateTimer: 1.2 + Math.random() * 2,
        fireCooldown: 0,
        walkPhase: Math.random() * 8,
        patrolIndex: i,
      });
    }

    // 3. Live Patrolling Stadium Security officers along fixed compound aisles (only respawn when 0★)
    if (wantedStars === 0) {
      for (let routeIdx = 0; routeIdx < LAMBEAU_SECURITY_PATROL_ROUTES.length; routeIdx++) {
        const hasGuardOnRoute = npcs.some(
          (n) => n.role === 'officer' && n.tailgateRole === 'security' && n.health > 0 && n.indoorPauseTimer === routeIdx,
        );
        if (!hasGuardOnRoute && npcs.filter((n) => n.tailgateRole === 'security' && n.health > 0).length < 5) {
          const wp = LAMBEAU_SECURITY_PATROL_ROUTES[routeIdx][0];
          npcs.push({
            id: `sec_${this.nextId++}`,
            role: 'officer',
            tailgateRole: 'security',
            districtTheme: 'lambeau_north',
            x: wp.x,
            y: wp.y,
            z: 0,
            vx: 0,
            vy: 0,
            angle: 0,
            health: 95,
            maxHealth: 95,
            color: '#1e293b',
            accentColor: '#eab308',
            state: 'wander',
            stateTimer: 99,
            fireCooldown: 0,
            walkPhase: Math.random() * 6,
            patrolIndex: 1,
            indoorPauseTimer: routeIdx,
          });
        }
      }
    }

    // 3b. Interactive Party Tailgaters, Cornhole Players & Eatery Patrons (live NpcEntity crowds!)
    if (!npcs.some((n) => n.id.startsWith('lamparty_'))) {
      const jerseyPalettes: Array<[string, string]> = [
        ['#15803d', '#facc15'],
        ['#166534', '#fde047'],
        ['#eab308', '#14532d'],
        ['#14532d', '#f8fafc'],
        ['#ca8a04', '#166534'],
      ];
      let seedCounter = 0;
      const addPartyFan = (
        x: number,
        y: number,
        facingAngle: number,
        style: NpcEntity['tailgateStyle'],
        hasCheesehead: boolean,
      ): void => {
        const safe = city.resolveCircleCollision(x, y, 10);
        const [color, accentColor] = jerseyPalettes[seedCounter % jerseyPalettes.length];
        seedCounter += 1;
        npcs.push({
          id: `lamparty_${this.nextId++}`,
          role: 'civilian',
          tailgateRole: 'pack',
          tailgateStyle: style,
          hasCheesehead,
          districtTheme: 'lambeau_north',
          x: safe.x,
          y: safe.y,
          z: 0,
          vx: 0,
          vy: 0,
          angle: facingAngle,
          partyAnchorX: safe.x,
          partyAnchorY: safe.y,
          partyFacingAngle: facingAngle,
          health: 50,
          maxHealth: 50,
          color,
          accentColor,
          state: 'wander',
          stateTimer: 4 + (seedCounter % 5),
          fireCooldown: 0,
          walkPhase: seedCounter * 1.37,
          tossCooldown: 2 + (seedCounter % 4),
        });
      };

      // All 30 tailgate party clusters (varying sizes, drunks, speaker dancers & cheeseheads)
      LAMBEAU_TAILGATE_PARTIES.forEach((pt, pIdx) => {
        const total = pt.fanCount;
        for (let f = 0; f < total; f++) {
          const theta = (f / total) * Math.PI * 2 + pIdx * 0.45;
          const rad =
            pt.size === 'large'
              ? 42 + (f % 3) * 7
              : pt.size === 'medium'
                ? 38 + (f % 2) * 7
                : 34 + (f % 2) * 6;
          const fx = pt.x + Math.cos(theta) * rad;
          const fz = pt.z + Math.sin(theta) * rad;
          const facingAngle = Math.atan2(pt.z - fz, pt.x - fx);
          const style: NpcEntity['tailgateStyle'] =
            f < pt.drunkCount
              ? 'drunk'
              : pt.hasSpeaker && f === total - 1
                ? 'dance'
                : f % 3 === 0
                  ? 'cheer'
                  : 'drink';
          const hasCheesehead =
            (f + pIdx) / Math.max(1, total) < pt.cheeseheadRatio || f % 4 === 1;
          addPartyFan(fx, fz, facingAngle, style, hasCheesehead);
        }
      });

      // Cornhole players stationed behind the 4 birch cornhole boards
      LAMBEAU_CORNHOLE_COURTS.forEach(([cx, cz], cIdx) => {
        for (const side of [-1, 1]) {
          addPartyFan(
            cx + side * 40,
            cz,
            side < 0 ? 0 : Math.PI,
            'toss',
            cIdx % 2 === 0 && side > 0,
          );
        }
      });

      // Eatery pavilion queues & picnic table diners at Gordy's and Titletown Curds & Brats
      for (const pavCx of [1120 + LAMBEAU_OFFSET_X, 3680 + LAMBEAU_OFFSET_X]) {
        const boothZ = 1224 + LAMBEAU_OFFSET_Y;
        const queueOffsets: Array<[number, number]> = [
          [-55, 21],
          [-65, 29],
          [-74, 37],
          [-83, 45],
        ];
        queueOffsets.forEach(([qx, qz], qi) => {
          addPartyFan(
            pavCx + qx,
            boothZ + qz,
            Math.atan2(-20, 40),
            qi % 2 === 0 ? 'cheer' : 'drink',
            qi === 1,
          );
        });
        addPartyFan(pavCx + 62, boothZ + 38, -Math.PI / 2, 'drink', true);
        addPartyFan(pavCx + 96, boothZ + 14, Math.PI / 2, 'drink', false);
        addPartyFan(pavCx + 96, boothZ + 38, -Math.PI / 2, 'cheer', true);
      }
    }

    if (dt <= 0) return;

    // 4. Advance patrolling Security officers at 0★, keep Bears clustered & Scalpers pacing
    for (const npc of npcs) {
      if (npc.tossCooldown && npc.tossCooldown > 0) {
        npc.tossCooldown = Math.max(0, npc.tossCooldown - dt);
      }
      if (npc.tailgateRole === 'bears' && npc.state === 'wander') {
        const anchor = bearsAnchors[(npc.patrolIndex ?? 0) % bearsAnchors.length];
        if (dist(npc.x, npc.y, anchor.x, anchor.y) > 190) {
          npc.angle = Math.atan2(anchor.y - npc.y, anchor.x - npc.x);
          npc.stateTimer = 1.4;
        }
      } else if (npc.tailgateRole === 'scalper' && npc.state === 'wander') {
        const sp = scalperSpots[(npc.patrolIndex ?? 0) % scalperSpots.length];
        if (dist(npc.x, npc.y, sp.x, sp.y) > 140) {
          npc.angle = Math.atan2(sp.y - npc.y, sp.x - npc.x);
          npc.stateTimer = 1.1;
        }
      } else if (
        npc.role === 'officer' &&
        npc.tailgateRole === 'security' &&
        wantedStars === 0 &&
        npc.state === 'wander' &&
        !(npc.fallTimer && npc.fallTimer > 0)
      ) {
        const routeIdx = Math.floor(npc.indoorPauseTimer ?? 0) % LAMBEAU_SECURITY_PATROL_ROUTES.length;
        const route = LAMBEAU_SECURITY_PATROL_ROUTES[routeIdx];
        const wpIdx = (npc.patrolIndex ?? 0) % route.length;
        const target = route[wpIdx];
        const dx = target.x - npc.x;
        const dy = target.y - npc.y;
        const d = Math.hypot(dx, dy);
        if (d < 22) {
          npc.patrolIndex = (wpIdx + 1) % route.length;
        } else {
          const spd = 46;
          npc.angle = Math.atan2(dy, dx);
          npc.vx = (dx / d) * spd;
          npc.vy = (dy / d) * spd;
          const res = city.resolveCircleCollision(npc.x + npc.vx * dt, npc.y + npc.vy * dt, 11);
          npc.x = res.x;
          npc.y = res.y;
          npc.walkPhase += spd * dt * 0.08;
        }
      }
    }

    // 5. Harmless non-violent rivalry tosses whenever a calm Bears fan & Pack fan bump close!
    const bearsList = npcs.filter(
      (n) =>
        n.tailgateRole === 'bears' &&
        n.state === 'wander' &&
        !n.panicking &&
        n.health > 0 &&
        !(n.tossCooldown && n.tossCooldown > 0),
    );
    const packList = npcs.filter(
      (n) =>
        n.tailgateRole === 'pack' &&
        n.state === 'wander' &&
        !n.panicking &&
        n.health > 0 &&
        !(n.tossCooldown && n.tossCooldown > 0),
    );
    for (const bf of bearsList) {
      const pf = packList.find((p) => distSq(bf.x, bf.y, p.x, p.y) <= 120 * 120);
      if (!pf) continue;
      bf.tossCooldown = 14 + Math.random() * 10;
      pf.tossCooldown = 14 + Math.random() * 10;
      bf.angle = Math.atan2(pf.y - bf.y, pf.x - bf.x);
      pf.angle = Math.atan2(bf.y - pf.y, bf.x - pf.x);
      const tossBack = Math.random() < 0.5;
      events.push({
        type: 'tailgate_toss',
        fromX: tossBack ? bf.x : pf.x,
        fromY: tossBack ? bf.y : pf.y,
        toX: tossBack ? pf.x : bf.x,
        toY: tossBack ? pf.y : bf.y,
        color: isSnowing ? '#f8fafc' : '#fde68a',
      });
      if (this.rivalryToastCooldown <= 0 && dist(focusX, focusY, bf.x, bf.y) < 420) {
        this.rivalryToastCooldown = 18;
        events.push({
          type: 'toast',
          text: isSnowing
            ? '❄️ PACKERS vs BEARS: Tailgaters are playfully pelting each other with snowballs!'
            : '🏈 TAILGATE RIVALRY: Bears & Packers fans are tossing peanuts across the lot!',
          tone: 'neon',
        });
      }
    }
  }

  /**
   * Coordinates deterministic one-vehicle-at-a-time intersection right-of-way so perpendicular NPC
   * cars never enter simultaneously or deadlock staring at each other inside a junction.
   */
  private updateIntersectionHolders(city: CityMap, vehicles: VehicleEntity[], simTime: number): void {
    const relevantNodes = new Map<string, RoadIntersection>();
    for (const v of vehicles) {
      if (v.driver !== 'traffic' || v.wrecked || v.sinking) continue;
      if (v.targetNodeId) {
        const n = city.getIntersection(v.targetNodeId);
        if (n) relevantNodes.set(n.id, n);
      }
      if (v.prevNodeId) {
        const p = city.getIntersection(v.prevNodeId);
        if (p) relevantNodes.set(p.id, p);
      }
    }

    // Clear stale or vacated holders
    for (const [nodeId, vehId] of this.intersectionHolder) {
      const node = relevantNodes.get(nodeId);
      const holder = vehicles.find((v) => v.id === vehId);
      if (!node || !holder || holder.driver !== 'traffic' || holder.wrecked || holder.sinking) {
        this.intersectionHolder.delete(nodeId);
        continue;
      }
      const resZone = isResidentialDistrict(node.district);
      const releaseR = (resZone ? 146 : 164) + 18;
      const inAssociation = holder.targetNodeId === nodeId || holder.prevNodeId === nodeId;
      const d = dist(holder.x, holder.y, node.x, node.y);
      if (!inAssociation || d > releaseR || ((holder.stuckTimer ?? 0) > 6.5 && d > 82)) {
        this.intersectionHolder.delete(nodeId);
        continue;
      }
      if (node.control === 'traffic_light' && holder.targetNodeId === nodeId && d > (resZone ? 78 : 96)) {
        const sig = city.getTrafficLightState(node, simTime);
        const isNS = Math.abs(Math.sin(holder.angle)) > Math.abs(Math.cos(holder.angle));
        const light = isNS ? sig.ns : sig.ew;
        if (light === 'red') {
          this.intersectionHolder.delete(nodeId);
        }
      }
    }

    const isNoseBlocked = (cand: VehicleEntity): boolean => {
      const fx = Math.cos(cand.angle);
      const fy = Math.sin(cand.angle);
      for (const other of vehicles) {
        if (other.id === cand.id || other.sinking || isBoatVehicle(other.kind) || other.airborne) continue;
        const dx = other.x - cand.x;
        const dy = other.y - cand.y;
        const fwd = dx * fx + dy * fy;
        const side = Math.abs(-dx * fy + dy * fx);
        if (fwd > 2 && fwd < 96 && side < 34) return true;
      }
      return false;
    };

    // Elect exactly one priority vehicle whenever an active intersection has no current holder
    for (const [nodeId, node] of relevantNodes) {
      if (this.intersectionHolder.has(nodeId)) continue;
      const resZone = isResidentialDistrict(node.district);
      const stopInner = resZone ? 78 : 96;
      const stopOuter = stopInner + 68;

      let best: VehicleEntity | null = null;
      let bestScore = -Infinity;

      for (const cand of vehicles) {
        if (cand.driver !== 'traffic' || cand.wrecked || cand.sinking) continue;
        if (cand.targetNodeId !== nodeId && cand.prevNodeId !== nodeId) continue;
        const d = dist(cand.x, cand.y, node.x, node.y);
        if (d > stopOuter + 12) continue;

        const insideBox = d < stopInner + 12 || cand.prevNodeId === nodeId;
        if (node.control === 'traffic_light' && !insideBox) {
          const sig = city.getTrafficLightState(node, simTime);
          const isNS = Math.abs(Math.sin(cand.angle)) > Math.abs(Math.cos(cand.angle));
          const light = isNS ? sig.ns : sig.ew;
          if (light === 'red' || (light === 'yellow' && d > 118)) continue;
        }

        const clearAhead = !isNoseBlocked(cand);
        let score = 0;
        if (insideBox) {
          // Cars already inside the junction clear first (clear-nose ahead gets priority)
          score = 10000 + (clearAhead ? 2000 : 0) + (cand.prevNodeId === nodeId ? d * 2 : stopOuter - d);
        } else {
          score = (clearAhead ? 1000 : 0) + (cand.stopSignTimer ?? 0) * 120 + (stopOuter - d);
        }

        if (score > bestScore || (score === bestScore && best && cand.id < best.id)) {
          best = cand;
          bestScore = score;
        }
      }

      if (best) {
        this.intersectionHolder.set(nodeId, best.id);
      }
    }
  }

  private stepTrafficVehicle(
    v: VehicleEntity,
    city: CityMap,
    vehicles: VehicleEntity[],
    playerX: number,
    playerY: number,
    dt: number,
    events: WorldEvent[],
    simTime: number,
  ): void {
    let targetNode = v.targetNodeId ? city.getIntersection(v.targetNodeId) : undefined;
    if (!targetNode) {
      targetNode = city.findNearestIntersection(v.x, v.y);
      v.targetNodeId = targetNode.id;
    }

    const prevNode = v.prevNodeId ? city.getIntersection(v.prevNodeId) : undefined;
    let tx = targetNode.x;
    let ty = targetNode.y;
    let endX = targetNode.x;
    let endY = targetNode.y;

    // Continuous right-hand lane centerline guidance (projects onto segment + 105u lookahead so cars hug their lane!)
    if (prevNode) {
      const sdx = targetNode.x - prevNode.x;
      const sdy = targetNode.y - prevNode.y;
      const segLen = Math.hypot(sdx, sdy) || 1;
      const ux = sdx / segLen;
      const uy = sdy / segLen;
      // Right-hand lane normal (simulation +X right, +Y down -> right of travel is (-uy, ux))
      const laneOff = isResidentialDistrict(targetNode.district) ? 21 : 28;
      const rx = -uy * laneOff;
      const ry = ux * laneOff;

      endX = targetNode.x + rx;
      endY = targetNode.y + ry;

      const proj = clamp((v.x - (prevNode.x + rx)) * ux + (v.y - (prevNode.y + ry)) * uy, 0, segLen);
      const look = Math.min(segLen, proj + 105);
      tx = prevNode.x + rx + ux * look;
      ty = prevNode.y + ry + uy * look;
    }

    const distToIntersection = dist(v.x, v.y, targetNode.x, targetNode.y);
    if (dist(v.x, v.y, endX, endY) < 62) {
      if (v.corridorDir !== undefined) {
        const match = /^g_(\d+)_7$/.exec(targetNode.id);
        const curXi = match ? Number(match[1]) : -1;
        const nextXi = curXi + v.corridorDir;
        if (curXi >= 0 && nextXi >= 0 && nextXi <= 8) {
          v.prevNodeId = targetNode.id;
          v.targetNodeId = `g_${nextXi}_7`;
          v.stopSignTimer = 0;
        }
      } else {
        const choices = targetNode.neighbors.filter((id) => id !== v.prevNodeId);
        const pool = choices.length > 0 ? choices : targetNode.neighbors;
        const clearChoices = pool.filter((nid) => {
          const nextN = city.getIntersection(nid);
          if (!nextN) return true;
          const dirA = Math.atan2(nextN.y - targetNode.y, nextN.x - targetNode.x);
          const cx = Math.cos(dirA);
          const cy = Math.sin(dirA);
          return !vehicles.some((ov) => {
            if (ov.id === v.id || ov.sinking) return false;
            const ox = ov.x - v.x;
            const oy = ov.y - v.y;
            const ofwd = ox * cx + oy * cy;
            const oside = Math.abs(-ox * cy + oy * cx);
            return ofwd > 0 && ofwd < 88 && oside < 30;
          });
        });
        const pickPool = clearChoices.length > 0 ? clearChoices : pool;
        v.prevNodeId = targetNode.id;
        v.targetNodeId = pickPool[Math.floor(Math.random() * pickPool.length)] ?? targetNode.id;
        v.stopSignTimer = 0;
      }
    }

    const desiredAngle = Math.atan2(ty - v.y, tx - v.x);
    const diff = angleDiff(v.angle, desiredAngle);
    let steer = clamp(diff * 2.4, -1, 1);

    const fx = Math.cos(v.angle);
    const fy = Math.sin(v.angle);
    const forwardVel = v.vx * fx + v.vy * fy;

    // 1. Traffic Light & 1-at-a-Time Intersection Right-of-Way Obedience
    let signalHold = false;
    let isRedLightHold = false;
    let holdingForPriority = false;
    let approachSlowdown = false;
    const approachDx = prevNode ? Math.abs(targetNode.x - prevNode.x) : Math.abs(fx);
    const approachDy = prevNode ? Math.abs(targetNode.y - prevNode.y) : Math.abs(fy);
    const isNS = approachDy > approachDx;
    const stopInner = isResidentialDistrict(targetNode.district) ? 78 : 96;
    const stopOuter = stopInner + 68;
    const activeHolderId =
      this.intersectionHolder.get(targetNode.id) ??
      (prevNode ? this.intersectionHolder.get(prevNode.id) : undefined);
    const hasIntersectionPriority = activeHolderId === v.id;
    const holderVeh = activeHolderId ? vehicles.find((ov) => ov.id === activeHolderId) : undefined;
    const holderIsPerp = Boolean(
      holderVeh &&
        holderVeh.id !== v.id &&
        Math.abs(fx * Math.cos(holderVeh.angle) + fy * Math.sin(holderVeh.angle)) < 0.58,
    );
    const nearJunction =
      distToIntersection < stopOuter ||
      (prevNode !== undefined && dist(v.x, v.y, prevNode.x, prevNode.y) < stopOuter);

    if (holderIsPerp && nearJunction) {
      signalHold = true;
      holdingForPriority = true;
    }

    if (targetNode.control === 'traffic_light') {
      if (distToIntersection > 96 && distToIntersection < 210) {
        const sig = city.getTrafficLightState(targetNode, simTime);
        const myLight = isNS ? sig.ns : sig.ew;
        if (myLight === 'red' || (myLight === 'yellow' && distToIntersection > 118)) {
          if (distToIntersection < 168) {
            signalHold = true;
            isRedLightHold = true;
          } else {
            approachSlowdown = true;
          }
        } else if (distToIntersection < stopOuter) {
          // Even on green: wait cleanly behind the crosswalk until any perpendicular car clears the box
          const crossBlockingBox = vehicles.some((other) => {
            if (other.id === v.id || other.sinking) return false;
            const od = dist(other.x, other.y, targetNode.x, targetNode.y);
            if (od >= stopInner + 14) return false;
            const dot = Math.abs(fx * Math.cos(other.angle) + fy * Math.sin(other.angle));
            return dot < 0.52;
          });
          if (crossBlockingBox && !hasIntersectionPriority) {
            signalHold = true;
            holdingForPriority = true;
          }
        }
      }
    } else if (
      targetNode.control === 'stop_sign' &&
      v.lastClearedStopId !== targetNode.id
    ) {
      if (distToIntersection >= stopOuter && distToIntersection < stopOuter + 45) {
        approachSlowdown = true;
      } else if (distToIntersection > stopInner && distToIntersection < stopOuter) {
        let boxOccupied = false;
        let yieldToPriority = Boolean(activeHolderId && activeHolderId !== v.id);
        const myWait = v.stopSignTimer ?? 0;

        for (const other of vehicles) {
          if (other.id === v.id || other.sinking || other.airborne) continue;
          const od = dist(other.x, other.y, targetNode.x, targetNode.y);
          if (od < stopInner + 8) {
            boxOccupied = true;
            break;
          }

          if (other.driver === 'traffic') {
            const otherHeadingDot = Math.abs(
              fx * Math.cos(other.angle) + fy * Math.sin(other.angle),
            );
            if (otherHeadingDot < 0.58) {
              if (
                other.lastClearedStopId === targetNode.id &&
                other.targetNodeId === targetNode.id &&
                od < stopOuter
              ) {
                boxOccupied = true;
                break;
              }
              if (od >= stopInner - 4 && od < stopOuter + 12) {
                const otherWait = other.stopSignTimer ?? 0;
                if (
                  otherWait > myWait + 0.08 ||
                  (Math.abs(otherWait - myWait) <= 0.08 && other.id < v.id)
                ) {
                  yieldToPriority = true;
                }
              }
            }
          }
        }

        if (v.speed < 24) {
          v.stopSignTimer = (v.stopSignTimer ?? 0) + dt;
        }
        if ((v.stopSignTimer ?? 0) < 0.85 || boxOccupied || yieldToPriority) {
          signalHold = true;
          if (boxOccupied || yieldToPriority) holdingForPriority = true;
        } else if (!activeHolderId || hasIntersectionPriority) {
          v.lastClearedStopId = targetNode.id;
          v.stopSignTimer = 0;
        } else {
          signalHold = true;
          holdingForPriority = true;
        }
      }
    }

    // Halt smoothly behind lowered drawbridge warning gates until the river barge clears
    if (city.drawbridgeGatesDown) {
      for (let i = 0; i < city.bridges.length; i++) {
        const br = city.bridges[i];
        if (!br.isDrawbridge) continue;
        if (br.h >= br.w) {
          const halfSpan = br.h * 0.5;
          if (Math.abs(v.x - br.x) < br.w * 0.5) {
            const onNorthApproach = v.y >= br.y - halfSpan - 220 && v.y <= br.y - halfSpan - 18 && fy > 0.35;
            const onSouthApproach = v.y <= br.y + halfSpan + 220 && v.y >= br.y + halfSpan + 18 && fy < -0.35;
            if (onNorthApproach || onSouthApproach) {
              signalHold = true;
              isRedLightHold = true;
              break;
            }
          }
        }
      }
    }

    // 2. Queue-aware following distance & cross-traffic yield (prevents rear-ends & T-bone jams!)
    let queuedBehindTraffic = false;
    let headOnBlocked = false;
    let blockedByObstacle = false;
    let closestAheadDist = 999;

    for (const other of vehicles) {
      if (other.id === v.id || other.sinking || other.airborne) continue;
      const dx = other.x - v.x;
      const dy = other.y - v.y;
      const fwd = dx * fx + dy * fy;
      if (fwd <= 8 || fwd > 170) continue;

      const sideSigned = -dx * fy + dy * fx;
      const side = Math.abs(sideSigned);
      const headingDot = fx * Math.cos(other.angle) + fy * Math.sin(other.angle);

      if (headingDot < -0.45) {
        // Oncoming vehicle: only block if genuinely nose-to-nose inside our lane (< 18u lateral)
        if (side < 18 && fwd < 88) {
          headOnBlocked = true;
          break;
        }
      } else if (Math.abs(headingDot) < 0.48) {
        // Yield strictly by intersection right-of-way so one car clears while the other waits still
        const otherIsHolder = activeHolderId === other.id;
        if (otherIsHolder || (!hasIntersectionPriority && (other.speed > 18 || other.id < v.id) && side < 48 && fwd < 126)) {
          if (side < 48 && fwd < 126) {
            queuedBehindTraffic = true;
            holdingForPriority = true;
            closestAheadDist = Math.min(closestAheadDist, fwd);
          }
        } else if (hasIntersectionPriority) {
          // Priority holder keeps driving out unless directly center-nose blocked (< 38u)
          if (side < 16 && fwd < 38) {
            blockedByObstacle = true;
          }
        } else if (side < 46 && fwd < 118 && other.speed > 18) {
          queuedBehindTraffic = true;
          holdingForPriority = true;
          closestAheadDist = Math.min(closestAheadDist, fwd);
        } else if (side < 42 && fwd < 88) {
          blockedByObstacle = true;
        }
      } else if (side < 25) {
        // Same-direction vehicle ahead in our lane: follow smoothly & wait patiently in queue!
        closestAheadDist = Math.min(closestAheadDist, fwd);
        if (fwd < 104) {
          if (other.driver === 'traffic' || other.driver === 'police' || other.driver === 'player') {
            queuedBehindTraffic = true;
          } else {
            blockedByObstacle = true;
          }
        } else if (fwd < 162) {
          approachSlowdown = true;
        }
      }
    }

    // Brake cleanly when Jon Jon steps into the lane on foot (lets him stop & hijack cars!)
    {
      const dx = playerX - v.x;
      const dy = playerY - v.y;
      const fwd = dx * fx + dy * fy;
      const side = Math.abs(-dx * fy + dy * fx);
      if (fwd > 8 && fwd < 96 && side < 26) queuedBehindTraffic = true;
    }

    // Self-healing deadlock clock (never counts while holding legally at a red light or yielding priority)
    if (v.speed < 14 && !isRedLightHold && !holdingForPriority) {
      v.stuckTimer = (v.stuckTimer ?? 0) + dt;
    } else if (v.speed >= 18 || isRedLightHold || holdingForPriority) {
      v.stuckTimer = 0;
    }

    const cruiseSpeed = isResidentialDistrict(targetNode.district) ? 102 : 150;
    let throttle = 0;
    let handbrake = false;

    if ((v.stuckTimer ?? 0) > 3.6 && (blockedByObstacle || distToIntersection < stopInner + 8)) {
      if ((v.stuckTimer ?? 0) % 2.4 < 0.85) {
        throttle = -0.55;
        steer = -0.8;
      } else {
        steer = 0.75;
        throttle = 0.42;
      }
    } else if (headOnBlocked) {
      // Only actual nose-to-nose oncoming locks gently steer right around each other
      steer = 0.92;
      throttle = 0.68;
      if (v.speed < 28) {
        v.angle += 1.35 * dt;
      }
    } else if (signalHold || queuedBehindTraffic) {
      // Smooth disciplined stop in-lane — NEVER swerve off the road into houses or fences!
      steer = clamp(diff * 1.4, -0.45, 0.45);
      throttle = forwardVel > 6 ? -1.0 : 0;
      handbrake = forwardVel > 3 || closestAheadDist < 85;
    } else if (blockedByObstacle && (v.stuckTimer ?? 0) > 2.2) {
      // Carefully creep around a parked/wrecked car blocking the lane
      steer = 0.65;
      throttle = 0.45;
      if ((v.stuckTimer ?? 0) > 5.0) {
        const alt = targetNode.neighbors.find((id) => id !== v.targetNodeId);
        if (alt) v.targetNodeId = alt;
        v.stuckTimer = 0;
      }
    } else if (blockedByObstacle) {
      throttle = forwardVel > 8 ? -1.0 : 0;
      handbrake = forwardVel > 5;
    } else if (approachSlowdown) {
      // Gentle coasting deceleration approaching a red light or slower lead car
      throttle = forwardVel > 52 ? -0.45 : 0.12;
    } else {
      const turnTargetSpeed = Math.abs(diff) > 0.45 ? cruiseSpeed * 0.58 : cruiseSpeed;
      throttle = forwardVel < turnTargetSpeed ? 0.52 : 0.04;
      if (Math.abs(diff) > 0.72 && v.speed > 85) throttle = -0.25;
    }

    stepVehiclePhysics(
      v,
      { throttle, steer, handbrake, boost: false },
      city,
      dt,
      events,
    );
  }

  private stepCivilian(
    npc: NpcEntity,
    city: CityMap,
    vehicles: VehicleEntity[],
    playerX: number,
    playerY: number,
    dt: number,
    isRaining = false,
  ): void {
    // Frozen in place while grappling face-to-face with Jon Jon at a car door
    if (npc.grappling) return;

    // Tumbling/fallen on the pavement (just yanked from a car or bailed under gunfire!)
    if (npc.fallTimer && npc.fallTimer > 0) {
      npc.fallTimer = Math.max(0, npc.fallTimer - dt);
      npc.vx *= Math.exp(-5.5 * dt);
      npc.vy *= Math.exp(-5.5 * dt);
      npc.x += npc.vx * dt;
      npc.y += npc.vy * dt;
      const res = city.resolveCircleCollision(npc.x, npc.y, 10);
      npc.x = res.x;
      npc.y = res.y;
      return;
    }

    if (npc.state === 'stunned') {
      npc.stateTimer -= dt;
      if (npc.stateTimer <= 0) {
        npc.state = 'flee';
        npc.panicking = true;
        npc.stateTimer = 3.5;
      }
      return;
    }

    npc.stateTimer -= dt;

    // Provoked civilian fighting back bare-handed: pursues Jon Jon on foot!
    if (npc.state === 'attack') {
      const d = dist(npc.x, npc.y, playerX, playerY);
      if (d > 420 || npc.stateTimer <= 0) {
        npc.state = 'wander';
        npc.panicking = false;
        npc.stateTimer = 3.0;
      } else {
        npc.angle = Math.atan2(playerY - npc.y, playerX - npc.x);
        const speed = d > 26 ? 105 : 0;
        npc.vx = Math.cos(npc.angle) * speed;
        npc.vy = Math.sin(npc.angle) * speed;
        npc.x += npc.vx * dt;
        npc.y += npc.vy * dt;
        const res = city.resolveCircleCollision(npc.x, npc.y, 10);
        npc.x = res.x;
        npc.y = res.y;
        npc.walkPhase += (speed > 0 ? speed : 60) * dt * 0.08;
        return;
      }
    }

    for (const v of vehicles) {
      if (v.speed < 45 || v.sinking || isBoatVehicle(v.kind) || Math.abs(npc.z - v.z) > 16) continue;
      const d = dist(npc.x, npc.y, v.x, v.y);
      if (d < 95) {
        npc.state = 'flee';
        npc.panicking = true;
        npc.stateTimer = 3.5;
        npc.angle = Math.atan2(npc.y - v.y, npc.x - v.x);
        break;
      }
    }

    if (
      npc.isFisherman &&
      npc.state === 'wander' &&
      !npc.panicking &&
      !(npc.fallTimer && npc.fallTimer > 0) &&
      !npc.robbed
    ) {
      npc.vx = 0;
      npc.vy = 0;
      npc.walkPhase += dt * 1.4;
      return;
    }

    if (
      npc.partyAnchorX !== undefined &&
      npc.state === 'wander' &&
      !npc.panicking &&
      !(npc.fallTimer && npc.fallTimer > 0) &&
      !npc.robbed
    ) {
      for (const v of vehicles) {
        if (v.speed >= 65 || v.sinking || Math.abs(npc.z - v.z) > 16) continue;
        const r = 10 + getVehicleCollisionRadius(v);
        const dx = npc.x - v.x;
        const dy = npc.y - v.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r && d2 > 1e-5) {
          const d = Math.sqrt(d2);
          npc.x += (dx / d) * (r - d);
          npc.y += (dy / d) * (r - d);
        }
      }
      npc.vx = 0;
      npc.vy = 0;
      npc.angle = npc.partyFacingAngle ?? npc.angle;
      npc.walkPhase += dt * 2.2;
      return;
    }

    const onBeachInRain = isRaining && npc.x >= city.boardwalkStartX - 10;
    if (
      onBeachInRain &&
      npc.state === 'wander' &&
      (npc.stateTimer <= 0 || Math.cos(npc.angle) > 0.05)
    ) {
      // Rain clears the boardwalk & beach: pedestrians head inland west toward cover
      const sideBias = npc.id.length % 2 === 0 ? 0.16 : -0.16;
      npc.angle = Math.PI + sideBias;
      npc.stateTimer = 0.6;
    } else if (npc.stateTimer <= 0) {
      npc.state = 'wander';
      npc.panicking = false;
      npc.stateTimer = 2.5 + Math.random() * 4;
      const cardinals = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
      npc.angle = cardinals[Math.floor(Math.random() * cardinals.length)] + (Math.random() - 0.5) * 0.45;
    }

    // Calmer normal walk; during rain, umbrella carriers stroll while non-umbrella peds hurry indoors/inland
    const speed =
      npc.state === 'flee'
        ? 124
        : onBeachInRain
          ? 118
          : isRaining
            ? npc.hasUmbrella
              ? 36
              : 58
            : 34;
    npc.vx = Math.cos(npc.angle) * speed;
    npc.vy = Math.sin(npc.angle) * speed;

    const nextX = npc.x + npc.vx * dt;
    const nextY = npc.y + npc.vy * dt;

    // Wandering civilians stay off roads, out of deep water, and off the beach when raining
    // Daytime dockworkers patrol strictly inside Marina Bay port yards
    const waterNext = city.getWaterInfoAt(nextX, nextY);
    if (
      (npc.state === 'wander' && city.isOnRoad(nextX, nextY) && !onBeachInRain) ||
      waterNext.inWater ||
      (npc.isDockWorker && npc.state === 'wander' && city.getDistrictAt(nextX, nextY) !== 'marina_bay') ||
      (isRaining && npc.state === 'wander' && !onBeachInRain && nextX >= city.boardwalkStartX - 10)
    ) {
      npc.angle = isRaining && nextX >= city.boardwalkStartX - 10 ? Math.PI : npc.angle + Math.PI * 0.75;
      npc.stateTimer = 1.5;
    } else {
      npc.x = nextX;
      npc.y = nextY;
    }

    const res = city.resolveCircleCollision(npc.x, npc.y, 10);
    if (res.collided) {
      npc.x = res.x;
      npc.y = res.y;
      if (onBeachInRain) {
        npc.angle =
          npc.id.charCodeAt(npc.id.length - 1) % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
        npc.stateTimer = 1.35;
      } else {
        npc.angle += Math.PI * 0.65;
      }
    }

    for (const v of vehicles) {
      if (v.speed >= 65 || v.sinking || Math.abs(npc.z - v.z) > 16) continue;
      const r = 10 + getVehicleCollisionRadius(v);
      const dx = npc.x - v.x;
      const dy = npc.y - v.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < r * r && d2 > 1e-5) {
        const d = Math.sqrt(d2);
        npc.x += (dx / d) * (r - d);
        npc.y += (dy / d) * (r - d);
      }
    }

    npc.walkPhase += speed * dt * 0.08;
  }

  /**
   * Maintains up to 6 active safety-vest dockworkers around Marina Bay container yards during
   * working hours (06:00–19:00), and sends off-shift crew home overnight.
   */
  private stepDockWorkers(
    city: CityMap,
    npcs: NpcEntity[],
    focusX: number,
    focusY: number,
    timeOfDay: number,
  ): void {
    if (city.cityId !== 'leonida_bay') return;
    const h = ((timeOfDay % 24) + 24) % 24;
    const isWorkingHours = h >= 6 && h < 19;
    this.lastDockWorkShift = isWorkingHours;

    if (!isWorkingHours) {
      let keptWatchman = false;
      for (let i = npcs.length - 1; i >= 0; i--) {
        const n = npcs[i];
        if (!n.isDockWorker || n.isIndoor) continue;
        const d = dist(focusX, focusY, n.x, n.y);
        if (d > 500 || keptWatchman) {
          npcs.splice(i, 1);
        } else {
          keptWatchman = true;
        }
      }
      return;
    }

    const activeWorkers = npcs.filter((n) => n.isDockWorker && !n.isIndoor && n.health > 0);
    if (activeWorkers.length >= 6) return;

    const portAnchors = city.props.filter((p) => p.kind === 'container' || p.kind === 'crane');
    if (portAnchors.length === 0) return;

    const offsets: Array<[number, number]> = [
      [-60, 0],
      [60, 0],
      [0, 34],
      [0, -34],
    ];
    let needed = 6 - activeWorkers.length;
    for (let attempt = 0; attempt < portAnchors.length * 4 && needed > 0; attempt++) {
      const anchor = portAnchors[(attempt + Math.floor(Math.random() * portAnchors.length)) % portAnchors.length];
      const [ox, oy] = offsets[attempt % offsets.length];
      const sx = anchor.x + ox;
      const sy = anchor.y + oy;
      if (city.getDistrictAt(sx, sy) !== 'marina_bay') continue;
      if (city.isOnRoad(sx, sy)) continue;
      if (city.getWaterInfoAt(sx, sy).inWater) continue;
      if (city.resolveCircleCollision(sx, sy, 14).collided) continue;
      if (npcs.some((n) => n.isDockWorker && distSq(n.x, n.y, sx, sy) < 60 * 60)) continue;

      const highVisLime = (activeWorkers.length + attempt) % 2 === 0;
      const vestColor = highVisLime ? '#c6ff00' : '#ff6b00';
      const shirtAccent = highVisLime ? '#0f172a' : '#facc15';

      npcs.push({
        id: `dockworker_${this.nextId++}`,
        role: 'civilian',
        isDockWorker: true,
        districtTheme: 'marina_bay',
        x: sx,
        y: sy,
        z: 0,
        vx: 0,
        vy: 0,
        angle: Math.random() * Math.PI * 2,
        health: 55,
        maxHealth: 55,
        color: vestColor,
        accentColor: shirtAccent,
        state: 'wander',
        stateTimer: 2.2 + Math.random() * 3.5,
        fireCooldown: 0,
        walkPhase: Math.random() * 10,
        hasUmbrella: false,
      });
      needed -= 1;
    }
  }

  /** Keeps a flyable airplane tied down at each empty EAA museum apron spot in Oshkosh. */
  private stepEaaPlanes(city: CityMap, vehicles: VehicleEntity[]): void {
    if (city.cityId !== 'oshkosh') return;
    for (const s of EAA_PLANE_SLOTS) {
      const slotTaken = vehicles.some(
        (v) => !v.wrecked && !v.sinking && distSq(v.x, v.y, s.x, s.y) < 150 * 150,
      );
      if (slotTaken) continue;
      const spec = VEHICLE_SPECS[s.kind];
      const plane = this.createVehicle(s.kind, s.x, s.y, s.angle, 'none', spec.palette[0], spec.neonColor);
      if (!vehicles.some((v) => v.id === s.id)) plane.id = s.id;
      plane.isParkedAmbient = false;
      plane.nitro = 0;
      plane.airborne = false;
      plane.pitch = 0;
      plane.roll = 0;
      plane.planeThrottle = 0;
      vehicles.push(plane);
    }
  }

  /** Spawns moored drivable boats in the Oshkosh Marina slips & Menominee Park pier when unoccupied. */
  private stepOshkoshMarinaBoats(city: CityMap, vehicles: VehicleEntity[]): void {
    if (city.cityId !== 'oshkosh') return;

    const slipSpecs: Array<{
      id: string;
      kind: 'lake_runabout' | 'pontoon_boat';
      x: number;
      y: number;
      angle: number;
      color: string;
      neon: string;
    }> = [
      { id: 'osh_boat_runabout_1', kind: 'lake_runabout', x: 7485, y: 4892, angle: Math.PI / 2, color: '#dc2626', neon: '#f8fafc' },
      { id: 'osh_boat_runabout_2', kind: 'lake_runabout', x: 7575, y: 4892, angle: Math.PI / 2, color: '#1e3a8a', neon: '#fef3c7' },
      { id: 'osh_boat_pontoon_1', kind: 'pontoon_boat', x: 7755, y: 4892, angle: Math.PI / 2, color: '#14532d', neon: '#facc15' },
      { id: 'osh_boat_menominee_1', kind: 'lake_runabout', x: 7992, y: 3150, angle: 0, color: '#0f766e', neon: '#f8fafc' },
    ];

    for (const s of slipSpecs) {
      const slipOccupied = vehicles.some(
        (v) => isBoatVehicle(v.kind) && !v.wrecked && distSq(v.x, v.y, s.x, s.y) < 46 * 46,
      );
      if (slipOccupied) continue;

      const idInUse = vehicles.some((v) => v.id === s.id);
      const boat = this.createVehicle(s.kind, s.x, s.y, s.angle, 'none', s.color, s.neon);
      if (!idInUse) boat.id = s.id;
      boat.isParkedAmbient = false;
      vehicles.push(boat);
    }
  }

  /**
   * Maintains daytime/dusk ambient shoreline fishermen with rods & tackle buckets along
   * Menominee Park's Lake Winnebago seawall, the Marina pier, and the Fox River drawbridge banks.
   */
  private stepOshkoshFishermen(
    city: CityMap,
    npcs: NpcEntity[],
    timeOfDay: number,
    isRaining: boolean,
  ): void {
    if (city.cityId !== 'oshkosh') return;
    const h = ((timeOfDay % 24) + 24) % 24;
    const isFishingWindow = h >= 6 && h < 21 && !isRaining;

    if (!isFishingWindow) {
      for (let i = npcs.length - 1; i >= 0; i--) {
        if (npcs[i].isFisherman && !npcs[i].panicking) {
          npcs.splice(i, 1);
        }
      }
      return;
    }

    const spots: Array<{
      id: string;
      x: number;
      y: number;
      angle: number;
      district: DistrictId;
      color: string;
      accent: string;
    }> = [
      { id: 'fisherman_osh_1', x: 7902, y: 1820, angle: 0, district: 'east_lakefront', color: '#14532d', accent: '#d97706' },
      { id: 'fisherman_osh_2', x: 7902, y: 2380, angle: 0, district: 'east_lakefront', color: '#78350f', accent: '#facc15' },
      { id: 'fisherman_osh_3', x: 7902, y: 3120, angle: 0, district: 'east_lakefront', color: '#1e3a8a', accent: '#f8fafc' },
      { id: 'fisherman_osh_4', x: 7902, y: 3860, angle: 0, district: 'east_lakefront', color: '#3f6212', accent: '#fb923c' },
      { id: 'fisherman_osh_5', x: 7902, y: 4420, angle: 0, district: 'east_lakefront', color: '#9a3412', accent: '#fef3c7' },
      { id: 'fisherman_osh_6', x: 7838, y: 4818, angle: 0, district: 'east_lakefront', color: '#334155', accent: '#38bdf8' },
      { id: 'fisherman_osh_7', x: 4875, y: 4100, angle: Math.PI / 2, district: 'downtown_oshkosh', color: '#166534', accent: '#facc15' },
      { id: 'fisherman_osh_8', x: 5165, y: 4330, angle: -Math.PI / 2, district: 'brooklyn', color: '#7c2d12', accent: '#fde68a' },
    ];

    for (let idx = 0; idx < spots.length; idx++) {
      const sp = spots[idx];
      if (npcs.some((n) => n.id === sp.id && !n.isIndoor && n.health > 0)) continue;
      npcs.push({
        id: sp.id,
        role: 'civilian',
        isFisherman: true,
        districtTheme: sp.district,
        x: sp.x,
        y: sp.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: sp.angle,
        health: 55,
        maxHealth: 55,
        color: sp.color,
        accentColor: sp.accent,
        state: 'wander',
        stateTimer: 5 + idx * 0.7,
        fireCooldown: 0,
        walkPhase: idx * 1.1,
        hasUmbrella: false,
      });
    }
  }

  /**
   * Keeps Fox Valley Campus students hanging out on the quad, at the Tri Delt house and outside
   * Weber Hall from 8 AM to 11 PM in dry weather while the player is around campus. They stay
   * put (party anchors) until scared off, and drift back once the player is well away.
   */
  private stepFoxValleyStudents(
    city: CityMap,
    npcs: NpcEntity[],
    focusX: number,
    focusY: number,
    timeOfDay: number,
    isRaining: boolean,
  ): void {
    if (city.cityId !== 'oshkosh') return;
    const campus = FOX_VALLEY_CAMPUS;
    const h = ((timeOfDay % 24) + 24) % 24;
    const playerDist = dist(focusX, focusY, campus.center.x, campus.center.y);
    const active = h >= 8 && h < 23 && !isRaining && playerDist < campus.activeRadius;

    if (!active) {
      for (let i = npcs.length - 1; i >= 0; i--) {
        const n = npcs[i];
        if (!n.campusStyle) continue;
        const calm = !n.panicking && n.state === 'wander';
        if (calm || dist(focusX, focusY, n.x, n.y) > 1400) npcs.splice(i, 1);
      }
      return;
    }

    // School colors: black and gold
    const palettes: Array<[string, string]> = [
      ['#111111', '#facc15'],
      ['#ca8a04', '#111111'],
      ['#1f1f1f', '#eab308'],
      ['#facc15', '#111111'],
    ];
    campus.studentSpots.forEach((sp, idx) => {
      const id = `student_fv_${idx}`;
      const existing = npcs.find((n) => n.id === id);
      if (existing && existing.health > 0) {
        // Wandered off after a scare: walk back on stage once the player is out of sight
        const away = dist(existing.x, existing.y, sp.x, sp.y) > 4;
        if (
          away &&
          !existing.panicking &&
          existing.state === 'wander' &&
          !(existing.fallTimer && existing.fallTimer > 0) &&
          dist(focusX, focusY, existing.x, existing.y) > 700 &&
          dist(focusX, focusY, sp.x, sp.y) > 700
        ) {
          existing.x = sp.x;
          existing.y = sp.y;
          existing.vx = 0;
          existing.vy = 0;
          existing.angle = sp.angle;
        }
        return;
      }
      // Replace a knocked-out student only out of the player's sight
      if (existing) {
        if (dist(focusX, focusY, sp.x, sp.y) < 650) return;
        npcs.splice(npcs.indexOf(existing), 1);
      }
      const [color, accentColor] = palettes[(idx * 3) % palettes.length];
      npcs.push({
        id,
        role: 'civilian',
        campusStyle: sp.style,
        districtTheme: 'fox_riverfront',
        x: sp.x,
        y: sp.y,
        z: 0,
        vx: 0,
        vy: 0,
        angle: sp.angle,
        partyAnchorX: sp.x,
        partyAnchorY: sp.y,
        partyFacingAngle: sp.angle,
        health: 50,
        maxHealth: 50,
        color,
        accentColor,
        state: 'wander',
        stateTimer: 3 + (idx % 5),
        fireCooldown: 0,
        walkPhase: idx * 1.37,
        hasUmbrella: false,
      });
    });
  }
}
