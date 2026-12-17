/**
 * High-Detail Architectural 3D Campus (Modelopolis V5):
 * Rich multi-part PBR silhouettes, fluted spires, geodesic Planner exo-cage,
 * parabolic telemetry dish, sculpted East Guild towers + boardwalk, and conditional Backlog Vaults.
 */
import * as THREE from 'three';
import type {
  SystemNodeDef,
  ProviderGuildDef,
  HiringCableDef,
  HealthStatus,
} from '../../engine/systemMap';
import { createFloatingLabel } from '../buildings';
import {
  createSkyGradientDome,
  createAnimatedDeckGround,
  createScannerCurtainShader,
} from './shaders';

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

  ctx.fillStyle = '#0b1326';
  ctx.fillRect(0, 0, 256, 512);

  for (let y = 10; y < 500; y += 12) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, y - 2, 256, 2);
    for (let x = 6; x < 248; x += 14) {
      const hash = (x * 13 + y * 7) % 19;
      ctx.fillStyle = hash > 12 ? '#e0f2fe' : hash > 6 ? '#38bdf8' : hash > 2 ? '#1e3a5f' : '#090f1e';
      ctx.fillRect(x, y + 1, 9, 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface AnimatedGroundEnv {
  group: THREE.Group;
  update: (elapsed: number, activeHour: number) => void;
}

/** Custom GLSL Sky Dome, Animated Deck Shader, Citadel Tiered Plaza, and Canopy Motes */
export function createSystemGround(): AnimatedGroundEnv {
  const group = new THREE.Group();
  group.name = 'systemGround';

  const sky = createSkyGradientDome();
  group.add(sky.mesh);

  const deck = createAnimatedDeckGround();
  group.add(deck.mesh);

  const plazaMat = new THREE.MeshStandardMaterial({ color: 0x0d172c, roughness: 0.28, metalness: 0.82 });
  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(87, 91, 1.0, 64), plazaMat);
  tier1.position.y = 0.5;
  tier1.receiveShadow = true;
  group.add(tier1);

  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(64, 66, 0.7, 48), plazaMat);
  tier2.position.y = 1.25;
  tier2.receiveShadow = true;
  group.add(tier2);

  // Architectural illuminated curb rings on Citadel dais
  for (const [r1, r2, y, col, op] of [
    [87.4, 88.2, 1.02, 0x38bdf8, 0.8],
    [64.2, 64.9, 1.62, 0x818cf8, 0.55],
    [23.0, 23.6, 1.62, 0x22d3ee, 0.7],
  ] as const) {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(r1, r2, 64),
      new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: op }),
    );
    r.rotation.x = -Math.PI / 2;
    r.position.y = y;
    group.add(r);
  }

  // Promenade causeways with side curb light strips
  const makeBoulevard = (x: number, z: number, w: number, d: number, color: number) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(w, 0.4, d), plazaMat);
    road.position.set(x, 0.22, z);
    group.add(road);

    const railMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 });
    const horizontal = w > d;
    if (horizontal) {
      for (const offset of [-d / 2, d / 2]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(w, 0.35, 0.45), railMat);
        curb.position.set(x, 0.48, z + offset);
        group.add(curb);
      }
    } else {
      for (const offset of [-w / 2, w / 2]) {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, d), railMat);
        curb.position.set(x + offset, 0.48, z);
        group.add(curb);
      }
    }
  };

  makeBoulevard(-145, 0, 210, 16, 0x38bdf8);
  makeBoulevard(0, 128, 16, 90, 0xf59e0b);
  makeBoulevard(0, 168, 200, 14, 0xf97316);

  // Floating atmospheric cyber-motes slowly drifting over the campus
  const moteCount = 260;
  const pos = new Float32Array(moteCount * 3);
  let seed = 313;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < moteCount; i++) {
    pos[i * 3] = (rand() - 0.5) * 620;
    pos[i * 3 + 1] = 6 + rand() * 90;
    pos[i * 3 + 2] = (rand() - 0.5) * 480;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: 0x7dd3fc, size: 1.4, transparent: true, opacity: 0.45 }),
  );
  group.add(motes);

  return {
    group,
    update: (elapsed: number, activeHour: number) => {
      sky.update(elapsed, activeHour);
      deck.update(elapsed);
      motes.rotation.y = elapsed * 0.015;
    },
  };
}

export interface AnimatedArchitecture {
  group: THREE.Group;
  nodeCoords: Map<string, [number, number, number]>;
  update: (elapsed: number, busyNodeIds: Set<string>) => void;
}

/** Build crafted multi-part Saeyon Citadel, Integration Stations, Drydocks & Utilities */
export function createSystemNodes(nodes: SystemNodeDef[]): AnimatedArchitecture {
  const group = new THREE.Group();
  group.name = 'systemNodes';
  const nodeCoords = new Map<string, [number, number, number]>();
  const rotatingObjects: Array<{ obj: THREE.Object3D; speed: number; axis?: 'x' | 'y' | 'z' }> = [];
  const activeHalos = new Map<string, { mesh: THREE.Mesh; baseColor: number }>();
  const scannerUpdates: Array<(t: number) => void> = [];
  const glassTex = createGlassTexture();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x101a2e, roughness: 0.28, metalness: 0.85 });

  for (const n of nodes) {
    const holder = new THREE.Group();
    holder.position.set(n.x, 0, n.z);
    holder.userData = { nodeId: n.id, nodeKind: n.kind, label: n.label };

    const statusHex = STATUS_COLOR[n.status];
    const rPlinth = n.kind === 'command-spire' ? 16 : 12;

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(rPlinth, rPlinth + 2, 1.8, 8), darkMetal);
    plinth.position.y = 0.9;
    plinth.receiveShadow = true;
    holder.add(plinth);

    const haloMat = new THREE.MeshBasicMaterial({
      color: statusHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
    });
    const halo = new THREE.Mesh(new THREE.RingGeometry(rPlinth + 0.6, rPlinth + 1.8, 36), haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 1.85;
    holder.add(halo);
    activeHalos.set(n.id, { mesh: halo, baseColor: statusHex });

    let dockY = 12;
    let labelY = 26;

    switch (n.kind) {
      case 'command-spire': {
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0x1e40af,
          map: glassTex ?? undefined,
          roughness: 0.14,
          metalness: 0.88,
        });
        const base = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 10.5, 22, 8), glassMat);
        base.position.y = 12.8;
        base.castShadow = true;
        holder.add(base);

        // 8 architectural radial buttress fins climbing the lower core
        const finMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.9 });
        for (let fi = 0; fi < 8; fi++) {
          const ang = (fi / 8) * Math.PI * 2;
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 26, 3.2), finMat);
          fin.position.set(Math.cos(ang) * 9.2, 14, Math.sin(ang) * 9.2);
          fin.rotation.y = -ang;
          holder.add(fin);
        }

        const mid = new THREE.Mesh(
          new THREE.CylinderGeometry(4.2, 6.5, 22, 8),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, map: glassTex ?? undefined, roughness: 0.14, metalness: 0.88 }),
        );
        mid.position.y = 34;
        mid.castShadow = true;
        holder.add(mid);

        // Dual luminous structural collars & observation ring
        for (const [cy, cr] of [[24, 7.6], [44.5, 4.6]] as const) {
          const collar = new THREE.Mesh(
            new THREE.CylinderGeometry(cr, cr, 1.1, 16),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
          );
          collar.position.y = cy;
          holder.add(collar);
        }

        const spire = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.75, 15, 8),
          new THREE.MeshBasicMaterial({ color: 0x7dd3fc }),
        );
        spire.position.y = 52;
        holder.add(spire);

        // Triple concentric holographic gyroscope rings
        for (const [rad, tube, col, tilt, spd] of [
          [11.0, 0.32, 0x22d3ee, Math.PI / 2.2, 0.65],
          [8.6, 0.24, 0xa5b4fc, -Math.PI / 2.4, -0.9],
          [6.4, 0.2, 0x10f98c, Math.PI / 3.0, 1.15],
        ] as const) {
          const gRing = new THREE.Mesh(new THREE.TorusGeometry(rad, tube, 8, 40), new THREE.MeshBasicMaterial({ color: col }));
          gRing.rotation.x = tilt;
          gRing.position.y = 38;
          holder.add(gRing);
          rotatingObjects.push({ obj: gRing, speed: spd });
        }

        dockY = 22;
        labelY = 66;
        break;
      }

      case 'planner-dome': {
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(9.6, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2),
          new THREE.MeshStandardMaterial({ color: 0x4f46e5, emissive: 0x312e81, emissiveIntensity: 0.45, roughness: 0.16, metalness: 0.8 }),
        );
        core.position.y = 1.8;
        holder.add(core);

        // Outer geodesic wireframe exo-cage
        const cage = new THREE.Mesh(
          new THREE.IcosahedronGeometry(11.0, 1),
          new THREE.MeshBasicMaterial({ color: 0x818cf8, wireframe: true, transparent: true, opacity: 0.72 }),
        );
        cage.position.y = 3.2;
        holder.add(cage);
        rotatingObjects.push({ obj: cage, speed: 0.22 });

        const eqRing = new THREE.Mesh(
          new THREE.TorusGeometry(11.6, 0.32, 8, 40),
          new THREE.MeshBasicMaterial({ color: 0xa5b4fc }),
        );
        eqRing.rotation.x = Math.PI / 2;
        eqRing.position.y = 4.2;
        holder.add(eqRing);

        dockY = 14;
        labelY = 23;
        break;
      }

      case 'worker-bay': {
        const tierColor =
          n.hiredAssignment?.tier === 'complex'
            ? 0xf59e0b
            : n.hiredAssignment?.tier === 'standard'
              ? 0x38bdf8
              : 0x10f98c;
        const hull = new THREE.Mesh(new THREE.BoxGeometry(17.5, 8.5, 15.5), darkMetal);
        hull.position.y = 6.0;
        hull.castShadow = true;
        holder.add(hull);

        // Sawtooth skylight bays + twin cooling turbines
        for (const sx of [-4.2, 0, 4.2]) {
          const ridge = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, 3.2, 12),
            new THREE.MeshStandardMaterial({ color: 0x1e293b, map: glassTex ?? undefined, roughness: 0.18, metalness: 0.85 }),
          );
          ridge.position.set(sx, 11.4, 0);
          holder.add(ridge);
        }

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(17.9, 0.55, 15.9),
          new THREE.MeshBasicMaterial({ color: tierColor }),
        );
        trim.position.y = 10.3;
        holder.add(trim);

        // Backlit cargo bay portal face
        const portal = new THREE.Mesh(
          new THREE.BoxGeometry(18.0, 5.2, 7.0),
          new THREE.MeshBasicMaterial({ color: tierColor, transparent: true, opacity: 0.25 }),
        );
        portal.position.y = 4.5;
        holder.add(portal);

        dockY = 13;
        labelY = 21;
        break;
      }

      case 'kaavalan-tower': {
        // 4 armored diagonal truss legs + central mast
        for (const [lx, lz] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.8, 27, 6), darkMetal);
          leg.position.set(lx * 0.7, 15, lz * 0.7);
          holder.add(leg);
        }
        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(2.0, 3.0, 27, 8),
          new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.22, metalness: 0.88 }),
        );
        core.position.y = 15.2;
        holder.add(core);

        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(3.8, 4.0, 1.0, 16),
          new THREE.MeshBasicMaterial({ color: statusHex }),
        );
        collar.position.y = 28.5;
        holder.add(collar);

        const radarGroup = new THREE.Group();
        radarGroup.position.y = 31.5;
        radarGroup.add(new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), new THREE.MeshBasicMaterial({ color: statusHex })));

        const sweep = new THREE.Mesh(
          new THREE.ConeGeometry(9.5, 28, 16, 1, true),
          new THREE.MeshBasicMaterial({ color: statusHex, transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
        );
        sweep.rotation.z = Math.PI / 2;
        sweep.position.x = 14;
        radarGroup.add(sweep);
        holder.add(radarGroup);
        rotatingObjects.push({ obj: radarGroup, speed: 0.85 });

        dockY = 24;
        labelY = 40;
        break;
      }

      case 'reviewer-gate': {
        const left = new THREE.Mesh(new THREE.BoxGeometry(3.4, 24, 3.6), darkMetal);
        left.position.set(0, 13.8, -9.5);
        const right = new THREE.Mesh(new THREE.BoxGeometry(3.4, 24, 3.6), darkMetal);
        right.position.set(0, 13.8, 9.5);
        const span = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.6, 23), darkMetal);
        span.position.set(0, 25.0, 0);
        const neonBar = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.7, 23.4), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
        neonBar.position.set(0, 23.3, 0);

        const scanner = createScannerCurtainShader();
        const curtain = new THREE.Mesh(new THREE.PlaneGeometry(16, 20), scanner.mat);
        curtain.rotation.y = Math.PI / 2;
        curtain.position.set(0, 12.5, 0);
        scannerUpdates.push(scanner.update);

        holder.add(left, right, span, neonBar, curtain);
        dockY = 14;
        labelY = 33;
        break;
      }

      case 'memory-vault': {
        const inner = new THREE.Mesh(
          new THREE.OctahedronGeometry(6.8, 0),
          new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 0.7, roughness: 0.12, metalness: 0.9 }),
        );
        inner.position.y = 12.5;
        holder.add(inner);
        rotatingObjects.push({ obj: inner, speed: 0.45 });

        for (const [tilt, col, spd] of [[Math.PI / 2, 0x60a5fa, 0.6], [Math.PI / 3.2, 0x38bdf8, -0.7]] as const) {
          const g = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.25, 8, 36), new THREE.MeshBasicMaterial({ color: col }));
          g.rotation.x = tilt;
          g.position.y = 12.5;
          holder.add(g);
          rotatingObjects.push({ obj: g, speed: spd });
        }

        dockY = 12;
        labelY = 26;
        break;
      }

      case 'repo-dock': {
        const basin = new THREE.Mesh(new THREE.BoxGeometry(20, 3.8, 12), darkMetal);
        basin.position.y = 2.8;
        holder.add(basin);

        // Full double-leg gantry crane frame
        for (const z of [-4.8, 4.8]) {
          const mast = new THREE.Mesh(new THREE.BoxGeometry(1.3, 15.5, 1.3), darkMetal);
          mast.position.set(-5.5, 11.5, z);
          holder.add(mast);
        }
        const bridgeBeam = new THREE.Mesh(
          new THREE.BoxGeometry(14.5, 1.3, 11.2),
          new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.75 }),
        );
        bridgeBeam.position.set(-0.5, 19.2, 0);
        holder.add(bridgeBeam);

        const strip = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.4, 1.0), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
        strip.position.set(-0.5, 20.0, 0);
        holder.add(strip);

        dockY = 10;
        labelY = 26;
        break;
      }

      case 'aws-facility': {
        // Twin ECS Compute Reactors connected by elevated manifold + RDS & S3 silos
        for (const [rx, rz] of [[-8.5, -5], [-8.5, 5]]) {
          const ecs = new THREE.Mesh(
            new THREE.BoxGeometry(8.5, 20, 7.5),
            new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.78 }),
          );
          ecs.position.set(rx, 11.8, rz);
          holder.add(ecs);

          const cap = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.7, 7.8), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
          cap.position.set(rx, 22.1, rz);
          holder.add(cap);
        }
        const rds = new THREE.Mesh(
          new THREE.CylinderGeometry(5.0, 5.0, 16, 20),
          new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.22, metalness: 0.8 }),
        );
        rds.position.set(7.5, 9.8, -4.5);
        const s3 = new THREE.Mesh(
          new THREE.CylinderGeometry(4.0, 4.0, 19, 18),
          new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.22, metalness: 0.78 }),
        );
        s3.position.set(6.5, 11.3, 6.5);
        const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 15, 8), darkMetal);
        bridge.rotation.z = Math.PI / 2;
        bridge.position.set(-1, 14, -4.5);
        holder.add(rds, s3, bridge);

        dockY = 16;
        labelY = 30;
        break;
      }

      case 'cf-facility': {
        const edgeMonolith = new THREE.Mesh(
          new THREE.BoxGeometry(9.5, 29, 9.5),
          new THREE.MeshStandardMaterial({ color: 0xf97316, map: glassTex ?? undefined, roughness: 0.22, metalness: 0.8 }),
        );
        edgeMonolith.position.set(-5.5, 16.3, 0);
        const lighthouse = new THREE.Mesh(
          new THREE.CylinderGeometry(2.4, 3.8, 22, 16),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.2, metalness: 0.75 }),
        );
        lighthouse.position.set(7, 12.8, 2);
        const lens = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
        lens.position.set(7, 25.0, 2);
        const beam = new THREE.Mesh(
          new THREE.ConeGeometry(5.5, 22, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.14, side: THREE.DoubleSide }),
        );
        beam.rotation.z = Math.PI / 2;
        beam.position.x = 11;
        lens.add(beam);
        rotatingObjects.push({ obj: lens, speed: 0.9 });

        holder.add(edgeMonolith, lighthouse, lens);
        dockY = 16;
        labelY = 35;
        break;
      }

      case 'integration-news': {
        // Real 3D LatheGeometry parabolic radar dish + tripod feed horn
        const pts: THREE.Vector2[] = [];
        for (let r = 0; r <= 7.5; r += 0.75) {
          pts.push(new THREE.Vector2(r, 0.14 * r * r));
        }
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 4.0, 10, 8), darkMetal);
        ped.position.y = 6.8;
        holder.add(ped);

        const dishGroup = new THREE.Group();
        dishGroup.position.y = 12.5;
        const dish = new THREE.Mesh(
          new THREE.LatheGeometry(pts, 28),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.85, side: THREE.DoubleSide }),
        );
        dish.rotation.x = Math.PI / 3.2;
        dishGroup.add(dish);

        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(7.5, 0.25, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24 }),
        );
        rim.rotation.x = Math.PI / 2 + Math.PI / 3.2;
        rim.position.set(0, Math.cos(Math.PI / 3.2) * 3.8, Math.sin(Math.PI / 3.2) * 3.8);
        dishGroup.add(rim);

        const horn = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }));
        horn.position.set(0, Math.cos(Math.PI / 3.2) * 6.5, Math.sin(Math.PI / 3.2) * 6.5);
        dishGroup.add(horn);

        holder.add(dishGroup);
        rotatingObjects.push({ obj: dishGroup, speed: 0.3 });

        dockY = 14;
        labelY = 26;
        break;
      }

      default: {
        const accent =
          n.kind === 'integration-mail'
            ? 0x38bdf8
            : n.kind === 'integration-cal'
              ? 0x10f98c
              : 0xc084fc;
        const pavilion = new THREE.Mesh(
          new THREE.CylinderGeometry(6.8, 8.6, 15, 6),
          new THREE.MeshStandardMaterial({ color: 0x162238, map: glassTex ?? undefined, roughness: 0.18, metalness: 0.82 }),
        );
        pavilion.position.y = 9.3;
        pavilion.castShadow = true;
        holder.add(pavilion);

        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(7.2, 7.2, 0.65, 6),
          new THREE.MeshBasicMaterial({ color: accent }),
        );
        collar.position.y = 16.6;
        holder.add(collar);

        const orb = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.28, 8, 28), new THREE.MeshBasicMaterial({ color: accent }));
        orb.rotation.x = Math.PI / 3;
        orb.position.y = 20.5;
        holder.add(orb);
        rotatingObjects.push({ obj: orb, speed: 0.7 });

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
    const sprite = createFloatingLabel(shortLabel, labelColor, 0.65);
    if (sprite) {
      sprite.position.set(0, labelY, 0);
      holder.add(sprite);
    }

    group.add(holder);
  }

  function update(elapsed: number, busyNodeIds: Set<string>) {
    for (const r of rotatingObjects) {
      r.obj.rotation.y = elapsed * r.speed;
    }
    for (const fn of scannerUpdates) fn(elapsed);

    for (const [id, entry] of activeHalos.entries()) {
      const busy = busyNodeIds.has(id);
      const pulse = busy ? 0.8 + 0.25 * Math.sin(elapsed * 6) : 0.48;
      (entry.mesh.material as THREE.MeshBasicMaterial).opacity = pulse;
      const scale = busy ? 1.06 + 0.04 * Math.sin(elapsed * 6) : 1.0;
      entry.mesh.scale.set(scale, scale, 1);
    }
  }

  return { group, nodeCoords, update };
}

/** Build the 9 East Waterfront Provider Guild Towers + Curved Illuminated Waterfront Boardwalk */
export function createProviderGuilds(guilds: ProviderGuildDef[]): {
  group: THREE.Group;
  guildCoords: Map<string, [number, number, number]>;
} {
  const group = new THREE.Group();
  group.name = 'providerGuilds';
  const guildCoords = new Map<string, [number, number, number]>();
  const glassTex = createGlassTexture();
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x0e172a, roughness: 0.26, metalness: 0.85 });

  // Continuous curved elevated boardwalk uniting all 9 waterfront guilds
  if (guilds.length >= 2) {
    const boardwalkCurve = new THREE.CatmullRomCurve3(
      guilds.map((g) => new THREE.Vector3(g.x, 1.4, g.z)),
      false,
    );
    const deckTube = new THREE.Mesh(
      new THREE.TubeGeometry(boardwalkCurve, 96, 3.8, 6, false),
      new THREE.MeshStandardMaterial({ color: 0x0b1326, roughness: 0.3, metalness: 0.8 }),
    );
    deckTube.scale.y = 0.25;
    group.add(deckTube);

    const railEdge = new THREE.Mesh(
      new THREE.TubeGeometry(boardwalkCurve, 96, 0.25, 6, false),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 }),
    );
    railEdge.position.y = 1.1;
    group.add(railEdge);
  }

  for (const g of guilds) {
    const holder = new THREE.Group();
    holder.position.set(g.x, 0, g.z);
    holder.userData = { guildId: g.id, label: g.name };

    const accentNum = Number.parseInt(g.accentHex.slice(1), 16);
    const hasHired = g.hiredRoles.length > 0;
    const height = Math.max(28, Math.min(68, 25 + Math.sqrt(Math.max(1, g.models.length)) * 4.6));

    // 2-tier waterfront octagonal pier podium
    const podium1 = new THREE.Mesh(new THREE.CylinderGeometry(16, 18, 2.2, 8), darkMetal);
    podium1.position.y = 1.1;
    holder.add(podium1);

    const podium2 = new THREE.Mesh(new THREE.CylinderGeometry(12.5, 13.8, 2.2, 8), darkMetal);
    podium2.position.y = 3.3;
    holder.add(podium2);

    // Sculpted curtainwall lower + tapered upper glass shafts
    const shaftH = height * 0.72;
    const shaft = new THREE.Mesh(
      new THREE.BoxGeometry(14, shaftH, 14),
      new THREE.MeshStandardMaterial({
        color: accentNum,
        map: glassTex ?? undefined,
        roughness: 0.14,
        metalness: 0.88,
      }),
    );
    shaft.position.y = 4.4 + shaftH / 2;
    shaft.castShadow = true;
    holder.add(shaft);

    // Horizontal recessed sky-garden light bands along facade
    const bandMat = new THREE.MeshBasicMaterial({ color: hasHired ? 0x10f98c : accentNum });
    for (const frac of [0.33, 0.66, 1.0]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.55, 14.6), bandMat);
      band.position.y = 4.4 + shaftH * frac;
      holder.add(band);
    }

    // Glowing vertical corner exoskeleton fins
    const finGeo = new THREE.BoxGeometry(0.55, shaftH + 4, 0.55);
    for (const [fx, fz] of [[-7.2, -7.2], [7.2, -7.2], [-7.2, 7.2], [7.2, 7.2]]) {
      const fin = new THREE.Mesh(finGeo, bandMat);
      fin.position.set(fx, 4.4 + shaftH / 2, fz);
      holder.add(fin);
    }

    // Offset upper penthouse spire + rooftop helipad crown mast
    const crownH = height * 0.34;
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, crownH, 9.6),
      new THREE.MeshStandardMaterial({ color: accentNum, map: glassTex ?? undefined, roughness: 0.16, metalness: 0.88 }),
    );
    crown.position.y = 4.4 + shaftH + crownH / 2;
    crown.rotation.y = Math.PI / 8;
    holder.add(crown);

    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.45, 9, 8), bandMat);
    mast.position.y = 4.4 + shaftH + crownH + 4.5;
    holder.add(mast);

    const halo = new THREE.Mesh(
      new THREE.RingGeometry(17.5, 18.8, 36),
      new THREE.MeshBasicMaterial({
        color: hasHired ? 0x10f98c : accentNum,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: hasHired ? 0.85 : 0.35,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.45;
    holder.add(halo);

    guildCoords.set(g.id, [g.x, height * 0.6, g.z]);

    const badgeText = hasHired ? `${g.name} · ${g.models.length} ★` : `${g.name} · ${g.models.length}`;
    const label = createFloatingLabel(badgeText, hasHired ? '#10f98c' : g.accentHex, 0.74);
    if (label) {
      label.position.set(0, 4.4 + shaftH + crownH + 13, 0);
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

/**
 * Dynamic Backlog Queue Bays — only renders Ready/Review/Failed pads when tasks actually exist there!
 * When all work is completed, renders ONLY the sleek Completed Tasks Vault cleanly (no fake empty pads).
 */
export function createBacklogWarehouse(racks: RackSummaryInput): THREE.Group {
  const group = new THREE.Group();
  group.name = 'backlogWarehouse';

  const specs: Array<{ id: string; label: string; count: number; color: number; hex: string; x: number; z: number }> = [];
  if (racks.readyCount > 0) {
    specs.push({ id: 'rack-ready', label: `READY (${racks.readyCount})`, count: racks.readyCount, color: 0x38bdf8, hex: '#38bdf8', x: -48, z: 76 });
  }
  if (racks.reviewCount > 0) {
    specs.push({ id: 'rack-review', label: `REVIEW (${racks.reviewCount})`, count: racks.reviewCount, color: 0xf59e0b, hex: '#f59e0b', x: -16, z: 76 });
  }
  if (racks.doneCount > 0) {
    specs.push({ id: 'rack-done', label: `COMPLETED (${racks.doneCount})`, count: racks.doneCount, color: 0x10f98c, hex: '#10f98c', x: 16, z: 76 });
  }
  if (racks.failedCount > 0) {
    specs.push({ id: 'rack-failed', label: `FAILED (${racks.failedCount})`, count: racks.failedCount, color: 0xf43f5e, hex: '#f43f5e', x: 48, z: 76 });
  }

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x121c30, roughness: 0.28, metalness: 0.85 });

  for (const s of specs) {
    const holder = new THREE.Group();
    holder.position.set(s.x, 0, s.z);
    holder.userData = { nodeId: 'memory-vault', label: s.label };

    const pad = new THREE.Mesh(new THREE.BoxGeometry(22, 0.9, 13), steelMat);
    pad.position.y = 0.45;
    pad.receiveShadow = true;
    holder.add(pad);

    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(22.4, 0.3, 13.4),
      new THREE.MeshBasicMaterial({ color: s.color, transparent: true, opacity: 0.85 }),
    );
    edge.position.y = 0.95;
    holder.add(edge);

    const visibleCrates = Math.min(8, s.count);
    const crateMat = new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.22, metalness: 0.65 });
    for (let i = 0; i < visibleCrates; i++) {
      const col = i % 4;
      const layer = Math.floor(i / 4);
      const crate = new THREE.Mesh(new THREE.BoxGeometry(4.0, 3.0, 4.0), crateMat);
      crate.position.set(-6.8 + col * 4.5, 2.5 + layer * 3.3, 0);
      crate.castShadow = true;
      holder.add(crate);
    }

    const label = createFloatingLabel(s.label, s.hex, 0.54);
    if (label) {
      label.position.set(0, 12.0, 0);
      holder.add(label);
    }

    group.add(holder);
  }

  return group;
}
