import type { RideLabSnapshot } from "../_ride-lab/rideLabTypes.ts";
import { coneStations } from "./bayRoad.ts";

type Pose = Pick<RideLabSnapshot, "position" | "rotation">;
export const coneRadius = 0.24;
export const coneHeight = 0.7;
const bikeRadius = 0.22;
const axleOffset = 0.78;
const recoverySeconds = 0.75;
const tipped = 1.32;

export function createCones() {
  return coneStations.map(station => ({ ...station, heading: 0, remaining: 0 }));
}

type Cone = ReturnType<typeof createCones>[number];

function relativeToBike(cone: Cone, { position, rotation }: Pose) {
  const { x, y, z, w } = rotation;
  const heading = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y));
  const dx = cone.x - position.x;
  const dz = cone.z - position.z;
  return {
    side: dx * Math.cos(heading) - dz * Math.sin(heading),
    along: dx * Math.sin(heading) + dz * Math.cos(heading),
  };
}

function sweptContact(cone: Cone, before: Pose, after: Pose) {
  if (Math.min(before.position.y, after.position.y) - 0.89 > coneHeight) return false;
  if (cone.z < Math.min(before.position.z, after.position.z) - 2 || cone.z > Math.max(before.position.z, after.position.z) + 2) return false;
  const from = relativeToBike(cone, before);
  const to = relativeToBike(cone, after);
  const side = to.side - from.side;
  const along = to.along - from.along;
  const lengthSquared = side * side + along * along;
  const radius = coneRadius + bikeRadius;
  const nearestSideTime = side ? Math.min(1, Math.max(0, -from.side / side)) : 0;
  if (Math.abs(from.side + side * nearestSideTime) <= radius && Math.abs(from.along + along * nearestSideTime) <= axleOffset) return true;
  return [-axleOffset, axleOffset].some(axle => {
    const projection = -(from.side * side + (from.along - axle) * along);
    const time = lengthSquared ? Math.min(1, Math.max(0, projection / lengthSquared)) : 0;
    return Math.hypot(from.side + side * time, from.along + along * time - axle) <= radius;
  });
}

export function stepCone(cone: Cone, before: Pose, after: Pose, delta: number) {
  if (!sweptContact(cone, before, after)) {
    cone.remaining = Math.max(0, cone.remaining - delta);
    return false;
  }
  const firstContact = !cone.remaining;
  if (firstContact) {
    cone.heading = Math.atan2(after.position.x - before.position.x, after.position.z - before.position.z);
  }
  cone.remaining = recoverySeconds;
  return firstContact;
}

export function coneTilt(cone: Cone, reducedMotion: boolean) {
  if (!cone.remaining) return 0;
  if (reducedMotion || cone.remaining >= 0.45) return tipped;
  const progress = 1 - cone.remaining / 0.45;
  return tipped * (1 - progress) ** 3 * Math.cos(progress * Math.PI * 2);
}
