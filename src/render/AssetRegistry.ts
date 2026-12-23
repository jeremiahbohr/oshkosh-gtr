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

export const HOUSE_VARIANTS = [
  'house_wi_foursquare',
  'house_wi_craftsman',
  'house_a',
  'house_wi_colonial',
  'house_wi_foursquare',
  'house_b',
  'house_wi_craftsman',
  'house_c',
  'house_wi_colonial',
  'house_d',
  'house_wi_foursquare',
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

  // Blender 4.0 Mid-Poly Wisconsin Homes + Suburban Single-Family Homes
  house_wi_foursquare: '/models/houses/house_wi_foursquare.glb',
  house_wi_craftsman: '/models/houses/house_wi_craftsman.glb',
  house_wi_colonial: '/models/houses/house_wi_colonial.glb',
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
};

export class AssetRegistry {
  private readonly loader = new GLTFLoader();
  private readonly dracoLoader = new DRACOLoader();
  private readonly cache = new Map<string, LoadedAsset>();
  private readonly sharedMaps = new Map<string, THREE.CanvasTexture>();
  private loaded = false;

  constructor() {
    this.dracoLoader.setDecoderPath(assetUrl('/draco/'));
    this.dracoLoader.setDecoderConfig({ type: 'wasm' });
    this.loader.setDRACOLoader(this.dracoLoader);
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

  /** Clones a real single-family suburban `.glb` house fitted tightly to its lot & street facing with optional neighborhood color tint. */
  cloneHouse(
    variantIndex: number,
    targetW: number,
    targetD: number,
    facing: 'north' | 'south' | 'east' | 'west' = 'south',
    tintHex?: string,
  ): THREE.Group | null {
    const key = HOUSE_VARIANTS[Math.abs(variantIndex) % HOUSE_VARIANTS.length];
    const asset = this.cache.get(key);
    if (!asset) return null;

    const root = new THREE.Group();
    const cloned = asset.scene.clone(true);

    const sx = targetW / Math.max(0.1, asset.size.x);
    const sz = targetD / Math.max(0.1, asset.size.z);
    // Keep roof pitch natural & cozy (never stretched flat like a warehouse!)
    const sy = Math.min(sx, sz) * 1.15;

    cloned.scale.set(sx, sy, sz);
    cloned.position.set(
      -asset.center.x * sx,
      -asset.minY * sy,
      -asset.center.z * sz,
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

    const isWisconsinBlenderHouse = key.startsWith('house_wi_');
    const wiSidingPalette = [
      '#efe6d5', // heritage cream
      '#b7c9b8', // Wisconsin sage
      '#b6cadb', // Lake Winnebago slate blue
      '#e9d2ad', // warm butter ochre
      '#d8c3ab', // cedar sand
      '#f4f5f7', // classic clapboard white
      '#c7796d', // heritage barn red
      '#d3d9e2', // cool dovegrey
    ];
    const wiTint = isWisconsinBlenderHouse
      ? new THREE.Color(wiSidingPalette[Math.abs(variantIndex) % wiSidingPalette.length])
      : null;
    const tintColor = tintHex ? new THREE.Color(tintHex) : null;

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material instanceof THREE.MeshStandardMaterial) {
          if (isWisconsinBlenderHouse) {
            const matName = (obj.material.name || '').toLowerCase();
            if (matName.includes('house_siding') && wiTint) {
              const m = obj.material.clone();
              m.color.copy(wiTint);
              obj.material = m;
            } else if (matName.includes('house_window')) {
              const m = obj.material.clone();
              m.roughness = 0.1;
              m.metalness = 0.22;
              m.envMapIntensity = 1.85;
              m.userData.wiHouseWindow = true;
              obj.material = m;
            }
          } else {
            if (tintColor) {
              const m = obj.material.clone();
              m.color.lerp(tintColor, 0.34);
              obj.material = m;
            }
            // Lets CityNightLights light legacy palette house windows after dark.
            obj.material.userData.houseWindows = true;
          }
        }
      }
    });

    root.add(cloned);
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
}
