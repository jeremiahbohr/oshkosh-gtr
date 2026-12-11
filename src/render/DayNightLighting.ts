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
    keyIntensity: 0.62,
    hemiSky: new THREE.Color('#4f6d9e'),
    hemiGround: new THREE.Color('#1a2232'),
    hemiIntensity: 0.68,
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
    keyIntensity: 0.68,
    hemiSky: new THREE.Color('#5c7ba8'),
    hemiGround: new THREE.Color('#1d2738'),
    hemiIntensity: 0.74,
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
    keyIntensity: 0.62,
    hemiSky: new THREE.Color('#4f6d9e'),
    hemiGround: new THREE.Color('#1a2232'),
    hemiIntensity: 0.68,
    neonStrength: 1.15,
    bloomStrength: 0.28,
    starAlpha: 1.0,
  },
];

export function getTimePhaseLabel(timeOfDay: number): string {
  const h = ((timeOfDay % 24) + 24) % 24;
  if (h >= 5.5 && h < 8) return 'SUNRISE';
  if (h >= 8 && h < 16.5) return 'DAY';
  if (h >= 16.5 && h < 19.75) return 'SUNSET';
  return 'NIGHT';
}

export class DayNightLighting {
  readonly skyTexture: THREE.CanvasTexture;
  readonly sunMesh: THREE.Mesh;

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

  /** Current 0.2..1.15 scalar indicating how bright neon & headlights should glow. */
  neonStrength = 1.0;
  isNighttime = true;

  constructor(centerX: number, centerZ: number) {
    this.skyCanvas = document.createElement('canvas');
    this.skyCanvas.width = 256;
    this.skyCanvas.height = 256;
    this.skyCtx = this.skyCanvas.getContext('2d')!;
    this.skyTexture = new THREE.CanvasTexture(this.skyCanvas);
    this.skyTexture.colorSpace = THREE.SRGBColorSpace;

    // Realistic atmospheric luminous sun + soft corona glow (replaces striped outrun disc!)
    const sunCanvas = document.createElement('canvas');
    sunCanvas.width = 256;
    sunCanvas.height = 256;
    const sctx = sunCanvas.getContext('2d')!;
    const sgrad = sctx.createRadialGradient(128, 128, 8, 128, 128, 124);
    sgrad.addColorStop(0.0, 'rgba(255, 253, 240, 1.0)');
    sgrad.addColorStop(0.22, 'rgba(255, 240, 200, 0.95)');
    sgrad.addColorStop(0.45, 'rgba(255, 198, 130, 0.45)');
    sgrad.addColorStop(1.0, 'rgba(255, 150, 90, 0.0)');
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 256, 256);
    const sunTex = new THREE.CanvasTexture(sunCanvas);
    sunTex.colorSpace = THREE.SRGBColorSpace;

    this.sunMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(920, 920),
      new THREE.MeshBasicMaterial({
        map: sunTex,
        color: new THREE.Color('#ffffff').multiplyScalar(1.35),
        transparent: true,
        fog: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.sunMesh.position.set(centerX + 3600, 500, centerZ);
  }

  private readonly overcastSky = new THREE.Color('#475569');
  private readonly overcastFog = new THREE.Color('#334155');
  private lastRainBlend = -1;

  update(
    timeOfDay: number,
    playerX: number,
    playerZ: number,
    scene: THREE.Scene,
    keyLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    facadeMats: THREE.MeshStandardMaterial[],
    bloomStrengthSetter: (s: number) => void,
    rainBlend = 0,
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
      scene.background.copy(this.tmpMid);
    }

    // Update Celestial Sun Arc (rises East +X at 06:00, zenith at 12:00, sets West -X at 18:30; moon arc at night)
    const sunAngle = ((h - 6) / 12.5) * Math.PI; // 0 = East horizon, PI/2 = overhead, PI = West horizon
    const isDayArc = h >= 5.5 && h <= 19.5;
    const elev = isDayArc ? Math.sin(clamp(sunAngle, 0.08, Math.PI - 0.08)) : 0.65;
    const horiz = isDayArc ? Math.cos(clamp(sunAngle, 0.08, Math.PI - 0.08)) : 0.45;

    keyLight.color.copy(this.tmpKey);
    keyLight.intensity = lerp(a.keyIntensity, b.keyIntensity, t) * (1 - rainBlend * 0.52);
    keyLight.position.set(playerX + horiz * 420, 140 + elev * 380, playerZ - 160);
    keyLight.target.position.set(playerX, 0, playerZ);
    keyLight.target.updateMatrixWorld();

    // Position visible sun glow far out on the sky dome (dims cleanly behind storm clouds!)
    this.sunMesh.visible = isDayArc && rainBlend < 0.75;
    if (this.sunMesh.visible) {
      (this.sunMesh.material as THREE.MeshBasicMaterial).opacity = 1 - rainBlend;
      this.sunMesh.position.set(
        playerX + horiz * 3400,
        Math.max(120, elev * 2200),
        playerZ - 420,
      );
      this.sunMesh.lookAt(playerX, 120, playerZ);
    }

    hemiLight.color.copy(this.tmpHemiSky);
    hemiLight.groundColor.copy(this.tmpHemiGround);
    hemiLight.intensity = lerp(a.hemiIntensity, b.hemiIntensity, t) * (1 - rainBlend * 0.22);

    // Modulate lit skyscraper windows & neon bloom
    for (const mat of facadeMats) {
      mat.emissiveIntensity = this.neonStrength * 0.92;
    }
    bloomStrengthSetter(lerp(a.bloomStrength, b.bloomStrength, t) + rainBlend * 0.06);

    // Repaint procedural sky dome gradient whenever clock or weather shifts noticeably
    if (Math.abs(h - this.lastSkyHour) > 0.04 || Math.abs(rainBlend - this.lastRainBlend) > 0.05) {
      this.lastSkyHour = h;
      this.lastRainBlend = rainBlend;
      this.repaintSkyDome(lerp(a.starAlpha, b.starAlpha, t) * (1 - rainBlend));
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
