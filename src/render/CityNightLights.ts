/**
 * CityNightLights — warm lit windows and streetlight glow after dark, cheap enough for phones.
 *
 * No real lights are added. Instead:
 * - Window glass already in the city is found once after the city is built. Windows that were
 *   already "lit" (warm emissive glass) brighten at night and dim by day. About half of the
 *   dark window panes are moved onto a shared warm clone of their own material that is black
 *   by day and glows warm yellow at night, so buildings read as lived-in from the sky.
 * - Streetlights: slim lamp posts along every street plus one instanced draw of soft warm
 *   light pools on the ground (one additive quad per lamp), faded in with the light level.
 * Everything updates only when the light level actually changes (~0 ms per frame).
 */

import * as THREE from 'three';
import type { CityMap } from '../engine/CityMap';
import { lerp } from '../shared/math';

const WARM_TINTS = ['#ffc870', '#ffd590', '#ffbb60', '#ffe0a8'];
const POOL_COLOR = new THREE.Color('#ffb65c');

interface WarmWindow {
  mat: THREE.MeshStandardMaterial;
  base: number;
}

/** Deterministic 0..1 hash of a world position (so the same windows are lit every visit). */
function hash01(x: number, y: number, z: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

function luminance(c: THREE.Color): number {
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

const tmpScale = new THREE.Vector3();
const tmpPos = new THREE.Vector3();

/** True when a mesh is a window-sized pane: one thin side, the others between 2 and ~340 units. */
function isPaneShaped(mesh: THREE.Mesh): boolean {
  const geo = mesh.geometry as THREE.BufferGeometry & { parameters?: Record<string, number> };
  const p = geo.parameters;
  if (!p) return false;
  mesh.getWorldScale(tmpScale);
  if (geo.type === 'BoxGeometry') {
    const d = [p.width * tmpScale.x, p.height * tmpScale.y, p.depth * tmpScale.z].sort((a, b) => a - b);
    return d[0] <= 3.6 && d[1] >= 2 && d[2] <= 340;
  }
  if (geo.type === 'PlaneGeometry') {
    const w = p.width * tmpScale.x;
    const hgt = p.height * tmpScale.y;
    return Math.min(w, hgt) >= 2 && Math.max(w, hgt) <= 340;
  }
  return false;
}

export class CityNightLights {
  private readonly warmWindows: WarmWindow[] = [];
  private readonly nightPanes: THREE.MeshStandardMaterial[] = [];
  private poolMat: THREE.MeshBasicMaterial | null = null;
  private poolMesh: THREE.InstancedMesh | null = null;
  private lampHeadMat: THREE.MeshBasicMaterial | null = null;
  private readonly extraBulbs: THREE.MeshBasicMaterial[] = [];
  private readonly lampHeadDay = new THREE.Color('#d8cbb0');
  private readonly lampHeadNight = new THREE.Color('#ffd79a').multiplyScalar(2.2);
  private lastLevel = -1;
  private readonly houseMats: THREE.MeshStandardMaterial[] = [];
  private houseEmissive: THREE.Texture | null = null;

  /** Number of materials and lamps found (for tests / debugging). */
  stats = { warmWindows: 0, nightPanes: 0, panesLit: 0, lamps: 0, houses: 0 };

  /**
   * Scans the built outdoor city for window glass. Call once after the city is built and
   * before the first frame (it reads each material's original emissive intensity).
   */
  collectWindows(root: THREE.Object3D): void {
    const seenWarm = new Set<string>();
    const nightClones = new Map<string, THREE.MeshStandardMaterial>();
    let panesLit = 0;
    root.updateMatrixWorld(true);
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
      const mat = mesh.material;
      if (Array.isArray(mat) || !(mat instanceof THREE.MeshStandardMaterial)) return;
      if (mat.userData.houseWindows && mat.map) {
        this.addHouseMaterial(mat);
        return;
      }
      if (mat.userData.wiHouseWindow) {
        mesh.getWorldPosition(tmpPos);
        if (hash01(tmpPos.x, tmpPos.y, tmpPos.z) > 0.72) return;
        let lit = nightClones.get(mat.uuid);
        if (!lit) {
          lit = mat.clone();
          lit.emissive.set(WARM_TINTS[nightClones.size % WARM_TINTS.length]);
          lit.emissiveIntensity = 0;
          nightClones.set(mat.uuid, lit);
          this.nightPanes.push(lit);
        }
        mesh.material = lit;
        panesLit++;
        return;
      }
      if (mat.userData.nightLights === false || mat.emissiveMap || mat.map) return;
      const glassy = luminance(mat.color) < 0.12 && mat.roughness <= 0.35;
      if (!glassy || !isPaneShaped(mesh)) return;

      const em = mat.emissive;
      const hasGlow = Math.max(em.r, em.g, em.b) > 0.05 && mat.emissiveIntensity >= 0.15;
      if (hasGlow) {
        if (!seenWarm.has(mat.uuid)) {
          seenWarm.add(mat.uuid);
          this.warmWindows.push({ mat, base: mat.emissiveIntensity });
        }
        return;
      }

      // Dark glass: light about half of the panes, picked by position so it never flickers.
      const darkBlue = luminance(mat.color) < 0.045 && mat.color.b >= mat.color.r && mat.roughness <= 0.2;
      if (!darkBlue || Math.max(em.r, em.g, em.b) > 0.01) return;
      mesh.getWorldPosition(tmpPos);
      if (hash01(tmpPos.x, tmpPos.y, tmpPos.z) > 0.5) return;
      let lit = nightClones.get(mat.uuid);
      if (!lit) {
        lit = mat.clone();
        lit.emissive.set(WARM_TINTS[nightClones.size % WARM_TINTS.length]);
        lit.emissiveIntensity = 0;
        nightClones.set(mat.uuid, lit);
        this.nightPanes.push(lit);
      }
      mesh.material = lit;
      panesLit++;
    });
    this.stats.houses = this.houseMats.length;
    this.stats.warmWindows = this.warmWindows.length;
    this.stats.nightPanes = this.nightPanes.length;
    this.stats.panesLit = panesLit;
    this.lastLevel = -1;
  }

  /**
   * Suburban `.glb` houses paint their windows from light-blue swatches of a shared palette
   * texture. A matching emissive mask (warm where the palette is window-blue, black elsewhere)
   * makes exactly those windows glow.
   */
  private addHouseMaterial(mat: THREE.MeshStandardMaterial): void {
    if (this.houseMats.includes(mat)) return;
    if (!this.houseEmissive) {
      const img = mat.map!.image as CanvasImageSource & { width: number; height: number };
      if (!img || !img.width) return;
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const px = data.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const g = px[i + 1];
        const b = px[i + 2];
        const windowBlue = b >= 225 && b - r >= 18 && g >= 150;
        px[i] = windowBlue ? 255 : 0;
        px[i + 1] = windowBlue ? 205 : 0;
        px[i + 2] = windowBlue ? 120 : 0;
        px[i + 3] = 255;
      }
      ctx.putImageData(data, 0, 0);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = mat.map!.flipY;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      this.houseEmissive = tex;
    }
    mat.emissiveMap = this.houseEmissive;
    mat.emissive.set('#ffffff');
    mat.emissiveIntensity = 0;
    mat.needsUpdate = true;
    this.houseMats.push(mat);
  }

  /** Street lamp bulbs that should glow warm at night (e.g. the intersection goosenecks). */
  addBulbMaterial(mat: THREE.MeshBasicMaterial): void {
    this.extraBulbs.push(mat);
  }

  /**
   * Adds slim lamp posts along every street (both sides, staggered) and soft warm light
   * pools under every lamp, including the given intersection lamp spots. 3 draw calls total.
   */
  buildStreetlights(
    city: CityMap,
    out: THREE.Group,
    poleMat: THREE.Material,
    intersectionLamps: Array<{ x: number; z: number }>,
  ): void {
    const posts: Array<{ x: number; z: number; rotY: number }> = [];
    const pools: Array<{ x: number; z: number; r: number }> = [];
    for (const l of intersectionLamps) pools.push({ x: l.x, z: l.z, r: 62 });

    const SPACING = 175;
    for (const seg of city.segments) {
      if (seg.isBridge || seg.isClosedMarket) continue;
      const a = city.getIntersection(seg.fromId);
      const b = city.getIntersection(seg.toId);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 260) continue;
      const ux = dx / len;
      const uy = dy / len;
      const nx = -uy;
      const ny = ux;
      const side = seg.width * 0.5 + 11;
      const count = Math.max(1, Math.floor((len - 180) / SPACING));
      const step = (len - 180) / count;
      for (let i = 0; i <= count; i++) {
        const along = 90 + i * step;
        const s = i % 2 === 0 ? 1 : -1;
        const px = a.x + ux * along + nx * side * s;
        const pz = a.y + uy * along + ny * side * s;
        if (city.pointInsideBuilding(px, pz, 5) || city.getWaterInfoAt(px, pz).inWater) continue;
        // Lamp arm reaches over the road, toward the centerline.
        posts.push({ x: px, z: pz, rotY: Math.atan2(-nx * s, -ny * s) });
        pools.push({ x: px - nx * s * 12, z: pz - ny * s * 12, r: 54 });
      }
    }

    const dummy = new THREE.Object3D();
    if (posts.length > 0) {
      const postGeo = new THREE.CylinderGeometry(0.75, 1.1, 34, 6);
      postGeo.translate(0, 17, 0);
      const headGeo = new THREE.BoxGeometry(3.2, 1.1, 9);
      headGeo.translate(0, 33.6, 5.5);
      const postInst = new THREE.InstancedMesh(postGeo, poleMat, posts.length);
      this.lampHeadMat = new THREE.MeshBasicMaterial({ color: this.lampHeadDay.clone() });
      const headInst = new THREE.InstancedMesh(headGeo, this.lampHeadMat, posts.length);
      posts.forEach((p, i) => {
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.updateMatrix();
        postInst.setMatrixAt(i, dummy.matrix);
        headInst.setMatrixAt(i, dummy.matrix);
      });
      postInst.instanceMatrix.needsUpdate = true;
      headInst.instanceMatrix.needsUpdate = true;
      postInst.computeBoundingSphere();
      headInst.computeBoundingSphere();
      out.add(postInst, headInst);
    }

    if (pools.length > 0) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d')!;
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      g.addColorStop(0.7, 'rgba(255,255,255,0.12)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;

      const poolGeo = new THREE.PlaneGeometry(2, 2);
      poolGeo.rotateX(-Math.PI / 2);
      this.poolMat = new THREE.MeshBasicMaterial({
        map: tex,
        color: POOL_COLOR.clone(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
      });
      this.poolMesh = new THREE.InstancedMesh(poolGeo, this.poolMat, pools.length);
      this.poolMesh.renderOrder = 1;
      pools.forEach((p, i) => {
        dummy.position.set(p.x, 0.62, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(p.r, 1, p.r);
        dummy.updateMatrix();
        this.poolMesh!.setMatrixAt(i, dummy.matrix);
      });
      this.poolMesh.instanceMatrix.needsUpdate = true;
      this.poolMesh.computeBoundingSphere();
      this.poolMesh.visible = false;
      out.add(this.poolMesh);
    }
    this.stats.lamps = pools.length;
  }

  /** `level` 0 = full daylight .. 1 = city lights fully on. */
  update(level: number): void {
    if (Math.abs(level - this.lastLevel) < 0.004) return;
    this.lastLevel = level;
    const warmScale = lerp(0.55, 3.0, level);
    for (const w of this.warmWindows) w.mat.emissiveIntensity = w.base * warmScale;
    const paneGlow = 1.3 * level;
    for (const m of this.nightPanes) m.emissiveIntensity = paneGlow;
    const houseGlow = 1.15 * level;
    for (const m of this.houseMats) m.emissiveIntensity = houseGlow;
    if (this.lampHeadMat) this.lampHeadMat.color.copy(this.lampHeadDay).lerp(this.lampHeadNight, level);
    for (const m of this.extraBulbs) m.color.copy(this.lampHeadDay).lerp(this.lampHeadNight, level);
    if (this.poolMat && this.poolMesh) {
      this.poolMat.opacity = 0.85 * level;
      this.poolMesh.visible = level > 0.02;
    }
  }

  /** Forget everything (the city's meshes are disposed separately). */
  dispose(): void {
    for (const m of this.nightPanes) m.dispose();
    this.warmWindows.length = 0;
    this.nightPanes.length = 0;
    this.extraBulbs.length = 0;
    // House materials may be shared with the cached .glb, so take the night mask back off them.
    for (const m of this.houseMats) {
      m.emissiveMap = null;
      m.emissiveIntensity = 0;
      m.needsUpdate = true;
    }
    this.houseMats.length = 0;
    this.poolMat?.map?.dispose();
    this.poolMat?.dispose();
    this.lampHeadMat?.dispose();
    this.poolMat = null;
    this.poolMesh = null;
    this.lampHeadMat = null;
    this.lastLevel = -1;
  }
}
