import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitFrame, Players, project } from './players.ts'

function figure(x) {
  const pose = Array.from({ length: 33 }, () => ({ x, y: 120, z: 0, visibility: 1 }))
  pose[23].y = pose[24].y = 300
  pose[15].x -= 50
  return pose
}

const full = fitFrame(640, 480, 640, 480)

test('fullscreen video crops equally on both sides and projects front and rear poses onto the image',()=>{
  const portrait = fitFrame(640,480,360,720,false)
  assert.deepEqual(portrait,{x:-300,y:0,width:960,height:720})
  const pose = [{x:.4,y:.5,z:0,visibility:1}]
  assert.equal(project(pose,undefined,portrait,false)[0].x,84)
  assert.equal(project(pose,undefined,portrait,true)[0].x,276)
  const wide=fitFrame(640,480,1280,720,false)
  assert.deepEqual(wide,{x:0,y:-120,width:1280,height:960})
  assert.equal(project(pose,undefined,wide,true)[0].y,360)
})

test('the front preview mirrors landmarks inside the video rectangle including letterboxes', () => {
  const view = fitFrame(640, 480, 320, 640)
  assert.deepEqual(view, { x: 0, y: 200, width: 320, height: 240 })
  const pose = figure(160).map(p => ({ ...p, x: p.x / 640, y: p.y / 480, z: -.1 }))
  pose[16].x = -.1
  assert.deepEqual(project(pose, undefined, view, true)[0], { x: 240, y: 260, z: -32, visibility: 1 })
  assert.equal(project(pose, undefined, view, false)[0].x, 80)
  assert.equal(project(pose, undefined, view, true)[16].visibility, 0)
  assert.deepEqual(fitFrame(480, 640, 640, 320), { x: 200, y: 0, width: 240, height: 320 })
})

test('world depth converts to CSS pixel scale based on the same torso', () => {
  const pose = figure(160).map(p => ({ ...p, x: p.x / 640, y: p.y / 480 }))
  const world = figure(0).map(p => ({ ...p, y: p.y / 360, z: -.25 }))
  assert.equal(project(pose, world, full, true)[0].z, -90)
})

test('four players keep their slots through reordering, dropout and recovery', () => {
  const players = new Players(4)
  const slots = now => players.read(now).map(p => p?.[0].x ?? null)
  players.update([550, 390, 70, 230].map(figure), 0, full)
  assert.deepEqual(slots(0), [70, 230, 390, 550])
  players.update([230, 70, 550].map(figure), 100, full)
  assert.deepEqual(slots(200), [70, 230, null, 550])
  players.update([230, 550, 390, 70].map(figure), 250, full)
  assert.deepEqual(slots(250), [70, 230, 390, 550])
  assert.deepEqual(slots(500), [null, null, null, null])
})

test('occluded wrists briefly follow the body without becoming confident matches', () => {
  const players = new Players(1)
  players.update([figure(320)], 0, full)
  const hidden = figure(330)
  hidden[15] = { x: 0, y: 0, z: 0, visibility: .1 }
  players.update([hidden], 40, full)
  const wrist = players.read(40)[0][15]
  assert.equal(wrist.x, 280)
  assert.equal(wrist.visibility, .1)
  const stale = figure(330)
  stale[15] = { x: 0, y: 0, z: 0, visibility: .1 }
  players.update([stale], 270, full)
  assert.equal(players.read(270)[0][15].x, 0)
})
