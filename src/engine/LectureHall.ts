/**
 * LectureHall — the pit-style lecture hall inside the Fox Valley Campus academic hall.
 *
 * Like every other enterable room it sits off the map (west of x = 0). You come in at the top
 * landing at the back (south) and walk down the stepped side and centre aisles to the stage
 * in the pit, where the projector screen, lectern and demo table are. Six tiers of black seats
 * with desk counters rise from the stage to the landing.
 *
 * Loose furniture (lectern, rolling chairs, projector cart, trash cans, a plant and a flip-chart
 * easel) tips over when you walk or run into it, shove it, or when another piece slides into it,
 * and slides down the aisle steps if pushed off a ledge.
 *
 * Pure data and logic with zero Three.js, DOM, or Audio imports.
 */

import { clamp, dist } from '../shared/math';
import type { LectureHallProp, PlayerState, WorldEvent } from '../shared/types';

export interface LectureRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const MIN_X = -2640;
const MAX_X = -2160;
const MIN_Y = 8380;
const MAX_Y = 8800;
/** Stage (pit floor) runs from the screen wall down to here. */
const STAGE_MAX_Y = 8500;
const TIER_DEPTH = 40;
const TIER_RISE = 9;
const TIERS = 6;
/** Back landing (entry level) starts here. */
const LANDING_MIN_Y = STAGE_MAX_Y + TIER_DEPTH * TIERS; // 8740
const LANDING_Z = TIER_RISE * (TIERS + 1); // 63
/** Seat blocks between the side aisles and the centre aisle. */
const SEAT_BLOCKS: Array<{ minX: number; maxX: number }> = [
  { minX: -2588, maxX: -2424 },
  { minX: -2376, maxX: -2212 },
];

const seatRowObstacles: LectureRect[] = [];
for (let k = 0; k < TIERS; k++) {
  for (const b of SEAT_BLOCKS) {
    seatRowObstacles.push({
      minX: b.minX,
      maxX: b.maxX,
      minY: STAGE_MAX_Y + k * TIER_DEPTH,
      maxY: STAGE_MAX_Y + (k + 1) * TIER_DEPTH,
    });
  }
}

const DEMO_TABLE: LectureRect = { minX: -2448, maxX: -2352, minY: 8440, maxY: 8462 };

export const LECTURE_HALL_INTERIOR = {
  centerX: (MIN_X + MAX_X) / 2,
  centerY: (MIN_Y + MAX_Y) / 2,
  minX: MIN_X,
  maxX: MAX_X,
  minY: MIN_Y,
  maxY: MAX_Y,
  ceilingY: 150,
  stageMaxY: STAGE_MAX_Y,
  tierDepth: TIER_DEPTH,
  tierRise: TIER_RISE,
  tiers: TIERS,
  landingMinY: LANDING_MIN_Y,
  landingZ: LANDING_Z,
  seatBlocks: SEAT_BLOCKS,
  demoTable: DEMO_TABLE,
  /** Projector screen on the north wall above the stage. */
  screen: { x: -2400, width: 190, height: 100, bottomZ: 24 },
  entrySpawn: { x: -2400, y: 8768, angle: -Math.PI / 2 },
  exitDoor: { x: -2400, y: 8788 },
  obstacles: [...seatRowObstacles, DEMO_TABLE] as LectureRect[],
};

/** Floor height (above the stage) at a point in the hall: stage, a seating tier step, or the landing. */
export function lectureFloorHeightAt(_x: number, y: number): number {
  if (y < STAGE_MAX_Y) return 0;
  if (y >= LANDING_MIN_Y) return LANDING_Z;
  const k = Math.floor((y - STAGE_MAX_Y) / TIER_DEPTH);
  return TIER_RISE * (k + 1);
}

interface PropSpec {
  kind: LectureHallProp['kind'];
  x: number;
  y: number;
  angle: number;
}

const PROP_SPECS: PropSpec[] = [
  { kind: 'lectern', x: -2486, y: 8468, angle: Math.PI / 2 - 0.35 },
  { kind: 'chair', x: -2430, y: 8478, angle: -Math.PI / 2 },
  { kind: 'chair', x: -2370, y: 8478, angle: -Math.PI / 2 },
  { kind: 'cart', x: -2318, y: 8476, angle: -Math.PI / 2 },
  { kind: 'easel', x: -2228, y: 8416, angle: Math.PI / 2 + 0.5 },
  { kind: 'plant', x: -2614, y: 8402, angle: 0 },
  { kind: 'plant', x: -2186, y: 8478, angle: 1.2 },
  { kind: 'trash', x: -2612, y: 8486, angle: 0 },
  { kind: 'trash', x: -2448, y: 8778, angle: 0 },
  { kind: 'trash', x: -2352, y: 8778, angle: 0.6 },
];

/** Footprint radius of each kind (for bumps and walls). */
export const LECTURE_PROP_RADIUS: Record<LectureHallProp['kind'], number> = {
  lectern: 10,
  chair: 8,
  cart: 10,
  trash: 6,
  plant: 7,
  easel: 9,
};

/** Heavier pieces need a firmer push and slide less. */
const PROP_MASS: Record<LectureHallProp['kind'], number> = {
  lectern: 1.6,
  chair: 0.8,
  cart: 1.3,
  trash: 0.6,
  plant: 1.0,
  easel: 0.9,
};

/** Fresh, standing furniture for a new visit (a custodian tidies up between visits). */
export function createLectureHallProps(): LectureHallProp[] {
  return PROP_SPECS.map((sp, i) => ({
    id: `lecture_${sp.kind}_${i}`,
    kind: sp.kind,
    x: sp.x,
    y: sp.y,
    z: lectureFloorHeightAt(sp.x, sp.y),
    angle: sp.angle,
    vx: 0,
    vy: 0,
    vz: 0,
    fallDir: 0,
    tilt: 0,
    tiltVel: 0,
    knocked: false,
  }));
}

function pushOutOfRect(p: LectureHallProp, r: number, rect: LectureRect): boolean {
  const cx = clamp(p.x, rect.minX, rect.maxX);
  const cy = clamp(p.y, rect.minY, rect.maxY);
  const dx = p.x - cx;
  const dy = p.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return false;
  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    p.x = cx + (dx / d) * r;
    p.y = cy + (dy / d) * r;
    // Bounce off the face it hit
    if (Math.abs(dx) > Math.abs(dy)) p.vx = -p.vx * 0.35;
    else p.vy = -p.vy * 0.35;
  } else {
    // Centre inside the rect: push out the shortest way
    const left = p.x - rect.minX;
    const right = rect.maxX - p.x;
    const top = p.y - rect.minY;
    const bottom = rect.maxY - p.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) p.x = rect.minX - r;
    else if (m === right) p.x = rect.maxX + r;
    else if (m === top) p.y = rect.minY - r;
    else p.y = rect.maxY + r;
    p.vx *= -0.3;
    p.vy *= -0.3;
  }
  return true;
}

function knock(p: LectureHallProp, dirX: number, dirY: number, speed: number, events: WorldEvent[]): void {
  const len = Math.hypot(dirX, dirY) || 1;
  const nx = dirX / len;
  const ny = dirY / len;
  const shove = speed / PROP_MASS[p.kind];
  p.knocked = true;
  p.fallDir = Math.atan2(ny, nx);
  p.vx += nx * shove;
  p.vy += ny * shove;
  p.vz = Math.max(p.vz, Math.min(60, shove * 0.25));
  p.tiltVel = Math.max(p.tiltVel, 1.2 + Math.min(3.5, shove / 60));
  events.push({
    type: 'prop_smash',
    x: p.x,
    y: p.y,
    kind: p.kind === 'chair' || p.kind === 'trash' ? 'tailgate_chair' : 'tailgate_table',
    color: p.kind === 'plant' ? '#3f6212' : p.kind === 'trash' ? '#1f2937' : '#a16207',
    intensity: clamp(shove / 160, 0.25, 0.9),
  });
}

/**
 * Bumps, shoves, tumbles and slides the hall's loose furniture for one step.
 * `shove` is true on the frame the player swings (attack button) at whatever is in front of them.
 */
export function stepLectureHallProps(
  props: LectureHallProp[],
  player: PlayerState,
  dt: number,
  shove: boolean,
  events: WorldEvent[],
): void {
  const playerSpeed = Math.hypot(player.vx, player.vy);
  const fx = Math.cos(player.angle);
  const fy = Math.sin(player.angle);

  for (const p of props) {
    const r = LECTURE_PROP_RADIUS[p.kind];
    const sameLevel = Math.abs(p.z - player.z) < 7;

    // Walking or running into it tips it over the way you are going
    if (sameLevel && playerSpeed > 30) {
      const d = dist(player.x, player.y, p.x, p.y);
      if (d < r + 11) {
        const awayX = p.x - player.x;
        const awayY = p.y - player.y;
        if (!p.knocked || Math.hypot(p.vx, p.vy) < 20) {
          knock(p, player.vx / playerSpeed + awayX / (d || 1), player.vy / playerSpeed + awayY / (d || 1), playerSpeed * 0.75, events);
        }
      }
    }

    // A shove or punch sends whatever is just in front of you flying
    if (shove && sameLevel) {
      const dx = p.x - player.x;
      const dy = p.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < r + 30 && (dx * fx + dy * fy) / (d || 1) > 0.35) {
        knock(p, dx + fx * 20, dy + fy * 20, 190, events);
      }
    }
  }

  // Furniture sliding into other furniture knocks it over too
  for (const a of props) {
    const sp = Math.hypot(a.vx, a.vy);
    if (!a.knocked || sp < 25) continue;
    for (const b of props) {
      if (b === a || b.knocked || Math.abs(a.z - b.z) > 7) continue;
      const d = dist(a.x, a.y, b.x, b.y);
      if (d < LECTURE_PROP_RADIUS[a.kind] + LECTURE_PROP_RADIUS[b.kind]) {
        knock(b, a.vx, a.vy, sp * 0.6, events);
        a.vx *= 0.5;
        a.vy *= 0.5;
      }
    }
  }

  for (const p of props) {
    if (!p.knocked) continue;
    const r = LECTURE_PROP_RADIUS[p.kind];

    // Tip over, with a small bounce when it hits the floor
    if (p.tilt < Math.PI / 2 || Math.abs(p.tiltVel) > 0.01) {
      p.tiltVel += (6 + 9 * Math.sin(p.tilt)) * dt;
      p.tilt += p.tiltVel * dt;
      if (p.tilt >= Math.PI / 2) {
        p.tilt = Math.PI / 2;
        p.tiltVel = Math.abs(p.tiltVel) > 1.2 ? -p.tiltVel * 0.22 : 0;
      }
    }

    // Slide, dropping down a step if it goes over a ledge and stopping against a riser
    const prevX = p.x;
    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const ground = lectureFloorHeightAt(p.x, p.y);
    if (ground > p.z + 2) {
      p.x = prevX;
      p.y = prevY;
      p.vy = -p.vy * 0.3;
      p.vx *= 0.6;
    }
    const floorHere = lectureFloorHeightAt(p.x, p.y);
    if (p.z > floorHere || p.vz > 0) {
      p.vz -= 420 * dt;
      p.z += p.vz * dt;
      if (p.z <= floorHere) {
        p.z = floorHere;
        p.vz = Math.abs(p.vz) > 50 ? -p.vz * 0.25 : 0;
      }
    } else {
      p.z = floorHere;
    }
    const onFloor = p.z <= floorHere + 0.01;
    const friction = onFloor ? (p.tilt > 1.2 ? 4.2 : 2.2) : 0.2;
    const k = Math.exp(-friction * dt);
    p.vx *= k;
    p.vy *= k;
    if (Math.hypot(p.vx, p.vy) < 1.5) {
      p.vx = 0;
      p.vy = 0;
    }

    // Walls, seat rows and the demo table
    p.x = clamp(p.x, MIN_X + r, MAX_X - r);
    p.y = clamp(p.y, MIN_Y + r, MAX_Y - r);
    if (p.x <= MIN_X + r || p.x >= MAX_X - r) p.vx = -p.vx * 0.35;
    if (p.y <= MIN_Y + r || p.y >= MAX_Y - r) p.vy = -p.vy * 0.35;
    for (const rect of LECTURE_HALL_INTERIOR.obstacles) pushOutOfRect(p, r, rect);
  }
}
