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

type Ease = (t: number) => number;
type Move = { from: Shot; to: Shot; start: number; duration: number; orbit: MenuItem | null; ease: Ease; ramp: number };
export type ScreenRect = { left: number; top: number; width: number; height: number };
/** view: the rectangle the picture is projected into. clip: the part of it that is drawn.
 *  settle: 0–1, how far the framing has converged on the final viewport's own treatment. */
export type ScreenFrame = { view: ScreenRect; clip: ScreenRect; settle?: number };

const ease: Ease = (t) => 1 - Math.pow(1 - t, 3);
const smooth = (t: number) => t * t * (3 - 2 * t);

// CRT tube (dive 61). Barrel warp c·(1 + a·r² + b·r⁴): a clear centre, bowed edges. The picture is
// rendered with a margin so the warp never samples past its edge. Phones get a lighter tube.
const tube = {
  full: { warp: [0.03, 0.06], scan: 0.09, grade: 1, rim: 0.5 },
  light: { warp: [0.02, 0.04], scan: 0.06, grade: 0.75, rim: 0.4 },
} as const;
const margin = (warp: readonly [number, number]) => 1 + 2 * warp[0] + 4 * warp[1];

const crtVertex = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
// Sampled linear, graded in sRGB. Scanlines sit on drawing-buffer rows, so they never scale or crawl.
const crtFragment = /* glsl */ `
uniform sampler2D tScene;
uniform vec4 uView;
uniform vec2 uUsed;
uniform vec2 uWarp;
uniform float uMargin;
uniform float uScan;
uniform float uGrade;
uniform float uRim;
uniform float uLine;
uniform float uExposure;
uniform vec3 uFloor;
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
void main() {
  vec2 c = (gl_FragCoord.xy - uView.xy) / uView.zw * 2.0 - 1.0;
  float r2 = dot(c, c);
  vec2 w = c * (1.0 + uWarp.x * r2 + uWarp.y * r2 * r2);
  vec2 uv = (w / uMargin) * 0.5 + 0.5;
  // Exposure in linear light: the dive rolls the whole picture down together onto a tinted floor.
  vec3 lin = texture2D(tScene, clamp(uv, 0.0, 1.0) * uUsed).rgb;
  vec3 src = toSrgb(lin * uExposure + uFloor * (1.0 - uExposure));
  float l = dot(src, vec3(0.2126, 0.7152, 0.0722));
  // Cooler mint shadows, warm peach highlights, a touch more contrast.
  vec3 g = src + (1.0 - smoothstep(0.0, 0.5, l)) * vec3(-0.035, 0.03, 0.02);
  g = mix(g, g * vec3(1.07, 0.96, 0.86), smoothstep(0.45, 1.0, l));
  g = mix(vec3(l), g, 1.08);
  g = (g - 0.5) * 1.06 + 0.5;
  // Keep the yellow jacket yellow.
  float yellow = smoothstep(0.18, 0.4, min(src.r, src.g) - src.b) * smoothstep(0.35, 0.6, min(src.r, src.g));
  vec3 col = mix(src, mix(g, src, yellow), uGrade);
  // A soft dark rim along the tube edge.
  vec2 a = abs(w);
  float edge = smoothstep(0.7, 1.02, max(a.x, a.y)) * 0.6 + smoothstep(0.6, 1.6, r2) * 0.4;
  col *= 1.0 - uRim * edge;
  col *= 1.0 - uScan * step(mod(gl_FragCoord.y, uLine), 1.0);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

// Portrait weight for a picture still changing shape: 0 at 1.15:1 and wider, 1 at 0.85:1 and taller,
// so the framing passes square smoothly. A parked viewport keeps the original rule: portrait below 1:1.
const portraitWeight = (aspect: number) => smooth(THREE.MathUtils.clamp((1.15 - aspect) / 0.3, 0, 1));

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
  private orbitRamp = 0;
  private reduced = false;
  /** CRT tube strength, 0–1. The dive sheds it at the crest of the bloom. */
  crt = 1;
  /** Dive exposure ramp (linear light): from 1 down to `to` over `ms` from `start`, held until the tube is shed. */
  dim: { start: number; to: number; ms: number } | null = null;
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly post = new THREE.Scene();
  private readonly postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly postMaterial = new THREE.ShaderMaterial({
    vertexShader: crtVertex,
    fragmentShader: crtFragment,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tScene: { value: null },
      uView: { value: new THREE.Vector4() },
      uUsed: { value: new THREE.Vector2(1, 1) },
      uWarp: { value: new THREE.Vector2() },
      uMargin: { value: 1 },
      uScan: { value: 0 },
      uGrade: { value: 0 },
      uRim: { value: 0 },
      uLine: { value: 3 },
      uExposure: { value: 1 },
      uFloor: { value: new THREE.Vector3(0.006, 0.0025, 0.009) },
    },
  });
  // Phones: a smaller orbit (the pixel ratio is capped at 1.5 everywhere).
  light = false;
  private disposed = false;
  private last = performance.now();
  private readonly scratch = new THREE.Vector3();
  boosterShot: Shot = shots.work;
  // When set, the scene draws only into this CSS-pixel rectangle (the cabinet CRT).
  screenRect: (() => ScreenRect | ScreenFrame | null) | null = null;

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
    this.post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMaterial));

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

  /**
   * Move the camera to a shot. duration 0 cuts. orbit starts once it lands; orbitRamp (ms) eases
   * the orbit in from rest instead of starting it at full speed.
   */
  goTo(to: Shot, duration: number, orbitItem: MenuItem | null, options: { ease?: Ease; orbitRamp?: number } = {}) {
    const now = performance.now();
    if (this.reduced || duration <= 0) {
      this.current = to;
      this.move = null;
      this.orbitItem = this.reduced ? null : orbitItem;
      this.orbitStart = now;
      this.orbitRamp = 0;
      return;
    }
    this.move = { from: this.sample(now), to, start: now, duration, orbit: orbitItem, ease: options.ease ?? ease, ramp: options.orbitRamp ?? 0 };
    this.orbitItem = null;
  }

  focus(item: MenuItem, duration = 120) {
    this.goTo(shots[item], duration, item);
  }

  /** The item the camera is on or heading to. */
  heading(): MenuItem | null {
    return this.move ? this.move.orbit : this.orbitItem;
  }

  /** Land a running move now. */
  land() {
    if (this.move) this.arrive(performance.now());
  }

  private arrive(now: number) {
    if (!this.move) return;
    this.current = this.move.to;
    this.orbitItem = this.move.orbit;
    this.orbitRamp = this.move.ramp;
    this.orbitStart = now;
    this.move = null;
  }

  private sample(now: number): Shot {
    if (this.move) {
      const t = Math.min(1, (now - this.move.start) / this.move.duration);
      return lerpShot(this.move.from, this.move.to, this.move.ease(t));
    }
    if (this.orbitItem) {
      const ramp = this.orbitRamp > 0 ? smooth(Math.min(1, (now - this.orbitStart) / this.orbitRamp)) : 1;
      const eye = orbitEye(this.current, this.orbitItem, (now - this.orbitStart) / 1000, this.scratch.clone(), (this.light ? 0.5 : 1) * ramp);
      return { ...this.current, eye };
    }
    return this.current;
  }

  private readonly frame = (time: number) => {
    if (this.disposed) return;
    const delta = Math.min(0.1, (time - this.last) / 1000);
    this.last = time;
    const now = performance.now();
    if (this.move && now - this.move.start >= this.move.duration) this.arrive(now);
    if (!this.reduced) this.visual.update(neutral, delta);
    const shot = this.sample(now);

    const width = window.innerWidth;
    const height = window.innerHeight;
    const viewport = { left: 0, top: 0, width, height };
    const given = this.screenRect?.() ?? null;
    const view = given ? ("view" in given ? given.view : given) : viewport;
    const wanted = given && "clip" in given ? given.clip : view;
    const clip = {
      left: Math.max(0, wanted.left),
      top: Math.max(0, wanted.top),
      right: Math.min(width, wanted.left + wanted.width),
      bottom: Math.min(height, wanted.top + wanted.height),
    };
    const renderer = this.renderer;
    renderer.setRenderTarget(null);
    renderer.setScissorTest(false);
    renderer.clear();
    if (view.width < 1 || view.height < 1 || clip.right - clip.left < 1 || clip.bottom - clip.top < 1) return;

    const camera = this.camera;
    const aspect = view.width / view.height;
    // Landscape holds the shot's vertical field of view; portrait widens it so the landscape frame's
    // height spans the screen's width, and centres the rider above the menu. The two blend through
    // square, so a picture that changes shape mid-move never jumps.
    // During the dive the blend converges on the final viewport's treatment by the crossing, so a
    // near-square window parks on exactly its original portrait or landscape composition.
    const final = width < height ? 1 : 0;
    const settle = given && "settle" in given ? THREE.MathUtils.clamp(given.settle ?? 1, 0, 1) : given ? 0 : 1;
    const portrait = THREE.MathUtils.lerp(portraitWeight(aspect), final, smooth(settle));
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2)) * THREE.MathUtils.lerp(1, 1 / aspect, portrait);
    const offset = [
      THREE.MathUtils.lerp(shot.offset[0], 0, portrait),
      THREE.MathUtils.lerp(shot.offset[1], shot.portraitLift ?? 0.17, portrait),
    ];
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(tanHalf));
    camera.aspect = aspect;
    camera.position.copy(shot.eye);
    camera.lookAt(shot.target);

    const style = this.light ? tube.light : tube.full;
    const amount = THREE.MathUtils.clamp(this.crt, 0, 1);
    const scissorBottom = height - clip.bottom;
    if (amount <= 0) {
      camera.setViewOffset(view.width, view.height, offset[0] * view.width, offset[1] * view.height, view.width, view.height);
      camera.updateProjectionMatrix();
      renderer.setScissorTest(true);
      renderer.setViewport(view.left, height - view.top - view.height, view.width, view.height);
      renderer.setScissor(clip.left, scissorBottom, clip.right - clip.left, clip.bottom - clip.top);
      renderer.render(this.scene, camera);
      return;
    }

    // Tube: draw the shot with a margin into an offscreen picture, then warp and grade it into view.
    const warp: [number, number] = [style.warp[0] * amount, style.warp[1] * amount];
    const extra = margin(warp);
    const ratio = renderer.getPixelRatio();
    const target = this.ensureTarget();
    const pictureWidth = Math.min(target.width, Math.ceil(view.width * extra * ratio));
    const pictureHeight = Math.min(target.height, Math.ceil(view.height * extra * ratio));
    camera.setViewOffset(
      view.width,
      view.height,
      offset[0] * view.width - ((extra - 1) / 2) * view.width,
      offset[1] * view.height - ((extra - 1) / 2) * view.height,
      view.width * extra,
      view.height * extra,
    );
    camera.updateProjectionMatrix();
    target.viewport.set(0, 0, pictureWidth, pictureHeight);
    target.scissorTest = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(this.scene, camera);
    renderer.setRenderTarget(null);

    const uniforms = this.postMaterial.uniforms;
    uniforms.tScene.value = target.texture;
    uniforms.uView.value.set(view.left * ratio, (height - view.top - view.height) * ratio, view.width * ratio, view.height * ratio);
    uniforms.uUsed.value.set(pictureWidth / target.width, pictureHeight / target.height);
    uniforms.uWarp.value.set(warp[0], warp[1]);
    uniforms.uMargin.value = extra;
    uniforms.uScan.value = style.scan * amount;
    uniforms.uGrade.value = style.grade * amount;
    uniforms.uRim.value = style.rim * amount;
    uniforms.uLine.value = Math.max(2, Math.round(2 * ratio));
    const dim = this.dim;
    const k = dim ? smooth(THREE.MathUtils.clamp((performance.now() - dim.start) / dim.ms, 0, 1)) : 0;
    uniforms.uExposure.value = dim ? 1 - (1 - dim.to) * k : 1;
    renderer.setViewport(0, 0, width, height);
    renderer.setScissorTest(true);
    renderer.setScissor(clip.left, scissorBottom, clip.right - clip.left, clip.bottom - clip.top);
    renderer.render(this.post, this.postCamera);
  };

  /** Offscreen picture for the tube, big enough for the whole viewport plus the warp margin. */
  private ensureTarget() {
    const ratio = this.renderer.getPixelRatio();
    const extra = margin(tube.full.warp);
    const width = Math.ceil(window.innerWidth * ratio * extra);
    const height = Math.ceil(window.innerHeight * ratio * extra);
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(width, height, { samples: 4 });
      this.target.texture.colorSpace = THREE.SRGBColorSpace;
    } else if (this.target.width !== width || this.target.height !== height) {
      this.target.setSize(width, height);
    }
    return this.target;
  }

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
    this.target?.dispose();
    this.postMaterial.dispose();
    this.renderer.dispose();
  }
}
