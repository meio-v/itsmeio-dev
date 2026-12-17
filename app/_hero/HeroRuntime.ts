import * as THREE from "three";
import { createBayScene, loadBayKit } from "../mall/_runtime/bayScene";
import { createCones } from "../mall/_runtime/coneContact";
import { loadRiderVisual } from "../mall/_runtime/riderVisual";
import type { RideLabSnapshot } from "../mall/_ride-lab/rideLabTypes";
import { orbitEye, shots, stage, toWorld, type MenuItem, type Shot } from "./heroShots";

// Zero speed and zero input: the shipped seated idle, as in the R2 captures.
const neutral = {
  speedMps: 0,
  horizontalSpeedMps: 0,
  intent: { steer: 0 },
  acceptedInput: { throttle: 0, brake: 0 },
} as unknown as RideLabSnapshot;

type Move = { from: Shot; to: Shot; start: number; duration: number; orbit: MenuItem | null };
export type ScreenRect = { left: number; top: number; width: number; height: number };

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

function lerpShot(a: Shot, b: Shot, t: number): Shot {
  return {
    eye: a.eye.clone().lerp(b.eye, t),
    target: a.target.clone().lerp(b.target, t),
    fov: THREE.MathUtils.lerp(a.fov, b.fov, t),
    offset: [
      THREE.MathUtils.lerp(a.offset[0], b.offset[0], t),
      THREE.MathUtils.lerp(a.offset[1], b.offset[1], t),
    ],
    portraitLift: THREE.MathUtils.lerp(a.portraitLift ?? 0.17, b.portraitLift ?? 0.17, t),
  };
}

export class HeroRuntime {
  private readonly camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.08, 160);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly body = new THREE.Group();
  private current: Shot = shots.arcade;
  private move: Move | null = null;
  private orbitItem: MenuItem | null = null;
  private orbitStart = 0;
  private reduced = false;
  // Phones: a smaller orbit (the pixel ratio is capped at 1.5 everywhere).
  light = false;
  private disposed = false;
  private last = performance.now();
  private readonly scratch = new THREE.Vector3();
  boosterShot: Shot = shots.work;
  // When set, the scene draws only into this CSS-pixel rectangle (the cabinet CRT).
  screenRect: (() => ScreenRect | null) | null = null;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    context: WebGL2RenderingContext,
    private readonly scene: THREE.Scene,
    private readonly visual: Awaited<ReturnType<typeof loadRiderVisual>>,
    private readonly bay: ReturnType<typeof createBayScene>,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: true });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;

    const stop = new THREE.Group();
    stop.position.set(stage.x, 0, stage.z);
    stop.rotation.y = THREE.MathUtils.degToRad(stage.yaw);
    this.body.add(visual.root);
    stop.add(this.body);
    this.scene.add(stop);
    visual.setAttractPose?.(this.body, true);
    for (let i = 0; i < stage.settleFrames; i++) visual.update(neutral, 1 / 48);
    this.scene.updateMatrixWorld(true);
    this.boosterShot = this.findBoosters(stop);

    window.addEventListener("resize", this.resize);
    this.resize();
  }

  static async create(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true });
    if (!context) throw new Error("This browser does not provide WebGL 2.");
    const kit = await loadBayKit();
    const visual = await loadRiderVisual();
    const loaded = new Promise<void>((resolve) => {
      THREE.DefaultLoadingManager.onLoad = () => resolve();
      THREE.DefaultLoadingManager.onError = () => resolve();
    });
    const scene = new THREE.Scene();
    const cones = createCones();
    const bay = createBayScene(scene, cones, kit);
    bay.update(cones, false);
    bay.updateWindows(null, 0, true);
    // Wait for the sky and kiosk signs so the first frame isn't blank.
    await Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, 4000))]);
    return new HeroRuntime(canvas, context, scene, visual, bay);
  }

  private findBoosters(stop: THREE.Group): Shot {
    // The twin boosters sit on the chassis just above and behind the rear tyre.
    const tire = this.visual.root.getObjectByName("RearTire");
    if (!tire) return shots.work;
    const box = new THREE.Box3().setFromObject(tire, true);
    const centre = stop.worldToLocal(box.getCenter(new THREE.Vector3()));
    const pivot = new THREE.Vector3(centre.x, box.max.y + 0.12, centre.z - 0.12);
    const eye = new THREE.Vector3()
      .setFromSphericalCoords(1.45, THREE.MathUtils.degToRad(84), THREE.MathUtils.degToRad(180))
      .add(pivot);
    return { eye: toWorld(eye), target: toWorld(pivot.clone()), fov: 40, offset: [-0.24, 0.02], portraitLift: 0.08 };
  }

  start() {
    this.last = performance.now();
    this.renderer.setAnimationLoop(this.frame);
  }

  setReducedMotion(reduced: boolean) {
    this.reduced = reduced;
  }

  /** Move the camera to a shot. duration 0 cuts. orbit starts once it lands. */
  goTo(to: Shot, duration: number, orbitItem: MenuItem | null) {
    const now = performance.now();
    if (this.reduced || duration <= 0) {
      this.current = to;
      this.move = null;
      this.orbitItem = this.reduced ? null : orbitItem;
      this.orbitStart = now;
      return;
    }
    this.move = { from: this.sample(now), to, start: now, duration, orbit: orbitItem };
    this.orbitItem = null;
  }

  focus(item: MenuItem, duration = 120) {
    this.goTo(shots[item], duration, item);
  }

  private sample(now: number): Shot {
    if (this.move) {
      const t = Math.min(1, (now - this.move.start) / this.move.duration);
      return lerpShot(this.move.from, this.move.to, ease(t));
    }
    if (this.orbitItem) {
      const eye = orbitEye(this.current, this.orbitItem, (now - this.orbitStart) / 1000, this.scratch.clone(), this.light ? 0.5 : 1);
      return { ...this.current, eye };
    }
    return this.current;
  }

  private readonly frame = (time: number) => {
    if (this.disposed) return;
    const delta = Math.min(0.1, (time - this.last) / 1000);
    this.last = time;
    const now = performance.now();
    if (this.move && now - this.move.start >= this.move.duration) {
      this.current = this.move.to;
      this.orbitItem = this.move.orbit;
      this.orbitStart = now;
      this.move = null;
    }
    if (!this.reduced) this.visual.update(neutral, delta);
    const shot = this.sample(now);

    const width = window.innerWidth;
    const height = window.innerHeight;
    const rect = this.screenRect?.() ?? { left: 0, top: 0, width, height };
    this.renderer.setScissorTest(false);
    this.renderer.clear();
    if (rect.width < 1 || rect.height < 1) return;
    this.renderer.setScissorTest(true);
    const bottom = height - rect.top - rect.height;
    this.renderer.setViewport(rect.left, bottom, rect.width, rect.height);
    const clipLeft = Math.max(0, rect.left);
    const clipBottom = Math.max(0, bottom);
    this.renderer.setScissor(
      clipLeft,
      clipBottom,
      Math.max(0, Math.min(width, rect.left + rect.width) - clipLeft),
      Math.max(0, Math.min(height, bottom + rect.height) - clipBottom),
    );

    const camera = this.camera;
    const aspect = rect.width / rect.height;
    // Portrait keeps the R2 camera but widens the view so the landscape frame's
    // height spans the screen's width, and centres the rider above the menu.
    const portrait = aspect < 1;
    const fov = portrait ? THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(shot.fov / 2)) / aspect)) : shot.fov;
    const offset = portrait ? [0, shot.portraitLift ?? 0.17] : shot.offset;
    camera.fov = fov;
    camera.aspect = aspect;
    camera.position.copy(shot.eye);
    camera.lookAt(shot.target);
    camera.setViewOffset(rect.width, rect.height, offset[0] * rect.width, offset[1] * rect.height, rect.width, rect.height);
    camera.updateProjectionMatrix();
    this.renderer.render(this.scene, camera);
  };

  private readonly resize = () => {
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.canvas.style.width = "100%";
    this.canvas.style.height = "100%";
  };

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    window.removeEventListener("resize", this.resize);
    this.bay.dispose();
    this.visual.dispose();
    this.scene.clear();
    this.renderer.dispose();
  }
}
