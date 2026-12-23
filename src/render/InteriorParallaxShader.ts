/**
 * InteriorParallaxShader — Zero-extra-geometry GPU 3D Interior Mapping for downtown towers.
 *
 * Injects ray-box interior room intersection into skyscraper/commercial `MeshStandardMaterial`s
 * using `roughnessFactor` (glass panes are `< 0.12`, masonry/mullions `> 0.28`) so ONLY window
 * glass panes reveal perspective-shifting 3D rooms (ceilings with recessed light strips, floors,
 * side walls, back-wall art/furniture silhouettes, and subtle depth blinds) as you drive or fly past.
 */

import * as THREE from 'three';

export interface InteriorParallaxUniforms {
  uCityLightLevel: { value: number };
  uEnableParallax: { value: number };
}

export function createInteriorParallaxUniforms(): InteriorParallaxUniforms {
  return {
    uCityLightLevel: { value: 0.5 },
    uEnableParallax: { value: 1.0 },
  };
}

export function applyInteriorParallaxShader(
  material: THREE.MeshStandardMaterial,
  roomGrid: [number, number],
  uniforms: InteriorParallaxUniforms,
): THREE.MeshStandardMaterial {
  const [cols, rows] = roomGrid;

  material.customProgramCacheKey = () => `oshkosh-interior-parallax-v1-${cols}x${rows}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCityLightLevel = uniforms.uCityLightLevel;
    shader.uniforms.uEnableParallax = uniforms.uEnableParallax;
    shader.uniforms.uRoomGrid = { value: new THREE.Vector2(cols, rows) };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vParallaxWorldPos;
varying vec3 vParallaxWorldNormal;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 parallaxWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  parallaxWp = instanceMatrix * parallaxWp;
#endif
parallaxWp = modelMatrix * parallaxWp;
vParallaxWorldPos = parallaxWp.xyz;
mat3 parallaxNMat = mat3( modelMatrix );
#ifdef USE_INSTANCING
  parallaxNMat = parallaxNMat * mat3( instanceMatrix );
#endif
vParallaxWorldNormal = normalize( parallaxNMat * objectNormal );`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uCityLightLevel;
uniform float uEnableParallax;
uniform vec2 uRoomGrid;
varying vec3 vParallaxWorldPos;
varying vec3 vParallaxWorldNormal;

float parallaxHash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
#ifdef USE_MAP
if (uEnableParallax > 0.5) {
  vec3 pN = normalize(vParallaxWorldNormal);
  float verticalMask = 1.0 - smoothstep(0.55, 0.78, abs(pN.y));
  // Glass panes in FacadeMaterialSet have roughnessFactor ~0.07; concrete/mullions >= 0.28
  float glassMask = (1.0 - smoothstep(0.11, 0.22, roughnessFactor)) * verticalMask;

  if (glassMask > 0.02) {
    // Tangent frame aligned with BoxGeometry wall UVs (+U = cross(Y, N), +V = +Y)
    vec3 pRight = normalize(cross(vec3(0.0, 1.0, 0.0), pN));
    vec3 pUp = vec3(0.0, 1.0, 0.0);
    vec3 pIn = -pN;

    vec3 viewRay = normalize(vParallaxWorldPos - cameraPosition);
    vec3 rDir = vec3(
      dot(viewRay, pRight),
      dot(viewRay, pUp),
      max(0.14, dot(viewRay, pIn))
    );

    vec2 scaledUv = vMapUv * uRoomGrid;
    vec2 cellId = floor(scaledUv);
    vec2 cellUv = fract(scaledUv);

    // Distance-fade subtle parallax cleanly on far skyline silhouettes
    float camDist = length(vParallaxWorldPos - cameraPosition);
    float distFade = 1.0 - smoothstep(520.0, 1250.0, camDist);

    if (distFade > 0.01) {
      float roomDepth = 0.88;
      vec3 safeDir = vec3(
        abs(rDir.x) < 0.0001 ? 0.0001 : rDir.x,
        abs(rDir.y) < 0.0001 ? 0.0001 : rDir.y,
        rDir.z
      );

      float tx = ((safeDir.x > 0.0 ? 1.0 : 0.0) - cellUv.x) / safeDir.x;
      float ty = ((safeDir.y > 0.0 ? 1.0 : 0.0) - cellUv.y) / safeDir.y;
      float tz = roomDepth / safeDir.z;
      float tHit = min(min(tx, ty), tz);

      vec3 hit = vec3(cellUv, 0.0) + safeDir * tHit;
      float depthFrac = clamp(hit.z / roomDepth, 0.0, 1.0);

      // Deterministic per-room seed so neighboring floors/buildings vary organically
      vec2 buildingSalt = floor(vParallaxWorldPos.xz * 0.008);
      float h1 = parallaxHash21(cellId + buildingSalt * 17.3);
      float h2 = parallaxHash21(cellId * 1.7 + buildingSalt * 31.7 + 9.1);

      // Room wall/ceiling/floor architectural shading
      vec3 warmAmber = vec3(1.0, 0.80, 0.52);
      vec3 warmCream = vec3(0.96, 0.90, 0.78);
      vec3 coolOffice = vec3(0.74, 0.88, 1.0);
      vec3 roomTint = h1 < 0.52 ? warmAmber : (h1 < 0.82 ? warmCream : coolOffice);

      vec3 roomCol = roomTint * 0.42;
      float emissiveBoost = 0.0;

      if (hit.y > 0.965) {
        // Ceiling with glowing recessed fluorescent / warm light panel
        float lamp = smoothstep(0.32, 0.16, abs(hit.x - 0.5))
                   * smoothstep(0.14, 0.24, depthFrac)
                   * (1.0 - smoothstep(0.68, 0.82, depthFrac));
        roomCol = mix(roomTint * 0.52, vec3(1.0, 0.97, 0.88) * 1.55, lamp);
        emissiveBoost = lamp * 0.95;
      } else if (hit.y < 0.035) {
        // Hardwood/carpet floor catching soft overhead pool
        float pool = 1.0 - smoothstep(0.1, 0.65, length(vec2(hit.x - 0.5, depthFrac - 0.45)));
        roomCol = roomTint * mix(0.16, 0.36, pool);
      } else if (hit.z >= roomDepth - 0.025) {
        // Back wall with subtle framed art / bookcase / partition depth
        float wallGrad = mix(0.28, 0.62, hit.y);
        float artFrame = step(0.26, hit.x) * step(hit.x, 0.74) * step(0.38, hit.y) * step(hit.y, 0.76);
        float hasArt = step(0.45, h2);
        roomCol = roomTint * wallGrad * mix(1.0, 0.62, artFrame * hasArt);
        // Back-wall ambient light falloff from ceiling fixture
        emissiveBoost = smoothstep(0.35, 0.95, hit.y) * 0.28;
      } else {
        // Left & right interior walls with corner ambient occlusion
        float wallGrad = mix(0.24, 0.54, hit.y) * mix(1.0, 0.68, depthFrac);
        roomCol = roomTint * wallGrad;
        emissiveBoost = smoothstep(0.45, 0.95, hit.y) * 0.16;
      }

      // Soft interior edge AO so window mullions frame the 3D cavity cleanly
      float edgeAo = smoothstep(0.0, 0.14, hit.x) * smoothstep(1.0, 0.86, hit.x)
                   * smoothstep(0.0, 0.12, hit.y) * smoothstep(1.0, 0.88, hit.y);
      roomCol *= mix(0.55, 1.0, edgeAo);

      // Blend with existing emissive mask: lit rooms glow richly at dusk/night, unlit rooms keep subtle daytime cavity depth
      float existingLit = clamp(max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b)) * 1.35, 0.0, 1.0);
      float roomLitMask = max(existingLit, step(0.56, h1) * uCityLightLevel * 0.85);

      // Daytime: subtly deepen glass cavity with 3D room structure behind specular reflections
      float dayDepthWeight = glassMask * distFade * (1.0 - uCityLightLevel * 0.45) * 0.42;
      diffuseColor.rgb = mix(diffuseColor.rgb, roomCol * 0.55, dayDepthWeight);

      // Dusk/Night (and lit daytime offices): true perspective-shifting 3D lit interior radiance
      vec3 parallaxEmissive = roomCol * (0.42 + emissiveBoost) * mix(0.28, 1.35, uCityLightLevel);
      totalEmissiveRadiance = mix(
        totalEmissiveRadiance,
        max(totalEmissiveRadiance * 0.52, parallaxEmissive),
        glassMask * distFade * roomLitMask * 0.88
      );
    }
  }
}
#endif`,
      );
  };

  return material;
}
