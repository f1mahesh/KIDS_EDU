import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BrickBreakerEngine } from './brickEngine.ts';

test('hand movement steers the paddle smoothly and upward flick triggers a Fire Smash', () => {
  const engine = new BrickBreakerEngine();
  engine.updateHand({ x: 0.72, y: 0.6 }, 1000, 0.14, 1000);
  engine.updateHand({ x: 0.72, y: 0.52 }, 1050, 0.14, 1050);

  for (let i = 0; i < 8; i++) engine.step(0.02, 1060 + i * 20);
  assert.ok(engine.paddleX > 0.64, 'paddle should glide smoothly toward tracked hand X');

  engine.balls[0].x = engine.paddleX;
  engine.balls[0].y = 0.82;
  engine.balls[0].vx = 0;
  engine.balls[0].vy = 0.5;
  engine.paddleVy = -1.2;

  const ev = engine.step(0.02, 1250);
  assert.equal(ev.paddleHit, true);
  assert.equal(ev.smashHit, true);
  assert.equal(engine.balls[0].fire, true);
  assert.ok(engine.balls[0].vy < -0.6);
});

test('ball hue cycles over time and level clear awaits hands-free gesture to advance', () => {
  const engine = new BrickBreakerEngine();
  const initialHue = engine.balls[0].hue;

  engine.bricks = [
    { id: 99, x: 0.44, y: 0.2, w: 0.12, h: 0.04, hp: 1, maxHp: 1, color: '#f43f5e' }
  ];
  engine.balls[0].x = 0.5;
  engine.balls[0].y = 0.26;
  engine.balls[0].vx = 0;
  engine.balls[0].vy = -0.6;

  const ev = engine.step(0.03, 1000);
  assert.notEqual(engine.balls[0].hue, initialHue, 'ball hue should shift continuously');
  assert.equal(ev.brickBroken, true);
  assert.equal(ev.levelCleared, true);
  assert.equal(engine.awaitingNextLevel, true);
  assert.equal(engine.level, 1);

  // Hold open palm for ~0.9s to advance hands-free
  let action = null;
  for (let i = 0; i < 25; i++) {
    action = engine.updateMenuGesture(true, 0.04) ?? action;
  }
  assert.equal(action, 'next');
  assert.equal(engine.awaitingNextLevel, false);
  assert.equal(engine.level, 2);
  assert.ok(engine.bricks.length > 0, 'level 2 should populate new bricks');
});

test('open palm gesture replays game hands-free on game over', () => {
  const engine = new BrickBreakerEngine();
  engine.gameOver = true;
  engine.score = 250;

  let action = null;
  for (let i = 0; i < 25; i++) {
    action = engine.updateMenuGesture(true, 0.04) ?? action;
  }
  assert.equal(action, 'replay');
  assert.equal(engine.gameOver, false);
  assert.equal(engine.level, 1);
  assert.equal(engine.score, 0);
});

test('catching multi-ball power-up spawns extra balls', () => {
  const engine = new BrickBreakerEngine();
  engine.paddleX = 0.5;
  engine.powerUps.push({ x: 0.5, y: 0.835, vy: 0.25, type: 'multi' });

  const ev = engine.step(0.02, 1000);
  assert.equal(ev.powerUpCaught, 'multi');
  assert.equal(engine.balls.length, 3);
});

test('holding both fists triggers exit gesture after 1s and releasing cancels it', () => {
  const engine = new BrickBreakerEngine();
  let exited = false;
  for (let i = 0; i < 10; i++) {
    exited = engine.updateExitGesture(true, 0.04) || exited;
  }
  assert.equal(exited, false);
  assert.ok(engine.exitProgress > 0.3);

  // Release fists resets progress
  for (let i = 0; i < 10; i++) {
    engine.updateExitGesture(false, 0.04);
  }
  assert.equal(engine.exitProgress, 0);

  // Hold for full 1s triggers exit
  for (let i = 0; i < 28; i++) {
    exited = engine.updateExitGesture(true, 0.04) || exited;
  }
  assert.equal(exited, true);
});
