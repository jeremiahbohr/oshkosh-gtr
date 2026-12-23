/**
 * Canonical domain types shared across the headless simulation, renderer, HUD, and persistence.
 *
 * Design invariant (Ousterhout — information hiding):
 * - Coordinates use a right-handed 2.5D/3D world: (x, y) is the ground plane in world units,
 *   and `z` is elevation above street level (negative `z` = submerged below water surface).
 * - Zero DOM, Three.js, Audio, or SQLite imports appear here so `src/engine` stays portable.
 */

export type CityId = 'leonida_bay' | 'oshkosh' | 'lambeau_north';

export type DistrictId =
  | 'palm_heights'
  | 'downtown_neon'
  | 'midtown_commercial'
  | 'ocean_strip'
  | 'marina_bay'
  | 'west_parkway'
  | 'downtown_oshkosh'
  | 'brooklyn'
  | 'athens'
  | 'eaa_grounds'
  | 'lambeau_north'
  | 'east_lakefront'
  | 'west_suburbs'
  | 'south_park'
  | 'fox_riverfront';

export type WeaponId =
  | 'fists'
  | 'stun_baton'
  | 'pulse_pistol'
  | 'scatter_shotgun'
  | 'plasma_smg'
  | 'pulse_carbine'
  | 'frag_grenade'
  | 'emp_launcher';

export type VehicleKind =
  | 'neon_coupe'
  | 'cyber_muscle'
  | 'street_bike'
  | 'cruiser_pd'
  | 'city_cab'
  | 'van_cargo'
  | 'suv_luxury'
  | 'compact_hatch'
  | 'pickup_truck'
  | 'vintage_convertible'
  | 'golf_cart'
  | 'exotic_hyper'
  | 'cyber_truck'
  | 'lake_runabout'
  | 'pontoon_boat'
  | 'plane_high_wing'
  | 'plane_cub'
  | 'plane_warbird'
  | 'plane_biplane'
  | 'plane_sport'
  | 'plane_racer';

export type NpcRole = 'civilian' | 'officer' | 'rogue_drone' | 'cashier' | 'rival';

export type RivalThreatLevel = 'unnoticed' | 'marked' | 'hunted';

export interface CityRivalSpec {
  id: string;
  cityId: CityId;
  name: string;
  shortName: string;
  tagline: string;
  jacketColor: string;
  shirtColor: string;
  accentColor: string;
  turfDistricts: DistrictId[];
  contestedDistricts: DistrictId[];
  markedRep: number;
  huntedRep: number;
  repRewardPerKill: number;
}

export interface CivicProminenceStatus {
  ownedCount: number;
  dailyIncome: number;
  isProminent: boolean;
  label: string;
  color: string;
  nextHint: string;
}

export type MissionId =
  | 'neon_courier'
  | 'boost_the_apex'
  | 'street_blitz'
  | 'market_defense'
  | 'bridge_convoy'
  | 'marina_takedown'
  | 'heat_runner'
  | 'skyline_signal'
  | 'vault_prep_wheels'
  | 'vault_prep_emp'
  | 'vault_circuit';

export type ContactId = 'vex' | 'dj_nova' | 'elena';
export type CampaignAct = 1 | 2 | 3;

export interface ContactSpec {
  id: ContactId;
  name: string;
  role: string;
  district: DistrictId;
  accent: string;
  tagline: string;
  avatarBg: string;
  skin: string;
  hair: string;
  outfit: string;
  shades?: boolean;
}

export interface CampaignMissionSpec {
  id: MissionId;
  cityId?: CityId;
  act: CampaignAct;
  order: number;
  title: string;
  contactId: ContactId;
  minRep: number;
  prereqMissionId?: MissionId;
  rewardCash: number;
  rewardRep: number;
  briefingLines: [string, string];
  handoffWeapon?: WeaponId;
  handoffNote?: string;
}

export interface StreetRepTier {
  tier: number;
  title: string;
  minRep: number;
  accent: string;
  discountPct: number;
  perk: string;
}

export type PoiKind =
  | 'safehouse'
  | 'garage'
  | 'armory'
  | 'grocery'
  | 'market_stall'
  | 'gas_station'
  | 'gas_store_door'
  | 'corner_store_door'
  | 'diner_door'
  | 'boutique_door'
  | 'arcade_door'
  | 'bullseye_door'
  | 'debs_door'
  | 'lecture_hall_door'
  | 'pizza_job'
  | 'parking_garage_door'
  | 'police_hq'
  | 'mission_giver'
  | 'highway_gate'
  | 'cornhole_court'
  | 'tailgate_grill'
  | 'ariens_tubing'
  | 'titletown_skating'
  | 'titletown_slide';

export interface Vec2 {
  x: number;
  y: number;
}

export type BuildingArchetype =
  | 'glass_spire'
  | 'art_deco_hotel'
  | 'stepped_plaza'
  | 'strip_mall'
  | 'brick_loft'
  /** San Bohr City's pastel stucco beach-town mid-rise (in place of brick lofts there). */
  | 'beach_stucco'
  | 'retro_diner'
  | 'parking_garage'
  | 'civic_theater'
  | 'clock_tower'
  | 'corner_store'
  | 'slanted_tower'
  | 'twin_spire'
  | 'beaux_arts'
  | 'villa_mediterranean'
  | 'villa_modern'
  | 'warehouse_industrial'
  | 'grocery';

export interface Building {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Visual extrusion height in world units. */
  height: number;
  district: DistrictId;
  archetype: BuildingArchetype;
  primaryColor: string;
  neonAccent: string;
  roofStyle: 'flat' | 'helipad' | 'skylight' | 'spire' | 'villa' | 'warehouse' | 'grocery';
  label?: string;
  /** Which street direction the front door/porch faces (used for dense residential back-to-back lots). */
  facing?: 'north' | 'south' | 'east' | 'west';
  /** When true, solid collision is split into perimeter walls by CityMap (e.g. enterable grocery). */
  isEnterableShell?: boolean;
  /** True for enterable / interactive shops & garages (elevated custom signs vs flush wall-painted decorative signs). */
  isInteractive?: boolean;
  /** Street-facing wall sides that hold functional double-wide entrance doors (supports 2-street corner entrances!). */
  doorSides?: Array<'north' | 'south' | 'east' | 'west'>;
}

export interface PalmTree {
  x: number;
  y: number;
  radius: number;
  phase: number;
  kind?: 'palm' | 'park_tree' | 'cypress' | 'jacaranda' | 'pine';
}

export interface PointOfInterest {
  id: string;
  kind: PoiKind;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  missionId?: MissionId;
  stationId?: string;
  exitAngle?: number;
  itemCost?: number;
  energyGain?: number;
  healthGain?: number;
  itemActionLabel?: string;
  targetCityId?: CityId;
  targetSpawn?: { x: number; y: number; angle: number };
  autoTriggerOnEnter?: boolean;
}

export interface GasStationSpec {
  id: string;
  name: string;
  district: DistrictId;
  x: number;
  y: number;
  w: number;
  h: number;
  layout: 'parallel_dual' | 'corner_l' | 'angled_surf' | 'truck_bay' | 'drive_thru';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pumpX: number;
  pumpY: number;
  storeRect: { x: number; y: number; w: number; h: number };
  cashierX: number;
  cashierY: number;
  cashierAngle: number;
  registerX: number;
  registerY: number;
  /** Randomized $3.50–$4.95 fuel prices displayed on the roadside parking-lot monument pylon. */
  fuelPrices: { regular: number; mid: number; premium: number };
}

export type IntersectionControl = 'traffic_light' | 'stop_sign' | 'none';

export interface RoadIntersection {
  id: string;
  x: number;
  y: number;
  neighbors: string[];
  district: DistrictId;
  control: IntersectionControl;
  /** Offset (seconds) for staggered green-wave traffic signals. */
  signalOffset: number;
}

export interface RoadSegment {
  id: string;
  fromId: string;
  toId: string;
  width: number;
  /** Relative traffic spawn weight (0 = pedestrian-only closed street, 0.35 = quiet residential, 1.3 = downtown). */
  trafficWeight: number;
  speedLimit: number;
  isBridge?: boolean;
  isClosedMarket?: boolean;
  curbColor: string;
}

export interface BridgeZone {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  isDrawbridge?: boolean;
}

export interface WaterLakeZone {
  id: string;
  name: string;
  shape: 'rect' | 'ellipse';
  x: number;
  y: number;
  w: number;
  h: number;
  maxDepth: number;
  color?: string;
}

export interface WaterFountainSpec {
  x: number;
  y: number;
  outerRadius: number;
  basinRadius: number;
}

export interface ParkZone {
  x: number;
  y: number;
  radiusX: number;
  radiusY: number;
  pondX: number;
  pondY: number;
  pondRadius: number;
}

export interface MarketStall {
  id: string;
  x: number;
  y: number;
  angle: number;
  canopyColor: string;
  label: string;
  vendorKind: 'produce' | 'prepared_food';
}

export interface ParkingLotSpec {
  x: number;
  y: number;
  w: number;
  h: number;
  stallCount: number;
}

export interface ResidentialPool {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BeachProp {
  x: number;
  y: number;
  kind:
    | 'umbrella'
    | 'lifeguard'
    | 'beach_chair'
    | 'container'
    | 'crane'
    | 'bench'
    | 'bollard'
    | 'gazebo'
    | 'tailgate_canopy'
    | 'tailgate_grill_prop'
    | 'tailgate_cooler'
    | 'tailgate_table'
    | 'tailgate_speaker'
    | 'tailgate_chair';
  color: string;
  angle: number;
  /** Number of vertically stacked tiers (1–4) for Marina Bay shipping containers. */
  stackHeight?: number;
  /** Freight line stencil label printed on shipping containers. */
  label?: string;
}

export interface PierSpec {
  x: number;
  y: number;
  length: number;
  width: number;
}

export interface WaterQueryResult {
  inWater: boolean;
  depth: number; // 0 = dry, > 1.0 = deep enough to sink cars & swim
  kind: 'none' | 'ocean' | 'river' | 'pond' | 'fountain';
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  shortName: string;
  damage: number;
  fireCooldown: number;
  projectileSpeed: number;
  range: number;
  spreadRad: number;
  color: string;
  isMelee?: boolean;
  isEmp?: boolean;
  empRadius?: number;
  pellets?: number;
  isThrowable?: boolean;
  blastRadius?: number;
  canDriveBy?: boolean;
  silent?: boolean;
  cost: number;
  ammoCost: number;
  ammoPack: number;
}

export interface VehicleSpec {
  kind: VehicleKind;
  name: string;
  length: number;
  width: number;
  maxSpeed: number;
  reverseSpeed: number;
  acceleration: number;
  brakeForce: number;
  turnRate: number;
  grip: number;
  driftGrip: number;
  maxHealth: number;
  mass: number;
  palette: string[];
  neonColor: string;
  isBoat?: boolean;
  /** True for the flyable EAA airplanes. */
  isPlane?: boolean;
  /** Airplanes only: ground speed needed before the nose can lift off. */
  takeoffSpeed?: number;
  /** Airplanes only: below this airspeed in the air the nose drops (stall). */
  stallSpeed?: number;
}

export interface CarjackState {
  vehicleId: string;
  driverNpcId: string;
  progress: number; // 0..1
  duration: number;
  isOccupied: boolean;
  willFightBack: boolean;
  wasPolice: boolean;
  shoveTriggered: boolean;
}

export interface ArrestStruggleState {
  officerId: string;
  vehicleId: string;
  elapsed: number;
  duration: number;
  willEscape: boolean;
}

export interface BustedSequenceState {
  reason: 'busted' | 'knocked_out' | 'exhausted';
  elapsed: number; // 0 .. totalDuration
  totalDuration: number; // 3.6s total (throw to ground -> officer kneels -> fade to black -> respawn)
  fine: number;
  respawned: boolean;
  officerX: number;
  officerY: number;
  arrestingOfficerId?: string;
  robbedByRivals?: boolean;
}

export type AvatarGender = 'male' | 'female';
export type AvatarBodyType = 'slim' | 'athletic' | 'broad';
export type AvatarFaceStyle = 'classic' | 'sharp' | 'soft' | 'bearded' | 'glam';
export type AvatarHairStyle =
  | 'fade'
  | 'sweep'
  | 'ponytail'
  | 'bob'
  | 'long_waves'
  | 'high_bun'
  | 'curls'
  | 'cap'
  | 'beanie'
  | 'buzz';

export interface PlayerAvatarConfig {
  gender: AvatarGender;
  bodyType: AvatarBodyType;
  faceStyle: AvatarFaceStyle;
  skinTone: string;
  hairStyle: AvatarHairStyle;
  hairColor: string;
  jacketColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  shades: boolean;
}

export interface PlayerState {
  name: string;
  avatar: PlayerAvatarConfig;
  x: number;
  y: number;
  z: number;
  /** Falling speed (world units/s, downward) after stepping off a roof; 0 or absent when standing. */
  fallVz?: number;
  /** Height the current fall started from, for landing damage. */
  fallFromZ?: number;
  vx: number;
  vy: number;
  angle: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  /** Energy/stamina bar: drained by sprinting, swimming & lost carjack scuffles; restored by food! */
  energy: number;
  maxEnergy: number;
  cash: number;
  /** ID of currently occupied vehicle, or null when on foot. */
  vehicleId: string | null;
  activeWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  ammo: Record<WeaponId, number>;
  upgrades: {
    speedLevel: number;
    armorLevel: number;
    nitroLevel: number;
  };
  fireCooldown: number;
  invulnTimer: number;
  stamina: number; // Legacy alias kept in sync with energy for save backwards-compatibility
  stepPhase: number;
  isSwimming: boolean;
  /** Timestamp/countdown after firing a weapon so nearby drivers get intimidated when carjacked. */
  intimidateTimer: number;
  jacking: CarjackState | null;
  /** Active police pull-out struggle when an officer drags Jon Jon from a slow/stopped car. */
  arrestStruggle?: ArrestStruggleState | null;
  /** Brief immunity window after shoving an arresting officer off and jumping back into the car. */
  arrestEscapeCooldown?: number;
}

export interface VehicleEntity {
  id: string;
  kind: VehicleKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  angle: number;
  angularVelocity: number;
  speed: number;
  steerAngle: number;
  health: number;
  maxHealth: number;
  color: string;
  neonColor: string;
  driver: 'none' | 'player' | 'traffic' | 'police';
  nitro: number;
  sirenOn: boolean;
  empDisabledTimer: number;
  drifting: boolean;
  wrecked: boolean;
  sinking: boolean;
  /** Traffic AI navigation state */
  targetNodeId: string | null;
  prevNodeId: string | null;
  laneOffset: number;
  despawnTimer: number;
  /** Tracks whether police cruiser already deployed on-foot officers. */
  officersDeployed?: boolean;
  /** Accumulates when an AI traffic car is blocked/immobile so deadlock resolution kicks in. */
  stuckTimer?: number;
  /** Brief stun timer after a heavy crash (can disable a pursuing cop car momentarily). */
  crashDazeTimer?: number;
  /** Progressive throttle buildup (0..1) so cars accelerate smoothly instead of snapping instantly. */
  throttleSmooth?: number;
  /** Remaining pause seconds at a stop sign before yielding & pulling out. */
  stopSignTimer?: number;
  /** Tracks which stop-sign intersection was just cleared so the car doesn't re-stop inside it. */
  lastClearedStopId?: string | null;
  /** True when engine has caught fire (< 24% hull) — gives Jon Jon ~3.2s to bail before explosion! */
  onFire?: boolean;
  /** Countdown seconds until a burning car explodes in a chain-reaction blast. */
  fireTimer?: number;
  /** > 0 when tires were shredded by a 3★ Neon PD spike strip! */
  tiresPoppedTimer?: number;
  /** True for 4★ armored SWAT tactical vans. */
  isSwat?: boolean;
  /** True for unoccupied ambient parked cars managed by the 24h district parking curve. */
  isParkedAmbient?: boolean;
  /** Parking bay ID occupied by an ambient parked car. */
  parkingSpotId?: string;
  /** True for vehicles spawned inside the multi-story interactive parking garage interior. */
  isIndoorGarage?: boolean;
  /** Dedicated Oshkosh southern-most retail corridor direction (+1 eastbound, -1 westbound). */
  corridorDir?: 1 | -1;
  /** Airplanes only: true while off the ground. Altitude lives in `z`. */
  airborne?: boolean;
  /** Airplanes only: flight-path angle in radians (+ climbing, - diving). */
  pitch?: number;
  /** Airplanes only: bank angle in radians (+ right wing down). */
  roll?: number;
  /** Airplanes only: throttle lever setting 0..1 that stays where the pilot left it. */
  planeThrottle?: number;
  /** Airplanes only: rolled off a roof below flying speed and is falling nose-first. */
  planeDropping?: boolean;
  /**
   * Airplanes only: rooftop landing assist. 'available' when a flat roof the plane can glide
   * down onto is ahead, 'engaged' once the pilot holds DIVE toward it and the plane is flying
   * the approach itself.
   */
  roofAssist?: 'available' | 'engaged';
  /**
   * Airplanes only: touchdown point on the roof the landing assist is flying to, and the
   * direction (radians) the plane should be lined up in when it gets there.
   */
  roofAim?: { x: number; y: number; z: number; dir: number };
}

export interface NpcEntity {
  id: string;
  role: NpcRole;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  angle: number;
  health: number;
  maxHealth: number;
  color: string;
  accentColor: string;
  state: 'wander' | 'flee' | 'pursue' | 'attack' | 'stunned';
  stateTimer: number;
  fireCooldown: number;
  walkPhase: number;
  missionTag?: MissionId;
  /** Gas station / corner store ID for shop cashiers and clerks. */
  stationId?: string;
  /** True when staffed inside an off-map interior room so outdoor traffic ignores this NPC. */
  isIndoor?: boolean;
  /** Outdoor street coordinates to check for passersby/police witnesses while inside a shop. */
  witnessX?: number;
  witnessY?: number;
  /** Optional home vehicle ID for dismounted police officers. */
  homeVehicleId?: string;
  /** > 0 while tumbling/fallen onto the pavement (pulled out of a car or bailing under fire). */
  fallTimer?: number;
  /** True when panicking/fleeing with arms raised in the air. */
  panicking?: boolean;
  /** True while actively grappling Jon Jon at a car door during a hijack attempt. */
  grappling?: boolean;
  /** True while kneeling on Jon Jon during a dramatic BUSTED takedown sequence. */
  kneelingArrest?: boolean;
  /** True once this pedestrian has already been mugged/robbed. */
  robbed?: boolean;
  /** Occasional concealed weapon carried by tough civilians who fight back (dropped on defeat!). */
  carriedWeapon?: WeaponId;
  /** District where this pedestrian spawned (drives Beachgoer / Executive / Dockworker / Shopper wardrobe!). */
  districtTheme?: DistrictId;
  /** True for daytime Marina Bay port dockworkers wearing reflective neon safety vests & hard hats. */
  isDockWorker?: boolean;
  /** Rival faction id when `role === 'rival'`. */
  rivalFactionId?: string;
  /** True for friendly Neon PD backup officers defending a Prominent Citizen at 0★ Wanted. */
  isPoliceAlly?: boolean;
  /** True when this civilian is carrying an umbrella (opened outdoors during rainstorms). */
  hasUmbrella?: boolean;
  /** True when a civilian shopper pushes a toddler stroller (e.g., Bullseye Market aisles). */
  hasStroller?: boolean;
  /** True when a Deb's Spare Time patron holds an amber gallon beer pitcher. */
  hasPitcher?: boolean;
  /** True for Luke the Deb's waiter (black mustache + blue buttondown shirt with pink flamingos). */
  isDebsWaiter?: boolean;
  /** True for daytime/dusk Oshkosh shoreline fishermen standing along seawalls & docks with rods. */
  isFisherman?: boolean;
  /** Indoor social/roaming/patron animation role. */
  indoorBehavior?:
    | 'skeeball_player'
    | 'airhockey_player'
    | 'arcade_watcher'
    | 'arcade_roamer'
    | 'diner_seated'
    | 'diner_counter'
    | 'shop_browser'
    | 'bullseye_stroller'
    | 'debs_seated'
    | 'debs_bar'
    | 'debs_pool'
    | 'debs_waiter';
  indoorTargetX?: number;
  indoorTargetY?: number;
  indoorPauseTimer?: number;
  indoorBaseX?: number;
  indoorBaseY?: number;
  /** Lambeau North tailgate NPC sub-role (pack fan, Bears fan, scalper, or security officer). */
  tailgateRole?: 'pack' | 'bears' | 'scalper' | 'security';
  /** True when a tailgater wears an extruded foam Swiss cheese wedge hat. */
  hasCheesehead?: boolean;
  /** Cooldown before two opposing fans playfully toss a snack/snowball at each other. */
  tossCooldown?: number;
  /** Patrol loop waypoint index for live Stadium Security patrols & ticket scalpers. */
  patrolIndex?: number;
  /** Lambeau tailgater animation pose style when hanging out calmly around a party canopy/grill. */
  tailgateStyle?: 'cheer' | 'drink' | 'drunk' | 'dance' | 'toss';
  /** Fixed tailgate party origin coordinate so stationary tailgaters stay clustered until disturbed. */
  partyAnchorX?: number;
  partyAnchorY?: number;
  /** Facing angle back toward their party grill/cooler/cornhole board. */
  partyFacingAngle?: number;
  /** Fox Valley Campus student hanging out on the quad (stays put at its party anchor). */
  campusStyle?: CampusStudentStyle;
}

/** How a Fox Valley Campus student spends the afternoon on the quad. */
export type CampusStudentStyle =
  | 'chat'
  | 'phone'
  | 'coffee'
  | 'laugh'
  | 'toss'
  | 'sit_grass'
  | 'sit_bench';

export interface ProjectileEntity {
  id: string;
  owner: 'player' | 'enemy' | 'police_ally';
  weaponId: WeaponId;
  x: number;
  y: number;
  z?: number;
  vx: number;
  vy: number;
  vz?: number;
  life: number;
  maxLife: number;
  damage: number;
  color: string;
  isEmp: boolean;
  empRadius: number;
  isGrenade?: boolean;
  blastRadius?: number;
  /** Hit-zone targeted by the player's crosshair ('upper' = 1-shot kill on civs, 'lower' = 2-shot). */
  hitZone?: 'upper' | 'lower';
}

export interface PickupEntity {
  id: string;
  kind: 'cash' | 'health' | 'armor' | 'ammo' | 'weapon';
  x: number;
  y: number;
  amount: number;
  life: number;
  weaponId?: WeaponId;
  label?: string;
  /** Set on persistent world-exploration pickups so they gently respawn after 90s. */
  worldSpotId?: string;
}

export interface SpikeStripEntity {
  id: string;
  x: number;
  y: number;
  angle: number;
  width: number;
  life: number;
}

export interface PursuitChopperState {
  active: boolean;
  x: number;
  y: number;
  z: number;
  angle: number;
  health: number;
  maxHealth: number;
  empDisabledTimer: number;
  fireCooldown: number;
  spotX: number;
  spotY: number;
}

export interface WantedState {
  stars: number; // 0..5
  heat: number; // 0..100 continuous escalation meter
  evadeTimer: number; // Seconds out of police sight; decays wanted stars
  lastSeenX: number;
  lastSeenY: number;
  inPoliceSight: boolean;
  bustedProgress: number; // 0..1 when an officer is arresting Jon Jon
}

export interface PizzaDeliveryJobState {
  shopName: string;
  customerName: string;
  addressLabel: string;
  districtName: string;
  targetX: number;
  targetY: number;
  radius: number;
  timeRemaining: number;
  totalTime: number;
  basePay: number;
}

export interface MissionCheckpoint {
  x: number;
  y: number;
  radius: number;
  label: string;
}

export interface ActiveMissionState {
  id: MissionId;
  title: string;
  objectiveText: string;
  stage: number;
  totalStages: number;
  timeRemaining: number | null;
  rewardCash: number;
  rewardRep: number;
  contactId?: ContactId;
  act?: CampaignAct;
  checkpoint: MissionCheckpoint | null;
  remainingTargets: number;
}

export interface WorldStats {
  playTimeSec: number;
  missionsCompleted: number;
  vehiclesDriven: number;
  distanceDriven: number;
  maxWantedReached: number;
  dronesNeutralized: number;
  totalCashEarned: number;
}

export interface InputState {
  moveX: number; // World-space X move on foot, or -1..1 steering in vehicle
  moveY: number; // World-space Y move on foot, or -1..1 throttle/brake in vehicle
  handbrake: boolean; // Space
  boost: boolean; // Shift
  fire: boolean; // Left mouse or J
  isAiming?: boolean;
  interactPressed: boolean; // Edge-triggered E or F
  aimWorldX: number;
  aimWorldY: number;
  /** Vertical body zone targeted under the crosshair ('upper' = chest/head, 'lower' = legs). */
  aimZone?: 'upper' | 'lower';
  weaponSlotPressed: number | null; // 1..8
  weaponCycleDelta?: number; // +1 / -1 from Tab or Mouse Wheel
  /** Airplanes only: -1 dive .. +1 climb (Space/W/CLIMB vs Shift/S/DIVE). */
  pitchInput?: number;
}

/** Transient events emitted during a simulation step for rendering particles and audio cues. */
export type WorldEvent =
  | { type: 'shot'; x: number; y: number; angle: number; weaponId: WeaponId; color: string }
  | { type: 'melee_swing'; x: number; y: number; weaponId: WeaponId }
  | { type: 'grenade_bounce'; x: number; y: number }
  | { type: 'npc_yelp'; x: number; y: number; pitch: number; kind: 'hit' | 'panic' | 'fight' }
  | { type: 'impact'; x: number; y: number; color: string; intensity: number }
  | { type: 'explosion'; x: number; y: number; radius: number; color: string }
  | { type: 'tire_pop'; x: number; y: number }
  | { type: 'crash'; x: number; y: number; intensity: number; carColor: string; isBuilding: boolean }
  | { type: 'vehicle_wreck'; x: number; y: number; color: string }
  | { type: 'ped_hit'; x: number; y: number; vx: number; vy: number }
  | { type: 'water_splash'; x: number; y: number; intensity: number }
  | { type: 'car_sunk'; x: number; y: number }
  | { type: 'carjack_start'; x: number; y: number; occupied: boolean }
  | { type: 'carjack_fought_off'; x: number; y: number }
  | { type: 'emp_blast'; x: number; y: number; radius: number }
  | { type: 'skid'; x: number; y: number; angle: number; vehicleId: string }
  | { type: 'vehicle_enter'; vehicleId: string; vehicleName: string }
  | { type: 'vehicle_exit'; vehicleId: string }
  | { type: 'pickup'; kind: PickupEntity['kind']; amount: number; x: number; y: number }
  | {
      type: 'food_eaten';
      icon: string;
      label: string;
      cost: number;
      healthGain: number;
      energyGain: number;
      x: number;
      y: number;
    }
  | {
      type: 'reward_icons';
      icons: string[];
      isSpecial?: boolean;
      title?: string;
      subtitle?: string;
      cashBonus?: number;
      perks?: string[];
    }
  | { type: 'wanted_changed'; stars: number }
  | { type: 'toast'; text: string; tone: 'neon' | 'gold' | 'alert' | 'success' }
  | { type: 'weapon_handoff'; contactId: ContactId; weaponId: WeaponId; note: string }
  | { type: 'rep_rank_up'; tier: number; title: string; rep: number; perk: string }
  | { type: 'mission_complete'; missionId: MissionId; title: string; reward: number }
  | { type: 'mission_failed'; missionId: MissionId; reason: string }
  | { type: 'busted'; fine: number }
  | { type: 'knocked_out'; fine: number; robbedByRivals?: boolean }
  | { type: 'exhausted'; fine: number }
  | { type: 'respawn'; reason: 'knocked_out' | 'busted' | 'exhausted' }
  | { type: 'interior_transition'; label: string }
  | {
      type: 'prop_smash';
      x: number;
      y: number;
      kind: DynamicPropEntity['kind'];
      color: string;
      intensity: number;
    }
  | {
      type: 'tailgate_toss';
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
      color: string;
    };

export interface InteriorTransitionState {
  label: string;
  elapsed: number;
  duration: number;
}

export interface LaneGuidance {
  laneAngle: number;
  lateralError: number;
  headingError: number;
}

export interface DynamicPropEntity {
  id: string;
  kind:
    | 'umbrella'
    | 'lifeguard'
    | 'beach_chair'
    | 'bench'
    | 'tailgate_canopy'
    | 'tailgate_grill_prop'
    | 'tailgate_cooler'
    | 'tailgate_table'
    | 'tailgate_speaker'
    | 'tailgate_chair';
  color: string;
  homeX: number;
  homeY: number;
  homeAngle: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  rotVx: number;
  rotVy: number;
  rotVz: number;
  knocked: boolean;
  settled: boolean;
  resetTimer: number;
}

export type InteriorKind =
  | 'none'
  | 'jon_jon_house'
  | 'gas_station'
  | 'corner_store'
  | 'gun_shop'
  | 'diner'
  | 'boutique'
  | 'arcade'
  | 'parking_garage'
  | 'bullseye_market'
  | 'debs_tavern'
  | 'lecture_hall';

export interface ActiveInteriorShop {
  kind:
    | 'gas_station'
    | 'corner_store'
    | 'gun_shop'
    | 'diner'
    | 'boutique'
    | 'arcade'
    | 'parking_garage'
    | 'bullseye_market'
    | 'debs_tavern'
    | 'lecture_hall';
  shopId: string;
  name: string;
  primaryColor: string;
  accentColor: string;
  exitX: number;
  exitY: number;
  exitAngle: number;
  dinerHiddenFromPolice?: boolean;
  dinerHideTimer?: number;
  dinerSeated?: boolean;
  dinerSeatPos?: { x: number; y: number; angle: number };
  dinerStandPos?: { x: number; y: number };
  dinerAlarmTriggered?: boolean;
  debsSeated?: boolean;
  debsSeatKind?: 'booth' | 'high_top';
  debsSeatPos?: { x: number; y: number; angle: number };
  debsStandPos?: { x: number; y: number };
  debsWaiterPos?: { x: number; y: number };
  debsWaiterState?: 'idle' | 'approaching' | 'at_table';
  /** Fox Valley Campus lecture hall: loose furniture that can be knocked over. */
  lectureProps?: LectureHallProp[];
}

/** A loose piece of furniture in the Fox Valley Campus lecture hall that tips over when bumped. */
export interface LectureHallProp {
  id: string;
  kind: 'lectern' | 'chair' | 'cart' | 'trash' | 'plant' | 'easel';
  x: number;
  y: number;
  /** Height of its base above the hall's lowest floor (the stage). */
  z: number;
  /** Facing (yaw) of the piece. */
  angle: number;
  vx: number;
  vy: number;
  vz: number;
  /** Direction it is falling toward (world angle). */
  fallDir: number;
  /** 0 standing .. PI/2 lying on its side. */
  tilt: number;
  tiltVel: number;
  knocked: boolean;
}

export interface BoutiqueOutfitSpec {
  id: string;
  name: string;
  cost: number;
  desc: string;
  jacketColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  shades: boolean;
}

export type PropertyId =
  | 'ocean_arcade'
  | 'taxi_depot'
  | 'neon_mart'
  | 'marina_docks'
  | 'downtown_penthouse';

export interface PropertySpec {
  id: PropertyId;
  cityId?: CityId;
  name: string;
  district: DistrictId;
  cost: number;
  dailyIncome: number;
  perk: string;
  x: number;
  y: number;
}

export interface SavedGarageVehicle {
  slotIndex: number;
  kind: VehicleKind;
  color: string;
  neonColor: string;
  savedAt: string;
}

export interface HomeSafeState {
  cash: number;
  weapons: WeaponId[];
  ammo: Partial<Record<WeaponId, number>>;
  backupArmorVests: number;
  medkits: number;
}

export interface GpsWaypoint {
  x: number;
  y: number;
  label?: string;
}

export type WeatherKind = 'clear' | 'rain' | 'snow';

export type DrawbridgePhase = 'closed' | 'warning' | 'raising' | 'open' | 'lowering';

export interface DrawbridgeState {
  bridgeId: string;
  phase: DrawbridgePhase;
  liftProgress: number; // 0 (flat) .. 1 (fully raised ~58 deg)
  gateProgress: number; // 0 (up/open) .. 1 (down/blocking approaches)
  scheduledHour: number;
  lastRaisedDay: number;
  phaseTimer: number;
  barge: { x: number; y: number; angle: number } | null;
}

export interface WorldState {
  /** Active playable city world (`oshkosh` or `leonida_bay`). */
  cityId: CityId;
  /** True when the calendar month triggers Oshkosh snowstorms & winter coats (Nov–Mar). */
  isWinterSeason: boolean;
  /** Once-per-day Fox River Main St Drawbridge state (non-null in Oshkosh, null in Bohr Bay). */
  drawbridge: DrawbridgeState | null;
  /** 0..24 in-game hours (24 hours = 30 real minutes). */
  timeOfDay: number;
  /** Dynamic meteorological state synchronized across world traffic/peds and renderer. */
  weather: WeatherKind;
  /** Smooth 0..1 storm intensity blend driven toward 1 during storms and 0 when clear. */
  weatherRainBlend: number;
  /** In-game hours remaining until the next clear/storm transition. */
  weatherHoursRemaining: number;
  paused: boolean;
  player: PlayerState;
  vehicles: VehicleEntity[];
  npcs: NpcEntity[];
  projectiles: ProjectileEntity[];
  pickups: PickupEntity[];
  wanted: WantedState;
  activeMission: ActiveMissionState | null;
  /** Active legit 60s Campus pizza delivery job (null when off shift). */
  pizzaJob: PizzaDeliveryJobState | null;
  completedMissions: Record<MissionId, number>;
  stats: WorldStats;
  currentDistrict: DistrictId;
  nearbyPoi: PointOfInterest | null;
  nearbyVehicleId: string | null;
  /** Nearest on-foot unrobbed civilian within mugging range (`[E] Rob Pedestrian`). */
  nearbyRobbableNpcId: string | null;
  bustedSequence: BustedSequenceState | null;
  /** Active indoor interior screen ('none' = open city, or house / shop interior). */
  interior: InteriorKind;
  /** Metadata for whichever enterable shop Jon Jon is currently inside (null outdoors or in house). */
  activeInteriorShop: ActiveInteriorShop | null;
  /** Context prompt shown when standing near indoor fixtures or exit doors. */
  interiorPrompt: string | null;
  /** Smooth brief fade-to-black curtain when entering/exiting interiors or taking a nap. */
  interiorTransition: InteriorTransitionState | null;
  /** 3★ Neon PD roadblock spike strips deployed ahead of Jon Jon. */
  spikeStrips: SpikeStripEntity[];
  /** 5★ Neon PD pursuit helicopter with sweeping searchlight overhead. */
  chopper: PursuitChopperState | null;
  /** Remaining restock cooldown (seconds) per gas station ID after being robbed. */
  gasStationRobCooldowns: Record<string, number>;
  /** Remaining restock cooldown (seconds) per corner store ID after being robbed. */
  cornerStoreRobCooldowns: Record<string, number>;
  /** Remaining shift cooldown (seconds) before an eliminated shop clerk returns to duty. */
  eliminatedShopClerks: Record<string, number>;
  /** Launchable outdoor environment props (beach umbrellas, beach chairs, lifeguard stands, benches). */
  dynamicProps: DynamicPropEntity[];
  /** IDs of Farmers Market stalls destroyed by grenades/explosions (restored cleanly on player respawn). */
  destroyedMarketStallIds: string[];
  /** Custom click-to-drop GPS destination set on the [M] City Map (auto-clears on arrival). */
  gpsWaypoint: GpsWaypoint | null;
  /** Persistent Personal Garage (up to 3 saved cars stored at Palm Heights Safehouse). */
  personalGarage: SavedGarageVehicle[];
  /** Owned Bohr Bay commercial properties & executive real estate. */
  ownedProperties: PropertyId[];
  /** Accrued passive business income waiting to be collected by the player. */
  pendingPropertyIncome: number;
  /** Accumulated Street Reputation across acts & campaign contracts (unlocks tiers, contacts & Gun Shop discounts). */
  streetRep: number;
  /** Mario-Kart-style gentle auto-centering lane assist when driving straight down roads. */
  drivingAssistEnabled: boolean;
  /** Palm Heights Safehouse vault (protected cash, weapons, backup vests & medkits). */
  homeSafe: HomeSafeState;
}

export interface SaveSnapshot {
  schemaVersion: 1;
  cityId?: CityId;
  savedAt: string;
  slotName: string;
  timeOfDay: number;
  player: PlayerState;
  completedMissions: Record<MissionId, number>;
  stats: WorldStats;
  currentDistrict: DistrictId;
  savedVehicle: {
    kind: VehicleKind;
    x: number;
    y: number;
    angle: number;
    color: string;
    neonColor: string;
    health: number;
  } | null;
  personalGarage?: SavedGarageVehicle[];
  ownedProperties?: PropertyId[];
  pendingPropertyIncome?: number;
  streetRep?: number;
  homeSafe?: HomeSafeState;
}

export interface SaveSlotSummary {
  slotId: string;
  slotName: string;
  playerName?: string;
  updatedAt: string;
  playTimeSec: number;
  cash: number;
  district: DistrictId;
  missionsCompleted: number;
  backend: 'sqlite' | 'indexeddb';
}
