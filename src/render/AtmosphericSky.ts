/**
 * AtmosphericSky — Physically inspired Rayleigh + Henyey-Greenstein Mie sky dome shader.
 *
 * Replaces the 256×256 flat canvas sky gradient with a full-resolution per-pixel GPU sky:
 * - Anisotropic Mie solar aureole & horizon golden-hour scatter around live 3D `uSunDir`
 * - Procedural drifting FBM high-altitude cirrus/cumulus cloud veil lit by sun elevation
 * - Crisp 3D twinkling starfield + subtle lunar disc & moonshine halo at night
 * - Seamless horizon aerial-perspective fog blend into `scene.fog`
 */

import * as THREE from 'three';

export interface AtmosphericSkyUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uSunDir: THREE.IUniform<THREE.Vector3>;
  uMoonDir: THREE.IUniform<THREE.Vector3>;
  uSkyTop: THREE.IUniform<THREE.Color>;
  uSkyMid: THREE.IUniform<THREE.Color>;
  uSkyHorizon: THREE.IUniform<THREE.Color>;
  uFogColor: THREE.IUniform<THREE.Color>;
  uSunColor: THREE.IUniform<THREE.Color>;
  uStarAlpha: THREE.IUniform<number>;
  uRainBlend: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
}

export function createAtmosphericSkyMaterial(): {
  material: THREE.ShaderMaterial;
  uniforms: AtmosphericSkyUniforms;
} {
  const uniforms: AtmosphericSkyUniforms = {
    uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4).normalize() },
    uMoonDir: { value: new THREE.Vector3(-0.38, 0.82, 0.43).normalize() },
    uSkyTop: { value: new THREE.Color('#0b72c9') },
    uSkyMid: { value: new THREE.Color('#4ba8ed') },
    uSkyHorizon: { value: new THREE.Color('#d2ecfc') },
    uFogColor: { value: new THREE.Color('#c2e0f4') },
    uSunColor: { value: new THREE.Color('#fffdf5') },
    uStarAlpha: { value: 0 },
    uRainBlend: { value: 0 },
    uTime: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform vec3 uSkyTop;
      uniform vec3 uSkyMid;
      uniform vec3 uSkyHorizon;
      uniform vec3 uFogColor;
      uniform vec3 uSunColor;
      uniform float uStarAlpha;
      uniform float uRainBlend;
      uniform float uTime;

      varying vec3 vWorldDir;

      float skyHash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }

      float skyHash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float skyNoise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(skyHash21(i), skyHash21(i + vec2(1.0, 0.0)), f.x),
          mix(skyHash21(i + vec2(0.0, 1.0)), skyHash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float skyCloudFbm(vec2 p) {
        float s = 0.0;
        s += 0.52 * skyNoise2(p);
        s += 0.28 * skyNoise2(p * 2.07 + vec2(11.3, 5.7));
        s += 0.13 * skyNoise2(p * 4.21 + vec2(3.1, 19.4));
        s += 0.07 * skyNoise2(p * 8.35);
        return s;
      }

      // Henyey-Greenstein phase function for forward Mie scattering around the sun
      float hgPhase(float cosTheta, float g) {
        float g2 = g * g;
        return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.001, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = dir.y;

        // 1. Rayleigh atmospheric dome gradient with physical optical-depth horizon curve
        float upperT = clamp(elev, 0.0, 1.0);
        float rayleighMid = pow(upperT, 0.42);
        float rayleighTop = pow(upperT, 0.88);
        vec3 col = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.55, rayleighMid));
        col = mix(col, uSkyTop, smoothstep(0.18, 0.96, rayleighTop));

        // 2. Anisotropic Mie forward solar scattering & golden-hour horizon band
        vec3 sunDir = normalize(uSunDir);
        float cosSun = dot(dir, sunDir);
        float sunVis = smoothstep(-0.14, 0.08, sunDir.y) * (1.0 - uRainBlend * 0.85);

        if (sunVis > 0.005) {
          float lowSun = 1.0 - smoothstep(0.0, 0.55, max(0.0, sunDir.y));
          // Wide warm golden/coral horizon scattering arc toward the sun azimuth
          float horizonBand = exp(-abs(elev) * mix(7.5, 4.2, lowSun));
          float azGlow = pow(max(0.0, cosSun * 0.5 + 0.5), mix(4.0, 2.2, lowSun));
          col += uSunColor * horizonBand * azGlow * sunVis * mix(0.18, 0.58, lowSun);

          // Tighter forward Mie solar aureole
          float mie = hgPhase(cosSun, 0.78);
          col += uSunColor * min(mie, 2.4) * 0.16 * sunVis;
        }

        // 3. High-altitude drifting cirrus / storm cloud layer projected onto sky dome
        if (elev > 0.015) {
          vec2 skyUv = dir.xz / (elev + 0.19);
          vec2 drift = vec2(uTime * 0.0075, uTime * 0.0032);
          float n1 = skyCloudFbm(skyUv * 0.85 + drift);
          float n2 = skyCloudFbm(skyUv * 1.85 - drift * 0.6 + vec2(4.2, 8.7));
          float cloudDensity = n1 * 0.72 + n2 * 0.28;

          float coverage = mix(0.54, 0.26, uRainBlend);
          float softness = mix(0.28, 0.36, uRainBlend);
          float cloudMask = smoothstep(coverage, coverage + softness, cloudDensity);
          // Fade clouds smoothly near horizon haze so distant skyline stays clean
          cloudMask *= smoothstep(0.015, 0.18, elev);

          float dayLit = smoothstep(-0.08, 0.22, sunDir.y);
          float sunsetTint = smoothstep(-0.1, 0.04, sunDir.y) * (1.0 - smoothstep(0.08, 0.42, sunDir.y));
          vec3 dayCloud = mix(vec3(0.92, 0.95, 0.99), uSunColor * 1.08, sunsetTint * 0.75);
          vec3 nightCloud = mix(uSkyMid * 1.35, vec3(0.12, 0.17, 0.28), 0.5);
          vec3 stormCloud = mix(vec3(0.28, 0.34, 0.42), vec3(0.08, 0.11, 0.18), 1.0 - dayLit);

          vec3 cloudCol = mix(nightCloud, dayCloud, dayLit);
          cloudCol = mix(cloudCol, stormCloud, uRainBlend * 0.85);
          // Subtle silver-lining near the sun
          float silver = pow(max(0.0, cosSun), 6.0) * sunVis * 0.35;
          cloudCol += uSunColor * silver;

          col = mix(col, cloudCol, cloudMask * mix(0.42, 0.82, uRainBlend));
        }

        // 4. Crisp 3D night starfield & moonlit disc (zero pixelated 2D canvas blocks!)
        float starVis = uStarAlpha * (1.0 - uRainBlend * 0.95) * smoothstep(0.03, 0.26, elev);
        if (starVis > 0.01) {
          vec3 starCell = floor(dir * 290.0);
          vec3 starLocal = fract(dir * 290.0) - 0.5;
          float h = skyHash31(starCell);
          if (h > 0.986) {
            float dist = length(starLocal);
            float twinkle = 0.72 + 0.28 * sin(uTime * (2.2 + fract(h * 91.7) * 3.5) + h * 120.0);
            float spark = smoothstep(0.26, 0.03, dist) * twinkle;
            vec3 starTint = mix(vec3(0.82, 0.90, 1.0), vec3(1.0, 0.94, 0.84), fract(h * 53.1));
            col += starTint * spark * starVis * 1.15;
          }

          // Crisp lunar disc & soft moon halo high in the night sky
          vec3 moonDir = normalize(uMoonDir);
          float cosMoon = dot(dir, moonDir);
          float moonDisc = smoothstep(0.99945, 0.99968, cosMoon);
          float moonHalo = pow(max(0.0, cosMoon), 64.0) * 0.22 + pow(max(0.0, cosMoon), 10.0) * 0.04;
          col += vec3(0.84, 0.91, 1.0) * (moonDisc * 1.35 + moonHalo) * starVis;
        }

        // 5. Seamless lower horizon & nadir aerial-perspective blend into scene fog
        float fogBelt = 1.0 - smoothstep(-0.04, 0.085, elev);
        col = mix(col, uFogColor, fogBelt);

        gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
      }
    `,
  });

  return { material, uniforms };
}
