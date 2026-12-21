/**
 * ThirdPersonCamera — GTA-style 3D third-person chase & over-the-shoulder camera.
 *
 * Coordinate convention:
 * - Simulation (x, y) maps to Three.js (X, Z); elevation z maps to Three.js Y.
 * - `yaw` is the world heading the camera looks TOWARD (matches simulation `angle`:
 *   yaw = 0 looks East along +X; yaw = PI/2 looks South along +Z).
 * - Automatically steps forward if a building sits between Jon Jon and the camera lens.
 */

import * as THREE from 'three';
import { getInteriorBounds, isBoatVehicle, isPlaneVehicle } from '../engine/Catalog';
import type { CityMap } from '../engine/CityMap';
import { clamp, lerp, lerpAngle } from '../shared/math';
import type { InteriorKind, Vec2, VehicleKind } from '../shared/types';

export type CameraViewMode = 'chase' | 'close' | 'first_person';

export class ThirdPersonCamera {
  readonly camera: THREE.PerspectiveCamera;

  /** Horizontal look heading in simulation angle space (radians). */
  yaw = 0;
  /** Vertical look pitch in radians (positive = looking slightly down from above). */
  pitch = 0.24;
  /** Active GTA perspective mode cycled via [V]: Chase -> Close Action -> Hood / First-Person! */
  viewMode: CameraViewMode = 'chase';

  private currentPos = new THREE.Vector3(340, 46, 260);
  private currentLook = new THREE.Vector3(440, 16, 260);
  private shake = 0;
  private manualOrbitCooldown = 0;

  constructor(aspect = 16 / 9) {
    this.camera = new THREE.PerspectiveCamera(64, aspect, 1.2, 4200);
  }

  cycleViewMode(): CameraViewMode {
    this.viewMode =
      this.viewMode === 'chase'
        ? 'close'
        : this.viewMode === 'close'
          ? 'first_person'
          : 'chase';
    return this.viewMode;
  }

  setViewport(width: number, height: number): void {
    this.camera.aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  addLookDelta(dx: number, dy: number): void {
    const sensitivity = 0.0028;
    this.yaw += dx * sensitivity;
    const minPitch = this.viewMode === 'first_person' ? -0.45 : 0.04;
    const maxPitch = this.viewMode === 'first_person' ? 0.55 : 0.72;
    this.pitch = clamp(this.pitch + dy * sensitivity, minPitch, maxPitch);
    this.manualOrbitCooldown = 1.65;
  }

  addShake(amount: number): void {
    this.shake = clamp(this.shake + amount, 0, 12);
  }

  snapBehind(x: number, y: number, heading: number): void {
    this.yaw = heading;
    this.pitch = 0.24;
    const dist = 96;
    const camX = x - Math.cos(this.yaw) * dist;
    const camZ = y - Math.sin(this.yaw) * dist;
    this.currentPos.set(camX, 42, camZ);
    this.currentLook.set(x + Math.cos(this.yaw) * 40, 18, y + Math.sin(this.yaw) * 40);
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  update(
    targetX: number,
    targetY: number,
    targetAngle: number,
    speed: number,
    inVehicle: boolean,
    boosting: boolean,
    isAiming: boolean,
    city: CityMap,
    dt: number,
    interior: InteriorKind = 'none',
    targetZ = 0,
    vehicleKind: VehicleKind | null = null,
  ): void {
    const interiorBounds = getInteriorBounds(interior);
    const isIndoors = interiorBounds !== null;
    const isGarage = interior === 'parking_garage';
    const isPlane = inVehicle && vehicleKind !== null && isPlaneVehicle(vehicleKind);
    const planeHigh = isPlane && targetZ > 40;
    this.manualOrbitCooldown = Math.max(0, this.manualOrbitCooldown - dt);

    // 1. FIRST-PERSON / HOOD CAM MODE ([V])
    if (this.viewMode === 'first_person') {
      if (inVehicle) {
        // Hood Cam: perched cleanly over the windshield brow looking out over your rounded hood!
        if (this.manualOrbitCooldown <= 0) {
          const lockRate = speed > 8 ? 10.5 : 5.5;
          this.yaw = lerpAngle(this.yaw, targetAngle, 1 - Math.exp(-lockRate * dt));
          this.pitch = lerp(this.pitch, 0.04, 1 - Math.exp(-7 * dt));
        }
        const carFwdX = Math.cos(targetAngle);
        const carFwdZ = Math.sin(targetAngle);
        const isBike = vehicleKind === 'street_bike';
        const isVan = vehicleKind === 'van_cargo';
        const isTall =
          vehicleKind === 'pickup_truck' ||
          vehicleKind === 'suv_luxury' ||
          vehicleKind === 'golf_cart' ||
          vehicleKind === 'cyber_truck';
        const isLow = vehicleKind === 'neon_coupe' || vehicleKind === 'exotic_hyper';
        // Boats: from the helm seat, at eye height, looking over the windshield
        const boatKind = vehicleKind === 'lake_runabout' || vehicleKind === 'pontoon_boat' ? vehicleKind : null;
        const hoodForward = boatKind
          ? boatKind === 'pontoon_boat'
            ? -16
            : 1
          : isPlane
            ? 16
            : isBike
              ? 3.5
              : isVan
                ? 14
                : isTall
                  ? 8
                  : 7.5;
        const hoodY =
          targetZ +
          (boatKind
            ? boatKind === 'pontoon_boat'
              ? 27
              : 24
            : isPlane
              ? 36
              : isBike
                ? 17.8
                : isVan
                  ? 21.8
                  : isTall
                    ? 18.8
                    : isLow
                      ? 14.6
                      : 16.2);

        const lookFwdX = Math.cos(this.yaw);
        const lookFwdZ = Math.sin(this.yaw);
        const desiredX = targetX + carFwdX * hoodForward;
        const desiredZ = targetY + carFwdZ * hoodForward;
        const desiredY = hoodY;
        const desiredLookX = desiredX + lookFwdX * 140;
        const desiredLookZ = desiredZ + lookFwdZ * 140;
        const desiredLookY = desiredY - Math.sin(this.pitch) * 85 - 2.5;

        this.currentPos.set(desiredX, desiredY, desiredZ);
        this.currentLook.set(desiredLookX, desiredLookY, desiredLookZ);

        const targetFov = 74 + clamp(speed / 45, 0, 8) + (boosting ? 8 : 0);
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
          this.camera.fov = lerp(this.camera.fov, targetFov, 1 - Math.exp(-7 * dt));
          this.camera.updateProjectionMatrix();
        }
      } else {
        // On-Foot First-Person Eye Camera!
        const lookFwdX = Math.cos(this.yaw);
        const lookFwdZ = Math.sin(this.yaw);
        const eyeY = targetZ + 22.4;
        const desiredX = targetX + lookFwdX * 1.8;
        const desiredZ = targetY + lookFwdZ * 1.8;
        const desiredLookX = desiredX + lookFwdX * 160;
        const desiredLookZ = desiredZ + lookFwdZ * 160;
        const desiredLookY = eyeY - Math.sin(this.pitch) * 140;

        this.currentPos.set(desiredX, eyeY, desiredZ);
        this.currentLook.set(desiredLookX, desiredLookY, desiredLookZ);

        const targetFov = isAiming ? 54 : 72;
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
          this.camera.fov = lerp(this.camera.fov, targetFov, 1 - Math.exp(-8 * dt));
          this.camera.updateProjectionMatrix();
        }
      }

      let sx = 0;
      let sy = 0;
      if (this.shake > 0.05) {
        sx = (Math.random() - 0.5) * this.shake * 0.5;
        sy = (Math.random() - 0.5) * this.shake * 0.5;
        this.shake *= Math.exp(-12 * dt);
      } else {
        this.shake = 0;
      }
      this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
      this.camera.lookAt(this.currentLook);
      return;
    }

    // Ensure third-person pitch stays within comfortable downward orbit bounds
    this.pitch = clamp(this.pitch, 0.04, 0.72);
    const isClose = this.viewMode === 'close';

    // While driving, smoothly swing camera behind the car once the player stops manually looking around
    if (inVehicle && this.manualOrbitCooldown <= 0 && speed > 18) {
      const followRate = clamp(2.8 + (speed / 280) * 3.2, 2.8, 6.2);
      this.yaw = lerpAngle(this.yaw, targetAngle, 1 - Math.exp(-followRate * dt));
      const followPitch = isPlane ? (isClose ? 0.14 : 0.19) : isClose ? 0.17 : 0.23;
      this.pitch = lerp(this.pitch, followPitch, 1 - Math.exp(-3.5 * dt));
    }

    const fwdX = Math.cos(this.yaw);
    const fwdZ = Math.sin(this.yaw);
    // Right vector in Three.js XZ plane: (-sin(yaw), cos(yaw))
    const rightX = -fwdZ;
    const rightZ = fwdX;

    // Classic GTA framing: Chase Far vs Close Action Cam
    const baseDist = isGarage
      ? inVehicle
        ? isClose
          ? 64
          : 86
        : isClose
          ? 44
          : 60
      : isIndoors
        ? isClose
          ? 38
          : 52
        : isPlane
          ? (isClose ? 175 : 250) + clamp(speed * 0.08, 0, 60)
          : inVehicle
          ? (isClose ? 74 : 112) + clamp(speed * (isClose ? 0.08 : 0.11), 0, 42)
          : isAiming
            ? 44
            : isClose
              ? 48
              : 76;
    const isBoat = inVehicle && vehicleKind !== null && isBoatVehicle(vehicleKind);
    const underBoat =
      !isIndoors && (isBoat || (!inVehicle && targetZ < 4))
        ? city.getBridgeUnderpassAt(targetX, targetY, 175)
        : null;
    const effectiveDist = underBoat ? lerp(baseDist, Math.min(baseDist, 76), underBoat.blend) : baseDist;

    const shoulderOffset = inVehicle ? 0 : isIndoors ? 5 : isAiming ? 12 : isClose ? 8.5 : 7;
    const pivotHeight =
      targetZ + (isPlane ? 34 : inVehicle ? (isClose ? 15.5 : 18) : isIndoors ? 17 : 20);

    const horizDist = Math.cos(this.pitch) * effectiveDist;
    const vertHeight =
      pivotHeight +
      Math.sin(this.pitch) * effectiveDist +
      (inVehicle ? (isClose ? 7 : 12) : isIndoors ? 3 : isClose ? 3.5 : 6);

    const anchorX = targetX + rightX * shoulderOffset;
    const anchorZ = targetY + rightZ * shoulderOffset;

    let desiredX = anchorX - fwdX * horizDist;
    let desiredZ = anchorZ - fwdZ * horizDist;
    let desiredY = Math.max(targetZ + 10, vertHeight);

    if (interiorBounds) {
      // Keep camera smoothly inside active room walls & beneath the interior ceiling!
      desiredX = clamp(desiredX, interiorBounds.minX + 10, interiorBounds.maxX - 10);
      desiredZ = clamp(desiredZ, interiorBounds.minY + 10, interiorBounds.maxY - 10);
      desiredY = clamp(desiredY, targetZ + 10, interiorBounds.ceilingY - 8);
    } else if (!planeHigh) {
      // Camera-vs-building occlusion avoidance: step inward if a building blocks the camera lens
      // Up on a roof only parts of buildings that rise above the camera's line get in the way.
      const onRoof = targetZ > city.getBridgeDeckElevation(targetX, targetY) + 6;
      const steps = 10;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const sx = lerp(anchorX, desiredX, t);
        const sz = lerp(anchorZ, desiredZ, t);
        const blocked = onRoof
          ? city.getRoofHeightAt(sx, sz, 7) > lerp(pivotHeight, desiredY, t)
          : city.pointInsideBuilding(sx, sz, 7);
        if (blocked) {
          const safeT = Math.max(0.22, (s - 1) / steps);
          desiredX = lerp(anchorX, desiredX, safeT);
          desiredZ = lerp(anchorZ, desiredZ, safeT);
          desiredY = Math.max(desiredY, 26);
          break;
        }
      }
    }

    const underCam =
      !isIndoors && (isBoat || (!inVehicle && targetZ < 4))
        ? city.getBridgeUnderpassAt(desiredX, desiredZ, 120)
        : null;
    const under =
      underBoat && (!underCam || underBoat.blend >= underCam.blend) ? underBoat : underCam;
    if (under && under.blend > 0.001) {
      const duckedY = Math.min(desiredY, under.soffitY - 7.5);
      desiredY = lerp(desiredY, duckedY, under.blend);
    }

    // Look slightly ahead of Jon Jon / car so the neon skyline fills the upper half of the frame
    const lookAhead = isPlane ? 150 : inVehicle ? 85 : isAiming ? 180 : 95;
    const desiredLookX = anchorX + fwdX * lookAhead;
    const desiredLookZ = anchorZ + fwdZ * lookAhead;
    let desiredLookY = targetZ + (isPlane ? 30 : inVehicle ? 16 : 19 - (this.pitch - 0.22) * 32);
    if (under && under.blend > 0.001) {
      desiredLookY = lerp(desiredLookY, 13.5, under.blend);
    }

    const posLerp = 1 - Math.exp(-(inVehicle ? 10.5 : 13.5) * dt);
    const lookLerp = 1 - Math.exp(-15 * dt);

    this.currentPos.x = lerp(this.currentPos.x, desiredX, posLerp);
    this.currentPos.y = lerp(this.currentPos.y, desiredY, posLerp);
    this.currentPos.z = lerp(this.currentPos.z, desiredZ, posLerp);

    this.currentLook.x = lerp(this.currentLook.x, desiredLookX, lookLerp);
    this.currentLook.y = lerp(this.currentLook.y, desiredLookY, lookLerp);
    this.currentLook.z = lerp(this.currentLook.z, desiredLookZ, lookLerp);

    // Dynamic GTA FOV surge on Nitro boost or high-speed cruising
    const targetFov = inVehicle
      ? 63 + clamp(speed / 35, 0, 10) + (boosting ? 8 : 0)
      : isAiming
        ? 54
        : 62;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = lerp(this.camera.fov, targetFov, 1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }

    // Impact shake decay
    let sx = 0;
    let sy = 0;
    if (this.shake > 0.05) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-12 * dt);
    } else {
      this.shake = 0;
    }

    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
    this.camera.lookAt(this.currentLook);
  }

  /** Sweeping aerial panorama across Leonida Bay for the GTA Welcome / Title Screen. */
  updateTitleOrbit(centerX: number, centerY: number, timeSec: number): void {
    const orbitAngle = timeSec * 0.11;
    const radius = 560;
    const camX = centerX + Math.cos(orbitAngle) * radius;
    const camZ = centerY + Math.sin(orbitAngle) * radius;
    const camY = 195 + Math.sin(timeSec * 0.24) * 32;

    const lookX = centerX + Math.cos(orbitAngle + 1.15) * 140;
    const lookZ = centerY + Math.sin(orbitAngle + 1.15) * 140;
    const lookY = 68;

    this.currentPos.set(camX, camY, camZ);
    this.currentLook.set(lookX, lookY, lookZ);
    if (Math.abs(this.camera.fov - 56) > 0.1) {
      this.camera.fov = 56;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  /**
   * Studio showcase framing for the interactive 3D Avatar Creator.
   * Positions the live player avatar cleanly in the left half of the screen
   * so the right-docked customization drawer never blocks them.
   */
  updateAvatarPreview(
    playerX: number,
    playerY: number,
    playerAngle: number,
    spinOffset: number,
    playerZ = 0,
    zoomMode: 'body' | 'face' = 'body',
  ): void {
    const viewAngle = playerAngle + spinOffset;
    const isFace = zoomMode === 'face';
    const dist = isFace ? 14.8 : 36;
    const fwdX = Math.cos(viewAngle);
    const fwdZ = Math.sin(viewAngle);
    const camToPlayerX = -fwdX;
    const camToPlayerZ = -fwdZ;
    const screenRightX = -camToPlayerZ;
    const screenRightZ = camToPlayerX;

    // Shift look target slightly to camera's right so the avatar sits cleanly on the left ~35% of the viewport
    const lateralShift = isFace ? 3.2 : 8.2;
    const camX = playerX + fwdX * dist + screenRightX * lateralShift;
    const camZ = playerY + fwdZ * dist + screenRightZ * lateralShift;
    const camY = playerZ + (isFace ? 23.15 : 16.5);

    const lookX = playerX + screenRightX * lateralShift;
    const lookZ = playerY + screenRightZ * lateralShift;
    const lookY = playerZ + (isFace ? 22.45 : 13.6);

    this.currentPos.set(camX, camY, camZ);
    this.currentLook.set(lookX, lookY, lookZ);
    const targetFov = isFace ? 34 : 42;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(this.currentPos);
    this.camera.lookAt(this.currentLook);
  }

  private readonly raycaster = new THREE.Raycaster();
  private readonly ndcTmp = new THREE.Vector2();
  private readonly projTmp = new THREE.Vector3();

  /**
   * Projects a screen-space crosshair pixel `(screenX, screenY)` into the 3D world,
   * snapping onto any NPC/vehicle directly under the reticle ray (eliminating height/shoulder
   * parallax misses), detecting upper-body vs lower-body hit zone on NPCs, and otherwise
   * intersecting the combat plane (`Y = 14`).
   */
  getScreenAimWorldPoint(
    screenX: number,
    screenY: number,
    viewportW: number,
    viewportH: number,
    fallbackX: number,
    fallbackY: number,
    targets?: ReadonlyArray<{ x: number; y: number; radius: number; isNpc?: boolean }>,
  ): Vec2 & { aimZone: 'upper' | 'lower' } {
    const w = Math.max(1, viewportW);
    const h = Math.max(1, viewportH);
    this.ndcTmp.set((screenX / w) * 2 - 1, -(screenY / h) * 2 + 1);
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(this.ndcTmp, this.camera);
    const ray = this.raycaster.ray;

    // 1. Check direct ray intersection against nearby NPCs (full standing column 0..24) & vehicles
    if (targets && targets.length > 0) {
      let bestDist = 720;
      let bestTarget: (Vec2 & { aimZone: 'upper' | 'lower' }) | null = null;
      for (const tgt of targets) {
        const cx = tgt.x;
        const cy = tgt.isNpc ? 12.5 : 14;
        const cz = tgt.y;
        const ocX = cx - ray.origin.x;
        const ocY = cy - ray.origin.y;
        const ocZ = cz - ray.origin.z;
        const proj = ocX * ray.direction.x + ocY * ray.direction.y + ocZ * ray.direction.z;
        if (proj < 12 || proj > bestDist) continue;
        const hitX = ray.origin.x + ray.direction.x * proj;
        const hitY = ray.origin.y + ray.direction.y * proj;
        const hitZ = ray.origin.z + ray.direction.z * proj;
        const dx = hitX - cx;
        const dz = hitZ - cz;
        const hitR = tgt.radius + 9;
        const verticalOk = tgt.isNpc ? hitY >= -2 && hitY <= 27 : Math.abs(hitY - cy) <= hitR;
        if (dx * dx + dz * dz <= hitR * hitR && verticalOk) {
          bestDist = proj;
          bestTarget = {
            x: cx,
            y: cz,
            aimZone: tgt.isNpc && hitY < 11.5 ? 'lower' : 'upper',
          };
        }
      }
      if (bestTarget) return bestTarget;
    }

    // 2. Intersect ray with combat plane Y = 14
    if (ray.direction.y < -0.025) {
      const t = clamp((14 - ray.origin.y) / ray.direction.y, 35, 900);
      return {
        x: ray.origin.x + ray.direction.x * t,
        y: ray.origin.z + ray.direction.z * t,
        aimZone: 'upper',
      };
    }

    // 3. Horizon / upward look fallback along exact ray direction
    return {
      x: ray.origin.x + ray.direction.x * 420 || fallbackX + Math.cos(this.yaw) * 320,
      y: ray.origin.z + ray.direction.z * 420 || fallbackY + Math.sin(this.yaw) * 320,
      aimZone: 'upper',
    };
  }

  /**
   * Projects a 3D world point `(worldX, worldZ, worldY)` into viewport pixel coordinates
   * so the crosshair tracks smoothly with Jon Jon's rotation when not using the mouse.
   */
  projectWorldToScreen(
    worldX: number,
    worldY: number,
    worldZ: number,
    viewportW: number,
    viewportH: number,
  ): { x: number; y: number; visible: boolean } {
    this.camera.updateMatrixWorld();
    this.projTmp.set(worldX, worldZ, worldY).project(this.camera);
    const inFront = this.projTmp.z >= -1 && this.projTmp.z <= 1;
    return {
      x: (this.projTmp.x * 0.5 + 0.5) * viewportW,
      y: (-this.projTmp.y * 0.5 + 0.5) * viewportH,
      visible: inFront,
    };
  }

  /**
   * Projects the center-screen 3D crosshair ray onto the combat plane (`Y = 14`)
   * so Jon Jon shoots exactly where the player is aiming in 3D space.
   */
  getAimWorldPoint(fallbackX: number, fallbackY: number): Vec2 {
    return this.getScreenAimWorldPoint(0.5, 0.5, 1, 1, fallbackX, fallbackY);
  }
}
