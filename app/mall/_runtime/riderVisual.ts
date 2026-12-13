import { Group, Mesh, SkinnedMesh, Texture, type BufferGeometry, type Material, type Skeleton } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createFallbackVehicleVisual } from '../_ride-lab/rideLabVehicleVisual';
import type { RideLabSnapshot } from '../_ride-lab/rideLabTypes';
import { createRiderPlayback } from './riderPlayback';

const metresPerUnit = 1.56 / 5.655;
const settledHeight = 0.883351803;
const settledPitch = 0.025140068;

function release(root: Group) {
  const resources = new Set<BufferGeometry | Material | Skeleton | Texture>();
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    if (node instanceof SkinnedMesh) resources.add(node.skeleton);
    resources.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      resources.add(material);
      for (const field of Object.values(material)) if (field instanceof Texture) resources.add(field);
    }
  });
  root.removeFromParent();
  for (const resource of resources) resource.dispose();
}

export async function loadRiderVisual() {
  const asset = await new GLTFLoader().loadAsync('/mall/bay/rider.glb').catch(() => null);
  if (asset) {
    const root = asset.scene;
    const front = root.getObjectByName('FrontWheel');
    const rear = root.getObjectByName('RearWheel');
    const playback = front && rear && createRiderPlayback(asset);
    if (front && rear && playback) {
      const display = new Group();
      display.add(root);
      return {
        root: display,
        setAttractPose(body: Group, attract: boolean) {
          if (attract) {
            display.position.set(0, settledHeight, 0).sub(body.position);
            display.quaternion.copy(body.quaternion).invert();
            display.position.applyQuaternion(display.quaternion);
            display.rotateX(settledPitch);
          } else {
            display.position.set(0, 0, 0);
            display.quaternion.identity();
          }
        },
        reset() {
          playback.reset();
          front.rotation.set(0, 0, 0);
          rear.rotation.x = 0;
        },
        update(snapshot: RideLabSnapshot, delta: number, startSpeed?: number) {
          playback.update(snapshot, delta, startSpeed);
          const distance = snapshot.speedMps * delta / metresPerUnit;
          front.rotation.set((front.rotation.x + distance / 1.1) % (2 * Math.PI), playback.handlebars.rotation.y, 0, 'YXZ');
          rear.rotation.x = (rear.rotation.x + distance / 1.164) % (2 * Math.PI);
        },
        dispose() {
          playback.dispose();
          display.removeFromParent();
          release(root);
        },
      };
    }
    release(root);
  }
  const fallback = createFallbackVehicleVisual();
  return { ...fallback, setAttractPose: undefined, reset() { fallback.frontWheel.rotation.y = 0; } };
}
