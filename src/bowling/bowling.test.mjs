import assert from 'node:assert/strict'
import test from 'node:test'
import { deck, Delivery, laneX, rack } from './lane.ts'
import { handShape, MotionBowler, PalmHold, palmHoldMs } from './motion.ts'
import { HandPhysics } from './hand-physics.js'
import { bowlerHands, bowlerLockMs, standingBox, StandingBowler } from './standing.ts'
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
  for (const [index, x, y] of [[0, .5, .17], [11, .43, .31], [12, .57, .31], [13, .35, .46], [14, .65, .46],
    [15, .33, wristY], [16, .65, .61], [23, .45, .54], [24, .55, .54],
    [25, .45, .71], [26, .55, .71], [27, .45, .88], [28, .55, .88]]) {
    points[index] = { x: x - (index < 23 ? lean : 0), y, visibility: .93 }
  }
  return points
}

test('standing selection stays with the bowler as other people enter and pose order changes', () => {
  const tracker = new StandingBowler()
  const bowler = pose(.55)
  const bystander = bowler.map(point => ({ ...point, x: point.x + .4 }))
  const sitting = bowler.map((point, index) => index === 25 || index === 26 ? { ...point, y: .55 } : point)
  assert.equal(tracker.read([bystander, sitting], 0), undefined)
  assert.deepEqual(tracker.read([bystander, bowler], 100), { points: bowler, fresh: true })
  assert.deepEqual(tracker.read([bowler, bystander], 220), { points: bowler, fresh: false })
  assert.equal(tracker.read([bystander], 350), undefined)
  assert.equal(tracker.read([bystander], 950), undefined)
  assert.equal(tracker.read([bowler], 220 + bowlerLockMs + 1)?.fresh, true)
  tracker.reset()
  assert.equal(tracker.read([bowler, bowler.map(point => ({ ...point, x: point.x + .022 }))], 1200), undefined)
})

test('the standing square scales with the preview and accepts a bowler away from the center', () => {
  const box = standingBox(640, 480)
  assert.equal(box.size, 480 * .92)
  const offCenter = pose(.55).map(point => ({ ...point, x: point.x + .22 }))
  assert.equal(new StandingBowler().read([offCenter], 0, 640, 480)?.points, offCenter)
  const outside = pose(.55).map(point => ({ ...point, x: point.x + .38 }))
  assert.equal(new StandingBowler().read([outside], 0, 640, 480), undefined)
})

test('a fist beside the bowler can pick up without a target', () => {
  const motion = prepare()
  const hand = gesture('Closed_Fist', { x: .35, y: .57 })
  for (const at of [640, 710, 780]) motion.read(pose(.5), [hand], at, true)
  assert.equal(motion.status, 'held')
})

test('close framing tracks the upper body', () => {
  const upper = pose(.5)
  for (const index of [23, 24, 25, 26, 27, 28]) upper[index].visibility = 0
  const tracker = new StandingBowler()
  assert.equal(tracker.read([upper], 0, 640, 480), undefined)
  assert.equal(tracker.read([upper], 100, 640, 480, true)?.points, upper)
})

test('rear-camera swings release from either hand in portrait and landscape despite pose dropouts', () => {
  for (const [width, height] of [[720, 1280], [1280, 720]]) {
    for (const arm of [15, 16]) {
      const standing = new StandingBowler()
      const motion = new MotionBowler()
      const side = arm === 15 ? 'Left' : 'Right'
      const x = arm === 15 ? .33 : .65
      const frame = (at, y, name, missing = []) => {
        const bowler = pose(y)
        bowler[arm].y = y
        for (const index of missing) bowler[index].visibility = 0
        const poses = missing.length === 33 ? [] : [bowler]
        const selected = standing.read(poses, at, width, height)
        if (selected?.fresh) motion.recenter()
        const points = selected?.points ?? []
        const seen = name ? [gesture(name, { x, y }, side)] : []
        const hands = bowlerHands(points, seen, poses, motion.trackedGrip(at))
        return motion.read(points, hands, at, true)
      }

      frame(0, .53)
      frame(190, .53, undefined, [0, 25, 26, 28])
      frame(450, .53, 'Closed_Fist', [25, 27, 28])
      frame(575, .53, 'Closed_Fist', [26, 27])
      assert.equal(motion.status, 'held')
      frame(700, .60, 'Closed_Fist', [25, 26, 27, 28])
      frame(815, .62, undefined, Array.from({ length: 33 }, (_, i) => i))
      assert.equal(motion.status, 'lost')
      const shot = frame(940, .70, 'Open_Palm', [arm, 25, 27])
      assert.ok(shot && shot.power > .4)
      assert.equal(frame(1070, .70, 'Open_Palm'), undefined)
    }
  }
})

test('feet, bystander hands and hands without a visible forearm cannot drive bowling', () => {
  const bowler = pose(.54)
  const hand = wrist => ({ wrist, name: 'Open_Palm', score: .96 })
  const valid = hand(bowler[15])
  assert.deepEqual(bowlerHands(bowler, [hand(bowler[27]), hand({ x: .78, y: .53 }), valid]), [{ ...valid, arm: 15 }])
  const bystander = pose(.55).map(point => ({ ...point, x: point.x + .27 }))
  assert.deepEqual(bowlerHands(bowler, [hand(bystander[15]), valid], [bowler, bystander]), [{ ...valid, arm: 15 }])
  bowler[13].visibility = 0
  assert.deepEqual(bowlerHands(bowler, [valid]), [])
})

test('an established grip survives a missing pose wrist without accepting a bystander', () => {
  const bowler = pose(.55)
  const grip = { wrist: { x: .33, y: .55 }, arm: 15, side: 'Left', name: 'Closed_Fist', score: .95 }
  bowler[15].visibility = 0
  const palm = { wrist: { x: .34, y: .61 }, side: 'Left', name: 'Open_Palm', score: .9 }
  assert.deepEqual(bowlerHands(bowler, [palm], [bowler], grip), [{ ...palm, arm: 15 }])
  const bystander = pose(.55).map(point => ({ ...point, x: point.x + .01 }))
  assert.deepEqual(bowlerHands(bowler, [palm], [bowler, bystander], grip), [])
})

test('hand physics launches on the first open palm after motion and resets cleanly', () => {
  const physics = new HandPhysics()
  physics.update({ x: 0, y: 0, at: 0 }, 0, false)
  physics.update({ x: 0, y: .10, at: 80 }, 0, false)
  const result = physics.update({ x: 0, y: .20, at: 160 }, 0, true)
  assert.ok(result.shot && result.shot.power > .4)
  physics.reset()
  assert.equal(physics.update({ x: 0, y: .20, at: 200 }, 0, true).shot, undefined)
})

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
  const hand = gesture(name, points[other ? 16 : 15], other ? 'Right' : 'Left')
  points[15].visibility = points[16].visibility = 0
  return motion.read(points, [hand], at, true)
}

test('a sustained fist, same-hand upward swing and open palm release only one ball', () => {
  const motion = prepare()
  for (const time of [640, 710, 780]) update(motion, time, .67, 'Closed_Fist', .04)
  assert.equal(motion.status, 'held')
  assert.ok(motion.aim > 0)
  update(motion, 850, .63, 'Closed_Fist', .04)
  update(motion, 920, .58, 'Closed_Fist', .04)
  update(motion, 985, .61, 'Open_Palm', .04, true)
  update(motion, 1050, .54, 'Closed_Fist', .04)
  update(motion, 1120, .49, 'Closed_Fist', .04)
  update(motion, 1190, .44, 'Closed_Fist', .04)
  const shot = update(motion, 1260, .40, 'Open_Palm', .04)
  assert.ok(shot && shot.target > 0 && shot.power > .5)
  assert.equal(update(motion, 1400, .37, 'Open_Palm', .04), undefined)
})

test('opening a stationary fist does not release the ball', () => {
  const motion = prepare()
  for (const time of [640, 710, 780]) update(motion, time, .65, 'Closed_Fist')
  assert.equal(update(motion, 850, .65, 'Open_Palm'), undefined)
  assert.equal(update(motion, 920, .65, 'None'), undefined)
  assert.equal(update(motion, 990, .65, 'Open_Palm'), undefined)
  assert.equal(motion.status, 'swing')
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

test('both wide aims still release when the arm stays visible during the swing', () => {
  for (const direction of [-1, 1]) {
    const motion = prepare()
    const hand = (x, name, y = .58) => gesture(name, { x, y })
    for (const at of [640, 710, 780]) motion.read(pose(.58), [hand(.50, 'Closed_Fist')], at, true)
    const wideWrist = .5 + direction * .27
    const leaning = pose(.58, direction * .20)
    for (let at = 850; at <= 1410; at += 70) motion.read(leaning, [hand(wideWrist, 'Closed_Fist')], at, true)
    motion.read(leaning, [hand(wideWrist, 'Closed_Fist', .54)], 1480, true)
    motion.read(leaning, [hand(wideWrist, 'Closed_Fist', .48)], 1550, true)
    const shot = motion.read(leaning, [hand(wideWrist, 'Open_Palm', .43)], 1620, true)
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
    [gesture(name, { x, y: .63 })], at, true)
  for (const at of [640, 710, 780]) push(at, .43, 'Closed_Fist')
  push(850, .39, 'Closed_Fist')
  push(920, .35, 'Closed_Fist')
  const shot = push(990, .31, 'Open_Palm')
  assert.ok(shot && shot.hook > .10 && shot.power > .45)
})

test('a downward bowling swing releases after a brief tracking gap and delayed palm recognition', () => {
  const motion = prepare()
  const points = pose(.50)
  const fist = y => ({ ...gesture('Closed_Fist', { x: .33, y }), arm: 15 })
  const palm = y => ({ ...gesture('Open_Palm', { x: .33, y }), arm: 15, name: 'None', score: .4 })
  for (const at of [640, 710, 780]) motion.read(points, [fist(.50)], at, true)
  for (const [at, y] of [[850, .53], [920, .58], [990, .63], [1060, .68]]) {
    assert.equal(motion.read(points, [fist(y)], at, true), undefined)
  }
  motion.read(points, [], 1200, true)
  assert.equal(motion.status, 'lost')
  const shot = motion.read(points, [palm(.68)], 1380, true)
  assert.ok(shot && shot.power > .4)
  assert.equal(motion.read(points, [palm(.68)], 1610, true), undefined)
})

test('a swing remains armed while the hand opens slowly, but a stationary palm does not roll', () => {
  const motion = prepare()
  for (const at of [640, 710, 780]) update(motion, at, .48, 'Closed_Fist')
  update(motion, 850, .53, 'Closed_Fist')
  update(motion, 920, .59, 'Closed_Fist')
  update(motion, 990, .65, 'Closed_Fist')
  motion.read(pose(.65), [{ wrist: { x: .33, y: .65 }, side: 'Left', name: 'None', score: 0 }], 1300, true)
  assert.ok(update(motion, 1600, .65, 'Open_Palm'))
  const stationary = prepare()
  for (const at of [640, 710, 780]) update(stationary, at, .60, 'Closed_Fist')
  for (const at of [850, 950, 1050]) assert.equal(update(stationary, at, .60, 'Open_Palm'), undefined)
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

function gesture(name, wrist, side = 'Left') {
  const points = handLandmarks(name === 'Closed_Fist').map(point => ({
    x: point.x + wrist.x - .36, y: point.y + wrist.y - .60, z: point.z
  }))
  return { wrist, points, name, side, score: .96 }
}

test('fingers can show a fist or palm when the canned label is uncertain', () => {
  const fist = { wrist: handLandmarks(true)[0], points: handLandmarks(true), name: 'None', score: .68 }
  assert.equal(handShape(fist), 'fist')
  assert.equal(handShape({ ...fist, points: handLandmarks(false) }), 'palm')
})

test('a swing ignores a false palm label on a closed hand and releases on the first real palm', () => {
  const motion = prepare()
  for (const at of [640, 710, 780]) update(motion, at, .65, 'Closed_Fist')
  update(motion, 850, .61, 'Closed_Fist')
  update(motion, 920, .55, 'Closed_Fist')
  const closed = gesture('Closed_Fist', { x: .33, y: .51 })
  assert.equal(motion.read(pose(.51), [{ ...closed, name: 'Open_Palm' }], 990, true), undefined)
  assert.ok(update(motion, 1060, .49, 'Open_Palm'))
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
