/**
 * GraphicsQuality — Tiered graphics quality & realism presets (LOW / MEDIUM / HIGH / ULTRA).
 *
 * Keeps Oshkosh GTR silky-smooth at 60 FPS across everything from iPads and integrated laptops
 * up to discrete desktop GPUs while scaling CSM shadows, Half-Res GTAO ambient occlusion,
 * hardware MSAA + SMAA anti-aliasing, texture anisotropy, foliage wind, and draw distance.
 */

export type GraphicsPresetId = 'low' | 'medium' | 'high' | 'ultra';

export interface GraphicsPresetConfig {
  id: GraphicsPresetId;
  label: string;
  shortTag: string;
  summary: string;
  maxPixelRatio: number;
  msaaSamples: number;
  enableSmaa: boolean;
  enableGtao: boolean;
  gtaoSamples: number;
  gtaoScale: number;
  shadowMapSize: number;
  shadowFar: number;
  anisotropy: number;
  cullRadius: number;
  enableWindSway: boolean;
  enableWaterRipples: boolean;
  iblUpdateIntervalHours: number;
}

export const GRAPHICS_PRESET_ORDER: GraphicsPresetId[] = ['low', 'medium', 'high', 'ultra'];

export const GRAPHICS_PRESETS: Record<GraphicsPresetId, GraphicsPresetConfig> = {
  low: {
    id: 'low',
    label: 'LOW (60 FPS SAVER)',
    shortTag: 'LOW',
    summary: '1.0x DPR • Fast shadows • PBR + Dynamic IBL • AO & SMAA off for older laptops/tablets',
    maxPixelRatio: 1.0,
    msaaSamples: 0,
    enableSmaa: false,
    enableGtao: false,
    gtaoSamples: 0,
    gtaoScale: 0.5,
    shadowMapSize: 1024,
    shadowFar: 900,
    anisotropy: 2,
    cullRadius: 2150,
    enableWindSway: false,
    enableWaterRipples: true,
    iblUpdateIntervalHours: 0.35,
  },
  medium: {
    id: 'medium',
    label: 'MEDIUM (BALANCED)',
    shortTag: 'MED',
    summary: '1.35x DPR • 2x MSAA • Cascaded shadows • Real water, sky, wet puddles & foliage wind',
    maxPixelRatio: 1.35,
    msaaSamples: 2,
    enableSmaa: false,
    enableGtao: false,
    gtaoSamples: 0,
    gtaoScale: 0.5,
    shadowMapSize: 1024,
    shadowFar: 1300,
    anisotropy: 4,
    cullRadius: 2550,
    enableWindSway: true,
    enableWaterRipples: true,
    iblUpdateIntervalHours: 0.16,
  },
  high: {
    id: 'high',
    label: 'HIGH (REALISM)',
    shortTag: 'HIGH',
    summary: '1.5x DPR • 4x MSAA + SMAA • 2K CSM shadows • Half-res GTAO • Full PBR & wet puddles',
    maxPixelRatio: 1.5,
    msaaSamples: 4,
    enableSmaa: true,
    enableGtao: true,
    gtaoSamples: 8,
    gtaoScale: 0.5,
    shadowMapSize: 2048,
    shadowFar: 1680,
    anisotropy: 8,
    cullRadius: 2800,
    enableWindSway: true,
    enableWaterRipples: true,
    iblUpdateIntervalHours: 0.1,
  },
  ultra: {
    id: 'ultra',
    label: 'ULTRA (MAX GTA)',
    shortTag: 'ULTRA',
    summary: '2.0x DPR • 4x MSAA + SMAA • Long-range 2K CSM • High-sample GTAO • 16x Anisotropy',
    maxPixelRatio: 2.0,
    msaaSamples: 4,
    enableSmaa: true,
    enableGtao: true,
    gtaoSamples: 12,
    gtaoScale: 0.65,
    shadowMapSize: 2048,
    shadowFar: 2250,
    anisotropy: 16,
    cullRadius: 3300,
    enableWindSway: true,
    enableWaterRipples: true,
    iblUpdateIntervalHours: 0.06,
  },
};

const STORAGE_KEY = 'oshkosh_gtr_graphics_quality';

export function detectDefaultGraphicsPreset(): GraphicsPresetId {
  if (typeof window === 'undefined') return 'high';
  const isTouchDevice =
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) ||
    window.matchMedia?.('(pointer: coarse)').matches;
  if (isTouchDevice) {
    return 'medium';
  }
  return 'high';
}

export function loadGraphicsPreset(): GraphicsPresetId {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'ultra') {
      return raw;
    }
  } catch {
    // Ignore storage restrictions
  }
  return detectDefaultGraphicsPreset();
}

export function saveGraphicsPreset(id: GraphicsPresetId): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore storage restrictions
  }
}

export function nextGraphicsPreset(current: GraphicsPresetId, delta = 1): GraphicsPresetId {
  const idx = GRAPHICS_PRESET_ORDER.indexOf(current);
  const nextIdx =
    (((idx + delta) % GRAPHICS_PRESET_ORDER.length) + GRAPHICS_PRESET_ORDER.length) %
    GRAPHICS_PRESET_ORDER.length;
  return GRAPHICS_PRESET_ORDER[nextIdx];
}
