/**
 * Pure 2D/2.5D math helpers used by simulation and rendering.
 * Keeps angular wrap-around, clamping, and collision geometry out of higher-level game code.
 */

export const TAU = Math.PI * 2;

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/** Normalizes any angle in radians into [-PI, PI]. */
export function normalizeAngle(angle: number): number {
  let a = angle % TAU;
  if (a > Math.PI) a -= TAU;
  if (a < -Math.PI) a += TAU;
  return a;
}

/** Shortest signed angular delta from `from` to `to` in [-PI, PI]. */
export function angleDiff(from: number, to: number): number {
  return normalizeAngle(to - from);
}

export function lerpAngle(from: number, to: number, t: number): number {
  return normalizeAngle(from + angleDiff(from, to) * t);
}

/** Deterministic PRNG (Mulberry32) so the city layout is 100% reproducible across sessions and saves. */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Resolves a circle against an axis-aligned rectangle.
 * Returns the minimum push-out vector `{ dx, dy, hit }`, or zero vector if disjoint.
 */
export function resolveCircleVsRect(
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): { hit: boolean; dx: number; dy: number } {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const vx = cx - closestX;
  const vy = cy - closestY;
  const d2 = vx * vx + vy * vy;

  if (d2 >= radius * radius) {
    return { hit: false, dx: 0, dy: 0 };
  }

  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    const push = radius - d;
    return { hit: true, dx: (vx / d) * push, dy: (vy / d) * push };
  }

  // Circle center is inside the rectangle; push out along the shallowest axis.
  const left = cx - rx;
  const right = rx + rw - cx;
  const top = cy - ry;
  const bottom = ry + rh - cy;
  const minPen = Math.min(left, right, top, bottom);

  if (minPen === left) return { hit: true, dx: -(left + radius), dy: 0 };
  if (minPen === right) return { hit: true, dx: right + radius, dy: 0 };
  if (minPen === top) return { hit: true, dx: 0, dy: -(top + radius) };
  return { hit: true, dx: 0, dy: bottom + radius };
}

export function pointInRect(
  px: number,
  py: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  return px >= rx && px <= rx + rw && py >= ry && py <= ry + rh;
}
