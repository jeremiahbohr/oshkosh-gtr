/**
 * DayNightLighting — Continuous 24-hour temporal atmosphere controller.
 *
 * Drives sky dome gradients, sun/moon celestial arcs, directional sunlight/moonlight,
 * hemisphere bounce, atmospheric fog, and neon emissive intensity smoothly across
 * Dawn, Bright Tropical Day, Fiery Vice Sunset, and Electric Neon Night.
 *
 * Keeps sky canvas repaints throttled (~4 Hz) so continuous 24h transitions cost ~0ms/frame.
 */

import * as THREE from 'three';
import { clamp, lerp } from '../shared/math';
import { type AtmosphericSkyUniforms, createAtmosphericSkyMaterial } from './AtmosphericSky';
import type { EnvironmentProbeState } from './DynamicEnvironment';
import {
  createVolumetricSunShafts,
  type VolumetricSunShaftUniforms,
} from './VolumetricSunShafts';

interface KeyframePalette {
  hour: number;
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  fog: THREE.Color;
  fogDensity: number;
  keyLight: THREE.Color;
  keyIntensity: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  neonStrength: number; // 0.25 in bright day -> 1.15 at deep midnight
  bloomStrength: number;
  starAlpha: number;
}

const KEYFRAMES: KeyframePalette[] = [
  {
    hour: 0, // Deep Realistic Miami Midnight (crisp navy night, NOT flat purple soup!)
    skyTop: new THREE.Color('#040814'),
    skyMid: new THREE.Color('#0c1730'),
    skyHorizon: new THREE.Color('#1d2d4a'),
    fog: new THREE.Color('#0e1628'),
    fogDensity: 0.0003,
    keyLight: new THREE.Color('#9ec5ff'),
    keyIntensity: 0.38,
    hemiSky: new THREE.Color('#4f6d9e'),
    hemiGround: new THREE.Color('#1a2232'),
    hemiIntensity: 0.5,
    neonStrength: 1.15,
    bloomStrength: 0.28,
    starAlpha: 1.0,
  },
  {
    hour: 5.5, // Coastal Pre-Dawn Horizon
    skyTop: new THREE.Color('#0d1b3e'),
    skyMid: new THREE.Color('#354673'),
    skyHorizon: new THREE.Color('#f4a282'),
    fog: new THREE.Color('#474863'),
    fogDensity: 0.00026,
    keyLight: new THREE.Color('#ffd0b5'),
    keyIntensity: 0.92,
    hemiSky: new THREE.Color('#9fb8db'),
    hemiGround: new THREE.Color('#2d3340'),
    hemiIntensity: 0.85,
    neonStrength: 0.78,
    bloomStrength: 0.22,
    starAlpha: 0.4,
  },
  {
    hour: 7.5, // Golden Miami Sunrise
    skyTop: new THREE.Color('#1e64b8'),
    skyMid: new THREE.Color('#66a9e8'),
    skyHorizon: new THREE.Color('#fed7aa'),
    fog: new THREE.Color('#c7ddf2'),
    fogDensity: 0.00016,
    keyLight: new THREE.Color('#ffebc2'),
    keyIntensity: 1.8,
    hemiSky: new THREE.Color('#cbe7ff'),
    hemiGround: new THREE.Color('#4b5563'),
    hemiIntensity: 1.12,
    neonStrength: 0.3,
    bloomStrength: 0.13,
    starAlpha: 0.0,
  },
  {
    hour: 12.5, // Crisp Sunlit Tropical GTA Day
    skyTop: new THREE.Color('#0b72c9'),
    skyMid: new THREE.Color('#4ba8ed'),
    skyHorizon: new THREE.Color('#d2ecfc'),
    fog: new THREE.Color('#c2e0f4'),
    fogDensity: 0.00013,
    keyLight: new THREE.Color('#fffdf5'),
    keyIntensity: 2.25,
    hemiSky: new THREE.Color('#e0f2fe'),
    hemiGround: new THREE.Color('#5b6470'),
    hemiIntensity: 1.28,
    neonStrength: 0.18,
    bloomStrength: 0.08,
    starAlpha: 0.0,
  },
  {
    hour: 16.5, // Golden Hour Late Afternoon
    skyTop: new THREE.Color('#1161a8'),
    skyMid: new THREE.Color('#5a9fd6'),
    skyHorizon: new THREE.Color('#fde68a'),
    fog: new THREE.Color('#decba8'),
    fogDensity: 0.00017,
    keyLight: new THREE.Color('#ffd79a'),
    keyIntensity: 1.9,
    hemiSky: new THREE.Color('#e0e7ff'),
    hemiGround: new THREE.Color('#4b4c56'),
    hemiIntensity: 1.12,
    neonStrength: 0.38,
    bloomStrength: 0.15,
    starAlpha: 0.0,
  },
  {
    hour: 18.5, // Cinematic Vice City Coral-Gold Sunset!
    skyTop: new THREE.Color('#121a3b'),
    skyMid: new THREE.Color('#5b325c'),
    skyHorizon: new THREE.Color('#ff7b54'),
    fog: new THREE.Color('#4f3148'),
    fogDensity: 0.00025,
    keyLight: new THREE.Color('#ffa575'),
    keyIntensity: 1.45,
    hemiSky: new THREE.Color('#d8a8c8'),
    hemiGround: new THREE.Color('#273549'),
    hemiIntensity: 0.92,
    neonStrength: 0.92,
    bloomStrength: 0.24,
    starAlpha: 0.3,
  },
  {
    hour: 20.5, // Twilight Dusk -> Electric Night
    skyTop: new THREE.Color('#060b1c'),
    skyMid: new THREE.Color('#111f3f'),
    skyHorizon: new THREE.Color('#293458'),
    fog: new THREE.Color('#131b30'),
    fogDensity: 0.00029,
    keyLight: new THREE.Color('#9cc4ff'),
    keyIntensity: 0.52,
    hemiSky: new THREE.Color('#5c7ba8'),
    hemiGround: new THREE.Color('#1d2738'),
    hemiIntensity: 0.62,
    neonStrength: 1.1,
    bloomStrength: 0.27,
    starAlpha: 0.88,
  },
  {
    hour: 24, // Wrap seamlessly to Midnight
    skyTop: new THREE.Color('#040814'),
    skyMid: new THREE.Color('#0c1730'),
    skyHorizon: new THREE.Color('#1d2d4a'),
    fog: new THREE.Color('#0e1628'),
    fogDensity: 0.0003,
    keyLight: new THREE.Color('#9ec5ff'),
    keyIntensity: 0.38,
    hemiSky: new THREE.Color('#4f6d9e'),
    hemiGround: new THREE.Color('#1a2232'),
    hemiIntensity: 0.5,
    neonStrength: 1.15,
    bloomStrength: 0.28,
    starAlpha: 1.0,
  },
];

/**
 * Sun path over Oshkosh. +X is east (Lake Winnebago), -X is west, +Z is south.
 * The sun touches the eastern horizon at SUNRISE_HOUR, arcs through the southern sky
 * (peak ~62° at midday) and sinks below the western horizon at SUNSET_HOUR.
 */
export const SUNRISE_HOUR = 6.2;
export const SUNSET_HOUR = 19.0;
const SUN_PEAK_ELEVATION = THREE.MathUtils.degToRad(62);
/** Distance from the viewer at which the sun disc is drawn (inside the sky dome and far plane). */
const SUN_DISTANCE = 3300;
/** Fixed moonlight direction (high in the south-west) used for night shadows. */
const MOON_DIR = new THREE.Vector3(-0.38, 0.82, 0.43).normalize();

/** Unit vector pointing at the sun for an hour of the day (y < 0 = below the horizon). */
export function sunDirectionAt(hour: number, out: THREE.Vector3): THREE.Vector3 {
  const h = ((hour % 24) + 24) % 24;
  const theta = (Math.PI * (h - SUNRISE_HOUR)) / (SUNSET_HOUR - SUNRISE_HOUR);
  const s = Math.sin(theta);
  return out.set(Math.cos(theta), s * Math.sin(SUN_PEAK_ELEVATION), s * Math.cos(SUN_PEAK_ELEVATION));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function makeGlowTexture(stops: Array<[number, string]>): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, col] of stops) g.addColorStop(at, col);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function getTimePhaseLabel(timeOfDay: number): string {
  const h = ((timeOfDay % 24) + 24) % 24;
  if (h >= 5.5 && h < 8) return 'SUNRISE';
  if (h >= 8 && h < 16.5) return 'DAY';
  if (h >= 16.5 && h < 19.75) return 'SUNSET';
  return 'NIGHT';
}

export class DayNightLighting {
  readonly skyTexture: THREE.CanvasTexture;
  readonly skyMaterial: THREE.ShaderMaterial;
  readonly skyUniforms: AtmosphericSkyUniforms;
  /** Sun disc (its soft halo is a child, so hiding this hides both). */
  readonly sunMesh: THREE.Mesh;
  readonly currentSunDir = new THREE.Vector3(0.4, 0.7, 0.4).normalize();
  readonly cloudTint = new THREE.Color('#ffffff');
  cloudOpacityScale = 1.0;

  private readonly sunHalo: THREE.Mesh;
  private readonly sunShaftsMesh: THREE.Mesh;
  private readonly sunShaftsUniforms: VolumetricSunShaftUniforms;
  private readonly sunDiscMat: THREE.MeshBasicMaterial;
  private readonly sunHaloMat: THREE.MeshBasicMaterial;
  private readonly horizonClip: THREE.Plane;
  private readonly sunDir = new THREE.Vector3();
  private readonly lightDir = new THREE.Vector3();
  private readonly discLow = new THREE.Color('#ff6418');
  private readonly discHigh = new THREE.Color('#fff7e2');
  private readonly haloLow = new THREE.Color('#ff8a4a');
  private readonly haloHigh = new THREE.Color('#ffe2b0');

  private readonly skyCanvas: HTMLCanvasElement;
  private readonly skyCtx: CanvasRenderingContext2D;
  private lastSkyHour = -999;

  private readonly tmpTop = new THREE.Color();
  private readonly tmpMid = new THREE.Color();
  private readonly tmpHor = new THREE.Color();
  private readonly tmpFog = new THREE.Color();
  private readonly tmpKey = new THREE.Color();
  private readonly tmpHemiSky = new THREE.Color();
  private readonly tmpHemiGround = new THREE.Color();
  private readonly nightCloudCol = new THREE.Color('#1a2744');
  private readonly dayCloudCol = new THREE.Color('#f8fafc');
  private readonly stormCloudCol = new THREE.Color('#475569');

  /** Current 0.2..1.15 scalar indicating how bright neon & headlights should glow. */
  neonStrength = 1.0;
  /** 0 by day .. 1 at night: how far city window lights & streetlights are switched on. */
  cityLightLevel = 1.0;
  isNighttime = true;

  constructor(centerX: number, centerZ: number) {
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 256;
    this.skyCanvas.height = 256;
    this.skyCtx = this.skyCanvas.getContext('2d')!;
    this.skyTexture = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;

    const skyShader = createAtmosphericSkyMaterial();
    this.skyMaterial = skyShader.material;
    this.skyUniforms = skyShader.uniforms;
    this.skyUniforms.uMoonDir.value.copy(MOON_DIR);

    // Sun = crisp bright disc (clipped at the horizon so it really sinks out of sight)
    // inside a wide soft glow that tints the sky around it. Two additive quads, no lights.
    const discTex = makeGlowTexture([
      [0.0, 'rgba(255,255,255,1)'],
      [0.34, 'rgba(255,255,255,1)'],
      [0.44, 'rgba(255,255,255,0.55)'],
      [0.6, 'rgba(255,255,255,0.12)'],
      [1.0, 'rgba(255,255,255,0)'],
    ]);
    const haloTex = makeGlowTexture([
      [0.0, 'rgba(255,255,255,0.85)'],
      [0.12, 'rgba(255,255,255,0.42)'],
      [0.35, 'rgba(255,255,255,0.13)'],
      [0.7, 'rgba(255,255,255,0.03)'],
      [1.0, 'rgba(255,255,255,0)'],
    ]);
    this.horizonClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.sunDiscMat = new THREE.MeshBasicMaterial({
      map: discTex,
      color: new THREE.Color('#fff4d6'),
      transparent: true,
      fog: false,
      depthWrite: false,
      // Normal blending keeps a low sun orange even against a bright dawn sky.
      clippingPlanes: [this.horizonClip],
    });
    this.sunHaloMat = new THREE.MeshBasicMaterial({
      map: haloTex,
      color: new THREE.Color('#ffb070'),
      transparent: true,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.sunMesh = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), this.sunDiscMat);
    this.sunMesh.renderOrder = 2;
    this.sunHalo = new THREE.Mesh(new THREE.PlaneGeometry(1500, 1500), this.sunHaloMat);
    this.sunHalo.renderOrder = 1;
    this.sunHalo.position.z = -2;
    const shafts = createVolumetricSunShafts();
    this.sunShaftsMesh = shafts.mesh;
    this.sunShaftsUniforms = shafts.uniforms;
    this.sunMesh.add(this.sunShaftsMesh, this.sunHalo);
    this.sunMesh.position.set(centerX + SUN_DISTANCE, 300, centerZ);
  }

  private readonly overcastSky = new THREE.Color('#475569');
  private readonly overcastFog = new THREE.Color('#334155');
  private lastRainBlend = -1;

  getEnvironmentProbeState(hour: number, rainBlend: number): EnvironmentProbeState {
    return {
      hour: ((hour % 24) + 24) % 24,
      sunDir: this.currentSunDir,
      skyTop: this.tmpTop,
      skyMid: this.tmpMid,
      skyHorizon: this.tmpHor,
      groundBounce: this.tmpHemiGround,
      sunColor: this.tmpKey,
      cityLightLevel: this.cityLightLevel,
      rainBlend,
    };
  }

  update(
    timeOfDay: number,
    playerX: number,
    playerZ: number,
    scene: THREE.Scene,
    keyLight: THREE.Light & { target?: THREE.Object3D; isSunLight?: boolean },
    hemiLight: THREE.HemisphereLight,
    facadeMats: THREE.MeshStandardMaterial[],
    bloomStrengthSetter: (s: number) => void,
    rainBlend = 0,
    viewer?: THREE.Vector3,
    animTime = 0,
  ): void {
    const h = ((timeOfDay % 24) + 24) % 24;

    // Find bounding keyframes
    let a = KEYFRAMES[0];
    let b = KEYFRAMES[KEYFRAMES.length - 1];
    for (let i = 0; i < KEYFRAMES.length - 1; i++) {
      if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) {
        a = KEYFRAMES[i];
        b = KEYFRAMES[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, b.hour - a.hour);
    const t = clamp((h - a.hour) / span, 0, 1);

    this.tmpTop.copy(a.skyTop).lerp(b.skyTop, t);
    this.tmpMid.copy(a.skyMid).lerp(b.skyMid, t);
    this.tmpHor.copy(a.skyHorizon).lerp(b.skyHorizon, t);
    this.tmpFog.copy(a.fog).lerp(b.fog, t);
    this.tmpKey.copy(a.keyLight).lerp(b.keyLight, t);
    this.tmpHemiSky.copy(a.hemiSky).lerp(b.hemiSky, t);
    this.tmpHemiGround.copy(a.hemiGround).lerp(b.hemiGround, t);

    // Dynamic rainstorm overcast sky & heavier atmospheric haze!
    if (rainBlend > 0.01) {
      const darkSky = this.isNighttime ? '#0f172a' : '#475569';
      const darkFog = this.isNighttime ? '#0b1322' : '#4b5c6e';
      this.overcastSky.set(darkSky);
      this.overcastFog.set(darkFog);
      this.tmpTop.lerp(this.overcastSky, rainBlend * 0.78);
      this.tmpMid.lerp(this.overcastSky, rainBlend * 0.72);
      this.tmpHor.lerp(this.overcastFog, rainBlend * 0.76);
      this.tmpFog.lerp(this.overcastFog, rainBlend * 0.72);
      this.tmpHemiSky.lerp(this.overcastSky, rainBlend * 0.65);
    }

    this.neonStrength = clamp(lerp(a.neonStrength, b.neonStrength, t) + rainBlend * 0.28, 0.18, 1.25);
    this.isNighttime = h < 6.8 || h >= 18.0;

    // Update Fog & Scene Background
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(this.tmpFog);
      scene.fog.density = lerp(a.fogDensity, b.fogDensity, t) + rainBlend * 0.00018;
    }
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(this.tmpFog);
    }

    // Sun path: rises over Lake Winnebago (+X east), arcs through the southern sky, sets in the west.
    const sun = sunDirectionAt(h, this.sunDir);
    this.currentSunDir.copy(sun);
    const sunUp = smoothstep(-0.11, 0.06, sun.y); // 0 = deep twilight / night, 1 = sun clear of horizon

    // Dynamic IBL probe already reflects true day/night sky brightness; keep environment intensity
    // physically balanced across clear sun, storm clouds, and midnight city lights.
    scene.environmentIntensity = lerp(0.58, 1.05, smoothstep(-0.1, 0.14, sun.y)) * (1 - rainBlend * 0.22);

    // City lights switch on as the sun gets low and are fully on by early dusk; storms bring them on too.
    this.cityLightLevel = Math.max(1 - smoothstep(-0.07, 0.12, sun.y), rainBlend * 0.55);

    // Key light follows the sun (kept >= ~17° up so shadows stay sane), cross-fading to moonlight after dusk.
    const lightElev = Math.max(sun.y, 0.3);
    this.lightDir.set(sun.x, lightElev, sun.z).normalize().lerp(MOON_DIR, 1 - sunUp).normalize();
    keyLight.color.copy(this.tmpKey);
    keyLight.intensity = lerp(a.keyIntensity, b.keyIntensity, t) * (1 - rainBlend * 0.52);
    if (keyLight.isSunLight) {
      // Three.js `SunLight` CSM defines ray direction from `position` toward origin (0, 0, 0)
      keyLight.position.copy(this.lightDir);
      keyLight.updateMatrixWorld();
    } else {
      keyLight.position.set(
        playerX + this.lightDir.x * 520,
        this.lightDir.y * 520,
        playerZ + this.lightDir.z * 520,
      );
      if (keyLight.target) {
        keyLight.target.position.set(playerX, 0, playerZ);
        keyLight.target.updateMatrixWorld();
      }
    }

    // Drive Rayleigh/Mie GPU AtmosphericSky uniforms
    const starAlpha = lerp(a.starAlpha, b.starAlpha, t);
    this.skyUniforms.uSunDir.value.copy(sun);
    this.skyUniforms.uSkyTop.value.copy(this.tmpTop);
    this.skyUniforms.uSkyMid.value.copy(this.tmpMid);
    this.skyUniforms.uSkyHorizon.value.copy(this.tmpHor);
    this.skyUniforms.uFogColor.value.copy(this.tmpFog);
    this.skyUniforms.uSunColor.value.copy(this.tmpKey);
    this.skyUniforms.uStarAlpha.value = starAlpha;
    this.skyUniforms.uRainBlend.value = rainBlend;
    this.skyUniforms.uTime.value = animTime;

    // Realistic 3D Cumulus Cloud Deck lighting (warm coral-gold at dawn/sunset, dark navy at night, slate in rain!)
    const dayCloudBlend = smoothstep(-0.09, 0.16, sun.y);
    const lowSunBand = smoothstep(-0.11, 0.03, sun.y) * (1 - smoothstep(0.08, 0.42, sun.y));
    this.cloudTint.copy(this.nightCloudCol).lerp(this.dayCloudCol, dayCloudBlend);
    this.cloudTint.lerp(this.tmpHor, lowSunBand * 0.72);
    this.stormCloudCol.set(this.isNighttime ? '#131d2e' : '#526275');
    this.cloudTint.lerp(this.stormCloudCol, rainBlend * 0.82);
    this.cloudOpacityScale = lerp(0.32, 0.88, Math.max(dayCloudBlend, rainBlend * 0.85));

    // Visible sun: drawn far out along the sun direction from the viewer, facing them.
    // The disc is clipped at ground level, so it visibly sinks below the horizon at sunset
    // and climbs out of it at sunrise; the halo fades out through twilight.
    const vx = viewer ? viewer.x : playerX;
    const vy = viewer ? viewer.y : 40;
    const vz = viewer ? viewer.z : playerZ;
    const haloAlpha = smoothstep(-0.12, 0.01, sun.y) * (1 - rainBlend);
    this.sunMesh.visible = haloAlpha > 0.01 && rainBlend < 0.85;
    if (this.sunMesh.visible) {
      this.sunMesh.position.set(
        vx + sun.x * SUN_DISTANCE,
        vy + sun.y * SUN_DISTANCE,
        vz + sun.z * SUN_DISTANCE,
      );
      this.sunMesh.lookAt(vx, vy, vz);
      // Low sun: deep orange, larger-looking glow. High sun: warm white with a tighter halo.
      const high = smoothstep(0.02, 0.42, sun.y);
      this.sunDiscMat.color.copy(this.discLow).lerp(this.discHigh, high).multiplyScalar(lerp(1.15, 1.6, high));
      this.sunDiscMat.opacity = 1 - rainBlend;
      this.sunHaloMat.color.copy(this.haloLow).lerp(this.haloHigh, high).multiplyScalar(lerp(1.0, 0.55, high));
      this.sunHaloMat.opacity = haloAlpha;
      this.sunHalo.scale.setScalar(lerp(1.0, 0.7, high));
      this.sunMesh.scale.setScalar(lerp(1.18, 1.0, high));

      // Golden crepuscular sun shafts peak warmly at sunrise/sunset and stay subtle at high noon
      const goldenBand = smoothstep(-0.04, 0.08, sun.y) * (1 - smoothstep(0.18, 0.56, sun.y));
      const noonCorona = smoothstep(0.12, 0.45, sun.y) * 0.22;
      const shaftStrength = (goldenBand * 0.62 + noonCorona) * haloAlpha;
      this.sunShaftsMesh.visible = shaftStrength > 0.005;
      if (this.sunShaftsMesh.visible) {
        this.sunShaftsUniforms.uTime.value = animTime;
        this.sunShaftsUniforms.uIntensity.value = shaftStrength;
        this.sunShaftsUniforms.uColor.value.copy(this.haloLow).lerp(this.haloHigh, high);
        this.sunShaftsUniforms.uWarmColor.value.copy(this.tmpHor).lerp(this.discLow, 0.35);
        this.sunShaftsUniforms.uHorizonY.value = 0;
      }
    }

    hemiLight.color.copy(this.tmpHemiSky);
    hemiLight.groundColor.copy(this.tmpHemiGround);
    hemiLight.intensity = lerp(a.hemiIntensity, b.hemiIntensity, t) * (1 - rainBlend * 0.22);

    // Lit skyscraper windows: faint by day, warm and bright once the city lights come on
    const facadeGlow = lerp(0.16, 1.5, this.cityLightLevel);
    for (const mat of facadeMats) {
      mat.emissiveIntensity = facadeGlow;
    }
    bloomStrengthSetter(lerp(a.bloomStrength, b.bloomStrength, t) + rainBlend * 0.06);

    // Keep fallback 2D skyTexture warm if referenced anywhere else
    if (Math.abs(h - this.lastSkyHour) > 0.25 || Math.abs(rainBlend - this.lastRainBlend) > 0.15) {
      this.lastSkyHour = h;
      this.lastRainBlend = rainBlend;
      this.repaintSkyDome(starAlpha * (1 - rainBlend));
    }
  }

  private repaintSkyDome(starAlpha: number): void {
    const ctx = this.skyCtx;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, `#${this.tmpTop.getHexString()}`);
    grad.addColorStop(0.42, `#${this.tmpMid.getHexString()}`);
    grad.addColorStop(0.62, `#${this.tmpHor.getHexString()}`);
    grad.addColorStop(0.76, `#${this.tmpFog.getHexString()}`);
    grad.addColorStop(1.0, `#${this.tmpTop.getHexString()}`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    if (starAlpha > 0.05) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 120; i++) {
        const x = (i * 97) % 256;
        const y = (i * 43) % 108;
        ctx.globalAlpha = starAlpha * (0.25 + ((i * 13) % 10) * 0.07);
        ctx.fillRect(x, y, 1.5, 1.5);
      }
      ctx.globalAlpha = 1;
    }

    this.skyTexture.needsUpdate = true;
  }
}
