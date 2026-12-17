/**
 * Animated train meshes + elevated rail tracks.
 * Trains follow deterministic spline paths derived from trainScheduler rail segments.
 */
import * as THREE from 'three';
import type { BuildingDef } from '../engine/cityLayout';

export interface TrainDef {
  id: string;
  scheduleId: string;
  name: string;
  color: number;
  /** Rail waypoints [x,y,z] in world space */
  rail: [number, number, number][];
  /** Normalized progress 0–1 along the rail */
  progress: number;
  speed: number;
}

export interface TrainScene {
  group: THREE.Group;
  beaconGroup: THREE.Group;
  update: (deltaSeconds: number, clockMinutes: number) => void;
  getTrainMeshes: () => THREE.Mesh[];
}

const RAIL_ELEVATION = 15;
const TRAIN_COLORS = [0x4fc3f7, 0xf06292, 0xa5d6a7, 0xffb74d, 0xce93d8, 0x80cbc4];

/** Stations from spec */
const STATIONS: Record<string, [number, number, number]> = {
  'gmail-depot':       [-100, RAIL_ELEVATION,  200],
  'calendar-central':  [   0, RAIL_ELEVATION,  220],
  'news-reddit-yard':  [ 100, RAIL_ELEVATION,  200],
  'openrouter-exchange':[  0, RAIL_ELEVATION,    0],
  'career-hub':        [-120, RAIL_ELEVATION, -50],
  'auto-improve-yard': [ 120, RAIL_ELEVATION, -50],
  'ntfy-tower':        [   0, RAIL_ELEVATION, -200],
};

function buildRailForBuilding(building: BuildingDef): [number, number, number][] {
  const stationName = 'openrouter-exchange';
  const start = STATIONS['gmail-depot'];
  const exchange = STATIONS[stationName];
  const target: [number, number, number] = [building.x, RAIL_ELEVATION, building.z];
  const ntfy = STATIONS['ntfy-tower'];
  return [start, exchange, target, ntfy];
}

function interpolateRail(
  rail: [number, number, number][],
  t: number,
): THREE.Vector3 {
  if (rail.length < 2) return new THREE.Vector3();
  const segments = rail.length - 1;
  const scaledT = t * segments;
  const seg = Math.min(Math.floor(scaledT), segments - 1);
  const localT = scaledT - seg;
  const a = rail[seg];
  const b = rail[seg + 1];
  return new THREE.Vector3(
    a[0] + (b[0] - a[0]) * localT,
    a[1] + (b[1] - a[1]) * localT,
    a[2] + (b[2] - a[2]) * localT,
  );
}

/** Create visible rail track lines for each unique rail path */
export function createRailTracks(trains: TrainDef[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'railTracks';

  // Deduplicate rail paths by their first building target
  const seen = new Set<string>();
  for (const t of trains) {
    const key = t.rail.map((p) => p.join(',')).join('|');
    if (seen.has(key)) continue;
    seen.add(key);

    const points = t.rail.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({ color: 0x546e7a, linewidth: 2 });
    const line = new THREE.Line(geo, mat);
    group.add(line);
  }

  return group;
}

/** Create train mesh objects */
function createTrainMesh(color: number): THREE.Mesh {
  const geo = new THREE.BoxGeometry(3, 1.5, 6);
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.3,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/** Convert 24h clock minutes to normalized 0–1 progress */
function clockToProgress(clockMinutes: number): number {
  return (clockMinutes % 1440) / 1440;
}

export function createTrainScene(
  buildings: BuildingDef[],
  trainCount = 8,
): TrainScene {
  const group = new THREE.Group();
  group.name = 'trains';
  const beaconGroup = new THREE.Group();
  beaconGroup.name = 'trainBeacons';

  // Pick a sample of buildings to route trains through
  const targetBuildings = buildings.filter((_, i) => i % Math.max(1, Math.floor(buildings.length / trainCount)) === 0).slice(0, trainCount);

  const trains: Array<{ def: TrainDef; mesh: THREE.Mesh }> = [];

  for (let i = 0; i < targetBuildings.length; i++) {
    const b = targetBuildings[i];
    const color = TRAIN_COLORS[i % TRAIN_COLORS.length];
    const rail = buildRailForBuilding(b);
    const def: TrainDef = {
      id: `train-${i}`,
      scheduleId: b.id,
      name: b.label,
      color,
      rail,
      progress: (i / targetBuildings.length),
      speed: 0.04 + Math.random() * 0.02,
    };
    const mesh = createTrainMesh(color);
    mesh.userData = { trainId: def.id, label: def.name, buildingId: b.id };
    group.add(mesh);
    trains.push({ def, mesh });
  }

  const trainMeshes = trains.map((t) => t.mesh);

  function update(_deltaSeconds: number, clockMinutes: number) {
    const baseProgress = clockToProgress(clockMinutes);
    for (const { def, mesh } of trains) {
      // Each train offset from base clock
      const t = (baseProgress + def.progress * 0.1) % 1;
      const pos = interpolateRail(def.rail, t);
      mesh.position.copy(pos);

      // Orient along rail direction
      const tNext = Math.min(t + 0.01, 0.9999);
      const posNext = interpolateRail(def.rail, tNext);
      const dir = new THREE.Vector3().subVectors(posNext, pos);
      if (dir.lengthSq() > 0.0001) {
        mesh.lookAt(posNext);
      }
    }
  }

  return { group, beaconGroup, update, getTrainMeshes: () => trainMeshes };
}

/** Pulsing collision beacon spheres at conflict locations */
export interface BeaconDef {
  id: string;
  x: number;
  z: number;
  kind: 'red' | 'amber';
}

export function createCollisionBeacons(beacons: BeaconDef[]): {
  group: THREE.Group;
  update: (time: number) => void;
} {
  const group = new THREE.Group();
  group.name = 'collisionBeacons';
  const meshes: THREE.Mesh[] = [];

  const redMat = new THREE.MeshStandardMaterial({
    color: 0xff1744,
    emissive: 0xff1744,
    emissiveIntensity: 1.0,
    transparent: true,
    opacity: 0.9,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xffab00,
    emissive: 0xffab00,
    emissiveIntensity: 1.0,
    transparent: true,
    opacity: 0.9,
  });

  for (const b of beacons) {
    const geo = new THREE.SphereGeometry(1.5, 8, 6);
    const mat = b.kind === 'red' ? redMat.clone() : amberMat.clone();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, RAIL_ELEVATION + 5, b.z);
    mesh.userData = { beaconId: b.id, kind: b.kind };
    group.add(mesh);
    meshes.push(mesh);
  }

  function update(time: number) {
    for (const m of meshes) {
      const mat = m.material as THREE.MeshStandardMaterial;
      // Pulsing: 2Hz for red, 1Hz for amber
      const freq = m.userData.kind === 'red' ? 2 : 1;
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(time * Math.PI * freq));
      mat.emissiveIntensity = pulse;
      mat.opacity = 0.5 + 0.5 * pulse;
    }
  }

  return { group, update };
}
