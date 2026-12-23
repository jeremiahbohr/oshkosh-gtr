/**
 * DynamicEnvironment — Real-time throttled 24-hour & weather PMREM IBL reflection generator.
 *
 * Replaces the single static startup twilight environment map with a live, zero-jank probe scene
 * that tracks exact sun azimuth/elevation, golden-hour horizon scatter, storm overcast clouds,
 * and warm midnight city window/neon bounce.
 *
 * Because all generated PMREM targets share identical CubeUV dimensions & HalfFloat format,
 * swapping `scene.environment` triggers ZERO shader recompilations and costs ~0.00ms/frame
 * (re-baked only when game clock or rain blend shifts past a configurable threshold).
 */

import * as THREE from 'three';
import { clamp, lerp } from '../shared/math';

export interface EnvironmentProbeState {
  hour: number;
  sunDir: THREE.Vector3;
  skyTop: THREE.Color;
  skyMid: THREE.Color;
  skyHorizon: THREE.Color;
  groundBounce: THREE.Color;
  sunColor: THREE.Color;
  cityLightLevel: number;
  rainBlend: number;
}

export class DynamicEnvironment {
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly probeScene = new THREE.Scene();
  private readonly domeCanvas: HTMLCanvasElement;
  private readonly domeCtx: CanvasRenderingContext2D;
  private readonly domeTex: THREE.CanvasTexture;

  private readonly sunLobe: THREE.Mesh;
  private readonly sunLobeMat: THREE.MeshBasicMaterial;
  private readonly horizonGlowA: THREE.Mesh;
  private readonly horizonGlowAMat: THREE.MeshBasicMaterial;
  private readonly horizonGlowB: THREE.Mesh;
  private readonly horizonGlowBMat: THREE.MeshBasicMaterial;
  private readonly neonAccentA: THREE.Mesh;
  private readonly neonAccentAMat: THREE.MeshBasicMaterial;
  private readonly neonAccentB: THREE.Mesh;
  private readonly neonAccentBMat: THREE.MeshBasicMaterial;

  private currentTarget: THREE.WebGLRenderTarget | null = null;
  private lastBakedHour = -999;
  private lastBakedRain = -999;

  private readonly tmpZenith = new THREE.Color();
  private readonly tmpMid = new THREE.Color();
  private readonly tmpHorizon = new THREE.Color();
  private readonly tmpGround = new THREE.Color();
  private readonly tmpNadir = new THREE.Color();

  constructor(renderer: THREE.WebGLRenderer) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.pmrem.compileEquirectangularShader();

    this.domeCanvas = document.createElement('canvas');
    this.domeCanvas.width = 128;
    this.domeCanvas.height = 64;
    this.domeCtx = this.domeCanvas.getContext('2d')!;
    this.domeTex = new THREE.CanvasTexture(this.domeCanvas);
    this.domeTex.colorSpace = THREE.SRGBColorSpace;

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(50, 24, 16),
      new THREE.MeshBasicMaterial({ map: this.domeTex, side: THREE.BackSide }),
    );
    this.probeScene.add(dome);

    // Primary directional sun / moon specular highlight lobe (gives car paint crisp realistic speculars)
    this.sunLobeMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.sunLobe = new THREE.Mesh(new THREE.CircleGeometry(9.5, 16), this.sunLobeMat);
    this.probeScene.add(this.sunLobe);

    // Opposite-sky soft bounce card so shadowed metallic sides still catch realistic sky fill
    this.horizonGlowAMat = new THREE.MeshBasicMaterial({ color: '#93c5fd' });
    this.horizonGlowA = new THREE.Mesh(new THREE.PlaneGeometry(46, 15), this.horizonGlowAMat);
    this.probeScene.add(this.horizonGlowA);

    // Warm urban horizon & storefront light bounce strip
    this.horizonGlowBMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    this.horizonGlowB = new THREE.Mesh(new THREE.PlaneGeometry(52, 8), this.horizonGlowBMat);
    this.horizonGlowB.position.set(-18, 3.5, -38);
    this.horizonGlowB.lookAt(0, 0, 0);
    this.probeScene.add(this.horizonGlowB);

    // Subtle night-only neon horizon accents so wet streets & clearcoat catch realistic city reflections after dusk
    this.neonAccentAMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    this.neonAccentA = new THREE.Mesh(new THREE.PlaneGeometry(26, 4.5), this.neonAccentAMat);
    this.neonAccentA.position.set(32, 3, 28);
    this.neonAccentA.lookAt(0, 0, 0);

    this.neonAccentBMat = new THREE.MeshBasicMaterial({ color: '#fb7185' });
    this.neonAccentB = new THREE.Mesh(new THREE.PlaneGeometry(22, 4.0), this.neonAccentBMat);
    this.neonAccentB.position.set(-35, 3, 22);
    this.neonAccentB.lookAt(0, 0, 0);

    this.probeScene.add(this.neonAccentA, this.neonAccentB);
  }

  /**
   * Re-bakes `scene.environment` only when time-of-day or storm intensity moved past threshold.
   */
  update(
    scene: THREE.Scene,
    state: EnvironmentProbeState,
    minHourDelta = 0.1,
  ): void {
    let hourDiff = Math.abs(state.hour - this.lastBakedHour);
    if (hourDiff > 12) hourDiff = 24 - hourDiff;
    const rainDiff = Math.abs(state.rainBlend - this.lastBakedRain);

    if (this.currentTarget && hourDiff < minHourDelta && rainDiff < 0.06) {
      return;
    }

    this.lastBakedHour = state.hour;
    this.lastBakedRain = state.rainBlend;

    // 1. Paint physically-matched zenith -> horizon -> urban ground gradient
    this.tmpZenith.copy(state.skyTop);
    this.tmpMid.copy(state.skyMid);
    this.tmpHorizon.copy(state.skyHorizon);
    this.tmpGround.copy(state.groundBounce).multiplyScalar(0.82);
    this.tmpNadir.copy(state.groundBounce).multiplyScalar(0.36);

    const ctx = this.domeCtx;
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0.0, `#${this.tmpZenith.getHexString()}`);
    grad.addColorStop(0.34, `#${this.tmpMid.getHexString()}`);
    grad.addColorStop(0.49, `#${this.tmpHorizon.getHexString()}`);
    grad.addColorStop(0.54, `#${this.tmpGround.getHexString()}`);
    grad.addColorStop(1.0, `#${this.tmpNadir.getHexString()}`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 64);

    // Subtle soft cloud bands in reflection probe during daytime/overcast so car hoods reflect real cloud structure
    const dayVis = clamp((state.sunDir.y + 0.12) * 3.2, 0, 1);
    if (dayVis > 0.05) {
      ctx.fillStyle = state.rainBlend > 0.35 ? 'rgba(148,163,184,0.22)' : 'rgba(255,255,255,0.18)';
      ctx.fillRect(10, 14, 38, 5);
      ctx.fillRect(66, 18, 46, 4);
      ctx.fillRect(34, 23, 30, 3.5);
    }
    this.domeTex.needsUpdate = true;

    // 2. Position live solar / lunar specular lobe along true celestial vector
    const sunUp = clamp((state.sunDir.y + 0.08) / 0.22, 0, 1);
    const overcastAtten = 1 - state.rainBlend * 0.78;
    if (sunUp > 0.02) {
      const elevY = Math.max(0.14, state.sunDir.y);
      this.sunLobe.position
        .set(state.sunDir.x, elevY, state.sunDir.z)
        .normalize()
        .multiplyScalar(44);
      this.sunLobe.lookAt(0, 0, 0);
      const sunHdr = lerp(1.3, 3.2, sunUp) * overcastAtten;
      this.sunLobeMat.color.copy(state.sunColor).multiplyScalar(sunHdr);
      this.sunLobe.scale.setScalar(lerp(1.45, 0.88, clamp(state.sunDir.y, 0, 1)));
    } else {
      // Crisp cool moonlight highlight on night car roofs & water
      this.sunLobe.position.set(-0.38, 0.82, 0.43).normalize().multiplyScalar(44);
      this.sunLobe.lookAt(0, 0, 0);
      this.sunLobeMat.color.set('#b9d5ff').multiplyScalar(0.85 * overcastAtten);
      this.sunLobe.scale.setScalar(0.62);
    }

    // 3. Opposite-hemisphere sky fill & warm night city storefront bounce
    this.horizonGlowA.position
      .set(-state.sunDir.x, 0.42, -state.sunDir.z)
      .normalize()
      .multiplyScalar(42);
    this.horizonGlowA.lookAt(0, 0, 0);
    this.horizonGlowAMat.color
      .copy(state.skyMid)
      .lerp(state.skyHorizon, 0.45)
      .multiplyScalar(lerp(0.65, 1.35, dayVis));

    const nightGlow = state.cityLightLevel;
    this.horizonGlowBMat.color
      .set('#ffcf7d')
      .multiplyScalar(lerp(0.32, 1.45, nightGlow));

    this.neonAccentA.visible = nightGlow > 0.12;
    this.neonAccentB.visible = nightGlow > 0.12;
    if (nightGlow > 0.12) {
      const wetBoost = 1 + state.rainBlend * 0.45;
      this.neonAccentAMat.color.set('#38bdf8').multiplyScalar(nightGlow * 1.15 * wetBoost);
      this.neonAccentBMat.color.set('#fb7185').multiplyScalar(nightGlow * 0.95 * wetBoost);
    }

    const prev = this.currentTarget;
    this.currentTarget = this.pmrem.fromScene(this.probeScene, 0.035);
    scene.environment = this.currentTarget.texture;
    prev?.dispose();
  }

  dispose(): void {
    this.currentTarget?.dispose();
    this.currentTarget = null;
    this.domeTex.dispose();
    this.pmrem.dispose();
  }
}
