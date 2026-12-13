import type { RoadStop } from "../_lib/scene-contract.ts";
import type { JoltRidePhysics, StaticCourse } from "../_ride-lab/JoltRidePhysics.ts";

export const halfWidth = 4;
export const repeat = 4;
export const start = -12;
export const lookout = 640;
export const end = lookout + 80;
export const coneStations = [
  ...[60, 220, 420].flatMap(z => [{ x: -2, z }, { x: 2, z }]),
  { x: 2.9, z: 226 },
  { x: 2, z: 232 },
];
export const kiosks = [
  { id: "devlog", z: 120 },
  { id: "work", z: 320 },
  { id: "games", z: 520 },
] as const;

const midpoint = (start + end) / 2;
const halfLength = (end - start) / 2;
export const roadBounds: StaticCourse = [
  [0, -0.5, midpoint, halfWidth, 0.5, halfLength],
  [halfWidth + 0.5, 1, midpoint, 0.5, 1, halfLength],
  [-halfWidth - 0.5, 1, midpoint, 0.5, 1, halfLength],
  [0, 1, start - 0.5, halfWidth, 1, 0.5],
  [0, 1, end + 0.5, halfWidth, 1, 0.5],
];

export function createWallDetector() {
  const walls = roadBounds.slice(1).map(([x, , z, width, , depth], index) => ({
    index: index + 1,
    axis: width < depth ? "x" as const : "z" as const,
    sign: Math.sign(width < depth ? x : z),
    touching: false,
    incoming: 0,
  }));
  return (physics: Pick<JoltRidePhysics, "touchingCourseBox" | "horizontalVelocity">) => {
    let impact = 0;
    for (const wall of walls) {
      const touching = physics.touchingCourseBox(wall.index);
      if (touching && !wall.touching && wall.incoming >= 1) impact = Math.max(impact, wall.incoming);
      wall.touching = touching;
      wall.incoming = wall.sign * physics.horizontalVelocity(wall.axis);
    }
    return impact;
  };
}

type Approach = { position: { x: number; z: number }; horizontalSpeedMps: number };

export function kioskZone({ x, z }: Approach["position"]) {
  if (x >= 0 || x < -halfWidth) return null;
  return kiosks.find(stop => Math.abs(stop.z - z) <= 12)?.id ?? null;
}

export function nearbySection({ position: { x, z }, horizontalSpeedMps }: Approach): RoadStop | null {
  if (z >= lookout) return "lookout";
  return horizontalSpeedMps <= 2 ? kioskZone({ x, z }) : null;
}
