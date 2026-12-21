/**
 * Deep module for arcade 3D vehicle dynamics, crashes, water sinking, pedestrian impacts,
 * and Jon Jon's foot locomotion / swimming / energy system.
 */

import { angleDiff, clamp, dist, lerpAngle } from '../shared/math';
import type {
  DynamicPropEntity,
  NpcEntity,
  PlayerState,
  VehicleEntity,
  WorldEvent,
} from '../shared/types';
import { isBoatVehicle, isPlaneVehicle, VEHICLE_SPECS } from './Catalog';
import type { CityMap } from './CityMap';

export interface VehicleControlInput {
  throttle: number; // -1..1
  steer: number; // -1..1
  handbrake: boolean;
  boost: boolean;
  speedBonusMult?: number;
  nitroDrainMult?: number;
  laneAssist?: boolean;
  gripMult?: number;
  /** Airplanes only: -1 dive .. +1 climb. */
  pitch?: number;
}

export interface PedHitResult {
  vehicle: VehicleEntity;
  x: number;
  y: number;
  role: NpcEntity['role'];
}

export const PLAYER_RADIUS = 12;

/** Steering input at which lane assist has fully handed control back to the player. */
const LANE_ASSIST_FADE = 0.3;
/** Boats on the river top out at this share of their open-lake speed, so the bends stay easy. */
const RIVER_SPEED_FACTOR = 0.72;
/** Steering input at which the boat's river assist has handed control back to the player. */
const RIVER_ASSIST_FADE = 0.35;

export function getVehicleCollisionRadius(vehicle: VehicleEntity): number {
  const spec = VEHICLE_SPECS[vehicle.kind];
  return spec.width * 0.48 + spec.length * 0.16;
}

/** Returns the 2-circle oriented capsule approximating a vehicle's real rectangular footprint. */
function getVehicleCapsule(v: VehicleEntity): { r: number; c1x: number; c1y: number; c2x: number; c2y: number } {
  const spec = VEHICLE_SPECS[v.kind];
  const r = spec.width * 0.45;
  const halfSep = Math.max(0, spec.length * 0.5 - r);
  const dx = Math.cos(v.angle) * halfSep;
  const dy = Math.sin(v.angle) * halfSep;
  return { r, c1x: v.x - dx, c1y: v.y - dy, c2x: v.x + dx, c2y: v.y + dy };
}

/** Single source of truth for applying hull damage, igniting engine fire, and triggering vehicle wrecks at 0 HP. */
export function applyVehicleDamage(
  v: VehicleEntity,
  amount: number,
  events: WorldEvent[],
): boolean {
  if (v.wrecked || amount <= 0) return false;
  v.health = Math.max(0, v.health - amount);

  // Ignite dramatic burning-engine warning state (< 24% hull) so Jon Jon gets ~3.2s to dive out before explosion!
  if (v.health > 0 && v.health <= v.maxHealth * 0.24 && !v.onFire && !v.sinking) {
    v.onFire = true;
    v.fireTimer = 3.2;
    if (v.driver === 'player') {
      events.push({
        type: 'toast',
        text: '🔥 ENGINE ON FIRE — BAIL OUT NOW [E]!',
        tone: 'alert',
      });
    }
  }

  if (v.health <= 0) {
    v.wrecked = true;
    v.onFire = false;
    v.fireTimer = 0;
    v.sirenOn = false;
    v.drifting = false;
    v.nitro = 0;
    if (v.driver === 'traffic' || v.driver === 'police') {
      v.driver = 'none';
    }
    v.angularVelocity += (Math.random() < 0.5 ? -1 : 1) * 2.4;
    events.push({ type: 'vehicle_wreck', x: v.x, y: v.y, color: v.color });
    events.push({ type: 'explosion', x: v.x, y: v.y, radius: 145, color: '#ff6b00' });
    return true;
  }
  return false;
}

/** Buoyant marine vessel physics keeping boats floating across lakes/rivers and off piers & shores. */
function stepBoatPhysics(
  v: VehicleEntity,
  ctrl: VehicleControlInput,
  city: CityMap,
  dt: number,
  events: WorldEvent[],
): { impactSpeed: number; wreckedNow: boolean; sunkNow: boolean } {
  const spec = VEHICLE_SPECS[v.kind];
  const speedBonus = ctrl.speedBonusMult ?? 1;
  const nitroDrain = ctrl.nitroDrainMult ?? 1;

  v.sinking = false;
  v.z = 0;
  v.drifting = false;
  v.angularVelocity = 0;

  if (v.wrecked || v.empDisabledTimer > 0) {
    if (v.empDisabledTimer > 0) {
      v.empDisabledTimer = Math.max(0, v.empDisabledTimer - dt);
    }
    const drag = Math.exp(-1.9 * dt);
    v.vx *= drag;
    v.vy *= drag;
    v.speed = Math.hypot(v.vx, v.vy);
  } else {
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);

    let forwardVel = v.vx * cos + v.vy * sin;
    let lateralVel = -v.vx * sin + v.vy * cos;

    const damagePenalty = v.health < spec.maxHealth * 0.35 ? 0.8 : 1;
    const boosting = ctrl.boost && v.nitro > 4 && ctrl.throttle > 0;
    const onRiver = city.getNavigableWaterAt(v.x, v.y).kind === 'river';
    const riverPenalty = onRiver ? RIVER_SPEED_FACTOR : 1;
    const maxFwd = spec.maxSpeed * speedBonus * damagePenalty * riverPenalty * (boosting ? 1.28 : 1);

    if (boosting) {
      v.nitro = Math.max(0, v.nitro - 24 * nitroDrain * dt);
    } else if (v.driver === 'player') {
      v.nitro = Math.min(100, v.nitro + 12 * dt);
    }

    const fwdBefore = forwardVel;
    if (ctrl.throttle > 0.05) {
      forwardVel += ctrl.throttle * spec.acceleration * speedBonus * damagePenalty * (boosting ? 1.45 : 1) * dt;
    } else if (ctrl.throttle < -0.05) {
      if (forwardVel > 20) {
        forwardVel = Math.max(0, forwardVel + ctrl.throttle * spec.brakeForce * dt);
      } else {
        forwardVel += ctrl.throttle * spec.acceleration * 0.56 * dt;
      }
    } else {
      forwardVel *= Math.exp(-1.45 * dt);
      if (Math.abs(forwardVel) < 3) forwardVel = 0;
    }

    if (ctrl.handbrake) {
      forwardVel *= Math.exp(-2.6 * dt);
    }

    // Coming off the lake (or off nitro) faster than the river allows, the boat eases down
    // instead of stopping dead at the new limit.
    if (forwardVel > maxFwd) {
      forwardVel =
        fwdBefore > maxFwd ? maxFwd + (fwdBefore - maxFwd) * Math.exp(-2.4 * dt) : maxFwd;
    }
    forwardVel = Math.max(forwardVel, -spec.reverseSpeed);

    // Thrust-assisted marine rudder response even at low marina docking speeds
    const thrustSteer = Math.abs(ctrl.throttle) > 0.05 ? 0.48 : 0.16;
    const steerAuthority = Math.max(thrustSteer, clamp(Math.abs(forwardVel) / 85, 0, 1));
    const dirSign = forwardVel >= -8 ? 1 : -1;

    // River assist (with Lane Assist on): hands off, the boat follows the river's bends by steering
    // for a point a little way ahead on its centre line. Steering yourself fades the help out.
    let steer = ctrl.steer;
    const steerMag = Math.abs(ctrl.steer);
    if (
      ctrl.laneAssist &&
      v.driver === 'player' &&
      onRiver &&
      steerMag < RIVER_ASSIST_FADE &&
      !ctrl.handbrake &&
      forwardVel > 40 &&
      ctrl.throttle >= -0.05
    ) {
      const aim = city.getRiverCourse(v.x, v.y, v.angle, Math.max(150, forwardVel * 0.8));
      if (aim) {
        const correction = angleDiff(v.angle, Math.atan2(aim.y - v.y, aim.x - v.x));
        const assist = clamp(correction * 2.4, -0.9, 0.9);
        const hold = 1 - steerMag / RIVER_ASSIST_FADE;
        steer = clamp(ctrl.steer + assist * hold * hold, -1, 1);
      }
    }

    v.steerAngle = steer * 0.55;
    v.angle += steer * spec.turnRate * steerAuthority * dirSign * dt;

    lateralVel *= Math.exp(-spec.grip * dt);

    const newCos = Math.cos(v.angle);
    const newSin = Math.sin(v.angle);
    v.vx = newCos * forwardVel - newSin * lateralVel;
    v.vy = newSin * forwardVel + newCos * lateralVel;
    v.speed = Math.hypot(v.vx, v.vy);

    if (v.speed > 95 && Math.random() < 0.18) {
      events.push({
        type: 'water_splash',
        x: v.x - newCos * (spec.length * 0.42),
        y: v.y - newSin * (spec.length * 0.42),
        intensity: clamp(v.speed / 280, 0.35, 1.0),
      });
    }
  }

  const probeCos = Math.cos(v.angle);
  const probeSin = Math.sin(v.angle);
  const bowOffset = spec.length * 0.34;
  const isValidPose = (cx: number, cy: number): boolean => {
    if (cx < 290 || cx > city.width - 90 || cy < 300 || cy > city.height - 280) return false;
    if (!city.getNavigableWaterAt(cx, cy).inWater) return false;
    const bx = cx + probeCos * bowOffset;
    const by = cy + probeSin * bowOffset;
    if (bx < 280 || bx > city.width - 70 || by < 290 || by > city.height - 260) return false;
    return city.getNavigableWaterAt(bx, by).inWater;
  };

  const nextX = v.x + v.vx * dt;
  const nextY = v.y + v.vy * dt;

  if (isValidPose(nextX, nextY)) {
    v.x = nextX;
    v.y = nextY;
  } else if (isValidPose(nextX, v.y)) {
    v.x = nextX;
    v.vy *= 0.2;
    v.speed = Math.hypot(v.vx, v.vy);
  } else if (isValidPose(v.x, nextY)) {
    v.y = nextY;
    v.vx *= 0.2;
    v.speed = Math.hypot(v.vx, v.vy);
  } else {
    v.vx *= -0.22;
    v.vy *= -0.22;
    v.speed = Math.hypot(v.vx, v.vy);
  }

  return { impactSpeed: 0, wreckedNow: false, sunkNow: false };
}

/** Height above the ground (world units) where an airplane stops touching cars, people and props. */
export const PLANE_CLEARANCE_Z = 24;
const PLANE_CEILING_Z = 1500;
const PLANE_MAX_PITCH = 0.42;
const PLANE_MAX_ROLL = 0.78;
const PLANE_GRAVITY = 230;
/** Sink rate (units/s) a pilot can touch down at without damage; up to 2x is a hard landing. */
const PLANE_SAFE_SINK = 120;
/** How high a plane stands above its wheels, for clearing the underside of a bridge. */
const PLANE_TAIL_HEIGHT = 14;
/** Height change (world units) a plane or a person on a roof steps over; more is a wall or an edge. */
export const ROOF_STEP = 6;
/** How far below a flat roof's edge a level plane can be and still have its wheels catch the lip. */
const ROOF_LIP_GRACE = 12;
/** Steepest glide (radians) the rooftop landing assist will fly down to a roof. */
const ROOF_ASSIST_MAX_GLIDE = 0.38;

/**
 * Last roof scan per plane for the landing assist. Looking ahead for a roof samples the city many
 * times, so it is refreshed about twelve times a second (and at once when DIVE is pressed).
 */
const roofScanCache = new WeakMap<
  VehicleEntity,
  { age: number; x: number; y: number; diving: boolean; target: ReturnType<CityMap['findRoofLandingAhead']> }
>();

/**
 * True when a plane touching down here has flat roof under its wheels: level roof around this
 * point, or level roof just ahead of it (so a touchdown right past the near edge counts).
 */
function isLandableRoofAt(city: CityMap, x: number, y: number, c: number, s: number): boolean {
  if (city.isFlatRoofAt(x, y, 6)) return true;
  const here = city.getRoofHeightAt(x, y);
  const ax = x + c * 8;
  const ay = y + s * 8;
  return Math.abs(city.getRoofHeightAt(ax, ay) - here) <= 3 && city.isFlatRoofAt(ax, ay, 8);
}

/** True when this vehicle is an airplane that is off the ground. */
export function isAirborneVehicle(v: VehicleEntity): boolean {
  return Boolean(v.airborne) && v.z > PLANE_CLEARANCE_Z;
}

/**
 * Arcade flight model for the EAA airplanes. The throttle is a lever (stick forward/back moves
 * it and it stays put); left/right banks and turns; climb/dive changes the flight-path angle and
 * the plane levels itself when you let go. On the ground it taxis like a slow car.
 */
function stepPlanePhysics(
  v: VehicleEntity,
  ctrl: VehicleControlInput,
  city: CityMap,
  dt: number,
  events: WorldEvent[],
): { impactSpeed: number; wreckedNow: boolean; sunkNow: boolean } {
  const spec = VEHICLE_SPECS[v.kind];
  const takeoffSpeed = spec.takeoffSpeed ?? spec.maxSpeed * 0.4;
  const stallSpeed = spec.stallSpeed ?? takeoffSpeed * 0.85;
  const piloted = v.driver === 'player' && !v.wrecked;

  let pitch = v.pitch ?? 0;
  let roll = v.roll ?? 0;
  let throttle = v.planeThrottle ?? 0;
  const cos0 = Math.cos(v.angle);
  const sin0 = Math.sin(v.angle);
  const horizFwd = v.vx * cos0 + v.vy * sin0;
  let airspeed = v.airborne ? Math.max(0, horizFwd) / Math.max(0.5, Math.cos(pitch)) : horizFwd;

  // Throttle lever: stick forward/back moves it; it holds when the stick is centred.
  if (piloted) {
    if (ctrl.throttle > 0.15) throttle = Math.min(1, throttle + ctrl.throttle * 0.75 * dt);
    else if (ctrl.throttle < -0.15) throttle = Math.max(0, throttle + ctrl.throttle * 0.9 * dt);
  } else {
    throttle = Math.max(0, throttle - 1.5 * dt);
  }
  v.planeThrottle = throttle;

  const steer = piloted ? clamp(ctrl.steer, -1, 1) : 0;
  const pitchIn = piloted ? clamp(ctrl.pitch ?? 0, -1, 1) : 0;
  const ratio = Math.max(0, airspeed) / spec.maxSpeed;
  const thrust = spec.acceleration * throttle - spec.acceleration * ratio * ratio;

  let impactSpeed = 0;
  let wreckedNow = false;
  let sunkNow = false;

  if (!v.airborne) {
    // ---- Ground roll / taxi (on the street, a bridge deck or a flat roof) ----
    // A bridge deck only counts when the plane is up on it, not when it is down below it.
    const deckZ = city.getBridgeDeckElevation(v.x, v.y, v.z);
    const onRoof = v.z > deckZ + ROOF_STEP;
    const groundZ = onRoof ? v.z : deckZ;
    const water = city.getWaterInfoAt(v.x, v.y, v.z);
    if (!v.sinking && water.inWater && water.depth >= 0.95) {
      v.sinking = true;
      sunkNow = true;
      v.vx *= 0.4;
      v.vy *= 0.4;
      events.push({ type: 'water_splash', x: v.x, y: v.y, intensity: 1.4 });
      events.push({ type: 'car_sunk', x: v.x, y: v.y });
    }
    if (v.sinking) {
      const drag = Math.exp(-3.8 * dt);
      v.vx *= drag;
      v.vy *= drag;
      v.speed = Math.hypot(v.vx, v.vy);
      if (v.z > -20) v.z = Math.max(-20, v.z - 8.5 * dt);
      else v.wrecked = true;
      v.x += v.vx * dt;
      v.y += v.vy * dt;
      return { impactSpeed: 0, wreckedNow: false, sunkNow };
    }

    if (v.wrecked) {
      airspeed *= Math.exp(-4 * dt);
    } else {
      airspeed += thrust * dt;
      airspeed *= Math.exp(-0.35 * dt); // rolling resistance
      // Brakes: stick back on a closed throttle, the handbrake, or on a roof (short runways) any
      // time the throttle is closed.
      const braking =
        (piloted && ctrl.throttle < -0.15 && throttle <= 0.001) ||
        (ctrl.handbrake && piloted && pitchIn <= 0) ||
        (onRoof && throttle <= 0.02);
      if (braking) airspeed = Math.max(0, airspeed - spec.brakeForce * dt);
      if (throttle < 0.02 && airspeed < 6) airspeed = 0;
    }
    airspeed = clamp(airspeed, 0, spec.maxSpeed);

    // Nose-wheel steering: sharp at taxi speed, gentle near takeoff speed.
    const steerAuth = clamp(airspeed / 40, 0, 1) * clamp(1.25 - airspeed / (takeoffSpeed * 1.6), 0.3, 1);
    v.angle += steer * 1.5 * steerAuth * dt;
    v.steerAngle = steer * 0.5;

    roll += (0 - roll) * Math.min(1, 6 * dt);
    if (pitchIn > 0.1 && airspeed >= takeoffSpeed && !v.wrecked) {
      // Rotate and lift off
      v.airborne = true;
      pitch = 0.08;
      events.push({ type: 'toast', text: '🛫 WHEELS UP! HOLD CLIMB TO GAIN ALTITUDE', tone: 'neon' });
    } else {
      pitch += (0 - pitch) * Math.min(1, 6 * dt);
    }

    const c = Math.cos(v.angle);
    const sn = Math.sin(v.angle);
    v.vx = c * airspeed;
    v.vy = sn * airspeed;
    v.speed = Math.abs(airspeed);
    const prevX = v.x;
    const prevY = v.y;
    v.x += v.vx * dt;
    v.y += v.vy * dt;

    if (v.airborne) {
      v.z = groundZ + 1;
    } else if (onRoof) {
      // Rolling on a roof: follow it, stop at anything taller, and drop off its edge.
      const surfZ = city.getStandingSurfaceAt(v.x, v.y);
      if (surfZ > v.z + ROOF_STEP) {
        impactSpeed = Math.abs(airspeed);
        v.x = prevX;
        v.y = prevY;
        v.vx = 0;
        v.vy = 0;
        v.speed = 0;
        if (impactSpeed > 95) {
          wreckedNow = applyVehicleDamage(v, (impactSpeed - 85) * 0.24, events);
          events.push({
            type: 'crash',
            x: v.x,
            y: v.y,
            intensity: clamp(impactSpeed / 260, 0.45, 1.5),
            carColor: v.color,
            isBuilding: true,
          });
        }
      } else if (surfZ < v.z - ROOF_STEP && airspeed < stallSpeed && throttle < 0.6) {
        // At the edge too slow to fly and not on a takeoff run: the wheels stop at the edge. It
        // keeps a little speed so the nose wheel can still turn it away from the drop.
        if (piloted && airspeed > 30) {
          events.push({ type: 'toast', text: '⛔ ROOF EDGE! FULL THROTTLE TO TAKE OFF', tone: 'alert' });
        }
        const creep = Math.min(airspeed, 18);
        v.x = prevX;
        v.y = prevY;
        v.vx = c * creep;
        v.vy = sn * creep;
        v.speed = creep;
      } else if (surfZ < v.z - ROOF_STEP) {
        // Off the edge: fast enough and it simply flies; too slow (on full throttle) and it drops.
        v.airborne = true;
        pitch = 0;
        if (airspeed < stallSpeed) {
          v.planeDropping = true;
          if (piloted) {
            events.push({ type: 'toast', text: '⚠ OFF THE EDGE TOO SLOW!', tone: 'alert' });
          }
        }
      } else {
        v.z = surfZ;
      }
    } else {
      const res = resolveVehicleBuildingCollision(v, city, events);
      impactSpeed = res.impactSpeed;
      wreckedNow = res.wreckedNow;
      if (city.getBridgeCeilingAt(v.x, v.y, groundZ) < groundZ + PLANE_TAIL_HEIGHT) {
        // Rolled into the side of a bridge ramp (or under a span too low for it): it stops there.
        impactSpeed = Math.max(impactSpeed, Math.abs(airspeed));
        v.x = prevX;
        v.y = prevY;
        v.vx = 0;
        v.vy = 0;
        v.speed = 0;
        if (impactSpeed > 95 && !wreckedNow) {
          wreckedNow = applyVehicleDamage(v, (impactSpeed - 85) * 0.24, events);
          events.push({
            type: 'crash',
            x: v.x,
            y: v.y,
            intensity: clamp(impactSpeed / 260, 0.45, 1.5),
            carColor: v.color,
            isBuilding: true,
          });
        }
      }
      v.z = city.getBridgeDeckElevation(v.x, v.y, groundZ);
    }
    v.pitch = pitch;
    v.roll = roll;
    v.drifting = false;
    return { impactSpeed, wreckedNow, sunkNow };
  }

  // ---- In the air ----
  const stalled = airspeed < stallSpeed;

  // Rooftop landing assist: with a flat roof ahead and below, holding DIVE locks onto a touchdown
  // point on it and the plane flies the approach itself (glide path, lining up, approach speed,
  // flare). CLIMB, a hard turn, or letting go of DIVE while still high hands the plane back.
  const approachSpeed = stallSpeed * 1.15;
  const stopRoom =
    Math.max(64, (approachSpeed * approachSpeed) / (2 * spec.brakeForce) + 24) + approachSpeed * 0.2;
  // The assist may dive more steeply than the pilot can to stay on its glide path, but never so
  // steep that the sink rate at approach speed would make a hard landing.
  const assistMaxGlide = Math.min(0.6, Math.asin(Math.min(1, (PLANE_SAFE_SINK * 0.8) / approachSpeed)));
  const wasEngaged = v.roofAssist === 'engaged' && Boolean(v.roofAim);
  let roofTarget: ReturnType<CityMap['findRoofLandingAhead']> = null;
  if (piloted && !v.planeDropping && !wasEngaged && v.z < 700) {
    const diving = pitchIn < -0.1;
    const cached = roofScanCache.get(v);
    if (
      cached &&
      cached.age < 0.08 &&
      (cached.diving || !diving) &&
      Math.abs(cached.x - v.x) + Math.abs(cached.y - v.y) < 80
    ) {
      cached.age += dt;
      cached.diving = diving;
      roofTarget = cached.target;
    } else {
      roofTarget = city.findRoofLandingAhead(v.x, v.y, v.z, v.angle, {
        maxDist: 760,
        maxAbove: 320,
        maxGlide: ROOF_ASSIST_MAX_GLIDE,
        stopRoom,
        lead: approachSpeed * 0.4,
      });
      roofScanCache.set(v, { age: 0, x: v.x, y: v.y, diving, target: roofTarget });
    }
  }
  // Where the locked touchdown point is: distance to go along the landing line, how far the plane
  // is off to the side of that line (+ = right of it), and height above the roof.
  let aimAlong = 0;
  let aimCross = 0;
  let aimHeight = 0;
  let aimDir = v.angle;
  const measureAim = (aim: { x: number; y: number; z: number; dir: number }): void => {
    const dx = v.x - aim.x;
    const dy = v.y - aim.y;
    const dc = Math.cos(aim.dir);
    const ds = Math.sin(aim.dir);
    aimAlong = -(dx * dc + dy * ds);
    aimCross = -dx * ds + dy * dc;
    aimHeight = v.z - aim.z;
    aimDir = aim.dir;
  };
  if (wasEngaged && v.roofAim) measureAim(v.roofAim);
  let roofFlare = false;
  if (!piloted || v.planeDropping) {
    v.roofAssist = undefined;
  } else if (wasEngaged) {
    // (A few feet below the roof is still fine: it climbs back up or the wheels catch the lip.)
    let keep = pitchIn <= 0.1 && Math.abs(steer) < 0.6 && aimHeight > -(ROOF_LIP_GRACE - 2);
    if (keep && aimAlong > 20) {
      // Still on the way in: too high to make it now is a go-around; letting go of DIVE while
      // high up hands the plane back (near the roof it keeps going so the flare still happens).
      if (Math.atan2(aimHeight, aimAlong) > assistMaxGlide + 0.12 && aimHeight > 45) {
        keep = false;
        events.push({ type: 'toast', text: '⚠ TOO HIGH FOR THAT ROOF: CLIMB AND GO AROUND', tone: 'alert' });
      } else if (pitchIn > -0.1 && aimHeight >= 60) {
        keep = false;
      }
    } else if (keep) {
      // At or past the touchdown point: flare until the wheels touch, while over the roof.
      const below = city.getRoofHeightAt(v.x, v.y);
      roofFlare = Math.abs(below - v.roofAim!.z) <= 3 && aimHeight < 70 && city.isFlatRoofAt(v.x, v.y, 6);
      keep = roofFlare;
    }
    if (!keep) {
      v.roofAssist = undefined;
      v.roofAim = undefined;
    }
  } else if (pitchIn < -0.1 && roofTarget) {
    // Engage unless the dive is plainly aimed at the street short of the building.
    const h = v.z - roofTarget.roofZ;
    const diveReach = h / Math.tan(PLANE_MAX_PITCH);
    if (diveReach >= roofTarget.edgeDist - 260) {
      v.roofAssist = 'engaged';
      v.roofAim = { x: roofTarget.aimX, y: roofTarget.aimY, z: roofTarget.roofZ, dir: roofTarget.dir };
      measureAim(v.roofAim);
      events.push({ type: 'toast', text: '🛬 LANDING ASSIST: LINED UP ON THE ROOF, KEEP HOLDING DIVE', tone: 'neon' });
    } else {
      v.roofAssist = 'available';
    }
  } else {
    v.roofAssist = roofTarget ? 'available' : undefined;
    v.roofAim = undefined;
  }
  const assisting = v.roofAssist === 'engaged';
  if (v.wrecked || !piloted) {
    roll += ((v.wrecked ? 0.9 : 0) - roll) * Math.min(1, 1.2 * dt);
    pitch += ((v.wrecked ? -0.75 : -0.3) - pitch) * Math.min(1, 1.1 * dt);
  } else {
    let rollTarget = steer * PLANE_MAX_ROLL;
    // Wings come level near the roof so a turn on short final doesn't catch a wingtip.
    if (assisting && aimHeight < 70) {
      rollTarget = clamp(rollTarget, -0.3, 0.3);
    }
    roll += (rollTarget - roll) * Math.min(1, 3.2 * dt);
    let pitchTarget = pitchIn * PLANE_MAX_PITCH;
    if (stalled) {
      pitchTarget = Math.min(pitchTarget, -0.32);
      if (Math.random() < dt * 0.3) {
        events.push({ type: 'toast', text: '⚠ STALL — PUSH THE STICK FORWARD FOR MORE THROTTLE', tone: 'alert' });
      }
    }
    if (v.z > PLANE_CEILING_Z - 60) pitchTarget = Math.min(pitchTarget, 0);
    if (v.planeDropping) {
      // Rolled off a roof below flying speed: the nose falls until it has picked up speed.
      pitchTarget = -0.75;
    } else if (assisting) {
      // Fly a straight glide down to the touchdown point, shallower at the end for the flare,
      // and steer onto the landing line so the plane rolls out along the roof.
      const sinkNow = Math.max(0, -airspeed * Math.sin(pitch));
      let glide = roofFlare
        ? aimHeight > 12
          ? 0.2
          : 0.12
        : clamp(Math.atan2(aimHeight, Math.max(1, aimAlong)), -0.12, assistMaxGlide);
      if (aimHeight < 6 + sinkNow * 0.45) glide = Math.min(glide, 0.16);
      pitchTarget = -glide;
      if (Math.abs(steer) < 0.25) {
        const wanted = aimDir - Math.atan2(aimCross, Math.max(70, aimAlong * 0.7));
        v.angle += clamp(angleDiff(v.angle, wanted) * 1.8, -0.6, 0.6) * dt;
      }
    } else {
      // Landing assist: close to the ground or a flat roof the nose flattens out so a held DIVE
      // becomes a gentle flare.
      const roofBelow = city.getRoofHeightAt(v.x, v.y);
      const landBelow =
        roofBelow > 0 && v.z >= roofBelow && city.isFlatRoofAt(v.x, v.y)
          ? roofBelow
          : city.getBridgeDeckElevation(v.x, v.y, v.z, ROOF_STEP);
      const heightAboveGround = v.z - landBelow;
      const sinkNow = Math.max(0, -airspeed * Math.sin(pitch));
      if (heightAboveGround < 95 + sinkNow * 0.9) pitchTarget = Math.max(pitchTarget, -0.14);
    }
    pitch += (pitchTarget - pitch) * Math.min(1, (stalled ? 1.2 : 2.4) * dt);
  }
  if (v.planeDropping && airspeed >= stallSpeed) v.planeDropping = false;

  const speedBefore = airspeed;
  airspeed += (v.wrecked ? 0 : thrust) * dt;
  airspeed -= PLANE_GRAVITY * Math.sin(pitch) * dt;
  if (assisting) {
    // Approach speed: bleed off anything faster (like flaps), never sink below stall.
    if (speedBefore > approachSpeed) airspeed = Math.max(approachSpeed, speedBefore - 260 * dt);
    else airspeed = clamp(airspeed, stallSpeed * 1.06, approachSpeed);
  }
  airspeed = clamp(airspeed, 40, spec.maxSpeed * 1.15);

  // Banked turn
  v.angle += Math.sin(roll) * spec.turnRate * dt;
  v.steerAngle = steer * 0.35;

  // Gently turn back toward the middle of the map near its edges.
  const margin = 420;
  const minX = 300;
  const maxX = city.width - 160;
  const minY = 300;
  const maxY = city.height - 320;
  // (Not while the landing assist is flying to a roof: its touchdown point is on the map.)
  if (
    !assisting &&
    (v.x < minX + margin || v.x > maxX - margin || v.y < minY + margin || v.y > maxY - margin)
  ) {
    const home = Math.atan2(city.height / 2 - v.y, city.width / 2 - v.x);
    v.angle = lerpAngle(v.angle, home, Math.min(1, 0.9 * dt));
  }

  const c = Math.cos(v.angle);
  const sn = Math.sin(v.angle);
  const horiz = airspeed * Math.cos(pitch);
  v.vx = c * horiz;
  v.vy = sn * horiz;
  v.speed = airspeed;
  v.x = clamp(v.x + v.vx * dt, minX, maxX);
  v.y = clamp(v.y + v.vy * dt, minY, maxY);
  const vz = airspeed * Math.sin(pitch);
  const zPrev = v.z;
  v.z = Math.min(PLANE_CEILING_Z, v.z + vz * dt);
  v.pitch = pitch;
  v.roll = roll;
  v.drifting = false;

  // Below the top of a building: coming straight down onto a flat roof is a touchdown (judged by
  // the same rules as the ground below); anything else is flying into the building. The check
  // looks a little ahead of the plane, so it hits walls it flies at but drops cleanly past the
  // edge of a roof it has just rolled off.
  const roofHere = city.getRoofHeightAt(v.x, v.y);
  const roof = Math.max(roofHere, city.getRoofHeightAt(v.x + c * 8, v.y + sn * 8));
  let roofLanding = false;
  if (roof > 0 && v.z < roof && !v.wrecked) {
    roofLanding = zPrev >= roof - 2 && roofHere >= roof - 1 && isLandableRoofAt(city, v.x, v.y, c, sn);
    // A level plane a few feet low at the near edge of a flat roof: the wheels catch the lip and
    // it rides up onto the roof instead of flying into the wall.
    const lip =
      !roofLanding &&
      roof - v.z <= ROOF_LIP_GRACE &&
      zPrev >= roof - ROOF_LIP_GRACE - 2 &&
      pitch > -0.24 &&
      Math.abs(roll) < 0.55 &&
      Math.abs(city.getRoofHeightAt(v.x + c * 8, v.y + sn * 8) - roof) <= 1 &&
      isLandableRoofAt(city, v.x + c * 8, v.y + sn * 8, c, sn);
    if (lip) {
      // Set it down just past the lip, on the roof.
      v.x += c * 9;
      v.y += sn * 9;
      v.z = roof;
      roofLanding = true;
    }
    if (!roofLanding) {
      events.push({ type: 'crash', x: v.x, y: v.y, intensity: 1.5, carColor: v.color, isBuilding: true });
      impactSpeed = airspeed;
      wreckedNow = applyVehicleDamage(v, v.maxHealth + 10, events);
      v.vx *= 0.1;
      v.vy *= 0.1;
      v.speed = Math.hypot(v.vx, v.vy);
    }
  }

  // Flying under a bridge: the span's underside or a solid approach ramp is something to hit.
  if (!v.wrecked && city.getBridgeCeilingAt(v.x, v.y, zPrev, ROOF_STEP) < v.z + PLANE_TAIL_HEIGHT) {
    events.push({ type: 'crash', x: v.x, y: v.y, intensity: 1.5, carColor: v.color, isBuilding: true });
    impactSpeed = airspeed;
    wreckedNow = applyVehicleDamage(v, v.maxHealth + 10, events);
    v.vx *= 0.1;
    v.vy *= 0.1;
    v.speed = Math.hypot(v.vx, v.vy);
  }

  // Touchdown (onto a bridge deck only when coming down onto it, not when passing under it)
  const groundZ = Math.max(
    city.getBridgeDeckElevation(v.x, v.y, zPrev, ROOF_STEP),
    roof > 0 && roofLanding ? roof : roofHere > 0 && v.wrecked ? roofHere : 0,
  );
  if (v.z <= groundZ) {
    const sink = Math.max(0, -vz);
    v.z = groundZ;
    v.airborne = false;
    v.planeDropping = false;
    v.roofAssist = undefined;
    v.roofAim = undefined;
    v.pitch = 0;
    v.roll = 0;
    // On a roof the throttle closes at touchdown so the brakes stop it before the far edge.
    if (roofLanding && !v.wrecked) v.planeThrottle = 0;
    if (!v.wrecked) {
      // The landing assist sets the plane down on its glide even if the flare hasn't quite
      // finished; the sink rate still has to be gentle.
      const level = (pitch > -0.24 || (assisting && roofLanding && pitch > -0.62)) && Math.abs(roll) < 0.55;
      if (sink <= PLANE_SAFE_SINK && level) {
        events.push({ type: 'toast', text: roofLanding ? '🛬 NICE ROOFTOP LANDING!' : '🛬 NICE LANDING!', tone: 'neon' });
      } else if (sink <= PLANE_SAFE_SINK * 2 && level) {
        impactSpeed = sink;
        wreckedNow = applyVehicleDamage(v, (sink - PLANE_SAFE_SINK) * 0.9 + 15, events);
        events.push({ type: 'crash', x: v.x, y: v.y, intensity: 0.8, carColor: v.color, isBuilding: false });
        events.push({ type: 'toast', text: 'HARD LANDING! COME IN SLOWER AND LEVEL', tone: 'alert' });
      } else {
        impactSpeed = sink + airspeed;
        events.push({ type: 'crash', x: v.x, y: v.y, intensity: 1.5, carColor: v.color, isBuilding: false });
        wreckedNow = applyVehicleDamage(v, v.maxHealth + 10, events);
      }
    }
    if (v.wrecked) {
      v.vx *= 0.25;
      v.vy *= 0.25;
      v.speed = Math.hypot(v.vx, v.vy);
    }
  }

  return { impactSpeed, wreckedNow, sunkNow: false };
}

/** Advances one vehicle's physics, building crashes, and water/fountain sinking. */
export function stepVehiclePhysics(
  v: VehicleEntity,
  ctrl: VehicleControlInput,
  city: CityMap,
  dt: number,
  events: WorldEvent[],
): { impactSpeed: number; wreckedNow: boolean; sunkNow: boolean } {
  if (isBoatVehicle(v.kind)) {
    return stepBoatPhysics(v, ctrl, city, dt, events);
  }
  if (isPlaneVehicle(v.kind)) {
    return stepPlanePhysics(v, ctrl, city, dt, events);
  }
  const spec = VEHICLE_SPECS[v.kind];
  const speedBonus = ctrl.speedBonusMult ?? 1;
  const nitroDrain = ctrl.nitroDrainMult ?? 1;

  if (Math.abs(v.angularVelocity) > 0.01) {
    v.angle += v.angularVelocity * dt;
    v.angularVelocity *= Math.exp(-5.2 * dt);
  } else {
    v.angularVelocity = 0;
  }

  let sunkNow = false;
  const water = city.getWaterInfoAt(v.x, v.y);

  // Check if car just plunged into deep water (Ocean, Cypress River, Pond) or the Vault Water Fountain!
  if (water.inWater && (water.depth >= 0.95 || water.kind === 'fountain')) {
    if (!v.sinking) {
      v.sinking = true;
      v.sirenOn = false;
      v.drifting = false;
      v.nitro = 0;
      sunkNow = true;

      events.push({ type: 'water_splash', x: v.x, y: v.y, intensity: 1.4 });
      events.push({ type: 'car_sunk', x: v.x, y: v.y });

      if (water.kind === 'fountain') {
        // Crashing into the prominent stone Water Fountain rim damages & disables the car!
        events.push({
          type: 'crash',
          x: v.x,
          y: v.y,
          intensity: clamp(v.speed / 220, 0.55, 1.3),
          carColor: v.color,
          isBuilding: true,
        });
        v.vx *= 0.25;
        v.vy *= 0.25;
        v.health = Math.max(0, v.health - 55);
      } else {
        v.vx *= 0.45;
        v.vy *= 0.45;
      }

      if (v.driver === 'traffic' || v.driver === 'police') {
        v.driver = 'none';
      }
    }
  }

  if (v.sinking) {
    // Sink smoothly beneath the surface with heavy water drag
    const drag = Math.exp(-3.8 * dt);
    v.vx *= drag;
    v.vy *= drag;
    v.speed = Math.hypot(v.vx, v.vy);
    const maxSinkZ = water.kind === 'fountain' ? -6.5 : -20;
    if (v.z > maxSinkZ) {
      v.z = Math.max(maxSinkZ, v.z - 8.5 * dt);
      if (Math.random() < 0.08) {
        events.push({ type: 'water_splash', x: v.x, y: v.y, intensity: 0.55 });
      }
    } else {
      v.wrecked = true;
    }
    v.x += v.vx * dt;
    v.y += v.vy * dt;
    return { impactSpeed: 0, wreckedNow: false, sunkNow };
  }

  // Shallow surf splash at water's edge before full submersion
  if (water.inWater && v.speed > 45 && Math.random() < 0.09) {
    events.push({ type: 'water_splash', x: v.x, y: v.y, intensity: 0.45 });
  }

  // Burning engine countdown: after 3.2s on fire, the car explodes in a full GTA shockwave!
  if (v.onFire && !v.wrecked && !v.sinking) {
    v.fireTimer = Math.max(0, (v.fireTimer ?? 3.2) - dt);
    if (v.fireTimer <= 0) {
      applyVehicleDamage(v, v.health + 10, events);
      return { impactSpeed: 0, wreckedNow: true, sunkNow: false };
    }
  }

  // Decrement shredded tire timer from 3★ spike strips
  if (v.tiresPoppedTimer && v.tiresPoppedTimer > 0) {
    v.tiresPoppedTimer = Math.max(0, v.tiresPoppedTimer - dt);
  }

  if (v.wrecked || v.empDisabledTimer > 0) {
    if (v.empDisabledTimer > 0) {
      v.empDisabledTimer = Math.max(0, v.empDisabledTimer - dt);
    }
    const drag = Math.exp(-(v.wrecked ? 4.2 : 3.5) * dt);
    v.vx *= drag;
    v.vy *= drag;
    v.speed = Math.hypot(v.vx, v.vy);
    v.drifting = false;
  } else {
    const cos = Math.cos(v.angle);
    const sin = Math.sin(v.angle);

    let forwardVel = v.vx * cos + v.vy * sin;
    let lateralVel = -v.vx * sin + v.vy * cos;

    const damagePenalty = v.health < spec.maxHealth * 0.35 ? 0.78 : 1;
    const tirePenalty = v.tiresPoppedTimer && v.tiresPoppedTimer > 0 ? 0.62 : 1;
    const surfPenalty = water.inWater ? 0.72 : 1;
    const boosting = ctrl.boost && v.nitro > 4 && ctrl.throttle > 0 && tirePenalty > 0.9;
    const maxFwd = spec.maxSpeed * speedBonus * damagePenalty * tirePenalty * surfPenalty * (boosting ? 1.32 : 1);

    if (boosting) {
      v.nitro = Math.max(0, v.nitro - 28 * nitroDrain * dt);
    } else if (v.driver === 'player') {
      v.nitro = Math.min(100, v.nitro + 10 * dt);
    }

    // Progressive throttle ramp & realistic torque curve (gradual buildup from standstill instead of instant launch!)
    const targetThrottle = ctrl.throttle > 0.05 ? ctrl.throttle : 0;
    const prevSmooth = v.throttleSmooth ?? 0;
    const rampRate = targetThrottle > prevSmooth ? 2.5 : 5.5;
    const throttleSmooth = prevSmooth + (targetThrottle - prevSmooth) * Math.min(1, rampRate * dt);
    v.throttleSmooth = throttleSmooth;

    if (ctrl.throttle > 0.05) {
      const speedRatio = clamp(Math.abs(forwardVel) / Math.max(1, maxFwd), 0, 1);
      // Grounded initial launch (0.68x torque at 0 mph), builds smoothly through mid-gears, tapers near top speed!
      const torqueCurve = 0.68 + 0.44 * Math.sin(speedRatio * Math.PI * 0.82) * (1 - speedRatio * 0.22);
      const effectiveThrottle = Math.max(0.42, throttleSmooth);
      const accel =
        spec.acceleration *
        torqueCurve *
        speedBonus *
        damagePenalty *
        surfPenalty *
        (boosting ? 1.55 : 1);
      forwardVel += effectiveThrottle * accel * dt;
    } else if (ctrl.throttle < -0.05) {
      v.throttleSmooth = 0;
      if (forwardVel > 25) {
        forwardVel = Math.max(0, forwardVel + ctrl.throttle * spec.brakeForce * dt);
      } else {
        forwardVel += ctrl.throttle * spec.acceleration * 0.58 * dt;
      }
    } else {
      forwardVel *= Math.exp(-1.7 * dt);
      if (Math.abs(forwardVel) < 4) forwardVel = 0;
    }

    if (ctrl.handbrake) {
      forwardVel *= Math.exp(-2.8 * dt);
    }

    forwardVel = clamp(forwardVel, -spec.reverseSpeed, maxFwd);

    const speedFactor = clamp(Math.abs(forwardVel) / 135, 0, 1);
    const dirSign = forwardVel >= -5 ? 1 : -1;
    const driftTurnBoost = ctrl.handbrake ? 1.35 : 1;

    let effectiveSteer = ctrl.steer;
    // Lane assist: hands off, the car follows the street and settles into its lane. With an analog
    // stick (touch, gamepad) the help fades out as the player steers harder instead of switching
    // off at the first wobble, so small corrections and lane changes stay smooth. Keyboard steering
    // is all-or-nothing, so it gets exactly the old behaviour.
    const steerMag = Math.abs(ctrl.steer);
    if (
      ctrl.laneAssist &&
      v.driver === 'player' &&
      steerMag < LANE_ASSIST_FADE &&
      !ctrl.handbrake &&
      forwardVel > 35 &&
      ctrl.throttle >= -0.05 &&
      Math.abs(v.angularVelocity) < 0.5
    ) {
      const guide = city.getLaneGuidance(v.x, v.y, v.angle);
      if (guide) {
        const lookahead = Math.max(95, forwardVel * 0.68);
        const desiredAngle = guide.laneAngle + Math.atan2(-guide.lateralError, lookahead);
        const headingCorrection = angleDiff(v.angle, desiredAngle);
        const assist = clamp(headingCorrection * 1.6, -0.5, 0.5);
        const hold = 1 - steerMag / LANE_ASSIST_FADE;
        effectiveSteer = clamp(ctrl.steer + assist * hold * hold, -1, 1);
      }
    }

    v.steerAngle = effectiveSteer * 0.55;
    v.angle += effectiveSteer * spec.turnRate * driftTurnBoost * speedFactor * dirSign * dt;

    const poppedGripMult = v.tiresPoppedTimer && v.tiresPoppedTimer > 0 ? 0.36 : 1;
    const activeGrip =
      (ctrl.handbrake ? spec.driftGrip : spec.grip) * poppedGripMult * (ctrl.gripMult ?? 1);
    lateralVel *= Math.exp(-activeGrip * dt);

    const newCos = Math.cos(v.angle);
    const newSin = Math.sin(v.angle);
    v.vx = newCos * forwardVel - newSin * lateralVel;
    v.vy = newSin * forwardVel + newCos * lateralVel;
    v.speed = Math.hypot(v.vx, v.vy);
    v.drifting = Math.abs(lateralVel) > 65 || (ctrl.handbrake && v.speed > 130);

    if (v.drifting && Math.random() < 0.65) {
      events.push({
        type: 'skid',
        x: v.x - newCos * (spec.length * 0.35),
        y: v.y - newSin * (spec.length * 0.35),
        angle: v.angle,
        vehicleId: v.id,
      });
    }
  }

  v.x += v.vx * dt;
  v.y += v.vy * dt;

  const { impactSpeed, wreckedNow } = resolveVehicleBuildingCollision(v, city, events);

  v.z = city.getBridgeDeckElevation(v.x, v.y);
  return { impactSpeed, wreckedNow, sunkNow };
}

/** Pushes a ground vehicle out of buildings and applies crash bounce + damage. */
function resolveVehicleBuildingCollision(
  v: VehicleEntity,
  city: CityMap,
  events: WorldEvent[],
): { impactSpeed: number; wreckedNow: boolean } {
  const cap = getVehicleCapsule(v);
  let dxTotal = 0;
  let dyTotal = 0;
  let collided = false;
  let hitNormalX = 0;
  let hitNormalY = 0;
  let contactX = v.x;
  let contactY = v.y;

  for (const [cx, cy] of [
    [cap.c2x, cap.c2y],
    [cap.c1x, cap.c1y],
  ]) {
    const res = city.resolveCircleCollision(cx + dxTotal, cy + dyTotal, cap.r);
    if (res.collided) {
      dxTotal += res.x - (cx + dxTotal);
      dyTotal += res.y - (cy + dyTotal);
      collided = true;
      hitNormalX = res.hitNormalX;
      hitNormalY = res.hitNormalY;
      contactX = res.x - res.hitNormalX * cap.r;
      contactY = res.y - res.hitNormalY * cap.r;
    }
  }

  let impactSpeed = 0;
  let wreckedNow = false;

  if (collided) {
    v.x += dxTotal;
    v.y += dyTotal;
    const vn = v.vx * hitNormalX + v.vy * hitNormalY;
    if (vn < 0) {
      impactSpeed = -vn;
      const fx = Math.cos(v.angle);
      const fy = Math.sin(v.angle);
      const glanceCross = fx * hitNormalY - fy * hitNormalX;

      if (impactSpeed > 95) {
        const bounce = clamp(0.28 + impactSpeed / 1200, 0.28, 0.52);
        v.vx -= (1 + bounce) * vn * hitNormalX;
        v.vy -= (1 + bounce) * vn * hitNormalY;
        v.vx *= 0.42;
        v.vy *= 0.42;
        v.angularVelocity += clamp(-glanceCross * (impactSpeed / 95), -4.5, 4.5);
        v.speed = Math.hypot(v.vx, v.vy);

        const dmg = (impactSpeed - 85) * 0.24;
        wreckedNow = applyVehicleDamage(v, dmg, events);
        if (impactSpeed > 235 && v.driver === 'police') {
          v.crashDazeTimer = 2.6; // Heavy high-speed wreck momentarily dazes the officer inside
        }

        events.push({
          type: 'crash',
          x: contactX,
          y: contactY,
          intensity: clamp(impactSpeed / 260, 0.45, 1.5),
          carColor: v.color,
          isBuilding: true,
        });
      } else {
        v.vx -= 1.15 * vn * hitNormalX;
        v.vy -= 1.15 * vn * hitNormalY;
        v.vx *= 0.72;
        v.vy *= 0.72;
        v.speed = Math.hypot(v.vx, v.vy);
      }
    }
  }

  return { impactSpeed, wreckedNow };
}

/** Resolves pairwise car-vs-car crashes using oriented capsules (prevents false opposite-lane corner clipping). */
export function resolveVehicleCollisions(
  vehicles: VehicleEntity[],
  events: WorldEvent[],
): Array<{ a: VehicleEntity; b: VehicleEntity; impact: number }> {
  const impacts: Array<{ a: VehicleEntity; b: VehicleEntity; impact: number }> = [];
  const capsules = vehicles.map((v) =>
    v.sinking || (v.airborne && v.z > PLANE_CLEARANCE_Z) ? null : getVehicleCapsule(v),
  );

  for (let i = 0; i < vehicles.length; i++) {
    const a = vehicles[i];
    const ca = capsules[i];
    if (!ca || a.sinking) continue;
    const ma = VEHICLE_SPECS[a.kind].mass;

    for (let j = i + 1; j < vehicles.length; j++) {
      const b = vehicles[j];
      const cb = capsules[j];
      if (!cb || b.sinking) continue;
      if (isBoatVehicle(a.kind) !== isBoatVehicle(b.kind)) continue;
      if (a.driver === 'none' && a.speed < 0.5 && b.driver === 'none' && b.speed < 0.5) continue;
      // A plane up on a roof never touches traffic on the street below.
      if ((isPlaneVehicle(a.kind) || isPlaneVehicle(b.kind)) && Math.abs(a.z - b.z) > 20) continue;

      // Fast broad-phase check before checking 3-circle spine pairs
      const maxSpan = VEHICLE_SPECS[a.kind].length + VEHICLE_SPECS[b.kind].length;
      if ((b.x - a.x) ** 2 + (b.y - a.y) ** 2 > maxSpan * maxSpan) continue;

      const minDist = ca.r + cb.r;
      const minDistSq = minDist * minDist;
      const spineA = [
        [ca.c1x, ca.c1y],
        [a.x, a.y],
        [ca.c2x, ca.c2y],
      ];
      const spineB = [
        [cb.c1x, cb.c1y],
        [b.x, b.y],
        [cb.c2x, cb.c2y],
      ];

      let bestD2 = minDistSq;
      let bestDx = 0;
      let bestDy = 0;
      let hit = false;

      for (const [ax, ay] of spineA) {
        for (const [bx, by] of spineB) {
          const dx = bx - ax;
          const dy = by - ay;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestDx = dx;
            bestDy = dy;
            hit = true;
          }
        }
      }

      if (!hit) continue;

      const cdx = b.x - a.x;
      const cdy = b.y - a.y;
      let nx: number;
      let ny: number;
      let overlap: number;

      if (bestD2 < 1e-6 || bestDx * cdx + bestDy * cdy < 0) {
        const cd = Math.hypot(cdx, cdy);
        if (cd < 1e-4) {
          nx = 1;
          ny = 0;
        } else {
          nx = cdx / cd;
          ny = cdy / cd;
        }
        overlap = Math.min(minDist, minDist + Math.sqrt(bestD2));
      } else {
        const d = Math.sqrt(bestD2);
        nx = bestDx / d;
        ny = bestDy / d;
        overlap = minDist - d;
      }
      const mb = VEHICLE_SPECS[b.kind].mass;
      const totalMass = ma + mb;

      a.x -= nx * overlap * (mb / totalMass);
      a.y -= ny * overlap * (mb / totalMass);
      b.x += nx * overlap * (ma / totalMass);
      b.y += ny * overlap * (ma / totalMass);

      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * nx + rvy * ny;

      if (velAlongNormal < 0) {
        const impact = -velAlongNormal;
        const restitution = impact > 140 ? 0.45 : 0.25;
        const jImp = (-(1 + restitution) * velAlongNormal) / (1 / ma + 1 / mb);
        const ix = jImp * nx;
        const iy = jImp * ny;

        a.vx -= ix / ma;
        a.vy -= iy / ma;
        b.vx += ix / mb;
        b.vy += iy / mb;

        if (impact > 110) {
          a.vx *= 0.72;
          a.vy *= 0.72;
          b.vx *= 0.78;
          b.vy *= 0.78;

          const crossA = Math.cos(a.angle) * ny - Math.sin(a.angle) * nx;
          const crossB = Math.cos(b.angle) * (-ny) - Math.sin(b.angle) * (-nx);
          const spinScale = clamp(impact / 80, 0.8, 5.2);
          a.angularVelocity += clamp(crossA * spinScale * (mb / ma), -5.0, 5.0);
          b.angularVelocity += clamp(crossB * spinScale * (ma / mb), -6.0, 6.0);

          impacts.push({ a, b, impact });

          const dmgBase = (impact - 90) * 0.22;
          applyVehicleDamage(a, dmgBase * clamp(mb / ma, 0.55, 1.8), events);
          applyVehicleDamage(b, dmgBase * clamp(ma / mb, 0.55, 1.8), events);
          if (impact > 225) {
            if (a.driver === 'police') a.crashDazeTimer = 2.4;
            if (b.driver === 'police') b.crashDazeTimer = 2.4;
          }

          events.push({
            type: 'crash',
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            intensity: clamp(impact / 240, 0.45, 1.5),
            carColor: a.driver === 'player' ? b.color : a.color,
            isBuilding: false,
          });
        }

        a.speed = Math.hypot(a.vx, a.vy);
        b.speed = Math.hypot(b.vx, b.vy);
      }
    }
  }

  return impacts;
}

/** Fast-moving vehicles (`speed > 65`) eliminate pedestrians/officers on impact with red blocks. */
export function resolveVehicleVsNpcCollisions(
  vehicles: VehicleEntity[],
  npcs: NpcEntity[],
  events: WorldEvent[],
): PedHitResult[] {
  const hits: PedHitResult[] = [];

  for (let ni = npcs.length - 1; ni >= 0; ni--) {
    const npc = npcs[ni];
    if (npc.role === 'rogue_drone') continue;

    for (const v of vehicles) {
      if (v.speed < 65 || v.sinking || isBoatVehicle(v.kind) || Math.abs(npc.z - v.z) > 16) continue;
      const hitRadius = getVehicleCollisionRadius(v) + 8;
      const dx = npc.x - v.x;
      const dy = npc.y - v.y;
      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        hits.push({ vehicle: v, x: npc.x, y: npc.y, role: npc.role });
        events.push({
          type: 'ped_hit',
          x: npc.x,
          y: npc.y,
          vx: v.vx,
          vy: v.vy,
        });
        v.vx *= 0.94;
        v.vy *= 0.94;
        v.speed = Math.hypot(v.vx, v.vy);
        npcs.splice(ni, 1);
        break;
      }
    }
  }

  return hits;
}

const DRY_WATER = { inWater: false, depth: 0, kind: 'none' } as const;
const FALL_GRAVITY = 980;

/**
 * Keeps someone on foot on top of a roof after they move: taller parts of the building (a raised
 * section, a rooftop box, a taller neighbour) stop them like a wall, and walking off an edge drops
 * them to whatever is below. A long fall hurts but never kills.
 */
function stepPlayerOnRoof(
  player: PlayerState,
  prevX: number,
  prevY: number,
  city: CityMap,
  dt: number,
  events: WorldEvent[],
): void {
  const reach = player.z + ROOF_STEP;
  let surfZ = city.getStandingSurfaceAt(player.x, player.y);
  if (surfZ > reach) {
    // Slide along the obstacle when only one direction is blocked.
    if (city.getStandingSurfaceAt(player.x, prevY) <= reach) {
      player.y = prevY;
      player.vy = 0;
    } else if (city.getStandingSurfaceAt(prevX, player.y) <= reach) {
      player.x = prevX;
      player.vx = 0;
    } else {
      player.x = prevX;
      player.y = prevY;
      player.vx = 0;
      player.vy = 0;
    }
    surfZ = city.getStandingSurfaceAt(player.x, player.y);
  }

  const falling = (player.fallVz ?? 0) > 0;
  if (!falling && surfZ >= player.z - ROOF_STEP) {
    player.z = surfZ;
    return;
  }
  if (!falling) {
    player.fallVz = 1;
    player.fallFromZ = player.z;
  }
  player.fallVz = Math.min(900, (player.fallVz ?? 1) + FALL_GRAVITY * dt);
  player.z -= player.fallVz * dt;
  if (player.z > surfZ) return;

  // Landed.
  const drop = (player.fallFromZ ?? player.z) - surfZ;
  player.z = surfZ;
  player.fallVz = 0;
  player.fallFromZ = undefined;
  const dmg = Math.min(40, Math.max(0, (drop - 60) * 0.3));
  if (dmg > 0 && player.invulnTimer <= 0) {
    player.health = Math.max(1, player.health - dmg);
    events.push({ type: 'toast', text: 'OOF! THAT WAS A LONG WAY DOWN', tone: 'alert' });
  }
  if (surfZ <= city.getBridgeDeckElevation(player.x, player.y, player.z) + ROOF_STEP) {
    const res = city.resolveCircleCollision(player.x, player.y, PLAYER_RADIUS);
    player.x = res.x;
    player.y = res.y;
  }
}

/** Room a person needs under a bridge (the span's underside is 28 up; the ramps are solid). */
const PERSON_HEADROOM = 18;

/**
 * Under a bridge, the solid approach ramps are walls: walking or swimming into one stops you
 * (sliding along it when only one direction is blocked) instead of lifting you onto its deck.
 */
function blockAtBridgeUndersides(player: PlayerState, prevX: number, prevY: number, city: CityMap): void {
  const blocked = (x: number, y: number): boolean =>
    city.getBridgeCeilingAt(x, y, player.z) < player.z + PERSON_HEADROOM;
  if (!blocked(player.x, player.y) || blocked(prevX, prevY)) return;
  if (!blocked(player.x, prevY)) {
    player.y = prevY;
    player.vy = 0;
  } else if (!blocked(prevX, player.y)) {
    player.x = prevX;
    player.vx = 0;
  } else {
    player.x = prevX;
    player.y = prevY;
    player.vx = 0;
    player.vy = 0;
  }
}

/**
 * Moves Jon Jon on foot OR swimming in the ocean/river/pond, respecting Energy fatigue!
 * - Low Energy (< 25) makes Jon Jon noticeably slower on foot (harder to outrun cops!).
 * - Entering deep water automatically transitions Jon Jon into swimming so he can swim to shore.
 */
export function stepPlayerOnFoot(
  player: PlayerState,
  moveX: number,
  moveY: number,
  sprint: boolean,
  aimWorldX: number,
  aimWorldY: number,
  lockAimFacing: boolean,
  city: CityMap,
  vehicles: VehicleEntity[],
  dt: number,
  events: WorldEvent[],
): void {
  const len = Math.hypot(moveX, moveY);
  const nx = len > 1e-4 ? moveX / len : 0;
  const ny = len > 1e-4 ? moveY / len : 0;

  // Up on a roof (or dropping off one): the roof is the floor and its edges are drops.
  // Bridges are looked at from where Jon Jon is: on the deck he walks it; down in the water or on
  // the bank under it, the deck is overhead and he stays below.
  const upHigh =
    (player.fallVz ?? 0) > 0 ||
    player.z > city.getBridgeDeckElevation(player.x, player.y, player.z) + ROOF_STEP;
  const water = upHigh ? DRY_WATER : city.getWaterInfoAt(player.x, player.y, player.z);
  const wasSwimming = player.isSwimming;
  const wasDry = player.z === 0 && !wasSwimming;
  player.isSwimming = water.inWater && water.depth >= 0.95 && water.kind !== 'fountain';

  if (player.isSwimming && !wasSwimming) {
    events.push({ type: 'water_splash', x: player.x, y: player.y, intensity: 1.05 });
  } else if (water.inWater && wasDry) {
    events.push({ type: 'water_splash', x: player.x, y: player.y, intensity: 0.72 });
  }

  // Energy management: running & swimming gradually drain energy; calm walking/standing recovers modestly
  const canSprint = sprint && len > 0.1 && player.energy > 0 && !player.jacking;
  if (canSprint) {
    player.energy = Math.max(0, player.energy - (player.isSwimming ? 7.5 : 6.5) * dt);
  } else if (player.isSwimming && len > 0.1) {
    player.energy = Math.max(0, player.energy - 2.5 * dt);
  } else {
    player.energy = Math.min(player.maxEnergy, player.energy + (len < 0.1 ? 2.2 : 0.6) * dt);
  }
  player.stamina = player.energy;

  // Low energy (< 25) leaves Jon Jon fatigued & noticeably slower until he rests or grabs food!
  const fatigueMult = player.energy < 25 ? 0.65 : 1.0;
  const speedMult = (1 + player.upgrades.speedLevel * 0.08) * fatigueMult;

  let baseSpeed = canSprint ? 210 : 140;
  if (player.isSwimming) {
    baseSpeed = canSprint ? 106 : 75;
    player.z = -5.5;
    if (len > 0.1 && Math.random() < 0.065) {
      events.push({ type: 'water_splash', x: player.x, y: player.y, intensity: 0.35 });
    }
  } else if (water.inWater) {
    // Wading through Vault Water Fountain or shallow surf!
    baseSpeed *= 0.72;
    player.z = water.kind === 'fountain' ? 1.0 : -1.0;
    if (len > 0.1 && Math.random() < 0.075) {
      events.push({ type: 'water_splash', x: player.x, y: player.y, intensity: 0.48 });
    }
  } else if (!upHigh) {
    // Somehow inside a solid approach ramp (e.g. put down at street level on one): climb onto it.
    const insideRamp = city.getBridgeCeilingAt(player.x, player.y, player.z) < player.z + PERSON_HEADROOM;
    player.z = insideRamp
      ? city.getBridgeDeckElevation(player.x, player.y)
      : city.getBridgeDeckElevation(player.x, player.y, player.z);
  }

  const maxSpeed = baseSpeed * speedMult;
  const targetVx = nx * maxSpeed;
  const targetVy = ny * maxSpeed;
  const accelLerp = 1 - Math.exp(-(player.isSwimming ? 7 : 15) * dt);
  player.vx += (targetVx - player.vx) * accelLerp;
  player.vy += (targetVy - player.vy) * accelLerp;

  const prevX = player.x;
  const prevY = player.y;
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  if (upHigh) stepPlayerOnRoof(player, prevX, prevY, city, dt, events);
  else blockAtBridgeUndersides(player, prevX, prevY, city);

  const aimDist = dist(player.x, player.y, aimWorldX, aimWorldY);
  if (lockAimFacing && !player.isSwimming && aimDist > 8) {
    player.angle = Math.atan2(aimWorldY - player.y, aimWorldX - player.x);
  } else if (len > 0.1) {
    const moveAngle = Math.atan2(ny, nx);
    player.angle = lerpAngle(player.angle, moveAngle, 1 - Math.exp(-14 * dt));
  }

  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 10) {
    player.stepPhase += speed * dt * (player.isSwimming ? 0.09 : 0.065);
  }

  if (!upHigh) {
    const res = city.resolveCircleCollision(player.x, player.y, PLAYER_RADIUS);
    player.x = res.x;
    player.y = res.y;
  }

  for (const v of vehicles) {
    if (v.sinking || Math.abs(player.z - v.z) > 16) continue;
    const minDist = PLAYER_RADIUS + getVehicleCollisionRadius(v) * 0.85;
    const dx = player.x - v.x;
    const dy = player.y - v.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < minDist * minDist && d2 > 1e-5) {
      const d = Math.sqrt(d2);
      const push = minDist - d;
      player.x += (dx / d) * push;
      player.y += (dy / d) * push;
    }
  }
}

const PROP_RADIUS: Record<DynamicPropEntity['kind'], number> = {
  umbrella: 14,
  beach_chair: 12,
  bench: 16,
  lifeguard: 22,
  tailgate_canopy: 22,
  tailgate_grill_prop: 12,
  tailgate_cooler: 10,
  tailgate_table: 16,
  tailgate_speaker: 11,
  tailgate_chair: 10,
};

function randSpin(min: number, max: number): number {
  return (Math.random() < 0.5 ? -1 : 1) * (min + Math.random() * (max - min));
}

/**
 * Launches beach umbrellas, loungers, lifeguard stands & benches tumbling skyward when cars plow
 * through them, then lets them arc under gravity, bounce on the sand, and settle knocked over.
 */
export function stepDynamicProps(
  props: DynamicPropEntity[],
  vehicles: VehicleEntity[],
  player: PlayerState,
  dt: number,
  events: WorldEvent[],
): void {
  for (const prop of props) {
    const pr = PROP_RADIUS[prop.kind];

    // 1. Vehicle impacts launch props into the air
    if (prop.z < 26 && prop.vz < 40) {
      for (const v of vehicles) {
        if (v.sinking || v.wrecked || v.speed <= 16 || v.z > PLANE_CLEARANCE_Z) continue;
        const hitR = getVehicleCollisionRadius(v) + pr;
        const dx = prop.x - v.x;
        const dy = prop.y - v.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > hitR * hitR) continue;

        const d = Math.sqrt(d2) || 1;
        const dirX = dx / d;
        const dirY = dy / d;
        const speedFactor = clamp(v.speed / 210, 0.45, 2.2);
        const heavy =
          prop.kind === 'lifeguard' ||
          prop.kind === 'bench' ||
          prop.kind === 'tailgate_canopy' ||
          prop.kind === 'tailgate_table';
        if (heavy) {
          const push = 65 + speedFactor * 55;
          prop.vz = 115 + speedFactor * 115;
          prop.vx = v.vx * 0.95 + dirX * push;
          prop.vy = v.vy * 0.95 + dirY * push;
          prop.rotVx = randSpin(3.5, 7.5);
          prop.rotVy = randSpin(3.5, 7.5);
          prop.rotVz = randSpin(3.5, 7.5);
          const drag = prop.kind === 'lifeguard' ? 0.93 : 0.96;
          v.vx *= drag;
          v.vy *= drag;
        } else {
          const push = 85 + speedFactor * 70;
          prop.vz = 165 + speedFactor * 155;
          prop.vx = v.vx * 1.15 + dirX * push;
          prop.vy = v.vy * 1.15 + dirY * push;
          prop.rotVx = randSpin(6, 13);
          prop.rotVy = randSpin(6, 13);
          prop.rotVz = randSpin(6, 13);
          v.vx *= 0.985;
          v.vy *= 0.985;
        }
        v.speed = Math.hypot(v.vx, v.vy);
        prop.z = Math.max(prop.z, 3);
        prop.knocked = true;
        prop.settled = false;
        prop.resetTimer = 45;
        events.push({
          type: 'prop_smash',
          x: prop.x,
          y: prop.y,
          kind: prop.kind,
          color: prop.color,
          intensity: clamp(speedFactor * 0.75, 0.3, 1),
        });
        break;
      }
    }

    // 2. Sprinting on foot playfully bumps light props over
    if (
      !player.vehicleId &&
      !prop.knocked &&
      (prop.kind === 'umbrella' ||
        prop.kind === 'beach_chair' ||
        prop.kind === 'tailgate_cooler' ||
        prop.kind === 'tailgate_chair' ||
        prop.kind === 'tailgate_speaker') &&
      Math.hypot(player.vx, player.vy) > 90 &&
      dist(player.x, player.y, prop.x, prop.y) < pr + PLAYER_RADIUS
    ) {
      const a = Math.atan2(prop.y - player.y, prop.x - player.x);
      prop.vz = 75;
      prop.vx = Math.cos(a) * 70 + player.vx * 0.4;
      prop.vy = Math.sin(a) * 70 + player.vy * 0.4;
      prop.rotVx = randSpin(3, 6);
      prop.rotVz = randSpin(3, 6);
      prop.z = 3;
      prop.knocked = true;
      prop.settled = false;
      prop.resetTimer = 45;
      events.push({ type: 'prop_smash', x: prop.x, y: prop.y, kind: prop.kind, color: prop.color, intensity: 0.3 });
    }

    // 3. Ballistic flight, tumble, bounce & settle
    if (prop.knocked && !prop.settled) {
      prop.vz -= 420 * dt;
      prop.x += prop.vx * dt;
      prop.y += prop.vy * dt;
      prop.z += prop.vz * dt;
      prop.rotX += prop.rotVx * dt;
      prop.rotY += prop.rotVy * dt;
      prop.rotZ += prop.rotVz * dt;

      if (prop.z <= 2.5) {
        prop.z = 2.5;
        if (Math.abs(prop.vz) > 40) {
          prop.vz = -prop.vz * 0.38;
          prop.vx *= 0.62;
          prop.vy *= 0.62;
          prop.rotVx *= 0.55;
          prop.rotVy *= 0.55;
          prop.rotVz *= 0.55;
        } else {
          // Come to rest lying on its side
          prop.z = prop.kind === 'lifeguard' || prop.kind === 'tailgate_canopy' ? 6 : 2.5;
          prop.vx = prop.vy = prop.vz = 0;
          prop.rotVx = prop.rotVy = prop.rotVz = 0;
          prop.rotX = Math.PI / 2 * (prop.rotX >= 0 ? 1 : -1);
          prop.rotZ = 0;
          prop.settled = true;
        }
      }
    }

    // 4. Quietly restore knocked props once Jon Jon is far away
    if (prop.knocked) {
      prop.resetTimer -= dt;
      if (prop.resetTimer <= 0 && dist(player.x, player.y, prop.homeX, prop.homeY) > 750) {
        prop.x = prop.homeX;
        prop.y = prop.homeY;
        prop.z = 0;
        prop.vx = prop.vy = prop.vz = 0;
        prop.angle = prop.homeAngle;
        prop.rotX = prop.rotY = prop.rotZ = 0;
        prop.rotVx = prop.rotVy = prop.rotVz = 0;
        prop.knocked = false;
        prop.settled = false;
      }
    }
  }
}
