import assert from 'node:assert/strict'
import test from 'node:test'
import { deck, Delivery, laneX, rack } from './lane.ts'
import { handShape, MotionBowler, PalmHold, palmHoldMs, restingPower } from './motion.ts'
import { ballMark, Scorecard } from './scoring.ts'
import { BowlingTurns, defaultLook, scoreTotal } from './turns.ts'
import { selectTip, tipChoices } from './tips.ts'

function play(target, power, bumpers, pins = rack()) {
  const shot = { start: target * .53, target, power, hook: 0 }
  const delivery = new Delivery(pins, shot, bumpers)
  for (let i = 0; i < 160 && !delivery.done; i++) delivery.advance(1 / 30)
  assert.equal(delivery.done, true)
  return { delivery, shot }
}

test('the projected path and physics agree on gutters and bumpers', () => {
  const outside = play(1.24, .7, false)
  const inside = play(1.24, .7, true)
  assert.ok(laneX(outside.shot, deck, false) > 1)
  assert.ok(laneX(inside.shot, deck, true) < 1)
  assert.equal(outside.delivery.gutter, true)
  assert.equal(outside.delivery.knocked, 0)
  assert.equal(inside.delivery.gutter, false)
  assert.ok(inside.delivery.knocked > 0)
})

test('aim and power affect pinfall and standing pins remain for the next ball', () => {
  const strong = play(.17, .93, false).delivery
  const soft = play(.51, .20, false).delivery
  assert.equal(strong.knocked, 10)
  assert.ok(soft.knocked > 0 && soft.knocked < 10)
  const survivors = soft.pins.filter(pin => !pin.fall)
  const second = play(-.40, .88, false, survivors).delivery
  assert.ok(second.knocked <= survivors.length)
})

test('a perfect match scores 300 and a five-frame match awards final fill balls', () => {
  const game = new Scorecard(10)
  for (let i = 0; i < 12; i++) game.roll(10)
  assert.equal(game.done, true)
  assert.equal(game.totals().at(-1), 300)
  assert.throws(() => game.roll(10), RangeError)

  const quick = new Scorecard(5)
  for (const pins of [10, 0, 10, 3, 4, 9, 0, 10, 7, 3]) quick.roll(pins)
  assert.deepEqual(quick.totals(), [20, 33, 40, 49, 69])
  assert.equal(ballMark(10, 1, [0, 10]), '/')
  assert.equal(ballMark(3, 2, [10, 7, 3]), '/')
})

test('the last frame carries remaining pins after a partial bonus roll', () => {
  const game = new Scorecard(5)
  for (let i = 0; i < 8; i++) game.roll(0)
  assert.equal(game.roll(10).rerack, true)
  assert.equal(game.roll(7).rerack, false)
  assert.throws(() => game.roll(4), RangeError)
  game.roll(3)
  assert.equal(game.totals().at(-1), 20)
})

test('practice advances automatically and only the completed practice round requires starting the match', () => {
  const match = new BowlingTurns(5, 3)
  for (let player = 0; player < 3; player++) {
    assert.deepEqual(match.turn, { stage: 'practice', player })
    assert.equal(match.roll(10).scored, false)
    assert.equal(match.canRoll, false)
    match.settle()
    const morePractice = player < 2
    assert.deepEqual(match.turn, morePractice ? { stage: 'practice', player: player + 1 } : { stage: 'start', player: 0 })
    assert.equal(match.canRoll, morePractice)
    assert.equal(match.awaitingStart, !morePractice)
  }
  match.start()
  assert.deepEqual(match.turn, { stage: 'match', player: 0 })
  assert.ok(match.scores.every(card => card.standing === 10 && card.frames.every(balls => balls.length === 0)))
})

function startTwoPlayerMatch(frames) {
  const match = new BowlingTurns(frames, 2)
  for (let player = 0; player < 2; player++) {
    match.roll(0)
    match.settle()
  }
  match.start()
  return match
}

test('a bowler keeps remaining pins for their second ball and automatically passes the lane after their frame', () => {
  const match = startTwoPlayerMatch(10)
  assert.equal(match.roll(8).rerack, false)
  assert.deepEqual(match.settle(), { stage: 'match', player: 0 })
  assert.equal(match.scores[0].standing, 2)
  assert.equal(match.roll(2).result, 'spare')
  assert.deepEqual(match.settle(), { stage: 'match', player: 1 })
  assert.equal(match.canRoll, true)
  assert.equal(match.awaitingStart, false)
  assert.equal(match.scores[1].standing, 10)
  assert.equal(match.roll(10).rerack, true)
  assert.deepEqual(match.settle(), { stage: 'match', player: 0 })
  assert.equal(match.canRoll, true)
  assert.equal(match.roll(4).scored, true)
  assert.equal(scoreTotal(match.scores[0]), 14)
  assert.deepEqual(match.scores[1].frames[0], [10])
})

test('each player finishes their own last-frame bonus balls and a rematch starts immediately', () => {
  const match = startTwoPlayerMatch(5)
  for (let frame = 0; frame < 4; frame++) {
    for (const player of [0, 1]) {
      assert.equal(match.turn.player, player)
      match.roll(10)
      match.settle()
    }
  }
  for (const player of [0, 1]) {
    for (let ball = 0; ball < 3; ball++) {
      assert.deepEqual(match.turn, { stage: 'match', player })
      match.roll(10)
      match.settle()
    }
  }
  assert.deepEqual(match.turn, { stage: 'done', player: 1 })
  assert.deepEqual(match.scores.map(scoreTotal), [150, 150])
  assert.deepEqual(match.reset(), { stage: 'match', player: 0 })
  assert.equal(match.canRoll, true)
  assert.deepEqual(match.scores.map(scoreTotal), [0, 0])
})

function pose(wristY, lean = 0) {
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: 0 }))
  for (const [index, x, y] of [[0, .5, .17], [11, .43, .31], [12, .57, .31], [15, .33, wristY],
    [16, .65, .61], [23, .45, .54], [24, .55, .54], [27, .45, .88], [28, .55, .88]]) {
    points[index] = { x: x - (index < 23 ? lean : 0), y, visibility: .93 }
  }
  return points
}

test('the start gesture requires three seconds from one palm and resets after an interruption', () => {
  const hold = new PalmHold()
  const points = pose(.50)
  const hand = { wrist: { x: .35, y: .50, visibility: 0 }, side: 'Left', name: 'Open_Palm', score: .95 }
  for (let at = 0; at < palmHoldMs; at += 100) {
    assert.ok(hold.read(points, [hand], at) < palmHoldMs)
  }
  assert.equal(hold.read(points, [hand], palmHoldMs), palmHoldMs)
  assert.equal(hold.read(points, [], 3100), 0)
  assert.equal(hold.read(points, [hand], 3200), 0)
  assert.equal(hold.read(points, [hand], 3400), 200)
  assert.equal(hold.read(points, [{ ...hand, side: 'Right' }], 3500), 0)
  assert.equal(hold.read(points, [hand], 4000), 0)
  assert.equal(hold.read([], [hand], 4100), 0)
})

test('optional player details choose the initial avatar without inferring identity', () => {
  assert.equal(defaultLook({ name: 'A', age: 8, gender: 'female' }), 'Girl')
  assert.equal(defaultLook({ name: 'B', age: 18, gender: 'male' }), 'Man')
  assert.equal(defaultLook({ name: 'C', gender: 'male' }), 'Prism')
  assert.equal(defaultLook({ name: 'D', age: 13, gender: 'another' }), 'Prism')
})

function prepare() {
  const motion = new MotionBowler()
  assert.equal(motion.read([], [], 0, true), undefined)
  assert.equal(motion.status, 'frame')
  motion.read(pose(.65).slice(0, 23), [], 80, true)
  assert.equal(motion.status, 'center')
  motion.read(pose(.65).slice(0, 23), [], 560, true)
  assert.equal(motion.status, 'hand')
  return motion
}

function update(motion, at, y, name, lean = 0, other = false) {
  const points = pose(y, lean)
  const hand = { wrist: points[other ? 16 : 15], side: other ? 'Right' : 'Left', name, score: .96 }
  points[15].visibility = points[16].visibility = 0
  return motion.read(points, [hand], at, true)
}

test('a sustained fist, same-hand upward swing and open palm release only one ball', () => {
  const motion = prepare()
  for (const time of [640, 710, 780]) update(motion, time, .67, 'Closed_Fist', .04)
  assert.equal(motion.status, 'held')
  assert.ok(motion.aim > 0)
  update(motion, 850, .64, 'Closed_Fist', .04)
  update(motion, 920, .61, 'Open_Palm', .04, true)
  assert.equal(update(motion, 985, .57, 'Open_Palm', .04), undefined)
  const shot = update(motion, 1050, .53, 'Open_Palm', .04)
  assert.ok(shot && shot.target > 0 && shot.power > .5)
  assert.equal(update(motion, 1120, .50, 'Open_Palm', .04), undefined)
})

test('an open palm releases a soft roll even without a swing', () => {
  const motion = prepare()
  for (const time of [640, 710, 780]) update(motion, time, .65, 'Closed_Fist')
  assert.equal(update(motion, 850, .65, 'Open_Palm'), undefined)
  assert.equal(update(motion, 920, .65, 'None'), undefined)
  const shot = update(motion, 990, .65, 'Open_Palm')
  assert.ok(shot)
  assert.ok(Math.abs(shot.power - restingPower) < .001)
  assert.equal(update(motion, 1060, .65, 'Open_Palm'), undefined)
})

test('a hand that stays out of view cannot release an expired grip', () => {
  const motion = prepare()
  for (const time of [640, 710, 780]) update(motion, time, .68, 'Closed_Fist')
  assert.equal(motion.status, 'held')
  assert.equal(motion.read([], [], 900, true), undefined)
  assert.equal(motion.status, 'lost')
  assert.equal(update(motion, 1450, .65, 'Open_Palm'), undefined)
  assert.equal(update(motion, 1510, .65, 'Open_Palm'), undefined)
})

test('both wide aims release even past the grab area and with shoulders briefly out of view', () => {
  for (const direction of [-1, 1]) {
    const motion = prepare()
    const hand = (x, name) => ({ wrist: { x, y: .58 }, side: 'Left', name, score: .94 })
    for (const at of [640, 710, 780]) motion.read(pose(.58), [hand(.50, 'Closed_Fist')], at, true)
    const wideWrist = .5 + direction * .27
    const leaning = pose(.58, direction * .20)
    for (let at = 850; at <= 1410; at += 70) motion.read(leaning, [hand(wideWrist, 'Closed_Fist')], at, true)
    assert.equal(motion.status, 'held')
    assert.equal(motion.read([], [hand(wideWrist, 'Open_Palm')], 1480, true), undefined)
    const shot = motion.read([], [hand(wideWrist, 'Open_Palm')], 1550, true)
    assert.ok(shot && direction * shot.target > 1.02)
    const delivery = new Delivery(rack(), shot, false)
    for (let i = 0; i < 160 && !delivery.done; i++) delivery.advance(1 / 30)
    assert.equal(delivery.done, true)
    assert.equal(delivery.gutter, true)
    assert.equal(delivery.knocked, 0)
  }
})

test('a lateral swing adds spin and power without needing an upward motion', () => {
  const motion = prepare()
  const push = (at, x, name) => motion.read(pose(.63),
    [{ wrist: { x, y: .63 }, side: 'Left', name, score: .95 }], at, true)
  for (const at of [640, 710, 780]) push(at, .43, 'Closed_Fist')
  push(850, .39, 'Closed_Fist')
  push(920, .35, 'Open_Palm')
  const shot = push(990, .31, 'Open_Palm')
  assert.ok(shot && shot.hook > .10 && shot.power > .45)
})

function handLandmarks(closed) {
  const points = Array.from({ length: 21 }, () => ({ x: .36, y: .60, z: 0 }))
  for (const [finger, base] of [5, 9, 13, 17].entries()) {
    const x = .33 + finger * .018
    for (const [i, y] of (closed ? [.53, .506, .518, .553] : [.53, .50, .476, .45]).entries()) {
      points[base + i] = { x, y, z: closed && i === 2 ? -.02 : 0 }
    }
  }
  return points
}

test('fingers can show a fist or palm when the canned label is uncertain', () => {
  const fist = { wrist: handLandmarks(true)[0], points: handLandmarks(true), name: 'None', score: .68 }
  assert.equal(handShape(fist), 'fist')
  assert.equal(handShape({ ...fist, points: handLandmarks(false) }), 'palm')
})

test('a high-confidence palm with visible extended fingers releases on its first frame', () => {
  const motion = prepare()
  const torso = pose(.6)
  const closed = handLandmarks(true)
  const opened = handLandmarks(false)
  for (const at of [640, 710, 780]) {
    motion.read(torso, [{ wrist: closed[0], points: closed, name: 'Closed_Fist', score: .95 }], at, true)
  }
  assert.ok(motion.read(torso, [{ wrist: opened[0], points: opened, name: 'Open_Palm', score: .95 }], 850, true))
  assert.equal(motion.read(torso, [{ wrist: opened[0], points: opened, name: 'Open_Palm', score: .95 }], 920, true), undefined)
})

test('a partial body pose can grab through one uncertain frame without a visible pose wrist', () => {
  const motion = prepare()
  const torso = pose(.65).slice(0, 23)
  torso[15].visibility = torso[16].visibility = 0
  const points = handLandmarks(true)
  const fist = { wrist: { x: .36, y: .60 }, points, side: 'Left', name: 'None', score: .7 }
  motion.read(torso, [fist], 650, true)
  assert.equal(motion.status, 'grabbing')
  motion.read(torso, [], 710, true)
  motion.read(torso, [fist], 770, true)
  assert.equal(motion.status, 'held')
  const otherHand = { wrist: { x: .37, y: .54 }, side: 'Right', name: 'Open_Palm', score: .97 }
  assert.equal(motion.read(torso, [otherHand], 830, true), undefined)
  assert.equal(motion.status, 'lost')
  motion.read(torso, [fist], 920, true)
  assert.equal(motion.status, 'held')
})

test('the coach can select only a prewritten tip', () => {
  const choices = tipChoices({ pins: 0, gutter: true, power: .5, target: .99, hook: 0, input: 'camera' })
  assert.match(choices[0], /left/)
  assert.equal(selectTip(choices, ' 2. '), choices[1])
  assert.equal(selectTip(choices, '2 is my choice followed by model text'), undefined)
})
