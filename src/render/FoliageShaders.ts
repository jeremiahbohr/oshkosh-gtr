/**
 * FoliageShaders — Zero-CPU GPU vertex wind sway & storm gust animation for trees and palm fronds.
 *
 * Works seamlessly on both regular `THREE.Mesh` canopies/leaf-cards and `THREE.InstancedMesh`
 * greenbelt forests while preserving full `SunLight` Cascaded Shadow Maps and PBR shading.
 */

import * as THREE from 'three';

export interface FoliageWindUniforms {
  uTime: { value: number };
  uStrength: { value: number };
}

export const SHARED_FOLIAGE_WIND: FoliageWindUniforms = {
  uTime: { value: 0 },
  uStrength: { value: 1.0 },
};

export function applyFoliageWindShader(
  material: THREE.MeshStandardMaterial,
  amplitude = 1.15,
  isPalmFrond = false,
): THREE.MeshStandardMaterial {
  const keyTag = isPalmFrond ? `frond-${amplitude.toFixed(2)}` : `canopy-${amplitude.toFixed(2)}`;
  material.customProgramCacheKey = () => `oshkosh-foliage-wind-v1-${keyTag}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = SHARED_FOLIAGE_WIND.uTime;
    shader.uniforms.uWindStrength = SHARED_FOLIAGE_WIND.uStrength;
    shader.uniforms.uWindAmp = { value: amplitude };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uWindTime;
uniform float uWindStrength;
uniform float uWindAmp;`,
      )
      .replace(
        '#include <begin_vertex>',
        isPalmFrond
          ? `#include <begin_vertex>
if (uWindStrength > 0.01) {
  vec4 fwWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    fwWorld = instanceMatrix * fwWorld;
  #endif
  fwWorld = modelMatrix * fwWorld;
  float tipFactor = clamp(length(transformed.xz) / 14.0, 0.0, 1.6);
  float phase = fwWorld.x * 0.035 + fwWorld.z * 0.041;
  float flutter = sin(uWindTime * 2.45 + phase) * 0.7 + sin(uWindTime * 5.1 + phase * 1.9) * 0.3;
  transformed.y += flutter * tipFactor * uWindAmp * uWindStrength * 0.65;
  transformed.z += cos(uWindTime * 2.05 + phase) * tipFactor * uWindAmp * uWindStrength * 0.45;
}`
          : `#include <begin_vertex>
if (uWindStrength > 0.01) {
  vec4 fwWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    fwWorld = instanceMatrix * fwWorld;
  #endif
  fwWorld = modelMatrix * fwWorld;
  float heightWeight = clamp((fwWorld.y - 10.0) / 28.0, 0.0, 1.25);
  float phase = fwWorld.x * 0.028 + fwWorld.z * 0.031;
  float gustX = sin(uWindTime * 1.75 + phase) + 0.35 * sin(uWindTime * 3.8 + fwWorld.z * 0.14);
  float gustZ = cos(uWindTime * 1.48 + phase * 1.15) + 0.3 * cos(uWindTime * 3.4 + fwWorld.x * 0.14);
  transformed.x += gustX * heightWeight * uWindAmp * uWindStrength;
  transformed.z += gustZ * heightWeight * uWindAmp * uWindStrength * 0.82;
}`,
      );
  };

  material.needsUpdate = true;
  return material;
}
