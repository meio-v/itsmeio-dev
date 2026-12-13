import { createRideSynth } from './rideSynth.mjs';

export type RideAudioState = 'off' | 'starting' | 'on' | 'blocked';
export type RideAudio = ReturnType<typeof createRideAudio>;
type Cue = 'coin' | 'cone' | 'wall' | 'kiosk';
type Synth = {
  cue(name: Cue | 'open', strength?: number): void;
  setDrive(speed: number, throttle: number): void;
  reset(): void;
};

const preference = 'ride-with-me-muted';

function readMuted() {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(preference) === 'true';
  } catch {
    return false;
  }
}

export function createRideAudio(
  onState?: (state: RideAudioState) => void,
  makeContext = () => new AudioContext(),
  makeSynth: (context: AudioContext) => Synth = createRideSynth,
) {
  let context: AudioContext | undefined;
  let synth: Synth | undefined;
  let state: RideAudioState = 'off';
  let muted = readMuted();
  let disposed = false;
  let paused = false;
  let exiting = false;
  let pendingCoin = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let speed = 0;
  let throttle = 0;

  function publish(next: RideAudioState) {
    if (state === next || disposed) return;
    state = next;
    onState?.(next);
  }

  function close() {
    clearTimeout(timeout);
    pendingCoin = false;
    synth = undefined;
    if (!context) return;
    context.onstatechange = null;
    void context.close().catch(() => {});
    context = undefined;
  }

  function block() {
    close();
    publish(muted ? 'off' : 'blocked');
  }

  function play(action: (sound: Synth) => void) {
    if (!synth || muted || state !== 'on' || context?.state !== 'running') return;
    try {
      action(synth);
    } catch {
      block();
    }
  }

  function restoreDrive() {
    if (!paused && !exiting && (speed || throttle)) play(sound => sound.setDrive(speed, throttle));
  }

  function ready(target: AudioContext) {
    if (context !== target || muted || disposed || state === 'on') return;
    if (target.state !== 'running') return block();
    clearTimeout(timeout);
    try {
      synth ??= makeSynth(target);
    } catch {
      return block();
    }
    publish('on');
    if (pendingCoin) cue('coin');
    pendingCoin = false;
    restoreDrive();
  }

  function activate() {
    if (disposed) return;
    if (exiting) play(sound => sound.reset());
    exiting = paused = false;
    if (muted || state === 'starting') return;
    try {
      const target = context ??= makeContext();
      target.onstatechange = () => {
        if (target !== context) return;
        if (target.state === 'running') ready(target);
        else if (state !== 'starting') block();
      };
      if (target.state === 'running') return ready(target);
      publish('starting');
      timeout = setTimeout(block, 350);
      void target.resume().then(() => ready(target), () => {
        if (target === context && state === 'starting') block();
      });
    } catch {
      block();
    }
  }

  function setMuted(value: boolean) {
    if (disposed || muted === value) return;
    if (value) play(sound => sound.reset());
    muted = value;
    if (muted) {
      if (state === 'starting') close();
      publish('off');
    }
    try {
      window.localStorage.setItem(preference, String(value));
    } catch {
      return;
    }
  }

  function setDrive(horizontalSpeedMps: number, load: number) {
    if (disposed || paused || exiting) return;
    speed = horizontalSpeedMps;
    throttle = load;
    play(sound => sound.setDrive(speed, throttle));
  }

  function cue(name: Cue, strength = 1) {
    if (paused || exiting || disposed || muted) return;
    if (name === 'coin' && state === 'starting') pendingCoin = true;
    else play(sound => sound.cue(name, strength));
  }

  function reset() {
    speed = throttle = 0;
    pendingCoin = false;
    if (!exiting) play(sound => sound.reset());
  }

  function open() {
    if (exiting || paused || disposed) return;
    reset();
    exiting = true;
    play(sound => sound.cue('open'));
  }

  function pause() {
    paused = true;
    pendingCoin = false;
    play(sound => sound.reset());
  }

  function resume() {
    if (!paused || disposed) return;
    paused = false;
    restoreDrive();
  }

  function dispose() {
    disposed = true;
    state = 'off';
    close();
  }

  return { activate, setMuted, setDrive, cue, open, pause, resume, reset, dispose,
    getState: () => state, isMuted: () => muted };
}
