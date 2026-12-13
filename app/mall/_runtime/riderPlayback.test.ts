import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimationClip, Bone, Group, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { createRiderPlayback } from './riderPlayback.ts';

const pivot = new Vector3(2, 3, 4);
const axis = new Vector3(0, 1, 0);
const rotation = (angle: number) => new Quaternion().setFromAxisAngle(axis, 0.3 + angle);

function fixture() {
  const scene = new Group();
  const spine = new Bone();
  spine.name = 'Spine';
  scene.add(spine);
  const bar = new Group();
  bar.name = 'BarPivot';
  bar.position.copy(pivot);
  scene.add(bar);
  function clip(name: string, duration: number, angle: number, peak: number[], station = 0) {
    const neutral = [1, 2, 3];
    const rate = angle ? 96 : 48;
    const times = Array.from({ length: duration * rate + 1 }, (_, index) => index / rate);
    const peakTime = duration === 3 ? 1.5 : 0.25;
    return new AnimationClip(name, duration, [
      new QuaternionKeyframeTrack('Spine.quaternion', times,
        times.flatMap(time => rotation(station + angle * time / duration).toArray())),
      new VectorKeyframeTrack('Spine.position', times, times.flatMap(time => neutral.map((value, index) =>
        value + (peak[index] - value) * Math.min(1, time / peakTime, (duration - time) / peakTime)))),
    ]);
  }
  const animations = [
    clip('RiderCruise', 3, 0, [1, 3, 3]),
    clip('RiderLeft', 0.375, -1, [1, 2, 3]),
    clip('RiderRight', 0.375, 1, [1, 2, 3]),
  ];
  for (const [suffix, amount] of Object.entries({ '': 0, FiveLeft: -5/9, FiveRight: 5/9, SevenLeft: -7/9, SevenRight: 7/9, Left: -1, Right: 1 })) {
    animations.push(clip(`RiderGo${suffix}`, 1, 0, [2, 2, 3], amount));
    animations.push(clip(`RiderBrake${suffix}`, 28/24, 0, [1, 2, 4], amount));
  }
  return { scene, spine, animations, bar };
}

function frame(steer: number, horizontalSpeedMps = 0, throttle = 0, brake = 0) {
  return {
    horizontalSpeedMps, intent: { steer, throttle, brake },
    acceptedInput: { steer: -steer, throttle, brake, reset: false, aerialAction: false },
  };
}

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 0.00001, `${actual} != ${expected}`);
}

function setup() {
  const asset = fixture();
  const playback = createRiderPlayback(asset);
  assert.ok(playback);
  return { ...playback, ...asset };
}

test('one smoothed steer samples absolute turns and orbits a separate bar pivot', () => {
  const { update, handlebars, spine } = setup();
  const grip = new Group();
  grip.position.x = 1;
  handlebars.add(grip);
  for (const steer of [0, -0.5, -1, 1, 0.5, 0]) {
    update(frame(steer), 0.02);
    near(spine.quaternion.clone().normalize().angleTo(rotation(steer)), 0);
    near(handlebars.rotation.y, -0.22 * steer);
    const expected = new Vector3(1, 0, 0).applyAxisAngle(axis, -0.22 * steer).add(pivot);
    near(grip.getWorldPosition(new Vector3()).distanceTo(expected), 0);
  }
});

test('reaction weights interpolate signed fifth and seventh keys without weakening the turn', () => {
  const asset = fixture();
  const offsets = new Map(Object.entries({ '': 0, FiveLeft: -1, FiveRight: 1, SevenLeft: -2, SevenRight: 2, Left: -3, Right: 3 }));
  for (const clip of asset.animations) {
    const suffix = clip.name.replace(/^Rider(Go|Brake)/, '');
    const offset = offsets.get(suffix);
    if (offset !== undefined) clip.tracks[1].values[12 * 3 + 1] += offset;
  }
  const playback = createRiderPlayback(asset);
  assert.ok(playback);
  for (const sign of [-1, 1]) {
    for (const [key, expected] of [[0, 0], [2.5, 0.5], [5, 1], [6, 1.5], [7, 2], [8, 2.5], [9, 3]]) {
      const steer = sign * key / 9;
      for (const input of [frame(steer, 0, 1), frame(steer, 5, 0, 1)]) {
        playback.reset();
        playback.update(input, 0.25);
        near(asset.spine.position.y, 2 + sign * expected);
        near(asset.spine.quaternion.clone().normalize().angleTo(rotation(steer)), 0);
      }
    }
  }
  playback.dispose();
});

test('an absolute Go key contributes its station-relative local rotation after steering', () => {
  const asset = fixture();
  const pitch = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.4);
  for (const go of asset.animations.filter(clip => clip.name.startsWith('RiderGo'))) {
    const track = go.tracks[0];
    track.values.set(new Quaternion().fromArray(track.values).multiply(pitch).toArray(), 12 * 4);
  }
  const playback = createRiderPlayback(asset);
  assert.ok(playback);
  for (const steer of [-1, -0.5, 0.5, 1]) {
    playback.reset();
    playback.update(frame(steer, 0, 1), 0.25);
    near(asset.spine.quaternion.clone().normalize().angleTo(rotation(steer).multiply(pitch)), 0);
  }
});

test('cruise phase advances through suppression and wraps at three seconds', () => {
  const { update, spine } = setup();
  update(frame(0.5), 1.2);
  near(spine.position.y, 2);
  update(frame(-0.25), 0.3);
  near(spine.position.y, 2.5);
  update(frame(0), 1.5);
  near(spine.position.y, 2);
});

test('Go and Brake interrupt each other without attenuating the underlying turn', () => {
  for (const reverse of [false, true]) {
    const { update, spine } = setup();
    const go = frame(-1, 0, 1);
    const brake = frame(0.5, 5, 0, 1);
    const [first, second] = reverse ? [brake, go] : [go, brake];
    const outgoing = () => reverse ? spine.position.z - 3 : spine.position.x - 1;
    const incoming = () => reverse ? spine.position.x - 1 : spine.position.z - 3;
    update(first, 0.25);
    update(second, 0.05);
    near(outgoing(), 0.5);
    near(incoming(), 0.1);
    update(second, 0.25);
    near(outgoing(), 0);
    near(incoming(), 1);
    for (const delta of [0.9, 0.3]) {
      update(second, delta);
      near(incoming(), 0);
      near(spine.quaternion.clone().normalize().angleTo(rotation(second.intent.steer)), 0);
    }
  }
});

test('wrong-speed edges do not fire later; pause consumes neither edges nor phase', () => {
  const { update, spine } = setup();
  for (const input of [frame(0, 2, 1), frame(0, 0, 1), frame(0, 0, 0, 1), frame(0, 2, 0, 1)]) {
    update(input, 0.3);
    near(spine.position.x, 1);
    near(spine.position.z, 3);
  }
  update(frame(0, 0, 1), 0);
  near(spine.position.y, 2.8);
  update(frame(0, 0, 1), 0.3);
  near(spine.position.x, 2);
  near(spine.position.y, 2);
});

test('reset and replay restore G and edges; disposal releases bindings without changing authored clips', () => {
  const asset = fixture();
  const original = JSON.stringify(asset.animations);
  const playback = createRiderPlayback(asset);
  assert.ok(playback);
  for (let pass = 0; pass < 2; pass++) {
    playback.reset();
    near(playback.handlebars.rotation.y, 0);
    near(asset.spine.position.x, 1);
    playback.update(frame(1, 0, 1), 0.3);
    near(asset.spine.position.x, 2);
  }
  playback.dispose();
  playback.dispose();
  playback.reset();
  playback.update(frame(1), 0.1);
  assert.equal(playback.handlebars.parent, asset.scene);
  near(asset.spine.position.length(), 0);
  assert.equal(JSON.stringify(asset.animations), original);
});

test('invalid assets return null before touching the scene', () => {
  const corruptions: Array<(asset: ReturnType<typeof fixture>) => void> = [
    ...Array.from({ length: 17 }, (_, index) => ({ animations }: ReturnType<typeof fixture>) => animations.splice(index, 1)),
    ({ animations }) => animations.push(animations[0]),
    ({ animations }) => { animations[1].duration = 0.2; },
    ({ animations }) => { animations[0].duration = 2; },
    ({ animations }) => { animations[1].tracks[0].values.set(rotation(0.01).toArray()); },
    ({ animations }) => { const values = animations[4].tracks[1].values; values[values.length - 1] = 4; },
    ({ animations }) => { animations[10].tracks[0].values.set(rotation(0).toArray()); },
    ({ bar }) => { bar.position.x = NaN; },
    ({ bar }) => { bar.removeFromParent(); },
    ({ animations }) => { animations[1].tracks[0].values[4] = NaN; },
    ({ animations }) => { animations[2].tracks[1].times[1] = 0; },
    ({ animations }) => { for (const clip of animations) clip.tracks[1].name = 'Spine.scale'; },
    ({ scene, spine }) => scene.add(spine.clone()),
    ({ scene, spine }) => { scene.name = spine.name; scene.remove(spine); },
  ];
  for (const corrupt of corruptions) {
    const asset = fixture();
    corrupt(asset);
    assert.equal(createRiderPlayback(asset), null);
    near(asset.spine.position.length(), 0);
  }
});
