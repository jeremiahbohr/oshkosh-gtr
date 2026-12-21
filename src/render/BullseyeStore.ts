/**
 * Bullseye Market fit-out: stocked shelving, cooler/freezer walls and the red
 * Target-style self-checkout bank.
 *
 * Phone budget: every shelf product in the store (several thousand) is baked into ONE
 * merged mesh that samples ONE canvas atlas, all cooler doors share a second atlas in
 * one more mesh, and the shelving steel / red endcaps / price strips are merged too.
 * No new lights are added; screens and signs glow with unlit materials.
 */
import * as THREE from 'three';
import {
  AISLE_CATEGORIES,
  type AisleCategory,
  DOOR_KINDS,
  type DoorKind,
  PRODUCT_DESIGNS,
  type ProductDesign,
  bullseyeLogo,
  circle,
  drawCoolerDoor,
  drawProductFace,
  drawSectionSign,
  label,
  rrect,
} from './BullseyeStoreArt';

// ---------------------------------------------------------------------------
// Geometry batching
// ---------------------------------------------------------------------------

class GeoBatch {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];
  private readonly v = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly nm = new THREE.Matrix3();

  add(geo: THREE.BufferGeometry, m: THREE.Matrix4): void {
    const p = geo.getAttribute('position');
    const nr = geo.getAttribute('normal');
    const t = geo.getAttribute('uv');
    const base = this.pos.length / 3;
    this.nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      this.v.fromBufferAttribute(p, i).applyMatrix4(m);
      this.n.fromBufferAttribute(nr, i).applyMatrix3(this.nm).normalize();
      this.pos.push(this.v.x, this.v.y, this.v.z);
      this.nor.push(this.n.x, this.n.y, this.n.z);
      this.uv.push(t.getX(i), t.getY(i));
    }
    const index = geo.getIndex();
    if (index) {
      for (let i = 0; i < index.count; i++) this.idx.push(base + index.getX(i));
    } else {
      for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    }
  }

  /** Adds `geo` translated/rotated/scaled in one call. */
  addAt(geo: THREE.BufferGeometry, x: number, y: number, z: number, rotY = 0, rotX = 0): void {
    tmpM.makeRotationFromEuler(tmpE.set(rotX, rotY, 0, 'YXZ'));
    tmpM.setPosition(x, y, z);
    this.add(geo, tmpM);
  }

  get empty(): boolean {
    return this.pos.length === 0;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const vcount = this.pos.length / 3;
    g.setIndex(vcount > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.idx = [];
    return g;
  }
}

const tmpM = new THREE.Matrix4();
const tmpE = new THREE.Euler();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Product atlas
// ---------------------------------------------------------------------------

interface UVRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}
interface UVPt {
  u: number;
  v: number;
}

interface Stockable {
  design: ProductDesign;
  geo: THREE.BufferGeometry;
}

const ATLAS_W = 2048;
const ATLAS_H = 1024;
const SLOT_W = 128;
const SLOT_H = 120;
const SLOT_COLS = 16;
const SWATCH_Y0 = 968;
const SWATCH = 8;

function remapFace(geo: THREE.BufferGeometry, start: number, count: number, r: UVRect): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = start; i < start + count; i++) {
    uv.setXY(i, r.u0 + uv.getX(i) * (r.u1 - r.u0), r.v0 + uv.getY(i) * (r.v1 - r.v0));
  }
}
function paintSwatch(geo: THREE.BufferGeometry, start: number, count: number, s: UVPt): void {
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = start; i < start + count; i++) uv.setXY(i, s.u, s.v);
}

const CYL_SEG = 8;

/**
 * Rebuilds an indexed geometry keeping only the triangles `keep` accepts and the vertices
 * they use. Shelf stock never shows its underside or back, so those faces are dropped.
 */
function compact(geo: THREE.BufferGeometry, keep: (tri: number) => boolean): THREE.BufferGeometry {
  const index = geo.getIndex()!;
  const remap = new Map<number, number>();
  const newIdx: number[] = [];
  const src = ['position', 'normal', 'uv'].map((n) => geo.getAttribute(n));
  const dst: number[][] = [[], [], []];
  for (let t = 0; t < index.count / 3; t++) {
    if (!keep(t)) continue;
    for (let k = 0; k < 3; k++) {
      const vi = index.getX(t * 3 + k);
      let ni = remap.get(vi);
      if (ni === undefined) {
        ni = remap.size;
        remap.set(vi, ni);
        src.forEach((a, ai) => {
          for (let c = 0; c < a.itemSize; c++) dst[ai].push(a.array[vi * a.itemSize + c]);
        });
      }
      newIdx.push(ni);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(dst[0], 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(dst[1], 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(dst[2], 2));
  out.setIndex(newIdx);
  geo.dispose();
  return out;
}

function cylinder(r: number, h: number, label: UVRect | null, sw: UVPt, rTop = r, seg = CYL_SEG): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, r, h, seg, 1, false);
  const torso = (seg + 1) * 2;
  if (label) remapFace(g, 0, torso, label);
  else paintSwatch(g, 0, torso, sw);
  paintSwatch(g, torso, g.getAttribute('uv').count - torso, sw);
  g.rotateY(Math.PI); // seam to the back, label middle faces +z
  // torso + top cap only (the bottom cap always sits on a shelf)
  const keepTris = seg * 2 + seg;
  return compact(g, (t) => t < keepTris);
}

function boxWithFront(w: number, h: number, d: number, front: UVRect | null, sw: UVPt): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (front) {
    remapFace(g, 16, 4, front);
    paintSwatch(g, 0, 16, sw);
    paintSwatch(g, 20, 4, sw);
  } else {
    paintSwatch(g, 0, 24, sw);
  }
  // drop the bottom (-y) and back (-z) faces: they sit on the shelf / face the spine
  return compact(g, (t) => {
    const face = Math.floor(t / 2);
    return face !== 3 && face !== 5;
  });
}

function mergeLocal(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const b = new GeoBatch();
  const id = new THREE.Matrix4();
  for (const p of parts) b.add(p, id);
  return b.build();
}

/** Draws every product design into one atlas and builds a ready-to-place geometry for each. */
class ProductAtlas {
  readonly texture: THREE.CanvasTexture;
  readonly byCategory = new Map<AisleCategory, Stockable[]>();
  private readonly ctx: CanvasRenderingContext2D;
  private slot = 0;
  private swatchIdx = 0;
  private readonly swatches = new Map<string, UVPt>();

  constructor() {
    const c = document.createElement('canvas');
    c.width = ATLAS_W;
    c.height = ATLAS_H;
    this.ctx = c.getContext('2d')!;
    this.ctx.clearRect(0, 0, ATLAS_W, ATLAS_H);
    for (const [cat, designs] of Object.entries(PRODUCT_DESIGNS) as Array<[AisleCategory, ProductDesign[]]>) {
      this.byCategory.set(
        cat,
        designs.map((d) => ({ design: d, geo: this.buildProduct(d) })),
      );
    }
    this.texture = new THREE.CanvasTexture(c);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  swatch(color: string): UVPt {
    const hit = this.swatches.get(color);
    if (hit) return hit;
    const i = this.swatchIdx++;
    const perRow = ATLAS_W / SWATCH;
    const x = (i % perRow) * SWATCH;
    const y = SWATCH_Y0 + Math.floor(i / perRow) * SWATCH;
    this.ctx.clearRect(x, y, SWATCH, SWATCH);
    this.ctx.fillStyle = color;
    this.ctx.fillRect(x, y, SWATCH, SWATCH);
    const uv = { u: (x + SWATCH / 2) / ATLAS_W, v: 1 - (y + SWATCH / 2) / ATLAS_H };
    this.swatches.set(color, uv);
    return uv;
  }

  /** Reserves an atlas slot sized to `aspect` (w/h); returns pixel rect + UVs. */
  private allocate(aspect: number): { x: number; y: number; w: number; h: number; uv: UVRect } {
    const i = this.slot++;
    const sx = (i % SLOT_COLS) * SLOT_W;
    const sy = Math.floor(i / SLOT_COLS) * SLOT_H;
    const maxW = SLOT_W - 8;
    const maxH = SLOT_H - 8;
    let w = maxW;
    let h = w / aspect;
    if (h > maxH) {
      h = maxH;
      w = h * aspect;
    }
    const x = sx + (SLOT_W - w) / 2;
    const y = sy + (SLOT_H - h) / 2;
    return {
      x,
      y,
      w,
      h,
      uv: { u0: x / ATLAS_W, u1: (x + w) / ATLAS_W, v0: 1 - (y + h) / ATLAS_H, v1: 1 - y / ATLAS_H },
    };
  }

  private buildProduct(d: ProductDesign): THREE.BufferGeometry {
    const g = this.ctx;
    const sideSw = this.swatch(d.side);
    const capSw = this.swatch(d.cap ?? d.side);
    if (d.shape === 'box' || d.shape === 'jug') {
      const bodyH = d.shape === 'jug' ? d.h * 0.86 : d.h;
      const a = this.allocate(d.w / bodyH);
      drawProductFace(g, d.look, a.x, a.y, a.w, a.h);
      const body = boxWithFront(d.w, bodyH, d.d, a.uv, sideSw);
      body.translate(0, bodyH / 2, 0);
      if (d.shape === 'box') return body;
      const r = Math.min(d.w, d.d) * 0.17;
      const cap = cylinder(r, d.h - bodyH, null, capSw, r, 6);
      cap.translate(d.w * 0.26, bodyH + (d.h - bodyH) / 2, 0);
      const handle = new THREE.BoxGeometry(d.w * 0.12, (d.h - bodyH) * 0.8, d.d * 0.5);
      paintSwatch(handle, 0, 24, sideSw);
      handle.translate(-d.w * 0.3, bodyH + (d.h - bodyH) * 0.4, 0);
      return mergeLocal([body, cap, handle]);
    }
    // Cylinders: cans/jars/tins and bottles
    const r = d.w / 2;
    const bodyH = d.shape === 'bottle' ? d.h * 0.72 : d.h;
    const a = this.allocate((Math.PI * d.w) / bodyH);
    // Wraparound label: band colours run all the way round, art sits on the front half
    g.fillStyle = d.look.bg;
    g.fillRect(a.x, a.y, a.w, a.h);
    if (d.look.band) {
      g.fillStyle = d.look.band[0];
      g.fillRect(a.x, a.y + a.h * d.look.band[1], a.w, a.h * (d.look.band[2] - d.look.band[1]));
    }
    drawProductFace(g, { ...d.look, sil: 'rect' }, a.x + a.w * 0.25, a.y, a.w * 0.5, a.h);
    const body = cylinder(r, bodyH, a.uv, sideSw);
    body.translate(0, bodyH / 2, 0);
    if (d.shape === 'can') return body;
    const shoulderH = d.h * 0.1;
    const shoulder = cylinder(r, shoulderH, null, sideSw, r * 0.42, 6);
    shoulder.translate(0, bodyH + shoulderH / 2, 0);
    const neckH = d.h - bodyH - shoulderH;
    const neck = cylinder(r * 0.36, neckH, null, capSw, r * 0.36, 6);
    neck.translate(0, bodyH + shoulderH + neckH / 2, 0);
    return mergeLocal([body, shoulder, neck]);
  }
}

// ---------------------------------------------------------------------------
// Stocking helpers
// ---------------------------------------------------------------------------

interface RunSpec {
  /** Start of the run on the front (lip) line. */
  x: number;
  z: number;
  /** Unit vector along the run. */
  ax: number;
  az: number;
  /** Unit vector from the lip toward the back of the shelf. */
  ix: number;
  iz: number;
  len: number;
  y: number;
  clearance: number;
  depth: number;
  preferBig: boolean;
}

function stockRun(batch: GeoBatch, rng: () => number, pool: Stockable[], spec: RunSpec): void {
  const fits = pool.filter((p) => p.design.h <= spec.clearance && p.design.d <= spec.depth);
  if (fits.length === 0) return;
  const big = fits.filter((p) => p.design.big);
  const small = fits.filter((p) => !p.design.big);
  const rotY = Math.atan2(-spec.ix, -spec.iz);
  let s = 0.5;
  let last: Stockable | null = null;
  while (s < spec.len - 1) {
    let src = spec.preferBig && big.length && rng() < 0.75 ? big : small.length ? small : fits;
    let item = src[Math.floor(rng() * src.length)];
    if (item === last && fits.length > 1) {
      src = fits;
      item = src[Math.floor(rng() * src.length)];
    }
    last = item;
    const d = item.design;
    const facings = d.w > 5 ? 1 + Math.floor(rng() * 2) : 2 + Math.floor(rng() * 3);
    const stackMax = Math.max(1, Math.min(d.stack ?? 1, Math.floor((spec.clearance + 0.05) / (d.h + 0.06))));
    for (let f = 0; f < facings; f++) {
      if (s + d.w > spec.len - 0.3) {
        s = spec.len;
        break;
      }
      const c = s + d.w / 2;
      // pull most items to the lip, leave the odd gap a shopper just grabbed from
      const back = rng() < 0.08 ? Math.min(1.5, spec.depth - d.d) : 0.05;
      const px = spec.x + spec.ax * c + spec.ix * (d.d / 2 + back);
      const pz = spec.z + spec.az * c + spec.iz * (d.d / 2 + back);
      const stack = rng() < 0.85 ? stackMax : 1;
      for (let k = 0; k < stack; k++) {
        batch.addAt(item.geo, px, spec.y + k * (d.h + 0.06), pz, rotY);
      }
      s += d.w + 0.16;
    }
    s += 0.5 + rng() * 0.5;
  }
}

function priceStripTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 16;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f8fafc';
  g.fillRect(0, 0, 128, 16);
  rrect(g, 6, 2, 34, 12, 2, '#ffffff');
  g.fillStyle = '#cc0000';
  g.fillRect(6, 2, 8, 12);
  g.fillStyle = '#111827';
  g.fillRect(17, 5, 18, 2);
  g.fillRect(17, 9, 12, 2);
  rrect(g, 70, 2, 34, 12, 2, '#fde047');
  g.fillStyle = '#111827';
  g.fillRect(74, 5, 22, 2);
  g.fillRect(74, 9, 14, 2);
  g.fillStyle = '#94a3b8';
  g.fillRect(0, 15, 128, 1);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------------------
// Public builder
// ---------------------------------------------------------------------------

export interface BullseyeStoreLayout {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  gondolaXs: readonly number[];
}

/** Gondola tip z-coordinates (north/south) and shelf geometry shared with the old layout. */
const G_MIN_Z = 6045;
const G_MAX_Z = 6275;
const G_LEN = G_MAX_Z - G_MIN_Z - 4; // 226 between endcaps
const G_MID_Z = (G_MIN_Z + G_MAX_Z) / 2;
const SPINE_H = 31;
const TIER_Y = [3.2, 10, 16.8, 23.6];
const PLANK_T = 0.8;
const OVERSTOCK: ReadonlySet<AisleCategory> = new Set(['Baby', 'Toys', 'Home', 'Kitchen', 'Tech', 'Pets', 'Beverages', 'Seasonal']);

export const CHECKOUT_BOUNDS = { minX: -2336, maxX: -2101, minY: 6312, maxY: 6338 } as const;

export function buildBullseyeStoreDetail(group: THREE.Group, L: BullseyeStoreLayout): void {
  const rng = mulberry32(20261221);
  const atlas = new ProductAtlas();
  const products = new GeoBatch();
  const steel = new GeoBatch();
  const red = new GeoBatch();
  const lips = new GeoBatch();
  const dealSigns = new GeoBatch();

  const steelMat = new THREE.MeshStandardMaterial({ color: '#d4d8de', metalness: 0.45, roughness: 0.5 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#cc0000', roughness: 0.45, metalness: 0.12 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#27272a', roughness: 0.5, metalness: 0.3 });
  const blackMat = new THREE.MeshStandardMaterial({ color: '#0a0a0a', roughness: 0.55 });

  const pool = (cat: AisleCategory): Stockable[] => atlas.byCategory.get(cat) ?? [];

  // ---------------- Shelving gondolas ----------------
  const spineGeo = new THREE.BoxGeometry(2.2, SPINE_H, G_LEN);
  const baseGeo = new THREE.BoxGeometry(14, 2.8, G_LEN + 2);
  const capGeo = new THREE.BoxGeometry(3.4, 0.6, G_LEN + 2);
  const plankGeo = new THREE.BoxGeometry(5.9, PLANK_T, G_LEN + 2);
  const lipGeo = new THREE.BoxGeometry(0.25, 1.15, G_LEN);
  {
    const uv = lipGeo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < 8; i++) uv.setX(i, uv.getX(i) * (G_LEN / 9));
  }
  const rodGeo = new THREE.CylinderGeometry(0.28, 0.28, G_LEN - 4, 6);
  rodGeo.rotateX(Math.PI / 2);
  const armGeo = new THREE.BoxGeometry(5.2, 0.5, 0.5);
  const ecBackGeo = new THREE.BoxGeometry(14.6, SPINE_H, 2.6);
  const ecSideGeo = new THREE.BoxGeometry(0.8, SPINE_H, 5.6);
  const ecBaseGeo = new THREE.BoxGeometry(14.6, 2.6, 5.6);
  const ecShelfGeo = new THREE.BoxGeometry(13.8, 0.7, 5.2);
  const ecSignGeo = new THREE.BoxGeometry(14.6, 3.6, 0.7);

  L.gondolaXs.forEach((gx, gi) => {
    steel.addAt(spineGeo, gx, SPINE_H / 2, G_MID_Z);
    steel.addAt(baseGeo, gx, 1.4, G_MID_Z);
    steel.addAt(capGeo, gx, SPINE_H + 0.3, G_MID_Z);

    for (const dir of [-1, 1] as const) {
      const cat = AISLE_CATEGORIES[dir < 0 ? gi : gi + 1] ?? 'Grocery';
      const apparel = cat === 'Apparel';
      TIER_Y.forEach((sy, tier) => {
        if (apparel && tier >= 2) return;
        steel.addAt(plankGeo, gx + dir * 4.05, sy, G_MID_Z);
        lips.addAt(lipGeo, gx + dir * 7.05, sy + 0.1, G_MID_Z, dir < 0 ? Math.PI : 0);
        const top = sy + PLANK_T / 2;
        const nextBottom = tier < 3 ? TIER_Y[tier + 1] - PLANK_T / 2 : SPINE_H + 0.5;
        stockRun(products, rng, pool(cat), {
          x: gx + dir * 6.9,
          z: G_MIN_Z + 2,
          ax: 0,
          az: 1,
          ix: -dir,
          iz: 0,
          len: G_LEN,
          y: top,
          clearance: Math.min(5.8, nextBottom - top - 0.15),
          depth: 5.5,
          preferBig: tier === 0,
        });
      });

      if (apparel) {
        // Face-out hanging rail of tees & hoodies in place of the upper two shelves
        const rodY = SPINE_H - 0.6;
        steel.addAt(rodGeo, gx + dir * 3.6, rodY, G_MID_Z);
        for (let z = G_MIN_Z + 6; z < G_MAX_Z - 4; z += 28) steel.addAt(armGeo, gx + dir * 3.6, rodY, z);
        const shirts = pool('Hanging');
        let k = Math.floor(rng() * shirts.length);
        for (let z = G_MIN_Z + 6.5; z < G_MAX_Z - 6; z += 8.2) {
          const item = shirts[k++ % shirts.length];
          for (let layer = 0; layer < 3; layer++) {
            const px = gx + dir * (5.4 - layer * 0.55);
            products.addAt(item.geo, px, rodY + 0.55 - item.design.h, z + layer * 0.12, dir > 0 ? Math.PI / 2 : -Math.PI / 2);
          }
        }
      }
    }

    // Overstock boxes on top of the gondola, each side showing its own aisle's goods
    for (const dir of [-1, 1] as const) {
      const topCat = AISLE_CATEGORIES[dir < 0 ? gi : gi + 1] ?? 'Home';
      const big = OVERSTOCK.has(topCat) ? pool(topCat).filter((p) => p.design.big && p.design.d <= 3.6) : [];
      if (big.length) {
        {
          stockRun(products, rng, big, {
            x: gx + dir * 3.5,
            z: G_MIN_Z + 4,
            ax: 0,
            az: 1,
            ix: -dir,
            iz: 0,
            len: G_LEN - 4,
            y: SPINE_H + 0.6,
            clearance: 5.6,
            depth: 3.6,
            preferBig: false,
          });
        }
      }
    }

    // Red endcaps stocked with that side's goods (north = west face, south = east face)
    for (const end of [-1, 1] as const) {
      const ez = end < 0 ? G_MIN_Z : G_MAX_Z;
      const cat = AISLE_CATEGORIES[end < 0 ? gi : gi + 1] ?? 'Grocery';
      const pool2 = pool(cat === 'Apparel' ? 'Apparel' : cat);
      red.addAt(ecBackGeo, gx, SPINE_H / 2, ez - end * 1.0);
      for (const sx of [-7.3, 7.3]) red.addAt(ecSideGeo, gx + sx, SPINE_H / 2, ez + end * 3.4);
      red.addAt(ecBaseGeo, gx, 1.3, ez + end * 3.4);
      dealSigns.addAt(ecSignGeo, gx, SPINE_H + 2.4, ez + end * 0.7, end < 0 ? Math.PI : 0);
      const shelves = [2.6, 11.2, 19.8];
      shelves.forEach((sy, i) => {
        if (i > 0) steel.addAt(ecShelfGeo, gx, sy - 0.35, ez + end * 3.4);
        stockRun(products, rng, pool2, {
          x: gx - end * 6.6,
          z: ez + end * 6.0,
          ax: end,
          az: 0,
          ix: 0,
          iz: -end,
          len: 13.2,
          y: sy,
          clearance: Math.min(5.8, (shelves[i + 1] ?? SPINE_H) - sy - 0.9),
          depth: 4.6,
          preferBig: i === 0,
        });
      });
    }
  });

  // ---------------- Cooler & freezer walls ----------------
  const doorAtlas = canvasTex(2048, 256, (g) => {
    DOOR_KINDS.forEach((k, i) => drawCoolerDoor(g, k, i * 128));
  });
  const doors = new GeoBatch();
  const caseBatch = new GeoBatch();
  const ledBatch = new GeoBatch();
  const DOOR_W = 12.4;
  const DOOR_H = 30;
  const CASE_D = 8.6;
  const doorGeos = new Map<DoorKind, THREE.BufferGeometry>();
  DOOR_KINDS.forEach((k, i) => {
    const geo = new THREE.PlaneGeometry(DOOR_W - 0.1, DOOR_H);
    remapFace(geo, 0, 4, { u0: (i * 128 + 1) / 2048, u1: ((i + 1) * 128 - 1) / 2048, v0: 0, v1: 1 });
    doorGeos.set(k, geo);
  });

  interface CoolerRun {
    /** Wall-side start point and run direction; doors face `face` (rotation of +z). */
    x: number;
    z: number;
    ax: number;
    az: number;
    nx: number;
    nz: number;
    kinds: Array<[DoorKind, number]>;
    signs: Array<[string, number]>;
  }
  const signMeshes: THREE.Mesh[] = [];
  const addRun = (run: CoolerRun): void => {
    const count = run.kinds.reduce((a, [, n]) => a + n, 0);
    const len = count * DOOR_W;
    const rotY = Math.atan2(run.nx, run.nz);
    const cx = run.x + run.ax * len / 2;
    const cz = run.z + run.az * len / 2;
    // dark case, kick plate & LED header
    const caseGeo = new THREE.BoxGeometry(len, 36, CASE_D);
    caseBatch.addAt(caseGeo, cx + run.nx * CASE_D / 2, 18, cz + run.nz * CASE_D / 2, rotY);
    const ledGeo = new THREE.BoxGeometry(len, 1.0, 0.4);
    ledBatch.addAt(ledGeo, cx + run.nx * (CASE_D + 0.2), 33.6, cz + run.nz * (CASE_D + 0.2), rotY);
    let i = 0;
    for (const [kind, n] of run.kinds) {
      for (let k = 0; k < n; k++, i++) {
        const t = (i + 0.5) * DOOR_W;
        doors.addAt(
          doorGeos.get(kind)!,
          run.x + run.ax * t + run.nx * (CASE_D + 0.12),
          2 + DOOR_H / 2,
          run.z + run.az * t + run.nz * (CASE_D + 0.12),
          rotY,
        );
      }
    }
    for (const [text, at] of run.signs) {
      const tex = canvasTex(512, 96, (g) => drawSectionSign(g, text, 512, 96));
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(80, 15), new THREE.MeshBasicMaterial({ map: tex }));
      const t = at * len;
      sign.position.set(run.x + run.ax * t + run.nx * 1.2, 48, run.z + run.az * t + run.nz * 1.2);
      sign.rotation.y = rotY;
      signMeshes.push(sign);
    }
  };

  // North (back) wall: freezers, ice cream & Wisconsin beer cave
  addRun({
    x: L.minX + 2,
    z: L.minY,
    ax: 1,
    az: 0,
    nx: 0,
    nz: 1,
    kinds: [
      ['pizza', 8],
      ['meals', 8],
      ['veggies', 8],
      ['icecream', 12],
      ['beer', 12],
    ],
    signs: [
      ['FROZEN FOODS', 0.25],
      ['ICE CREAM', 0.625],
      ['BEER & WINE', 0.875],
    ],
  });
  // West wall (aisle 1, grocery side): dairy
  addRun({
    x: L.minX,
    z: L.minY + CASE_D + 1.0,
    ax: 0,
    az: 1,
    nx: 1,
    nz: 0,
    kinds: [
      ['milk', 8],
      ['eggs', 5],
      ['yogurt', 6],
      ['cheese', 6],
    ],
    signs: [
      ['DAIRY', 0.3],
      ['MILK & EGGS', 0.75],
    ],
  });
  // East wall (aisle 12, beverages): cold drinks
  addRun({
    x: L.maxX,
    z: L.minY + CASE_D + 1.0,
    ax: 0,
    az: 1,
    nx: -1,
    nz: 0,
    kinds: [
      ['soda', 8],
      ['water', 6],
      ['sports', 6],
      ['juice', 5],
    ],
    signs: [
      ['COLD DRINKS', 0.3],
      ['WATER & JUICE', 0.75],
    ],
  });

  // ---------------- Red self-checkout bank ----------------
  buildCheckout(group, products, atlas, doorGeos, doors, caseBatch, ledBatch, rng, { steelMat, redMat, darkMat, blackMat });

  // ---------------- Finalise merged meshes ----------------
  const productMat = new THREE.MeshStandardMaterial({
    map: atlas.texture,
    alphaTest: 0.5,
    roughness: 0.55,
    metalness: 0.02,
  });
  const lipMat = new THREE.MeshStandardMaterial({ map: priceStripTexture(), roughness: 0.6 });
  const dealTex = canvasTex(256, 64, (g) => {
    g.fillStyle = '#cc0000';
    g.fillRect(0, 0, 256, 64);
    bullseyeLogo(g, 34, 32, 20, '#ffffff', '#cc0000');
    label(g, 'TOP DEALS', 146, 34, 170, 34, '#ffffff');
  });
  const doorMat = new THREE.MeshStandardMaterial({
    map: doorAtlas,
    emissiveMap: doorAtlas,
    emissive: '#ffffff',
    emissiveIntensity: 0.16,
    roughness: 0.35,
    metalness: 0.1,
  });
  const caseMat = new THREE.MeshStandardMaterial({ color: '#1f1f23', roughness: 0.55, metalness: 0.35 });
  const ledMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

  const meshes: Array<[GeoBatch, THREE.Material]> = [
    [products, productMat],
    [steel, steelMat],
    [red, redMat],
    [lips, lipMat],
    [dealSigns, new THREE.MeshBasicMaterial({ map: dealTex })],
    [doors, doorMat],
    [caseBatch, caseMat],
    [ledBatch, ledMat],
  ];
  for (const [b, mat] of meshes) {
    if (b.empty) continue;
    const mesh = new THREE.Mesh(b.build(), mat);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    group.add(mesh);
  }
  for (const s of signMeshes) group.add(s);
}

// ---------------------------------------------------------------------------
// Self-checkout
// ---------------------------------------------------------------------------

interface CheckoutMats {
  steelMat: THREE.MeshStandardMaterial;
  redMat: THREE.MeshStandardMaterial;
  darkMat: THREE.MeshStandardMaterial;
  blackMat: THREE.MeshStandardMaterial;
}

function buildCheckout(
  group: THREE.Group,
  products: GeoBatch,
  atlas: ProductAtlas,
  doorGeos: Map<DoorKind, THREE.BufferGeometry>,
  doors: GeoBatch,
  caseBatch: GeoBatch,
  ledBatch: GeoBatch,
  rng: () => number,
  m: CheckoutMats,
): void {
  const B = CHECKOUT_BOUNDS;
  const wallZ = B.minY + 4; // 6316
  const front = wallZ + 1.5;
  const wallH = 48;

  const wallTex = canvasTex(256, 512, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 512);
    grd.addColorStop(0, '#d90000');
    grd.addColorStop(1, '#b30000');
    g.fillStyle = grd;
    g.fillRect(0, 0, 256, 512);
    // pegboard lower third
    g.fillStyle = '#c20000';
    g.fillRect(0, 330, 256, 182);
    for (let y = 338; y < 512; y += 12) {
      for (let x = 8; x < 256; x += 12) circle(g, x, y, 2.2, '#5f0000');
    }
    g.fillStyle = '#8f0000';
    g.fillRect(0, 326, 256, 4);
    // panel seams
    g.fillStyle = '#7f0000';
    g.fillRect(0, 0, 3, 512);
    g.fillRect(253, 0, 3, 512);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(3, 0, 4, 512);
  });
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.5, metalness: 0.15 });
  const panelW = (B.maxX - B.minX) / 6;
  for (let i = 0; i < 6; i++) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, wallH, 3), [m.redMat, m.redMat, m.redMat, m.redMat, wallMat, wallMat]);
    panel.position.set(B.minX + panelW * (i + 0.5), wallH / 2, wallZ);
    group.add(panel);
  }

  // --- textures ---
  const kioskFront = new THREE.MeshStandardMaterial({
    roughness: 0.45,
    metalness: 0.12,
    map: canvasTex(256, 256, (g) => {
      g.fillStyle = '#d10000';
      g.fillRect(0, 0, 256, 256);
      rrect(g, 26, 20, 204, 96, 14, '#3f3f46');
      rrect(g, 40, 34, 176, 68, 10, '#27272a');
      rrect(g, 58, 52, 70, 12, 6, '#09090b');
      rrect(g, 150, 46, 50, 36, 8, '#18181b');
      g.fillStyle = '#a1a1aa';
      g.fillRect(58, 78, 70, 4);
      g.strokeStyle = '#990000';
      g.lineWidth = 5;
      g.beginPath();
      g.roundRect(70, 132, 116, 102, 40);
      g.stroke();
      circle(g, 128, 150, 5, '#7f0000');
      g.fillStyle = '#a1a1aa';
      g.fillRect(0, 240, 256, 16);
    }),
  });
  const screenMat = new THREE.MeshBasicMaterial({
    map: canvasTex(256, 176, (g) => {
      g.fillStyle = '#f8fafc';
      g.fillRect(0, 0, 256, 176);
      bullseyeLogo(g, 128, 74, 40, '#cc0000', '#f8fafc');
      label(g, 'Scan your first item', 128, 138, 220, 20, '#334155', undefined, 700);
      g.fillStyle = '#cc0000';
      g.fillRect(0, 160, 256, 16);
    }),
  });
  const terminalMat = new THREE.MeshBasicMaterial({
    map: canvasTex(64, 96, (g) => {
      g.fillStyle = '#27272a';
      g.fillRect(0, 0, 64, 96);
      rrect(g, 6, 6, 52, 34, 3, '#cbd5e1');
      label(g, 'TAP', 32, 23, 44, 13, '#1d4ed8');
      for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) rrect(g, 9 + c * 17, 46 + r * 11, 13, 8, 2, r === 3 && c === 2 ? '#16a34a' : '#52525b');
    }),
  });
  const scoSignMat = new THREE.MeshBasicMaterial({
    map: canvasTex(256, 96, (g) => {
      rrect(g, 0, 0, 256, 96, 6, '#1c1c1f');
      label(g, 'SELF\nCHECKOUT', 128, 46, 220, 34, '#f8fafc');
    }),
  });
  const greenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
  const monitorMat = new THREE.MeshBasicMaterial({
    map: canvasTex(96, 64, (g) => {
      const grd = g.createLinearGradient(0, 0, 0, 64);
      grd.addColorStop(0, '#64748b');
      grd.addColorStop(1, '#334155');
      g.fillStyle = grd;
      g.fillRect(0, 0, 96, 64);
      g.fillStyle = '#1e293b';
      g.fillRect(0, 44, 96, 20);
      circle(g, 40, 30, 7, '#0f172a');
      g.fillRect(34, 36, 12, 14);
      circle(g, 88, 8, 3, '#ef4444');
    }),
  });
  const bagMat = new THREE.MeshStandardMaterial({
    roughness: 0.8,
    map: canvasTex(128, 128, (g) => {
      g.fillStyle = '#f8fafc';
      g.fillRect(0, 0, 128, 128);
      bullseyeLogo(g, 64, 70, 40, '#cc0000', '#f8fafc');
      g.fillStyle = 'rgba(0,0,0,0.06)';
      g.fillRect(0, 0, 128, 10);
    }),
  });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.35, metalness: 0.2 });
  const giftHeaderMat = new THREE.MeshBasicMaterial({
    map: canvasTex(256, 56, (g) => {
      rrect(g, 0, 0, 256, 56, 8, '#ffffff');
      label(g, 'Gift Cards', 128, 30, 220, 32, '#cc0000', undefined, 800);
    }),
  });
  const giftRackMat = new THREE.MeshStandardMaterial({
    roughness: 0.5,
    map: canvasTex(256, 96, (g) => {
      g.fillStyle = '#cc0000';
      g.fillRect(0, 0, 256, 96);
      const cols = ['#f8fafc', '#facc15', '#16a34a', '#2563eb', '#111827', '#ec4899', '#f97316', '#a855f7'];
      for (let r = 0; r < 2; r++) {
        g.fillStyle = '#990000';
        g.fillRect(0, 44 + r * 46, 256, 4);
        for (let c = 0; c < 10; c++) {
          const x = 6 + c * 25;
          const y = 8 + r * 46;
          rrect(g, x, y, 20, 34, 2, cols[(c * 3 + r * 5) % cols.length]);
          rrect(g, x + 3, y + 18, 14, 10, 2, '#ffffff');
          circle(g, x + 10, y + 9, 4, (c + r) % 2 ? '#cc0000' : '#0f172a');
        }
      }
    }),
  });

  const box = (w: number, h: number, d: number, mat: THREE.Material | THREE.Material[], x: number, y: number, z: number, rx = 0): THREE.Mesh => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    group.add(mesh);
    return mesh;
  };
  const plane = (w: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0): void => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    group.add(mesh);
  };
  const cyl = (r: number, h: number, mat: THREE.Material, x: number, y: number, z: number, rz = 0): void => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rz;
    group.add(mesh);
  };

  // --- three red self-checkout stations ---
  const kioskXs = [-2297, -2234, -2171];
  const kz = front + 9.5;
  for (const kx of kioskXs) {
    box(15, 14, 11, [m.redMat, m.redMat, m.redMat, m.redMat, kioskFront, m.redMat], kx, 7, kz);
    box(15.4, 1.0, 11.4, m.steelMat, kx, 0.5, kz);
    box(15.8, 0.8, 11.8, m.steelMat, kx, 14.4, kz);
    box(7, 0.12, 5, glassMat, kx - 1, 14.86, kz + 1.6);
    box(15, 6, 3, m.redMat, kx, 17.8, kz - 4.2);
    // tilted touchscreen
    const scr = box(11.6, 8.6, 1.4, m.darkMat, kx - 1.6, 24.2, kz - 3.4, -0.22);
    const scrFace = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 7.4), screenMat);
    scrFace.position.set(0, 0.1, 0.72);
    scr.add(scrFace);
    // payment terminal + handheld scanner
    const term = box(3.6, 5, 2.2, m.darkMat, kx + 6.1, 19.4, kz - 1.4, -0.3);
    const termFace = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.6), terminalMat);
    termFace.position.set(0, 0, 1.12);
    term.add(termFace);
    box(1.0, 2.8, 1.1, m.blackMat, kx + 7.8, 16.4, kz + 2.2, 0.35);
    cyl(0.12, 5, m.blackMat, kx + 7.9, 12.6, kz + 3.6, 0.1);
    // bagging stand with Bullseye bags
    box(9, 13.2, 8, m.redMat, kx + 13.2, 6.6, kz - 0.5);
    box(11.6, 0.7, 10.6, m.steelMat, kx + 13.2, 13.55, kz - 0.2);
    cyl(0.22, 9, m.steelMat, kx + 9.2, 18.4, kz - 4.4);
    cyl(0.22, 9, m.steelMat, kx + 17.2, 18.4, kz - 4.4);
    cyl(0.2, 8, m.steelMat, kx + 13.2, 22.8, kz - 4.4, Math.PI / 2);
    box(4.6, 6.2, 3.4, bagMat, kx + 11, 17.1, kz - 1.8);
    box(4.6, 6.2, 3.4, bagMat, kx + 15.4, 17.1, kz - 2.4);
    // light pole: SELF CHECKOUT sign with green glow + camera monitor
    const px = kx - 6.6;
    const pz = kz - 5.0;
    cyl(0.45, 34, m.blackMat, px, 31, pz);
    box(12.4, 4.6, 1.6, [m.darkMat, m.darkMat, m.darkMat, m.darkMat, scoSignMat, scoSignMat], px, 46.8, pz);
    box(12.4, 0.45, 1.8, greenMat, px, 44.3, pz);
    box(5.4, 3.8, 0.9, m.redMat, px, 36.5, pz + 0.7);
    plane(4.6, 3.0, monitorMat, px, 36.5, pz + 1.16);
  }

  // --- snack end caps between and beside the stations ---
  const endcapXs = [-2322, -2259, -2196, -2133];
  const checkoutPool = atlas.byCategory.get('Checkout') ?? [];
  const snackPool = [...checkoutPool, ...(atlas.byCategory.get('Snacks') ?? [])];
  const hangPool = checkoutPool.filter((p) => p.design.d <= 1.0);
  for (const ex of endcapXs) {
    for (const sx of [-9.6, 9.6]) box(0.8, 32, 14, m.redMat, ex + sx, 16, front + 7);
    box(20, 3, 14, m.redMat, ex, 1.5, front + 7);
    const levels = [3, 9.9, 16.6];
    levels.forEach((ly, i) => {
      if (i > 0) box(18.4, 0.6, 12.6, m.steelMat, ex, ly - 0.3, front + 6.8);
      stockRun(products, rng, i === 0 ? checkoutPool : snackPool, {
        x: ex - 9,
        z: front + 13,
        ax: 1,
        az: 0,
        ix: 0,
        iz: -1,
        len: 18,
        y: ly,
        clearance: i < 2 ? levels[i + 1] - ly - 0.7 : 5.6,
        depth: 11,
        preferBig: false,
      });
    });
    // peg hooks of candy, jerky and gum above the shelves
    for (const hy of [24.2, 28.6]) {
      stockRun(products, rng, hangPool, {
        x: ex - 9,
        z: front + 2.2,
        ax: 1,
        az: 0,
        ix: 0,
        iz: -1,
        len: 18,
        y: hy,
        clearance: 4.2,
        depth: 1.2,
        preferBig: false,
      });
    }
    box(18, 6.6, 1.0, [m.redMat, m.redMat, m.redMat, m.redMat, giftRackMat, m.redMat], ex, 36, front + 0.6);
    box(16, 3.6, 0.6, [m.redMat, m.redMat, m.redMat, m.redMat, giftHeaderMat, m.redMat], ex, 41.4, front + 0.4);
  }

  // --- grab-and-go drink cooler at the east end, like the photo ---
  {
    const cx = -2111;
    caseBatch.addAt(new THREE.BoxGeometry(13, 36, 8.6), cx, 18, front + 4.3);
    ledBatch.addAt(new THREE.BoxGeometry(13, 1.0, 0.4), cx, 33.6, front + 8.8);
    doors.addAt(doorGeos.get('sports')!, cx, 17, front + 8.72);
  }

  // --- shopping carts by the door ---
  const cartWire = new THREE.MeshStandardMaterial({
    roughness: 0.4,
    metalness: 0.3,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    map: canvasTex(64, 64, (g) => {
      g.clearRect(0, 0, 64, 64);
      g.strokeStyle = '#cc0000';
      g.lineWidth = 3;
      for (let i = 0; i <= 64; i += 10.5) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, 64);
        g.moveTo(0, i);
        g.lineTo(64, i);
        g.stroke();
      }
      g.lineWidth = 6;
      g.strokeRect(0, 0, 64, 64);
    }),
  });
  for (let cx = -2332; cx <= -2314; cx += 6) {
    const cz = 6398;
    box(5, 5.6, 10, cartWire, cx, 8.6, cz);
    box(4.4, 0.4, 8.6, m.redMat, cx, 2.6, cz);
    for (const sx of [-2.1, 2.1]) {
      box(0.35, 5.4, 0.35, m.redMat, cx + sx, 3.0, cz - 4.2);
      box(0.35, 5.4, 0.35, m.redMat, cx + sx, 3.0, cz + 4.2);
      box(0.35, 0.35, 10, m.redMat, cx + sx, 0.9, cz);
      box(0.5, 1.4, 1.4, m.blackMat, cx + sx, 0.7, cz - 4.2);
      box(0.5, 1.4, 1.4, m.blackMat, cx + sx, 0.7, cz + 4.2);
    }
    cyl(0.35, 5.6, m.redMat, cx, 12.4, cz + 6.0, Math.PI / 2);
    for (const sx of [-2.4, 2.4]) box(0.3, 2.4, 1.6, m.redMat, cx + sx, 11.6, cz + 5.2);
  }
}
