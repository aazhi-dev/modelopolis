/**
 * Camera presets: Overview, Street Fly, Train Cam, CF Harbor, AWS District.
 */
import * as THREE from 'three';

export type CameraPreset = 'overview' | 'street-fly' | 'train-cam' | 'cf-harbor' | 'aws-district';

export interface CameraState {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

const RAIL_ELEVATION = 15;

const PRESETS: Record<CameraPreset, CameraState> = {
  overview: {
    position: new THREE.Vector3(185, 165, 275),
    target: new THREE.Vector3(0, 14, -10),
  },
  'street-fly': {
    position: new THREE.Vector3(-55, 24, 92),
    target: new THREE.Vector3(15, 18, -25),
  },
  'train-cam': {
    position: new THREE.Vector3(0, RAIL_ELEVATION + 10, 90),
    target: new THREE.Vector3(0, RAIL_ELEVATION, 0),
  },
  'cf-harbor': {
    position: new THREE.Vector3(-330, 58, 55),
    target: new THREE.Vector3(-400, 10, -50),
  },
  'aws-district': {
    position: new THREE.Vector3(330, 58, 55),
    target: new THREE.Vector3(400, 10, -50),
  },
};

export function getCameraPreset(preset: CameraPreset): CameraState {
  const p = PRESETS[preset];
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

/** Update Train Cam to follow a moving train */
export function applyTrainCam(
  camera: THREE.PerspectiveCamera,
  trainPosition: THREE.Vector3,
  trainDirection: THREE.Vector3,
): void {
  const offset = trainDirection.clone().multiplyScalar(-24).add(new THREE.Vector3(0, 9, 0));
  camera.position.copy(trainPosition).add(offset);
  camera.lookAt(trainPosition.clone().add(trainDirection.clone().multiplyScalar(14)));
}
