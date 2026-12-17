/**
 * SystemCityScene V4 — RoomEnvironment PBR + Calibrated UnrealBloomPass +
 * Precision Parallel Worker Tracks + Warehouse Racks + deck.gl TripsLayer Shaders.
 */
import { useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { SystemWorldLayout, HiredModelAssignment } from '../engine/systemMap';
import type { TrainSchedule } from '../engine/trainScheduler';
import type { BacklogTelemetry, WorkSnapshot } from '../engine/workEngine';
import {
  createSystemGround,
  createSystemNodes,
  createProviderGuilds,
  createHiringCables,
  createBacklogWarehouse,
} from './v2/architecture';
import { createParallelTracksScene } from './v2/workFlows';
import { getISTHour, getISTLightColor } from './colors';
import type { CameraPreset } from './cameras';
import { getCameraPreset } from './cameras';
import { pickScene } from './raycaster';
import type { PickResult } from './raycaster';

interface Props {
  world: SystemWorldLayout;
  schedules: TrainSchedule[];
  assignments: HiredModelAssignment[];
  backlog: BacklogTelemetry;
  cameraPreset: CameraPreset;
  clockMinutes: number;
  weekday: number;
  simulateReplay: boolean;
  onPick?: (result: PickResult) => void;
  onWorkSnapshot?: (snap: WorkSnapshot) => void;
}

export default function SystemCityScene({
  world,
  schedules,
  assignments,
  backlog,
  cameraPreset,
  clockMinutes,
  weekday,
  simulateReplay,
  onPick,
  onWorkSnapshot,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const cityGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const composerRef = useRef<EffectComposer | null>(null);
  const rafRef = useRef<number>(0);

  const pickTargetsRef = useRef<THREE.Object3D[]>([]);
  const groundUpdateRef = useRef<((elapsed: number, activeHour: number) => void) | null>(null);
  const archUpdateRef = useRef<((elapsed: number, busyIds: Set<string>) => void) | null>(null);
  const tracksUpdateRef = useRef<
    ((
      deltaSeconds: number,
      elapsed: number,
      clockMinutes: number,
      weekday: number,
      simulateReplay: boolean,
    ) => WorkSnapshot) | null
  >(null);
  const trackPickTargetsRef = useRef<(() => THREE.Object3D[]) | null>(null);

  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);

  const clockRef = useRef(clockMinutes);
  clockRef.current = clockMinutes;
  const weekdayRef = useRef(weekday);
  weekdayRef.current = weekday;
  const replayRef = useRef(simulateReplay);
  replayRef.current = simulateReplay;

  const workSnapRef = useRef(onWorkSnapshot);
  workSnapRef.current = onWorkSnapshot;

  const transitionRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  } | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const w = mount.clientWidth || window.innerWidth;
    const h = mount.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const theme = getISTLightColor(getISTHour());
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.sky);
    scene.fog = new THREE.FogExp2(theme.fog, 0.00048);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, w / Math.max(1, h), 0.5, 2200);
    const initial = getCameraPreset(cameraPreset);
    camera.position.copy(initial.position);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initial.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.055;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minDistance = 24;
    controls.maxDistance = 850;
    controls.rotateSpeed = 0.75;
    controls.zoomSpeed = 0.95;
    controls.panSpeed = 0.85;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.update();
    controlsRef.current = controls;

    const cancelTransition = () => {
      transitionRef.current = null;
    };
    controls.addEventListener('start', cancelTransition);

    const ambientLight = new THREE.AmbientLight(theme.ambient, theme.intensity * 0.52);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const hemiLight = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 0.82);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const dirLight = new THREE.DirectionalLight(theme.directional, theme.intensity * 1.08);
    dirLight.position.set(160, 260, 140);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 20;
    dirLight.shadow.camera.far = 950;
    dirLight.shadow.camera.left = -450;
    dirLight.shadow.camera.right = 450;
    dirLight.shadow.camera.top = 450;
    dirLight.shadow.camera.bottom = -450;
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.6);
    rimLight.position.set(-220, 140, -200);
    scene.add(rimLight);

    const groundEnv = createSystemGround();
    scene.add(groundEnv.group);
    groundUpdateRef.current = groundEnv.update;
    const cityGroup = new THREE.Group();
    cityGroup.name = 'systemCity';
    scene.add(cityGroup);
    cityGroupRef.current = cityGroup;

    // Calibrated UnrealBloomPass for clean HDR glow on neon fins, laser curtains, and active Trails
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.44, 0.36, 0.72);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    composerRef.current = composer;

    const onResize = () => {
      if (!mount || !rendererRef.current || !cameraRef.current || !composerRef.current) return;
      const nw = mount.clientWidth || window.innerWidth;
      const nh = mount.clientHeight || window.innerHeight;
      rendererRef.current.setSize(nw, nh);
      composerRef.current.setSize(nw, nh);
      cameraRef.current.aspect = nw / Math.max(1, nh);
      cameraRef.current.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    let last = performance.now();
    let elapsed = 0;
    let lastReportTime = -1;

    const animate = () => {
      rafRef.current = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min((now - last) / 1000, 0.1);
      last = now;
      elapsed += delta;

      const cm = clockRef.current;
      const wd = weekdayRef.current;
      const activeHour = Math.floor(cm / 60) % 24;
      const cfg = getISTLightColor(activeHour);

      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(new THREE.Color(cfg.sky), 0.05);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(new THREE.Color(cfg.fog), 0.05);
      }
      if (ambientLightRef.current) {
        ambientLightRef.current.color.setHex(cfg.ambient);
        ambientLightRef.current.intensity = cfg.intensity * 0.52;
      }
      if (hemiLightRef.current) {
        hemiLightRef.current.color.setHex(cfg.hemiSky);
        hemiLightRef.current.groundColor.setHex(cfg.hemiGround);
      }
      if (dirLightRef.current) {
        dirLightRef.current.color.setHex(cfg.directional);
        dirLightRef.current.intensity = cfg.intensity * 1.08;
      }

      groundUpdateRef.current?.(elapsed, activeHour);

      const workSnap = tracksUpdateRef.current?.(delta, elapsed, cm, wd, replayRef.current);
      const busyIds = new Set<string>();
      if (workSnap) {
        if (workSnap.plannerActive) busyIds.add('planner-dome');
        for (const j of workSnap.activeJobs) {
          busyIds.add(j.guildId);
          if (j.roleTier === 'routine') busyIds.add('bay-routine');
          if (j.roleTier === 'standard') busyIds.add('bay-standard');
          if (j.roleTier === 'complex') busyIds.add('bay-complex');
        }
        if (elapsed - lastReportTime > 0.35 || lastReportTime < 0) {
          lastReportTime = elapsed;
          workSnapRef.current?.(workSnap);
        }
      }
      archUpdateRef.current?.(elapsed, busyIds);

      // Frame-rate-independent smooth exponential damping for camera preset glides
      if (transitionRef.current?.active) {
        const damp = 1 - Math.exp(-5.5 * delta);
        camera.position.lerp(transitionRef.current.targetPos, damp);
        controls.target.lerp(transitionRef.current.targetLook, damp);
        if (
          camera.position.distanceTo(transitionRef.current.targetPos) < 0.6 &&
          controls.target.distanceTo(transitionRef.current.targetLook) < 0.6
        ) {
          transitionRef.current.active = false;
        }
      }

      controls.update();
      composer.render();
    };
    animate();

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', cancelTransition);
      controls.dispose();
      composer.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      scene.clear();
      cityGroupRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
      composerRef.current = null;
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const cityGroup = cityGroupRef.current;
    if (!cityGroup) return;

    while (cityGroup.children.length > 0) {
      cityGroup.remove(cityGroup.children[0]);
    }
    pickTargetsRef.current = [];

    const arch = createSystemNodes(world.nodes);
    cityGroup.add(arch.group);
    archUpdateRef.current = arch.update;
    pickTargetsRef.current.push(...arch.group.children);

    const warehouse = createBacklogWarehouse({
      readyCount: backlog.queues.ready.length,
      reviewCount: backlog.queues.needs_review.length,
      doneCount: backlog.queues.done.length,
      failedCount: backlog.queues.failed.length,
    });
    cityGroup.add(warehouse);
    pickTargetsRef.current.push(...warehouse.children);

    const guilds = createProviderGuilds(world.guilds);
    cityGroup.add(guilds.group);
    pickTargetsRef.current.push(...guilds.group.children);

    cityGroup.add(createHiringCables(world.hiringCables));

    const tracks = createParallelTracksScene(schedules, assignments, backlog, arch.nodeCoords, guilds.guildCoords);
    cityGroup.add(tracks.group);
    tracksUpdateRef.current = tracks.update;
    trackPickTargetsRef.current = tracks.getPickTargets;
  }, [world, schedules, assignments, backlog]);

  useEffect(() => {
    const { position, target } = getCameraPreset(cameraPreset);
    transitionRef.current = { active: true, targetPos: position, targetLook: target };
  }, [cameraPreset]);

  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const down = pointerDownPosRef.current;
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    if (!rendererRef.current || !cameraRef.current) return;

    const targets = [
      ...(trackPickTargetsRef.current?.() ?? []),
      ...pickTargetsRef.current,
    ];
    const result = pickScene(
      e.nativeEvent,
      rendererRef.current.domElement,
      cameraRef.current,
      targets,
    );
    if (result.kind !== 'none') {
      onPickRef.current?.(result);
    }
  }, []);

  return (
    <div
      className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
      ref={mountRef}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    />
  );
}
