/**
 * AssetRegistry — Tier 3 local CC0 `.glb` 3D Model Loader & Cache.
 *
 * Ousterhout deep module design:
 * - Preloads all locally bundled CC0 `.glb` assets from `/models/` once at boot so runtime
 *   spawning is synchronous, instant, and 100% offline/self-contained.
 * - Normalizes every `.glb`'s coordinate frame (rotating Kenney `+Z` forward -> `+X` simulation
 *   forward, grounding `minY = 0`, computing exact bounding sizes) so callers never wrestle
 *   with raw model offsets, scales, or SkeletonUtils cloning.
 */

import * as THREE from 'three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { assetUrl } from '../shared/assetUrl';
import type { VehicleKind } from '../shared/types';

interface LoadedAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
  center: THREE.Vector3;
  minY: number;
}

export interface RiggedCharacterClone {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  activeAction: string;
}

export interface VehicleGlbClone {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  frontWheels: THREE.Object3D[];
  bodyMaterials: THREE.MeshStandardMaterial[];
}

export const CHARACTER_VARIANTS = [
  'male_a',
  'female_a',
  'male_b',
  'female_b',
  'male_c',
  'female_c',
  'male_d',
  'female_d',
  'male_e',
  'female_e',
  'male_f',
  'female_f',
] as const;

export interface HouseCloneOptions {
  seed?: number;
  preferWisconsin?: boolean;
  wearLevel?: number;
  tintHex?: string;
  packersTheme?: boolean;
}

export const WISCONSIN_HOUSE_VARIANTS = [
  'house_wi_ranch',
  'house_wi_colonial',
  'house_wi_ranch_flat',
  'house_wi_craftsman',
  'house_wi_foursquare',
  'house_wi_ranch',
  'house_wi_craftsman',
  'house_wi_ranch_flat',
  'house_wi_colonial',
  'house_wi_foursquare',
] as const;

export const HOUSE_VARIANTS = [
  'house_wi_ranch',
  'house_wi_craftsman',
  'house_wi_colonial',
  'house_wi_ranch_flat',
  'house_wi_foursquare',
  'house_a',
  'house_wi_ranch',
  'house_b',
  'house_wi_ranch_flat',
  'house_wi_craftsman',
  'house_c',
  'house_wi_colonial',
  'house_d',
  'house_wi_ranch',
  'house_e',
  'house_wi_craftsman',
  'house_f',
  'house_wi_colonial',
  'house_g',
  'house_h',
  'house_i',
  'house_j',
] as const;

export const SKYSCRAPER_VARIANTS = ['sky_a', 'sky_b', 'sky_c', 'sky_d', 'sky_e'] as const;
export const COMMERCIAL_VARIANTS = ['comm_a', 'comm_b', 'comm_c', 'comm_d', 'comm_g', 'comm_h'] as const;

const ASSET_MANIFEST: Record<string, string> = {
  // Vehicles (Legacy Kenney + Blender 4.0 Mid-Poly Sculpted Hero Vehicles)
  veh_neon_coupe: '/models/vehicles/neon_coupe.glb',
  veh_cyber_muscle: '/models/vehicles/cyber_muscle.glb',
  veh_cruiser_pd: '/models/vehicles/cruiser_pd.glb',
  veh_city_cab: '/models/vehicles/city_cab.glb',
  veh_van_cargo: '/models/vehicles/van_cargo.glb',
  veh_suv_luxury: '/models/vehicles/suv_luxury.glb',
  hero_neon_coupe: '/models/vehicles/hero_neon_coupe.glb',
  hero_cyber_muscle: '/models/vehicles/hero_cyber_muscle.glb',
  hero_suv_luxury: '/models/vehicles/hero_suv_luxury.glb',
  hero_cruiser_pd: '/models/vehicles/hero_cruiser_pd.glb',

  // 12 Diverse Characters + Employee
  char_male_a: '/models/characters/male_a.glb',
  char_male_b: '/models/characters/male_b.glb',
  char_male_c: '/models/characters/male_c.glb',
  char_male_d: '/models/characters/male_d.glb',
  char_male_e: '/models/characters/male_e.glb',
  char_male_f: '/models/characters/male_f.glb',
  char_female_a: '/models/characters/female_a.glb',
  char_female_b: '/models/characters/female_b.glb',
  char_female_c: '/models/characters/female_c.glb',
  char_female_d: '/models/characters/female_d.glb',
  char_female_e: '/models/characters/female_e.glb',
  char_female_f: '/models/characters/female_f.glb',
  char_employee: '/models/market/employee.glb',

  // Blender 4.0 Mid-Poly Wisconsin Homes + Detached Garage + Suburban Single-Family Homes
  house_wi_foursquare: '/models/houses/house_wi_foursquare.glb',
  house_wi_craftsman: '/models/houses/house_wi_craftsman.glb',
  house_wi_colonial: '/models/houses/house_wi_colonial.glb',
  house_wi_ranch: '/models/houses/house_wi_ranch.glb',
  house_wi_ranch_flat: '/models/houses/house_wi_ranch_flat.glb',
  garage_wi_detached: '/models/houses/garage_wi_detached.glb',
  house_a: '/models/houses/house_a.glb',
  house_b: '/models/houses/house_b.glb',
  house_c: '/models/houses/house_c.glb',
  house_d: '/models/houses/house_d.glb',
  house_e: '/models/houses/house_e.glb',
  house_f: '/models/houses/house_f.glb',
  house_g: '/models/houses/house_g.glb',
  house_h: '/models/houses/house_h.glb',
  house_i: '/models/houses/house_i.glb',
  house_j: '/models/houses/house_j.glb',

  // Commercial Skyscrapers & Mid-Rise Buildings
  sky_a: '/models/buildings/sky_a.glb',
  sky_b: '/models/buildings/sky_b.glb',
  sky_c: '/models/buildings/sky_c.glb',
  sky_d: '/models/buildings/sky_d.glb',
  sky_e: '/models/buildings/sky_e.glb',
  comm_a: '/models/buildings/comm_a.glb',
  comm_b: '/models/buildings/comm_b.glb',
  comm_c: '/models/buildings/comm_c.glb',
  comm_d: '/models/buildings/comm_d.glb',
  comm_g: '/models/buildings/comm_g.glb',
  comm_h: '/models/buildings/comm_h.glb',

  // Supermarket & Market Props
  mkt_shelf_boxes: '/models/market/shelf_boxes.glb',
  mkt_shelf_bags: '/models/market/shelf_bags.glb',
  mkt_freezer: '/models/market/freezer.glb',
  mkt_freezers_standing: '/models/market/freezers_standing.glb',
  mkt_display_fruit: '/models/market/display_fruit.glb',
  mkt_display_bread: '/models/market/display_bread.glb',
  mkt_cash_register: '/models/market/cash_register.glb',
  mkt_shopping_cart: '/models/market/shopping_cart.glb',

  // Blender 4.0 Mid-Poly Titletown District Architectural Landmarks
  titletown_ariens_hill: '/models/titletown/titletown_ariens_hill.glb',
  titletown_hyvee_plaza: '/models/titletown/titletown_hyvee_plaza.glb',
  titletown_playground: '/models/titletown/titletown_playground.glb',
  titletown_lodge_kohler: '/models/titletown/titletown_lodge_kohler.glb',
  titletown_hinterland: '/models/titletown/titletown_hinterland.glb',
  titletown_townhomes: '/models/titletown/titletown_townhomes.glb',
};

export class AssetRegistry {
  private readonly loader = new GLTFLoader();
  private readonly dracoLoader = new DRACOLoader();
  private readonly cache = new Map<string, LoadedAsset>();
  private readonly sharedMaps = new Map<string, THREE.CanvasTexture>();
  private houseWearResources: {
    wallTex: THREE.CanvasTexture;
    roofTex: THREE.CanvasTexture;
    tarpMat: THREE.MeshStandardMaterial;
    shinglePatchMat: THREE.MeshStandardMaterial;
    plankMat: THREE.MeshStandardMaterial;
    dampSkirtMat: THREE.MeshStandardMaterial;
  } | null = null;
  private loaded = false;

  constructor() {
    this.dracoLoader.setDecoderPath(assetUrl('/draco/'));
    this.dracoLoader.setDecoderConfig({ type: 'wasm' });
    this.loader.setDRACOLoader(this.dracoLoader);
  }

  /** Lazily bakes two tiny shared Safari-safe CanvasTextures & materials for weathered/fixer-upper houses. */
  private getHouseWearResources() {
    if (this.houseWearResources) return this.houseWearResources;

    const makeWearCanvas = (kind: 'wall' | 'roof'): THREE.CanvasTexture => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d')!;
      let rng = kind === 'wall' ? 9137 : 4271;
      const rand = () => {
        rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
        return rng / 4294967296;
      };

      if (kind === 'wall') {
        ctx.fillStyle = '#ece7dd';
        ctx.fillRect(0, 0, size, size);
        // Subtle sun-faded / peeling paint blotches
        for (let i = 0; i < 42; i++) {
          const x = rand() * size;
          const y = rand() * size;
          const w = 10 + rand() * 34;
          const h = 4 + rand() * 14;
          ctx.fillStyle =
            rand() < 0.52
              ? `rgba(218, 212, 198, ${0.32 + rand() * 0.25})`
              : `rgba(116, 98, 78, ${0.14 + rand() * 0.16})`;
          ctx.fillRect(x, y, w, h);
        }
        // Vertical rain-runoff & mildew drip streaks
        for (let i = 0; i < 65; i++) {
          const x = rand() * size;
          const y = rand() * size * 0.7;
          const w = 1.5 + rand() * 4.5;
          const h = 24 + rand() * 90;
          const grad = ctx.createLinearGradient(x, y, x, y + h);
          grad.addColorStop(0, `rgba(68, 58, 46, ${0.14 + rand() * 0.16})`);
          grad.addColorStop(1, 'rgba(68, 58, 46, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(x, y, w, h);
        }
        // Horizontal chipped siding scuffs
        for (let i = 0; i < 36; i++) {
          const x = rand() * size;
          const y = rand() * size;
          ctx.fillStyle = `rgba(92, 82, 70, ${0.14 + rand() * 0.14})`;
          ctx.fillRect(x, y, 14 + rand() * 42, 1.5 + rand() * 2.5);
        }
      } else {
        ctx.fillStyle = '#dad9d5';
        ctx.fillRect(0, 0, size, size);
        // Shingle course lines
        ctx.fillStyle = 'rgba(46, 44, 42, 0.12)';
        for (let y = 0; y < size; y += 16) {
          ctx.fillRect(0, y, size, 2);
        }
        // Missing / curled dark weathered shingle patches
        for (let i = 0; i < 36; i++) {
          const x = rand() * size;
          const y = Math.floor(rand() * 16) * 16;
          ctx.fillStyle = `rgba(52, 50, 48, ${0.22 + rand() * 0.24})`;
          ctx.fillRect(x, y, 12 + rand() * 28, 10 + rand() * 12);
        }
        // Sun-bleached / faded lighter slate weathering bands & water runoff streaks (no green)
        for (let i = 0; i < 32; i++) {
          const x = rand() * size;
          const y = rand() * size;
          const r = 10 + rand() * 24;
          const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
          const fadedLight = rand() < 0.55;
          grad.addColorStop(
            0,
            fadedLight
              ? `rgba(226, 224, 218, ${0.24 + rand() * 0.18})`
              : `rgba(72, 66, 62, ${0.2 + rand() * 0.16})`,
          );
          grad.addColorStop(1, 'rgba(120, 118, 114, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.magFilter = THREE.LinearFilter;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
      return tex;
    };

    const wallTex = makeWearCanvas('wall');
    const roofTex = makeWearCanvas('roof');
    this.houseWearResources = {
      wallTex,
      roofTex,
      tarpMat: new THREE.MeshStandardMaterial({ color: '#536c87', roughness: 0.74, metalness: 0.04 }),
      shinglePatchMat: new THREE.MeshStandardMaterial({ color: '#6b6760', roughness: 0.94 }),
      plankMat: new THREE.MeshStandardMaterial({ color: '#8f775b', roughness: 0.92 }),
      dampSkirtMat: new THREE.MeshStandardMaterial({ color: '#59554e', roughness: 0.96 }),
    };
    return this.houseWearResources;
  }

  /**
   * Normalizes a legacy Kenney palette `colormap` texture into a single shared RGBA `CanvasTexture`
   * per model folder (avoiding iOS Safari / Metal WebGL2 `ImageBitmap` + mipmap completeness quirks
   * and deduplicating 10+ identical `colormap.png` GPU textures down to 1 per folder).
   */
  private getNormalizedPaletteMap(folder: string, srcTex: THREE.Texture): THREE.CanvasTexture {
    const existing = this.sharedMaps.get(folder);
    if (existing) return existing;

    const tex = this.bakeSafeCanvasTexture(srcTex, true, `${folder}/Textures/colormap.png`);
    this.sharedMaps.set(folder, tex);
    return tex;
  }

  /**
   * Converts an `ImageBitmap`-backed glTF texture into a Safari-safe RGBA `CanvasTexture` while
   * preserving colorSpace, wrapping, and (for non-palette PBR maps) linear filtering.
   */
  private bakeSafeCanvasTexture(
    srcTex: THREE.Texture,
    isPaletteAtlas: boolean,
    fallbackRelativePath?: string,
  ): THREE.CanvasTexture {
    const img = srcTex.image as (CanvasImageSource & { width?: number; height?: number }) | undefined;
    const w = img?.width || 512;
    const h = img?.height || 512;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

    let hasNonBlack = false;
    if (img && img.width && img.height) {
      try {
        ctx.drawImage(img, 0, 0, w, h);
        if (isPaletteAtlas) {
          const sample = ctx.getImageData(0, Math.floor(h * 0.35), w, Math.max(1, Math.floor(h * 0.55))).data;
          for (let i = 0; i < sample.length; i += 64) {
            if (sample[i] > 4 || sample[i + 1] > 4 || sample[i + 2] > 4) {
              hasNonBlack = true;
              break;
            }
          }
        } else {
          hasNonBlack = true;
        }
      } catch {
        hasNonBlack = false;
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = srcTex.colorSpace || THREE.SRGBColorSpace;
    tex.flipY = srcTex.flipY;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = isPaletteAtlas ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = !isPaletteAtlas;
    tex.wrapS = isPaletteAtlas ? THREE.ClampToEdgeWrapping : srcTex.wrapS;
    tex.wrapT = isPaletteAtlas ? THREE.ClampToEdgeWrapping : srcTex.wrapT;
    tex.repeat.copy(srcTex.repeat);
    tex.offset.copy(srcTex.offset);
    tex.needsUpdate = true;

    if (!hasNonBlack && fallbackRelativePath && typeof Image !== 'undefined') {
      const fallbackUrl = assetUrl(fallbackRelativePath);
      const htmlImg = new Image();
      htmlImg.crossOrigin = 'anonymous';
      htmlImg.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(htmlImg, 0, 0, canvas.width, canvas.height);
        tex.needsUpdate = true;
      };
      htmlImg.src = fallbackUrl;
    }

    return tex;
  }

  private isLegacyPaletteMap(tex: THREE.Texture, matName: string): boolean {
    const texName = (tex.name || '').toLowerCase();
    const mName = (matName || '').toLowerCase();
    return texName.includes('colormap') || mName === 'colormap';
  }

  async preloadAll(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    if (this.loaded) return;
    const entries = Object.entries(ASSET_MANIFEST);
    let done = 0;

    await Promise.all(
      entries.map(async ([key, url]) => {
        const resolvedUrl = assetUrl(url);
        const folder = url.slice(0, url.lastIndexOf('/'));
        try {
          const gltf: GLTF = await this.loader.loadAsync(resolvedUrl);
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          gltf.scene.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              if (obj.geometry) {
                obj.geometry.userData.sharedAsset = true;
              }
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m instanceof THREE.MeshStandardMaterial && m.map) {
                  const prevMap = m.map;
                  if (this.isLegacyPaletteMap(prevMap, m.name)) {
                    const normalized = this.getNormalizedPaletteMap(folder, prevMap);
                    if (normalized !== prevMap) {
                      m.map = normalized;
                      m.needsUpdate = true;
                      prevMap.dispose();
                    }
                  } else if (typeof ImageBitmap !== 'undefined' && prevMap.image instanceof ImageBitmap) {
                    // Full PBR Blender GLB with its own embedded texture: preserve unique map safely
                    const safeMap = this.bakeSafeCanvasTexture(prevMap, false);
                    m.map = safeMap;
                    m.needsUpdate = true;
                    prevMap.dispose();
                  }
                }
              }
            }
          });

          this.cache.set(key, {
            scene: gltf.scene,
            animations: gltf.animations,
            size,
            center,
            minY: box.min.y,
          });
        } catch (err) {
          console.warn(`[AssetRegistry] Could not load ${resolvedUrl}:`, err);
        } finally {
          done++;
          onProgress?.(done, entries.length);
        }
      }),
    );

    this.loaded = true;
  }

  has(key: string): boolean {
    return this.cache.has(key);
  }

  /**
   * Clones a real `.glb` vehicle rotated to face `+X` (simulation forward), grounded at `y = 0`,
   * scaled precisely to `targetLength`, with automotive glossy materials and live wheel refs!
   */
  cloneVehicle(
    kind: VehicleKind,
    targetLength: number,
    tintHex?: string,
  ): VehicleGlbClone | null {
    const key = `veh_${kind}`;
    const asset = this.cache.get(key);
    if (!asset) return null;

    const root = new THREE.Group();
    const cloned = asset.scene.clone(true);

    // Native Kenney vehicles face +Z with length along Z; rotate +90° around Y to face +X!
    const nativeLen = Math.max(0.1, asset.size.z);
    const scale = targetLength / nativeLen;

    cloned.scale.setScalar(scale);
    cloned.rotation.y = Math.PI / 2;
    cloned.position.set(
      -asset.center.z * scale,
      -asset.minY * scale,
      asset.center.x * scale,
    );

    const wheels: THREE.Object3D[] = [];
    const frontWheels: THREE.Object3D[] = [];
    const bodyMaterials: THREE.MeshStandardMaterial[] = [];

    cloned.traverse((obj) => {
      const lower = (obj.name || '').toLowerCase();
      if (lower.includes('wheel')) {
        wheels.push(obj);
        if (lower.includes('front')) frontWheels.push(obj);
      }
      if (obj instanceof THREE.Mesh && obj.material) {
        // Clone materials per vehicle so scorching/tinting one car never affects other cars!
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = mats.map((m) => {
          const cm = m.clone();
          if (cm instanceof THREE.MeshStandardMaterial) {
            cm.roughness = Math.min(cm.roughness, 0.28);
            cm.metalness = Math.max(cm.metalness, 0.35);
            cm.envMapIntensity = 1.4;
            // Subtle body tint variation for non-police/non-cab/non-van traffic cars (preserves crisp colormap details!)
            if (
              tintHex &&
              kind !== 'cruiser_pd' &&
              kind !== 'city_cab' &&
              kind !== 'van_cargo' &&
              !lower.includes('wheel')
            ) {
              cm.color.lerp(new THREE.Color(tintHex), 0.16);
            }
            bodyMaterials.push(cm);
          }
          return cm;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    root.add(cloned);
    return { root, wheels, frontWheels, bodyMaterials };
  }

  /**
   * Clones a rigged, animated `.glb` character using SkeletonUtils so each NPC / Jon Jon /
   * Officer plays independent skeletal animations (`idle`, `walk`, `sprint`, `die`, `emote-no`, etc.).
   */
  cloneCharacter(
    variantKey: string,
    targetHeight = 27.5,
    tintHex?: string,
  ): RiggedCharacterClone | null {
    const asset = this.cache.get(variantKey);
    if (!asset) return null;

    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(asset.scene) as THREE.Group;

    const nativeH = Math.max(0.1, asset.size.y);
    const scale = targetHeight / nativeH;

    // Kenney characters face +Z; rotate +90° around Y to face +X!
    cloned.scale.setScalar(scale);
    cloned.rotation.y = Math.PI / 2;
    cloned.position.set(0, -asset.minY * scale, 0);

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (tintHex && obj.material instanceof THREE.MeshStandardMaterial) {
          const m = obj.material.clone();
          m.color.lerp(new THREE.Color(tintHex), 0.22);
          obj.material = m;
        }
      }
    });

    const mixer = new THREE.AnimationMixer(cloned);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of asset.animations) {
      actions.set(clip.name, mixer.clipAction(clip));
    }

    const idle = actions.get('idle');
    if (idle) idle.play();

    root.add(cloned);
    return { root, mixer, actions, activeAction: 'idle' };
  }

  /** Smoothly cross-fades a rigged `.glb` character into a named animation clip. */
  playCharacterAnimation(
    rig: RiggedCharacterClone,
    clipName: string,
    timeScale = 1.0,
    loopOnce = false,
  ): void {
    const next = rig.actions.get(clipName) ?? rig.actions.get('idle');
    if (!next) return;
    next.timeScale = timeScale;
    if (rig.activeAction === clipName) return;

    const prev = rig.actions.get(rig.activeAction);
    next.reset();
    next.setLoop(loopOnce ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = loopOnce;
    next.play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, 0.14, false);
    }
    rig.activeAction = clipName;
  }

  /**
   * Clones a real single-family suburban `.glb` house fitted tightly to its lot & street facing,
   * with human/car-calibrated heights, rich independent house/brick/roof/shutter/door variation,
   * attached or detached Midwest garages, and optional signs of wear.
   */
  cloneHouse(
    variantIndex: number,
    targetW: number,
    targetD: number,
    facing: 'north' | 'south' | 'east' | 'west' = 'south',
    tintOrOptions?: string | HouseCloneOptions,
  ): THREE.Group | null {
    const opts: HouseCloneOptions =
      typeof tintOrOptions === 'string' ? { tintHex: tintOrOptions } : (tintOrOptions ?? {});
    const seed = opts.seed ?? variantIndex;
    const mixHash = (s: number, salt: number): number => {
      let h = Math.imul((s | 0) ^ salt, 2246822519);
      h = Math.imul(h ^ (h >>> 13), 3266489917);
      return (h ^ (h >>> 16)) >>> 0;
    };

    const pool = opts.preferWisconsin ? WISCONSIN_HOUSE_VARIANTS : HOUSE_VARIANTS;
    const key = pool[mixHash(seed, 0x9e3779b1) % pool.length];
    const asset = this.cache.get(key);
    if (!asset) return null;

    const root = new THREE.Group();
    const cloned = asset.scene.clone(true);

    const isWisconsinBlenderHouse = key.startsWith('house_wi_');
    const isBrickRanch = key === 'house_wi_ranch' || key === 'house_wi_ranch_flat';
    const isFlatRanch = key === 'house_wi_ranch_flat';
    const garageAsset = isWisconsinBlenderHouse && !isBrickRanch ? this.cache.get('garage_wi_detached') : undefined;
    const hasDetachedGarage = Boolean(garageAsset);

    // Reserve clean side driveway lane (+X) on lots with a detached rear/side garage
    const availW = hasDetachedGarage ? targetW * 0.72 : targetW;
    const rawSx = availW / Math.max(0.1, asset.size.x);
    const rawSz = targetD / Math.max(0.1, asset.size.z);

    // Calibrated real-world vertical scale vs. player avatar (~25 units) & sedan/SUV (~18–20 units):
    // - 1-story Flat Brick Ranch: eave ~37, roof deck ~45, chimney ~56
    // - 1-story Pitched Brick Ranch: eave ~37, hip peak ~56, chimney ~64
    // - 1.5-story Craftsman Bungalow: eave ~35, gable peak ~68 (total ~72)
    // - 2-story Colonial / Foursquare: 2nd-fl eave ~61, roof peak ~84 (total ~88)
    const targetTotalH =
      key === 'house_wi_ranch_flat'
        ? 56
        : key === 'house_wi_ranch'
          ? 64
          : key === 'house_wi_craftsman'
            ? 72
            : key === 'house_wi_colonial' || key === 'house_wi_foursquare'
              ? 88
              : 76;
    const sy = targetTotalH / Math.max(0.1, asset.size.y);

    // Keep architectural footprint proportions natural (never stretched skinny or warehouse-deep!)
    const sx = isWisconsinBlenderHouse ? Math.min(rawSx, sy * (isBrickRanch ? 1.16 : 1.05)) : rawSx;
    const sz = isWisconsinBlenderHouse ? Math.min(rawSz, sy * (isBrickRanch ? 1.18 : 1.08)) : rawSz;

    const fitW = asset.size.x * sx;
    const fitH = asset.size.y * sy;
    const fitD = asset.size.z * sz;

    // Shift non-ranch homes slightly left (-X) and forward (+Z) to open a clean side driveway to the detached garage
    const houseShiftX = hasDetachedGarage ? -(targetW * 0.5 - fitW * 0.5) + 2 : 0;
    const houseShiftZ = hasDetachedGarage ? Math.min(14, targetD * 0.08) : 0;

    cloned.scale.set(sx, sy, sz);
    cloned.position.set(
      houseShiftX - asset.center.x * sx,
      -asset.minY * sy,
      houseShiftZ - asset.center.z * sz,
    );

    // Orient front porch/door toward its street (`south` = +Z default, `north` = PI)
    const rotY =
      facing === 'north'
        ? Math.PI
        : facing === 'east'
          ? Math.PI / 2
          : facing === 'west'
            ? -Math.PI / 2
            : 0;
    root.rotation.y = rotY;

    const wearLevel = Math.max(0, Math.min(1, opts.wearLevel ?? 0));
    const isWorn = wearLevel > 0.05;
    const wearRes = isWorn ? this.getHouseWearResources() : null;

    const wiSidingPalette = [
      '#efe6d5', // heritage cream
      '#f5efe2', // warm ivory
      '#f2f4f6', // classic clapboard white
      '#ecd8a8', // buttercream yellow
      '#d9ba7b', // harvest mustard
      '#b2c4b1', // Wisconsin sage
      '#849c88', // pine needle green
      '#a8bfd1', // Lake Winnebago slate blue
      '#7f96aa', // federal steel blue
      '#6c8194', // dusty denim
      '#d6bfa5', // warm cedar tan
      '#c5b9aa', // putty taupe
      '#b8bec6', // weathered pewter
      '#b86157', // heritage barn red
      '#c5866f', // muted terracotta
      '#d5d9df', // soft colonial gray
    ];
    // Authentic Wisconsin brick colors: warm brown, mid-century tan, Milwaukee Cream City, church red brick
    const wiBrickPalette = [
      '#6e4a38', // warm mid-century brown brick
      '#7d5641', // toasted walnut brown brick
      '#bfa178', // mid-century tan / buff brick
      '#ccb28b', // light warm sand-tan brick
      '#e3d5b7', // Milwaukee Cream City brick
      '#d9caa9', // aged Cream City brick
      '#8d382e', // church red brick
      '#9e4437', // classic Wisconsin red clay brick
    ];
    // Realistic slate gray (not pitch black, with sun-faded variation) & dark brown with subtle red tint — ZERO green!
    const wiRoofPalette = [
      '#434a54', // architectural slate
      '#4d5460', // classic slate gray
      '#585f6b', // weathered medium slate
      '#646b76', // sun-faded light slate
      '#6f757e', // aged faded slate
      '#4a5059', // warm charcoal-slate
      '#573930', // dark brown with subtle red tint
      '#5f3e34', // chestnut dark brown-red
      '#4c352d', // deep umber brown
      '#65443a', // sun-faded warm brown-red
    ];
    const wiShutterPalette = [
      '#1d283d', // heritage navy
      '#2c323a', // charcoal slate
      '#542228', // colonial burgundy
      '#3a2920', // espresso brown
      '#3c4d5c', // storm slate
      '#4b3d35', // warm bronze-brown
      '#ded7c8', // warm cream shutters
    ];
    const wiDoorPalette = [
      '#5f261b', // mahogany
      '#8e2626', // classic crimson
      '#213856', // lakefront navy
      '#24535c', // mid-century slate-teal
      '#b88b2e', // ochre mustard
      '#7c4e29', // warm oak
      '#42352c', // espresso wood
      '#383e47', // matte slate
    ];
    const wiTrimPalette = ['#f7f6f2', '#f0eadb', '#e7decb', '#f8f9fb'];

    const packersSidingPalette = [
      '#1e4d33', // Packers forest green
      '#245a3c', // Lombardi turf green
      '#1a3f2b', // deep Lambeau pine green
      '#e3b224', // championship gold
      '#d4a017', // Titletown gold
      '#f0c948', // sunlit Packers gold
      '#f2ead6', // cream with green & gold accents
      '#2a6242', // vintage jersey green
    ];
    const packersBrickPalette = [
      '#204d34', // painted Packers green brick
      '#d7a520', // painted Lambeau gold brick
      '#e2d4b5', // Milwaukee Cream City brick
      '#8d382e', // church red brick
    ];
    const packersShutterPalette = ['#facc15', '#14532d', '#eab308', '#166534'];
    const packersDoorPalette = ['#eab308', '#15803d', '#facc15', '#14532d'];

    const activeSidingPal = opts.packersTheme ? packersSidingPalette : wiSidingPalette;
    const activeBrickPal = opts.packersTheme ? packersBrickPalette : wiBrickPalette;
    const activeShutterPal = opts.packersTheme ? packersShutterPalette : wiShutterPalette;
    const activeDoorPal = opts.packersTheme ? packersDoorPalette : wiDoorPalette;

    const sidingColor = new THREE.Color(activeSidingPal[mixHash(seed, 0x1b873593) % activeSidingPal.length]);
    const brickColor = new THREE.Color(activeBrickPal[mixHash(seed, 0x85ebca6b) % activeBrickPal.length]);
    const roofColor = new THREE.Color(wiRoofPalette[mixHash(seed, 0xc2b2ae35) % wiRoofPalette.length]);
    const shutterColor = new THREE.Color(activeShutterPal[mixHash(seed, 0x27d4eb2d) % activeShutterPal.length]);
    const doorColor = new THREE.Color(activeDoorPal[mixHash(seed, 0x165667b1) % activeDoorPal.length]);
    const trimColor = new THREE.Color(
      opts.packersTheme && mixHash(seed, 0x91e10da5) % 3 === 0
        ? '#f7d560'
        : wiTrimPalette[mixHash(seed, 0x517cc1b7) % wiTrimPalette.length],
    );

    const weatheredGray = new THREE.Color('#8a8376');
    const weatheredTrim = new THREE.Color('#beb6a6');
    const fadedSlateRoof = new THREE.Color('#6c6b68');
    const tintColor = opts.tintHex ? new THREE.Color(opts.tintHex) : null;

    const applyWisconsinMaterials = (target: THREE.Object3D, matWear: number) => {
      const localWorn = matWear > 0.05;
      target.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (!(obj.material instanceof THREE.MeshStandardMaterial)) return;
        const matName = (obj.material.name || '').toLowerCase();
        if (matName.includes('house_siding')) {
          const m = obj.material.clone();
          m.color.copy(sidingColor);
          if (localWorn && wearRes) {
            m.color.lerp(weatheredGray, 0.28 + matWear * 0.24);
            m.map = wearRes.wallTex;
            m.roughness = Math.min(0.97, 0.88 + matWear * 0.09);
            m.needsUpdate = true;
          }
          obj.material = m;
        } else if (matName.includes('house_brick')) {
          const m = obj.material.clone();
          m.color.copy(brickColor);
          if (localWorn && wearRes) {
            m.color.lerp(weatheredGray, 0.2 + matWear * 0.22);
            m.map = wearRes.wallTex;
            m.roughness = Math.min(0.98, 0.91 + matWear * 0.07);
            m.needsUpdate = true;
          }
          obj.material = m;
        } else if (matName.includes('house_roof')) {
          const m = obj.material.clone();
          m.color.copy(roofColor);
          if (localWorn && wearRes) {
            m.color.lerp(fadedSlateRoof, 0.22 + matWear * 0.24);
            m.map = wearRes.roofTex;
            m.roughness = Math.min(0.98, 0.92 + matWear * 0.06);
            m.needsUpdate = true;
          }
          obj.material = m;
        } else if (matName.includes('house_trim')) {
          const m = obj.material.clone();
          m.color.copy(trimColor);
          if (localWorn && wearRes) {
            m.color.lerp(weatheredTrim, 0.45 + matWear * 0.35);
            m.map = wearRes.wallTex;
            m.roughness = Math.min(0.94, 0.76 + matWear * 0.16);
            m.needsUpdate = true;
          }
          obj.material = m;
        } else if (matName.includes('house_shutter')) {
          const m = obj.material.clone();
          m.color.copy(shutterColor);
          if (localWorn) {
            m.color.lerp(weatheredGray, 0.22 + matWear * 0.2);
            m.roughness = 0.88;
          }
          obj.material = m;
        } else if (matName.includes('house_door')) {
          const m = obj.material.clone();
          m.color.copy(doorColor);
          if (localWorn) {
            m.color.lerp(weatheredGray, 0.2 + matWear * 0.18);
            m.roughness = 0.82;
          }
          obj.material = m;
        } else if (matName.includes('house_porch')) {
          if (localWorn) {
            const m = obj.material.clone();
            m.color.lerp(weatheredGray, 0.38);
            m.roughness = 0.95;
            obj.material = m;
          }
        } else if (matName.includes('house_lantern')) {
          if (localWorn && matWear > 0.62) {
            const m = obj.material.clone();
            m.color.set('#9c9688');
            m.emissive.set('#2a251d');
            m.emissiveIntensity = 0.08;
            m.roughness = 0.7;
            obj.material = m;
          }
        } else if (matName.includes('house_window')) {
          const m = obj.material.clone();
          m.roughness = localWorn ? 0.24 : 0.1;
          m.metalness = localWorn ? 0.14 : 0.22;
          m.envMapIntensity = localWorn ? 1.2 : 1.85;
          m.userData.wiHouseWindow = true;
          obj.material = m;
        }
      });
    };

    if (isWisconsinBlenderHouse) {
      applyWisconsinMaterials(cloned, wearLevel);
    } else {
      cloned.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const m = obj.material.clone();
          if (tintColor) {
            m.color.lerp(tintColor, 0.34);
          }
          if (isWorn) {
            m.color.lerp(weatheredGray, 0.26 + wearLevel * 0.22);
            m.roughness = Math.min(0.96, m.roughness + 0.22);
          }
          m.userData.houseWindows = true;
          obj.material = m;
        }
      });
    }

    root.add(cloned);

    // Record garage & front-step alignment metadata so MeshBuilders connects driveways & walkways cleanly!
    root.userData.frontWalkX = isBrickRanch ? houseShiftX + fitW * 0.05 : houseShiftX;
    root.userData.frontPorchZ = houseShiftZ + fitD * 0.44;
    if (isBrickRanch) {
      root.userData.garageLayout = 'attached';
      root.userData.garageX = houseShiftX + fitW * 0.29;
      root.userData.garageFrontZ = houseShiftZ + fitD * 0.38;
    } else if (hasDetachedGarage && garageAsset) {
      // Place a car-scaled detached Midwest garage at the back of the right-hand (+X) side driveway!
      const gar = garageAsset.scene.clone(true);
      const garW = Math.min(38, Math.max(32, targetW * 0.31));
      const garD = 44;
      const garH = 41; // eave ~26.5, gable peak ~39.5, door ~20.5 tall x 26 wide (fits full car/SUV!)
      const gsx = garW / Math.max(0.1, garageAsset.size.x);
      const gsy = garH / Math.max(0.1, garageAsset.size.y);
      const gsz = garD / Math.max(0.1, garageAsset.size.z);
      const garCenterX = targetW * 0.5 - garW * 0.44;
      const garCenterZ = -(targetD * 0.34 + 12);
      gar.scale.set(gsx, gsy, gsz);
      gar.position.set(
        garCenterX - garageAsset.center.x * gsx,
        -garageAsset.minY * gsy,
        garCenterZ - garageAsset.center.z * gsz,
      );
      applyWisconsinMaterials(gar, wearLevel);
      root.add(gar);
      root.userData.garageLayout = 'detached';
      root.userData.garageX = garCenterX;
      root.userData.garageFrontZ = garCenterZ + garD * 0.46;
    }

    // Subtle tactile 3D signs of wear on weathered Wisconsin homes (roof patches/tarps, foundation stain, boarded side window)
    if (isWisconsinBlenderHouse && isWorn && wearRes) {
      const wearVariant = mixHash(seed, 0x6c8e9cf5);

      // 1. Damp / weathered foundation stain band around the lower base
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(fitW * 0.86, Math.max(2.0, fitH * 0.042), fitD * 0.78),
        wearRes.dampSkirtMat,
      );
      skirt.position.set(houseShiftX, Math.max(1.0, fitH * 0.021), houseShiftZ - fitD * 0.04);
      skirt.receiveShadow = true;
      root.add(skirt);

      // 2. Roof repair patch or weathered blue-slate tarp on ~60% of worn homes
      if (wearLevel >= 0.5 || wearVariant % 5 < 3) {
        const useTarp = wearLevel >= 0.72 && wearVariant % 2 === 0;
        const patchW = fitW * (useTarp ? 0.28 : 0.24);
        const patchD = fitD * (useTarp ? 0.22 : 0.19);
        const patch = new THREE.Mesh(
          new THREE.BoxGeometry(patchW, 1.2, patchD),
          useTarp ? wearRes.tarpMat : wearRes.shinglePatchMat,
        );
        const sideSign = wearVariant % 3 === 0 ? -1 : 1;
        const slopeAngle = isFlatRanch ? 0.0 : isBrickRanch ? 0.26 : key === 'house_wi_craftsman' ? 0.46 : 0.4;
        const roofBaseY = isFlatRanch ? fitH * 0.80 : isBrickRanch ? fitH * 0.76 : fitH * 0.78;
        patch.position.set(houseShiftX + sideSign * fitW * 0.16, roofBaseY, houseShiftZ + fitD * 0.12);
        patch.rotation.x = slopeAngle;
        patch.rotation.z = isFlatRanch ? 0 : -sideSign * 0.05;
        patch.castShadow = true;
        patch.receiveShadow = true;
        root.add(patch);
      }

      // 3. Weathered timber boards across a side window on heavily worn fixer-uppers
      if (wearLevel >= 0.74) {
        const sideSign = (wearVariant >> 2) % 2 === 0 ? -1 : 1;
        const wallX = houseShiftX + sideSign * (fitW * (isBrickRanch ? 0.445 : 0.435));
        const winY = fitH * (isBrickRanch ? 0.44 : 0.34);
        for (let pi = 0; pi < 2; pi++) {
          const plank = new THREE.Mesh(
            new THREE.BoxGeometry(1.0, 2.3, fitD * 0.21),
            wearRes.plankMat,
          );
          plank.position.set(wallX, winY + (pi === 0 ? -2.0 : 2.1), houseShiftZ - fitD * 0.04);
          plank.rotation.x = (pi === 0 ? 0.1 : -0.09) * sideSign;
          plank.castShadow = true;
          root.add(plank);
        }
      }
    }

    return root;
  }

  /**
   * Clones a Blender-sculpted mid-poly hero vehicle shell in native Oshkosh GTR coordinates
   * (`+X` forward, `+Y` up, origin at `bodyGroup`) and binds live clearcoat paint, smoked glass,
   * reactive headlight/brake/reverse lenses, and police siren materials directly onto its sub-meshes.
   */
  cloneHeroVehicleBody(
    kind: VehicleKind,
    mats: {
      chassisMat: THREE.MeshPhysicalMaterial;
      glassMat: THREE.MeshPhysicalMaterial;
      headlightMat: THREE.MeshBasicMaterial;
      brakeLightMat: THREE.MeshBasicMaterial;
      reverseLightMat: THREE.MeshBasicMaterial;
      amberMat: THREE.MeshBasicMaterial;
      redBarMat?: THREE.MeshBasicMaterial;
      blueBarMat?: THREE.MeshBasicMaterial;
    },
  ): THREE.Group | null {
    const keyMap: Partial<Record<VehicleKind, string>> = {
      neon_coupe: 'hero_neon_coupe',
      exotic_hyper: 'hero_neon_coupe',
      cyber_muscle: 'hero_cyber_muscle',
      suv_luxury: 'hero_suv_luxury',
      cruiser_pd: 'hero_cruiser_pd',
    };
    const key = keyMap[kind];
    if (!key) return null;
    const asset = this.cache.get(key);
    if (!asset) return null;

    const cloned = asset.scene.clone(true);
    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const matName = ((obj.material as THREE.Material | undefined)?.name || obj.name || '').toLowerCase();
      obj.castShadow = !matName.includes('glass');
      obj.receiveShadow = true;

      if (matName.includes('body_paint')) {
        obj.material = mats.chassisMat;
      } else if (matName.includes('glass_cabin')) {
        obj.material = mats.glassMat;
        obj.renderOrder = 2;
      } else if (matName.includes('headlight_lens')) {
        obj.material = mats.headlightMat;
      } else if (matName.includes('taillight_lens')) {
        obj.material = mats.brakeLightMat;
      } else if (matName.includes('reverse_lens')) {
        obj.material = mats.reverseLightMat;
      } else if (matName.includes('amber_lens')) {
        obj.material = mats.amberMat;
      } else if (matName.includes('siren_red') && mats.redBarMat) {
        obj.material = mats.redBarMat;
      } else if (matName.includes('siren_blue') && mats.blueBarMat) {
        obj.material = mats.blueBarMat;
      } else if (obj.material instanceof THREE.MeshStandardMaterial) {
        const cm = obj.material.clone();
        if (matName.includes('body_secondary')) {
          cm.roughness = 0.2;
          cm.metalness = 0.35;
          cm.envMapIntensity = 1.6;
        } else if (matName.includes('trim_chrome')) {
          cm.roughness = 0.14;
          cm.metalness = 0.94;
          cm.envMapIntensity = 2.0;
        } else {
          cm.roughness = 0.62;
          cm.metalness = 0.22;
        }
        obj.material = cm;
      }
    });

    return cloned;
  }

  /** Clones a real sculpted commercial skyscraper or mid-rise `.glb` fitted to its block footprint. */
  cloneCommercialBuilding(
    isSkyscraper: boolean,
    variantIndex: number,
    targetW: number,
    targetD: number,
    targetH: number,
  ): THREE.Group | null {
    const list = isSkyscraper ? SKYSCRAPER_VARIANTS : COMMERCIAL_VARIANTS;
    const key = list[Math.abs(variantIndex) % list.length];
    const asset = this.cache.get(key);
    if (!asset) return null;

    const root = new THREE.Group();
    const cloned = asset.scene.clone(true);

    const sx = targetW / Math.max(0.1, asset.size.x);
    const sz = targetD / Math.max(0.1, asset.size.z);
    const sy = targetH / Math.max(0.1, asset.size.y);

    cloned.scale.set(sx, sy, sz);
    cloned.position.set(
      -asset.center.x * sx,
      -asset.minY * sy,
      -asset.center.z * sz,
    );

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    root.add(cloned);
    return root;
  }

  /** Clones a real `.glb` supermarket / farmers' market prop scaled to `targetHeight` & grounded at y=0. */
  cloneMarketProp(key: string, targetHeight: number, rotY = 0): THREE.Group | null {
    const asset = this.cache.get(key);
    if (!asset) return null;

    const root = new THREE.Group();
    const cloned = asset.scene.clone(true);
    const scale = targetHeight / Math.max(0.1, asset.size.y);

    cloned.scale.setScalar(scale);
    cloned.rotation.y = rotY;
    cloned.position.set(
      -asset.center.x * scale,
      -asset.minY * scale,
      -asset.center.z * scale,
    );

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    root.add(cloned);
    return root;
  }

  /**
   * Clones a sculpted Blender 4.0 Titletown District landmark `.glb`, fitted cleanly to
   * `(targetW, targetH, targetD)` and grounded at `y = 0`, with PBR polish & warm dusk window tagging.
   */
  cloneTitletownAsset(
    key:
      | 'titletown_ariens_hill'
      | 'titletown_hyvee_plaza'
      | 'titletown_playground'
      | 'titletown_lodge_kohler'
      | 'titletown_hinterland'
      | 'titletown_townhomes',
    targetW: number,
    targetD: number,
    targetH: number,
    rotY = 0,
  ): THREE.Group | null {
    const asset = this.cache.get(key);
    if (!asset) return null;

    const root = new THREE.Group();
    const inner = new THREE.Group();
    const cloned = asset.scene.clone(true);

    const sx = targetW / Math.max(0.1, asset.size.x);
    const sy = targetH / Math.max(0.1, asset.size.y);
    const sz = targetD / Math.max(0.1, asset.size.z);

    cloned.scale.set(sx, sy, sz);
    cloned.position.set(
      -asset.center.x * sx,
      -asset.minY * sy,
      -asset.center.z * sz,
    );

    cloned.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const rawMat = obj.material as THREE.MeshStandardMaterial | undefined;
      const matName = (rawMat?.name || obj.name || '').toLowerCase();
      obj.castShadow = !matName.includes('warm_glow') && !matName.includes('fire_glow');
      obj.receiveShadow = true;

      if (!(rawMat instanceof THREE.MeshStandardMaterial)) return;
      const m = rawMat.clone();

      if (matName.includes('window_warm')) {
        m.color.set('#385778');
        m.emissive.set('#ffe4a0');
        m.emissiveIntensity = 0.44;
        m.roughness = 0.12;
        m.metalness = 0.28;
        m.envMapIntensity = 1.65;
        m.userData.wiHouseWindow = true;
      } else if (matName.includes('fire_glow')) {
        m.color.set('#fb923c');
        m.emissive.set('#ff7b1c');
        m.emissiveIntensity = 2.8;
        m.roughness = 0.35;
      } else if (matName.includes('warm_glow')) {
        m.color.set('#fff3c4');
        m.emissive.set('#fde047');
        m.emissiveIntensity = 2.35;
        m.roughness = 0.25;
      } else if (matName.includes('chrome')) {
        m.roughness = 0.14;
        m.metalness = 0.94;
        m.envMapIntensity = 2.2;
      } else if (matName.includes('copper')) {
        m.roughness = 0.16;
        m.metalness = 0.92;
        m.envMapIntensity = 2.1;
      } else if (matName.includes('steel')) {
        m.roughness = 0.3;
        m.metalness = 0.72;
        m.envMapIntensity = 1.45;
      } else if (matName.includes('gold')) {
        m.roughness = 0.28;
        m.metalness = 0.32;
        m.envMapIntensity = 1.35;
      } else if (matName.includes('snow')) {
        m.roughness = 0.6;
        m.metalness = 0.04;
        m.envMapIntensity = 1.1;
      } else {
        m.envMapIntensity = 0.9;
      }
      obj.material = m;
    });

    inner.add(cloned);
    inner.rotation.y = rotY;
    root.add(inner);
    return root;
  }
}
