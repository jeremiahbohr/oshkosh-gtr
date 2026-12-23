/**
 * Static game balance & content registry.
 * Centralizes vehicle specs, PG-13 gadget/weapon stats, upgrades, and district metadata
 * so balancing or adding new items requires editing a single module.
 */

import type {
  AvatarBodyType,
  AvatarFaceStyle,
  AvatarGender,
  AvatarHairStyle,
  BoutiqueOutfitSpec,
  CampaignMissionSpec,
  CityId,
  CityRivalSpec,
  CivicProminenceStatus,
  ContactId,
  ContactSpec,
  DistrictId,
  InteriorKind,
  MissionId,
  PlayerAvatarConfig,
  PropertyId,
  PropertySpec,
  RivalThreatLevel,
  StreetRepTier,
  VehicleKind,
  VehicleSpec,
  WeaponId,
  WeaponSpec,
} from '../shared/types';
import { LECTURE_HALL_INTERIOR } from './LectureHall';

export const DEFAULT_PLAYER_AVATAR: PlayerAvatarConfig = {
  gender: 'male',
  bodyType: 'athletic',
  faceStyle: 'classic',
  skinTone: '#d69e74',
  hairStyle: 'fade',
  hairColor: '#18141c',
  jacketColor: '#0f4c5c',
  shirtColor: '#f1f5f9',
  pantsColor: '#1e293b',
  shoeColor: '#f8fafc',
  shades: false,
};

export const AVATAR_GENDERS: Array<{ id: AvatarGender; label: string }> = [
  { id: 'male', label: 'Male' },
  { id: 'female', label: 'Female' },
];

export const AVATAR_BODY_TYPES: Array<{ id: AvatarBodyType; label: string }> = [
  { id: 'slim', label: 'Slim' },
  { id: 'athletic', label: 'Athletic' },
  { id: 'broad', label: 'Broad' },
];

export const AVATAR_FACE_STYLES_BY_GENDER: Record<
  AvatarGender,
  Array<{ id: AvatarFaceStyle; label: string }>
> = {
  male: [
    { id: 'classic', label: 'Oval' },
    { id: 'sharp', label: 'Square Jaw' },
    { id: 'soft', label: 'Broad / Round' },
    { id: 'bearded', label: 'Bearded' },
  ],
  female: [
    { id: 'classic', label: 'Oval' },
    { id: 'sharp', label: 'Heart / High Cheek' },
    { id: 'soft', label: 'Soft Round' },
    { id: 'glam', label: 'Bold Glam' },
  ],
};

export const AVATAR_HAIR_STYLES_BY_GENDER: Record<
  AvatarGender,
  Array<{ id: AvatarHairStyle; label: string }>
> = {
  male: [
    { id: 'fade', label: 'Fade' },
    { id: 'sweep', label: 'Sweep' },
    { id: 'buzz', label: 'Buzz' },
    { id: 'curls', label: 'Curls' },
    { id: 'ponytail', label: 'Ponytail' },
    { id: 'cap', label: 'Cap' },
    { id: 'beanie', label: 'Beanie' },
    { id: 'bob', label: 'Long' },
  ],
  female: [
    { id: 'long_waves', label: 'Long Waves' },
    { id: 'ponytail', label: 'Ponytail' },
    { id: 'bob', label: 'Sleek Bob' },
    { id: 'high_bun', label: 'High Bun' },
    { id: 'curls', label: 'Vol. Curls' },
    { id: 'sweep', label: 'Pixie Sweep' },
    { id: 'cap', label: 'Cap' },
    { id: 'beanie', label: 'Beanie' },
  ],
};

export const AVATAR_SWATCHES = {
  skinTone: ['#f3d0b5', '#e4b792', '#d69e74', '#b97d56', '#8d5534', '#5c3621'],
  hairColor: ['#18141c', '#3d2817', '#7c4a26', '#c89b54', '#b91c1c', '#94a3b8', '#e2e8f0'],
  jacketColor: ['#0f4c5c', '#1e293b', '#991b1b', '#065f46', '#5b21b6', '#b45309', '#be185d', '#e2e8f0'],
  shirtColor: ['#f1f5f9', '#0f172a', '#fbbf24', '#38bdf8', '#f43f5e', '#34d399', '#a78bfa'],
  pantsColor: ['#1e293b', '#1d3557', '#0f172a', '#78716c', '#a16207', '#3f3f46', '#e2e8f0'],
  shoeColor: ['#f8fafc', '#0f172a', '#b91c1c', '#d97706', '#0284c7', '#475569'],
} as const;

export const RANDOM_PROTAGONIST_NAMES_BY_GENDER: Record<AvatarGender, string[]> = {
  male: ['Marco Vega', 'Dante Brooks', 'Devon Reyes', 'Carlos Vance', 'Ricky Delgado', 'Trevor Cole'],
  female: ['Elena Cruz', 'Maya Solis', 'Nadia Sterling', 'Zoe Navarro', 'Sasha Morales', 'Carmen Ortiz'],
};

export const RANDOM_PROTAGONIST_NAMES = [
  ...RANDOM_PROTAGONIST_NAMES_BY_GENDER.male,
  ...RANDOM_PROTAGONIST_NAMES_BY_GENDER.female,
];

const VALID_GENDERS = new Set<AvatarGender>(['male', 'female']);
const VALID_BODY_TYPES = new Set<AvatarBodyType>(['slim', 'athletic', 'broad']);
const VALID_FACE_STYLES = new Set<AvatarFaceStyle>(['classic', 'sharp', 'soft', 'bearded', 'glam']);
const VALID_HAIR_STYLES = new Set<AvatarHairStyle>([
  'fade',
  'sweep',
  'ponytail',
  'bob',
  'long_waves',
  'high_bun',
  'curls',
  'cap',
  'beanie',
  'buzz',
]);

function validHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim()) ? val.trim() : fallback;
}

export function normalizePlayerAvatar(raw?: Partial<PlayerAvatarConfig> | null): PlayerAvatarConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PLAYER_AVATAR };
  }
  const gender: AvatarGender = VALID_GENDERS.has(raw.gender as AvatarGender)
    ? (raw.gender as AvatarGender)
    : DEFAULT_PLAYER_AVATAR.gender;
  let faceStyle: AvatarFaceStyle = VALID_FACE_STYLES.has(raw.faceStyle as AvatarFaceStyle)
    ? (raw.faceStyle as AvatarFaceStyle)
    : DEFAULT_PLAYER_AVATAR.faceStyle;
  if (gender === 'female' && faceStyle === 'bearded') faceStyle = 'glam';
  if (gender === 'male' && faceStyle === 'glam') faceStyle = 'sharp';

  return {
    gender,
    bodyType: VALID_BODY_TYPES.has(raw.bodyType as AvatarBodyType)
      ? (raw.bodyType as AvatarBodyType)
      : DEFAULT_PLAYER_AVATAR.bodyType,
    faceStyle,
    skinTone: validHex(raw.skinTone, DEFAULT_PLAYER_AVATAR.skinTone),
    hairStyle: VALID_HAIR_STYLES.has(raw.hairStyle as AvatarHairStyle)
      ? (raw.hairStyle as AvatarHairStyle)
      : gender === 'female'
        ? 'long_waves'
        : DEFAULT_PLAYER_AVATAR.hairStyle,
    hairColor: validHex(raw.hairColor, DEFAULT_PLAYER_AVATAR.hairColor),
    jacketColor: validHex(raw.jacketColor, DEFAULT_PLAYER_AVATAR.jacketColor),
    shirtColor: validHex(raw.shirtColor, DEFAULT_PLAYER_AVATAR.shirtColor),
    pantsColor: validHex(raw.pantsColor, DEFAULT_PLAYER_AVATAR.pantsColor),
    shoeColor: validHex(raw.shoeColor, DEFAULT_PLAYER_AVATAR.shoeColor),
    shades: typeof raw.shades === 'boolean' ? raw.shades : DEFAULT_PLAYER_AVATAR.shades,
  };
}

export function createRandomPlayerAvatar(
  rng: () => number = Math.random,
  fixedGender?: AvatarGender,
): PlayerAvatarConfig {
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];
  const gender: AvatarGender = fixedGender ?? (rng() < 0.5 ? 'male' : 'female');
  return {
    gender,
    bodyType: pick(AVATAR_BODY_TYPES).id,
    faceStyle: pick(AVATAR_FACE_STYLES_BY_GENDER[gender]).id,
    skinTone: pick(AVATAR_SWATCHES.skinTone),
    hairStyle: pick(AVATAR_HAIR_STYLES_BY_GENDER[gender]).id,
    hairColor: pick(AVATAR_SWATCHES.hairColor),
    jacketColor: pick(AVATAR_SWATCHES.jacketColor),
    shirtColor: pick(AVATAR_SWATCHES.shirtColor),
    pantsColor: pick(AVATAR_SWATCHES.pantsColor),
    shoeColor: pick(AVATAR_SWATCHES.shoeColor),
    shades: rng() > 0.65,
  };
}

export const DEFAULT_STARTING_CITY: CityId = 'oshkosh';

export const CITY_META: Record<
  CityId,
  { id: CityId; name: string; subtitle: string; climate: 'coastal' | 'midwest'; accent: string }
> = {
  oshkosh: {
    id: 'oshkosh',
    name: 'OSHKOSH, WI',
    subtitle: 'Winnebago Shoreline, Fox River & Blue-Collar Turf',
    climate: 'midwest',
    accent: '#f59e0b',
  },
  leonida_bay: {
    id: 'leonida_bay',
    name: 'SAN BOHR CITY',
    subtitle: 'Neon Skyline, Bohr Bay & Coastal Empire',
    climate: 'coastal',
    accent: '#00f0ff',
  },
  lambeau_north: {
    id: 'lambeau_north',
    name: 'LAMBEAU',
    subtitle: 'Lambeau Field, Titletown District & Green-and-Gold Tailgate Neighborhoods',
    climate: 'midwest',
    accent: '#4ade80',
  },
};

export function getPoliceAgencyName(cityId: CityId): string {
  if (cityId === 'oshkosh') return 'OSHKOSH PD';
  if (cityId === 'lambeau_north') return 'STADIUM SECURITY';
  return 'NEON PD';
}

export function getPoliceHqName(cityId: CityId): string {
  return cityId === 'leonida_bay' ? 'NEON PD HQ' : 'OSHKOSH PD HQ';
}

export const DISTRICT_META: Record<
  DistrictId,
  { name: string; tagline: string; accent: string }
> = {
  palm_heights: {
    name: 'PALM HEIGHTS',
    tagline: 'Quiet Pastel Villas & Safehouse',
    accent: '#ffb020',
  },
  downtown_neon: {
    name: 'DOWNTOWN NEON',
    tagline: 'Skyline Canyons & Vault Fountain Plaza',
    accent: '#00f0ff',
  },
  midtown_commercial: {
    name: 'MIDTOWN MARKET',
    tagline: 'Neon Mart, Street Market & Central Park',
    accent: '#34d399',
  },
  ocean_strip: {
    name: 'OCEAN STRIP',
    tagline: 'Art Deco Promenade, Beach Pier & Surf',
    accent: '#ff3ea5',
  },
  marina_bay: {
    name: 'MARINA BAY',
    tagline: 'Container Port, Cranes & Neon Docks',
    accent: '#a855f7',
  },
  west_parkway: {
    name: 'CYPRESS PARKWAY',
    tagline: 'Cypress River Bridges & Neon PD HQ',
    accent: '#38bdf8',
  },
  downtown_oshkosh: {
    name: 'DOWNTOWN MAIN ST',
    tagline: 'Brick Taverns, Marquees & Fox Drawbridge',
    accent: '#f59e0b',
  },
  brooklyn: {
    name: 'BROOKLYN',
    tagline: 'Tight Older-Downtown Brick Shops & South Main',
    accent: '#fb923c',
  },
  athens: {
    name: 'ATHENS',
    tagline: 'Riverfront Commercial Quarter & 5-Story Condos',
    accent: '#38bdf8',
  },
  eaa_grounds: {
    name: 'EAA AIRFIELD GROUNDS',
    tagline: 'Far-West Runway, Airplane Museum & Fly-In Camp',
    accent: '#facc15',
  },
  lambeau_north: {
    name: 'LAMBEAU',
    tagline: 'Lambeau Field, Titletown Plaza, Ariens Hill & Game-Day Tailgating',
    accent: '#4ade80',
  },
  east_lakefront: {
    name: 'EAST SIDE LAKEFRONT',
    tagline: 'Historic Homes, Full-Shoreline Menominee Park & Marina',
    accent: '#38bdf8',
  },
  west_suburbs: {
    name: 'WEST SIDE',
    tagline: 'Quiet Residential Blocks & I-41 Causeway',
    accent: '#fb923c',
  },
  south_park: {
    name: 'SOUTH SIDE & PARK',
    tagline: 'Working-Class Blocks, Garage & South Park Pond',
    accent: '#a3e635',
  },
  fox_riverfront: {
    name: 'FOX RIVER & CAMPUS',
    tagline: 'North-Bank Black & Gold University & River Mills',
    accent: '#facc15',
  },
};

export const WEAPON_ORDER: WeaponId[] = [
  'fists',
  'stun_baton',
  'pulse_pistol',
  'scatter_shotgun',
  'plasma_smg',
  'pulse_carbine',
  'frag_grenade',
  'emp_launcher',
];

export const WEAPON_SPECS: Record<WeaponId, WeaponSpec> = {
  fists: {
    id: 'fists',
    name: 'Unarmed (Fists)',
    shortName: 'FISTS',
    damage: 10, // 5 punches to take down a 50 HP civilian
    fireCooldown: 0.34,
    projectileSpeed: 0,
    range: 36,
    spreadRad: 0,
    color: '#e2e8f0',
    isMelee: true,
    silent: true,
    cost: 0,
    ammoCost: 0,
    ammoPack: 0,
  },
  stun_baton: {
    id: 'stun_baton',
    name: 'Police Baton',
    shortName: 'BATON',
    damage: 17, // 3 baton strikes to take down a 50 HP civilian
    fireCooldown: 0.32,
    projectileSpeed: 0,
    range: 52,
    spreadRad: 0,
    color: '#cbd5e1',
    isMelee: true,
    silent: true,
    cost: 60,
    ammoCost: 0,
    ammoPack: 0,
  },
  pulse_pistol: {
    id: 'pulse_pistol',
    name: '9mm Pistol',
    shortName: '9MM',
    damage: 24,
    fireCooldown: 0.25,
    projectileSpeed: 760,
    range: 460,
    spreadRad: 0.04,
    color: '#ffd27d',
    canDriveBy: true,
    cost: 85,
    ammoCost: 25,
    ammoPack: 40,
  },
  scatter_shotgun: {
    id: 'scatter_shotgun',
    name: 'Pump Shotgun',
    shortName: 'SHOTGUN',
    damage: 16, // 5 pellets × 16 = 80 close-range punch!
    fireCooldown: 0.68,
    projectileSpeed: 720,
    range: 270,
    spreadRad: 0.28,
    pellets: 5,
    color: '#ffbe5c',
    cost: 205,
    ammoCost: 45,
    ammoPack: 16,
  },
  plasma_smg: {
    id: 'plasma_smg',
    name: 'Micro SMG',
    shortName: 'SMG',
    damage: 15,
    fireCooldown: 0.095,
    projectileSpeed: 840,
    range: 430,
    spreadRad: 0.11,
    color: '#ffd27d',
    canDriveBy: true,
    cost: 270,
    ammoCost: 45,
    ammoPack: 60,
  },
  pulse_carbine: {
    id: 'pulse_carbine',
    name: 'M4 Carbine',
    shortName: 'RIFLE',
    damage: 34,
    fireCooldown: 0.17,
    projectileSpeed: 980,
    range: 650,
    spreadRad: 0.02,
    color: '#ffe4a0',
    cost: 380,
    ammoCost: 65,
    ammoPack: 45,
  },
  frag_grenade: {
    id: 'frag_grenade',
    name: 'Frag Grenades',
    shortName: 'GRENADE',
    damage: 115,
    fireCooldown: 0.85,
    projectileSpeed: 310,
    range: 480,
    spreadRad: 0.03,
    color: '#6b7752',
    isThrowable: true,
    blastRadius: 165,
    cost: 165,
    ammoCost: 70,
    ammoPack: 5,
  },
  emp_launcher: {
    id: 'emp_launcher',
    name: 'Tactical EMP Launcher',
    shortName: 'EMP',
    damage: 52,
    fireCooldown: 0.88,
    projectileSpeed: 540,
    range: 450,
    spreadRad: 0.02,
    color: '#93c5fd',
    isEmp: true,
    empRadius: 135,
    cost: 500,
    ammoCost: 85,
    ammoPack: 8,
  },
};

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  neon_coupe: {
    kind: 'neon_coupe',
    name: 'Vipera GT Neon',
    length: 56,
    width: 26,
    maxSpeed: 445,
    reverseSpeed: 135,
    acceleration: 320,
    brakeForce: 560,
    turnRate: 2.85,
    grip: 7.4,
    driftGrip: 2.3,
    maxHealth: 135,
    mass: 1.0,
    palette: ['#9f1239', '#1d4ed8', '#0f766e', '#b45309', '#4c1d95'],
    neonColor: '#00f0ff',
  },
  cyber_muscle: {
    kind: 'cyber_muscle',
    name: 'Sunset Stallion',
    length: 58,
    width: 27,
    maxSpeed: 400,
    reverseSpeed: 130,
    acceleration: 295,
    brakeForce: 520,
    turnRate: 2.55,
    grip: 6.4,
    driftGrip: 1.9,
    maxHealth: 180,
    mass: 1.35,
    palette: ['#7f1d1d', '#1e293b', '#14532d', '#78350f', '#312e81'],
    neonColor: '#ff3ea5',
  },
  street_bike: {
    kind: 'street_bike',
    name: 'Synthwave Runner',
    length: 36,
    width: 15,
    maxSpeed: 470,
    reverseSpeed: 88,
    acceleration: 385,
    brakeForce: 620,
    turnRate: 3.55,
    grip: 9.0,
    driftGrip: 3.4,
    maxHealth: 85,
    mass: 0.55,
    palette: ['#0f766e', '#9f1239', '#b45309'],
    neonColor: '#00f5d4',
  },
  cruiser_pd: {
    kind: 'cruiser_pd',
    name: 'Neon PD Interceptor',
    length: 57,
    width: 26,
    maxSpeed: 425,
    reverseSpeed: 140,
    acceleration: 325,
    brakeForce: 575,
    turnRate: 2.85,
    grip: 7.5,
    driftGrip: 2.5,
    maxHealth: 165,
    mass: 1.25,
    palette: ['#0f172a'],
    neonColor: '#38bdf8',
  },
  city_cab: {
    kind: 'city_cab',
    name: 'San Bohr Cab',
    length: 54,
    width: 25,
    maxSpeed: 345,
    reverseSpeed: 118,
    acceleration: 245,
    brakeForce: 485,
    turnRate: 2.65,
    grip: 7.2,
    driftGrip: 2.4,
    maxHealth: 140,
    mass: 1.1,
    palette: ['#eab308'],
    neonColor: '#fbbf24',
  },
  van_cargo: {
    kind: 'van_cargo',
    name: 'Pulse Tech Van',
    length: 62,
    width: 29,
    maxSpeed: 300,
    reverseSpeed: 105,
    acceleration: 205,
    brakeForce: 455,
    turnRate: 2.18,
    grip: 6.8,
    driftGrip: 2.2,
    maxHealth: 225,
    mass: 1.7,
    palette: ['#334155', '#1e3a5f', '#3f3f46', '#475569'],
    neonColor: '#a855f7',
  },
  suv_luxury: {
    kind: 'suv_luxury',
    name: 'San Bohr Sovereign SUV',
    length: 60,
    width: 28,
    maxSpeed: 365,
    reverseSpeed: 120,
    acceleration: 255,
    brakeForce: 495,
    turnRate: 2.45,
    grip: 7.1,
    driftGrip: 2.3,
    maxHealth: 205,
    mass: 1.55,
    palette: ['#0f172a', '#1e3a5f', '#3f3f46', '#4c1d95', '#14532d'],
    neonColor: '#38bdf8',
  },
  compact_hatch: {
    kind: 'compact_hatch',
    name: 'Bayside Compact',
    length: 44,
    width: 22,
    maxSpeed: 318,
    reverseSpeed: 112,
    acceleration: 250,
    brakeForce: 510,
    turnRate: 3.15,
    grip: 7.8,
    driftGrip: 2.8,
    maxHealth: 115,
    mass: 0.85,
    palette: ['#2563eb', '#dc2626', '#16a34a', '#e2e8f0', '#ea580c'],
    neonColor: '#00f5d4',
  },
  pickup_truck: {
    kind: 'pickup_truck',
    name: '1974 Cypress Ranger Pickup',
    length: 58,
    width: 27,
    maxSpeed: 318,
    reverseSpeed: 112,
    acceleration: 245,
    brakeForce: 485,
    turnRate: 2.38,
    grip: 7.0,
    driftGrip: 2.15,
    maxHealth: 225,
    mass: 1.65,
    palette: ['#c2410c', '#3f6212', '#1d4ed8', '#b45309', '#9f1239'],
    neonColor: '#fbbf24',
  },
  vintage_convertible: {
    kind: 'vintage_convertible',
    name: 'Vice Cruiser Ragtop',
    length: 56,
    width: 25,
    maxSpeed: 390,
    reverseSpeed: 128,
    acceleration: 295,
    brakeForce: 530,
    turnRate: 2.8,
    grip: 7.3,
    driftGrip: 2.3,
    maxHealth: 135,
    mass: 1.05,
    palette: ['#f43f5e', '#14b8a6', '#a855f7', '#f59e0b', '#38bdf8'],
    neonColor: '#ff3ea5',
  },
  golf_cart: {
    kind: 'golf_cart',
    name: 'Palm Breeze Golf Cart',
    length: 34,
    width: 18,
    maxSpeed: 195,
    reverseSpeed: 82,
    acceleration: 190,
    brakeForce: 440,
    turnRate: 3.45,
    grip: 8.6,
    driftGrip: 3.6,
    maxHealth: 85,
    mass: 0.55,
    palette: ['#f8fafc', '#fef9c3', '#dcfce7'],
    neonColor: '#4ade80',
  },
  exotic_hyper: {
    kind: 'exotic_hyper',
    name: 'Solaris Apex GT',
    length: 57,
    width: 27,
    maxSpeed: 540,
    reverseSpeed: 155,
    acceleration: 440,
    brakeForce: 660,
    turnRate: 3.15,
    grip: 8.4,
    driftGrip: 2.6,
    maxHealth: 160,
    mass: 1.05,
    palette: ['#facc15'],
    neonColor: '#facc15',
  },
  cyber_truck: {
    kind: 'cyber_truck',
    name: 'CyberWedge EV',
    length: 62,
    width: 27,
    maxSpeed: 395,
    reverseSpeed: 135,
    acceleration: 350,
    brakeForce: 560,
    turnRate: 2.45,
    grip: 7.4,
    driftGrip: 2.35,
    maxHealth: 245,
    mass: 2.15,
    palette: ['#cfd6de'],
    neonColor: '#ffffff',
  },
  lake_runabout: {
    kind: 'lake_runabout',
    name: 'Winnebago Sport Runabout',
    length: 62,
    width: 26,
    maxSpeed: 375,
    reverseSpeed: 95,
    acceleration: 265,
    brakeForce: 320,
    turnRate: 2.35,
    grip: 3.1,
    driftGrip: 1.8,
    maxHealth: 190,
    mass: 1.4,
    palette: ['#dc2626', '#1e3a8a', '#0f766e', '#f8fafc'],
    neonColor: '#38bdf8',
    isBoat: true,
  },
  pontoon_boat: {
    kind: 'pontoon_boat',
    name: 'Winnebago Party Pontoon',
    length: 68,
    width: 32,
    maxSpeed: 265,
    reverseSpeed: 80,
    acceleration: 185,
    brakeForce: 270,
    turnRate: 1.95,
    grip: 3.4,
    driftGrip: 2.0,
    maxHealth: 240,
    mass: 1.9,
    palette: ['#14532d', '#1e3a8a', '#7c2d12', '#334155'],
    neonColor: '#facc15',
    isBoat: true,
  },
  // Flyable EAA Airfield airplanes (parked on the museum apron in Oshkosh).
  // length/width are the ground footprint used for collisions (fuselage, not full wingspan).
  plane_high_wing: {
    kind: 'plane_high_wing',
    name: 'Fly-In High-Wing',
    length: 110,
    width: 44,
    maxSpeed: 560,
    reverseSpeed: 30,
    acceleration: 210,
    brakeForce: 260,
    turnRate: 1.5,
    grip: 9,
    driftGrip: 9,
    maxHealth: 170,
    mass: 2.2,
    palette: ['#f8fafc'],
    neonColor: '#b91c1c',
    isPlane: true,
    takeoffSpeed: 210,
    stallSpeed: 175,
  },
  plane_cub: {
    kind: 'plane_cub',
    name: 'Yellow Taildragger',
    length: 104,
    width: 42,
    maxSpeed: 470,
    reverseSpeed: 30,
    acceleration: 200,
    brakeForce: 240,
    turnRate: 1.7,
    grip: 9,
    driftGrip: 9,
    maxHealth: 150,
    mass: 1.8,
    palette: ['#facc15'],
    neonColor: '#111827',
    isPlane: true,
    takeoffSpeed: 175,
    stallSpeed: 145,
  },
  plane_warbird: {
    kind: 'plane_warbird',
    name: 'Silver Warbird',
    length: 118,
    width: 46,
    maxSpeed: 820,
    reverseSpeed: 30,
    acceleration: 300,
    brakeForce: 280,
    turnRate: 1.35,
    grip: 9,
    driftGrip: 9,
    maxHealth: 230,
    mass: 3.0,
    palette: ['#cbd5e1'],
    neonColor: '#dc2626',
    isPlane: true,
    takeoffSpeed: 270,
    stallSpeed: 225,
  },
  plane_biplane: {
    kind: 'plane_biplane',
    name: 'Barnstormer Biplane',
    length: 106,
    width: 44,
    maxSpeed: 520,
    reverseSpeed: 30,
    acceleration: 220,
    brakeForce: 240,
    turnRate: 1.85,
    grip: 9,
    driftGrip: 9,
    maxHealth: 160,
    mass: 1.9,
    palette: ['#1e3a8a'],
    neonColor: '#f59e0b',
    isPlane: true,
    takeoffSpeed: 185,
    stallSpeed: 150,
  },
  plane_sport: {
    kind: 'plane_sport',
    name: 'Sport Cruiser',
    length: 112,
    width: 44,
    maxSpeed: 680,
    reverseSpeed: 30,
    acceleration: 250,
    brakeForce: 260,
    turnRate: 1.55,
    grip: 9,
    driftGrip: 9,
    maxHealth: 180,
    mass: 2.2,
    palette: ['#f1f5f9'],
    neonColor: '#0284c7',
    isPlane: true,
    takeoffSpeed: 230,
    stallSpeed: 190,
  },
  plane_racer: {
    kind: 'plane_racer',
    name: 'Orange Air Racer',
    length: 108,
    width: 42,
    maxSpeed: 900,
    reverseSpeed: 30,
    acceleration: 330,
    brakeForce: 280,
    turnRate: 1.7,
    grip: 9,
    driftGrip: 9,
    maxHealth: 150,
    mass: 1.9,
    palette: ['#ea580c'],
    neonColor: '#f8fafc',
    isPlane: true,
    takeoffSpeed: 280,
    stallSpeed: 230,
  },
};

export function isBoatVehicle(kind: VehicleKind): boolean {
  return Boolean(VEHICLE_SPECS[kind]?.isBoat);
}

export function isPlaneVehicle(kind: VehicleKind): boolean {
  return Boolean(VEHICLE_SPECS[kind]?.isPlane);
}

/** Visual style for each flyable airplane kind (shared by the 3D builder and the apron spawner). */
export const PLANE_VARIANTS: Record<
  string,
  { variant: 'high_wing' | 'cub' | 'warbird' | 'biplane' | 'sport' | 'racer'; metallic?: boolean; blades: 2 | 3 | 4 }
> = {
  plane_high_wing: { variant: 'high_wing', blades: 2 },
  plane_cub: { variant: 'cub', blades: 2 },
  plane_warbird: { variant: 'warbird', metallic: true, blades: 4 },
  plane_biplane: { variant: 'biplane', blades: 2 },
  plane_sport: { variant: 'sport', blades: 3 },
  plane_racer: { variant: 'racer', blades: 3 },
};

/**
 * Tie-down spots on the EAA museum apron in Oshkosh. `angle` is the world heading; every plane
 * is parked nose-west, pointing at the taxiway and the north-south runway (x = 1160).
 */
export const EAA_PLANE_SLOTS: Array<{ id: string; kind: VehicleKind; x: number; y: number; angle: number }> = [
  { id: 'eaa_plane_high_wing', kind: 'plane_high_wing', x: 1560, y: 4420, angle: Math.PI - 0.24 },
  { id: 'eaa_plane_cub', kind: 'plane_cub', x: 2020, y: 4420, angle: Math.PI + 0.18 },
  { id: 'eaa_plane_warbird', kind: 'plane_warbird', x: 1560, y: 4730, angle: Math.PI + 0.14 },
  { id: 'eaa_plane_biplane', kind: 'plane_biplane', x: 2020, y: 4730, angle: Math.PI - 0.22 },
  { id: 'eaa_plane_sport', kind: 'plane_sport', x: 1560, y: 5040, angle: Math.PI - 0.16 },
  { id: 'eaa_plane_racer', kind: 'plane_racer', x: 2020, y: 5040, angle: Math.PI + 0.26 },
];

export const SHOP_PRICES = {
  repairVehicle: 150,
  resprayCar: 150,
  refillArmor: 160,
  healFull: 120,
  groceryMeal: 35,
  marketFood: 25,
  speedUpgradeBase: 500,
  armorUpgradeBase: 500,
  nitroUpgradeBase: 450,
  spawnSuperCar: 350,
};

export const HOME_SAFE_PRICES = {
  backupVest: 120,
  medkit: 45,
  maxVests: 3,
  maxMedkits: 3,
} as const;

export interface HiddenCityPickupSpec {
  id: string;
  x: number;
  y: number;
  kind: 'weapon' | 'armor' | 'health';
  weaponId?: WeaponId;
  amount: number;
  label: string;
}

/** 10 classic GTA hidden weapon & armor pickups tucked into alleys, piers, parks & docks! */
export const HIDDEN_CITY_PICKUPS: HiddenCityPickupSpec[] = [
  { id: 'wp_palm_baton', x: 935, y: 1235, kind: 'weapon', weaponId: 'stun_baton', amount: 1, label: 'NEON STUN BATON' },
  { id: 'wp_mart_pistol', x: 3910, y: 2150, kind: 'weapon', weaponId: 'pulse_pistol', amount: 40, label: 'PULSE SIDEARM' },
  { id: 'wp_pier_shotgun', x: 7060, y: 2660, kind: 'weapon', weaponId: 'scatter_shotgun', amount: 16, label: 'STREET SCATTERGUN' },
  { id: 'wp_fountain_grenade', x: 3440, y: 2360, kind: 'weapon', weaponId: 'frag_grenade', amount: 4, label: 'CONCUSSION GRENADES (×4)' },
  { id: 'wp_marina_smg', x: 5210, y: 4520, kind: 'weapon', weaponId: 'plasma_smg', amount: 60, label: 'HYPER-PULSE SMG' },
  { id: 'wp_park_carbine', x: 4070, y: 1580, kind: 'weapon', weaponId: 'pulse_carbine', amount: 45, label: 'PRECISION CARBINE' },
  { id: 'wp_bridge_emp', x: 1840, y: 4560, kind: 'weapon', weaponId: 'emp_launcher', amount: 4, label: 'EMP ARC LAUNCHER' },
  { id: 'wp_market_armor', x: 5340, y: 2040, kind: 'armor', amount: 50, label: 'KEVLAR ARMOR VEST' },
  { id: 'wp_downtown_armor', x: 2786, y: 2480, kind: 'armor', amount: 50, label: 'KEVLAR ARMOR VEST' },
  { id: 'wp_pd_armor', x: 1015, y: 4680, kind: 'armor', amount: 50, label: 'TACTICAL PD ARMOR' },
];

/**
 * Private 3-room indoor coordinates for Jon Jon's Palm Heights House (`jon_jon_house` interior screen).
 * Shared by headless simulation collision/prompts and the 3D interior renderer.
 */
export const JON_JON_HOUSE_INTERIOR = {
  centerX: -2400,
  centerY: -2400,
  minX: -2565,
  maxX: -2235,
  minY: -2510,
  maxY: -2290,
  partitionX: -2445,
  doorwayMinY: -2425,
  doorwayMaxY: -2355,
  entrySpawn: { x: -2360, y: -2320, angle: -Math.PI / 2 },
  exitDoor: { x: -2360, y: -2295 },
  bedSpot: { x: -2495, y: -2400 },
  safeSpot: { x: -2518, y: -2324 },
  saveDeskSpot: { x: -2295, y: -2470 },
  outdoorPorch: { x: 1052, y: 1222, angle: -Math.PI / 2 },
} as const;

export interface InteriorObstacle {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Shared indoor coordinates for any enterable District Gas Station convenience store.
 * Features a subtly glowing checkout register (`$50–$327`) OR steamer hot dog roller (`$8`).
 */
export const GAS_STATION_INTERIOR = {
  centerX: -2400,
  centerY: -1200,
  minX: -2520,
  maxX: -2280,
  minY: -1295,
  maxY: -1105,
  ceilingY: 54,
  entrySpawn: { x: -2400, y: -1130, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: -1110 },
  cashierSpot: { x: -2468, y: -1274, angle: Math.PI / 2 },
  registerSpot: { x: -2468, y: -1220 },
  hotDogSpot: { x: -2328, y: -1228 },
  obstacles: [
    // Leaves open walk-around end at x > -2434 so Jon Jon can sneak behind the counter
    { minX: -2510, maxX: -2434, minY: -1258, maxY: -1236 },
    { minX: -2314, maxX: -2282, minY: -1268, maxY: -1186 },
    { minX: -2392, maxX: -2364, minY: -1224, maxY: -1164 },
  ] as InteriorObstacle[],
} as const;

/**
 * Shared indoor coordinates for any enterable Corner Store / Bodega across Bohr Bay.
 * Offers Fresh Deli Sandwiches (`$12`) OR robbing the glowing register (`$25–$135`).
 */
export const CORNER_STORE_INTERIOR = {
  centerX: -2400,
  centerY: 0,
  minX: -2505,
  maxX: -2295,
  minY: -88,
  maxY: 87,
  ceilingY: 50,
  entrySpawn: { x: -2400, y: 62, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: 79 },
  clerkSpot: { x: -2464, y: -66, angle: Math.PI / 2 },
  registerSpot: { x: -2464, y: -12 },
  deliSpot: { x: -2346, y: -20 },
  obstacles: [
    // Checkout counter (leaves open pass-through at x > -2432 so Jon Jon can reach the clerk silently)
    { minX: -2495, maxX: -2432, minY: -48, maxY: -26 },
    // East-wall fresh deli counter
    { minX: -2330, maxX: -2297, minY: -62, maxY: 22 },
    // Tightly packed neighborhood bodega shelving aisles (cozy crowded feel with clear register/deli paths!)
    { minX: -2462, maxX: -2444, minY: 12, maxY: 64 },
    { minX: -2414, maxX: -2396, minY: -40, maxY: 36 },
    { minX: -2370, maxX: -2354, minY: 4, maxY: 64 },
  ] as InteriorObstacle[],
} as const;

/**
 * Shared indoor coordinates for San Bohr Gun & Tactical (`gun_shop`).
 * Display counters & weapon racks where Jon Jon purchases weapons, ammo & armor.
 */
export const GUN_SHOP_INTERIOR = {
  centerX: -2400,
  centerY: 1200,
  minX: -2515,
  maxX: -2285,
  minY: 1110,
  maxY: 1290,
  ceilingY: 54,
  entrySpawn: { x: -2400, y: 1264, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: 1280 },
  clerkSpot: { x: -2400, y: 1132, angle: Math.PI / 2 },
  counterSpot: { x: -2400, y: 1188 },
  obstacles: [{ minX: -2485, maxX: -2315, minY: 1148, maxY: 1172 }] as InteriorObstacle[],
} as const;

/**
 * Shared indoor coordinates for enterable Chrome Retro Diners (`diner`).
 * Non-robbable sanctuary where Jon Jon can sit & order food or lay low unseen from Neon PD.
 */
export const DINER_INTERIOR = {
  centerX: -2400,
  centerY: 2400,
  minX: -2555,
  maxX: -2245,
  minY: 2290,
  maxY: 2510,
  ceilingY: 56,
  entrySpawn: { x: -2400, y: 2484, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: 2498 },
  staffSpot: { x: -2400, y: 2314, angle: Math.PI / 2 },
  counterSpot: { x: -2400, y: 2368 },
  boothSpots: [
    // Row of 4 classic red vinyl window booths (2 along west window wall, 2 along east window wall)
    {
      trigger: { x: -2476, y: 2394 },
      seatPos: { x: -2518, y: 2378, angle: Math.PI / 2 },
      standPos: { x: -2476, y: 2394 },
    },
    {
      trigger: { x: -2476, y: 2456 },
      seatPos: { x: -2518, y: 2440, angle: Math.PI / 2 },
      standPos: { x: -2476, y: 2456 },
    },
    {
      trigger: { x: -2324, y: 2394 },
      seatPos: { x: -2282, y: 2378, angle: Math.PI / 2 },
      standPos: { x: -2324, y: 2394 },
    },
    {
      trigger: { x: -2324, y: 2456 },
      seatPos: { x: -2282, y: 2440, angle: Math.PI / 2 },
      standPos: { x: -2324, y: 2456 },
    },
  ],
  obstacles: [
    // Long north chrome lunch counter
    { minX: -2492, maxX: -2308, minY: 2334, maxY: 2354 },
    // West window booths (2 tables)
    { minX: -2542, maxX: -2496, minY: 2386, maxY: 2402 },
    { minX: -2542, maxX: -2496, minY: 2448, maxY: 2464 },
    // East window booths (2 tables)
    { minX: -2304, maxX: -2258, minY: 2386, maxY: 2402 },
    { minX: -2304, maxX: -2258, minY: 2448, maxY: 2464 },
  ] as InteriorObstacle[],
} as const;

/**
 * Shared indoor coordinates for the 3-Story Interactive Parking Garage (`parking_garage`).
 * Spacious 56u headroom per story (Level 1 z=0, Level 2 z=56, Level 3 Open-Air VIP z=112)
 * connected by wide drivable ramps, stealable parked cars, and the signature yellow Solaris Apex GT!
 */
export const PARKING_GARAGE_INTERIOR = {
  centerX: -2400,
  centerY: 3600,
  minX: -2680,
  maxX: -2120,
  minY: 3410,
  maxY: 3790,
  ceilingY: 192,
  entrySpawn: { x: -2575, y: 3726, angle: 0 },
  exitZone: { x: -2620, y: 3726, radius: 82 },
  // Wide 105u Ramp 1 (south-east lane): connects Level 1 (z=0) at x=-2390 -> Level 2 (z=56) at x=-2195
  ramp1: { minX: -2390, maxX: -2195, minY: 3670, maxY: 3775, zStart: 0, zEnd: 56 },
  // Wide 105u Ramp 2 (north-east lane): connects Level 2 (z=56) at x=-2195 -> Level 3 VIP (z=112) at x=-2390
  ramp2: { minX: -2390, maxX: -2195, minY: 3425, maxY: 3530, zStart: 56, zEnd: 112 },
  // Parked stealable vehicle bays across Level 1 (z=0), Level 2 (z=56), and Level 3 VIP (z=112)
  carSpawns: [
    // Level 1 (Ground Deck)
    { x: -2565, y: 3485, z: 0, angle: Math.PI / 2, kind: 'compact_hatch' as const },
    { x: -2475, y: 3485, z: 0, angle: Math.PI / 2, kind: 'pickup_truck' as const },
    { x: -2385, y: 3585, z: 0, angle: -Math.PI / 2, kind: 'suv_luxury' as const },
    // Level 2 (Mid Deck)
    { x: -2565, y: 3600, z: 56, angle: 0, kind: 'vintage_convertible' as const },
    { x: -2475, y: 3600, z: 56, angle: 0, kind: 'cyber_muscle' as const },
    { x: -2375, y: 3600, z: 56, angle: Math.PI, kind: 'street_bike' as const },
    // Level 3 (Open-Air VIP Showcase — signature rare bright yellow Solaris Apex GT!)
    { x: -2540, y: 3500, z: 112, angle: 0, kind: 'exotic_hyper' as const, color: '#facc15' },
  ],
  obstacles: [] as InteriorObstacle[],
} as const;

/** Computes smooth deck/ramp elevation inside the 3-story parking garage based on current `(x, y, prevZ)`. */
export function getParkingGarageElevation(x: number, y: number, prevZ: number): number {
  const G = PARKING_GARAGE_INTERIOR;
  // Ramp 1: Level 1 (0) <-> Level 2 (56)
  if (x >= G.ramp1.minX && x <= G.ramp1.maxX && y >= G.ramp1.minY && y <= G.ramp1.maxY && prevZ <= 72) {
    const t = Math.max(0, Math.min(1, (x - G.ramp1.minX) / (G.ramp1.maxX - G.ramp1.minX)));
    return G.ramp1.zStart + (G.ramp1.zEnd - G.ramp1.zStart) * t;
  }
  // Ramp 2: Level 2 (56) <-> Level 3 VIP (112)
  if (x >= G.ramp2.minX && x <= G.ramp2.maxX && y >= G.ramp2.minY && y <= G.ramp2.maxY && prevZ >= 36) {
    const t = Math.max(0, Math.min(1, (G.ramp2.maxX - x) / (G.ramp2.maxX - G.ramp2.minX)));
    return G.ramp2.zStart + (G.ramp2.zEnd - G.ramp2.zStart) * t;
  }
  // Snap cleanly to nearest flat concrete deck
  if (prevZ >= 84) return 112;
  if (prevZ >= 28) return 56;
  return 0;
}

export const PROPERTY_ORDER: PropertyId[] = [
  'ocean_arcade',
  'taxi_depot',
  'neon_mart',
  'marina_docks',
  'downtown_penthouse',
];

export const PROPERTY_SPECS: Record<PropertyId, PropertySpec> = {
  ocean_arcade: {
    id: 'ocean_arcade',
    name: 'Boardwalk Neon Arcade',
    district: 'ocean_strip',
    cost: 1200,
    dailyIncome: 160,
    perk: 'Ocean Strip fast-travel hub + steady beach arcade cashflow.',
    x: 6180,
    y: 2350,
  },
  taxi_depot: {
    id: 'taxi_depot',
    name: 'San Bohr Cab Depot',
    district: 'midtown_commercial',
    cost: 2200,
    dailyIncome: 290,
    perk: 'Free San Bohr Cab dispatch & steady citywide fare cuts.',
    x: 4160,
    y: 3250,
  },
  neon_mart: {
    id: 'neon_mart',
    name: 'Neon Mart Supermarket',
    district: 'midtown_commercial',
    cost: 3600,
    dailyIncome: 460,
    perk: 'FREE food & deli meals at all Neon Mart counters + retail income.',
    x: 4220,
    y: 2560,
  },
  marina_docks: {
    id: 'marina_docks',
    name: 'Harbor Freight Marina',
    district: 'marina_bay',
    cost: 5400,
    dailyIncome: 680,
    perk: 'Port shipping revenue + Marina Bay fast-travel hub.',
    x: 4860,
    y: 4520,
  },
  downtown_penthouse: {
    id: 'downtown_penthouse',
    name: 'Vault Tower Penthouse',
    district: 'downtown_neon',
    cost: 9200,
    dailyIncome: 1150,
    perk: 'Executive Downtown hub — fast-travel & instant Wanted heat wipe!',
    x: 3180,
    y: 1960,
  },
};

export const VEHICLE_PAINT_OPTIONS: Array<{ id: string; label: string; color: string; cost: number }> = [
  { id: 'paint_midnight', label: 'Midnight Metallic', color: '#0f172a', cost: 120 },
  { id: 'paint_crimson', label: 'Candy Crimson', color: '#be123c', cost: 120 },
  { id: 'paint_miami', label: 'Miami Teal', color: '#0d9488', cost: 120 },
  { id: 'paint_gold', label: 'Solaris Gold', color: '#eab308', cost: 120 },
  { id: 'paint_pearl', label: 'Pearl White', color: '#f1f5f9', cost: 120 },
];

export function getFoodEmoji(label: string): string {
  const s = label.toLowerCase();
  if (s.includes('hot dog') || s.includes('roller') || s.includes('brat')) return '🌭';
  if (s.includes('burger')) return '🍔';
  if (s.includes('taco') || s.includes('empanada') || s.includes('burrito')) return '🌮';
  if (s.includes('pizza')) return '🍕';
  if (s.includes('sub') || s.includes('deli') || s.includes('sandwich')) return '🥪';
  if (s.includes('pancake') || s.includes('platter') || s.includes('breakfast')) return '🥞';
  if (s.includes('pie') || s.includes('shake') || s.includes('malt') || s.includes('ice cream')) return '🥧';
  if (s.includes('bakery') || s.includes('pastry') || s.includes('donut') || s.includes('pretzel')) return '🥐';
  if (s.includes('coffee') || s.includes('espresso') || s.includes('latte')) return '☕';
  if (s.includes('produce') || s.includes('fruit') || s.includes('smoothie') || s.includes('juice') || s.includes('berry')) return '🍓';
  if (s.includes('fuel') || s.includes('gas') || s.includes('snack')) return '🌭';
  return '🍽️';
}

export const STREET_REP_TIERS: StreetRepTier[] = [
  {
    tier: 1,
    title: 'Street Newcomer',
    minRep: 0,
    accent: '#94a3b8',
    discountPct: 0,
    perk: 'Standard Gun Shop pricing • Act 1 Contacts open',
  },
  {
    tier: 2,
    title: 'Block Runner',
    minRep: 450,
    accent: '#00f0ff',
    discountPct: 10,
    perk: '10% Armory discount • Act 2 City Operator unlocked',
  },
  {
    tier: 3,
    title: 'District Operator',
    minRep: 1200,
    accent: '#34d399',
    discountPct: 15,
    perk: '15% Armory discount • Act 3 Vault Heist Prep unlocked',
  },
  {
    tier: 4,
    title: 'Bohr Bay Boss',
    minRep: 2200,
    accent: '#facc15',
    discountPct: 20,
    perk: '20% Armory discount • Grand Vault Heist Finale unlocked',
  },
  {
    tier: 5,
    title: 'San Bohr Kingpin',
    minRep: 3000,
    accent: '#ff2e93',
    discountPct: 25,
    perk: '25% VIP Armory discount • Legend of San Bohr City',
  },
];

export function getStreetRepTier(rep: number): StreetRepTier {
  let current = STREET_REP_TIERS[0];
  for (const tier of STREET_REP_TIERS) {
    if (rep >= tier.minRep) current = tier;
  }
  return current;
}

export function getGunShopDiscount(rep: number): number {
  return getStreetRepTier(rep).discountPct / 100;
}

export const PROMINENT_MIN_PROPERTIES = 3;
export const PROMINENT_MIN_DAILY_INCOME = 1100;

/** Data-driven per-city rival factions (scaled seamlessly between Oshkosh and Bohr Bay). */
export const CITY_RIVALS: Record<CityId, CityRivalSpec> = {
  leonida_bay: {
    id: 'crimson_syndicate',
    cityId: 'leonida_bay',
    name: 'The Crimson Syndicate',
    shortName: 'CRIMSON SYNDICATE',
    tagline: 'Heavy-pocket smuggling syndicate controlling Marina docks & Midtown protection rackets.',
    jacketColor: '#b91c1c',
    shirtColor: '#0f172a',
    accentColor: '#fbbf24',
    turfDistricts: ['marina_bay', 'midtown_commercial'],
    contestedDistricts: ['downtown_neon'],
    markedRep: 300,
    huntedRep: 900,
    repRewardPerKill: 20,
  },
  oshkosh: {
    id: 'fox_valley_iron',
    cityId: 'oshkosh',
    name: 'The Fox Valley Ironworks',
    shortName: 'FOX VALLEY IRON',
    tagline: 'Rust-belt foundry & dockyard crew controlling South Side chop shops and riverfront runs.',
    jacketColor: '#991b1b',
    shirtColor: '#1f2937',
    accentColor: '#f59e0b',
    turfDistricts: ['brooklyn', 'south_park', 'fox_riverfront'],
    contestedDistricts: ['downtown_oshkosh', 'athens'],
    markedRep: 300,
    huntedRep: 900,
    repRewardPerKill: 20,
  },
  lambeau_north: {
    id: 'lambeau_north_neutral',
    cityId: 'lambeau_north',
    name: 'Game Day Neutral Zone',
    shortName: 'TAILGATE LOT',
    tagline: 'Green & Gold stadium grounds — rivals stay out on game day.',
    jacketColor: '#15803d',
    shirtColor: '#facc15',
    accentColor: '#4ade80',
    turfDistricts: [],
    contestedDistricts: [],
    markedRep: 999999,
    huntedRep: 999999,
    repRewardPerKill: 0,
  },
};

export function getRivalThreatStatus(
  streetRep: number,
  spec: CityRivalSpec = CITY_RIVALS.leonida_bay,
): { level: RivalThreatLevel; label: string; color: string; nextRep: number | null } {
  if (streetRep >= spec.huntedRep) {
    return { level: 'hunted', label: 'HUNTED', color: '#ff2e93', nextRep: null };
  }
  if (streetRep >= spec.markedRep) {
    return { level: 'marked', label: 'MARKED ON TURF', color: '#facc15', nextRep: spec.huntedRep };
  }
  return { level: 'unnoticed', label: 'UNNOTICED', color: '#94a3b8', nextRep: spec.markedRep };
}

/** Evaluates legitimate city prominence from owned businesses & passive daily income. */
export function getCivicProminenceStatus(ownedProperties: PropertyId[]): CivicProminenceStatus {
  const uniqueOwned = Array.from(new Set(ownedProperties));
  const ownedCount = uniqueOwned.length;
  const dailyIncome = uniqueOwned.reduce((acc, pid) => acc + (PROPERTY_SPECS[pid]?.dailyIncome ?? 0), 0);
  const isProminent =
    ownedCount >= PROMINENT_MIN_PROPERTIES || dailyIncome >= PROMINENT_MIN_DAILY_INCOME;

  if (isProminent) {
    return {
      ownedCount,
      dailyIncome,
      isProminent: true,
      label: 'PROMINENT CITIZEN',
      color: '#4ade80',
      nextHint:
        'Neon PD defends you vs. rival ambushes (0★), ignores melee/carjacking/gang kills, and enforces murder, indoor gunfire & store robberies.',
    };
  }
  const propsLeft = Math.max(0, PROMINENT_MIN_PROPERTIES - ownedCount);
  const incomeLeft = Math.max(0, PROMINENT_MIN_DAILY_INCOME - dailyIncome);
  return {
    ownedCount,
    dailyIncome,
    isProminent: false,
    label: 'PRIVATE CITIZEN',
    color: '#94a3b8',
    nextHint: `Own ${propsLeft} more business${propsLeft === 1 ? '' : 'es'} or earn +$${incomeLeft.toLocaleString()}/day passive income for Prominent Citizen status.`,
  };
}

export function createEmptyCompletedMissions(): Record<MissionId, number> {
  return {
    neon_courier: 0,
    boost_the_apex: 0,
    street_blitz: 0,
    market_defense: 0,
    bridge_convoy: 0,
    marina_takedown: 0,
    heat_runner: 0,
    skyline_signal: 0,
    vault_prep_wheels: 0,
    vault_prep_emp: 0,
    vault_circuit: 0,
  };
}

export const CONTACTS: Record<ContactId, ContactSpec> = {
  vex: {
    id: 'vex',
    name: 'Vex the Mechanic',
    role: 'Pay ’N’ Spray Fixer',
    district: 'downtown_neon',
    accent: '#00f0ff',
    tagline: 'Clean whips, wiped heat & Vault blueprints.',
    avatarBg: '#0c273b',
    skin: '#b97d56',
    hair: '#18141c',
    outfit: '#0e7490',
    shades: true,
  },
  dj_nova: {
    id: 'dj_nova',
    name: 'DJ Nova',
    role: 'Ocean Strip Underground Host',
    district: 'ocean_strip',
    accent: '#ff3ea5',
    tagline: 'Midnight street races, drops & pirate relays.',
    avatarBg: '#321238',
    skin: '#e4b792',
    hair: '#f43f5e',
    outfit: '#be185d',
    shades: false,
  },
  elena: {
    id: 'elena',
    name: 'Elena at the Docks',
    role: 'Marina Freight Broker',
    district: 'marina_bay',
    accent: '#a855f7',
    tagline: 'Port hardware, bridge convoys & heavy artillery.',
    avatarBg: '#21153d',
    skin: '#d69e74',
    hair: '#3d2817',
    outfit: '#6d28d9',
    shades: true,
  },
};

export const CAMPAIGN_MISSIONS: CampaignMissionSpec[] = [
  // Act 1 — Street Hustler
  {
    id: 'neon_courier',
    act: 1,
    order: 1,
    title: 'Neon Courier',
    contactId: 'dj_nova',
    minRep: 0,
    rewardCash: 550,
    rewardRep: 120,
    briefingLines: [
      'Move these encrypted studio drives across Downtown, Midtown & Ocean Strip before midnight.',
      'Burn rubber, {player} — three drops, tight clock, clean payday.',
    ],
  },
  {
    id: 'boost_the_apex',
    act: 1,
    order: 2,
    title: 'Boost the Apex',
    contactId: 'vex',
    minRep: 0,
    rewardCash: 700,
    rewardRep: 150,
    handoffWeapon: 'pulse_pistol',
    handoffNote: 'Vex slid a 9mm Pistol into your waistband before you rolled out.',
    briefingLines: [
      'A collector left a gold Solaris Apex GT unlocked on Downtown Blvd — snatch it.',
      'Bring it straight to my Pay ’N’ Spray bay and I’ll cut you $700 plus street cred.',
    ],
  },
  {
    id: 'street_blitz',
    act: 1,
    order: 3,
    title: 'Midnight Ocean Blitz',
    contactId: 'dj_nova',
    minRep: 0,
    rewardCash: 800,
    rewardRep: 160,
    briefingLines: [
      'Ocean Strip underground circuit is wide open — Pier, Harbor, Marina, then finish north.',
      'Bring something quick, lean into the apex, and show the coastal crews who owns the tarmac.',
    ],
  },
  {
    id: 'market_defense',
    act: 1,
    order: 4,
    title: 'Market Defense',
    contactId: 'elena',
    minRep: 0,
    rewardCash: 950,
    rewardRep: 180,
    handoffWeapon: 'scatter_shotgun',
    handoffNote: 'Elena handed you a 12-Gauge Pump Shotgun at the Midtown alley.',
    briefingLines: [
      'Crimson Syndicate enforcers are squeezing the Midtown Street Market vendors for protection money.',
      'Clear all 4 Syndicate raiders off the pedestrian strip and earn real pull across Midtown.',
    ],
  },

  // Act 2 — City Operator
  {
    id: 'bridge_convoy',
    act: 2,
    order: 5,
    title: 'Cypress Bridge Ambush',
    contactId: 'elena',
    minRep: 450,
    rewardCash: 1250,
    rewardRep: 220,
    handoffWeapon: 'plasma_smg',
    handoffNote: 'Elena dropped a loaded Micro SMG on your passenger seat.',
    briefingLines: [
      'Syndicate escrow guards are stalled on the Cypress River Bridge heading into West Parkway.',
      'Wipe all 4 bridge guards fast — expect heavy heat the second shots ring out.',
    ],
  },
  {
    id: 'marina_takedown',
    act: 2,
    order: 6,
    title: 'Marina Dock Heist',
    contactId: 'elena',
    minRep: 450,
    rewardCash: 1400,
    rewardRep: 240,
    briefingLines: [
      'Neon PD & Crimson Syndicate fixers locked down my Marina Bay Pier containers with an armed port squad.',
      'Break the blockade and clear all 4 port guards to reopen dockside smuggling lanes.',
    ],
  },
  {
    id: 'heat_runner',
    act: 2,
    order: 7,
    title: '3★ Pay ’N’ Spray Run',
    contactId: 'vex',
    minRep: 450,
    rewardCash: 1600,
    rewardRep: 260,
    briefingLines: [
      'Draw the cops out — hit two heat checkpoints through Downtown and Midtown at 3★ Wanted.',
      'Then dive into my Garage bay for a hot respray to scrub the plates clean on the clock.',
    ],
  },
  {
    id: 'skyline_signal',
    act: 2,
    order: 8,
    title: 'Skyline Blackout',
    contactId: 'dj_nova',
    minRep: 450,
    rewardCash: 1850,
    rewardRep: 280,
    handoffWeapon: 'frag_grenade',
    handoffNote: 'DJ Nova stashed 5 Frag Grenades in an alley locker for your run.',
    briefingLines: [
      'Hit three Downtown relay intersections to loop Neon PD’s dispatch feed on pirate static.',
      'They’ll trace the splice after Relay 2 — floor it to the Skyline Master Node before timeout.',
    ],
  },

  // Act 3 — Kingpin of Bohr Bay
  {
    id: 'vault_prep_wheels',
    act: 3,
    order: 9,
    title: 'Vault Prep: Getaway Route',
    contactId: 'vex',
    minRep: 1200,
    rewardCash: 1900,
    rewardRep: 320,
    briefingLines: [
      'Before we crack Vault Plaza, we dry-run the escape: Marina Docks → Vault Alley → Palm Heights Villa.',
      'Beat the clock clean so we know the exact sprint windows for the real score.',
    ],
  },
  {
    id: 'vault_prep_emp',
    act: 3,
    order: 10,
    title: 'Vault Prep: Blackout Rig',
    contactId: 'elena',
    minRep: 1200,
    prereqMissionId: 'vault_prep_wheels',
    rewardCash: 2200,
    rewardRep: 360,
    handoffWeapon: 'emp_launcher',
    handoffNote: 'Elena armed you with a Tactical EMP Launcher from Marina Customs.',
    briefingLines: [
      'My docks source hid a military EMP rig at Marina Port, guarded by federal customs units.',
      'Neutralize the 4 port guards and secure the rig — we need it to blind Vault Tower.',
    ],
  },
  {
    id: 'vault_circuit',
    act: 3,
    order: 11,
    title: 'The Grand Vault Heist',
    contactId: 'vex',
    minRep: 2200,
    prereqMissionId: 'vault_prep_emp',
    rewardCash: 5000,
    rewardRep: 750,
    briefingLines: [
      'This is it, {player} — Vault Plaza Core is live with security watching the fountain.',
      'Grab the Grand Reserve stash, survive 4★ SWAT heat, and stash the score back at your Villa.',
    ],
  },
];

export const CAMPAIGN_MISSION_MAP: Record<MissionId, CampaignMissionSpec> = Object.fromEntries(
  CAMPAIGN_MISSIONS.map((m) => [m.id, m]),
) as Record<MissionId, CampaignMissionSpec>;

export const BOUTIQUE_INTERIOR = {
  centerX: -2400,
  centerY: 4800,
  minX: -2535,
  maxX: -2265,
  minY: 4700,
  maxY: 4900,
  ceilingY: 54,
  entrySpawn: { x: -2400, y: 4872, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: 4888 },
  clerkSpot: { x: -2470, y: 4722, angle: Math.PI / 2 },
  rackSpot: { x: -2332, y: 4780 },
  mirrorSpot: { x: -2476, y: 4815 },
  obstacles: [
    { minX: -2515, maxX: -2432, minY: 4738, maxY: 4756 },
    { minX: -2418, maxX: -2382, minY: 4785, maxY: 4820 },
    { minX: -2312, maxX: -2280, minY: 4735, maxY: 4835 },
  ] as InteriorObstacle[],
} as const;

export const ARCADE_INTERIOR = {
  centerX: -2400,
  centerY: 6000,
  minX: -2550,
  maxX: -2250,
  minY: 5895,
  maxY: 6105,
  ceilingY: 56,
  entrySpawn: { x: -2400, y: 6076, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: 6092 },
  clerkSpot: { x: -2310, y: 5918, angle: Math.PI / 2 },
  prizeSpot: { x: -2310, y: 5962 },
  cabinetSpot: { x: -2470, y: 5995 },
  eastSpot: { x: -2315, y: 6025 },
  obstacles: [
    // Prize & token counter
    { minX: -2355, maxX: -2265, minY: 5930, maxY: 5948 },
    // West arcade CRT cabinet bank
    { minX: -2535, maxX: -2498, minY: 5935, maxY: 6050 },
    // Center arcade island
    { minX: -2445, maxX: -2395, minY: 5965, maxY: 6015 },
    // East 3-lane Skee-Ball alleys
    { minX: -2292, maxX: -2256, minY: 5975, maxY: 6065 },
    // North-west Neon Air Hockey table
    { minX: -2480, maxX: -2422, minY: 5904, maxY: 5932 },
  ] as InteriorObstacle[],
} as const;

export const BOUTIQUE_OUTFITS: BoutiqueOutfitSpec[] = [
  {
    id: 'sunset_linen',
    name: 'Ocean Strip Sunset Suit',
    cost: 90,
    desc: 'Relaxed pearl-white tailored blazer over a tropical coral tee.',
    jacketColor: '#e2e8f0',
    shirtColor: '#f43f5e',
    pantsColor: '#e2e8f0',
    shoeColor: '#d97706',
    shades: true,
  },
  {
    id: 'midnight_driver',
    name: 'Midnight Velocity Jacket',
    cost: 110,
    desc: 'Charcoal leather moto cut with stark ice-white tee & slick boots.',
    jacketColor: '#1e293b',
    shirtColor: '#f1f5f9',
    pantsColor: '#0f172a',
    shoeColor: '#0f172a',
    shades: true,
  },
  {
    id: 'violet_syndicate',
    name: 'Neon Velvet Lounge',
    cost: 140,
    desc: 'Deep royal plum velvet bomber paired with gold silk shirt.',
    jacketColor: '#5b21b6',
    shirtColor: '#fbbf24',
    pantsColor: '#1e293b',
    shoeColor: '#f8fafc',
    shades: false,
  },
  {
    id: 'harbor_varsity',
    name: 'Bayfront Varsity Fit',
    cost: 70,
    desc: 'Emerald varsity trim over cyan tee and crisp street sneakers.',
    jacketColor: '#065f46',
    shirtColor: '#38bdf8',
    pantsColor: '#1d3557',
    shoeColor: '#f8fafc',
    shades: false,
  },
  {
    id: 'crimson_highroller',
    name: 'Vault Tower High-Roller',
    cost: 175,
    desc: 'Executive crimson overcoat, onyx slacks & polarized shades.',
    jacketColor: '#991b1b',
    shirtColor: '#0f172a',
    pantsColor: '#0f172a',
    shoeColor: '#b91c1c',
    shades: true,
  },
  {
    id: 'palm_resort',
    name: 'Palm Heights Resort Wear',
    cost: 80,
    desc: 'Sun-bleached amber resort jacket, mint knit top & sand chinos.',
    jacketColor: '#b45309',
    shirtColor: '#34d399',
    pantsColor: '#78716c',
    shoeColor: '#f8fafc',
    shades: false,
  },
];

export const BULLSEYE_INTERIOR = {
  centerX: -2400,
  centerY: 6200,
  minX: -2700,
  maxX: -2100,
  minY: 5980,
  maxY: 6420,
  ceilingY: 64,
  entrySpawn: { x: -2400, y: 6396, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: 6408 },
  /** Starbucks-style front-corner coffee & pastry bar (`NORTHWOODS ROAST CAFÉ`). */
  cafeBaristaSpot: { x: -2622, y: 6332, angle: Math.PI / 2 },
  cafeSpot: { x: -2622, y: 6386 },
  /** 11 parallel shelving gondolas forming 12 tight walkable aisles (`aisleXs`). */
  gondolaXs: [-2620, -2576, -2532, -2488, -2444, -2400, -2356, -2312, -2268, -2224, -2180] as readonly number[],
  aisleXs: [-2660, -2598, -2554, -2510, -2466, -2422, -2378, -2334, -2290, -2246, -2202, -2140] as readonly number[],
  obstacles: [
    ...[-2620, -2576, -2532, -2488, -2444, -2400, -2356, -2312, -2268, -2224, -2180].map((gx) => ({
      minX: gx - 7,
      maxX: gx + 7,
      minY: 6045,
      maxY: 6275,
    })),
    // Front-west Starbucks-style coffee bar counter
    { minX: -2682, maxX: -2556, minY: 6344, maxY: 6366 },
    // Front-east red self-checkout bank: back wall, 3 stations, snack end caps & drink cooler
    { minX: -2336, maxX: -2101, minY: 6312, maxY: 6338 },
    // Shopping cart nest by the front door
    { minX: -2335, maxX: -2311, minY: 6392, maxY: 6406 },
  ] as InteriorObstacle[],
} as const;

export const DEBS_TAVERN_INTERIOR = {
  centerX: -2400,
  centerY: 7400,
  minX: -2552,
  maxX: -2248,
  minY: 7265,
  maxY: 7535,
  ceilingY: 40,
  entrySpawn: { x: -2400, y: 7514, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: 7528 },
  /** Cozy wrap-around mahogany corner bar in North-West quarter (`-2538..-2388, 7296..7348`). */
  bartenderSpot: { x: -2462, y: 7316, angle: Math.PI / 2 },
  barOrderSpot: { x: -2454, y: 7366 },
  /** Station where Luke (blue flamingo shirt + black mustache) waits beside the bar pass-through. */
  waiterHomeSpot: { x: -2360, y: 7322, angle: Math.PI / 2 },
  /** Coin-op corner pool table tucked into the North-East alcove. */
  poolTableCenter: { x: -2292, y: 7312 },
  /** 8 customer-sittable spots across 6 continuous back-to-back wall booths & 2 center pub high-tops. */
  tableSpots: [
    {
      label: 'Corner Booth 1 (NW Window)',
      seatKind: 'booth' as const,
      trigger: { x: -2492, y: 7406 },
      seatPos: { x: -2524, y: 7393.5, angle: Math.PI / 2 },
      standPos: { x: -2488, y: 7406 },
      waiterPos: { x: -2490, y: 7406 },
    },
    {
      label: 'Neon Booth 2 (West Rainbow)',
      seatKind: 'booth' as const,
      trigger: { x: -2492, y: 7448 },
      seatPos: { x: -2524, y: 7460.5, angle: -Math.PI / 2 },
      standPos: { x: -2488, y: 7448 },
      waiterPos: { x: -2490, y: 7448 },
    },
    {
      label: 'Corner Booth 3 (SW Window)',
      seatKind: 'booth' as const,
      trigger: { x: -2492, y: 7490 },
      seatPos: { x: -2524, y: 7477.5, angle: Math.PI / 2 },
      standPos: { x: -2488, y: 7490 },
      waiterPos: { x: -2490, y: 7490 },
    },
    {
      label: 'Poolside Booth 4 (East)',
      seatKind: 'booth' as const,
      trigger: { x: -2308, y: 7406 },
      seatPos: { x: -2276, y: 7393.5, angle: Math.PI / 2 },
      standPos: { x: -2312, y: 7406 },
      waiterPos: { x: -2310, y: 7406 },
    },
    {
      label: 'Mirror Booth 5 (East)',
      seatKind: 'booth' as const,
      trigger: { x: -2308, y: 7448 },
      seatPos: { x: -2276, y: 7460.5, angle: -Math.PI / 2 },
      standPos: { x: -2312, y: 7448 },
      waiterPos: { x: -2310, y: 7448 },
    },
    {
      label: 'Corner Booth 6 (SE Window)',
      seatKind: 'booth' as const,
      trigger: { x: -2308, y: 7490 },
      seatPos: { x: -2276, y: 7477.5, angle: Math.PI / 2 },
      standPos: { x: -2312, y: 7490 },
      waiterPos: { x: -2310, y: 7490 },
    },
    {
      label: 'Pub High-Top 7 (Bar View)',
      seatKind: 'high_top' as const,
      trigger: { x: -2418, y: 7416 },
      seatPos: { x: -2430, y: 7416, angle: Math.PI },
      standPos: { x: -2412, y: 7416 },
      waiterPos: { x: -2406, y: 7416 },
    },
    {
      label: 'Pub High-Top 8 (Center)',
      seatKind: 'high_top' as const,
      trigger: { x: -2382, y: 7464 },
      seatPos: { x: -2370, y: 7464, angle: 0 },
      standPos: { x: -2388, y: 7464 },
      waiterPos: { x: -2394, y: 7464 },
    },
  ],
  obstacles: [
    // Wrap-around mahogany bar counter (NW) + backbar cooler
    { minX: -2538, maxX: -2388, minY: 7296, maxY: 7348 },
    // North-wall glowing Wurlitzer jukebox beside waiter pass-through
    { minX: -2364, maxX: -2340, minY: 7267, maxY: 7287 },
    // Corner Pool Table (NE alcove)
    { minX: -2322, maxX: -2262, minY: 7294, maxY: 7330 },
    // West back-to-back booth bank tables (Booths 1, 2, 3 sharing tufted divider backs!)
    { minX: -2548, maxX: -2504, minY: 7398, maxY: 7414 },
    { minX: -2548, maxX: -2504, minY: 7440, maxY: 7456 },
    { minX: -2548, maxX: -2504, minY: 7482, maxY: 7498 },
    // East back-to-back booth bank tables (Booths 4, 5, 6 sharing tufted divider backs!)
    { minX: -2296, maxX: -2252, minY: 7398, maxY: 7414 },
    { minX: -2296, maxX: -2252, minY: 7440, maxY: 7456 },
    { minX: -2296, maxX: -2252, minY: 7482, maxY: 7498 },
    // 4 compact central pub high-tops flanking the entry aisle
    { minX: -2456, maxX: -2432, minY: 7406, maxY: 7426 },
    { minX: -2456, maxX: -2432, minY: 7454, maxY: 7474 },
    { minX: -2368, maxX: -2344, minY: 7406, maxY: 7426 },
    { minX: -2368, maxX: -2344, minY: 7454, maxY: 7474 },
  ] as InteriorObstacle[],
} as const;

export function getInteriorBounds(
  interior: InteriorKind,
): { minX: number; maxX: number; minY: number; maxY: number; ceilingY: number } | null {
  switch (interior) {
    case 'jon_jon_house':
      return {
        minX: JON_JON_HOUSE_INTERIOR.minX,
        maxX: JON_JON_HOUSE_INTERIOR.maxX,
        minY: JON_JON_HOUSE_INTERIOR.minY,
        maxY: JON_JON_HOUSE_INTERIOR.maxY,
        ceilingY: 62,
      };
    case 'gas_station':
      return GAS_STATION_INTERIOR;
    case 'corner_store':
      return CORNER_STORE_INTERIOR;
    case 'gun_shop':
      return GUN_SHOP_INTERIOR;
    case 'diner':
      return DINER_INTERIOR;
    case 'boutique':
      return BOUTIQUE_INTERIOR;
    case 'arcade':
      return ARCADE_INTERIOR;
    case 'parking_garage':
      return PARKING_GARAGE_INTERIOR;
    case 'bullseye_market':
      return BULLSEYE_INTERIOR;
    case 'debs_tavern':
      return DEBS_TAVERN_INTERIOR;
    case 'lecture_hall':
      return LECTURE_HALL_INTERIOR;
    default:
      return null;
  }
}
