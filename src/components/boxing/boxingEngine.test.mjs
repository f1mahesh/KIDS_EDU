import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxingBagEngine, speedToMetrics } from './boxingEngine.ts';

test('fast hand punch near the bag lands a hit, measures power/speed, and swings in 3D', () => {
  const engine = new BoxingBagEngine();
  const bag = engine.getBagCenter();

  // Initial hand position just left of the bag
  assert.equal(engine.trackHand(0, { x: bag.x - 0.12, y: bag.y }, true, 1000, 0.14), null);

  // Fast punch across the bag in 50ms
  const hit = engine.trackHand(0, { x: bag.x + 0.04, y: bag.y }, true, 1050, 0.16);
  assert.ok(hit, 'expected a punch to register');
  assert.ok(hit.power >= 50 && hit.power <= 100);
  assert.ok(hit.speedMph >= 20 && hit.speedMph <= 99);
  assert.equal(engine.punches, 1);
  assert.equal(engine.combo, 1);
  assert.ok(engine.angularVel > 0, 'bag should swing right after rightward punch');
  assert.ok(engine.depthVel > 0, 'bag should push back into depth on punch');
  assert.ok(engine.dentAmount > 0, 'bag should dent at the impact spot');

  // Step physics forward and confirm the bag moves in both angle & depth, then settles
  engine.step(0.05, 1100);
  assert.ok(engine.angle > 0, 'bag angle should change after impulse');
  assert.ok(engine.depthZ > 0, 'bag depth should push back after impulse');
  for (let t = 1150; t <= 5000; t += 50) {
    engine.step(0.05, t);
  }
  assert.ok(Math.abs(engine.angle) < 0.08, 'bag should settle back toward vertical');
  assert.ok(Math.abs(engine.depthZ) < 0.08, 'bag depth should settle back to rest');
  assert.equal(engine.combo, 0, 'combo should reset after idle window');
});

test('forward jab toward camera registers via palm span expansion even with minimal 2D movement', () => {
  const engine = new BoxingBagEngine();
  const bag = engine.getBagCenter();

  assert.equal(engine.trackHand(0, { x: bag.x, y: bag.y }, true, 1000, 0.12), null);
  // Hand stays centered in 2D but palm span expands rapidly as fist punches toward camera
  const hit = engine.trackHand(0, { x: bag.x + 0.005, y: bag.y }, true, 1050, 0.17);
  assert.ok(hit, 'expected straight-on forward jab to register');
  assert.ok(hit.power >= 50);
  assert.ok(engine.depthVel > 0.5);
});

test('anti-retract prevents double-hit while pulling hand back, then resets after slowing down', () => {
  const engine = new BoxingBagEngine();
  const bag = engine.getBagCenter();

  engine.trackHand(0, { x: bag.x - 0.1, y: bag.y }, true, 1000, 0.14);
  const first = engine.trackHand(0, { x: bag.x, y: bag.y }, true, 1040, 0.15);
  assert.ok(first);

  // Fast retraction across the bag 150ms later should NOT double-trigger
  const retract = engine.trackHand(0, { x: bag.x - 0.06, y: bag.y }, true, 1190, 0.14);
  assert.equal(retract, null);
  assert.equal(engine.punches, 1);

  // Hand pauses/slows down away from bag to reset to ready
  engine.trackHand(0, { x: bag.x - 0.25, y: bag.y }, true, 1300, 0.14);
  engine.trackHand(0, { x: bag.x - 0.25, y: bag.y }, true, 1400, 0.14);
  const second = engine.trackHand(0, { x: bag.x, y: bag.y }, true, 1460, 0.16);
  assert.ok(second, 'expected second punch after resetting guard');
  assert.equal(engine.punches, 2);
});

test('targets mode awards 2x combo and blitz mode ends after 30s', () => {
  const engine = new BoxingBagEngine();
  engine.mode = 'targets';
  engine.targetZone = 'center';
  const bag = engine.getBagCenter();
  const res = engine.applyHit(0, 80, 72, 1.0, 0, bag.x, bag.y, 1000);
  assert.equal(res.hitTarget, true);
  assert.equal(engine.combo, 2);
  assert.equal(engine.targetHits, 1);

  engine.startBlitz();
  assert.equal(engine.blitzActive, true);
  let ended = false;
  for (let i = 0; i < 620; i++) {
    if (engine.step(0.05, 2000 + i * 50)) ended = true;
  }
  assert.equal(ended, true);
  assert.equal(engine.blitzActive, false);
  assert.equal(engine.blitzFinished, true);
});

test('higher calculated force and lower hit position produce stronger bag recoil and whip', () => {
  const lightHit = new BoxingBagEngine();
  const bagA = lightHit.getBagCenter();
  lightHit.applyHit(0, 25, 20, 1.0, 0, bagA.x, bagA.y, 1000);

  const heavyLowHit = new BoxingBagEngine();
  const bagB = heavyLowHit.getBagCenter();
  heavyLowHit.applyHit(0, 95, 88, 1.0, 0, bagB.x, bagB.y + 0.14, 1000);

  assert.ok(heavyLowHit.depthVel > lightHit.depthVel * 2, 'stronger force pushes bag much deeper');
  assert.ok(Math.abs(heavyLowHit.whipVel) > Math.abs(lightHit.whipVel) * 2, 'low heavy hit whips bottom more');
  assert.ok(heavyLowHit.dentAmount > lightHit.dentAmount, 'stronger punch creates deeper dent');
  assert.ok(heavyLowHit.dentY > 0.4, 'dent tracks lower impact point');
});

test('slow hand movement near the bag does not register a false punch', () => {
  const engine = new BoxingBagEngine();
  const bag = engine.getBagCenter();

  engine.trackHand(0, { x: bag.x - 0.02, y: bag.y }, false, 1000, 0.14);
  const hit = engine.trackHand(0, { x: bag.x, y: bag.y }, false, 1500, 0.14);
  assert.equal(hit, null);
  assert.equal(engine.punches, 0);
});

test('closed fist gives higher power than open palm at the same speed', () => {
  const open = speedToMetrics(1.6, false);
  const fist = speedToMetrics(1.6, true);
  assert.ok(fist.power > open.power);
  assert.ok(fist.speedMph >= open.speedMph);
});

test('ultra-fast punch sweeping across the bag in one frame still registers', () => {
  const engine = new BoxingBagEngine();
  const bag = engine.getBagCenter();

  assert.equal(engine.trackHand(0, { x: bag.x - 0.28, y: bag.y }, true, 1000, 0.14, 1000), null);
  const hit = engine.trackHand(0, { x: bag.x + 0.28, y: bag.y }, true, 1040, 0.14, 1040);
  assert.ok(hit, 'fast sweep across the bag should register even if endpoints are outside bag');
  assert.ok(hit.power >= 85);
});

test('slight hand movement, span jitter, and stale tracking gaps do not trigger punches', () => {
  const engine = new BoxingBagEngine();
  const bag = engine.getBagCenter();

  // Slight fidgeting near bag
  engine.trackHand(0, { x: bag.x, y: bag.y }, false, 1000, 0.14, 1000);
  assert.equal(engine.trackHand(0, { x: bag.x + 0.015, y: bag.y }, false, 1035, 0.15, 1035), null);
  assert.equal(engine.trackHand(0, { x: bag.x + 0.025, y: bag.y }, false, 1070, 0.14, 1070), null);

  // Stale gap (>150ms) should reset instead of computing a jump punch
  assert.equal(engine.trackHand(0, { x: bag.x + 0.25, y: bag.y }, true, 1300, 0.14, 1300), null);
  assert.equal(engine.punches, 0);
});
