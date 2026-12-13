import { AnimationAction, AnimationClip, AnimationMixer, AnimationUtils, MathUtils } from 'three';
import type { RideLabSnapshot } from '../_ride-lab/rideLabTypes.ts';
import { riderClips, stations, turnSeconds, type RiderAsset } from './riderClips.ts';

type RiderFrame = Pick<RideLabSnapshot, 'intent' | 'acceptedInput' | 'horizontalSpeedMps'>;
const restSpeed = 0.18;
const blendSeconds = 0.1;

function sample(action: AnimationAction, time: number, weight: number) {
  action.time = time;
  action.setEffectiveWeight(weight);
}

export function createRiderPlayback(asset: RiderAsset) {
  const clips = riderClips(asset);
  const handlebars = asset.scene.getObjectByName('BarPivot');
  if (!clips || !handlebars || !handlebars.position.toArray().every(Number.isFinite)) return null;

  const mixer = new AnimationMixer(asset.scene);
  function action(clip: AnimationClip, additive = false) {
    const result = mixer.clipAction(additive ? AnimationUtils.makeClipAdditive(clip.clone()) : clip);
    result.paused = true;
    return result.play();
  }
  const left = action(clips.left);
  const right = action(clips.right);
  const cruise = action(clips.cruise, true);
  function layer(sequence: AnimationClip[]) {
    return { actions: sequence.map(clip => action(clip, true)), duration: sequence[0].duration, time: 0, weight: 0 };
  }
  const go = layer(clips.go);
  const brake = layer(clips.brake);
  const reactions = [go, brake];
  let reaction: typeof go | null = null;
  let throttleHeld = false;
  let brakeHeld = false;
  let disposed = false;

  const reset = () => {
    if (disposed) return;
    reaction = null;
    throttleHeld = brakeHeld = false;
    handlebars.rotation.y = 0;
    sample(left, 0, 1);
    sample(right, 0, 0);
    sample(cruise, 0, 1);
    for (const beat of reactions) {
      beat.weight = beat.time = 0;
      for (const channel of beat.actions) sample(channel, 0, 0);
    }
    mixer.update(0);
  };

  const update = (snapshot: RiderFrame, delta: number, startSpeed = snapshot.horizontalSpeedMps) => {
    if (disposed || delta <= 0) return;
    const steer = MathUtils.clamp(snapshot.intent.steer, -1, 1);
    const turn = Math.abs(steer);
    handlebars.rotation.y = -0.22 * steer;
    sample(left, turn * turnSeconds, steer <= 0 ? 1 : 0);
    sample(right, turn * turnSeconds, steer > 0 ? 1 : 0);

    const throttle = snapshot.acceptedInput.throttle > 0;
    const braking = snapshot.acceptedInput.brake > 0;
    const moving = startSpeed > restSpeed;
    const trigger = braking && !brakeHeld && moving ? brake
      : throttle && !throttleHeld && !braking && !moving ? go : null;
    throttleHeld = throttle;
    brakeHeld = braking;
    if (trigger) {
      reaction = trigger;
      trigger.time = trigger.weight = 0;
    }

    let reactionWeight = 0;
    const outer = turn <= stations[1] ? 1 : turn <= stations[2] ? 2 : 3;
    const mix = (turn - stations[outer - 1]) / (stations[outer] - stations[outer - 1]);
    const high = outer * 2 - (steer <= 0 ? 1 : 0);
    const low = Math.max(0, high - 2);
    for (const beat of reactions) {
      const { duration } = beat;
      const time = Math.min(duration, beat.time + delta);
      const weight = beat === reaction
        ? Math.min(1, time / blendSeconds, (duration - time) / blendSeconds)
        : Math.max(0, beat.weight - delta / blendSeconds);
      beat.time = time;
      beat.weight = weight;
      for (let index = 0; index < beat.actions.length; index++) {
        const fraction = index === low ? 1 - mix : index === high ? mix : 0;
        sample(beat.actions[index], time, weight * fraction);
      }
      reactionWeight += weight;
    }
    const breath = Math.max(0, 1 - 2 * turn) * Math.max(0, 1 - reactionWeight);
    sample(cruise, (cruise.time + delta) % cruise.getClip().duration, breath);
    mixer.update(0);
  };

  reset();
  return {
    handlebars, update, reset,
    dispose() {
      if (disposed) return;
      disposed = true;
      mixer.stopAllAction();
      mixer.uncacheRoot(asset.scene);
    },
  };
}
