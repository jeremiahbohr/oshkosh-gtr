import * as THREE from 'three';
import type { RoofField } from '../engine/CityMap';
import type { Building } from '../shared/types';

/** Grid spacing (world units) for measured roofs. */
const ROOF_CELL = 8;
/** Meshes with more triangles than this use their bounding box instead of a ray test. */
const MAX_RAYCAST_TRIANGLES = 400;

const tmpBox = new THREE.Box3();
const tmpUp = new THREE.Vector3();
const tmpNormalMatrix = new THREE.Matrix3();
const raycaster = new THREE.Raycaster();
const rayOrigin = new THREE.Vector3();
const rayDown = new THREE.Vector3(0, -1, 0);
const hits: THREE.Intersection[] = [];

function triangleCount(geo: THREE.BufferGeometry): number {
  const count = geo.index ? geo.index.count : (geo.getAttribute('position')?.count ?? 0);
  return Math.floor(count / 3);
}

/**
 * Measures the top surface of one drawn building so the game can tell where its roof really is.
 * Boxes and horizontal slabs that sit level count as flat roof; anything else (curved vaults,
 * pitched house roofs, cones, imported models) is sampled with a downward ray, or by its bounding
 * box when it is too detailed, and counts as not flat. Only the building's own footprint is
 * measured, so awnings and signs that hang over the street are left out.
 *
 * `group` must not have a parent yet (or sit under parents at the origin).
 */
export function measureRoofField(group: THREE.Object3D, b: Building): RoofField {
  const cols = Math.max(1, Math.ceil(b.w / ROOF_CELL));
  const rows = Math.max(1, Math.ceil(b.h / ROOF_CELL));
  const cellW = b.w / cols;
  const cellH = b.h / rows;
  const top = new Float32Array(cols * rows);
  const flat = new Uint8Array(cols * rows);
  group.updateMatrixWorld(true);

  const write = (idx: number, z: number, isFlat: boolean): void => {
    if (z > top[idx] + 0.25) {
      top[idx] = z;
      flat[idx] = isFlat ? 1 : 0;
    } else if (z > top[idx] - 0.25 && isFlat) {
      top[idx] = Math.max(top[idx], z);
      flat[idx] = 1;
    }
  };

  // Highest meshes first, so lower ones (facade trim, windows, doors) are mostly skipped unseen.
  const parts: Array<{ mesh: THREE.Mesh; box: THREE.Box3; instanced: boolean }> = [];
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geo = mesh.geometry as THREE.BufferGeometry;
    const instanced = (mesh as THREE.InstancedMesh).isInstancedMesh === true;
    const box = new THREE.Box3();
    if (instanced) {
      const inst = mesh as THREE.InstancedMesh;
      inst.computeBoundingBox();
      if (!inst.boundingBox) return;
      box.copy(inst.boundingBox).applyMatrix4(inst.matrixWorld);
    } else {
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!geo.boundingBox) return;
      box.copy(geo.boundingBox).applyMatrix4(mesh.matrixWorld);
    }
    if (box.isEmpty() || box.max.y < 1) return;
    parts.push({ mesh, box, instanced });
  });
  parts.sort((a, b2) => b2.box.max.y - a.box.max.y);

  for (const { mesh, box, instanced: isInstanced } of parts) {
    const geo = mesh.geometry as THREE.BufferGeometry;
    tmpBox.copy(box);

    // Cells of this building whose centres fall inside the mesh's footprint.
    const c0 = Math.max(0, Math.ceil((tmpBox.min.x - b.x) / cellW - 0.5));
    const c1 = Math.min(cols - 1, Math.floor((tmpBox.max.x - b.x) / cellW - 0.5));
    const r0 = Math.max(0, Math.ceil((tmpBox.min.z - b.y) / cellH - 0.5));
    const r1 = Math.min(rows - 1, Math.floor((tmpBox.max.z - b.y) / cellH - 0.5));
    if (c1 < c0 || r1 < r0) continue;
    let canRaise = false;
    for (let r = r0; r <= r1 && !canRaise; r++) {
      for (let c = c0; c <= c1; c++) {
        if (top[r * cols + c] < tmpBox.max.y + 0.25) {
          canRaise = true;
          break;
        }
      }
    }
    if (!canRaise) continue;

    // A box whose top faces straight up (not turned), or a thin horizontal slab, is level at max.y.
    tmpNormalMatrix.getNormalMatrix(mesh.matrixWorld);
    tmpUp.set(0, 1, 0).applyMatrix3(tmpNormalMatrix).normalize();
    const level = Math.abs(tmpUp.y) > 0.999;
    const e = mesh.matrixWorld.elements;
    const turned = Math.abs(e[2]) > 1e-3 || Math.abs(e[8]) > 1e-3;
    const isBox = !isInstanced && geo.type === 'BoxGeometry' && level && !turned;
    const isSlab = !isInstanced && level && !turned && tmpBox.max.y - tmpBox.min.y < 0.8;
    if (isBox || isSlab) {
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) write(r * cols + c, tmpBox.max.y, true);
      }
      continue;
    }

    if (isInstanced || triangleCount(geo) > MAX_RAYCAST_TRIANGLES) {
      for (let r = r0; r <= r1; r++) {
        for (let c = c0; c <= c1; c++) write(r * cols + c, tmpBox.max.y, false);
      }
      continue;
    }

    // Curved or sloped shapes: drop a ray onto each cell centre and keep the highest hit.
    const side = Array.isArray(mesh.material) ? null : (mesh.material as THREE.Material | undefined);
    const prevSide = side?.side;
    if (side) side.side = THREE.DoubleSide;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (top[r * cols + c] >= tmpBox.max.y + 0.25) continue;
        rayOrigin.set(b.x + (c + 0.5) * cellW, tmpBox.max.y + 5, b.y + (r + 0.5) * cellH);
        raycaster.set(rayOrigin, rayDown);
        raycaster.far = tmpBox.max.y - tmpBox.min.y + 10;
        hits.length = 0;
        mesh.raycast(raycaster, hits);
        let best = -Infinity;
        let bestFlat = false;
        for (const h of hits) {
          if (h.point.y <= best) continue;
          best = h.point.y;
          bestFlat = false;
          if (h.face) {
            tmpUp.copy(h.face.normal).applyMatrix3(tmpNormalMatrix).normalize();
            bestFlat = Math.abs(tmpUp.y) > 0.995;
          }
        }
        if (best > 0) write(r * cols + c, best, bestFlat);
      }
    }
    if (side && prevSide !== undefined) side.side = prevSide;
  }

  return { x0: b.x, y0: b.y, cellX: cellW, cellY: cellH, cols, rows, top, flat };
}
