/**
 * BeachCityBuilders — San Bohr City's beach-town look, so it reads differently from brick Oshkosh.
 *
 * - `addBeachStuccoBuilding`: pastel stucco mid-rise that replaces San Bohr's old brick lofts.
 *   Two styles picked per lot:
 *     - Deco: white "eyebrow" sunshades over every window row, a tall pastel fin on one corner
 *       and wraparound balconies on the street side.
 *     - Mission: Spanish clay-tile coping, a tile-roofed corner tower and shuttered balconies.
 *   Both get a white parapet, striped storefront awnings at street level and a roof deck with
 *   beach umbrellas or a potted palm. Same footprint and height range as the loft it replaces,
 *   so the skyline, collisions and rooftop landings line up with the drawn building.
 * - `isSanBohrDistrict`: true for districts of San Bohr City (cityId `leonida_bay`), used to swap
 *   brick for stucco on shared builders (corner stores, gas stations) there only.
 *
 * Materials are shared per color across buildings (the city has dozens of these), which keeps
 * shader and material counts low on phones and tablets.
 */

import * as THREE from 'three';
import type { Building, DistrictId } from '../shared/types';

const SAN_BOHR_DISTRICTS: ReadonlySet<DistrictId> = new Set<DistrictId>([
  'palm_heights',
  'downtown_neon',
  'midtown_commercial',
  'ocean_strip',
  'marina_bay',
  'west_parkway',
]);

/** True when a district belongs to San Bohr City (not Oshkosh or Lambeau North). */
export function isSanBohrDistrict(district: DistrictId): boolean {
  return SAN_BOHR_DISTRICTS.has(district);
}

/** Pastel stucco bodies: coral, seafoam, sky, lemon, lavender, flamingo, sand, mint. */
export const BEACH_STUCCO_COLORS = [
  '#f7c1ab',
  '#a8e0d1',
  '#bcdcf2',
  '#f6e3a1',
  '#d8c9ef',
  '#f4b9cc',
  '#f3ece0',
  '#b8e6c6',
];
/** Deco accent for fins and awnings, paired by index with the body color so they always contrast. */
const BEACH_ACCENTS = ['#0f9e8e', '#f26d6d', '#f59e0b', '#2a9dd6', '#ef6aa0', '#14a3a3', '#e8875b', '#5b8def'];
const AWNING_STRIPES = ['#0ea5a4', '#f26d6d', '#3b9edb', '#f5a524', '#e85d9a'];
const TRIM = '#fbfaf5';
const CLAY_TILE = '#c4673f';

const matCache = new Map<string, THREE.Material>();
const geoCache = new Map<string, THREE.BufferGeometry>();

function cachedMat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = matCache.get(key);
  if (!m) {
    m = make();
    matCache.set(key, m);
  }
  return m as T;
}

function box(w: number, h: number, d: number): THREE.BufferGeometry {
  const key = `${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}`;
  let g = geoCache.get(key);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    geoCache.set(key, g);
  }
  return g;
}

let plasterTexture: THREE.CanvasTexture | null = null;

/**
 * Smooth, softly mottled painted plaster (near-white, tinted by each material's color).
 * The city's shared stucco texture has a regular dash pattern that reads as brick coursing
 * once stretched over a whole facade, so beach buildings use this instead. Built once, 128px.
 */
export function getBeachPlasterTexture(): THREE.CanvasTexture {
  if (plasterTexture) return plasterTexture;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f2f2f2';
  ctx.fillRect(0, 0, S, S);
  let seed = 917;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 260; i++) {
    const x = rand() * S;
    const y = rand() * S;
    const r = 4 + rand() * 18;
    const light = rand() < 0.5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, light ? 'rgba(255,255,255,0.07)' : 'rgba(150,140,125,0.04)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  plasterTexture = new THREE.CanvasTexture(c);
  plasterTexture.colorSpace = THREE.SRGBColorSpace;
  return plasterTexture;
}

function stuccoMat(color: string): THREE.MeshStandardMaterial {
  return cachedMat(`stucco|${color}`, () => {
    return new THREE.MeshStandardMaterial({
      color,
      map: getBeachPlasterTexture(),
      roughness: 0.88,
    });
  });
}

function flatMat(color: string, roughness = 0.6, metalness = 0): THREE.MeshStandardMaterial {
  return cachedMat(`flat|${color}|${roughness}|${metalness}`, () => {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
  });
}

/**
 * Dark window glass, dark enough that the city's night lighting lights about half of these
 * panes after dark. By day they read as clear glass rather than the brown of lit panes.
 */
function glassMat(): THREE.MeshStandardMaterial {
  return cachedMat(
    'glass|dark',
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1f3c55',
        roughness: 0.14,
        metalness: 0.45,
        envMapIntensity: 1.4,
      }),
  );
}

function add(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  shadow = false,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (shadow) {
    m.castShadow = true;
    m.receiveShadow = true;
  }
  group.add(m);
  return m;
}

/** Small potted palm for a roof deck: trunk, a clay pot and five drooping fronds. */
function addRooftopPalm(group: THREE.Group, x: number, y: number, z: number, seed: number): void {
  const pot = cachedMat('palm|pot', () => new THREE.MeshStandardMaterial({ color: CLAY_TILE, roughness: 0.8 }));
  const trunkMat = cachedMat('palm|trunk', () => new THREE.MeshStandardMaterial({ color: '#8a6a4b', roughness: 0.9 }));
  const frondMat = cachedMat(
    'palm|frond',
    () => new THREE.MeshStandardMaterial({ color: '#2f8f4e', roughness: 0.75, side: THREE.DoubleSide }),
  );
  let potGeo = geoCache.get('palm|pot');
  if (!potGeo) {
    potGeo = new THREE.CylinderGeometry(4.2, 3.2, 5, 8);
    geoCache.set('palm|pot', potGeo);
  }
  let trunkGeo = geoCache.get('palm|trunk');
  if (!trunkGeo) {
    trunkGeo = new THREE.CylinderGeometry(0.9, 1.4, 22, 6);
    geoCache.set('palm|trunk', trunkGeo);
  }
  add(group, potGeo, pot, x, y + 2.5, z);
  const trunk = add(group, trunkGeo, trunkMat, x, y + 15, z);
  trunk.rotation.z = 0.08;
  const frondGeo = box(13, 0.4, 3.4);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + seed;
    const f = new THREE.Mesh(frondGeo, frondMat);
    f.position.set(x + Math.cos(a) * 6 + 1.6, y + 25, z + Math.sin(a) * 6);
    f.rotation.y = -a;
    f.rotation.z = -0.38;
    group.add(f);
  }
}

/** Beach umbrella: pole and a striped-looking low cone canopy. */
function addUmbrella(group: THREE.Group, x: number, y: number, z: number, color: string): void {
  let poleGeo = geoCache.get('umb|pole');
  if (!poleGeo) {
    poleGeo = new THREE.CylinderGeometry(0.4, 0.4, 11, 5);
    geoCache.set('umb|pole', poleGeo);
  }
  let canopyGeo = geoCache.get('umb|canopy');
  if (!canopyGeo) {
    canopyGeo = new THREE.ConeGeometry(8, 3.2, 8, 1, true);
    geoCache.set('umb|canopy', canopyGeo);
  }
  const canopyMat = cachedMat(
    `umb|${color}`,
    () => new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide }),
  );
  add(group, poleGeo, flatMat(TRIM, 0.5), x, y + 5.5, z);
  add(group, canopyGeo, canopyMat, x, y + 11.4, z);
}

/**
 * Pastel stucco beach-town mid-rise for San Bohr City. `group` is centered on the lot.
 * Adds everything to `group` and returns the height of the main roof.
 */
export function addBeachStuccoBuilding(
  group: THREE.Group,
  b: Building,
  variantIndex: number,
): number {
  // Same height range as the brick loft it replaces, so the skyline and roofs stay put.
  const bodyH = Math.max(58, Math.min(130, b.height * 1.25));
  const pick = Math.abs(variantIndex * 7 + Math.round(b.x * 0.37) + Math.round(b.y * 0.11));
  const colorIdx = pick % BEACH_STUCCO_COLORS.length;
  const body = stuccoMat(BEACH_STUCCO_COLORS[colorIdx]);
  const accentColor = BEACH_ACCENTS[colorIdx];
  const accent = stuccoMat(accentColor);
  const trim = flatMat(TRIM, 0.55);
  const clay = flatMat(CLAY_TILE, 0.78);
  const dark = glassMat();
  const mission = pick % 2 === 1;

  const W = b.w * 0.94;
  const D = b.h * 0.94;

  // Body, roof (pale cool roof for deco, clay-tile terrace for mission) and white plinth
  add(group, box(W, bodyH, D), body, 0, bodyH / 2, 0, true);
  add(group, box(W - 2, 0.4, D - 2), mission ? clay : flatMat('#ebe6dc', 0.9), 0, bodyH + 0.2, 0);
  add(group, box(W + 1.6, 3.2, D + 1.6), trim, 0, 1.6, 0);

  // Parapet ring around the roof: white coping (deco) or clay-tile coping over white (mission)
  const copeH = 4;
  const copeT = 2.6;
  add(group, box(W + 2.4, copeH, copeT), trim, 0, bodyH + copeH / 2, D / 2 - copeT / 2 + 1.2);
  add(group, box(W + 2.4, copeH, copeT), trim, 0, bodyH + copeH / 2, -D / 2 + copeT / 2 - 1.2);
  add(group, box(copeT, copeH, D + 2.4), trim, W / 2 - copeT / 2 + 1.2, bodyH + copeH / 2, 0);
  add(group, box(copeT, copeH, D + 2.4), trim, -W / 2 + copeT / 2 - 1.2, bodyH + copeH / 2, 0);
  if (mission) {
    // Clay-tile cap overhanging the parapet edge
    add(group, box(W + 4.4, 1.4, 4.2), clay, 0, bodyH + copeH + 0.5, D / 2 + 1);
    add(group, box(W + 4.4, 1.4, 4.2), clay, 0, bodyH + copeH + 0.5, -D / 2 - 1);
    add(group, box(4.2, 1.4, D + 4.4), clay, W / 2 + 1, bodyH + copeH + 0.5, 0);
    add(group, box(4.2, 1.4, D + 4.4), clay, -W / 2 - 1, bodyH + copeH + 0.5, 0);
  }

  // Street-level storefronts with striped awnings on the north and south faces
  const shopH = 15;
  const bays = Math.max(2, Math.min(6, Math.floor(W / 34)));
  const bayW = W / bays;
  const shopGlassGeo = box(bayW * 0.72, 10.5, 1.2);
  const stripeW = (bayW * 0.8) / 4;
  const awnGeo = box(stripeW, 0.7, 9);
  for (const s of [-1, 1]) {
    for (let i = 0; i < bays; i++) {
      const ox = -W / 2 + bayW * (i + 0.5);
      add(group, shopGlassGeo, dark, ox, 7.4, s * (D / 2 + 0.4));
      // Four alternating stripes per awning, sloped out over the sidewalk
      const stripeColor = AWNING_STRIPES[(i + pick) % AWNING_STRIPES.length];
      for (let k = 0; k < 4; k++) {
        const aw = new THREE.Mesh(awnGeo, k % 2 === 0 ? flatMat(stripeColor, 0.8) : trim);
        aw.position.set(ox - bayW * 0.4 + stripeW * (k + 0.5), shopH - 1.6, s * (D / 2 + 4.6));
        aw.rotation.x = s * 0.32;
        group.add(aw);
      }
    }
  }
  // Belt between the shops and the floors above
  add(group, box(W + 2.4, 1.6, D + 2.4), mission ? clay : trim, 0, shopH + 2.2, 0);

  // Upper floors: punched windows with a sill each (mission) or one long eyebrow per row (deco)
  const floorH = 19;
  const floors = Math.max(2, Math.floor((bodyH - shopH - 8) / floorH));
  const colsZ = Math.max(2, Math.floor((W * 0.8) / 24));
  const colsX = Math.max(2, Math.floor((D * 0.8) / 24));
  const winGeoZ = box(12.5, 10, 1.3);
  const winGeoX = box(1.3, 10, 12.5);
  // White window surrounds sit just behind the glass so a frame shows round every pane
  const frameGeoZ = box(15.3, 12.8, 0.8);
  const frameGeoX = box(0.8, 12.8, 15.3);
  const browGeoZ = box(W * 0.9, 1, 4.2);
  const browGeoX = box(4.2, 1, D * 0.9);
  for (let fl = 0; fl < floors; fl++) {
    const wy = shopH + 12 + fl * floorH;
    for (const s of [-1, 1]) {
      for (let ci = 0; ci < colsZ; ci++) {
        const ox = ((ci + 0.5) / colsZ - 0.5) * W * 0.84;
        add(group, winGeoZ, dark, ox, wy, s * (D / 2 + 0.3));
        add(group, frameGeoZ, trim, ox, wy, s * (D / 2 + 0.2));
      }
      for (let ci = 0; ci < colsX; ci++) {
        const oz = ((ci + 0.5) / colsX - 0.5) * D * 0.84;
        add(group, winGeoX, dark, s * (W / 2 + 0.3), wy, oz);
        add(group, frameGeoX, trim, s * (W / 2 + 0.2), wy, oz);
      }
      if (!mission) {
        // Deco "eyebrow" sunshades run the width of every facade above each window row
        add(group, browGeoZ, trim, 0, wy + 6.4, s * (D / 2 + 2.1));
        add(group, browGeoX, trim, s * (W / 2 + 2.1), wy + 6.4, 0);
      }
    }
  }

  // Balconies on the south (street) face: wraparound slabs with white rails (deco),
  // or short shuttered balconies with accent-colored rails (mission)
  const balcW = mission ? Math.min(30, W * 0.3) : W * 0.46;
  const slabGeo = box(balcW, 1.4, 7.5);
  const railGeo = box(balcW, 4.2, 0.6);
  const railMat = mission ? accent : trim;
  for (let fl = 1; fl < floors; fl += mission ? 1 : 2) {
    const by = shopH + 4 + fl * floorH;
    const bx = mission ? ((fl % 2) * 2 - 1) * W * 0.22 : W * 0.2;
    add(group, slabGeo, trim, bx, by, D / 2 + 3.9);
    add(group, railGeo, railMat, bx, by + 2.8, D / 2 + 7.4);
  }

  // Corner feature
  if (mission) {
    // Tile-roofed corner tower (bell-tower style) rising one story above the parapet
    const tw = Math.min(30, W * 0.26);
    const td = Math.min(30, D * 0.26);
    const th = 22;
    const tx = -W / 2 + tw / 2;
    const tz = -D / 2 + td / 2;
    add(group, box(tw, th, td), body, tx, bodyH + th / 2, tz, true);
    add(group, box(tw * 0.5, 7, 1.2), dark, tx, bodyH + th * 0.55, tz + td / 2 + 0.2);
    let roofGeo = geoCache.get(`hip|${tw.toFixed(1)}|${td.toFixed(1)}`);
    if (!roofGeo) {
      roofGeo = new THREE.ConeGeometry(Math.hypot(tw, td) / 2 + 2, 12, 4, 1);
      roofGeo.rotateY(Math.PI / 4);
      roofGeo.scale(tw / Math.max(tw, td), 1, td / Math.max(tw, td));
      geoCache.set(`hip|${tw.toFixed(1)}|${td.toFixed(1)}`, roofGeo);
    }
    const roof = add(group, roofGeo, clay, tx, bodyH + th + 6, tz);
    roof.castShadow = true;
  } else {
    // Tall pastel fin on the street corner, rising above the roof line
    const finH = bodyH + 16;
    add(group, box(6, finH, 10), accent, W / 2 - 3, finH / 2, D / 2 - 5, true);
    add(group, box(7.2, 2.4, 11.2), trim, W / 2 - 3, finH + 1.2, D / 2 - 5);
  }

  // Roof deck: white deck tiles, then umbrellas or a potted palm
  if (!mission) add(group, box(W * 0.5, 0.6, D * 0.4), flatMat('#c9a77c', 0.85), W * 0.12, bodyH + 0.3, D * 0.18);
  if (pick % 3 === 0) {
    addRooftopPalm(group, W * 0.28, bodyH, D * 0.08, pick);
    addRooftopPalm(group, -W * 0.05, bodyH, D * 0.28, pick + 1.7);
  } else {
    addUmbrella(group, W * 0.02, bodyH, D * 0.14, AWNING_STRIPES[pick % AWNING_STRIPES.length]);
    addUmbrella(group, W * 0.26, bodyH, D * 0.24, AWNING_STRIPES[(pick + 2) % AWNING_STRIPES.length]);
  }
  return bodyH;
}
