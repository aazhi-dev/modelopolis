/**
 * Animated futuristic monorail trains + elevated viaduct rail tracks + Data Station hubs.
 */
import * as THREE from 'three';
import type { BuildingDef } from '../engine/cityLayout';
import { createFloatingLabel } from './buildings';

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
  getTrainDefs: () => TrainDef[];
}

const RAIL_ELEVATION = 15;
const TRAIN_COLORS = [0x38bdf8, 0xf472b6, 0x34d399, 0xfbbf24, 0xc084fc, 0x22d3ee];

/** Data Stations from Modelopolis spec */
export const STATIONS: Record<string, { pos: [number, number, number]; label: string; color: string }> = {
  'gmail-depot':         { pos: [-110, RAIL_ELEVATION,  210], label: 'Gmail Depot',       color: '#38bdf8' },
  'calendar-central':    { pos: [   0, RAIL_ELEVATION,  230], label: 'Calendar Central',  color: '#34d399' },
  'news-reddit-yard':    { pos: [ 110, RAIL_ELEVATION,  210], label: 'News Yard',         color: '#fbbf24' },
  'openrouter-exchange': { pos: [   0, RAIL_ELEVATION,    0], label: 'OpenRouter Hub',    color: '#c084fc' },
  'career-hub':          { pos: [-120, RAIL_ELEVATION,  -55], label: 'Career Hub',        color: '#f472b6' },
  'auto-improve-yard':   { pos: [ 120, RAIL_ELEVATION,  -55], label: 'Auto-Improve Yard', color: '#22d3ee' },
  'ntfy-tower':          { pos: [   0, RAIL_ELEVATION, -210], label: 'ntfy Tower',        color: '#fb923c' },
};

const STATION_KEYS = Object.keys(STATIONS);

function buildRailForBuilding(building: BuildingDef, index: number): [number, number, number][] {
  const originKey = STATION_KEYS[index % 3]; // rotate origin across Gmail / Calendar / News
  const destKey = index % 2 === 0 ? 'ntfy-tower' : index % 3 === 1 ? 'career-hub' : 'auto-improve-yard';
  const start = STATIONS[originKey].pos;
  const exchange = STATIONS['openrouter-exchange'].pos;
  const target: [number, number, number] = [building.x, RAIL_ELEVATION, building.z];
  const end = STATIONS[destKey].pos;
  return [start, exchange, target, end];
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

/** Create glowing elevated viaduct railbeams for each unique rail path */
export function createRailTracks(trains: TrainDef[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'railTracks';

  const seen = new Set<string>();
  const beamMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.65,
  });

  for (const t of trains) {
    const key = t.rail.map((p) => p.join(',')).join('|');
    if (seen.has(key)) continue;
    seen.add(key);

    for (let i = 0; i < t.rail.length - 1; i++) {
      const a = new THREE.Vector3(...t.rail[i]);
      const b = new THREE.Vector3(...t.rail[i + 1]);
      const dir = new THREE.Vector3().subVectors(b, a);
      const len = dir.length();
      if (len < 0.2) continue;

      const geo = new THREE.CylinderGeometry(0.22, 0.22, len, 6);
      const beam = new THREE.Mesh(geo, beamMat);
      beam.position.addVectors(a, b).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      group.add(beam);
    }
  }

  return group;
}

/** Create luminous Data Station viaduct hubs & signage */
export function createStationHubs(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'stationHubs';

  for (const [id, st] of Object.entries(STATIONS)) {
    const [x, y, z] = st.pos;
    const hexColor = Number.parseInt(st.color.slice(1), 16);

    // Pylon column down to ground
    const pylon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.8, y, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: hexColor, emissiveIntensity: 0.22 }),
    );
    pylon.position.set(x, y / 2, z);
    group.add(pylon);

    // Glowing station deck ring
    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 5.5, 1.2, 16),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: hexColor, emissiveIntensity: 0.7 }),
    );
    deck.position.set(x, y - 0.6, z);
    deck.userData = { stationId: id, label: st.label };
    group.add(deck);

    const sprite = createFloatingLabel(st.label, st.color, 0.65);
    if (sprite) {
      sprite.position.set(x, y + 7.5, z);
      group.add(sprite);
    }
  }

  return group;
}

/** Create sleek futuristic monorail coach mesh */
function createTrainMesh(color: number): THREE.Mesh {
  const geo = new THREE.BoxGeometry(3.2, 1.8, 7.5);
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.4,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;

  // Bright nose headlamp strip
  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(2.8, 0.6, 0.8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.4 }),
  );
  nose.position.set(0, 0.1, 3.85);
  mesh.add(nose);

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

  const step = Math.max(1, Math.floor(buildings.length / trainCount));
  const targetBuildings = buildings.filter((_, i) => i % step === 0).slice(0, trainCount);

  const trains: Array<{ def: TrainDef; mesh: THREE.Mesh }> = [];

  for (let i = 0; i < targetBuildings.length; i++) {
    const b = targetBuildings[i];
    const color = TRAIN_COLORS[i % TRAIN_COLORS.length];
    const rail = buildRailForBuilding(b, i);
    const def: TrainDef = {
      id: `train-${i}`,
      scheduleId: b.id,
      name: `${b.label} Express`,
      color,
      rail,
      progress: i / Math.max(1, targetBuildings.length),
      speed: 0.04 + (i % 3) * 0.015,
    };
    const mesh = createTrainMesh(color);
    mesh.userData = { trainId: def.id, label: def.name, buildingId: b.id };
    group.add(mesh);
    trains.push({ def, mesh });
  }

  const trainMeshes = trains.map((t) => t.mesh);
  const trainDefs = trains.map((t) => t.def);

  function update(_deltaSeconds: number, clockMinutes: number) {
    const baseProgress = clockToProgress(clockMinutes);
    for (const { def, mesh } of trains) {
      const t = (baseProgress + def.progress) % 1;
      const pos = interpolateRail(def.rail, t);
      mesh.position.copy(pos);

      const tNext = Math.min(t + 0.01, 0.9999);
      const posNext = interpolateRail(def.rail, tNext);
      const dir = new THREE.Vector3().subVectors(posNext, pos);
      if (dir.lengthSq() > 0.0001) {
        mesh.lookAt(posNext);
      }
    }
  }

  return {
    group,
    beaconGroup,
    update,
    getTrainMeshes: () => trainMeshes,
    getTrainDefs: () => trainDefs,
  };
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
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.1,
    transparent: true,
    opacity: 0.95,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.0,
    transparent: true,
    opacity: 0.95,
  });

  for (const b of beacons) {
    const geo = new THREE.SphereGeometry(2.1, 12, 10);
    const mat = b.kind === 'red' ? redMat.clone() : amberMat.clone();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(b.x, RAIL_ELEVATION + 5.5, b.z);
    mesh.userData = { beaconId: b.id, kind: b.kind };
    group.add(mesh);
    meshes.push(mesh);
  }

  function update(time: number) {
    for (const m of meshes) {
      const mat = m.material as THREE.MeshStandardMaterial;
      const freq = m.userData.kind === 'red' ? 2 : 1;
      const pulse = 0.5 + 0.7 * Math.abs(Math.sin(time * Math.PI * freq));
      mat.emissiveIntensity = pulse;
      mat.opacity = 0.55 + 0.45 * Math.min(1, pulse);
    }
  }

  return { group, update };
}
