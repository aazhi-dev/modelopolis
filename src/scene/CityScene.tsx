/**
 * CityScene — main Three.js canvas component with OrbitControls, dynamic IST lighting,
 * procedural facade towers, elevated monorail network, and InstancedMesh picking.
 */
import { useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { OpenRouterCatalogModel } from '../engine/openrouter';
import type { CityLayout } from '../engine/cityLayout';
import { buildCityLayout } from '../engine/cityLayout';
import {
  createBuildingInstances,
  createRoofProps,
  createSkybridges,
  createDistrictPadsAndLabels,
  createCFHarborMeshes,
  createAWSDistrictMeshes,
  createGround,
} from './buildings';
import { createTrainScene, createCollisionBeacons, createRailTracks, createStationHubs } from './trains';
import type { BeaconDef } from './trains';
import { getISTHour, getISTLightColor } from './colors';
import type { CameraPreset } from './cameras';
import { getCameraPreset, applyTrainCam } from './cameras';
import { pickScene } from './raycaster';
import type { PickResult } from './raycaster';

interface CitySceneProps {
  models: OpenRouterCatalogModel[];
  cameraPreset?: CameraPreset;
  clockMinutes?: number; // 0–1439 IST
  onPick?: (result: PickResult) => void;
}

const SAMPLE_BEACONS: BeaconDef[] = [
  { id: 'b1', x: 0, z: 0, kind: 'red' },
  { id: 'b2', x: 50, z: 30, kind: 'amber' },
  { id: 'b3', x: -60, z: -20, kind: 'amber' },
];

export default function CityScene({ models, cameraPreset = 'overview', clockMinutes, onPick }: CitySceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cityGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const rafRef = useRef<number>(0);

  const layoutRef = useRef<CityLayout | null>(null);
  const modelsRef = useRef<OpenRouterCatalogModel[]>(models);
  modelsRef.current = models;

  const trainUpdateRef = useRef<((dt: number, clock: number) => void) | null>(null);
  const beaconUpdateRef = useRef<((t: number) => void) | null>(null);
  const trainMeshesRef = useRef<THREE.Mesh[]>([]);
  const pickTargetsRef = useRef<THREE.Object3D[]>([]);

  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);

  const clockRef = useRef<number | undefined>(clockMinutes);
  const trainCamActiveRef = useRef(cameraPreset === 'train-cam');
  const transitionRef = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    targetLook: THREE.Vector3;
  } | null>(null);

  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

  // Initialize WebGL renderer, camera, OrbitControls, lighting, and ground once on mount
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

    const initialTheme = getISTLightColor(getISTHour());
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initialTheme.sky);
    scene.fog = new THREE.FogExp2(initialTheme.fog, 0.00065);
    sceneRef.current = scene;

    const aspect = (mount.clientWidth || window.innerWidth) / Math.max(1, mount.clientHeight || window.innerHeight);
    const camera = new THREE.PerspectiveCamera(52, aspect, 0.5, 2200);
    const initialPreset = getCameraPreset(cameraPreset);
    camera.position.copy(initialPreset.position);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(initialPreset.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.minDistance = 18;
    controls.maxDistance = 850;
    controls.rotateSpeed = 0.75;
    controls.zoomSpeed = 0.95;
    controls.panSpeed = 0.85;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.update();
    controlsRef.current = controls;

    // Cancel camera preset glide as soon as the user takes manual control
    const cancelTransition = () => {
      transitionRef.current = null;
    };
    controls.addEventListener('start', cancelTransition);

    // Three-point + hemisphere cyber-city lighting
    const ambientLight = new THREE.AmbientLight(initialTheme.ambient, initialTheme.intensity * 0.75);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const hemiLight = new THREE.HemisphereLight(initialTheme.hemiSky, initialTheme.hemiGround, 0.85);
    scene.add(hemiLight);
    hemiLightRef.current = hemiLight;

    const dirLight = new THREE.DirectionalLight(initialTheme.directional, initialTheme.intensity);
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

    // Cool rim fill light from opposite horizon so silhouettes always separate
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-220, 140, -200);
    scene.add(rimLight);

    // Ground + sky starfield + container for dynamic city geometry
    scene.add(createGround());
    const cityGroup = new THREE.Group();
    cityGroup.name = 'cityContent';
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

    let lastTime = performance.now();
    let elapsed = 0;

    const animate = () => {
      rafRef.current = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      elapsed += delta;

      // Tie sky/lights cleanly to scrubber time when present, else current IST hour
      const cm = clockRef.current;
      const activeHour = cm !== undefined ? Math.floor(cm / 60) % 24 : getISTHour();
      const lightConfig = getISTLightColor(activeHour);

      if (scene.background instanceof THREE.Color) {
        scene.background.lerp(new THREE.Color(lightConfig.sky), 0.05);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.lerp(new THREE.Color(lightConfig.fog), 0.05);
      }
      if (ambientLightRef.current) {
        ambientLightRef.current.color.setHex(lightConfig.ambient);
        ambientLightRef.current.intensity = lightConfig.intensity * 0.75;
      }
      if (hemiLightRef.current) {
        hemiLightRef.current.color.setHex(lightConfig.hemiSky);
        hemiLightRef.current.groundColor.setHex(lightConfig.hemiGround);
      }
      if (dirLightRef.current) {
        dirLightRef.current.color.setHex(lightConfig.directional);
        dirLightRef.current.intensity = lightConfig.intensity;
      }

      if (trainCamActiveRef.current && trainMeshesRef.current.length > 0) {
        const lead = trainMeshesRef.current[0];
        const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(lead.quaternion);
        applyTrainCam(camera, lead.position, dir);
        controls.target.copy(lead.position);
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
      trainUpdateRef.current?.(delta, cm ?? 0);
      beaconUpdateRef.current?.(elapsed);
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
      sceneRef.current = null;
      cityGroupRef.current = null;
      controlsRef.current = null;
      cameraRef.current = null;
      rendererRef.current = null;
    };
    // Mount WebGL context only once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Build / rebuild 3D city whenever catalog upgrades (e.g. fallback 78 -> live 300+)
  useEffect(() => {
    const cityGroup = cityGroupRef.current;
    if (!cityGroup) return;

    // Clear previous city meshes cleanly
    while (cityGroup.children.length > 0) {
      const child = cityGroup.children[0];
      cityGroup.remove(child);
    }
    pickTargetsRef.current = [];

    const layout = buildCityLayout(models);
    layoutRef.current = layout;

    // 1. District ground pads + holographic signage
    cityGroup.add(createDistrictPadsAndLabels(layout.districtBounds));

    // 2. Instanced skyscrapers + rooftop hardware + neon skybridges
    const buildingMesh = createBuildingInstances(layout.buildings);
    cityGroup.add(buildingMesh);
    pickTargetsRef.current.push(buildingMesh);

    const roofProps = createRoofProps(layout.buildings);
    cityGroup.add(roofProps);
    pickTargetsRef.current.push(...roofProps.children);

    cityGroup.add(createSkybridges(layout.skybridges));

    // 3. Cloudflare Harbor & AWS Industrial District
    const cfMeshes = createCFHarborMeshes(layout.cfProps);
    cityGroup.add(cfMeshes);
    pickTargetsRef.current.push(...cfMeshes.children);

    const awsMeshes = createAWSDistrictMeshes(layout.awsProps);
    cityGroup.add(awsMeshes);
    pickTargetsRef.current.push(...awsMeshes.children);

    // 4. Elevated monorail network, station hubs, trains & beacons
    const trainScene = createTrainScene(layout.buildings, 10);
    cityGroup.add(trainScene.group);
    cityGroup.add(trainScene.beaconGroup);
    trainUpdateRef.current = trainScene.update;
    trainMeshesRef.current = trainScene.getTrainMeshes();
    pickTargetsRef.current.push(...trainMeshesRef.current);

    cityGroup.add(createRailTracks(trainScene.getTrainDefs()));
    cityGroup.add(createStationHubs());

    const beaconScene = createCollisionBeacons(SAMPLE_BEACONS);
    cityGroup.add(beaconScene.group);
    beaconUpdateRef.current = beaconScene.update;
  }, [models]);

  // Sync clockMinutes prop
  useEffect(() => {
    clockRef.current = clockMinutes;
  }, [clockMinutes]);

  // Smooth camera preset transitions (updates OrbitControls target cleanly)
  useEffect(() => {
    trainCamActiveRef.current = cameraPreset === 'train-cam';
    if (cameraPreset === 'train-cam') {
      transitionRef.current = null;
      return;
    }
    const { position, target } = getCameraPreset(cameraPreset);
    transitionRef.current = {
      active: true,
      targetPos: position,
      targetLook: target,
    };
  }, [cameraPreset]);

  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  }, []);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const down = pointerDownPosRef.current;
    if (down) {
      const dist = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      if (dist > 6) return; // Dragging OrbitControls, not clicking
    }
    if (!rendererRef.current || !cameraRef.current) return;
    const result = pickScene(
      e.nativeEvent,
      rendererRef.current.domElement,
      cameraRef.current,
      pickTargetsRef.current,
      layoutRef.current?.buildings,
    );
    if (result.kind !== 'none') {
      if (result.kind === 'building' && result.modelId) {
        const matched = modelsRef.current.find((m) => m.id === result.modelId);
        if (matched) result.model = matched;
      }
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
