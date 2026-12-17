import * as THREE from 'three';
import type { BuildingColor } from '../engine/cityLayout';

export const BUILDING_COLORS: Record<BuildingColor, number> = {
  emerald: 0x00e676,
  cyan: 0x00e5ff,
  indigo: 0x7c4dff,
  gold: 0xffd600,
};

export const NEON_SKYBRIDGE = 0x00e5ff;
export const NEON_SWAP = 0xff6d00;
export const BEACON_RED = 0xff1744;
export const BEACON_AMBER = 0xffab00;
export const TRAIN_COLOR = 0xffffff;
export const RAIL_COLOR = 0x546e7a;
export const GROUND_COLOR = 0x0a0a0a;
export const GRID_COLOR = 0x1a237e;

/** Converts hex number to Three.js Color */
export function hex(c: number): THREE.Color {
  return new THREE.Color(c);
}

/** IST-based ambient light color: warm day vs cool night */
export function getISTLightColor(istHour: number): { ambient: number; directional: number; intensity: number } {
  if (istHour >= 6 && istHour < 8) {
    // Sunrise
    return { ambient: 0x442211, directional: 0xff9944, intensity: 0.6 };
  } else if (istHour >= 8 && istHour < 17) {
    // Day
    return { ambient: 0x334455, directional: 0xffffff, intensity: 1.0 };
  } else if (istHour >= 17 && istHour < 20) {
    // Sunset
    return { ambient: 0x443322, directional: 0xff7722, intensity: 0.7 };
  } else {
    // Night
    return { ambient: 0x050a1a, directional: 0x1a2244, intensity: 0.3 };
  }
}

export function getISTHour(): number {
  const now = new Date();
  // IST = UTC+5:30
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const istMs = utcMs + 5.5 * 3600_000;
  return new Date(istMs).getHours();
}
