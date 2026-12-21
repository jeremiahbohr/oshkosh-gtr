/**
 * CampusBuilders — Fox Valley Campus buildings and grounds in Oshkosh.
 *
 * - Academic hall: three-story modern red-brown brick, limestone base, glass entry atrium,
 *   cantilevered metal canopy and a set-back rooftop penthouse (flat roof, landable)
 * - Delta Delta Delta house: two-story red brick colonial with a white columned portico,
 *   letters on the pediment, shutters, gable roof and chimneys (pitched roof)
 * - Weber Hall: three-story brick brutalist dorm with a recessed ground floor on heavy piers,
 *   deep-set windows in concrete frames, stair towers and a thick concrete fascia (flat roof)
 * - Grounds: quad lawn, crossing walks, plaza with flagpole, benches, lamps, the
 *   "FOX VALLEY CAMPUS" monument sign, the Tri Delt yard and letters sign, Weber Hall bike rack
 *
 * Building groups are centred on the footprint like every other building (local +Z = south).
 */

import * as THREE from 'three';
import { FOX_VALLEY_CAMPUS } from '../engine/FoxValleyCampus';
import { createLectureHallProps, LECTURE_HALL_INTERIOR, LECTURE_PROP_RADIUS } from '../engine/LectureHall';
import type { Building, LectureHallProp } from '../shared/types';
import type { CityTexturePack } from './ProceduralTextures';

/** Scales a box's UVs to world size so brick and concrete keep the same size on every face. */
function worldUvBox(w: number, h: number, d: number, tile: number): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  // Face order: +x, -x, +y, -y, +z, -z (4 vertices each)
  const dims: Array<[number, number]> = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * su) / tile, (uv.getY(i) * sv) / tile);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function tiled(tex: THREE.Texture | undefined): THREE.Texture | undefined {
  if (!tex) return undefined;
  const t = tex.clone();
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  t.needsUpdate = true;
  return t;
}

function brickMaterial(color: string, textures?: CityTexturePack): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: tiled(textures?.brickMap),
    bumpMap: tiled(textures?.brickBump),
    bumpScale: 0.8,
    roughness: 0.86,
  });
}

function stoneMaterial(color: string, textures?: CityTexturePack): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: tiled(textures?.limestoneMap),
    bumpMap: tiled(textures?.limestoneBump),
    bumpScale: 0.5,
    roughness: 0.78,
  });
}

function concreteMaterial(color: string, textures?: CityTexturePack): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    map: tiled(textures?.concreteMap),
    bumpMap: tiled(textures?.concreteBump),
    bumpScale: 0.6,
    roughness: 0.9,
  });
}

function addBox(
  group: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  shadows = false,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (shadows) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  group.add(m);
  return m;
}

/** One draw call for many copies of the same small piece (windows, sills, mullions). */
function addInstances(
  group: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  spots: Array<{ x: number; y: number; z: number; rotY?: number }>,
): void {
  if (spots.length === 0) return;
  const inst = new THREE.InstancedMesh(geo, mat, spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);
  spots.forEach((sp, i) => {
    q.setFromAxisAngle(up, sp.rotY ?? 0);
    p.set(sp.x, sp.y, sp.z);
    m.compose(p, q, s);
    inst.setMatrixAt(i, m);
  });
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingBox();
  inst.computeBoundingSphere();
  group.add(inst);
}

function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Draws an upright Greek capital delta (a triangle with a thick stroke) centred at cx, cy. */
function drawDelta(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string): void {
  const half = size * 0.5;
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(cx, cy - half);
  ctx.lineTo(cx + half * 0.92, cy + half);
  ctx.lineTo(cx - half * 0.92, cy + half);
  ctx.closePath();
  // Cut out the inside to leave a bold outline
  const t = size * 0.2;
  ctx.moveTo(cx, cy - half + t * 1.55);
  ctx.lineTo(cx - half * 0.92 + t * 1.35, cy + half - t * 0.85);
  ctx.lineTo(cx + half * 0.92 - t * 1.35, cy + half - t * 0.85);
  ctx.closePath();
  ctx.fill('evenodd');
  ctx.restore();
}

let sharedGlass: { dark: THREE.MeshStandardMaterial; lit: THREE.MeshStandardMaterial } | null = null;

/** Window glass shared by all campus buildings: dark glass, and glass with a lit room behind it. */
function glassMaterials(): { dark: THREE.MeshStandardMaterial; lit: THREE.MeshStandardMaterial } {
  if (!sharedGlass) {
    sharedGlass = {
      dark: new THREE.MeshStandardMaterial({
        color: '#1c2a36',
        emissive: '#0b1724',
        emissiveIntensity: 0.4,
        roughness: 0.12,
        metalness: 0.6,
      }),
      lit: new THREE.MeshStandardMaterial({
        color: '#24333f',
        emissive: '#ffd58a',
        emissiveIntensity: 0.08,
        roughness: 0.14,
        metalness: 0.55,
      }),
    };
    // Campus glass runs its own night glow (updateCampusWindowGlow); keep the city-wide pass off it.
    sharedGlass.dark.userData.nightLights = false;
    sharedGlass.lit.userData.nightLights = false;
  }
  return sharedGlass;
}

let atriumGlassMat: THREE.MeshPhysicalMaterial | null = null;

function getAtriumGlass(): THREE.MeshPhysicalMaterial {
  if (!atriumGlassMat) {
    atriumGlassMat = new THREE.MeshPhysicalMaterial({
      color: '#4d6b7d',
      emissive: '#fff1cc',
      emissiveIntensity: 0.06,
      roughness: 0.08,
      metalness: 0.45,
      transparent: true,
      opacity: 0.9,
      clearcoat: 1,
    });
    atriumGlassMat.userData.nightLights = false;
  }
  return atriumGlassMat;
}

/** Lit campus windows glow after dark and stay plain glass by day (`neon` 0.18 day .. 1.15 night). */
export function updateCampusWindowGlow(neon: number): void {
  const night = Math.max(0, neon - 0.3);
  if (sharedGlass) sharedGlass.lit.emissiveIntensity = 0.06 + night * 0.85;
  if (atriumGlassMat) atriumGlassMat.emissiveIntensity = 0.06 + night * 0.45;
}

// ---------------------------------------------------------------------------
// Academic hall
// ---------------------------------------------------------------------------

/** Three-story modern brick academic building facing south onto the quad. */
export function addFoxValleyHall(group: THREE.Group, b: Building, textures?: CityTexturePack): void {
  const W = b.w - 4;
  const D = b.h - 4;
  const baseH = 7;
  const floorH = 31;
  const floors = 3;
  const roofY = baseH + floorH * floors; // 100
  const brick = brickMaterial('#b0634a', textures);
  const stone = stoneMaterial('#e7dfcf', textures);
  const bronze = new THREE.MeshStandardMaterial({ color: '#3b3128', roughness: 0.45, metalness: 0.6 });
  const { dark, lit } = glassMaterials();
  const atriumGlass = getAtriumGlass();

  // Limestone water table, brick body, bronze coping
  addBox(group, worldUvBox(W + 2, baseH, D + 2, 40), stone, 0, baseH / 2, 0, true);
  addBox(group, worldUvBox(W, floorH * floors, D, 30), brick, 0, baseH + (floorH * floors) / 2, 0, true);
  // Pale roof membrane with a thin bronze coping around the edge
  const membrane = new THREE.MeshStandardMaterial({ color: '#9a9c9e', roughness: 0.9 });
  addBox(group, new THREE.BoxGeometry(W + 1, 2, D + 1), membrane, 0, roofY + 1, 0);
  for (const s of [-1, 1]) {
    addBox(group, new THREE.BoxGeometry(W + 2.4, 3.2, 1.4), bronze, 0, roofY + 1.6, s * (D / 2 + 0.6));
    addBox(group, new THREE.BoxGeometry(1.4, 3.2, D + 2.4), bronze, s * (W / 2 + 0.6), roofY + 1.6, 0);
  }

  // Precast bands at each floor line
  const band = worldUvBox(W + 1.2, 2.2, D + 1.2, 40);
  for (let f = 1; f < floors; f++) addBox(group, band, stone, 0, baseH + floorH * f, 0);

  // Glass entry atrium on the south front, full height and a little taller than the roof
  const atrW = 78;
  const atrD = 14;
  const atrH = roofY + 16;
  const atrZ = D / 2 + atrD / 2 - 4;
  addBox(group, new THREE.BoxGeometry(atrW, atrH - baseH, atrD), atriumGlass, 0, baseH + (atrH - baseH) / 2, atrZ);
  addBox(group, new THREE.BoxGeometry(atrW + 3, 3, atrD + 3), bronze, 0, atrH + 1.5, atrZ);
  const mullV: Array<{ x: number; y: number; z: number }> = [];
  for (let mx = -atrW / 2; mx <= atrW / 2 + 0.1; mx += atrW / 6) {
    mullV.push({ x: mx, y: baseH + (atrH - baseH) / 2, z: atrZ + atrD / 2 + 0.3 });
  }
  addInstances(group, new THREE.BoxGeometry(1.4, atrH - baseH, 1.2), bronze, mullV);
  const mullH: Array<{ x: number; y: number; z: number }> = [];
  for (let f = 1; f <= floors; f++) mullH.push({ x: 0, y: baseH + floorH * f, z: atrZ + atrD / 2 + 0.3 });
  addInstances(group, new THREE.BoxGeometry(atrW, 1.4, 1.2), bronze, mullH);

  // Entry doors, cantilevered canopy and two low steps in front of the atrium
  const doorMat = new THREE.MeshStandardMaterial({ color: '#22303a', emissive: '#fde68a', emissiveIntensity: 0.06, roughness: 0.15, metalness: 0.6 });
  addBox(group, new THREE.BoxGeometry(40, 24, 1), doorMat, 0, baseH + 12, atrZ + atrD / 2 + 0.6);
  addBox(group, new THREE.BoxGeometry(2, 24, 1.6), bronze, 0, baseH + 12, atrZ + atrD / 2 + 0.9);
  addBox(group, new THREE.BoxGeometry(96, 2.6, 24), bronze, 0, baseH + 31, atrZ + atrD / 2 + 11);
  addBox(group, worldUvBox(70, 2.4, 10, 40), stone, 0, 1.2, atrZ + atrD / 2 + 5);
  addBox(group, worldUvBox(70, 1.2, 8, 40), stone, 0, 0.6, atrZ + atrD / 2 + 13);

  // Punched windows: tall bronze-framed openings in pairs, with stone sills
  const winW = 17;
  const winH = 23;
  const pitch = 26;
  const darkSpots: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const litSpots: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const sillSpots: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const placeRow = (face: 'south' | 'north' | 'east' | 'west', span: number, skip: (u: number) => boolean): void => {
    const n = Math.floor((span - 30) / pitch);
    for (let f = 0; f < floors; f++) {
      const y = baseH + floorH * f + floorH * 0.52;
      for (let i = 0; i < n; i++) {
        const u = (i - (n - 1) / 2) * pitch;
        if (skip(u)) continue;
        const litNow = (i * 5 + f * 3 + face.length) % 4 !== 0;
        let x = 0;
        let z = 0;
        let rotY = 0;
        if (face === 'south') {
          x = u;
          z = D / 2 + 0.25;
        } else if (face === 'north') {
          x = u;
          z = -D / 2 - 0.25;
          rotY = Math.PI;
        } else if (face === 'east') {
          x = W / 2 + 0.25;
          z = u;
          rotY = Math.PI / 2;
        } else {
          x = -W / 2 - 0.25;
          z = u;
          rotY = -Math.PI / 2;
        }
        (litNow ? litSpots : darkSpots).push({ x, y, z, rotY });
        const sx = face === 'east' ? 1.2 : face === 'west' ? -1.2 : 0;
        const sz = face === 'south' ? 1.2 : face === 'north' ? -1.2 : 0;
        sillSpots.push({ x: x + sx, y: y - winH / 2 - 1, z: z + sz, rotY });
      }
    }
  };
  placeRow('south', W, (u) => Math.abs(u) < atrW / 2 + 8);
  placeRow('north', W, () => false);
  placeRow('east', D, () => false);
  placeRow('west', D, () => false);
  const winGeo = new THREE.BoxGeometry(winW, winH, 0.8);
  addInstances(group, winGeo, dark, darkSpots);
  addInstances(group, winGeo, lit, litSpots);
  addInstances(group, new THREE.BoxGeometry(winW + 3, 1.6, 2.4), stone, sillSpots);
  // Bronze frame strip between each pair of windows (vertical emphasis)
  const frameSpots = [...darkSpots, ...litSpots].map((s) => ({ ...s, y: s.y }));
  addInstances(group, new THREE.BoxGeometry(winW + 2, winH + 2, 0.4), bronze, frameSpots);

  // Set-back rooftop mechanical penthouse and two small units
  const panel = new THREE.MeshStandardMaterial({ color: '#7b8088', roughness: 0.6, metalness: 0.4 });
  addBox(group, new THREE.BoxGeometry(96, 14, 40), panel, -60, roofY + 3 + 7, -18);
  addBox(group, new THREE.BoxGeometry(16, 6, 12), panel, 70, roofY + 3 + 3, -28);
  addBox(group, new THREE.BoxGeometry(16, 6, 12), panel, 100, roofY + 3 + 3, -28);
}

// ---------------------------------------------------------------------------
// Delta Delta Delta house
// ---------------------------------------------------------------------------

function triDeltLettersTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 3; i++) drawDelta(ctx, w / 2 + (i - 1) * 132, h / 2 + 4, 112, '#1e3a8a');
  });
}

/** Two-story red brick colonial with a white portico, facing south onto Irving Ave. */
export function addTriDeltHouse(group: THREE.Group, b: Building, textures?: CityTexturePack): void {
  const bodyW = b.w - 22; // 154
  const bodyD = b.h - 34; // 96
  const bodyZ = -(b.h - bodyD) / 2 + 2; // back of the lot, porch in front
  const front = bodyZ + bodyD / 2;
  const foundH = 4;
  const storyH = 29;
  const eaveY = foundH + storyH * 2; // 62
  const ridgeY = eaveY + 30;
  const brick = brickMaterial('#b45a43', textures);
  const white = new THREE.MeshStandardMaterial({ color: '#f8f7f2', roughness: 0.55 });
  const slate = new THREE.MeshStandardMaterial({ color: '#2f3640', roughness: 0.8 });
  const shutter = new THREE.MeshStandardMaterial({ color: '#16202b', roughness: 0.6 });
  const stone = stoneMaterial('#9a948a', textures);
  const { dark, lit } = glassMaterials();

  addBox(group, worldUvBox(bodyW + 2, foundH, bodyD + 2, 40), stone, 0, foundH / 2, bodyZ, true);
  addBox(group, worldUvBox(bodyW, storyH * 2, bodyD, 30), brick, 0, foundH + storyH, bodyZ, true);
  // White cornice at the eaves and a belt course between floors
  addBox(group, new THREE.BoxGeometry(bodyW + 4, 3, bodyD + 4), white, 0, eaveY + 0.5, bodyZ);
  addBox(group, new THREE.BoxGeometry(bodyW + 1, 1.4, bodyD + 1), white, 0, foundH + storyH, bodyZ);

  // Gable roof, ridge running east-west
  const roofShape = new THREE.Shape();
  const over = 5;
  roofShape.moveTo(-(bodyD / 2 + over), 0);
  roofShape.lineTo(bodyD / 2 + over, 0);
  roofShape.lineTo(0, ridgeY - eaveY);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: bodyW + 8, bevelEnabled: false });
  roofGeo.translate(0, 0, -(bodyW + 8) / 2);
  const roof = new THREE.Mesh(roofGeo, slate);
  roof.rotation.y = Math.PI / 2;
  roof.position.set(0, eaveY + 2, bodyZ);
  roof.castShadow = true;
  group.add(roof);
  // Gable-end brick triangles under the roof
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-bodyD / 2, 0);
  gableShape.lineTo(bodyD / 2, 0);
  gableShape.lineTo(0, ridgeY - eaveY - 3);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: bodyW - 0.5, bevelEnabled: false });
  gableGeo.translate(0, 0, -(bodyW - 0.5) / 2);
  const gable = new THREE.Mesh(gableGeo, brick);
  gable.rotation.y = Math.PI / 2;
  gable.position.set(0, eaveY + 2, bodyZ);
  group.add(gable);

  // Chimneys at both ends
  for (const s of [-1, 1]) {
    addBox(group, worldUvBox(12, 40, 10, 30), brick, s * (bodyW / 2 - 10), eaveY + 18, bodyZ - 8);
    addBox(group, new THREE.BoxGeometry(14, 2, 12), stone, s * (bodyW / 2 - 10), eaveY + 39, bodyZ - 8);
  }

  // Two-story portico: four columns, flat roof slab and pediment with the letters
  const porchD = b.h / 2 - front; // depth from house face to lot edge
  const colZ = front + porchD - 5;
  const colGeo = new THREE.CylinderGeometry(2.4, 2.8, eaveY - foundH - 2, 14);
  for (const cx of [-30, -11, 11, 30]) {
    addBox(group, colGeo, white, cx, foundH + (eaveY - foundH - 2) / 2, colZ);
    addBox(group, new THREE.BoxGeometry(7, 2, 7), white, cx, foundH + 1, colZ);
  }
  addBox(group, new THREE.BoxGeometry(78, 4, porchD + 2), white, 0, eaveY - 1, front + porchD / 2);
  addBox(group, worldUvBox(80, foundH, porchD + 2, 40), stone, 0, foundH / 2, front + porchD / 2);
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-41, 0);
  pedShape.lineTo(41, 0);
  pedShape.lineTo(0, 20);
  pedShape.closePath();
  const ped = new THREE.Mesh(new THREE.ExtrudeGeometry(pedShape, { depth: 4, bevelEnabled: false }), white);
  ped.position.set(0, eaveY + 1, colZ - 2);
  group.add(ped);
  const letters = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 10.6),
    new THREE.MeshBasicMaterial({ map: triDeltLettersTexture(), transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  letters.position.set(0, eaveY + 7, colZ + 2.2);
  group.add(letters);

  // Front door with fanlight and white surround
  addBox(group, new THREE.BoxGeometry(22, 30, 1.6), white, 0, foundH + 15, front + 0.5);
  addBox(group, new THREE.BoxGeometry(14, 22, 1.2), new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 0.5 }), 0, foundH + 11, front + 1.4);
  addBox(group, new THREE.BoxGeometry(14, 4, 1.2), lit, 0, foundH + 24.5, front + 1.4);

  // Shuttered windows: 2 + 2 downstairs, 5 upstairs on the front; 3 per floor on the back
  const winGeo = new THREE.BoxGeometry(12, 18, 0.8);
  const trimGeo = new THREE.BoxGeometry(14.5, 20.5, 0.5);
  const shutterGeo = new THREE.BoxGeometry(4.4, 18, 0.7);
  const muntinV = new THREE.BoxGeometry(0.7, 18, 1.0);
  const muntinH = new THREE.BoxGeometry(12, 0.7, 1.0);
  const winsLit: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const winsDark: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const trims: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const shutters: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const muntV: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const muntH: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const addWindow = (x: number, y: number, z: number, rotY: number, isLit: boolean): void => {
    const out = rotY === 0 ? 1 : -1;
    (isLit ? winsLit : winsDark).push({ x, y, z: z + out * 0.3, rotY });
    trims.push({ x, y, z, rotY });
    muntV.push({ x, y, z: z + out * 0.8, rotY });
    muntH.push({ x, y, z: z + out * 0.8, rotY });
    for (const s of [-1, 1]) shutters.push({ x: x + s * 9.6, y, z: z + out * 0.5, rotY });
  };
  const y1 = foundH + storyH * 0.5;
  const y2 = foundH + storyH * 1.5;
  for (const x of [-60, -42, 42, 60]) addWindow(x, y1, front + 0.3, 0, x < 0);
  for (const x of [-60, -42, -18, 18, 42, 60]) addWindow(x, y2, front + 0.3, 0, x > 0 || x === -42);
  for (const x of [-45, 0, 45]) {
    addWindow(x, y1, bodyZ - bodyD / 2 - 0.3, Math.PI, x !== 0);
    addWindow(x, y2, bodyZ - bodyD / 2 - 0.3, Math.PI, x === 0);
  }
  addInstances(group, trimGeo, white, trims);
  addInstances(group, winGeo, lit, winsLit);
  addInstances(group, winGeo, dark, winsDark);
  addInstances(group, muntinV, white, muntV);
  addInstances(group, muntinH, white, muntH);
  addInstances(group, shutterGeo, shutter, shutters);

  // Side windows (no shutters)
  const sideSpots: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  for (const s of [-1, 1]) {
    for (const z of [bodyZ - 22, bodyZ + 22]) {
      for (const y of [y1, y2]) sideSpots.push({ x: s * (bodyW / 2 + 0.3), y, z, rotY: s * (Math.PI / 2) });
    }
  }
  addInstances(group, trimGeo, white, sideSpots);
  addInstances(group, winGeo, dark, sideSpots.map((s) => ({ ...s, x: s.x + Math.sign(s.x) * 0.3 })));

  // Boxwood hedges along the front foundation
  const hedge = new THREE.MeshStandardMaterial({ color: '#2f6b35', roughness: 0.9 });
  for (const s of [-1, 1]) addBox(group, new THREE.BoxGeometry(34, 7, 6), hedge, s * 56, 3.5, front + 5);
}

// ---------------------------------------------------------------------------
// Weber Hall
// ---------------------------------------------------------------------------

function weberSignTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = '800 112px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(30, 24, 20, 0.55)';
    ctx.fillText('WEBER HALL', w / 2 + 5, h / 2 + 6, w - 40);
    ctx.fillStyle = '#e7e2d8';
    ctx.fillText('WEBER HALL', w / 2, h / 2, w - 40);
  });
}

/** Three-story brick brutalist dorm, long side facing east onto Jackson St. */
export function addWeberHall(group: THREE.Group, b: Building, textures?: CityTexturePack): void {
  const W = b.w; // x, short side
  const D = b.h; // z, long side
  const groundH = 30;
  const floorH = 30;
  const topY = groundH + floorH * 2; // 90
  const fasciaH = 12;
  const brick = brickMaterial('#8f4a36', textures);
  const brickDark = brickMaterial('#6e3a2c', textures);
  const conc = concreteMaterial('#b9b3a8', textures);
  const { dark, lit } = glassMaterials();

  // Recessed ground floor behind heavy brick piers; upper floors and fascia sit over it
  const recess = 10;
  addBox(group, worldUvBox(W - recess * 2, groundH, D - recess * 2, 30), brickDark, 0, groundH / 2, 0, true);
  addBox(group, worldUvBox(W, floorH * 2, D, 30), brick, 0, groundH + floorH, 0, true);
  addBox(group, worldUvBox(W + 2, fasciaH, D + 2, 40), conc, 0, topY + fasciaH / 2, 0, true);
  addBox(group, worldUvBox(W + 1, 3, D + 1, 40), conc, 0, groundH + 1.5, 0);
  addBox(group, worldUvBox(W + 1, 2.4, D + 1, 40), conc, 0, groundH + floorH, 0);

  // Piers along both long sides and the ends
  const pierGeo = worldUvBox(9, groundH, 9, 30);
  const pierSpots: Array<{ x: number; y: number; z: number }> = [];
  for (let z = -D / 2 + 4.5; z <= D / 2 - 4.4; z += (D - 9) / 10) {
    for (const s of [-1, 1]) pierSpots.push({ x: s * (W / 2 - 4.5), y: groundH / 2, z });
  }
  addInstances(group, pierGeo, brick, pierSpots);

  // Ground floor glazing between piers (lounges and lobby)
  const gGlass: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  for (let i = 0; i < 10; i++) {
    const z = -D / 2 + 4.5 + ((i + 0.5) * (D - 9)) / 10;
    gGlass.push({ x: W / 2 - recess + 0.3, y: 14, z, rotY: Math.PI / 2 });
    gGlass.push({ x: -(W / 2 - recess + 0.3), y: 14, z, rotY: -Math.PI / 2 });
  }
  addInstances(group, new THREE.BoxGeometry(24, 18, 0.8), lit, gGlass);

  // Deep-set dorm room windows in projecting concrete frames, two floors
  const pitch = 19;
  const n = Math.floor((D - 60) / pitch);
  const frames: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const wLit: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  const wDark: Array<{ x: number; y: number; z: number; rotY?: number }> = [];
  for (let f = 0; f < 2; f++) {
    const y = groundH + floorH * f + floorH * 0.54;
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * pitch;
      for (const s of [-1, 1]) {
        const rotY = s * (Math.PI / 2);
        frames.push({ x: s * (W / 2 + 1.6), y, z, rotY });
        const isLit = (i * 7 + f * 3 + (s > 0 ? 1 : 0)) % 3 !== 0;
        (isLit ? wLit : wDark).push({ x: s * (W / 2 + 0.3), y, z, rotY });
      }
    }
  }
  // A frame is a hollow concrete surround: top, bottom and two cheeks
  const frameTop = new THREE.BoxGeometry(13, 2.6, 4);
  const frameCheek = new THREE.BoxGeometry(2.4, 20, 4);
  addInstances(group, frameTop, conc, frames.map((f) => ({ ...f, y: f.y + 10 })));
  addInstances(group, frameTop, conc, frames.map((f) => ({ ...f, y: f.y - 10 })));
  addInstances(
    group,
    frameCheek,
    conc,
    frames.flatMap((f) => {
      // Offset the cheeks along the wall (the wall runs along z)
      return [-1, 1].map((c) => ({ ...f, z: f.z + c * 5.3 }));
    }),
  );
  const winGeo = new THREE.BoxGeometry(8, 17, 0.8);
  addInstances(group, winGeo, lit, wLit);
  addInstances(group, winGeo, dark, wDark);

  // Windowless brick stair towers at both ends, rising past the fascia
  const towerW = 30;
  const towerD = 20;
  const towerH = topY + fasciaH + 14;
  for (const s of [-1, 1]) {
    const tz = s * (D / 2 - towerD / 2 + 2);
    addBox(group, worldUvBox(towerW, towerH, towerD, 30), brick, -W / 2 + towerW / 2 + 8, towerH / 2, tz, true);
    addBox(group, worldUvBox(towerW + 2, 4, towerD + 2, 40), conc, -W / 2 + towerW / 2 + 8, towerH + 2, tz);
    // Narrow vertical slot window up the tower
    addBox(group, new THREE.BoxGeometry(4, towerH - 30, 0.8), dark, -W / 2 + towerW / 2 + 8, towerH / 2 + 6, tz + s * (towerD / 2 + 0.3));
  }

  // Entry on Jackson St: heavy concrete canopy box with the name on its fascia
  const canW = 70;
  const canopyOut = 20;
  addBox(group, worldUvBox(canopyOut + recess, 10, canW, 40), conc, W / 2 - recess + (canopyOut + recess) / 2, groundH - 5, 0);
  for (const s of [-1, 1]) {
    addBox(group, worldUvBox(7, groundH - 10, 7, 30), conc, W / 2 + canopyOut - 4, (groundH - 10) / 2, s * (canW / 2 - 4));
  }
  const signMat = new THREE.MeshBasicMaterial({ map: weberSignTexture(), transparent: true, polygonOffset: true, polygonOffsetFactor: -1 });
  const eastSign = new THREE.Mesh(new THREE.PlaneGeometry(64, 10), signMat);
  eastSign.rotation.y = Math.PI / 2;
  eastSign.position.set(W / 2 + canopyOut + 0.3, groundH - 5, 0);
  group.add(eastSign);
  addBox(group, new THREE.BoxGeometry(1, 20, 34), new THREE.MeshStandardMaterial({ color: '#22303a', emissive: '#fde68a', emissiveIntensity: 0.06, roughness: 0.15, metalness: 0.6 }), W / 2 - recess + 0.2, 10, 0);
  // Big letters on the north tower, facing Irving Ave and the quad
  const northSign = new THREE.Mesh(new THREE.PlaneGeometry(30, 4.7), signMat);
  northSign.rotation.y = Math.PI;
  northSign.position.set(-W / 2 + towerW / 2 + 8, topY - 4, -(D / 2) - 2.4);
  group.add(northSign);
  // Same letters high on the Jackson St side
  const eastHigh = new THREE.Mesh(new THREE.PlaneGeometry(70, 11), signMat);
  eastHigh.rotation.y = Math.PI / 2;
  eastHigh.position.set(W / 2 + 1.4, topY + fasciaH / 2, 0);
  group.add(eastHigh);

  // Rooftop mechanical box
  const panel = new THREE.MeshStandardMaterial({ color: '#8a8f96', roughness: 0.6, metalness: 0.35 });
  addBox(group, new THREE.BoxGeometry(36, 10, 56), panel, -28, topY + fasciaH + 5, 128);
}

// ---------------------------------------------------------------------------
// Grounds
// ---------------------------------------------------------------------------

function campusSignTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.font = '700 122px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.fillText('FOX VALLEY CAMPUS', w / 2, h / 2 + 4, w - 90);
  });
}

function campusBannerTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 320, (ctx, w, h) => {
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 16, w, 16);
    ctx.font = '700 84px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('F', w / 2, h * 0.36);
    ctx.fillText('V', w / 2, h * 0.66);
  });
}

function triDeltYardSignTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e5c158';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    for (let i = 0; i < 3; i++) drawDelta(ctx, w / 2 + (i - 1) * 118, 128, 108, '#e5c158');
    ctx.font = '700 46px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('DELTA DELTA DELTA', w / 2, 250, w - 60);
  });
}

function flagTexture(): THREE.CanvasTexture {
  return canvasTexture(190, 100, (ctx, w, h) => {
    const stripe = h / 13;
    for (let i = 0; i < 13; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#b22234' : '#ffffff';
      ctx.fillRect(0, i * stripe, w, stripe + 0.5);
    }
    ctx.fillStyle = '#3c3b6e';
    ctx.fillRect(0, 0, w * 0.4, stripe * 7);
    ctx.fillStyle = '#ffffff';
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 6; c++) ctx.fillRect(6 + c * 12, 5 + r * 10, 3, 3);
    }
  });
}

function flatPlane(w: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rotY = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = rotY;
  m.position.set(x, y, z);
  m.receiveShadow = true;
  return m;
}

/** Quad lawn, walks, benches, lamps, flagpole and the campus and Tri Delt signs (world coords). */
export function buildFoxValleyCampusGrounds(textures: CityTexturePack): {
  group: THREE.Group;
  lawnMats: THREE.MeshStandardMaterial[];
} {
  const C = FOX_VALLEY_CAMPUS;
  const group = new THREE.Group();
  const grass = textures.grassMap.clone();
  grass.wrapS = THREE.RepeatWrapping;
  grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(6, 5);
  grass.needsUpdate = true;
  const lawnMat = new THREE.MeshStandardMaterial({ color: '#6aa65a', map: grass, roughness: 0.95 });
  const walkMat = new THREE.MeshStandardMaterial({ color: '#d6d0c4', map: textures.concreteMap, roughness: 0.85 });
  const stone = stoneMaterial('#e7dfcf', textures);
  const brick = brickMaterial('#b0634a', textures);
  const iron = new THREE.MeshStandardMaterial({ color: '#1f2326', roughness: 0.5, metalness: 0.6 });
  const wood = new THREE.MeshStandardMaterial({ color: '#8a5a34', roughness: 0.75 });
  const white = new THREE.MeshStandardMaterial({ color: '#f8f7f2', roughness: 0.55 });

  // Quad lawn
  const q = C.quad;
  group.add(flatPlane(q.w, q.h, lawnMat, q.x + q.w / 2, 0.32, q.y + q.h / 2));

  // Main walk from the hall doors to Irving Ave and the two diagonals crossing at the plaza
  const walkTop = C.hall.y + C.hall.h;
  group.add(flatPlane(22, 2461 - walkTop, walkMat, C.mainWalkX, 0.4, (walkTop + 2461) / 2));
  for (const s of [-1, 1]) {
    const dx = q.w;
    const dy = q.h;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    group.add(flatPlane(len, 14, walkMat, q.x + q.w / 2, 0.39, q.y + q.h / 2, s > 0 ? -ang : ang));
  }
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(C.plaza.r, 36), walkMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(C.plaza.x, 0.43, C.plaza.y);
  plaza.receiveShadow = true;
  group.add(plaza);
  const plazaRing = new THREE.Mesh(new THREE.RingGeometry(C.plaza.r - 2.4, C.plaza.r, 36), new THREE.MeshStandardMaterial({ color: '#a8a195', roughness: 0.8 }));
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.set(C.plaza.x, 0.45, C.plaza.y);
  group.add(plazaRing);

  // Flagpole in the plaza
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 70, 10), new THREE.MeshStandardMaterial({ color: '#d1d5db', metalness: 0.8, roughness: 0.25 }));
  pole.position.set(C.plaza.x, 35, C.plaza.y);
  group.add(pole);
  addBox(group, worldUvBox(10, 2.4, 10, 40), stone, C.plaza.x, 1.2, C.plaza.y);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(19, 10), new THREE.MeshStandardMaterial({ map: flagTexture(), side: THREE.DoubleSide, roughness: 0.8 }));
  flag.position.set(C.plaza.x + 10, 63, C.plaza.y);
  group.add(flag);

  // Benches: wooden slats on black iron legs, facing the way a sitter looks
  for (const bn of C.benches) {
    const bench = new THREE.Group();
    bench.position.set(bn.x, 0, bn.y);
    bench.rotation.y = -bn.angle;
    // Built facing +x: seat along z, backrest on -x
    addBox(bench, new THREE.BoxGeometry(6, 1.2, 28), wood, 0, 6.4, 0);
    addBox(bench, new THREE.BoxGeometry(1.2, 6, 28), wood, -3.2, 10.5, 0);
    for (const s of [-1, 1]) {
      addBox(bench, new THREE.BoxGeometry(6, 6, 1.2), iron, 0, 3, s * 12);
      addBox(bench, new THREE.BoxGeometry(1, 13, 1.2), iron, -3.4, 7, s * 12);
    }
    group.add(bench);
  }

  // Campus lamp posts along the walks
  const bannerMat = new THREE.MeshBasicMaterial({ map: campusBannerTexture(), side: THREE.DoubleSide });
  const lampGlobe = new THREE.MeshStandardMaterial({ color: '#fffbeb', emissive: '#fde68a', emissiveIntensity: 0.9, roughness: 0.3 });
  const lampSpots: Array<[number, number]> = [
    [C.mainWalkX - 18, 2236],
    [C.mainWalkX + 18, 2252],
    [C.mainWalkX - 18, 2346],
    [C.mainWalkX + 18, 2416],
    [q.x + 70, C.plaza.y - 14],
    [q.x + q.w - 70, C.plaza.y + 14],
  ];
  for (const [lx, lz] of lampSpots) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 26, 8), iron);
    post.position.set(lx, 13, lz);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(2.6, 12, 10), lampGlobe);
    globe.position.set(lx, 28, lz);
    group.add(post, globe);
    // Black and gold campus banner on each lamp post
    addBox(group, new THREE.BoxGeometry(6.5, 0.5, 0.5), iron, lx + 3.2, 23.5, lz);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 12), bannerMat);
    banner.position.set(lx + 3.6, 17.2, lz);
    group.add(banner);
  }

  // "FOX VALLEY CAMPUS" monument sign out front on Irving Ave, readable from both sides
  const s = C.sign;
  addBox(group, worldUvBox(s.w, 18, s.d, 30), brick, s.x, 9, s.y, true);
  addBox(group, worldUvBox(s.w + 4, 2.6, s.d + 3, 40), stone, s.x, 19.3, s.y);
  addBox(group, worldUvBox(s.w + 6, 2.2, s.d + 5, 40), stone, s.x, 1.1, s.y);
  const signMat = new THREE.MeshBasicMaterial({ map: campusSignTexture() });
  for (const side of [1, -1]) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(s.w - 8, 13), signMat);
    face.position.set(s.x, 10, s.y + side * (s.d / 2 + 0.25));
    if (side < 0) face.rotation.y = Math.PI;
    group.add(face);
  }
  // Planting bed in front of the sign
  const mulch = new THREE.MeshStandardMaterial({ color: '#4a3326', roughness: 1 });
  group.add(flatPlane(s.w + 10, 8, mulch, s.x, 0.46, s.y + s.d / 2 + 5));
  // School colors in the bed too: gold mums and black mondo grass
  const bloom = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.8 });
  const shrub = new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.9 });
  for (let i = 0; i < 7; i++) {
    const bx = s.x - s.w / 2 + 6 + i * ((s.w - 12) / 6);
    const sh = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 6), i % 2 === 0 ? bloom : shrub);
    sh.scale.y = 0.7;
    sh.position.set(bx, 2, s.y + s.d / 2 + 5);
    group.add(sh);
  }

  // Lawns north of the Tri Delt house (tree grove) and its front yard
  const t = C.triDelt;
  group.add(flatPlane(196, 222, lawnMat, 3888, 0.32, 1994 + 111));
  group.add(flatPlane(196, 2452 - (t.y + t.h), lawnMat, 3888, 0.32, (t.y + t.h + 2452) / 2));
  group.add(flatPlane(12, 2461 - (t.y + t.h), walkMat, t.x + t.w / 2, 0.4, (t.y + t.h + 2461) / 2));

  // Tri Delt letters sign on two white posts with a crossbar, in the front yard
  const ts = C.triDeltSign;
  for (const sx of [-18, 18]) addBox(group, new THREE.BoxGeometry(2.4, 30, 2.4), white, ts.x + sx, 15, ts.y);
  addBox(group, new THREE.BoxGeometry(42, 2, 2.6), white, ts.x, 29, ts.y);
  const tdMat = new THREE.MeshStandardMaterial({ map: triDeltYardSignTexture(), roughness: 0.6 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(32, 20, 1.2), [white, white, white, white, tdMat, tdMat]);
  board.position.set(ts.x, 17, ts.y);
  group.add(board);

  // Bike rack outside Weber Hall on Jackson St
  const wb = C.weber;
  const hoop = new THREE.TorusGeometry(3.4, 0.35, 6, 12, Math.PI);
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Mesh(hoop, iron);
    h.position.set(wb.x + wb.w + 34, 0.2, wb.y + wb.h / 2 + 52 + i * 7);
    h.rotation.y = Math.PI / 2;
    group.add(h);
  }

  return { group, lawnMats: [lawnMat] };
}

// ---------------------------------------------------------------------------
// Lecture hall interior (off-map room, see engine/LectureHall)
// ---------------------------------------------------------------------------

function lectureSlideTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 548, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, w, 132);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 132, w, 10);
    ctx.font = '700 64px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#facc15';
    ctx.fillText('FOX VALLEY CAMPUS', 54, 70, w - 100);
    ctx.font = '600 44px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = '#111827';
    ctx.fillText('Lecture 1: Welcome to class', 54, 206, w - 100);
    ctx.fillStyle = '#9ca3af';
    const bars = [620, 540, 700, 460];
    bars.forEach((bw, i) => {
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(74, 292 + i * 62, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(104, 282 + i * 62, bw, 20);
    });
  });
}

function lectureBannerTexture(text: string): THREE.CanvasTexture {
  return canvasTexture(1024, 128, (ctx, w, h) => {
    ctx.fillStyle = '#111111';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 8, w, 6);
    ctx.fillRect(0, h - 14, w, 6);
    ctx.font = '700 64px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2, w - 60);
  });
}

/** One loose piece of lecture hall furniture, base at y 0, front facing local +x. */
function buildLecturePropMesh(kind: LectureHallProp['kind'], textures?: CityTexturePack): THREE.Group {
  const g = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.6 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d4a017', metalness: 0.7, roughness: 0.3 });
  const wood = new THREE.MeshStandardMaterial({ color: '#7a4b2a', map: textures?.woodPlankMap, roughness: 0.55 });
  const steel = new THREE.MeshStandardMaterial({ color: '#9ca3af', metalness: 0.8, roughness: 0.3 });
  if (kind === 'lectern') {
    addBox(g, new THREE.BoxGeometry(14, 2, 18), black, 0, 1, 0);
    addBox(g, new THREE.BoxGeometry(10, 26, 16), wood, 0, 15, 0);
    const top = addBox(g, new THREE.BoxGeometry(14, 1.6, 20), wood, 0, 29, 0);
    top.rotation.z = -0.25;
    addBox(g, new THREE.BoxGeometry(0.6, 6, 6), gold, 5.4, 18, 0);
    addBox(g, new THREE.BoxGeometry(0.4, 1.2, 15), gold, 5.3, 25, 0);
  } else if (kind === 'chair') {
    addBox(g, new THREE.CylinderGeometry(4.5, 4.5, 0.8, 5), black, 0, 1, 0);
    addBox(g, new THREE.CylinderGeometry(0.5, 0.5, 6, 6), steel, 0, 4.5, 0);
    addBox(g, new THREE.BoxGeometry(9, 2, 9), black, 0, 8.5, 0);
    addBox(g, new THREE.BoxGeometry(1.6, 9, 8.5), black, -4.2, 14, 0);
    addBox(g, new THREE.BoxGeometry(1.7, 1, 8.6), gold, -4.2, 18.2, 0);
  } else if (kind === 'cart') {
    for (const sx of [-6, 6]) {
      for (const sz of [-4.5, 4.5]) {
        addBox(g, new THREE.BoxGeometry(0.8, 20, 0.8), black, sx, 11, sz);
        addBox(g, new THREE.SphereGeometry(1, 8, 6), black, sx, 1, sz);
      }
    }
    addBox(g, new THREE.BoxGeometry(14, 1, 11), black, 0, 6, 0);
    addBox(g, new THREE.BoxGeometry(14, 1, 11), black, 0, 20.5, 0);
    // Projector, lens toward the front (+x)
    addBox(g, new THREE.BoxGeometry(9, 3.5, 8), new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.5 }), 0, 23, 0);
    const lens = addBox(g, new THREE.CylinderGeometry(1.3, 1.3, 1.4, 12), new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#bfdbfe', emissiveIntensity: 0.8 }), 5, 23, 0);
    lens.rotation.z = Math.PI / 2;
    addBox(g, new THREE.BoxGeometry(6, 1, 4), new THREE.MeshStandardMaterial({ color: '#1f2937', emissive: '#60a5fa', emissiveIntensity: 0.3 }), -1, 8, 0);
  } else if (kind === 'trash') {
    addBox(g, new THREE.CylinderGeometry(4.8, 4.2, 12, 14), black, 0, 6, 0);
    addBox(g, new THREE.CylinderGeometry(4.9, 4.9, 1.2, 14), gold, 0, 9, 0);
  } else if (kind === 'plant') {
    addBox(g, new THREE.CylinderGeometry(5, 4, 8, 12), black, 0, 4, 0);
    addBox(g, new THREE.CylinderGeometry(5.1, 5.1, 1, 12), gold, 0, 7.4, 0);
    const leaf = new THREE.MeshStandardMaterial({ color: '#2f6b35', roughness: 0.8 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const m = addBox(g, new THREE.SphereGeometry(3.6, 8, 6), leaf, Math.cos(a) * 2.4, 13 + (i % 2) * 3, Math.sin(a) * 2.4);
      m.scale.y = 1.4;
    }
  } else {
    // Flip-chart easel with a black-and-gold pad
    for (const sz of [-5, 5]) {
      const leg = addBox(g, new THREE.BoxGeometry(0.8, 34, 0.8), black, -1, 17, sz);
      leg.rotation.x = sz > 0 ? -0.12 : 0.12;
    }
    const back = addBox(g, new THREE.BoxGeometry(0.8, 32, 0.8), black, -6, 16, 0);
    back.rotation.z = -0.25;
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 20, 15),
      [
        new THREE.MeshStandardMaterial({ map: lectureBannerTexture('OFFICE HOURS'), roughness: 0.7 }),
        black,
        black,
        black,
        black,
        black,
      ],
    );
    pad.position.set(0.2, 24, 0);
    pad.rotation.x = Math.PI / 2;
    pad.rotation.y = 0;
    g.add(pad);
  }
  return g;
}

/** Pit-style lecture hall with tiered black seats, a projector screen, lectern and loose furniture. */
export function buildLectureHallInterior(textures?: CityTexturePack): THREE.Group {
  const I = LECTURE_HALL_INTERIOR;
  const group = new THREE.Group();
  const W = I.maxX - I.minX;
  const cx = I.centerX;
  const H = I.ceilingY;

  const carpet = new THREE.MeshStandardMaterial({ color: '#25262b', roughness: 0.95 });
  const riser = new THREE.MeshStandardMaterial({ color: '#111111', roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: '#d4a017', metalness: 0.65, roughness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.55 });
  const seatMat = new THREE.MeshStandardMaterial({ color: '#16161a', roughness: 0.7 });
  const woodPanel = new THREE.MeshStandardMaterial({ color: '#8a5a34', map: tiled(textures?.woodPlankMap), roughness: 0.6 });
  const stageWood = new THREE.MeshStandardMaterial({ color: '#9a6a3e', map: tiled(textures?.woodPlankMap), roughness: 0.5 });
  const acoustic = new THREE.MeshStandardMaterial({ color: '#2d2f35', roughness: 0.95 });
  const ceilingMat = new THREE.MeshStandardMaterial({ color: '#1c1d21', roughness: 0.9, side: THREE.DoubleSide });

  // Stage (pit floor)
  const stage = new THREE.Mesh(new THREE.PlaneGeometry(W, I.stageMaxY - I.minY), stageWood);
  stage.rotation.x = -Math.PI / 2;
  stage.position.set(cx, 0.05, (I.minY + I.stageMaxY) / 2);
  stage.receiveShadow = true;
  group.add(stage);

  // Seating tiers stepping up to the back landing, each edged with a gold nosing
  for (let k = 0; k <= I.tiers; k++) {
    const y0 = I.stageMaxY + k * I.tierDepth;
    const top = I.tierRise * (k + 1);
    const depth = I.maxY - y0;
    addBox(group, new THREE.BoxGeometry(W, top, depth), k === I.tiers ? carpet : riser, cx, top / 2, y0 + depth / 2);
    const tread = new THREE.Mesh(new THREE.PlaneGeometry(W, k === I.tiers ? depth : I.tierDepth), carpet);
    tread.rotation.x = -Math.PI / 2;
    tread.position.set(cx, top + 0.05, y0 + (k === I.tiers ? depth : I.tierDepth) / 2);
    group.add(tread);
    addBox(group, new THREE.BoxGeometry(W, 1.2, 2), gold, cx, top - 0.4, y0 + 1);
  }

  // Rows of black seats with a desk counter in front of each row
  const seatSpots: Array<{ x: number; y: number; z: number }> = [];
  const backSpots: Array<{ x: number; y: number; z: number }> = [];
  const goldSpots: Array<{ x: number; y: number; z: number }> = [];
  for (let k = 0; k < I.tiers; k++) {
    const y0 = I.stageMaxY + k * I.tierDepth;
    const floorZ = I.tierRise * (k + 1);
    for (const b of I.seatBlocks) {
      const bw = b.maxX - b.minX;
      const bx = (b.minX + b.maxX) / 2;
      addBox(group, new THREE.BoxGeometry(bw, 1.6, 9), black, bx, floorZ + 12.5, y0 + 9);
      addBox(group, new THREE.BoxGeometry(bw, 12, 1.4), black, bx, floorZ + 6, y0 + 13);
      addBox(group, new THREE.BoxGeometry(bw, 0.6, 0.8), gold, bx, floorZ + 13.4, y0 + 4.7);
      const n = Math.floor(bw / 22);
      for (let i = 0; i < n; i++) {
        const sx = b.minX + (bw - (n - 1) * 22) / 2 + i * 22;
        seatSpots.push({ x: sx, y: floorZ + 7, z: y0 + 25 });
        backSpots.push({ x: sx, y: floorZ + 13, z: y0 + 31 });
        goldSpots.push({ x: sx, y: floorZ + 19.4, z: y0 + 31 });
      }
    }
  }
  addInstances(group, new THREE.BoxGeometry(16, 3, 11), seatMat, seatSpots);
  addInstances(group, new THREE.BoxGeometry(16, 14, 2.4), seatMat, backSpots);
  addInstances(group, new THREE.BoxGeometry(16.2, 1.2, 2.6), gold, goldSpots);

  // Walls: wood slats on the screen wall, dark acoustic panels elsewhere, a gold band all round
  const wallT = 4;
  addBox(group, new THREE.BoxGeometry(W + wallT * 2, H, wallT), woodPanel, cx, H / 2, I.minY - wallT / 2);
  addBox(group, new THREE.BoxGeometry(W + wallT * 2, H, wallT), acoustic, cx, H / 2, I.maxY + wallT / 2);
  for (const s of [-1, 1]) {
    addBox(group, new THREE.BoxGeometry(wallT, H, I.maxY - I.minY), acoustic, cx + s * (W / 2 + wallT / 2), H / 2, I.centerY);
    addBox(group, new THREE.BoxGeometry(1.2, 2.4, I.maxY - I.minY), gold, cx + s * (W / 2 - 0.6), 104, I.centerY);
  }
  addBox(group, new THREE.BoxGeometry(W, 2.4, 1.2), gold, cx, 104, I.maxY - 0.6);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, I.maxY - I.minY), ceilingMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(cx, H, I.centerY);
  group.add(ceiling);
  const panelMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff7e6', emissiveIntensity: 1 });
  const lightSpots: Array<{ x: number; y: number; z: number }> = [];
  for (let lx = I.minX + 60; lx < I.maxX; lx += 90) {
    for (let ly = I.minY + 50; ly < I.maxY; ly += 90) lightSpots.push({ x: lx, y: H - 0.5, z: ly });
  }
  const lightGeo = new THREE.BoxGeometry(30, 0.6, 30);
  addInstances(group, lightGeo, panelMat, lightSpots);
  const lamps: Array<[number, number, number, number]> = [
    [cx, 120, 8440, 320],
    [cx - 120, 130, 8620, 260],
    [cx + 120, 130, 8620, 260],
    [cx, 135, 8760, 220],
  ];
  for (const [lx, ly, lz, power] of lamps) {
    const l = new THREE.PointLight('#fff4e0', power, 380, 1.3);
    l.position.set(lx, ly, lz);
    group.add(l);
  }

  // Projector screen with today's slide, and a black-and-gold banner above it
  const scr = I.screen;
  addBox(group, new THREE.BoxGeometry(scr.width + 6, scr.height + 6, 1.4), black, scr.x, scr.bottomZ + scr.height / 2, I.minY + 0.8);
  const slideMat = new THREE.MeshBasicMaterial({ map: lectureSlideTexture() });
  const blankMat = new THREE.MeshBasicMaterial({ color: '#d4d4d8' });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(scr.width, scr.height), slideMat);
  screen.position.set(scr.x, scr.bottomZ + scr.height / 2, I.minY + 1.6);
  group.add(screen);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(150, 18.75), new THREE.MeshBasicMaterial({ map: lectureBannerTexture('FOX VALLEY CAMPUS') }));
  banner.position.set(scr.x, scr.bottomZ + scr.height + 14, I.minY + 1.2);
  group.add(banner);

  // Demo table on the stage (fixed), with a laptop
  const t = I.demoTable;
  addBox(group, new THREE.BoxGeometry(t.maxX - t.minX, 2, t.maxY - t.minY), black, (t.minX + t.maxX) / 2, 17, (t.minY + t.maxY) / 2);
  addBox(group, new THREE.BoxGeometry(t.maxX - t.minX - 2, 15, 2), woodPanel, (t.minX + t.maxX) / 2, 8, t.maxY - 1);
  addBox(group, new THREE.BoxGeometry(1.2, 15.4, 2.2), gold, t.minX + 2, 8, t.maxY - 1);
  addBox(group, new THREE.BoxGeometry(1.2, 15.4, 2.2), gold, t.maxX - 2, 8, t.maxY - 1);
  addBox(group, new THREE.BoxGeometry(12, 0.6, 8), new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.7, roughness: 0.3 }), (t.minX + t.maxX) / 2 + 20, 18.4, (t.minY + t.maxY) / 2);

  // Double doors and an exit sign at the back of the landing
  const doorMat = new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.5 });
  addBox(group, new THREE.BoxGeometry(44, 32, 1.2), doorMat, I.exitDoor.x, I.landingZ + 16, I.maxY - 0.6);
  addBox(group, new THREE.BoxGeometry(1, 30, 1.6), gold, I.exitDoor.x, I.landingZ + 16, I.maxY - 1);
  const exitSign = new THREE.Mesh(new THREE.BoxGeometry(14, 5, 1.2), new THREE.MeshStandardMaterial({ color: '#7f1d1d', emissive: '#ef4444', emissiveIntensity: 1.2 }));
  exitSign.position.set(I.exitDoor.x, I.landingZ + 40, I.maxY - 1.2);
  group.add(exitSign);

  // Projector beam from the cart to the screen while the cart stands
  const beamMat = new THREE.MeshBasicMaterial({ color: '#fff7d6', transparent: true, opacity: 0.07, depthWrite: false });
  const beam = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4, 1, true), beamMat);
  group.add(beam);

  // Loose furniture, moved every frame from the game state
  const propMeshes = new Map<string, { outer: THREE.Group; tilt: THREE.Group; inner: THREE.Group }>();
  for (const p of createLectureHallProps()) {
    const outer = new THREE.Group();
    const tiltG = new THREE.Group();
    const inner = buildLecturePropMesh(p.kind, textures);
    tiltG.add(inner);
    outer.add(tiltG);
    group.add(outer);
    propMeshes.set(p.id, { outer, tilt: tiltG, inner });
  }

  const beamFrom = new THREE.Vector3();
  const beamTo = new THREE.Vector3();
  const beamDir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  group.userData.lectureAnim = (props: LectureHallProp[]): void => {
    let projectorOn = false;
    for (const p of props) {
      const m = propMeshes.get(p.id);
      if (!m) continue;
      const sink = LECTURE_PROP_RADIUS[p.kind] * 0.85 * Math.sin(p.tilt);
      m.outer.position.set(p.x, p.z + sink, p.y);
      m.outer.rotation.y = -p.fallDir;
      m.tilt.rotation.z = -p.tilt;
      m.inner.rotation.y = -(p.angle - p.fallDir);
      if (p.kind === 'cart' && p.tilt < 0.15) {
        projectorOn = true;
        beamFrom.set(p.x + Math.cos(p.angle) * 6, p.z + 23, p.y + Math.sin(p.angle) * 6);
      }
    }
    screen.material = projectorOn ? slideMat : blankMat;
    beam.visible = projectorOn;
    if (projectorOn) {
      beamTo.set(scr.x, scr.bottomZ + scr.height / 2, I.minY + 2);
      beamDir.subVectors(beamFrom, beamTo);
      const len = beamDir.length();
      beam.position.copy(beamTo).addScaledVector(beamDir, 0.5);
      beam.scale.set(scr.width * 0.62, len, scr.height * 0.62);
      beam.quaternion.setFromUnitVectors(up, beamDir.normalize());
    }
  };
  return group;
}
