import assert from 'node:assert/strict';
import test from 'node:test';
import { RooftopRun, ROUND_SECONDS, SEED_GOAL } from './course.ts';

test('the authored course has a clean route to the seed goal and finish', () => {
  const run = new RooftopRun();
  let finishes = 0;
  while (!run.finished && run.time < ROUND_SECONDS + 2) {
    const next = run.objects.find(object => object.state === 'ready');
    const options = next ? run.objects.filter(object => object.distance === next.distance) : [];
    const target = options.find(object => object.kind === 'seed') ?? options.find(object => object.kind === 'arch');
    const lane = target?.lane ?? (next?.lane === 0 ? 1 : 0);
    if (run.step(1 / 60, lane, target?.kind === 'arch').finish) finishes++;
  }
  assert.equal(run.bumps, 0);
  assert.ok(run.seeds >= SEED_GOAL);
  assert.ok(Math.abs(run.time - ROUND_SECONDS) < .04);
  assert.equal(run.progress, 1);
  assert.equal(finishes, 1);
  assert.equal(run.step(1 / 60, 0, false).finish, false);
});

test('staying upright in the center takes hits but still finishes', () => {
  const run = new RooftopRun();
  while (!run.finished && run.time < ROUND_SECONDS + 8) run.step(1 / 60, 0, false);
  assert.ok(run.finished);
  assert.ok(run.bumps > 0);
  assert.ok(run.time > ROUND_SECONDS);
  assert.ok(run.seeds < SEED_GOAL);
  assert.ok(run.objects.some(object => object.kind === 'arch' && object.state === 'hit'));
});

test('trail worlds replace planters with jumpable hurdles and preserve collectibles', () => {
  for (const theme of ['bunny', 'jungle']) {
    const run = new RooftopRun(theme);
    assert.ok(run.objects.some(object => object.kind === 'hurdle'));
    assert.ok(!run.objects.some(object => object.kind === 'planter'));
    assert.ok(run.objects.filter(object => object.kind === 'seed').length >= SEED_GOAL);
    run.requestJump();
    run.step(.3, 0, false);
    assert.ok(run.jump > .9);
    run.step(.5, 0, false);
    assert.equal(run.jump, 0);
  }
});

test('a timed jump clears a hurdle while an upright runner hits it', () => {
  for (const jumping of [false, true]) {
    const run = new RooftopRun('bunny');
    const hurdle = run.objects.find(object => object.kind === 'hurdle');
    let requested = false;
    while (hurdle.state === 'ready') {
      if (jumping && !requested && hurdle.distance - run.distance < run.speed * .35) {
        run.requestJump();
        requested = true;
      }
      run.step(1 / 60, hurdle.lane, false);
    }
    assert.equal(hurdle.state, jumping ? 'passed' : 'hit');
  }
});

test('collection bonus expires and a finished run cannot jump', () => {
  const run = new RooftopRun('jungle');
  run.activateMagnet();
  assert.equal(run.magnet, 2.5);
  run.step(2.6, 0, false);
  assert.equal(run.magnet, 0);
  run.finished = true;
  run.requestJump();
  run.activateMagnet();
  assert.equal(run.magnet, 0);
});
