/**
 * Elevated Curved Monorail Viaducts + 3-Car Articulated Schedule Trains.
 * Spacious architectural curves with visible motion and smooth follow-cam support.
 */
import * as THREE from 'three';
import type { TransitRouteDef } from '../../engine/systemMap';
import { createFloatingLabel } from '../buildings';

export interface AnimatedTransitScene {
  group: THREE.Group;
  getTrainPickTargets: () => THREE.Object3D[];
  getLeadTrainPose: () => { position: THREE.Vector3; direction: THREE.Vector3 } | null;
  update: (elapsed: number, clockMinutes: number, playing: boolean) => void;
}

/** Build a 3-car articulated monorail train mesh (locomotive + 2 passenger coaches) */
function createArticulatedTrain(colorNum: number, name: string, routeId: string, scheduleId: string): {
  root: THREE.Group;
  cars: THREE.Mesh[];
} {
  const root = new THREE.Group();
  root.userData = { trainId: routeId, scheduleId, label: name };

  const cars: THREE.Mesh[] = [];
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorNum,
    emissive: colorNum,
    emissiveIntensity: 0.7,
    roughness: 0.22,
    metalness: 0.45,
  });
  const coachMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: colorNum,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.35,
  });

  // Lead Locomotive
  const loco = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 6.2), bodyMat);
  const headlight = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.5, 0.6),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
  headlight.position.set(0, 0.1, 3.2);
  loco.add(headlight);
  loco.userData = { trainId: routeId, scheduleId, label: name };

  const label = createFloatingLabel(name, `#${colorNum.toString(16).padStart(6, '0')}`, 0.45);
  if (label) {
    label.position.set(0, 4.2, 0);
    loco.add(label);
  }

  root.add(loco);
  cars.push(loco);

  // Two trailing coaches
  for (let c = 0; c < 2; c++) {
    const coach = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 5.4), coachMat);
    coach.userData = { trainId: routeId, scheduleId, label: name };
    root.add(coach);
    cars.push(coach);
  }

  return { root, cars };
}

export function createSystemTransit(routes: TransitRouteDef[]): AnimatedTransitScene {
  const group = new THREE.Group();
  group.name = 'systemTransit';

  const animatedRoutes: Array<{
    route: TransitRouteDef;
    curve: THREE.CatmullRomCurve3;
    cars: THREE.Mesh[];
  }> = [];

  const pickTargets: THREE.Object3D[] = [];
  const pylonMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });

  for (const r of routes) {
    const pts = r.waypoints.map((w) => new THREE.Vector3(w[0], w[1], w[2]));
    const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.45);
    const colorNum = Number.parseInt(r.colorHex.slice(1), 16);

    // Smooth curved viaduct railbeam
    const track = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 96, 0.32, 6, true),
      new THREE.MeshStandardMaterial({
        color: colorNum,
        emissive: colorNum,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.65,
      }),
    );
    group.add(track);

    // Sparse clean support pylons along corners
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, p.y, 8), pylonMat);
      pylon.position.set(p.x, p.y / 2, p.z);
      group.add(pylon);
    }

    const { root, cars } = createArticulatedTrain(colorNum, r.name, r.id, r.scheduleId);
    group.add(root);
    pickTargets.push(...cars);
    animatedRoutes.push({ route: r, curve, cars });
  }

  const leadPos = new THREE.Vector3();
  const leadAhead = new THREE.Vector3();

  function update(elapsed: number, clockMinutes: number, playing: boolean) {
    // Smooth visible travel speed when playing, plus exact scrub-responsive loop offset
    const liveDrift = playing ? elapsed * 0.032 : 0;
    const clockCycle = (clockMinutes % 1440) / 180; // full scenic orbit every 3h of scrubber time

    for (const item of animatedRoutes) {
      const baseT = (clockCycle + liveDrift + item.route.phaseOffset) % 1;

      for (let ci = 0; ci < item.cars.length; ci++) {
        const car = item.cars[ci];
        // Space trailing coaches cleanly behind locomotive along the curve
        const t = ((baseT - ci * 0.013) + 1) % 1;
        const nextT = (t + 0.005) % 1;
        const pos = item.curve.getPointAt(t);
        const lookPt = item.curve.getPointAt(nextT);
        car.position.copy(pos);
        car.lookAt(lookPt);
      }
    }
  }

  function getLeadTrainPose() {
    if (animatedRoutes.length === 0) return null;
    const lead = animatedRoutes[0];
    const car = lead.cars[0];
    leadPos.copy(car.position);
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(car.quaternion);
    leadAhead.copy(dir);
    return { position: leadPos.clone(), direction: leadAhead.clone() };
  }

  return {
    group,
    getTrainPickTargets: () => pickTargets,
    getLeadTrainPose,
    update,
  };
}
