/**
 * Raycast picking for System Citadel nodes, Provider Guild towers, Work Shuttles, and infra.
 */
import * as THREE from 'three';
import type { BuildingDef } from '../engine/cityLayout';

export interface PickResult {
  kind: 'system-node' | 'guild' | 'work-job' | 'train' | 'building' | 'cf' | 'aws' | 'none';
  id: string;
  label: string;
  point: THREE.Vector3;
  modelId?: string;
  scheduleId?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model?: any;
}

const _raycaster = new THREE.Raycaster();
const _mouse = new THREE.Vector2();

function resolveUserData(object: THREE.Object3D | null): Record<string, unknown> {
  let curr: THREE.Object3D | null = object;
  while (curr) {
    const ud = curr.userData as Record<string, unknown> | undefined;
    if (
      ud &&
      (ud.nodeId ||
        ud.guildId ||
        ud.workJobId ||
        ud.trainId ||
        ud.buildingId ||
        ud.instanceIndex !== undefined ||
        ud.cfKind ||
        ud.awsKind)
    ) {
      return ud;
    }
    curr = curr.parent;
  }
  return (object?.userData ?? {}) as Record<string, unknown>;
}

export function pickScene(
  event: MouseEvent,
  canvas: HTMLCanvasElement,
  camera: THREE.Camera,
  pickTargets: THREE.Object3D[],
  buildings?: BuildingDef[],
): PickResult {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) {
    return { kind: 'none', id: '', label: '', point: new THREE.Vector3() };
  }
  _mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  _mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  _raycaster.setFromCamera(_mouse, camera);
  const intersects = _raycaster.intersectObjects(pickTargets, true);

  for (const hit of intersects) {
    if (hit.instanceId !== undefined && buildings && buildings[hit.instanceId]) {
      const b = buildings[hit.instanceId];
      return {
        kind: 'building',
        id: b.id,
        label: b.label,
        point: hit.point,
        modelId: b.modelId,
      };
    }

    const ud = resolveUserData(hit.object);
    if (ud.workJobId) {
      return {
        kind: 'work-job',
        id: String(ud.workJobId),
        label: String(ud.label ?? ud.workJobId),
        point: hit.point,
      };
    }
    if (ud.guildId) {
      return {
        kind: 'guild',
        id: String(ud.guildId),
        label: String(ud.label ?? ud.guildId),
        point: hit.point,
      };
    }
    if (ud.nodeId) {
      return {
        kind: 'system-node',
        id: String(ud.nodeId),
        label: String(ud.label ?? ud.nodeId),
        point: hit.point,
      };
    }
    if (ud.trainId) {
      return {
        kind: 'train',
        id: String(ud.trainId),
        scheduleId: ud.scheduleId ? String(ud.scheduleId) : undefined,
        label: String(ud.label ?? ud.trainId),
        point: hit.point,
      };
    }
    if (ud.buildingId || ud.instanceIndex !== undefined) {
      return {
        kind: 'building',
        id: String(ud.buildingId ?? ud.instanceIndex ?? ''),
        label: String(ud.label ?? ud.buildingId ?? ''),
        point: hit.point,
        modelId: ud.modelId ? String(ud.modelId) : undefined,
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
