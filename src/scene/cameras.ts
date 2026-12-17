/**
 * Camera presets framing Saeyon Citadel, Shipyards/Integrations,
 * OpenRouter Provider Guilds, Cloud Utilities, and live Train Cam.
 */
import * as THREE from 'three';

export type CameraPreset =
  | 'overview'
  | 'street-fly'
  | 'train-cam'
  | 'shipyards'
  | 'guilds'
  | 'cf-harbor'
  | 'aws-district';

export interface CameraState {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const PRESETS: Record<CameraPreset, CameraState> = {
  overview: {
    position: new THREE.Vector3(30, 215, 355),
    target: new THREE.Vector3(0, 16, 15),
  },
  'street-fly': {
    position: new THREE.Vector3(-76, 38, 92),
    target: new THREE.Vector3(10, 20, -6),
  },
  'train-cam': {
    position: new THREE.Vector3(0, 24, 90),
    target: new THREE.Vector3(0, 14, 0),
  },
  shipyards: {
    position: new THREE.Vector3(-125, 86, 118),
    target: new THREE.Vector3(-210, 12, 0),
  },
  guilds: {
    position: new THREE.Vector3(92, 92, 185),
    target: new THREE.Vector3(245, 22, 0),
  },
  'cf-harbor': {
    position: new THREE.Vector3(-105, 68, 285),
    target: new THREE.Vector3(0, 12, 168),
  },
  'aws-district': {
    position: new THREE.Vector3(115, 68, 285),
    target: new THREE.Vector3(85, 12, 168),
  },
};

export function getCameraPreset(preset: CameraPreset): CameraState {
  const p = PRESETS[preset] ?? PRESETS.overview;
  return {
    position: p.position.clone(),
    target: p.target.clone(),
  };
}

/** Smoothly interpolate camera toward a preset */
export function applyCameraPreset(
  camera: THREE.PerspectiveCamera,
  preset: CameraPreset,
  alpha = 1.0,
): void {
  const { position, target } = getCameraPreset(preset);
  if (alpha >= 1) {
    camera.position.copy(position);
    camera.lookAt(target);
    return;
  }
  camera.position.lerp(position, alpha);
  const currentTarget = new THREE.Vector3();
  camera.getWorldDirection(currentTarget).multiplyScalar(10).add(camera.position);
  currentTarget.lerp(target, alpha);
  camera.lookAt(currentTarget);
}

/** Update Train Cam to follow a moving articulated monorail */
export function applyTrainCam(
  camera: THREE.PerspectiveCamera,
  trainPosition: THREE.Vector3,
  trainDirection: THREE.Vector3,
): void {
  const offset = trainDirection.clone().multiplyScalar(-26).add(new THREE.Vector3(0, 10, 0));
  camera.position.copy(trainPosition).add(offset);
  camera.lookAt(trainPosition.clone().add(trainDirection.clone().multiplyScalar(16)));
}
