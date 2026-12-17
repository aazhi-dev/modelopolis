/**
 * Raycast picking for buildings and trains.
 * Returns the userData of the first intersected mesh.
 */
import * as THREE from 'three';

export interface PickResult {
  kind: 'building' | 'train' | 'cf' | 'aws' | 'none';
  id: string;
  label: string;
  point: THREE.Vector3;
  /** modelId for building picks — used by Inspector for data lookup */
  modelId?: string;
  /** raw model data attached by scene after pick, if available */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model?: any;
}

const _raycaster = new THREE.Raycaster();
const _mouse = new THREE.Vector2();

export function pickScene(
  event: MouseEvent,
  canvas: HTMLCanvasElement,
  camera: THREE.Camera,
  pickTargets: THREE.Object3D[],
): PickResult {
  const rect = canvas.getBoundingClientRect();
  _mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  _mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  _raycaster.setFromCamera(_mouse, camera);
  const intersects = _raycaster.intersectObjects(pickTargets, true);

  for (const hit of intersects) {
    const ud = hit.object.userData as Record<string, unknown>;
    if (ud.buildingId || ud.instanceIndex !== undefined) {
      return {
        kind: 'building',
        id: String(ud.buildingId ?? ud.instanceIndex ?? ''),
        label: String(ud.label ?? ud.buildingId ?? ''),
        point: hit.point,
        modelId: ud.modelId ? String(ud.modelId) : undefined,
      };
    }
    if (ud.trainId) {
      return {
        kind: 'train',
        id: String(ud.trainId),
        label: String(ud.label ?? ud.trainId),
        point: hit.point,
      };
    }
    if (ud.cfKind) {
      return {
        kind: 'cf',
        id: String(ud.cfKind),
        label: String(ud.label ?? ud.cfKind),
        point: hit.point,
      };
    }
    if (ud.awsKind) {
      return {
        kind: 'aws',
        id: String(ud.awsKind),
        label: String(ud.label ?? ud.awsKind),
        point: hit.point,
      };
    }
  }

  return { kind: 'none', id: '', label: '', point: new THREE.Vector3() };
}

/** Highlight an InstancedMesh instance by setting its color */
export function highlightInstance(
  mesh: THREE.InstancedMesh,
  instanceIndex: number,
  highlightColor = 0xffffff,
  originalColor?: THREE.Color,
): THREE.Color {
  const saved = new THREE.Color();
  if (originalColor) {
    saved.copy(originalColor);
  } else {
    mesh.getColorAt(instanceIndex, saved);
  }
  mesh.setColorAt(instanceIndex, new THREE.Color(highlightColor));
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return saved;
}

export function restoreInstance(
  mesh: THREE.InstancedMesh,
  instanceIndex: number,
  color: THREE.Color,
): void {
  mesh.setColorAt(instanceIndex, color);
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}
