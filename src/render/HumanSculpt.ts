/**
 * HumanSculpt — Smooth organic G.I. Joe / GTA-style anatomical 3D character geometry & PBR textures.
 *
 * Design principles:
 * - Zero blocky boxes or glued-on spheres for faces, cheeks, jaws, chests, or hair!
 * - Single continuous high-resolution vertex-sculpted Head mesh (32×24) with smooth anatomical
 *   cranium, temples, brow ridge, nose bridge, eye sockets, cheekbones, lips, chin & jawline.
 * - Single continuous sculpted Torso + Pelvis mesh (32×24) with smooth trapezius slope,
 *   natural male pectoral/V-taper OR subtle anatomical female hourglass/bust contour,
 *   wrapped cleanly in a 512×512 tailored jacket/shirt/belt clothing texture.
 * - Organic LatheGeometry anatomical limbs (deltoid → bicep → elbow → forearm → wrist,
 *   thigh → knee → sculpted calf) + rounded hands & contoured sneakers.
 * - All geometries & textures are cached by parameter key for rock-solid 60 FPS performance.
 */

import * as THREE from 'three';
import type {
  AvatarBodyType,
  AvatarFaceStyle,
  AvatarGender,
  AvatarHairStyle,
  DistrictId,
} from '../shared/types';

export type GarmentStyle =
  | 'jacket'
  | 'jersey'
  | 'hoodie'
  | 'suit'
  | 'winter_coat'
  | 'polo'
  | 'officer'
  | 'flamingo_shirt';

export type FacialHairStyle = 'none' | 'stubble' | 'goatee' | 'mustache' | 'beard';

export interface AdultArchetype {
  skin: string;
  hair: string;
  hairStyle: 'fade' | 'sweep' | 'ponytail' | 'bob' | 'long_waves' | 'high_bun' | 'cap' | 'beanie' | 'curls';
  jacket: string;
  shirt: string;
  pants: string;
  shoes: string;
  shades?: boolean;
  slimBuild?: boolean;
  garment?: GarmentStyle;
  shorts?: boolean;
  accessory?: 'backpack' | 'chain' | 'watch' | 'scarf' | 'none';
  jerseyNumber?: string;
  facialHair?: FacialHairStyle;
}

export const DISTRICT_PED_ARCHETYPES: Record<DistrictId, AdultArchetype[]> = {
  ocean_strip: [
    // Miami beachgoers & resort tourists (bright pastel polos/open shirts, shorts, sunglasses!)
    { skin: '#d69e74', hair: '#7c4a26', hairStyle: 'long_waves', jacket: '#f43f5e', shirt: '#fef9c3', pants: '#f8fafc', shoes: '#f8fafc', shades: true, slimBuild: true, garment: 'polo', shorts: true, accessory: 'none' },
    { skin: '#c68b59', hair: '#18141c', hairStyle: 'fade', jacket: '#06b6d4', shirt: '#ffffff', pants: '#d6c7a9', shoes: '#f8fafc', shades: true, garment: 'polo', shorts: true, accessory: 'watch', facialHair: 'stubble' },
    { skin: '#e6b894', hair: '#c89b54', hairStyle: 'high_bun', jacket: '#f59e0b', shirt: '#ffffff', pants: '#e2e8f0', shoes: '#f8fafc', shades: true, slimBuild: true, garment: 'jacket', shorts: true },
    { skin: '#8d5534', hair: '#111827', hairStyle: 'curls', jacket: '#14b8a6', shirt: '#fde68a', pants: '#e7e5e4', shoes: '#ffffff', shades: true, garment: 'polo', accessory: 'chain', facialHair: 'goatee' },
  ],
  downtown_neon: [
    // Corporate executives & finance commuters (tailored navy/charcoal suits, crisp dress shirts, ties!)
    { skin: '#e6b894', hair: '#1c1917', hairStyle: 'sweep', jacket: '#1e293b', shirt: '#f8fafc', pants: '#0f172a', shoes: '#090d16', shades: true, garment: 'suit', accessory: 'watch', facialHair: 'stubble' },
    { skin: '#c68b59', hair: '#18141c', hairStyle: 'bob', jacket: '#334155', shirt: '#e0f2fe', pants: '#1e293b', shoes: '#090d16', slimBuild: true, garment: 'suit', accessory: 'watch' },
    { skin: '#8d5534', hair: '#111827', hairStyle: 'fade', jacket: '#0f172a', shirt: '#ffffff', pants: '#0f172a', shoes: '#111827', shades: true, garment: 'suit', facialHair: 'goatee' },
    { skin: '#f1c9aa', hair: '#7c4a26', hairStyle: 'ponytail', jacket: '#1e3a5f', shirt: '#f8fafc', pants: '#1e293b', shoes: '#18181b', slimBuild: true, garment: 'suit' },
  ],
  marina_bay: [
    // Port dockworkers & mechanics (high-vis amber/olive work jackets, caps, beanies, work boots!)
    { skin: '#c68b59', hair: '#271a12', hairStyle: 'cap', jacket: '#d97706', shirt: '#1e293b', pants: '#1f2937', shoes: '#451a03', garment: 'jacket', facialHair: 'mustache' },
    { skin: '#dca47c', hair: '#3d2817', hairStyle: 'beanie', jacket: '#3f6212', shirt: '#e2e8f0', pants: '#27272a', shoes: '#1c1917', garment: 'hoodie', facialHair: 'beard' },
    { skin: '#8d5534', hair: '#111827', hairStyle: 'cap', jacket: '#334155', shirt: '#fbbf24', pants: '#0f172a', shoes: '#18181b', garment: 'jacket', accessory: 'watch', facialHair: 'stubble' },
    { skin: '#e4b792', hair: '#1c1917', hairStyle: 'ponytail', jacket: '#9a3412', shirt: '#d6d3d1', pants: '#1e293b', shoes: '#292524', slimBuild: true, garment: 'hoodie' },
  ],
  palm_heights: [
    // Suburban neighbors, villa owners & joggers (relaxed polos, resort pastels, shorts, clean sneakers!)
    { skin: '#f1c9aa', hair: '#7c4a26', hairStyle: 'long_waves', jacket: '#0d9488', shirt: '#ffffff', pants: '#e2e8f0', shoes: '#ffffff', slimBuild: true, garment: 'polo', shorts: true },
    { skin: '#d69e74', hair: '#3d2817', hairStyle: 'sweep', jacket: '#1d4ed8', shirt: '#f8fafc', pants: '#d6c7a9', shoes: '#f8fafc', shades: true, garment: 'polo', shorts: true, accessory: 'watch', facialHair: 'none' },
    { skin: '#e8be9e', hair: '#c89b54', hairStyle: 'ponytail', jacket: '#ec4899', shirt: '#ffffff', pants: '#334155', shoes: '#f8fafc', slimBuild: true, garment: 'hoodie' },
    { skin: '#a56b43', hair: '#18141c', hairStyle: 'fade', jacket: '#059669', shirt: '#fef9c3', pants: '#1e293b', shoes: '#f8fafc', garment: 'jacket', accessory: 'chain', facialHair: 'goatee' },
  ],
  midtown_commercial: [
    // Market shoppers & vibrant streetwear locals
    { skin: '#c68b59', hair: '#271a12', hairStyle: 'ponytail', jacket: '#9f1239', shirt: '#fde68a', pants: '#0f172a', shoes: '#f8fafc', slimBuild: true, garment: 'hoodie', accessory: 'backpack' },
    { skin: '#8d5534', hair: '#111827', hairStyle: 'curls', jacket: '#5b21b6', shirt: '#f8fafc', pants: '#1e293b', shoes: '#f8fafc', shades: true, garment: 'jacket', accessory: 'chain', facialHair: 'stubble' },
    { skin: '#e6b894', hair: '#1c1917', hairStyle: 'fade', jacket: '#292524', shirt: '#38bdf8', pants: '#1d3557', shoes: '#f8fafc', garment: 'jacket', accessory: 'watch' },
    { skin: '#f3d1b8', hair: '#b45309', hairStyle: 'bob', jacket: '#0f766e', shirt: '#ffffff', pants: '#1e293b', shoes: '#e2e8f0', slimBuild: true, garment: 'polo', accessory: 'backpack' },
  ],
  west_parkway: [
    // Everyday urban commuters (leather/denim jackets, hoodies, backpacks & sneakers)
    { skin: '#c9936b', hair: '#1c1917', hairStyle: 'beanie', jacket: '#7f1d1d', shirt: '#cbd5e1', pants: '#1f2937', shoes: '#0f172a', garment: 'hoodie', accessory: 'backpack', facialHair: 'stubble' },
    { skin: '#e5b998', hair: '#57534e', hairStyle: 'curls', jacket: '#14532d', shirt: '#f8fafc', pants: '#44403c', shoes: '#292524', slimBuild: true, garment: 'jacket' },
    { skin: '#a56b43', hair: '#111827', hairStyle: 'fade', jacket: '#1e293b', shirt: '#38bdf8', pants: '#3f3f46', shoes: '#f8fafc', garment: 'jacket', accessory: 'chain', facialHair: 'beard' },
    { skin: '#f0cbb0', hair: '#451a03', hairStyle: 'sweep', jacket: '#92400e', shirt: '#f8fafc', pants: '#334155', shoes: '#27272a', slimBuild: true, garment: 'polo' },
  ],
  downtown_oshkosh: [
    // Brick Main St tavern & supper club crowd (flannels, denim, leather jackets, winter coats)
    { skin: '#f1c9aa', hair: '#451a03', hairStyle: 'cap', jacket: '#7f1d1d', shirt: '#e2e8f0', pants: '#1e3a8a', shoes: '#451a03', garment: 'jacket', facialHair: 'mustache' },
    { skin: '#e6b894', hair: '#7c4a26', hairStyle: 'ponytail', jacket: '#334155', shirt: '#f8fafc', pants: '#0f172a', shoes: '#27272a', slimBuild: true, garment: 'suit', accessory: 'scarf' },
    { skin: '#d69e74', hair: '#1c1917', hairStyle: 'beanie', jacket: '#78350f', shirt: '#fef3c7', pants: '#1f2937', shoes: '#1c1917', garment: 'winter_coat', facialHair: 'beard' },
    { skin: '#e8be9e', hair: '#c89b54', hairStyle: 'long_waves', jacket: '#1e3a5f', shirt: '#f8fafc', pants: '#1e293b', shoes: '#451a03', slimBuild: true, garment: 'jacket', accessory: 'watch' },
  ],
  brooklyn: [
    // South-of-river Brooklyn neighborhood brick storefront shoppers & trades
    { skin: '#e6b894', hair: '#451a03', hairStyle: 'cap', jacket: '#9a3412', shirt: '#f8fafc', pants: '#1e3a8a', shoes: '#451a03', garment: 'hoodie', facialHair: 'goatee' },
    { skin: '#f1c9aa', hair: '#3d2817', hairStyle: 'bob', jacket: '#475569', shirt: '#fde68a', pants: '#1e293b', shoes: '#292524', slimBuild: true, garment: 'jacket' },
    { skin: '#c9936b', hair: '#1c1917', hairStyle: 'beanie', jacket: '#7c2d12', shirt: '#cbd5e1', pants: '#27272a', shoes: '#1c1917', garment: 'winter_coat', facialHair: 'beard' },
    { skin: '#dca47c', hair: '#7c4a26', hairStyle: 'ponytail', jacket: '#365314', shirt: '#f8fafc', pants: '#334155', shoes: '#451a03', slimBuild: true, garment: 'polo', accessory: 'watch' },
  ],
  athens: [
    // Contemporary riverfront condo residents & minor-commercial commuters
    { skin: '#f1c9aa', hair: '#1c1917', hairStyle: 'fade', jacket: '#334155', shirt: '#f8fafc', pants: '#0f172a', shoes: '#e2e8f0', garment: 'suit', accessory: 'watch', facialHair: 'stubble' },
    { skin: '#e8be9e', hair: '#7c4a26', hairStyle: 'long_waves', jacket: '#1e3a5f', shirt: '#ffffff', pants: '#334155', shoes: '#292524', slimBuild: true, garment: 'jacket' },
    { skin: '#dca47c', hair: '#3d2817', hairStyle: 'sweep', jacket: '#475569', shirt: '#fef9c3', pants: '#1e293b', shoes: '#1c1917', garment: 'polo', facialHair: 'none' },
    { skin: '#e5b998', hair: '#c89b54', hairStyle: 'high_bun', jacket: '#0f766e', shirt: '#f8fafc', pants: '#1e293b', shoes: '#f8fafc', slimBuild: true, garment: 'hoodie', accessory: 'backpack' },
  ],
  eaa_grounds: [
    // Aviators, aircraft mechanics & AirVenture campers wearing flight jackets & caps
    { skin: '#f1c9aa', hair: '#451a03', hairStyle: 'cap', jacket: '#1e3a8a', shirt: '#facc15', pants: '#334155', shoes: '#292524', garment: 'jacket', shades: true, accessory: 'watch', facialHair: 'mustache' },
    { skin: '#e6b894', hair: '#7c4a26', hairStyle: 'ponytail', jacket: '#78350f', shirt: '#f8fafc', pants: '#1f2937', shoes: '#451a03', slimBuild: true, garment: 'jacket', accessory: 'backpack' },
    { skin: '#d69e74', hair: '#1c1917', hairStyle: 'cap', jacket: '#374151', shirt: '#f59e0b', pants: '#1e293b', shoes: '#1c1917', garment: 'hoodie', facialHair: 'stubble' },
    { skin: '#e5b998', hair: '#3d2817', hairStyle: 'bob', jacket: '#0f766e', shirt: '#e2e8f0', pants: '#334155', shoes: '#f8fafc', slimBuild: true, garment: 'polo', shorts: true },
  ],
  lambeau_north: [
    // Game-day North Jackson tailgaters in diverse Green & Gold jerseys (#12/#4/#92/#10/#87/#33), hoodies & jackets!
    { skin: '#f1c9aa', hair: '#7c4a26', hairStyle: 'cap', jacket: '#166534', shirt: '#facc15', pants: '#1e293b', shoes: '#ffffff', garment: 'jersey', jerseyNumber: '12', facialHair: 'stubble' },
    { skin: '#e6b894', hair: '#b45309', hairStyle: 'ponytail', jacket: '#ca8a04', shirt: '#14532d', pants: '#0f172a', shoes: '#f8fafc', slimBuild: true, garment: 'jersey', jerseyNumber: '10', accessory: 'scarf' },
    { skin: '#c9936b', hair: '#1c1917', hairStyle: 'beanie', jacket: '#14532d', shirt: '#fde047', pants: '#334155', shoes: '#292524', garment: 'hoodie', accessory: 'scarf', facialHair: 'beard' },
    { skin: '#f3d1b8', hair: '#3d2817', hairStyle: 'bob', jacket: '#15803d', shirt: '#facc15', pants: '#1e293b', shoes: '#e2e8f0', slimBuild: true, garment: 'jersey', jerseyNumber: '87' },
    { skin: '#dca47c', hair: '#271a12', hairStyle: 'fade', jacket: '#eab308', shirt: '#166534', pants: '#1f2937', shoes: '#ffffff', shades: true, garment: 'jersey', jerseyNumber: '4', accessory: 'watch', facialHair: 'goatee' },
    { skin: '#8d5534', hair: '#111827', hairStyle: 'curls', jacket: '#15803d', shirt: '#ffffff', pants: '#1e293b', shoes: '#fde047', slimBuild: true, garment: 'jersey', jerseyNumber: '92', accessory: 'chain' },
    { skin: '#f0cbb0', hair: '#c89b54', hairStyle: 'long_waves', jacket: '#facc15', shirt: '#14532d', pants: '#1d3557', shoes: '#f8fafc', slimBuild: true, garment: 'hoodie', accessory: 'watch' },
    { skin: '#e4b792', hair: '#451a03', hairStyle: 'cap', jacket: '#ea580c', shirt: '#166534', pants: '#1e293b', shoes: '#451a03', garment: 'winter_coat', accessory: 'scarf', facialHair: 'mustache' },
    { skin: '#a56b43', hair: '#18141c', hairStyle: 'sweep', jacket: '#064e3b', shirt: '#facc15', pants: '#0f172a', shoes: '#e2e8f0', garment: 'jersey', jerseyNumber: '33', facialHair: 'stubble' },
    { skin: '#e8be9e', hair: '#7c4a26', hairStyle: 'high_bun', jacket: '#16a34a', shirt: '#fef08a', pants: '#334155', shoes: '#ffffff', slimBuild: true, garment: 'jacket', accessory: 'scarf' },
  ],
  east_lakefront: [
    // East Side character neighborhoods & Menominee Park regulars
    { skin: '#e6b894', hair: '#78350f', hairStyle: 'sweep', jacket: '#1e3a5f', shirt: '#f8fafc', pants: '#475569', shoes: '#451a03', garment: 'jacket', facialHair: 'stubble' },
    { skin: '#f1c9aa', hair: '#c89b54', hairStyle: 'long_waves', jacket: '#0f766e', shirt: '#ffffff', pants: '#1e293b', shoes: '#f8fafc', slimBuild: true, garment: 'polo', accessory: 'watch' },
    { skin: '#dca47c', hair: '#271a12', hairStyle: 'cap', jacket: '#92400e', shirt: '#cbd5e1', pants: '#1f2937', shoes: '#27272a', garment: 'hoodie', facialHair: 'beard' },
    { skin: '#e8be9e', hair: '#57534e', hairStyle: 'high_bun', jacket: '#475569', shirt: '#f8fafc', pants: '#334155', shoes: '#f8fafc', slimBuild: true, garment: 'jacket' },
  ],
  west_suburbs: [
    // West Side residential families & EAA aviation buffs
    { skin: '#f1c9aa', hair: '#3d2817', hairStyle: 'cap', jacket: '#1d4ed8', shirt: '#e2e8f0', pants: '#334155', shoes: '#f8fafc', garment: 'polo', shorts: true, facialHair: 'none' },
    { skin: '#e5b998', hair: '#7c4a26', hairStyle: 'ponytail', jacket: '#0d9488', shirt: '#ffffff', pants: '#1e3a8a', shoes: '#e2e8f0', slimBuild: true, garment: 'hoodie', accessory: 'backpack' },
    { skin: '#d69e74', hair: '#1c1917', hairStyle: 'fade', jacket: '#475569', shirt: '#fef9c3', pants: '#1f2937', shoes: '#292524', garment: 'jacket', accessory: 'watch', facialHair: 'goatee' },
    { skin: '#f0cbb0', hair: '#b45309', hairStyle: 'bob', jacket: '#9a3412', shirt: '#f8fafc', pants: '#334155', shoes: '#451a03', slimBuild: true, garment: 'jacket' },
  ],
  south_park: [
    // Blue-collar South Side trades & neighborhood walkers
    { skin: '#dca47c', hair: '#271a12', hairStyle: 'beanie', jacket: '#b45309', shirt: '#1e293b', pants: '#1f2937', shoes: '#451a03', garment: 'hoodie', facialHair: 'beard' },
    { skin: '#c68b59', hair: '#18141c', hairStyle: 'cap', jacket: '#365314', shirt: '#d6d3d1', pants: '#27272a', shoes: '#18181b', garment: 'jacket', facialHair: 'mustache' },
    { skin: '#e4b792', hair: '#3d2817', hairStyle: 'ponytail', jacket: '#7f1d1d', shirt: '#f8fafc', pants: '#1e3a8a', shoes: '#292524', slimBuild: true, garment: 'hoodie' },
    { skin: '#a56b43', hair: '#111827', hairStyle: 'cap', jacket: '#334155', shirt: '#f59e0b', pants: '#0f172a', shoes: '#18181b', garment: 'jacket', accessory: 'watch', facialHair: 'stubble' },
  ],
  fox_riverfront: [
    // North-Bank Black & Gold University students & riverwalk pedestrians (hoodies & backpacks!)
    { skin: '#f1c9aa', hair: '#7c4a26', hairStyle: 'ponytail', jacket: '#111827', shirt: '#facc15', pants: '#1e293b', shoes: '#ffffff', slimBuild: true, garment: 'hoodie', accessory: 'backpack' },
    { skin: '#e6b894', hair: '#1c1917', hairStyle: 'fade', jacket: '#ca8a04', shirt: '#111827', pants: '#0f172a', shoes: '#f8fafc', garment: 'hoodie', accessory: 'backpack', facialHair: 'stubble' },
    { skin: '#c68b59', hair: '#271a12', hairStyle: 'curls', jacket: '#18181b', shirt: '#fde047', pants: '#334155', shoes: '#ffffff', slimBuild: true, garment: 'jacket', accessory: 'watch' },
    { skin: '#d69e74', hair: '#3d2817', hairStyle: 'beanie', jacket: '#27272a', shirt: '#facc15', pants: '#1f2937', shoes: '#f8fafc', garment: 'hoodie', accessory: 'backpack', facialHair: 'goatee' },
    // Fox Valley Campus students in black and gold: sweatshirts, denim, joggers, backpacks
    { skin: '#f3d1b8', hair: '#c89b54', hairStyle: 'long_waves', jacket: '#111111', shirt: '#facc15', pants: '#1e3a8a', shoes: '#f8fafc', slimBuild: true, garment: 'hoodie', accessory: 'backpack' },
    { skin: '#8d5534', hair: '#111827', hairStyle: 'curls', jacket: '#ca8a04', shirt: '#111111', pants: '#1f2937', shoes: '#111827', garment: 'jacket', accessory: 'backpack' },
    { skin: '#e8be9e', hair: '#3d2817', hairStyle: 'high_bun', jacket: '#facc15', shirt: '#111111', pants: '#111827', shoes: '#f8fafc', slimBuild: true, garment: 'hoodie', accessory: 'none' },
    { skin: '#dca47c', hair: '#271a12', hairStyle: 'cap', jacket: '#1f1f1f', shirt: '#eab308', pants: '#3f4a5a', shoes: '#e5e7eb', garment: 'polo', accessory: 'backpack' },
    { skin: '#c9936b', hair: '#18141c', hairStyle: 'bob', jacket: '#4b5563', shirt: '#facc15', pants: '#111111', shoes: '#f8fafc', slimBuild: true, garment: 'jacket', accessory: 'watch' },
    { skin: '#f1c9aa', hair: '#7c4a26', hairStyle: 'sweep', jacket: '#111111', shirt: '#facc15', pants: '#3f4a5a', shoes: '#111827', garment: 'jersey', jerseyNumber: '22', accessory: 'backpack' },
  ],
};

/** Fox Valley Campus students on the quad: school colors, black and gold, in every season. */
export const CAMPUS_STUDENT_ARCHETYPES: AdultArchetype[] = [
  { skin: '#f1c9aa', hair: '#7c4a26', hairStyle: 'ponytail', jacket: '#111111', shirt: '#facc15', pants: '#1e293b', shoes: '#ffffff', slimBuild: true, garment: 'hoodie', accessory: 'backpack' },
  { skin: '#e6b894', hair: '#1c1917', hairStyle: 'fade', jacket: '#ca8a04', shirt: '#111111', pants: '#0f172a', shoes: '#f8fafc', garment: 'hoodie', accessory: 'backpack', facialHair: 'stubble' },
  { skin: '#c68b59', hair: '#271a12', hairStyle: 'curls', jacket: '#18181b', shirt: '#fde047', pants: '#334155', shoes: '#ffffff', slimBuild: true, garment: 'jacket', accessory: 'watch' },
  { skin: '#d69e74', hair: '#3d2817', hairStyle: 'beanie', jacket: '#27272a', shirt: '#facc15', pants: '#1f2937', shoes: '#f8fafc', garment: 'hoodie', accessory: 'backpack', facialHair: 'goatee' },
  { skin: '#f3d1b8', hair: '#c89b54', hairStyle: 'long_waves', jacket: '#facc15', shirt: '#111111', pants: '#1e3a8a', shoes: '#f8fafc', slimBuild: true, garment: 'hoodie', accessory: 'backpack' },
  { skin: '#8d5534', hair: '#111827', hairStyle: 'cap', jacket: '#111111', shirt: '#eab308', pants: '#1f2937', shoes: '#111827', garment: 'jacket', accessory: 'backpack' },
  { skin: '#e8be9e', hair: '#3d2817', hairStyle: 'high_bun', jacket: '#eab308', shirt: '#111111', pants: '#111827', shoes: '#f8fafc', slimBuild: true, garment: 'hoodie', accessory: 'none' },
  { skin: '#dca47c', hair: '#271a12', hairStyle: 'beanie', jacket: '#1f1f1f', shirt: '#facc15', pants: '#3f4a5a', shoes: '#e5e7eb', garment: 'hoodie', accessory: 'backpack' },
  { skin: '#c9936b', hair: '#18141c', hairStyle: 'bob', jacket: '#d4a017', shirt: '#111111', pants: '#111111', shoes: '#f8fafc', slimBuild: true, garment: 'jacket', accessory: 'watch' },
  { skin: '#f1c9aa', hair: '#7c4a26', hairStyle: 'sweep', jacket: '#111111', shirt: '#facc15', pants: '#3f4a5a', shoes: '#111827', garment: 'jersey', jerseyNumber: '22', accessory: 'backpack' },
];

export const WINTER_OSHKOSH_ARCHETYPES: AdultArchetype[] = [
  { skin: '#f1c9aa', hair: '#451a03', hairStyle: 'beanie', jacket: '#1e3a5f', shirt: '#7f1d1d', pants: '#1e293b', shoes: '#451a03', garment: 'winter_coat', accessory: 'scarf', facialHair: 'beard' },
  { skin: '#e6b894', hair: '#7c4a26', hairStyle: 'beanie', jacket: '#14532d', shirt: '#f8fafc', pants: '#0f172a', shoes: '#292524', slimBuild: true, garment: 'winter_coat', accessory: 'scarf' },
  { skin: '#d69e74', hair: '#1c1917', hairStyle: 'cap', jacket: '#9a3412', shirt: '#e2e8f0', pants: '#1f2937', shoes: '#1c1917', garment: 'hoodie', accessory: 'scarf', facialHair: 'stubble' },
  { skin: '#e8be9e', hair: '#c89b54', hairStyle: 'beanie', jacket: '#7f1d1d', shirt: '#cbd5e1', pants: '#1e293b', shoes: '#27272a', slimBuild: true, garment: 'winter_coat', accessory: 'scarf' },
  { skin: '#c9936b', hair: '#271a12', hairStyle: 'beanie', jacket: '#334155', shirt: '#fbbf24', pants: '#111827', shoes: '#0f172a', garment: 'winter_coat', accessory: 'scarf', facialHair: 'mustache' },
  { skin: '#e5b998', hair: '#3d2817', hairStyle: 'beanie', jacket: '#78350f', shirt: '#f8fafc', pants: '#334155', shoes: '#292524', slimBuild: true, garment: 'hoodie', accessory: 'scarf' },
];

export const PACKERS_WINTER_ARCHETYPES: AdultArchetype[] = [
  { skin: '#f1c9aa', hair: '#7c4a26', hairStyle: 'beanie', jacket: '#14532d', shirt: '#facc15', pants: '#1e293b', shoes: '#451a03', garment: 'winter_coat', accessory: 'scarf', facialHair: 'beard' },
  { skin: '#e6b894', hair: '#3d2817', hairStyle: 'beanie', jacket: '#ca8a04', shirt: '#14532d', pants: '#0f172a', shoes: '#292524', slimBuild: true, garment: 'jersey', jerseyNumber: '12', accessory: 'scarf' },
  { skin: '#c9936b', hair: '#1c1917', hairStyle: 'cap', jacket: '#15803d', shirt: '#fde047', pants: '#1f2937', shoes: '#1c1917', garment: 'hoodie', accessory: 'scarf', facialHair: 'stubble' },
  { skin: '#f3d1b8', hair: '#b45309', hairStyle: 'beanie', jacket: '#166534', shirt: '#f8fafc', pants: '#334155', shoes: '#27272a', slimBuild: true, garment: 'winter_coat', accessory: 'scarf' },
  { skin: '#dca47c', hair: '#271a12', hairStyle: 'beanie', jacket: '#eab308', shirt: '#15803d', pants: '#1e293b', shoes: '#18181b', shades: true, garment: 'jersey', jerseyNumber: '92', accessory: 'scarf', facialHair: 'goatee' },
  { skin: '#8d5534', hair: '#111827', hairStyle: 'beanie', jacket: '#064e3b', shirt: '#facc15', pants: '#0f172a', shoes: '#292524', slimBuild: true, garment: 'winter_coat', accessory: 'scarf' },
  { skin: '#e4b792', hair: '#7c4a26', hairStyle: 'cap', jacket: '#ea580c', shirt: '#14532d', pants: '#334155', shoes: '#451a03', garment: 'winter_coat', accessory: 'scarf', facialHair: 'mustache' },
  { skin: '#a56b43', hair: '#18141c', hairStyle: 'beanie', jacket: '#facc15', shirt: '#064e3b', pants: '#1f2937', shoes: '#111827', garment: 'hoodie', accessory: 'scarf', facialHair: 'stubble' },
  { skin: '#f0cbb0', hair: '#c89b54', hairStyle: 'ponytail', jacket: '#16a34a', shirt: '#fef08a', pants: '#1e293b', shoes: '#292524', slimBuild: true, garment: 'jersey', jerseyNumber: '10', accessory: 'scarf' },
  { skin: '#c68b59', hair: '#3d2817', hairStyle: 'beanie', jacket: '#1e3a2f', shirt: '#fde047', pants: '#0f172a', shoes: '#1c1917', garment: 'winter_coat', accessory: 'scarf', facialHair: 'beard' },
];

export const BEARS_FAN_ARCHETYPES: AdultArchetype[] = [
  { skin: '#f1c9aa', hair: '#1c1917', hairStyle: 'cap', jacket: '#0b162a', shirt: '#ea580c', pants: '#1e293b', shoes: '#ffffff', garment: 'jersey', jerseyNumber: '34', facialHair: 'stubble' },
  { skin: '#dca47c', hair: '#3d2817', hairStyle: 'beanie', jacket: '#ea580c', shirt: '#0b162a', pants: '#0f172a', shoes: '#1c1917', garment: 'hoodie', accessory: 'scarf', facialHair: 'goatee' },
  { skin: '#e8be9e', hair: '#7c4a26', hairStyle: 'ponytail', jacket: '#0b162a', shirt: '#f97316', pants: '#1e293b', shoes: '#f8fafc', slimBuild: true, garment: 'jersey', jerseyNumber: '54' },
  { skin: '#c68b59', hair: '#111827', hairStyle: 'beanie', jacket: '#1e293b', shirt: '#ea580c', pants: '#0f172a', shoes: '#e2e8f0', garment: 'jersey', jerseyNumber: '85', facialHair: 'beard' },
];

export const SCALPER_ARCHETYPES: AdultArchetype[] = [
  { skin: '#d69e74', hair: '#1c1917', hairStyle: 'cap', jacket: '#1e293b', shirt: '#f8fafc', pants: '#0f172a', shoes: '#1c1917', shades: true, garment: 'jacket', accessory: 'watch', facialHair: 'goatee' },
  { skin: '#e6b894', hair: '#3d2817', hairStyle: 'beanie', jacket: '#334155', shirt: '#e2e8f0', pants: '#1e293b', shoes: '#27272a', shades: true, garment: 'hoodie', facialHair: 'stubble' },
];

export const ADULT_ARCHETYPES: AdultArchetype[] = [
  { skin: '#e6b894', hair: '#1c1917', hairStyle: 'fade', jacket: '#292524', shirt: '#e2e8f0', pants: '#1e293b', shoes: '#f8fafc', shades: true, garment: 'jacket', accessory: 'chain', facialHair: 'stubble' },
  { skin: '#c68b59', hair: '#271a12', hairStyle: 'ponytail', jacket: '#9f1239', shirt: '#fde68a', pants: '#0f172a', shoes: '#334155', slimBuild: true, garment: 'jacket', accessory: 'watch' },
  { skin: '#f1c9aa', hair: '#78350f', hairStyle: 'sweep', jacket: '#1e3a5f', shirt: '#f8fafc', pants: '#78716c', shoes: '#451a03', garment: 'suit', accessory: 'watch', facialHair: 'none' },
  { skin: '#8d5524', hair: '#111827', hairStyle: 'bob', jacket: '#0f766e', shirt: '#f8fafc', pants: '#1e293b', shoes: '#f1f5f9', slimBuild: true, garment: 'polo' },
  { skin: '#dca47c', hair: '#3f2718', hairStyle: 'cap', jacket: '#365314', shirt: '#d6d3d1', pants: '#27272a', shoes: '#18181b', garment: 'hoodie', accessory: 'backpack', facialHair: 'beard' },
  { skin: '#f3d1b8', hair: '#b45309', hairStyle: 'ponytail', jacket: '#7c2d12', shirt: '#fef3c7', pants: '#1e3a8a', shoes: '#78350f', slimBuild: true, garment: 'jacket' },
  { skin: '#6f4228', hair: '#0c0a09', hairStyle: 'curls', jacket: '#312e81', shirt: '#e2e8f0', pants: '#18181b', shoes: '#e2e8f0', shades: true, garment: 'polo', accessory: 'chain', facialHair: 'goatee' },
  { skin: '#e8be9e', hair: '#1e293b', hairStyle: 'bob', jacket: '#475569', shirt: '#fda4af', pants: '#0f172a', shoes: '#1e293b', slimBuild: true, garment: 'suit' },
  { skin: '#c9936b', hair: '#1c1917', hairStyle: 'beanie', jacket: '#7f1d1d', shirt: '#cbd5e1', pants: '#1f2937', shoes: '#0f172a', garment: 'hoodie', facialHair: 'stubble' },
  { skin: '#f0cbb0', hair: '#451a03', hairStyle: 'sweep', jacket: '#92400e', shirt: '#f8fafc', pants: '#334155', shoes: '#27272a', slimBuild: true, garment: 'polo', shorts: true },
  { skin: '#a56b43', hair: '#111827', hairStyle: 'fade', jacket: '#1e293b', shirt: '#38bdf8', pants: '#3f3f46', shoes: '#f8fafc', garment: 'jacket', accessory: 'watch', facialHair: 'mustache' },
  { skin: '#e5b998', hair: '#57534e', hairStyle: 'curls', jacket: '#14532d', shirt: '#f8fafc', pants: '#44403c', shoes: '#292524', slimBuild: true, garment: 'hoodie', accessory: 'backpack' },
];

const headGeoCache = new Map<string, THREE.BufferGeometry>();
const headTexCache = new Map<string, THREE.CanvasTexture>();
const torsoGeoCache = new Map<string, THREE.BufferGeometry>();
const torsoTexCache = new Map<string, THREE.CanvasTexture>();
const limbGeoCache = new Map<string, THREE.BufferGeometry>();
const matCache = new Map<string, THREE.MeshStandardMaterial>();
const physMatCache = new Map<string, THREE.MeshPhysicalMaterial>();
const primGeoCache = new Map<string, THREE.BufferGeometry>();
let cachedCheeseheadGeo: THREE.BufferGeometry | null = null;

export function getCachedCharacterMaterial(
  key: string,
  factory: () => THREE.MeshStandardMaterial,
): THREE.MeshStandardMaterial {
  let mat = matCache.get(key);
  if (!mat) {
    mat = factory();
    matCache.set(key, mat);
  }
  return mat;
}

export function getCachedPhysicalMaterial(
  key: string,
  factory: () => THREE.MeshPhysicalMaterial,
): THREE.MeshPhysicalMaterial {
  let mat = physMatCache.get(key);
  if (!mat) {
    mat = factory();
    physMatCache.set(key, mat);
  }
  return mat;
}

export function getCachedPrimitiveGeo<T extends THREE.BufferGeometry>(
  key: string,
  factory: () => T,
): T {
  const cached = primGeoCache.get(key);
  if (cached) return cached as T;
  const built = factory();
  primGeoCache.set(key, built);
  return built;
}

function gauss(d: number, sigma: number): number {
  const k = d / sigma;
  return Math.exp(-0.5 * k * k);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Builds a single continuous smooth sculpted 3D human head facing `+X`.
 * UV mapping: `u = 0.5` is dead-center front of face (`+X`), `v = 1` is crown, `v = 0` is chin/base.
 */
export function getSculptedHeadGeometry(
  gender: AvatarGender,
  faceStyle: AvatarFaceStyle,
): THREE.BufferGeometry {
  const key = `${gender}_${faceStyle}`;
  const cached = headGeoCache.get(key);
  if (cached) return cached;

  const isFemale = gender === 'female';
  // Start with a smooth UV sphere rotated so phi=PI (u=0.5) faces +X!
  // Three.js SphereGeometry default: x = -r cos(phi) sin(theta), z = r sin(phi) sin(theta)
  // At u = 0.5 -> phi = PI -> cos(PI) = -1 -> x = +r sin(theta), z = 0!
  // That means u = 0.5 is ALREADY dead center on +X!
  // Let's verify left/right: at u = 0.45 -> phi = 0.9*PI -> sin(phi) > 0 -> z > 0 (character's right / viewer's left!)
  // At u = 0.55 -> phi = 1.1*PI -> sin(phi) < 0 -> z < 0 (character's left / viewer's right!)
  const geo = new THREE.SphereGeometry(1.0, 36, 28);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const nx = pos.getX(i); // +1 = front of face, -1 = back of skull
    const ny = pos.getY(i); // +1 = top of crown, -1 = bottom of chin
    const nz = pos.getZ(i); // ±1 = sides of head

    const absZ = Math.abs(nz);
    const frontMask = smoothstep(-0.15, 0.45, nx);

    // 1. Base anatomical cranium proportions (smooth human oval, never a perfect ball!)
    let sx = isFemale ? 1.38 : 1.44;
    let sy = isFemale ? 1.62 : 1.68;
    let sz = isFemale ? 1.24 : 1.3;

    // Slight skull fullness at the back upper cranium (occipital bone)
    if (nx < 0) {
      sx += 0.08 * gauss(ny - 0.15, 0.55) * smoothstep(0, -0.8, nx);
    }

    // Gentle temple narrowing on the upper sides
    const templeMask = gauss(ny - 0.25, 0.28) * smoothstep(0.45, 0.85, absZ) * smoothstep(-0.2, 0.4, nx);
    sz -= 0.09 * templeMask;

    // 2. Smooth jawline & chin sculpting (continuous lower half ny < 0.05)
    const lowerMask = smoothstep(0.12, -0.72, ny);
    const chinMask = smoothstep(-0.42, -0.94, ny) * smoothstep(0.1, 0.65, nx);

    if (faceStyle === 'sharp' && !isFemale) {
      // Male Square Jaw: strong wide mandibular angles + defined square chin + subtle brow ridge
      const jawCorner = gauss(ny + 0.36, 0.26) * smoothstep(0.25, 0.8, absZ) * smoothstep(-0.25, 0.55, nx);
      sz += 0.16 * jawCorner;
      // Flatten lower sides slightly for crisp masculine jaw plane (smooth, zero hard corners!)
      sz -= 0.12 * smoothstep(-0.55, -0.98, ny);
      sx += 0.15 * chinMask;
      // Subtle masculine brow arch
      const browArch = gauss(ny - 0.28, 0.13) * smoothstep(0.42, 0.88, nx) * gauss(absZ, 0.58);
      sx += 0.11 * browArch;
    } else if (faceStyle === 'sharp' && isFemale) {
      // Female Heart / High Cheekbones: sculpted elevated cheekbones + graceful narrow V-chin!
      const cheekMask = gauss(ny + 0.02, 0.17) * gauss(absZ - 0.52, 0.24) * frontMask;
      sz += 0.12 * cheekMask;
      sx += 0.08 * cheekMask;
      // Slender tapered heart jawline & delicate chin
      sz -= 0.36 * lowerMask * (1 - 0.25 * cheekMask);
      sx += 0.08 * chinMask;
    } else if (faceStyle === 'soft') {
      // Broad / Soft Round: fuller cheeks, wider soft jaw curve, gentler chin
      sz += isFemale ? 0.11 : 0.14;
      sy -= 0.06;
      const fullCheek = gauss(ny + 0.18, 0.28) * smoothstep(0.25, 0.78, absZ) * frontMask;
      sz += 0.11 * fullCheek;
      sx += 0.05 * fullCheek;
      sz -= 0.16 * lowerMask;
    } else if (faceStyle === 'glam' && isFemale) {
      // Female Bold Glam: high fashion sculpted cheekbones + sleek oval-v jawline
      const cheekMask = gauss(ny - 0.0, 0.16) * gauss(absZ - 0.5, 0.22) * frontMask;
      sz += 0.1 * cheekMask;
      sx += 0.07 * cheekMask;
      sz -= 0.3 * lowerMask;
      sx += 0.09 * chinMask;
    } else if (faceStyle === 'bearded' && !isFemale) {
      // Male Bearded: masculine jawline + smooth organic sculpted beard volume around chin/jaw!
      const beardVol = smoothstep(-0.15, -0.82, ny) * smoothstep(-0.1, 0.75, nx);
      sz -= 0.12 * lowerMask;
      sz += 0.14 * gauss(ny + 0.42, 0.3) * smoothstep(0.15, 0.75, absZ) * frontMask;
      sx += 0.18 * beardVol;
      sy += 0.12 * chinMask;
    } else {
      // Classic Oval: natural graceful anatomical taper to a balanced chin
      sz -= (isFemale ? 0.28 : 0.22) * lowerMask;
      sx += 0.08 * chinMask;
    }

    // 3. Subtle anatomical eye-socket hollows so eyes sit naturally inside the face
    const eyeHollow =
      gauss(ny - 0.08, 0.11) *
      (gauss(nz - 0.34, 0.15) + gauss(nz + 0.34, 0.15)) *
      smoothstep(0.6, 0.95, nx);
    sx -= 0.075 * eyeHollow;

    // 4. Organic smooth nose sculpted continuously out of the front midline!
    const noseBridge =
      gauss(absZ, isFemale ? 0.11 : 0.13) *
      smoothstep(0.7, 0.96, nx) *
      smoothstep(0.24, 0.04, ny) *
      smoothstep(-0.34, -0.14, ny);
    const noseTip =
      gauss(absZ, isFemale ? 0.1 : 0.12) *
      gauss(ny + 0.15, 0.09) *
      smoothstep(0.75, 0.98, nx);
    sx += (isFemale ? 0.14 : 0.18) * noseBridge + (isFemale ? 0.11 : 0.14) * noseTip;

    // 5. Subtle upper/lower lip fullness + chin groove
    const lipBump =
      gauss(absZ, 0.22) * gauss(ny + 0.41, 0.085) * smoothstep(0.68, 0.95, nx);
    const chinGroove =
      gauss(absZ, 0.24) * gauss(ny + 0.56, 0.07) * smoothstep(0.62, 0.92, nx);
    sx += (isFemale ? 0.08 : 0.06) * lipBump - 0.05 * chinGroove;

    let x = nx * sx;
    let y = ny * sy;
    let z = nz * sz;

    // Slightly tuck the back-lower base of the skull smoothly into the neck
    if (nx < -0.1 && ny < -0.35) {
      const nape = smoothstep(-0.35, -0.9, ny) * smoothstep(-0.1, -0.7, nx);
      x += 0.26 * nape;
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  headGeoCache.set(key, geo);
  return geo;
}

/**
 * Generates a rich 512×512 seamless painterly GTA face texture mapped onto the full 360° head sphere.
 * Because `skinTone` and `hairColor` are baked directly into the texture, eyebrows, eyelashes,
 * warm cheek blush, lip tones, beard hair strokes, and soft AO harmonize naturally for every skin tone!
 */
export function getSculptedHeadTexture(
  gender: AvatarGender,
  faceStyle: AvatarFaceStyle,
  skinTone: string,
  hairColor: string,
  facialHair?: FacialHairStyle,
): THREE.CanvasTexture {
  const isFemale = gender === 'female';
  const effectiveFacialHair: FacialHairStyle = isFemale
    ? 'none'
    : (facialHair ?? (faceStyle === 'bearded' ? 'beard' : faceStyle === 'sharp' ? 'stubble' : 'none'));
  const key = `${gender}_${faceStyle}_${effectiveFacialHair}_${skinTone.toLowerCase()}_${hairColor.toLowerCase()}`;
  const cached = headTexCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // 1. Base skin fill + subtle painterly anatomical shading
  ctx.fillStyle = skinTone;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient-occlusion warmth around the sides & lower jaw/neck transition
  const sideGrad = ctx.createRadialGradient(256, 240, 48, 256, 256, 225);
  sideGrad.addColorStop(0, 'rgba(255, 245, 235, 0.11)');
  sideGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  sideGrad.addColorStop(1, 'rgba(35, 18, 12, 0.24)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, W, H);

  // Forehead highlight & under-chin shadow so head separates naturally from neck
  const browGlow = ctx.createRadialGradient(256, 204, 4, 256, 204, 34);
  browGlow.addColorStop(0, 'rgba(255, 248, 240, 0.1)');
  browGlow.addColorStop(1, 'rgba(255, 248, 240, 0)');
  ctx.fillStyle = browGlow;
  ctx.fillRect(216, 170, 80, 64);

  const chinGrad = ctx.createLinearGradient(0, 395, 0, 512);
  chinGrad.addColorStop(0, 'rgba(28, 14, 10, 0)');
  chinGrad.addColorStop(1, 'rgba(28, 14, 10, 0.36)');
  ctx.fillStyle = chinGrad;
  ctx.fillRect(0, 395, W, 117);

  // 2. Cheek blush / contour shading
  if (isFemale || faceStyle === 'soft') {
    const alpha = faceStyle === 'glam' ? 0.22 : isFemale ? 0.16 : 0.1;
    for (const cx of [214, 298]) {
      const blush = ctx.createRadialGradient(cx, 282, 3, cx, 282, 24);
      blush.addColorStop(0, `rgba(215, 86, 96, ${alpha})`);
      blush.addColorStop(1, 'rgba(215, 86, 96, 0)');
      ctx.fillStyle = blush;
      ctx.beginPath();
      ctx.arc(cx, 282, 24, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (faceStyle === 'sharp' || faceStyle === 'glam') {
    for (const side of [-1, 1]) {
      const cx = 256 + side * 46;
      const contour = ctx.createRadialGradient(cx, 296, 4, cx, 296, 26);
      contour.addColorStop(0, 'rgba(42, 22, 16, 0.19)');
      contour.addColorStop(1, 'rgba(42, 22, 16, 0)');
      ctx.fillStyle = contour;
      ctx.beginPath();
      ctx.arc(cx, 296, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Realistic proportioned eyes, eyelid crease, iris fiber detail, lashes & hair-colored eyebrows
  const eyeY = 238;
  const eyeSep = 28;
  const irisPalette =
    faceStyle === 'glam'
      ? '#1d7a91'
      : faceStyle === 'sharp'
        ? '#355e4b'
        : effectiveFacialHair === 'goatee' || effectiveFacialHair === 'mustache'
          ? '#3b526b'
          : '#4a3222';
  for (const side of [-1, 1]) {
    const ex = 256 + side * eyeSep;

    // Soft orbital eye shadow / female eyeshadow
    const sock = ctx.createRadialGradient(ex, eyeY - 2, 3, ex, eyeY - 2, 20);
    sock.addColorStop(
      0,
      faceStyle === 'glam'
        ? 'rgba(122, 52, 118, 0.34)'
        : isFemale
          ? 'rgba(108, 64, 58, 0.22)'
          : 'rgba(54, 32, 22, 0.2)',
    );
    sock.addColorStop(1, 'rgba(54, 32, 22, 0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.arc(ex, eyeY - 2, 20, 0, Math.PI * 2);
    ctx.fill();

    // Almond sclera (true human 5-eye facial proportions)
    const eyeW = isFemale ? 13.5 : 12.5;
    const eyeH = faceStyle === 'sharp' && !isFemale ? 5.0 : isFemale ? 7.0 : 6.0;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich detailed iris + dark limbal ring + radial fibers + pupil + specular catchlight
    const irisR = isFemale ? 5.6 : 5.1;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, eyeW, eyeH, 0, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle = '#1e1b18';
    ctx.beginPath();
    ctx.arc(ex, eyeY, irisR + 0.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = irisPalette;
    ctx.beginPath();
    ctx.arc(ex, eyeY, irisR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle iris inner glow rays
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.22)';
    ctx.lineWidth = 0.7;
    for (let rIdx = 0; rIdx < 8; rIdx++) {
      const ang = (rIdx / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(ex + Math.cos(ang) * 2.4, eyeY + Math.sin(ang) * 2.4);
      ctx.lineTo(ex + Math.cos(ang) * (irisR - 0.5), eyeY + Math.sin(ang) * (irisR - 0.5));
      ctx.stroke();
    }

    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(ex, eyeY, 2.7, 0, Math.PI * 2);
    ctx.fill();

    // Crisp catchlight + subtle inner corner highlight
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.8, eyeY - 1.6, 1.5, 0, Math.PI * 2);
    ctx.fill();

    // Subtle upper sclera shadow under eyelid
    ctx.fillStyle = 'rgba(20, 14, 12, 0.22)';
    ctx.fillRect(ex - eyeW, eyeY - eyeH, eyeW * 2, eyeH * 0.45);
    ctx.restore();

    // Upper & soft lower lash lines
    ctx.strokeStyle = 'rgba(16, 12, 12, 0.92)';
    ctx.lineWidth = faceStyle === 'glam' ? 3.2 : isFemale ? 2.6 : 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY - 0.4, eyeW, eyeH - 0.2, 0, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(54, 28, 22, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY + 0.5, eyeW * 0.88, eyeH * 0.88, 0, Math.PI * 0.14, Math.PI * 0.86);
    ctx.stroke();

    if (isFemale) {
      const wingLen = faceStyle === 'glam' ? 7.5 : 4.2;
      ctx.strokeStyle = 'rgba(16, 12, 12, 0.92)';
      ctx.lineWidth = faceStyle === 'glam' ? 2.5 : 1.9;
      ctx.beginPath();
      ctx.moveTo(ex + side * (eyeW - 1), eyeY - 1.2);
      ctx.lineTo(ex + side * (eyeW + wingLen), eyeY - 4.6);
      ctx.stroke();
    }

    // Subtle upper eyelid crease
    ctx.strokeStyle = 'rgba(48, 26, 18, 0.28)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(ex, eyeY - 2.8, eyeW * 0.95, eyeH * 0.85, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // Natural hair-colored sculpted eyebrow!
    ctx.strokeStyle = hairColor;
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = isFemale ? 3.0 : faceStyle === 'sharp' || effectiveFacialHair === 'beard' ? 5.0 : 4.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isFemale) {
      const archY = faceStyle === 'sharp' || faceStyle === 'glam' ? eyeY - 19 : eyeY - 17;
      ctx.moveTo(ex - side * 14, eyeY - 13);
      ctx.quadraticCurveTo(ex + side * 2, archY, ex + side * 15, eyeY - 12);
    } else if (faceStyle === 'sharp') {
      ctx.moveTo(ex - side * 14, eyeY - 11.5);
      ctx.lineTo(ex + side * 2, eyeY - 16);
      ctx.lineTo(ex + side * 15, eyeY - 14.5);
    } else {
      ctx.moveTo(ex - side * 14, eyeY - 13.5);
      ctx.quadraticCurveTo(ex, eyeY - 17.5, ex + side * 15, eyeY - 13.5);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // 4. Subtle painterly nose shading, philtrum & nasolabial depth
  const noseGrad = ctx.createLinearGradient(256, 236, 256, 286);
  noseGrad.addColorStop(0, 'rgba(255, 250, 245, 0.18)');
  noseGrad.addColorStop(1, 'rgba(255, 250, 245, 0.05)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(253, 240, 6, 38);

  const underNose = ctx.createRadialGradient(256, 289, 2, 256, 289, 13);
  underNose.addColorStop(0, 'rgba(45, 24, 16, 0.25)');
  underNose.addColorStop(1, 'rgba(45, 24, 16, 0)');
  ctx.fillStyle = underNose;
  ctx.beginPath();
  ctx.arc(256, 289, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(42, 20, 14, 0.36)';
  ctx.beginPath();
  ctx.ellipse(250, 286, 2.5, 1.5, -0.2, 0, Math.PI * 2);
  ctx.ellipse(262, 286, 2.5, 1.5, 0.2, 0, Math.PI * 2);
  ctx.fill();

  // Philtrum shadow dip above cupid's bow
  ctx.fillStyle = 'rgba(42, 20, 14, 0.11)';
  ctx.fillRect(254, 294, 4, 16);

  // 5. Tier 4 Male Facial Hair Variety (beard, goatee, mustache, stubble)
  if (effectiveFacialHair === 'beard' && !isFemale) {
    ctx.save();
    const beardGrad = ctx.createLinearGradient(0, 276, 0, 340);
    beardGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    beardGrad.addColorStop(0.28, hairColor);
    beardGrad.addColorStop(1, hairColor);

    ctx.fillStyle = beardGrad;
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.moveTo(156, 266);
    ctx.quadraticCurveTo(180, 314, 224, 318);
    ctx.quadraticCurveTo(234, 303, 256, 303);
    ctx.quadraticCurveTo(278, 303, 288, 318);
    ctx.quadraticCurveTo(332, 314, 356, 266);
    ctx.lineTo(368, 345);
    ctx.lineTo(356, 498);
    ctx.lineTo(156, 498);
    ctx.lineTo(144, 345);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.fillStyle = skinTone;
    ctx.beginPath();
    ctx.ellipse(256, 323, 22, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.lineWidth = 1.25;
    for (let sx = 166; sx <= 346; sx += 4) {
      const distMid = Math.abs(sx - 256) / 90;
      const topY = 305 + (1 - distMid) * 14;
      ctx.beginPath();
      ctx.moveTo(sx, topY);
      ctx.lineTo(sx, 472);
      ctx.stroke();
    }
    ctx.restore();
  } else if (effectiveFacialHair === 'goatee' && !isFemale) {
    ctx.save();
    ctx.fillStyle = hairColor;
    ctx.globalAlpha = 0.84;
    // Trimmed chevron mustache
    ctx.beginPath();
    ctx.moveTo(231, 316);
    ctx.quadraticCurveTo(244, 301, 256, 304);
    ctx.quadraticCurveTo(268, 301, 281, 316);
    ctx.quadraticCurveTo(268, 311, 256, 312);
    ctx.quadraticCurveTo(244, 311, 231, 316);
    ctx.closePath();
    ctx.fill();

    // Sculpted chin goatee + soul patch
    ctx.beginPath();
    ctx.ellipse(256, 354, 21, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = skinTone;
    ctx.beginPath();
    ctx.ellipse(256, 322, 20, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (effectiveFacialHair === 'mustache' && !isFemale) {
    ctx.save();
    ctx.fillStyle = hairColor;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(226, 316);
    ctx.quadraticCurveTo(241, 299, 256, 303);
    ctx.quadraticCurveTo(271, 299, 286, 316);
    ctx.quadraticCurveTo(270, 310, 256, 312);
    ctx.quadraticCurveTo(242, 310, 226, 316);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  } else if (effectiveFacialHair === 'stubble' && !isFemale) {
    const stubble = ctx.createRadialGradient(256, 344, 8, 256, 344, 62);
    stubble.addColorStop(0, 'rgba(30, 24, 22, 0.18)');
    stubble.addColorStop(1, 'rgba(30, 24, 22, 0)');
    ctx.fillStyle = stubble;
    ctx.beginPath();
    ctx.arc(256, 344, 62, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(20, 16, 14, 0.16)';
    for (let sx = 204; sx <= 308; sx += 5) {
      for (let sy = 306; sy <= 386; sy += 5) {
        if (Math.hypot(sx - 256, sy - 322) < 22) continue;
        if (Math.hypot((sx - 256) * 0.85, sy - 348) < 46) {
          ctx.fillRect(sx + (sy % 3), sy, 1.3, 1.3);
        }
      }
    }
  }

  // 6. Sculpted realistic lips with cupid's bow & lower-lip specular sheen
  const mouthY = 320;
  const mouthW = isFemale ? 18 : 20;
  const lipColor =
    faceStyle === 'glam'
      ? 'rgba(182, 22, 58, 0.9)'
      : isFemale && faceStyle === 'sharp'
        ? 'rgba(165, 58, 76, 0.78)'
        : isFemale
          ? 'rgba(176, 78, 86, 0.72)'
          : 'rgba(132, 66, 60, 0.44)';

  // Upper lip with cupid's bow
  ctx.fillStyle = lipColor;
  ctx.beginPath();
  ctx.moveTo(256 - mouthW, mouthY);
  ctx.quadraticCurveTo(256 - mouthW * 0.45, mouthY - 4.8, 256, mouthY - 2.2);
  ctx.quadraticCurveTo(256 + mouthW * 0.45, mouthY - 4.8, 256 + mouthW, mouthY);
  ctx.quadraticCurveTo(256, mouthY + 1.2, 256 - mouthW, mouthY);
  ctx.closePath();
  ctx.fill();

  // Fuller lower lip
  ctx.beginPath();
  ctx.moveTo(256 - mouthW * 0.92, mouthY + 0.3);
  ctx.quadraticCurveTo(256, mouthY + (isFemale ? 7.6 : 5.6), 256 + mouthW * 0.92, mouthY + 0.3);
  ctx.closePath();
  ctx.fill();

  // Lip parting line
  ctx.strokeStyle = isFemale ? 'rgba(92, 18, 32, 0.62)' : 'rgba(58, 28, 24, 0.56)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(256 - mouthW, mouthY + 0.2);
  ctx.quadraticCurveTo(256, mouthY + 1.5, 256 + mouthW, mouthY + 0.2);
  ctx.stroke();

  // Subtle lower-lip catchlight
  ctx.fillStyle = isFemale ? 'rgba(255, 235, 240, 0.28)' : 'rgba(255, 240, 235, 0.14)';
  ctx.beginPath();
  ctx.ellipse(256, mouthY + 3.2, 5.5, 1.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft chin cleft / shadow highlight under lower lip
  ctx.fillStyle = 'rgba(255, 244, 236, 0.08)';
  ctx.beginPath();
  ctx.ellipse(256, mouthY + 24, 9, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  headTexCache.set(key, tex);
  return tex;
}

/**
 * Builds ONE continuous smooth anatomical human torso + pelvis mesh (zero flat cylinder tops or sharp boxes!).
 * Extends vertically from `y = 11.4` (hip/pelvis base) to `y = 21.15` (neck collar base), facing `+X`.
 */
export function getSculptedTorsoGeometry(
  gender: AvatarGender,
  bodyType: AvatarBodyType,
): THREE.BufferGeometry {
  const key = `${gender}_${bodyType}`;
  const cached = torsoGeoCache.get(key);
  if (cached) return cached;

  const isFemale = gender === 'female';
  const wScale = bodyType === 'slim' ? 0.87 : bodyType === 'broad' ? 1.15 : 1.0;

  // Height runs 0..1 mapped onto y = 11.35..21.15 (total 9.8 units)
  const yMin = 11.35;
  const yMax = 21.15;
  const height = yMax - yMin;
  const radialSegs = 32;
  const heightSegs = 24;

  // Use openEnded=true and close top/bottom smoothly via radius pinch (zero flat UV cap discs!)
  const geo = new THREE.CylinderGeometry(1, 1, height, radialSegs, heightSegs, true);
  // Rotate so seam is at -X (back) and u = 0.5 faces +X (front chest!)
  geo.rotateY(-Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const rawX = pos.getX(i); // +1 = front chest, -1 = back
    const rawY = pos.getY(i); // -height/2 .. +height/2
    const rawZ = pos.getZ(i); // ±1 = left/right

    const t = Math.max(0, Math.min(1, (rawY + height / 2) / height)); // 0 = hip base, 1 = neck base
    const rHoriz = Math.hypot(rawX, rawZ);
    const dirX = rHoriz > 1e-4 ? rawX / rHoriz : 0;
    const dirZ = rHoriz > 1e-4 ? rawZ / rHoriz : 0;

    // Anatomical width (Z = side-to-side) and depth (X = front-to-back) profiles along torso height `t`:
    let halfW: number;
    let halfD: number;

    if (isFemale) {
      // Smooth female hourglass silhouette: curved hips -> defined waist -> contoured ribcage -> sloping shoulders -> slender neck
      if (t < 0.24) {
        // Pelvis & hips (t = 0..0.24)
        const u = t / 0.24;
        halfW = (2.68 + Math.sin(u * Math.PI) * 0.42) * wScale;
        halfD = (1.68 + Math.sin(u * Math.PI) * 0.28) * wScale;
      } else if (t < 0.48) {
        // Tapered graceful waist (t = 0.24..0.48)
        const u = (t - 0.24) / 0.24;
        const dip = Math.sin(u * Math.PI);
        halfW = (2.62 - dip * 0.62) * wScale;
        halfD = (1.66 - dip * 0.24) * wScale;
      } else if (t < 0.84) {
        // Upper ribcage & natural feminine shoulders (t = 0.48..0.84)
        const u = (t - 0.48) / 0.36;
        halfW = (2.42 + Math.sin(u * Math.PI * 0.82) * 0.62) * wScale;
        halfD = (1.58 + Math.sin(u * Math.PI * 0.78) * 0.24) * wScale;
      } else {
        // Smooth trapezius slope into neck base (t = 0.84..1.0)
        const u = (t - 0.84) / 0.16;
        const s = smoothstep(0, 1, u);
        halfW = (2.78 * (1 - s) + 0.92 * s) * wScale;
        halfD = (1.68 * (1 - s) + 0.9 * s) * wScale;
      }
    } else {
      // Smooth athletic male G.I. Joe torso: firm pelvis -> athletic waist -> broad chest/shoulders -> trapezius slope
      if (t < 0.22) {
        const u = t / 0.22;
        halfW = (2.62 + Math.sin(u * Math.PI) * 0.16) * wScale;
        halfD = (1.72 + Math.sin(u * Math.PI) * 0.12) * wScale;
      } else if (t < 0.46) {
        const u = (t - 0.22) / 0.24;
        halfW = (2.68 - Math.sin(u * Math.PI) * 0.16 + u * 0.28) * wScale;
        halfD = (1.72 + u * 0.14) * wScale;
      } else if (t < 0.84) {
        const u = (t - 0.46) / 0.38;
        halfW = (2.92 + Math.sin(u * Math.PI * 0.78) * 0.72) * wScale;
        halfD = (1.86 + Math.sin(u * Math.PI * 0.78) * 0.28) * wScale;
      } else {
        const u = (t - 0.84) / 0.16;
        const s = smoothstep(0, 1, u);
        halfW = (3.42 * (1 - s) + 1.08 * s) * wScale;
        halfD = (1.98 * (1 - s) + 1.04 * s) * wScale;
      }
    }

    let x = dirX * halfD * rHoriz;
    const y = yMin + t * height;
    let z = dirZ * halfW * rHoriz;

    // Subtle organic anatomical chest & back sculpting (completely continuous inside the mesh!)
    if (rHoriz > 0.5) {
      if (isFemale) {
        // Natural, subtle twin anatomical chest contour integrated smoothly into the upper torso
        if (dirX > 0.25) {
          const twinCurve =
            (gauss(dirZ - 0.42, 0.32) + gauss(dirZ + 0.42, 0.32)) *
            gauss(t - 0.67, 0.11) *
            smoothstep(0.25, 0.78, dirX);
          x += 0.52 * wScale * twinCurve;
        }
        // Subtle natural glute curve at back pelvis
        if (dirX < -0.25) {
          const hipBack = gauss(t - 0.14, 0.12) * smoothstep(-0.25, -0.85, dirX);
          x -= 0.34 * wScale * hipBack;
        }
      } else {
        // Subtle male pectoral plane + upper back lat fullness
        if (dirX > 0.3) {
          const pecs =
            (gauss(dirZ - 0.42, 0.36) + gauss(dirZ + 0.42, 0.36)) *
            gauss(t - 0.7, 0.12) *
            smoothstep(0.3, 0.8, dirX);
          x += 0.24 * wScale * pecs;
        }
      }
    }

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  torsoGeoCache.set(key, geo);
  return geo;
}

/**
 * Generates a crisp 512×512 tailored jacket + inner shirt + belt + lapel PBR clothing texture
 * wrapped cleanly around the continuous sculpted torso mesh (zero blocky chest slabs!).
 */
export function getSculptedTorsoTexture(
  jacketColor: string,
  shirtColor: string,
  pantsColor: string,
  isOfficer: boolean,
  isFemale: boolean,
  garmentStyle: GarmentStyle = isOfficer ? 'officer' : 'jacket',
  jerseyNumber?: string,
): THREE.CanvasTexture {
  const numTag = jerseyNumber ?? '';
  const key = `${jacketColor}_${shirtColor}_${pantsColor}_${isOfficer ? 'cop' : 'civ'}_${isFemale ? 'f' : 'm'}_${garmentStyle}_${numTag}`;
  const cached = torsoTexCache.get(key);
  if (cached) return cached;

  const W = 512;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // 1. Upper garment base + lower pelvis / pants band beneath waist (y = 396)
  ctx.fillStyle = jacketColor;
  ctx.fillRect(0, 0, W, 396);
  ctx.fillStyle = pantsColor;
  ctx.fillRect(0, 396, W, 116);

  // Subtle woven fabric grain across jacket & pants
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
  for (let x = 0; x < W; x += 6) ctx.fillRect(x, 0, 1, H);

  if (garmentStyle === 'officer' || isOfficer) {
    // Crisp uniform button placket, pleated pockets & metallic shield badge
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(249, 46, 14, 340);
    ctx.fillStyle = '#cbd5e1';
    for (let by = 92; by <= 340; by += 48) {
      ctx.beginPath();
      ctx.arc(256, by, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(184, 154, 44, 52);
    ctx.strokeRect(284, 154, 44, 52);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(204, 154, 4, 52);
    ctx.fillRect(304, 154, 4, 52);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(206, 134, 11, 0, Math.PI * 2);
    ctx.fill();
  } else if (garmentStyle === 'jersey') {
    // Breathable athletic mesh micro-dots
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    for (let my = 44; my < 372; my += 10) {
      for (let mx = (my % 20 === 4 ? 4 : 0); mx < W; mx += 10) {
        ctx.fillRect(mx, my, 2, 2);
      }
    }
    // Contrast athletic collar V & lower hem trim
    ctx.strokeStyle = shirtColor;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(222, 22);
    ctx.lineTo(256, 86);
    ctx.lineTo(290, 22);
    ctx.stroke();
    ctx.fillStyle = shirtColor;
    ctx.fillRect(0, 366, W, 12);

    // Bold outlined front number (x=256) and seamlessly wrapped back number (x=0 & x=512)
    const displayNum = numTag || '12';
    ctx.font = '900 108px "Arial Black", Impact, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = shirtColor;
    ctx.lineWidth = 10;
    ctx.fillStyle = '#ffffff';
    for (const nx of [256, 0, W]) {
      ctx.strokeText(displayNum, nx, 220);
      ctx.fillText(displayNum, nx, 220);
    }
  } else if (garmentStyle === 'hoodie') {
    // Soft fleece texture + center kangaroo pouch + drawstring cords + ribbed waist
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    ctx.ellipse(256, 44, 34, 16, 0, 0, Math.PI);
    ctx.fill();

    // Ribbed cuff hem
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(0, 362, W, 24);

    // Kangaroo pouch pocket
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.beginPath();
    ctx.moveTo(192, 272);
    ctx.lineTo(320, 272);
    ctx.lineTo(342, 356);
    ctx.lineTo(170, 356);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Twin drawstrings with metal tips
    ctx.strokeStyle = shirtColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    for (const dx of [240, 272]) {
      ctx.beginPath();
      ctx.moveTo(dx, 46);
      ctx.lineTo(dx + (dx < 256 ? -4 : 4), 144);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(dx + (dx < 256 ? -6 : 2), 140, 4, 9);
    }
  } else if (garmentStyle === 'suit') {
    // Tailored dress shirt V, sharp notched lapels, silk tie (male), breast pocket square & buttons
    const openHalfW = isFemale ? 34 : 38;
    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    ctx.moveTo(256 - openHalfW, 38);
    ctx.lineTo(256 + openHalfW, 38);
    ctx.lineTo(256, 242);
    ctx.closePath();
    ctx.fill();

    if (!isFemale) {
      ctx.fillStyle = jacketColor === '#1e293b' || jacketColor === '#0f172a' ? '#b91c1c' : '#1e3a8a';
      ctx.beginPath();
      ctx.moveTo(249, 44);
      ctx.lineTo(263, 44);
      ctx.lineTo(266, 212);
      ctx.lineTo(256, 232);
      ctx.lineTo(246, 212);
      ctx.closePath();
      ctx.fill();
      // Windsor knot highlight
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(250, 46, 12, 10);
    }

    // Suit jacket center buttons & breast pocket square
    ctx.fillStyle = '#0f172a';
    for (const by of [258, 314]) {
      ctx.beginPath();
      ctx.arc(256, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(192, 152);
    ctx.lineTo(222, 152);
    ctx.lineTo(214, 136);
    ctx.lineTo(198, 140);
    ctx.closePath();
    ctx.fill();

    // Sharp lapel seam creases
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(256 - openHalfW - 8, 42);
    ctx.lineTo(256, 246);
    ctx.lineTo(256 + openHalfW + 8, 42);
    ctx.stroke();
  } else if (garmentStyle === 'winter_coat') {
    // Quilted horizontal puffer baffles, storm placket & snap buttons
    for (let by = 68; by <= 336; by += 56) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(0, by - 14, W, 12);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, by);
      ctx.lineTo(W, by);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.fillRect(245, 42, 22, 344);
    ctx.fillStyle = '#e2e8f0';
    for (let sy = 78; sy <= 346; sy += 64) {
      ctx.beginPath();
      ctx.arc(256, sy, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }
    // Contrast inner collar warmth
    ctx.fillStyle = shirtColor;
    ctx.fillRect(216, 10, 80, 28);
  } else if (garmentStyle === 'polo') {
    // Contrast collar + narrow 2-button front placket + embroidered chest crest
    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    ctx.moveTo(214, 18);
    ctx.lineTo(256, 62);
    ctx.lineTo(298, 18);
    ctx.lineTo(298, 48);
    ctx.lineTo(256, 74);
    ctx.lineTo(214, 48);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fillRect(249, 64, 14, 90);
    ctx.fillStyle = '#f8fafc';
    for (const by of [88, 122]) {
      ctx.beginPath();
      ctx.arc(256, by, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    ctx.arc(212, 132, 6.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (garmentStyle === 'flamingo_shirt') {
    // Crisp blue buttondown shirt patterned with tropical pink flamingos (Deb's server Luke!)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(247, 36, 18, 348);

    // Pointed camp/dress shirt collar flaps
    ctx.fillStyle = '#3b82f6';
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(256, 40);
      ctx.lineTo(256 + dir * 48, 34);
      ctx.lineTo(256 + dir * 32, 72);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Center placket seam + pearlescent buttons
    ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.fillRect(255, 44, 2, 336);
    for (const by of [80, 132, 184, 236, 288, 340]) {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(256, by, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.beginPath();
      ctx.arc(256, by, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Left breast pocket
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.fillRect(288, 108, 44, 48);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(288, 108, 44, 48);

    // Painted pink flamingos across front, flanks, and back
    const flamingos: Array<[number, number, number, number]> = [
      [196, 112, 1.0, 1],
      [338, 178, 0.95, -1],
      [192, 238, 1.05, 1],
      [318, 294, 0.95, -1],
      [210, 336, 0.88, 1],
      [368, 92, 0.92, -1],
      [52, 128, 1.0, 1],
      [106, 254, 0.95, -1],
      [414, 152, 0.96, 1],
      [464, 272, 1.0, -1],
      [70, 326, 0.9, 1],
      [444, 72, 0.88, -1],
    ];
    for (const [fx, fy, sc, flip] of flamingos) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(sc * flip, sc);
      // Thin standing + bent legs
      ctx.strokeStyle = '#be185d';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-2, 6);
      ctx.lineTo(-2, 28);
      ctx.moveTo(2, 6);
      ctx.lineTo(10, 18);
      ctx.lineTo(1, 22);
      ctx.stroke();
      // Oval pink body
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 8.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
      // Darker magenta wing accent
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.ellipse(-3, 1, 8, 4.5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      // S-curved neck + head
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(9, -3);
      ctx.bezierCurveTo(18, -14, 4, -22, 14, -28);
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(15, -29, 4.2, 0, Math.PI * 2);
      ctx.fill();
      // Hooked black beak
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(18, -30);
      ctx.lineTo(25, -27);
      ctx.lineTo(21, -23);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Upgraded open tailored jacket: inner shirt folds, zipper teeth, chest welt pocket & lapels
    const openHalfW = isFemale ? 36 : 42;
    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    ctx.moveTo(256 - openHalfW, 44);
    ctx.lineTo(256 + openHalfW, 44);
    ctx.lineTo(256 + openHalfW * 0.72, 386);
    ctx.lineTo(256 - openHalfW * 0.72, 386);
    ctx.closePath();
    ctx.fill();

    const shirtShade = ctx.createLinearGradient(256 - openHalfW, 0, 256 + openHalfW, 0);
    shirtShade.addColorStop(0, 'rgba(0,0,0,0.26)');
    shirtShade.addColorStop(0.22, 'rgba(0,0,0,0)');
    shirtShade.addColorStop(0.78, 'rgba(0,0,0,0)');
    shirtShade.addColorStop(1, 'rgba(0,0,0,0.26)');
    ctx.fillStyle = shirtShade;
    ctx.fillRect(256 - openHalfW, 44, openHalfW * 2, 342);

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(256, 44, openHalfW * 0.78, isFemale ? 26 : 18, 0, 0, Math.PI);
    ctx.fill();

    // Metallic zipper teeth & crisp lapel fold
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(256 - openHalfW, 44);
    ctx.lineTo(256 - openHalfW * 0.72, 386);
    ctx.moveTo(256 + openHalfW, 44);
    ctx.lineTo(256 + openHalfW * 0.72, 386);
    ctx.stroke();

    ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
    for (let zy = 58; zy <= 372; zy += 12) {
      const t = (zy - 44) / 342;
      const hw = openHalfW * (1 - 0.28 * t);
      ctx.fillRect(256 - hw - 3, zy, 3, 5);
      ctx.fillRect(256 + hw, zy, 3, 5);
    }

    // Chest pocket welt
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.36)';
    ctx.lineWidth = 3;
    ctx.strokeRect(184, 146, 36, 42);
  }

  // 3. Collar band at neck base + leather belt & metallic buckle
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(0, 0, W, 34);

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 382, W, 30);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fillRect(0, 384, W, 3);
  ctx.fillStyle = isFemale ? '#facc15' : '#cbd5e1';
  ctx.fillRect(239, 385, 34, 24);
  ctx.fillStyle = '#111827';
  ctx.fillRect(246, 390, 20, 14);

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 380);
  ctx.lineTo(W, 380);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  torsoTexCache.set(key, tex);
  return tex;
}

/** Smooth organic LatheGeometry upper arm (deltoid cap -> bicep -> elbow) — zero Lego ball joints! */
export function getSculptedUpperArmGeo(scale: number): THREE.BufferGeometry {
  const key = `uarm_${scale.toFixed(2)}`;
  const cached = limbGeoCache.get(key);
  if (cached) return cached;

  const pts = [
    new THREE.Vector2(0.01, 0.85),
    new THREE.Vector2(0.65 * scale, 0.72),
    new THREE.Vector2(1.06 * scale, 0.25),
    new THREE.Vector2(1.02 * scale, -0.7),
    new THREE.Vector2(0.98 * scale, -2.0),
    new THREE.Vector2(0.86 * scale, -3.5),
    new THREE.Vector2(0.8 * scale, -4.45),
    new THREE.Vector2(0.01, -4.7),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  limbGeoCache.set(key, geo);
  return geo;
}

/** Smooth organic LatheGeometry forearm (elbow -> forearm muscle -> wrist). */
export function getSculptedForearmGeo(scale: number): THREE.BufferGeometry {
  const key = `farm_${scale.toFixed(2)}`;
  const cached = limbGeoCache.get(key);
  if (cached) return cached;

  const pts = [
    new THREE.Vector2(0.01, 0.4),
    new THREE.Vector2(0.76 * scale, 0.15),
    new THREE.Vector2(0.86 * scale, -0.75),
    new THREE.Vector2(0.74 * scale, -2.2),
    new THREE.Vector2(0.58 * scale, -3.75),
    new THREE.Vector2(0.52 * scale, -4.1),
    new THREE.Vector2(0.01, -4.2),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  limbGeoCache.set(key, geo);
  return geo;
}

/** Articulated Tier 4 anatomical upper thigh (`y = +0.5 .. -5.6`) ending smoothly inside the knee joint. */
export function getSculptedThighGeo(scale: number, isFemale: boolean): THREE.BufferGeometry {
  const key = `thigh_${scale.toFixed(2)}_${isFemale ? 'f' : 'm'}`;
  const cached = limbGeoCache.get(key);
  if (cached) return cached;

  const hipR = (isFemale ? 1.44 : 1.38) * scale;
  const kneeR = (isFemale ? 0.94 : 1.04) * scale;
  const pts = [
    new THREE.Vector2(0.01, 0.48),
    new THREE.Vector2(hipR, 0.0),
    new THREE.Vector2(hipR * 0.96, -1.6),
    new THREE.Vector2(hipR * 0.85, -3.5),
    new THREE.Vector2(kneeR, -5.05),
    new THREE.Vector2(kneeR * 0.92, -5.35),
    new THREE.Vector2(0.01, -5.6),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  limbGeoCache.set(key, geo);
  return geo;
}

/** Articulated Tier 4 anatomical lower calf & ankle (`y = +0.38 .. -5.52`) mounted at knee pivot `y = -5.3`. */
export function getSculptedCalfGeo(scale: number, isFemale: boolean): THREE.BufferGeometry {
  const key = `calf_${scale.toFixed(2)}_${isFemale ? 'f' : 'm'}`;
  const cached = limbGeoCache.get(key);
  if (cached) return cached;

  const kneeR = (isFemale ? 0.92 : 1.02) * scale;
  const calfR = (isFemale ? 1.02 : 1.12) * scale;
  const ankleR = (isFemale ? 0.68 : 0.78) * scale;
  const pts = [
    new THREE.Vector2(0.01, 0.38),
    new THREE.Vector2(kneeR * 0.88, 0.05),
    new THREE.Vector2(calfR, -1.6),
    new THREE.Vector2(calfR * 0.88, -3.15),
    new THREE.Vector2(ankleR, -4.95),
    new THREE.Vector2(ankleR * 0.86, -5.42),
    new THREE.Vector2(0.01, -5.52),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  limbGeoCache.set(key, geo);
  return geo;
}

export interface Tier4ShoeGeos {
  upper: THREE.BufferGeometry;
  midsole: THREE.BufferGeometry;
  toeCap: THREE.BufferGeometry;
  heelTab: THREE.BufferGeometry;
  tongue: THREE.BufferGeometry;
}

/** Shared Tier 4 multi-part athletic sneaker / boot geometries (cached per scale). */
export function getTier4ShoeGeos(scale: number): Tier4ShoeGeos {
  const s = scale.toFixed(2);
  return {
    upper: getCachedPrimitiveGeo(
      `shoe_upper_${s}`,
      () => new THREE.CapsuleGeometry(0.82 * scale, 1.82, 8, 12),
    ),
    midsole: getCachedPrimitiveGeo(
      `shoe_sole_${s}`,
      () => new THREE.CapsuleGeometry(0.86 * scale, 1.98, 6, 10),
    ),
    toeCap: getCachedPrimitiveGeo(
      `shoe_toe_${s}`,
      () => new THREE.SphereGeometry(0.76 * scale, 10, 8),
    ),
    heelTab: getCachedPrimitiveGeo(
      `shoe_heel_${s}`,
      () => new THREE.BoxGeometry(0.55 * scale, 0.85, 1.05 * scale),
    ),
    tongue: getCachedPrimitiveGeo(
      `shoe_tongue_${s}`,
      () => new THREE.BoxGeometry(0.85 * scale, 0.42, 0.92 * scale),
    ),
  };
}

/** Shared cached extruded Swiss cheesehead wedge geometry for Lambeau fans. */
export function getCachedCheeseheadGeo(): THREE.BufferGeometry {
  if (cachedCheeseheadGeo) return cachedCheeseheadGeo;
  const cheeseShape = new THREE.Shape();
  cheeseShape.moveTo(-2.15, 0);
  cheeseShape.lineTo(2.15, 0);
  cheeseShape.lineTo(0.25, 2.45);
  cheeseShape.closePath();
  const wedgeGeo = new THREE.ExtrudeGeometry(cheeseShape, {
    depth: 2.35,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    bevelSegments: 2,
  });
  wedgeGeo.center();
  cachedCheeseheadGeo = wedgeGeo;
  return wedgeGeo;
}

/** Smooth organic LatheGeometry thigh & calf leg (kept for compatibility). */
export function getSculptedLegGeo(scale: number, isFemale: boolean): THREE.BufferGeometry {
  const key = `leg_${scale.toFixed(2)}_${isFemale ? 'f' : 'm'}`;
  const cached = limbGeoCache.get(key);
  if (cached) return cached;

  const hipR = (isFemale ? 1.44 : 1.38) * scale;
  const kneeR = (isFemale ? 0.96 : 1.06) * scale;
  const calfR = (isFemale ? 1.02 : 1.12) * scale;
  const ankleR = (isFemale ? 0.68 : 0.78) * scale;

  const pts = [
    new THREE.Vector2(0.01, 0.45),
    new THREE.Vector2(hipR, 0.0),
    new THREE.Vector2(hipR * 0.96, -1.8),
    new THREE.Vector2(hipR * 0.84, -3.8),
    new THREE.Vector2(kneeR, -5.3),
    new THREE.Vector2(calfR, -6.9),
    new THREE.Vector2(calfR * 0.88, -8.4),
    new THREE.Vector2(ankleR, -10.2),
    new THREE.Vector2(ankleR * 0.85, -10.7),
    new THREE.Vector2(0.01, -10.8),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  limbGeoCache.set(key, geo);
  return geo;
}

/**
 * Builds smooth, organic sculpted 3D hair hugging the head contour — ZERO rectangular boxes!
 */
export function buildSculptedHairGroup(
  style: AvatarHairStyle,
  hairMat: THREE.Material,
  accentColor: string,
  textures: { fabricWeaveBump: THREE.Texture },
  faceStyle: AvatarFaceStyle,
): THREE.Group {
  const hairGroup = new THREE.Group();
  const widthScale = faceStyle === 'soft' ? 1.06 : 1.0;
  const fKey = faceStyle === 'soft' ? 's' : 'n';

  // Conforming organic scalp hair shell (cached per geometry variant)
  const buildHairCap = (
    capKey: string,
    opts: {
      topLift?: number;
      sideTight?: number;
      backDrop?: number;
      foreheadY?: number;
      sweepAsym?: boolean;
      fadeTaper?: boolean;
    } = {},
  ): THREE.Mesh => {
    const capGeo = getCachedPrimitiveGeo(`hcap_${capKey}_${fKey}`, () => {
      const topLift = opts.topLift ?? 0.08;
      const sideTight = opts.sideTight ?? 1.0;
      const backDrop = opts.backDrop ?? 0.54;
      const foreheadY = opts.foreheadY ?? 0.4;

      const geo = new THREE.SphereGeometry(1.0, 28, 20);
      const pos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const nx = pos.getX(i);
        const ny = pos.getY(i);
        const nz = pos.getZ(i);

        const isFront = smoothstep(-0.18, 0.48, nx);
        const sidePartDrop = opts.sweepAsym
          ? 0.1 * smoothstep(-0.2, 0.8, nz) * isFront
          : 0;
        const minY = -backDrop * (1 - isFront) + (foreheadY - sidePartDrop) * isFront;
        const clampedY = Math.max(ny, minY);

        let rx = 1.5;
        let ry = 1.72;
        let rz = 1.35 * widthScale * sideTight;

        if (opts.fadeTaper) {
          const topMask = smoothstep(0.45, 0.85, clampedY);
          rz *= 0.96 + 0.05 * topMask;
          rx *= 0.98 + 0.04 * topMask;
          ry += topLift * topMask;
        } else if (opts.sweepAsym) {
          const crownMask = smoothstep(0.32, 0.9, clampedY);
          const sideWave = smoothstep(-0.5, 0.7, nz) * crownMask;
          ry += (topLift + 0.09 * sideWave) * crownMask;
          rx += 0.1 * smoothstep(0.1, 0.85, nx) * crownMask;
          rz += 0.08 * crownMask;
        } else {
          ry += topLift * smoothstep(0.35, 0.95, clampedY);
        }

        pos.setXYZ(i, nx * rx, clampedY * ry, nz * rz);
      }
      geo.computeVertexNormals();
      return geo;
    });
    const mesh = new THREE.Mesh(capGeo, hairMat);
    mesh.castShadow = true;
    return mesh;
  };

  if (style === 'buzz') {
    hairGroup.add(
      buildHairCap('buzz', { topLift: 0.01, sideTight: 0.985, backDrop: 0.34, foreheadY: 0.44 }),
    );
    return hairGroup;
  }

  if (style === 'fade') {
    hairGroup.add(
      buildHairCap('fade', { topLift: 0.22, sideTight: 0.98, backDrop: 0.32, foreheadY: 0.42, fadeTaper: true }),
    );
    return hairGroup;
  }

  if (style === 'sweep') {
    hairGroup.add(
      buildHairCap('sweep', { topLift: 0.14, sideTight: 1.03, backDrop: 0.56, foreheadY: 0.38, sweepAsym: true }),
    );
    return hairGroup;
  }

  if (style === 'cap') {
    hairGroup.add(
      buildHairCap('under_cap', { topLift: 0.01, sideTight: 0.99, backDrop: 0.44, foreheadY: 0.46 }),
    );

    const capMat = getCachedCharacterMaterial(`cap_${accentColor.toLowerCase()}`, () =>
      new THREE.MeshStandardMaterial({
        color: accentColor,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.25,
        roughness: 0.6,
      }),
    );
    const capGroup = new THREE.Group();
    capGroup.position.set(-0.04, 0.56, 0);
    capGroup.rotation.z = 0.08;

    const domeGeo = getCachedPrimitiveGeo(
      'cap_dome',
      () => new THREE.SphereGeometry(1.52, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5),
    );
    const dome = new THREE.Mesh(domeGeo, capMat);
    dome.scale.set(1.04, 0.96, 0.95 * widthScale);

    const topBtn = new THREE.Mesh(
      getCachedPrimitiveGeo('cap_btn', () => new THREE.SphereGeometry(0.16, 8, 6)),
      capMat,
    );
    topBtn.position.set(0, 1.46, 0);

    const brimGeo = getCachedPrimitiveGeo(`cap_brim_${fKey}`, () => {
      const brimShape = new THREE.Shape();
      brimShape.moveTo(0.85, -1.24 * widthScale);
      brimShape.quadraticCurveTo(2.72, -1.15 * widthScale, 2.86, 0);
      brimShape.quadraticCurveTo(2.72, 1.15 * widthScale, 0.85, 1.24 * widthScale);
      brimShape.quadraticCurveTo(1.22, 0, 0.85, -1.24 * widthScale);
      const geo = new THREE.ExtrudeGeometry(brimShape, {
        depth: 0.14,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.04,
        bevelSegments: 2,
      });
      geo.rotateX(Math.PI / 2);
      const bPos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < bPos.count; i++) {
        const bx = bPos.getX(i);
        const by = bPos.getY(i);
        const bz = bPos.getZ(i);
        const arch = -0.18 * (bz * bz) * smoothstep(0.8, 2.5, bx);
        const pitch = -0.14 * Math.max(0, bx - 0.9);
        bPos.setY(i, by + arch + pitch);
      }
      geo.computeVertexNormals();
      return geo;
    });
    const brim = new THREE.Mesh(brimGeo, capMat);
    brim.position.set(0.05, 0.14, 0);

    capGroup.add(dome, topBtn, brim);
    hairGroup.add(capGroup);
    return hairGroup;
  }

  if (style === 'beanie') {
    hairGroup.add(
      buildHairCap('under_beanie', { topLift: 0.0, sideTight: 0.99, backDrop: 0.42, foreheadY: 0.56 }),
    );

    const beanieMat = getCachedCharacterMaterial(`beanie_${accentColor.toLowerCase()}`, () =>
      new THREE.MeshStandardMaterial({
        color: accentColor,
        bumpMap: textures.fabricWeaveBump,
        bumpScale: 0.45,
        roughness: 0.86,
      }),
    );
    const beanieGroup = new THREE.Group();
    beanieGroup.position.set(-0.14, 0.72, 0);
    beanieGroup.rotation.z = 0.24;

    const dome = new THREE.Mesh(
      getCachedPrimitiveGeo(
        'beanie_dome',
        () => new THREE.SphereGeometry(1.5, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
      ),
      beanieMat,
    );
    dome.scale.set(1.02, 1.15, 0.96 * widthScale);

    const cuff = new THREE.Mesh(
      getCachedPrimitiveGeo('beanie_cuff', () => new THREE.TorusGeometry(1.38, 0.24, 10, 24)),
      beanieMat,
    );
    cuff.rotation.x = Math.PI / 2;
    cuff.scale.set(1.03, 0.95 * widthScale, 1.0);
    cuff.position.set(0, 0.14, 0);

    beanieGroup.add(dome, cuff);
    hairGroup.add(beanieGroup);
    return hairGroup;
  }

  hairGroup.add(buildHairCap('long_base', { topLift: 0.1, backDrop: 0.56, foreheadY: 0.39 }));

  if (style === 'ponytail') {
    const tie = new THREE.Mesh(
      getCachedPrimitiveGeo('pony_tie', () => new THREE.TorusGeometry(0.42, 0.1, 8, 14)),
      getCachedCharacterMaterial(`hairtie_${accentColor.toLowerCase()}`, () =>
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45 }),
      ),
    );
    tie.rotation.y = Math.PI / 2;
    tie.position.set(-1.52, 0.72, 0);

    const tailGeo = getCachedPrimitiveGeo('pony_tail', () => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.5, 0.72, 0),
        new THREE.Vector3(-2.12, 0.32, 0),
        new THREE.Vector3(-2.24, -1.1, 0),
        new THREE.Vector3(-1.95, -2.65, 0),
      ]);
      const geo = new THREE.TubeGeometry(curve, 16, 0.42, 10, false);
      const tPos = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < tPos.count; i++) {
        const y = tPos.getY(i);
        const taper = Math.max(0.28, smoothstep(-2.8, 0.6, y));
        const cx = curve.getPoint(Math.max(0, Math.min(1, (0.72 - y) / 3.4))).x;
        tPos.setX(i, cx + (tPos.getX(i) - cx) * taper);
        tPos.setZ(i, tPos.getZ(i) * taper);
      }
      geo.computeVertexNormals();
      return geo;
    });
    hairGroup.add(tie, new THREE.Mesh(tailGeo, hairMat));
  } else if (style === 'bob') {
    for (const side of [-1, 1]) {
      const lockGeo = getCachedPrimitiveGeo(`bob_lock_${side}_${fKey}`, () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.05, 1.35, side * 1.05 * widthScale),
          new THREE.Vector3(-0.08, 0.2, side * 1.42 * widthScale),
          new THREE.Vector3(-0.18, -1.25, side * 1.24 * widthScale),
        ]);
        return new THREE.TubeGeometry(curve, 12, 0.54, 10, false);
      });
      hairGroup.add(new THREE.Mesh(lockGeo, hairMat));
    }
    const backCurtain = new THREE.Mesh(
      getCachedPrimitiveGeo('bob_curtain', () => new THREE.SphereGeometry(1.38, 16, 12)),
      hairMat,
    );
    backCurtain.scale.set(0.68, 1.32, 1.02 * widthScale);
    backCurtain.position.set(-0.98, -0.25, 0);
    hairGroup.add(backCurtain);
  } else if (style === 'long_waves') {
    for (const side of [-1, 1]) {
      const lockGeo = getCachedPrimitiveGeo(`waves_lock_${side}_${fKey}`, () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, 1.36, side * 0.98 * widthScale),
          new THREE.Vector3(-0.05, 0.15, side * 1.46 * widthScale),
          new THREE.Vector3(-0.22, -1.45, side * 1.56 * widthScale),
          new THREE.Vector3(-0.12, -2.95, side * 1.48 * widthScale),
        ]);
        return new THREE.TubeGeometry(curve, 16, 0.58, 10, false);
      });
      hairGroup.add(new THREE.Mesh(lockGeo, hairMat));
    }
    const backFlow = new THREE.Mesh(
      getCachedPrimitiveGeo('waves_back', () => new THREE.CapsuleGeometry(1.14, 3.1, 10, 14)),
      hairMat,
    );
    backFlow.scale.set(0.58, 1.0, 1.28 * widthScale);
    backFlow.position.set(-1.12, -1.35, 0);
    backFlow.rotation.z = -0.06;
    const softBang = new THREE.Mesh(
      getCachedPrimitiveGeo('waves_bang', () => new THREE.SphereGeometry(0.95, 14, 10)),
      hairMat,
    );
    softBang.scale.set(1.02, 0.46, 1.22 * widthScale);
    softBang.position.set(0.52, 1.42, 0.22);
    softBang.rotation.z = -0.22;
    hairGroup.add(backFlow, softBang);
  } else if (style === 'high_bun') {
    const bun = new THREE.Mesh(
      getCachedPrimitiveGeo('bun_sphere', () => new THREE.SphereGeometry(0.96, 16, 12)),
      hairMat,
    );
    bun.scale.set(1.02, 0.9, 1.02);
    bun.position.set(-0.46, 2.28, 0);
    const ring = new THREE.Mesh(
      getCachedPrimitiveGeo('bun_ring', () => new THREE.TorusGeometry(0.68, 0.12, 8, 16)),
      getCachedCharacterMaterial(`hairtie_${accentColor.toLowerCase()}`, () =>
        new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.42 }),
      ),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.set(-0.46, 1.78, 0);
    hairGroup.add(bun, ring);
  } else if (style === 'curls') {
    const offsets: Array<[number, number, number, number]> = [
      [0.2, 1.62, 0, 0.88],
      [-0.55, 1.65, 0, 0.92],
      [-1.12, 1.12, 0, 0.85],
      [0.05, 1.42, -0.88, 0.78],
      [0.05, 1.42, 0.88, 0.78],
      [-0.68, 1.15, -0.95, 0.76],
      [-0.68, 1.15, 0.95, 0.76],
      [-1.08, 0.45, -0.85, 0.72],
      [-1.08, 0.45, 0.85, 0.72],
    ];
    const curlGeo = getCachedPrimitiveGeo('curl_unit', () => new THREE.SphereGeometry(1, 10, 8));
    for (const [cx, cy, cz, r] of offsets) {
      const cMesh = new THREE.Mesh(curlGeo, hairMat);
      cMesh.scale.setScalar(r);
      cMesh.position.set(cx, cy, cz * widthScale);
      hairGroup.add(cMesh);
    }
  }

  return hairGroup;
}
