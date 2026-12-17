/**
 * High-Craft Architectural 3D Landmarks for Modelopolis V3:
 * Studio PBR reflections + HDR neon trims designed for UnrealBloomPass + RoomEnvironment.
 */
import * as THREE from 'three';
import type {
  SystemNodeDef,
  ProviderGuildDef,
  HiringCableDef,
  HealthStatus,
} from '../../engine/systemMap';
import { createFloatingLabel } from '../buildings';

const STATUS_COLOR: Record<HealthStatus, number> = {
  healthy: 0x10f98c,
  warning: 0xf59e0b,
  alert: 0xf43f5e,
  idle: 0x64748b,
};

function createGlassTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 12; y < 500; y += 14) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, y - 2, 256, 2);
    for (let x = 8; x < 248; x += 16) {
      const hash = (x * 13 + y * 7) % 17;
      ctx.fillStyle = hash > 11 ? '#e0f2fe' : hash > 4 ? '#38bdf8' : '#1e293b';
      ctx.fillRect(x, y + 1, 10, 7);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Spacious twilight cyber-campus ground with tiered plaza rings & reflective steel finish */
export function createSystemGround(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'systemGround';

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2000, 1800),
    new THREE.MeshStandardMaterial({
      color: 0x050811,
      roughness: 0.35,
      metalness: 0.72,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const grid = new THREE.GridHelper(1320, 44, 0x1d3566, 0x0b1326);
  grid.position.y = 0.06;
  group.add(grid);

  // Concentric Citadel command rings
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(86, 89, 0.5, 64),
    new THREE.MeshStandardMaterial({ color: 0x0c1528, roughness: 0.28, metalness: 0.75 }),
  );
  plaza.position.set(0, 0.25, 0);
  plaza.receiveShadow = true;
  group.add(plaza);

  for (const [r1, r2, col, op] of [
    [85.2, 86.4, 0x38bdf8, 0.75],
    [58.0, 58.6, 0x1e40af, 0.55],
    [22.0, 22.8, 0x22d3ee, 0.65],
  ] as const) {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(r1, r2, 64),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: op }),
    );
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.53;
    group.add(r);
  }

  // Wide promenade strips linking Citadel <-> West Docks and South Utilities
  const bridgeWest = new THREE.Mesh(
    new THREE.BoxGeometry(220, 0.32, 16),
    new THREE.MeshStandardMaterial({ color: 0x0f1a30, roughness: 0.35, metalness: 0.65 }),
  );
  bridgeWest.position.set(-145, 0.18, 0);
  group.add(bridgeWest);

  const bridgeSouth = new THREE.Mesh(
    new THREE.BoxGeometry(220, 0.32, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f1a30, roughness: 0.35, metalness: 0.65 }),
  );
  bridgeSouth.position.set(0, 0.18, 168);
  group.add(bridgeSouth);

  // Subtle power feed beams from Cloudflare & AWS into Citadel
  const makeFeed = (x: number, color: number) => {
    const start = new THREE.Vector3(x, 0.6, 168);
    const end = new THREE.Vector3(x * 0.28, 0.6, 56);
    const dir = new THREE.Vector3().subVectors(end, start);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, dir.length(), 8),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 }),
    );
    beam.position.addVectors(start, end).multiplyScalar(0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    group.add(beam);
  };
  makeFeed(-95, 0xf97316);
  makeFeed(95, 0xfbbf24);

  // Crisp subtle starfield backdrop
  const starCount = 400;
  const pos = new Float32Array(starCount * 3);
  let seed = 107;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = rand() * Math.PI * 0.45;
    const r = 740 + rand() * 140;
    pos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    pos[i * 3 + 1] = 110 + Math.sin(phi) * r;
    pos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xbae6fd, size: 2.1, transparent: true, opacity: 0.55 })));

  return group;
}

export interface AnimatedArchitecture {
  group: THREE.Group;
  nodeCoords: Map<string, [number, number, number]>;
  update: (elapsed: number, busyNodeIds: Set<string>) => void;
}

/** Build crafted Saeyon Citadel, Integrations, Repo Shipyards, and Cloud Utilities */
export function createSystemNodes(nodes: SystemNodeDef[]): AnimatedArchitecture {
  const group = new THREE.Group();
  group.name = 'systemNodes';
  const nodeCoords = new Map<string, [number, number, number]>();
  const rotatingRings: THREE.Object3D[] = [];
  const activeHalos = new Map<string, { mesh: THREE.Mesh; baseColor: number }>();
  const glassTex = createGlassTexture();

  for (const n of nodes) {
    const holder = new THREE.Group();
    holder.position.set(n.x, 0, n.z);
    holder.userData = { nodeId: n.id, nodeKind: n.kind, label: n.label };

    const statusHex = STATUS_COLOR[n.status];
    const plinthColor = n.zone === 'citadel' ? 0x132038 : 0x0e1729;

    const rPlinth = n.kind === 'command-spire' ? 15 : 11.5;
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(rPlinth, rPlinth + 1.8, 1.6, 8),
      new THREE.MeshStandardMaterial({ color: plinthColor, roughness: 0.28, metalness: 0.72 }),
    );
    plinth.position.y = 0.8;
    plinth.receiveShadow = true;
    holder.add(plinth);

    const haloMat = new THREE.MeshBasicMaterial({
      color: statusHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.7,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(rPlinth + 0.6, rPlinth + 1.7, 36), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 1.65;
    holder.add(halo);
    activeHalos.set(n.id, { mesh: halo, baseColor: statusHex });

    let dockY = 12;
    let labelY = 26;

    switch (n.kind) {
      case 'command-spire': {
        const coreMat = new THREE.MeshStandardMaterial({
          color: 0x1e3a5f,
          map: glassTex ?? undefined,
          roughness: 0.18,
          metalness: 0.82,
        });
        const base = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 10, 22, 8), coreMat);
        base.position.y = 12.6;
        base.castShadow = true;
        holder.add(base);

        const mid = new THREE.Mesh(
          new THREE.CylinderGeometry(4.2, 6.4, 20, 8),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, map: glassTex ?? undefined, roughness: 0.15, metalness: 0.85 }),
        );
        mid.position.y = 33;
        mid.castShadow = true;
        holder.add(mid);

        // Glowing HDR structural collar + dual telemetry rings
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(4.7, 4.7, 1.4, 16),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
        );
        collar.position.y = 23.5;
        holder.add(collar);

        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.7, 14, 8),
          new THREE.MeshBasicMaterial({ color: 0x7dd3fc }),
        );
        spire.position.y = 50;
        holder.add(spire);

        const ring1 = new THREE.Mesh(
          new THREE.TorusGeometry(9.5, 0.35, 8, 36),
          new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
        );
        ring1.rotation.x = Math.PI / 2.3;
        ring1.position.y = 36;
        holder.add(ring1);
        rotatingRings.push(ring1);

        const ring2 = new THREE.Mesh(
          new THREE.TorusGeometry(7.2, 0.25, 8, 36),
          new THREE.MeshBasicMaterial({ color: 0xa5b4fc }),
        );
        ring2.rotation.x = -Math.PI / 2.5;
        ring2.position.y = 40;
        holder.add(ring2);
        rotatingRings.push(ring2);

        dockY = 22;
        labelY = 64;
        break;
      }

      case 'planner-dome': {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(10.5, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: 0x4f46e5, roughness: 0.18, metalness: 0.78 }),
        );
        dome.position.y = 1.6;
        dome.castShadow = true;
        holder.add(dome);

        // Glowing meridian ribs
        const eq = new THREE.Mesh(
          new THREE.TorusGeometry(10.8, 0.38, 8, 36),
          new THREE.MeshBasicMaterial({ color: 0x818cf8 }),
        );
        eq.rotation.x = Math.PI / 2;
        eq.position.y = 4.2;
        holder.add(eq);
        rotatingRings.push(eq);

        const apex = new THREE.Mesh(
          new THREE.OctahedronGeometry(2.2, 0),
          new THREE.MeshBasicMaterial({ color: 0xc7d2fe }),
        );
        apex.position.y = 14.5;
        holder.add(apex);
        rotatingRings.push(apex);

        dockY = 14;
        labelY = 22;
        break;
      }

      case 'worker-bay': {
        const tierColor =
          n.hiredAssignment?.tier === 'complex'
            ? 0xf59e0b
            : n.hiredAssignment?.tier === 'standard'
              ? 0x38bdf8
              : 0x10f98c;
        const hull = new THREE.Mesh(
          new THREE.BoxGeometry(17, 9, 15),
          new THREE.MeshStandardMaterial({ color: 0x162238, roughness: 0.32, metalness: 0.78 }),
        );
        hull.position.y = 6.1;
        hull.castShadow = true;
        holder.add(hull);

        // Upper architectural glass truss + glowing neon frame strip
        const roof = new THREE.Mesh(
          new THREE.BoxGeometry(13, 3.2, 10),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, map: glassTex ?? undefined, roughness: 0.2, metalness: 0.8 }),
        );
        roof.position.y = 12.2;
        holder.add(roof);

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(17.4, 0.65, 15.4),
          new THREE.MeshBasicMaterial({ color: tierColor }),
        );
        trim.position.y = 10.7;
        holder.add(trim);

        dockY = 13;
        labelY = 22;
        break;
      }

      case 'kaavalan-tower': {
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(2.8, 4.8, 28, 8),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25, metalness: 0.82 }),
        );
        shaft.position.y = 15.6;
        shaft.castShadow = true;
        holder.add(shaft);

        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(3.4, 3.6, 1.2, 16),
          new THREE.MeshBasicMaterial({ color: statusHex }),
        );
        band.position.y = 26;
        holder.add(band);

        const radarGroup = new THREE.Group();
        radarGroup.position.y = 31.5;
        radarGroup.add(new THREE.Mesh(new THREE.SphereGeometry(2.4, 12, 10), new THREE.MeshBasicMaterial({ color: statusHex })));

        const sweep = new THREE.Mesh(
          new THREE.ConeGeometry(8, 22, 14, 1, true),
          new THREE.MeshBasicMaterial({ color: statusHex, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
        );
        sweep.rotation.z = Math.PI / 2;
        sweep.position.x = 11;
        radarGroup.add(sweep);
        holder.add(radarGroup);
        rotatingRings.push(radarGroup);

        dockY = 24;
        labelY = 40;
        break;
      }

      case 'reviewer-gate': {
        const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.3, metalness: 0.8 });
        const neonMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

        const left = new THREE.Mesh(new THREE.BoxGeometry(3.4, 24, 3.4), pillarMat);
        left.position.set(0, 13.6, -9);
        const right = new THREE.Mesh(new THREE.BoxGeometry(3.4, 24, 3.4), pillarMat);
        right.position.set(0, 13.6, 9);
        const beam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.4, 22), pillarMat);
        beam.position.set(0, 24.5, 0);
        const scanBar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.2, 16), neonMat);
        scanBar.position.set(0, 22, 0);

        holder.add(left, right, beam, scanBar);
        dockY = 14;
        labelY = 33;
        break;
      }

      case 'memory-vault': {
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(7.2, 0),
          new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 0.7, roughness: 0.12, metalness: 0.88 }),
        );
        crystal.position.y = 12;
        holder.add(crystal);
        rotatingRings.push(crystal);

        const cage = new THREE.Mesh(
          new THREE.TorusGeometry(9.2, 0.28, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0x60a5fa }),
        );
        cage.rotation.x = Math.PI / 2;
        cage.position.y = 12;
        holder.add(cage);

        dockY = 12;
        labelY = 26;
        break;
      }

      case 'repo-dock': {
        const hull = new THREE.Mesh(
          new THREE.BoxGeometry(18, 5, 11),
          new THREE.MeshStandardMaterial({ color: 0x162238, roughness: 0.35, metalness: 0.7 }),
        );
        hull.position.y = 4.1;
        holder.add(hull);

        const mast = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 15, 1.4),
          new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.3, metalness: 0.6 }),
        );
        mast.position.set(-5, 13, 0);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(13, 1.2, 1.2), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
        arm.position.set(0.5, 20, 0);
        holder.add(mast, arm);

        dockY = 10;
        labelY = 26;
        break;
      }

      case 'aws-facility': {
        const ecs = new THREE.Mesh(
          new THREE.BoxGeometry(11, 22, 11),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.7 }),
        );
        ecs.position.set(-8, 12.6, -4);
        const rds = new THREE.Mesh(
          new THREE.CylinderGeometry(5, 5, 16, 18),
          new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.25, metalness: 0.75 }),
        );
        rds.position.set(8, 9.6, -4);
        const s3 = new THREE.Mesh(
          new THREE.CylinderGeometry(4, 4, 18, 16),
          new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.25, metalness: 0.7 }),
        );
        s3.position.set(0, 10.6, 8);
        holder.add(ecs, rds, s3);

        dockY = 16;
        labelY = 30;
        break;
      }

      case 'cf-facility': {
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(9, 28, 9),
          new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.28, metalness: 0.72 }),
        );
        tower.position.set(-6, 15.6, 0);
        const beacon = new THREE.Mesh(
          new THREE.CylinderGeometry(2.4, 3.8, 22, 12),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.22, metalness: 0.7 }),
        );
        beacon.position.set(7, 12.6, 2);
        const tip = new THREE.Mesh(new THREE.SphereGeometry(2.1, 12, 10), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
        tip.position.set(7, 24.5, 2);
        holder.add(tower, beacon, tip);

        dockY = 16;
        labelY = 35;
        break;
      }

      default: {
        const accent =
          n.kind === 'integration-mail'
            ? 0x38bdf8
            : n.kind === 'integration-cal'
              ? 0x10f98c
              : n.kind === 'integration-docs'
                ? 0xc084fc
                : 0xfbbf24;
        const pavilion = new THREE.Mesh(
          new THREE.CylinderGeometry(6.8, 8.6, 14, 6),
          new THREE.MeshStandardMaterial({ color: 0x162238, map: glassTex ?? undefined, roughness: 0.2, metalness: 0.8 }),
        );
        pavilion.position.y = 8.6;
        pavilion.castShadow = true;
        holder.add(pavilion);

        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(7.0, 7.0, 0.7, 6),
          new THREE.MeshBasicMaterial({ color: accent }),
        );
        collar.position.y = 15.6;
        holder.add(collar);

        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(2.4, 0), new THREE.MeshBasicMaterial({ color: accent }));
        crystal.position.y = 20;
        holder.add(crystal);
        rotatingRings.push(crystal);

        dockY = 14;
        labelY = 27;
        break;
      }
    }

    nodeCoords.set(n.id, [n.x, dockY, n.z]);

    const shortLabel = n.label.replace(/^NichuSPN\/|^aazhi-dev\//, '');
    const labelColor =
      n.zone === 'citadel'
        ? '#22d3ee'
        : n.zone === 'infra'
          ? '#f59e0b'
          : n.zone === 'repos'
            ? '#34d399'
            : '#a5b4fc';
    const sprite = createFloatingLabel(shortLabel, labelColor, 0.68);
    if (sprite) {
      sprite.position.set(0, labelY, 0);
      holder.add(sprite);
    }

    group.add(holder);
  }

  function update(elapsed: number, busyNodeIds: Set<string>) {
    for (let i = 0; i < rotatingRings.length; i++) {
      rotatingRings[i].rotation.y = elapsed * (i % 2 === 0 ? 0.6 : -0.45);
    }
    for (const [id, entry] of activeHalos.entries()) {
      const busy = busyNodeIds.has(id);
      const pulse = busy ? 0.8 + 0.25 * Math.sin(elapsed * 6) : 0.45;
      (entry.mesh.material as THREE.MeshBasicMaterial).opacity = pulse;
      const scale = busy ? 1.06 + 0.04 * Math.sin(elapsed * 6) : 1.0;
      entry.mesh.scale.set(scale, scale, 1);
    }
  }

  return { group, nodeCoords, update };
}

/** Build the 9 East Waterfront Provider Guild Towers with architectural glass & neon fins */
export function createProviderGuilds(guilds: ProviderGuildDef[]): {
  group: THREE.Group;
  guildCoords: Map<string, [number, number, number]>;
} {
  const group = new THREE.Group();
  group.name = 'providerGuilds';
  const guildCoords = new Map<string, [number, number, number]>();
  const glassTex = createGlassTexture();

  for (const g of guilds) {
    const holder = new THREE.Group();
    holder.position.set(g.x, 0, g.z);
    holder.userData = { guildId: g.id, label: g.name };

    const accentNum = Number.parseInt(g.accentHex.slice(1), 16);
    const hasHired = g.hiredRoles.length > 0;
    const height = Math.max(26, Math.min(64, 24 + Math.sqrt(Math.max(1, g.models.length)) * 4.4));

    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(14.5, 16.5, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x0e172a, roughness: 0.3, metalness: 0.78 }),
    );
    podium.position.y = 1.6;
    holder.add(podium);

    // Sculpted glass tower shaft
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(14, height, 14),
      new THREE.MeshStandardMaterial({
        color: accentNum,
        map: glassTex ?? undefined,
        roughness: 0.16,
        metalness: 0.82,
      }),
    );
    shaft.position.y = 3.2 + height / 2;
    shaft.castShadow = true;
    holder.add(shaft);

    // Neon corner architectural edge ribs for clean UnrealBloom silhouette
    const finGeo = new THREE.BoxGeometry(0.55, height, 0.55);
    const finMat = new THREE.MeshBasicMaterial({ color: accentNum });
    for (const [fx, fz] of [
      [-7.1, -7.1],
      [7.1, -7.1],
      [-7.1, 7.1],
      [7.1, 7.1],
    ]) {
      const fin = new THREE.Mesh(finGeo, finMat);
      fin.position.set(fx, 3.2 + height / 2, fz);
      holder.add(fin);
    }

    // Offset stepped penthouse spire
    const penthouse = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 7, 9.2),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.85 }),
    );
    penthouse.position.y = 3.2 + height + 3.5;
    holder.add(penthouse);

    const roofRing = new THREE.Mesh(
      new THREE.BoxGeometry(9.8, 0.9, 9.8),
      new THREE.MeshBasicMaterial({ color: hasHired ? 0x10f98c : accentNum }),
    );
    roofRing.position.y = 3.2 + height + 7.2;
    holder.add(roofRing);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(16, 17.5, 36),
      new THREE.MeshBasicMaterial({
        color: hasHired ? 0x10f98c : accentNum,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: hasHired ? 0.8 : 0.35,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.45;
    holder.add(halo);

    guildCoords.set(g.id, [g.x, height * 0.55, g.z]);

    const badgeText = hasHired ? `${g.name} · ${g.models.length} ★` : `${g.name} · ${g.models.length}`;
    const label = createFloatingLabel(badgeText, hasHired ? '#10f98c' : g.accentHex, 0.78);
    if (label) {
      label.position.set(0, height + 18, 0);
      holder.add(label);
    }

    group.add(holder);
  }

  return { group, guildCoords };
}

/** Faint static hiring lease arcs showing structural role -> provider wiring */
export function createHiringCables(cables: HiringCableDef[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'hiringCables';

  for (const c of cables) {
    const start = new THREE.Vector3(...c.fromPos);
    const end = new THREE.Vector3(...c.toPos);
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    mid.y += c.isFallback ? 8 : 14;

    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    const colorNum = Number.parseInt(c.accentHex.slice(1), 16);

    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, c.isFallback ? 0.08 : 0.16, 6, false),
      new THREE.MeshBasicMaterial({
        color: colorNum,
        transparent: true,
        opacity: c.isFallback ? 0.1 : 0.22,
      }),
    );
    group.add(tube);
  }

  return group;
}

export interface RackSummaryInput {
  readyCount: number;
  reviewCount: number;
  doneCount: number;
  failedCount: number;
}

/** 3D Express Warehouse-style Backlog Queue Racks along the Citadel south-west apron */
export function createBacklogWarehouse(racks: RackSummaryInput): THREE.Group {
  const group = new THREE.Group();
  group.name = 'backlogWarehouse';

  const specs: Array<{ id: string; label: string; count: number; color: number; hex: string; x: number; z: number }> = [
    { id: 'rack-ready', label: `READY RACK (${racks.readyCount})`, count: racks.readyCount, color: 0x38bdf8, hex: '#38bdf8', x: -54, z: 76 },
    { id: 'rack-review', label: `PR REVIEW (${racks.reviewCount})`, count: racks.reviewCount, color: 0xf59e0b, hex: '#f59e0b', x: -18, z: 76 },
    { id: 'rack-done', label: `DONE VAULT (${racks.doneCount})`, count: racks.doneCount, color: 0x10f98c, hex: '#10f98c', x: 18, z: 76 },
    { id: 'rack-failed', label: `FAILED (${racks.failedCount})`, count: racks.failedCount, color: 0xf43f5e, hex: '#f43f5e', x: 54, z: 76 },
  ];

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x162238, roughness: 0.3, metalness: 0.8 });

  for (const s of specs) {
    const holder = new THREE.Group();
    holder.position.set(s.x, 0, s.z);
    holder.userData = { nodeId: 'memory-vault', label: s.label };

    // Warehouse bay base pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(24, 0.8, 14), steelMat);
    pad.position.y = 0.4;
    pad.receiveShadow = true;
    holder.add(pad);

    // Subtle colored perimeter frame
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(24.4, 0.3, 14.4),
      new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: s.count > 0 ? 0.85 : 0.25 }),
    );
    edge.position.y = 0.85;
    holder.add(edge);

    // Stack tactile 3D beveled containers representing queued tasks
    const visibleCrates = Math.min(8, Math.max(0, s.count));
    const crateMat = new THREE.MeshStandardMaterial({
      color: s.color,
      roughness: 0.28,
      metalness: 0.55,
    });
    for (let i = 0; i < visibleCrates; i++) {
      const col = i % 4;
      const layer = Math.floor(i / 4);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 4.2), crateMat);
      crate.position.set(-7.5 + col * 5, 2.5 + layer * 3.5, 0);
      crate.castShadow = true;
      holder.add(crate);
    }

    const label = createFloatingLabel(s.label, s.hex, 0.55);
    if (label) {
      label.position.set(0, 12.5, 0);
      holder.add(label);
    }

    group.add(holder);
  }

  return group;
}
