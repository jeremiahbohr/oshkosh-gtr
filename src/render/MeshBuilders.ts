/**
 * MeshBuilders — Tier 2 Sculpted 3D Geometry builders for Bohr Bay.
 *
 * Replaces raw boxy primitives with:
 * - Beveled extruded automotive silhouettes with clearcoat PBR paint, steering front wheels,
 *   glowing HDR tailbars/headlights, side mirrors, spoilers, and ground light cones.
 * - Smooth articulated capsule/tapered humanoids for Jon Jon and pedestrians.
 * - Multi-tier Art Deco skyscrapers with glowing street-level lobbies, setbacks, HVAC roofs,
 *   and aviation beacons.
 * - Curved multi-segment palm trees and boulevard streetlamps/traffic signals.
 *
 * Isolating mesh construction here also makes future Tier 3 `.glb` model swaps a clean
 * drop-in replacement without touching `ThreeRenderer` or `WorldSimulation`.
 */

import * as THREE from 'three';
import { DEFAULT_PLAYER_AVATAR } from '../engine/Catalog';
import { clamp } from '../shared/math';
import { applyFoliageWindShader } from './FoliageShaders';
import type {
  Building,
  DistrictId,
  PalmTree,
  PlayerAvatarConfig,
  WeaponId,
} from '../shared/types';
import type { AssetRegistry, RiggedCharacterClone } from './AssetRegistry';
import {
  BEACH_STUCCO_COLORS,
  addBeachStuccoBuilding,
  getBeachPlasterTexture,
  isSanBohrDistrict,
} from './BeachCityBuilders';
import { addFoxValleyHall, addTriDeltHouse, addWeberHall } from './CampusBuilders';
import {
  ADULT_ARCHETYPES,
  type AdultArchetype,
  BEARS_FAN_ARCHETYPES,
  buildSculptedHairGroup,
  CAMPUS_STUDENT_ARCHETYPES,
  DISTRICT_PED_ARCHETYPES,
  type FacialHairStyle,
  type GarmentStyle,
  getCachedCharacterMaterial,
  getCachedCheeseheadGeo,
  getCachedPhysicalMaterial,
  getCachedPrimitiveGeo,
  getSculptedCalfGeo,
  getSculptedForearmGeo,
  getSculptedHeadGeometry,
  getSculptedHeadTexture,
  getSculptedThighGeo,
  getSculptedTorsoGeometry,
  getSculptedTorsoTexture,
  getSculptedUpperArmGeo,
  getTier4ShoeGeos,
  PACKERS_WINTER_ARCHETYPES,
  SCALPER_ARCHETYPES,
  WINTER_OSHKOSH_ARCHETYPES,
} from './HumanSculpt';
import {
  type CityTexturePack,
  createArcadeArtTexture,
  createBoutiqueArtTexture,
  createCorporateRetailSignTexture,
  createDebsPepsiStyleSignTexture,
  createInteractiveShopSignTexture,
  createNeonSignTexture,
  createPizzaShopSignTexture,
  createRainbowBeerNeonTexture,
  createShopDoorCanopyTexture,
  createShopVerticalBladeTexture,
  createWallPaintedSignTexture,
  type InteractiveSignStyle,
} from './ProceduralTextures';

export {
  buildSculptedVehicle,
  syncVehicleDriverVisual,
  type VehicleVisual,
} from './VehicleBuilders';

export interface CharacterVisual {
  group: THREE.Group;
  torsoGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee?: THREE.Group;
  rightKnee?: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow?: THREE.Group;
  rightElbow?: THREE.Group;
  headGroup?: THREE.Group;
  lodMeshes?: THREE.Object3D[];
  tier?: 3 | 4;
  weaponMesh?: THREE.Group;
  /** Distinct sculpted 3D meshes per weapon slot so Baton, Pistol, Shotgun, SMG, Rifle & Grenade look completely different! */
  weaponModels?: Partial<Record<WeaponId, THREE.Group>>;
  /** Handheld rainstorm umbrella (attached to pedestrians who carry one, toggled during rain). */
  umbrellaGroup?: THREE.Group;
  /** Present when backed by a real Tier 3 rigged & animated CC0 `.glb` character! */
  rig?: RiggedCharacterClone;
}

/** Shared realistic M67/Mk2 olive-drab segmented frag grenade mesh (used both in-hand & mid-air!). */
export function buildFragGrenadeMesh(scale = 1): THREE.Group {
  const grp = new THREE.Group();
  const oliveMat = new THREE.MeshStandardMaterial({ color: '#475b36', roughness: 0.62, metalness: 0.28 });
  const fuseMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 });
  const spoonMat = new THREE.MeshStandardMaterial({ color: '#2b3328', metalness: 0.6, roughness: 0.4 });
  const pinMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.2 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(1.15 * scale, 10, 8), oliveMat);
  body.scale.set(0.92, 1.25, 0.92);
  // Subtle pineapple waist band
  const collarRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.98 * scale, 0.14 * scale, 6, 12),
    spoonMat,
  );
  collarRing.rotation.x = Math.PI / 2;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * scale, 0.48 * scale, 0.75 * scale, 8), fuseMat);
  neck.position.y = 1.45 * scale;
  const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.32 * scale, 1.65 * scale, 0.26 * scale), spoonMat);
  spoon.position.set(0.55 * scale, 0.95 * scale, 0);
  spoon.rotation.z = -0.22;
  const pin = new THREE.Mesh(new THREE.TorusGeometry(0.35 * scale, 0.08 * scale, 6, 10), pinMat);
  pin.position.set(-0.55 * scale, 1.65 * scale, 0);
  const fuseLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.22 * scale, 6, 6),
    new THREE.MeshBasicMaterial({ color: '#ef4444' }),
  );
  fuseLed.position.set(0, 1.9 * scale, 0);

  grp.add(body, collarRing, neck, spoon, pin, fuseLed);
  return grp;
}

interface WeaponMaterialSet {
  polymerMat: THREE.MeshStandardMaterial;
  gunMetalMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  oliveMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
}

const cachedWeaponMats: { hand?: WeaponMaterialSet; pickup?: WeaponMaterialSet } = {};

function getWeaponMaterials(pickupBright: boolean): WeaponMaterialSet {
  const key = pickupBright ? 'pickup' : 'hand';
  if (cachedWeaponMats[key]) return cachedWeaponMats[key]!;
  const glow = pickupBright ? { emissive: '#3b2f0b', emissiveIntensity: 0.45 } : {};
  const set: WeaponMaterialSet = {
    polymerMat: new THREE.MeshStandardMaterial({
      color: pickupBright ? '#1f2937' : '#141820',
      metalness: pickupBright ? 0.35 : 0.25,
      roughness: pickupBright ? 0.62 : 0.78,
      ...glow,
    }),
    gunMetalMat: new THREE.MeshStandardMaterial({
      color: pickupBright ? '#3b4658' : '#2c3442',
      metalness: 0.86,
      roughness: pickupBright ? 0.28 : 0.34,
      ...glow,
    }),
    steelMat: new THREE.MeshStandardMaterial({
      color: pickupBright ? '#94a3b8' : '#64748b',
      metalness: 0.9,
      roughness: pickupBright ? 0.22 : 0.26,
      ...glow,
    }),
    oliveMat: new THREE.MeshStandardMaterial({
      color: pickupBright ? '#4d6140' : '#3b4a32',
      metalness: 0.35,
      roughness: pickupBright ? 0.58 : 0.68,
      ...glow,
    }),
    woodMat: new THREE.MeshStandardMaterial({
      color: pickupBright ? '#854d27' : '#6b3f22',
      roughness: pickupBright ? 0.62 : 0.72,
      ...glow,
    }),
  };
  cachedWeaponMats[key] = set;
  return set;
}

/** Shared articulated 3D weapon geometry used both in characters' hands and world weapon pickups. */
function buildWeaponModel(weaponId: WeaponId, pickupBright = false): THREE.Group {
  const { polymerMat, gunMetalMat, steelMat, oliveMat, woodMat } = getWeaponMaterials(pickupBright);
  const resolvedId: WeaponId = weaponId === 'fists' ? 'pulse_pistol' : weaponId;

  if (resolvedId === 'stun_baton') {
    const baton = new THREE.Group();
    const bHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 1.6, 8), polymerMat);
    bHandle.rotation.z = Math.PI / 2;
    bHandle.position.set(0.15, 0, 0);
    const bGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 8), steelMat);
    bGuard.rotation.z = Math.PI / 2;
    bGuard.position.set(0.95, 0, 0);
    const bShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.8, 8), gunMetalMat);
    bShaft.rotation.z = Math.PI / 2;
    bShaft.position.set(3.45, 0, 0);
    const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.55, 8), polymerMat);
    bCap.rotation.z = Math.PI / 2;
    bCap.position.set(6.0, 0, 0);
    const bSideStub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.35, 8), polymerMat);
    bSideStub.position.set(1.65, 0.65, 0);
    baton.add(bHandle, bGuard, bShaft, bCap, bSideStub);
    baton.rotation.z = -0.35;
    return baton;
  }

  if (resolvedId === 'scatter_shotgun') {
    const shotgun = new THREE.Group();
    const sgRec = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.05, 0.78), gunMetalMat);
    sgRec.position.set(0.6, 0.65, 0);
    const sgGrip = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.25, 0.62), woodMat);
    sgGrip.position.set(-0.65, -0.05, 0);
    sgGrip.rotation.z = 0.35;
    const sgStock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.15, 0.68), woodMat);
    sgStock.position.set(-2.3, 0.28, 0);
    sgStock.rotation.z = 0.1;
    const sgBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 6.8, 8), gunMetalMat);
    sgBarrel.rotation.z = Math.PI / 2;
    sgBarrel.position.set(4.8, 0.92, 0);
    const sgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 5.4, 8), steelMat);
    sgTube.rotation.z = Math.PI / 2;
    sgTube.position.set(4.1, 0.44, 0);
    const sgPump = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.72, 0.84), woodMat);
    sgPump.position.set(3.9, 0.38, 0);
    shotgun.add(sgRec, sgGrip, sgStock, sgBarrel, sgTube, sgPump);
    return shotgun;
  }

  if (resolvedId === 'plasma_smg') {
    const smg = new THREE.Group();
    const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.4, 0.56), polymerMat);
    sGrip.position.set(0, -0.25, 0);
    sGrip.rotation.z = 0.12;
    const sMag = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.35, 0.46), steelMat);
    sMag.position.set(0.15, -1.65, 0);
    sMag.rotation.z = 0.05;
    const sBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.12, 0.76), polymerMat);
    sBody.position.set(0.45, 0.75, 0);
    const sBoltTop = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 0.52), gunMetalMat);
    sBoltTop.position.set(0.2, 1.38, 0);
    const sBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.85, 8), gunMetalMat);
    sBarrel.rotation.z = Math.PI / 2;
    sBarrel.position.set(2.9, 0.78, 0);
    const sStock = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.42), steelMat);
    sStock.position.set(-1.7, 0.72, 0);
    smg.add(sGrip, sMag, sBody, sBoltTop, sBarrel, sStock);
    return smg;
  }

  if (resolvedId === 'pulse_carbine') {
    const rifle = new THREE.Group();
    const rGrip = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.35, 0.54), polymerMat);
    rGrip.position.set(-0.2, -0.2, 0);
    rGrip.rotation.z = 0.26;
    const rRec = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.08, 0.74), gunMetalMat);
    rRec.position.set(0.95, 0.75, 0);
    const rCarry = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 0.44), polymerMat);
    rCarry.position.set(0.65, 1.5, 0);
    const rHandguard = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 0.76), polymerMat);
    rHandguard.position.set(3.9, 0.78, 0);
    const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 2.4, 8), steelMat);
    rBarrel.rotation.z = Math.PI / 2;
    rBarrel.position.set(6.3, 0.84, 0);
    const rFrontSight = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 0.22), polymerMat);
    rFrontSight.position.set(5.5, 1.25, 0);
    const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.72, 2.15, 0.52), gunMetalMat);
    rMag.position.set(1.65, -0.65, 0);
    rMag.rotation.z = -0.2;
    const rStock = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.15, 0.6), polymerMat);
    rStock.position.set(-2.1, 0.55, 0);
    rifle.add(rGrip, rRec, rCarry, rHandguard, rBarrel, rFrontSight, rMag, rStock);
    return rifle;
  }

  if (resolvedId === 'frag_grenade') {
    const gWrap = new THREE.Group();
    const grenadeHand = buildFragGrenadeMesh(0.85);
    grenadeHand.position.set(0.1, 0.25, 0);
    gWrap.add(grenadeHand);
    return gWrap;
  }

  if (resolvedId === 'emp_launcher') {
    const emp = new THREE.Group();
    const eTube = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.78, 7.6, 10), oliveMat);
    eTube.rotation.z = Math.PI / 2;
    eTube.position.set(1.2, 0.75, 0);
    const eBell = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.78, 1.0, 10), gunMetalMat);
    eBell.rotation.z = Math.PI / 2;
    eBell.position.set(-2.9, 0.75, 0);
    const eSight = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.45), polymerMat);
    eSight.position.set(1.8, 1.7, 0);
    const eGrip = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.2, 0.52), polymerMat);
    eGrip.position.set(0.1, -0.2, 0);
    emp.add(eTube, eBell, eSight, eGrip);
    return emp;
  }

  // Default / pulse_pistol: Compact 9mm Semi-Auto Pistol
  const g = new THREE.Group();
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.48, 0.56), polymerMat);
  grip.position.set(-0.22, -0.35, 0);
  grip.rotation.z = 0.22;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.44, 0.58), polymerMat);
  frame.position.set(0.62, 0.38, 0);

  const triggerGuard = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 0.3), polymerMat);
  triggerGuard.position.set(0.55, 0.02, 0);

  const slide = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.62, 0.64), gunMetalMat);
  slide.position.set(0.7, 0.84, 0);

  const ejectionPort = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.66), steelMat);
  ejectionPort.position.set(0.55, 1.06, 0);

  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.45, 8), steelMat);
  muzzle.rotation.z = Math.PI / 2;
  muzzle.position.set(2.3, 0.78, 0);

  const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.42), steelMat);
  rearSight.position.set(-0.55, 1.2, 0);
  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.14), steelMat);
  frontSight.position.set(1.98, 1.2, 0);

  g.add(grip, frame, triggerGuard, slide, ejectionPort, muzzle, rearSight, frontSight);
  return g;
}

/** Builds a floating GTA-style 3D weapon icon shrouded in a golden yellow glow for world caches. */
export function buildWeaponPickupMesh(weaponId: WeaponId): THREE.Group {
  const root = new THREE.Group();
  const weapon = buildWeaponModel(weaponId, true);

  const box = new THREE.Box3().setFromObject(weapon);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  weapon.position.sub(center);

  const pivot = new THREE.Group();
  const maxDim = Math.max(size.x, size.y, size.z, 1);
  const targetSpan = weaponId === 'frag_grenade' ? 10.5 : 16.5;
  pivot.scale.setScalar(targetSpan / maxDim);
  pivot.rotation.set(0.14, 0, 0.22);
  pivot.add(weapon);

  const glowShell = new THREE.Mesh(
    new THREE.SphereGeometry(11.5, 18, 14),
    new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const innerCore = new THREE.Mesh(
    new THREE.SphereGeometry(6.8, 14, 10),
    new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const groundHalo = new THREE.Mesh(
    new THREE.RingGeometry(7.2, 11.4, 28),
    new THREE.MeshBasicMaterial({
      color: '#facc15',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  groundHalo.rotation.x = -Math.PI / 2;
  groundHalo.position.y = -11.5;

  root.userData.glowShell = glowShell;
  root.add(glowShell, innerCore, groundHalo, pivot);
  return root;
}

let cachedCharShadowTex: THREE.Texture | null = null;
let cachedCharShadowMat: THREE.MeshBasicMaterial | null = null;

/**
 * Builds sleek adult-proportioned Tier 4 3D characters (~1:7.5 head-to-body ratio, 24.5u tall)
 * with articulated 2-segment knees, layered 3D garments & jerseys, varied hair/beards,
 * and shared geometry/material caching + LOD metadata for smooth 60 FPS crowds.
 */
export function buildTier4Character(
  variantKey: string,
  isJonJon: boolean,
  isOfficer: boolean,
  jacketColor: string,
  accentColor: string,
  textures: CityTexturePack,
  _assets?: AssetRegistry,
  districtTheme?: DistrictId,
  isDockWorker = false,
  isRival = false,
  winterClothes = false,
  tailgateOpts?: { role?: 'pack' | 'bears' | 'scalper' | 'security'; hasCheesehead?: boolean; isDebsWaiter?: boolean; isStudent?: boolean },
): CharacterVisual {
  let hash = 0;
  for (let i = 0; i < variantKey.length; i++) hash = (hash * 31 + variantKey.charCodeAt(i)) | 0;
  const seed = Math.abs(hash);
  const pool = tailgateOpts?.isStudent
    ? CAMPUS_STUDENT_ARCHETYPES
    : tailgateOpts?.role === 'bears'
      ? BEARS_FAN_ARCHETYPES
      : tailgateOpts?.role === 'scalper'
        ? SCALPER_ARCHETYPES
        : tailgateOpts?.role === 'pack' && winterClothes
          ? PACKERS_WINTER_ARCHETYPES
          : !isJonJon && !isOfficer && !isRival && !isDockWorker && winterClothes
            ? WINTER_OSHKOSH_ARCHETYPES
            : !isJonJon && !isOfficer && !isRival && districtTheme && DISTRICT_PED_ARCHETYPES[districtTheme]
              ? DISTRICT_PED_ARCHETYPES[districtTheme]
              : ADULT_ARCHETYPES;
  const archetype = pool[seed % pool.length];
  return buildGtaAdultCharacter(
    archetype,
    isJonJon,
    isOfficer,
    jacketColor,
    accentColor,
    textures,
    undefined,
    isDockWorker,
    isRival,
    tailgateOpts,
    winterClothes,
    seed,
  );
}

/** Alias retained for callers referencing the previous builder name — returns full Tier 4 visuals. */
export const buildTier3Character = buildTier4Character;

/** Builds the customizable player protagonist with full Tier 4 body/face/hair/outfit detail. */
export function buildPlayerCharacter(
  avatar: PlayerAvatarConfig,
  textures: CityTexturePack,
): CharacterVisual {
  return buildGtaAdultCharacter(
    ADULT_ARCHETYPES[0],
    true,
    false,
    avatar.jacketColor,
    avatar.shirtColor,
    textures,
    avatar,
    false,
    false,
    undefined,
    false,
    0,
  );
}

/** Builds a sleek Tier 4 adult-proportioned articulated humanoid (~1:7.5 head ratio). */
function buildGtaAdultCharacter(
  arch: AdultArchetype,
  isJonJon: boolean,
  isOfficer: boolean,
  _fallbackJacket: string,
  _fallbackAccent: string,
  textures: CityTexturePack,
  playerAvatar?: PlayerAvatarConfig,
  isDockWorker = false,
  isRival = false,
  tailgateOpts?: { role?: 'pack' | 'bears' | 'scalper' | 'security'; hasCheesehead?: boolean; isDebsWaiter?: boolean; isStudent?: boolean },
  winterClothes = false,
  variantSeed = 0,
): CharacterVisual {
  const group = new THREE.Group();
  const lodMeshes: THREE.Object3D[] = [];

  if (!cachedCharShadowMat || cachedCharShadowTex !== textures.contactShadow) {
    cachedCharShadowTex = textures.contactShadow;
    cachedCharShadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    });
  }
  const shadow = new THREE.Mesh(
    getCachedPrimitiveGeo('char_shadow_plane', () => new THREE.PlaneGeometry(14, 14)),
    cachedCharShadowMat,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.45;
  group.add(shadow);

  const av = isJonJon ? (playerAvatar ?? DEFAULT_PLAYER_AVATAR) : null;
  const isDebsWaiter = Boolean(tailgateOpts?.isDebsWaiter);
  const gender = av ? av.gender : isDebsWaiter ? 'male' : !isOfficer && Boolean(arch.slimBuild) ? 'female' : 'male';
  const isFemale = gender === 'female';
  const bodyType = av ? av.bodyType : isFemale ? 'slim' : 'athletic';
  const faceStyle = av ? av.faceStyle : 'classic';
  const wScale = bodyType === 'slim' ? 0.87 : bodyType === 'broad' ? 1.15 : 1.0;
  const shoulderScale = isFemale ? wScale * 0.84 : wScale;
  const hipScale = isFemale ? wScale * 1.04 : wScale;
  const armScale = isFemale ? wScale * 0.82 : wScale;
  const legScale = isFemale ? wScale * 0.92 : wScale;

  const skinColor = av ? av.skinTone : isDebsWaiter ? '#e6ba98' : arch.skin;
  const jacketHex = av
    ? av.jacketColor
    : isDebsWaiter
      ? '#2563eb'
      : isOfficer
        ? '#172554'
        : isRival
          ? _fallbackJacket || '#b91c1c'
          : isDockWorker
            ? _fallbackJacket || '#c6ff00'
            : arch.jacket;
  const shirtHex = av ? av.shirtColor : isDebsWaiter ? '#f472b6' : isOfficer ? '#1e3a8a' : isRival ? '#0f172a' : arch.shirt;
  const pantsHex = av ? av.pantsColor : isDebsWaiter ? '#1e293b' : isOfficer ? '#0f172a' : isRival ? '#111827' : arch.pants;
  const shoeHex = av ? av.shoeColor : isDebsWaiter ? '#090d16' : isOfficer ? '#090d16' : isRival ? '#090d16' : arch.shoes;
  const hairHex = av ? av.hairColor : isDebsWaiter ? '#0f172a' : isOfficer ? '#1c1917' : arch.hair;

  const garment: GarmentStyle = isDebsWaiter
    ? 'flamingo_shirt'
    : isOfficer
      ? 'officer'
      : isJonJon || isDockWorker || isRival
        ? 'jacket'
        : winterClothes && arch.garment !== 'jersey'
          ? 'winter_coat'
          : tailgateOpts?.role === 'pack' || tailgateOpts?.role === 'bears'
            ? (arch.garment ?? 'jersey')
            : (arch.garment ?? 'jacket');
  const packNums = ['12', '4', '92', '10', '87', '33', '80', '66'] as const;
  const bearsNums = ['34', '54', '85', '18', '9'] as const;
  const jerseyNumber =
    garment === 'jersey'
      ? (arch.jerseyNumber ??
        (tailgateOpts?.role === 'bears'
          ? bearsNums[variantSeed % bearsNums.length]
          : packNums[variantSeed % packNums.length]))
      : undefined;
  const wearShorts =
    !isDebsWaiter && !isJonJon && !isOfficer && !isRival && !isDockWorker && !winterClothes && Boolean(arch.shorts);
  const facialHair: FacialHairStyle | undefined = isDebsWaiter
    ? 'mustache'
    : isOfficer
      ? variantSeed % 3 === 0
        ? 'mustache'
        : 'none'
      : isJonJon
        ? undefined
        : arch.facialHair;
  const accessory = isOfficer || isJonJon || isDockWorker || isRival ? 'none' : (arch.accessory ?? 'none');
  const effectiveFacialKey = isFemale
    ? 'none'
    : (facialHair ?? (faceStyle === 'bearded' ? 'beard' : faceStyle === 'sharp' ? 'stubble' : 'none'));

  const skinMat = getCachedCharacterMaterial(
    `skin_${skinColor.toLowerCase()}`,
    () => new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.62 }),
  );
  const headMat = getCachedCharacterMaterial(
    `head_${gender}_${faceStyle}_${effectiveFacialKey}_${skinColor.toLowerCase()}_${hairHex.toLowerCase()}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: getSculptedHeadTexture(gender, faceStyle, skinColor, hairHex, facialHair),
        roughness: 0.58,
      }),
  );
  const torsoMat = getCachedCharacterMaterial(
    `torso_${jacketHex}_${shirtHex}_${pantsHex}_${isOfficer}_${isFemale}_${garment}_${jerseyNumber ?? ''}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: getSculptedTorsoTexture(jacketHex, shirtHex, pantsHex, isOfficer, isFemale, garment, jerseyNumber),
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.3,
        roughness: isJonJon || garment === 'winter_coat' ? 0.46 : 0.7,
        metalness: isJonJon ? 0.1 : garment === 'winter_coat' ? 0.08 : 0.04,
      }),
  );
  const jacketMat = getCachedCharacterMaterial(
    `jacket_${jacketHex.toLowerCase()}_${isJonJon ? 'jj' : garment === 'winter_coat' ? 'wc' : 'c'}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: jacketHex,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.32,
        roughness: isJonJon || garment === 'winter_coat' ? 0.44 : 0.72,
        metalness: isJonJon ? 0.12 : 0.04,
      }),
  );
  const shirtMat = getCachedCharacterMaterial(
    `shirt_${shirtHex.toLowerCase()}`,
    () => new THREE.MeshStandardMaterial({ color: shirtHex, roughness: 0.65 }),
  );
  const pantsMat = getCachedCharacterMaterial(
    `pants_${pantsHex.toLowerCase()}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: pantsHex,
        map: textures.denimMap,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.3,
        roughness: 0.82,
      }),
  );
  const shoeMat = getCachedCharacterMaterial(
    `shoe_${shoeHex.toLowerCase()}`,
    () => new THREE.MeshStandardMaterial({ color: shoeHex, roughness: 0.48 }),
  );
  const soleMat = getCachedCharacterMaterial(
    `sole_${isOfficer ? 'cop' : 'civ'}`,
    () => new THREE.MeshStandardMaterial({ color: isOfficer ? '#111827' : '#f8fafc', roughness: 0.82 }),
  );
  const beltMat = getCachedCharacterMaterial(
    'char_belt',
    () => new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.42, metalness: 0.32 }),
  );
  const hairMat = getCachedCharacterMaterial(
    `hair_${hairHex.toLowerCase()}`,
    () =>
      new THREE.MeshStandardMaterial({
        color: hairHex,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.25,
        roughness: 0.74,
      }),
  );
  const sockMat = getCachedCharacterMaterial(
    'char_sock_white',
    () => new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 }),
  );
  const goldMetalMat = getCachedCharacterMaterial(
    'char_gold_metal',
    () => new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.92, roughness: 0.18 }),
  );
  const silverMetalMat = getCachedCharacterMaterial(
    'char_silver_metal',
    () => new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.88, roughness: 0.22 }),
  );

  // 1. Articulated 2-segment Tier 4 legs (thigh + rotating knee joint + calf + layered sneaker/sock!)
  const thighGeo = getSculptedThighGeo(legScale, isFemale);
  const calfGeo = getSculptedCalfGeo(legScale, isFemale);
  const shoeGeos = getTier4ShoeGeos(legScale);
  const legScaleKey = legScale.toFixed(2);

  const buildLeg = (zOffset: number): { leg: THREE.Group; knee: THREE.Group } => {
    const leg = new THREE.Group();
    leg.position.set(0, 11.7, zOffset * hipScale);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    leg.add(thigh);

    if (wearShorts) {
      const hem = new THREE.Mesh(
        getCachedPrimitiveGeo(
          `shorts_hem_${legScaleKey}`,
          () => new THREE.CylinderGeometry(1.12 * legScale, 1.16 * legScale, 0.44, 12),
        ),
        pantsMat,
      );
      hem.position.set(0, -4.15, 0);
      leg.add(hem);
    }

    const knee = new THREE.Group();
    knee.position.set(0, -5.3, 0);

    const calf = new THREE.Mesh(calfGeo, wearShorts ? skinMat : pantsMat);
    calf.castShadow = true;
    knee.add(calf);

    if (wearShorts) {
      const sock = new THREE.Mesh(
        getCachedPrimitiveGeo(
          `ankle_sock_${legScaleKey}`,
          () => new THREE.CylinderGeometry(0.76 * legScale, 0.72 * legScale, 1.35, 10),
        ),
        sockMat,
      );
      sock.position.set(0, -4.62, 0);
      knee.add(sock);
    }

    const shoeBody = new THREE.Mesh(shoeGeos.upper, shoeMat);
    shoeBody.rotation.z = Math.PI / 2;
    shoeBody.scale.set(0.84, 1.0, 1.06);
    shoeBody.position.set(0.62, -5.52, 0);
    shoeBody.castShadow = true;

    const shoeSole = new THREE.Mesh(shoeGeos.midsole, soleMat);
    shoeSole.rotation.z = Math.PI / 2;
    shoeSole.scale.set(0.42, 1.0, 1.08);
    shoeSole.position.set(0.64, -6.05, 0);

    const toeCap = new THREE.Mesh(shoeGeos.toeCap, soleMat);
    toeCap.scale.set(1.05, 0.62, 0.96);
    toeCap.position.set(1.42, -5.62, 0);

    const heelTab = new THREE.Mesh(shoeGeos.heelTab, wearShorts || !isOfficer ? shirtMat : shoeMat);
    heelTab.position.set(-0.36, -5.22, 0);

    const tongue = new THREE.Mesh(shoeGeos.tongue, shoeMat);
    tongue.rotation.z = 0.28;
    tongue.position.set(0.45, -4.92, 0);

    lodMeshes.push(toeCap, heelTab, tongue);
    knee.add(shoeBody, shoeSole, toeCap, heelTab, tongue);
    leg.add(knee);
    return { leg, knee };
  };

  const { leg: leftLeg, knee: leftKnee } = buildLeg(-1.42);
  const { leg: rightLeg, knee: rightKnee } = buildLeg(1.42);
  group.add(leftLeg, rightLeg);

  // 2. Single continuous smooth anatomical torso + pelvis mesh + layered 3D Tier 4 garments!
  const torsoGroup = new THREE.Group();
  group.add(torsoGroup);

  const torsoMesh = new THREE.Mesh(getSculptedTorsoGeometry(gender, bodyType), torsoMat);
  torsoMesh.castShadow = true;
  torsoGroup.add(torsoMesh);

  if (isOfficer) {
    const holster = new THREE.Mesh(
      getCachedPrimitiveGeo('cop_holster', () => new THREE.CapsuleGeometry(0.45, 1.3, 6, 8)),
      beltMat,
    );
    holster.position.set(0.25, 12.1, 2.85 * wScale);
    const radioMic = new THREE.Mesh(
      getCachedPrimitiveGeo('cop_mic', () => new THREE.CapsuleGeometry(0.24, 0.45, 4, 6)),
      beltMat,
    );
    radioMic.position.set(1.65 * wScale, 19.2, 1.5 * wScale);
    torsoGroup.add(holster, radioMic);

    // 3D Shoulder epaulets + utility belt pouches
    const epauletGeo = getCachedPrimitiveGeo('cop_epaulet', () => new THREE.BoxGeometry(1.7, 0.24, 0.72));
    const pouchGeo = getCachedPrimitiveGeo('cop_pouch', () => new THREE.BoxGeometry(0.75, 1.15, 0.95));
    for (const sz of [-1, 1]) {
      const ep = new THREE.Mesh(epauletGeo, beltMat);
      ep.position.set(0, 20.32, sz * 2.15 * wScale);
      const pouch = new THREE.Mesh(pouchGeo, beltMat);
      pouch.position.set(0.95 * wScale, 12.25, sz * 2.45 * wScale);
      lodMeshes.push(ep, pouch);
      torsoGroup.add(ep, pouch);
    }

    if (tailgateOpts?.role === 'security') {
      const secVestMat = getCachedCharacterMaterial(
        'lam_sec_vest',
        () =>
          new THREE.MeshStandardMaterial({
            color: '#eab308',
            emissive: '#854d0e',
            emissiveIntensity: 0.25,
            roughness: 0.48,
          }),
      );
      const secVest = new THREE.Mesh(
        getCachedPrimitiveGeo(
          `vest_${wScale.toFixed(2)}`,
          () => new THREE.CylinderGeometry(2.14 * wScale, 2.0 * wScale, 5.2, 14),
        ),
        secVestMat,
      );
      secVest.scale.set(0.84, 1.0, 1.32);
      secVest.position.set(0, 16.5, 0);
      const secStripe = new THREE.Mesh(
        getCachedPrimitiveGeo(
          `vest_band_${wScale.toFixed(2)}`,
          () => new THREE.CylinderGeometry(2.18 * wScale, 2.15 * wScale, 0.72, 14),
        ),
        beltMat,
      );
      secStripe.scale.set(0.85, 1.0, 1.34);
      secStripe.position.set(0, 16.5, 0);
      torsoGroup.add(secVest, secStripe);
    }
  } else if (isDockWorker) {
    const vestMat = getCachedCharacterMaterial(
      `dock_vest_${jacketHex.toLowerCase()}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: jacketHex,
          emissive: jacketHex,
          emissiveIntensity: 0.24,
          roughness: 0.46,
        }),
    );
    const reflMat = getCachedCharacterMaterial(
      'dock_refl',
      () => new THREE.MeshStandardMaterial({ color: '#f8fafc', emissive: '#e2e8f0', emissiveIntensity: 0.22 }),
    );
    const vestShell = new THREE.Mesh(
      getCachedPrimitiveGeo(
        `vest_${wScale.toFixed(2)}`,
        () => new THREE.CylinderGeometry(2.12 * wScale, 1.98 * wScale, 5.2, 14),
      ),
      vestMat,
    );
    vestShell.scale.set(0.84, 1.0, 1.32);
    vestShell.position.set(0, 16.5, 0);

    for (const ry of [14.9, 16.9]) {
      const band = new THREE.Mesh(
        getCachedPrimitiveGeo(
          `vest_band_${wScale.toFixed(2)}`,
          () => new THREE.CylinderGeometry(2.17 * wScale, 2.13 * wScale, 0.56, 14),
        ),
        reflMat,
      );
      band.scale.set(0.85, 1.0, 1.34);
      band.position.set(0, ry, 0);
      torsoGroup.add(band);
    }
    const strapGeo = getCachedPrimitiveGeo('dock_strap', () => new THREE.BoxGeometry(0.18, 2.9, 0.55));
    for (const sz of [-0.95, 0.95]) {
      const strap = new THREE.Mesh(strapGeo, reflMat);
      strap.position.set(1.62 * wScale, 17.9, sz * wScale);
      const backStrap = new THREE.Mesh(strapGeo, reflMat);
      backStrap.position.set(-1.62 * wScale, 17.9, sz * wScale);
      torsoGroup.add(strap, backStrap);
    }
    torsoGroup.add(vestShell);
  } else if (isRival) {
    const rivalAccentHex = _fallbackAccent || '#fbbf24';
    const trimMat = getCachedCharacterMaterial(
      `rival_trim_${rivalAccentHex.toLowerCase()}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: rivalAccentHex,
          emissive: rivalAccentHex,
          emissiveIntensity: 0.16,
          metalness: 0.72,
          roughness: 0.28,
        }),
    );
    const shoulderTrimGeo = getCachedPrimitiveGeo(
      `rival_trim_geo_${wScale.toFixed(2)}`,
      () => new THREE.BoxGeometry(2.1 * wScale, 0.36, 0.72 * wScale),
    );
    for (const sz of [-1.25, 1.25]) {
      const shoulderTrim = new THREE.Mesh(shoulderTrimGeo, trimMat);
      shoulderTrim.position.set(0, 20.1, sz * wScale);
      torsoGroup.add(shoulderTrim);
    }
    const collarBand = new THREE.Mesh(
      getCachedPrimitiveGeo(
        `rival_collar_${wScale.toFixed(2)}`,
        () => new THREE.CylinderGeometry(1.52 * wScale, 1.62 * wScale, 0.42, 12),
      ),
      trimMat,
    );
    collarBand.position.set(0, 20.3, 0);
    torsoGroup.add(collarBand);
  }

  // Tier 4 Layered 3D Garment Meshes (collars, lapels, folded hoods, scarves, chains, backpacks)
  if (!isOfficer && !isDockWorker) {
    if (garment === 'jacket' || garment === 'suit' || garment === 'winter_coat') {
      const collarRing = new THREE.Mesh(
        getCachedPrimitiveGeo(
          `garment_collar_${wScale.toFixed(2)}`,
          () => new THREE.TorusGeometry(1.16 * wScale, 0.24, 6, 14, Math.PI * 1.45),
        ),
        jacketMat,
      );
      collarRing.rotation.x = Math.PI / 2;
      collarRing.rotation.z = Math.PI * 0.28;
      collarRing.position.set(-0.08, 20.88, 0);
      lodMeshes.push(collarRing);
      torsoGroup.add(collarRing);

      if (garment === 'jacket' || garment === 'suit') {
        const lapelGeo = getCachedPrimitiveGeo('garment_lapel', () => new THREE.BoxGeometry(0.28, 3.6, 0.44));
        for (const sz of [-1, 1]) {
          const lapel = new THREE.Mesh(lapelGeo, jacketMat);
          lapel.position.set(1.72 * wScale, 18.6, sz * 0.78 * wScale);
          lapel.rotation.x = sz * -0.14;
          lapel.rotation.z = -0.12;
          lodMeshes.push(lapel);
          torsoGroup.add(lapel);
        }
      }
    }

    if (garment === 'hoodie' || garment === 'winter_coat') {
      const hoodBack = new THREE.Mesh(
        getCachedPrimitiveGeo('garment_hood', () => new THREE.TorusGeometry(1.22, 0.52, 8, 14, Math.PI * 1.35)),
        jacketMat,
      );
      hoodBack.rotation.x = Math.PI / 2 + 0.32;
      hoodBack.rotation.z = Math.PI * 0.32;
      hoodBack.position.set(-0.55 * wScale, 20.42, 0);
      hoodBack.scale.set(1.02 * wScale, 1.0, 1.15);
      lodMeshes.push(hoodBack);
      torsoGroup.add(hoodBack);
    }

    if (winterClothes || accessory === 'scarf') {
      const scarfHex =
        shirtHex.toLowerCase() === jacketHex.toLowerCase() ? '#f8fafc' : shirtHex;
      const scarfMat = getCachedCharacterMaterial(
        `scarf_${scarfHex.toLowerCase()}`,
        () =>
          new THREE.MeshStandardMaterial({
            color: scarfHex,
            bumpMap: textures.fabricWeaveBump,
            bumpScale: 0.42,
            roughness: 0.86,
          }),
      );
      const scarfRing = new THREE.Mesh(
        getCachedPrimitiveGeo('garment_scarf_ring', () => new THREE.TorusGeometry(1.24, 0.36, 8, 16)),
        scarfMat,
      );
      scarfRing.rotation.x = Math.PI / 2;
      scarfRing.position.set(0.05, 20.92, 0);
      const scarfTail = new THREE.Mesh(
        getCachedPrimitiveGeo('garment_scarf_tail', () => new THREE.BoxGeometry(0.32, 2.8, 0.78)),
        scarfMat,
      );
      scarfTail.position.set(1.82 * wScale, 18.6, 0.48);
      scarfTail.rotation.z = -0.18;
      lodMeshes.push(scarfRing, scarfTail);
      torsoGroup.add(scarfRing, scarfTail);
    }

    if (isJonJon || accessory === 'chain') {
      const chainRing = new THREE.Mesh(
        getCachedPrimitiveGeo('garment_chain', () => new THREE.TorusGeometry(0.78, 0.09, 6, 14)),
        isJonJon ? goldMetalMat : silverMetalMat,
      );
      chainRing.rotation.set(Math.PI / 2 - 0.56, 0, 0);
      chainRing.position.set(1.36 * wScale, 19.65, 0);
      lodMeshes.push(chainRing);
      torsoGroup.add(chainRing);
    }

    if (accessory === 'backpack') {
      const packMat = getCachedCharacterMaterial(
        'char_backpack_dark',
        () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.72 }),
      );
      const packBody = new THREE.Mesh(
        getCachedPrimitiveGeo('char_pack_body', () => new THREE.CapsuleGeometry(1.55, 2.6, 6, 10)),
        packMat,
      );
      packBody.scale.set(0.68, 1.0, 1.15);
      packBody.position.set(-2.35 * wScale, 16.6, 0);
      const packPocket = new THREE.Mesh(
        getCachedPrimitiveGeo('char_pack_pocket', () => new THREE.BoxGeometry(0.85, 2.1, 2.35)),
        jacketMat,
      );
      packPocket.position.set(-3.1 * wScale, 15.7, 0);
      const strapGeo = getCachedPrimitiveGeo('char_pack_strap', () => new THREE.BoxGeometry(1.7, 3.8, 0.42));
      for (const sz of [-1, 1]) {
        const st = new THREE.Mesh(strapGeo, packMat);
        st.position.set(0, 17.8, sz * 1.48 * shoulderScale);
        lodMeshes.push(st);
        torsoGroup.add(st);
      }
      lodMeshes.push(packBody, packPocket);
      torsoGroup.add(packBody, packPocket);
    }
  }

  // 3. Smooth anatomical Tier 4 arms (deltoid -> bicep -> elbow -> forearm -> sculpted rounded hand!)
  const upperArmGeo = getSculptedUpperArmGeo(armScale);
  const forearmGeo = getSculptedForearmGeo(armScale);
  const armScaleKey = armScale.toFixed(2);
  const sleeveForearmMat =
    isOfficer || isJonJon || isRival || garment === 'hoodie' || garment === 'suit' || garment === 'winter_coat'
      ? jacketMat
      : garment === 'jersey' || garment === 'polo' || garment === 'flamingo_shirt'
        ? skinMat
        : isDockWorker
          ? skinMat
          : jacketMat;

  const buildArm = (zOffset: number, isLeft: boolean): { arm: THREE.Group; elbow: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(0, 19.55, zOffset * shoulderScale);

    const upperArm = new THREE.Mesh(upperArmGeo, jacketMat);
    upperArm.castShadow = true;
    arm.add(upperArm);

    if (garment === 'jersey') {
      const stripe = new THREE.Mesh(
        getCachedPrimitiveGeo(
          `jersey_stripe_${armScaleKey}`,
          () => new THREE.CylinderGeometry(0.95 * armScale, 0.92 * armScale, 0.56, 12),
        ),
        shirtMat,
      );
      stripe.position.set(0, -2.55, 0);
      lodMeshes.push(stripe);
      arm.add(stripe);
    }

    const elbow = new THREE.Group();
    elbow.position.set(0, -4.3, 0);
    const forearm = new THREE.Mesh(forearmGeo, sleeveForearmMat);
    forearm.castShadow = true;

    const hand = new THREE.Mesh(
      getCachedPrimitiveGeo(
        `hand_${armScaleKey}`,
        () => new THREE.CapsuleGeometry(0.42 * armScale, 0.62, 6, 10),
      ),
      skinMat,
    );
    hand.scale.set(1.1, 1.0, 0.74);
    hand.position.set(0.06, -4.45, 0);
    const thumb = new THREE.Mesh(
      getCachedPrimitiveGeo(
        `thumb_${armScaleKey}`,
        () => new THREE.CapsuleGeometry(0.16 * armScale, 0.34, 4, 6),
      ),
      skinMat,
    );
    thumb.position.set(0.45 * armScale, -4.25, zOffset < 0 ? 0.2 : -0.2);
    thumb.rotation.z = 0.55;

    if (isLeft && (isJonJon || accessory === 'watch')) {
      const band = new THREE.Mesh(
        getCachedPrimitiveGeo(
          `watch_band_${armScaleKey}`,
          () => new THREE.CylinderGeometry(0.58 * armScale, 0.56 * armScale, 0.42, 10),
        ),
        isJonJon ? goldMetalMat : silverMetalMat,
      );
      band.position.set(0, -3.72, 0);
      const face = new THREE.Mesh(
        getCachedPrimitiveGeo('watch_face', () => new THREE.CylinderGeometry(0.26, 0.26, 0.16, 10)),
        beltMat,
      );
      face.rotation.z = Math.PI / 2;
      face.position.set(0.54 * armScale, -3.72, 0);
      lodMeshes.push(band, face);
      elbow.add(band, face);
    }

    elbow.add(forearm, hand, thumb);
    arm.add(elbow);
    return { arm, elbow };
  };

  const { arm: leftArm, elbow: leftElbow } = buildArm(isFemale ? -3.05 : -3.32, true);
  const { arm: rightArm, elbow: rightElbow } = buildArm(isFemale ? 3.05 : 3.32, false);
  torsoGroup.add(leftArm, rightArm);

  // 4. Smooth tapered neck + SINGLE CONTINUOUS SCULPTED 3D HEAD
  const neck = new THREE.Mesh(
    getCachedPrimitiveGeo(
      `neck_${isFemale ? 'f' : 'm'}`,
      () => new THREE.CylinderGeometry(isFemale ? 0.72 : 0.88, isFemale ? 0.9 : 1.08, 1.48, 14),
    ),
    skinMat,
  );
  neck.position.set(-0.04, 21.35, 0);
  torsoGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0.06, 22.92, 0);

  const headMesh = new THREE.Mesh(getSculptedHeadGeometry(gender, faceStyle), headMat);
  headMesh.castShadow = true;

  const earZ = faceStyle === 'soft' ? 1.38 : isFemale ? 1.2 : 1.28;
  const earGeo = getCachedPrimitiveGeo('char_ear', () => new THREE.SphereGeometry(0.29, 10, 8));
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.58, 1.22, 0.46);
  earL.position.set(-0.14, -0.02, -earZ);
  const earR = new THREE.Mesh(earGeo, skinMat);
  earR.scale.set(0.58, 1.22, 0.46);
  earR.position.set(-0.14, -0.02, earZ);

  headGroup.add(headMesh, earL, earR);

  if (isDebsWaiter) {
    // 3D sculptural thick black mustache under the nose so server Luke's signature stache pops clearly
    const stacheMat = getCachedCharacterMaterial(
      'debs_luke_stache',
      () => new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.72 }),
    );
    const stacheHalfGeo = getCachedPrimitiveGeo('luke_stache_half', () => new THREE.CapsuleGeometry(0.14, 0.36, 4, 8));
    for (const dir of [-1, 1]) {
      const wing = new THREE.Mesh(stacheHalfGeo, stacheMat);
      wing.rotation.x = Math.PI / 2 + dir * 0.28;
      wing.position.set(1.46, -0.34, dir * 0.22);
      headGroup.add(wing);
    }
    const centerStache = new THREE.Mesh(
      getCachedPrimitiveGeo('luke_stache_mid', () => new THREE.BoxGeometry(0.24, 0.22, 0.44)),
      stacheMat,
    );
    centerStache.position.set(1.48, -0.3, 0);
    headGroup.add(centerStache);
  }

  if (isFemale) {
    if (faceStyle === 'glam') {
      const hoopGeo = getCachedPrimitiveGeo('ear_hoop', () => new THREE.TorusGeometry(0.26, 0.055, 8, 14));
      const hoopL = new THREE.Mesh(hoopGeo, goldMetalMat);
      hoopL.rotation.y = Math.PI / 2;
      hoopL.position.set(-0.12, -0.4, -(earZ + 0.06));
      const hoopR = new THREE.Mesh(hoopGeo, goldMetalMat);
      hoopR.rotation.y = Math.PI / 2;
      hoopR.position.set(-0.12, -0.4, earZ + 0.06);
      lodMeshes.push(hoopL, hoopR);
      headGroup.add(hoopL, hoopR);
    } else {
      const studGeo = getCachedPrimitiveGeo('ear_stud', () => new THREE.SphereGeometry(0.11, 8, 8));
      const studL = new THREE.Mesh(studGeo, goldMetalMat);
      studL.position.set(-0.08, -0.26, -(earZ + 0.06));
      const studR = new THREE.Mesh(studGeo, goldMetalMat);
      studR.position.set(-0.08, -0.26, earZ + 0.06);
      lodMeshes.push(studL, studR);
      headGroup.add(studL, studR);
    }
  }

  const wearShades = av ? av.shades : !isDebsWaiter && (isOfficer || isRival || Boolean(arch.shades));
  if (wearShades) {
    const shadeMat = getCachedPhysicalMaterial(
      'char_shades_lens',
      () =>
        new THREE.MeshPhysicalMaterial({
          color: '#060912',
          metalness: 0.88,
          roughness: 0.08,
          clearcoat: 1.0,
          envMapIntensity: 2.0,
        }),
    );
    const lensGeo = getCachedPrimitiveGeo('shades_lens', () => new THREE.SphereGeometry(0.46, 12, 8));
    const lensL = new THREE.Mesh(lensGeo, shadeMat);
    lensL.scale.set(0.32, 0.78, 1.15);
    lensL.position.set(1.42, 0.18, -0.54);
    const lensR = new THREE.Mesh(lensGeo, shadeMat);
    lensR.scale.set(0.32, 0.78, 1.15);
    lensR.position.set(1.42, 0.18, 0.54);
    const bridgeHex = isFemale ? '#fbbf24' : isJonJon ? '#e2e8f0' : '#334155';
    const bridge = new THREE.Mesh(
      getCachedPrimitiveGeo('shades_bridge', () => new THREE.CapsuleGeometry(0.06, 1.85, 4, 8)),
      getCachedCharacterMaterial(
        `bridge_${bridgeHex}`,
        () => new THREE.MeshStandardMaterial({ color: bridgeHex, metalness: 0.9, roughness: 0.2 }),
      ),
    );
    bridge.rotation.x = Math.PI / 2;
    bridge.position.set(1.38, 0.34, 0);
    lodMeshes.push(bridge);
    headGroup.add(lensL, lensR, bridge);
  }

  if (isOfficer) {
    const capMat = getCachedCharacterMaterial(
      'cop_cap',
      () => new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.42 }),
    );
    const capTop = new THREE.Mesh(
      getCachedPrimitiveGeo('cop_cap_top', () => new THREE.CylinderGeometry(1.62, 1.4, 0.95, 16)),
      capMat,
    );
    capTop.position.set(-0.06, 1.56, 0);
    const visor = new THREE.Mesh(
      getCachedPrimitiveGeo(
        'cop_cap_visor',
        () => new THREE.CylinderGeometry(1.18, 1.26, 0.16, 16, 1, false, -0.95, 1.9),
      ),
      beltMat,
    );
    visor.scale.set(1.25, 1, 0.96);
    visor.position.set(1.08, 1.05, 0);
    const emblem = new THREE.Mesh(
      getCachedPrimitiveGeo('cop_cap_emblem', () => new THREE.CylinderGeometry(0.26, 0.26, 0.16, 10)),
      goldMetalMat,
    );
    emblem.rotation.z = Math.PI / 2;
    emblem.position.set(1.48, 1.48, 0);
    headGroup.add(capTop, visor, emblem);
  } else if (isDockWorker) {
    headGroup.add(buildSculptedHairGroup('fade', hairMat, jacketHex, textures, faceStyle));
    const hatColor = jacketHex === '#ff6b00' ? '#facc15' : '#fef08a';
    const hatMat = getCachedPhysicalMaterial(
      `hardhat_${hatColor}`,
      () => new THREE.MeshPhysicalMaterial({ color: hatColor, roughness: 0.24, clearcoat: 0.85 }),
    );
    const dome = new THREE.Mesh(
      getCachedPrimitiveGeo(
        'hardhat_dome',
        () => new THREE.SphereGeometry(1.52, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
      ),
      hatMat,
    );
    dome.position.set(0, 0.92, 0);
    const ridge = new THREE.Mesh(
      getCachedPrimitiveGeo('hardhat_ridge', () => new THREE.BoxGeometry(1.75, 0.28, 0.34)),
      hatMat,
    );
    ridge.position.set(0, 2.38, 0);
    const brim = new THREE.Mesh(
      getCachedPrimitiveGeo(
        'hardhat_brim',
        () => new THREE.CylinderGeometry(1.42, 1.48, 0.16, 16, 1, false, -1.05, 2.1),
      ),
      hatMat,
    );
    brim.scale.set(1.32, 1, 1.0);
    brim.position.set(0.88, 1.02, 0);
    headGroup.add(dome, ridge, brim);
  } else if (tailgateOpts?.hasCheesehead) {
    headGroup.add(buildSculptedHairGroup('fade', hairMat, jacketHex, textures, faceStyle));
    const cheeseMat = getCachedCharacterMaterial(
      'lam_cheese_mat',
      () => new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.56 }),
    );
    const dimpleMat = getCachedCharacterMaterial(
      'lam_cheese_dimple',
      () => new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.8 }),
    );
    const cheeseHat = new THREE.Mesh(getCachedCheeseheadGeo(), cheeseMat);
    cheeseHat.position.set(-0.08, 2.25, 0);
    cheeseHat.rotation.y = Math.PI * 0.5;
    cheeseHat.rotation.x = -0.1;
    headGroup.add(cheeseHat);
    const holeGeo = getCachedPrimitiveGeo('cheese_dimple_unit', () => new THREE.SphereGeometry(1, 7, 6));
    for (const [dx, dy, dz, dr] of [
      [0.65, 2.15, -0.45, 0.28],
      [-0.4, 2.45, 0.55, 0.24],
      [0.15, 2.75, -0.1, 0.22],
    ] as const) {
      const hole = new THREE.Mesh(holeGeo, dimpleMat);
      hole.scale.setScalar(dr);
      hole.position.set(dx, dy, dz);
      headGroup.add(hole);
    }
  } else {
    const style = av ? av.hairStyle : isDebsWaiter ? 'sweep' : arch.hairStyle;
    headGroup.add(buildSculptedHairGroup(style, hairMat, jacketHex, textures, faceStyle));
  }

  torsoGroup.add(headGroup);

  if (tailgateOpts?.role === 'scalper') {
    const ticketMat = getCachedCharacterMaterial(
      'scalper_ticket',
      () =>
        new THREE.MeshStandardMaterial({
          color: '#fef08a',
          emissive: '#facc15',
          emissiveIntensity: 0.18,
          roughness: 0.45,
        }),
    );
    const ticketGeo = getCachedPrimitiveGeo('ticket_strip', () => new THREE.BoxGeometry(0.18, 1.35, 0.72));
    for (const ang of [-0.22, 0.18]) {
      const ticket = new THREE.Mesh(ticketGeo, ticketMat);
      ticket.position.set(0.32, -4.55, ang * 1.4);
      ticket.rotation.x = ang;
      rightElbow.add(ticket);
    }
  }

  // 5. Realistic matte/gunmetal/wood weapon models anchored in a proper handSocket
  let weaponMesh: THREE.Group | undefined;
  let weaponModels: Partial<Record<WeaponId, THREE.Group>> | undefined;

  if (isJonJon || isOfficer || isRival) {
    const handSocket = new THREE.Group();
    handSocket.position.set(0.25, -4.45, 0);
    handSocket.rotation.z = -Math.PI / 2;
    rightElbow.add(handSocket);

    if (isJonJon) {
      weaponModels = {};
      const carryWeapons: WeaponId[] = [
        'stun_baton',
        'pulse_pistol',
        'scatter_shotgun',
        'plasma_smg',
        'pulse_carbine',
        'frag_grenade',
        'emp_launcher',
      ];
      for (const wid of carryWeapons) {
        const model = buildWeaponModel(wid, false);
        handSocket.add(model);
        weaponModels[wid] = model;
      }
      weaponMesh = weaponModels.pulse_pistol;
    } else if (isOfficer || isRival) {
      weaponMesh = buildWeaponModel('pulse_pistol', false);
      handSocket.add(weaponMesh);
    }
  }

  let umbrellaGroup: THREE.Group | undefined;
  if (!isJonJon && !isOfficer && !isRival) {
    umbrellaGroup = new THREE.Group();
    umbrellaGroup.visible = false;
    const umbrellaPalette = ['#e11d48', '#0ea5e9', '#facc15', '#8b5cf6', '#10b981', '#f97316'];
    const uIdx =
      Math.abs(
        (pantsHex.charCodeAt(1) || 0) * 13 +
          (jacketHex.charCodeAt(1) || 0) * 7 +
          (shirtHex.charCodeAt(Math.min(2, shirtHex.length - 1)) || 0) * 5,
      ) % umbrellaPalette.length;
    const uCol = umbrellaPalette[uIdx];
    const canopyMat = getCachedCharacterMaterial(
      `umb_canopy_${uCol}`,
      () =>
        new THREE.MeshStandardMaterial({
          color: uCol,
          roughness: 0.42,
          metalness: 0.08,
          side: THREE.DoubleSide,
        }),
    );
    const shaftMat = getCachedCharacterMaterial(
      'umb_shaft',
      () => new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 }),
    );
    const gripMat = getCachedCharacterMaterial(
      'umb_grip',
      () => new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55 }),
    );

    const rigPivot = new THREE.Group();
    rigPivot.position.set(2.4, 19.5, 3.2);
    rigPivot.rotation.set(0.24, 0, 0.12);

    const handleGrip = new THREE.Mesh(
      getCachedPrimitiveGeo('umb_grip_geo', () => new THREE.CylinderGeometry(0.26, 0.28, 1.55, 8)),
      gripMat,
    );
    handleGrip.position.set(0, -0.5, 0);
    const jHook = new THREE.Mesh(
      getCachedPrimitiveGeo('umb_hook_geo', () => new THREE.TorusGeometry(0.45, 0.2, 6, 10, Math.PI)),
      gripMat,
    );
    jHook.rotation.z = Math.PI;
    jHook.position.set(-0.45, -1.25, 0);

    const shaft = new THREE.Mesh(
      getCachedPrimitiveGeo('umb_shaft_geo', () => new THREE.CylinderGeometry(0.16, 0.18, 12.6, 8)),
      shaftMat,
    );
    shaft.position.set(0, 6.2, 0);

    const canopy = new THREE.Mesh(
      getCachedPrimitiveGeo('umb_canopy_geo', () => new THREE.ConeGeometry(9.2, 3.6, 8)),
      canopyMat,
    );
    canopy.position.set(0, 11.4, 0);
    canopy.castShadow = true;

    const finial = new THREE.Mesh(
      getCachedPrimitiveGeo('umb_finial_geo', () => new THREE.ConeGeometry(0.22, 1.15, 6)),
      shaftMat,
    );
    finial.position.set(0, 13.6, 0);

    rigPivot.add(handleGrip, jHook, shaft, canopy, finial);
    umbrellaGroup.add(rigPivot);
    torsoGroup.add(umbrellaGroup);
  }

  return {
    group,
    torsoGroup,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    headGroup,
    lodMeshes,
    tier: 4,
    weaponMesh,
    weaponModels,
    umbrellaGroup,
  };
}

/** Legacy fallback signature routed cleanly to our GTA III adult-proportioned builder. */
export function buildSculptedCharacter(
  jacketColor: string,
  accentColor: string,
  isJonJon: boolean,
  textures: CityTexturePack,
): CharacterVisual {
  return buildGtaAdultCharacter(
    ADULT_ARCHETYPES[0],
    isJonJon,
    false,
    jacketColor,
    accentColor,
    textures,
  );
}

/** Builds a multi-tier Art Deco Miami skyscraper with lobby base, setback, HVAC roof & neon trim. */
export function buildSculptedBuilding(
  b: Building,
  facadeMat: THREE.MeshStandardMaterial,
  roofMat: THREE.MeshStandardMaterial,
  lobbyMat: THREE.MeshStandardMaterial,
  assets?: AssetRegistry,
  variantIndex = 0,
  textures?: CityTexturePack,
): THREE.Group {
  const group = new THREE.Group();
  const cx = b.x + b.w / 2;
  const cz = b.y + b.h / 2;
  group.position.set(cx, 0, cz);

  // Subtle grounded ambient-occlusion contact shadow skirt around non-villa urban buildings
  const isVilla =
    b.archetype === 'villa_modern' ||
    b.archetype === 'villa_mediterranean' ||
    b.roofStyle === 'villa';
  if (!isVilla && textures) {
    const aoSkirt = new THREE.Mesh(
      new THREE.PlaneGeometry(b.w + 18, b.h + 18),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      }),
    );
    aoSkirt.rotation.x = -Math.PI / 2;
    aoSkirt.position.y = 0.24;
    group.add(aoSkirt);
  }

  const neonColor = new THREE.Color(b.neonAccent).multiplyScalar(1.45);
  const neonMat = new THREE.MeshBasicMaterial({ color: neonColor });

  // 1 & 2. Palm Heights Single-Family Homes (REAL Tier 3 CC0 Suburban Houses + Bespoke Jon Jon's Crib!)
  if (isVilla) {
    const isJonJonHouse = b.label === 'SAFEHOUSE' || b.label === 'JON JON HOME';
    const facing = b.facing ?? 'south';
    const lotRotY =
      facing === 'north'
        ? Math.PI
        : facing === 'east'
          ? Math.PI / 2
          : facing === 'west'
            ? -Math.PI / 2
            : 0;

    // Oriented lot container (+Z = street front, -Z = private fenced backyard)
    const lotGroup = new THREE.Group();
    lotGroup.rotation.y = lotRotY;
    const lotW = facing === 'east' || facing === 'west' ? b.h : b.w;
    const lotD = facing === 'east' || facing === 'west' ? b.w : b.h;

    const isOshkoshResidential =
      b.district === 'east_lakefront' || b.district === 'west_suburbs' || b.district === 'south_park';

    // Deterministic per-lot seed & district-weighted wear (~15% overall: ~24% East Side, ~14% South Park, ~7% West Side)
    const lotSeed =
      (Math.imul(Math.round(b.x), 73856093) ^
        Math.imul(Math.round(b.y), 19349663) ^
        Math.imul(variantIndex + 1, 83492791)) >>>
      0;
    const wearHash = (Math.imul(lotSeed ^ 0x45d9f3b, 0x45d9f3b) >>> 0) / 4294967296;
    const districtWearRate = isJonJonHouse
      ? 0
      : b.district === 'east_lakefront'
        ? 0.24
        : b.district === 'south_park'
          ? 0.14
          : b.district === 'west_suburbs'
            ? 0.07
            : 0.1;
    const wearLevel =
      wearHash < districtWearRate
        ? 0.42 + 0.54 * ((districtWearRate - wearHash) / Math.max(0.01, districtWearRate))
        : 0;
    const isWornLot = wearLevel > 0;

    const lawnColor = isJonJonHouse
      ? '#7fc48a'
      : isWornLot
        ? wearLevel > 0.72
          ? '#85865d'
          : '#7b8d60'
        : '#6ea878';
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(lotW + 24, lotD + 62),
      new THREE.MeshStandardMaterial({
        color: lawnColor,
        map: textures?.grassMap,
        roughness: isWornLot ? 0.97 : 0.92,
      }),
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(0, 0.22, -10);
    lawn.receiveShadow = true;
    lotGroup.add(lawn);

    const driveMat = new THREE.MeshStandardMaterial({
      color: isJonJonHouse ? '#9a3412' : isWornLot ? '#545a63' : '#64748b',
      roughness: isWornLot ? 0.94 : 0.82,
    });
    const driveway = new THREE.Mesh(new THREE.PlaneGeometry(lotW * 0.34, 24), driveMat);
    driveway.rotation.x = -Math.PI / 2;
    driveway.position.set(lotW * 0.26, 0.3, lotD / 2 + 12);
    const walkway = new THREE.Mesh(new THREE.PlaneGeometry(10, 24), driveMat);
    walkway.rotation.x = -Math.PI / 2;
    walkway.position.set(-lotW * 0.1, 0.3, lotD / 2 + 12);
    lotGroup.add(driveway, walkway);

    const fenceMat = new THREE.MeshStandardMaterial({
      color: isJonJonHouse ? '#e2e8f0' : isWornLot ? '#6f6a62' : '#927355',
      roughness: isWornLot ? 0.96 : 0.85,
    });
    const backFence = new THREE.Mesh(new THREE.BoxGeometry(lotW + 20, 7.2, 1.8), fenceMat);
    backFence.position.set(0, 3.6, -(lotD / 2 + 34));
    const sideFenceL = new THREE.Mesh(new THREE.BoxGeometry(1.8, 7.2, 34), fenceMat);
    sideFenceL.position.set(-(lotW / 2 + 10), 3.6, -(lotD / 2 + 17));
    const sideFenceR = sideFenceL.clone();
    sideFenceR.position.x = lotW / 2 + 10;
    const driveCracks: THREE.Mesh[] = [];
    if (isWornLot) {
      // Subtle crooked weathered fence panel, cracked asphalt driveway patches & dry patchy lawn spots
      backFence.rotation.z = (lotSeed % 2 === 0 ? 1 : -1) * (0.03 + wearLevel * 0.035);
      const patchMat = new THREE.MeshStandardMaterial({ color: '#3b4047', roughness: 0.96 });
      for (let pi = 0; pi < 2; pi++) {
        const crack = new THREE.Mesh(new THREE.PlaneGeometry(14, 1.8), patchMat);
        crack.rotation.x = -Math.PI / 2;
        crack.rotation.z = pi === 0 ? 0.14 : -0.18;
        crack.position.set(lotW * 0.26, 0.34, lotD / 2 + 8 + pi * 9);
        lotGroup.add(crack);
        driveCracks.push(crack);
      }
      const dryGrassMat = new THREE.MeshStandardMaterial({ color: '#877f56', roughness: 0.98 });
      const patch1 = new THREE.Mesh(new THREE.CircleGeometry(10, 10), dryGrassMat);
      patch1.rotation.x = -Math.PI / 2;
      patch1.scale.set(1.3, 0.8, 1);
      patch1.position.set(-lotW * 0.28, 0.26, lotD / 2 + 6);
      const patch2 = new THREE.Mesh(new THREE.CircleGeometry(7.5, 10), dryGrassMat);
      patch2.rotation.x = -Math.PI / 2;
      patch2.scale.set(1.1, 0.9, 1);
      patch2.position.set(-lotW * 0.12, 0.26, lotD / 2 - 4);
      lotGroup.add(patch1, patch2);
    }
    lotGroup.add(backFence, sideFenceL, sideFenceR);
    group.add(lotGroup);

    // BESPOKE JON JON'S CRIB — Warm 2-Story Coastal Craftsman Single-Family Home (never a pawn shop!)
    if (isJonJonHouse) {
      const home = new THREE.Group();
      home.rotation.y = lotRotY;

      const sidingMat = new THREE.MeshStandardMaterial({
        color: '#f3efe6',
        map: textures?.stuccoMap,
        normalMap: textures?.stuccoNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.72,
      });
      const upperSidingMat = new THREE.MeshStandardMaterial({
        color: '#dde5ea',
        map: textures?.stuccoMap,
        normalMap: textures?.stuccoNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.72,
      });
      const stoneMat = new THREE.MeshStandardMaterial({
        color: '#8c8a85',
        map: textures?.limestoneMap,
        normalMap: textures?.limestoneNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.86,
      });
      const roofMat = new THREE.MeshStandardMaterial({ color: '#27303f', roughness: 0.78 });
      const trimMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
      const doorMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.55 });
      const winGlassMat = new THREE.MeshPhysicalMaterial({
        color: '#fef3c7',
        emissive: '#fbbf24',
        emissiveIntensity: 0.42,
        roughness: 0.12,
        clearcoat: 0.9,
      });
      const hedgeMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.9 });

      // Stone foundation + 1st floor clapboard + 2nd floor gabled upper level
      const wainscot = new THREE.Mesh(new THREE.BoxGeometry(lotW * 0.94, 4.5, lotD * 0.86), stoneMat);
      wainscot.position.set(0, 2.25, -2);
      const story1 = new THREE.Mesh(new THREE.BoxGeometry(lotW * 0.92, 12.5, lotD * 0.84), sidingMat);
      story1.position.set(0, 10.5, -2);
      story1.castShadow = true;
      story1.receiveShadow = true;

      const story2 = new THREE.Mesh(new THREE.BoxGeometry(lotW * 0.86, 11.5, lotD * 0.78), upperSidingMat);
      story2.position.set(0, 22.5, -3);
      story2.castShadow = true;

      // Real 4-sided pitched hip roof + front gable dormer
      const mainRoof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(lotW, lotD) * 0.68, 12, 4),
        roofMat,
      );
      mainRoof.rotation.y = Math.PI / 4;
      mainRoof.scale.set(1.05, 1, 0.95);
      mainRoof.position.set(0, 34, -3);
      mainRoof.castShadow = true;

      const dormerBody = new THREE.Mesh(new THREE.BoxGeometry(16, 7.5, 12), trimMat);
      dormerBody.position.set(0, 30.5, lotD * 0.22);
      const dormerRoof = new THREE.Mesh(new THREE.ConeGeometry(12, 6, 4), roofMat);
      dormerRoof.rotation.y = Math.PI / 4;
      dormerRoof.position.set(0, 36.8, lotD * 0.22);

      // Welcoming covered front porch with tapered craftsman columns & stone bases
      const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(lotW * 0.72, 2.0, 11), stoneMat);
      porchDeck.position.set(0, 1.0, lotD * 0.42 + 2.5);
      const porchAwning = new THREE.Mesh(new THREE.BoxGeometry(lotW * 0.76, 2.4, 12), roofMat);
      porchAwning.position.set(0, 16.2, lotD * 0.42 + 2.5);
      porchAwning.rotation.x = 0.14;
      for (const cx of [-lotW * 0.3, -lotW * 0.08, lotW * 0.18, lotW * 0.3]) {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(3.0, 5.2, 3.0), stoneMat);
        ped.position.set(cx, 3.6, lotD * 0.42 + 6.5);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 10.5, 6), trimMat);
        col.position.set(cx, 11.4, lotD * 0.42 + 6.5);
        home.add(ped, col);
      }

      // Warm mahogany front door + porch carriage lights + clean multipane windows on front & sides
      const door = new THREE.Mesh(new THREE.BoxGeometry(8.2, 12.2, 1.4), doorMat);
      door.position.set(-lotW * 0.02, 7.8, lotD * 0.42 - 1.5);
      const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(4.6, 5.0, 1.7), winGlassMat);
      doorGlass.position.set(-lotW * 0.02, 10.4, lotD * 0.42 - 1.4);

      const addWindow = (wx: number, wy: number, wz: number, rotY = 0) => {
        const wg = new THREE.Group();
        wg.position.set(wx, wy, wz);
        wg.rotation.y = rotY;
        const frame = new THREE.Mesh(new THREE.BoxGeometry(8.8, 7.6, 1.2), trimMat);
        const pane = new THREE.Mesh(new THREE.BoxGeometry(6.8, 5.6, 1.5), winGlassMat);
        wg.add(frame, pane);
        home.add(wg);
      };
      addWindow(-lotW * 0.28, 10.2, lotD * 0.42 - 1.5);
      addWindow(lotW * 0.24, 10.2, lotD * 0.42 - 1.5);
      addWindow(-lotW * 0.22, 22.5, lotD * 0.39 - 2.6);
      addWindow(lotW * 0.22, 22.5, lotD * 0.39 - 2.6);
      addWindow(-lotW * 0.46, 10.5, -2, Math.PI / 2);
      addWindow(lotW * 0.46, 10.5, -2, Math.PI / 2);

      // Front yard hedges, carriage lantern sconces & classic mailbox by curb
      const hedgeL = new THREE.Mesh(new THREE.BoxGeometry(lotW * 0.26, 4.0, 4.2), hedgeMat);
      hedgeL.position.set(-lotW * 0.3, 2.0, lotD / 2 + 2);
      const hedgeR = hedgeL.clone();
      hedgeR.position.x = lotW * 0.32;
      const mailboxPost = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 8, 6), trimMat);
      mailboxPost.position.set(-lotW * 0.28, 4, lotD / 2 + 17);
      const mailbox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.0, 4.2), roofMat);
      mailbox.position.set(-lotW * 0.28, 8.2, lotD / 2 + 17);

      // Subtle glowing welcome ring right in front of the front door (easy to spot without neon pawn-shop vibe!)
      const welcomeHalo = new THREE.Mesh(
        new THREE.RingGeometry(4.5, 6.2, 20),
        new THREE.MeshBasicMaterial({ color: '#00f0ff', side: THREE.DoubleSide }),
      );
      welcomeHalo.rotation.x = -Math.PI / 2;
      welcomeHalo.position.set(-lotW * 0.02, 0.45, lotD / 2 + 10);

      home.add(
        wainscot,
        story1,
        story2,
        mainRoof,
        dormerBody,
        dormerRoof,
        porchDeck,
        porchAwning,
        door,
        doorGlass,
        hedgeL,
        hedgeR,
        mailboxPost,
        mailbox,
        welcomeHalo,
      );
      group.add(home);
      return group;
    }

    // In Oshkosh residential neighborhoods, showcase all 4 authentic Blender Wisconsin homes
    // (American Foursquare, Craftsman Bungalow, Midwest Colonial, and Mid-Century Brick Ranch)
    // with rich independent siding/brick/roof/accent variation and East-weighted signs of wear.
    // In San Bohr (Palm Heights), keep a mix of suburban `.glb` homes & bespoke Coastal Craftsman homes.
    const useCustomStyle = !isOshkoshResidential && (variantIndex + Math.round(b.x)) % 4 === 0;
    const houseTints = ['#f8fafc', '#d9f99d', '#fed7aa', '#bae6fd', '#fde68a', '#fecdd3', '#cbd5e1', '#d8b4fe'];
    const houseTint = houseTints[(lotSeed >>> 3) % houseTints.length];

    if (!useCustomStyle) {
      const glbHouse = assets?.cloneHouse(variantIndex, lotW, lotD, facing, {
        seed: lotSeed,
        preferWisconsin: isOshkoshResidential,
        wearLevel,
        tintHex: houseTint,
      });
      if (glbHouse) {
        const gX = typeof glbHouse.userData.garageX === 'number' ? glbHouse.userData.garageX : null;
        const gFrontZ =
          typeof glbHouse.userData.garageFrontZ === 'number' ? glbHouse.userData.garageFrontZ : null;
        const curbZ = lotD / 2 + 24;
        if (gX !== null && gFrontZ !== null) {
          const driveLen = Math.max(24, curbZ - gFrontZ + 4);
          const driveW = Math.min(34, Math.max(24, lotW * 0.27));
          driveway.geometry.dispose();
          driveway.geometry = new THREE.PlaneGeometry(driveW, driveLen);
          driveway.position.set(gX, 0.3, (curbZ + gFrontZ) * 0.5 - 1);
          for (let ci = 0; ci < driveCracks.length; ci++) {
            const c = driveCracks[ci];
            c.scale.x = Math.min(1, (driveW * 0.62) / 14);
            c.position.set(gX + (ci === 0 ? -1.5 : 1.5), 0.34, curbZ - 14 - ci * 14);
          }
        }
        const walkX =
          typeof glbHouse.userData.frontWalkX === 'number' ? glbHouse.userData.frontWalkX : null;
        const porchZ =
          typeof glbHouse.userData.frontPorchZ === 'number' ? glbHouse.userData.frontPorchZ : null;
        if (walkX !== null && porchZ !== null) {
          const walkLen = Math.max(18, curbZ - porchZ + 4);
          walkway.geometry.dispose();
          walkway.geometry = new THREE.PlaneGeometry(10, walkLen);
          walkway.position.set(walkX, 0.3, (curbZ + porchZ) * 0.5 - 1);
        }
        group.add(glbHouse);
        if (b.label) addLandmarkSign(group, b.label, b.neonAccent, 56, 86);
        return group;
      }
    }

    // Bespoke Diverse Coastal Craftsman / Mediterranean Single-Family Home (calibrated to human/car scale, zero green roofs)
    const custom = new THREE.Group();
    custom.rotation.y = lotRotY;
    const roofShingles = ['#474e59', '#585f6b', '#646b76', '#573930', '#5f3e34', '#4d5460'];
    const roofCol = roofShingles[(variantIndex + Math.round(b.x)) % roofShingles.length];
    const bodyMat = new THREE.MeshStandardMaterial({
      color: b.primaryColor,
      map: textures?.stuccoMap,
      normalMap: textures?.stuccoNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.74,
    });
    const roofMatHouse = new THREE.MeshStandardMaterial({ color: roofCol, roughness: 0.78 });
    const trimMatHouse = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 });
    const winMat = new THREE.MeshPhysicalMaterial({ color: '#0f172a', clearcoat: 0.9, roughness: 0.15 });
    const bodyH = variantIndex % 3 === 0 ? 58 : 36;
    const body = new THREE.Mesh(new THREE.BoxGeometry(lotW * 0.88, bodyH, lotD * 0.78), bodyMat);
    body.position.y = bodyH / 2;
    body.castShadow = true;
    body.receiveShadow = true;

    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(lotW, lotD) * 0.64, 18, 4),
      roofMatHouse,
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = bodyH + 9;
    roof.castShadow = true;

    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(lotW * 0.52, 2.2, 10), roofMatHouse);
    porchRoof.position.set(0, 24.5, lotD * 0.39 + 4.5);
    const frontDoor = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, 21, 1.6),
      new THREE.MeshStandardMaterial({ color: '#5f261b', roughness: 0.6 }),
    );
    frontDoor.position.set(0, 10.5, lotD * 0.39);
    for (const wx of [-lotW * 0.25, lotW * 0.25]) {
      const wf = new THREE.Mesh(new THREE.BoxGeometry(11, 11.5, 1.4), trimMatHouse);
      wf.position.set(wx, 17, lotD * 0.39);
      const wp = new THREE.Mesh(new THREE.BoxGeometry(9.2, 9.6, 1.65), winMat);
      wp.position.set(wx, 17, lotD * 0.39);
      custom.add(wf, wp);
    }
    custom.add(body, roof, porchRoof, frontDoor);
    group.add(custom);
    if (b.label) addLandmarkSign(group, b.label, b.neonAccent, bodyH + 26, 86);
    return group;
  }

  // Mix a curated subset (25%) of Tier 3 `.glb` towers ONLY for stepped_plaza so all bespoke archetypes render natively!
  if (assets && b.archetype === 'stepped_plaza' && variantIndex % 4 === 0) {
    const isSky = b.height >= 140;
    const targetH = isSky ? b.height * 1.75 : b.height * 1.35;
    const glbTower = assets.cloneCommercialBuilding(isSky, variantIndex, b.w, b.h, targetH);
    if (glbTower) {
      group.add(glbTower);
      // Signature Vice neon accent roof ring so real `.glb` towers pop with neon night style!
      const crown = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.86, 2.8, b.h * 0.86), neonMat);
      crown.position.y = targetH + 1.4;
      group.add(crown);
      if (b.label) addLandmarkSign(group, b.label, b.neonAccent, targetH + 24, Math.min(b.w * 0.95, 110));
      return group;
    }
  }

  // 3. Marina Bay Industrial Hangar Warehouse (Tier 4 corrugated steel siding + normal map + loading bays!)
  if (b.archetype === 'warehouse_industrial' || b.roofStyle === 'warehouse') {
    const whH = Math.max(44, b.height * 1.15);
    const whMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      map: textures?.corrugatedMetalMap,
      normalMap: textures?.corrugatedMetalNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.62,
      metalness: 0.48,
    });
    const ribMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.55, metalness: 0.58 });
    const clerestoryMat = new THREE.MeshPhysicalMaterial({
      color: '#1e3a5f',
      emissive: '#93c5fd',
      emissiveIntensity: 0.28,
      roughness: 0.14,
      clearcoat: 0.9,
      envMapIntensity: 1.5,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, whH, b.h), whMat);
    body.position.y = whH / 2;
    body.castShadow = true;
    body.receiveShadow = true;

    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(b.h * 0.42, b.h * 0.42, b.w * 0.96, 14, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({
        color: '#64748b',
        map: textures?.corrugatedMetalMap,
        normalMap: textures?.corrugatedMetalNormal,
        normalScale: new THREE.Vector2(0.8, 0.8),
        roughness: 0.58,
        metalness: 0.55,
      }),
    );
    barrel.rotation.z = Math.PI / 2;
    barrel.rotation.x = -Math.PI / 2;
    barrel.position.y = whH;
    barrel.castShadow = true;

    // Steel structural pilasters, loading bays & upper clerestory factory windows on ALL 4 facades!
    const doorMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4, metalness: 0.7 });
    for (const sideZ of [-1, 1]) {
      for (const kx of [-0.24, 0.24]) {
        const bay = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.26, 22, 3), doorMat);
        bay.position.set(kx * b.w, 11, sideZ * (b.h / 2 + 0.6));
        group.add(bay);
      }
      const clerestory = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.84, 5.5, 2), clerestoryMat);
      clerestory.position.set(0, whH - 9, sideZ * (b.h / 2 + 0.6));
      group.add(clerestory);
      for (let p = -2; p <= 2; p++) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(4, whH, 3), ribMat);
        col.position.set((p / 2.2) * (b.w * 0.46), whH / 2, sideZ * (b.h / 2 + 0.5));
        group.add(col);
      }
    }
    for (const sideX of [-1, 1]) {
      const sideWindow = new THREE.Mesh(new THREE.BoxGeometry(2, 6, b.h * 0.76), clerestoryMat);
      sideWindow.position.set(sideX * (b.w / 2 + 0.6), whH - 9, 0);
      const serviceDoor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 16, 10), doorMat);
      serviceDoor.position.set(sideX * (b.w / 2 + 0.6), 8, 0);
      group.add(sideWindow, serviceDoor);
    }

    const trim = new THREE.Mesh(new THREE.BoxGeometry(b.w + 3, 2.5, b.h + 3), neonMat);
    trim.position.y = whH + 1;
    group.add(body, barrel, trim);
    if (b.label) addIntegratedWallSign(group, b, b.label, whH - 16, variantIndex + 3);
    return group;
  }

  // 3b. Oshkosh South Shopping Avenue Corporate Big-Box & Suburban Retail Fronts (facing north onto y = 6120)
  if (b.id.startsWith('osh_retail_')) {
    const h = Math.max(40, b.height);
    const frontZ = -b.h / 2;
    const isFuel = b.id === 'osh_retail_fuel';
    const isCustard = b.id === 'osh_retail_custard';
    const isTech = b.id === 'osh_retail_tech';
    const isBullseye = b.id === 'osh_retail_bullseye';

    const wallCol =
      isBullseye || isCustard ? '#f1f5f9' : isTech ? '#1e40af' : b.id === 'osh_retail_lumber' ? '#d6d3d1' : '#e2e8f0';
    const retailWallMat = new THREE.MeshStandardMaterial({
      color: wallCol,
      map: textures?.stuccoMap,
      normalMap: textures?.stuccoNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.72,
    });
    const fasciaMat = new THREE.MeshPhysicalMaterial({
      color: b.primaryColor,
      roughness: 0.34,
      clearcoat: 0.65,
    });
    const trimAccentMat = new THREE.MeshStandardMaterial({
      color: b.neonAccent,
      roughness: 0.3,
      metalness: 0.25,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      emissive: '#fef3c7',
      emissiveIntensity: 0.26,
      roughness: 0.08,
      metalness: 0.35,
      clearcoat: 1.0,
    });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.72, roughness: 0.32 });

    // Main commercial box shell + concrete curb skirt
    const shell = new THREE.Mesh(new THREE.BoxGeometry(b.w, h, b.h), retailWallMat);
    shell.position.y = h / 2;
    shell.castShadow = true;
    shell.receiveShadow = true;

    const topFascia = new THREE.Mesh(new THREE.BoxGeometry(b.w + 4, 12, b.h + 4), fasciaMat);
    topFascia.position.y = h - 4;
    const accentStrip = new THREE.Mesh(new THREE.BoxGeometry(b.w + 5, 2.8, b.h + 5), trimAccentMat);
    accentStrip.position.y = h - 10.5;
    group.add(shell, topFascia, accentStrip);

    // Panoramic dark storefront window ribbon across north (-Z) street-facing entrance wall
    const glassRibbon = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.72, 16, 1.8), glassMat);
    glassRibbon.position.set(0, 9.5, frontZ - 0.5);
    const vestibule = new THREE.Mesh(new THREE.BoxGeometry(Math.min(72, b.w * 0.28), 22, 14), fasciaMat);
    vestibule.position.set(0, 11, frontZ - 6);
    const vestibuleDoors = new THREE.Mesh(new THREE.BoxGeometry(Math.min(48, b.w * 0.19), 15, 2.2), glassMat);
    vestibuleDoors.position.set(0, 7.5, frontZ - 12.6);
    group.add(glassRibbon, vestibule, vestibuleDoors);

    if (isTech) {
      // Bright yellow angled Best-Buy-style entry portal tower
      const portalTower = new THREE.Mesh(new THREE.BoxGeometry(44, h + 16, 18), trimAccentMat);
      portalTower.position.set(0, (h + 16) / 2, frontZ - 4);
      portalTower.castShadow = true;
      group.add(portalTower);
    } else if (isBullseye) {
      // Single clean red concrete entrance bollards + bright target entrance doors (single sign only on roof fascia!)
      for (const bx of [-34, -18, 18, 34]) {
        const bollard = new THREE.Mesh(
          new THREE.SphereGeometry(2.6, 10, 8),
          new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.35 }),
        );
        bollard.position.set(bx, 2.5, frontZ - 15);
        group.add(bollard);
      }
    } else if (isCustard) {
      // Royal-blue mansard roof silhouette + outdoor drive-thru canopy & menu board (Culver's aesthetic)
      const mansard = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.96, 11, b.h * 0.96), fasciaMat);
      mansard.position.y = h + 5.5;
      const roofCap = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.86, 4.5, b.h * 0.86),
        new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.45 }),
      );
      roofCap.position.y = h + 12.5;
      const menuBoard = new THREE.Mesh(new THREE.BoxGeometry(14, 12, 3), fasciaMat);
      menuBoard.position.set(-b.w * 0.42, 7.5, frontZ - 26);
      group.add(mansard, roofCap, menuBoard);
    } else if (isFuel) {
      // Illuminated BP-style green & yellow forecourt canopy + 3 gas pump islands on north apron!
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(176, 5.2, 62), fasciaMat);
      canopy.position.set(0, 29, frontZ - 42);
      canopy.castShadow = true;
      const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(180, 2.2, 65), trimAccentMat);
      canopyTrim.position.set(0, 26.5, frontZ - 42);
      const canopyGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(164, 52),
        new THREE.MeshBasicMaterial({ color: '#fef9c3' }),
      );
      canopyGlow.rotation.x = Math.PI / 2;
      canopyGlow.position.set(0, 25.3, frontZ - 42);
      group.add(canopy, canopyTrim, canopyGlow);

      for (const px of [-48, 0, 48]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 27, 8), steelMat);
        post.position.set(px, 13.5, frontZ - 42);
        const pump = new THREE.Mesh(new THREE.BoxGeometry(11, 12, 5.5), fasciaMat);
        pump.position.set(px, 6, frontZ - 42);
        const screen = new THREE.Mesh(
          new THREE.BoxGeometry(7.2, 3.8, 6.0),
          new THREE.MeshBasicMaterial({ color: '#fde047' }),
        );
        screen.position.set(px, 8.8, frontZ - 42);
        group.add(post, pump, screen);
      }
    }

    // Large glowing corporate retail marquee mounted prominently on the north (-Z) facade facing y = 6120
    const signTex = createCorporateRetailSignTexture(
      b.id,
      b.label ?? 'RETAIL PLAZA',
      b.primaryColor,
      b.neonAccent,
    );
    const signW = Math.min(b.w * 0.62, 168);
    const signH = signW * 0.31;
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(signW, signH),
      new THREE.MeshBasicMaterial({
        map: signTex,
        transparent: true,
        side: THREE.FrontSide,
      }),
    );
    signMesh.position.set(0, h + signH * 0.42, frontZ - 1.5);
    signMesh.rotation.y = Math.PI;
    group.add(signMesh);

    // Rooftop HVAC units for realistic suburban strip scale
    const hvacMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.65, metalness: 0.35 });
    for (const hx of [-b.w * 0.25, b.w * 0.25]) {
      const hvac = new THREE.Mesh(new THREE.BoxGeometry(24, 7.5, 22), hvacMat);
      hvac.position.set(hx, h + 3.75, 0);
      group.add(hvac);
    }

    return group;
  }

  // 4. Midtown & Commercial Multi-Storey Blockfront (Human-scale 68–84u height, high awnings & flush wall signage!)
  if (b.archetype === 'strip_mall') {
    const mallH = Math.min(84, Math.max(66, b.height * 1.05));
    const wallShades = ['#c8bfb0', '#b89f8d', '#9ba8a3', '#a6aeb8'];
    const stuccoMat = new THREE.MeshStandardMaterial({
      color: wallShades[Math.round(b.x + b.y) % wallShades.length],
      map: textures?.stuccoMap,
      bumpMap: textures?.stuccoBump,
      bumpScale: 0.55,
      roughness: 0.78,
    });
    const pilasterMat = new THREE.MeshStandardMaterial({
      color: '#d6d0c4',
      map: textures?.limestoneMap,
      bumpMap: textures?.limestoneBump,
      bumpScale: 0.6,
      roughness: 0.72,
    });
    const upperGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#101d2e',
      emissive: '#fbbf24',
      emissiveIntensity: 0.18,
      roughness: 0.1,
      metalness: 0.35,
      clearcoat: 1.0,
      envMapIntensity: 1.8,
    });
    const shopGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#142032',
      emissive: '#fde68a',
      emissiveIntensity: 0.28,
      roughness: 0.08,
      metalness: 0.28,
      clearcoat: 1.0,
      envMapIntensity: 1.9,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(b.w, mallH, b.h), stuccoMat);
    base.position.y = mallH / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Cornice ledge separating tall ground-floor retail (0–36u) from 2nd-floor windows
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 3.5, 3.0, b.h + 3.5), pilasterMat);
    cornice.position.y = 36;
    group.add(cornice);

    const shopPalette = ['#991b1b', '#0f766e', '#1e3a8a', '#b45309'];
    const addShopFacade = (span: number, depthHalf: number, axis: 'z' | 'x', dir: 1 | -1): void => {
      const bays = Math.max(2, Math.min(4, Math.floor(span / 62)));
      const bayW = (span - 18) / bays;
      for (let i = 0; i < bays; i++) {
        const offset = -span / 2 + 9 + bayW * (i + 0.5);
        const col = shopPalette[(i + Math.round(b.x + b.y)) % shopPalette.length];
        const awn = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? bayW - 6 : 9, 2.4, axis === 'z' ? 9 : bayW - 6),
          new THREE.MeshStandardMaterial({
            color: col,
            bumpMap: textures?.fabricWeaveBump,
            bumpScale: 0.3,
            roughness: 0.82,
          }),
        );
        const winLow = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? bayW - 10 : 1.4, 21, axis === 'z' ? 1.4 : bayW - 10),
          shopGlassMat,
        );
        const winHigh = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? bayW - 16 : 1.4, 13, axis === 'z' ? 1.4 : bayW - 16),
          upperGlassMat,
        );
        const sillHigh = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? bayW - 13 : 2.2, 1.5, axis === 'z' ? 2.2 : bayW - 13),
          pilasterMat,
        );
        const pilaster = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? 4.5 : 3, mallH, axis === 'z' ? 3 : 4.5),
          pilasterMat,
        );

        if (axis === 'z') {
          awn.position.set(offset, 31.5, dir * (depthHalf + 4));
          awn.rotation.x = dir * 0.26;
          winLow.position.set(offset, 14.5, dir * (depthHalf + 0.5));
          winHigh.position.set(offset, mallH - 16, dir * (depthHalf + 0.5));
          sillHigh.position.set(offset, mallH - 23, dir * (depthHalf + 0.8));
          pilaster.position.set(-span / 2 + 9 + bayW * i, mallH / 2, dir * (depthHalf + 0.5));
        } else {
          awn.position.set(dir * (depthHalf + 4), 31.5, offset);
          awn.rotation.z = -dir * 0.26;
          winLow.position.set(dir * (depthHalf + 0.5), 14.5, offset);
          winHigh.position.set(dir * (depthHalf + 0.5), mallH - 16, offset);
          sillHigh.position.set(dir * (depthHalf + 0.8), mallH - 23, offset);
          pilaster.position.set(dir * (depthHalf + 0.5), mallH / 2, -span / 2 + 9 + bayW * i);
        }
        group.add(awn, winLow, winHigh, sillHigh, pilaster);
      }
    };

    // Wrap detailed shopfronts & 2nd-story windows around ALL 4 SIDES!
    addShopFacade(b.w, b.h / 2, 'z', 1);
    addShopFacade(b.w, b.h / 2, 'z', -1);
    addShopFacade(b.h, b.w / 2, 'x', 1);
    addShopFacade(b.h, b.w / 2, 'x', -1);

    const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(b.w + 4, 3.6, b.h + 4), pilasterMat);
    roofParapet.position.y = mallH + 1.6;
    group.add(roofParapet);
    if (b.label) addIntegratedWallSign(group, b, b.label, mallH - 5, variantIndex);
    return group;
  }

  // 4a. Athens Signature 5-Story Riverfront Condominium (Tier-4 contemporary Midwest brick, limestone & glass balconies)
  if (b.id === 'osh_athens_condo') {
    const storyH = 22;
    const floors = 5;
    const condoH = storyH * floors; // 110u clean 5-story silhouette
    const creamBrickMat = new THREE.MeshStandardMaterial({
      color: '#dfd8ca',
      map: textures?.brickMap ?? textures?.limestoneMap,
      bumpMap: textures?.brickBump ?? textures?.limestoneBump,
      bumpScale: 0.75,
      roughness: 0.78,
    });
    const limestoneBaseMat = new THREE.MeshStandardMaterial({
      color: '#9ca3af',
      map: textures?.limestoneMap,
      bumpMap: textures?.limestoneBump,
      bumpScale: 0.8,
      roughness: 0.72,
    });
    const charcoalBandMat = new THREE.MeshStandardMaterial({
      color: '#272c35',
      roughness: 0.48,
      metalness: 0.38,
    });
    const timberSoffitMat = new THREE.MeshStandardMaterial({ color: '#7c4a26', roughness: 0.65 });
    const condoGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#18283a',
      roughness: 0.12,
      metalness: 0.35,
      clearcoat: 0.9,
      envMapIntensity: 1.5,
    });
    const warmAptMat = new THREE.MeshPhysicalMaterial({
      color: '#2d3b4e',
      emissive: '#fbbf24',
      emissiveIntensity: 0.48,
      roughness: 0.14,
      clearcoat: 0.85,
    });
    const balconyRailMat = new THREE.MeshPhysicalMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0.42,
      roughness: 0.1,
      metalness: 0.25,
    });

    // Ground-floor podium base (1st story) & 4 upper residential brick stories
    const podium = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.96, storyH, b.h * 0.94), limestoneBaseMat);
    podium.position.y = storyH * 0.5;
    podium.castShadow = true;
    podium.receiveShadow = true;

    const upperBody = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.92, condoH - storyH, b.h * 0.88),
      creamBrickMat,
    );
    upperBody.position.y = storyH + (condoH - storyH) * 0.5;
    upperBody.castShadow = true;
    upperBody.receiveShadow = true;
    group.add(podium, upperBody);

    // Entry canopies on street (-Z) & Fox River (+Z) faces
    for (const s of [-1, 1]) {
      const lobbyGlass = new THREE.Mesh(new THREE.BoxGeometry(44, 15, 2.2), warmAptMat);
      lobbyGlass.position.set(0, 8.5, s * (b.h * 0.47 + 0.4));
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 11), charcoalBandMat);
      canopy.position.set(0, 17, s * (b.h * 0.47 + 5.2));
      const soffit = new THREE.Mesh(new THREE.BoxGeometry(49, 0.8, 9.6), timberSoffitMat);
      soffit.position.set(0, 15.8, s * (b.h * 0.47 + 5.0));
      group.add(lobbyGlass, canopy, soffit);
    }

    // Horizontal architectural slab bands & recessed bays + projecting balconies on stories 2..5
    const colsZ = 5;
    const colsX = 3;
    for (let fl = 1; fl < floors; fl++) {
      const floorBaseY = fl * storyH;
      const midY = floorBaseY + storyH * 0.52;

      const slabBand = new THREE.Mesh(
        new THREE.BoxGeometry(b.w * 0.94, 2.4, b.h * 0.9),
        charcoalBandMat,
      );
      slabBand.position.y = floorBaseY;
      group.add(slabBand);

      for (const s of [-1, 1]) {
        for (let ci = 0; ci < colsZ; ci++) {
          const ox = ((ci + 0.5) / colsZ - 0.5) * b.w * 0.82;
          const isBalconyBay = ci % 2 === 1;
          const lit = (fl * 5 + ci * 3) % 3 !== 0;
          const winW = isBalconyBay ? 18 : 22;
          const win = new THREE.Mesh(
            new THREE.BoxGeometry(winW, 13.5, 1.4),
            lit ? warmAptMat : condoGlassMat,
          );
          win.position.set(ox, midY, s * (b.h * 0.44 + 0.3));
          group.add(win);

          if (isBalconyBay) {
            const deck = new THREE.Mesh(new THREE.BoxGeometry(24, 1.6, 8.5), charcoalBandMat);
            deck.position.set(ox, floorBaseY + 1.0, s * (b.h * 0.44 + 4.4));
            const railFront = new THREE.Mesh(new THREE.BoxGeometry(23.5, 5.2, 0.9), balconyRailMat);
            railFront.position.set(ox, floorBaseY + 4.2, s * (b.h * 0.44 + 8.3));
            const cap = new THREE.Mesh(new THREE.BoxGeometry(24, 0.8, 1.2), charcoalBandMat);
            cap.position.set(ox, floorBaseY + 6.9, s * (b.h * 0.44 + 8.3));
            group.add(deck, railFront, cap);
          }
        }
        for (let ci = 0; ci < colsX; ci++) {
          const oz = ((ci + 0.5) / colsX - 0.5) * b.h * 0.74;
          const lit = (fl + ci) % 2 === 0;
          const sideWin = new THREE.Mesh(
            new THREE.BoxGeometry(1.4, 13.5, 16),
            lit ? warmAptMat : condoGlassMat,
          );
          sideWin.position.set(s * (b.w * 0.46 + 0.3), midY, oz);
          group.add(sideWin);
        }
      }
    }

    // Subtle limestone parapet cap & clean rooftop mechanical / terrace pergola
    const parapet = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.95, 4.2, b.h * 0.91), limestoneBaseMat);
    parapet.position.y = condoH + 1.8;
    const mechScreen = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.42, 8.5, b.h * 0.36), charcoalBandMat);
    mechScreen.position.y = condoH + 6.5;
    group.add(parapet, mechScreen);
    if (b.label) addIntegratedWallSign(group, b, b.label, 19.5, variantIndex);
    return group;
  }

  // 4a-bis. Fox Valley Campus: brick academic hall, Tri Delt house and Weber Hall (CampusBuilders)
  if (b.id === 'osh_campus_hall') {
    addFoxValleyHall(group, b, textures);
    return group;
  }
  if (b.id === 'osh_campus_tridelt') {
    addTriDeltHouse(group, b, textures);
    return group;
  }
  if (b.id === 'osh_campus_weber') {
    addWeberHall(group, b, textures);
    return group;
  }

  // 4b-pre. Unique Custom-Sign Neighborhood & Campus Pizza Shops (`osh_pizza_*`)
  if (b.id.startsWith('osh_pizza_')) {
    const pH = Math.max(44, b.height);
    const brickMat = new THREE.MeshStandardMaterial({
      color: b.id === 'osh_pizza_campus' ? '#8c3728' : '#7c3428',
      map: textures?.brickMap,
      bumpMap: textures?.brickBump,
      bumpScale: 0.85,
      roughness: 0.84,
    });
    const stoneTrimMat = new THREE.MeshStandardMaterial({
      color: '#e7e5e4',
      map: textures?.limestoneMap,
      roughness: 0.72,
    });
    const warmWindowMat = new THREE.MeshPhysicalMaterial({
      color: '#1e1b18',
      emissive: '#fbbf24',
      emissiveIntensity: 0.52,
      roughness: 0.1,
      metalness: 0.25,
      clearcoat: 1.0,
    });
    const redMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.55 });
    const greenMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.55 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, pH, b.h), brickMat);
    body.position.y = pH / 2;
    body.castShadow = true;
    body.receiveShadow = true;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 3, 7, b.h + 3), stoneTrimMat);
    plinth.position.y = 3.5;
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 4.5, 4.2, b.h + 4.5), stoneTrimMat);
    cornice.position.y = pH + 1.8;
    group.add(body, plinth, cornice);

    // Striped Italian red/white/green pizzeria awning & glowing pizza-counter windows on North & South facades
    const stripeCols = [redMat, whiteMat, greenMat];
    for (const side of [-1, 1]) {
      const fz = side * (b.h / 2);
      const win = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.62, 17, 1.8), warmWindowMat);
      win.position.set(0, 14, fz + side * 0.4);
      group.add(win);

      const stripeCount = 6;
      const segW = (b.w * 0.74) / stripeCount;
      for (let si = 0; si < stripeCount; si++) {
        const aw = new THREE.Mesh(
          new THREE.BoxGeometry(segW, 2.2, 13),
          stripeCols[si % stripeCols.length],
        );
        aw.position.set(-b.w * 0.37 + segW * (si + 0.5), 25.5, fz + side * 6.2);
        aw.rotation.x = side * 0.28;
        group.add(aw);
      }

      // Custom Pizza Slice Marquee Sign (transparent rounded edge — zero black background rectangle!)
      const signTex = createPizzaShopSignTexture(b.label ?? 'PIZZERIA', b.neonAccent, variantIndex);
      const sW = Math.min(b.w * 0.76, 128);
      const sH = sW * 0.34;
      const signFace = new THREE.Mesh(
        new THREE.PlaneGeometry(sW, sH),
        new THREE.MeshBasicMaterial({ map: signTex, transparent: true, side: THREE.FrontSide }),
      );
      signFace.position.set(0, pH - 8, fz + side * 1.4);
      if (side < 0) signFace.rotation.y = Math.PI;
      group.add(signFace);
    }

    // Extra illuminated rooftop delivery sign + doorway beacon on interactive Campus Pizza Shop!
    if (b.isInteractive) {
      const roofTex = createPizzaShopSignTexture(b.label ?? 'TITAN SLICE PIZZA', b.neonAccent, 0);
      const roofMat = new THREE.MeshBasicMaterial({ map: roofTex, transparent: true, side: THREE.FrontSide });
      const poleGeo = new THREE.CylinderGeometry(1.1, 1.3, 18, 8);
      const pL = new THREE.Mesh(poleGeo, stoneTrimMat);
      pL.position.set(-34, pH + 9, 0);
      const pR = pL.clone();
      pR.position.x = 34;
      const rfFront = new THREE.Mesh(new THREE.PlaneGeometry(110, 38), roofMat);
      rfFront.position.set(0, pH + 21, -0.7);
      rfFront.rotation.y = Math.PI;
      const rfBack = new THREE.Mesh(new THREE.PlaneGeometry(110, 38), roofMat);
      rfBack.position.set(0, pH + 21, 0.7);
      group.add(pL, pR, rfFront, rfBack);
    }

    return group;
  }

  // 4b-tavern. Bespoke Wisconsin Corner Tavern ("DEB'S SPARE TIME" — clapboard siding, maroon porch soffit, rainbow neon, Pepsi hanging sign & bowling-pins marquee)
  if (b.id === 'osh_debs_spare_time') {
    const tH = Math.max(44, b.height);
    const clapboardMat = new THREE.MeshStandardMaterial({
      color: '#baa682',
      map: textures?.woodPlankMap ?? textures?.concreteMap,
      bumpMap: textures?.concreteBump,
      bumpScale: 0.42,
      roughness: 0.78,
    });
    const maroonTrimMat = new THREE.MeshStandardMaterial({ color: '#6e262b', roughness: 0.56 });
    const whiteSashMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.48 });
    const darkShingleMat = new THREE.MeshStandardMaterial({ color: '#272421', roughness: 0.9 });
    const smokedGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#11161f',
      emissive: '#f59e0b',
      emissiveIntensity: 0.22,
      roughness: 0.1,
      metalness: 0.35,
      clearcoat: 1.0,
    });
    const doorWoodMat = new THREE.MeshStandardMaterial({ color: '#581c20', roughness: 0.54 });
    const shrubMat = new THREE.MeshStandardMaterial({ color: '#2d5a27', roughness: 0.88 });
    const mulchMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.95 });

    // Main clapboard tavern body + horizontal siding battens
    const body = new THREE.Mesh(new THREE.BoxGeometry(b.w, tH, b.h), clapboardMat);
    body.position.y = tH / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    const foundation = new THREE.Mesh(
      new THREE.BoxGeometry(b.w + 2, 4.5, b.h + 2),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.88 }),
    );
    foundation.position.y = 2.25;
    group.add(foundation);

    const fascia = new THREE.Mesh(new THREE.BoxGeometry(b.w + 5, 3.6, b.h + 5), maroonTrimMat);
    fascia.position.y = tH - 1.2;
    group.add(fascia);

    // Horizontal lap-siding shadow strips across walls for authentic wood clapboard relief
    const battenMat = new THREE.MeshStandardMaterial({ color: '#a38e6a', roughness: 0.82 });
    for (let sy = 6; sy < tH - 5; sy += 4.5) {
      const stripZ = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.7, 0.55, b.h + 0.7), battenMat);
      stripZ.position.y = sy;
      group.add(stripZ);
    }

    // Sloped dark-shingled hip roof fitting b.w x b.h cleanly
    const roofHip = new THREE.Mesh(new THREE.ConeGeometry(1, 20, 4), darkShingleMat);
    roofHip.rotation.y = Math.PI / 4;
    roofHip.scale.set((b.w + 14) * 0.7071, 1, (b.h + 14) * 0.7071);
    roofHip.position.y = tH + 10;
    roofHip.castShadow = true;
    roofHip.receiveShadow = true;
    group.add(roofHip);

    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(Math.max(18, b.w - b.h + 18), 2.2, 4), maroonTrimMat);
    ridgeCap.position.y = tH + 19.6;
    group.add(ridgeCap);

    // Front South (+Z) Porch Overhang w/ Deep Maroon Wood Soffit & Corner Tavern Entrance at x = -25 (osh_poi_debs)
    const doorX = -25;
    const porchRoofTop = new THREE.Mesh(new THREE.BoxGeometry(52, 2.4, 24), darkShingleMat);
    porchRoofTop.position.set(doorX, 27.2, b.h / 2 + 11.5);
    porchRoofTop.rotation.x = 0.08;
    porchRoofTop.castShadow = true;
    const porchSoffit = new THREE.Mesh(new THREE.BoxGeometry(49.5, 1.5, 22), maroonTrimMat);
    porchSoffit.position.set(doorX, 25.6, b.h / 2 + 11);
    group.add(porchRoofTop, porchSoffit);

    for (const px of [doorX - 22, doorX + 22]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(2.6, 25, 2.6), maroonTrimMat);
      post.position.set(px, 12.5, b.h / 2 + 20.5);
      group.add(post);
    }
    const porchLight = new THREE.Mesh(
      new THREE.SphereGeometry(2.1, 10, 8),
      new THREE.MeshBasicMaterial({ color: '#fef08a' }),
    );
    porchLight.position.set(doorX, 24.4, b.h / 2 + 8);
    group.add(porchLight);

    // Tavern entrance door (maroon frame + wood door + warm window pane)
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(20, 22, 2.2), maroonTrimMat);
    doorFrame.position.set(doorX, 11, b.h / 2 + 0.6);
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(15.5, 19.5, 1.8), doorWoodMat);
    doorLeaf.position.set(doorX, 10.2, b.h / 2 + 1.1);
    const doorWindow = new THREE.Mesh(new THREE.BoxGeometry(9.5, 8.2, 1.2), smokedGlassMat);
    doorWindow.position.set(doorX, 14.8, b.h / 2 + 1.6);
    group.add(doorFrame, doorLeaf, doorWindow);

    // Small vintage Pepsi-style hanging sign jutting off the wall right beside the entrance door!
    const pepsiTex = createDebsPepsiStyleSignTexture();
    const pepsiMat = new THREE.MeshBasicMaterial({ map: pepsiTex });
    const pepsiGrp = new THREE.Group();
    const pepsiArm = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.2, 11),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.78, roughness: 0.28 }),
    );
    pepsiArm.position.set(0, 0, -5.5);
    const pepsiBoard = new THREE.Mesh(
      new THREE.BoxGeometry(15.5, 10.5, 1.4),
      [
        maroonTrimMat,
        maroonTrimMat,
        maroonTrimMat,
        maroonTrimMat,
        pepsiMat,
        pepsiMat,
      ],
    );
    pepsiBoard.rotation.y = Math.PI / 2;
    pepsiGrp.add(pepsiArm, pepsiBoard);
    pepsiGrp.position.set(doorX - 31, 22.5, b.h / 2 + 10.5);
    group.add(pepsiGrp);

    // Glowing Rainbow Beer Neon Window Sign texture (shared by South & West windows)
    const rainbowTex = createRainbowBeerNeonTexture();
    const rainbowNeonMat = new THREE.MeshBasicMaterial({ map: rainbowTex });

    // South (+Z) maroon-trimmed tavern window w/ glowing Rainbow Beer Neon inside!
    const addTavernWindow = (
      wx: number,
      wy: number,
      wz: number,
      ww: number,
      wh: number,
      rotY: number,
      hasRainbowNeon: boolean,
    ): void => {
      const wGrp = new THREE.Group();
      const trim = new THREE.Mesh(new THREE.BoxGeometry(ww + 4, wh + 4, 1.8), maroonTrimMat);
      const sash = new THREE.Mesh(new THREE.BoxGeometry(ww + 1.2, wh + 1.2, 2.0), whiteSashMat);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(ww - 1.5, wh - 1.5, 2.2), smokedGlassMat);
      wGrp.add(trim, sash, glass);
      if (hasRainbowNeon) {
        const neonPlane = new THREE.Mesh(new THREE.PlaneGeometry(ww - 3, wh - 3), rainbowNeonMat);
        neonPlane.position.z = 1.22;
        wGrp.add(neonPlane);
      }
      wGrp.position.set(wx, wy, wz);
      wGrp.rotation.y = rotY;
      group.add(wGrp);
    };

    addTavernWindow(36, 19.5, b.h / 2 + 0.5, 34, 17, 0, true);
    addTavernWindow(-72, 19.5, b.h / 2 + 0.5, 18, 16, 0, false);

    // West (-X) street-facing windows (with second rainbow beer neon!) + North & East neighborhood windows
    addTavernWindow(-b.w / 2 - 0.5, 19.5, 24, 28, 17, -Math.PI / 2, true);
    addTavernWindow(-b.w / 2 - 0.5, 19.5, -24, 28, 17, -Math.PI / 2, false);
    addTavernWindow(b.w / 2 + 0.5, 19.5, 0, 26, 15, Math.PI / 2, false);
    addTavernWindow(-32, 19.5, -b.h / 2 - 0.5, 24, 15, Math.PI, false);
    addTavernWindow(32, 19.5, -b.h / 2 - 0.5, 24, 15, Math.PI, false);

    // Green foundation shrubbery flanking the corner tavern walls
    for (const [sx, sz, sr] of [
      [-68, b.h / 2 + 6, 4.8],
      [20, b.h / 2 + 6, 5.2],
      [54, b.h / 2 + 6, 4.6],
      [-b.w / 2 - 6, 40, 5.0],
      [-b.w / 2 - 6, -42, 4.8],
    ] as const) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(sr * 2.8, 1.4, sr * 2.2), mulchMat);
      bed.position.set(sx, 0.7, sz);
      const bushMain = new THREE.Mesh(new THREE.SphereGeometry(sr, 10, 8), shrubMat);
      bushMain.scale.set(1.25, 0.92, 1.0);
      bushMain.position.set(sx, sr * 0.72, sz);
      const bushSide = new THREE.Mesh(new THREE.SphereGeometry(sr * 0.74, 8, 7), shrubMat);
      bushSide.position.set(sx + sr * 0.78, sr * 0.54, sz + 0.8);
      group.add(bed, bushMain, bushSide);
    }

    // Bespoke rooftop Bowling-Pins + Beer Glass marquee ("DEB'S SPARE TIME") angled toward SW street intersection
    const signGroup = new THREE.Group();
    addInteractiveShopSign(signGroup, "DEB'S SPARE TIME", 'tavern', '#fbbf24', tH + 34, 128);
    signGroup.position.set(-14, 0, b.h * 0.14);
    signGroup.rotation.y = -Math.PI / 7;
    group.add(signGroup);

    // Illuminated entrance doorway canopy reading "DEB'S SPARE TIME"
    const canopyTex = createShopDoorCanopyTexture("DEB'S SPARE TIME", '#fbbf24', 'bodega');
    const canopyMat = new THREE.MeshBasicMaterial({ map: canopyTex, transparent: true, side: THREE.FrontSide });
    const canopyPlane = new THREE.Mesh(new THREE.PlaneGeometry(46, 13), canopyMat);
    canopyPlane.position.set(doorX, 29.8, b.h / 2 + 23.2);
    group.add(canopyPlane);

    return group;
  }

  // 4b-beach. San Bohr City pastel stucco beach-town mid-rise (BeachCityBuilders)
  if (b.archetype === 'beach_stucco') {
    const roofY = addBeachStuccoBuilding(group, b, variantIndex);
    if (b.label) addIntegratedWallSign(group, b, b.label, roofY - 14, variantIndex);
    return group;
  }

  // 4b. Weathered PBR Brick Industrial/Loft Building with Individual Sash Windows, Fire Escapes & Water Tower
  if (b.archetype === 'brick_loft') {
    const loftH = Math.max(58, Math.min(130, b.height * 1.25));
    const brickShades = ['#9c5044', '#a85a4b', '#874640', '#a66251'];
    const brickMat = new THREE.MeshStandardMaterial({
      color: brickShades[variantIndex % brickShades.length],
      map: textures?.brickMap,
      bumpMap: textures?.brickBump,
      bumpScale: 0.9,
      roughness: 0.86,
    });
    const stoneTrimMat = new THREE.MeshStandardMaterial({
      color: '#d6d3d1',
      map: textures?.concreteMap,
      roughness: 0.72,
    });
    const ironMat = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.75, roughness: 0.4 });
    const darkGlassMat = new THREE.MeshStandardMaterial({
      color: '#182234',
      roughness: 0.16,
      metalness: 0.45,
      envMapIntensity: 1.3,
    });
    const warmGlassMat = new THREE.MeshStandardMaterial({
      color: '#313d4f',
      emissive: '#fbbf24',
      emissiveIntensity: 0.42,
      roughness: 0.2,
    });

    const core = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.94, loftH, b.h * 0.94), brickMat);
    core.position.y = loftH / 2;
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.98, 4.5, b.h * 0.98), stoneTrimMat);
    cornice.position.y = loftH + 2;
    group.add(cornice);

    const floors = Math.max(3, Math.floor(loftH / 20));
    const colsZ = Math.max(2, Math.floor((b.w * 0.72) / 22));
    const colsX = Math.max(2, Math.floor((b.h * 0.72) / 22));
    const winGeoZ = new THREE.BoxGeometry(11, 9.5, 1.4);
    const sillGeoZ = new THREE.BoxGeometry(12.6, 1.4, 2.2);
    const winGeoX = new THREE.BoxGeometry(1.4, 9.5, 11);
    const sillGeoX = new THREE.BoxGeometry(2.2, 1.4, 12.6);

    for (let fl = 0; fl < floors; fl++) {
      const wy = 14 + fl * 19;
      for (const s of [-1, 1]) {
        for (let ci = 0; ci < colsZ; ci++) {
          const ox = ((ci + 0.5) / colsZ - 0.5) * b.w * 0.78;
          const lit = (fl * 7 + ci * 13 + variantIndex) % 3 === 0;
          const win = new THREE.Mesh(winGeoZ, lit ? warmGlassMat : darkGlassMat);
          win.position.set(ox, wy, s * (b.h * 0.47 + 0.3));
          const sill = new THREE.Mesh(sillGeoZ, stoneTrimMat);
          sill.position.set(ox, wy - 5.2, s * (b.h * 0.47 + 0.6));
          group.add(win, sill);
        }
        for (let ci = 0; ci < colsX; ci++) {
          const oz = ((ci + 0.5) / colsX - 0.5) * b.h * 0.78;
          const lit = (fl * 11 + ci * 5 + variantIndex) % 3 === 0;
          const win = new THREE.Mesh(winGeoX, lit ? warmGlassMat : darkGlassMat);
          win.position.set(s * (b.w * 0.47 + 0.3), wy, oz);
          const sill = new THREE.Mesh(sillGeoX, stoneTrimMat);
          sill.position.set(s * (b.w * 0.47 + 0.6), wy - 5.2, oz);
          group.add(win, sill);
        }
      }
      // Iron fire escape balcony on south facade
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.32, 1.4, 7), ironMat);
      ledge.position.set(b.w * 0.18, wy - 4.5, b.h * 0.47 + 3.5);
      group.add(ledge);
    }

    // Classic wooden rooftop water tower on iron stilts
    const tankLegs = new THREE.Mesh(new THREE.BoxGeometry(14, 12, 14), ironMat);
    tankLegs.position.set(-b.w * 0.2, loftH + 10, -b.h * 0.2);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 8.5, 16, 10),
      new THREE.MeshStandardMaterial({ color: '#7c4a26', roughness: 0.85 }),
    );
    barrel.position.set(-b.w * 0.2, loftH + 23, -b.h * 0.2);
    const coneCap = new THREE.Mesh(new THREE.ConeGeometry(9.2, 6, 10), ironMat);
    coneCap.position.set(-b.w * 0.2, loftH + 34, -b.h * 0.2);
    group.add(tankLegs, barrel, coneCap);
    if (b.label) addIntegratedWallSign(group, b, b.label, loftH - 14, variantIndex);
    return group;
  }

  // 4c. Mid-Century Googie / Streamline Moderne Chrome Diner (swept cantilevered wing roof, fluted chrome & 2x wide doors!)
  if (b.archetype === 'retro_diner') {
    const isSupperClub = b.id === 'osh_main_diner';
    const isDebsTavern = b.id === 'osh_debs_spare_time';
    const dinerH = 46;
    const isTeal = variantIndex % 2 === 0;
    const bodyCol = isSupperClub ? '#7f1d1d' : isDebsTavern ? '#78350f' : isTeal ? '#0d9488' : '#e11d48';
    const accentTrim = isSupperClub || isDebsTavern ? '#fbbf24' : isTeal ? '#fb7185' : '#2dd4bf';
    const roofCol = isSupperClub ? '#fef3c7' : isDebsTavern ? '#f5ebe0' : isTeal ? '#f0fdfa' : '#fff1f2';

    const stuccoMat = new THREE.MeshStandardMaterial({
      color: roofCol,
      map: textures?.stuccoMap,
      bumpMap: textures?.stuccoBump,
      bumpScale: 0.4,
      roughness: 0.48,
    });
    const chromeSteelMat = new THREE.MeshStandardMaterial({
      color: '#dce4ef',
      map: textures?.corrugatedMetalMap,
      bumpMap: textures?.corrugatedMetalBump,
      bumpScale: 0.45,
      metalness: 0.9,
      roughness: 0.2,
      envMapIntensity: 1.8,
    });
    const enamelMat = new THREE.MeshPhysicalMaterial({
      color: bodyCol,
      roughness: 0.24,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#1b2b3e',
      emissive: '#fde68a',
      emissiveIntensity: 0.42,
      roughness: 0.08,
      metalness: 0.28,
      clearcoat: 1.0,
      envMapIntensity: 2.0,
    });

    // Lower fluted stainless-steel base (0..11u) + recessed panoramic booth glass (11..31u) + porcelain-enamel clerestory (31..46u)
    const lowerBase = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.92, 11.5, b.h * 0.92), chromeSteelMat);
    lowerBase.position.y = 5.75;
    lowerBase.castShadow = true;
    lowerBase.receiveShadow = true;

    const glassCore = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.89, 20.5, b.h * 0.89), glassMat);
    glassCore.position.y = 21.5;

    const upperFascia = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.94, 14.5, b.h * 0.94), stuccoMat);
    upperFascia.position.y = 38.75;
    upperFascia.castShadow = true;

    const enamelStripe = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.96, 6.2, b.h * 0.96), enamelMat);
    enamelStripe.position.y = 36.2;

    const chromeBelt = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.97, 1.8, b.h * 0.97), chromeSteelMat);
    chromeBelt.position.y = 11.8;
    const chromeTop = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.97, 1.8, b.h * 0.97), chromeSteelMat);
    chromeTop.position.y = 32.0;

    // Rounded Streamline Moderne chrome corner columns (softens boxy silhouette!)
    const colGeo = new THREE.CylinderGeometry(5.5, 5.5, dinerH, 12);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const col = new THREE.Mesh(colGeo, chromeSteelMat);
        col.position.set(sx * (b.w * 0.45), dinerH / 2, sz * (b.h * 0.45));
        group.add(col);
      }
    }

    // Sweeping Mid-Century Googie cantilevered butterfly wing roof overhang!
    const wingRoof = new THREE.Mesh(new THREE.BoxGeometry(b.w * 1.08, 3.2, b.h * 1.08), stuccoMat);
    wingRoof.position.y = dinerH + 3.8;
    wingRoof.rotation.z = 0.045;
    wingRoof.castShadow = true;

    const wingEdge = new THREE.Mesh(new THREE.BoxGeometry(b.w * 1.09, 1.6, b.h * 1.09), enamelMat);
    wingEdge.position.y = dinerH + 4.2;
    wingEdge.rotation.z = 0.045;

    // Glowing Mid-Century Neon Tube accents along cantilevered roof lip & lower beltline
    const neonTrimMat = new THREE.MeshBasicMaterial({ color: accentTrim });
    const neonGoldMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
    const roofNeonBand = new THREE.Mesh(new THREE.BoxGeometry(b.w * 1.1, 0.85, b.h * 1.1), neonTrimMat);
    roofNeonBand.position.y = dinerH + 3.2;
    roofNeonBand.rotation.z = 0.045;
    const beltNeonBand = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.985, 0.75, b.h * 0.985), neonGoldMat);
    beltNeonBand.position.y = 12.9;
    group.add(roofNeonBand, beltNeonBand);

    // Backlit booth & cozy pendant silhouettes gleaming through the panoramic glass windows!
    const boothSilhouetteMat = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.55 });
    const pendantMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const addWindowInteriorSilhouettes = (span: number, depthHalf: number, axis: 'z' | 'x', dir: 1 | -1) => {
      const bayCount = Math.max(2, Math.floor(span / 42));
      for (let bi = 0; bi < bayCount; bi++) {
        const off = -span * 0.34 + ((bi + 0.5) / bayCount) * span * 0.68;
        const pGlow = new THREE.Mesh(new THREE.ConeGeometry(2.2, 2.0, 10), pendantMat);
        const booth = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? 12 : 2.0, 7.5, axis === 'z' ? 2.0 : 12),
          boothSilhouetteMat,
        );
        if (axis === 'z') {
          pGlow.position.set(off, 25.5, dir * (depthHalf - 2.2));
          booth.position.set(off, 14.2, dir * (depthHalf - 1.8));
        } else {
          pGlow.position.set(dir * (depthHalf - 2.2), 25.5, off);
          booth.position.set(dir * (depthHalf - 1.8), 14.2, off);
        }
        group.add(pGlow, booth);
      }
    };
    addWindowInteriorSilhouettes(b.w * 0.89, (b.h * 0.89) / 2, 'z', 1);
    addWindowInteriorSilhouettes(b.w * 0.89, (b.h * 0.89) / 2, 'z', -1);
    addWindowInteriorSilhouettes(b.h * 0.89, (b.w * 0.89) / 2, 'x', 1);
    addWindowInteriorSilhouettes(b.h * 0.89, (b.w * 0.89) / 2, 'x', -1);

    // Angled Googie structural chrome V-struts supporting the cantilevered wing overhang!
    const strutGeo = new THREE.CylinderGeometry(0.95, 1.25, 16, 8);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const strut = new THREE.Mesh(strutGeo, chromeSteelMat);
        strut.position.set(sx * (b.w * 0.49), dinerH - 3.5, sz * (b.h * 0.49));
        strut.rotation.z = -sx * 0.28;
        strut.rotation.x = sz * 0.28;
        group.add(strut);
      }
    }

    group.add(lowerBase, glassCore, upperFascia, enamelStripe, chromeBelt, chromeTop, wingRoof, wingEdge);

    // Inviting Googie neon-rimmed chrome doorways + curved entrance arches on EVERY street-facing side!
    const doorSides = b.doorSides && b.doorSides.length > 0 ? b.doorSides : (['south', 'east'] as const);
    for (const side of doorSides) {
      addCommercialEntranceDoor(
        group,
        b.w * 0.92,
        b.h * 0.92,
        side,
        bodyCol,
        accentTrim,
        true,
        b.label ?? 'STARLIGHT DINER',
        'diner',
      );
      const arch = new THREE.Mesh(new THREE.TorusGeometry(22.0, 1.15, 8, 22, Math.PI), neonTrimMat);
      const halfX = b.w * 0.46 + 0.8;
      const halfZ = b.h * 0.46 + 0.8;
      if (side === 'south') {
        arch.position.set(0, 14, halfZ);
      } else if (side === 'north') {
        arch.position.set(0, 14, -halfZ);
        arch.rotation.y = Math.PI;
      } else if (side === 'east') {
        arch.position.set(halfX, 14, 0);
        arch.rotation.y = Math.PI / 2;
      } else {
        arch.position.set(-halfX, 14, 0);
        arch.rotation.y = -Math.PI / 2;
      }
      group.add(arch);
    }

    // Iconic Mid-Century / Supper Club / Tavern Marquee + Cantilevered Vertical Roadside Blade Sign!
    const customSignStyle: InteractiveSignStyle = isSupperClub
      ? 'supper_club'
      : isDebsTavern
        ? 'tavern'
        : 'diner';
    addInteractiveShopSign(
      group,
      b.label ?? 'STARLIGHT DINER',
      customSignStyle,
      accentTrim,
      dinerH + 22,
      Math.min(Math.max(b.w, b.h) * 0.84, 118),
    );
    addProjectingCornerBladeSign(
      group,
      b.w,
      b.h,
      doorSides[0],
      isSupperClub ? 'SUPPER' : isDebsTavern ? "DEB'S" : 'DINER',
      isSupperClub ? '#7f1d1d' : isDebsTavern ? '#78350f' : isTeal ? '#0f766e' : '#9f1239',
      accentTrim,
      isSupperClub ? 'OLD FASHIONEDS' : isDebsTavern ? 'FISH FRY' : 'OPEN 24H',
      42,
      40,
    );

    // Wide storefront patio canopy + menu board + seated/queued outdoor diners (keeps entrance clear!)
    const patioSide = doorSides[0];
    const pDirZ = patioSide === 'south' ? 1 : patioSide === 'north' ? -1 : 0;
    const pDirX = patioSide === 'east' ? 1 : patioSide === 'west' ? -1 : 0;
    const patioDist = (pDirZ !== 0 ? b.h : b.w) * 0.54 + 6;
    const patioGrp = new THREE.Group();
    patioGrp.position.set(pDirX * patioDist, 0, pDirZ * patioDist);
    if (patioSide === 'north') patioGrp.rotation.y = Math.PI;
    else if (patioSide === 'east') patioGrp.rotation.y = Math.PI / 2;
    else if (patioSide === 'west') patioGrp.rotation.y = -Math.PI / 2;

    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(Math.min(b.w * 0.85, 160), 2.2, 22),
      enamelMat,
    );
    awning.position.set(0, 22, 6);
    awning.rotation.x = 0.22;
    patioGrp.add(awning);

    const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.76 });
    const umbMat = new THREE.MeshStandardMaterial({ color: accentTrim, roughness: 0.62 });
    for (const px of [-38, 38]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 2.8, 9, 8), chromeSteelMat);
      post.position.set(px, 4.5, 10);
      const tTop = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 1.2, 12), woodMat);
      tTop.position.set(px, 9.2, 10);
      const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 19, 6), chromeSteelMat);
      umbPole.position.set(px, 14, 10);
      const umb = new THREE.Mesh(new THREE.ConeGeometry(12.5, 4.8, 8), umbMat);
      umb.position.set(px, 24, 10);
      patioGrp.add(post, tTop, umbPole, umb);

      if (textures) {
        const patron = buildTier3Character(
          `diner_pat_${b.id}_${px}`,
          false,
          false,
          px < 0 ? bodyCol : accentTrim,
          '#f8fafc',
          textures,
        );
        patron.group.position.set(px + (px < 0 ? -9 : 9), 0, 10);
        patron.group.rotation.y = px < 0 ? 0 : Math.PI;
        patioGrp.add(patron.group);
      }
    }
    if (textures) {
      const wait1 = buildTier3Character(`diner_q1_${b.id}`, false, false, '#1e3a8a', '#f8fafc', textures);
      wait1.group.position.set(-22, 0, 6);
      wait1.group.rotation.y = Math.PI / 2;
      const host = buildTier3Character(`diner_host_${b.id}`, false, false, '#f8fafc', bodyCol, textures);
      host.group.position.set(18, 0, 4);
      host.group.rotation.y = -Math.PI / 2;
      patioGrp.add(wait1.group, host.group);
    }
    group.add(patioGrp);
    return group;
  }

  // 4d. Multi-Deck Open Architectural Concrete Parking Garage
  if (b.archetype === 'parking_garage') {
    const decks = 4;
    const deckStep = 16;
    const garageH = decks * deckStep;
    const concreteMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      map: textures?.concreteMap,
      bumpMap: textures?.concreteBump,
      bumpScale: 0.75,
      roughness: 0.86,
    });
    const voidMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.9 });
    const yellowMat = new THREE.MeshBasicMaterial({ color: '#facc15' });

    const core = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.86, garageH, b.h * 0.86), voidMat);
    core.position.y = garageH / 2;
    core.castShadow = true;
    group.add(core);

    for (let d = 0; d <= decks; d++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.96, 4.2, b.h * 0.96), concreteMat);
      slab.position.y = Math.max(2.1, d * deckStep);
      slab.receiveShadow = true;
      group.add(slab);
    }
    // Concrete corner columns & elevator stair shaft
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(8, garageH + 4, 8), concreteMat);
        pillar.position.set(sx * b.w * 0.45, garageH / 2 + 2, sz * b.h * 0.45);
        group.add(pillar);
      }
    }
    const stairTower = new THREE.Mesh(
      new THREE.BoxGeometry(22, garageH + 14, 22),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.75 }),
    );
    stairTower.position.set(b.w * 0.34, (garageH + 14) / 2, b.h * 0.34);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(36, 1.8, 1.8), yellowMat);
    bar.position.set(0, 12, b.h * 0.48 + 2);
    group.add(stairTower, bar);

    // Inviting street-level drive-in / walk-in entrance archway on the active interactive Parking Garage!
    if (b.label === 'SAN BOHR MULTI-DECK GARAGE') {
      const archMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.24 });
      const signTex = createNeonSignTexture('PARKING GARAGE • ENTER [E]', '#38bdf8');
      const signMat = new THREE.MeshBasicMaterial({ map: signTex });
      const addGarageEntry = (x: number, z: number, rotY: number): void => {
        const eg = new THREE.Group();
        eg.position.set(x, 0, z);
        eg.rotation.y = rotY;
        const glow = new THREE.Mesh(new THREE.BoxGeometry(36, 15, 2.5), archMat);
        glow.position.y = 7.5;
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(38, 7), signMat);
        sign.position.set(0, 18.5, 2.2);
        eg.add(glow, sign);
        group.add(eg);
      };
      addGarageEntry(0, b.h * 0.48 + 1, 0);
      addGarageEntry(0, -b.h * 0.48 - 1, Math.PI);
      addGarageEntry(b.w * 0.48 + 1, 0, Math.PI / 2);
      addGarageEntry(-b.w * 0.48 - 1, 0, -Math.PI / 2);
    }

    if (b.isInteractive) {
      addInteractiveShopSign(group, b.label ?? 'SAN BOHR MULTI-DECK GARAGE', 'parking', '#38bdf8', garageH + 22, 106);
    } else {
      addIntegratedWallSign(group, b, b.label ?? 'CITY PARKING', garageH - 10, variantIndex + 3);
    }
    return group;
  }

  // 4e. Classic Grand Cinema / Civic Theater with Illuminated Street Marquee & Blade Sign
  if (b.archetype === 'civic_theater') {
    const thH = Math.max(66, Math.min(115, b.height * 1.1));
    const sandstoneMat = new THREE.MeshStandardMaterial({ color: '#d6c7b2', roughness: 0.65 });
    const velvetMat = new THREE.MeshStandardMaterial({ color: '#581c87', roughness: 0.55 });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.94, thH, b.h * 0.94), sandstoneMat);
    hall.position.y = thH / 2;
    hall.castShadow = true;
    hall.receiveShadow = true;

    const lobbyRecess = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.62, 22, b.h * 0.98), velvetMat);
    lobbyRecess.position.y = 11;
    const marquee = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.72, 6, 18),
      new THREE.MeshBasicMaterial({ color: '#fef08a' }),
    );
    marquee.position.set(0, 25, b.h * 0.48 + 7);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(5, thH * 0.68, 14),
      new THREE.MeshBasicMaterial({ color: '#ff3ea5' }),
    );
    blade.position.set(0, thH * 0.62, b.h * 0.48 + 6);
    const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.98, 5, b.h * 0.98), velvetMat);
    roofParapet.position.y = thH + 2.5;

    group.add(hall, lobbyRecess, marquee, blade, roofParapet);
    addIntegratedWallSign(group, b, b.label ?? 'NEON CINEMA', thH - 12, 2);
    return group;
  }

  // 4f. Singular Downtown Limestone Civic Clock Tower & Spire
  if (b.archetype === 'clock_tower') {
    const baseH = 52;
    const towerH = 148;
    const limeMat = new THREE.MeshStandardMaterial({
      color: '#e5dfd4',
      map: textures?.limestoneMap,
      bumpMap: textures?.limestoneBump,
      bumpScale: 0.9,
      roughness: 0.68,
    });
    const copperMat = new THREE.MeshStandardMaterial({ color: '#0d9488', metalness: 0.45, roughness: 0.45 });
    const faceMat = new THREE.MeshBasicMaterial({ color: '#fef9c3' });
    const handMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

    const hallBase = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.94, baseH, b.h * 0.94), limeMat);
    hallBase.position.y = baseH / 2;
    hallBase.castShadow = true;
    hallBase.receiveShadow = true;

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.44, towerH, b.h * 0.44), limeMat);
    shaft.position.y = baseH + towerH / 2;
    shaft.castShadow = true;

    const clockTop = baseH + towerH - 24;
    for (let k = 0; k < 4; k++) {
      const dialGroup = new THREE.Group();
      const ang = (k * Math.PI) / 2;
      dialGroup.rotation.y = ang;
      const face = new THREE.Mesh(new THREE.CircleGeometry(14, 18), faceMat);
      face.position.set(0, clockTop, b.h * 0.22 + 0.8);
      const minHand = new THREE.Mesh(new THREE.BoxGeometry(1.4, 10, 0.5), handMat);
      minHand.position.set(0, clockTop + 3.5, b.h * 0.22 + 1.2);
      const hrHand = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.4, 0.5), handMat);
      hrHand.position.set(2.8, clockTop, b.h * 0.22 + 1.2);
      dialGroup.add(face, minHand, hrHand);
      group.add(dialGroup);
    }

    const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(b.w * 0.32, 46, 4), copperMat);
    spireRoof.rotation.y = Math.PI / 4;
    spireRoof.position.y = baseH + towerH + 23;

    group.add(hallBase, shaft, spireRoof);
    addIntegratedWallSign(group, b, b.label ?? 'CIVIC CLOCK TOWER', baseH - 12, 1);
    return group;
  }

  // 4g0. Landmark Exterior for BOARDWALK NEON ARCADE (Art Deco neon strips, huge marquee, blade sign & glowing portals!)
  if (b.label === 'BOARDWALK NEON ARCADE') {
    const storeH = Math.max(66, Math.min(82, b.height + 32));
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#1e1b4b',
      map: textures?.stuccoMap,
      bumpMap: textures?.stuccoBump,
      bumpScale: 0.45,
      roughness: 0.45,
      metalness: 0.18,
    });
    const trimGoldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      metalness: 0.78,
      roughness: 0.24,
    });
    const plinthMat = new THREE.MeshStandardMaterial({ color: '#0f0728', roughness: 0.38, metalness: 0.3 });
    const pinkMat = new THREE.MeshBasicMaterial({ color: '#ff3ea5' });
    const cyanMat = new THREE.MeshBasicMaterial({ color: '#00f0ff' });
    const goldBulbMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    const glassGlowMat = new THREE.MeshPhysicalMaterial({
      color: '#17103a',
      emissive: '#38bdf8',
      emissiveIntensity: 0.55,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
    });

    const core = new THREE.Mesh(new THREE.BoxGeometry(b.w, storeH, b.h), wallMat);
    core.position.y = storeH / 2;
    core.castShadow = true;
    core.receiveShadow = true;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.8, 4.5, b.h + 1.8), plinthMat);
    plinth.position.y = 2.25;
    const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(b.w + 5.2, 4.5, b.h + 5.2), trimGoldMat);
    roofParapet.position.y = storeH + 1.8;
    group.add(core, plinth, roofParapet);

    // 3 wrapping horizontal neon speed-stripes around all 4 facades
    const stripeSpecs: Array<[number, THREE.MeshBasicMaterial, number]> = [
      [33.5, pinkMat, 1.8],
      [36.5, cyanMat, 1.6],
      [storeH - 3.5, goldBulbMat, 1.4],
    ];
    for (const [sy, sMat, sThick] of stripeSpecs) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 2.6, sThick, b.h + 2.6), sMat);
      band.position.y = sy;
      group.add(band);
    }

    // Art Deco vertical fluted gold pilasters on every corner
    for (const cxOff of [-b.w / 2 - 0.6, b.w / 2 + 0.6]) {
      for (const czOff of [-b.h / 2 - 0.6, b.h / 2 + 0.6]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(4.2, storeH + 2, 4.2), trimGoldMat);
        pil.position.set(cxOff, storeH / 2, czOff);
        group.add(pil);
      }
    }

    // Backlit ground-floor arcade windows showing glowing CRT silhouettes inside + upper Deco mullions
    const addArcadeWindowBay = (span: number, depthHalf: number, axis: 'z' | 'x', dir: 1 | -1) => {
      const bayW = span * 0.74;
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'z' ? bayW : 1.4, 21, axis === 'z' ? 1.4 : bayW),
        glassGlowMat,
      );
      if (axis === 'z') win.position.set(0, 16, dir * (depthHalf + 0.3));
      else win.position.set(dir * (depthHalf + 0.3), 16, 0);
      group.add(win);

      for (let ci = -1; ci <= 1; ci++) {
        const cabGlow = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? 10 : 0.8, 13, axis === 'z' ? 0.8 : 10),
          ci === 0 ? pinkMat : ci < 0 ? cyanMat : goldBulbMat,
        );
        if (axis === 'z') cabGlow.position.set(ci * (bayW * 0.28), 14.5, dir * (depthHalf + 1.1));
        else cabGlow.position.set(dir * (depthHalf + 1.1), 14.5, ci * (bayW * 0.28));
        group.add(cabGlow);
      }
    };
    addArcadeWindowBay(b.w, b.h / 2, 'z', 1);
    addArcadeWindowBay(b.w, b.h / 2, 'z', -1);
    addArcadeWindowBay(b.h, b.w / 2, 'x', 1);
    addArcadeWindowBay(b.h, b.w / 2, 'x', -1);

    // Distinct inviting curved neon entrance portals + bulb awnings + glowing boardwalk entry mats
    const doorSides = b.doorSides && b.doorSides.length > 0 ? b.doorSides : (['south', 'east'] as const);
    const enterMatTex = createNeonSignTexture('ENTER • PLAY $1 • WIN $5', '#00f0ff');
    for (const side of doorSides) {
      addCommercialEntranceDoor(group, b.w, b.h, side, '#9d174d', '#00f0ff', false);

      const portal = new THREE.Group();
      if (side === 'south') {
        portal.position.set(0, 0, b.h / 2 + 1.8);
      } else if (side === 'north') {
        portal.position.set(0, 0, -(b.h / 2 + 1.8));
        portal.rotation.y = Math.PI;
      } else if (side === 'east') {
        portal.position.set(b.w / 2 + 1.8, 0, 0);
        portal.rotation.y = Math.PI / 2;
      } else {
        portal.position.set(-(b.w / 2 + 1.8), 0, 0);
        portal.rotation.y = -Math.PI / 2;
      }

      // Twin glowing neon entrance arches curving over the doorway
      const archOuter = new THREE.Mesh(
        new THREE.TorusGeometry(23, 1.35, 8, 22, Math.PI),
        pinkMat,
      );
      archOuter.position.set(0, 14, 0.8);
      const archInner = new THREE.Mesh(
        new THREE.TorusGeometry(20.5, 0.9, 8, 20, Math.PI),
        cyanMat,
      );
      archInner.position.set(0, 14, 1.2);

      // Warm gold awning soffit marquee bulbs
      for (let bi = -3; bi <= 3; bi++) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), goldBulbMat);
        bulb.position.set(bi * 6.2, 30.8, 8.8);
        portal.add(bulb);
      }

      // Glowing sidewalk boardwalk entry runner sign right at threshold
      const matMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(36, 9),
        new THREE.MeshBasicMaterial({ map: enterMatTex, side: THREE.FrontSide }),
      );
      matMesh.rotation.x = -Math.PI / 2;
      matMesh.position.set(0, 0.55, 7.2);

      portal.add(archOuter, archInner, matMesh);
      group.add(portal);
    }

    // HUGE cantilevered bulb-ringed Art Deco rooftop marquee (`136u × 44u`)
    const marqueeW = Math.min(Math.max(b.w, b.h) * 1.15, 148);
    const marqueeH = 44;
    const marqueeY = storeH + 28;
    const marqueeGrp = new THREE.Group();
    marqueeGrp.position.set(0, marqueeY, 0);
    // Align facing main entrance street orientation
    if (doorSides[0] === 'east' || doorSides[0] === 'west') {
      marqueeGrp.rotation.y = Math.PI / 2;
    }

    for (const px of [-marqueeW * 0.28, marqueeW * 0.28]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 30, 10), trimGoldMat);
      pylon.position.set(px, -18, 0);
      marqueeGrp.add(pylon);
    }

    const marqueeBacking = new THREE.Mesh(
      new THREE.BoxGeometry(marqueeW + 6, marqueeH + 6, 4.4),
      trimGoldMat,
    );
    const marqueeTex = createArcadeArtTexture('exterior_marquee');
    const marqueeFront = new THREE.Mesh(
      new THREE.PlaneGeometry(marqueeW, marqueeH),
      new THREE.MeshBasicMaterial({ map: marqueeTex, side: THREE.FrontSide }),
    );
    marqueeFront.position.z = 2.4;
    const marqueeBack = new THREE.Mesh(
      new THREE.PlaneGeometry(marqueeW, marqueeH),
      new THREE.MeshBasicMaterial({ map: marqueeTex, side: THREE.FrontSide }),
    );
    marqueeBack.position.z = -2.4;
    marqueeBack.rotation.y = Math.PI;
    marqueeGrp.add(marqueeBacking, marqueeFront, marqueeBack);

    // 26 perimeter warm-gold glowing carnival marquee bulbs around the crown billboard
    const colsTop = 9;
    for (let i = 0; i < colsTop; i++) {
      const bx = -marqueeW * 0.48 + (i / (colsTop - 1)) * (marqueeW * 0.96);
      for (const by of [marqueeH * 0.5 + 1.5, -marqueeH * 0.5 - 1.5]) {
        const bFront = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8), goldBulbMat);
        bFront.position.set(bx, by, 2.8);
        const bBack = bFront.clone();
        bBack.position.z = -2.8;
        marqueeGrp.add(bFront, bBack);
      }
    }
    for (let j = 0; j < 4; j++) {
      const by = -marqueeH * 0.36 + (j / 3) * (marqueeH * 0.72);
      for (const bx of [-marqueeW * 0.5 - 1.5, marqueeW * 0.5 + 1.5]) {
        const bFront = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8), goldBulbMat);
        bFront.position.set(bx, by, 2.8);
        const bBack = bFront.clone();
        bBack.position.z = -2.8;
        marqueeGrp.add(bFront, bBack);
      }
    }
    group.add(marqueeGrp);

    // Tall projecting vertical 'ARCADE' blade sign cantilevered off the primary corner
    const bladeTex = createArcadeArtTexture('vertical_blade');
    const bladeGrp = new THREE.Group();
    const bladeFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 62, 20), trimGoldMat);
    const bladeSideL = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 58),
      new THREE.MeshBasicMaterial({ map: bladeTex, side: THREE.FrontSide }),
    );
    bladeSideL.rotation.y = -Math.PI / 2;
    bladeSideL.position.x = -1.75;
    const bladeSideR = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 58),
      new THREE.MeshBasicMaterial({ map: bladeTex, side: THREE.FrontSide }),
    );
    bladeSideR.rotation.y = Math.PI / 2;
    bladeSideR.position.x = 1.75;
    const strutT = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.5, 14), cyanMat);
    strutT.position.set(0, 18, -12);
    const strutB = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.5, 14), pinkMat);
    strutB.position.set(0, -18, -12);
    bladeGrp.add(bladeFrame, bladeSideL, bladeSideR, strutT, strutB);

    const pSide = doorSides[0];
    if (pSide === 'south') {
      bladeGrp.position.set(-b.w * 0.36, 48, b.h / 2 + 16);
    } else if (pSide === 'north') {
      bladeGrp.position.set(b.w * 0.36, 48, -(b.h / 2 + 16));
      bladeGrp.rotation.y = Math.PI;
    } else if (pSide === 'east') {
      bladeGrp.position.set(b.w / 2 + 16, 48, b.h * 0.36);
      bladeGrp.rotation.y = Math.PI / 2;
    } else {
      bladeGrp.position.set(-(b.w / 2 + 16), 48, -b.h * 0.36);
      bladeGrp.rotation.y = -Math.PI / 2;
    }
    group.add(bladeGrp);

    return group;
  }

  // 4g0b. Landmark Exterior for VICE THREADS BOUTIQUE (Miami Art Deco limestone, rose-gold pilasters, showroom windows, crown marquee & vertical COUTURE blade sign!)
  if (b.label === 'VICE THREADS BOUTIQUE') {
    const storeH = Math.max(66, Math.min(82, b.height + 30));
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#f3eadf',
      map: textures?.stuccoMap,
      bumpMap: textures?.stuccoBump,
      bumpScale: 0.4,
      roughness: 0.48,
      metalness: 0.08,
    });
    const plumMat = new THREE.MeshStandardMaterial({ color: '#3b0a45', roughness: 0.45, metalness: 0.18 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      metalness: 0.85,
      roughness: 0.22,
    });
    const roseGoldMat = new THREE.MeshStandardMaterial({
      color: '#f4a28c',
      metalness: 0.78,
      roughness: 0.25,
    });
    const obsidianPlinthMat = new THREE.MeshStandardMaterial({
      color: '#140c1f',
      roughness: 0.32,
      metalness: 0.25,
    });
    const champagneGlowMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
    const roseGlowMat = new THREE.MeshBasicMaterial({ color: '#f472b6' });
    const showroomGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#1f102e',
      emissive: '#fde68a',
      emissiveIntensity: 0.48,
      roughness: 0.08,
      metalness: 0.2,
      clearcoat: 1.0,
    });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.72 });

    const core = new THREE.Mesh(new THREE.BoxGeometry(b.w, storeH, b.h), wallMat);
    core.position.y = storeH / 2;
    core.castShadow = true;
    core.receiveShadow = true;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 2.0, 4.6, b.h + 2.0), obsidianPlinthMat);
    plinth.position.y = 2.3;
    const corniceLower = new THREE.Mesh(new THREE.BoxGeometry(b.w + 4.4, 3.2, b.h + 4.4), plumMat);
    corniceLower.position.y = storeH + 0.8;
    const corniceCrown = new THREE.Mesh(new THREE.BoxGeometry(b.w + 6.0, 2.8, b.h + 6.0), brassMat);
    corniceCrown.position.y = storeH + 3.6;
    group.add(core, plinth, corniceLower, corniceCrown);

    // Wrapping architectural champagne-gold & blush-rose Deco trims
    const bands: Array<[number, THREE.MeshBasicMaterial, number]> = [
      [34.5, champagneGlowMat, 1.4],
      [37.2, roseGlowMat, 1.3],
      [storeH - 3.0, champagneGlowMat, 1.2],
    ];
    for (const [sy, bMat, thick] of bands) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 2.5, thick, b.h + 2.5), bMat);
      band.position.y = sy;
      group.add(band);
    }

    // Fluted Rose-Gold Art Deco corner pilasters
    for (const cxOff of [-b.w / 2 - 0.7, b.w / 2 + 0.7]) {
      for (const czOff of [-b.h / 2 - 0.7, b.h / 2 + 0.7]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(4.4, storeH + 2.5, 4.4), roseGoldMat);
        pil.position.set(cxOff, storeH / 2, czOff);
        group.add(pil);
      }
    }

    // Backlit Couture Showroom Display Windows showing designer garment & mannequin silhouettes inside
    const addCoutureDisplayBay = (span: number, depthHalf: number, axis: 'z' | 'x', dir: 1 | -1) => {
      const bayW = span * 0.72;
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'z' ? bayW : 1.5, 22, axis === 'z' ? 1.5 : bayW),
        showroomGlassMat,
      );
      if (axis === 'z') win.position.set(0, 16.5, dir * (depthHalf + 0.35));
      else win.position.set(dir * (depthHalf + 0.35), 16.5, 0);
      group.add(win);

      const frameBar = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'z' ? bayW + 2 : 2.1, 1.6, axis === 'z' ? 2.1 : bayW + 2),
        brassMat,
      );
      if (axis === 'z') frameBar.position.set(0, 27.8, dir * (depthHalf + 0.5));
      else frameBar.position.set(dir * (depthHalf + 0.5), 27.8, 0);
      group.add(frameBar);

      // Three stylized illuminated showcase mannequins / coat forms visible across each storefront bay
      for (let mi = -1; mi <= 1; mi++) {
        const dummy = new THREE.Mesh(
          new THREE.CylinderGeometry(2.1, 2.9, 13.5, 10),
          mi === 0 ? roseGlowMat : champagneGlowMat,
        );
        if (axis === 'z') dummy.position.set(mi * (bayW * 0.28), 14.2, dir * (depthHalf + 1.0));
        else dummy.position.set(dir * (depthHalf + 1.0), 14.2, mi * (bayW * 0.28));
        group.add(dummy);
      }
    };
    addCoutureDisplayBay(b.w, b.h / 2, 'z', 1);
    addCoutureDisplayBay(b.w, b.h / 2, 'z', -1);
    addCoutureDisplayBay(b.h, b.w / 2, 'x', 1);
    addCoutureDisplayBay(b.h, b.w / 2, 'x', -1);

    // Haute-couture gilded double-door portals + soffit globes + topiary planters + threshold runner on every doorSide
    const doorSides = b.doorSides && b.doorSides.length > 0 ? b.doorSides : (['south', 'east'] as const);
    const runnerTex = createBoutiqueArtTexture('threshold_runner');
    for (const side of doorSides) {
      addCommercialEntranceDoor(
        group,
        b.w,
        b.h,
        side,
        '#4a154b',
        '#fbbf24',
        true,
        b.label ?? 'VICE THREADS BOUTIQUE',
        'boutique',
      );

      const portal = new THREE.Group();
      if (side === 'south') {
        portal.position.set(0, 0, b.h / 2 + 1.8);
      } else if (side === 'north') {
        portal.position.set(0, 0, -(b.h / 2 + 1.8));
        portal.rotation.y = Math.PI;
      } else if (side === 'east') {
        portal.position.set(b.w / 2 + 1.8, 0, 0);
        portal.rotation.y = Math.PI / 2;
      } else {
        portal.position.set(-(b.w / 2 + 1.8), 0, 0);
        portal.rotation.y = -Math.PI / 2;
      }

      const archGold = new THREE.Mesh(
        new THREE.TorusGeometry(22.5, 1.3, 8, 24, Math.PI),
        brassMat,
      );
      archGold.position.set(0, 14, 0.85);
      const archRose = new THREE.Mesh(
        new THREE.TorusGeometry(20.2, 0.85, 8, 22, Math.PI),
        roseGlowMat,
      );
      archRose.position.set(0, 14, 1.25);

      for (let bi = -3; bi <= 3; bi++) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.9, 8, 8), champagneGlowMat);
        bulb.position.set(bi * 6.0, 30.8, 8.6);
        portal.add(bulb);
      }

      // Flanking brass planters with pruned topiary spheres outside the entrance path
      for (const px of [-24.5, 24.5]) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.0, 5.2, 10), brassMat);
        pot.position.set(px, 2.6, 3.2);
        const shrub = new THREE.Mesh(new THREE.SphereGeometry(3.1, 10, 10), foliageMat);
        shrub.position.set(px, 7.6, 3.2);
        portal.add(pot, shrub);
      }

      const runnerMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(36, 9),
        new THREE.MeshBasicMaterial({ map: runnerTex, side: THREE.FrontSide }),
      );
      runnerMesh.rotation.x = -Math.PI / 2;
      runnerMesh.position.set(0, 0.56, 7.4);

      portal.add(archGold, archRose, runnerMesh);
      group.add(portal);
    }

    // Grand Oversized Art Deco Crown Marquee atop Roof (`140u × 42u`) ringed with champagne bulbs
    const marqueeW = Math.min(Math.max(b.w, b.h) * 1.15, 148);
    const marqueeH = 42;
    const marqueeY = storeH + 28;
    const marqueeGrp = new THREE.Group();
    marqueeGrp.position.set(0, marqueeY, 0);
    if (doorSides[0] === 'east' || doorSides[0] === 'west') {
      marqueeGrp.rotation.y = Math.PI / 2;
    }

    for (const px of [-marqueeW * 0.28, marqueeW * 0.28]) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.7, 29, 10), brassMat);
      pylon.position.set(px, -17.5, 0);
      marqueeGrp.add(pylon);
    }

    const marqueeBacking = new THREE.Mesh(
      new THREE.BoxGeometry(marqueeW + 6, marqueeH + 6, 4.4),
      brassMat,
    );
    const marqueeTex = createBoutiqueArtTexture('exterior_marquee');
    const marqueeFront = new THREE.Mesh(
      new THREE.PlaneGeometry(marqueeW, marqueeH),
      new THREE.MeshBasicMaterial({ map: marqueeTex, side: THREE.FrontSide }),
    );
    marqueeFront.position.z = 2.4;
    const marqueeBack = new THREE.Mesh(
      new THREE.PlaneGeometry(marqueeW, marqueeH),
      new THREE.MeshBasicMaterial({ map: marqueeTex, side: THREE.FrontSide }),
    );
    marqueeBack.position.z = -2.4;
    marqueeBack.rotation.y = Math.PI;
    marqueeGrp.add(marqueeBacking, marqueeFront, marqueeBack);

    const colsTop = 9;
    for (let i = 0; i < colsTop; i++) {
      const bx = -marqueeW * 0.48 + (i / (colsTop - 1)) * (marqueeW * 0.96);
      for (const by of [marqueeH * 0.5 + 1.5, -marqueeH * 0.5 - 1.5]) {
        const bFront = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 8), champagneGlowMat);
        bFront.position.set(bx, by, 2.8);
        const bBack = bFront.clone();
        bBack.position.z = -2.8;
        marqueeGrp.add(bFront, bBack);
      }
    }
    group.add(marqueeGrp);

    // Tall Cantilevered Vertical 'COUTURE' Art Deco Blade Sign on primary corner
    const bladeTex = createBoutiqueArtTexture('vertical_blade');
    const bladeGrp = new THREE.Group();
    const bladeFrame = new THREE.Mesh(new THREE.BoxGeometry(3.2, 62, 20), brassMat);
    const bladeSideL = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 58),
      new THREE.MeshBasicMaterial({ map: bladeTex, side: THREE.FrontSide }),
    );
    bladeSideL.rotation.y = -Math.PI / 2;
    bladeSideL.position.x = -1.75;
    const bladeSideR = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 58),
      new THREE.MeshBasicMaterial({ map: bladeTex, side: THREE.FrontSide }),
    );
    bladeSideR.rotation.y = Math.PI / 2;
    bladeSideR.position.x = 1.75;
    const strutT = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 14), champagneGlowMat);
    strutT.position.set(0, 18, -12);
    const strutB = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 14), roseGlowMat);
    strutB.position.set(0, -18, -12);
    bladeGrp.add(bladeFrame, bladeSideL, bladeSideR, strutT, strutB);

    const pSide = doorSides[0];
    if (pSide === 'south') {
      bladeGrp.position.set(-b.w * 0.36, 48, b.h / 2 + 16);
    } else if (pSide === 'north') {
      bladeGrp.position.set(b.w * 0.36, 48, -(b.h / 2 + 16));
      bladeGrp.rotation.y = Math.PI;
    } else if (pSide === 'east') {
      bladeGrp.position.set(b.w / 2 + 16, 48, b.h * 0.36);
      bladeGrp.rotation.y = Math.PI / 2;
    } else {
      bladeGrp.position.set(-(b.w / 2 + 16), 48, -b.h * 0.36);
      bladeGrp.rotation.y = -Math.PI / 2;
    }
    group.add(bladeGrp);

    return group;
  }

  // 4g. Human-Scale 2-Story Corner Bodega / Deli / Gun Shop (66–76u tall, high awnings, 2x wide dual corner doors!)
  if (b.archetype === 'corner_store') {
    const storeH = Math.max(64, Math.min(78, b.height + 28));
    const wallPalette = ['#8b3a2e', '#d6cbb8', '#4f6d5a', '#355070', '#8d5b42', '#524b60'];
    const awningPalette = ['#991b1b', '#15803d', '#1d4ed8', '#b45309', '#0f766e', '#9f1239'];
    const isGunShop = b.id === 'b_gun_shop';
    // San Bohr City corner stores are pastel stucco, never brick
    const sanBohr = isSanBohrDistrict(b.district);
    const useBrick = !sanBohr && (isGunShop || variantIndex % 2 === 0);
    const wallColor = isGunShop
      ? '#382a2e'
      : sanBohr
        ? BEACH_STUCCO_COLORS[(variantIndex + Math.round(b.x)) % BEACH_STUCCO_COLORS.length]
        : wallPalette[variantIndex % wallPalette.length];
    const wallMat = new THREE.MeshStandardMaterial({
      color: wallColor,
      map: sanBohr ? getBeachPlasterTexture() : useBrick ? textures?.brickMap : textures?.stuccoMap,
      bumpMap: sanBohr ? null : useBrick ? textures?.brickBump : textures?.stuccoBump,
      bumpScale: 0.85,
      roughness: 0.78,
    });
    const stoneTrimMat = new THREE.MeshStandardMaterial({
      color: '#d6d0c4',
      map: textures?.limestoneMap,
      bumpMap: textures?.limestoneBump,
      bumpScale: 0.6,
      roughness: 0.7,
    });
    const kickplateMat = new THREE.MeshStandardMaterial({ color: '#1e2430', roughness: 0.4, metalness: 0.22 });
    const awningColor = isGunShop
      ? '#991b1b'
      : awningPalette[(variantIndex + Math.round(b.x)) % awningPalette.length];
    const awningMat = new THREE.MeshStandardMaterial({
      color: awningColor,
      bumpMap: textures?.fabricWeaveBump,
      bumpScale: 0.35,
      roughness: 0.8,
    });
    const displayGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#111c2b',
      emissive: '#fde68a',
      emissiveIntensity: 0.32,
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      envMapIntensity: 1.9,
    });
    const sashDarkMat = new THREE.MeshPhysicalMaterial({
      color: '#0e1726',
      roughness: 0.12,
      metalness: 0.38,
      clearcoat: 0.9,
      envMapIntensity: 1.5,
    });
    const sashWarmMat = new THREE.MeshStandardMaterial({
      color: '#2c394d',
      emissive: '#fbbf24',
      emissiveIntensity: 0.38,
      roughness: 0.2,
    });

    const core = new THREE.Mesh(new THREE.BoxGeometry(b.w, storeH, b.h), wallMat);
    core.position.y = storeH / 2;
    core.castShadow = true;
    core.receiveShadow = true;
    group.add(core);

    // Granite ground kickplate + mid-floor stone belt cornice + rooftop parapet cornice
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(b.w + 1.2, 4.2, b.h + 1.2), kickplateMat);
    plinth.position.y = 2.1;
    const midBelt = new THREE.Mesh(new THREE.BoxGeometry(b.w + 3.2, 2.8, b.h + 3.2), stoneTrimMat);
    midBelt.position.y = 36.5;
    const roofCornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 4.8, 4.2, b.h + 4.8), stoneTrimMat);
    roofCornice.position.y = storeH + 1.6;
    group.add(plinth, midBelt, roofCornice);

    // Human-scale ground-floor display glass (y = 5..28u), overhead awning at y = 32u (above Jon Jon's head!),
    // and realistic 2nd-story recessed sash windows with stone sills & lintels (y = 48u)!
    const addStoreFace = (span: number, depthHalf: number, axis: 'z' | 'x', dir: 1 | -1): void => {
      const glassW = span * 0.78;
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'z' ? glassW : 1.2, 21.5, axis === 'z' ? 1.2 : glassW),
        displayGlassMat,
      );
      const awn = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'z' ? span * 0.88 : 8.5, 2.2, axis === 'z' ? 8.5 : span * 0.88),
        awningMat,
      );

      if (axis === 'z') {
        win.position.set(0, 16.0, dir * (depthHalf + 0.45));
        awn.position.set(0, 32.0, dir * (depthHalf + 3.8));
        awn.rotation.x = dir * 0.28;
      } else {
        win.position.set(dir * (depthHalf + 0.45), 16.0, 0);
        awn.position.set(dir * (depthHalf + 3.8), 32.0, 0);
        awn.rotation.z = -dir * 0.28;
      }
      group.add(win, awn);

      // 2nd-story recessed architectural sash windows with stone sills & lintels (zero protruding beige boxes!)
      const winCount = Math.max(2, Math.floor(span / 38));
      for (let k = 0; k < winCount; k++) {
        const offset = -span * 0.36 + ((k + 0.5) / winCount) * span * 0.72;
        const lit = (k + variantIndex) % 3 === 0;
        const uw = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? 11.5 : 1.1, 13.5, axis === 'z' ? 1.1 : 11.5),
          lit ? sashWarmMat : sashDarkMat,
        );
        const sill = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? 13.6 : 2.0, 1.6, axis === 'z' ? 2.0 : 13.6),
          stoneTrimMat,
        );
        const lintel = new THREE.Mesh(
          new THREE.BoxGeometry(axis === 'z' ? 13.6 : 1.8, 1.8, axis === 'z' ? 1.8 : 13.6),
          stoneTrimMat,
        );
        const wy = 49.5;
        if (axis === 'z') {
          uw.position.set(offset, wy, dir * (depthHalf + 0.35));
          sill.position.set(offset, wy - 7.3, dir * (depthHalf + 0.65));
          lintel.position.set(offset, wy + 7.4, dir * (depthHalf + 0.55));
        } else {
          uw.position.set(dir * (depthHalf + 0.35), wy, offset);
          sill.position.set(dir * (depthHalf + 0.65), wy - 7.3, offset);
          lintel.position.set(dir * (depthHalf + 0.55), wy + 7.4, offset);
        }
        group.add(uw, sill, lintel);
      }
    };

    addStoreFace(b.w, b.h / 2, 'z', 1);
    addStoreFace(b.w, b.h / 2, 'z', -1);
    addStoreFace(b.h, b.w / 2, 'x', 1);
    addStoreFace(b.h, b.w / 2, 'x', -1);

    const isBoutique = b.label === 'VICE THREADS BOUTIQUE';
    const isArcade = b.label === 'BOARDWALK NEON ARCADE';
    const signStyle = isGunShop
      ? 'gun_shop'
      : isBoutique
        ? 'boutique'
        : isArcade
          ? 'arcade'
          : 'bodega';
    const signColor = isGunShop
      ? '#ef4444'
      : isBoutique
        ? '#c084fc'
        : isArcade
          ? '#ff3ea5'
          : awningColor;

    // 2x wider, unmistakably distinct commercial double-door entrances on EVERY street-facing corner side!
    const doorSides = b.doorSides && b.doorSides.length > 0 ? b.doorSides : (['south', 'east'] as const);
    const doorTheme = isGunShop ? 'gun_shop' : isBoutique ? 'boutique' : 'bodega';
    const isMidwest =
      b.district === 'downtown_oshkosh' ||
      b.district === 'brooklyn' ||
      b.district === 'athens' ||
      b.district === 'fox_riverfront' ||
      b.district === 'east_lakefront' ||
      b.district === 'west_suburbs' ||
      b.district === 'south_park' ||
      b.district === 'eaa_grounds' ||
      b.district === 'lambeau_north';
    const defaultStoreLabel = isMidwest ? 'CORNER STORE' : 'CORNER BODEGA';
    for (const side of doorSides) {
      addCommercialEntranceDoor(
        group,
        b.w,
        b.h,
        side,
        awningColor,
        isGunShop ? '#ef4444' : isBoutique ? '#c084fc' : isArcade ? '#00f0ff' : '#facc15',
        false,
        b.label ?? (isGunShop ? 'AMMUNITION' : defaultStoreLabel),
        doorTheme,
      );
    }

    const acUnit = new THREE.Mesh(
      new THREE.BoxGeometry(16, 6.5, 13),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.7 }),
    );
    acUnit.position.set(b.w * 0.2, storeH + 5.8, -b.h * 0.16);
    group.add(acUnit);

    // Custom elevated interactive crest sign + projecting vertical corner blade sign!
    addInteractiveShopSign(
      group,
      b.label ?? defaultStoreLabel,
      signStyle,
      signColor,
      storeH + 20,
      Math.min(Math.max(b.w, b.h) * 0.72, 100),
    );
    addProjectingCornerBladeSign(
      group,
      b.w,
      b.h,
      doorSides[0],
      isGunShop ? 'GUNS' : 'DELI',
      isGunShop ? '#3f1018' : awningColor,
      isGunShop ? '#ef4444' : '#facc15',
      isGunShop ? 'AMMO' : '24 HRS',
      46,
      40,
    );
    return group;
  }

  // 4h. Pre-War Beaux-Arts Limestone Landmark (colonnade base, heavy cornice & patinated copper crown!)
  if (b.archetype === 'beaux_arts') {
    const totalH = Math.max(105, Math.min(200, b.height * 1.45));
    const stoneShades = ['#cfc3b0', '#c2b59f', '#d6cbb8'];
    const stoneMat = new THREE.MeshStandardMaterial({
      color: stoneShades[variantIndex % stoneShades.length],
      map: textures?.limestoneMap,
      bumpMap: textures?.limestoneBump,
      bumpScale: 0.95,
      roughness: 0.72,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: '#9b9182',
      map: textures?.limestoneMap,
      bumpMap: textures?.limestoneBump,
      bumpScale: 0.8,
      roughness: 0.78,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#115e59',
      roughness: 0.45,
      metalness: 0.35,
    });

    addDetailedStreetLobby(group, b.w, b.h, 24, '#f59e0b', variantIndex + 1, lobbyMat, textures);
    const bodyH = totalH - 24;
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.96, bodyH, b.h * 0.96),
      [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat],
    );
    shaft.position.y = 24 + bodyH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;

    // Monumental projecting stone cornice & copper mansard penthouse
    const beltLedge = new THREE.Mesh(new THREE.BoxGeometry(b.w + 3, 3.2, b.h + 3), darkStoneMat);
    beltLedge.position.y = 25;
    const topCornice = new THREE.Mesh(new THREE.BoxGeometry(b.w + 6, 4.8, b.h + 6), stoneMat);
    topCornice.position.y = totalH + 1.5;

    const mansard = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.min(b.w, b.h) * 0.44, Math.min(b.w, b.h) * 0.64, 24, 4),
      copperMat,
    );
    mansard.rotation.y = Math.PI / 4;
    mansard.scale.set(b.w / Math.min(b.w, b.h), 1, b.h / Math.min(b.w, b.h));
    mansard.position.y = totalH + 14;

    group.add(shaft, beltLedge, topCornice, mansard);
    if (b.label) addIntegratedWallSign(group, b, b.label, 38, variantIndex);
    return group;
  }

  // 4i. Modern Beveled Slanted-Crown Skyscraper (dramatic 45° diagonal architectural roof wedge!)
  if (b.archetype === 'slanted_tower') {
    const totalH = b.height * 1.9;
    const lobbyH = 28;
    const crownH = clamp(Math.min(b.w, b.h) * 0.55, 42, 78);
    const shaftH = Math.max(90, totalH - lobbyH - crownH);

    addDetailedStreetLobby(group, b.w, b.h, lobbyH, b.neonAccent, variantIndex, lobbyMat, textures);
    const shaftMats = [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat];
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.95, shaftH, b.h * 0.95),
      shaftMats,
    );
    shaft.position.y = lobbyH + shaftH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;

    const shaftTop = lobbyH + shaftH;
    const slantDir = variantIndex % 2 === 0 ? 1 : -1;
    const sw = b.w * 0.95;
    const sd = b.h * 0.95;
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-sw / 2, 0);
    wedgeShape.lineTo(sw / 2, 0);
    if (slantDir > 0) {
      wedgeShape.lineTo(sw / 2, crownH);
    } else {
      wedgeShape.lineTo(-sw / 2, crownH);
    }
    wedgeShape.closePath();

    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: sd, bevelEnabled: false });
    wedgeGeo.translate(0, 0, -sd / 2);
    const wedgeMat = new THREE.MeshPhysicalMaterial({
      color: '#162844',
      metalness: 0.6,
      roughness: 0.16,
      clearcoat: 1.0,
    });
    const crownWedge = new THREE.Mesh(wedgeGeo, wedgeMat);
    crownWedge.position.y = shaftTop;
    crownWedge.castShadow = true;

    // Vertical structural steel corner fins + slim peak spire
    const finMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.25 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(3.2, shaftH, 3.2), finMat);
        fin.position.set(sx * (sw * 0.49), lobbyH + shaftH / 2, sz * (sd * 0.49));
        group.add(fin);
      }
    }
    const peakX = slantDir * (sw * 0.42);
    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.4, 46, 6), finMat);
    spire.position.set(peakX, shaftTop + crownH + 18, 0);
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2055').multiplyScalar(2.4) }),
    );
    beacon.position.set(peakX, shaftTop + crownH + 42, 0);

    group.add(shaft, crownWedge, spire, beacon);
    if (b.label) addIntegratedWallSign(group, b, b.label, 42, variantIndex + 1);
    return group;
  }

  // 4j. Twin-Spire Linked Skyscraper (split twin towers joined by a mid-air glass skybridge!)
  if (b.archetype === 'twin_spire') {
    const totalH = b.height * 1.95;
    const podiumH = 30;
    const towerH = totalH - podiumH;

    addDetailedStreetLobby(group, b.w, b.h, podiumH, b.neonAccent, variantIndex + 2, lobbyMat, textures);
    const splitAlongX = b.w >= b.h;
    const tW = splitAlongX ? b.w * 0.4 : b.w * 0.88;
    const tD = splitAlongX ? b.h * 0.88 : b.h * 0.4;
    const sep = splitAlongX ? b.w * 0.27 : b.h * 0.27;
    const towerMats = [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat];
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.28 });

    for (const s of [-1, 1]) {
      const tx = splitAlongX ? s * sep : 0;
      const tz = splitAlongX ? 0 : s * sep;
      const tower = new THREE.Mesh(new THREE.BoxGeometry(tW, towerH, tD), towerMats);
      tower.position.set(tx, podiumH + towerH / 2, tz);
      tower.castShadow = true;
      tower.receiveShadow = true;

      const cap = new THREE.Mesh(new THREE.BoxGeometry(tW * 0.68, 12, tD * 0.68), roofMat);
      cap.position.set(tx, totalH + 6, tz);
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.0, 44, 6), steelMat);
      needle.position.set(tx, totalH + 34, tz);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(tW + 1.5, 2.4, tD + 1.5), neonMat);
      trim.position.set(tx, totalH + 0.8, tz);
      group.add(tower, cap, needle, trim);
    }

    // Mid-air illuminated glass skybridge spanning between both towers
    const bridgeY = podiumH + towerH * 0.62;
    const bridgeGeo = splitAlongX
      ? new THREE.BoxGeometry(sep * 1.3, 14, Math.min(tD * 0.48, 32))
      : new THREE.BoxGeometry(Math.min(tW * 0.48, 32), 14, sep * 1.3);
    const skybridge = new THREE.Mesh(
      bridgeGeo,
      new THREE.MeshPhysicalMaterial({
        color: '#93c5fd',
        emissive: '#38bdf8',
        emissiveIntensity: 0.32,
        clearcoat: 1.0,
        roughness: 0.14,
      }),
    );
    skybridge.position.y = bridgeY;
    group.add(skybridge);

    if (b.label) addIntegratedWallSign(group, b, b.label, 44, variantIndex + 1);
    return group;
  }

  // 5. Downtown Sleek Octagonal Mirror-Glass Spire (cylindrical/faceted cyberpunk skyscraper!)
  if (b.archetype === 'glass_spire') {
    const totalH = b.height * 1.95;
    const rad = Math.min(b.w, b.h) * 0.48;
    addDetailedStreetLobby(group, b.w, b.h, 30, b.neonAccent, variantIndex, lobbyMat, textures);

    const glassTower = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.72, rad, totalH - 30, 8),
      facadeMat,
    );
    glassTower.position.y = 30 + (totalH - 30) / 2;
    glassTower.castShadow = true;

    // Vertical metallic structural spine ribs running up the spire
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(2.6, totalH - 28, 2.6), neonMat);
      rib.position.set(Math.cos(a) * rad * 0.86, 30 + (totalH - 30) / 2, Math.sin(a) * rad * 0.86);
      group.add(rib);
    }

    // Faceted crystal crown & blinking aviation spire
    const crownCone = new THREE.Mesh(
      new THREE.ConeGeometry(rad * 0.74, 38, 8),
      new THREE.MeshPhysicalMaterial({
        color: '#0f172a',
        metalness: 0.7,
        roughness: 0.15,
        clearcoat: 1.0,
      }),
    );
    crownCone.position.y = totalH + 19;
    const antenna = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 2.2, 48, 6),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85 }),
    );
    antenna.position.y = totalH + 56;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2055').multiplyScalar(2.4) }),
    );
    beacon.position.y = totalH + 80;

    group.add(glassTower, crownCone, antenna, beacon);
    if (b.label) addIntegratedWallSign(group, b, b.label, 42, variantIndex + 1);
    return group;
  }

  // 6. South Beach Miami Art Deco Hotel (sunlit coral/cream/mint stucco, rounded columns, vertical neon fin!)
  if (b.archetype === 'art_deco_hotel') {
    const totalH = b.height * 1.6;
    const pastelColors = ['#e8dfd1', '#d6e9e5', '#f0dcd4', '#dce4ee'];
    const decoMat = new THREE.MeshStandardMaterial({
      color: pastelColors[Math.round(b.x + b.y) % pastelColors.length],
      map: textures?.stuccoMap,
      bumpMap: textures?.stuccoBump,
      bumpScale: 0.55,
      roughness: 0.68,
    });

    const mainBody = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.92, totalH, b.h * 0.92),
      [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat],
    );
    mainBody.position.y = totalH / 2;
    mainBody.castShadow = true;
    mainBody.receiveShadow = true;

    // Sculpted rounded Art Deco corner cylinders
    const cornerR = Math.min(b.w, b.h) * 0.13;
    const colGeo = new THREE.CylinderGeometry(cornerR, cornerR, totalH + 6, 12);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const col = new THREE.Mesh(colGeo, decoMat);
        col.position.set(sx * (b.w * 0.44), (totalH + 6) / 2, sz * (b.h * 0.44));
        group.add(col);
      }
    }

    // Stepped Art Deco Ziggurat top & glowing horizontal eyebrow ledges
    const ziggurat = new THREE.Mesh(
      new THREE.BoxGeometry(b.w * 0.62, 18, b.h * 0.62),
      decoMat,
    );
    ziggurat.position.y = totalH + 9;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.66, 3.2, b.h * 0.66), neonMat);
    crown.position.y = totalH + 19;
    const lowerBand = new THREE.Mesh(new THREE.BoxGeometry(b.w + 4, 2.8, b.h + 4), neonMat);
    lowerBand.position.y = 24;

    // Iconic vertical glowing Art Deco Hotel fin blade!
    const fin = new THREE.Mesh(new THREE.BoxGeometry(4, totalH * 0.65, 16), neonMat);
    fin.position.set(0, totalH * 0.58, b.h * 0.49);

    group.add(mainBody, ziggurat, crown, lowerBand, fin);
    if (b.label) addIntegratedWallSign(group, b, b.label, 40, 2);
    return group;
  }

  // 7. Stepped Plaza Tower (stone/glass street lobby, terraced setbacks & varied mechanical rooftops!)
  const totalHeight = b.height * 1.85;
  const lobbyH = 26;

  addDetailedStreetLobby(group, b.w, b.h, lobbyH, b.neonAccent, variantIndex, lobbyMat, textures);

  const hasSetback = totalHeight > 155;
  const setbackFrac = variantIndex % 2 === 0 ? 0.72 : 0.6;
  const shaftH = hasSetback ? (totalHeight - lobbyH) * setbackFrac : totalHeight - lobbyH;
  const shaftMats = [facadeMat, facadeMat, roofMat, roofMat, facadeMat, facadeMat];
  const shaft = new THREE.Mesh(
    new THREE.BoxGeometry(b.w * 0.96, shaftH, b.h * 0.96),
    shaftMats,
  );
  shaft.position.y = lobbyH + shaftH / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  let topY = lobbyH + shaftH;
  let topW = b.w * 0.96;
  let topD = b.h * 0.96;
  const ledgeMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.6 });

  if (hasSetback) {
    const upperH = totalHeight - topY;
    const ratio = variantIndex % 3 === 0 ? 0.68 : 0.78;
    topW = b.w * ratio;
    topD = b.h * ratio;

    const midCrown = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.98, 2.4, b.h * 0.98), ledgeMat);
    midCrown.position.y = topY + 1;
    group.add(midCrown);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(topW, upperH, topD), shaftMats);
    upper.position.y = topY + upperH / 2;
    upper.castShadow = true;
    group.add(upper);
    topY += upperH;
  }

  const useNeonTop = variantIndex % 3 === 0;
  const crown = new THREE.Mesh(
    new THREE.BoxGeometry(topW + 2.5, 2.8, topD + 2.5),
    useNeonTop ? neonMat : ledgeMat,
  );
  crown.position.y = topY + 1.2;
  group.add(crown);

  const hvacMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 });
  const hvac = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(topW * 0.32, 24), 10, Math.min(topD * 0.32, 24)),
    hvacMat,
  );
  hvac.position.set(-topW * 0.16, topY + 5, -topD * 0.14);
  group.add(hvac);

  if (variantIndex % 4 === 1) {
    // Classic wooden rooftop water tower on older stepped towers
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(7.5, 7.5, 13, 10),
      new THREE.MeshStandardMaterial({ color: '#7c4a26', roughness: 0.85 }),
    );
    tank.position.set(topW * 0.18, topY + 12, topD * 0.16);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(8.2, 5, 10), hvacMat);
    cone.position.set(topW * 0.18, topY + 21, topD * 0.16);
    group.add(tank, cone);
  } else if (b.roofStyle === 'spire' || totalHeight > 220) {
    const spire = new THREE.Mesh(
      new THREE.CylinderGeometry(1.0, 3.2, 54, 8),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 }),
    );
    spire.position.y = topY + 27;
    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 8, 8),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2055').multiplyScalar(2.4) }),
    );
    beacon.position.y = topY + 55;
    group.add(spire, beacon);
  }

  if (b.label) {
    if (b.label.includes('PAY') || b.label.includes('GARAGE')) {
      addInteractiveShopSign(group, b.label, 'garage', b.neonAccent, topY + 22, Math.min(topW * 0.95, 110));
    } else {
      addIntegratedWallSign(group, b, b.label, 38, variantIndex);
    }
  }

  return group;
}

function addDetailedStreetLobby(
  group: THREE.Group,
  w: number,
  h: number,
  lobbyH: number,
  accentColor: string,
  variantIndex: number,
  fallbackMat: THREE.MeshStandardMaterial,
  textures?: CityTexturePack,
): void {
  const stonePalette = ['#8f877d', '#5c6472', '#a89f92', '#47505e', '#767067'];
  const baseMat =
    variantIndex % 6 === 5
      ? fallbackMat
      : new THREE.MeshStandardMaterial({
          color: stonePalette[variantIndex % stonePalette.length],
          map: variantIndex % 2 === 0 ? textures?.limestoneMap : textures?.concreteMap,
          bumpMap: variantIndex % 2 === 0 ? textures?.limestoneBump : textures?.concreteBump,
          bumpScale: 0.85,
          roughness: 0.68,
          metalness: 0.14,
        });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#111c2d',
    emissive: variantIndex % 2 === 0 ? '#fde68a' : '#bae6fd',
    emissiveIntensity: 0.32,
    roughness: 0.08,
    metalness: 0.32,
    clearcoat: 1.0,
    envMapIntensity: 1.9,
  });
  const mullionMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.88,
    roughness: 0.22,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: variantIndex % 3 === 0 ? accentColor : '#27303f',
    roughness: 0.38,
    metalness: 0.55,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(w, lobbyH, h), baseMat);
  base.position.y = lobbyH / 2;
  base.receiveShadow = true;
  group.add(base);

  // Dark polished granite street-level plinth + upper lobby cornice overhang
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.2, 3.0, h + 1.2),
    new THREE.MeshStandardMaterial({ color: '#1e2430', roughness: 0.35, metalness: 0.25 }),
  );
  plinth.position.y = 1.5;
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(w + 4.2, 2.4, h + 4.2), canopyMat);
  ledge.position.y = lobbyH - 0.3;
  group.add(plinth, ledge);

  const addSideBays = (span: number, depthHalf: number, axis: 'z' | 'x', dir: 1 | -1): void => {
    const bays = Math.max(2, Math.min(5, Math.floor(span / 46)));
    const bayW = (span - 16) / bays;
    for (let i = 0; i < bays; i++) {
      const offset = -span / 2 + 8 + bayW * (i + 0.5);
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'z' ? bayW - 6 : 1.4, lobbyH * 0.62, axis === 'z' ? 1.4 : bayW - 6),
        glassMat,
      );
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(axis === 'z' ? bayW - 4.5 : 1.7, 1.0, axis === 'z' ? 1.7 : bayW - 4.5),
        mullionMat,
      );
      if (axis === 'z') {
        win.position.set(offset, lobbyH * 0.48, dir * (depthHalf + 0.4));
        frame.position.set(offset, lobbyH * 0.79, dir * (depthHalf + 0.5));
      } else {
        win.position.set(dir * (depthHalf + 0.4), lobbyH * 0.48, offset);
        frame.position.set(dir * (depthHalf + 0.5), lobbyH * 0.79, offset);
      }
      group.add(win, frame);
    }
  };
  addSideBays(w, h / 2, 'z', 1);
  addSideBays(w, h / 2, 'z', -1);
  addSideBays(h, w / 2, 'x', 1);
  addSideBays(h, w / 2, 'x', -1);
}

/**
 * 2x wider (36u wide × 28u tall), unmistakably distinct double-door commercial entrance mounted
 * on street-facing sides of interactive Bodegas, Diners, and Gun Shops (supports dual corner doors!).
 */
function addCommercialEntranceDoor(
  group: THREE.Group,
  boxW: number,
  boxD: number,
  side: 'north' | 'south' | 'east' | 'west',
  canopyColor: string,
  accentColor: string,
  isMidCentury: boolean,
  shopLabel = 'OPEN • ENTER',
  doorTheme: 'diner' | 'bodega' | 'gun_shop' | 'boutique' = 'bodega',
): void {
  const doorGrp = new THREE.Group();
  if (side === 'south') {
    doorGrp.position.set(0, 0, boxD / 2 + 0.35);
    doorGrp.rotation.y = 0;
  } else if (side === 'north') {
    doorGrp.position.set(0, 0, -(boxD / 2 + 0.35));
    doorGrp.rotation.y = Math.PI;
  } else if (side === 'east') {
    doorGrp.position.set(boxW / 2 + 0.35, 0, 0);
    doorGrp.rotation.y = Math.PI / 2;
  } else {
    doorGrp.position.set(-(boxW / 2 + 0.35), 0, 0);
    doorGrp.rotation.y = -Math.PI / 2;
  }

  const chromeMat = new THREE.MeshStandardMaterial({
    color: isMidCentury ? '#eef2f7' : '#cbd5e1',
    metalness: 0.92,
    roughness: 0.16,
    envMapIntensity: 1.8,
  });
  const surroundMat = new THREE.MeshStandardMaterial({
    color: '#111827',
    roughness: 0.42,
    metalness: 0.35,
  });
  const doorGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#1b2b3e',
    emissive: doorTheme === 'gun_shop' ? '#fca5a5' : '#fde68a',
    emissiveIntensity: 0.65,
    roughness: 0.08,
    metalness: 0.22,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
  });
  const canopyMat = new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.42 });
  const glowStripMat = new THREE.MeshBasicMaterial({ color: accentColor });
  const soffitBulbMat = new THREE.MeshBasicMaterial({ color: '#fef3c7' });

  // Outer recessed entry vestibule surround (40u wide × 32u tall — unmistakable from down the block!)
  const surround = new THREE.Mesh(new THREE.BoxGeometry(40, 32, 2.2), surroundMat);
  surround.position.set(0, 16, 0.3);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(36, 28, 2.6), chromeMat);
  frame.position.set(0, 14, 0.6);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(32.5, 24.5, 3.0), doorGlassMat);
  glass.position.set(0, 13.8, 0.7);
  const centerMullion = new THREE.Mesh(new THREE.BoxGeometry(1.5, 25.5, 3.4), chromeMat);
  centerMullion.position.set(0, 14, 0.8);

  // Illuminated vertical side neon framing bars along door vestibule jambs
  for (const sx of [-19.4, 19.4]) {
    const jambStrip = new THREE.Mesh(new THREE.BoxGeometry(0.95, 29, 1.4), glowStripMat);
    jambStrip.position.set(sx, 14.5, 1.15);
    doorGrp.add(jambStrip);
  }

  // Twin chrome horizontal push-bars across the wide double doors
  const pushL = new THREE.Mesh(new THREE.BoxGeometry(11.5, 1.1, 3.8), chromeMat);
  pushL.position.set(-8.2, 13.0, 0.9);
  const pushR = pushL.clone();
  pushR.position.x = 8.2;

  // Overhead cantilevered entrance marquee canopy well ABOVE Jon Jon's 24.5u head (y = 33u!)
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(46, 3.2, 12.2), canopyMat);
  canopy.position.set(0, 33.2, 5.2);
  const canopyEdge = new THREE.Mesh(new THREE.BoxGeometry(46.6, 0.9, 12.6), glowStripMat);
  canopyEdge.position.set(0, 31.6, 5.2);

  // Warm welcoming soffit globe bulbs under the entrance canopy overhang
  for (let bi = -2; bi <= 2; bi++) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), soffitBulbMat);
    bulb.position.set(bi * 8.4, 31.0, 7.6);
    doorGrp.add(bulb);
  }

  // Custom illustrated canopy fascia plaque cleanly replacing plain black `OPEN • ENTER`
  const badgeTex = createShopDoorCanopyTexture(shopLabel, accentColor, doorTheme);
  const openBadge = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 7.4),
    new THREE.MeshBasicMaterial({ map: badgeTex, side: THREE.FrontSide }),
  );
  openBadge.position.set(0, 33.4, 11.5);

  // Wide sidewalk welcome runner carpet + glowing entry threshold bar
  const welcomeMat = new THREE.Mesh(
    new THREE.BoxGeometry(36, 0.45, 11.5),
    new THREE.MeshStandardMaterial({ color: canopyColor, roughness: 0.82 }),
  );
  welcomeMat.position.set(0, 0.25, 6.4);
  const threshold = new THREE.Mesh(new THREE.BoxGeometry(36, 0.58, 1.5), glowStripMat);
  threshold.position.set(0, 0.32, 1.6);

  doorGrp.add(
    surround,
    frame,
    glass,
    centerMullion,
    pushL,
    pushR,
    canopy,
    canopyEdge,
    openBadge,
    welcomeMat,
    threshold,
  );
  group.add(doorGrp);
}

/**
 * Mounts a projecting double-faced vertical Googie/Art Deco blade sign cantilevered off the
 * shop's primary corner so enterable Diners, Bodegas, and Gun Shops pop down the block.
 */
function addProjectingCornerBladeSign(
  group: THREE.Group,
  boxW: number,
  boxD: number,
  primarySide: 'north' | 'south' | 'east' | 'west',
  text: string,
  primaryColor: string,
  accentColor: string,
  subText: string,
  yCenter = 44,
  height = 40,
): void {
  const bladeTex = createShopVerticalBladeTexture(text, primaryColor, accentColor, subText);
  const bladeGrp = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.84, roughness: 0.24 });
  const accentMat = new THREE.MeshBasicMaterial({ color: accentColor });

  const bladeW = 14.5;
  const bladeFrame = new THREE.Mesh(new THREE.BoxGeometry(2.6, height + 3, bladeW + 2), frameMat);
  const planeGeo = new THREE.PlaneGeometry(bladeW, height);
  const faceMat = new THREE.MeshBasicMaterial({ map: bladeTex, side: THREE.FrontSide });
  const sideL = new THREE.Mesh(planeGeo, faceMat);
  sideL.rotation.y = -Math.PI / 2;
  sideL.position.x = -1.45;
  const sideR = new THREE.Mesh(planeGeo, faceMat);
  sideR.rotation.y = Math.PI / 2;
  sideR.position.x = 1.45;

  const strutTop = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.9, 12), accentMat);
  strutTop.position.set(0, height * 0.34, -9.5);
  const strutBot = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.9, 12), accentMat);
  strutBot.position.set(0, -height * 0.34, -9.5);
  bladeGrp.add(bladeFrame, sideL, sideR, strutTop, strutBot);

  if (primarySide === 'south') {
    bladeGrp.position.set(-boxW * 0.38, yCenter, boxD / 2 + 11);
  } else if (primarySide === 'north') {
    bladeGrp.position.set(boxW * 0.38, yCenter, -(boxD / 2 + 11));
    bladeGrp.rotation.y = Math.PI;
  } else if (primarySide === 'east') {
    bladeGrp.position.set(boxW / 2 + 11, yCenter, boxD * 0.38);
    bladeGrp.rotation.y = Math.PI / 2;
  } else {
    bladeGrp.position.set(-(boxW / 2 + 11), yCenter, -boxD * 0.38);
    bladeGrp.rotation.y = -Math.PI / 2;
  }
  group.add(bladeGrp);
}

/**
 * Custom elevated rooftop/pylon signage reserved exclusively for INTERACTIVE shops & garages!
 * Back-to-back FrontSide panels mounted on twin brushed-steel roof supports.
 */
function addInteractiveShopSign(
  group: THREE.Group,
  label: string,
  style: InteractiveSignStyle,
  accent: string,
  yPos: number,
  width: number,
): void {
  const tex = createInteractiveShopSignTexture(label, style, accent);
  const faceMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    side: THREE.FrontSide,
  });
  const signH = Math.round(width * 0.37);
  const poleMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.82, roughness: 0.28 });
  const poleGeo = new THREE.CylinderGeometry(1.1, 1.4, signH * 0.85, 8);
  const poleL = new THREE.Mesh(poleGeo, poleMat);
  poleL.position.set(-width * 0.28, yPos - signH * 0.45, 0);
  const poleR = poleL.clone();
  poleR.position.x = width * 0.28;

  const signGeo = new THREE.PlaneGeometry(width, signH);
  const front = new THREE.Mesh(signGeo, faceMat);
  front.position.set(0, yPos, 0.8);
  const back = new THREE.Mesh(signGeo, faceMat);
  back.position.set(0, yPos, -0.8);
  back.rotation.y = Math.PI;
  group.add(poleL, poleR, front, back);
}

/**
 * Transparent-background integrated architectural business signage printed DIRECTLY ONTO
 * non-interactive building facades (vintage ghost signs, brass plaques, painted murals — zero black boxes!).
 */
function addIntegratedWallSign(
  group: THREE.Group,
  b: Building,
  label: string,
  yPos: number,
  styleVariant: number,
): void {
  const tex = createWallPaintedSignTexture(label, styleVariant, b.neonAccent);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  // Mount flush on South & North street facades (plus East/West if wide enough)
  const wZ = Math.min(b.w * 0.74, 112);
  const hZ = wZ * 0.28;
  const geoZ = new THREE.PlaneGeometry(wZ, hZ);
  const south = new THREE.Mesh(geoZ, mat);
  south.position.set(0, yPos, b.h / 2 + 0.55);
  const north = new THREE.Mesh(geoZ, mat);
  north.position.set(0, yPos, -(b.h / 2 + 0.55));
  north.rotation.y = Math.PI;
  group.add(south, north);

  if (b.h >= 95) {
    const wX = Math.min(b.h * 0.7, 104);
    const hX = wX * 0.28;
    const geoX = new THREE.PlaneGeometry(wX, hX);
    const east = new THREE.Mesh(geoX, mat);
    east.position.set(b.w / 2 + 0.55, yPos, 0);
    east.rotation.y = Math.PI / 2;
    const west = new THREE.Mesh(geoX, mat);
    west.position.set(-(b.w / 2 + 0.55), yPos, 0);
    west.rotation.y = -Math.PI / 2;
    group.add(east, west);
  }
}

function addLandmarkSign(
  group: THREE.Group,
  label: string,
  accent: string,
  yPos: number,
  width: number,
): void {
  const signTex = createNeonSignTexture(label, accent);
  const faceMat = new THREE.MeshBasicMaterial({ map: signTex, side: THREE.FrontSide });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.7, roughness: 0.4 });
  const signGeo = new THREE.PlaneGeometry(width, 25);

  // Back-to-back FrontSide panels so lettering ALWAYS reads forwards from both sides of the street!
  const frame = new THREE.Mesh(new THREE.BoxGeometry(width + 2, 26, 1.4), frameMat);
  frame.position.set(0, yPos, 0);
  const front = new THREE.Mesh(signGeo, faceMat);
  front.position.set(0, yPos, 0.85);
  const back = new THREE.Mesh(signGeo, faceMat);
  back.position.set(0, yPos, -0.85);
  back.rotation.y = Math.PI;
  group.add(frame, front, back);
}

interface PalmSharedCache {
  shadowGeo: THREE.PlaneGeometry;
  shadowMats: WeakMap<THREE.Texture, THREE.MeshBasicMaterial>;
  leafCardGeo: THREE.PlaneGeometry;
  oakLeafMats: WeakMap<THREE.Texture, THREE.MeshStandardMaterial>;
  jacarandaLeafMats: WeakMap<THREE.Texture, THREE.MeshStandardMaterial>;
  palmPinnaeMats: WeakMap<THREE.Texture, THREE.MeshStandardMaterial>;
  parkTrunkGeo: THREE.CylinderGeometry;
  parkFoliageMat: THREE.MeshStandardMaterial;
  unitDodecaGeo: THREE.DodecahedronGeometry;
  cypressTrunkGeo: THREE.CylinderGeometry;
  cypressMat: THREE.MeshStandardMaterial;
  cypressSpireGeo: THREE.ConeGeometry;
  jacarandaTrunkGeo: THREE.CylinderGeometry;
  jacarandaBloomMat: THREE.MeshStandardMaterial;
  jacarandaBloom2Mat: THREE.MeshStandardMaterial;
  pineTrunkGeo: THREE.CylinderGeometry;
  pineMat: THREE.MeshStandardMaterial;
  pineConeGeo: THREE.ConeGeometry;
  palmTrunkGeos: THREE.CylinderGeometry[];
  innerFrondGeo: THREE.PlaneGeometry;
  outerFrondGeo: THREE.PlaneGeometry;
}

let palmSharedCache: PalmSharedCache | null = null;

function getPalmSharedCache(): PalmSharedCache {
  if (!palmSharedCache) {
    const innerFrondGeo = new THREE.PlaneGeometry(16.5, 9.8);
    innerFrondGeo.rotateX(-Math.PI / 2);
    const outerFrondGeo = new THREE.PlaneGeometry(15.0, 7.6);
    outerFrondGeo.rotateX(-Math.PI / 2);

    palmSharedCache = {
      shadowGeo: new THREE.PlaneGeometry(36, 36),
      shadowMats: new WeakMap(),
      leafCardGeo: new THREE.PlaneGeometry(1, 1),
      oakLeafMats: new WeakMap(),
      jacarandaLeafMats: new WeakMap(),
      palmPinnaeMats: new WeakMap(),
      parkTrunkGeo: new THREE.CylinderGeometry(3.0, 4.4, 28, 7),
      parkFoliageMat: applyFoliageWindShader(
        new THREE.MeshStandardMaterial({ color: '#187938', roughness: 0.78 }),
        1.05,
      ),
      unitDodecaGeo: new THREE.DodecahedronGeometry(1, 1),
      cypressTrunkGeo: new THREE.CylinderGeometry(1.8, 2.5, 12, 6),
      cypressMat: applyFoliageWindShader(
        new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.85 }),
        0.75,
      ),
      cypressSpireGeo: new THREE.ConeGeometry(1, 46, 8),
      jacarandaTrunkGeo: new THREE.CylinderGeometry(2.6, 3.8, 24, 7),
      jacarandaBloomMat: applyFoliageWindShader(
        new THREE.MeshStandardMaterial({ color: '#8b5cf6', roughness: 0.76 }),
        1.05,
      ),
      jacarandaBloom2Mat: applyFoliageWindShader(
        new THREE.MeshStandardMaterial({ color: '#a78bfa', roughness: 0.78 }),
        1.1,
      ),
      pineTrunkGeo: new THREE.CylinderGeometry(2.2, 3.2, 20, 7),
      pineMat: applyFoliageWindShader(
        new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.82 }),
        0.85,
      ),
      pineConeGeo: new THREE.ConeGeometry(1, 1, 8),
      palmTrunkGeos: [0, 1, 2].map(
        (s) => new THREE.CylinderGeometry(2.85 - s * 0.7, 3.6 - s * 0.75, 19, 7),
      ),
      innerFrondGeo,
      outerFrondGeo,
    };
  }
  return palmSharedCache;
}

/** Builds varied sculpted coastal & neighborhood trees (Palm, Oak Shade, Cypress, Flowering Jacaranda & Coastal Pine). */
export function buildSculptedPalm(
  palm: PalmTree,
  trunkMat: THREE.MeshStandardMaterial,
  _frondMat: THREE.MeshStandardMaterial,
  textures: CityTexturePack,
): THREE.Group {
  const shared = getPalmSharedCache();
  const group = new THREE.Group();
  group.position.set(palm.x, 0, palm.y);

  let shadowMat = shared.shadowMats.get(textures.contactShadow);
  if (!shadowMat) {
    shadowMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    });
    shared.shadowMats.set(textures.contactShadow, shadowMat);
  }
  const shadow = new THREE.Mesh(shared.shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.44;
  group.add(shadow);

  // 1. Broad lush leafy shade oak tree (sculpted inner core + airy alpha-cutout botanical leaf boughs!)
  if (palm.kind === 'park_tree') {
    const trunk = new THREE.Mesh(shared.parkTrunkGeo, trunkMat);
    trunk.position.y = 14;
    trunk.castShadow = true;
    const crown1 = new THREE.Mesh(shared.unitDodecaGeo, shared.parkFoliageMat);
    crown1.scale.setScalar(palm.radius * 0.96);
    crown1.position.set(0, 34, 0);
    crown1.castShadow = true;
    const crown2 = new THREE.Mesh(shared.unitDodecaGeo, shared.parkFoliageMat);
    crown2.scale.setScalar(palm.radius * 0.72);
    crown2.position.set(7, 30, 5);
    group.add(trunk, crown1, crown2);

    let oakLeafMat = shared.oakLeafMats.get(textures.leafCanopyMap);
    if (!oakLeafMat) {
      oakLeafMat = applyFoliageWindShader(
        new THREE.MeshStandardMaterial({
          color: '#228b42',
          map: textures.leafCanopyMap,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          roughness: 0.72,
        }),
        1.2,
      );
      shared.oakLeafMats.set(textures.leafCanopyMap, oakLeafMat);
    }
    const cardSize = palm.radius * 2.25;
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI + palm.phase;
      const card = new THREE.Mesh(shared.leafCardGeo, oakLeafMat);
      card.scale.set(cardSize, cardSize * 0.88, 1);
      card.position.set(Math.cos(ang) * 2.5, 33 + (k % 2) * 2.2, Math.sin(ang) * 2.5);
      card.rotation.y = ang;
      card.rotation.x = (k % 2 === 0 ? 1 : -1) * 0.22;
      card.castShadow = true;
      group.add(card);
    }
    return group;
  }

  // 2. Tall slender Italian Cypress column
  if (palm.kind === 'cypress') {
    const trunk = new THREE.Mesh(shared.cypressTrunkGeo, trunkMat);
    trunk.position.y = 6;
    const spire = new THREE.Mesh(shared.cypressSpireGeo, shared.cypressMat);
    spire.scale.set(palm.radius * 0.72, 1, palm.radius * 0.72);
    spire.position.y = 32;
    spire.castShadow = true;
    group.add(trunk, spire);
    return group;
  }

  // 3. Flowering subtropical Jacaranda tree (striking violet-lavender blossoms + airy blossom cards!)
  if (palm.kind === 'jacaranda') {
    const trunk = new THREE.Mesh(shared.jacarandaTrunkGeo, trunkMat);
    trunk.position.y = 12;
    trunk.castShadow = true;
    const c1 = new THREE.Mesh(shared.unitDodecaGeo, shared.jacarandaBloomMat);
    c1.scale.setScalar(palm.radius * 0.94);
    c1.position.set(0, 30, 0);
    c1.castShadow = true;
    const c2 = new THREE.Mesh(shared.unitDodecaGeo, shared.jacarandaBloom2Mat);
    c2.scale.setScalar(palm.radius * 0.74);
    c2.position.set(-7, 27, 4);
    const c3 = new THREE.Mesh(shared.unitDodecaGeo, shared.jacarandaBloomMat);
    c3.scale.setScalar(palm.radius * 0.65);
    c3.position.set(6, 26, -5);
    group.add(trunk, c1, c2, c3);

    let jacLeafMat = shared.jacarandaLeafMats.get(textures.leafCanopyMap);
    if (!jacLeafMat) {
      jacLeafMat = applyFoliageWindShader(
        new THREE.MeshStandardMaterial({
          color: '#a78bfa',
          map: textures.leafCanopyMap,
          alphaTest: 0.42,
          side: THREE.DoubleSide,
          roughness: 0.72,
        }),
        1.2,
      );
      shared.jacarandaLeafMats.set(textures.leafCanopyMap, jacLeafMat);
    }
    const cardSize = palm.radius * 2.15;
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * Math.PI + palm.phase;
      const card = new THREE.Mesh(shared.leafCardGeo, jacLeafMat);
      card.scale.set(cardSize, cardSize * 0.85, 1);
      card.position.set(0, 29.5 + (k % 2) * 1.6, 0);
      card.rotation.y = ang;
      card.rotation.x = (k % 2 === 0 ? 1 : -1) * 0.2;
      card.castShadow = true;
      group.add(card);
    }
    return group;
  }

  // 4. Layered 3-tier Coastal Evergreen Pine
  if (palm.kind === 'pine') {
    const trunk = new THREE.Mesh(shared.pineTrunkGeo, trunkMat);
    trunk.position.y = 10;
    const tier1 = new THREE.Mesh(shared.pineConeGeo, shared.pineMat);
    tier1.scale.set(palm.radius * 1.15, 22, palm.radius * 1.15);
    tier1.position.y = 24;
    const tier2 = new THREE.Mesh(shared.pineConeGeo, shared.pineMat);
    tier2.scale.set(palm.radius * 0.92, 20, palm.radius * 0.92);
    tier2.position.y = 34;
    const tier3 = new THREE.Mesh(shared.pineConeGeo, shared.pineMat);
    tier3.scale.set(palm.radius * 0.65, 16, palm.radius * 0.65);
    tier3.position.y = 43;
    tier1.castShadow = true;
    group.add(trunk, tier1, tier2, tier3);
    return group;
  }

  // Curved 3-segment tapered trunk leaning naturally toward the ocean breeze
  const leanDir = palm.phase;
  const segH = 19;
  let curX = 0;
  let curY = 0;
  let curZ = 0;
  for (let s = 0; s < 3; s++) {
    const tilt = 0.08 + s * 0.06;
    const seg = new THREE.Mesh(shared.palmTrunkGeos[s], trunkMat);
    const dx = Math.cos(leanDir) * Math.sin(tilt) * segH;
    const dz = Math.sin(leanDir) * Math.sin(tilt) * segH;
    const dy = Math.cos(tilt) * segH;
    seg.position.set(curX + dx * 0.5, curY + dy * 0.5, curZ + dz * 0.5);
    seg.rotation.z = -Math.cos(leanDir) * tilt;
    seg.rotation.x = Math.sin(leanDir) * tilt;
    seg.castShadow = true;
    group.add(seg);
    curX += dx;
    curY += dy;
    curZ += dz;
  }

  let pinnaeMat = shared.palmPinnaeMats.get(textures.palmFrondMap);
  if (!pinnaeMat) {
    pinnaeMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({
        color: '#2a8046',
        map: textures.palmFrondMap,
        alphaTest: 0.36,
        side: THREE.DoubleSide,
        roughness: 0.58,
      }),
      1.35,
      true,
    );
    shared.palmPinnaeMats.set(textures.palmFrondMap, pinnaeMat);
  }

  // 8 gracefully arching feathered alpha-cutout palm fronds swaying in the breeze
  for (let f = 0; f < 8; f++) {
    const a = (f / 8) * Math.PI * 2 + palm.phase;
    const frondPivot = new THREE.Group();
    frondPivot.position.set(curX, curY - 1, curZ);
    frondPivot.rotation.y = -a;

    const droopOffset = (f % 2) * 0.11;
    const inner = new THREE.Mesh(shared.innerFrondGeo, pinnaeMat);
    inner.position.set(8.0, 2.3 - droopOffset * 2, 0);
    inner.rotation.z = 0.25 - droopOffset;
    inner.castShadow = true;

    const outer = new THREE.Mesh(shared.outerFrondGeo, pinnaeMat);
    outer.position.set(21.2, 0.1 - droopOffset * 4, 0);
    outer.rotation.z = -0.36 - droopOffset;
    outer.castShadow = true;

    frondPivot.add(inner, outer);
    group.add(frondPivot);
  }

  return group;
}

