/**
 * Architectural 3D landmarks for Modelopolis V2:
 * Saeyon Citadel, Integrations, Repo Shipyards, Utility Grid, and Provider Guild Towers.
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
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 128, 256);

  for (let y = 10; y < 248; y += 10) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(0, y - 2, 128, 2);
    for (let x = 6; x < 122; x += 12) {
      const lit = ((x * 7 + y * 13) % 11) > 2;
      ctx.fillStyle = lit ? '#bae6fd' : '#0f172a';
      ctx.fillRect(x, y + 1, 7, 5);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Spacious twilight cyber-campus ground with zoned rings and utility conduits */
export function createSystemGround(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'systemGround';

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, 1600),
    new THREE.MeshStandardMaterial({ color: 0x060a14, roughness: 0.92, metalness: 0.1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  // Subtle architectural grid at spacious 32m cadence
  const grid = new THREE.GridHelper(1280, 40, 0x172554, 0x0c152b);
  grid.position.y = 0.05;
  group.add(grid);

  // Saeyon Citadel central plaza ring & disc
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(86, 88, 0.4, 48),
    new THREE.MeshStandardMaterial({ color: 0x0b1326, roughness: 0.7, metalness: 0.2 }),
  );
  plaza.position.set(0, 0.2, 0);
  plaza.receiveShadow = true;
  group.add(plaza);

  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(85, 86.8, 64),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.y = 0.45;
  group.add(plazaRing);

  // Wide causeway promenade strips: Citadel <-> West Integrations, Citadel <-> South Utilities
  const westBoulevard = new THREE.Mesh(
    new THREE.BoxGeometry(210, 0.28, 18),
    new THREE.MeshStandardMaterial({ color: 0x0f1b33, roughness: 0.8 }),
  );
  westBoulevard.position.set(-140, 0.16, 0);
  group.add(westBoulevard);

  const southConduit = new THREE.Mesh(
    new THREE.BoxGeometry(220, 0.28, 12),
    new THREE.MeshStandardMaterial({ color: 0x0f1b33, roughness: 0.8 }),
  );
  southConduit.position.set(0, 0.16, 168);
  group.add(southConduit);

  // Power feeds from AWS & Cloudflare into Saeyon Citadel
  const powerMatCf = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.45 });
  const powerMatAws = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.45 });
  const makeFeed = (x: number, mat: THREE.Material) => {
    const start = new THREE.Vector3(x, 0.5, 168);
    const end = new THREE.Vector3(x * 0.25, 0.5, 55);
    const dir = new THREE.Vector3().subVectors(end, start);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, dir.length(), 8), mat);
    beam.position.addVectors(start, end).multiplyScalar(0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    group.add(beam);
  };
  makeFeed(-95, powerMatCf);
  makeFeed(95, powerMatAws);

  // Subtle starfield sky canopy
  const starCount = 350;
  const pos = new Float32Array(starCount * 3);
  let seed = 99;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < starCount; i++) {
    const theta = rand() * Math.PI * 2;
    const phi = rand() * Math.PI * 0.42;
    const r = 720 + rand() * 140;
    pos[i * 3] = Math.cos(theta) * Math.cos(phi) * r;
    pos[i * 3 + 1] = 100 + Math.sin(phi) * r;
    pos[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  group.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0x93c5fd, size: 2.0, transparent: true, opacity: 0.55 })));

  return group;
}

export interface AnimatedArchitecture {
  group: THREE.Group;
  update: (elapsed: number) => void;
}

/** Build all crafted Saeyon Citadel, Integration, Repo, and Utility landmarks */
export function createSystemNodes(nodes: SystemNodeDef[]): AnimatedArchitecture {
  const group = new THREE.Group();
  group.name = 'systemNodes';
  const rotatingRings: THREE.Object3D[] = [];
  const glassTex = createGlassTexture();

  for (const n of nodes) {
    const holder = new THREE.Group();
    holder.position.set(n.x, 0, n.z);
    holder.userData = { nodeId: n.id, nodeKind: n.kind, label: n.label };

    const statusHex = STATUS_COLOR[n.status];
    const plinthColor = n.zone === 'citadel' ? 0x16223b : 0x0f172a;

    // Ground pedestal with subtle glowing trim
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(n.kind === 'command-spire' ? 14 : 11, n.kind === 'command-spire' ? 15.5 : 12.5, 1.4, 8),
      new THREE.MeshStandardMaterial({ color: plinthColor, roughness: 0.5, metalness: 0.3 }),
    );
    plinth.position.y = 0.7;
    plinth.receiveShadow = true;
    holder.add(plinth);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(n.kind === 'command-spire' ? 14.5 : 11.5, n.kind === 'command-spire' ? 15.5 : 12.3, 32),
      new THREE.MeshBasicMaterial({ color: statusHex, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 1.45;
    holder.add(ring);

    let labelY = 24;

    switch (n.kind) {
      case 'command-spire': {
        const lower = new THREE.Mesh(
          new THREE.CylinderGeometry(6.5, 9, 24, 8),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, map: glassTex ?? undefined, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.4 }),
        );
        lower.position.y = 13;
        lower.castShadow = true;
        holder.add(lower);

        const upper = new THREE.Mesh(
          new THREE.CylinderGeometry(3.2, 5.8, 22, 8),
          new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x38bdf8, emissiveIntensity: 0.45, roughness: 0.2, metalness: 0.5 }),
        );
        upper.position.y = 35;
        upper.castShadow = true;
        holder.add(upper);

        const antenna = new THREE.Mesh(
          new THREE.CylinderGeometry(0.25, 0.7, 12, 8),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x22d3ee, emissiveIntensity: 1.0 }),
        );
        antenna.position.y = 52;
        holder.add(antenna);

        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(8.5, 0.35, 8, 32),
          new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 0.95 }),
        );
        halo.rotation.x = Math.PI / 2;
        halo.position.y = 38;
        holder.add(halo);
        rotatingRings.push(halo);
        labelY = 64;
        break;
      }

      case 'planner-dome': {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(10, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: 0x6366f1, emissive: 0x4f46e5, emissiveIntensity: 0.4, roughness: 0.25, metalness: 0.35 }),
        );
        dome.position.y = 1.4;
        dome.castShadow = true;
        holder.add(dome);

        const crown = new THREE.Mesh(
          new THREE.TorusGeometry(10.5, 0.4, 8, 32),
          new THREE.MeshStandardMaterial({ color: 0xa5b4fc, emissive: 0x818cf8, emissiveIntensity: 0.8 }),
        );
        crown.rotation.x = Math.PI / 2;
        crown.position.y = 5;
        holder.add(crown);
        rotatingRings.push(crown);
        labelY = 21;
        break;
      }

      case 'worker-bay': {
        const tierColor = n.hiredAssignment?.tier === 'complex' ? 0xf59e0b : n.hiredAssignment?.tier === 'standard' ? 0x38bdf8 : 0x10f98c;
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(16, 10, 14),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: tierColor, emissiveIntensity: 0.22, roughness: 0.4, metalness: 0.35 }),
        );
        body.position.y = 6.4;
        body.castShadow = true;
        holder.add(body);

        const skylight = new THREE.Mesh(
          new THREE.BoxGeometry(12, 2.2, 8),
          new THREE.MeshStandardMaterial({ color: tierColor, emissive: tierColor, emissiveIntensity: 0.75 }),
        );
        skylight.position.y = 12.2;
        holder.add(skylight);
        labelY = 22;
        break;
      }

      case 'kaavalan-tower': {
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(2.6, 4.5, 28, 8),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: statusHex, emissiveIntensity: 0.35, roughness: 0.3 }),
        );
        shaft.position.y = 15.4;
        shaft.castShadow = true;
        holder.add(shaft);

        const radarGroup = new THREE.Group();
        radarGroup.position.y = 31;
        const head = new THREE.Mesh(
          new THREE.SphereGeometry(2.4, 12, 10),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: statusHex, emissiveIntensity: 1.0 }),
        );
        radarGroup.add(head);

        const sweepBeam = new THREE.Mesh(
          new THREE.ConeGeometry(7, 18, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: statusHex, transparent: true, opacity: 0.18, side: THREE.DoubleSide }),
        );
        sweepBeam.rotation.z = Math.PI / 2;
        sweepBeam.position.x = 9;
        radarGroup.add(sweepBeam);
        holder.add(radarGroup);
        rotatingRings.push(radarGroup);
        labelY = 40;
        break;
      }

      case 'reviewer-gate': {
        const archMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0ea5e9, emissiveIntensity: 0.45, roughness: 0.3 });
        const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 22, 3.2), archMat);
        leftPillar.position.set(0, 12.4, -8);
        const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 22, 3.2), archMat);
        rightPillar.position.set(0, 12.4, 8);
        const span = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.2, 20), archMat);
        span.position.set(0, 23, 0);
        holder.add(leftPillar, rightPillar, span);
        labelY = 32;
        break;
      }

      case 'memory-vault': {
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(7.5, 0),
          new THREE.MeshStandardMaterial({ color: 0x60a5fa, emissive: 0x3b82f6, emissiveIntensity: 0.65, roughness: 0.15, metalness: 0.6 }),
        );
        crystal.position.y = 11.5;
        holder.add(crystal);
        rotatingRings.push(crystal);
        labelY = 26;
        break;
      }

      case 'repo-dock': {
        const dock = new THREE.Mesh(
          new THREE.BoxGeometry(18, 4.5, 11),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: statusHex, emissiveIntensity: 0.25 }),
        );
        dock.position.y = 3.6;
        holder.add(dock);

        const mast = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 15, 1.4),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4 }),
        );
        mast.position.set(-5, 12, 0);
        const arm = new THREE.Mesh(
          new THREE.BoxGeometry(12, 1.2, 1.2),
          new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.5 }),
        );
        arm.position.set(0, 19, 0);
        holder.add(mast, arm);
        labelY = 25;
        break;
      }

      case 'aws-facility': {
        const reactor1 = new THREE.Mesh(
          new THREE.BoxGeometry(11, 22, 11),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.35 }),
        );
        reactor1.position.set(-8, 12.4, -4);
        const rds = new THREE.Mesh(
          new THREE.CylinderGeometry(5, 5, 15, 16),
          new THREE.MeshStandardMaterial({ color: 0x60a5fa, emissive: 0x2563eb, emissiveIntensity: 0.4 }),
        );
        rds.position.set(8, 8.9, -4);
        const s3 = new THREE.Mesh(
          new THREE.CylinderGeometry(4, 4, 18, 14),
          new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.35 }),
        );
        s3.position.set(0, 10.4, 8);
        holder.add(reactor1, rds, s3);
        labelY = 30;
        break;
      }

      case 'cf-facility': {
        const tower = new THREE.Mesh(
          new THREE.BoxGeometry(9, 28, 9),
          new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.45 }),
        );
        tower.position.set(-6, 15.4, 0);
        const lighthouse = new THREE.Mesh(
          new THREE.CylinderGeometry(2.4, 3.8, 22, 12),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.6 }),
        );
        lighthouse.position.set(7, 12.4, 2);
        holder.add(tower, lighthouse);
        labelY = 36;
        break;
      }

      default: {
        // Integration terminals (Mail, Calendar, Docs, News)
        const accent =
          n.kind === 'integration-mail'
            ? 0x38bdf8
            : n.kind === 'integration-cal'
              ? 0x10f98c
              : n.kind === 'integration-docs'
                ? 0xc084fc
                : 0xfbbf24;
        const pavilion = new THREE.Mesh(
          new THREE.CylinderGeometry(6.5, 8.2, 14, 6),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, map: glassTex ?? undefined, emissive: accent, emissiveIntensity: 0.38, roughness: 0.3 }),
        );
        pavilion.position.y = 8.4;
        pavilion.castShadow = true;
        holder.add(pavilion);

        const beacon = new THREE.Mesh(
          new THREE.OctahedronGeometry(2.6, 0),
          new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: accent, emissiveIntensity: 1.0 }),
        );
        beacon.position.y = 18.5;
        holder.add(beacon);
        rotatingRings.push(beacon);
        labelY = 26;
        break;
      }
    }

    const shortLabel = n.label.replace(/^NichuSPN\/|^aazhi-dev\//, '');
    const labelColor =
      n.zone === 'citadel'
        ? '#22d3ee'
        : n.zone === 'infra'
          ? '#f59e0b'
          : n.zone === 'repos'
            ? '#34d399'
            : '#a5b4fc';
    const sprite = createFloatingLabel(shortLabel, labelColor, 0.72);
    if (sprite) {
      sprite.position.set(0, labelY, 0);
      holder.add(sprite);
    }

    group.add(holder);
  }

  function update(elapsed: number) {
    for (let i = 0; i < rotatingRings.length; i++) {
      const obj = rotatingRings[i];
      obj.rotation.y = elapsed * (i % 2 === 0 ? 0.55 : -0.4);
    }
  }

  return { group, update };
}

/** Build the 9 OpenRouter Provider Guild Towers on the East Waterfront */
export function createProviderGuilds(guilds: ProviderGuildDef[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'providerGuilds';
  const glassTex = createGlassTexture();

  for (const g of guilds) {
    const holder = new THREE.Group();
    holder.position.set(g.x, 0, g.z);
    holder.userData = { guildId: g.id, label: g.name };

    const accentNum = Number.parseInt(g.accentHex.slice(1), 16);
    const hasHired = g.hiredRoles.length > 0;
    // Graceful architectural proportion by catalog depth
    const height = Math.max(24, Math.min(62, 22 + Math.sqrt(Math.max(1, g.models.length)) * 4.5));

    // Grand octagonal podium
    const podium = new THREE.Mesh(
      new THREE.CylinderGeometry(14, 16, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.3 }),
    );
    podium.position.y = 1.6;
    holder.add(podium);

    // Main sculpted glass guild shaft
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(14, height, 14),
      new THREE.MeshStandardMaterial({
        color: accentNum,
        map: glassTex ?? undefined,
        emissive: accentNum,
        emissiveIntensity: hasHired ? 0.45 : 0.22,
        roughness: 0.28,
        metalness: 0.35,
      }),
    );
    shaft.position.y = 3.2 + height / 2;
    shaft.castShadow = true;
    holder.add(shaft);

    // Penthouse tier
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(9.5, 6, 9.5),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: accentNum,
        emissiveIntensity: hasHired ? 0.9 : 0.4,
      }),
    );
    crown.position.y = 3.2 + height + 3;
    holder.add(crown);

    // Glowing waterfront base halo (gold/emerald pulse ring if Saeyon hires from this guild)
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(15.8, 17.4, 32),
      new THREE.MeshBasicMaterial({
        color: hasHired ? 0x10f98c : accentNum,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: hasHired ? 0.85 : 0.45,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.4;
    holder.add(halo);

    const badgeText = hasHired
      ? `${g.name} · ${g.models.length} ★`
      : `${g.name} · ${g.models.length}`;
    const label = createFloatingLabel(badgeText, hasHired ? '#10f98c' : g.accentHex, 0.82);
    if (label) {
      label.position.set(0, height + 16, 0);
      holder.add(label);
    }

    group.add(holder);
  }

  return group;
}

/** Smooth curved hiring lease arcs from Saeyon Roles -> Provider Guilds + gliding packets */
export function createHiringCables(cables: HiringCableDef[]): {
  group: THREE.Group;
  update: (elapsed: number) => void;
} {
  const group = new THREE.Group();
  group.name = 'hiringCables';

  const packets: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; offset: number }> = [];

  for (let i = 0; i < cables.length; i++) {
    const c = cables[i];
    const start = new THREE.Vector3(...c.fromPos);
    const end = new THREE.Vector3(...c.toPos);
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    mid.y += c.isFallback ? 12 : 24;

    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    const colorNum = Number.parseInt(c.accentHex.slice(1), 16);

    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 24, c.isFallback ? 0.16 : 0.36, 6, false),
      new THREE.MeshBasicMaterial({
        color: colorNum,
        transparent: true,
        opacity: c.isFallback ? 0.25 : 0.8,
      }),
    );
    group.add(tube);

    if (!c.isFallback) {
      const pkt = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff }),
      );
      group.add(pkt);
      packets.push({ mesh: pkt, curve, offset: (i * 0.23) % 1 });
    }
  }

  function update(elapsed: number) {
    for (const p of packets) {
      const t = (elapsed * 0.18 + p.offset) % 1;
      p.curve.getPointAt(t, p.mesh.position);
    }
  }

  return { group, update };
}
