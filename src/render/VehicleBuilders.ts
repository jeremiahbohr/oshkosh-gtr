/**
 * VehicleBuilders — Tier 4 smooth beveled 3D automotive builders for Bohr Bay.
 *
 * Extracted from MeshBuilders.ts to keep vehicle silhouettes, transparent glass greenhouses,
 * seated 3D driver syncing, and retro 1974 pickup details cleanly isolated.
 */

import * as THREE from 'three';
import {
  DEFAULT_PLAYER_AVATAR,
  isBoatVehicle,
  isPlaneVehicle,
  PLANE_VARIANTS,
  VEHICLE_SPECS,
} from '../engine/Catalog';
import type { PlayerAvatarConfig, VehicleEntity, VehicleKind } from '../shared/types';
import type { AssetRegistry } from './AssetRegistry';
import { ADULT_ARCHETYPES } from './HumanSculpt';
import type { CityTexturePack } from './ProceduralTextures';

export interface VehicleVisual {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  chassisMat: THREE.MeshPhysicalMaterial;
  glbBodyMaterials?: THREE.MeshStandardMaterial[];
  glbWheels?: THREE.Object3D[];
  glbFrontWheels?: THREE.Object3D[];
  glowPlane: THREE.Mesh;
  headlightCone: THREE.Mesh;
  headlightMat?: THREE.MeshBasicMaterial;
  brakeLightMat?: THREE.MeshBasicMaterial;
  reverseLightMat?: THREE.MeshBasicMaterial;
  brakeGlowPlane?: THREE.Mesh;
  prevForwardSpeed?: number;
  wheels: THREE.Mesh[];
  frontWheelPivots: THREE.Group[];
  nitroMesh: THREE.Mesh;
  redBarMat?: THREE.MeshBasicMaterial;
  blueBarMat?: THREE.MeshBasicMaterial;
  empShield: THREE.Mesh;
  riderGroup?: THREE.Group;
  riderJacketMat?: THREE.MeshStandardMaterial;
  /** Seated 3D adult driver visible through transparent car windows & open-top convertibles/golf carts! */
  driverGroup?: THREE.Group;
  driverJacketMat?: THREE.MeshStandardMaterial;
  driverShirtMat?: THREE.MeshStandardMaterial;
  driverSkinMat?: THREE.MeshStandardMaterial;
  driverHairMat?: THREE.MeshStandardMaterial;
  driverCapMesh?: THREE.Object3D;
  driverShadesMesh?: THREE.Object3D;
  steeringWheel?: THREE.Object3D;
  /** Trailing white water V-wake mesh (boats only). */
  wakeMesh?: THREE.Mesh;
  /** Rotating stern outboard propeller group (boats only). */
  boatPropeller?: THREE.Object3D;
  /** Boats only: where the player's own avatar sits at the helm (its character origin). */
  helmSeat?: THREE.Object3D;
  /** Airplanes only: nose propeller (spins about X), airframe and its parked nose-up tilt. */
  planePropeller?: THREE.Object3D;
  planeAirframe?: THREE.Object3D;
  planeGroundTilt?: number;
  /** Airplanes only: shadow kept on the ground under the plane while flying. */
  groundShadow?: THREE.Mesh;
  lastDriverMode?: VehicleEntity['driver'];
  civPaletteIndex?: number;
  wheelSpin: number;
  smokeAccum: number;
  wasWrecked: boolean;
}

/** Height (world units) of the airplane fuselage pivot above the wheels. */
export const PLANE_PIVOT_Y = 17;

// Cached profile geometries per vehicle class so spawning traffic costs ~0ms
const vehicleBodyGeoCache = new Map<VehicleKind, THREE.ExtrudeGeometry>();
const vehicleCabinGeoCache = new Map<VehicleKind, THREE.ExtrudeGeometry>();

function getVehicleProfileGeometries(kind: VehicleKind): {
  bodyGeo: THREE.ExtrudeGeometry;
  cabinGeo: THREE.ExtrudeGeometry | null;
} {
  const existing = vehicleBodyGeoCache.get(kind);
  if (existing) {
    return { bodyGeo: existing, cabinGeo: vehicleCabinGeoCache.get(kind) ?? null };
  }

  const spec = VEHICLE_SPECS[kind];
  const halfL = spec.length / 2;
  const width = spec.width;

  const bodyShape = new THREE.Shape();
  let cabinShape: THREE.Shape | null = null;

  if (kind === 'neon_coupe' || kind === 'exotic_hyper') {
    // Sleek sculpted aerodynamic supercar / Solaris Apex GT hypercar (smooth curves!)
    bodyShape.moveTo(-halfL + 1.5, 0.7);
    bodyShape.lineTo(halfL - 3.5, 0.4);
    bodyShape.quadraticCurveTo(halfL + 0.6, 1.2, halfL, 3.6);
    bodyShape.quadraticCurveTo(halfL - 2.2, 5.8, halfL - 8.5, 6.2);
    bodyShape.quadraticCurveTo(halfL * 0.25, 6.8, -halfL * 0.2, 7.2);
    bodyShape.quadraticCurveTo(-halfL * 0.78, 7.9, -halfL + 0.8, 6.9);
    bodyShape.quadraticCurveTo(-halfL - 0.5, 4.2, -halfL + 1.5, 0.7);
    bodyShape.closePath();

    cabinShape = new THREE.Shape();
    cabinShape.moveTo(-halfL * 0.6, 6.5);
    cabinShape.lineTo(halfL * 0.34, 6.2);
    cabinShape.quadraticCurveTo(halfL * 0.16, 11.1, -halfL * 0.02, 11.4);
    cabinShape.quadraticCurveTo(-halfL * 0.32, 11.3, -halfL * 0.6, 6.5);
    cabinShape.closePath();
  } else if (kind === 'golf_cart') {
    // Smooth rounded neighborhood golf cart body
    bodyShape.moveTo(-halfL + 1.2, 1.4);
    bodyShape.lineTo(halfL - 2, 1.4);
    bodyShape.quadraticCurveTo(halfL + 0.4, 3.6, halfL - 1.2, 6.4);
    bodyShape.quadraticCurveTo(halfL - 4, 7.5, halfL * 0.2, 7.2);
    bodyShape.lineTo(halfL * 0.05, 3.8);
    bodyShape.lineTo(-halfL * 0.35, 3.8);
    bodyShape.lineTo(-halfL * 0.44, 7.3);
    bodyShape.quadraticCurveTo(-halfL + 1, 7.5, -halfL + 0.2, 5.8);
    bodyShape.quadraticCurveTo(-halfL - 0.2, 3.2, -halfL + 1.2, 1.4);
    bodyShape.closePath();
  } else if (kind === 'pickup_truck') {
    // Classic 1970s compact short-bed pickup truck: rounded fender hood + lower recessed bed deck!
    bodyShape.moveTo(-halfL + 1.2, 1.4);
    bodyShape.lineTo(halfL - 2.2, 1.4);
    bodyShape.quadraticCurveTo(halfL + 0.6, 4.4, halfL - 0.6, 8.2);
    bodyShape.quadraticCurveTo(halfL - 2.4, 9.8, halfL - 6.5, 9.7);
    bodyShape.lineTo(halfL * 0.28, 9.6);
    bodyShape.lineTo(-halfL * 0.14, 9.5);
    // Drop down into recessed rear open cargo bed (bed side walls & tailgate added cleanly around it!)
    bodyShape.lineTo(-halfL * 0.18, 6.1);
    bodyShape.lineTo(-halfL + 1.4, 6.1);
    bodyShape.quadraticCurveTo(-halfL - 0.4, 4.2, -halfL + 1.2, 1.4);
    bodyShape.closePath();

    cabinShape = new THREE.Shape();
    cabinShape.moveTo(-halfL * 0.16, 9.2);
    cabinShape.lineTo(halfL * 0.33, 9.3);
    cabinShape.quadraticCurveTo(halfL * 0.22, 15.2, halfL * 0.1, 15.6);
    cabinShape.lineTo(-halfL * 0.12, 15.6);
    cabinShape.quadraticCurveTo(-halfL * 0.2, 15.3, -halfL * 0.16, 9.2);
    cabinShape.closePath();
  } else if (kind === 'vintage_convertible') {
    // Classic curvy pastel Miami convertible (smooth rounded fenders & swooping open cockpit!)
    bodyShape.moveTo(-halfL + 1.4, 0.9);
    bodyShape.lineTo(halfL - 2.2, 0.9);
    bodyShape.quadraticCurveTo(halfL + 0.6, 3.4, halfL - 0.8, 6.4);
    bodyShape.quadraticCurveTo(halfL - 3.5, 7.8, halfL * 0.25, 7.6);
    bodyShape.quadraticCurveTo(halfL * 0.16, 5.4, -halfL * 0.14, 5.3);
    bodyShape.quadraticCurveTo(-halfL * 0.46, 5.4, -halfL * 0.56, 7.5);
    bodyShape.quadraticCurveTo(-halfL + 2.5, 7.4, -halfL + 0.4, 6.2);
    bodyShape.quadraticCurveTo(-halfL - 0.4, 3.6, -halfL + 1.4, 0.9);
    bodyShape.closePath();
  } else if (kind === 'compact_hatch') {
    // Cute rounded bubble city hatchback
    bodyShape.moveTo(-halfL + 1.4, 0.9);
    bodyShape.lineTo(halfL - 2.2, 0.9);
    bodyShape.quadraticCurveTo(halfL + 0.6, 3.4, halfL - 1.2, 6.3);
    bodyShape.quadraticCurveTo(halfL - 5, 7.7, halfL * 0.25, 7.7);
    bodyShape.lineTo(-halfL + 2.5, 7.8);
    bodyShape.quadraticCurveTo(-halfL - 0.4, 6.8, -halfL + 0.2, 4.4);
    bodyShape.quadraticCurveTo(-halfL + 0.3, 2.2, -halfL + 1.4, 0.9);
    bodyShape.closePath();

    cabinShape = new THREE.Shape();
    cabinShape.moveTo(-halfL * 0.84, 7.4);
    cabinShape.lineTo(halfL * 0.34, 7.3);
    cabinShape.quadraticCurveTo(halfL * 0.16, 13.2, -halfL * 0.05, 13.5);
    cabinShape.lineTo(-halfL * 0.58, 13.5);
    cabinShape.quadraticCurveTo(-halfL * 0.82, 13.0, -halfL * 0.84, 7.4);
    cabinShape.closePath();
  } else if (kind === 'cyber_muscle') {
    // Smooth wide fastback muscle coupe with sculpted coke-bottle fenders
    bodyShape.moveTo(-halfL + 1.4, 0.9);
    bodyShape.lineTo(halfL - 2.2, 0.9);
    bodyShape.quadraticCurveTo(halfL + 0.6, 3.8, halfL - 0.8, 6.8);
    bodyShape.quadraticCurveTo(halfL - 3.6, 8.2, halfL * 0.15, 8.0);
    bodyShape.quadraticCurveTo(-halfL * 0.4, 8.3, -halfL + 1.4, 8.1);
    bodyShape.quadraticCurveTo(-halfL - 0.5, 6.2, -halfL + 1.4, 0.9);
    bodyShape.closePath();

    cabinShape = new THREE.Shape();
    cabinShape.moveTo(-halfL * 0.72, 7.7);
    cabinShape.lineTo(halfL * 0.22, 7.6);
    cabinShape.quadraticCurveTo(halfL * 0.04, 12.9, -halfL * 0.14, 13.1);
    cabinShape.quadraticCurveTo(-halfL * 0.48, 13.0, -halfL * 0.72, 7.7);
    cabinShape.closePath();
  } else if (kind === 'street_bike') {
    // Sleek sculpted sport-bike fairing
    bodyShape.moveTo(-halfL * 0.7, 3.1);
    bodyShape.lineTo(halfL * 0.66, 3.2);
    bodyShape.quadraticCurveTo(halfL * 0.9, 6.5, halfL * 0.72, 9.2);
    bodyShape.quadraticCurveTo(halfL * 0.42, 11.8, halfL * 0.18, 10.6);
    bodyShape.quadraticCurveTo(-halfL * 0.08, 8.2, -halfL * 0.45, 8.8);
    bodyShape.quadraticCurveTo(-halfL * 0.82, 9.4, -halfL * 0.7, 3.1);
    bodyShape.closePath();
  } else if (kind === 'van_cargo') {
    // Smooth rounded commercial van with curved nose & roof
    bodyShape.moveTo(-halfL + 1.4, 1.1);
    bodyShape.lineTo(halfL - 2.2, 1.1);
    bodyShape.quadraticCurveTo(halfL + 0.7, 4.8, halfL - 0.8, 9.2);
    bodyShape.quadraticCurveTo(halfL - 3.8, 12.5, halfL - 10.5, 17.8);
    bodyShape.quadraticCurveTo(halfL - 12.5, 19.0, halfL - 16, 19.0);
    bodyShape.lineTo(-halfL + 4.5, 19.0);
    bodyShape.quadraticCurveTo(-halfL - 0.3, 18.8, -halfL + 0.2, 15.8);
    bodyShape.quadraticCurveTo(-halfL - 0.3, 8.5, -halfL + 1.4, 1.1);
    bodyShape.closePath();
  } else if (kind === 'suv_luxury') {
    // Rounded executive SUV body + tall curved greenhouse
    bodyShape.moveTo(-halfL + 1.4, 1.2);
    bodyShape.lineTo(halfL - 2.2, 1.2);
    bodyShape.quadraticCurveTo(halfL + 0.6, 4.4, halfL - 1.0, 8.2);
    bodyShape.quadraticCurveTo(halfL - 4.5, 9.4, halfL * 0.25, 9.2);
    bodyShape.lineTo(-halfL + 2.2, 9.2);
    bodyShape.quadraticCurveTo(-halfL - 0.4, 7.6, -halfL + 1.4, 1.2);
    bodyShape.closePath();

    cabinShape = new THREE.Shape();
    cabinShape.moveTo(-halfL * 0.86, 8.8);
    cabinShape.lineTo(halfL * 0.32, 8.8);
    cabinShape.quadraticCurveTo(halfL * 0.14, 15.2, -halfL * 0.06, 15.5);
    cabinShape.lineTo(-halfL * 0.74, 15.5);
    cabinShape.quadraticCurveTo(-halfL * 0.88, 14.8, -halfL * 0.86, 8.8);
    cabinShape.closePath();
  } else if (kind === 'cyber_truck') {
    // Ridiculous zero-curve origami stainless-steel wedge peak silhouette!
    bodyShape.moveTo(-halfL + 0.8, 1.8);
    bodyShape.lineTo(halfL - 1.2, 1.8);
    bodyShape.lineTo(halfL + 0.4, 7.6);
    bodyShape.lineTo(halfL * 0.04, 16.8);
    bodyShape.lineTo(-halfL + 0.6, 10.6);
    bodyShape.lineTo(-halfL + 0.8, 1.8);
    bodyShape.closePath();
  } else {
    // Smooth rounded Pursuit Interceptor sedan (cruiser_pd) & San Bohr Cab (city_cab)
    bodyShape.moveTo(-halfL + 1.4, 0.9);
    bodyShape.lineTo(halfL - 2.4, 0.9);
    bodyShape.quadraticCurveTo(halfL + 0.6, 3.2, halfL - 1.2, 6.2);
    bodyShape.quadraticCurveTo(halfL - 4.6, 7.6, halfL * 0.22, 7.5);
    bodyShape.lineTo(-halfL + 3.2, 7.7);
    bodyShape.quadraticCurveTo(-halfL - 0.4, 6.4, -halfL + 1.4, 0.9);
    bodyShape.closePath();

    cabinShape = new THREE.Shape();
    cabinShape.moveTo(-halfL * 0.64, 7.2);
    cabinShape.lineTo(halfL * 0.34, 7.1);
    cabinShape.quadraticCurveTo(halfL * 0.16, 12.7, -halfL * 0.04, 13.0);
    cabinShape.lineTo(-halfL * 0.38, 13.0);
    cabinShape.quadraticCurveTo(-halfL * 0.58, 12.5, -halfL * 0.64, 7.2);
    cabinShape.closePath();
  }

  // Smooth automotive curved bevels (razor-sharp planar edges strictly on cyber_truck!)
  const isWedge = kind === 'cyber_truck';
  const bevelThick = kind === 'street_bike' ? 1.5 : isWedge ? 0.35 : 2.35;
  const bevelSz = kind === 'street_bike' ? 1.2 : isWedge ? 0.2 : 1.9;
  const bodyDepth = Math.max(4, (kind === 'street_bike' ? width * 0.56 : width * 0.8) - bevelThick * 0.4);
  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: bodyDepth,
    bevelEnabled: true,
    bevelThickness: bevelThick,
    bevelSize: bevelSz,
    bevelSegments: isWedge ? 1 : 5,
    curveSegments: isWedge ? 1 : 10,
  });
  bodyGeo.translate(0, 0, -bodyDepth / 2);
  vehicleBodyGeoCache.set(kind, bodyGeo);

  let cabinGeo: THREE.ExtrudeGeometry | null = null;
  if (cabinShape) {
    const cabinBevel = 1.55;
    const cabinDepth = Math.max(6, width * 0.66 - cabinBevel * 0.4);
    cabinGeo = new THREE.ExtrudeGeometry(cabinShape, {
      depth: cabinDepth,
      bevelEnabled: true,
      bevelThickness: cabinBevel,
      bevelSize: 1.25,
      bevelSegments: 4,
      curveSegments: 10,
    });
    cabinGeo.translate(0, 0, -cabinDepth / 2);
    vehicleCabinGeoCache.set(kind, cabinGeo);
  }

  return { bodyGeo, cabinGeo };
}

const vehicleRoofGeoCache = new Map<VehicleKind, THREE.ExtrudeGeometry>();

function getFlushRoofGeometry(kind: VehicleKind, roofLen: number, roofW: number): THREE.ExtrudeGeometry {
  const existing = vehicleRoofGeoCache.get(kind);
  if (existing) return existing;

  const hx = roofLen * 0.5;
  const hz = roofW * 0.5;
  const r = Math.min(2.0, hx * 0.28, hz * 0.26);
  const shape = new THREE.Shape();
  shape.moveTo(-hx + r, -hz);
  shape.lineTo(hx - r, -hz);
  shape.quadraticCurveTo(hx, -hz, hx, -hz + r);
  shape.lineTo(hx, hz - r);
  shape.quadraticCurveTo(hx, hz, hx - r, hz);
  shape.lineTo(-hx + r, hz);
  shape.quadraticCurveTo(-hx, hz, -hx, hz - r);
  shape.lineTo(-hx, -hz + r);
  shape.quadraticCurveTo(-hx, -hz, -hx + r, -hz);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.7,
    bevelEnabled: true,
    bevelThickness: 0.42,
    bevelSize: 0.72,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  vehicleRoofGeoCache.set(kind, geo);
  return geo;
}

/**
 * Builds sleek GTA III / Vice City adult-proportioned 3D street vehicles (~3.2:1 stance):
 * metallic clearcoat body, flush beveled painted roof caps connected directly to A/B/C pillars,
 * composite bumpers, chrome grilles, recessed alloy wheels, side mirrors, lightbars & Neon accents.
 */
export function buildSculptedVehicle(
  v: VehicleEntity,
  textures: CityTexturePack,
  assets?: AssetRegistry,
): VehicleVisual {
  if (isBoatVehicle(v.kind)) {
    return buildBoatVisual(v, textures);
  }
  if (isPlaneVehicle(v.kind)) {
    return buildPlaneVisual(v);
  }
  const spec = VEHICLE_SPECS[v.kind];
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const len = spec.length;
  const wid = spec.width;
  const isBike = v.kind === 'street_bike';
  const isCybertruck = v.kind === 'cyber_truck';

  // Grounded GTA III street stance
  bodyGroup.position.y = 3.0;

  // Tier 4 metallic clearcoat PBR paint (raw brushed flat stainless steel for CyberWedge EV!)
  const chassisMat = isCybertruck
    ? new THREE.MeshPhysicalMaterial({
        color: '#cfd6de',
        roughness: 0.24,
        metalness: 0.94,
        clearcoat: 0.45,
        clearcoatRoughness: 0.16,
        flatShading: true,
        envMapIntensity: 2.1,
      })
    : new THREE.MeshPhysicalMaterial({
        color: v.color,
        roughness: 0.17,
        metalness: 0.62,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.9,
      });

  const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fffef2').multiplyScalar(1.9) });
  const amberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#f59e0b').multiplyScalar(1.4) });
  const reverseMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#e2e8f0').multiplyScalar(1.25) });
  const tailRedMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#e11d48').multiplyScalar(1.85) });
  let redBarMat: THREE.MeshBasicMaterial | undefined;
  let blueBarMat: THREE.MeshBasicMaterial | undefined;
  if (v.kind === 'cruiser_pd') {
    redBarMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1e56').multiplyScalar(2.2) });
    blueBarMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#00c8ff').multiplyScalar(2.2) });
  }
  const bezelMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.85, roughness: 0.2 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0e2238',
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    roughness: 0.05,
    metalness: 0.28,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 2.3,
  });

  // Prefer Blender 4.0 sculpted mid-poly hero `.glb` shell when available for hero classes!
  const heroBody = assets?.cloneHeroVehicleBody(v.kind, {
    chassisMat,
    glassMat,
    headlightMat: headMat,
    brakeLightMat: tailRedMat,
    reverseLightMat: reverseMat,
    amberMat,
    redBarMat,
    blueBarMat,
  });

  if (heroBody) {
    bodyGroup.add(heroBody);
  } else {
    const { bodyGeo, cabinGeo } = getVehicleProfileGeometries(v.kind);
    const bodyMesh = new THREE.Mesh(bodyGeo, chassisMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyGroup.add(bodyMesh);

    // Transparent smoked automotive glass greenhouse + flush beveled roof cap + point-to-point A/B/C pillars!
    if (cabinGeo) {
      const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
      cabinMesh.renderOrder = 2;
      bodyGroup.add(cabinMesh);

    const halfL = len * 0.5;
    const isLow = v.kind === 'neon_coupe' || v.kind === 'exotic_hyper';
    const isPickup = v.kind === 'pickup_truck';
    const isSuv = v.kind === 'suv_luxury';
    const isHatch = v.kind === 'compact_hatch';
    const isMuscle = v.kind === 'cyber_muscle';

    const botY = isLow ? 6.3 : isPickup ? 9.2 : isSuv ? 8.8 : isMuscle ? 7.6 : 7.2;
    const topY = isLow ? 11.4 : isPickup ? 15.6 : isSuv ? 15.5 : isHatch ? 13.5 : isMuscle ? 13.1 : 13.0;
    const botFrontX = isMuscle ? halfL * 0.22 : halfL * 0.34;
    const botRearX = isLow
      ? -halfL * 0.6
      : isPickup
        ? -halfL * 0.16
        : isSuv
          ? -halfL * 0.86
          : isHatch
            ? -halfL * 0.84
            : isMuscle
              ? -halfL * 0.72
              : -halfL * 0.64;
    const topFrontX = isLow
      ? -halfL * 0.02
      : isPickup
        ? halfL * 0.12
        : isSuv
          ? halfL * 0.04
          : isHatch
            ? -halfL * 0.05
            : isMuscle
              ? -halfL * 0.1
              : halfL * 0.02;
    const topRearX = isLow
      ? -halfL * 0.34
      : isPickup
        ? -halfL * 0.14
        : isSuv
          ? -halfL * 0.76
          : isHatch
            ? -halfL * 0.6
            : isMuscle
              ? -halfL * 0.5
              : -halfL * 0.44;
    const botHalfZ = wid * 0.375;
    const topHalfZ = wid * 0.335;

    const roofLen = Math.max(8, topFrontX - topRearX);
    const roofX = (topFrontX + topRearX) * 0.5;
    const roofW = topHalfZ * 2;
    const roofMat =
      v.kind === 'cruiser_pd'
        ? new THREE.MeshPhysicalMaterial({ color: '#f1f5f9', clearcoat: 0.95, roughness: 0.18 })
        : chassisMat;

    // Flush rectangular beveled painted roof cap sealed across all 4 corner pillars!
    const roofGeo = getFlushRoofGeometry(v.kind, roofLen + 1.4, roofW + 0.6);
    const roofCap = new THREE.Mesh(roofGeo, roofMat);
    roofCap.position.set(roofX, topY - 0.15, 0);
    roofCap.castShadow = true;
    bodyGroup.add(roofCap);

    // Exact point-to-point A, B, and C pillars anchored directly from door beltline into the roof corners
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.42, metalness: 0.45 });
    const upAxis = new THREE.Vector3(0, 1, 0);
    const addConnectedPillar = (
      xBot: number,
      yBot: number,
      zBot: number,
      xTop: number,
      yTop: number,
      zTop: number,
      thicknessX = 1.15,
      thicknessZ = 0.82,
    ): void => {
      const pBot = new THREE.Vector3(xBot, yBot, zBot);
      const pTop = new THREE.Vector3(xTop, yTop, zTop);
      const dir = new THREE.Vector3().subVectors(pTop, pBot);
      const pLen = Math.max(0.5, dir.length());
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(thicknessX, pLen, thicknessZ), pillarMat);
      pillar.position.copy(pBot).addScaledVector(dir, 0.5);
      pillar.quaternion.setFromUnitVectors(upAxis, dir.normalize());
      bodyGroup.add(pillar);
    };

    for (const side of [-1, 1]) {
      // Front A-pillar connecting cowl straight into front roof corner
      addConnectedPillar(
        botFrontX - 0.9,
        botY - 0.2,
        side * botHalfZ,
        topFrontX - 0.25,
        topY + 0.18,
        side * topHalfZ,
        1.1,
        0.85,
      );
      // Center B-pillar (all multi-window closed cars except compact single-cab pickup)
      if (!isPickup) {
        addConnectedPillar(
          (botFrontX + botRearX) * 0.48,
          botY - 0.2,
          side * (botHalfZ + 0.08),
          (topFrontX + topRearX) * 0.5,
          topY + 0.18,
          side * (topHalfZ + 0.04),
          1.15,
          0.75,
        );
      }
      // Rear C-pillar connecting rear deck straight into rear roof corner
      addConnectedPillar(
        botRearX + 0.85,
        botY - 0.2,
        side * botHalfZ,
        topRearX + 0.25,
        topY + 0.18,
        side * topHalfZ,
        1.25,
        0.85,
      );
    }
  }

  // Front windshield glass strip & roof rack for commercial panel vans
  if (v.kind === 'van_cargo') {
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 7.2, wid * 0.78),
      new THREE.MeshPhysicalMaterial({
        color: '#0e2238',
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
        roughness: 0.06,
        metalness: 0.28,
        clearcoat: 1.0,
        envMapIntensity: 2.2,
      }),
    );
    windshield.position.set(len / 2 - 7.2, 13.8, 0);
    windshield.rotation.z = 0.56;
    windshield.renderOrder = 2;
    bodyGroup.add(windshield);

    const rackMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.75, roughness: 0.35 });
    for (const rx of [-len * 0.28, -len * 0.02, len * 0.14]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, wid * 0.76), rackMat);
      bar.position.set(rx, 19.6, 0);
      bodyGroup.add(bar);
    }
  }

  // Tier 4 composite bumpers, grille, license plates, side skirts, door handles, mirrors & chrome exhausts
  if (!isBike && !isCybertruck) {
    const bumperMat = new THREE.MeshStandardMaterial({ color: '#141923', roughness: 0.52, metalness: 0.38 });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: '#dce4ef',
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 1.8,
    });
    const grilleMat = new THREE.MeshStandardMaterial({
      map: textures.carGrilleMap,
      roughness: 0.32,
      metalness: 0.78,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      map: textures.carLicensePlateMap,
      roughness: 0.35,
      metalness: 0.2,
    });

    // Smooth rounded wraparound bumpers (chrome on 1970s pickup & vintage convertible!)
    const useChromeBumper = v.kind === 'pickup_truck' || v.kind === 'vintage_convertible';
    const activeBumperMat = useChromeBumper ? chromeMat : bumperMat;
    const bumperGeo = new THREE.CapsuleGeometry(1.32, wid * 0.86, 6, 12);
    bumperGeo.rotateX(Math.PI / 2);
    const frontBumper = new THREE.Mesh(bumperGeo, activeBumperMat);
    frontBumper.position.set(len / 2 + 1.05, 1.9, 0);
    const rearBumper = new THREE.Mesh(bumperGeo, activeBumperMat);
    rearBumper.position.set(-len / 2 - 1.05, 2.05, 0);
    bodyGroup.add(frontBumper, rearBumper);

    // Sculpted curved wheel-well fender flares over all 4 tires for rounded automotive stance!
    const archGeo = new THREE.TorusGeometry(5.6, 0.72, 8, 16, Math.PI);
    const wheelFrontX = len * 0.31;
    const wheelRearX = -len * 0.31;
    for (const side of [-1, 1]) {
      for (const wx of [wheelFrontX, wheelRearX]) {
        const arch = new THREE.Mesh(archGeo, bumperMat);
        arch.position.set(wx, 1.5, side * (wid * 0.485));
        bodyGroup.add(arch);
      }
    }

    // Lower rocker side skirts & subtle door-seam chrome handles on both sides
    const skirtGeo = new THREE.CapsuleGeometry(0.65, len * 0.42, 4, 8);
    skirtGeo.rotateZ(Math.PI / 2);
    const handleGeo = new THREE.CapsuleGeometry(0.28, 1.9, 4, 6);
    handleGeo.rotateZ(Math.PI / 2);
    const seamGeo = new THREE.BoxGeometry(0.32, 4.6, 0.22);
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(skirtGeo, bumperMat);
      skirt.position.set(0, 1.35, side * (wid * 0.49));
      const handleF = new THREE.Mesh(handleGeo, chromeMat);
      handleF.position.set(len * 0.04, 6.4, side * (wid * 0.505));
      const seam = new THREE.Mesh(seamGeo, bumperMat);
      seam.position.set(-len * 0.05, 4.6, side * (wid * 0.49));
      bodyGroup.add(skirt, handleF, seam);
    }

    // Honeycomb mesh front radiator grille (or classic 1970s slatted chrome grille on Pickup!) + license plates
    const grille = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, v.kind === 'pickup_truck' ? 3.2 : 2.5, wid * (v.kind === 'pickup_truck' ? 0.62 : 0.5)),
      grilleMat,
    );
    grille.position.set(len / 2 + 1.05, v.kind === 'pickup_truck' ? 5.2 : 3.9, 0);
    if (v.kind === 'pickup_truck') {
      // Classic 1970s horizontal chrome grille bars!
      for (const gy of [4.2, 5.2, 6.2]) {
        const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, wid * 0.6, 4, 8), chromeMat);
        bar.rotation.x = Math.PI / 2;
        bar.position.set(len / 2 + 1.78, gy, 0);
        bodyGroup.add(bar);
      }
    }
    const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 4.6), plateMat);
    rearPlate.position.set(-len / 2 - 1.85, 3.1, 0);
    const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.0, 4.4), plateMat);
    frontPlate.position.set(len / 2 + 2.1, 1.85, 0);
    bodyGroup.add(grille, rearPlate, frontPlate);

    // Muscle hood shaker scoop OR Supercar side air intakes
    if (v.kind === 'cyber_muscle') {
      const scoop = new THREE.Mesh(new THREE.CapsuleGeometry(2.1, 7.5, 6, 10), bumperMat);
      scoop.rotation.z = Math.PI / 2;
      scoop.scale.set(0.45, 1.0, 1.4);
      scoop.position.set(len * 0.22, 8.8, 0);
      bodyGroup.add(scoop);
    } else if (v.kind === 'neon_coupe') {
      const intakeGeo = new THREE.CapsuleGeometry(1.2, 8.2, 4, 8);
      intakeGeo.rotateZ(Math.PI / 2);
      const inL = new THREE.Mesh(intakeGeo, bumperMat);
      inL.position.set(-len * 0.08, 4.5, -wid * 0.485);
      const inR = inL.clone();
      inR.position.z = wid * 0.485;
      bodyGroup.add(inL, inR);
    } else if (v.kind === 'city_cab') {
      // Classic checkered black-and-white cab side strip!
      const strip = new THREE.Mesh(new THREE.BoxGeometry(len * 0.68, 1.5, wid * 0.99), bumperMat);
      strip.position.set(-1, 4.6, 0);
      bodyGroup.add(strip);
    }

    // Sleek rounded teardrop aerodynamic side mirrors (zero boxy square mirrors!)
    const mirrorGeo = new THREE.SphereGeometry(1.25, 10, 8);
    const leftMirror = new THREE.Mesh(mirrorGeo, useChromeBumper ? chromeMat : chassisMat);
    leftMirror.scale.set(1.2, 0.72, 1.05);
    leftMirror.position.set(len * 0.14, v.kind === 'pickup_truck' ? 10.6 : 8.5, -wid * 0.52);
    const rightMirror = leftMirror.clone();
    rightMirror.position.z = wid * 0.52;
    bodyGroup.add(leftMirror, rightMirror);

    // Dual chrome exhaust tips
    const pipeGeo = new THREE.CylinderGeometry(0.95, 0.95, 3.0, 8);
    pipeGeo.rotateZ(Math.PI / 2);
    const pipeL = new THREE.Mesh(pipeGeo, chromeMat);
    pipeL.position.set(-len / 2 - 1.1, 1.8, -wid * 0.28);
    const pipeR = pipeL.clone();
    pipeR.position.z = wid * 0.28;
    bodyGroup.add(pipeL, pipeR);
  } else if (isCybertruck) {
    // Ridiculous straight-line origami stainless-steel CyberWedge EV hardware!
    const trimBlackMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.75 });
    const wedgeGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#070f1a',
      transparent: true,
      opacity: 0.78,
      roughness: 0.06,
      metalness: 0.45,
      clearcoat: 1.0,
      envMapIntensity: 2.2,
    });
    const halfL = len * 0.5;
    const halfD = wid * 0.405;

    // Flat diagonal panoramic polygonal windshield + comically giant single BAW wiper!
    const ws = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.48, wid * 0.68), wedgeGlassMat);
    ws.position.set(halfL * 0.36, 13.55, 0);
    ws.rotation.z = -0.296;
    const giantWiper = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.48, 0.62), trimBlackMat);
    giantWiper.position.set(halfL * 0.37, 13.95, -2.6);
    giantWiper.rotation.z = -0.296;
    giantWiper.rotation.y = 0.22;

    // Flat pitch-black sloped rear tonneau bed cover
    const tonneau = new THREE.Mesh(new THREE.BoxGeometry(27.8, 0.55, wid * 0.72), trimBlackMat);
    tonneau.position.set(-15.5, 13.55, 0);
    tonneau.rotation.z = 0.186;

    // Sharp front & rear slab black plastic bumpers
    const frontSlab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.0, wid * 0.84), trimBlackMat);
    frontSlab.position.set(halfL + 0.2, 2.4, 0);
    const rearSlab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, wid * 0.84), trimBlackMat);
    rearSlab.position.set(-halfL - 0.1, 2.5, 0);
    bodyGroup.add(ws, giantWiper, tonneau, frontSlab, rearSlab);

    // Side trapezoidal dark tinted windows, door panel seam cuts, angular fender flares & triangular mirrors
    const sideWinShape = new THREE.Shape();
    sideWinShape.moveTo(-12.5, 9.2);
    sideWinShape.lineTo(18.5, 8.6);
    sideWinShape.lineTo(1.2, 15.8);
    sideWinShape.lineTo(-10.5, 13.4);
    sideWinShape.closePath();
    const sideWinGeo = new THREE.ExtrudeGeometry(sideWinShape, { depth: 0.35, bevelEnabled: false });

    const archFlareShape = new THREE.Shape();
    archFlareShape.moveTo(-7.8, 1.8);
    archFlareShape.lineTo(-4.8, 7.6);
    archFlareShape.lineTo(4.8, 7.6);
    archFlareShape.lineTo(7.8, 1.8);
    archFlareShape.lineTo(5.6, 1.8);
    archFlareShape.lineTo(3.8, 5.8);
    archFlareShape.lineTo(-3.8, 5.8);
    archFlareShape.lineTo(-5.6, 1.8);
    archFlareShape.closePath();
    const flareGeo = new THREE.ExtrudeGeometry(archFlareShape, { depth: 1.5, bevelEnabled: false });

    const triMirrorGeo = new THREE.ConeGeometry(1.15, 2.6, 3);
    triMirrorGeo.rotateZ(Math.PI / 2);

    for (const side of [-1, 1]) {
      const sw = new THREE.Mesh(sideWinGeo, wedgeGlassMat);
      sw.position.set(0, 0, side > 0 ? halfD - 0.1 : -halfD - 0.25);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(len * 0.44, 1.6, 1.4), trimBlackMat);
      skirt.position.set(0, 2.0, side * (halfD + 0.1));
      const seamF = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.8, 0.22), trimBlackMat);
      seamF.position.set(4.8, 5.8, side * (halfD + 0.08));
      const seamR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 6.2, 0.22), trimBlackMat);
      seamR.position.set(-10.5, 6.4, side * (halfD + 0.08));
      const mir = new THREE.Mesh(triMirrorGeo, trimBlackMat);
      mir.position.set(halfL * 0.34, 9.6, side * (wid * 0.51));
      bodyGroup.add(sw, skirt, seamF, seamR, mir);

      for (const wx of [len * 0.31, -len * 0.31]) {
        const fl = new THREE.Mesh(flareGeo, trimBlackMat);
        fl.position.set(wx, 0, side > 0 ? halfD - 0.15 : -halfD - 1.35);
        bodyGroup.add(fl);
      }
    }
  }

  // Supercar / exotic hypercar / muscle GT wing spoiler on twin pylons
  if (v.kind === 'neon_coupe' || v.kind === 'cyber_muscle' || v.kind === 'exotic_hyper') {
    const isHyper = v.kind === 'exotic_hyper';
    const wing = new THREE.Mesh(
      new THREE.BoxGeometry(isHyper ? 5.6 : 4.4, 1.0, wid * (isHyper ? 1.04 : 0.96)),
      new THREE.MeshStandardMaterial({
        color: '#111827',
        roughness: 0.22,
        metalness: 0.75,
        emissive: v.neonColor,
        emissiveIntensity: isHyper ? 0.55 : 0.35,
      }),
    );
    wing.position.set(-len / 2 + 4.5, isHyper ? 11.4 : 10.6, 0);
    const pylonGeo = new THREE.BoxGeometry(2.4, isHyper ? 4.4 : 3.6, 1.1);
    const pylonMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.8 });
    const pL = new THREE.Mesh(pylonGeo, pylonMat);
    pL.position.set(-len / 2 + 4.5, isHyper ? 8.9 : 8.5, -wid * 0.34);
    const pR = pL.clone();
    pR.position.z = wid * 0.34;
    bodyGroup.add(wing, pL, pR);

    if (isHyper) {
      // Racing twin stripes + louvered mid-engine glass cover on the signature yellow Solaris Apex GT!
      const stripeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3, metalness: 0.6 });
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(len * 0.72, 0.35, 4.4), stripeMat);
      stripe.position.set(len * 0.08, 7.2, 0);
      const engineCover = new THREE.Mesh(
        new THREE.BoxGeometry(14, 0.6, wid * 0.54),
        new THREE.MeshPhysicalMaterial({ color: '#090d16', clearcoat: 1, roughness: 0.08 }),
      );
      engineCover.position.set(-len * 0.22, 7.6, 0);
      bodyGroup.add(stripe, engineCover);
    }
  }

  // Bespoke Palm Breeze Golf Cart canopy roof, 4 pillars, bench seat, windshield & twin rear golf bags!
  if (v.kind === 'golf_cart') {
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.42 });
    const pillarMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.22 });
    const seatMat = new THREE.MeshStandardMaterial({ color: '#d6b98c', roughness: 0.65 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(len * 0.76, 1.1, wid * 0.88), canopyMat);
    canopy.position.set(-1.5, 17.6, 0);
    bodyGroup.add(canopy);
    for (const [px, pz] of [
      [len * 0.22, -wid * 0.38],
      [len * 0.22, wid * 0.38],
      [-len * 0.34, -wid * 0.38],
      [-len * 0.34, wid * 0.38],
    ]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 11.2, 6), pillarMat);
      pillar.position.set(px, 12.0, pz);
      bodyGroup.add(pillar);
    }
    const windshield = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 7.5, wid * 0.72),
      new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.45, roughness: 0.08 }),
    );
    windshield.position.set(len * 0.22, 11.8, 0);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(8, 2.2, wid * 0.78), seatMat);
    bench.position.set(-3, 7.4, 0);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(2.0, 5.2, wid * 0.78), seatMat);
    backrest.position.set(-7.2, 10.6, 0);
    bodyGroup.add(windshield, bench, backrest);

    // Two colorful golf bags with protruding chrome clubs on the rear bag rack!
    const bagCols = ['#dc2626', '#2563eb'];
    for (let bi = 0; bi < 2; bi++) {
      const bag = new THREE.Mesh(
        new THREE.CylinderGeometry(1.8, 1.6, 8.2, 8),
        new THREE.MeshStandardMaterial({ color: bagCols[bi], roughness: 0.5 }),
      );
      bag.position.set(-len * 0.42, 11.2, bi === 0 ? -3.2 : 3.2);
      bag.rotation.z = 0.18;
      const clubs = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 4.2, 6), pillarMat);
      clubs.position.set(-len * 0.45, 16.0, bi === 0 ? -3.2 : 3.2);
      bodyGroup.add(bag, clubs);
    }
  }

  // Open-top Vice Cruiser Ragtop Convertible: raked chrome windshield + visible leather seats!
  if (v.kind === 'vintage_convertible') {
    const leatherMat = new THREE.MeshStandardMaterial({ color: '#d6b98c', roughness: 0.62 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.5,
      roughness: 0.08,
    });
    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.6, wid * 0.8), glassMat);
    ws.position.set(len * 0.14, 9.6, 0);
    ws.rotation.z = 0.42;
    const seats = new THREE.Mesh(new THREE.BoxGeometry(14, 3.2, wid * 0.72), leatherMat);
    seats.position.set(-4, 6.8, 0);
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(2.4, 5.0, wid * 0.72), leatherMat);
    seatBack.position.set(-10, 9.2, 0);
    bodyGroup.add(ws, seats, seatBack);
  }

  // Retro 1974 Cypress Ranger Compact Pickup: recessed wood-plank cargo bed, raised side walls,
  // chrome-handled tailgate, classic 70s two-tone cream side panel & tubular chrome roll-bar with off-road lamps!
  if (v.kind === 'pickup_truck') {
    const bedLen = len * 0.42;
    const bedCenterX = -len * 0.29;
    const chromeBarMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      metalness: 0.95,
      roughness: 0.14,
      envMapIntensity: 1.9,
    });
    const creamTwoToneMat = new THREE.MeshPhysicalMaterial({
      color: '#f5efe6',
      roughness: 0.24,
      metalness: 0.18,
      clearcoat: 0.9,
    });
    const oakBedMat = new THREE.MeshStandardMaterial({
      color: '#9a6b3e',
      map: textures.woodPlankMap,
      bumpMap: textures.woodPlankBump,
      bumpScale: 0.35,
      roughness: 0.72,
    });

    // Warm oak wood-slatted flatbed floor raised cleanly above the beveled chassis deck (y=7.9) to prevent Z-fighting!
    const woodBed = new THREE.Mesh(new THREE.BoxGeometry(bedLen - 1.6, 0.7, wid * 0.72), oakBedMat);
    woodBed.position.set(bedCenterX, 8.35, 0);
    bodyGroup.add(woodBed);

    // Raised rounded body-colored pickup bed side walls + rear tailgate with chrome handle
    for (const side of [-1, 1]) {
      const sideWall = new THREE.Mesh(new THREE.CapsuleGeometry(1.45, bedLen - 2.4, 6, 10), chassisMat);
      sideWall.rotation.z = Math.PI / 2;
      sideWall.scale.set(1.25, 1.0, 0.82);
      sideWall.position.set(bedCenterX, 9.1, side * (wid * 0.415));
      sideWall.castShadow = true;
      bodyGroup.add(sideWall);

      // Classic 1970s two-tone cream lower body panel accent along both flanks!
      const twoTone = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, len * 0.76, 4, 8), creamTwoToneMat);
      twoTone.rotation.z = Math.PI / 2;
      twoTone.scale.set(1.05, 1.0, 0.35);
      twoTone.position.set(0.5, 4.9, side * (wid * 0.485));
      bodyGroup.add(twoTone);
    }
    const tailgate = new THREE.Mesh(new THREE.CapsuleGeometry(1.42, wid * 0.76, 6, 10), chassisMat);
    tailgate.rotation.x = Math.PI / 2;
    tailgate.scale.set(0.85, 1.0, 1.25);
    tailgate.position.set(-len / 2 + 0.8, 9.0, 0);
    const tgHandle = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 3.2, 4, 6), chromeBarMat);
    tgHandle.rotation.x = Math.PI / 2;
    tgHandle.position.set(-len / 2 - 0.5, 9.6, 0);
    bodyGroup.add(tailgate, tgHandle);

    // Classic 1970s chrome tubular roll-bar behind the cab + twin amber off-road lamps!
    const rollArch = new THREE.Mesh(new THREE.TorusGeometry(wid * 0.36, 0.65, 8, 18, Math.PI), chromeBarMat);
    rollArch.rotation.y = Math.PI / 2;
    rollArch.position.set(-len * 0.14, 9.6, 0);
    bodyGroup.add(rollArch);
    for (const side of [-1, 1]) {
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 11.5, 8), chromeBarMat);
      brace.position.set(-len * 0.25, 12.6, side * wid * 0.34);
      brace.rotation.z = 0.62;
      const offroadLamp = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.25, 0.9, 10),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#fbbf24').multiplyScalar(1.6) }),
      );
      offroadLamp.rotation.z = Math.PI / 2;
      offroadLamp.position.set(-len * 0.13, 18.2, side * 4.2);
      bodyGroup.add(brace, offroadLamp);
    }
  }

  // Cab illuminated roof sign
  if (v.kind === 'city_cab') {
    const taxiSign = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 2.6, 9.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#facc15').multiplyScalar(1.5) }),
    );
    taxiSign.position.set(-4, 14.6, 0);
    bodyGroup.add(taxiSign);
  }

  // Police white side doors, heavy push-bar bumper & glowing HDR red/blue lightbar
  if (v.kind === 'cruiser_pd' && redBarMat && blueBarMat) {
    const doorStripe = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.44, 5.2, wid * 0.94),
      new THREE.MeshPhysicalMaterial({ color: '#f8fafc', clearcoat: 0.9, roughness: 0.25 }),
    );
    doorStripe.position.set(-2, 4.4, 0);
    bodyGroup.add(doorStripe);

    const ramBar = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 4.5, wid * 0.65),
      new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.85, roughness: 0.3 }),
    );
    ramBar.position.set(len / 2 + 2.1, 3.8, 0);
    bodyGroup.add(ramBar);

    const barFrame = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 1.4, 16),
      new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.8 }),
    );
    barFrame.position.set(-4, 14.2, 0);
    const redLens = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 6.8), redBarMat);
    redLens.position.set(-4, 15.0, -4.2);
    const blueLens = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 6.8), blueBarMat);
    blueLens.position.set(-4, 15.0, 4.2);
    bodyGroup.add(barFrame, redLens, blueLens);
  }

  // Tier 4 multi-element projector headlights (chrome bezel + LED beam + amber corner signal) & 3-segment taillights
  if (isBike) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8), headMat);
    hl.position.set(len * 0.42, 8.6, 0);
    bodyGroup.add(hl);
  } else if (isCybertruck) {
    // Signature full-width monolithic front LED lightbar
    const frontLedBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.25, wid * 0.78),
      headMat,
    );
    frontLedBar.position.set(len / 2 + 0.35, 7.1, 0);
    bodyGroup.add(frontLedBar);
  } else if (v.kind === 'pickup_truck' || v.kind === 'vintage_convertible') {
    // Classic 1970s twin ROUND chrome-bezel headlights!
    const chromeRingMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.94, roughness: 0.15 });
    const ringGeo = new THREE.TorusGeometry(1.55, 0.32, 8, 14);
    ringGeo.rotateY(Math.PI / 2);
    const bulbGeo = new THREE.SphereGeometry(1.4, 10, 8);
    const hlY = v.kind === 'pickup_truck' ? 5.7 : 4.8;
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(ringGeo, chromeRingMat);
      ring.position.set(len / 2 + 1.45, hlY, side * wid * 0.34);
      const bulb = new THREE.Mesh(bulbGeo, headMat);
      bulb.scale.set(0.45, 1, 1);
      bulb.position.set(len / 2 + 1.42, hlY, side * wid * 0.34);
      bodyGroup.add(ring, bulb);
    }
  } else {
    const bezelGeo = new THREE.CapsuleGeometry(1.15, 3.6, 4, 8);
    bezelGeo.rotateX(Math.PI / 2);
    const hlGeo = new THREE.CapsuleGeometry(0.82, 2.8, 4, 8);
    hlGeo.rotateX(Math.PI / 2);
    const turnGeo = new THREE.SphereGeometry(0.85, 8, 6);
    for (const side of [-1, 1]) {
      const bezel = new THREE.Mesh(bezelGeo, bezelMat);
      bezel.position.set(len / 2 + 1.0, 4.8, side * wid * 0.31);
      const hl = new THREE.Mesh(hlGeo, headMat);
      hl.position.set(len / 2 + 1.22, 4.8, side * wid * 0.28);
      const turn = new THREE.Mesh(turnGeo, amberMat);
      turn.position.set(len / 2 + 1.15, 4.8, side * wid * 0.43);
      bodyGroup.add(bezel, hl, turn);
    }
  }

  if (isBike) {
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, wid * 0.46), tailRedMat);
    tailBar.position.set(-len / 2 - 0.9, 8.6, 0);
    bodyGroup.add(tailBar);
  } else if (isCybertruck) {
    // Razor-thin full-width crimson rear LED tailbar across upper tailgate
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, wid * 0.8), tailRedMat);
    tailBar.position.set(-len / 2 + 0.1, 10.2, 0);
    bodyGroup.add(tailBar);
  } else {
    const tailHousing = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, wid * 0.88), bezelMat);
    tailHousing.position.set(-len / 2 - 0.75, 5.4, 0);
    bodyGroup.add(tailHousing);
    for (const side of [-1, 1]) {
      const brake = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.9, wid * 0.28), tailRedMat);
      brake.position.set(-len / 2 - 0.9, 5.4, side * wid * 0.27);
      const rev = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.2, wid * 0.09), reverseMat);
      rev.position.set(-len / 2 - 0.92, 5.4, side * wid * 0.11);
      bodyGroup.add(brake, rev);
    }
  }
  }

  // Soft contact shadow + neon underglow + ground headlight cone
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(len + 14, wid + 14),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.48;
  group.add(shadowPlane);

  const glowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(len + 18, wid + 18),
    new THREE.MeshBasicMaterial({
      color: v.neonColor,
      alphaMap: textures.underglowAlpha,
      transparent: true,
      // Subtle underglow ONLY on sleek neon sportscars & bikes — regular traffic & police stay grounded!
      opacity: v.kind === 'neon_coupe' || v.kind === 'street_bike' ? 0.36 : 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  glowPlane.rotation.x = -Math.PI / 2;
  glowPlane.position.y = 0.56;
  group.add(glowPlane);

  const headlightCone = new THREE.Mesh(
    new THREE.PlaneGeometry(115, wid * 2.4),
    new THREE.MeshBasicMaterial({
      map: textures.headlightGlow,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  headlightCone.rotation.x = -Math.PI / 2;
  headlightCone.position.set(len / 2 + 56, 0.62, 0);
  group.add(headlightCone);

  // Dynamic rear crimson brake-light bounce pool on the asphalt behind the bumper
  const brakeGlowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(len * 0.72, wid * 1.55),
    new THREE.MeshBasicMaterial({
      color: '#ff1f4b',
      alphaMap: textures.underglowAlpha,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  brakeGlowPlane.rotation.x = -Math.PI / 2;
  brakeGlowPlane.position.set(-len / 2 - 14, 0.59, 0);
  brakeGlowPlane.visible = false;
  group.add(brakeGlowPlane);

  // Tier 4 5-spoke alloy wheels with treaded rubber tires, brake rotors & painted calipers!
  const wheels: THREE.Mesh[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#1b1f28',
    map: textures.carTireTreadMap,
    roughness: 0.88,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: '#d8e0ea',
    metalness: 0.92,
    roughness: 0.18,
    envMapIntensity: 1.7,
  });
  const brakeRotorMat = new THREE.MeshStandardMaterial({
    color: '#334155',
    metalness: 0.82,
    roughness: 0.38,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: v.kind === 'exotic_hyper' || v.kind === 'neon_coupe' ? '#dc2626' : '#64748b',
    roughness: 0.35,
    metalness: 0.5,
  });

  const tireW = isBike ? 3.0 : 3.7;
  const tireGeo = new THREE.CylinderGeometry(4.75, 4.75, tireW, 18);
  tireGeo.rotateX(Math.PI / 2);
  const rimBarrelGeo = new THREE.CylinderGeometry(3.05, 3.05, tireW + 0.18, 14);
  rimBarrelGeo.rotateX(Math.PI / 2);
  const rotorGeo = new THREE.CylinderGeometry(2.3, 2.3, tireW + 0.08, 12);
  rotorGeo.rotateX(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(5.6, 0.72, tireW + 0.32);
  const hubGeo = new THREE.CylinderGeometry(0.95, 0.95, tireW + 0.42, 10);
  hubGeo.rotateX(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(1.4, 2.1, tireW + 0.2);

  const wheelSpecs: Array<{ x: number; z: number; isFront: boolean }> = isBike
    ? [
        { x: len * 0.35, z: 0, isFront: true },
        { x: -len * 0.35, z: 0, isFront: false },
      ]
    : [
        { x: len * 0.31, z: -wid / 2 + 0.5, isFront: true },
        { x: len * 0.31, z: wid / 2 - 0.5, isFront: true },
        { x: -len * 0.31, z: -wid / 2 + 0.5, isFront: false },
        { x: -len * 0.31, z: wid / 2 - 0.5, isFront: false },
      ];

  const aeroCoverMat = new THREE.MeshStandardMaterial({
    color: '#11151d',
    roughness: 0.72,
    metalness: 0.25,
  });
  const aeroCoverGeo = new THREE.CylinderGeometry(3.75, 3.75, tireW + 0.35, 7);
  aeroCoverGeo.rotateX(Math.PI / 2);
  const aeroHubGeo = new THREE.CylinderGeometry(1.15, 1.15, tireW + 0.48, 7);
  aeroHubGeo.rotateX(Math.PI / 2);

  for (const ws of wheelSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(ws.x, 4.75, ws.z);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    if (isCybertruck) {
      const aeroCover = new THREE.Mesh(aeroCoverGeo, aeroCoverMat);
      const aeroHub = new THREE.Mesh(aeroHubGeo, bezelMat);
      tire.add(aeroCover, aeroHub);
    } else {
      const barrel = new THREE.Mesh(rimBarrelGeo, brakeRotorMat);
      const rotor = new THREE.Mesh(rotorGeo, rimMat);
      const hub = new THREE.Mesh(hubGeo, rimMat);
      tire.add(barrel, rotor, hub);

      // 5-spoke star alloy pattern
      for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(spokeGeo, rimMat);
        spoke.rotation.z = (s * Math.PI) / 3;
        tire.add(spoke);
      }
    }

    // Static brake caliper mounted to wheel pivot (doesn't spin with tire!)
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(1.45, 0.4, 0);
    pivot.add(tire, caliper);
    group.add(pivot);
    wheels.push(tire);
    if (ws.isFront) frontWheelPivots.push(pivot);
  }

  // Twin HDR Nitro Boost Exhaust Cones
  const nitroMesh = new THREE.Mesh(
    new THREE.ConeGeometry(4.0, 24, 10),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#00f5ff').multiplyScalar(2.2),
      transparent: true,
      opacity: 0.85,
    }),
  );
  nitroMesh.rotation.z = Math.PI / 2;
  nitroMesh.position.set(-len / 2 - 12, 3.2, 0);
  nitroMesh.visible = false;
  bodyGroup.add(nitroMesh);

  // Sculpted seated rider on motorcycles (visible when occupied, hides when parked!)
  let riderGroup: THREE.Group | undefined;
  let riderJacketMat: THREE.MeshStandardMaterial | undefined;
  if (isBike) {
    riderGroup = new THREE.Group();
    riderGroup.position.set(-2, 10.5, 0);

    riderJacketMat = new THREE.MeshStandardMaterial({
      color: v.driver === 'player' ? '#0f4c5c' : '#38bdf8',
      roughness: 0.45,
    });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.8 });
    const helmetMat = new THREE.MeshPhysicalMaterial({
      color: '#111827',
      clearcoat: 1.0,
      roughness: 0.15,
    });

    // Leaning forward torso gripping the handlebars
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(2.8, 5.6, 6, 10), riderJacketMat);
    torso.position.set(1.5, 5.2, 0);
    torso.rotation.z = -0.52;

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(3.1, 12, 10), helmetMat);
    helmet.position.set(4.8, 10.6, 0);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(3.22, 3.22, 1.5, 10, 1, true, -0.75, 1.5),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#00f0ff').multiplyScalar(1.6) }),
    );
    visor.rotation.y = Math.PI / 2;
    visor.position.set(5.0, 10.6, 0);

    // Legs straddling bike frame + arms reaching forward to handlebars
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(1.5, 5.2, 5, 8), pantsMat);
      leg.position.set(0.5, -1.5, side * 4.2);
      leg.rotation.z = 0.45;
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(1.2, 5.2, 5, 8), riderJacketMat);
      arm.position.set(6.4, 6.2, side * 3.8);
      arm.rotation.z = -1.15;
      riderGroup.add(leg, arm);
    }

    riderGroup.add(torso, helmet, visor);
    riderGroup.visible = v.driver !== 'none';
    bodyGroup.add(riderGroup);
  }

  // Sculpted Interior Cockpit (dashboard, rotating steering wheel, twin bucket seats) + Seated 3D Driver
  // visible through transparent windows on ALL cars, SUVs, trucks, vans, convertibles & golf carts!
  let driverGroup: THREE.Group | undefined;
  let driverJacketMat: THREE.MeshStandardMaterial | undefined;
  let driverShirtMat: THREE.MeshStandardMaterial | undefined;
  let driverSkinMat: THREE.MeshStandardMaterial | undefined;
  let driverHairMat: THREE.MeshStandardMaterial | undefined;
  let driverCapMesh: THREE.Object3D | undefined;
  let driverShadesMesh: THREE.Object3D | undefined;
  let steeringWheel: THREE.Object3D | undefined;

  let civHash = 0;
  for (let i = 0; i < v.id.length; i++) civHash = (civHash * 31 + v.id.charCodeAt(i)) | 0;
  const civPaletteIndex = Math.abs(civHash) % ADULT_ARCHETYPES.length;

  if (!isBike) {
    const isLowSport = v.kind === 'neon_coupe' || v.kind === 'exotic_hyper';
    const isTallCab =
      v.kind === 'suv_luxury' || v.kind === 'pickup_truck' || v.kind === 'cyber_truck';
    const isOpenTop = v.kind === 'vintage_convertible' || v.kind === 'golf_cart';
    const isVan = v.kind === 'van_cargo';

    const seatY = isLowSport
      ? 5.8
      : v.kind === 'golf_cart'
        ? 8.5
        : v.kind === 'vintage_convertible'
          ? 7.2
          : isTallCab
            ? 9.0
            : isVan
              ? 10.6
              : 7.4;
    const seatX = isLowSport
      ? -len * 0.1
      : v.kind === 'golf_cart'
        ? -3.5
        : v.kind === 'vintage_convertible'
          ? -4.5
          : v.kind === 'cyber_truck'
            ? -len * 0.04
            : v.kind === 'pickup_truck'
              ? -len * 0.02
              : isVan
                ? len * 0.24
                : -len * 0.08;
    const driverZ = -wid * 0.2;

    const dashMat = new THREE.MeshStandardMaterial({ color: '#141821', roughness: 0.72 });
    const seatMat = new THREE.MeshStandardMaterial({
      color: v.kind === 'vintage_convertible' || v.kind === 'golf_cart' ? '#c2a173' : '#1e2430',
      roughness: 0.65,
    });
    const wheelRimMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.45, metalness: 0.35 });

    // Dashboard cowl & twin sculpted bucket seats (for closed cars & trucks that don't already build open seats)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.8, wid * 0.68), dashMat);
    dash.position.set(seatX + 7.2, seatY + 1.4, 0);
    bodyGroup.add(dash);

    if (!isOpenTop) {
      for (const sz of [driverZ, -driverZ]) {
        const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.8, 4.4, wid * 0.28), seatMat);
        seatBack.position.set(seatX - 2.2, seatY + 1.8, sz);
        seatBack.rotation.z = 0.14;
        const headrest = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, wid * 0.18), seatMat);
        headrest.position.set(seatX - 2.6, seatY + 4.4, sz);
        bodyGroup.add(seatBack, headrest);
      }
    }

    // Tilted steering column + rotating steering wheel ring
    const steerGroup = new THREE.Group();
    steerGroup.position.set(seatX + 4.6, seatY + 2.3, driverZ);
    steerGroup.rotation.z = 0.42;
    const swRing = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.22, 6, 14), wheelRimMat);
    swRing.rotation.y = Math.PI / 2;
    const swSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.32, 2.9), wheelRimMat);
    steerGroup.add(swRing, swSpoke);
    bodyGroup.add(steerGroup);
    steeringWheel = steerGroup;

    // Seated 3D Adult Driver (torso, shoulders, arms gripping wheel, sculpted oval head, hair/cap & shades!)
    driverGroup = new THREE.Group();
    driverGroup.position.set(seatX, seatY, driverZ);
    const dScale = isLowSport ? 0.78 : 0.88;
    driverGroup.scale.setScalar(dScale);

    const arch = ADULT_ARCHETYPES[civPaletteIndex];
    const isPlayer = v.driver === 'player';
    const isPolice = v.driver === 'police';
    driverJacketMat = new THREE.MeshStandardMaterial({
      color: isPlayer ? '#0f4c5c' : isPolice ? '#172554' : arch.jacket,
      roughness: 0.62,
    });
    driverShirtMat = new THREE.MeshStandardMaterial({
      color: isPlayer ? '#f1f5f9' : isPolice ? '#1e3a8a' : arch.shirt,
      roughness: 0.7,
    });
    driverSkinMat = new THREE.MeshStandardMaterial({
      color: isPlayer ? '#d69e74' : arch.skin,
      roughness: 0.64,
    });
    driverHairMat = new THREE.MeshStandardMaterial({
      color: isPlayer ? '#141118' : isPolice ? '#1c1917' : arch.hair,
      roughness: 0.78,
    });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.0, 4.4, 10), driverJacketMat);
    torso.scale.set(0.62, 1, 1.15);
    torso.position.set(-0.6, 2.1, 0);
    torso.rotation.z = 0.14;

    const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.8, 1.4), driverShirtMat);
    shirtFront.position.set(0.65, 2.1, 0);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 1.1, 8), driverSkinMat);
    neck.position.set(-0.35, 4.45, 0);

    const head = new THREE.Mesh(new THREE.SphereGeometry(1.38, 12, 10), driverSkinMat);
    head.scale.set(0.96, 1.12, 0.88);
    head.position.set(-0.2, 5.7, 0);

    const hair = new THREE.Mesh(new THREE.SphereGeometry(1.44, 10, 8), driverHairMat);
    hair.scale.set(1.02, 0.66, 0.94);
    hair.position.set(-0.38, 6.45, 0);

    // Police officer peaked patrol cap (toggled dynamically when v.driver === 'police'!)
    const capGroup = new THREE.Group();
    capGroup.position.set(-0.2, 6.8, 0);
    const capDome = new THREE.Mesh(
      new THREE.CylinderGeometry(1.52, 1.32, 0.88, 10),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.42 }),
    );
    const capVisor = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.22, 2.1),
      new THREE.MeshStandardMaterial({ color: '#090d16', roughness: 0.35 }),
    );
    capVisor.position.set(1.05, -0.35, 0);
    const capBadge = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.44, 0.44),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.9, roughness: 0.2 }),
    );
    capBadge.position.set(1.36, 0.02, 0);
    capGroup.add(capDome, capVisor, capBadge);
    capGroup.visible = isPolice;
    driverCapMesh = capGroup;

    // Dark sunglasses (visible for Jon Jon, Officers & shaded civilians!)
    const shades = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.54, 2.15),
      new THREE.MeshPhysicalMaterial({ color: '#060912', metalness: 0.88, roughness: 0.08, clearcoat: 1 }),
    );
    shades.position.set(1.08, 5.82, 0);
    shades.visible = isPlayer || isPolice || Boolean(arch.shades);
    driverShadesMesh = shades;

    // Twin articulated arms reaching forward to grip the steering wheel!
    const armGeo = new THREE.CapsuleGeometry(0.68, 3.6, 5, 8);
    const handGeo = new THREE.SphereGeometry(0.62, 6, 6);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(armGeo, driverJacketMat);
      arm.position.set(2.1, 3.1, side * 2.15);
      arm.rotation.z = -1.28;
      arm.rotation.y = side * 0.22;
      const hand = new THREE.Mesh(handGeo, driverSkinMat);
      hand.position.set(4.1, 2.65, side * 1.45);
      driverGroup.add(arm, hand);
    }

    driverGroup.add(torso, shirtFront, neck, head, hair, capGroup, shades);
    driverGroup.visible = v.driver !== 'none' && !v.wrecked && !v.sinking;
    bodyGroup.add(driverGroup);
  }

  // EMP disabled wireframe energy shield
  const empShield = new THREE.Mesh(
    new THREE.SphereGeometry(len * 0.58, 14, 10),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color('#c084fc').multiplyScalar(1.8),
      wireframe: true,
      transparent: true,
      opacity: 0.72,
    }),
  );
  empShield.position.y = 11;
  empShield.visible = false;
  group.add(empShield);

  return {
    group,
    bodyGroup,
    chassisMat,
    glowPlane,
    headlightCone,
    headlightMat: headMat,
    brakeLightMat: tailRedMat,
    reverseLightMat: reverseMat,
    brakeGlowPlane,
    prevForwardSpeed: 0,
    wheels,
    frontWheelPivots,
    nitroMesh,
    redBarMat,
    blueBarMat,
    empShield,
    riderGroup,
    riderJacketMat,
    driverGroup,
    driverJacketMat,
    driverShirtMat,
    driverSkinMat,
    driverHairMat,
    driverCapMesh,
    driverShadesMesh,
    steeringWheel,
    lastDriverMode: v.driver,
    civPaletteIndex,
    wheelSpin: 0,
    smokeAccum: 0,
    wasWrecked: false,
  };
}

/** Updates a car's seated 3D driver appearance immediately when the player, an officer, or a civilian gets in/out. */
export function syncVehicleDriverVisual(
  vis: VehicleVisual,
  driver: VehicleEntity['driver'],
  playerAvatar?: PlayerAvatarConfig,
  forceUpdate = false,
): void {
  if (!vis.driverGroup || (!forceUpdate && vis.lastDriverMode === driver)) return;
  vis.lastDriverMode = driver;
  if (driver === 'none') return;

  const arch = ADULT_ARCHETYPES[(vis.civPaletteIndex ?? 0) % ADULT_ARCHETYPES.length];
  if (driver === 'player') {
    const av = playerAvatar ?? DEFAULT_PLAYER_AVATAR;
    vis.driverJacketMat?.color.set(av.jacketColor);
    vis.driverShirtMat?.color.set(av.shirtColor);
    vis.driverSkinMat?.color.set(av.skinTone);
    vis.driverHairMat?.color.set(av.hairColor);
    if (vis.driverCapMesh) vis.driverCapMesh.visible = av.hairStyle === 'cap';
    if (vis.driverShadesMesh) vis.driverShadesMesh.visible = av.shades;
  } else if (driver === 'police') {
    vis.driverJacketMat?.color.set('#172554');
    vis.driverShirtMat?.color.set('#1e3a8a');
    vis.driverSkinMat?.color.set(arch.skin);
    vis.driverHairMat?.color.set('#1c1917');
    if (vis.driverCapMesh) vis.driverCapMesh.visible = true;
    if (vis.driverShadesMesh) vis.driverShadesMesh.visible = true;
  } else {
    vis.driverJacketMat?.color.set(arch.jacket);
    vis.driverShirtMat?.color.set(arch.shirt);
    vis.driverSkinMat?.color.set(arch.skin);
    vis.driverHairMat?.color.set(arch.hair);
    if (vis.driverCapMesh) vis.driverCapMesh.visible = false;
    if (vis.driverShadesMesh) vis.driverShadesMesh.visible = Boolean(arch.shades);
  }
}

/**
 * Builds drivable Lake Winnebago / Fox River marine vessels (`lake_runabout` V-hull sport boat
 * and `pontoon_boat` triple-log lounge cruiser) complete with seated 3D driver, helm wheel,
 * rotating outboard propeller, navigation lights & dynamic frothy V-wake plane.
 */
function buildBoatVisual(v: VehicleEntity, textures: CityTexturePack): VehicleVisual {
  const spec = VEHICLE_SPECS[v.kind];
  const len = spec.length;
  const wid = spec.width;
  const halfL = len * 0.5;
  const isPontoon = v.kind === 'pontoon_boat';

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  bodyGroup.position.y = 1.4;
  group.add(bodyGroup);

  const chassisMat = new THREE.MeshPhysicalMaterial({
    color: v.color,
    roughness: 0.18,
    metalness: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.85,
  });
  const whiteFiberglassMat = new THREE.MeshPhysicalMaterial({
    color: '#f8fafc',
    roughness: 0.2,
    clearcoat: 0.9,
  });
  const creamVinylMat = new THREE.MeshPhysicalMaterial({
    color: '#fef3c7',
    roughness: 0.42,
    clearcoat: 0.3,
  });
  const teakDeckMat = new THREE.MeshStandardMaterial({
    color: '#9a6838',
    map: textures.woodPlankMap ?? textures.boardwalkMap,
    roughness: 0.62,
  });
  const aluminumMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    metalness: 0.88,
    roughness: 0.22,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.55,
    metalness: 0.35,
  });
  const boatGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#0e2c44',
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
    roughness: 0.06,
    clearcoat: 1.0,
  });

  // Subtle ambient water contact shadow / reflection rim under hull
  const glowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(len * 0.9, wid * 1.15),
    new THREE.MeshBasicMaterial({
      color: v.neonColor,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
    }),
  );
  glowPlane.rotation.x = -Math.PI / 2;
  glowPlane.position.y = 0.2;
  group.add(glowPlane);

  // Warm marine bow spotlight / docking headlight cone
  const headlightCone = new THREE.Mesh(
    new THREE.ConeGeometry(wid * 0.55, 64, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#fef9c3',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  headlightCone.rotation.z = Math.PI / 2;
  headlightCone.position.set(halfL + 30, 5.2, 0);
  headlightCone.visible = false;
  bodyGroup.add(headlightCone);

  const steeringWheel = new THREE.Group();
  // Where the player's avatar sits at the helm (character origin; see ThreeRenderer.syncJonJon).
  const helmSeat = new THREE.Object3D();
  const accentMat = new THREE.MeshStandardMaterial({ color: v.neonColor, roughness: 0.4, metalness: 0.2 });
  const stainlessMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.95, roughness: 0.14 });
  const gaugeMat = new THREE.MeshBasicMaterial({ color: '#fde68a' });
  const gaugeBlueMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc' });

  /** Bucket / captain's seat: pedestal, cushion (top at `topY`) and backrest facing +X. */
  const addSeat = (x: number, z: number, floorY: number, topY: number, w = 6.6): void => {
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, topY - 2 - floorY, 10), aluminumMat);
    pedestal.position.set(x, floorY + (topY - 2 - floorY) / 2, z);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.2, w), creamVinylMat);
    cushion.position.set(x, topY - 1.1, z);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 7.2, w), creamVinylMat);
    back.position.set(x - 3.4, topY + 3.2, z);
    back.rotation.z = 0.16;
    const piping = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.8, w + 0.2), accentMat);
    piping.position.set(x - 3.0, topY + 2.4, z);
    piping.rotation.z = 0.16;
    bodyGroup.add(pedestal, cushion, back, piping);
  };

  /** Steering wheel with a hub and spokes; the spokes turn about the column (local X). */
  const buildWheel = (radius: number): void => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.32, 8, 22), darkTrimMat);
    ring.rotation.y = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.8, 10), stainlessMat);
    hub.rotation.z = Math.PI / 2;
    steeringWheel.add(ring, hub);
    for (let s = 0; s < 3; s++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, radius * 2 - 0.4, 0.3), stainlessMat);
      spoke.rotation.x = (s / 3) * Math.PI;
      steeringWheel.add(spoke);
    }
  };

  let seatX: number;
  let seatTop: number;
  let seatZ: number;

  if (isPontoon) {
    // Triple brushed-aluminum pontoon logs under a planked timber lounge deck
    for (const pz of [-wid * 0.38, 0, wid * 0.38]) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, len * 0.92, 14), aluminumMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 1.4, pz);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 6.2, 14), aluminumMat);
      cone.rotation.z = -Math.PI / 2;
      cone.position.set(halfL * 0.92 + 3.0, 1.4, pz);
      const strake = new THREE.Mesh(new THREE.BoxGeometry(len * 0.9, 0.5, 0.5), darkTrimMat);
      strake.position.set(0, 0.2, pz);
      bodyGroup.add(log, cone, strake);
    }

    const floorY = 5.3;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len * 0.92, 1.4, wid * 0.96), teakDeckMat);
    deck.position.set(-1, floorY - 0.7, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(len * 0.93, 1.6, wid * 0.97), darkTrimMat);
    skirt.position.set(-1, floorY - 2.0, 0);
    bodyGroup.add(deck, skirt);

    // Waist-high painted fence panels with a white top rail; gates at the bow and stern
    const fenceH = 9;
    const fenceY = floorY + fenceH / 2;
    const sideLen = len * 0.86;
    const sideX = -1.5;
    for (const sz of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(sideLen, fenceH, 0.9), chassisMat);
      side.position.set(sideX, fenceY, sz * wid * 0.46);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, sideLen, 8), stainlessMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(sideX, floorY + fenceH + 0.3, sz * wid * 0.46);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(sideLen, 1.0, 1.0), accentMat);
      stripe.position.set(sideX, floorY + fenceH - 2.2, sz * wid * 0.46);
      bodyGroup.add(side, rail, stripe);
    }
    const endPanelW = wid * 0.92 * 0.5 - 4.5;
    for (const ex of [sideX + sideLen / 2, sideX - sideLen / 2]) {
      for (const sz of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.9, fenceH, endPanelW), chassisMat);
        panel.position.set(ex, fenceY, sz * (4.5 + endPanelW / 2));
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, endPanelW, 8), stainlessMat);
        rail.rotation.x = Math.PI / 2;
        rail.position.set(ex, floorY + fenceH + 0.3, sz * (4.5 + endPanelW / 2));
        bodyGroup.add(panel, rail);
      }
    }

    // Lounge: long sofa along port, shorter one along starboard (ahead of the helm), bow bench
    const sofaTop = floorY + 5.6;
    const addSofa = (x0: number, x1: number, z: number, facing: 1 | -1): void => {
      const lenS = x1 - x0;
      const base = new THREE.Mesh(new THREE.BoxGeometry(lenS, sofaTop - floorY - 1.4, 6.4), whiteFiberglassMat);
      base.position.set((x0 + x1) / 2, floorY + (sofaTop - floorY - 1.4) / 2, z);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(lenS, 1.4, 6.6), creamVinylMat);
      cushion.position.set((x0 + x1) / 2, sofaTop - 0.7, z);
      const back = new THREE.Mesh(new THREE.BoxGeometry(lenS, 6.4, 1.8), creamVinylMat);
      back.position.set((x0 + x1) / 2, sofaTop + 3.0, z - facing * 3.0);
      const bolster = new THREE.Mesh(new THREE.BoxGeometry(lenS, 0.9, 2.0), accentMat);
      bolster.position.set((x0 + x1) / 2, sofaTop + 1.6, z - facing * 2.9);
      bodyGroup.add(base, cushion, back, bolster);
    };
    addSofa(-12, 24, -wid * 0.33, 1);
    addSofa(2, 24, wid * 0.33, -1);
    const bowBench = new THREE.Mesh(new THREE.BoxGeometry(5.6, sofaTop - floorY, 9), creamVinylMat);
    bowBench.position.set(26.5, floorY + (sofaTop - floorY) / 2, 0);
    bodyGroup.add(bowBench);

    // Pedestal table in the middle of the lounge + cooler
    const tablePost = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 6, 8), aluminumMat);
    tablePost.position.set(10, floorY + 3, 0);
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.2, 0.7, 18), teakDeckMat);
    tableTop.position.set(10, floorY + 6.2, 0);
    const cooler = new THREE.Mesh(new THREE.BoxGeometry(5.5, 4.4, 8.2), whiteFiberglassMat);
    cooler.position.set(-8, floorY + 2.2, -1);
    const coolerLid = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.8, 8.4), accentMat);
    coolerLid.position.set(-8, floorY + 4.6, -1);
    bodyGroup.add(tablePost, tableTop, cooler, coolerLid);

    // Helm console on starboard aft, captain's chair behind it
    const consoleX = -12;
    const consoleZ = wid * 0.3;
    const consoleTop = floorY + 9.6;
    const helm = new THREE.Mesh(new THREE.BoxGeometry(6.2, consoleTop - floorY, 8.4), whiteFiberglassMat);
    helm.position.set(consoleX, floorY + (consoleTop - floorY) / 2, consoleZ);
    const dashFace = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.6, 7.6), darkTrimMat);
    dashFace.position.set(consoleX - 0.6, consoleTop + 0.6, consoleZ);
    dashFace.rotation.z = 0.35;
    const wind = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.4, 8.0), boatGlassMat);
    wind.position.set(consoleX + 2.6, consoleTop + 2.8, consoleZ);
    wind.rotation.z = 0.32;
    bodyGroup.add(helm, dashFace, wind);
    for (let g = 0; g < 3; g++) {
      const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14), g === 1 ? gaugeBlueMat : gaugeMat);
      gauge.position.set(consoleX - 1.1, consoleTop + 1.0, consoleZ - 2.4 + g * 2.4);
      gauge.rotation.order = 'ZYX';
      gauge.rotation.y = -Math.PI / 2;
      gauge.rotation.z = 0.35;
      bodyGroup.add(gauge);
    }

    seatX = -21.5;
    seatTop = floorY + 6.2;
    seatZ = consoleZ;
    addSeat(seatX - 0.6, seatZ, floorY, seatTop, 7);
    steeringWheel.position.set(consoleX - 3.6, consoleTop - 0.8, consoleZ);
    steeringWheel.rotation.z = -0.5;
    buildWheel(2.2);

    // Bimini sunshade over the front lounge (the helm stays open to the sky)
    const canopyMat = new THREE.MeshStandardMaterial({ color: v.color, roughness: 0.72, side: THREE.DoubleSide });
    const biminiY = floorY + 25;
    const bimini = new THREE.Mesh(new THREE.BoxGeometry(26, 0.8, wid * 0.9), canopyMat);
    bimini.position.set(11, biminiY, 0);
    bimini.castShadow = true;
    const valance = new THREE.Mesh(new THREE.BoxGeometry(26.4, 1.8, wid * 0.92), canopyMat);
    valance.position.set(11, biminiY - 1.2, 0);
    bodyGroup.add(bimini, valance);
    for (const px of [-1.5, 23.5]) {
      for (const pz of [-wid * 0.44, wid * 0.44]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, biminiY - floorY - fenceH, 6), stainlessMat);
        strut.position.set(px, floorY + fenceH + (biminiY - floorY - fenceH) / 2, pz);
        bodyGroup.add(strut);
      }
    }

    // Swim ladder off the stern
    for (const sz of [-1.6, 1.6]) {
      const ladderRail = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 9, 6), stainlessMat);
      ladderRail.position.set(-halfL * 0.95, floorY - 1.5, -wid * 0.25 + sz);
      bodyGroup.add(ladderRail);
    }
  } else {
    // Pointed V-hull bowrider, extruded along X, with an open cockpit you can see into
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-halfL + 1.5, -wid * 0.42);
    hullShape.lineTo(halfL * 0.28, -wid * 0.48);
    hullShape.quadraticCurveTo(halfL * 0.74, -wid * 0.34, halfL, 0);
    hullShape.quadraticCurveTo(halfL * 0.74, wid * 0.34, halfL * 0.28, wid * 0.48);
    hullShape.lineTo(-halfL + 1.5, wid * 0.42);
    hullShape.closePath();

    // Cockpit opening: everything from the transom to just behind the windshield
    const cockpitAft = -halfL + 4;
    const cockpitFwd = halfL * 0.44;
    const cockpit = new THREE.Path();
    cockpit.moveTo(cockpitAft, -wid * 0.36);
    cockpit.lineTo(halfL * 0.28, -wid * 0.405);
    cockpit.lineTo(cockpitFwd, -wid * 0.34);
    cockpit.lineTo(cockpitFwd, wid * 0.34);
    cockpit.lineTo(halfL * 0.28, wid * 0.405);
    cockpit.lineTo(cockpitAft, wid * 0.36);
    cockpit.closePath();
    const openShape = new THREE.Shape(hullShape.getPoints(24));
    openShape.holes.push(cockpit);

    /** Extruded hull band between `y0` and `y0 + depth`, scaled out a little for trim lines. */
    const band = (depth: number, y0: number, mat: THREE.Material, grow = 1, bevel = 0.5): THREE.Mesh => {
      const geo = new THREE.ExtrudeGeometry(openShape, {
        depth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 2,
        curveSegments: 12,
      });
      geo.rotateX(-Math.PI / 2);
      geo.scale(grow, 1, 1 + (grow - 1) * 2.2);
      geo.translate(0, y0, 0);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      bodyGroup.add(mesh);
      return mesh;
    };

    // Solid lower hull below the cockpit floor, open upper hull around it
    const lowerGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: 0.4,
      bevelEnabled: true,
      bevelThickness: 1.0,
      bevelSize: 1.0,
      bevelSegments: 3,
      curveSegments: 12,
    });
    lowerGeo.rotateX(-Math.PI / 2);
    lowerGeo.translate(0, 1.2, 0);
    const lowerHull = new THREE.Mesh(lowerGeo, chassisMat);
    lowerHull.castShadow = true;
    lowerHull.receiveShadow = true;
    bodyGroup.add(lowerHull);
    band(5.4, 3.0, chassisMat, 1, 1.0);
    // White gunwale cap, dark rub rail and a contrasting accent stripe along the topsides
    band(1.0, 9.0, whiteFiberglassMat, 1.0, 0.6);
    band(0.7, 8.3, darkTrimMat, 1.03, 0.3);
    band(0.9, 4.4, accentMat, 1.022, 0.2);

    // Bow deck over the closed forepeak, with a teak inlay, stainless bow rails and cleats
    const bowDeck = new THREE.Mesh(new THREE.BoxGeometry(halfL - cockpitFwd - 2, 0.7, wid * 0.5), teakDeckMat);
    bowDeck.position.set((cockpitFwd + halfL) / 2 - 2, 10.6, 0);
    bodyGroup.add(bowDeck);
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, halfL * 0.62, 8), stainlessMat);
      rail.rotation.z = Math.PI / 2;
      rail.rotation.y = sz * 0.32;
      rail.position.set(halfL * 0.66, 13.4, sz * wid * 0.28);
      bodyGroup.add(rail);
      for (const sx of [halfL * 0.4, halfL * 0.66, halfL * 0.9]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 3.2, 6), stainlessMat);
        const zAt = sz * wid * (0.28 + (0.66 - sx / halfL) * 0.3);
        post.position.set(sx, 11.8, zAt);
        bodyGroup.add(post);
      }
      const cleat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.6, 0.7), stainlessMat);
      cleat.position.set(-halfL + 5, 10.6, sz * wid * 0.38);
      bodyGroup.add(cleat);
    }

    // Cockpit floor (teak) and the stern bench across the transom
    const floorY = 3.2;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(cockpitFwd - cockpitAft, 0.6, wid * 0.74), teakDeckMat);
    floor.position.set((cockpitFwd + cockpitAft) / 2, floorY - 0.3, 0);
    floor.receiveShadow = true;
    bodyGroup.add(floor);
    const benchTop = floorY + 5.4;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(6.6, benchTop - floorY, wid * 0.68), creamVinylMat);
    bench.position.set(cockpitAft + 3.4, floorY + (benchTop - floorY) / 2, 0);
    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(2.0, 6.4, wid * 0.7), creamVinylMat);
    benchBack.position.set(cockpitAft + 0.9, benchTop + 2.4, 0);
    benchBack.rotation.z = 0.12;
    const benchPiping = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.8, wid * 0.71), accentMat);
    benchPiping.position.set(cockpitAft + 1.1, benchTop + 1.4, 0);
    bodyGroup.add(bench, benchBack, benchPiping);

    // Helm console (starboard) with gauges, port console, split windshield with a walk-through
    const consoleX0 = cockpitFwd - 6.5;
    const consoleTop = floorY + 9.6;
    for (const sz of [-1, 1]) {
      const console = new THREE.Mesh(new THREE.BoxGeometry(6.5, consoleTop - floorY, wid * 0.27), whiteFiberglassMat);
      console.position.set(consoleX0 + 3.25, floorY + (consoleTop - floorY) / 2, sz * wid * 0.215);
      const dash = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.6, wid * 0.26), darkTrimMat);
      dash.position.set(consoleX0 + 1.6, consoleTop + 0.3, sz * wid * 0.215);
      dash.rotation.z = 0.32;
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.5, 6.2, wid * 0.3), boatGlassMat);
      pane.position.set(cockpitFwd - 1.2, consoleTop + 2.4, sz * wid * 0.215);
      pane.rotation.z = 0.5;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, wid * 0.31), stainlessMat);
      frame.position.set(cockpitFwd - 2.7, consoleTop + 5.0, sz * wid * 0.215);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(5.2, 5.0, 0.45), boatGlassMat);
      wing.position.set(cockpitFwd - 3.6, consoleTop + 2.0, sz * wid * 0.36);
      wing.rotation.y = -sz * 0.18;
      bodyGroup.add(console, dash, pane, frame, wing);
    }
    for (let g = 0; g < 3; g++) {
      const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), g === 1 ? gaugeBlueMat : gaugeMat);
      gauge.position.set(consoleX0 + 0.3, consoleTop + 0.95, wid * 0.215 - 2.2 + g * 2.2);
      gauge.rotation.order = 'ZYX';
      gauge.rotation.y = -Math.PI / 2;
      gauge.rotation.z = 0.32;
      bodyGroup.add(gauge);
    }
    const throttleLever = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.6, 0.5), stainlessMat);
    throttleLever.position.set(consoleX0 + 2.2, consoleTop + 1.3, wid * 0.33);
    throttleLever.rotation.z = 0.4;
    const throttleKnob = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 6), darkTrimMat);
    throttleKnob.position.set(consoleX0 + 1.7, consoleTop + 2.5, wid * 0.33);
    bodyGroup.add(throttleLever, throttleKnob);

    // Helm and passenger bucket seats
    seatX = consoleX0 - 7.6;
    seatTop = floorY + 6.0;
    seatZ = wid * 0.215;
    addSeat(seatX - 0.6, seatZ, floorY, seatTop);
    addSeat(seatX - 0.6, -seatZ, floorY, seatTop);
    steeringWheel.position.set(consoleX0 - 0.4, consoleTop + 0.2, seatZ);
    steeringWheel.rotation.z = -0.55;
    buildWheel(2.3);

    // Swim platform and boarding ladder at the stern
    const platform = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.8, wid * 0.7), teakDeckMat);
    platform.position.set(-halfL - 0.8, 2.4, 0);
    bodyGroup.add(platform);
    for (const lz of [-wid * 0.24, -wid * 0.24 + 3.2]) {
      const ladderRail = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5.4, 6), stainlessMat);
      ladderRail.position.set(-halfL - 1.6, 4.8, lz);
      bodyGroup.add(ladderRail);
    }
    // Ski-tow pylon / flag staff on the stern deck
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 9, 6), stainlessMat);
    staff.position.set(-halfL + 2.2, 14.5, wid * 0.32);
    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 2.8),
      new THREE.MeshStandardMaterial({ color: v.neonColor, side: THREE.DoubleSide, roughness: 0.8 }),
    );
    flag.position.set(-halfL - 0.1, 17.6, wid * 0.32);
    bodyGroup.add(staff, flag);
  }

  bodyGroup.add(steeringWheel);
  // Character origin sits this far below the seat cushion (hips just above it, feet on the floor).
  // armRaise: how far forward the arms swing (from hanging straight down) to reach the wheel rim.
  helmSeat.position.set(seatX, seatTop - 10.6, seatZ);
  const shoulderY = seatTop - 10.6 + 19.55;
  helmSeat.userData.armRaise = Math.atan2(steeringWheel.position.x - seatX, shoulderY - steeringWheel.position.y);
  bodyGroup.add(helmSeat);

  // Outboard engine: tall cowling with an accent band, leg and spinning 3-blade propeller
  const outboard = new THREE.Group();
  const cowlMat = new THREE.MeshPhysicalMaterial({ color: '#cbd5e1', roughness: 0.3, metalness: 0.25, clearcoat: 0.8 });
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(5.6, 6.4, 4.8), cowlMat);
  cowl.position.set(0, 10.4, 0);
  const cowlTop = new THREE.Mesh(new THREE.SphereGeometry(2.9, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), cowlMat);
  cowlTop.scale.set(1, 0.5, 0.85);
  cowlTop.position.set(0, 13.6, 0);
  const cowlBand = new THREE.Mesh(new THREE.BoxGeometry(5.7, 1.0, 4.9), accentMat);
  cowlBand.position.set(0, 11.2, 0);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(2.4, 9.2, 1.8), darkTrimMat);
  leg.position.set(-0.5, 4.2, 0);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.4, 3.2), darkTrimMat);
  plate.position.set(-0.6, 1.8, 0);
  outboard.add(cowl, cowlTop, cowlBand, leg, plate);
  outboard.position.set(-halfL - (isPontoon ? 1.4 : 3.2), 0, 0);
  bodyGroup.add(outboard);
  const boatPropeller = new THREE.Group();
  boatPropeller.position.set(-halfL - (isPontoon ? 3.4 : 5.2), 1.2, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.55, 1.8, 8), aluminumMat);
  hub.rotation.z = Math.PI / 2;
  boatPropeller.add(hub);
  const bladeGeo = new THREE.BoxGeometry(0.35, 2.8, 0.95);
  for (let bi = 0; bi < 3; bi++) {
    const blade = new THREE.Mesh(bladeGeo, aluminumMat);
    const a = (bi / 3) * Math.PI * 2;
    blade.position.set(0, Math.cos(a) * 1.4, Math.sin(a) * 1.4);
    blade.rotation.x = a;
    boatPropeller.add(blade);
  }
  bodyGroup.add(boatPropeller);

  // Port red (-Z), Starboard green (+Z) nav lights & stern white all-round light
  const navY = isPontoon ? 15.0 : 11.2;
  const navRed = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  navRed.position.set(halfL * 0.78, navY, -wid * (isPontoon ? 0.42 : 0.2));
  const navGreen = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 6), new THREE.MeshBasicMaterial({ color: '#22c55e' }));
  navGreen.position.set(halfL * 0.78, navY, wid * (isPontoon ? 0.42 : 0.2));
  const sternMast = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 9, 6), aluminumMat);
  sternMast.position.set(-halfL * 0.85, (isPontoon ? 14.3 : 10.6) + 4.5, -wid * 0.34);
  const sternLight = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 6), new THREE.MeshBasicMaterial({ color: '#fef9c3' }));
  sternLight.position.set(-halfL * 0.85, (isPontoon ? 14.3 : 10.6) + 9.2, -wid * 0.34);
  bodyGroup.add(navRed, navGreen, sternMast, sternLight);

  // Stand-in captain for anyone but the player (the player's own avatar sits at the helm instead)
  const civPaletteIndex = Math.abs(Math.floor(v.x * 7 + v.y * 13)) % ADULT_ARCHETYPES.length;
  const arch = ADULT_ARCHETYPES[civPaletteIndex];
  const isPlayer = v.driver === 'player';
  const driverGroup = new THREE.Group();
  driverGroup.position.set(seatX, seatTop - 0.4, seatZ);
  driverGroup.scale.setScalar(2.5);
  const driverJacketMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? '#0f4c5c' : arch.jacket,
    roughness: 0.62,
  });
  const driverShirtMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? '#f1f5f9' : arch.shirt,
    roughness: 0.7,
  });
  const driverSkinMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? '#d69e74' : arch.skin,
    roughness: 0.64,
  });
  const driverHairMat = new THREE.MeshStandardMaterial({
    color: isPlayer ? '#141118' : arch.hair,
    roughness: 0.78,
  });
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.0, 4.4, 10), driverJacketMat);
  torso.scale.set(0.62, 1, 1.15);
  torso.position.set(-0.6, 2.1, 0);
  torso.rotation.z = 0.14;
  const shirtFront = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.8, 1.4), driverShirtMat);
  shirtFront.position.set(0.65, 2.1, 0);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 1.1, 8), driverSkinMat);
  neck.position.set(-0.35, 4.45, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.38, 12, 10), driverSkinMat);
  head.scale.set(0.96, 1.12, 0.88);
  head.position.set(-0.2, 5.7, 0);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(1.44, 10, 8), driverHairMat);
  hair.scale.set(1.02, 0.66, 0.94);
  hair.position.set(-0.38, 6.45, 0);
  const shades = new THREE.Mesh(
    new THREE.BoxGeometry(0.42, 0.54, 2.15),
    new THREE.MeshPhysicalMaterial({ color: '#060912', metalness: 0.88, roughness: 0.08, clearcoat: 1 }),
  );
  shades.position.set(1.08, 5.82, 0);
  shades.visible = isPlayer || Boolean(arch.shades);
  const armGeo = new THREE.CapsuleGeometry(0.68, 3.6, 5, 8);
  const handGeo = new THREE.SphereGeometry(0.62, 6, 6);
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, driverJacketMat);
    arm.position.set(1.4, 3.1, side * 1.3);
    arm.rotation.z = -1.1;
    const hand = new THREE.Mesh(handGeo, driverSkinMat);
    hand.position.set(3.0, 2.3, side * 0.9);
    driverGroup.add(arm, hand);
  }
  driverGroup.add(torso, shirtFront, neck, head, hair, shades);
  driverGroup.visible = v.driver !== 'none' && v.driver !== 'player' && !v.wrecked;
  bodyGroup.add(driverGroup);

  // Frothy white V-wake ribbon behind the stern
  const wakeMesh = new THREE.Mesh(
    new THREE.ConeGeometry(wid * 0.68, 52, 4, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  wakeMesh.scale.set(1, 1, 0.14);
  wakeMesh.rotation.z = -Math.PI / 2;
  wakeMesh.position.set(-halfL - 26, 0.48, 0);
  wakeMesh.visible = false;
  group.add(wakeMesh);

  const nitroMesh = new THREE.Mesh(
    new THREE.ConeGeometry(2.2, 9, 8),
    new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.72 }),
  );
  nitroMesh.rotation.z = Math.PI / 2;
  nitroMesh.position.set(-halfL - 8, 2.2, 0);
  nitroMesh.visible = false;
  bodyGroup.add(nitroMesh);

  const empShield = new THREE.Mesh(
    new THREE.SphereGeometry(len * 0.56, 14, 10),
    new THREE.MeshBasicMaterial({
      color: '#c084fc',
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    }),
  );
  empShield.position.y = 10;
  empShield.visible = false;
  group.add(empShield);

  return {
    group,
    bodyGroup,
    chassisMat,
    glowPlane,
    headlightCone,
    wheels: [],
    frontWheelPivots: [],
    nitroMesh,
    empShield,
    driverGroup,
    driverJacketMat,
    driverShirtMat,
    driverSkinMat,
    driverHairMat,
    driverShadesMesh: shades,
    steeringWheel,
    wakeMesh,
    boatPropeller,
    helmSeat,
    lastDriverMode: v.driver,
    civPaletteIndex,
    wheelSpin: 0,
    smokeAccum: 0,
    wasWrecked: false,
  };
}

/**
 * Builds one EAA airplane airframe (moved here from the old static museum display so the same
 * high-wing, taildragger, warbird, biplane, sport and racer models are now flyable vehicles).
 * Nose points along +X; the returned root is 3x scaled with the wheels on y = 0.
 */
function buildEaaAirframe(s: {
  variant: 'high_wing' | 'cub' | 'warbird' | 'biplane' | 'sport' | 'racer';
  primaryHex: string;
  accentHex: string;
  metallic?: boolean;
  blades: 2 | 3 | 4;
}): {
  planeRoot: THREE.Group;
  airframe: THREE.Group;
  propeller: THREE.Group;
  bodyMat: THREE.MeshPhysicalMaterial;
  groundTilt: number;
} {
  // Shared aircraft hardware materials
  const tireMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
  const strutMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.26 });
  const propMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.35 });
  const propTipMat = new THREE.MeshBasicMaterial({ color: '#facc15' });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: '#0b192e',
    roughness: 0.06,
    metalness: 0.25,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
  });
  const navRedMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const navGreenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });

  const tireGeo = new THREE.CylinderGeometry(1.75, 1.75, 1.25, 12);
  tireGeo.rotateX(Math.PI / 2);
  const tailWheelGeo = new THREE.CylinderGeometry(0.9, 0.9, 0.7, 10);
  tailWheelGeo.rotateX(Math.PI / 2);

  const planeRoot = new THREE.Group();
  planeRoot.scale.setScalar(3.0);

  const airframe = new THREE.Group();
  const isTaildragger = s.variant === 'cub' || s.variant === 'warbird' || s.variant === 'biplane';
  airframe.position.y = isTaildragger ? 5.6 : 6.1;
  airframe.rotation.z = isTaildragger ? 0.14 : 0;

  const bodyMat = s.metallic
    ? new THREE.MeshPhysicalMaterial({
        color: s.primaryHex,
        metalness: 0.88,
        roughness: 0.2,
        clearcoat: 0.85,
        envMapIntensity: 1.9,
      })
    : new THREE.MeshPhysicalMaterial({
        color: s.primaryHex,
        metalness: 0.14,
        roughness: 0.24,
        clearcoat: 0.92,
        clearcoatRoughness: 0.1,
      });
  const trimMat = new THREE.MeshStandardMaterial({
    color: s.accentHex,
    roughness: 0.34,
    metalness: s.metallic ? 0.45 : 0.15,
  });

  // Fuselage nose, main cabin body & tapered rear tailboom
  const fwdBody = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.0, 14, 14), bodyMat);
  fwdBody.rotation.z = -Math.PI / 2;
  fwdBody.position.set(6, 0, 0);
  fwdBody.scale.set(1.0, 1.0, 0.88);
  fwdBody.castShadow = true;

  const cowlBand = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 4.6, 14), trimMat);
  cowlBand.rotation.z = -Math.PI / 2;
  cowlBand.position.set(14.5, -0.1, 0);
  cowlBand.castShadow = true;

  const rearBoom = new THREE.Mesh(new THREE.CylinderGeometry(4.0, 1.45, 21, 14), bodyMat);
  rearBoom.rotation.z = -Math.PI / 2;
  rearBoom.position.set(-11, 0.25, 0);
  rearBoom.scale.set(1.0, 1.0, 0.85);
  rearBoom.castShadow = true;

  const cheatLine = new THREE.Mesh(new THREE.BoxGeometry(28, 1.15, 7.25), trimMat);
  cheatLine.position.set(-2, -0.2, 0);

  // Tail empennage: horizontal stabilizer + vertical fin + accent rudder flash
  const hStab = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.65, 19), bodyMat);
  hStab.position.set(-18.5, 0.75, 0);
  hStab.castShadow = true;

  const vFin = new THREE.Mesh(new THREE.BoxGeometry(7.2, 8.2, 0.75), bodyMat);
  vFin.position.set(-17.8, 4.6, 0);
  vFin.rotation.z = 0.26;
  vFin.castShadow = true;

  const rudderAccent = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7.2, 0.84), trimMat);
  rudderAccent.position.set(-20.2, 4.6, 0);
  rudderAccent.rotation.z = 0.22;

  airframe.add(fwdBody, cowlBand, rearBoom, cheatLine, hStab, vFin, rudderAccent);

  // Propeller spinner & blades mounted at nose (+X)
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(1.55, 3.4, 12), strutMat);
  spinner.rotation.z = -Math.PI / 2;
  spinner.position.set(18.2, -0.1, 0);
  airframe.add(spinner);

  const propeller = new THREE.Group();
  propeller.position.set(17.1, -0.1, 0);
  airframe.add(propeller);
  for (let bi = 0; bi < s.blades; bi++) {
    const ang = (bi * Math.PI * 2) / s.blades + 0.35;
    const bladeWrap = new THREE.Group();
    bladeWrap.rotation.x = ang;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 9.2, 1.05), propMat);
    blade.position.y = 4.2;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.1, 1.08), propTipMat);
    tip.position.y = 8.4;
    bladeWrap.add(blade, tip);
    propeller.add(bladeWrap);
  }

  // Wing & cockpit layout tailored by aircraft variant
  if (s.variant === 'biplane') {
    // Twin stacked upper & lower wings with wingtip stripes & dual N-struts
    const topWing = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.8, 48), bodyMat);
    topWing.position.set(4.5, 6.4, 0);
    topWing.castShadow = true;
    const botWing = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.8, 44), bodyMat);
    botWing.position.set(3.2, -1.5, 0);
    botWing.castShadow = true;
    const topStripe = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.88, 48.2), trimMat);
    topStripe.position.set(6.5, 6.4, 0);
    airframe.add(topWing, botWing, topStripe);

    for (const side of [-1, 1]) {
      for (const ox of [2.5, 6.5]) {
        const interStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 8.2, 6), strutMat);
        interStrut.position.set(ox, 2.45, side * 16.5);
        airframe.add(interStrut);
      }
      const cabane = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 4.6, 6), strutMat);
      cabane.position.set(4.5, 4.2, side * 2.4);
      airframe.add(cabane);
    }
    const windscreen = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.6, 4.6), canopyMat);
    windscreen.position.set(2.4, 3.6, 0);
    windscreen.rotation.z = -0.45;
    airframe.add(windscreen);
  } else if (s.variant === 'high_wing' || s.variant === 'cub') {
    const span = s.variant === 'cub' ? 50 : 54;
    const mainWing = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.95, span), bodyMat);
    mainWing.position.set(3.2, 4.2, 0);
    mainWing.castShadow = true;
    const wingAccent = new THREE.Mesh(new THREE.BoxGeometry(9.7, 1.0, 4.5), trimMat);
    wingAccent.position.set(3.2, 4.2, -span * 0.44);
    const wingAccentR = wingAccent.clone();
    wingAccentR.position.z = span * 0.44;

    const cabinGlass = new THREE.Mesh(new THREE.BoxGeometry(9.2, 3.6, 5.8), canopyMat);
    cabinGlass.position.set(4.6, 2.1, 0);
    airframe.add(mainWing, wingAccent, wingAccentR, cabinGlass);

    // Diagonal wing lift struts
    for (const side of [-1, 1]) {
      const wingStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 13.5, 6), strutMat);
      wingStrut.position.set(3.2, 1.2, side * 9.5);
      wingStrut.rotation.x = side * 1.1;
      airframe.add(wingStrut);
    }
  } else {
    // Low-wing Warbird, Sport Cruiser, and Experimental Racer
    const span = s.variant === 'warbird' ? 54 : s.variant === 'racer' ? 44 : 50;
    for (const side of [-1, 1]) {
      const halfWing = new THREE.Mesh(
        new THREE.BoxGeometry(s.variant === 'warbird' ? 10.2 : 8.8, 0.9, span / 2),
        bodyMat,
      );
      halfWing.position.set(3.2, -1.2, side * (span / 4 + 1.4));
      halfWing.rotation.x = -side * 0.06;
      halfWing.castShadow = true;
      airframe.add(halfWing);

      if (s.variant === 'sport') {
        const winglet = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 0.7), trimMat);
        winglet.position.set(2.2, 0.9, side * (span / 2 + 1.2));
        winglet.rotation.x = side * 0.28;
        airframe.add(winglet);
      }
    }

    const canopy = new THREE.Mesh(new THREE.CapsuleGeometry(2.7, 6.2, 6, 12), canopyMat);
    canopy.rotation.z = Math.PI / 2;
    canopy.scale.set(0.82, 1.0, 0.92);
    canopy.position.set(1.8, 3.2, 0);
    airframe.add(canopy);
  }

  // Wingtip red/green navigation beacons
  const halfSpanPos = s.variant === 'biplane' ? 24 : s.variant === 'racer' ? 23 : 26.5;
  const tipY = s.variant === 'biplane' ? 6.4 : s.variant === 'high_wing' || s.variant === 'cub' ? 4.2 : -0.4;
  const redBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), navRedMat);
  redBeacon.position.set(4.5, tipY, -halfSpanPos);
  const greenBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 6, 6), navGreenMat);
  greenBeacon.position.set(4.5, tipY, halfSpanPos);
  airframe.add(redBeacon, greenBeacon);

  planeRoot.add(airframe);

  // Undercarriage: Landing gear struts & grounded rubber tires on pavement
  const mainGearX = isTaildragger ? 7.5 : -0.5;
  for (const side of [-1, 1]) {
    const wheelZ = side * 6.8;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 6.8, 6), strutMat);
    leg.position.set(mainGearX, 3.8, side * 4.5);
    leg.rotation.x = -side * 0.52;
    const wheel = new THREE.Mesh(tireGeo, tireMat);
    wheel.position.set(mainGearX, 1.95, wheelZ);
    wheel.castShadow = true;
    planeRoot.add(leg, wheel);

    if (s.variant === 'sport' || s.variant === 'racer') {
      const wheelPant = new THREE.Mesh(new THREE.CapsuleGeometry(1.4, 3.2, 5, 8), trimMat);
      wheelPant.rotation.z = Math.PI / 2;
      wheelPant.position.set(mainGearX, 2.0, wheelZ);
      planeRoot.add(wheelPant);
    }
  }

  if (isTaildragger) {
    const tailLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.4, 6), strutMat);
    tailLeg.position.set(-18.5, 2.0, 0);
    const tWheel = new THREE.Mesh(tailWheelGeo, tireMat);
    tWheel.position.set(-18.5, 1.1, 0);
    planeRoot.add(tailLeg, tWheel);
  } else {
    const noseLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 5.2, 6), strutMat);
    noseLeg.position.set(11.8, 3.6, 0);
    const nWheel = new THREE.Mesh(tireGeo, tireMat);
    nWheel.scale.set(0.8, 0.8, 0.85);
    nWheel.position.set(11.8, 1.65, 0);
    planeRoot.add(noseLeg, nWheel);
  }


  return { planeRoot, airframe, propeller, bodyMat, groundTilt: airframe.rotation.z };
}

/** Builds a flyable EAA airplane vehicle visual (pitch/roll live on `bodyGroup`). */
function buildPlaneVisual(v: VehicleEntity): VehicleVisual {
  const look = PLANE_VARIANTS[v.kind] ?? { variant: 'high_wing' as const, blades: 2 as const };
  const built = buildEaaAirframe({
    variant: look.variant,
    primaryHex: v.color,
    accentHex: v.neonColor,
    metallic: look.metallic,
    blades: look.blades,
  });

  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  // Pitch and roll pivot around the fuselage, not the tyres.
  bodyGroup.position.y = PLANE_PIVOT_Y;
  built.planeRoot.position.y = -PLANE_PIVOT_Y;
  bodyGroup.add(built.planeRoot);
  group.add(bodyGroup);

  // Soft ground shadow; the renderer keeps it on the ground under the plane while flying.
  const groundShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 150),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }),
  );
  groundShadow.rotation.x = -Math.PI / 2;
  groundShadow.position.y = 0.5;
  group.add(groundShadow);

  const glowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 10),
    new THREE.MeshBasicMaterial({ color: v.neonColor, transparent: true, opacity: 0, depthWrite: false }),
  );
  glowPlane.visible = false;
  group.add(glowPlane);

  // Planes carry no visible headlight beam (a beam floating ahead of a flying plane looks wrong).
  const headlightCone = new THREE.Mesh(
    new THREE.ConeGeometry(1, 2, 4),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }),
  );
  headlightCone.visible = false;
  bodyGroup.add(headlightCone);

  const nitroMesh = new THREE.Mesh(new THREE.ConeGeometry(1, 2, 4), new THREE.MeshBasicMaterial());
  nitroMesh.visible = false;
  group.add(nitroMesh);

  const empShield = new THREE.Mesh(
    new THREE.SphereGeometry(70, 14, 10),
    new THREE.MeshBasicMaterial({ color: '#c084fc', wireframe: true, transparent: true, opacity: 0.65 }),
  );
  empShield.position.y = 20;
  empShield.visible = false;
  group.add(empShield);

  return {
    group,
    bodyGroup,
    chassisMat: built.bodyMat,
    glowPlane,
    headlightCone,
    wheels: [],
    frontWheelPivots: [],
    nitroMesh,
    empShield,
    planePropeller: built.propeller,
    planeAirframe: built.airframe,
    planeGroundTilt: built.groundTilt,
    groundShadow,
    lastDriverMode: v.driver,
    wheelSpin: 0,
    smokeAccum: 0,
    wasWrecked: false,
  };
}
