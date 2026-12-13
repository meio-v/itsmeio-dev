import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PerspectiveCamera } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Box3, Vector3 } from 'three';
import { JoltRidePhysics } from '../_ride-lab/JoltRidePhysics.ts';
import { DEFAULT_RIDE_LAB_TUNING as tuning } from '../_ride-lab/rideLabTuning.ts';
import { createWallDetector, halfWidth, kioskZone, repeat, roadBounds, nearbySection } from './bayRoad.ts';
import { coneHeight, coneRadius, createCones, stepCone, coneTilt } from './coneContact.ts';
import { createKioskApproach, crossedKiosk, popupScale } from './kioskApproach.ts';

const go = { throttle: 1, brake: 0, steer: 0, reset: false, aerialAction: false };

test('approach is the forward 18 m crossing only, once per kiosk per run', () => {
  assert.equal(crossedKiosk(101, 101.99, new Set()), undefined);
  assert.equal(crossedKiosk(101.99, 102, new Set())?.id, 'devlog');
  assert.equal(crossedKiosk(102, 103, new Set()), undefined);
  assert.equal(crossedKiosk(103, 101, new Set()), undefined);
  assert.equal(crossedKiosk(101, 103, new Set(['devlog'])), undefined);
  assert.equal(crossedKiosk(301.9, 302.1, new Set(['devlog']))?.id, 'work');
  assert.equal(crossedKiosk(501.9, 502.1, new Set(['work']))?.id, 'games');
  assert.equal(crossedKiosk(621, 623, new Set()), undefined);
});

test('balloon pops from 90% through 104% to full size unless motion is reduced', () => {
  assert.equal(popupScale(0, false), .9);
  assert.equal(popupScale(90, false), 1.04);
  assert.equal(popupScale(150, false), 1);
  for (const elapsed of [0, 90, 150, 1350]) assert.equal(popupScale(elapsed, true), 1);
});

function approachFixture() {
  const camera = new PerspectiveCamera(60, 1.6, 0.1, 100);
  camera.position.set(-4.55, 2.25, 141);
  const viewport = { left: 0, top: 0, width: 1440, height: 900 };
  const bounds = { left: 0, top: 0, right: 600, bottom: 400 };
  const guide = { dataset: { rideGuide: 'keyboard' }, getBoundingClientRect: () => bounds };
  const image = { naturalWidth: 1738, style: {} };
  const surface = {
    querySelector: () => image, getBoundingClientRect: () => viewport,
    parentElement: { querySelector: () => guide },
  } as unknown as HTMLElement;
  const events: [string | null, boolean][] = [];
  const approach = createKioskApproach(surface, event => {
    if (event.type === 'kiosk-approach') events.push([event.id, event.coversGuide]);
  });
  approach.step(101, 102, null, 100, null);
  const project = (elapsed: number) => approach.project(camera, false, 100 + elapsed);
  return { approach, project, events, image, guide, bounds, camera };
}

test('the mask follows the continuous pull-in, not elapsed time or the expired projection', () => {
  const { approach, project, events, camera } = approachFixture();
  approach.step(107, 108, null, 1200, kioskZone({ x: -4, z: 108 }));
  project(1499);
  project(1500);
  camera.rotateY(Math.PI);
  approach.step(108, 132, null, 9500, kioskZone({ x: -0.01, z: 132 }));
  project(10000);
  assert.deepEqual(events, [['devlog', true], [null, true]]);
  approach.step(132, 132.01, null, 10101, kioskZone({ x: -1, z: 132.01 }));
  assert.deepEqual(events.at(-1), [null, false]);
  approach.step(132.01, 132, null, 10102, 'devlog');
  project(10003);
  assert.equal(events.length, 3);
});

test('an overlapping balloon expiring outside its own zone restores the guide immediately', () => {
  for (const zone of [kioskZone({ x: 0, z: 110 }), kioskZone({ x: -4.01, z: 110 }), kioskZone({ x: -1, z: 107.99 }), 'work'] as const) {
    const { approach, project, events } = approachFixture();
    approach.step(102, 110, null, 1400, zone);
    project(1499);
    project(1500);
    assert.deepEqual(events, [['devlog', true], [null, false]]);
  }
});

test('Open, lateral abort, retreat, reset, pause/exit and a new cue clear the mask', () => {
  for (const reason of ['open', 'lateral', 'retreat', 'reset', 'pause', 'next']) {
    const { approach, project, events } = approachFixture();
    approach.step(102, 109, null, 250, 'devlog');
    project(200);
    project(1510);
    assert.deepEqual(events.at(-1), [null, true]);
    if (reason === 'open') approach.step(109, 110, 'devlog', 1630, 'devlog');
    if (reason === 'lateral') approach.step(109, 110, null, 1630, kioskZone({ x: 0, z: 110 }));
    if (reason === 'retreat') approach.step(109, 107.99, null, 1630, null);
    if (reason === 'reset') approach.reset();
    if (reason === 'pause') approach.dismiss();
    if (reason === 'next') approach.step(301, 302, null, 1630, null);
    assert.deepEqual(events.at(-1), [null, false], reason);
  }
});

test('no latch for touch, non-overlap, unloaded images or direct handoff', () => {
  for (const reason of ['touch', 'wide', 'unloaded', 'direct']) {
    const { approach, project, events, image, guide, bounds } = approachFixture();
    if (reason === 'touch') guide.dataset.rideGuide = 'touch';
    if (reason === 'wide') bounds.right = 10;
    if (reason === 'unloaded') image.naturalWidth = 0;
    approach.step(102, 108, null, 250, 'devlog');
    project(200);
    if (reason === 'direct') approach.step(108, 109, 'devlog', 1500, 'devlog');
    project(1500);
    assert.equal(events.some(([id, mask]) => id === null && mask), false, reason);
    assert.deepEqual(events.at(-1), reason === 'unloaded' ? undefined : [null, false]);
  }
});

test('approved kit fits road seams, curb, kiosk footprint and cone sensors at native scale', async () => {
  const bytes = await readFile(new URL('../../../public/mall/bay/kit.glb', import.meta.url));
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '');
  function bounds(name: string) {
    const root = scene.getObjectByName(name);
    assert.ok(root);
    return new Box3().setFromObject(root);
  }
  const road = bounds('SM_Road');
  assert.deepEqual([road.min.x, road.max.x, road.max.y], [-halfWidth, halfWidth, 0]);
  for (const box of [road, bounds('SM_Curb'), bounds('SM_Wall')]) {
    assert.ok(Math.abs(box.min.z) < 0.001 && Math.abs(box.max.z - repeat) < 0.001);
  }
  const kiosk = bounds('SM_Kiosk');
  assert.ok(kiosk.min.y === 0 && kiosk.min.x >= -1.5 && kiosk.max.x <= 1.5 && kiosk.min.z >= -1.5 && kiosk.max.z <= 1.5);
  const cone = bounds('SM_Cone');
  assert.ok(cone.getSize(new Vector3()).distanceTo(new Vector3(2 * coneRadius, coneHeight, 2 * coneRadius)) < 0.001);
});

test('launch, right lean and brake match Lab before reaching any obstacles', async () => {
  async function sample(course?: typeof roadBounds) {
    const physics = await JoltRidePhysics.create(tuning, course);
    try {
      const samples = [];
      for (let step = 0; step < 240; step++) {
        const ride = physics.step({ ...go, throttle: Number(step < 120), brake: Number(step >= 120), steer: Number(step >= 70 && step < 84) });
        if (step % 60 === 59) samples.push(ride);
      }
      return samples;
    } finally {
      physics.dispose();
    }
  }
  const lab = await sample();
  const road = await sample(roadBounds);
  road.forEach((ride, index) => {
    assert.ok(Math.abs(ride.horizontalSpeedMps - lab[index].horizontalSpeedMps) < 0.05);
    assert.ok(Math.abs(ride.leanRadians - lab[index].leanRadians) < 0.01);
    assert.ok(Math.abs(ride.position.x - lab[index].position.x) < 0.02);
  });
});

test('roadside stops a rider without resetting them', async () => {
  const physics = await JoltRidePhysics.create(tuning, roadBounds);
  try {
    const detect = createWallDetector();
    const hits = [];
    let ride = physics.snapshot();
    let nearest = 0;
    for (let step = 0; step < 320; step++) {
      const previous = ride;
      ride = physics.step({ ...go, steer: Number(step >= 100 && step < 140) });
      const impact = detect(physics);
      if (impact) hits.push(impact);
      nearest = Math.min(nearest, ride.position.x);
      assert.ok(ride.position.x > -4);
      assert.ok(Math.abs(ride.position.z - previous.position.z) < 0.5);
      assert.equal(nearbySection(ride), null);
    }
    assert.ok(nearest < -3.4);
    assert.equal(hits.length, 1);
    assert.ok(hits[0] > 1);
  } finally {
    physics.dispose();
  }
});

test('only new solid contacts count, scaled by incoming normal speed', () => {
  const detect = createWallDetector();
  const step = (contact: boolean, lateral: number) => detect({
    touchingCourseBox: index => contact && index === 1,
    horizontalVelocity: axis => axis === 'x' ? lateral : 20,
  });
  assert.equal(step(false, 5), 0);
  assert.equal(step(false, 0), 0);
  assert.equal(step(false, 4), 0);
  assert.equal(step(true, 2), 4);
  assert.equal(step(true, 0), 0);
  assert.equal(step(false, 0.2), 0);
  assert.equal(step(true, 0), 0);
  assert.equal(step(false, 7), 0);
  assert.equal(step(true, 0), 7);
});

test('cone sweeps catch a graze, stay down until clear and rearm after settling', () => {
  const at = (x: number, z: number) => ({ position: { x, y: 0.89, z }, rotation: { x: 0, y: 0, z: 0, w: 1 } });
  const cone = createCones()[0];
  const pass = (offset: number) => stepCone(cone, at(cone.x + offset, 57), at(cone.x + offset, 63), tuning.fixedStep);
  assert.equal(pass(0.47), false);
  assert.equal(coneTilt(cone, false), 0);
  assert.equal(pass(0.45), true);
  const tipped = coneTilt(cone, true);
  assert.ok(tipped > 1);
  const onTop = at(cone.x, 60);
  const clear = at(cone.x, 64);
  for (let step = 0; step < 90; step++) assert.equal(stepCone(cone, onTop, onTop, tuning.fixedStep), false);
  assert.equal(coneTilt(cone, false), tipped);
  for (let step = 0; step < 90; step++) stepCone(cone, clear, clear, tuning.fixedStep);
  assert.equal(coneTilt(cone, false), 0);
  assert.equal(pass(0), true);
  assert.equal(coneTilt(cone, false), tipped);
  assert.equal(coneTilt(createCones()[0], false), 0);
});

test('center stays clear and each zigzag cone tips independently until replay', () => {
  const cones = createCones();
  const pose = (x: number, z: number) => ({ position: { x, y: 0.89, z }, rotation: { x: 0, y: 0, z: 0, w: 1 } });
  function pass(x: number, z: number) {
    for (const cone of cones) stepCone(cone, pose(x, z - 1), pose(x, z + 1), tuning.fixedStep);
    return cones.filter(cone => cone.remaining > 0).map(cone => cone.z);
  }
  for (const cone of cones) assert.deepEqual(pass(Math.sign(cone.x) * 1.5, cone.z), []);
  assert.deepEqual(pass(2, 220), [220]);
  assert.deepEqual(pass(2.9, 226), [220, 226]);
  assert.deepEqual(pass(2, 232), [220, 226, 232]);
  assert.ok(createCones().every(cone => cone.remaining === 0));
});

test('straight road clears the arena, passes all stops without opening and resets', async () => {
  const physics = await JoltRidePhysics.create(tuning, roadBounds);
  try {
    let ride = physics.snapshot();
    for (let step = 0; step < 3600 && ride.position.z < 640; step++) {
      ride = physics.step(go);
      if (ride.position.z < 640) assert.equal(nearbySection(ride), null);
    }
    assert.equal(nearbySection(ride), 'lookout');
    ride = physics.step({ ...go, reset: true, throttle: 0 });
    assert.ok(Math.abs(ride.position.z) < 0.01);
    assert.equal(nearbySection(ride), null);
  } finally {
    physics.dispose();
  }
});

test('only a slow approach on the road beside a kiosk offers its section', () => {
  const at = (x: number, z: number, horizontalSpeedMps = 2) => nearbySection({ position: { x, z }, horizontalSpeedMps });
  assert.equal(at(-1, 108), 'devlog');
  assert.equal(at(-1, 332), 'work');
  assert.equal(at(-1, 520), 'games');
  assert.equal(at(-1, 520, 2.01), null);
  assert.equal(at(-1, 533), null);
  assert.equal(at(-6, 320), null);
  assert.equal(at(1, 120), null);
});
