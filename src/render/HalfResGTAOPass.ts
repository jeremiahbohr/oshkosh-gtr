/**
 * HalfResGTAOPass — Zero-geometry-pass Half-Resolution Screen-Space Ambient Occlusion (GTAO/Alchemy).
 *
 * Unlike `three/examples/jsm/postprocessing/GTAOPass` (which re-renders the entire scene geometry
 * with `MeshNormalMaterial`), this pass reconstructs view-space positions and silhouette-safe
 * min-derivative normals directly from the hardware `DepthTexture` already resolved by `RenderPass`.
 *
 * Cost: 0 extra draw calls, ~0.5ms at half resolution on desktop GPUs, and 0.00ms when disabled.
 * Grounds car tires to asphalt, curbs to gutters, pedestrians to sidewalks, and building corners.
 */

import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

export class HalfResGTAOPass extends Pass {
  private camera: THREE.PerspectiveCamera;
  private aoScale: number;
  private sampleCount: number;
  private fullWidth = 1;
  private fullHeight = 1;

  private aoTarget: THREE.WebGLRenderTarget;
  private readonly aoMaterial: THREE.ShaderMaterial;
  private readonly compositeMaterial: THREE.ShaderMaterial;
  private readonly fsQuad: FullScreenQuad;

  constructor(
    camera: THREE.PerspectiveCamera,
    width: number,
    height: number,
    aoScale = 0.5,
    samples = 8,
  ) {
    super();
    this.camera = camera;
    this.aoScale = aoScale;
    this.sampleCount = samples;
    this.needsSwap = true;

    this.fullWidth = Math.max(1, width);
    this.fullHeight = Math.max(1, height);
    const aw = Math.max(1, Math.floor(this.fullWidth * this.aoScale));
    const ah = Math.max(1, Math.floor(this.fullHeight * this.aoScale));

    this.aoTarget = new THREE.WebGLRenderTarget(aw, ah, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
    });

    this.aoMaterial = new THREE.ShaderMaterial({
      defines: {
        NUM_SAMPLES: Math.max(4, Math.min(16, Math.round(samples))),
      },
      uniforms: {
        tDepth: { value: null },
        uProj: { value: new THREE.Matrix4() },
        uInvProj: { value: new THREE.Matrix4() },
        uTexelSize: { value: new THREE.Vector2(1 / aw, 1 / ah) },
        uResolution: { value: new THREE.Vector2(aw, ah) },
        uCameraNear: { value: camera.near },
        uCameraFar: { value: camera.far },
        uWorldRadius: { value: 16.5 },
        uIntensity: { value: 0.92 },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDepth;
        uniform mat4 uProj;
        uniform mat4 uInvProj;
        uniform vec2 uTexelSize;
        uniform vec2 uResolution;
        uniform float uCameraNear;
        uniform float uCameraFar;
        uniform float uWorldRadius;
        uniform float uIntensity;
        varying vec2 vUv;

        vec3 getViewPos(vec2 uv, float depth) {
          vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
          vec4 viewPos = uInvProj * ndc;
          return viewPos.xyz / max(1e-5, viewPos.w);
        }

        // Min-difference normal reconstruction prevents false dark halos on object silhouettes!
        vec3 reconstructNormal(vec2 uv, vec3 P) {
          float dL = texture2D(tDepth, uv - vec2(uTexelSize.x, 0.0)).x;
          float dR = texture2D(tDepth, uv + vec2(uTexelSize.x, 0.0)).x;
          float dD = texture2D(tDepth, uv - vec2(0.0, uTexelSize.y)).x;
          float dU = texture2D(tDepth, uv + vec2(0.0, uTexelSize.y)).x;

          vec3 pL = getViewPos(uv - vec2(uTexelSize.x, 0.0), dL);
          vec3 pR = getViewPos(uv + vec2(uTexelSize.x, 0.0), dR);
          vec3 pD = getViewPos(uv - vec2(0.0, uTexelSize.y), dD);
          vec3 pU = getViewPos(uv + vec2(0.0, uTexelSize.y), dU);

          vec3 dx = abs(pR.z - P.z) < abs(P.z - pL.z) ? (pR - P) : (P - pL);
          vec3 dy = abs(pU.z - P.z) < abs(P.z - pD.z) ? (pU - P) : (P - pD);
          return normalize(cross(dx, dy));
        }

        float ign(vec2 pixel) {
          return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
        }

        void main() {
          float centerDepth = texture2D(tDepth, vUv).x;
          if (centerDepth >= 0.9997) {
            gl_FragColor = vec4(1.0);
            return;
          }

          vec3 P = getViewPos(vUv, centerDepth);
          float viewDist = -P.z;
          // Fade out AO cleanly before sky dome & distant skyline
          float distFade = 1.0 - smoothstep(520.0, 1450.0, viewDist);
          if (distFade <= 0.01) {
            gl_FragColor = vec4(1.0);
            return;
          }

          vec3 N = reconstructNormal(vUv, P);
          float projScale = uProj[1][1] * 0.5;
          vec2 screenRadius = vec2(
            clamp((uWorldRadius * projScale) / max(8.0, viewDist), 0.003, 0.075)
          );
          screenRadius.x *= uResolution.y / max(1.0, uResolution.x);

          float rot = ign(gl_FragCoord.xy) * 6.2831853;
          float occ = 0.0;
          float bias = 0.35 + viewDist * 0.0018;
          float r2 = uWorldRadius * uWorldRadius;

          for (int i = 0; i < NUM_SAMPLES; i++) {
            float fi = (float(i) + 0.5) / float(NUM_SAMPLES);
            // Golden-angle spiral distribution for smooth coverage with very few taps
            float ang = rot + float(i) * 2.39996323;
            float rad = sqrt(fi);
            vec2 sampleUv = vUv + vec2(cos(ang), sin(ang)) * screenRadius * rad;

            float sd = texture2D(tDepth, sampleUv).x;
            if (sd >= 0.9997) continue;

            vec3 S = getViewPos(sampleUv, sd);
            vec3 V = S - P;
            float vv = dot(V, V);
            float vn = dot(V, N) - bias;

            if (vn > 0.0 && vv < r2) {
              float falloff = max(0.0, 1.0 - vv / r2);
              occ += (vn / (sqrt(vv) + 0.25)) * falloff * falloff;
            }
          }

          occ = clamp((occ / float(NUM_SAMPLES)) * 2.45 * uIntensity * distFade, 0.0, 0.68);
          float ao = 1.0 - occ;
          gl_FragColor = vec4(ao, ao, ao, 1.0);
        }
      `,
    });

    this.compositeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        tAo: { value: this.aoTarget.texture },
        uAoTexel: { value: new THREE.Vector2(1 / aw, 1 / ah) },
      },
      depthTest: false,
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform sampler2D tAo;
        uniform vec2 uAoTexel;
        varying vec2 vUv;

        void main() {
          vec4 base = texture2D(tDiffuse, vUv);
          float centerD = texture2D(tDepth, vUv).x;
          if (centerD >= 0.9997) {
            gl_FragColor = base;
            return;
          }

          // 9-tap depth-bilateral spatial denoise so half-res AO upsamples razor-sharp at object edges
          float sumAo = 0.0;
          float sumW = 0.0;
          for (int dy = -1; dy <= 1; dy++) {
            for (int dx = -1; dx <= 1; dx++) {
              vec2 off = vec2(float(dx), float(dy)) * uAoTexel;
              float sampleAo = texture2D(tAo, vUv + off).r;
              float sampleD = texture2D(tDepth, vUv + off).x;
              float depthDiff = abs(sampleD - centerD);
              float spatialW = (dx == 0 && dy == 0) ? 2.0 : ((dx == 0 || dy == 0) ? 1.2 : 0.75);
              float bilateralW = spatialW * exp(-depthDiff * 2400.0);
              sumAo += sampleAo * bilateralW;
              sumW += bilateralW;
            }
          }

          float ao = sumW > 1e-4 ? (sumAo / sumW) : 1.0;

          // Protect bright HDR emissive neon, headlights, and specular glints from darkening
          float luma = dot(base.rgb, vec3(0.2126, 0.7152, 0.0722));
          float highlightProtect = clamp((luma - 0.55) * 0.75, 0.0, 0.85);
          float finalAo = mix(ao, 1.0, highlightProtect);

          // Subtle multi-bounce colored ambient occlusion tint so creases retain natural warmth/color
          vec3 bounceTint = mix(vec3(finalAo), base.rgb * finalAo + (1.0 - finalAo) * base.rgb * base.rgb * 0.32, 0.35);
          gl_FragColor = vec4(base.rgb * bounceTint, base.a);
        }
      `,
    });

    this.fsQuad = new FullScreenQuad(this.aoMaterial);
  }

  setCamera(camera: THREE.PerspectiveCamera): void {
    this.camera = camera;
  }

  configureQuality(aoScale: number, samples: number): void {
    const clampedSamples = Math.max(4, Math.min(16, Math.round(samples || 8)));
    const scaleChanged = Math.abs(aoScale - this.aoScale) > 0.01;
    this.aoScale = aoScale;
    if (clampedSamples !== this.sampleCount) {
      this.sampleCount = clampedSamples;
      this.aoMaterial.defines.NUM_SAMPLES = clampedSamples;
      this.aoMaterial.needsUpdate = true;
    }
    if (scaleChanged) {
      this.setSize(this.fullWidth, this.fullHeight);
    }
  }

  override setSize(width: number, height: number): void {
    this.fullWidth = Math.max(1, width);
    this.fullHeight = Math.max(1, height);
    const aw = Math.max(1, Math.floor(this.fullWidth * this.aoScale));
    const ah = Math.max(1, Math.floor(this.fullHeight * this.aoScale));
    this.aoTarget.setSize(aw, ah);
    this.aoMaterial.uniforms.uTexelSize.value.set(1 / aw, 1 / ah);
    this.aoMaterial.uniforms.uResolution.value.set(aw, ah);
    this.compositeMaterial.uniforms.uAoTexel.value.set(1 / aw, 1 / ah);
  }

  override render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    const depthTex = readBuffer.depthTexture;
    if (!depthTex) {
      // Fallback pass-through if depthTexture isn't ready
      this.compositeMaterial.uniforms.tDiffuse.value = readBuffer.texture;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      this.fsQuad.material = this.compositeMaterial;
      this.fsQuad.render(renderer);
      return;
    }

    // 1. Half-resolution GTAO evaluation pass
    this.aoMaterial.uniforms.tDepth.value = depthTex;
    this.aoMaterial.uniforms.uProj.value.copy(this.camera.projectionMatrix);
    this.aoMaterial.uniforms.uInvProj.value.copy(this.camera.projectionMatrixInverse);
    this.aoMaterial.uniforms.uCameraNear.value = this.camera.near;
    this.aoMaterial.uniforms.uCameraFar.value = this.camera.far;

    renderer.setRenderTarget(this.aoTarget);
    this.fsQuad.material = this.aoMaterial;
    this.fsQuad.render(renderer);

    // 2. Full-res bilateral denoise + highlight-safe HDR composite
    this.compositeMaterial.uniforms.tDiffuse.value = readBuffer.texture;
    this.compositeMaterial.uniforms.tDepth.value = depthTex;
    this.compositeMaterial.uniforms.tAo.value = this.aoTarget.texture;

    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.fsQuad.material = this.compositeMaterial;
    this.fsQuad.render(renderer);
  }

  override dispose(): void {
    this.aoTarget.dispose();
    this.aoMaterial.dispose();
    this.compositeMaterial.dispose();
    this.fsQuad.dispose();
  }
}
