import { AnimationClip, Bone, KeyframeTrack, Object3D, Quaternion, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';

export type RiderAsset = { scene: Object3D; animations: AnimationClip[] };

const tolerance = 0.0001;

function samePose(track: KeyframeTrack, reference: KeyframeTrack, offset: number, key: number) {
  const start = key * reference.getValueSize();
  if (track instanceof QuaternionKeyframeTrack) {
    const rotation = new Quaternion().fromArray(track.values, offset).normalize();
    return rotation.angleTo(new Quaternion().fromArray(reference.values, start).normalize()) < tolerance;
  }
  return [0, 1, 2].every(axis => Math.abs(track.values[offset + axis] - reference.values[start + axis]) < tolerance);
}

function validChannel(scene: Object3D, track: KeyframeTrack) {
  const [name, property, extra] = track.name.split('.');
  if (!name || extra !== undefined || /[[\]:/]/.test(name)) return false;
  const targets = scene.getObjectsByProperty('name', name);
  if (targets.length !== 1 || !(targets[0] instanceof Bone)) return false;
  if (track.times[0] !== 0 || !track.values.every(Number.isFinite)) return false;
  if (!track.times.every((time, index) => Number.isFinite(time) && (!index || time > track.times[index - 1]))) return false;
  if (property === 'position') return track instanceof VectorKeyframeTrack && track.getValueSize() === 3;
  if (property !== 'quaternion' || !(track instanceof QuaternionKeyframeTrack) || track.getValueSize() !== 4) return false;
  const rotation = new Quaternion();
  return track.times.every((_, index) => Math.abs(rotation.fromArray(track.values, index * 4).lengthSq() - 1) < tolerance);
}

export const turnSeconds = 9 / 24;
export const stations = [0, 5 / 9, 7 / 9, 1] as const;
const suffixes = ['', 'FiveLeft', 'FiveRight', 'SevenLeft', 'SevenRight', 'Left', 'Right'];

export function riderClips({ scene, animations }: RiderAsset) {
  const named = new Map(animations.map(clip => [clip.name, clip]));
  const cruise = named.get('RiderCruise');
  const left = named.get('RiderLeft');
  const right = named.get('RiderRight');
  if (!cruise || !left || !right || named.size !== 17 || animations.length !== 17) return null;
  const neutral = new Map(cruise.tracks.map(track => [track.name, track]));
  if (!neutral.size) return null;
  function valid(clip: AnimationClip, duration: number, base: AnimationClip, key = 0) {
    const turn = duration === turnSeconds;
    const rate = turn ? 96 : 48;
    if (!Number.isFinite(clip.duration) || Math.abs(clip.duration - duration) > tolerance || clip.tracks.length !== neutral.size) return false;
    const remaining = new Map(base.tracks.map(track => [track.name, track]));
    for (const track of clip.tracks) {
      const reference = remaining.get(track.name);
      if (!reference || !validChannel(scene, track) || !samePose(track, reference, 0, key)) return false;
      if (track.times.length !== duration * rate + 1 || !track.times.every((time, index) => Math.abs(time - index / rate) < tolerance)) return false;
      if (!turn && !samePose(track, reference, track.values.length - track.getValueSize(), key)) return false;
      remaining.delete(track.name);
    }
    return remaining.size === 0;
  }
  if (!valid(cruise, 3, cruise) || !valid(left, turnSeconds, cruise) || !valid(right, turnSeconds, cruise)) return null;
  const go: AnimationClip[] = [];
  const brake: AnimationClip[] = [];
  for (const [index, suffix] of suffixes.entries()) {
    const base = suffix.endsWith('Right') ? right : left;
    const key = Math.round(stations[Math.ceil(index / 2)] * 36);
    const launch = named.get(`RiderGo${suffix}`);
    const stop = named.get(`RiderBrake${suffix}`);
    if (!launch || !stop || !valid(launch, 1, base, key) || !valid(stop, 28 / 24, base, key)) return null;
    go.push(launch);
    brake.push(stop);
  }
  return { cruise, left, right, go, brake };
}
