import * as THREE from "three";
import type { RideControlMode, RoadStop, SceneCommand, SceneEvent } from "../_lib/scene-contract";
import { JoltRidePhysics } from "../_ride-lab/JoltRidePhysics";
import { DEFAULT_RIDE_LAB_TUNING as tuning } from "../_ride-lab/rideLabTuning";
import type { RideLabSnapshot } from "../_ride-lab/rideLabTypes";
import { loadRiderVisual } from "./riderVisual";
import { createWallDetector, end, halfWidth, kioskZone, nearbySection, roadBounds, start } from "./bayRoad";
import { createBayScene, loadBayKit } from "./bayScene";
import { createCones, stepCone } from "./coneContact";
import { InputController } from "./inputController";
import { createKioskApproach } from "./kioskApproach";
import { createRideAudio } from "./rideAudio";
import type { RideInput } from "./rideTypes";

type MallRideRuntimeOptions = {
  canvas: HTMLCanvasElement;
  controlSurface: HTMLElement;
  onEvent: (event: SceneEvent) => void;
};

export type RideDebugSnapshot = {
  mode: RideControlMode;
  speedKph: number;
  position: { x: number; z: number };
  camera: { x: number; y: number; z: number };
  groundedWheels: number;
  tippedCones: number;
  drawCalls: number;
  triangles: number;
  startupMs: number;
  firstFrameMs: number;
  averageRenderMs: number;
  peakRenderMs: number;
  reducedMotion: boolean;
  contextStatus: "active" | "lost" | "disposed";
};

export class MallRideRuntime {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(51, 1, 0.08, 160);
  private readonly renderer: THREE.WebGLRenderer;
  private readonly vehicle = new THREE.Group();
  private cones = createCones();
  private detectWall = createWallDetector();
  private soundedKiosk: RoadStop | null = null;
  private readonly audio = createRideAudio(() => this.publishSound());
  private readonly approach: ReturnType<typeof createKioskApproach>;
  private readonly bay: ReturnType<typeof createBayScene>;
  private readonly input: InputController;
  private readonly resizeObserver: ResizeObserver;
  private snapshot: RideLabSnapshot;
  private stop: RoadStop | null = null;
  private parked = false;
  private hint: "waiting" | "visible" | "done" = "waiting";
  private readonly forward = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private readonly startTime = performance.now();
  private mode: RideControlMode = "attract";
  private rideProjection = false;
  private reducedMotion = false;
  private lastFrameTime = performance.now();
  private accumulator = 0;
  private disposed = false;
  private contextLost = false;
  private renderSamples = 0;
  private renderTimeTotal = 0;
  private peakRenderMs = 0;
  private startupMs = 0;
  private firstFrameMs = 0;
  private firstFrameRendered = false;
  private disposedSnapshot: RideDebugSnapshot | null = null;

  private constructor(
    private readonly options: MallRideRuntimeOptions,
    context: WebGL2RenderingContext,
    private readonly physics: JoltRidePhysics,
    private readonly createStartedAt: number,
    kit: THREE.Group,
    private readonly visual: Awaited<ReturnType<typeof loadRiderVisual>>,
  ) {
    this.approach = createKioskApproach(options.controlSurface, options.onEvent);
    this.bay = createBayScene(this.scene, this.cones, kit);
    this.renderer = new THREE.WebGLRenderer({
      canvas: options.canvas,
      context,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.vehicle.add(this.visual.root);
    this.scene.add(this.vehicle);
    this.snapshot = this.physics.snapshot();
    this.updateVisuals(0);

    this.input = new InputController(options.controlSurface);
    this.input.setEnabled(false);
    options.controlSurface.tabIndex = -1;
    options.controlSurface.style.pointerEvents = "none";
    options.controlSurface.dataset.controlMode = this.mode;
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(options.controlSurface);
    options.canvas.addEventListener("webglcontextlost", this.onContextLost);
    options.canvas.addEventListener(
      "webglcontextrestored",
      this.onContextRestored,
    );
    options.controlSurface.addEventListener("keydown", this.onControlSurfaceKeyDown);
    options.controlSurface.addEventListener("focusout", this.onControlSurfaceBlur);
    document.addEventListener("visibilitychange", this.onVisibilityChange);
    document.addEventListener("freeze", this.suspendRide);

    this.resize();
  }

  static async create(options: MallRideRuntimeOptions) {
    const createStartedAt = performance.now();
    performance.mark("mall:runtime-import-start");
    const context = options.canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    if (!context) throw new Error("This browser does not provide WebGL 2.");
    const physics = await JoltRidePhysics.create(tuning, roadBounds);
    try {
      const kit = await loadBayKit();
      const visual = await loadRiderVisual();
      return new MallRideRuntime(options, context, physics, createStartedAt, kit, visual);
    } catch (error) {
      physics.dispose();
      throw error;
    }
  }

  start() {
    if (this.disposed) return;
    performance.mark("mall:critical-assets-ready");
    this.startupMs = performance.now() - this.createStartedAt;
    this.lastFrameTime = performance.now();
    this.renderer.setAnimationLoop(this.frame);
    this.publishSound();
    this.options.onEvent({ type: "runtime-ready" });
  }

  private publishSound() {
    this.options.onEvent({ type: "sound-state", state: this.audio.getState(), muted: this.audio.isMuted() });
  }

  dispatch(command: SceneCommand) {
    if (this.disposed) return;
    switch (command.type) {
      case "set-control-mode":
        this.setMode(command.mode);
        break;
      case "set-motion-mode":
        this.reducedMotion = command.mode === "reduced";
        break;
      case "reset-ride":
        this.resetRide();
        if (this.mode === "driving") this.options.controlSurface.focus({ preventScroll: true });
        break;
      case "coin-audio":
        this.audio.activate();
        this.audio.cue("coin");
        break;
      case "park-at-kiosk":
        if (this.mode !== "driving" || !this.stop || this.stop === "lookout") return;
        this.parked = true;
        this.audio.open();
        this.setMode("paused");
        break;
      case "set-muted":
        this.audio.setMuted(command.muted);
        if (!command.muted) this.audio.activate();
        this.publishSound();
        break;
      case "focus-poi":
        break;
    }
  }

  setVirtualInput(input: Partial<RideInput>) {
    this.input.setVirtual(input);
  }

  getDebugSnapshot(): RideDebugSnapshot {
    if (this.disposedSnapshot) return this.disposedSnapshot;
    const { position, horizontalSpeedMps, wheelContacts } = this.snapshot;
    return {
      mode: this.mode,
      speedKph: horizontalSpeedMps * 3.6,
      position: { x: position.x, z: position.z },
      groundedWheels: wheelContacts,
      tippedCones: this.cones.filter(cone => cone.remaining > 0).length,
      camera: {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
      },
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      startupMs: this.startupMs,
      firstFrameMs: this.firstFrameMs,
      averageRenderMs:
        this.renderSamples === 0 ? 0 : this.renderTimeTotal / this.renderSamples,
      peakRenderMs: this.peakRenderMs,
      reducedMotion: this.reducedMotion,
      contextStatus: this.disposed
        ? "disposed"
        : this.contextLost
          ? "lost"
          : "active",
    };
  }

  resetPerformanceMetrics() {
    this.renderSamples = 0;
    this.renderTimeTotal = 0;
    this.peakRenderMs = 0;
  }

  dispose() {
    if (this.disposed) return;
    this.disposedSnapshot = {
      ...this.getDebugSnapshot(),
      contextStatus: "disposed",
    };
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.input.dispose();
    this.audio.dispose();
    this.options.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    this.options.canvas.removeEventListener(
      "webglcontextrestored",
      this.onContextRestored,
    );
    this.options.controlSurface.removeEventListener("keydown", this.onControlSurfaceKeyDown);
    this.options.controlSurface.removeEventListener("focusout", this.onControlSurfaceBlur);
    delete this.options.controlSurface.dataset.controlMode;
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    document.removeEventListener("freeze", this.suspendRide);
    this.physics.dispose();
    this.bay.dispose();
    this.visual.dispose();
    this.scene.clear();
    this.renderer.dispose();
  }

  private readonly frame = (time: number) => {
    if (this.disposed || this.contextLost) return;
    const renderStartedAt = performance.now();
    const frameDelta = THREE.MathUtils.clamp((time - this.lastFrameTime) / 1000, 0, 0.1);
    this.lastFrameTime = time;

    if (this.mode === "driving" && !document.hidden) {
      this.accumulator += frameDelta;
      let steps = 0;
      while (this.accumulator >= tuning.fixedStep && steps < tuning.maxCatchUpSteps) {
        this.fixedUpdate(this.input.read());
        this.accumulator -= tuning.fixedStep;
        steps += 1;
      }
      if (steps === tuning.maxCatchUpSteps) this.accumulator = 0;
    }
    this.updateVisuals(this.mode === "paused" ? 0 : frameDelta);
    this.renderer.render(this.scene, this.camera);
    const renderTime = performance.now() - renderStartedAt;
    this.renderSamples += 1;
    this.renderTimeTotal += renderTime;
    this.peakRenderMs = Math.max(this.peakRenderMs, renderTime);
    if (!this.firstFrameRendered) {
      this.firstFrameRendered = true;
      this.firstFrameMs = performance.now() - this.createStartedAt;
      performance.mark("mall:first-interactive-frame");
    }
  };

  private fixedUpdate(input: RideInput) {
    if (input.reset) {
      this.resetRide();
      return;
    }
    if (this.parked && !input.throttle && !input.brakeReverse) return;
    this.parked = false;
    const previous = this.snapshot;
    this.snapshot = this.physics.step({
      throttle: input.throttle, brake: input.brakeReverse, steer: input.steer,
      reset: false, aerialAction: false,
    });
    this.visual.update(this.snapshot, tuning.fixedStep, previous.horizontalSpeedMps);
    this.audio.setDrive(this.snapshot.horizontalSpeedMps, this.snapshot.intent.throttle);
    for (const cone of this.cones) {
      if (stepCone(cone, previous, this.snapshot, tuning.fixedStep)) this.audio.cue("cone");
    }
    const impact = this.detectWall(this.physics);
    if (impact) this.audio.cue("wall", Math.min(1, impact / 10));
    const distance = this.snapshot.position.z;
    if (this.hint === "waiting" && distance >= 30) {
      this.hint = "visible";
      this.options.onEvent({ type: "stop-hint", visible: true });
    }
    if (distance >= 90 || distance < 30) this.dismissHint();
    const stop = nearbySection(this.snapshot);
    const zone = kioskZone(this.snapshot.position);
    this.approach.step(previous.position.z, this.snapshot.position.z, stop, performance.now(), zone);
    if (this.soundedKiosk && this.soundedKiosk !== zone) this.soundedKiosk = null;
    if (stop && stop !== "lookout" && stop !== this.soundedKiosk) {
      this.audio.cue("kiosk");
      this.soundedKiosk = stop;
    }
    this.publishStop(stop);
  }

  private publishStop(stop: RoadStop | null) {
    if (this.stop === stop) return;
    const surface = this.options.controlSurface;
    if (this.mode === "driving" && surface.querySelector("[data-road-stop] :focus")) {
      surface.focus({ preventScroll: true });
    }
    this.stop = stop;
    this.options.onEvent({ type: "nearby-section", id: stop });
  }

  private dismissHint() {
    if (this.hint !== "visible") return;
    this.hint = "done";
    this.options.onEvent({ type: "stop-hint", visible: false });
  }

  private resetRide() {
    this.dismissHint();
    this.hint = "waiting";
    this.parked = false;
    this.approach.reset();
    this.audio.reset();
    this.soundedKiosk = null;
    this.detectWall = createWallDetector();
    this.physics.reset();
    this.visual.reset();
    this.snapshot = this.physics.snapshot();
    this.cones = createCones();
    this.publishStop(null);
    this.bay.updateWindows(null, 0, true);
    this.updateVisuals(0);
  }

  private updateVisuals(delta: number) {
    const { position, rotation } = this.snapshot;
    this.vehicle.position.set(position.x, position.y, position.z);
    this.vehicle.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
    this.visual.setAttractPose?.(this.vehicle, !this.rideProjection);
    if (this.mode === "attract" && !this.reducedMotion) this.visual.update(this.snapshot, delta);
    this.bay.update(this.cones, this.reducedMotion);
    this.bay.updateWindows(this.stop, delta, this.reducedMotion);
    if (this.mode === "paused") return;

    this.forward.set(0, 0, 1).applyQuaternion(this.vehicle.quaternion);
    this.forward.y = 0;
    this.forward.normalize();
    this.desired.copy(this.vehicle.position).addScaledVector(this.forward, -5.7);
    if (!this.rideProjection) {
      const orbit = this.reducedMotion ? 0 : Math.sin((performance.now() - this.startTime) / 3500) * 0.35;
      this.desired.x += -2.1 + orbit;
    }
    this.desired.x = THREE.MathUtils.clamp(this.desired.x, -halfWidth + 0.35, halfWidth - 0.35);
    this.desired.z = THREE.MathUtils.clamp(this.desired.z, start + 0.5, end - 0.5);
    this.desired.y = 2.45;
    this.camera.position.lerp(this.desired, delta && !this.reducedMotion ? 1 - Math.exp(-12 * delta) : 1);
    this.aim.copy(this.vehicle.position).addScaledVector(this.forward, 1.1);
    this.aim.y = 1.28;
    this.camera.lookAt(this.aim);
    this.approach.project(this.camera, this.reducedMotion, performance.now());
  }

  private setMode(mode: RideControlMode) {
    const changed = this.mode !== mode;
    this.mode = mode;
    if (mode === "paused" && !this.parked) this.audio.pause();
    if (mode === "driving" && !document.hidden) {
      if (this.parked) this.audio.activate();
      else this.audio.resume();
    }
    if (mode !== "paused") this.rideProjection = mode === "driving";
    this.updateProjection();
    this.options.controlSurface.dataset.controlMode = mode;
    this.input.setEnabled(mode === "driving");
    this.options.controlSurface.tabIndex = mode === "driving" ? 0 : -1;
    this.options.controlSurface.style.pointerEvents = mode === "driving" ? "auto" : "none";
    if (mode === "driving") this.options.controlSurface.focus({ preventScroll: true });
    if (mode !== "driving") {
      this.dismissHint();
      this.approach.dismiss();
      this.accumulator = 0;
      if (!this.parked) {
        this.publishStop(null);
        this.bay.updateWindows(null, 0, true);
      }
    }
    if (changed && mode === "attract") this.resetRide();
    if (changed) {
      this.options.onEvent({ type: "control-mode-changed", mode });
    }
  }

  private updateProjection() {
    const narrowPortrait = this.camera.aspect < 1 && this.options.controlSurface.clientWidth < 520;
    this.camera.zoom = narrowPortrait && this.rideProjection ? 0.55 : 1;
    const height = this.options.controlSurface.clientHeight;
    const scale = height >= 388 && this.options.controlSurface.clientWidth >= 510 ? 2 : 1;
    const invitationHeight = height < 164 ? 26 : THREE.MathUtils.clamp(Math.floor(height / 4), 37 * scale + 4, 47 * scale);
    const orbitClearance = height * 0.193;
    const shift = invitationHeight + 6 - orbitClearance;
    if (!this.rideProjection && height && shift > 0) {
      const { aspect } = this.camera;
      this.camera.setViewOffset(aspect, 1, 0, shift / height, aspect, 1);
    } else {
      this.camera.clearViewOffset();
    }
  }

  private readonly resize = () => {
    const rect = this.options.controlSurface.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.renderer.setSize(rect.width, rect.height, false);
    this.options.canvas.style.width = "100%";
    this.options.canvas.style.height = "100%";
    this.camera.aspect = rect.width / rect.height;
    this.updateProjection();
    if (this.firstFrameRendered && !this.contextLost) this.renderer.render(this.scene, this.camera);
  };

  private readonly onContextLost = (event: Event) => {
    event.preventDefault();
    if (this.disposed || this.contextLost) return;
    this.contextLost = true;
    this.setMode("paused");
    this.options.onEvent({
      type: "runtime-interrupted",
      reason: "The 3D view is restoring its graphics context.",
    });
  };

  private readonly onContextRestored = () => {
    if (this.disposed || !this.contextLost) return;
    this.contextLost = false;
    this.renderer.resetState();
    this.resize();
    this.lastFrameTime = performance.now();
    this.accumulator = 0;
    performance.mark("mall:webgl-context-restored");
    this.options.onEvent({ type: "runtime-ready" });
  };

  private readonly suspendRide = () => {
    this.audio.pause();
    if (this.mode === "driving") this.setMode("attract");
  };

  private readonly onVisibilityChange = () => {
    if (document.hidden) this.suspendRide();
    else if (this.mode === "driving") this.audio.resume();
  };

  private readonly onControlSurfaceKeyDown = (event: KeyboardEvent) => {
    if (event.code !== "Escape" || this.mode !== "driving") return;
    event.preventDefault();
    this.setMode("attract");
  };

  private readonly onControlSurfaceBlur = (event: FocusEvent) => {
    if (
      event.relatedTarget instanceof Node &&
      this.options.controlSurface.contains(event.relatedTarget)
    ) {
      return;
    }
    if (this.mode === "driving") this.setMode("attract");
  };
}
