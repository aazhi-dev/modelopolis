/**
 * CityScene — main Three.js canvas component.
 * Mounts Three.js renderer, scene, lighting, and all city objects.
 */
import { useEffect, useRef, useCallback, useState } from 'react';
import * as THREE from 'three';
import type { OpenRouterCatalogModel } from '../engine/openrouter';
import type { CityLayout } from '../engine/cityLayout';
import { buildCityLayout } from '../engine/cityLayout';
import {
  createBuildingInstances,
  createRoofProps,
  createSkybridges,
  createCFHarborMeshes,
  createAWSDistrictMeshes,
  createGround,
} from './buildings';
import { createTrainScene, createCollisionBeacons, createRailTracks } from './trains';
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
}

const SAMPLE_BEACONS: BeaconDef[] = [
  { id: 'b1', x: 0, z: 0, kind: 'red' },
  { id: 'b2', x: 50, z: 30, kind: 'amber' },
  { id: 'b3', x: -60, z: -20, kind: 'amber' },
];

export default function CityScene({ models, cameraPreset = 'overview', clockMinutes }: CitySceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const rafRef = useRef<number>(0);
  const layoutRef = useRef<CityLayout | null>(null);
  const trainUpdateRef = useRef<((dt: number, clock: number) => void) | null>(null);
  const beaconUpdateRef = useRef<((t: number) => void) | null>(null);
  const trainMeshesRef = useRef<THREE.Mesh[]>([]);
  const pickTargetsRef = useRef<THREE.Object3D[]>([]);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const clockRef = useRef(clockMinutes ?? 0);
  const presetRef = useRef<CameraPreset>(cameraPreset);
  const trainCamActiveRef = useRef(false);

  const [pickInfo, setPickInfo] = useState<PickResult | null>(null);

  // Build layout from models (expensive — only on mount/model change)
  const getLayout = useCallback((ms: OpenRouterCatalogModel[]) => {
    if (!layoutRef.current || layoutRef.current.instanceCount === 0) {
      layoutRef.current = buildCityLayout(ms);
    }
    return layoutRef.current;
  }, []);

  useEffect(() => {
    if (!mountRef.current) return;
    const mount = mountRef.current;

    // --- Renderer ---
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // --- Scene ---
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x000011, 0.0008);
    sceneRef.current = scene;

    // --- Camera ---
    const camera = new THREE.PerspectiveCamera(55, mount.clientWidth / mount.clientHeight, 0.5, 2000);
    const initialPreset = getCameraPreset(presetRef.current);
    camera.position.copy(initialPreset.position);
    camera.lookAt(initialPreset.target);
    cameraRef.current = camera;

    // --- Lighting ---
    const ambientLight = new THREE.AmbientLight(0x334455, 0.8);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
    dirLight.position.set(100, 200, 100);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 10;
    dirLight.shadow.camera.far = 800;
    dirLight.shadow.camera.left = -400;
    dirLight.shadow.camera.right = 400;
    dirLight.shadow.camera.top = 400;
    dirLight.shadow.camera.bottom = -400;
    scene.add(dirLight);
    dirLightRef.current = dirLight;

    // Neon hemisphere for city ambiance
    const hemi = new THREE.HemisphereLight(0x001133, 0x000000, 0.4);
    scene.add(hemi);

    // --- Ground ---
    scene.add(createGround());

    // --- Layout & buildings ---
    const layout = getLayout(models);

    const buildingMesh = createBuildingInstances(layout.buildings);
    scene.add(buildingMesh);
    pickTargetsRef.current.push(buildingMesh);

    const roofProps = createRoofProps(layout.buildings);
    scene.add(roofProps);
    pickTargetsRef.current.push(...roofProps.children);

    const skybridges = createSkybridges(layout.skybridges);
    scene.add(skybridges);

    // CF Harbor
    const cfMeshes = createCFHarborMeshes(layout.cfProps);
    scene.add(cfMeshes);
    pickTargetsRef.current.push(...cfMeshes.children);

    // AWS District
    const awsMeshes = createAWSDistrictMeshes(layout.awsProps);
    scene.add(awsMeshes);
    pickTargetsRef.current.push(...awsMeshes.children);

    // --- Trains ---
    const trainScene = createTrainScene(layout.buildings, 10);
    scene.add(trainScene.group);
    scene.add(trainScene.beaconGroup);
    trainUpdateRef.current = trainScene.update;
    trainMeshesRef.current = trainScene.getTrainMeshes();
    pickTargetsRef.current.push(...trainMeshesRef.current);

    // Rail tracks
    const rails = createRailTracks(
      layout.buildings.slice(0, 10).map((b, i) => ({
        id: `train-${i}`,
        scheduleId: b.id,
        name: b.label,
        color: 0x4fc3f7,
        rail: [
          [-100, 15, 200],
          [0, 15, 0],
          [b.x, 15, b.z],
          [0, 15, -200],
        ] as [number, number, number][],
        progress: i / 10,
        speed: 0.04,
      })),
    );
    scene.add(rails);

    // --- Collision beacons ---
    const beaconScene = createCollisionBeacons(SAMPLE_BEACONS);
    scene.add(beaconScene.group);
    beaconUpdateRef.current = beaconScene.update;

    // --- Resize handler ---
    const onResize = () => {
      if (!mount || !renderer || !camera) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    // --- Animation loop ---
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = () => {
      rafRef.current = requestAnimationFrame(animate);
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      elapsed += delta;

      // IST lighting update (every 60s)
      const istHour = getISTHour();
      const lightConfig = getISTLightColor(istHour);
      if (ambientLightRef.current) {
        ambientLightRef.current.color.set(lightConfig.ambient);
        ambientLightRef.current.intensity = lightConfig.intensity * 0.8;
      }
      if (dirLightRef.current) {
        dirLightRef.current.color.set(lightConfig.directional);
        dirLightRef.current.intensity = lightConfig.intensity;
      }

      // Train cam
      if (trainCamActiveRef.current && trainMeshesRef.current.length > 0) {
        const lead = trainMeshesRef.current[0];
        const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(lead.quaternion);
        applyTrainCam(camera, lead.position, dir);
      }

      // Update trains
      const cm = clockRef.current;
      trainUpdateRef.current?.(delta, cm);

      // Update beacons
      beaconUpdateRef.current?.(elapsed);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      scene.clear();
    };
    // models is stable after first load; layout cached
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync clockMinutes prop
  useEffect(() => {
    clockRef.current = clockMinutes ?? 0;
  }, [clockMinutes]);

  // Camera preset changes
  useEffect(() => {
    presetRef.current = cameraPreset;
    trainCamActiveRef.current = cameraPreset === 'train-cam';
    if (cameraRef.current && cameraPreset !== 'train-cam') {
      const { position, target } = getCameraPreset(cameraPreset);
      cameraRef.current.position.copy(position);
      cameraRef.current.lookAt(target);
    }
  }, [cameraPreset]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!rendererRef.current || !cameraRef.current) return;
    const result = pickScene(
      e.nativeEvent,
      rendererRef.current.domElement,
      cameraRef.current,
      pickTargetsRef.current,
    );
    if (result.kind !== 'none') setPickInfo(result);
  }, []);

  return (
    <div className="relative w-full h-full" ref={mountRef} onClick={handleClick}>
      {pickInfo && pickInfo.kind !== 'none' && (
        <div className="absolute top-4 left-4 z-10 bg-black/80 border border-neutral-700 rounded p-3 text-xs text-neutral-200 max-w-xs pointer-events-none">
          <div className="font-semibold text-cyan-400 uppercase tracking-widest mb-1">{pickInfo.kind}</div>
          <div className="font-mono">{pickInfo.label || pickInfo.id}</div>
        </div>
      )}
    </div>
  );
}
