/**
 * SystemCityScene — Three.js V2 canvas rendering Saeyon Operations HQ,
 * Integration Docks, Repo Shipyards, Utility Grid, Provider Guilds, and articulated trains.
 */
import { useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SystemWorldLayout } from '../engine/systemMap';
import {
  createSystemGround,
  createSystemNodes,
  createProviderGuilds,
  createHiringCables,
} from './v2/architecture';
import { createSystemTransit } from './v2/rails';
import { getISTHour, getISTLightColor } from './colors';
import type { CameraPreset } from './cameras';
import { getCameraPreset, applyTrainCam } from './cameras';
import { pickScene } from './raycaster';
import type { PickResult } from './raycaster';

interface Props {
  world: SystemWorldLayout;
  cameraPreset: CameraPreset;
  clockMinutes: number;
  playing: boolean;
  onPick?: (result: PickResult) => void;
}

export default function SystemCityScene({ world, cameraPreset, clockMinutes, playing, onPick }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const cityGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const rafRef = useRef<number>(0);

  const pickTargetsRef = useRef<THREE.Object3D[]>([]);
  const archUpdateRef = useRef<((elapsed: number) => void) | null>(null);
  const cableUpdateRef = useRef<((elapsed: number) => void) | null>(null);
  const transitUpdateRef = useRef<((elapsed: number, clockMinutes: number, playing: boolean) => void) | null>(null);
  const leadPoseRef = useRef<(() => { position: THREE.Vector3; direction: THREE.Vector3 } | null) | null>(null);

  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);

  const clockRef = useRef(clockMinutes);
  clockRef.current = clockMinutes;
  const playingRef = useRef(playing);
  playingRef.current = playing;

  const trainCamActiveRef = useRef(cameraPreset === 'train-cam');
  const transitionRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  } | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth || window.innerWidth, mount.clientHeight || window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const theme = getISTLightColor(getISTHour());
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(theme.sky);
    scene.fog = new THREE.FogExp2(theme.fog, 0.00055);

    const aspect = (mount.clientWidth || window.innerWidth) / Math.max(1, mount.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(48, aspect, 0.5, 2200);
    const initial = getCameraPreset(cameraPreset);
    camera.position.copy(initial.position);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initial.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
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

    const ambientLight = new THREE.AmbientLight(theme.ambient, theme.intensity * 0.78);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const hemiLight = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, 0.9);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const dirLight = new THREE.DirectionalLight(theme.directional, theme.intensity);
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

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-220, 140, -200);
    scene.add(rimLight);

    scene.add(createSystemGround());
    const cityGroup = new THREE.Group();
    cityGroup.name = 'systemCity';
    scene.add(cityGroup);
    cityGroupRef.current = cityGroup;

    const onResize = () => {
      if (!mount || !rendererRef.current || !cameraRef.current) return;
      const w = mount.clientWidth || window.innerWidth;
      const h = mount.clientHeight || window.innerHeight;
      rendererRef.current.setSize(w, h);
      cameraRef.current.aspect = w / Math.max(1, h);
      cameraRef.current.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    let last = performance.now();
    let elapsed = 0;

    const animate = () => {
      rafRef.current = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min((now - last) / 1000, 0.1);
      last = now;
      elapsed += delta;

      const cm = clockRef.current;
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
        ambientLightRef.current.intensity = cfg.intensity * 0.78;
      }
      if (hemiLightRef.current) {
        hemiLightRef.current.color.setHex(cfg.hemiSky);
        hemiLightRef.current.groundColor.setHex(cfg.hemiGround);
      }
      if (dirLightRef.current) {
        dirLightRef.current.color.setHex(cfg.directional);
        dirLightRef.current.intensity = cfg.intensity;
      }

      archUpdateRef.current?.(elapsed);
      cableUpdateRef.current?.(elapsed);
      transitUpdateRef.current?.(elapsed, cm, playingRef.current);

      if (trainCamActiveRef.current) {
        const pose = leadPoseRef.current?.();
        if (pose) {
          applyTrainCam(camera, pose.position, pose.direction);
          controls.target.copy(pose.position);
        }
      } else if (transitionRef.current?.active) {
        camera.position.lerp(transitionRef.current.targetPos, 0.1);
        controls.target.lerp(transitionRef.current.targetLook, 0.1);
        if (
          camera.position.distanceTo(transitionRef.current.targetPos) < 0.8 &&
          controls.target.distanceTo(transitionRef.current.targetLook) < 0.8
        ) {
          transitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', cancelTransition);
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
      scene.clear();
      cityGroupRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
    };
    // Mount once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Populate / rebuild System World whenever live data refreshes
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

    const guildsGroup = createProviderGuilds(world.guilds);
    cityGroup.add(guildsGroup);
    pickTargetsRef.current.push(...guildsGroup.children);

    const cables = createHiringCables(world.hiringCables);
    cityGroup.add(cables.group);
    cableUpdateRef.current = cables.update;

    const transit = createSystemTransit(world.routes);
    cityGroup.add(transit.group);
    transitUpdateRef.current = transit.update;
    leadPoseRef.current = transit.getLeadTrainPose;
    pickTargetsRef.current.push(...transit.getTrainPickTargets());
  }, [world]);

  useEffect(() => {
    trainCamActiveRef.current = cameraPreset === 'train-cam';
    if (cameraPreset === 'train-cam') {
      transitionRef.current = null;
      return;
    }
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

    const result = pickScene(
      e.nativeEvent,
      rendererRef.current.domElement,
      cameraRef.current,
      pickTargetsRef.current,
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
