/**
 * FoxValleyCampus — layout of the Fox Valley Campus on Oshkosh's north bank.
 *
 * The campus fills the block between Knapp St (x 3260) and Jackson St (x 4120), from
 * New York Ave (y 1860) down to Irving Ave (y 2520), plus the dry corner south of Irving by
 * Jackson St:
 * - the brick academic hall along the north of the block, facing south onto the quad
 * - the quad lawn with crossing walks, a small plaza and benches, and the "FOX VALLEY CAMPUS"
 *   monument sign out front on Irving Ave
 * - the two-story Delta Delta Delta house facing Irving Ave, with its letters sign in the yard
 * - Weber Hall, the three-story brick dorm facing Jackson St south of Irving
 * - spots where students hang out (shared by the traffic system and the renderer)
 *
 * Pure data with zero Three.js, DOM, or Audio imports.
 */

import { pointInRect } from '../shared/math';
import type { Building, CampusStudentStyle, PalmTree, PointOfInterest, Vec2 } from '../shared/types';

export interface CampusRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CampusStudentSpot {
  x: number;
  y: number;
  /** Facing angle in world space (atan2 of the look direction). */
  angle: number;
  style: CampusStudentStyle;
}

export interface CampusBench {
  x: number;
  y: number;
  /** Direction a person sitting on the bench faces. */
  angle: number;
}

/** Academic hall footprint (front faces south onto the quad). */
const HALL: CampusRect = { x: 3400, y: 2000, w: 340, h: 136 };
/** Quad lawn in front of the hall, running down to the Irving Ave sidewalk. */
const QUAD: CampusRect = { x: 3396, y: 2158, w: 348, h: 278 };
const MAIN_WALK_X = HALL.x + HALL.w / 2;
const PLAZA: Vec2 & { r: number } = { x: MAIN_WALK_X, y: 2298, r: 30 };
/** Two-story Delta Delta Delta house (front porch faces Irving Ave). */
const TRI_DELT: CampusRect = { x: 3800, y: 2240, w: 176, h: 130 };
/** Three-story Weber Hall dorm (front faces Jackson St). */
const WEBER: CampusRect = { x: 3856, y: 2660, w: 130, h: 380 };

const BENCHES: CampusBench[] = [
  { x: PLAZA.x - 62, y: PLAZA.y, angle: 0 },
  { x: PLAZA.x + 62, y: PLAZA.y, angle: Math.PI },
  { x: MAIN_WALK_X - 26, y: 2200, angle: 0 },
  { x: MAIN_WALK_X + 26, y: 2385, angle: Math.PI },
];

/** People around `center` at `radius`, each facing the middle. */
function circleOf(cx: number, cy: number, radius: number, styles: CampusStudentStyle[], turn = 0): CampusStudentSpot[] {
  return styles.map((style, i) => {
    const a = turn + (i / styles.length) * Math.PI * 2;
    return { x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius, angle: a + Math.PI, style };
  });
}

const STUDENT_SPOTS: CampusStudentSpot[] = [
  // Sitting in a circle on the grass, west lawn
  ...circleOf(3452, 2252, 15, ['sit_grass', 'sit_grass', 'sit_grass', 'sit_grass'], 0.4),
  // Standing and talking, east lawn
  ...circleOf(3690, 2262, 13, ['chat', 'laugh', 'coffee'], 0.9),
  // Frisbee across the main walk on the south lawn
  { x: 3502, y: 2408, angle: 0, style: 'toss' },
  { x: 3640, y: 2408, angle: Math.PI, style: 'toss' },
  // On the plaza benches, with a friend standing by
  { x: BENCHES[0].x, y: BENCHES[0].y - 7, angle: 0, style: 'sit_bench' },
  { x: BENCHES[0].x, y: BENCHES[0].y + 7, angle: 0, style: 'sit_bench' },
  { x: BENCHES[1].x, y: BENCHES[1].y - 6, angle: Math.PI, style: 'sit_bench' },
  { x: BENCHES[1].x - 14, y: BENCHES[1].y + 12, angle: Math.PI * 0.9, style: 'phone' },
  // Out front of the hall doors between classes
  ...circleOf(MAIN_WALK_X + 46, 2166, 12, ['phone', 'chat', 'coffee'], 0.2),
  // Two sitting in the sun on the east lawn, one standing
  { x: 3684, y: 2348, angle: 0, style: 'sit_grass' },
  { x: 3712, y: 2348, angle: Math.PI, style: 'sit_grass' },
  { x: 3698, y: 2332, angle: Math.PI / 2, style: 'laugh' },
  // Front yard of the Tri Delt house
  ...circleOf(3850, 2404, 13, ['laugh', 'chat', 'phone'], 1.3),
  // Outside the Weber Hall doors on Jackson St
  ...circleOf(4012, 2846, 11, ['chat', 'coffee'], 0.3),
];

/** Trees placed by hand around the quad, the Tri Delt yard and Weber Hall. */
const CAMPUS_TREES: Array<Vec2 & { r: number }> = [
  { x: 3412, y: 2178, r: 20 },
  { x: 3412, y: 2300, r: 22 },
  { x: 3412, y: 2424, r: 19 },
  { x: 3728, y: 2178, r: 21 },
  { x: 3728, y: 2300, r: 19 },
  { x: 3728, y: 2426, r: 22 },
  { x: 3826, y: 2034, r: 22 },
  { x: 3904, y: 2026, r: 20 },
  { x: 3966, y: 2078, r: 23 },
  { x: 3842, y: 2124, r: 19 },
  { x: 3926, y: 2150, r: 21 },
  { x: 3816, y: 2424, r: 18 },
  { x: 3818, y: 2700, r: 18 },
  { x: 3818, y: 3000, r: 18 },
];

export const FOX_VALLEY_CAMPUS = {
  hall: HALL,
  quad: QUAD,
  mainWalkX: MAIN_WALK_X,
  plaza: PLAZA,
  /** Low brick monument sign by the main walk on Irving Ave. */
  sign: { x: MAIN_WALK_X - 84, y: 2443, w: 78, d: 10 },
  triDelt: TRI_DELT,
  /** Letters sign on two posts in the Tri Delt front yard. */
  triDeltSign: { x: 3922, y: 2436 },
  weber: WEBER,
  benches: BENCHES,
  studentSpots: STUDENT_SPOTS,
  /** Where students are around while the player is within `activeRadius`. */
  center: { x: 3690, y: 2420 } as Vec2,
  activeRadius: 1500,
};

/** Area the new campus takes over from the procedural city fill. */
const CAMPUS_CLEAR_ZONES: CampusRect[] = [
  { x: 3380, y: 1980, w: 620, h: 420 },
  { x: WEBER.x - 30, y: WEBER.y - 30, w: WEBER.w + 60, h: WEBER.h + 60 },
];

/**
 * Swaps the procedural buildings in the campus block for the campus itself and drops the
 * reserved stand-in box. Runs after the city and its trees are filled in, so nothing outside
 * the campus moves.
 */
export function addFoxValleyCampus(
  buildings: Building[],
  palms: PalmTree[],
  extraColliders: Array<{ x: number; y: number; w: number; h: number }>,
  pois: PointOfInterest[],
): void {
  for (let i = buildings.length - 1; i >= 0; i--) {
    const b = buildings[i];
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    if (b.id === 'osh_campus_reserved' || CAMPUS_CLEAR_ZONES.some((z) => pointInRect(cx, cy, z.x, z.y, z.w, z.h))) {
      buildings.splice(i, 1);
    }
  }

  buildings.push(
    {
      id: 'osh_campus_hall',
      ...HALL,
      height: 104,
      district: 'fox_riverfront',
      archetype: 'brick_loft',
      primaryColor: '#9a5540',
      neonAccent: '#facc15',
      roofStyle: 'flat',
      label: 'FOX VALLEY CAMPUS',
      facing: 'south',
    },
    {
      id: 'osh_campus_tridelt',
      ...TRI_DELT,
      height: 62,
      district: 'fox_riverfront',
      archetype: 'brick_loft',
      primaryColor: '#a3553f',
      neonAccent: '#38bdf8',
      roofStyle: 'flat',
      label: 'DELTA DELTA DELTA',
      facing: 'south',
    },
    {
      id: 'osh_campus_weber',
      ...WEBER,
      height: 100,
      district: 'fox_riverfront',
      archetype: 'brick_loft',
      primaryColor: '#7c4434',
      neonAccent: '#e2e8f0',
      roofStyle: 'flat',
      label: 'WEBER HALL',
      facing: 'east',
    },
  );

  // Clear trees off the new buildings, the quad and the yards, then plant the campus ones.
  const keepOut: CampusRect[] = [
    { x: HALL.x - 24, y: HALL.y - 24, w: HALL.w + 48, h: HALL.h + 48 },
    { x: QUAD.x - 12, y: QUAD.y - 12, w: QUAD.w + 24, h: QUAD.h + 24 },
    { x: TRI_DELT.x - 30, y: TRI_DELT.y - 30, w: TRI_DELT.w + 60, h: 2461 - TRI_DELT.y + 30 },
    { x: WEBER.x - 30, y: WEBER.y - 30, w: WEBER.w + 60, h: WEBER.h + 60 },
  ];
  for (let i = palms.length - 1; i >= 0; i--) {
    const t = palms[i];
    if (keepOut.some((z) => pointInRect(t.x, t.y, z.x, z.y, z.w, z.h))) palms.splice(i, 1);
  }
  CAMPUS_TREES.forEach((t, i) => {
    palms.push({ x: t.x, y: t.y, radius: t.r, phase: i * 0.83, kind: i % 4 === 3 ? 'pine' : 'park_tree' });
  });

  // The hall's glass front doors lead into the lecture hall
  pois.push({
    id: 'osh_poi_lecture_hall',
    kind: 'lecture_hall_door',
    name: 'LECTURE HALL',
    subtitle: 'Fox Valley Campus',
    x: MAIN_WALK_X,
    y: HALL.y + HALL.h + 20,
    radius: 34,
    color: '#facc15',
    exitAngle: Math.PI / 2,
  });

  // Solid monument sign and Tri Delt yard sign (benches stay low and walk-through)
  const s = FOX_VALLEY_CAMPUS.sign;
  extraColliders.push({ x: s.x - s.w / 2, y: s.y - s.d / 2, w: s.w, h: s.d });
  const ts = FOX_VALLEY_CAMPUS.triDeltSign;
  extraColliders.push({ x: ts.x - 22, y: ts.y - 3, w: 44, h: 6 });
}
