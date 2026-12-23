/**
 * WetAsphaltShader — World-space PBR macro-variation, dynamic rainstorm puddles,
 * animated concentric raindrop splash ripples, and winter snow-drift patches for city streets.
 *
 * Hooks directly into `MeshStandardMaterial.onBeforeCompile` so roads retain full Three.js
 * SunLight CSM shadows, SpotLight headlights, PointLight police sirens, Dynamic PMREM IBL,
 * and FogExp2 while breaking up texture tiling and transforming streets during storms.
 */

import * as THREE from 'three';

export interface WetAsphaltUniforms {
  uTime: { value: number };
  uRainBlend: { value: number };
  uSnowBlend: { value: number };
}

export function createWetAsphaltUniforms(): WetAsphaltUniforms {
  return {
    uTime: { value: 0 },
    uRainBlend: { value: 0 },
    uSnowBlend: { value: 0 },
  };
}

export function applyWetAsphaltShader(
  material: THREE.MeshStandardMaterial,
  uniforms: WetAsphaltUniforms,
): void {
  material.customProgramCacheKey = () => 'oshkosh-wet-asphalt-v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWetTime = uniforms.uTime;
    shader.uniforms.uRainBlend = uniforms.uRainBlend;
    shader.uniforms.uSnowBlend = uniforms.uSnowBlend;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vWetWorldXZ;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 wetWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  wetWp = instanceMatrix * wetWp;
#endif
wetWp = modelMatrix * wetWp;
vWetWorldXZ = wetWp.xz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWetTime;
uniform float uRainBlend;
uniform float uSnowBlend;
varying vec2 vWetWorldXZ;

float wetHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float wetNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = wetHash21(i);
  float b = wetHash21(i + vec2(1.0, 0.0));
  float c = wetHash21(i + vec2(0.0, 1.0));
  float d = wetHash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float wetFbm(vec2 p) {
  float v = 0.0;
  v += 0.55 * wetNoise(p);
  v += 0.30 * wetNoise(p * 2.13 + vec2(17.1, 9.4));
  v += 0.15 * wetNoise(p * 4.41 + vec2(3.7, 28.6));
  return v;
}

vec2 wetRainRippleGrad(vec2 uv, float t) {
  vec2 grad = vec2(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 0.16 : 0.27;
    vec2 p = uv * scale + float(layer) * vec2(13.7, 29.3);
    vec2 cell = floor(p);
    vec2 local = fract(p) - 0.5;
    float seed = wetHash21(cell);
    vec2 offset = (vec2(wetHash21(cell + 1.7), wetHash21(cell + 4.3)) - 0.5) * 0.42;
    vec2 d = local - offset;
    float dist = length(d);
    float life = fract(t * 1.45 + seed);
    float radius = life * 0.44;
    float ring = exp(-abs(dist - radius) * 34.0) * (1.0 - life) * smoothstep(0.01, 0.08, life);
    float wave = cos((dist - radius) * 68.0) * ring;
    grad += normalize(d + vec2(1e-4)) * wave;
  }
  return grad;
}`,
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
float macroAsphalt = wetFbm(vWetWorldXZ * 0.0065);
float microPatch = wetNoise(vWetWorldXZ * 0.032);
// Break up uniform road tiling with subtle weathered asphalt patches
diffuseColor.rgb *= mix(0.86, 1.11, macroAsphalt * 0.7 + microPatch * 0.3);

float wetAmount = clamp(uRainBlend - uSnowBlend, 0.0, 1.0);
float vWetPuddle = 0.0;
if (wetAmount > 0.01) {
  float puddleField = wetFbm(vWetWorldXZ * 0.0125 + vec2(4.2, -7.8));
  float threshold = mix(0.74, 0.43, wetAmount);
  vWetPuddle = smoothstep(threshold - 0.09, threshold + 0.09, puddleField) * wetAmount;
  // Wet porous tarmac darkens naturally; deep puddles darken further for crisp reflections
  diffuseColor.rgb *= mix(1.0, 0.58, wetAmount * 0.72 + vWetPuddle * 0.28);
}
if (uSnowBlend > 0.01) {
  float snowDrift = smoothstep(0.46, 0.74, macroAsphalt) * uSnowBlend;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.91, 0.97), snowDrift * 0.65);
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor * mix(0.9, 1.08, wetNoise(vWetWorldXZ * 0.025)), 0.04, 1.0);
if (wetAmount > 0.01) {
  // Damp aggregate drops to ~0.30 roughness; pooled water puddles become mirror-smooth ~0.045!
  float dampRough = mix(roughnessFactor, 0.30, wetAmount * 0.85);
  roughnessFactor = mix(dampRough, 0.045, vWetPuddle);
}`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
if (vWetPuddle > 0.05) {
  // Standing water flattens aggregate micro-bumps and adds live concentric raindrop ripples!
  vec3 upView = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  vec2 rip = wetRainRippleGrad(vWetWorldXZ, uWetTime) * (0.14 * wetAmount * vWetPuddle);
  vec3 ripWorld = normalize(vec3(-rip.x, 1.0, -rip.y));
  vec3 puddleViewN = normalize((viewMatrix * vec4(ripWorld, 0.0)).xyz);
  normal = normalize(mix(normal, mix(upView, puddleViewN, 0.85), vWetPuddle * 0.92));
}`,
      );
  };
  material.needsUpdate = true;
}
