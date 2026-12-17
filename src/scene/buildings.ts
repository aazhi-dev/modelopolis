/**
 * InstancedMesh renderer for 500+ city buildings.
 * Also renders roof props (helipads, cranes, ruins), skybridges, CF Harbor, AWS District meshes.
 */
import * as THREE from 'three';
import type { BuildingDef, SkyBridge, CfPropMesh, AwsPropMesh } from '../engine/cityLayout';
import { BUILDING_COLORS, NEON_SKYBRIDGE, NEON_SWAP, hex } from './colors';
import type { RoofProp } from '../engine/cityLayout';

const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();

/** Create the InstancedMesh for buildings and set instance matrices + colors. */
export function createBuildingInstances(buildings: BuildingDef[]): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true });
  const mesh = new THREE.InstancedMesh(geo, mat, buildings.length);
  mesh.name = 'buildings';
  mesh.castShadow = true;
  mesh.receiveShadow = false;

  for (const b of buildings) {
    _pos.set(b.x, b.height / 2, b.z);
    _scale.set(b.width, b.height, b.depth);
    _matrix.compose(_pos, _quat, _scale);
    mesh.setMatrixAt(b.instanceIndex, _matrix);
    mesh.setColorAt(b.instanceIndex, hex(BUILDING_COLORS[b.colorKey]));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/** Roof props: small meshes atop buildings */
export function createRoofProps(buildings: BuildingDef[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'roofProps';

  const helpadGeo = new THREE.CylinderGeometry(1.2, 1.2, 0.2, 8);
  const helpadMat = new THREE.MeshStandardMaterial({ color: 0xffd600 });
  const craneGeo = new THREE.BoxGeometry(0.3, 4, 0.3);
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xffab00 });
  const crownGeo = new THREE.ConeGeometry(0.6, 2, 6);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xe040fb, emissive: 0xe040fb, emissiveIntensity: 0.4 });
  const searchGeo = new THREE.CylinderGeometry(0.1, 0.5, 1.5, 6);
  const searchMat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 0.6 });
  const condemnedGeo = new THREE.BoxGeometry(1.5, 0.3, 1.5);
  const condemnedMat = new THREE.MeshStandardMaterial({ color: 0xff1744 });

  const propHandlers: Partial<Record<RoofProp, (b: BuildingDef) => void>> = {
    helipad: (b) => {
      const m = new THREE.Mesh(helpadGeo, helpadMat);
      m.position.set(b.x, b.height + 0.1, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
    crane: (b) => {
      const m = new THREE.Mesh(craneGeo, craneMat);
      m.position.set(b.x + b.width * 0.3, b.height + 2, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
    crown: (b) => {
      const m = new THREE.Mesh(crownGeo, crownMat);
      m.position.set(b.x, b.height + 1, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
    searchlight: (b) => {
      const m = new THREE.Mesh(searchGeo, searchMat);
      m.position.set(b.x - b.width * 0.3, b.height + 0.75, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
    condemned: (b) => {
      const m = new THREE.Mesh(condemnedGeo, condemnedMat);
      m.position.set(b.x, b.height + 0.15, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
  };

  for (const b of buildings) {
    for (const prop of b.roofProps) {
      propHandlers[prop]?.(b);
    }
  }

  return group;
}

/** Neon skybridges between buildings */
export function createSkybridges(bridges: SkyBridge[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'skybridges';

  for (const sb of bridges) {
    const color = sb.kind === 'swap' ? NEON_SWAP : NEON_SKYBRIDGE;
    const start = new THREE.Vector3(sb.fromX, sb.y, sb.fromZ);
    const end = new THREE.Vector3(sb.toX, sb.y, sb.toZ);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = dir.length();
    if (len < 0.1) continue;

    const geo = new THREE.CylinderGeometry(0.15, 0.15, len, 6);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: sb.kind === 'swap' ? 1.2 : 0.8,
      transparent: true,
      opacity: sb.kind === 'fallback' ? 0.6 : 1.0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.userData = { bridgeId: sb.id, kind: sb.kind };
    group.add(mesh);
  }

  return group;
}

/** CF Harbor prop meshes */
export function createCFHarborMeshes(props: CfPropMesh[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'cfHarbor';

  const towerGeo = new THREE.BoxGeometry(8, 30, 8);
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xf6821f, emissive: 0xf6821f, emissiveIntensity: 0.2 });
  const pierGeo = new THREE.BoxGeometry(5, 6, 20);
  const pierMat = new THREE.MeshStandardMaterial({ color: 0xf6821f });
  const lighthouseGeo = new THREE.CylinderGeometry(2, 3, 20, 8);
  const lighthouseMat = new THREE.MeshStandardMaterial({ color: 0xffd600 });
  const vaultGeo = new THREE.BoxGeometry(10, 8, 10);
  const vaultMat = new THREE.MeshStandardMaterial({ color: 0x546e7a });
  const warehouseGeo = new THREE.BoxGeometry(16, 10, 10);
  const warehouseMat = new THREE.MeshStandardMaterial({ color: 0x37474f });

  const geoByKind: Record<CfPropMesh['kind'], THREE.BufferGeometry> = {
    'pages-tower': towerGeo,
    'worker-pier': pierGeo,
    'zone-lighthouse': lighthouseGeo,
    'd1-vault': vaultGeo,
    'r2-warehouse': warehouseGeo,
  };
  const matByKind: Record<CfPropMesh['kind'], THREE.Material> = {
    'pages-tower': towerMat,
    'worker-pier': pierMat,
    'zone-lighthouse': lighthouseMat,
    'd1-vault': vaultMat,
    'r2-warehouse': warehouseMat,
  };

  for (const p of props) {
    const geo = geoByKind[p.kind];
    const mat = matByKind[p.kind];
    const h = (geo as THREE.BoxGeometry).parameters?.height ?? 20;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(p.x, h / 2, p.z);
    mesh.userData = { cfKind: p.kind, label: p.label };
    mesh.castShadow = true;
    group.add(mesh);
  }

  return group;
}

/** AWS Industrial prop meshes */
export function createAWSDistrictMeshes(props: AwsPropMesh[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'awsDistrict';

  for (const p of props) {
    let geo: THREE.BufferGeometry;
    let color: number;
    let height: number;

    switch (p.kind) {
      case 'ecs-pod':
        geo = new THREE.BoxGeometry(10, 15, 10);
        color = 0xff9900;
        height = 15;
        break;
      case 'rds-cylinder':
        geo = new THREE.CylinderGeometry(5, 5, 12, 12);
        color = 0x527fff;
        height = 12;
        break;
      case 's3-silo':
        geo = new THREE.CylinderGeometry(4, 4, 18, 8);
        color = 0x3f8624;
        height = 18;
        break;
      case 'secrets-vault':
        geo = new THREE.BoxGeometry(8, 8, 8);
        color = 0xc7131f;
        height = 8;
        break;
      case 'ec2-truck':
        geo = new THREE.BoxGeometry(12, 6, 6);
        color = 0x666666;
        height = 6;
        break;
    }

    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: p.active ? color : 0x111111,
      emissiveIntensity: p.active ? 0.1 : 0,
      opacity: p.active ? 1 : 0.5,
      transparent: !p.active,
    });
    const mesh = new THREE.Mesh(geo!, mat);
    mesh.position.set(p.x, height! / 2, p.z);
    mesh.userData = { awsKind: p.kind, label: p.label, active: p.active };
    mesh.castShadow = p.active;
    group.add(mesh);
  }

  return group;
}

/** Ground plane + grid */
export function createGround(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ground';

  const groundGeo = new THREE.PlaneGeometry(1200, 1200);
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x0a0a0a });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const grid = new THREE.GridHelper(1200, 80, 0x1a237e, 0x0d1545);
  grid.position.y = 0.05;
  group.add(grid);

  return group;
}
