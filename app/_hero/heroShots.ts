import { Spherical, Vector3 } from "three";

export type MenuItem = "work" | "devlog" | "games" | "ride";
export type Page = Exclude<MenuItem, "ride">;

export const menuItems: readonly MenuItem[] = ["work", "devlog", "games", "ride"];

// Parked menu stage from ride-with-me/design/hero-51/in-engine/r2/receipt.md.
export const stage = { x: 1.82, z: 372, yaw: 60, settleFrames: 28 } as const;

type ShotSpec = {
  yaw: number;
  pitch: number;
  fov: number;
  distance: number;
  pivot: readonly [number, number, number];
  // Where the target lands in the frame, as a fraction of width and height.
  x: number;
  y: number;
};

export type Shot = {
  eye: Vector3;
  target: Vector3;
  fov: number;
  offset: readonly [number, number];
  // Portrait screens centre the target and lift it by this fraction of the height.
  portraitLift?: number;
};

const specs: Record<MenuItem | "arcade" | "inside", ShotSpec> = {
  work: { yaw: 134, pitch: 4, fov: 35.65, distance: 5.34, pivot: [0, 1.3, 0], x: 0.725, y: 0.494 },
  devlog: { yaw: 33, pitch: -3.7, fov: 24.8, distance: 1.78, pivot: [0, 2.19, -0.17], x: 0.743, y: 0.5 },
  games: { yaw: 36, pitch: -16.5, fov: 55.5, distance: 2.1, pivot: [0, 1.31, 0.2], x: 0.741, y: 0.492 },
  ride: { yaw: 89, pitch: 48, fov: 38, distance: 8.5, pivot: [0, 1, 0], x: 0.742, y: 0.535 },
  // Attract view on the cabinet CRT: the Work angle, pulled back and centred.
  arcade: { yaw: 150, pitch: 9, fov: 42, distance: 8.6, pivot: [0, 1.1, 0], x: 0.5, y: 0.47 },
  // Halfway through the glass, before settling on Work.
  inside: { yaw: 142, pitch: 6, fov: 50, distance: 6.4, pivot: [0, 1.2, 0], x: 0.62, y: 0.49 },
};

// Idle orbit amplitudes in degrees (yaw, extra downward pitch) from orbit/r1/receipt.md.
export const orbit: Record<MenuItem, readonly [number, number]> = {
  work: [4, 1.4],
  devlog: [5, 0.7],
  games: [6, 1.2],
  ride: [11, 2],
};
export const orbitSeconds = 9;

const up = new Vector3(0, 1, 0);
const rad = (degrees: number) => (degrees * Math.PI) / 180;

export function toWorld(local: Vector3) {
  return local.applyAxisAngle(up, rad(stage.yaw)).add(new Vector3(stage.x, 0, stage.z));
}

export function shotFromSpec({ yaw, pitch, fov, distance, pivot, x, y }: ShotSpec): Shot {
  const target = new Vector3(...pivot);
  const eye = new Vector3().setFromSphericalCoords(distance, rad(90 - pitch), rad(yaw)).add(target);
  return { eye: toWorld(eye), target: toWorld(target), fov, offset: [0.5 - x, 0.5 - y] };
}

export const shots = Object.fromEntries(
  Object.entries(specs).map(([name, spec]) => [name, shotFromSpec(spec)]),
) as Record<keyof typeof specs, Shot>;

export function orbitEye(shot: Shot, item: MenuItem, seconds: number, into: Vector3, amount = 1) {
  const [yawAmplitude, pitchAmplitude] = orbit[item].map((degrees) => degrees * amount);
  const u = (2 * Math.PI * seconds) / orbitSeconds;
  const base = new Spherical().setFromVector3(into.copy(shot.eye).sub(shot.target));
  base.theta += rad(yawAmplitude * Math.sin(u));
  base.phi -= rad((pitchAmplitude * (1 - Math.cos(u))) / 2);
  return into.setFromSpherical(base).add(shot.target);
}
