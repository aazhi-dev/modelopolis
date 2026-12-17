import * as THREE from 'three';
import type { BuildingColor } from '../engine/cityLayout';

export const BUILDING_COLORS: Record<BuildingColor, number> = {
  emerald: 0x10f98c,
  cyan: 0x22d3ee,
  indigo: 0x818cf8,
  gold: 0xfacc15,
};

export const NEON_SKYBRIDGE = 0x38bdf8;
export const NEON_SWAP = 0xfb923c;
export const BEACON_RED = 0xf43f5e;
export const BEACON_AMBER = 0xf59e0b;
export const TRAIN_COLOR = 0xf8fafc;
export const RAIL_COLOR = 0x38bdf8;
export const GROUND_COLOR = 0x070b14;
export const GRID_COLOR = 0x1e3a5f;

export interface ISTLightTheme {
  ambient: number;
  directional: number;
  intensity: number;
  sky: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
}

/** Converts hex number to Three.js Color */
export function hex(c: number): THREE.Color {
  return new THREE.Color(c);
}

/**
 * IST-based lighting & atmosphere config.
 * Keeps directional illumination balanced across neutral/cool whites so
 * emerald/cyan/indigo/gold glass towers stay vibrant at every hour.
 */
export function getISTLightColor(istHour: number): ISTLightTheme {
  if (istHour >= 6 && istHour < 9) {
    // Sunrise / morning crisp sky
    return {
      ambient: 0x6b7fa8,
      directional: 0xfff1e0,
      intensity: 1.5,
      sky: 0x0d1b36,
      fog: 0x0d1b36,
      hemiSky: 0x7dd3fc,
      hemiGround: 0x1e293b,
    };
  }
  if (istHour >= 9 && istHour < 17) {
    // Bright cyber-daylight
    return {
      ambient: 0x7b93b8,
      directional: 0xf8fbff,
      intensity: 1.75,
      sky: 0x102347,
      fog: 0x102347,
      hemiSky: 0xbae6fd,
      hemiGround: 0x1e293b,
    };
  }
  if (istHour >= 17 && istHour < 20) {
    // Twilight / blue hour — neon facade lights pop cleanly
    return {
      ambient: 0x5c6f9c,
      directional: 0xe6ecff,
      intensity: 1.35,
      sky: 0x0b1530,
      fog: 0x0b1530,
      hemiSky: 0x818cf8,
      hemiGround: 0x172033,
    };
  }
  // Midnight neon mode — still readable with crisp cool moonlight + glow
  return {
    ambient: 0x4b5e8a,
    directional: 0xdbeafe,
    intensity: 1.15,
    sky: 0x060b19,
    fog: 0x060b19,
    hemiSky: 0x38bdf8,
    hemiGround: 0x0f172a,
  };
}

export function getISTHour(): number {
  const now = new Date();
  // IST = UTC+5:30
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const istMs = utcMs + 5.5 * 3600_000;
  return new Date(istMs).getHours();
}

export function getISTMinutes(): number {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const ist = new Date(utcMs + 5.5 * 3600_000);
  return ist.getHours() * 60 + ist.getMinutes();
}
