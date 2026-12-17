/**
 * InstancedMesh renderer for 500+ city buildings with procedural lit facade textures.
 * Also renders roof props (helipads, cranes, ruins), skybridges, district pads/labels,
 * CF Harbor, AWS District landmarks, and cyber-grid ground.
 */
import * as THREE from 'three';
import type { BuildingDef, DistrictBounds, SkyBridge, CfPropMesh, AwsPropMesh } from '../engine/cityLayout';
import { BUILDING_COLORS, NEON_SKYBRIDGE, NEON_SWAP, GROUND_COLOR, GRID_COLOR, hex } from './colors';
import type { RoofProp } from '../engine/cityLayout';

const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();

interface FacadeTextures {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
}

let cachedFacadeTextures: FacadeTextures | null = null;

/** Generate crisp lit skyscraper curtainwall textures once per browser session. */
function getFacadeTextures(): FacadeTextures | null {
  if (typeof document === 'undefined') return null;
  if (cachedFacadeTextures) return cachedFacadeTextures;

  const w = 128;
  const h = 256;

  // Diffuse facade map (tinted by vertex color * instance color)
  const diffCanvas = document.createElement('canvas');
  diffCanvas.width = w;
  diffCanvas.height = h;
  const dctx = diffCanvas.getContext('2d');

  // Emissive window glow map (white/bright pixels glow softly with instance color)
  const emCanvas = document.createElement('canvas');
  emCanvas.width = w;
  emCanvas.height = h;
  const ectx = emCanvas.getContext('2d');

  if (!dctx || !ectx) return null;

  // Base light-neutral glass facade so instance/vertex color (emerald/cyan/indigo/gold) stays rich
  dctx.fillStyle = '#cbd5e1';
  dctx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#18181b';
  ectx.fillRect(0, 0, w, h);

  // Subtle vertical structural columns
  dctx.fillStyle = '#94a3b8';
  for (let x = 0; x < w; x += 16) {
    dctx.fillRect(x, 0, 2, h);
  }

  // Deterministic lit office windows across floors
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let y = 10; y < h - 8; y += 8) {
    // Horizontal floor slab
    dctx.fillStyle = '#64748b';
    dctx.fillRect(0, y - 2, w, 2);

    for (let x = 3; x < w - 3; x += 8) {
      if (x % 16 === 0) continue;
      const r = rand();
      if (r > 0.28) {
        const bright = r > 0.72 ? '#ffffff' : r > 0.45 ? '#f1f5f9' : '#cbd5e1';
        dctx.fillStyle = bright;
        dctx.fillRect(x, y + 1, 5, 4);

        ectx.fillStyle = r > 0.72 ? '#f8fafc' : r > 0.45 ? '#cbd5e1' : '#475569';
        ectx.fillRect(x, y + 1, 5, 4);
      } else {
        dctx.fillStyle = '#334155';
        dctx.fillRect(x, y + 1, 5, 4);
      }
    }
  }

  // Penthouse luminous crown band at top
  dctx.fillStyle = '#ffffff';
  dctx.fillRect(0, 0, w, 5);
  ectx.fillStyle = '#ffffff';
  ectx.fillRect(0, 0, w, 5);

  const map = new THREE.CanvasTexture(diffCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 4;

  cachedFacadeTextures = { map, emissiveMap };
  return cachedFacadeTextures;
}

/** Create a compact centered floating canvas-sprite label for districts and hubs. */
export function createFloatingLabel(text: string, accentHex = '#38bdf8', scale = 1): THREE.Sprite | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = 'bold 32px Inter, system-ui, -apple-system, sans-serif';
  const metrics = ctx.measureText(text);
  const pillW = Math.min(canvas.width - 16, Math.max(180, metrics.width + 88));
  const pillX = (canvas.width - pillW) / 2;

  // Compact dark glass pill centered in sprite
  ctx.fillStyle = 'rgba(7, 11, 20, 0.88)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(pillX, 12, pillW, canvas.height - 24, 18);
  ctx.fill();
  ctx.stroke();

  // Accent dot
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.arc(pillX + 30, canvas.height / 2, 9, 0, Math.PI * 2);
  ctx.fill();

  // Crisp label text
  ctx.fillStyle = '#f8fafc';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pillX + 52, canvas.height / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(44 * scale, 8.2 * scale, 1);
  return sprite;
}

/** Create the InstancedMesh for buildings and set instance matrices + colors. */
export function createBuildingInstances(buildings: BuildingDef[]): THREE.InstancedMesh {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const facade = getFacadeTextures();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.35,
    metalness: 0.2,
    emissive: new THREE.Color(0x1e293b),
    emissiveIntensity: facade ? 0.38 : 0.2,
    ...(facade ? { map: facade.map, emissiveMap: facade.emissiveMap, emissive: new THREE.Color(0xffffff) } : {}),
  });
  const mesh = new THREE.InstancedMesh(geo, mat, buildings.length);
  mesh.name = 'buildings';
  mesh.castShadow = true;
  mesh.receiveShadow = true;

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

/** Roof props: luminous rooftop hardware indicating capabilities */
export function createRoofProps(buildings: BuildingDef[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'roofProps';

  const helpadGeo = new THREE.CylinderGeometry(1.3, 1.3, 0.24, 10);
  const helpadMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.45 });
  const craneGeo = new THREE.BoxGeometry(0.35, 4.5, 0.35);
  const craneMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xfb923c, emissiveIntensity: 0.35 });
  const crownGeo = new THREE.ConeGeometry(0.7, 2.4, 6);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xe879f9, emissiveIntensity: 0.7 });
  const searchGeo = new THREE.CylinderGeometry(0.15, 0.55, 1.6, 8);
  const searchMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 0.85 });
  const condemnedGeo = new THREE.BoxGeometry(1.6, 0.35, 1.6);
  const condemnedMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xf43f5e, emissiveIntensity: 0.6 });

  const propHandlers: Partial<Record<RoofProp, (b: BuildingDef) => void>> = {
    helipad: (b) => {
      const m = new THREE.Mesh(helpadGeo, helpadMat);
      m.position.set(b.x, b.height + 0.12, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
    crane: (b) => {
      const m = new THREE.Mesh(craneGeo, craneMat);
      m.position.set(b.x + b.width * 0.3, b.height + 2.25, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
    crown: (b) => {
      const m = new THREE.Mesh(crownGeo, crownMat);
      m.position.set(b.x, b.height + 1.2, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
    searchlight: (b) => {
      const m = new THREE.Mesh(searchGeo, searchMat);
      m.position.set(b.x - b.width * 0.3, b.height + 0.8, b.z);
      m.userData = { buildingId: b.id, modelId: b.modelId, label: b.label };
      group.add(m);
    },
    condemned: (b) => {
      const m = new THREE.Mesh(condemnedGeo, condemnedMat);
      m.position.set(b.x, b.height + 0.18, b.z);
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

/** Neon skybridges between Primary -> Fallback 1 -> Fallback 2 buildings */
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

    const geo = new THREE.CylinderGeometry(0.28, 0.28, len, 6);
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: sb.kind === 'swap' ? 1.4 : 1.0,
      transparent: true,
      opacity: sb.kind === 'fallback' ? 0.72 : 0.95,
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

const DISTRICT_ACCENTS: Record<string, { hexNum: number; css: string }> = {
  anthropic: { hexNum: 0xf59e0b, css: '#f59e0b' },
  openai: { hexNum: 0x10b981, css: '#10b981' },
  google: { hexNum: 0x38bdf8, css: '#38bdf8' },
  deepseek: { hexNum: 0x22d3ee, css: '#22d3ee' },
  qwen: { hexNum: 0x818cf8, css: '#818cf8' },
  meta: { hexNum: 0x60a5fa, css: '#60a5fa' },
  mistralai: { hexNum: 0xfb923c, css: '#fb923c' },
  other: { hexNum: 0x94a3b8, css: '#94a3b8' },
  free: { hexNum: 0x10f98c, css: '#10f98c' },
  'cf-harbor': { hexNum: 0xf97316, css: '#f97316' },
  'aws-district': { hexNum: 0xfbbf24, css: '#fbbf24' },
};

/** District translucent ground pads, glowing outlines, and floating name plates */
export function createDistrictPadsAndLabels(bounds: DistrictBounds[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'districtPads';

  for (const d of bounds) {
    const accent = DISTRICT_ACCENTS[d.id] ?? { hexNum: 0x38bdf8, css: '#38bdf8' };
    const w = d.halfW * 1.42;
    const depth = d.halfD * 1.42;

    const padGeo = new THREE.BoxGeometry(w, 0.35, depth);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: accent.hexNum,
      emissiveIntensity: 0.14,
      roughness: 0.65,
      metalness: 0.2,
      transparent: true,
      opacity: 0.85,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(d.centerX, 0.18, d.centerZ);
    pad.receiveShadow = true;
    group.add(pad);

    // Glowing border loop around the district plinth
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 0.4, depth));
    const line = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: accent.hexNum, transparent: true, opacity: 0.72 }),
    );
    line.position.set(d.centerX, 0.2, d.centerZ);
    group.add(line);

    // Floating holographic district banner
    const label = createFloatingLabel(d.label.toUpperCase(), accent.css, 1.0);
    if (label) {
      label.position.set(d.centerX, 46, d.centerZ - depth * 0.42);
      group.add(label);
    }
  }

  return group;
}

/** CF Harbor landmarks (Cloudflare orange / yellow / steel harbor monuments) */
export function createCFHarborMeshes(props: CfPropMesh[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'cfHarbor';

  const towerGeo = new THREE.BoxGeometry(10, 34, 10);
  const towerMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.45, roughness: 0.3 });
  const pierGeo = new THREE.BoxGeometry(7, 8, 22);
  const pierMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0x7c2d12, emissiveIntensity: 0.3 });
  const lighthouseGeo = new THREE.CylinderGeometry(2.5, 4, 26, 10);
  const lighthouseMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.55 });
  const vaultGeo = new THREE.BoxGeometry(11, 10, 11);
  const vaultMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35 });
  const warehouseGeo = new THREE.BoxGeometry(17, 12, 11);
  const warehouseMat = new THREE.MeshStandardMaterial({ color: 0x64748b, emissive: 0x1e293b, emissiveIntensity: 0.3 });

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
    const h = (geo as THREE.BoxGeometry).parameters?.height ?? 26;
    const holder = new THREE.Group();
    holder.position.set(p.x, 0, p.z);
    holder.userData = { cfKind: p.kind, label: p.label };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    holder.add(mesh);

    // Glowing cap ring / beacon
    const capGeo = new THREE.CylinderGeometry(3.2, 3.2, 1.2, 12);
    const capMat = new THREE.MeshStandardMaterial({ color: 0xffedd5, emissive: 0xf97316, emissiveIntensity: 0.9 });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = h + 0.8;
    holder.add(cap);

    group.add(holder);
  }

  return group;
}

/** AWS Industrial district landmarks (ECS, RDS, S3, Secrets, EC2) */
export function createAWSDistrictMeshes(props: AwsPropMesh[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'awsDistrict';

  for (const p of props) {
    let geo: THREE.BufferGeometry;
    let color: number;
    let height: number;

    switch (p.kind) {
      case 'ecs-pod':
        geo = new THREE.BoxGeometry(11, 18, 11);
        color = 0xf59e0b;
        height = 18;
        break;
      case 'rds-cylinder':
        geo = new THREE.CylinderGeometry(5.5, 5.5, 16, 14);
        color = 0x60a5fa;
        height = 16;
        break;
      case 's3-silo':
        geo = new THREE.CylinderGeometry(4.5, 4.5, 22, 12);
        color = 0x34d399;
        height = 22;
        break;
      case 'secrets-vault':
        geo = new THREE.BoxGeometry(9, 10, 9);
        color = 0xf43f5e;
        height = 10;
        break;
      case 'ec2-truck':
        geo = new THREE.BoxGeometry(13, 7, 7);
        color = 0x64748b;
        height = 7;
        break;
    }

    const holder = new THREE.Group();
    holder.position.set(p.x, 0, p.z);
    holder.userData = { awsKind: p.kind, label: p.label, active: p.active };

    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: p.active ? color : 0x1e293b,
      emissiveIntensity: p.active ? 0.35 : 0.1,
      roughness: 0.35,
      metalness: 0.25,
      opacity: p.active ? 1 : 0.65,
      transparent: !p.active,
    });
    const mesh = new THREE.Mesh(geo!, mat);
    mesh.position.y = height! / 2;
    mesh.castShadow = p.active;
    holder.add(mesh);

    if (p.active) {
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.25, 0.4, 5, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: color, emissiveIntensity: 1.0 }),
      );
      spire.position.y = height! + 2.5;
      holder.add(spire);
    }

    group.add(holder);
  }

  return group;
}

/** Ground plane + crisp cyber-grid + subtle starfield dome */
export function createGround(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ground';

  const groundGeo = new THREE.PlaneGeometry(1600, 1600);
  const groundMat = new THREE.MeshStandardMaterial({ color: GROUND_COLOR, roughness: 0.9, metalness: 0.1 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const grid = new THREE.GridHelper(1300, 65, GRID_COLOR, 0x0f1d36);
  grid.position.y = 0.05;
  group.add(grid);

  // Crisp subtle starfield canopy in sky dome
  const starCount = 450;
  const positions = new Float32Array(starCount * 3);
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = rand() * Math.PI * 0.42;
    const r = 680 + rand() * 140;
    positions[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    positions[i * 3 + 1] = 120 + Math.sin(phi) * r;
    positions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const starMat = new THREE.PointsMaterial({ color: 0x93c5fd, size: 2.2, transparent: true, opacity: 0.65 });
  group.add(new THREE.Points(starGeo, starMat));

  return group;
}
