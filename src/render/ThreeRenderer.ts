/**
 * ThreeRenderer — Full 3D WebGL GTA renderer for the 7800 × 6000 Bohr Bay world.
 *
 * Features:
 * - Continuous 24-hour Day/Night cycle (`DayNightLighting`: sunrise, bright day, sunset, neon night)
 * - Selective HDR Neon Bloom + PMREM clearcoat reflections + soft tracking shadow map
 * - Asymmetric & curved road segments, Cypress River + 3 bridges, Vault Plaza animated Water Fountain,
 *   Enterable Neon Mart Grocery + Parking Lot, Closed-Off Street Market, Central Park & Ocean Pier
 * - Uniformed arresting Neon PD Officers, swimming Jon Jon, sinking cars, splash & crash debris FX
 * - Rotating corner GTA neon radar
 */

import * as THREE from 'three';
import { SunLight } from 'three/examples/jsm/lights/SunLight.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { DEFAULT_PLAYER_AVATAR, isBoatVehicle, isPlaneVehicle, VEHICLE_SPECS } from '../engine/Catalog';
import type { CityMap, RoofField } from '../engine/CityMap';
import { LAMBEAU_APPROACH, LAMBEAU_ENCLAVE, TITLETOWN_ZONE } from '../engine/LambeauBlueprint';
import { buildTitletownAndNeighborhood, type TitletownRig } from './TitletownBuilders';
import { buildFoxValleyCampusGrounds, buildLectureHallInterior, updateCampusWindowGlow } from './CampusBuilders';
import { clamp, lerp } from '../shared/math';
import type {
  CityId,
  DistrictId,
  DynamicPropEntity,
  LectureHallProp,
  NpcEntity,
  PickupEntity,
  PlayerAvatarConfig,
  PlayerState,
  VehicleEntity,
  VehicleKind,
  WorldEvent,
  WorldState,
} from '../shared/types';

function isQuietResidentialDistrict(d: DistrictId): boolean {
  return d === 'palm_heights' || d === 'east_lakefront' || d === 'west_suburbs' || d === 'south_park';
}
import { type AssetRegistry, CHARACTER_VARIANTS } from './AssetRegistry';
import { CityNightLights } from './CityNightLights';
import { DayNightLighting } from './DayNightLighting';
import { DynamicEnvironment } from './DynamicEnvironment';
import { applyFoliageWindShader, SHARED_FOLIAGE_WIND } from './FoliageShaders';
import {
  GRAPHICS_PRESETS,
  type GraphicsPresetConfig,
  type GraphicsPresetId,
  loadGraphicsPreset,
  saveGraphicsPreset,
} from './GraphicsQuality';
import { HalfResGTAOPass } from './HalfResGTAOPass';
import {
  buildArcadeInterior,
  buildBoutiqueInterior,
  buildBullseyeMarketInterior,
  buildCornerStoreInterior,
  buildDebsTavernInterior,
  buildDinerInterior,
  buildGasStationInterior,
  buildGunShopInterior,
  buildJonJonHouseInterior,
  buildParkingGarageInterior,
} from './InteriorBuilders';
import {
  buildCentralPark,
  buildCoastalFerrisWheel,
  buildCypressRiverAndBridges,
  buildEaaParkedAirplanes,
  buildOshkoshDrawbridgeRig,
  type DrawbridgeVisualRig,
  buildLambeauNorthComplex,
  type LambeauNorthRig,
  buildOshkoshMarinaComplex,
  type OshkoshMarinaRig,
  buildNorthJacksonPortalGantry,
  buildDynamicPropMesh,
  buildEnterableGroceryStore,
  buildGasStation,
  buildIntersectionTrafficControls,
  buildMarinaLighthouse,
  buildOceanBoardwalk,
  buildParkingLotMesh,
  buildStreetMarket,
  buildVaultWaterFountain,
  buildWorldPropsAndPier,
  createFlowingRiverTexture,
  type TrafficLightVisual,
} from './LandmarkBuilders';
import {
  buildFragGrenadeMesh,
  buildPlayerCharacter,
  buildSculptedBuilding,
  buildSculptedPalm,
  buildTier4Character,
  buildWeaponPickupMesh,
  type CharacterVisual,
} from './MeshBuilders';
import {
  buildSculptedVehicle,
  syncVehicleDriverVisual,
  type VehicleVisual,
} from './VehicleBuilders';
import {
  applyTexturePackAnisotropy,
  type CityTexturePack,
  createCityTextures,
  createViceEnvironmentMap,
} from './ProceduralTextures';
import {
  applyInteriorParallaxShader,
  createInteriorParallaxUniforms,
} from './InteriorParallaxShader';
import {
  createRealisticWaterMaterial,
  createRealisticWaterUniforms,
} from './RealisticWater';
import { measureRoofField } from './RoofSampler';
import type { ThirdPersonCamera } from './ThirdPersonCamera';
import { applyWetAsphaltShader, createWetAsphaltUniforms } from './WetAsphaltShader';

/** Body drop and leg pose for Fox Valley Campus students sitting on the lawn or a bench. */
const CAMPUS_SIT_GRASS_Y = -9.5;
const CAMPUS_SIT_GRASS_LEG = 1.55;
const CAMPUS_SIT_GRASS_KNEE = -0.35;
const CAMPUS_SIT_BENCH_Y = -4.6;

interface DebrisBlock {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rotVx: number;
  rotVy: number;
  gravity: number;
  bounce: number;
  baseScale: number;
  life: number;
  maxLife: number;
}

interface EnergyDome {
  mesh: THREE.Mesh;
  maxRadius: number;
  life: number;
  maxLife: number;
}

interface BloodDecal {
  mesh: THREE.Mesh;
  mat: THREE.MeshPhysicalMaterial;
  targetScale: number;
  age: number;
  maxAge: number;
}

interface BloodDroplet {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

interface TireSkidMark {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
}

interface BloodMistPuff {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
  age: number;
  maxAge: number;
}

interface OutdoorChunk {
  group: THREE.Group;
  cx: number;
  cz: number;
}

type ActiveInteriorKind = Exclude<WorldState['interior'], 'none'>;

export interface RenderStats {
  drawCalls: number;
  triangles: number;
  activeChunks: number;
  totalChunks: number;
  loadedInteriors: ActiveInteriorKind[];
}

export class ThreeRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly assets: AssetRegistry;
  private readonly textures: CityTexturePack;
  private readonly riverTexture: THREE.CanvasTexture;
  private readonly oceanWaveMeshes: Array<{ mesh: THREE.Mesh; phase: number; baseX: number }> = [];
  private readonly dayNight: DayNightLighting;
  private readonly nightLights = new CityNightLights();
  private readonly minimapCtx: CanvasRenderingContext2D | null;

  /** Swappable outdoor city static container (disposed & rebuilt when traveling between cities). */
  private readonly outdoorCityGroup = new THREE.Group();
  /** Outdoor dynamic entities container (hidden in 1 toggle whenever Jon Jon steps indoors). */
  private readonly outdoorDynamicGroup = new THREE.Group();
  /** Lazily constructed interior scenes (built on first entry, cached, toggled by state.interior). */
  private readonly interiorGroups = new Map<ActiveInteriorKind, THREE.Group>();
  /** Coarse spatial chunks (1200×1200) for distance culling of outdoor buildings & trees. */
  private readonly outdoorChunks: OutdoorChunk[] = [];
  private loadedCityId: CityId | null = null;
  private lastCullX = Number.NaN;
  private lastCullZ = Number.NaN;
  private lastInteriorState: WorldState['interior'] | null = null;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gtaoPass: HalfResGTAOPass | null = null;
  private smaaPass: SMAAPass | null = null;
  private activeCamera: THREE.PerspectiveCamera | null = null;
  private composerSamples = -1;
  private composerPixelRatio = -1;
  private composerHasDepth = false;

  private qualityPreset: GraphicsPresetConfig;
  private readonly dynamicEnv: DynamicEnvironment;
  private readonly wetAsphaltUniforms = createWetAsphaltUniforms();
  private readonly waterUniforms = createRealisticWaterUniforms();
  private readonly interiorParallaxUniforms = createInteriorParallaxUniforms();
  private viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
  private viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 720;

  private readonly vehicleVisuals = new Map<string, VehicleVisual>();
  private readonly npcVisuals = new Map<string, CharacterVisual | THREE.Group>();
  private readonly projectileMeshes = new Map<string, THREE.Object3D>();
  private readonly pickupMeshes = new Map<string, THREE.Object3D>();
  private readonly spikeStripMeshes = new Map<string, THREE.Group>();
  private readonly dynamicPropMeshes = new Map<string, THREE.Group>();
  private readonly poiBeacons = new Map<string, THREE.Group>();
  private readonly debrisMatCache = new Map<string, THREE.MeshBasicMaterial>();
  private chopperGroup: THREE.Group | null = null;
  private chopperRotor: THREE.Object3D | null = null;
  private chopperSpotCone: THREE.Mesh | null = null;
  private ferrisWheelMesh: THREE.Object3D | null = null;
  private lighthouseBeam: THREE.Object3D | null = null;
  private streetMarketGroup: THREE.Group | null = null;
  private lastDestroyedStallsKey = '';
  private facadeMats: THREE.MeshStandardMaterial[] = [];
  private roadMat: THREE.MeshStandardMaterial | null = null;

  /** Tier 4 drifting 3D cumulus cloud deck & dynamic rainstorm system (1 draw call for 2,200 rain streaks!). */
  private readonly cloudGroup = new THREE.Group();
  private readonly cloudSprites: Array<{
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    offsetX: number;
    offsetZ: number;
    speed: number;
    y: number;
  }> = [];
  private rainLines: THREE.LineSegments | null = null;
  private rainPositions: Float32Array | null = null;
  private rainMat: THREE.LineBasicMaterial | null = null;
  private snowPoints: THREE.Points | null = null;
  private snowPositions: Float32Array | null = null;
  private snowMat: THREE.PointsMaterial | null = null;
  private rainBlend = 0;
  private drawbridgeRig: DrawbridgeVisualRig | null = null;
  private lambeauRig: LambeauNorthRig | null = null;
  private titletownRig: TitletownRig | null = null;
  private marinaRig: OshkoshMarinaRig | null = null;
  private oshkoshTurfMats: Array<{ mat: THREE.MeshStandardMaterial; baseColor: THREE.Color }> = [];
  private oshkoshRoofMat: THREE.MeshStandardMaterial | null = null;
  private lastWinterPedMode = false;

  private readonly debris: DebrisBlock[] = [];
  private readonly domes: EnergyDome[] = [];
  private readonly bloodDecals: BloodDecal[] = [];
  private readonly bloodMists: BloodMistPuff[] = [];
  private readonly bloodDroplets: BloodDroplet[] = [];
  private readonly skidMarks: TireSkidMark[] = [];
  private bloodSplatterVariants: THREE.CanvasTexture[] = [];
  private bloodMistTex: THREE.CanvasTexture | null = null;
  private readonly decalPlaneGeo = new THREE.PlaneGeometry(1, 1);
  private readonly bloodDropGeo = new THREE.SphereGeometry(0.65, 6, 5);
  private readonly bloodDropMat = new THREE.MeshPhysicalMaterial({
    color: '#991b1b',
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  private readonly skidGeo = new THREE.PlaneGeometry(7.2, 2.1);
  private readonly skidMat = new THREE.MeshBasicMaterial({
    color: '#0c0e14',
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  private jonJonVisual!: CharacterVisual;
  private lastPlayerAvatarKey = '';
  private missionBeacon!: THREE.Group;
  private gpsBeacon!: THREE.Group;
  private skyDome!: THREE.Mesh;
  private sunKeyLight!: SunLight;
  private hemiLight!: THREE.HemisphereLight;
  private sirenLight!: THREE.PointLight;
  private playerGlowLight!: THREE.PointLight;
  private headlightSpot!: THREE.SpotLight;
  private headlightTarget!: THREE.Object3D;
  private animTime = 0;
  private fountainSplashTimer = 0;
  private meleeSwingTimer = 0;
  private punchHandRight = true;
  private firePoseTimer = 0;
  private fireRecoilTimer = 0;

  private readonly blockGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly boltGeo = new THREE.BoxGeometry(8.5, 0.32, 0.32);
  private readonly empBoltGeo = new THREE.SphereGeometry(2.1, 10, 8);
  private readonly tailgateCupGeo = new THREE.CylinderGeometry(0.95, 0.68, 2.4, 8);
  private readonly tailgateCupMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    roughness: 0.35,
  });
  private readonly pickupGeo = new THREE.OctahedronGeometry(6.2, 0);
  private readonly cashWadStackGeo = new THREE.BoxGeometry(10.5, 3.6, 5.4);
  private readonly cashWadBandGeo = new THREE.BoxGeometry(2.4, 3.85, 5.75);
  private readonly cashWadAuraGeo = new THREE.RingGeometry(4.2, 7.2, 16);
  private cashWadMaterials: {
    topMat: THREE.MeshStandardMaterial;
    sideMat: THREE.MeshStandardMaterial;
    bandMat: THREE.MeshStandardMaterial;
    auraMat: THREE.MeshBasicMaterial;
  } | null = null;
  private trafficLights: TrafficLightVisual[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    city: CityMap,
    minimapCanvas: HTMLCanvasElement | null,
    assets: AssetRegistry,
  ) {
    this.assets = assets;
    this.qualityPreset = GRAPHICS_PRESETS[loadGraphicsPreset()];
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, this.qualityPreset.maxPixelRatio),
    );
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    // Lets the sun disc be clipped at the horizon (only materials with clippingPlanes pay for it).
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c0720');
    this.scene.fog = new THREE.FogExp2('#170c32', 0.00032);
    this.scene.environment = createViceEnvironmentMap(this.renderer);
    this.dynamicEnv = new DynamicEnvironment(this.renderer);
    this.scene.add(this.outdoorCityGroup, this.outdoorDynamicGroup);

    this.textures = createCityTextures();
    applyTexturePackAnisotropy(
      this.textures,
      this.qualityPreset.anisotropy,
      this.renderer.capabilities.getMaxAnisotropy(),
    );
    this.riverTexture = createFlowingRiverTexture();
    this.dayNight = new DayNightLighting(city.width * 0.5, city.height * 0.5);
    this.minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

    this.setupLightingAndSky(city);
    this.setupCloudsAndWeather();
    this.buildStaticCity(city);
    this.buildJonJon();
    this.buildMissionBeacon();
  }

  getGraphicsPreset(): GraphicsPresetId {
    return this.qualityPreset.id;
  }

  getGraphicsConfig(): GraphicsPresetConfig {
    return this.qualityPreset;
  }

  /** Hot-swaps Graphics & Realism quality preset live at runtime with zero page reload. */
  setGraphicsPreset(id: GraphicsPresetId): GraphicsPresetConfig {
    const cfg = GRAPHICS_PRESETS[id];
    this.qualityPreset = cfg;
    saveGraphicsPreset(id);

    const targetDpr = Math.min(window.devicePixelRatio || 1, cfg.maxPixelRatio);
    this.renderer.setPixelRatio(targetDpr);
    this.renderer.setSize(this.viewportWidth, this.viewportHeight, false);

    applyTexturePackAnisotropy(
      this.textures,
      cfg.anisotropy,
      this.renderer.capabilities.getMaxAnisotropy(),
    );

    // Reallocate SunLight Cascaded Shadow Map atlas if mapSize or cascade distance changed
    if (this.sunKeyLight) {
      this.sunKeyLight.shadow.camera.far = cfg.shadowFar;
      if (this.sunKeyLight.shadow.mapSize.x !== cfg.shadowMapSize) {
        this.sunKeyLight.shadow.mapSize.set(cfg.shadowMapSize, cfg.shadowMapSize);
        if (this.sunKeyLight.shadow.map) {
          this.sunKeyLight.shadow.map.dispose();
          this.sunKeyLight.shadow.map = null;
        }
      }
    }

    // Force immediate chunk visibility refresh with new draw distance
    this.lastCullX = Number.NaN;
    this.lastCullZ = Number.NaN;

    // Update or rebuild EffectComposer if MSAA sample count, DPR, or GTAO depth attachment changed
    if (
      this.composer &&
      (this.composerSamples !== cfg.msaaSamples ||
        this.composerHasDepth !== cfg.enableGtao ||
        Math.abs(this.composerPixelRatio - targetDpr) > 0.001)
    ) {
      this.disposeComposer();
    } else {
      if (this.gtaoPass) {
        this.gtaoPass.enabled = cfg.enableGtao;
        if (cfg.enableGtao) {
          this.gtaoPass.configureQuality(cfg.gtaoScale, cfg.gtaoSamples);
        }
      }
      if (this.smaaPass) {
        this.smaaPass.enabled = cfg.enableSmaa;
      }
    }

    return cfg;
  }

  private disposeComposer(): void {
    if (!this.composer) return;
    this.gtaoPass?.dispose();
    this.gtaoPass = null;
    this.bloomPass?.dispose();
    this.bloomPass = null;
    this.smaaPass = null;
    this.composer.renderTarget1.depthTexture?.dispose();
    this.composer.renderTarget2.depthTexture?.dispose();
    this.composer.dispose();
    this.composer = null;
  }

  /** Current 0..1 rainstorm intensity (drives wet asphalt reflections & rain audio). */
  getRainBlend(): number {
    return this.rainBlend;
  }

  /**
   * Multi-city lifecycle hook: cleanly disposes the current city's GPU geometry/materials
   * and mounts a new `CityMap` package (enabling seamless mid-game travel to City 2 & City 3).
   */
  loadCity(city: CityMap): void {
    this.disposeOutdoorCity();
    this.buildStaticCity(city);
    this.lastCullX = Number.NaN;
    this.lastCullZ = Number.NaN;
  }

  /** Disposes static outdoor city geometry/buffers & clears outdoor dynamic visuals. */
  disposeOutdoorCity(): void {
    const disposeNode = (obj: THREE.Object3D): void => {
      for (const child of obj.children) disposeNode(child);
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        if (!obj.geometry?.userData?.sharedAsset) {
          obj.geometry?.dispose();
        }
      }
    };
    while (this.outdoorCityGroup.children.length > 0) {
      const child = this.outdoorCityGroup.children[0];
      disposeNode(child);
      this.outdoorCityGroup.remove(child);
    }
    for (const vis of this.vehicleVisuals.values()) {
      this.outdoorDynamicGroup.remove(vis.group);
    }
    this.vehicleVisuals.clear();
    for (const vis of this.npcVisuals.values()) {
      const root = vis instanceof THREE.Group ? vis : vis.group;
      this.scene.remove(root);
      this.outdoorDynamicGroup.remove(root);
    }
    this.npcVisuals.clear();
    for (const mesh of this.pickupMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.pickupMeshes.clear();
    for (const mesh of this.projectileMeshes.values()) {
      this.scene.remove(mesh);
    }
    this.projectileMeshes.clear();
    for (const mesh of this.dynamicPropMeshes.values()) {
      this.outdoorDynamicGroup.remove(mesh);
    }
    this.dynamicPropMeshes.clear();
    for (const grp of this.spikeStripMeshes.values()) {
      this.outdoorDynamicGroup.remove(grp);
    }
    this.spikeStripMeshes.clear();
    this.outdoorChunks.length = 0;
    this.oceanWaveMeshes.length = 0;
    this.poiBeacons.clear();
    this.trafficLights = [];
    this.facadeMats = [];
    this.nightLights.dispose();
    this.streetMarketGroup = null;
    this.ferrisWheelMesh = null;
    this.lighthouseBeam = null;
    this.drawbridgeRig = null;
    this.lambeauRig = null;
    this.titletownRig = null;
    this.marinaRig = null;
    this.oshkoshTurfMats = [];
    this.oshkoshRoofMat = null;
    for (const grp of this.interiorGroups.values()) {
      this.scene.remove(grp);
    }
    this.interiorGroups.clear();
    this.lastInteriorState = null;
  }

  getRenderStats(): RenderStats {
    let activeChunks = 0;
    for (const c of this.outdoorChunks) {
      if (c.group.visible) activeChunks++;
    }
    return {
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      activeChunks,
      totalChunks: this.outdoorChunks.length,
      loadedInteriors: Array.from(this.interiorGroups.keys()),
    };
  }

  resize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
    this.renderer.setSize(this.viewportWidth, this.viewportHeight, false);
    if (this.composer && this.bloomPass) {
      this.composer.setSize(this.viewportWidth, this.viewportHeight);
      this.bloomPass.setSize(
        Math.max(1, Math.floor(this.viewportWidth / 2)),
        Math.max(1, Math.floor(this.viewportHeight / 2)),
      );
    }
  }

  ingestEvents(events: WorldEvent[], camera: ThirdPersonCamera): void {
    for (const ev of events) {
      if (ev.type === 'impact') {
        camera.addShake(ev.intensity * 3.5);
        this.spawnDebrisBurst(
          ev.x,
          12,
          ev.y,
          ['#f8fafc', '#fbbf24', '#94a3b8'],
          Math.round(5 + ev.intensity * 6),
          1.8,
          125,
        );
      } else if (ev.type === 'explosion') {
        camera.addShake(14.0);
        this.spawnEnergyDome(ev.x, ev.y, ev.radius * 0.72, ev.color, false);
        this.spawnDebrisBurst(
          ev.x,
          16,
          ev.y,
          ['#ff6b00', '#facc15', '#ef4444', '#fde047', '#1e293b'],
          28,
          5.5,
          260,
          0,
          0,
          1.1,
        );
      } else if (ev.type === 'tire_pop') {
        camera.addShake(7.5);
        this.spawnDebrisBurst(ev.x, 5, ev.y, ['#facc15', '#f97316', '#1e293b'], 18, 2.6, 165, 0, 0, 0.7);
      } else if (ev.type === 'melee_swing') {
        this.meleeSwingTimer = 0.42;
        this.firePoseTimer = 1.45;
        this.punchHandRight = !this.punchHandRight;
        this.spawnDebrisBurst(
          ev.x,
          14.5,
          ev.y,
          ['#ffffff', '#e2e8f0'],
          4,
          1.4,
          55,
          0,
          0,
          0.16,
        );
      } else if (ev.type === 'grenade_bounce') {
        this.spawnDebrisBurst(ev.x, 4, ev.y, ['#94a3b8', '#64748b'], 4, 1.5, 45, 0, 0, 0.3);
      } else if (ev.type === 'shot') {
        const jPos = this.jonJonVisual?.group.position;
        if (
          jPos &&
          ev.weaponId !== 'frag_grenade' &&
          Math.hypot(ev.x - jPos.x, ev.y - jPos.z) < 35
        ) {
          this.firePoseTimer = 0.65;
          this.fireRecoilTimer = 0.12;
        }
        if (ev.weaponId !== 'frag_grenade') {
          // Crisp muzzle flash + smoke wisp + brass shell casing (zero neon confetti)
          this.spawnDebrisBurst(
            ev.x,
            15.5,
            ev.y,
            ['#fff3b0', '#ff9f1c', '#ff6b00'],
            3,
            1.35,
            55,
            Math.cos(ev.angle) * 85,
            Math.sin(ev.angle) * 85,
            0.075,
          );
          this.spawnDebrisBurst(
            ev.x,
            16,
            ev.y,
            ['#cbd5e1', '#94a3b8'],
            2,
            1.6,
            28,
            0,
            0,
            0.38,
          );
          if (
            ev.weaponId === 'pulse_pistol' ||
            ev.weaponId === 'scatter_shotgun' ||
            ev.weaponId === 'plasma_smg' ||
            ev.weaponId === 'pulse_carbine'
          ) {
            const sideAng = ev.angle + Math.PI / 2;
            this.spawnDebrisBurst(
              ev.x,
              15,
              ev.y,
              ['#eab308'],
              1,
              0.55,
              25,
              Math.cos(sideAng) * 58,
              Math.sin(sideAng) * 58,
              0.45,
            );
          }
        }
      } else if (ev.type === 'ped_hit') {
        camera.addShake(2.8);
        this.spawnBloodSplatter(ev.x, ev.y, ev.vx, ev.vy);
      } else if (ev.type === 'water_splash') {
        this.spawnDebrisBurst(
          ev.x,
          6,
          ev.y,
          ['#e0f2fe', '#67e8f9', '#38bdf8', '#ffffff'],
          Math.round(7 + ev.intensity * 9),
          3.4,
          115 * ev.intensity,
          0,
          0,
          0.72,
        );
      } else if (ev.type === 'car_sunk') {
        camera.addShake(5.5);
        this.spawnDebrisBurst(
          ev.x,
          8,
          ev.y,
          ['#ffffff', '#bae6fd', '#06b6d4', '#38bdf8'],
          20,
          4.8,
          165,
          0,
          0,
          0.95,
        );
      } else if (ev.type === 'carjack_fought_off') {
        camera.addShake(4.2);
        this.spawnDebrisBurst(ev.x, 16, ev.y, ['#facc15', '#fb7185'], 8, 2.5, 90, 0, 0, 0.5);
      } else if (ev.type === 'crash') {
        camera.addShake(ev.intensity * 6.8);
        const palette = ev.isBuilding
          ? [ev.carColor, '#94a3b8', '#ffb020', '#475569']
          : [ev.carColor, '#ffb020', '#00f0ff', '#334155', '#e2e8f0'];
        const count = Math.round(12 + ev.intensity * 10);
        this.spawnDebrisBurst(ev.x, 11, ev.y, palette, count, 3.6, 175 * ev.intensity, 0, 0, 0.85);
      } else if (ev.type === 'vehicle_wreck') {
        camera.addShake(11.5);
        this.spawnEnergyDome(ev.x, ev.y, 72, '#ff6b00', false);
        this.spawnDebrisBurst(
          ev.x,
          14,
          ev.y,
          ['#ff6b00', '#facc15', '#ff2e93', ev.color, '#1e293b'],
          24,
          5.2,
          230,
          0,
          0,
          1.25,
        );
      } else if (ev.type === 'emp_blast') {
        camera.addShake(7.5);
        this.spawnEnergyDome(ev.x, ev.y, ev.radius, '#a855f7', true);
      } else if (ev.type === 'prop_smash') {
        camera.addShake(ev.intensity * 1.4);
        this.spawnDebrisBurst(
          ev.x,
          12,
          ev.y,
          [ev.color, '#f8fafc', '#d4a373'],
          10,
          2.2,
          130,
          0,
          0,
          0.65,
        );
      } else if (ev.type === 'tailgate_toss') {
        if (this.debris.length < 220) {
          const dur = 0.65;
          const mesh = new THREE.Mesh(this.blockGeo, this.getDebrisMaterial(ev.color, 1.35));
          mesh.scale.setScalar(2.4);
          mesh.position.set(ev.fromX, 18, ev.fromY);
          this.scene.add(mesh);
          this.debris.push({
            mesh,
            vx: (ev.toX - ev.fromX) / dur,
            vy: 145,
            vz: (ev.toY - ev.fromY) / dur,
            rotVx: 9,
            rotVy: 7,
            gravity: 430,
            bounce: 0.2,
            baseScale: 2.4,
            life: dur,
            maxLife: dur,
          });
        }
      }
    }
  }

  render(
    state: WorldState,
    city: CityMap,
    cam: ThirdPersonCamera,
    dt: number,
    isAiming = false,
    cullFocus?: { x: number; y: number },
    creatorPreview = false,
  ): void {
    if (this.loadedCityId !== city.cityId) {
      this.loadCity(city);
    }
    this.animTime += dt;
    this.rainBlend = state.weatherRainBlend ?? 0;
    this.ensureComposer(cam.camera);

    const inInterior = state.interior !== 'none';
    const isSnowing = state.weather === 'snow';
    const focusX = cullFocus?.x ?? state.player.x;
    const focusY = cullFocus?.y ?? state.player.y;

    // Live 3D Avatar sync: rebuild player mesh immediately if customization changed
    const avatarKey = JSON.stringify(state.player.avatar);
    const avatarChanged = avatarKey !== this.lastPlayerAvatarKey;
    if (avatarChanged) {
      this.rebuildPlayerVisual(state.player.avatar);
      this.lastPlayerAvatarKey = avatarKey;
    }

    // 1. Toggle indoor/outdoor scene isolation & lazy-build interiors on first entry
    if (this.lastInteriorState !== state.interior) {
      this.lastInteriorState = state.interior;
      this.outdoorCityGroup.visible = !inInterior;
      this.outdoorDynamicGroup.visible = !inInterior;
      this.skyDome.visible = !inInterior;
      this.cloudGroup.visible = !inInterior;
      if (this.rainLines) this.rainLines.visible = !inInterior && !isSnowing && this.rainBlend > 0.04;
      if (this.snowPoints) this.snowPoints.visible = !inInterior && isSnowing && this.rainBlend > 0.04;
      this.dayNight.sunMesh.visible = !inInterior;
      this.sunKeyLight.visible = !inInterior;

      for (const [kind, grp] of this.interiorGroups) {
        grp.visible = kind === state.interior;
      }
      if (state.interior !== 'none') {
        const activeInterior = this.ensureInteriorBuilt(state.interior, city.cityId);
        activeInterior.visible = true;
      }
    }

    if (!inInterior) {
      // Continuous 24-hour Day/Night atmosphere + weather overcast blend (driven by WorldSimulation!)
      this.skyDome.position.set(focusX, 0, focusY);
      this.dayNight.update(
        state.timeOfDay,
        focusX,
        focusY,
        this.scene,
        this.sunKeyLight,
        this.hemiLight,
        this.facadeMats,
        (strength) => {
          if (this.bloomPass) this.bloomPass.strength = strength;
        },
        this.rainBlend,
        cam.camera.position,
        this.animTime,
      );
      this.dynamicEnv.update(
        this.scene,
        this.dayNight.getEnvironmentProbeState(state.timeOfDay, this.rainBlend),
        this.qualityPreset.iblUpdateIntervalHours,
      );
      updateCampusWindowGlow(this.dayNight.neonStrength);
      this.nightLights.update(this.dayNight.cityLightLevel);

      // Wet rain-slick sheen + world-space puddles/ripples vs winter snow-dusted roads, lawns & rooftops
      const frostBlend = isSnowing ? this.rainBlend : 0;
      this.wetAsphaltUniforms.uTime.value = this.animTime;
      this.wetAsphaltUniforms.uRainBlend.value = this.rainBlend;
      this.wetAsphaltUniforms.uSnowBlend.value = frostBlend;

      this.waterUniforms.uTime.value = this.animTime;
      this.waterUniforms.uRainBlend.value = this.rainBlend;
      this.waterUniforms.uSnowBlend.value = frostBlend;
      this.waterUniforms.uSunDir.value.copy(this.dayNight.currentSunDir);
      this.waterUniforms.uEnableRipples.value = this.qualityPreset.enableWaterRipples ? 1 : 0;

      this.interiorParallaxUniforms.uCityLightLevel.value = this.dayNight.cityLightLevel;
      this.interiorParallaxUniforms.uEnableParallax.value = this.qualityPreset.id === 'low' ? 0 : 1;

      SHARED_FOLIAGE_WIND.uTime.value = this.animTime;
      SHARED_FOLIAGE_WIND.uStrength.value = this.qualityPreset.enableWindSway
        ? 0.85 + this.rainBlend * 1.15
        : 0;

      if (this.roadMat) {
        if (isSnowing) {
          this.roadMat.roughness = lerp(0.84, 0.62, this.rainBlend);
          this.roadMat.metalness = 0.12;
          this.roadMat.envMapIntensity = lerp(0.95, 1.15, this.rainBlend);
          this.roadMat.color.set('#ffffff').lerp(new THREE.Color('#dbeafe'), this.rainBlend * 0.34);
        } else {
          this.roadMat.roughness = lerp(0.84, 0.32, this.rainBlend);
          this.roadMat.metalness = lerp(0.12, 0.28, this.rainBlend);
          this.roadMat.envMapIntensity = lerp(0.95, 2.25, this.rainBlend);
          this.roadMat.color.set('#ffffff');
        }
      }
      for (const item of this.oshkoshTurfMats) {
        item.mat.color.copy(item.baseColor).lerp(new THREE.Color('#e2eef8'), frostBlend * 0.78);
      }
      if (this.oshkoshRoofMat) {
        this.oshkoshRoofMat.color.set('#525864').lerp(new THREE.Color('#dbeafe'), frostBlend * 0.68);
      }
      this.stepCloudsAndRain(focusX, focusY, dt, isSnowing);

      // Distance-based spatial chunk culling for buildings & trees across the 7800×6000 map
      this.updateOutdoorChunkCulling(focusX, focusY);

      // Animated ocean swell, flowing Cypress River current & crashing Vice Beach surf waves!
      this.textures.oceanMap.offset.y = (this.animTime * 0.055) % 1;
      this.textures.oceanMap.offset.x = Math.sin(this.animTime * 0.45) * 0.045;
      this.riverTexture.offset.x = (this.riverTexture.offset.x - dt * 0.45) % 1;

      for (const wave of this.oceanWaveMeshes) {
        const cycle = ((this.animTime * 0.32 + wave.phase) % 1 + 1) % 1;
        const rush = Math.sin(cycle * Math.PI);
        wave.mesh.position.x = wave.baseX - cycle * 92;
        const mat = wave.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = clamp(rush * 0.72, 0.04, 0.72);
      }
      if (this.ferrisWheelMesh) {
        this.ferrisWheelMesh.rotation.z += dt * 0.16;
      }
      if (this.lighthouseBeam) {
        this.lighthouseBeam.rotation.y += dt * 0.72;
      }
      if (this.lambeauRig) {
        const t = this.animTime;
        for (const fan of this.lambeauRig.tailgaters) {
          const w = t * 4.5 + fan.phase;
          fan.torso.rotation.set(0, 0, 0);
          fan.leftArm.rotation.set(0, 0, 0);
          fan.rightArm.rotation.set(0, 0, 0);
          fan.root.rotation.y = fan.baseRotY;
          if (fan.style === 'cheer') {
            fan.root.position.y = fan.baseY + Math.max(0, Math.sin(w * 1.4)) * 2.1;
            fan.leftArm.rotation.z = 2.05 + Math.sin(w * 2.2) * 0.42;
            fan.rightArm.rotation.z = 2.05 + Math.cos(w * 2.1) * 0.42;
            fan.leftArm.rotation.x = -0.35;
            fan.rightArm.rotation.x = 0.35;
          } else if (fan.style === 'drunk') {
            fan.root.position.y = fan.baseY;
            fan.root.rotation.y = fan.baseRotY + Math.sin(t * 0.95 + fan.phase) * 0.32;
            fan.torso.rotation.x = Math.sin(t * 1.85 + fan.phase) * 0.24;
            fan.torso.rotation.z = Math.sin(t * 1.35 + fan.phase) * 0.16;
            fan.leftArm.rotation.x = Math.sin(t * 2.4 + fan.phase) * 0.32;
            fan.rightArm.rotation.z = 1.28 + Math.sin(t * 3.1 + fan.phase) * 0.55;
          } else if (fan.style === 'dance') {
            const beat = Math.abs(Math.sin(t * 6.8 + fan.phase));
            fan.root.position.y = fan.baseY + beat * 1.8;
            fan.torso.rotation.y = Math.sin(t * 6.8 + fan.phase) * 0.28;
            fan.leftArm.rotation.z = 1.1 + beat * 0.85;
            fan.rightArm.rotation.z = 1.1 + (1 - beat) * 0.85;
          } else if (fan.style === 'drink') {
            fan.root.position.y = fan.baseY + Math.abs(Math.sin(w * 0.8)) * 0.55;
            const sip = Math.max(0, Math.sin(w * 0.65));
            fan.leftArm.rotation.z = 0.15 + Math.sin(w) * 0.14;
            fan.rightArm.rotation.z = 0.72 + sip * 1.38;
          } else {
            const throwCycle = ((t * 0.7 + fan.phase) % 2) / 2;
            const swing = Math.sin(throwCycle * Math.PI * 2) * 1.25;
            fan.root.position.y = fan.baseY + Math.abs(Math.sin(w)) * 0.55;
            fan.leftArm.rotation.z = 0.2;
            fan.rightArm.rotation.z = 0.8 + swing;
          }
        }
        for (const sm of this.lambeauRig.grillSmokes) {
          const cyc = ((t * 0.48 + sm.phase * 0.19) % 1 + 1) % 1;
          sm.mesh.position.set(
            sm.baseX + Math.sin(cyc * Math.PI * 2 + sm.phase) * 2.6,
            13 + cyc * 24,
            sm.baseZ + cyc * 5,
          );
          sm.mesh.scale.setScalar(0.65 + cyc * 1.4);
        }
        for (const court of this.lambeauRig.cornholeCourts) {
          if (court.activeIdx >= court.bags.length) {
            court.cooldown -= dt;
            if (court.cooldown <= 0) {
              for (const bag of court.bags) {
                bag.state = 'queued';
                bag.flightT = 0;
                bag.mesh.scale.setScalar(1);
                bag.mesh.rotation.set(0, 0, 0);
                bag.mesh.position.set(bag.fromX, 0.48 + bag.stackIndex * 0.92, bag.fromZ);
              }
              court.activeIdx = 0;
              court.cooldown = 0.45;
            }
          } else {
            const active = court.bags[court.activeIdx];
            if (active && active.state === 'queued') {
              court.cooldown -= dt;
              if (court.cooldown <= 0) {
                // Exact 1/3 probability each: in the hole, on the board, or on the pavement near the board
                const r = Math.random();
                active.outcome = r < 1 / 3 ? 'hole' : r < 2 / 3 ? 'board' : 'ground';
                active.state = 'flying';
                active.flightT = 0;
                const tiltZ = active.targetSide < 0 ? -0.24 : 0.24;
                if (active.outcome === 'hole') {
                  active.tiltZ = tiltZ;
                  active.slideX = active.targetSide * 3.8;
                  active.endX = active.targetBoardX + active.slideX * Math.cos(tiltZ);
                  active.endY = 3.2 + active.slideX * Math.sin(tiltZ) + 1.15 * Math.cos(tiltZ);
                  active.endZ = court.cz + (Math.random() - 0.5) * 0.45;
                } else if (active.outcome === 'board') {
                  active.tiltZ = tiltZ;
                  active.slideX =
                    Math.random() < 0.8
                      ? active.targetSide * (-4.8 + Math.random() * 5.1)
                      : active.targetSide * (5.9 + Math.random() * 0.85);
                  active.endX = active.targetBoardX + active.slideX * Math.cos(tiltZ);
                  active.endY = 3.2 + active.slideX * Math.sin(tiltZ) + 1.28 * Math.cos(tiltZ);
                  active.endZ = court.cz + (Math.random() - 0.5) * 5.6;
                } else {
                  const missKind = Math.random();
                  if (missKind < 0.45) {
                    active.endX = active.targetBoardX + (Math.random() - 0.5) * 12;
                    active.endZ =
                      court.cz + (Math.random() < 0.5 ? -1 : 1) * (6.2 + Math.random() * 3.8);
                  } else if (missKind < 0.72) {
                    active.endX =
                      active.targetBoardX - active.targetSide * (9.8 + Math.random() * 4.5);
                    active.endZ = court.cz + (Math.random() - 0.5) * 7.2;
                  } else {
                    active.endX =
                      active.targetBoardX + active.targetSide * (9.8 + Math.random() * 4.8);
                    active.endZ = court.cz + (Math.random() - 0.5) * 7.2;
                  }
                  active.endY = 0.48;
                  active.tiltZ = 0;
                }
              }
            }
          }

          for (const bag of court.bags) {
            if (bag.state === 'flying') {
              bag.flightT = Math.min(1, bag.flightT + dt * 1.18);
              const u = bag.flightT;
              const arc = Math.sin(u * Math.PI) * 16.5;
              bag.mesh.position.set(
                lerp(bag.fromX, bag.endX, u),
                lerp(3.2, bag.endY, u) + arc,
                lerp(bag.fromZ, bag.endZ, u),
              );
              bag.mesh.rotation.y = u * 7.5;
              bag.mesh.rotation.z = lerp(0, bag.outcome === 'ground' ? 0 : bag.tiltZ, u);
              if (bag.flightT >= 1) {
                if (bag.outcome === 'hole') {
                  bag.state = 'hole_drop';
                  bag.flightT = 0;
                } else {
                  bag.state = 'landed';
                  bag.mesh.position.set(bag.endX, bag.endY, bag.endZ);
                  bag.mesh.rotation.z = bag.tiltZ;
                  bag.mesh.rotation.y = bag.stackIndex % 2 === 0 ? 0.14 : -0.18;
                  court.activeIdx++;
                  court.cooldown = court.activeIdx >= court.bags.length ? 2.6 : 0.72;
                }
              }
            } else if (bag.state === 'hole_drop') {
              bag.flightT = Math.min(1, bag.flightT + dt * 3.2);
              const d = bag.flightT;
              bag.mesh.position.set(bag.endX, lerp(bag.endY, 1.0, d), bag.endZ);
              bag.mesh.rotation.x = d * 0.7;
              bag.mesh.scale.setScalar(lerp(1, 0.78, d));
              if (bag.flightT >= 1) {
                bag.state = 'landed';
                court.activeIdx++;
                court.cooldown = court.activeIdx >= court.bags.length ? 2.6 : 0.72;
              }
            }
          }
        }
        this.lambeauRig.redrawJumbotron(Math.floor(t / 3.5));
        for (const fl of this.lambeauRig.flags) {
          fl.mesh.rotation.y = Math.sin(t * 4.2 + fl.phase) * 0.24;
        }
        if (this.lambeauRig.drunkGrillmaster) {
          const g = this.lambeauRig.drunkGrillmaster;
          g.torso.rotation.x = Math.sin(t * 1.9) * 0.22;
          g.torso.rotation.z = Math.sin(t * 1.35) * 0.14;
          g.root.rotation.y = g.baseRotY + Math.sin(t * 0.9) * 0.28;
          g.rightArm.rotation.z = 1.35 + Math.sin(t * 3.1) * 0.48;
        }
        for (const fw of this.lambeauRig.fireworks) {
          const cyc = ((t * 0.16 + fw.phase) % 1 + 1) % 1;
          if (cyc > 0.65) {
            for (const sp of fw.particles) sp.mesh.visible = false;
            continue;
          }
          const burstStart = 0.2;
          if (cyc < burstStart) {
            const rise = cyc / burstStart;
            fw.particles.forEach((sp, idx) => {
              sp.mesh.visible = idx === 0;
              if (idx === 0) {
                sp.mesh.position.set(fw.baseX, 210 + rise * 145, fw.baseZ);
                sp.mesh.scale.setScalar(1.2);
                (sp.mesh.material as THREE.MeshBasicMaterial).opacity = 0.95;
              }
            });
          } else {
            const bt = (cyc - burstStart) / (0.65 - burstStart);
            const alpha = Math.max(0, 1 - bt);
            fw.particles.forEach((sp) => {
              sp.mesh.visible = true;
              sp.mesh.position.set(
                fw.baseX + sp.vx * bt,
                355 + sp.vy * bt - 55 * bt * bt,
                fw.baseZ + sp.vz * bt,
              );
              sp.mesh.scale.setScalar(0.75 + (1 - bt) * 0.8);
              (sp.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
            });
          }
        }
      }

      if (this.titletownRig) {
        const t = this.animTime;
        // 1. Glide 10 Hy-Vee Plaza ice skaters smoothly around the compact frozen pond loop
        for (const sk of this.titletownRig.skaters) {
          const ang = t * sk.speed + sk.phase;
          const nx = sk.centerX + Math.cos(ang) * sk.radiusX;
          const nz = sk.centerZ + Math.sin(ang) * sk.radiusZ;
          const dx = -Math.sin(ang) * sk.radiusX * Math.sign(sk.speed);
          const dz = Math.cos(ang) * sk.radiusZ * Math.sign(sk.speed);
          sk.root.position.set(nx, 0.9, nz);
          sk.root.rotation.y = Math.atan2(dx, dz);
          sk.root.rotation.z = Math.sin(t * 2.6 + sk.phase) * 0.14;
        }
        // 2. Swoosh 3 yellow snow tubes smoothly down the Blender Ariens Hill lofted curve!
        for (const tb of this.titletownRig.tubers) {
          const u = ((t * tb.speed + tb.phase) % 1 + 1) % 1;
          const z = tb.startZ + u * (tb.endZ - tb.startZ);
          const slopeT = Math.min(1, u / 0.8);
          const crest = tb.crestFrac ?? 0.14;
          const y =
            slopeT < crest
              ? tb.topY + 0.6
              : tb.topY * Math.pow(1 - (slopeT - crest) / (1 - crest), 1.65) + 0.6;
          tb.root.position.set(tb.laneX + Math.sin(u * Math.PI * 3 + tb.phase) * 5, y, z);
          tb.root.rotation.y = t * 1.4 + tb.phase;
        }
        // 3. Bustling Titletown plaza crowds (rink spectators, Beer Garden groups, playground kids & pickup football)
        for (const cv of this.titletownRig.crowdVisitors) {
          cv.root.position.y = cv.baseY + Math.abs(Math.sin(t * 2.4 + cv.phase)) * cv.bobAmp;
          cv.root.rotation.y = cv.baseRotY + Math.sin(t * 1.15 + cv.phase) * cv.swayAmp;
        }
        // 4. Driveway fans chilling in folding lawn chairs raising cold beers for periodic sips!
        for (const guy of this.titletownRig.beerChairGuys) {
          const sipCycle = Math.max(0, Math.sin(t * 0.95 + guy.phase));
          const lift = Math.pow(sipCycle, 3);
          guy.rightArm.rotation.x = -0.15 - lift * 0.92;
          guy.head.rotation.x = -lift * 0.22;
          guy.head.rotation.y = Math.sin(t * 0.55 + guy.phase) * 0.22;
        }
        // 5. Flutter Green & Gold game-day front-porch flags
        for (const fl of this.titletownRig.flags) {
          fl.mesh.rotation.y = Math.sin(t * 4.2 + fl.phase) * 0.22;
        }
      }

      // Animated Vault Plaza Water Fountain spray droplets when nearby
      this.fountainSplashTimer += dt;
      if (
        city.hasFountain &&
        this.fountainSplashTimer >= 0.075 &&
        Math.hypot(state.player.x - city.fountain.x, state.player.y - city.fountain.y) < 1200
      ) {
        this.fountainSplashTimer = 0;
        this.spawnDebrisBurst(
          city.fountain.x,
          70,
          city.fountain.y,
          ['#ffffff', '#e0f2fe', '#67e8f9'],
          4,
          2.8,
          68,
          0,
          0,
          0.65,
        );
      }

      this.syncTrafficLights(city, state.stats.playTimeSec);
      if (this.drawbridgeRig && state.drawbridge) {
        const db = state.drawbridge;
        this.drawbridgeRig.northLeafPivot.rotation.x = -db.liftProgress * 1.02;
        this.drawbridgeRig.southLeafPivot.rotation.x = db.liftProgress * 1.02;
        const gateAngle = (1 - db.gateProgress) * Math.PI * 0.48;
        this.drawbridgeRig.northGatePivot.rotation.z = gateAngle;
        this.drawbridgeRig.southGatePivot.rotation.z = gateAngle;
        const flashPhase = Math.sin(this.animTime * 9) > 0;
        const activeWarning = db.gateProgress > 0.06 || db.liftProgress > 0.02;
        this.drawbridgeRig.beaconMats.forEach((mat, idx) => {
          const lit = activeWarning && (idx % 2 === 0 ? flashPhase : !flashPhase);
          mat.color.set(lit ? '#ef4444' : '#450a0a').multiplyScalar(lit ? 2.4 : 1);
        });
        if (db.barge) {
          this.drawbridgeRig.bargeGroup.visible = true;
          this.drawbridgeRig.bargeGroup.position.set(db.barge.x, 1.2, db.barge.y);
          this.drawbridgeRig.bargeGroup.rotation.y = -db.barge.angle;
        } else {
          this.drawbridgeRig.bargeGroup.visible = false;
        }
      }
      if (this.marinaRig) {
        this.marinaRig.update(this.animTime);
      }
      this.syncVehicles(
        state.vehicles,
        dt,
        false,
        state.player.avatar,
        avatarChanged,
        creatorPreview,
        state.player.x,
        state.player.y,
        city,
        state.wanted.stars >= 1,
      );
      this.syncDynamicProps(state.dynamicProps);
      this.syncDestroyedMarketStalls(state, city);
      this.syncSpikeStrips(state);
      this.syncChopper(state, dt);
      this.syncBeacons(state);
    } else {
      // Cozy indoor ambience with zero outdoor light/fog bleed
      if (state.interior === 'debs_tavern') {
        this.hemiLight.color.set('#f6c993');
        this.hemiLight.groundColor.set('#28180f');
        this.hemiLight.intensity = 0.36;
        this.scene.environmentIntensity = 0.3;
      } else {
        this.hemiLight.intensity = state.interior === 'parking_garage' ? 0.85 : 0.72;
      }
      if (this.bloomPass) this.bloomPass.strength = state.interior === 'debs_tavern' ? 0.32 : 0.18;
      if (state.interior === 'parking_garage') {
        this.syncVehicles(state.vehicles, dt, true, state.player.avatar, avatarChanged);
      } else if (state.interior === 'arcade') {
        const animFn = this.interiorGroups.get('arcade')?.userData?.arcadeAnim as
          | ((t: number) => void)
          | undefined;
        if (animFn) animFn(this.animTime);
      } else if (state.interior === 'boutique') {
        const animFn = this.interiorGroups.get('boutique')?.userData?.boutiqueAnim as
          | ((t: number) => void)
          | undefined;
        if (animFn) animFn(this.animTime);
      } else if (state.interior === 'debs_tavern') {
        const animFn = this.interiorGroups.get('debs_tavern')?.userData?.debsAnim as
          | ((t: number) => void)
          | undefined;
        if (animFn) animFn(this.animTime);
      } else if (state.interior === 'lecture_hall') {
        const animFn = this.interiorGroups.get('lecture_hall')?.userData?.lectureAnim as
          | ((props: LectureHallProp[]) => void)
          | undefined;
        if (animFn) animFn(state.activeInteriorShop?.lectureProps ?? []);
      }
    }

    const seatedYOffset = state.activeInteriorShop?.dinerSeated
      ? -3.8
      : state.activeInteriorShop?.debsSeated
        ? state.activeInteriorShop.debsSeatKind === 'high_top'
          ? 2.7
          : -1.6
        : null;
    this.syncJonJon(
      state.player,
      state.bustedSequence,
      dt,
      isAiming,
      seatedYOffset,
      creatorPreview,
      cam.viewMode === 'first_person' && !state.player.vehicleId && !creatorPreview,
      cam.viewMode === 'first_person' && Boolean(state.player.vehicleId),
    );
    this.syncNpcs(
      state.npcs,
      dt,
      inInterior,
      isSnowing,
      state.isWinterSeason,
      state.player.x,
      state.player.y,
    );
    this.syncProjectiles(state, dt);
    this.syncPickups(state.pickups);
    this.stepEffects(dt);

    // Dynamic player ambient fill & real SpotLight headlights (outdoors only!)
    this.playerGlowLight.position.set(state.player.x, state.player.z + 20, state.player.y);
    this.playerGlowLight.intensity = inInterior ? 4 : 12 * this.dayNight.neonStrength;

    if (!inInterior) {
      const activeCar = state.player.vehicleId
        ? state.vehicles.find((v) => v.id === state.player.vehicleId) ?? null
        : null;

      if (activeCar && !activeCar.wrecked && !activeCar.sinking && activeCar.empDisabledTimer <= 0) {
        const fx = Math.cos(activeCar.angle);
        const fz = Math.sin(activeCar.angle);
        const headDrive = Math.max(this.dayNight.cityLightLevel, this.rainBlend * 0.65);
        this.headlightSpot.intensity = lerp(35, 310, headDrive);
        this.headlightSpot.position.set(activeCar.x + fx * 22, activeCar.z + 13, activeCar.y + fz * 22);
        this.headlightTarget.position.set(activeCar.x + fx * 205, activeCar.z + 2, activeCar.y + fz * 205);
        this.headlightTarget.updateMatrixWorld();
      } else {
        this.headlightSpot.intensity = 0;
      }

      const activePolice =
        state.wanted.stars >= 1
          ? state.vehicles.find(
              (v) => v.driver === 'police' && v.sirenOn && !v.wrecked && !v.sinking,
            )
          : undefined;
      if (activePolice) {
        const flash = Math.sin(this.animTime * 22) > 0;
        this.sirenLight.intensity = 140;
        this.sirenLight.color.set(flash ? '#ff1e56' : '#00c8ff');
        this.sirenLight.position.set(activePolice.x, 24, activePolice.y);
      } else {
        this.sirenLight.intensity = 0;
      }
    } else {
      this.headlightSpot.intensity = 0;
      this.sirenLight.intensity = 0;
    }

    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, cam.camera);
    }

    this.renderMinimap(state, city, cam.yaw);
  }

  /** Lazily builds an interior 3D room the first time Jon Jon enters it and caches it. */
  private ensureInteriorBuilt(kind: ActiveInteriorKind, cityId: CityId): THREE.Group {
    const existing = this.interiorGroups.get(kind);
    if (existing) return existing;

    let grp: THREE.Group;
    switch (kind) {
      case 'jon_jon_house':
        grp = buildJonJonHouseInterior(this.textures, cityId);
        break;
      case 'gas_station':
        grp = buildGasStationInterior(this.textures, cityId);
        break;
      case 'corner_store':
        grp = buildCornerStoreInterior(this.textures, cityId);
        break;
      case 'gun_shop':
        grp = buildGunShopInterior(this.textures, cityId);
        break;
      case 'diner':
        grp = buildDinerInterior(this.textures, cityId);
        break;
      case 'boutique':
        grp = buildBoutiqueInterior(this.textures, cityId);
        break;
      case 'arcade':
        grp = buildArcadeInterior(this.textures);
        break;
      case 'parking_garage':
        grp = buildParkingGarageInterior(this.textures);
        break;
      case 'bullseye_market':
        grp = buildBullseyeMarketInterior(this.textures);
        break;
      case 'debs_tavern':
        grp = buildDebsTavernInterior(this.textures);
        break;
      case 'lecture_hall':
        grp = buildLectureHallInterior(this.textures);
        break;
    }
    this.scene.add(grp);
    this.interiorGroups.set(kind, grp);
    return grp;
  }

  /** Toggles 1200×1200 spatial chunks by distance from player (runs only when moved > 80u). */
  private updateOutdoorChunkCulling(px: number, pz: number): void {
    if (
      !Number.isNaN(this.lastCullX) &&
      Math.hypot(px - this.lastCullX, pz - this.lastCullZ) < 80
    ) {
      return;
    }
    this.lastCullX = px;
    this.lastCullZ = pz;
    const cullRadius = this.qualityPreset.cullRadius;
    for (const chunk of this.outdoorChunks) {
      chunk.group.visible = Math.hypot(chunk.cx - px, chunk.cz - pz) < cullRadius;
    }
  }

  private ensureComposer(camera: THREE.PerspectiveCamera): void {
    if (this.composer && this.activeCamera === camera) return;
    if (this.composer && this.activeCamera !== camera) {
      this.disposeComposer();
    }
    this.activeCamera = camera;

    const cfg = this.qualityPreset;
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const dpr = this.renderer.getPixelRatio();
    const effW = Math.max(1, Math.floor(size.x * dpr));
    const effH = Math.max(1, Math.floor(size.y * dpr));

    this.composerSamples = cfg.msaaSamples;
    this.composerPixelRatio = dpr;
    this.composerHasDepth = cfg.enableGtao;

    const rt1 = new THREE.WebGLRenderTarget(effW, effH, {
      type: THREE.HalfFloatType,
      samples: cfg.msaaSamples,
      depthBuffer: true,
    });
    if (cfg.enableGtao) {
      rt1.depthTexture = new THREE.DepthTexture(effW, effH, THREE.FloatType);
    }

    this.composer = new EffectComposer(this.renderer, rt1);
    if (cfg.enableGtao) {
      this.composer.renderTarget2.depthTexture = new THREE.DepthTexture(effW, effH, THREE.FloatType);
    }
    // Normalize composer logical dimensions so addPass() doesn't double-multiply pixelRatio!
    this.composer.setSize(Math.max(1, size.x), Math.max(1, size.y));

    this.composer.addPass(new RenderPass(this.scene, camera));

    // Half-Res Depth-Reconstructed GTAO (0 extra scene draw calls!)
    this.gtaoPass = new HalfResGTAOPass(
      camera,
      effW,
      effH,
      cfg.gtaoScale,
      cfg.gtaoSamples || 8,
    );
    this.gtaoPass.enabled = cfg.enableGtao;
    this.composer.addPass(this.gtaoPass);

    // Half-res HDR Bloom cuts post-processing fill-rate by ~75% with lush neon/sunlight glow
    const bw = Math.max(1, Math.floor(size.x / 2));
    const bh = Math.max(1, Math.floor(size.y / 2));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(bw, bh), 0.25, 0.38, 1.08);
    this.composer.addPass(this.bloomPass);

    // ACES Filmic tone mapping + sRGB output conversion
    this.composer.addPass(new OutputPass());

    // Perceptual sRGB Subpixel Morphological Anti-Aliasing (cleans high-contrast roof/facade shimmer)
    this.smaaPass = new SMAAPass();
    this.smaaPass.enabled = cfg.enableSmaa;
    this.composer.addPass(this.smaaPass);
  }

  private setupLightingAndSky(city: CityMap): void {
    // Physical Rayleigh/Mie GPU Atmospheric Sky Dome following the player horizon
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(4000, 36, 24),
      this.dayNight.skyMaterial,
    );
    // Drawn first as pure background, so the sun is never hidden behind the dome when flying high.
    this.skyDome.renderOrder = -10;
    this.skyDome.position.set(city.width * 0.5, 0, city.height * 0.5);
    this.scene.add(this.skyDome);
    this.scene.add(this.dayNight.sunMesh);

    this.hemiLight = new THREE.HemisphereLight('#c084fc', '#0ea5e9', 0.95);
    this.scene.add(this.hemiLight);

    // Native Three.js `SunLight` Cascaded Shadow Maps (razor-sharp near cascade + wide city far cascade!)
    this.sunKeyLight = new SunLight('#ffb8a2', 1.35);
    this.sunKeyLight.castShadow = true;
    this.sunKeyLight.shadow.mapSize.set(
      this.qualityPreset.shadowMapSize,
      this.qualityPreset.shadowMapSize,
    );
    this.sunKeyLight.shadow.camera.near = 1.5;
    this.sunKeyLight.shadow.camera.far = this.qualityPreset.shadowFar;
    this.sunKeyLight.shadow.bias = -0.00035;
    this.sunKeyLight.shadow.normalBias = 0.35;
    this.sunKeyLight.shadow.radius = 1.35;
    this.scene.add(this.sunKeyLight);

    this.playerGlowLight = new THREE.PointLight('#00f0ff', 10, 140, 1.6);
    this.scene.add(this.playerGlowLight);

    this.headlightSpot = new THREE.SpotLight('#fff6dc', 0, 340, Math.PI / 5.2, 0.55, 1.3);
    this.headlightTarget = new THREE.Object3D();
    this.scene.add(this.headlightSpot, this.headlightTarget);
    this.headlightSpot.target = this.headlightTarget;

    this.sirenLight = new THREE.PointLight('#ff1e56', 0, 290, 1.3);
    this.scene.add(this.sirenLight);
  }

  /** Builds the Tier 4 drifting 3D cumulus cloud deck & 2,200-streak GPU rainstorm mesh. */
  private setupCloudsAndWeather(): void {
    this.scene.add(this.cloudGroup);
    const cloudCount = 26;
    for (let i = 0; i < cloudCount; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.textures.cloudTexture,
        color: '#ffffff',
        transparent: true,
        opacity: 0.72,
        fog: false,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const scaleW = 420 + ((i * 83) % 340);
      const scaleH = scaleW * 0.48;
      sprite.scale.set(scaleW, scaleH, 1);
      const ang = (i / cloudCount) * Math.PI * 2 + (i % 3) * 0.25;
      const rad = 850 + ((i * 211) % 1900);
      const offsetX = Math.cos(ang) * rad;
      const offsetZ = Math.sin(ang) * rad;
      const y = 520 + ((i * 47) % 240);
      sprite.position.set(offsetX, y, offsetZ);
      this.cloudGroup.add(sprite);
      this.cloudSprites.push({
        sprite,
        mat,
        offsetX,
        offsetZ,
        speed: 10 + (i % 5) * 4,
        y,
      });
    }

    // 2,200 falling rain streaks around the camera in 1 single LineSegments draw call!
    const dropCount = 2200;
    const positions = new Float32Array(dropCount * 6);
    for (let i = 0; i < dropCount; i++) {
      const rx = (Math.random() - 0.5) * 440;
      const ry = Math.random() * 240;
      const rz = (Math.random() - 0.5) * 440;
      const idx = i * 6;
      positions[idx] = rx;
      positions[idx + 1] = ry;
      positions[idx + 2] = rz;
      positions[idx + 3] = rx - 2.2;
      positions[idx + 4] = ry - 15;
      positions[idx + 5] = rz - 1.2;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.rainPositions = positions;
    this.rainMat = new THREE.LineBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.scene.add(this.rainLines);

    // 2,400 swirling snowstorm particles for Oshkosh Nov–Mar winter storms (1 Points draw call!)
    const flakeCount = 2400;
    const flakePos = new Float32Array(flakeCount * 3);
    for (let i = 0; i < flakeCount; i++) {
      flakePos[i * 3] = (Math.random() - 0.5) * 460;
      flakePos[i * 3 + 1] = Math.random() * 230;
      flakePos[i * 3 + 2] = (Math.random() - 0.5) * 460;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
    this.snowPositions = flakePos;
    this.snowMat = new THREE.PointsMaterial({
      color: '#f8fafc',
      size: 2.35,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.snowPoints = new THREE.Points(snowGeo, this.snowMat);
    this.snowPoints.frustumCulled = false;
    this.snowPoints.visible = false;
    this.scene.add(this.snowPoints);
  }

  private stepCloudsAndRain(px: number, pz: number, dt: number, isSnowing = false): void {
    this.cloudGroup.position.set(px, 0, pz);
    for (const c of this.cloudSprites) {
      c.offsetX += c.speed * dt;
      if (c.offsetX > 2600) c.offsetX = -2600;
      c.sprite.position.set(c.offsetX, c.y, c.offsetZ);
      c.mat.color.copy(this.dayNight.cloudTint);
      if (isSnowing && this.rainBlend > 0.35 && !this.dayNight.isNighttime) {
        c.mat.color.lerp(new THREE.Color('#dbeafe'), 0.35);
      }
      c.mat.opacity = this.dayNight.cloudOpacityScale;
    }

    if (this.rainLines && this.rainPositions && this.rainMat) {
      const showRain = !isSnowing && this.rainBlend > 0.04;
      this.rainLines.visible = showRain;
      if (showRain) {
        this.rainLines.position.set(px, 0, pz);
        this.rainMat.opacity = clamp(this.rainBlend * 0.42, 0, 0.42);
        const pos = this.rainPositions;
        const fall = 360 * dt;
        const drift = 42 * dt;
        for (let i = 0; i < pos.length; i += 6) {
          pos[i] -= drift;
          pos[i + 1] -= fall;
          pos[i + 3] -= drift;
          pos[i + 4] -= fall;
          if (pos[i + 1] < 0) {
            const rx = (Math.random() - 0.5) * 440;
            const ry = 210 + Math.random() * 45;
            const rz = (Math.random() - 0.5) * 440;
            pos[i] = rx;
            pos[i + 1] = ry;
            pos[i + 2] = rz;
            pos[i + 3] = rx - 2.2;
            pos[i + 4] = ry - 15;
            pos[i + 5] = rz - 1.2;
          }
        }
        (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    if (this.snowPoints && this.snowPositions && this.snowMat) {
      const showSnow = isSnowing && this.rainBlend > 0.04;
      this.snowPoints.visible = showSnow;
      if (showSnow) {
        this.snowPoints.position.set(px, 0, pz);
        this.snowMat.opacity = clamp(this.rainBlend * 0.85, 0, 0.85);
        const pos = this.snowPositions;
        const fall = 54 * dt;
        const driftX = (Math.sin(this.animTime * 0.7) * 18 - 10) * dt;
        const driftZ = Math.cos(this.animTime * 0.55) * 12 * dt;
        for (let i = 0; i < pos.length; i += 3) {
          pos[i] += driftX;
          pos[i + 1] -= fall;
          pos[i + 2] += driftZ;
          if (pos[i + 1] < 0) {
            pos[i] = (Math.random() - 0.5) * 460;
            pos[i + 1] = 205 + Math.random() * 35;
            pos[i + 2] = (Math.random() - 0.5) * 460;
          }
        }
        (this.snowPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      }
    }
  }

  private buildStaticCity(city: CityMap): void {
    this.loadedCityId = city.cityId;
    const out = this.outdoorCityGroup;

    // 1. Textured urban base terminating at Ocean Strip boardwalk (Bohr Bay) OR Oshkosh / Lambeau Midwest pads
    if (city.cityId === 'oshkosh') {
      const forestBaseMat = new THREE.MeshStandardMaterial({
        color: '#2c4c32',
        map: this.textures.grassMap,
        normalMap: this.textures.grassNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.92,
      });
      this.oshkoshTurfMats.push({ mat: forestBaseMat, baseColor: forestBaseMat.color.clone() });
      const countryside = new THREE.Mesh(
        new THREE.PlaneGeometry(city.width + 2600, city.height + 2600),
        forestBaseMat,
      );
      countryside.rotation.x = -Math.PI / 2;
      countryside.position.set(city.width * 0.5, -0.04, city.height * 0.5);
      countryside.receiveShadow = true;

      const urbanGroundMat = new THREE.MeshStandardMaterial({
        map: this.textures.sidewalkMap,
        normalMap: this.textures.sidewalkNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.72,
        metalness: 0.08,
      });
      const mainCityPad = new THREE.Mesh(new THREE.PlaneGeometry(7460, 5620), urbanGroundMat);
      mainCityPad.rotation.x = -Math.PI / 2;
      mainCityPad.position.set(4210, 0.02, 3820);
      mainCityPad.receiveShadow = true;
      out.add(countryside, mainCityPad);
    } else if (city.cityId === 'lambeau_north') {
      const woodsMat = new THREE.MeshStandardMaterial({
        color: '#23422b',
        map: this.textures.grassMap,
        normalMap: this.textures.grassNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughness: 0.92,
      });
      this.oshkoshTurfMats.push({ mat: woodsMat, baseColor: woodsMat.color.clone() });
      const groundsBase = new THREE.Mesh(
        new THREE.PlaneGeometry(city.width + 2600, city.height + 2600),
        woodsMat,
      );
      groundsBase.rotation.x = -Math.PI / 2;
      groundsBase.position.set(city.width * 0.5, -0.04, city.height * 0.5);
      groundsBase.receiveShadow = true;

      const stadiumLotPad = new THREE.Mesh(
        new THREE.PlaneGeometry(
          LAMBEAU_ENCLAVE.maxX - LAMBEAU_ENCLAVE.minX,
          LAMBEAU_ENCLAVE.maxY - LAMBEAU_ENCLAVE.minY,
        ),
        new THREE.MeshStandardMaterial({
          color: '#1f2937',
          map: this.textures.asphaltMap,
          normalMap: this.textures.asphaltNormal,
          normalScale: new THREE.Vector2(0.6, 0.6),
          roughness: 0.86,
        }),
      );
      stadiumLotPad.rotation.x = -Math.PI / 2;
      stadiumLotPad.position.set(
        (LAMBEAU_ENCLAVE.minX + LAMBEAU_ENCLAVE.maxX) * 0.5,
        0.08,
        (LAMBEAU_ENCLAVE.minY + LAMBEAU_ENCLAVE.maxY) * 0.5,
      );
      stadiumLotPad.receiveShadow = true;
      out.add(groundsBase, stadiumLotPad);
    } else {
      const urbanW = city.hasBoardwalk ? city.boardwalkStartX + 1200 : city.width + 2400;
      const urbanGround = new THREE.Mesh(
        new THREE.PlaneGeometry(urbanW, city.height + 2400),
        new THREE.MeshStandardMaterial({
          map: this.textures.sidewalkMap,
          normalMap: this.textures.sidewalkNormal,
          normalScale: new THREE.Vector2(0.65, 0.65),
          roughness: 0.72,
          metalness: 0.08,
        }),
      );
      urbanGround.rotation.x = -Math.PI / 2;
      urbanGround.position.set(
        city.hasBoardwalk ? city.boardwalkStartX - urbanW / 2 : city.width / 2,
        0,
        city.height / 2,
      );
      urbanGround.receiveShadow = true;
      out.add(urbanGround);
    }

    // 2. Coastal boardwalk, beach, and ocean (Bohr Bay) OR freshwater lakes + greenbelt (Oshkosh)
    if (city.hasBoardwalk) {
      out.add(buildOceanBoardwalk(city, this.textures));
    }
    if (city.hasOceanBeach) {
      const beachW = city.waterStartX - city.beachStartX;
      const sand = new THREE.Mesh(
        new THREE.PlaneGeometry(beachW, city.height + 2400),
        new THREE.MeshStandardMaterial({
          map: this.textures.sandMap,
          normalMap: this.textures.sandNormal,
          normalScale: new THREE.Vector2(0.5, 0.5),
          roughness: 0.9,
        }),
      );
      sand.rotation.x = -Math.PI / 2;
      sand.position.set(city.beachStartX + beachW / 2, 0.12, city.height / 2);
      sand.receiveShadow = true;
      out.add(sand);

      const oceanMat = createRealisticWaterMaterial(
        'ocean',
        this.textures.waterNormalMap,
        this.waterUniforms,
      );
      const ocean = new THREE.Mesh(
        new THREE.PlaneGeometry(4200, city.height + 4400, 32, 48),
        oceanMat,
      );
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.set(city.waterStartX + 2100, -0.35, city.height / 2);
      ocean.receiveShadow = true;
      out.add(ocean);

      // 2b. Animated Crashing Surf Wave Ribbons rolling continuously onto Vice Beach sand!
      for (let w = 0; w < 3; w++) {
        const waveMat = new THREE.MeshBasicMaterial({
          color: w === 0 ? '#ffffff' : '#bae6fd',
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        });
        const waveMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(24 - w * 4, city.height + 1600),
          waveMat,
        );
        waveMesh.rotation.x = -Math.PI / 2;
        const baseX = city.waterStartX + 86 + w * 26;
        waveMesh.position.set(baseX, 0.22 + w * 0.03, city.height / 2);
        out.add(waveMesh);
        this.oceanWaveMeshes.push({ mesh: waveMesh, phase: w / 3, baseX });
      }
    }

    if (city.lakes.length > 0) {
      const lakeMat = createRealisticWaterMaterial(
        'lake',
        this.textures.waterNormalMap,
        this.waterUniforms,
      );
      for (const lake of city.lakes) {
        if (lake.shape === 'rect') {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(lake.w, lake.h, 24, 24), lakeMat);
          m.rotation.x = -Math.PI / 2;
          m.position.set(lake.x + lake.w * 0.5, 0.18, lake.y + lake.h * 0.5);
          m.receiveShadow = true;
          out.add(m);
        } else {
          const m = new THREE.Mesh(new THREE.CircleGeometry(1, 36), lakeMat);
          m.rotation.x = -Math.PI / 2;
          m.scale.set(lake.w * 0.5, lake.h * 0.5, 1);
          m.position.set(lake.x, 0.2, lake.y);
          m.receiveShadow = true;
          out.add(m);
        }
      }
    }

    // 3. Winding River (Cypress River in Bohr Bay / Fox River in Oshkosh) & Elevated Bridges
    if (city.riverPoints.length >= 2 || city.bridges.length > 0) {
      const riverMat = createRealisticWaterMaterial(
        'river',
        this.textures.waterNormalMap,
        this.waterUniforms,
      );
      out.add(buildCypressRiverAndBridges(city, this.riverTexture, riverMat));
    }
    const drawbridgeZone = city.bridges.find((b) => b.isDrawbridge);
    if (drawbridgeZone) {
      this.drawbridgeRig = buildOshkoshDrawbridgeRig(drawbridgeZone, this.textures, city);
      out.add(this.drawbridgeRig.group);
    }

    // 4. Asymmetric & Curved Road Segments (instanced dashes & caps, shared curb materials!)
    this.buildRoadNetworkMeshes(city);

    // 5. Singular Handcrafted Landmarks
    const parks = city.extraParks.length > 0 ? [city.park, ...city.extraParks] : [city.park];
    for (const pk of parks) {
      if (pk.radiusX > 0 && pk.radiusY > 0) {
        out.add(buildCentralPark(pk));
      }
    }
    if (city.hasFountain) {
      out.add(buildVaultWaterFountain(city.fountain, this.textures));
    }
    if (city.hasGroceryShell && city.parkingLots[0]) {
      out.add(
        buildEnterableGroceryStore(city.grocery, city.parkingLots[0], this.assets, this.textures),
      );
    }
    if (city.parkingLots[1]) {
      out.add(buildParkingLotMesh(city.parkingLots[1]));
    }
    if (city.hasStreetMarket && city.marketStalls.length > 0) {
      this.streetMarketGroup = buildStreetMarket(city.marketStalls, this.assets, this.textures);
      this.lastDestroyedStallsKey = '';
      out.add(this.streetMarketGroup);
    }
    if (city.hasPier || city.residentialPools.length > 0 || city.props.length > 0) {
      out.add(buildWorldPropsAndPier(city.pier, city.residentialPools, city.props, this.textures));
    }
    for (const gs of city.gasStations) {
      out.add(buildGasStation(gs, this.textures));
    }

    // 5b. Turf overlays per city biome
    const turfMat = new THREE.MeshStandardMaterial({
      color: city.hasOceanBeach ? '#88c996' : '#6ea862',
      map: this.textures.grassMap,
      roughness: 0.94,
    });
    if (city.hasOceanBeach) {
      const ferris = buildCoastalFerrisWheel(6515, 2495);
      this.ferrisWheelMesh = ferris.wheel;
      out.add(ferris.group);
      const lighthouse = buildMarinaLighthouse(6120, 5130);
      this.lighthouseBeam = lighthouse.beam;
      out.add(lighthouse.group);

      const palmTurf = new THREE.Mesh(new THREE.PlaneGeometry(1720, 2680), turfMat);
      palmTurf.rotation.x = -Math.PI / 2;
      palmTurf.position.set(1120, 0.14, 1620);
      palmTurf.receiveShadow = true;
      const northBelt = new THREE.Mesh(new THREE.PlaneGeometry(6600, 620), turfMat);
      northBelt.rotation.x = -Math.PI / 2;
      northBelt.position.set(3200, 0.12, -35);
      const westBelt = new THREE.Mesh(new THREE.PlaneGeometry(620, 5800), turfMat);
      westBelt.rotation.x = -Math.PI / 2;
      westBelt.position.set(-35, 0.12, 2800);
      const southBelt = new THREE.Mesh(new THREE.PlaneGeometry(6600, 920), turfMat);
      southBelt.rotation.x = -Math.PI / 2;
      southBelt.position.set(3200, 0.12, 5685);
      const lighthouseLawn = new THREE.Mesh(new THREE.PlaneGeometry(460, 210), turfMat);
      lighthouseLawn.rotation.x = -Math.PI / 2;
      lighthouseLawn.position.set(6180, 0.13, 5150);
      out.add(palmTurf, northBelt, westBelt, southBelt, lighthouseLawn);
    } else if (city.cityId === 'lambeau_north') {
      // Dedicated Modular Lambeau Field, Titletown District, Tailgate Lot & Green-and-Gold Neighborhoods
      this.lambeauRig = buildLambeauNorthComplex(this.textures);
      out.add(this.lambeauRig.group);
      this.titletownRig = buildTitletownAndNeighborhood(this.textures, this.assets);
      out.add(this.titletownRig.group);
      out.add(
        buildNorthJacksonPortalGantry(
          LAMBEAU_APPROACH.centerX,
          5470,
          '▼ OSHKOSH CITY • DRIVE SOUTH',
          '#f59e0b',
        ),
      );
    } else {
      // Oshkosh Midwest residential lawns, Menominee Park (Murdock -> Fox Mouth), EAA runway, Marina & North Portal
      const oshWestLawn = new THREE.Mesh(new THREE.PlaneGeometry(1850, 2100), turfMat);
      oshWestLawn.rotation.x = -Math.PI / 2;
      oshWestLawn.position.set(1580, 0.1, 2760);
      oshWestLawn.receiveShadow = true;
      const oshEastLawn = new THREE.Mesh(new THREE.PlaneGeometry(1650, 3100), turfMat);
      oshEastLawn.rotation.x = -Math.PI / 2;
      oshEastLawn.position.set(6650, 0.1, 2750);
      oshEastLawn.receiveShadow = true;
      const oshSouthLawn = new THREE.Mesh(new THREE.PlaneGeometry(5800, 1560), turfMat);
      oshSouthLawn.rotation.x = -Math.PI / 2;
      oshSouthLawn.position.set(4200, 0.1, 5820);
      oshSouthLawn.receiveShadow = true;
      out.add(oshWestLawn, oshEastLawn, oshSouthLawn);

      // Full-shoreline Menominee Park greenbelt + concrete seawall walk along Lake Winnebago (z = 1140..4780)
      const menomineeMat = new THREE.MeshStandardMaterial({
        color: '#1a5c34',
        map: this.textures.grassMap,
        roughness: 0.9,
      });
      this.oshkoshTurfMats.push(
        { mat: turfMat, baseColor: turfMat.color.clone() },
        { mat: menomineeMat, baseColor: menomineeMat.color.clone() },
      );
      const menomineeGreen = new THREE.Mesh(
        new THREE.PlaneGeometry(580, 3640),
        menomineeMat,
      );
      menomineeGreen.rotation.x = -Math.PI / 2;
      menomineeGreen.position.set(7630, 0.28, 2960);
      menomineeGreen.receiveShadow = true;
      const seawallMat = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        map: this.textures.concreteMap,
        roughness: 0.85,
      });
      const seawallWalk = new THREE.Mesh(new THREE.PlaneGeometry(36, 3660), seawallMat);
      seawallWalk.rotation.x = -Math.PI / 2;
      seawallWalk.position.set(7902, 0.34, 2960);
      out.add(menomineeGreen, seawallWalk);

      // Distinct EAA Airfield Grounds runway & taxi apron inside eaa_grounds (zero residential clutter!)
      const runwayAsphalt = new THREE.Mesh(
        new THREE.PlaneGeometry(240, 1140),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.86 }),
      );
      runwayAsphalt.rotation.x = -Math.PI / 2;
      runwayAsphalt.position.set(1160, 0.24, 4580);
      runwayAsphalt.receiveShadow = true;
      out.add(runwayAsphalt);
      const stripeMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
      for (let rz = 4080; rz <= 5080; rz += 95) {
        const dash = new THREE.Mesh(new THREE.PlaneGeometry(10, 44), stripeMat);
        dash.rotation.x = -Math.PI / 2;
        dash.position.set(1160, 0.3, rz);
        out.add(dash);
      }

      // EAA Air Museum static apron & parked display airplanes
      out.add(buildEaaParkedAirplanes(this.textures));

      // Fox Valley Campus quad, walks, benches, flagpole and the campus & Tri Delt signs
      const campusGrounds = buildFoxValleyCampusGrounds(this.textures);
      out.add(campusGrounds.group);
      for (const mat of campusGrounds.lawnMats) {
        this.oshkoshTurfMats.push({ mat, baseColor: mat.color.clone() });
      }

      // Southern-most corporate shopping avenue parking apron & stall markings (y = 6194..6460)
      const retailApronMat = new THREE.MeshStandardMaterial({
        color: '#28303d',
        map: this.textures.concreteMap,
        roughness: 0.9,
      });
      const retailApron = new THREE.Mesh(new THREE.PlaneGeometry(6160, 270), retailApronMat);
      retailApron.rotation.x = -Math.PI / 2;
      retailApron.position.set(3980, 0.24, 6325);
      retailApron.receiveShadow = true;
      out.add(retailApron);
      const stallWhiteMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1' });
      for (let sx = 960; sx <= 6880; sx += 44) {
        const stallLine = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 16), stallWhiteMat);
        stallLine.rotation.x = -Math.PI / 2;
        stallLine.position.set(sx, 0.28, 6214);
        out.add(stallLine);
      }

      // Oshkosh Marina wooden piers, boat slips, Harbormaster Boathouse & moored sailboats
      this.marinaRig = buildOshkoshMarinaComplex(this.textures);
      out.add(this.marinaRig.group);

      // Drive-through North Jackson portal gantry leading into modular Lambeau & Titletown zone
      out.add(
        buildNorthJacksonPortalGantry(
          4120,
          760,
          '▲ LAMBEAU FIELD & TITLETOWN • DRIVE NORTH',
          '#4ade80',
        ),
      );
    }

    // 5c. Enterable Interiors are now built LAZILY in `ensureInteriorBuilt()` on first entry!

    // 6. District-varied Buildings & Trees bucketed into 1200×1200 spatial chunks for distance culling
    const CHUNK_SIZE = 1200;
    const chunkMap = new Map<string, OutdoorChunk>();
    const getChunk = (x: number, z: number): THREE.Group => {
      const gx = Math.floor(x / CHUNK_SIZE);
      const gz = Math.floor(z / CHUNK_SIZE);
      const key = `${gx},${gz}`;
      let chunk = chunkMap.get(key);
      if (!chunk) {
        const group = new THREE.Group();
        chunk = { group, cx: (gx + 0.5) * CHUNK_SIZE, cz: (gz + 0.5) * CHUNK_SIZE };
        chunkMap.set(key, chunk);
        this.outdoorChunks.push(chunk);
        out.add(group);
      }
      return chunk.group;
    };

    const roofMat = new THREE.MeshStandardMaterial({
      color: '#525864',
      map: this.textures.concreteMap,
      normalMap: this.textures.concreteNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.88,
    });
    if (city.cityId !== 'leonida_bay') {
      this.oshkoshRoofMat = roofMat;
    }
    const lobbyMat = new THREE.MeshStandardMaterial({
      color: '#4b5563',
      map: this.textures.limestoneMap,
      normalMap: this.textures.limestoneNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.65,
      metalness: 0.14,
    });
    this.facadeMats = this.textures.facades.map((set) =>
      applyInteriorParallaxShader(
        new THREE.MeshStandardMaterial({
          map: set.map,
          roughnessMap: set.roughnessMap,
          normalMap: set.normalMap,
          normalScale: new THREE.Vector2(0.95, 0.95),
          emissiveMap: set.emissiveMap,
          emissive: '#ffe2b0',
          emissiveIntensity: 0.85,
          roughness: 0.96,
          metalness: 0.3,
          envMapIntensity: 1.65,
        }),
        set.roomGrid,
        this.interiorParallaxUniforms,
      ),
    );

    // Measure each drawn roof before it joins its chunk, so planes land on (and crash into)
    // the building you see rather than its shorter gameplay box.
    const roofFields = new Map<string, RoofField>();
    // San Bohr City is a beach town: its towers use the coastal off-white facade (8) in place
    // of the red terracotta masonry one (5), which reads as brick.
    const facadeSlot = (idx: number): number => {
      const slot = idx % this.facadeMats.length;
      return city.cityId === 'leonida_bay' && slot === 5 && this.facadeMats.length > 8 ? 8 : slot;
    };
    city.buildings.forEach((b, idx) => {
      if (b.isEnterableShell) return;
      const tower = buildSculptedBuilding(
        b,
        this.facadeMats[facadeSlot(idx)],
        roofMat,
        lobbyMat,
        this.assets,
        idx,
        this.textures,
      );
      roofFields.set(b.id, measureRoofField(tower, b));
      getChunk(b.x + b.w * 0.5, b.y + b.h * 0.5).add(tower);
    });
    city.setRoofFields(roofFields);

    // Distant perimeter skyline silhouettes (instanced — 2 draw calls total!)
    this.buildPerimeterSkyline(city, roofMat);

    // 7. Curved Palms & Leafy Park Trees (Tier 4 ringed fibrous palm bark + lush natural fronds!)
    const trunkMat = new THREE.MeshStandardMaterial({
      color: '#8f755d',
      map: this.textures.palmBarkMap,
      normalMap: this.textures.palmBarkNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughness: 0.9,
    });
    const frondMat = new THREE.MeshStandardMaterial({
      color: '#226b3e',
      roughness: 0.64,
    });
    for (const palm of city.palms) {
      getChunk(palm.x, palm.y).add(buildSculptedPalm(palm, trunkMat, frondMat, this.textures));
    }

    // 8. Gooseneck Streetlamps, Traffic Signals & Boardwalk Bollards (instanced!)
    this.buildStreetFurniture(city);

    // 8a. Tier 4 Instanced Urban Street Clutter (fire hydrants, trash bins, mailboxes & bus shelters!)
    this.buildUrbanStreetClutter(city);

    // 8b. Functioning 3D Traffic Lights (major avenues) & STOP Signs (Palm Heights & side streets)
    const trafficCtrl = buildIntersectionTrafficControls(city);
    out.add(trafficCtrl.group);
    this.trafficLights = trafficCtrl.trafficLights;

    // 9. Holographic POI Beacons (storefronts use subtle glass doors & signs instead of beams!)
    for (const poi of city.pois) {
      if (
        poi.kind === 'gas_store_door' ||
        poi.kind === 'corner_store_door' ||
        poi.kind === 'diner_door' ||
        poi.kind === 'parking_garage_door' ||
        poi.kind === 'armory'
      ) {
        continue;
      }
      const isCompact =
        poi.kind === 'grocery' ||
        poi.kind === 'market_stall' ||
        poi.kind === 'gas_station' ||
        poi.kind === 'bullseye_door' ||
        poi.kind === 'debs_door' ||
        poi.kind === 'lecture_hall_door';
      const beacon = this.createHologramBeacon(
        poi.color,
        isCompact ? poi.radius * 0.35 : poi.radius * 0.55,
        isCompact ? 10 : 195,
      );
      beacon.position.set(poi.x, 0, poi.y);
      out.add(beacon);
      this.poiBeacons.set(poi.id, beacon);
    }

    // 10. Find window glass across the finished city so it can glow warm after dark
    this.nightLights.collectWindows(out);
  }

  private buildRoadNetworkMeshes(city: CityMap): void {
    const out = this.outdoorCityGroup;
    const roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphaltMap,
      roughnessMap: this.textures.asphaltRoughness,
      normalMap: this.textures.asphaltNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.84,
      metalness: 0.12,
      envMapIntensity: 0.95,
    });
    applyWetAsphaltShader(roadMat, this.wetAsphaltUniforms);
    this.roadMat = roadMat;
    const marketCobbleMat = new THREE.MeshStandardMaterial({
      color: '#6b6560',
      map: this.textures.concreteMap,
      normalMap: this.textures.concreteNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughness: 0.82,
    });
    const dashMat = new THREE.MeshBasicMaterial({ color: '#eab308' });
    const crosswalkMat = new THREE.MeshStandardMaterial({
      color: '#e5e7eb',
      roughness: 0.72,
    });
    // Authentic weathered raised concrete curbs (NO neon cyan Tron lasers!)
    const concreteCurbMat = new THREE.MeshStandardMaterial({
      color: '#a3aab5',
      map: this.textures.concreteMap,
      normalMap: this.textures.concreteNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.82,
    });

    const dummy = new THREE.Object3D();

    // 1. Instanced circular asphalt intersection caps (1 draw call for all intersections!)
    const unitCapGeo = new THREE.CircleGeometry(1, 18);
    unitCapGeo.rotateX(-Math.PI / 2);
    const capInst = new THREE.InstancedMesh(unitCapGeo, roadMat, city.intersections.length);
    capInst.receiveShadow = true;
    city.intersections.forEach((node, i) => {
      const capR = isQuietResidentialDistrict(node.district) ? 54 : 82;
      dummy.position.set(node.x, 0.27, node.y);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(capR, 1, capR);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);
    });
    capInst.instanceMatrix.needsUpdate = true;
    out.add(capInst);

    const unitPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const unitCurbGeo = new THREE.BoxGeometry(1, 1.5, 2.8);
    const dashTransforms: Array<{ x: number; y: number; z: number; angle: number; pitch: number }> = [];
    const crosswalkTransforms: Array<{ x: number; y: number; z: number; angle: number; w: number; l: number }> = [];

    // 2. Render every road segment dynamically (supports variable widths, curved roads & arched elevated bridges!)
    city.segments.forEach((seg, segIdx) => {
      const a = city.getIntersection(seg.fromId);
      const b = city.getIntersection(seg.toId);
      if (!a || !b) return;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      const angle = Math.atan2(dy, dx);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const nx = -dy / len;
      const ny = dx / len;

      const segHorizontal = Math.abs(dx) >= Math.abs(dy);
      const elevatedBridge = seg.isBridge
        ? city.bridges.find((br) => {
            if (!city.isElevatedBridge(br)) return false;
            const p = city.getBridgeProfile(br);
            if (p.isEastWest !== segHorizontal) return false;
            const crossDist = p.isEastWest ? Math.abs(my - br.y) : Math.abs(mx - br.x);
            if (crossDist > 42) return false;
            const segMin = p.isEastWest ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
            const segMax = p.isEastWest ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
            const brCoord = p.isEastWest ? br.x : br.y;
            return brCoord >= segMin - 40 && brCoord <= segMax + 40;
          })
        : undefined;

      const bridgeProfile = elevatedBridge ? city.getBridgeProfile(elevatedBridge) : null;
      const brAxis = elevatedBridge && bridgeProfile ? (bridgeProfile.isEastWest ? elevatedBridge.x : elevatedBridge.y) : 0;

      if (elevatedBridge && bridgeProfile) {
        const p = bridgeProfile;
        const segMin = p.isEastWest ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
        const segMax = p.isEastWest ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
        const crossCoord = p.isEastWest ? (a.y + b.y) * 0.5 : (a.x + b.x) * 0.5;
        const spanStart = Math.max(segMin, brAxis - p.halfTotal);
        const spanEnd = Math.min(segMax, brAxis + p.halfTotal);

        const addFlatStrip = (u0: number, u1: number): void => {
          const l = u1 - u0;
          if (l <= 4) return;
          const strip = new THREE.Mesh(unitPlaneGeo, roadMat);
          strip.scale.set(l, seg.width, 1);
          strip.rotation.x = -Math.PI / 2;
          strip.rotation.z = p.isEastWest ? 0 : -Math.PI / 2;
          const c = (u0 + u1) * 0.5;
          strip.position.set(
            p.isEastWest ? c : crossCoord,
            0.285 + (segIdx % 4) * 0.004,
            p.isEastWest ? crossCoord : c,
          );
          strip.receiveShadow = true;
          out.add(strip);
        };

        const addArchedStrip = (u0: number, u1: number): void => {
          const l = u1 - u0;
          if (l <= 4) return;
          const segSteps = Math.max(10, Math.round(l / 12));
          const geo = new THREE.PlaneGeometry(l, seg.width, segSteps, 1);
          geo.rotateX(-Math.PI / 2);
          if (!p.isEastWest) geo.rotateY(-Math.PI / 2);
          const centerAxis = (u0 + u1) * 0.5;
          const offX = p.isEastWest ? centerAxis : crossCoord;
          const offZ = p.isEastWest ? crossCoord : centerAxis;
          const posAttr = geo.attributes.position;
          for (let vi = 0; vi < posAttr.count; vi++) {
            const wx = posAttr.getX(vi) + offX;
            const wz = posAttr.getZ(vi) + offZ;
            const elev = city.getBridgeDeckElevation(wx, wz);
            posAttr.setY(vi, Math.max(0.295, elev + 0.08));
          }
          geo.computeVertexNormals();
          const strip = new THREE.Mesh(geo, roadMat);
          strip.position.set(offX, 0, offZ);
          strip.receiveShadow = true;
          out.add(strip);
        };

        addFlatStrip(segMin - seg.width * 0.06, spanStart + 0.5);
        addFlatStrip(spanEnd - 0.5, segMax + seg.width * 0.06);
        if (elevatedBridge.isDrawbridge) {
          addArchedStrip(spanStart, brAxis - 110);
          addArchedStrip(brAxis + 110, spanEnd);
        } else {
          addArchedStrip(spanStart, spanEnd);
        }

        // Ground-level curbs only along flat land approaches (sloped bridge guardrails replace curbs over the arch)
        for (const [c0, c1] of [
          [segMin + seg.width * 0.525, spanStart],
          [spanEnd, segMax - seg.width * 0.525],
        ]) {
          const cl = c1 - c0;
          if (cl <= 12) continue;
          const cMid = (c0 + c1) * 0.5;
          for (const side of [-1, 1]) {
            const curb = new THREE.Mesh(unitCurbGeo, concreteCurbMat);
            curb.scale.set(cl, 1, 1);
            curb.rotation.y = p.isEastWest ? 0 : -Math.PI / 2;
            const lat = (seg.width / 2 + 1.1) * side;
            curb.position.set(
              p.isEastWest ? cMid : crossCoord + lat,
              0.72,
              p.isEastWest ? crossCoord + lat : cMid,
            );
            curb.receiveShadow = true;
            out.add(curb);
          }
        }
      } else {
        const strip = new THREE.Mesh(unitPlaneGeo, seg.isClosedMarket ? marketCobbleMat : roadMat);
        strip.scale.set(len + seg.width * 0.12, seg.width, 1);
        strip.rotation.x = -Math.PI / 2;
        strip.rotation.z = -angle;
        strip.position.set(mx, seg.isBridge ? 0.56 : 0.285 + (segIdx % 4) * 0.004, my);
        strip.receiveShadow = true;
        out.add(strip);

        // Raised weathered concrete curbs neatly trimmed at intersection edges!
        const curbLen = len - seg.width * 1.05;
        if (curbLen > 16) {
          for (const side of [-1, 1]) {
            const curb = new THREE.Mesh(unitCurbGeo, concreteCurbMat);
            curb.scale.set(curbLen, 1, 1);
            curb.rotation.y = -angle;
            curb.position.set(
              mx + nx * (seg.width / 2 + 1.1) * side,
              seg.isBridge ? 1.15 : 0.72,
              my + ny * (seg.width / 2 + 1.1) * side,
            );
            curb.receiveShadow = true;
            out.add(curb);
          }
        }
      }

      // Painted white zebra crosswalks & stop bars at both intersection ends!
      if (!seg.isClosedMarket && !seg.isBridge && len > seg.width * 1.6) {
        const ux = dx / len;
        const uy = dy / len;
        const inset = seg.width * 0.62;
        const stripeCount = Math.max(4, Math.floor(seg.width / 16));
        for (const endPos of [
          { x: a.x + ux * inset, y: a.y + uy * inset, stopSign: 1 },
          { x: b.x - ux * inset, y: b.y - uy * inset, stopSign: -1 },
        ]) {
          // Zebra bars across road width
          for (let k = 0; k < stripeCount; k++) {
            const lat = ((k + 0.5) / stripeCount - 0.5) * (seg.width - 14);
            crosswalkTransforms.push({
              x: endPos.x + nx * lat,
              y: 0.41,
              z: endPos.y + ny * lat,
              angle,
              l: 16,
              w: 5.5,
            });
          }
          // Crisp white stop line slightly back from crosswalk
          crosswalkTransforms.push({
            x: endPos.x + ux * (14 * endPos.stopSign),
            y: 0.41,
            z: endPos.y + uy * (14 * endPos.stopSign),
            angle,
            l: 2.8,
            w: seg.width - 12,
          });
        }
      }

      // Collect dashed amber centerline transforms for single InstancedMesh!
      if (!seg.isClosedMarket) {
        const steps = Math.floor(len / 72);
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          if (t * len < seg.width * 0.8 || (1 - t) * len < seg.width * 0.8) continue;
          const dxAt = a.x + dx * t;
          const dz = a.y + dy * t;
          if (elevatedBridge && bridgeProfile) {
            const du = bridgeProfile.isEastWest ? dxAt : dz;
            if (elevatedBridge.isDrawbridge && Math.abs(du - brAxis) < 116) continue;
          }
          const elevHere = city.getBridgeDeckElevation(dxAt, dz);
          const pitch = elevHere > 0.05 || elevatedBridge ? city.getBridgePitchAt(dxAt, dz, angle) : 0;
          dashTransforms.push({
            x: dxAt,
            y: elevHere > 0.05 ? elevHere + 0.18 : 0.42,
            z: dz,
            angle,
            pitch,
          });
        }
      }
    });

    // 3. Single InstancedMesh for ALL ~600+ dashed road centerlines (1 draw call!)
    if (dashTransforms.length > 0) {
      const dashGeo = new THREE.PlaneGeometry(24, 2.6);
      dashGeo.rotateX(-Math.PI / 2);
      const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashTransforms.length);
      dummy.rotation.order = 'YXZ';
      dashTransforms.forEach((d, i) => {
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, -d.angle, d.pitch);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashInst.setMatrixAt(i, dummy.matrix);
      });
      dummy.rotation.order = 'XYZ';
      dashInst.instanceMatrix.needsUpdate = true;
      out.add(dashInst);
    }

    // 4. Single InstancedMesh for ALL painted white zebra crosswalks & stop bars (1 draw call!)
    if (crosswalkTransforms.length > 0) {
      const cwGeo = new THREE.PlaneGeometry(1, 1);
      cwGeo.rotateX(-Math.PI / 2);
      const cwInst = new THREE.InstancedMesh(cwGeo, crosswalkMat, crosswalkTransforms.length);
      cwInst.receiveShadow = true;
      crosswalkTransforms.forEach((c, i) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, -c.angle, 0);
        dummy.scale.set(c.l, 1, c.w);
        dummy.updateMatrix();
        cwInst.setMatrixAt(i, dummy.matrix);
      });
      cwInst.instanceMatrix.needsUpdate = true;
      out.add(cwInst);
    }
  }

  private buildPerimeterSkyline(city: CityMap, _roofMat: THREE.MeshStandardMaterial): void {
    // Keep scenic greenbelt trees strictly OUTSIDE the solid outer building ring (instanced: 3 draw calls!)
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#4d352a', roughness: 0.9 });
    const treeFoliageMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8 }),
      1.05,
    );
    const treeLeafCardMat = applyFoliageWindShader(
      new THREE.MeshStandardMaterial({
        color: '#228b42',
        map: this.textures.leafCanopyMap,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.74,
      }),
      1.2,
    );
    if (city.cityId !== 'leonida_bay') {
      this.oshkoshTurfMats.push({ mat: treeFoliageMat, baseColor: treeFoliageMat.color.clone() });
      this.oshkoshTurfMats.push({ mat: treeLeafCardMat, baseColor: treeLeafCardMat.color.clone() });
    }

    const trees: Array<{ x: number; z: number; crownRadius: number }> = [];
    const queueTree = (x: number, z: number, crownRadius: number): void => {
      if (city.getWaterInfoAt(x, z).inWater) return;
      trees.push({ x, z, crownRadius });
    };

    if (city.hasOceanBeach) {
      for (let x = 220; x <= 6200; x += 170) queueTree(x, 220, 21);
      for (let z = 220; z <= 5200; z += 170) queueTree(220, z, 21);
      for (let x = 350; x <= 6050; x += 175) queueTree(x, 5275, 20);
    } else if (city.cityId === 'lambeau_north') {
      for (let x = 140; x <= 8080; x += 210) queueTree(x, 120, 22);
      for (let z = 220; z <= 5020; z += 210) {
        queueTree(140, z, 22);
        queueTree(8080, z, 22);
      }
      for (let x = 220; x <= 4960; x += 215) queueTree(x, 4960, 21);
      for (let x = 5640; x <= 7980; x += 215) queueTree(x, 4960, 21);
      for (let z = 4960; z <= 5560; z += 145) {
        queueTree(LAMBEAU_APPROACH.minX - 65, z, 20);
        queueTree(LAMBEAU_APPROACH.maxX + 65, z, 20);
      }
    } else {
      for (let x = 3200; x <= 3880; x += 165) queueTree(x, 920, 21);
      for (let x = 4360; x <= 7860; x += 165) queueTree(x, 920, 21);
      for (let z = 1780; z <= 6480; z += 170) queueTree(260, z, 21);
      for (let x = 350; x <= 7820; x += 175) queueTree(x, 6540, 20);
    }

    if (trees.length === 0) return;

    const trunkGeo = new THREE.CylinderGeometry(3, 4.5, 26, 6);
    const crownGeo = new THREE.DodecahedronGeometry(1, 1);
    const leafPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const trunkInst = new THREE.InstancedMesh(trunkGeo, treeTrunkMat, trees.length);
    const crownInst = new THREE.InstancedMesh(crownGeo, treeFoliageMat, trees.length);
    const leafInst = new THREE.InstancedMesh(leafPlaneGeo, treeLeafCardMat, trees.length * 2);
    trunkInst.castShadow = true;
    crownInst.castShadow = true;
    leafInst.castShadow = true;

    const dummy = new THREE.Object3D();
    trees.forEach((t, i) => {
      dummy.position.set(t.x, 13, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(t.x, 32, t.z);
      dummy.scale.setScalar(t.crownRadius * 0.88);
      dummy.updateMatrix();
      crownInst.setMatrixAt(i, dummy.matrix);

      const cardS = t.crownRadius * 2.25;
      for (let k = 0; k < 2; k++) {
        dummy.position.set(t.x, 32.5, t.z);
        dummy.rotation.set((k === 0 ? 1 : -1) * 0.18, (k * Math.PI) / 2 + (i % 5) * 0.3, 0);
        dummy.scale.set(cardS, cardS * 0.88, 1);
        dummy.updateMatrix();
        leafInst.setMatrixAt(i * 2 + k, dummy.matrix);
      }
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    leafInst.instanceMatrix.needsUpdate = true;
    this.outdoorCityGroup.add(trunkInst, crownInst, leafInst);
  }

  private buildStreetFurniture(city: CityMap): void {
    const out = this.outdoorCityGroup;
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      metalness: 0.78,
      roughness: 0.3,
    });
    const bulbMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ffd79a').multiplyScalar(1.8),
    });
    this.nightLights.addBulbMaterial(bulbMat);
    const signalHousingMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });
    const greenLensMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#22c55e').multiplyScalar(1.9),
    });
    const redLensMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff2055').multiplyScalar(1.9),
    });

    const lampPositions: Array<{ ox: number; oz: number; isGreen: boolean }> = [];
    for (let i = 0; i < city.intersections.length; i++) {
      const node = city.intersections[i];
      const ox = node.x + 76;
      const oz = node.y + 76;
      if (city.pointInsideBuilding(ox, oz, 4) || city.getWaterInfoAt(ox, oz).inWater) continue;
      lampPositions.push({ ox, oz, isGreen: i % 2 === 0 });
    }

    const dummy = new THREE.Object3D();
    if (lampPositions.length > 0) {
      const n = lampPositions.length;
      const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.1, 1.6, 48, 7), poleMat, n);
      const armInst = new THREE.InstancedMesh(new THREE.BoxGeometry(16, 1.2, 1.2), poleMat, n);
      const bulbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(5.5, 1.2, 2.4), bulbMat, n);
      const sigBoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.5, 9.5, 3.5), signalHousingMat, n);

      const greenPos = lampPositions.filter((p) => p.isGreen);
      const redPos = lampPositions.filter((p) => !p.isGreen);
      const lensGeo = new THREE.SphereGeometry(1.3, 8, 8);
      const greenInst = new THREE.InstancedMesh(lensGeo, greenLensMat, Math.max(1, greenPos.length));
      const redInst = new THREE.InstancedMesh(lensGeo, redLensMat, Math.max(1, redPos.length));

      lampPositions.forEach((p, i) => {
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(p.ox, 24, p.oz);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.ox - 7.5, 47.5, p.oz);
        dummy.updateMatrix();
        armInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.ox - 14.5, 46.8, p.oz);
        dummy.updateMatrix();
        bulbInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(p.ox - 6.5, 41.5, p.oz);
        dummy.updateMatrix();
        sigBoxInst.setMatrixAt(i, dummy.matrix);
      });

      greenPos.forEach((p, i) => {
        dummy.position.set(p.ox - 6.5, 39.2, p.oz + 1.8);
        dummy.updateMatrix();
        greenInst.setMatrixAt(i, dummy.matrix);
      });
      redPos.forEach((p, i) => {
        dummy.position.set(p.ox - 6.5, 43.8, p.oz + 1.8);
        dummy.updateMatrix();
        redInst.setMatrixAt(i, dummy.matrix);
      });

      poleInst.instanceMatrix.needsUpdate = true;
      armInst.instanceMatrix.needsUpdate = true;
      bulbInst.instanceMatrix.needsUpdate = true;
      sigBoxInst.instanceMatrix.needsUpdate = true;
      greenInst.instanceMatrix.needsUpdate = true;
      redInst.instanceMatrix.needsUpdate = true;
      out.add(poleInst, armInst, bulbInst, sigBoxInst);
      if (greenPos.length > 0) out.add(greenInst);
      if (redPos.length > 0) out.add(redInst);
    }

    // Warm streetlights along every street + light pools on the ground under each lamp (night only)
    this.nightLights.buildStreetlights(
      city,
      out,
      poleMat,
      lampPositions.map((p) => ({ x: p.ox - 14.5, z: p.oz })),
    );

    // Instanced boardwalk neon bollards (2 draw calls total!)
    const bollardZs: number[] = [];
    for (let z = 420; z <= 5400; z += 180) bollardZs.push(z);
    if (bollardZs.length > 0) {
      const bollardCapMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ff3ea5').multiplyScalar(1.8),
      });
      const postInst = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(1.4, 1.4, 11, 8),
        poleMat,
        bollardZs.length,
      );
      const capInst = new THREE.InstancedMesh(
        new THREE.SphereGeometry(1.8, 8, 8),
        bollardCapMat,
        bollardZs.length,
      );
      bollardZs.forEach((z, i) => {
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(city.boardwalkStartX, 5.5, z);
        dummy.updateMatrix();
        postInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(city.boardwalkStartX, 11.5, z);
        dummy.updateMatrix();
        capInst.setMatrixAt(i, dummy.matrix);
      });
      postInst.instanceMatrix.needsUpdate = true;
      capInst.instanceMatrix.needsUpdate = true;
      out.add(postInst, capInst);
    }
  }

  /**
   * Tier 4 100%-Instanced Urban Street Clutter (~7 draw calls for the ENTIRE city!):
   * Fire hydrants, metallic trash cans, USPS mailboxes & glass-and-aluminum bus stop shelters.
   */
  private buildUrbanStreetClutter(city: CityMap): void {
    const out = this.outdoorCityGroup;
    const hydrants: Array<{ x: number; z: number }> = [];
    const bins: Array<{ x: number; z: number }> = [];
    const mailboxes: Array<{ x: number; z: number }> = [];
    const shelters: Array<{ x: number; z: number; rotY: number }> = [];

    for (let i = 0; i < city.intersections.length; i++) {
      const node = city.intersections[i];
      const off = isQuietResidentialDistrict(node.district) ? 58 : 80;
      const hx = node.x - off;
      const hz = node.y + off;
      if (!city.pointInsideBuilding(hx, hz, 6) && !city.getWaterInfoAt(hx, hz).inWater) {
        hydrants.push({ x: hx, z: hz });
      }
      const bx = node.x + off;
      const bz = node.y - off;
      if (!city.pointInsideBuilding(bx, bz, 6) && !city.getWaterInfoAt(bx, bz).inWater) {
        bins.push({ x: bx, z: bz });
      }
      if (i % 2 === 0 && !isQuietResidentialDistrict(node.district)) {
        const mx = node.x - off;
        const mz = node.y - off;
        if (!city.pointInsideBuilding(mx, mz, 7) && !city.getWaterInfoAt(mx, mz).inWater) {
          mailboxes.push({ x: mx, z: mz });
        }
      }
    }

    // Place glass bus stop shelters along wide avenues
    city.segments.forEach((seg, idx) => {
      if (idx % 4 !== 0 || seg.isBridge || seg.isClosedMarket || seg.width < 88) return;
      const a = city.getIntersection(seg.fromId);
      const b = city.getIntersection(seg.toId);
      if (!a || !b) return;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 360) return;
      const nx = -dy / len;
      const ny = dx / len;
      const sx = a.x + dx * 0.5 + nx * (seg.width * 0.5 + 14);
      const sz = a.y + dy * 0.5 + ny * (seg.width * 0.5 + 14);
      if (isQuietResidentialDistrict(city.getDistrictAt(sx, sz))) return;
      if (city.pointInsideBuilding(sx, sz, 16) || city.getWaterInfoAt(sx, sz).inWater) return;
      shelters.push({ x: sx, z: sz, rotY: -Math.atan2(dy, dx) });
    });

    const dummy = new THREE.Object3D();

    if (hydrants.length > 0) {
      const hydMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.42, metalness: 0.35 });
      const hydCapMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8, roughness: 0.25 });
      const bodyInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.4, 1.8, 6.2, 8), hydMat, hydrants.length);
      const capInst = new THREE.InstancedMesh(new THREE.SphereGeometry(1.5, 8, 6), hydCapMat, hydrants.length);
      hydrants.forEach((h, i) => {
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.position.set(h.x, 3.1, h.z);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(i, dummy.matrix);
        dummy.position.set(h.x, 6.4, h.z);
        dummy.updateMatrix();
        capInst.setMatrixAt(i, dummy.matrix);
      });
      bodyInst.instanceMatrix.needsUpdate = true;
      capInst.instanceMatrix.needsUpdate = true;
      out.add(bodyInst, capInst);
    }

    if (bins.length > 0) {
      const binMat = new THREE.MeshStandardMaterial({ color: '#1f4d36', roughness: 0.55, metalness: 0.4 });
      const binInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(2.5, 2.2, 7.2, 8), binMat, bins.length);
      bins.forEach((b, i) => {
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.position.set(b.x, 3.6, b.z);
        dummy.updateMatrix();
        binInst.setMatrixAt(i, dummy.matrix);
      });
      binInst.instanceMatrix.needsUpdate = true;
      out.add(binInst);
    }

    if (mailboxes.length > 0) {
      const mbMat = new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.42, metalness: 0.45 });
      const mbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(4.2, 8.2, 4.2), mbMat, mailboxes.length);
      mailboxes.forEach((m, i) => {
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.position.set(m.x, 4.1, m.z);
        dummy.updateMatrix();
        mbInst.setMatrixAt(i, dummy.matrix);
      });
      mbInst.instanceMatrix.needsUpdate = true;
      out.add(mbInst);
    }

    if (shelters.length > 0) {
      const aluMat = new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.78, roughness: 0.28 });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: '#bae6fd',
        transparent: true,
        opacity: 0.38,
        roughness: 0.1,
      });
      const roofInst = new THREE.InstancedMesh(new THREE.BoxGeometry(28, 1.2, 11), aluMat, shelters.length);
      const backInst = new THREE.InstancedMesh(new THREE.BoxGeometry(26, 15, 0.8), glassMat, shelters.length);
      const benchInst = new THREE.InstancedMesh(new THREE.BoxGeometry(20, 1.2, 4.2), aluMat, shelters.length);
      shelters.forEach((sh, i) => {
        dummy.rotation.set(0, sh.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.position.set(sh.x, 16.5, sh.z);
        dummy.updateMatrix();
        roofInst.setMatrixAt(i, dummy.matrix);
        dummy.position.set(sh.x, 8.5, sh.z);
        dummy.updateMatrix();
        backInst.setMatrixAt(i, dummy.matrix);
        dummy.position.set(sh.x, 4.2, sh.z);
        dummy.updateMatrix();
        benchInst.setMatrixAt(i, dummy.matrix);
      });
      roofInst.instanceMatrix.needsUpdate = true;
      backInst.instanceMatrix.needsUpdate = true;
      benchInst.instanceMatrix.needsUpdate = true;
      out.add(roofInst, backInst, benchInst);
    }
  }

  private createHologramBeacon(color: string, radius: number, height: number): THREE.Group {
    const group = new THREE.Group();
    const hdrColor = new THREE.Color(color).multiplyScalar(1.45);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.74, radius, 32),
      new THREE.MeshBasicMaterial({
        color: hdrColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.78;
    group.add(ring);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.22, radius * 0.52, height, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: hdrColor,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    beam.position.y = height / 2;
    group.add(beam);

    return group;
  }

  private buildJonJon(): void {
    this.jonJonVisual = buildPlayerCharacter(DEFAULT_PLAYER_AVATAR, this.textures);
    this.lastPlayerAvatarKey = JSON.stringify(DEFAULT_PLAYER_AVATAR);
    this.scene.add(this.jonJonVisual.group);
  }

  private rebuildPlayerVisual(avatar: PlayerAvatarConfig): void {
    if (this.jonJonVisual) {
      this.scene.remove(this.jonJonVisual.group);
    }
    this.jonJonVisual = buildPlayerCharacter(avatar, this.textures);
    this.scene.add(this.jonJonVisual.group);
  }

  private buildMissionBeacon(): void {
    this.missionBeacon = this.createHologramBeacon('#facc15', 42, 340);
    this.missionBeacon.visible = false;
    this.outdoorDynamicGroup.add(this.missionBeacon);

    this.gpsBeacon = this.createHologramBeacon('#c084fc', 34, 460);
    this.gpsBeacon.visible = false;
    this.outdoorDynamicGroup.add(this.gpsBeacon);
  }

  private syncTrafficLights(city: CityMap, simTime: number): void {
    for (const tl of this.trafficLights) {
      const node = city.getIntersection(tl.nodeId);
      if (!node) continue;
      const sig = city.getTrafficLightState(node, simTime);
      tl.nsRed.color.set(sig.ns === 'red' ? '#ff2442' : '#2a080c');
      tl.nsYellow.color.set(sig.ns === 'yellow' ? '#fbbf24' : '#2a1c06');
      tl.nsGreen.color.set(sig.ns === 'green' ? '#10b981' : '#052214');
      tl.ewRed.color.set(sig.ew === 'red' ? '#ff2442' : '#2a080c');
      tl.ewYellow.color.set(sig.ew === 'yellow' ? '#fbbf24' : '#2a1c06');
      tl.ewGreen.color.set(sig.ew === 'green' ? '#10b981' : '#052214');
    }
  }

  /** Places the player's avatar in a boat's helm seat, legs bent and both hands on the wheel. */
  private seatJonJonAtHelm(vis: CharacterVisual, helmSeat: THREE.Object3D, wheelTurn: number): void {
    vis.group.visible = true;
    helmSeat.updateWorldMatrix(true, false);
    helmSeat.getWorldPosition(vis.group.position);
    helmSeat.getWorldQuaternion(vis.group.quaternion);
    if (vis.weaponModels) {
      for (const mesh of Object.values(vis.weaponModels)) {
        if (mesh) mesh.visible = false;
      }
    }
    if (vis.weaponMesh) vis.weaponMesh.visible = false;
    if (vis.umbrellaGroup) vis.umbrellaGroup.visible = false;
    vis.torsoGroup.rotation.set(0, 0, 0);
    vis.torsoGroup.position.y = 0;
    vis.torsoGroup.scale.y = 1 + Math.sin(this.animTime * 2.0) * 0.006;
    vis.leftLeg.rotation.set(0, 0, 1.38);
    vis.rightLeg.rotation.set(0, 0, 1.38);
    if (vis.leftKnee) vis.leftKnee.rotation.z = -1.36;
    if (vis.rightKnee) vis.rightKnee.rotation.z = -1.36;
    // Hands follow the wheel: one reaches a little higher as it turns
    const reach = (helmSeat.userData.armRaise as number | undefined) ?? 0.9;
    const turn = clamp(wheelTurn * 0.25, -0.2, 0.2);
    vis.leftArm.rotation.set(0, 0, reach - 0.12 + turn);
    vis.rightArm.rotation.set(0, 0, reach - 0.12 - turn);
    if (vis.leftElbow) vis.leftElbow.rotation.z = 0.3;
    if (vis.rightElbow) vis.rightElbow.rotation.z = 0.3;
    if (vis.headGroup) vis.headGroup.rotation.set(0, clamp(-wheelTurn * 0.18, -0.25, 0.25), 0);
  }

  private syncJonJon(
    player: PlayerState,
    busted: WorldState['bustedSequence'],
    dt: number,
    isAiming = false,
    seatedYOffset: number | null = null,
    hideWeapon = false,
    hideForFirstPerson = false,
    vehicleFirstPerson = false,
  ): void {
    const isSeated = seatedYOffset !== null;
    const vis = this.jonJonVisual;

    // At the helm of a boat the player's own avatar sits in the open cockpit, at the wheel.
    const boatVis = player.vehicleId ? this.vehicleVisuals.get(player.vehicleId) : undefined;
    if (boatVis?.helmSeat && boatVis.group.visible && !vehicleFirstPerson) {
      this.seatJonJonAtHelm(vis, boatVis.helmSeat, boatVis.steeringWheel?.rotation.x ?? 0);
      return;
    }

    vis.group.visible = !player.vehicleId && !hideForFirstPerson;
    if (player.vehicleId || hideForFirstPerson) return;

    vis.group.position.set(player.x, player.z + (seatedYOffset ?? 0), player.y);
    vis.group.rotation.set(0, -player.angle, 0);

    const speed = Math.hypot(player.vx, player.vy);

    // Tier 3 Rigged Skeletal Animation Path!
    if (vis.rig) {
      if (vis.weaponMesh) {
        vis.weaponMesh.visible =
          !isSeated && !player.isSwimming && !player.jacking && !(busted && !busted.respawned);
      }
      if (isSeated) {
        vis.rig.root.rotation.z = 0;
        this.assets.playCharacterAnimation(vis.rig, 'idle', 0.8);
      } else if (busted && !busted.respawned) {
        if (busted.reason === 'busted') {
          // Dramatic takedown: thrown flat onto the asphalt while arresting officer kneels on Jon Jon!
          const slamP = clamp(busted.elapsed / 0.42, 0, 1);
          vis.group.position.set(player.x, player.z + 3.4 * slamP, player.y);
          vis.group.rotation.x = slamP * (Math.PI / 2);
          vis.rig.root.rotation.z = 0;
          this.assets.playCharacterAnimation(vis.rig, 'die', 1.4, true);
        } else {
          const fallP = clamp(busted.elapsed / 0.45, 0, 1);
          vis.group.position.set(player.x, player.z + 3.8 * fallP, player.y);
          vis.group.rotation.x = fallP * (Math.PI / 2);
          vis.rig.root.rotation.z = 0;
          this.assets.playCharacterAnimation(vis.rig, 'die', 1.3, true);
        }
      } else if (player.isSwimming) {
        vis.rig.root.rotation.z = -1.1;
        this.assets.playCharacterAnimation(vis.rig, 'jump', speed > 10 ? 1.4 : 0.7);
      } else {
        vis.rig.root.rotation.z = 0;
        if (player.jacking || player.arrestStruggle) {
          this.assets.playCharacterAnimation(vis.rig, 'attack-melee-right', 1.65);
        } else if (
          (player.activeWeapon === 'fists' || player.activeWeapon === 'stun_baton') &&
          this.meleeSwingTimer > 0
        ) {
          this.assets.playCharacterAnimation(
            vis.rig,
            this.punchHandRight ? 'attack-melee-right' : 'attack-melee-left',
            1.65,
          );
        } else if (player.fireCooldown > 0.05) {
          this.assets.playCharacterAnimation(vis.rig, 'holding-right-shoot', 1.4);
        } else if (speed > 175) {
          this.assets.playCharacterAnimation(vis.rig, 'sprint', 1.25);
        } else if (speed > 12) {
          this.assets.playCharacterAnimation(vis.rig, 'walk', clamp(speed / 115, 0.7, 1.5));
        } else {
          this.assets.playCharacterAnimation(vis.rig, 'idle', 1.0);
        }
      }
      vis.rig.mixer.update(dt);
      return;
    }

    // Procedural fallback animation path
    if (busted && !busted.respawned) {
      if (vis.weaponModels) {
        for (const mesh of Object.values(vis.weaponModels)) {
          if (mesh) mesh.visible = false;
        }
      }
      if (vis.weaponMesh) vis.weaponMesh.visible = false;
      vis.leftArm.rotation.y = 0;
      if (vis.leftElbow) vis.leftElbow.rotation.z = 0.2;
      if (vis.rightElbow) vis.rightElbow.rotation.z = 0.2;

      if (busted.reason === 'knocked_out') {
        const fallP = clamp(busted.elapsed / 0.45, 0, 1);
        vis.group.position.set(player.x, player.z + 3.8 * fallP, player.y);
        vis.group.rotation.x = fallP * (Math.PI / 2);
        vis.torsoGroup.rotation.y = 0;
        vis.torsoGroup.rotation.z = 0;
        vis.torsoGroup.position.y = 0;
        vis.torsoGroup.scale.y = 1;
        vis.leftArm.rotation.z = 1.8 * fallP;
        vis.rightArm.rotation.z = 1.35 * fallP;
        vis.leftLeg.rotation.z = 0.4 * fallP;
        vis.rightLeg.rotation.z = -0.3 * fallP;
        if (vis.leftKnee) vis.leftKnee.rotation.z = -0.25 * fallP;
        if (vis.rightKnee) vis.rightKnee.rotation.z = -0.38 * fallP;
        if (vis.headGroup) vis.headGroup.rotation.set(0, 0, 0);
        return;
      }

      // Dramatic takedown: officer slams Jon Jon flat onto the pavement and pins him down!
      const slamP = clamp(busted.elapsed / 0.42, 0, 1);
      const wriggle = slamP >= 1 ? Math.sin(this.animTime * 11) * 0.14 : 0;
      vis.group.position.set(player.x, player.z + 3.4 * slamP, player.y);
      vis.group.rotation.x = slamP * (Math.PI / 2);
      vis.torsoGroup.rotation.z = wriggle;
      vis.torsoGroup.rotation.y = wriggle * 0.6;
      vis.torsoGroup.position.y = 0;
      vis.torsoGroup.scale.y = 1;
      vis.leftArm.rotation.z = 1.95 * slamP;
      vis.rightArm.rotation.z = 1.75 * slamP;
      vis.leftLeg.rotation.z = 0.25 * slamP;
      vis.rightLeg.rotation.z = -0.2 * slamP;
      if (vis.leftKnee) vis.leftKnee.rotation.z = -0.35 * slamP;
      if (vis.rightKnee) vis.rightKnee.rotation.z = -0.42 * slamP;
      if (vis.headGroup) vis.headGroup.rotation.set(0, 0, 0);
      return;
    }

    vis.torsoGroup.rotation.y = 0;
    const moving = speed > 10;

    if (isSeated) {
      if (vis.weaponModels) {
        for (const mesh of Object.values(vis.weaponModels)) {
          if (mesh) mesh.visible = false;
        }
      }
      if (vis.weaponMesh) vis.weaponMesh.visible = false;
      vis.torsoGroup.rotation.set(0, 0, 0);
      vis.torsoGroup.position.y = 0;
      vis.torsoGroup.scale.y = 1;
      const highStool = (seatedYOffset ?? 0) > 0;
      vis.leftLeg.rotation.z = highStool ? 1.28 : 1.38;
      vis.rightLeg.rotation.z = highStool ? 1.28 : 1.38;
      if (vis.leftKnee) vis.leftKnee.rotation.z = highStool ? -1.24 : -1.36;
      if (vis.rightKnee) vis.rightKnee.rotation.z = highStool ? -1.24 : -1.36;
      if (vis.headGroup) vis.headGroup.rotation.set(0, 0, 0);
      vis.leftArm.rotation.set(0, 0, 0.56);
      vis.rightArm.rotation.set(0, 0, 0.56);
      if (vis.leftElbow) vis.leftElbow.rotation.z = 0.68;
      if (vis.rightElbow) vis.rightElbow.rotation.z = 0.68;
      return;
    }

    if (player.isSwimming) {
      vis.torsoGroup.rotation.z = -1.15;
      vis.torsoGroup.position.y = -6.5 + Math.sin(this.animTime * 4) * 0.8;
      vis.torsoGroup.scale.y = 1;
      const stroke = moving ? Math.sin(player.stepPhase * 1.4) : Math.sin(this.animTime * 2) * 0.25;
      vis.leftArm.rotation.z = 1.4 + stroke * 0.9;
      vis.rightArm.rotation.z = 1.4 - stroke * 0.9;
      vis.leftLeg.rotation.z = -1.2 + stroke * 0.4;
      vis.rightLeg.rotation.z = -1.2 - stroke * 0.4;
      if (vis.leftKnee) vis.leftKnee.rotation.z = -0.28 + stroke * 0.22;
      if (vis.rightKnee) vis.rightKnee.rotation.z = -0.28 - stroke * 0.22;
      if (vis.headGroup) vis.headGroup.rotation.set(0, 0, 0.16);
      if (vis.weaponMesh) vis.weaponMesh.visible = false;
      return;
    }

    this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
    this.firePoseTimer = Math.max(0, this.firePoseTimer - dt);
    this.fireRecoilTimer = Math.max(0, this.fireRecoilTimer - dt);

    // Show ONLY the exact 3D weapon model matching player.activeWeapon (`fists` or Creator hides all models!)
    if (vis.weaponModels) {
      for (const [id, mesh] of Object.entries(vis.weaponModels)) {
        if (mesh) {
          mesh.visible = !hideWeapon && !player.jacking && !player.isSwimming && id === player.activeWeapon;
        }
      }
    } else if (vis.weaponMesh) {
      vis.weaponMesh.visible = !hideWeapon && !player.jacking && player.activeWeapon !== 'fists';
    }

    // Visible face-to-face grappling / punching during carjack struggle!
    if (player.jacking) {
      const tussle = Math.sin(this.animTime * 24);
      vis.torsoGroup.rotation.y = tussle * 0.42;
      vis.torsoGroup.rotation.z = 0;
      vis.torsoGroup.scale.y = 1;
      vis.leftArm.rotation.z = 1.35 + tussle * 0.8;
      vis.rightArm.rotation.z = 1.35 - tussle * 0.8;
      vis.leftArm.rotation.y = 0;
      if (vis.leftElbow) vis.leftElbow.rotation.z = 0.25;
      if (vis.rightElbow) vis.rightElbow.rotation.z = 0.25;
      vis.leftLeg.rotation.z = tussle * 0.35;
      vis.rightLeg.rotation.z = -tussle * 0.35;
      if (vis.leftKnee) vis.leftKnee.rotation.z = -0.18;
      if (vis.rightKnee) vis.rightKnee.rotation.z = -0.18;
      if (vis.headGroup) vis.headGroup.rotation.set(0, -tussle * 0.22, 0);
      vis.torsoGroup.position.y = Math.abs(tussle) * 0.9;
      return;
    }

    const sprintBoost = speed > 175;
    const strideAmp = clamp(speed / 210, 0.28, 1.0) * (sprintBoost ? 0.84 : 0.72);
    const phase = player.stepPhase * 1.45;
    const swing = moving ? Math.sin(phase) * strideAmp : 0;

    vis.leftLeg.rotation.z = swing;
    vis.rightLeg.rotation.z = -swing;
    const bendAmp = moving ? (sprintBoost ? 1.0 : 0.72) : 0;
    if (vis.leftKnee) {
      vis.leftKnee.rotation.z =
        bendAmp > 0
          ? -clamp(
              Math.max(0, Math.cos(phase)) * 0.85 + Math.max(0, -Math.sin(phase)) * 0.35,
              0,
              1.05,
            ) * bendAmp
          : 0;
    }
    if (vis.rightKnee) {
      vis.rightKnee.rotation.z =
        bendAmp > 0
          ? -clamp(
              Math.max(0, -Math.cos(phase)) * 0.85 + Math.max(0, Math.sin(phase)) * 0.35,
              0,
              1.05,
            ) * bendAmp
          : 0;
    }

    const w = player.activeWeapon;
    if (
      (w === 'fists' || w === 'stun_baton') &&
      this.meleeSwingTimer <= 0 &&
      player.fireCooldown > 0.22
    ) {
      this.meleeSwingTimer = 0.42;
      this.firePoseTimer = 1.45;
      this.punchHandRight = !this.punchHandRight;
    }

    const aimActive = isAiming || this.firePoseTimer > 0;
    const recoilKick =
      this.fireRecoilTimer > 0 ? Math.sin((this.fireRecoilTimer / 0.12) * Math.PI) * 0.28 : 0;

    let targetRArm = 0.1;
    let targetRArmY = 0;
    let targetRElbow = 0.22;
    let targetLArm = -swing * 0.7;
    let targetLArmY = 0;
    let targetLElbow = 0.18;
    let targetTorsoY = 0;
    let targetTorsoX = 0;
    let directMeleeDrive = false;

    if (w === 'fists') {
      if (this.meleeSwingTimer > 0) {
        directMeleeDrive = true;
        const p = Math.max(0, Math.min(1, 1 - this.meleeSwingTimer / 0.42));
        const side = this.punchHandRight ? 1 : -1;
        let punchZ = 1.12;
        let punchY = 0;
        let punchElbow = 1.22;

        if (p < 0.24) {
          // Phase 1: cock & flare punching shoulder/elbow wide outside torso silhouette
          const wUp = p / 0.24;
          punchZ = lerp(0.9, -0.45, wUp);
          punchY = -side * 0.46 * wUp;
          punchElbow = lerp(1.0, 1.52, wUp);
          targetTorsoY = -side * 0.52 * wUp;
          targetTorsoX = -0.6 * wUp;
        } else if (p < 0.62) {
          // Phase 2: explosive upward cross-hook lunge + full shoulder rotation
          const s = Math.sin(((p - 0.24) / 0.38) * (Math.PI * 0.5));
          punchZ = lerp(-0.45, 2.04, s);
          punchY = lerp(-side * 0.46, side * 0.36, s);
          punchElbow = lerp(1.52, 0.06, s);
          targetTorsoY = lerp(-side * 0.52, side * 0.74, s);
          targetTorsoX = lerp(-0.6, 2.5, s);
        } else {
          // Phase 3: whip back into tight boxing guard
          const r = (p - 0.62) / 0.38;
          punchZ = lerp(2.04, 1.12, r);
          punchY = lerp(side * 0.36, side * 0.24, r);
          punchElbow = lerp(0.06, 1.22, r);
          targetTorsoY = lerp(side * 0.74, 0, r);
          targetTorsoX = lerp(2.5, 0.2, r);
        }

        if (this.punchHandRight) {
          targetRArm = punchZ;
          targetRArmY = punchY;
          targetRElbow = punchElbow;
          targetLArm = 1.15;
          targetLArmY = -0.26;
          targetLElbow = 1.26;
        } else {
          targetLArm = punchZ;
          targetLArmY = punchY;
          targetLElbow = punchElbow;
          targetRArm = 1.15;
          targetRArmY = 0.26;
          targetRElbow = 1.26;
        }
      } else if (aimActive) {
        // Wide boxing guard stance visible around torso even from behind
        targetRArm = 1.12;
        targetRArmY = 0.26;
        targetRElbow = 1.24;
        targetLArm = 1.12;
        targetLArmY = -0.26;
        targetLElbow = 1.24;
      } else {
        targetRArm = swing * 0.75;
        targetRElbow = 0.18;
      }
    } else if (w === 'stun_baton') {
      if (this.meleeSwingTimer > 0) {
        directMeleeDrive = true;
        const p = Math.max(0, Math.min(1, 1 - this.meleeSwingTimer / 0.42));
        const arc = Math.sin(p * Math.PI);
        targetRArm = 0.35 + arc * 1.9;
        targetRArmY = lerp(-0.4, 0.35, p);
        targetRElbow = 0.16;
        targetTorsoY = arc * 0.62;
        targetTorsoX = arc * 2.0;
      } else {
        targetRArm = 0.08 + swing * 0.3;
        targetRElbow = 0.22;
      }
    } else if (w === 'pulse_pistol' || w === 'plasma_smg') {
      if (aimActive) {
        // Authentic GTA III two-handed aiming/shooting stance (horizontal arm + slight elbow bend)
        targetRArm = 1.44 + recoilKick;
        targetRElbow = 0.13;
        targetLArm = 1.18 + recoilKick * 0.6;
        targetLArmY = -0.35;
        targetLElbow = 0.36;
        targetTorsoY = -0.18;
      } else {
        // Natural relaxed GTA III low-ready pistol carry at hip/side
        targetRArm = 0.1 + swing * 0.25;
        targetRElbow = 0.26;
        targetLArm = -swing * 0.65;
        targetLElbow = 0.2;
      }
    } else if (w === 'scatter_shotgun' || w === 'pulse_carbine' || w === 'emp_launcher') {
      if (aimActive) {
        // Shouldered dead-level rifle / shotgun aiming stance
        targetRArm = 1.32 + recoilKick;
        targetRElbow = 0.25;
        targetLArm = 1.14 + recoilKick * 0.6;
        targetLArmY = -0.44;
        targetLElbow = 0.42;
        targetTorsoY = -0.22;
      } else {
        // Classic GTA III two-handed hip/chest carry while walking or standing
        targetRArm = 0.26 + swing * 0.12;
        targetRElbow = 0.92;
        targetLArm = 0.68 + swing * 0.12;
        targetLArmY = -0.44;
        targetLElbow = 0.56;
        targetTorsoY = -0.14;
      }
    } else if (w === 'frag_grenade') {
      if (this.firePoseTimer > 0.35) {
        targetRArm = 1.9;
        targetRElbow = 0.2;
      } else {
        targetRArm = 0.08 + swing * 0.35;
        targetRElbow = 0.24;
      }
    }

    const poseLerp = directMeleeDrive ? 1 : 1 - Math.exp(-18 * dt);
    vis.rightArm.rotation.z = lerp(vis.rightArm.rotation.z, targetRArm, poseLerp);
    vis.rightArm.rotation.y = lerp(vis.rightArm.rotation.y, targetRArmY, poseLerp);
    if (vis.rightElbow) {
      vis.rightElbow.rotation.z = lerp(vis.rightElbow.rotation.z, targetRElbow, poseLerp);
    }
    vis.leftArm.rotation.z = lerp(vis.leftArm.rotation.z, targetLArm, poseLerp);
    vis.leftArm.rotation.y = lerp(vis.leftArm.rotation.y, targetLArmY, poseLerp);
    if (vis.leftElbow) {
      vis.leftElbow.rotation.z = lerp(vis.leftElbow.rotation.z, targetLElbow, poseLerp);
    }
    vis.torsoGroup.rotation.y = lerp(vis.torsoGroup.rotation.y, targetTorsoY, poseLerp);
    vis.torsoGroup.position.x = lerp(vis.torsoGroup.position.x, targetTorsoX, poseLerp);
    const targetTorsoZ = directMeleeDrive
      ? -0.2
      : sprintBoost
        ? -0.14
        : moving
          ? -0.04
          : 0;
    vis.torsoGroup.rotation.z = lerp(vis.torsoGroup.rotation.z, targetTorsoZ, poseLerp);
    vis.torsoGroup.scale.y = 1 + Math.sin(this.animTime * 2.2) * 0.008;
    vis.torsoGroup.position.y = moving ? Math.abs(Math.sin(player.stepPhase * 1.45)) * 1.1 : 0;
    if (vis.headGroup) {
      const targetHeadY =
        aimActive || this.meleeSwingTimer > 0
          ? -targetTorsoY * 0.65
          : Math.sin(this.animTime * 0.65) * 0.14;
      const targetHeadZ =
        aimActive || this.meleeSwingTimer > 0
          ? -0.06
          : Math.sin(this.animTime * 1.1) * 0.025;
      vis.headGroup.rotation.y = lerp(vis.headGroup.rotation.y, targetHeadY, poseLerp);
      vis.headGroup.rotation.z = lerp(vis.headGroup.rotation.z, targetHeadZ, poseLerp);
    }
  }

  private syncVehicles(
    vehicles: VehicleEntity[],
    dt: number,
    indoorGarageOnly = false,
    playerAvatar?: PlayerAvatarConfig,
    forceDriverResync = false,
    hideAllForPreview = false,
    focusX = 0,
    focusY = 0,
    city?: CityMap,
    pursuitActive = false,
  ): void {
    const aliveIds = new Set<string>();

    for (const v of vehicles) {
      aliveIds.add(v.id);
      const isGarageVeh = Boolean(v.isIndoorGarage);
      const farParked =
        !indoorGarageOnly &&
        Boolean(v.isParkedAmbient) &&
        v.driver === 'none' &&
        (v.x - focusX) * (v.x - focusX) + (v.y - focusY) * (v.y - focusY) > 1400 * 1400;
      const shouldShow = !hideAllForPreview && !farParked && (indoorGarageOnly ? isGarageVeh : !isGarageVeh);
      let vis = this.vehicleVisuals.get(v.id);
      if (!shouldShow) {
        if (vis) vis.group.visible = false;
        continue;
      }
      if (!vis) {
        vis = buildSculptedVehicle(v, this.textures, this.assets);
        (isGarageVeh ? this.scene : this.outdoorDynamicGroup).add(vis.group);
        this.vehicleVisuals.set(v.id, vis);
      } else {
        const expectedParent = isGarageVeh ? this.scene : this.outdoorDynamicGroup;
        if (vis.group.parent !== expectedParent) {
          expectedParent.add(vis.group);
        }
      }
      vis.group.visible = true;

      const isBoat = isBoatVehicle(v.kind);
      vis.group.position.set(
        v.x,
        isBoat ? v.z + Math.sin(this.animTime * 2.2 + v.x * 0.03) * 0.42 : v.z,
        v.y,
      );
      vis.group.rotation.y = -v.angle;

      if (isPlaneVehicle(v.kind)) {
        // Airplane attitude: nose up/down with the flight path, wings bank into turns.
        vis.bodyGroup.rotation.z = v.pitch ?? 0;
        vis.bodyGroup.rotation.x = v.roll ?? 0;
        if (vis.planeAirframe) {
          const tilt = v.airborne ? 0 : (vis.planeGroundTilt ?? 0);
          vis.planeAirframe.rotation.z += (tilt - vis.planeAirframe.rotation.z) * Math.min(1, 4 * dt);
        }
        if (vis.planePropeller) {
          const throttle = v.planeThrottle ?? 0;
          const spinning = v.driver !== 'none' && !v.wrecked;
          vis.planePropeller.rotation.x += (spinning ? 14 + throttle * 46 : 0) * dt;
        }
        if (vis.groundShadow) {
          const showShadow = Boolean(v.airborne) && v.z > 6 && v.z < 900;
          vis.groundShadow.visible = showShadow;
          if (showShadow) {
            vis.groundShadow.position.y = -v.z + 0.6;
            const sc = clamp(1 - v.z / 1400, 0.35, 1);
            vis.groundShadow.scale.set(sc, sc, 1);
          }
        }
      } else if (isBoat) {
        vis.bodyGroup.rotation.z = clamp(v.speed / 580, 0, 0.14);
        vis.bodyGroup.rotation.x = clamp(-v.steerAngle * (v.speed / 260) * 0.22, -0.22, 0.22);
        if (vis.boatPropeller) {
          vis.boatPropeller.rotation.x += (v.driver !== 'none' ? 18 + v.speed * 0.14 : 0) * dt;
        }
        if (vis.wakeMesh) {
          const hasWake = v.speed > 28 && !v.wrecked;
          vis.wakeMesh.visible = hasWake;
          if (hasWake) {
            const wakeScale = clamp(v.speed / 190, 0.4, 1.55);
            vis.wakeMesh.scale.set(wakeScale, wakeScale, 0.14);
          }
        }
      } else {
        const bridgePitch =
          !v.sinking && !isGarageVeh && city ? city.getBridgePitchAt(v.x, v.y, v.angle) : 0;
        vis.bodyGroup.rotation.z = v.sinking ? clamp(v.z * 0.025, -0.35, 0) : bridgePitch;
        vis.bodyGroup.rotation.x = clamp(-v.steerAngle * (v.speed / 320) * 0.24, -0.16, 0.16);
      }
      for (const pivot of vis.frontWheelPivots) {
        pivot.rotation.y = -v.steerAngle * 0.75;
      }

      vis.wheelSpin += v.speed * dt * 0.19;
      for (const w of vis.wheels) {
        w.rotation.z = -vis.wheelSpin;
      }
      // Spin & steer real Tier 3 `.glb` wheels!
      if (vis.glbWheels) {
        for (const w of vis.glbWheels) {
          w.rotation.x = vis.wheelSpin;
        }
      }
      if (vis.glbFrontWheels) {
        for (const fw of vis.glbFrontWheels) {
          fw.rotation.y = -v.steerAngle * 0.6;
        }
      }

      // Show motorcycle rider when occupied (and dress in player's custom jacket color when player rides!)
      if (vis.riderGroup && vis.riderJacketMat) {
        vis.riderGroup.visible = v.driver !== 'none' && !v.wrecked && !v.sinking;
        vis.riderJacketMat.color.set(
          v.driver === 'player' ? (playerAvatar?.jacketColor ?? '#0f4c5c') : '#38bdf8',
        );
      }

      // Show seated 3D driver inside ALL cars, convertibles, trucks, SUVs, vans & golf carts through transparent windows!
      if (vis.driverGroup) {
        // In a boat the player's own avatar takes the helm seat (see seatJonJonAtHelm)
        vis.driverGroup.visible =
          v.driver !== 'none' && !v.wrecked && !v.sinking && !(vis.helmSeat && v.driver === 'player');
        syncVehicleDriverVisual(vis, v.driver, playerAvatar, forceDriverResync);
      }
      if (vis.steeringWheel) {
        vis.steeringWheel.rotation.x = -v.steerAngle * 1.4;
      }

      vis.nitroMesh.visible =
        !v.wrecked && !v.sinking && v.driver === 'player' && v.speed > 310 && v.nitro < 99;
      if (vis.nitroMesh.visible) {
        vis.nitroMesh.scale.setScalar(0.85 + Math.random() * 0.45);
      }

      if (vis.redBarMat && vis.blueBarMat) {
        const flash = Math.sin(this.animTime * 22) > 0;
        const active = pursuitActive && v.sirenOn && !v.wrecked && !v.sinking && v.driver !== 'player';
        vis.redBarMat.color.set('#ff1e56').multiplyScalar(active && flash ? 2.5 : 0.28);
        vis.blueBarMat.color.set('#00c8ff').multiplyScalar(active && !flash ? 2.5 : 0.28);
      }

      vis.empShield.visible = v.empDisabledTimer > 0 && !v.wrecked;
      if (vis.empShield.visible) {
        vis.empShield.rotation.y += dt * 4;
      }

      if (v.wrecked && !vis.wasWrecked) {
        vis.wasWrecked = true;
        vis.chassisMat.color.set('#18161f');
        vis.chassisMat.clearcoat = 0;
        vis.chassisMat.roughness = 0.92;
        vis.chassisMat.emissive.set('#2c1006');
        vis.chassisMat.emissiveIntensity = 0.28;
        if (vis.glbBodyMaterials) {
          for (const mat of vis.glbBodyMaterials) {
            mat.color.set('#1b1820');
            mat.roughness = 0.92;
            mat.emissive.set('#2c1006');
            mat.emissiveIntensity = 0.25;
          }
        }
        vis.glowPlane.visible = false;
        vis.headlightCone.visible = false;
        if (vis.brakeGlowPlane) vis.brakeGlowPlane.visible = false;
        if (vis.headlightMat) vis.headlightMat.color.set('#334155');
        if (vis.brakeLightMat) vis.brakeLightMat.color.set('#3f0d19');
        if (vis.reverseLightMat) vis.reverseLightMat.color.set('#1e293b');
      } else if (!v.wrecked) {
        const lightLevel = Math.max(this.dayNight.cityLightLevel, this.rainBlend * 0.55);
        const lightsPowered = !v.sinking && v.empDisabledTimer <= 0;
        const isOccupied = v.driver !== 'none';
        const fx = Math.cos(v.angle);
        const fz = Math.sin(v.angle);
        const fwdSpeed = v.vx * fx + v.vy * fz;
        const lateralSlipNow = Math.abs(-fz * v.vx + fx * v.vy);
        const prevFwd = vis.prevForwardSpeed ?? fwdSpeed;
        const fwdAccel = (fwdSpeed - prevFwd) / Math.max(0.008, dt);
        vis.prevForwardSpeed = fwdSpeed;

        const isReversing = lightsPowered && isOccupied && fwdSpeed < -12;
        const isBraking =
          lightsPowered &&
          isOccupied &&
          ((fwdSpeed > 22 && fwdAccel < -95) ||
            (lateralSlipNow > 52 && v.speed > 70) ||
            (v.driver === 'player' && Math.abs(fwdSpeed) < 8 && !isReversing));

        vis.glowPlane.visible = !v.sinking && this.dayNight.neonStrength > 0.35;
        const showHeadCone = lightsPowered && (isOccupied || lightLevel > 0.45) && lightLevel > 0.22;
        vis.headlightCone.visible = showHeadCone;
        if (showHeadCone && vis.headlightCone.material instanceof THREE.MeshBasicMaterial) {
          const wetBoost = 1 + this.rainBlend * 0.28;
          vis.headlightCone.material.opacity = clamp((0.24 + lightLevel * 0.48) * wetBoost, 0, 0.82);
        }

        if (vis.headlightMat) {
          const headBoost = !lightsPowered ? 0.14 : isOccupied ? lerp(0.95, 2.35, lightLevel) : lerp(0.28, 0.9, lightLevel);
          vis.headlightMat.color.set('#fffef2').multiplyScalar(headBoost);
        }
        if (vis.brakeLightMat) {
          const tailBoost = !lightsPowered
            ? 0.18
            : isBraking
              ? 3.35
              : isOccupied
                ? lerp(0.68, 1.65, lightLevel)
                : lerp(0.24, 0.65, lightLevel);
          vis.brakeLightMat.color.set(isBraking ? '#ff1744' : '#e11d48').multiplyScalar(tailBoost);
        }
        if (vis.reverseLightMat) {
          const revBoost = isReversing ? 2.55 : 0.22;
          vis.reverseLightMat.color.set(isReversing ? '#ffffff' : '#94a3b8').multiplyScalar(revBoost);
        }
        if (vis.brakeGlowPlane) {
          const showBrakePool = lightsPowered && !isGarageVeh && (isBraking || (isOccupied && lightLevel > 0.45));
          vis.brakeGlowPlane.visible = showBrakePool;
          if (showBrakePool && vis.brakeGlowPlane.material instanceof THREE.MeshBasicMaterial) {
            const basePool = isBraking ? lerp(0.32, 0.72, lightLevel) : lightLevel * 0.22;
            vis.brakeGlowPlane.material.opacity = clamp(basePool * (1 + this.rainBlend * 0.35), 0, 0.85);
          }
        }
      }

      const healthRatio = v.health / v.maxHealth;
      if (!v.sinking && (v.wrecked || v.onFire || healthRatio < 0.55)) {
        vis.smokeAccum += dt;
        const interval = v.onFire ? 0.055 : v.wrecked ? 0.09 : healthRatio < 0.28 ? 0.11 : 0.19;
        if (vis.smokeAccum >= interval) {
          vis.smokeAccum = 0;
          const hoodDist = VEHICLE_SPECS[v.kind].length * 0.3;
          const hx = v.x + Math.cos(v.angle) * hoodDist;
          const hz = v.y + Math.sin(v.angle) * hoodDist;
          this.spawnRisingSmoke(hx, v.z + 15, hz, v.wrecked || Boolean(v.onFire) || healthRatio < 0.28);
          if (v.onFire) {
            this.spawnDebrisBurst(hx, v.z + 14, hz, ['#ff6b00', '#facc15', '#ef4444'], 3, 2.8, 55, 0, 0, 0.35);
          }
        }
      }
      // Metallic sparks shooting from shredded tires!
      if (v.tiresPoppedTimer && v.tiresPoppedTimer > 0 && v.speed > 45 && Math.random() < 0.35) {
        this.spawnDebrisBurst(v.x, 3, v.y, ['#facc15', '#fb923c'], 2, 1.6, 85, -v.vx * 0.2, -v.vy * 0.2, 0.35);
      }

      // Tier 4 persistent dark rubber tire skid marks when drifting/sliding hard on asphalt!
      if (
        !v.sinking &&
        !isGarageVeh &&
        v.kind !== 'street_bike' &&
        !isBoat &&
        !isPlaneVehicle(v.kind) &&
        v.speed > 95
      ) {
        const fx = Math.cos(v.angle);
        const fz = Math.sin(v.angle);
        const lateralSlip = Math.abs(-fz * v.vx + fx * v.vy);
        if (lateralSlip > 38 && Math.random() < 0.55) {
          this.spawnTireSkidMark(v.x, v.y, v.angle, VEHICLE_SPECS[v.kind].length, VEHICLE_SPECS[v.kind].width);
        }
      }
    }

    for (const [id, vis] of this.vehicleVisuals) {
      if (!aliveIds.has(id)) {
        vis.group.parent?.remove(vis.group);
        this.vehicleVisuals.delete(id);
      }
    }
  }

  private syncNpcs(
    npcs: NpcEntity[],
    dt: number,
    inInterior: boolean,
    isSnowing = false,
    isWinterSeason = false,
    focusX = 0,
    focusY = 0,
  ): void {
    if (this.lastWinterPedMode !== isWinterSeason) {
      this.lastWinterPedMode = isWinterSeason;
      for (const npc of npcs) {
        if (!npc.isIndoor && npc.role === 'civilian' && !npc.isDockWorker) {
          const existing = this.npcVisuals.get(npc.id);
          if (existing) {
            const root = existing instanceof THREE.Group ? existing : existing.group;
            this.scene.remove(root);
            this.npcVisuals.delete(npc.id);
          }
        }
      }
    }
    const aliveIds = new Set<string>();

    for (const npc of npcs) {
      aliveIds.add(npc.id);
      const isIndoorNpc = Boolean(npc.isIndoor);
      const distToPlayer = Math.hypot(npc.x - focusX, npc.y - focusY);
      const farCulled = !isIndoorNpc && distToPlayer > 1150;
      const shouldShow = (inInterior ? isIndoorNpc : !isIndoorNpc) && !farCulled;
      let vis = this.npcVisuals.get(npc.id);
      if (!shouldShow) {
        if (vis) {
          const root = vis instanceof THREE.Group ? vis : vis.group;
          root.visible = false;
        }
        continue;
      }
      if (!vis) {
        if (npc.role === 'rogue_drone') {
          const droneGroup = new THREE.Group();
          const core = new THREE.Mesh(
            new THREE.OctahedronGeometry(9, 1),
            new THREE.MeshPhysicalMaterial({
              color: '#1e1b2e',
              emissive: '#fb7185',
              emissiveIntensity: 0.65,
              roughness: 0.25,
              metalness: 0.8,
              clearcoat: 0.8,
            }),
          );
          const eye = new THREE.Mesh(
            new THREE.SphereGeometry(3.4, 10, 8),
            new THREE.MeshBasicMaterial({ color: new THREE.Color('#facc15').multiplyScalar(2.2) }),
          );
          eye.position.x = 7.8;
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(12.5, 1.1, 8, 20),
            new THREE.MeshBasicMaterial({ color: new THREE.Color('#fb7185').multiplyScalar(1.8) }),
          );
          halo.rotation.x = Math.PI / 2;
          droneGroup.add(core, eye, halo);
          this.scene.add(droneGroup);
          vis = droneGroup;
        } else if (npc.role === 'officer') {
          const officerVis = buildTier4Character(
            'char_male_f',
            false,
            true,
            '#172554',
            '#38bdf8',
            this.textures,
            this.assets,
            undefined,
            false,
            false,
            false,
            npc.tailgateRole ? { role: npc.tailgateRole, hasCheesehead: npc.hasCheesehead } : undefined,
          );
          this.scene.add(officerVis.group);
          vis = officerVis;
        } else {
          let hash = 0;
          for (let i = 0; i < npc.id.length; i++) hash = (hash * 31 + npc.id.charCodeAt(i)) >>> 0;
          const variant = CHARACTER_VARIANTS[hash % CHARACTER_VARIANTS.length];
          const human = buildTier4Character(
            `char_${variant}_${npc.id}`,
            false,
            false,
            npc.color,
            npc.accentColor,
            this.textures,
            this.assets,
            npc.districtTheme,
            Boolean(npc.isDockWorker),
            npc.role === 'rival',
            isWinterSeason,
            npc.campusStyle
              ? { isStudent: true }
              : npc.tailgateRole || npc.hasCheesehead || npc.isDebsWaiter
                ? { role: npc.tailgateRole, hasCheesehead: npc.hasCheesehead, isDebsWaiter: npc.isDebsWaiter }
                : undefined,
          );
          if (npc.hasPitcher) {
            // Chunky amber 1-gallon bar beer pitcher w/ foam head & handle for Deb's tavern patrons!
            const pitcherGrp = new THREE.Group();
            const jug = new THREE.Mesh(
              new THREE.CylinderGeometry(1.15, 0.98, 3.0, 10),
              new THREE.MeshPhysicalMaterial({
                color: '#d97706',
                emissive: '#78350f',
                emissiveIntensity: 0.25,
                transparent: true,
                opacity: 0.9,
                roughness: 0.14,
                clearcoat: 0.9,
              }),
            );
            const foam = new THREE.Mesh(
              new THREE.CylinderGeometry(1.12, 1.15, 0.42, 10),
              new THREE.MeshStandardMaterial({ color: '#fef9c3', roughness: 0.45 }),
            );
            foam.position.y = 1.62;
            const handle = new THREE.Mesh(
              new THREE.TorusGeometry(0.76, 0.16, 6, 10, Math.PI),
              new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8, roughness: 0.2 }),
            );
            handle.rotation.z = -Math.PI / 2;
            handle.position.set(1.12, 0.1, 0);
            pitcherGrp.add(jug, foam, handle);
            pitcherGrp.position.set(0.45, -4.45, 0);
            (human.rightElbow ?? human.rightArm).add(pitcherGrp);
          } else if (npc.indoorBehavior === 'debs_pool') {
            const cue = new THREE.Mesh(
              new THREE.BoxGeometry(11.5, 0.34, 0.34),
              new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.4 }),
            );
            cue.position.set(4.5, -4.4, 0);
            (human.rightElbow ?? human.rightArm).add(cue);
          } else if (npc.isDebsWaiter) {
            const pad = new THREE.Mesh(
              new THREE.BoxGeometry(1.5, 0.35, 2.2),
              new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.55 }),
            );
            pad.position.set(0.4, -4.4, 0);
            (human.leftElbow ?? human.leftArm).add(pad);
          } else if (npc.isFisherman) {
            // Long tapered graphite fishing rod + spinning reel + line + bobber, plus bait bucket beside feet
            const rodGrp = new THREE.Group();
            const rodBlank = new THREE.Mesh(
              new THREE.CylinderGeometry(0.14, 0.34, 24, 6),
              new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45 }),
            );
            rodBlank.rotation.z = Math.PI / 2 - 0.18;
            rodBlank.position.set(11.5, 1.8, 0);
            const corkGrip = new THREE.Mesh(
              new THREE.CylinderGeometry(0.46, 0.46, 4.2, 8),
              new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.85 }),
            );
            corkGrip.rotation.z = Math.PI / 2 - 0.18;
            corkGrip.position.set(1.2, -0.1, 0);
            const reel = new THREE.Mesh(
              new THREE.CylinderGeometry(0.65, 0.65, 0.9, 8),
              new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.2 }),
            );
            reel.position.set(3.2, -0.55, 0);
            const line = new THREE.Mesh(
              new THREE.CylinderGeometry(0.06, 0.06, 13, 4),
              new THREE.MeshBasicMaterial({ color: '#e2e8f0', transparent: true, opacity: 0.72 }),
            );
            line.position.set(22.5, -2.5, 0);
            const bobber = new THREE.Mesh(
              new THREE.SphereGeometry(0.65, 8, 6),
              new THREE.MeshBasicMaterial({ color: '#ef4444' }),
            );
            bobber.position.set(22.5, -9.2, 0);
            rodGrp.add(rodBlank, corkGrip, reel, line, bobber);
            rodGrp.position.set(0.5, -4.4, 0);
            (human.rightElbow ?? human.rightArm).add(rodGrp);

            const bucket = new THREE.Mesh(
              new THREE.CylinderGeometry(1.75, 1.45, 3.4, 10),
              new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.6 }),
            );
            bucket.position.set(1.2, 1.7, 5.2);
            const tackleBox = new THREE.Mesh(
              new THREE.BoxGeometry(3.2, 2.0, 2.1),
              new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 }),
            );
            tackleBox.position.set(-1.5, 1.0, 5.4);
            human.group.add(bucket, tackleBox);
          }
          if (
            npc.tailgateStyle === 'cheer' ||
            npc.tailgateStyle === 'drink' ||
            npc.tailgateStyle === 'drunk'
          ) {
            const cup = new THREE.Mesh(this.tailgateCupGeo, this.tailgateCupMat);
            cup.position.set(0.45, -4.5, 0);
            (human.rightElbow ?? human.rightArm).add(cup);
          }
          if (npc.campusStyle === 'coffee') {
            // Paper coffee cup with a brown sleeve and lid
            const coffee = new THREE.Group();
            const paper = new THREE.Mesh(
              new THREE.CylinderGeometry(0.85, 0.65, 2.6, 10),
              new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7 }),
            );
            const sleeve = new THREE.Mesh(
              new THREE.CylinderGeometry(0.88, 0.76, 1.0, 10),
              new THREE.MeshStandardMaterial({ color: '#92643c', roughness: 0.85 }),
            );
            const lid = new THREE.Mesh(
              new THREE.CylinderGeometry(0.9, 0.9, 0.3, 10),
              new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.5 }),
            );
            lid.position.y = 1.4;
            coffee.add(paper, sleeve, lid);
            coffee.position.set(0.45, -4.5, 0);
            (human.rightElbow ?? human.rightArm).add(coffee);
          } else if (npc.campusStyle === 'phone') {
            const phone = new THREE.Mesh(
              new THREE.BoxGeometry(0.35, 2.3, 1.2),
              new THREE.MeshStandardMaterial({ color: '#0f172a', emissive: '#93c5fd', emissiveIntensity: 0.35, roughness: 0.3 }),
            );
            phone.position.set(0.6, -4.6, 0);
            (human.rightElbow ?? human.rightArm).add(phone);
          } else if (npc.campusStyle === 'toss') {
            const disc = new THREE.Mesh(
              new THREE.CylinderGeometry(2.4, 2.4, 0.45, 16),
              new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 }),
            );
            disc.rotation.x = Math.PI / 2;
            disc.position.set(0.9, -5.0, 0);
            (human.rightElbow ?? human.rightArm).add(disc);
          }
          if (npc.hasStroller) {
            const stroller = new THREE.Group();
            stroller.position.set(9.5, 0, 0);
            const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.45 });
            const wheelMat = new THREE.MeshStandardMaterial({ color: '#09090b', roughness: 0.85 });
            const hoodColors = ['#38bdf8', '#f472b6', '#34d399', '#fbbf24'];
            const hoodCol = hoodColors[hash % hoodColors.length];
            const hoodMat = new THREE.MeshStandardMaterial({ color: hoodCol, roughness: 0.65 });
            const onesieMat = new THREE.MeshStandardMaterial({
              color: hash % 2 === 0 ? '#bae6fd' : '#fbcfe8',
              roughness: 0.6,
            });
            const toddlerSkinMat = new THREE.MeshStandardMaterial({ color: '#f3c6a5', roughness: 0.65 });

            const chassis = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.2, 7.2), frameMat);
            chassis.position.set(0, 4.2, 0);
            const basket = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.2, 5.8), frameMat);
            basket.position.set(-0.2, 5.6, 0);
            const seatBack = new THREE.Mesh(new THREE.BoxGeometry(1.6, 5.4, 6.2), frameMat);
            seatBack.position.set(-2.2, 8.2, 0);
            seatBack.rotation.z = 0.22;
            const hood = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 6.8), hoodMat);
            hood.position.set(-1.4, 11.4, 0);
            const pushBar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 7.2, 8), frameMat);
            pushBar.rotation.x = Math.PI / 2;
            pushBar.position.set(-5.6, 13.6, 0);
            stroller.add(chassis, basket, seatBack, hood, pushBar);

            for (const sz of [-3.4, 3.4]) {
              const armRail = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 8.8, 6), frameMat);
              armRail.position.set(-3.4, 10.2, sz);
              armRail.rotation.z = 0.56;
              stroller.add(armRail);
              for (const wx of [-3.8, 3.8]) {
                const wGeo = new THREE.CylinderGeometry(1.65, 1.65, 0.95, 10);
                wGeo.rotateX(Math.PI / 2);
                const wheel = new THREE.Mesh(wGeo, wheelMat);
                wheel.position.set(wx, 1.65, sz + (sz < 0 ? -0.3 : 0.3));
                stroller.add(wheel);
              }
            }

            // Seated toddler riding inside stroller (+X facing forward!)
            const tTorso = new THREE.Mesh(new THREE.BoxGeometry(3.0, 3.5, 3.4), onesieMat);
            tTorso.position.set(0.2, 7.4, 0);
            const tHead = new THREE.Mesh(new THREE.SphereGeometry(2.0, 10, 8), toddlerSkinMat);
            tHead.position.set(0.5, 10.4, 0);
            const tHair = new THREE.Mesh(new THREE.SphereGeometry(1.65, 8, 6), hoodMat);
            tHair.position.set(0.1, 11.1, 0);
            stroller.add(tTorso, tHead, tHair);
            for (const az of [-1.9, 1.9]) {
              const tArm = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.95, 0.95), toddlerSkinMat);
              tArm.position.set(1.9, 8.0, az);
              stroller.add(tArm);
            }
            human.group.add(stroller);
          }
          this.scene.add(human.group);
          vis = human;
        }
        this.npcVisuals.set(npc.id, vis);
      }

      const root = vis instanceof THREE.Group ? vis : vis.group;
      root.visible = true;

      const highDetail = inInterior || distToPlayer <= 380;
      if (!(vis instanceof THREE.Group) && vis.lodMeshes) {
        for (const lm of vis.lodMeshes) lm.visible = highDetail;
      }

      if (vis instanceof THREE.Group) {
        const hover = Math.sin(npc.walkPhase) * 3.5;
        vis.position.set(npc.x, 22 + hover, npc.y);
        vis.rotation.y = -npc.angle;
      } else if (vis.rig) {
        if (npc.kneelingArrest) {
          vis.group.position.set(npc.x, npc.z - 5.2, npc.y);
          vis.group.rotation.y = -npc.angle;
          vis.group.rotation.x = 0.34;
          this.assets.playCharacterAnimation(vis.rig, 'crouch', 1.0);
        } else {
          vis.group.position.set(npc.x, npc.z, npc.y);
          vis.group.rotation.y = -npc.angle;
          vis.group.rotation.x = 0;

          const spd = Math.hypot(npc.vx, npc.vy);
          if (npc.fallTimer && npc.fallTimer > 0) {
            this.assets.playCharacterAnimation(vis.rig, 'die', 1.4, true);
          } else if (npc.grappling) {
            this.assets.playCharacterAnimation(vis.rig, 'attack-melee-right', 1.65);
          } else if (npc.panicking || (npc.role === 'officer' && spd > 90)) {
            this.assets.playCharacterAnimation(vis.rig, 'sprint', 1.3);
          } else if (spd > 10) {
            this.assets.playCharacterAnimation(vis.rig, 'walk', clamp(spd / 75, 0.65, 1.4));
          } else {
            this.assets.playCharacterAnimation(vis.rig, 'idle', 1.0);
          }
        }
        vis.rig.mixer.update(dt);
      } else {
        vis.group.rotation.y = -npc.angle;

        if (npc.kneelingArrest) {
          // Procedural officer drops onto one knee & leans forward pinning Jon Jon to the pavement!
          vis.group.position.set(npc.x, npc.z - 4.8, npc.y);
          vis.group.rotation.x = 0;
          vis.torsoGroup.rotation.y = 0;
          vis.torsoGroup.rotation.z = 0.42;
          vis.torsoGroup.scale.y = 1;
          vis.leftArm.rotation.z = 1.05;
          vis.rightArm.rotation.z = 1.15;
          vis.leftLeg.rotation.z = 1.22;
          vis.rightLeg.rotation.z = -0.35;
          if (vis.leftKnee) vis.leftKnee.rotation.z = -1.35;
          if (vis.rightKnee) vis.rightKnee.rotation.z = -1.25;
          if (vis.headGroup) vis.headGroup.rotation.set(0, 0, -0.18);
        } else if (npc.fallTimer && npc.fallTimer > 0) {
          vis.group.position.set(npc.x, 4.2, npc.y);
          vis.group.rotation.x = Math.PI / 2;
          vis.torsoGroup.rotation.y = 0;
          vis.torsoGroup.rotation.z = 0;
          vis.torsoGroup.scale.y = 1;
          vis.leftArm.rotation.z = 1.9;
          vis.rightArm.rotation.z = 1.4;
          vis.leftLeg.rotation.z = 0.45;
          vis.rightLeg.rotation.z = -0.35;
          if (vis.leftKnee) vis.leftKnee.rotation.z = -0.25;
          if (vis.rightKnee) vis.rightKnee.rotation.z = -0.38;
          if (vis.headGroup) vis.headGroup.rotation.set(0, 0, 0);
        } else if (npc.grappling) {
          const tussle = Math.sin(this.animTime * 24 + 1.5);
          vis.group.position.set(npc.x, npc.z, npc.y);
          vis.group.rotation.x = 0;
          vis.torsoGroup.rotation.y = tussle * 0.45;
          vis.torsoGroup.rotation.z = 0;
          vis.torsoGroup.scale.y = 1;
          vis.leftArm.rotation.z = 1.4 + tussle * 0.85;
          vis.rightArm.rotation.z = 1.4 - tussle * 0.85;
          vis.leftLeg.rotation.z = tussle * 0.3;
          vis.rightLeg.rotation.z = -tussle * 0.3;
          if (vis.leftKnee) vis.leftKnee.rotation.z = -0.22;
          if (vis.rightKnee) vis.rightKnee.rotation.z = -0.28;
          if (vis.headGroup) vis.headGroup.rotation.set(0, -tussle * 0.25, 0);
        } else if (
          (npc.campusStyle === 'sit_grass' || npc.campusStyle === 'sit_bench') &&
          npc.state === 'wander' &&
          !npc.panicking &&
          !npc.robbed &&
          !(npc.fallTimer && npc.fallTimer > 0)
        ) {
          // Students sitting cross-legged on the quad lawn or on a bench
          const onGrass = npc.campusStyle === 'sit_grass';
          const ph = this.animTime * 1.3 + npc.walkPhase;
          vis.group.position.set(npc.x, npc.z + (onGrass ? CAMPUS_SIT_GRASS_Y : CAMPUS_SIT_BENCH_Y), npc.y);
          vis.group.rotation.x = 0;
          vis.torsoGroup.rotation.y = Math.sin(ph * 0.6) * 0.12;
          vis.torsoGroup.rotation.z = onGrass ? -0.08 : 0;
          vis.torsoGroup.scale.y = 1 + Math.sin(this.animTime * 2.0 + npc.walkPhase) * 0.008;
          vis.leftLeg.rotation.z = onGrass ? CAMPUS_SIT_GRASS_LEG : 1.38;
          vis.rightLeg.rotation.z = onGrass ? CAMPUS_SIT_GRASS_LEG : 1.38;
          if (vis.leftKnee) vis.leftKnee.rotation.z = onGrass ? CAMPUS_SIT_GRASS_KNEE : -1.36;
          if (vis.rightKnee) vis.rightKnee.rotation.z = onGrass ? CAMPUS_SIT_GRASS_KNEE : -1.36;
          if (vis.headGroup) vis.headGroup.rotation.set(0, Math.sin(ph * 0.5) * 0.25, 0);
          // One hand resting, the other talking
          vis.leftArm.rotation.z = onGrass ? -0.35 : 0.5;
          vis.leftArm.rotation.y = 0;
          vis.rightArm.rotation.z = 0.45 + Math.max(0, Math.sin(ph * 0.9)) * 0.4;
          if (vis.leftElbow) vis.leftElbow.rotation.z = onGrass ? 0.1 : 0.7;
          if (vis.rightElbow) vis.rightElbow.rotation.z = 0.8 + Math.sin(ph * 1.4) * 0.2;
          if (vis.umbrellaGroup) vis.umbrellaGroup.visible = false;
        } else if (
          (npc.indoorBehavior === 'diner_seated' ||
            npc.indoorBehavior === 'debs_seated' ||
            npc.indoorBehavior === 'debs_bar') &&
          !npc.panicking
        ) {
          const onHighStool =
            npc.indoorBehavior === 'debs_bar' ||
            (npc.indoorBehavior === 'debs_seated' && npc.x > -2498 && npc.x < -2302);
          const seatOffsetY =
            npc.indoorBehavior === 'diner_seated' ? -6.2 : onHighStool ? 2.7 : -1.6;
          vis.group.position.set(npc.x, npc.z + seatOffsetY, npc.y);
          vis.group.rotation.x = 0;
          vis.torsoGroup.rotation.y = Math.sin(npc.stateTimer * 0.85) * 0.09;
          vis.torsoGroup.rotation.z = 0;
          vis.torsoGroup.scale.y = 1 + Math.sin(this.animTime * 2.0 + npc.walkPhase) * 0.008;
          vis.leftLeg.rotation.z = onHighStool ? 1.28 : 1.38;
          vis.rightLeg.rotation.z = onHighStool ? 1.28 : 1.38;
          if (vis.leftKnee) vis.leftKnee.rotation.z = onHighStool ? -1.24 : -1.36;
          if (vis.rightKnee) vis.rightKnee.rotation.z = onHighStool ? -1.24 : -1.36;
          if (vis.headGroup) vis.headGroup.rotation.set(0, Math.sin(npc.stateTimer * 0.75) * 0.14, 0);
          vis.leftArm.rotation.z = 0.62;
          vis.leftArm.rotation.y = 0;
          const sipLift = npc.hasPitcher ? Math.max(0, Math.sin(this.animTime * 1.45 + npc.walkPhase)) * 0.45 : 0;
          vis.rightArm.rotation.z = 0.68 + sipLift + Math.sin(npc.walkPhase) * 0.1;
          if (vis.leftElbow) vis.leftElbow.rotation.z = 0.72;
          if (vis.rightElbow) vis.rightElbow.rotation.z = 0.75 + sipLift * 0.65;
          if (vis.umbrellaGroup) vis.umbrellaGroup.visible = false;
        } else {
          vis.group.position.set(npc.x, npc.z, npc.y);
          vis.group.rotation.x = 0;
          vis.torsoGroup.rotation.y = 0;
          vis.torsoGroup.rotation.z = npc.panicking ? -0.14 : 0;
          vis.torsoGroup.scale.y = highDetail
            ? 1 + Math.sin(this.animTime * 2.1 + npc.walkPhase) * 0.008
            : 1;
          const spd = Math.hypot(npc.vx, npc.vy);
          const npcMoving = spd > 8 && npc.state !== 'stunned';
          const strideAmp = npc.panicking ? 0.78 : 0.62;
          const swing = npc.state === 'stunned' ? 0 : Math.sin(npc.walkPhase) * strideAmp;
          vis.leftLeg.rotation.z = swing;
          vis.rightLeg.rotation.z = -swing;
          const bendAmp = highDetail && npcMoving ? (npc.panicking ? 0.92 : 0.68) : 0;
          if (vis.leftKnee) {
            vis.leftKnee.rotation.z =
              bendAmp > 0
                ? -clamp(
                    Math.max(0, Math.cos(npc.walkPhase)) * 0.85 +
                      Math.max(0, -Math.sin(npc.walkPhase)) * 0.35,
                    0,
                    1.05,
                  ) * bendAmp
                : 0;
          }
          if (vis.rightKnee) {
            vis.rightKnee.rotation.z =
              bendAmp > 0
                ? -clamp(
                    Math.max(0, -Math.cos(npc.walkPhase)) * 0.85 +
                      Math.max(0, Math.sin(npc.walkPhase)) * 0.35,
                    0,
                    1.05,
                  ) * bendAmp
                : 0;
          }
          if (vis.headGroup) {
            vis.headGroup.rotation.set(
              0,
              highDetail ? Math.sin(this.animTime * 0.6 + npc.walkPhase) * 0.1 : 0,
              npc.panicking ? -0.08 : 0,
            );
          }

          const showUmbrella =
            !inInterior &&
            !isSnowing &&
            this.rainBlend > 0.15 &&
            Boolean(npc.hasUmbrella) &&
            npc.role === 'civilian' &&
            npc.state === 'wander' &&
            !npc.panicking &&
            !npc.grappling &&
            !(npc.fallTimer && npc.fallTimer > 0);
          if (vis.umbrellaGroup) {
            vis.umbrellaGroup.visible = showUmbrella;
          }

          if (npc.panicking) {
            const wave = Math.sin(this.animTime * 18) * 0.35;
            vis.leftArm.rotation.z = 2.65 + wave;
            vis.rightArm.rotation.z = 2.65 - wave;
            vis.leftArm.rotation.y = 0;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.18;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.18;
          } else if ((npc.role === 'officer' || npc.role === 'rival') && npc.state === 'attack') {
            vis.leftArm.rotation.z = 1.18;
            vis.leftArm.rotation.y = -0.35;
            vis.rightArm.rotation.z = 1.44;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.36;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.13;
          } else if (showUmbrella) {
            vis.leftArm.rotation.z = -swing * 0.65;
            vis.leftArm.rotation.y = 0;
            vis.rightArm.rotation.z = 0.78;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.18;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.72;
          } else if (npc.indoorBehavior === 'debs_pool') {
            const stroke = Math.sin(this.animTime * 1.9 + npc.walkPhase);
            vis.torsoGroup.rotation.z = -0.22;
            vis.leftArm.rotation.z = 0.92;
            vis.rightArm.rotation.z = 0.55 + stroke * 0.34;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.42;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.58 - stroke * 0.25;
          } else if (npc.isFisherman && !npc.panicking) {
            const jig = Math.sin(this.animTime * 2.1 + npc.walkPhase) * 0.08;
            vis.rightArm.rotation.z = 0.72 + jig;
            vis.leftArm.rotation.z = 0.24;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.44 + jig * 0.6;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.26;
          } else if (npc.hasStroller) {
            // Pushing toddler stroller gently with both arms forward gripping handlebar
            vis.leftArm.rotation.z = 0.88;
            vis.leftArm.rotation.y = -0.1;
            vis.rightArm.rotation.z = 0.88;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.34;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.34;
          } else if (npc.indoorBehavior === 'skeeball_player') {
            const cycle = (npc.stateTimer % 3.2) / 3.2;
            const pitch = cycle < 0.35 ? -0.95 : cycle < 0.65 ? 1.15 : 0.2;
            vis.torsoGroup.rotation.y = Math.sin(npc.stateTimer * 1.4) * 0.1;
            vis.leftArm.rotation.z = -0.25;
            vis.leftArm.rotation.y = 0;
            vis.rightArm.rotation.z = pitch;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.2;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.25;
          } else if (npc.indoorBehavior === 'airhockey_player') {
            const push = Math.sin(npc.walkPhase * 1.6);
            vis.leftArm.rotation.z = 0.35;
            vis.leftArm.rotation.y = 0;
            vis.rightArm.rotation.z = 0.95 + push * 0.42;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.5;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.65 - push * 0.25;
          } else if (npc.indoorBehavior === 'arcade_watcher') {
            const cheer = Math.max(0, Math.sin(npc.stateTimer * 2.2));
            vis.torsoGroup.rotation.y = Math.sin(npc.stateTimer * 1.6) * 0.2;
            vis.leftArm.rotation.z = 0.25 + cheer * 1.15;
            vis.leftArm.rotation.y = 0;
            vis.rightArm.rotation.z = 0.25 + Math.max(0, Math.cos(npc.stateTimer * 2.5)) * 1.15;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.35;
            if (vis.rightElbow) vis.rightElbow.rotation.z = 0.35;
          } else if (
            npc.campusStyle &&
            npc.state === 'wander' &&
            !(npc.fallTimer && npc.fallTimer > 0) &&
            !npc.robbed
          ) {
            const ph = this.animTime * 2.0 + npc.walkPhase;
            vis.leftLeg.rotation.z = 0;
            vis.rightLeg.rotation.z = 0;
            if (vis.leftKnee) vis.leftKnee.rotation.z = 0;
            if (vis.rightKnee) vis.rightKnee.rotation.z = 0;
            vis.leftArm.rotation.y = 0;
            if (npc.campusStyle === 'phone') {
              // Looking down at a phone held up in front
              vis.rightArm.rotation.z = 0.55;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 1.55 + Math.sin(ph * 0.7) * 0.05;
              vis.leftArm.rotation.z = 0.05;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.2;
              if (vis.headGroup && highDetail) vis.headGroup.rotation.set(0, Math.sin(ph * 0.3) * 0.08, -0.32);
            } else if (npc.campusStyle === 'laugh') {
              const bounce = Math.max(0, Math.sin(ph * 3.2));
              vis.torsoGroup.rotation.z = 0.06 + bounce * 0.06;
              vis.torsoGroup.rotation.y = Math.sin(ph * 0.5) * 0.15;
              vis.leftArm.rotation.z = 0.55;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 1.1;
              vis.rightArm.rotation.z = 0.3 + bounce * 0.5;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.6;
              if (vis.headGroup && highDetail) vis.headGroup.rotation.set(0, 0, 0.18 + bounce * 0.1);
            } else if (npc.campusStyle === 'toss') {
              const lob = Math.max(0, Math.sin(ph * 0.8));
              vis.rightArm.rotation.z = 0.2 + lob * 1.2;
              vis.rightArm.rotation.y = -lob * 0.6;
              vis.leftArm.rotation.z = 0.25;
              vis.torsoGroup.rotation.y = -lob * 0.35;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.35;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.2;
            } else if (npc.campusStyle === 'coffee') {
              const sip = Math.max(0, Math.sin(ph * 0.35)) ** 3;
              vis.torsoGroup.rotation.y = Math.sin(ph * 0.3) * 0.1;
              vis.rightArm.rotation.z = 0.45 + sip * 0.75;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.95 + sip * 0.55;
              vis.leftArm.rotation.z = 0.08;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.2;
              if (vis.headGroup && highDetail) vis.headGroup.rotation.set(0, Math.sin(ph * 0.4) * 0.15, sip * 0.12);
            } else {
              // Chatting: hands moving while talking, head turning between friends
              vis.torsoGroup.rotation.y = Math.sin(ph * 0.45) * 0.14;
              vis.rightArm.rotation.z = 0.35 + Math.max(0, Math.sin(ph * 1.6)) * 0.45;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.9 + Math.sin(ph * 2.3) * 0.25;
              vis.leftArm.rotation.z = 0.15 + Math.max(0, Math.cos(ph * 1.1)) * 0.3;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.6;
              if (vis.headGroup && highDetail) vis.headGroup.rotation.set(0, Math.sin(ph * 0.4) * 0.3, 0.04);
            }
          } else if (
            npc.tailgateStyle &&
            npc.state === 'wander' &&
            !npc.panicking &&
            !(npc.fallTimer && npc.fallTimer > 0) &&
            !npc.robbed
          ) {
            const ph = this.animTime * 2.4 + npc.walkPhase;
            vis.leftLeg.rotation.z = 0;
            vis.rightLeg.rotation.z = 0;
            if (vis.leftKnee) vis.leftKnee.rotation.z = 0;
            if (vis.rightKnee) vis.rightKnee.rotation.z = 0;
            if (npc.tailgateStyle === 'drunk') {
              vis.torsoGroup.rotation.z = Math.sin(ph * 0.72) * 0.24;
              vis.torsoGroup.rotation.y = Math.cos(ph * 0.55) * 0.2;
              vis.rightArm.rotation.z = 0.65 + Math.sin(ph * 0.9) * 0.32;
              vis.leftArm.rotation.z = -0.18 + Math.cos(ph * 0.8) * 0.22;
              vis.leftArm.rotation.y = 0;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.52;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.25;
              if (vis.headGroup && highDetail) {
                vis.headGroup.rotation.set(
                  Math.sin(ph * 0.72) * 0.14,
                  Math.cos(ph * 0.55) * 0.28,
                  -0.1,
                );
              }
            } else if (npc.tailgateStyle === 'dance') {
              vis.torsoGroup.rotation.y = Math.sin(ph * 1.45) * 0.35;
              vis.torsoGroup.rotation.z = Math.sin(ph * 0.95) * 0.1;
              vis.leftArm.rotation.z = 1.15 + Math.sin(ph * 1.9) * 0.65;
              vis.rightArm.rotation.z = 1.15 + Math.cos(ph * 1.9) * 0.65;
              vis.leftArm.rotation.y = 0;
              vis.leftLeg.rotation.z = Math.sin(ph * 1.9) * 0.25;
              vis.rightLeg.rotation.z = -Math.sin(ph * 1.9) * 0.25;
              if (highDetail) {
                if (vis.leftKnee) vis.leftKnee.rotation.z = -Math.max(0, Math.sin(ph * 1.9)) * 0.45;
                if (vis.rightKnee) vis.rightKnee.rotation.z = -Math.max(0, -Math.sin(ph * 1.9)) * 0.45;
                if (vis.headGroup) {
                  vis.headGroup.rotation.set(0, Math.sin(ph * 1.45) * 0.24, Math.sin(ph * 1.9) * 0.08);
                }
              }
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.38;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.38;
            } else if (npc.tailgateStyle === 'toss') {
              const lob = Math.max(0, Math.sin(ph * 0.85));
              vis.rightArm.rotation.z = -0.35 + lob * 1.55;
              vis.leftArm.rotation.z = 0.15;
              vis.leftArm.rotation.y = 0;
              vis.torsoGroup.rotation.y = lob * 0.2;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.28;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.22;
              if (vis.headGroup && highDetail) vis.headGroup.rotation.set(0, 0, lob * 0.1);
            } else if (npc.tailgateStyle === 'cheer') {
              vis.torsoGroup.rotation.y = Math.sin(ph * 0.65) * 0.15;
              vis.leftArm.rotation.z = 1.2 + Math.max(0, Math.sin(ph * 1.3)) * 1.1;
              vis.rightArm.rotation.z = 0.85 + Math.max(0, Math.cos(ph * 1.3)) * 0.75;
              vis.leftArm.rotation.y = 0;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.3;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.45;
              if (vis.headGroup && highDetail) {
                vis.headGroup.rotation.set(0, Math.sin(ph * 0.8) * 0.2, 0.1);
              }
            } else {
              const sip = Math.max(0, Math.sin(ph * 0.45));
              vis.torsoGroup.rotation.y = Math.sin(ph * 0.32) * 0.12;
              vis.rightArm.rotation.z = 0.62 + sip * 0.68;
              vis.leftArm.rotation.z = -0.12 + Math.sin(ph * 0.4) * 0.12;
              vis.leftArm.rotation.y = 0;
              if (vis.rightElbow) vis.rightElbow.rotation.z = 0.68 + sip * 0.35;
              if (vis.leftElbow) vis.leftElbow.rotation.z = 0.2;
              if (vis.headGroup && highDetail) {
                vis.headGroup.rotation.set(0, Math.sin(ph * 0.4) * 0.15, sip * 0.12);
              }
            }
          } else {
            vis.leftArm.rotation.z = -swing * 0.7;
            vis.leftArm.rotation.y = 0;
            vis.rightArm.rotation.z = npc.role === 'officer' ? 0.1 + swing * 0.25 : swing * 0.7;
            if (vis.leftElbow) vis.leftElbow.rotation.z = 0.18;
            if (vis.rightElbow) vis.rightElbow.rotation.z = npc.role === 'officer' ? 0.26 : 0.18;
          }
        }
      }
    }

    for (const [id, vis] of this.npcVisuals) {
      if (!aliveIds.has(id)) {
        this.scene.remove(vis instanceof THREE.Group ? vis : vis.group);
        this.npcVisuals.delete(id);
      }
    }
  }

  private syncProjectiles(state: WorldState, dt: number): void {
    const aliveIds = new Set<string>();

    for (const p of state.projectiles) {
      aliveIds.add(p.id);
      let mesh = this.projectileMeshes.get(p.id);
      if (!mesh) {
        if (p.isGrenade) {
          mesh = buildFragGrenadeMesh(1.15);
        } else {
          mesh = new THREE.Mesh(
            p.isEmp ? this.empBoltGeo : this.boltGeo,
            new THREE.MeshBasicMaterial({
              color: p.isEmp ? '#93c5fd' : p.color,
              transparent: true,
              opacity: p.isEmp ? 0.88 : 0.78,
            }),
          );
          if (p.weaponId === 'scatter_shotgun') {
            mesh.scale.set(0.55, 0.9, 0.9);
          }
        }
        this.scene.add(mesh);
        this.projectileMeshes.set(p.id, mesh);
      }
      mesh.position.set(p.x, p.isGrenade ? (p.z ?? 6) : 15, p.y);
      if (p.isGrenade) {
        mesh.rotation.x += 9 * dt;
        mesh.rotation.z += 6 * dt;
      } else {
        mesh.rotation.y = -Math.atan2(p.vy, p.vx);
      }
    }

    for (const [id, mesh] of this.projectileMeshes) {
      if (!aliveIds.has(id)) {
        this.scene.remove(mesh);
        this.projectileMeshes.delete(id);
      }
    }
  }

  private createCashWadMesh(): THREE.Group {
    if (!this.cashWadMaterials) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#3f8f53';
      ctx.fillRect(0, 0, 128, 64);
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 4;
      ctx.strokeRect(5, 5, 118, 54);
      ctx.strokeRect(10, 10, 108, 44);
      ctx.fillStyle = '#dcfce7';
      ctx.font = '900 28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 64, 33);
      ctx.font = '800 11px Georgia, serif';
      ctx.fillText('100', 22, 19);
      ctx.fillText('100', 106, 47);

      const billTex = new THREE.CanvasTexture(c);
      billTex.colorSpace = THREE.SRGBColorSpace;

      this.cashWadMaterials = {
        topMat: new THREE.MeshStandardMaterial({
          map: billTex,
          color: '#86efac',
          emissive: '#16a34a',
          emissiveIntensity: 0.42,
          roughness: 0.55,
        }),
        sideMat: new THREE.MeshStandardMaterial({
          color: '#a7f3d0',
          emissive: '#15803d',
          emissiveIntensity: 0.35,
          roughness: 0.65,
        }),
        bandMat: new THREE.MeshStandardMaterial({
          color: '#facc15',
          emissive: '#ca8a04',
          emissiveIntensity: 0.3,
          roughness: 0.35,
          metalness: 0.35,
        }),
        auraMat: new THREE.MeshBasicMaterial({
          color: '#4ade80',
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
        }),
      };
    }

    const { topMat, sideMat, bandMat, auraMat } = this.cashWadMaterials;
    const wad = new THREE.Group();
    const bills = new THREE.Mesh(this.cashWadStackGeo, [
      sideMat,
      sideMat,
      topMat,
      topMat,
      sideMat,
      sideMat,
    ]);
    bills.rotation.z = 0.14;
    const band = new THREE.Mesh(this.cashWadBandGeo, bandMat);
    band.rotation.z = 0.14;
    const aura = new THREE.Mesh(this.cashWadAuraGeo, auraMat);
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = -4.2;
    wad.add(bills, band, aura);
    return wad;
  }

  private syncPickups(pickups: PickupEntity[]): void {
    const aliveIds = new Set<string>();

    for (const pk of pickups) {
      aliveIds.add(pk.id);
      let mesh = this.pickupMeshes.get(pk.id);
      if (!mesh) {
        if (pk.kind === 'cash') {
          mesh = this.createCashWadMesh();
        } else if (pk.kind === 'weapon') {
          mesh = buildWeaponPickupMesh(pk.weaponId ?? 'pulse_pistol');
        } else {
          const hex = pk.kind === 'armor' ? '#00f0ff' : '#ff2e93';
          mesh = new THREE.Mesh(
            this.pickupGeo,
            new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(1.8) }),
          );
        }
        this.scene.add(mesh);
        this.pickupMeshes.set(pk.id, mesh);
      }
      if (pk.kind === 'weapon') {
        mesh.position.set(pk.x, 14 + Math.sin(this.animTime * 4.5) * 2.5, pk.y);
        mesh.rotation.y = this.animTime * 2.2;
        const glow = mesh.userData.glowShell as THREE.Object3D | undefined;
        if (glow) {
          glow.scale.setScalar(1 + Math.sin(this.animTime * 5.2) * 0.08);
        }
      } else {
        mesh.position.set(pk.x, 12 + Math.sin(this.animTime * 5) * 3, pk.y);
        mesh.rotation.y = this.animTime * 2.8;
      }
    }

    for (const [id, mesh] of this.pickupMeshes) {
      if (!aliveIds.has(id)) {
        this.scene.remove(mesh);
        this.pickupMeshes.delete(id);
      }
    }
  }

  private syncDynamicProps(props: DynamicPropEntity[]): void {
    const aliveIds = new Set<string>();
    for (const p of props) {
      aliveIds.add(p.id);
      let mesh = this.dynamicPropMeshes.get(p.id);
      if (!mesh) {
        mesh = buildDynamicPropMesh(p.kind, p.color);
        this.outdoorDynamicGroup.add(mesh);
        this.dynamicPropMeshes.set(p.id, mesh);
      }
      mesh.position.set(p.x, p.z, p.y);
      mesh.rotation.set(p.rotX, p.angle + p.rotY, p.rotZ);
    }
    for (const [id, mesh] of this.dynamicPropMeshes) {
      if (!aliveIds.has(id)) {
        this.outdoorDynamicGroup.remove(mesh);
        this.dynamicPropMeshes.delete(id);
      }
    }
  }

  private syncSpikeStrips(state: WorldState): void {
    const aliveIds = new Set<string>();
    for (const st of state.spikeStrips) {
      aliveIds.add(st.id);
      let grp = this.spikeStripMeshes.get(st.id);
      if (!grp) {
        grp = new THREE.Group();
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(st.width, 2.2, 6.5),
          new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.25 }),
        );
        bar.position.y = 1.2;
        const glow = new THREE.Mesh(
          new THREE.BoxGeometry(st.width, 0.8, 7.2),
          new THREE.MeshBasicMaterial({ color: new THREE.Color('#ef4444').multiplyScalar(1.8) }),
        );
        glow.position.y = 2.4;
        const coneGeo = new THREE.ConeGeometry(3.2, 9, 8);
        const coneMat = new THREE.MeshBasicMaterial({ color: '#f97316' });
        const cL = new THREE.Mesh(coneGeo, coneMat);
        cL.position.set(-st.width / 2 - 4, 4.5, 0);
        const cR = cL.clone();
        cR.position.x = st.width / 2 + 4;
        grp.add(bar, glow, cL, cR);
        this.outdoorDynamicGroup.add(grp);
        this.spikeStripMeshes.set(st.id, grp);
      }
      grp.position.set(st.x, 0.2, st.y);
      grp.rotation.y = -st.angle;
    }

    for (const [id, grp] of this.spikeStripMeshes) {
      if (!aliveIds.has(id)) {
        this.outdoorDynamicGroup.remove(grp);
        this.spikeStripMeshes.delete(id);
      }
    }
  }

  private syncChopper(state: WorldState, dt: number): void {
    const ch = state.chopper;
    if (!ch || !ch.active) {
      if (this.chopperGroup) this.chopperGroup.visible = false;
      if (this.chopperSpotCone) this.chopperSpotCone.visible = false;
      return;
    }

    if (!this.chopperGroup) {
      const grp = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.65, roughness: 0.3 });
      const glassMat = new THREE.MeshPhysicalMaterial({ color: '#071226', clearcoat: 1, roughness: 0.1 });
      const fuse = new THREE.Mesh(new THREE.BoxGeometry(36, 13, 15), bodyMat);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 14), glassMat);
      canopy.position.set(16, -1, 0);
      const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(34, 5, 5), bodyMat);
      tailBoom.position.set(-30, 3, 0);
      const tailFin = new THREE.Mesh(new THREE.BoxGeometry(7, 13, 2), bodyMat);
      tailFin.position.set(-46, 7, 0);
      const skidMat = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.8 });
      const skidL = new THREE.Mesh(new THREE.BoxGeometry(32, 1.5, 1.5), skidMat);
      skidL.position.set(2, -10, -8);
      const skidR = skidL.clone();
      skidR.position.z = 8;
      const strobe = new THREE.Mesh(
        new THREE.SphereGeometry(2.4, 8, 8),
        new THREE.MeshBasicMaterial({ color: new THREE.Color('#38bdf8').multiplyScalar(2.2) }),
      );
      strobe.position.set(0, -7, 0);

      const rotor = new THREE.Group();
      rotor.position.set(0, 9.5, 0);
      const bladeA = new THREE.Mesh(new THREE.BoxGeometry(66, 0.8, 3.2), skidMat);
      const bladeB = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 66), skidMat);
      rotor.add(bladeA, bladeB);

      grp.add(fuse, canopy, tailBoom, tailFin, skidL, skidR, strobe, rotor);
      this.outdoorDynamicGroup.add(grp);
      this.chopperGroup = grp;
      this.chopperRotor = rotor;

      const cone = new THREE.Mesh(
        new THREE.CircleGeometry(58, 20),
        new THREE.MeshBasicMaterial({
          color: '#e0f2fe',
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      cone.rotation.x = -Math.PI / 2;
      this.outdoorDynamicGroup.add(cone);
      this.chopperSpotCone = cone;
    }

    this.chopperGroup.visible = true;
    this.chopperGroup.position.set(ch.x, ch.z, ch.y);
    this.chopperGroup.rotation.y = -ch.angle;
    if (this.chopperRotor) this.chopperRotor.rotation.y += (ch.empDisabledTimer > 0 ? 4 : 24) * dt;
    if (this.chopperSpotCone) {
      this.chopperSpotCone.visible = ch.empDisabledTimer <= 0;
      this.chopperSpotCone.position.set(ch.spotX, 0.65, ch.spotY);
    }
  }

  /** Hides blown-up Farmers Market stalls (showing charred scorch marks) until respawn! */
  private syncDestroyedMarketStalls(state: WorldState, city: CityMap): void {
    if (!this.streetMarketGroup) return;
    const key = state.destroyedMarketStallIds.join(',');
    if (key === this.lastDestroyedStallsKey) return;
    this.lastDestroyedStallsKey = key;

    const destroyed = new Set(state.destroyedMarketStallIds);
    for (const child of this.streetMarketGroup.children) {
      if (typeof child.userData.stallId === 'string') {
        child.visible = !destroyed.has(child.userData.stallId);
      } else if (typeof child.userData.scorchForStallId === 'string') {
        child.visible = destroyed.has(child.userData.scorchForStallId);
      }
    }
    for (const poi of city.pois) {
      if (poi.kind === 'market_stall' && poi.stationId) {
        const beacon = this.poiBeacons.get(poi.id);
        if (beacon) beacon.visible = !destroyed.has(poi.stationId);
      }
    }
  }

  private syncBeacons(state: WorldState): void {
    const pulse = 0.92 + 0.1 * Math.sin(this.animTime * 4.5);
    for (const beacon of this.poiBeacons.values()) {
      beacon.scale.set(pulse, 1, pulse);
    }

    const cp = state.activeMission?.checkpoint;
    const pj = state.pizzaJob;
    if (cp && state.interior === 'none') {
      this.missionBeacon.visible = true;
      this.missionBeacon.position.set(cp.x, 0, cp.y);
      this.missionBeacon.scale.set(pulse, 1, pulse);
    } else if (pj && state.interior === 'none') {
      this.missionBeacon.visible = true;
      this.missionBeacon.position.set(pj.targetX, 0, pj.targetY);
      this.missionBeacon.scale.set(pulse, 1, pulse);
    } else {
      this.missionBeacon.visible = false;
    }

    const gps = state.gpsWaypoint;
    if (gps && state.interior === 'none') {
      const gpsPulse = 0.9 + 0.14 * Math.sin(this.animTime * 5.2);
      this.gpsBeacon.visible = true;
      this.gpsBeacon.position.set(gps.x, 0, gps.y);
      this.gpsBeacon.scale.set(gpsPulse, 1, gpsPulse);
    } else {
      this.gpsBeacon.visible = false;
    }
  }

  private getDebrisMaterial(
    hex: string,
    scalar: number,
    transparent = false,
    opacity = 1,
  ): THREE.MeshBasicMaterial {
    const key = `${hex}|${scalar}|${transparent ? opacity : 1}`;
    let mat = this.debrisMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex).multiplyScalar(scalar),
        transparent,
        opacity,
      });
      this.debrisMatCache.set(key, mat);
    }
    return mat;
  }

  private spawnDebrisBurst(
    x: number,
    y: number,
    z: number,
    colors: string[],
    count: number,
    blockSize: number,
    speedMax: number,
    inheritVx = 0,
    inheritVz = 0,
    duration = 0.7,
  ): void {
    const maxDebris = 220;
    for (let i = 0; i < count; i++) {
      if (this.debris.length >= maxDebris) {
        const oldest = this.debris.shift();
        if (oldest) this.scene.remove(oldest.mesh);
      }
      const color = colors[i % colors.length];
      const mesh = new THREE.Mesh(this.blockGeo, this.getDebrisMaterial(color, 1.18));
      const scale = blockSize * (0.65 + Math.random() * 0.7);
      mesh.scale.setScalar(scale);
      mesh.position.set(
        x + (Math.random() - 0.5) * 8,
        y + (Math.random() - 0.5) * 6,
        z + (Math.random() - 0.5) * 8,
      );
      this.scene.add(mesh);

      const a = Math.random() * Math.PI * 2;
      const spd = 35 + Math.random() * speedMax;
      const life = duration * (0.7 + Math.random() * 0.55);
      this.debris.push({
        mesh,
        vx: Math.cos(a) * spd + inheritVx,
        vy: 55 + Math.random() * (speedMax * 0.85),
        vz: Math.sin(a) * spd + inheritVz,
        rotVx: (Math.random() - 0.5) * 14,
        rotVy: (Math.random() - 0.5) * 14,
        gravity: 340,
        bounce: 0.42,
        baseScale: scale,
        life,
        maxLife: life,
      });
    }
  }

  private spawnRisingSmoke(x: number, y: number, z: number, onFire: boolean): void {
    if (this.debris.length >= 220) {
      const oldest = this.debris.shift();
      if (oldest) this.scene.remove(oldest.mesh);
    }
    const isFlame = onFire && Math.random() < 0.45;
    const baseHex = isFlame ? (Math.random() < 0.5 ? '#ff6b00' : '#facc15') : '#334155';
    const mesh = new THREE.Mesh(
      this.blockGeo,
      this.getDebrisMaterial(baseHex, isFlame ? 1.8 : 1.0, true, isFlame ? 0.92 : 0.58),
    );
    const scale = isFlame ? 4.0 : 5.4;
    mesh.scale.setScalar(scale);
    mesh.position.set(x + (Math.random() - 0.5) * 8, y, z + (Math.random() - 0.5) * 8);
    this.scene.add(mesh);

    const life = isFlame ? 0.35 : 0.85;
    this.debris.push({
      mesh,
      vx: (Math.random() - 0.5) * 18,
      vy: isFlame ? 38 : 28,
      vz: (Math.random() - 0.5) * 18,
      rotVx: (Math.random() - 0.5) * 3,
      rotVy: (Math.random() - 0.5) * 3,
      gravity: -12,
      bounce: 0,
      baseScale: scale,
      life,
      maxLife: life,
    });
  }

  /**
   * Tier 4 high-resolution (256x256) organic blood splatter decal variants with irregular lobes,
   * jagged directional arterial tails, dark coagulated cores, and scattered satellite droplets.
   */
  private getBloodSplatterTexture(): THREE.CanvasTexture {
    if (this.bloodSplatterVariants.length === 0) {
      const size = 256;
      for (let variant = 0; variant < 3; variant++) {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d')!;
        ctx.clearRect(0, 0, size, size);

        let seed = (variant + 1) * 9187;
        const rand = () => {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          return seed / 4294967296;
        };

        const cx = size * 0.5;
        const cy = size * 0.5;

        // Irregular organic multi-lobe coagulated main pool
        for (let i = 0; i < 14; i++) {
          const ang = rand() * Math.PI * 2;
          const dist = rand() * 34;
          const rx = 18 + rand() * 34;
          const ry = 14 + rand() * 28;
          const ox = cx + Math.cos(ang) * dist;
          const oy = cy + Math.sin(ang) * dist;
          const grad = ctx.createRadialGradient(ox, oy, 2, ox, oy, Math.max(rx, ry));
          grad.addColorStop(0, 'rgba(92, 8, 12, 0.96)');
          grad.addColorStop(0.55, 'rgba(138, 14, 18, 0.88)');
          grad.addColorStop(0.88, 'rgba(162, 20, 22, 0.72)');
          grad.addColorStop(1, 'rgba(120, 12, 16, 0)');
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(rand() * Math.PI);
          ctx.scale(1, ry / rx);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(0, 0, rx, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Jagged radial directional spray spines & tapering splash streaks
        for (let s = 0; s < 16; s++) {
          const ang = (s / 16) * Math.PI * 2 + (rand() - 0.5) * 0.35;
          const len = 46 + rand() * 68;
          const w0 = 5 + rand() * 7;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);
          ctx.fillStyle = s % 2 === 0 ? 'rgba(115, 11, 16, 0.9)' : 'rgba(150, 18, 22, 0.82)';
          ctx.beginPath();
          ctx.moveTo(12, -w0 * 0.5);
          ctx.quadraticCurveTo(len * 0.55, -w0 * 0.25, len, 0);
          ctx.quadraticCurveTo(len * 0.55, w0 * 0.25, 12, w0 * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Satellite teardrop past tip of streak
          if (rand() < 0.75) {
            const dDist = len + 6 + rand() * 16;
            const dx = cx + Math.cos(ang) * dDist;
            const dy = cy + Math.sin(ang) * dDist;
            const dr = 2.2 + rand() * 4.5;
            ctx.fillStyle = 'rgba(130, 14, 18, 0.88)';
            ctx.beginPath();
            ctx.ellipse(dx, dy, dr * 1.45, dr * 0.85, ang, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Fine scattered pinpoint droplets around outer ring
        for (let d = 0; d < 32; d++) {
          const ang = rand() * Math.PI * 2;
          const dist = 54 + rand() * 64;
          const r = 1.2 + rand() * 3.0;
          ctx.fillStyle = 'rgba(135, 15, 20, 0.84)';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, r, 0, Math.PI * 2);
          ctx.fill();
        }

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        this.bloodSplatterVariants.push(tex);
      }
    }
    return this.bloodSplatterVariants[Math.floor(Math.random() * this.bloodSplatterVariants.length)];
  }

  /** Cached soft fine crimson arterial mist puff texture. */
  private getBloodMistTexture(): THREE.CanvasTexture {
    if (this.bloodMistTex) return this.bloodMistTex;
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(165, 16, 22, 0.72)');
    grad.addColorStop(0.5, 'rgba(120, 12, 16, 0.42)');
    grad.addColorStop(1, 'rgba(90, 8, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.bloodMistTex = tex;
    return tex;
  }

  /** Spawns Tier 4 directional 3D arterial droplets + fine spray + wet clearcoat glistening crimson pool! */
  private spawnBloodSplatter(x: number, z: number, vx: number, vz: number): void {
    // 1. Directional 3D wet glossy crimson arterial droplets arcing along exit velocity!
    const exitLen = Math.hypot(vx, vz);
    const dirX = exitLen > 1 ? vx / exitLen : Math.cos(Math.random() * Math.PI * 2);
    const dirZ = exitLen > 1 ? vz / exitLen : Math.sin(Math.random() * Math.PI * 2);

    for (let i = 0; i < 14; i++) {
      if (this.bloodDroplets.length >= 96) {
        const oldest = this.bloodDroplets.shift();
        if (oldest) this.scene.remove(oldest.mesh);
      }
      const mesh = new THREE.Mesh(this.bloodDropGeo, this.bloodDropMat);
      const sc = 0.55 + Math.random() * 0.85;
      mesh.scale.set(sc * 1.45, sc * 0.7, sc * 0.7);
      mesh.position.set(
        x + (Math.random() - 0.5) * 4,
        13.5 + Math.random() * 5.5,
        z + (Math.random() - 0.5) * 4,
      );
      this.scene.add(mesh);

      const spread = (Math.random() - 0.5) * 1.35;
      const cosS = Math.cos(spread);
      const sinS = Math.sin(spread);
      const rx = dirX * cosS - dirZ * sinS;
      const rz = dirX * sinS + dirZ * cosS;
      const spd = 48 + Math.random() * 95;
      this.bloodDroplets.push({
        mesh,
        vx: rx * spd + vx * 0.35,
        vy: 18 + Math.random() * 42,
        vz: rz * spd + vz * 0.35,
        age: 0,
        maxAge: 0.45 + Math.random() * 0.25,
      });
    }

    // 2. Subtle fine dark-crimson mist puffs dissipating rapidly
    const mistTex = this.getBloodMistTexture();
    for (let i = 0; i < 4; i++) {
      if (this.bloodMists.length >= 48) {
        const oldest = this.bloodMists.shift();
        if (oldest) {
          this.scene.remove(oldest.sprite);
          oldest.mat.dispose();
        }
      }
      const mat = new THREE.SpriteMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const baseScale = 4.5 + Math.random() * 4;
      sprite.scale.set(baseScale, baseScale, 1);
      sprite.position.set(
        x + (Math.random() - 0.5) * 5,
        13 + Math.random() * 4,
        z + (Math.random() - 0.5) * 5,
      );
      this.scene.add(sprite);

      const a = Math.random() * Math.PI * 2;
      const spd = 18 + Math.random() * 34;
      this.bloodMists.push({
        sprite,
        mat,
        vx: Math.cos(a) * spd + vx * 0.35,
        vy: 10 + Math.random() * 18,
        vz: Math.sin(a) * spd + vz * 0.35,
        baseScale,
        age: 0,
        maxAge: 0.34 + Math.random() * 0.14,
      });
    }

    // 3. Wet clearcoat glistening ground blood splatter pool (catches streetlights, headlights & rain!)
    if (this.bloodDecals.length >= 34) {
      const oldest = this.bloodDecals.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mat.dispose();
      }
    }
    const mat = new THREE.MeshPhysicalMaterial({
      map: this.getBloodSplatterTexture(),
      transparent: true,
      opacity: 0.94,
      roughness: 0.12,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const mesh = new THREE.Mesh(this.decalPlaneGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.atan2(dirZ, dirX) + (Math.random() - 0.5) * 0.6;
    mesh.position.set(x + dirX * 5 + (Math.random() - 0.5) * 4, 0.78, z + dirZ * 5 + (Math.random() - 0.5) * 4);
    mesh.renderOrder = 3;
    mesh.scale.setScalar(5);
    this.scene.add(mesh);

    this.bloodDecals.push({
      mesh,
      mat,
      targetScale: 22 + Math.random() * 9,
      age: 0,
      maxAge: 18.0,
    });
  }

  /** Stamps dual dark rubber tire skid tracks on the asphalt during drifts & hard braking. */
  private spawnTireSkidMark(x: number, z: number, angle: number, len: number, wid: number): void {
    const fx = Math.cos(angle);
    const fz = Math.sin(angle);
    const rx = -fz;
    const rz = fx;
    const rearOffset = -len * 0.3;
    const halfTrack = wid * 0.44;

    for (const side of [-1, 1]) {
      if (this.skidMarks.length >= 160) {
        const oldest = this.skidMarks.shift();
        if (oldest) this.outdoorDynamicGroup.remove(oldest.mesh);
      }
      const mesh = new THREE.Mesh(this.skidGeo, this.skidMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.rotation.z = -angle;
      mesh.position.set(
        x + fx * rearOffset + rx * side * halfTrack,
        0.34,
        z + fz * rearOffset + rz * side * halfTrack,
      );
      this.outdoorDynamicGroup.add(mesh);
      this.skidMarks.push({ mesh, age: 0, maxAge: 14.0 });
    }
  }

  private spawnEnergyDome(
    x: number,
    z: number,
    maxRadius: number,
    color: string,
    wireframe: boolean,
  ): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 18, 12),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(color).multiplyScalar(1.8),
        transparent: true,
        opacity: wireframe ? 0.5 : 0.68,
        wireframe,
      }),
    );
    mesh.position.set(x, 12, z);
    this.scene.add(mesh);
    this.domes.push({ mesh, maxRadius, life: 0.48, maxLife: 0.48 });
  }

  private stepEffects(dt: number): void {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      d.vy -= d.gravity * dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.mesh.rotation.x += d.rotVx * dt;
      d.mesh.rotation.y += d.rotVy * dt;

      const floorY = d.baseScale * 0.5;
      if (d.gravity > 0 && d.mesh.position.y < floorY) {
        d.mesh.position.y = floorY;
        d.vy = -d.vy * d.bounce;
        d.vx *= 0.68;
        d.vz *= 0.68;
        d.rotVx *= 0.6;
        d.rotVy *= 0.6;
      }

      const lifeFrac = clamp(d.life / d.maxLife, 0.02, 1);
      d.mesh.scale.setScalar(d.baseScale * (d.gravity < 0 ? 1 + (1 - lifeFrac) * 0.8 : lifeFrac));

      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        this.debris.splice(i, 1);
      }
    }

    for (let i = this.domes.length - 1; i >= 0; i--) {
      const d = this.domes[i];
      d.life -= dt;
      const t = 1 - d.life / d.maxLife;
      d.mesh.scale.setScalar(Math.max(4, d.maxRadius * t));
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.62;
      if (d.life <= 0) {
        this.scene.remove(d.mesh);
        d.mesh.geometry.dispose();
        (d.mesh.material as THREE.Material).dispose();
        this.domes.splice(i, 1);
      }
    }

    for (let i = this.bloodMists.length - 1; i >= 0; i--) {
      const m = this.bloodMists[i];
      m.age += dt;
      m.vy -= 95 * dt;
      m.sprite.position.x += m.vx * dt;
      m.sprite.position.y = Math.max(1.5, m.sprite.position.y + m.vy * dt);
      m.sprite.position.z += m.vz * dt;
      const t = clamp(m.age / m.maxAge, 0, 1);
      const s = m.baseScale * (1 + t * 1.45);
      m.sprite.scale.set(s, s, 1);
      m.mat.opacity = 0.88 * (1 - t);
      if (m.age >= m.maxAge) {
        this.scene.remove(m.sprite);
        m.mat.dispose();
        this.bloodMists.splice(i, 1);
      }
    }

    for (let i = this.bloodDroplets.length - 1; i >= 0; i--) {
      const dr = this.bloodDroplets[i];
      dr.age += dt;
      dr.vy -= 260 * dt;
      dr.mesh.position.x += dr.vx * dt;
      dr.mesh.position.y = Math.max(0.6, dr.mesh.position.y + dr.vy * dt);
      dr.mesh.position.z += dr.vz * dt;
      dr.mesh.rotation.y = -Math.atan2(dr.vz, dr.vx);
      if (dr.age >= dr.maxAge || dr.mesh.position.y <= 0.65) {
        this.scene.remove(dr.mesh);
        this.bloodDroplets.splice(i, 1);
      }
    }

    for (let i = this.skidMarks.length - 1; i >= 0; i--) {
      const sk = this.skidMarks[i];
      sk.age += dt;
      if (sk.age >= sk.maxAge) {
        this.outdoorDynamicGroup.remove(sk.mesh);
        this.skidMarks.splice(i, 1);
      }
    }

    for (let i = this.bloodDecals.length - 1; i >= 0; i--) {
      const b = this.bloodDecals[i];
      b.age += dt;
      const growT = clamp(b.age / 0.38, 0, 1);
      const eased = 1 - (1 - growT) * (1 - growT);
      b.mesh.scale.setScalar(lerp(6, b.targetScale, eased));
      const fadeStart = b.maxAge - 3.0;
      if (b.age > fadeStart) {
        b.mat.opacity = Math.max(0, 0.92 * (1 - (b.age - fadeStart) / 3.0));
      }
      if (b.age >= b.maxAge) {
        this.scene.remove(b.mesh);
        b.mat.dispose();
        this.bloodDecals.splice(i, 1);
      }
    }
  }

  /** Rotating GTA radar drawing asymmetric roads, Cypress River, Central Park, Ocean & POIs. */
  private renderMinimap(state: WorldState, city: CityMap, cameraYaw: number): void {
    const ctx = this.minimapCtx;
    if (!ctx) return;

    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 0.056;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#09071a';
    ctx.fillRect(0, 0, w, h);

    const focusX =
      state.interior === 'jon_jon_house'
        ? city.safehousePorch.x
        : state.activeInteriorShop
          ? state.activeInteriorShop.exitX
          : state.player.x;
    const focusY =
      state.interior === 'jon_jon_house'
        ? city.safehousePorch.y
        : state.activeInteriorShop
          ? state.activeInteriorShop.exitY
          : state.player.y;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-cameraYaw - Math.PI / 2);
    ctx.scale(scale, scale);
    ctx.translate(-focusX, -focusY);

    if (city.hasOceanBeach) {
      // Sandy Beach + Narrow Wood Boardwalk + Ocean
      ctx.fillStyle = '#c29b6b';
      ctx.fillRect(city.beachStartX, -800, city.waterStartX - city.beachStartX, city.height + 1600);
      ctx.fillStyle = '#b47b44';
      ctx.fillRect(
        city.boardwalkStartX,
        320,
        city.beachStartX - city.boardwalkStartX,
        4880,
      );
      ctx.fillStyle = '#0b3957';
      ctx.fillRect(city.waterStartX, -800, 2600, city.height + 1600);
    }

    if (city.lakes.length > 0) {
      ctx.fillStyle = '#0b3957';
      for (const lake of city.lakes) {
        if (lake.shape === 'rect') {
          ctx.fillRect(lake.x, lake.y, lake.w, lake.h);
        } else {
          ctx.beginPath();
          ctx.ellipse(lake.x, lake.y, lake.w * 0.5, lake.h * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    if (city.cityId === 'lambeau_north') {
      const E = LAMBEAU_ENCLAVE;
      const T = TITLETOWN_ZONE;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(E.minX, E.minY, E.maxX - E.minX, E.maxY - E.minY);
      ctx.fillStyle = '#14532d';
      ctx.fillRect(E.stadiumRect.x, E.stadiumRect.y, E.stadiumRect.w, E.stadiumRect.h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 18;
      ctx.strokeRect(E.stadiumRect.x, E.stadiumRect.y, E.stadiumRect.w, E.stadiumRect.h);

      // Titletown District campus on minimap
      ctx.fillStyle = '#1b4332';
      ctx.fillRect(T.minX, T.minY, T.maxX - T.minX, T.maxY - T.minY);
      ctx.fillStyle = '#22743b';
      ctx.fillRect(T.footballFieldRect.x, T.footballFieldRect.y, T.footballFieldRect.w, T.footballFieldRect.h);
      ctx.fillStyle = '#3b8c60';
      ctx.fillRect(T.playgroundRect.x, T.playgroundRect.y, T.playgroundRect.w, T.playgroundRect.h);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(T.ariensHillRect.x, T.ariensHillRect.y, T.ariensHillRect.w, T.ariensHillRect.h);
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath();
      ctx.arc(
        T.iceRinkRect.x + T.iceRinkRect.w * 0.5,
        T.iceRinkRect.y + T.iceRinkRect.h * 0.5,
        T.iceRinkRadius,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // Parks (Central Park / Menominee Park / South Park)
    ctx.fillStyle = '#14532d';
    for (const pk of city.extraParks.length > 0 ? [city.park, ...city.extraParks] : [city.park]) {
      if (pk.radiusX <= 0 || pk.radiusY <= 0) continue;
      ctx.beginPath();
      ctx.ellipse(pk.x, pk.y, pk.radiusX, pk.radiusY, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Winding River
    if (city.riverPoints.length >= 2) {
      ctx.strokeStyle = '#0e7490';
      ctx.lineWidth = city.riverHalfWidth * 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      city.riverPoints.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    // Asymmetric & Curved Road Segments
    for (const seg of city.segments) {
      const a = city.getIntersection(seg.fromId);
      const b = city.getIntersection(seg.toId);
      if (!a || !b) continue;
      ctx.strokeStyle = seg.isClosedMarket ? '#facc15' : '#312c56';
      ctx.lineWidth = seg.width;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    if (city.hasFountain) {
      // Vault Water Fountain
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(city.fountain.x, city.fountain.y, city.fountain.outerRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // POIs (keep radar clean by omitting dense corner-store/gas/diner door dots)
    for (const poi of city.pois) {
      if (
        poi.kind === 'corner_store_door' ||
        poi.kind === 'gas_store_door' ||
        poi.kind === 'diner_door'
      ) {
        continue;
      }
      ctx.fillStyle = poi.color;
      ctx.beginPath();
      ctx.arc(poi.x, poi.y, 68, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.activeMission?.checkpoint) {
      const cp = state.activeMission.checkpoint;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 30;
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, 105, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (state.pizzaJob) {
      const pj = state.pizzaJob;
      const pjRing = 95 + Math.sin(this.animTime * 7.5) * 26;
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 32;
      ctx.beginPath();
      ctx.arc(pj.targetX, pj.targetY, pjRing, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(pj.targetX, pj.targetY, 54, 0, Math.PI * 2);
      ctx.fill();
    }

    // Custom Click-to-Drop GPS Route Line & Pulsing Violet Pin on Corner Radar!
    if (state.gpsWaypoint) {
      const gps = state.gpsWaypoint;
      ctx.save();
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
      ctx.lineWidth = 44;
      ctx.setLineDash([95, 70]);
      ctx.beginPath();
      ctx.moveTo(focusX, focusY);
      ctx.lineTo(gps.x, gps.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const gpsRing = 90 + Math.sin(this.animTime * 7) * 24;
      ctx.strokeStyle = '#e879f9';
      ctx.lineWidth = 28;
      ctx.beginPath();
      ctx.arc(gps.x, gps.y, gpsRing, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.arc(gps.x, gps.y, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Police Cruisers & Dismounted Officers
    const flash = Math.sin(this.animTime * 18) > 0;
    for (const v of state.vehicles) {
      if (v.driver !== 'police' || v.wrecked) continue;
      ctx.fillStyle = flash ? '#ff2055' : '#00c8ff';
      ctx.beginPath();
      ctx.arc(v.x, v.y, 62, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const npc of state.npcs) {
      if (npc.isIndoor) continue;
      if (npc.role === 'officer') {
        if (npc.isPoliceAlly) {
          ctx.fillStyle = '#22d3ee';
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.arc(npc.x, npc.y, 44, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = flash ? '#00c8ff' : '#ff2055';
          ctx.beginPath();
          ctx.arc(npc.x, npc.y, 44, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (npc.role === 'rival') {
        ctx.fillStyle = npc.color || '#dc2626';
        ctx.strokeStyle = npc.accentColor || '#fbbf24';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.arc(npc.x, npc.y, 40, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();

    // Clamped edge GPS chevron if waypoint sits beyond the corner minimap viewport!
    if (state.gpsWaypoint) {
      const gps = state.gpsWaypoint;
      const dx = (gps.x - focusX) * scale;
      const dy = (gps.y - focusY) * scale;
      const rot = -cameraYaw - Math.PI / 2;
      const rx = dx * Math.cos(rot) - dy * Math.sin(rot);
      const ry = dx * Math.sin(rot) + dy * Math.cos(rot);
      const maxX = cx - 10;
      const maxY = cy - 10;
      if (Math.abs(rx) > maxX || Math.abs(ry) > maxY) {
        const k = Math.min(maxX / Math.max(1, Math.abs(rx)), maxY / Math.max(1, Math.abs(ry)));
        const ex = cx + rx * k;
        const ey = cy + ry * k;
        const ang = Math.atan2(ry, rx);
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang);
        ctx.fillStyle = '#e879f9';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-5, -5);
        ctx.lineTo(-2.5, 0);
        ctx.lineTo(-5, 5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 7);
    ctx.lineTo(cx + 5.5, cy + 5);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 5.5, cy + 5);
    ctx.closePath();
    ctx.fill();
  }
}

export function getVehicleDisplayName(kind: VehicleKind): string {
  return VEHICLE_SPECS[kind].name;
}
