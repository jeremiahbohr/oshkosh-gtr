/**
 * VolumetricSunShafts — Single-draw-call additive crepuscular sun god-rays & horizon scatter.
 *
 * Mounts directly onto `DayNightLighting.sunMesh` so rays track the live solar vector with
 * zero extra post-processing passes (60 FPS on iPhone Safari and desktop). Peaks warmly during
 * golden sunrise & sunset over Lake Winnebago, softens at high noon, and fades cleanly at night
 * or in heavy storms.
 */

import * as THREE from 'three';

export interface VolumetricSunShaftUniforms {
  uTime: { value: number };
  uIntensity: { value: number };
  uColor: { value: THREE.Color };
  uWarmColor: { value: THREE.Color };
  uHorizonY: { value: number };
}

export function createVolumetricSunShafts(): {
  mesh: THREE.Mesh;
  uniforms: VolumetricSunShaftUniforms;
} {
  const uniforms: VolumetricSunShaftUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
    uColor: { value: new THREE.Color('#ffbe76') },
    uWarmColor: { value: new THREE.Color('#ff7b54') },
    uHorizonY: { value: 0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms: uniforms as unknown as Record<string, THREE.IUniform>,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    fog: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      uniform vec3 uWarmColor;
      uniform float uHorizonY;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        if (uIntensity <= 0.002) discard;

        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r >= 1.0) discard;

        float angle = atan(p.y, p.x);

        // Multi-frequency crepuscular ray fan drifting gently across the sky
        float rayA = 0.5 + 0.5 * sin(angle * 11.0 + uTime * 0.14);
        float rayB = 0.5 + 0.5 * sin(angle * 19.0 - uTime * 0.11 + 1.7);
        float rayC = 0.5 + 0.5 * sin(angle * 7.0 + uTime * 0.07 + 3.1);
        float shafts = pow(rayA * 0.55 + rayB * 0.30 + rayC * 0.15, 2.35);

        // Soft Mie forward-scattering corona + radial ray falloff
        float radialFalloff = pow(clamp(1.0 - r, 0.0, 1.0), 2.15);
        float innerCorona = exp(-r * 4.4) * 0.42;
        float beamMask = smoothstep(0.06, 0.24, r) * radialFalloff;

        // Softly attenuate shafts below the lake/horizon line so they glow over the water cleanly
        float aboveHorizon = smoothstep(uHorizonY - 120.0, uHorizonY + 260.0, vWorldPos.y);

        float alpha = (innerCorona + shafts * beamMask * 0.72) * uIntensity * aboveHorizon;
        vec3 col = mix(uWarmColor, uColor, smoothstep(0.05, 0.65, 1.0 - r));

        gl_FragColor = vec4(col * alpha, alpha);
      }
    `,
  });

  // Wide sky-scale quad mounted just behind the sun disc
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3100, 3100), material);
  mesh.renderOrder = 0;
  mesh.position.z = -4;
  mesh.frustumCulled = false;

  return { mesh, uniforms };
}
