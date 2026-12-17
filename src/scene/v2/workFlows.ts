/**
 * Parallel Worker Tracks & deck.gl TripsLayer-style GLSL Shaders (Modelopolis V4):
 * - Renders Track 1..N (maxParallelWorkers) physically inside Saeyon Foundry.
 * - Idle tracks sit completely quiet & docked (zero phantom looping).
 * - Only when live tasks / Planner backlog setup / scheduled triggers / explicit Replay run,
 *   that track activates: TripsLayer shader trail pulses + cargo shuttle glides cleanly through
 *   Planner -> Track Bay -> Hired Provider Guild -> PRReviewer Gate -> Done Vault.
 */
import * as THREE from 'three';
import type { TrainSchedule } from '../../engine/trainScheduler';
import type { HiredModelAssignment } from '../../engine/systemMap';
import {
  evaluateWorkState,
  type BacklogTelemetry,
  type WorkSnapshot,
} from '../../engine/workEngine';
import { createFloatingLabel } from '../buildings';

interface TrackLaneVisual {
  trackIndex: number;
  baseRail: THREE.Mesh;
  tripShaderMat: THREE.ShaderMaterial;
  tripMesh: THREE.Mesh;
  modelBeamMat: THREE.ShaderMaterial | null;
  modelBeamMesh: THREE.Mesh | null;
  activeGuildId: string;
  curve: THREE.CatmullRomCurve3;
  shuttle: THREE.Group;
  statusLight: THREE.Mesh;
  badgeSprite: THREE.Sprite | null;
  lastBadgeText: string;
  bayPos: [number, number, number];
}

export interface ParallelTracksScene {
  group: THREE.Group;
  update: (
    deltaSeconds: number,
    elapsed: number,
    clockMinutes: number,
    weekday: number,
    simulateReplay: boolean,
  ) => WorkSnapshot;
  getPickTargets: () => THREE.Object3D[];
}

/** deck.gl TripsLayer-inspired tapering luminous GLSL trail shader along TubeGeometry UV.x */
function createTripTrailMaterial(colorHex: number, trailLength = 0.24): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uHead: { value: 0 },
      uTrailLen: { value: trailLength },
      uActive: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uHead;
      uniform float uTrailLen;
      uniform float uActive;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        if (uActive < 0.01) discard;
        float dist = fract(uHead - vUv.x);
        float alpha = (1.0 - smoothstep(0.0, uTrailLen, dist)) * step(dist, uTrailLen);
        float intensity = pow(alpha, 1.4) * 1.45 * uActive;
        if (intensity < 0.02) discard;
        gl_FragColor = vec4(uColor * (1.0 + intensity * 0.5), intensity);
      }
    `,
  });
}

function createShuttlePod(trackIndex: number): { shuttle: THREE.Group; statusLight: THREE.Mesh } {
  const shuttle = new THREE.Group();
  shuttle.userData = { workJobId: `track-${trackIndex}`, label: `Track ${trackIndex + 1}` };

  // Beveled futuristic cargo chassis
  const hull = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.5, 5.4),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.22, metalness: 0.85 }),
  );
  hull.userData = { workJobId: `track-${trackIndex}`, label: `Track ${trackIndex + 1}` };
  shuttle.add(hull);

  // Glowing top status strip (dormant dark slate when idle, bright HDR color when running)
  const statusLight = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.45, 4.4),
    new THREE.MeshBasicMaterial({ color: 0x334155 }),
  );
  statusLight.position.y = 0.95;
  statusLight.userData = { workJobId: `track-${trackIndex}`, label: `Track ${trackIndex + 1}` };
  shuttle.add(statusLight);

  return { shuttle, statusLight };
}

export function createParallelTracksScene(
  schedules: TrainSchedule[],
  assignments: HiredModelAssignment[],
  backlog: BacklogTelemetry,
  nodeCoords: Map<string, [number, number, number]>,
  guildCoords: Map<string, [number, number, number]>,
): ParallelTracksScene {
  const group = new THREE.Group();
  group.name = 'parallelTracks';

  const maxTracks = Math.max(1, Math.min(8, backlog.maxParallelWorkers || 3));
  const lanes: TrackLaneVisual[] = [];
  const pickTargets: THREE.Object3D[] = [];

  // Shared planner intake rail (lights up ONLY when plannerActive === true)
  const spirePos = nodeCoords.get('command-spire') ?? [0, 18, 0];
  const plannerPos = nodeCoords.get('planner-dome') ?? [-36, 14, -34];
  const readyRackPos: [number, number, number] = [-54, 4, 76];

  const plannerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(...spirePos),
    new THREE.Vector3(-18, 22, -18),
    new THREE.Vector3(...plannerPos),
    new THREE.Vector3(-48, 12, 22),
    new THREE.Vector3(...readyRackPos),
  ]);
  const plannerBaseRail = new THREE.Mesh(
    new THREE.TubeGeometry(plannerCurve, 80, 0.18, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.8 }),
  );
  group.add(plannerBaseRail);

  const plannerTripMat = createTripTrailMaterial(0xa5b4fc, 0.3);
  const plannerTripMesh = new THREE.Mesh(
    new THREE.TubeGeometry(plannerCurve, 96, 0.35, 8, false),
    plannerTripMat,
  );
  group.add(plannerTripMesh);

  // Build N physical Parallel Execution Track Rails inside Citadel / Warehouse corridor
  const baseSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.82 });

  for (let i = 0; i < maxTracks; i++) {
    const zOffset = -14 + i * 14; // Clean parallel spacing side-by-side
    const y = 7 + i * 0.4;
    const pts = [
      new THREE.Vector3(-54, y, 66),          // Ready Staging Rack entry
      new THREE.Vector3(-36, y + 1, zOffset), // Worker Track entry gantry
      new THREE.Vector3(0, y + 1, zOffset),   // Parallel Worker Foundry bay
      new THREE.Vector3(52, y + 1, zOffset),  // Output handoff
      new THREE.Vector3(-88, y + 2, 0),       // PRReviewer Gate
      new THREE.Vector3(18, 4.5, 76),         // Done Vault landing
    ];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.35);

    // Physical steel rail bed (always visible so user can count parallel tracks even when idle!)
    const baseRail = new THREE.Mesh(new THREE.TubeGeometry(curve, 110, 0.24, 6, false), baseSteelMat);
    group.add(baseRail);

    // Gantry Track Number Marker staggered cleanly off-axis from Command Spire
    const bayPos: [number, number, number] = [18 + i * 16, y + 1, zOffset];
    const archMarker = createFloatingLabel(`TRACK ${i + 1} · STANDBY`, '#64748b', 0.44);
    if (archMarker) {
      archMarker.position.set(bayPos[0], bayPos[1] + 6.5, bayPos[2]);
      group.add(archMarker);
    }

    // TripsLayer glow trail shader tube (hidden/dormant unless this track is active)
    const tripShaderMat = createTripTrailMaterial(0x38bdf8, 0.24);
    const tripMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 128, 0.46, 8, false), tripShaderMat);
    group.add(tripMesh);

    const { shuttle, statusLight } = createShuttlePod(i);
    const parkPt = curve.getPointAt(0.32); // Parked inside track bay when idle
    shuttle.position.copy(parkPt);
    group.add(shuttle);
    pickTargets.push(shuttle);

    lanes.push({
      trackIndex: i,
      baseRail,
      tripShaderMat,
      tripMesh,
      modelBeamMat: null,
      modelBeamMesh: null,
      activeGuildId: '',
      curve,
      shuttle,
      statusLight,
      badgeSprite: archMarker,
      lastBadgeText: `TRACK ${i + 1} · STANDBY`,
      bayPos,
    });
  }

  let replayAccum = 0;
  const smoothPos = new THREE.Vector3();
  const smoothLook = new THREE.Vector3();

  function update(
    deltaSeconds: number,
    elapsed: number,
    clockMinutes: number,
    weekday: number,
    simulateReplay: boolean,
  ): WorkSnapshot {
    if (simulateReplay || (backlog.queues.in_progress?.length ?? 0) > 0 || backlog.plannerActive) {
      replayAccum += deltaSeconds * 0.095;
    }

    const snap = evaluateWorkState({
      clockMinutes,
      weekday,
      schedules,
      assignments,
      backlog,
      simulateReplay,
      replayPhase: replayAccum,
    });

    // 1. Update Planner Backlog Staging Rail (ONLY lit when Planner is actively queuing!)
    plannerTripMat.uniforms.uActive.value = snap.plannerActive ? 1.0 : 0.0;
    plannerTripMat.uniforms.uHead.value = (elapsed * 0.35) % 1;

    // 2. Update each Parallel Track 1..N independently
    for (const lane of lanes) {
      const trackState = snap.tracks[lane.trackIndex];
      const job = trackState?.job ?? null;

      if (!job) {
        // STRICT IDLE: Turn off TripsLayer shader, park shuttle gently inside its bay, set slate status
        lane.tripShaderMat.uniforms.uActive.value = 0.0;
        if (lane.modelBeamMat) lane.modelBeamMat.uniforms.uActive.value = 0.0;
        (lane.statusLight.material as THREE.MeshBasicMaterial).color.setHex(0x334155);

        const parkPt = lane.curve.getPointAt(0.32);
        const parkLook = lane.curve.getPointAt(0.34);
        const damp = 1 - Math.exp(-6 * deltaSeconds);
        lane.shuttle.position.lerp(parkPt, damp);
        lane.shuttle.lookAt(parkLook);
        lane.shuttle.userData = { workJobId: '', label: `Track ${lane.trackIndex + 1} (Standby)` };

        const standbyLabel = `TRACK ${lane.trackIndex + 1} · STANDBY`;
        if (lane.badgeSprite && lane.lastBadgeText !== standbyLabel) {
          lane.lastBadgeText = standbyLabel;
          const nextSprite = createFloatingLabel(standbyLabel, '#64748b', 0.44);
          if (nextSprite) {
            lane.badgeSprite.material.map?.dispose();
            lane.badgeSprite.material.map = nextSprite.material.map;
            lane.badgeSprite.material.needsUpdate = true;
          }
        }
        continue;
      }

      // ACTIVE TRACK: Illuminate TripsLayer trail + animate shuttle + shoot pulse to hired Provider Guild
      const colorHex =
        job.roleTier === 'complex'
          ? 0xf59e0b
          : job.roleTier === 'standard'
            ? 0x38bdf8
            : job.roleTier === 'planner'
              ? 0x818cf8
              : 0x10f98c;
      const cssHex = `#${colorHex.toString(16).padStart(6, '0')}`;

      lane.tripShaderMat.uniforms.uActive.value = 1.0;
      lane.tripShaderMat.uniforms.uColor.value.setHex(colorHex);
      lane.tripShaderMat.uniforms.uHead.value = job.progress;
      (lane.statusLight.material as THREE.MeshBasicMaterial).color.setHex(colorHex);

      // Update shuttle smoothly along curved track spline
      const clampedT = Math.min(0.98, Math.max(0.02, job.progress));
      lane.curve.getPointAt(clampedT, smoothPos);
      lane.curve.getPointAt(Math.min(0.995, clampedT + 0.015), smoothLook);
      const damp = 1 - Math.exp(-10 * deltaSeconds);
      lane.shuttle.position.lerp(smoothPos, damp);
      lane.shuttle.lookAt(smoothLook);
      lane.shuttle.userData = { workJobId: job.id, label: job.title };

      // Connect active track directly to the Hired Provider Guild tower handling this job's LLM call
      if (lane.activeGuildId !== job.guildId) {
        if (lane.modelBeamMesh) {
          group.remove(lane.modelBeamMesh);
          lane.modelBeamMesh.geometry.dispose();
        }
        const gPos = guildCoords.get(job.guildId) ?? [245, 22, 0];
        const start = new THREE.Vector3(...lane.bayPos);
        const end = new THREE.Vector3(...gPos);
        const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
        mid.y += 22;
        const mCurve = new THREE.CatmullRomCurve3([start, mid, end]);
        const mMat = createTripTrailMaterial(0xfacc15, 0.32);
        const mMesh = new THREE.Mesh(new THREE.TubeGeometry(mCurve, 64, 0.28, 6, false), mMat);
        group.add(mMesh);
        lane.modelBeamMesh = mMesh;
        lane.modelBeamMat = mMat;
        lane.activeGuildId = job.guildId;
      }

      if (lane.modelBeamMat) {
        lane.modelBeamMat.uniforms.uActive.value = 1.0;
        lane.modelBeamMat.uniforms.uHead.value = (elapsed * 0.55) % 1;
      }

      // Refresh track label cleanly only when job/model changes
      const shortModel = job.hiredModelId.split('/')[1] ?? job.hiredModelId;
      const activeText = `T${lane.trackIndex + 1}: ${job.roleLabel.replace(' Worker', '')} · ${shortModel}`;
      if (lane.badgeSprite && lane.lastBadgeText !== activeText) {
        lane.lastBadgeText = activeText;
        const nextSprite = createFloatingLabel(activeText, cssHex, 0.48);
        if (nextSprite) {
          lane.badgeSprite.material.map?.dispose();
          lane.badgeSprite.material.map = nextSprite.material.map;
          lane.badgeSprite.material.needsUpdate = true;
        }
      }
    }

    return snap;
  }

  return {
    group,
    update,
    getPickTargets: () => pickTargets,
  };
}
