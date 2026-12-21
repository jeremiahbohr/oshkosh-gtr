/**
 * The Fox River's course through Oshkosh: one smooth curve from Lake Butte des Morts to Lake
 * Winnebago, running diagonally (NW -> SE) through the street grid in gentle bends.
 *
 * The curve passes through every river bridge and runs straight and square under each one, so
 * the bridges, their ramps, the drawbridge and every street stay exactly where they are. Between
 * bridges it bends smoothly (no right-angle corners), which keeps a boat easy to steer.
 */

import type { Vec2 } from '../shared/types';

const SOUTH: Vec2 = { x: 0, y: 1 };
const EAST: Vec2 = { x: 1, y: 0 };

/**
 * Where the river crosses each street (the bridge centres in OshkoshBlueprint) and which way it
 * flows there, square to that street. First and last points sit inside the two lakes.
 */
const FOX_RIVER_WAYPOINTS: { p: Vec2; dir: Vec2; bridge: boolean }[] = [
  { p: { x: 2780, y: 1660 }, dir: SOUTH, bridge: false }, // Lake Butte des Morts
  { p: { x: 2802, y: 1860 }, dir: SOUTH, bridge: true }, // New York Ave
  { p: { x: 2860, y: 2520 }, dir: SOUTH, bridge: true }, // Irving Ave
  { p: { x: 3260, y: 2855 }, dir: EAST, bridge: true }, // Knapp St
  { p: { x: 3700, y: 3180 }, dir: SOUTH, bridge: true }, // Waugoo / Athens
  { p: { x: 4120, y: 3530 }, dir: EAST, bridge: true }, // Jackson St
  { p: { x: 4578, y: 3840 }, dir: SOUTH, bridge: true }, // Otter Ave
  { p: { x: 5020, y: 4215 }, dir: EAST, bridge: true }, // Main St drawbridge
  { p: { x: 5820, y: 4220 }, dir: EAST, bridge: true }, // Jefferson St
  { p: { x: 6200, y: 4580 }, dir: SOUTH, bridge: true }, // Brooklyn 6th Ave
  { p: { x: 6560, y: 4942 }, dir: EAST, bridge: true }, // Bowen St
  { p: { x: 7240, y: 4946 }, dir: EAST, bridge: true }, // Marina mouth
  { p: { x: 7980, y: 4950 }, dir: EAST, bridge: false }, // Lake Winnebago
];

/** Straight run of river on each side of a bridge centre, so the water meets the bridge square. */
const STRAIGHT_UNDER_BRIDGE = 55;
/** Tangent length as a share of the distance between points: higher = rounder bends. */
const BEND_FULLNESS = 1.2;
/** Roughly how far apart (world units) the points of the finished polyline are. */
const SAMPLE_STEP = 40;

/** Builds the dense polyline of the river's centre line (about 180 points). */
export function buildFoxRiverPoints(): Vec2[] {
  const keys: { p: Vec2; dir: Vec2 }[] = [];
  for (const w of FOX_RIVER_WAYPOINTS) {
    if (w.bridge) {
      keys.push({ p: { x: w.p.x - w.dir.x * STRAIGHT_UNDER_BRIDGE, y: w.p.y - w.dir.y * STRAIGHT_UNDER_BRIDGE }, dir: w.dir });
      keys.push({ p: { x: w.p.x + w.dir.x * STRAIGHT_UNDER_BRIDGE, y: w.p.y + w.dir.y * STRAIGHT_UNDER_BRIDGE }, dir: w.dir });
    } else {
      keys.push({ p: w.p, dir: w.dir });
    }
  }

  const out: Vec2[] = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    const chord = Math.hypot(b.p.x - a.p.x, b.p.y - a.p.y);
    const tan = chord * BEND_FULLNESS;
    const n = Math.max(2, Math.round(chord / SAMPLE_STEP));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      out.push({
        x: Math.round((h00 * a.p.x + h10 * tan * a.dir.x + h01 * b.p.x + h11 * tan * b.dir.x) * 10) / 10,
        y: Math.round((h00 * a.p.y + h10 * tan * a.dir.y + h01 * b.p.y + h11 * tan * b.dir.y) * 10) / 10,
      });
    }
  }
  const last = keys[keys.length - 1].p;
  out.push({ x: last.x, y: last.y });
  return out;
}
