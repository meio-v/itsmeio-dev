import assert from 'node:assert/strict';
import test from 'node:test';
import { createRideAudio } from './rideAudio.ts';

function setup() {
  const calls: string[] = [];
  const context = {
    state: 'running',
    onstatechange: () => {},
    resume: async () => { calls.push('resume'); },
    close: async () => { calls.push('close'); },
  };
  const audio = createRideAudio(undefined, () => {
    calls.push('create');
    return context as unknown as AudioContext;
  }, () => ({
    cue: (name: string, strength = 1) => calls.push(`${name}:${strength}`),
    setDrive: (speed: number, load: number) => calls.push(`drive:${speed}:${load}`),
    reset: () => calls.push('reset'),
  }));
  return { audio, context, calls };
}

test('gesture starts one context; muted frames restore only the current drive', () => {
  const { audio, calls } = setup();
  audio.setMuted(true);
  audio.activate();
  audio.cue('coin');
  assert.deepEqual(calls, []);
  audio.setMuted(false);
  audio.activate();
  audio.cue('coin');
  assert.deepEqual(calls, ['create', 'coin:1']);
  audio.setMuted(true);
  audio.setDrive(6, .5);
  audio.cue('wall', .8);
  audio.setMuted(false);
  audio.activate();
  assert.deepEqual(calls.slice(2), ['reset', 'drive:6:0.5']);
  audio.dispose();
  audio.activate();
  assert.equal(calls.at(-1), 'close');
});

test('Open survives normal exit cleanup, but never pause or a fresh entry', () => {
  const { audio, calls } = setup();
  audio.activate();
  audio.open();
  audio.reset();
  audio.cue('cone');
  audio.setDrive(7, 1);
  assert.deepEqual(calls, ['create', 'reset', 'open:1']);
  audio.pause();
  audio.cue('coin');
  assert.equal(calls.at(-1), 'reset');
  audio.activate();
  audio.cue('coin');
  assert.equal(calls.at(-1), 'coin:1');
});

test('a suspended entry can start only its coin; reset cancels pending entry', async () => {
  const { audio, context, calls } = setup();
  context.state = 'suspended';
  audio.activate();
  audio.cue('coin');
  audio.cue('wall');
  assert.equal(audio.getState(), 'starting');
  context.state = 'running';
  await Promise.resolve();
  assert.equal(audio.getState(), 'on');
  assert.deepEqual(calls, ['create', 'resume', 'coin:1']);
  context.state = 'suspended';
  context.onstatechange();
  assert.equal(audio.getState(), 'blocked');
  audio.activate();
  audio.cue('coin');
  audio.reset();
  context.state = 'running';
  await Promise.resolve();
  assert.equal(calls.filter(call => call === 'coin:1').length, 1);
});

test('unavailable audio stays silent and retryable', () => {
  const audio = createRideAudio(undefined, () => { throw new Error('unavailable'); });
  audio.activate();
  assert.equal(audio.getState(), 'blocked');
  audio.cue('coin');
  audio.dispose();
});

test('a failed resume drops the entry sound and never replays it on retry', async () => {
  const { audio, context, calls } = setup();
  context.state = 'suspended';
  context.resume = async () => { throw new Error('denied'); };
  audio.activate();
  audio.cue('coin');
  await Promise.resolve();
  assert.equal(audio.getState(), 'blocked');
  context.state = 'running';
  audio.activate();
  audio.cue('wall', .6);
  assert.deepEqual(calls, ['create', 'close', 'create', 'wall:0.6']);
});

test('pause drops impacts; resume restores drive only until reset', () => {
  const { audio, calls } = setup();
  audio.activate();
  audio.setDrive(5, .8);
  audio.pause();
  audio.cue('wall');
  audio.resume();
  audio.reset();
  audio.pause();
  audio.resume();
  assert.deepEqual(calls, ['create', 'drive:5:0.8', 'reset', 'drive:5:0.8', 'reset', 'reset']);
});
