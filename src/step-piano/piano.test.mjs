import assert from 'node:assert/strict'
import { test } from 'node:test'
import { StepTracker } from './steps.ts'
import { newPiano, phrases, playNote } from './game.ts'
import { frequency, keySets, letterKey, staffY } from './keys.ts'

function pose() {
  const points = Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: 1 }))
  for (const [i, x, y] of [[11,.44,.25],[12,.56,.25],[23,.45,.53],[24,.55,.53],[27,.46,.9],[28,.54,.9]]) {
    points[i] = { x, y, visibility: 1 }
  }
  return points
}

function calibrated() {
  const tracker = new StepTracker()
  for (let t = 0; t <= 700; t += 50) tracker.sample(pose(), t)
  assert.equal(tracker.sample(pose(), 750).status, 'ready')
  return tracker
}

test('requires stable full-body calibration and reports lost feet', () => {
  const tracker = new StepTracker()
  const cropped = pose()
  cropped[27].visibility = .1
  assert.equal(tracker.sample(cropped, 0).status, 'calibrating')
  for (let t = 50; t < 700; t += 50) assert.equal(tracker.sample(pose(), t).status, 'calibrating')
  assert.equal(tracker.sample(pose(), 750).status, 'ready')
  assert.equal(tracker.sample(undefined, 800).status, 'ready')
  assert.equal(tracker.sample(undefined, 1300).status, 'lost')
})

test('entering anywhere in a square triggers independently, including simultaneous keys', () => {
  const tracker = calibrated()
  const lifted = pose()
  lifted[27] = { x: .90, y: .55, visibility: 1 }
  assert.deepEqual(tracker.sample(lifted, 850).steps, [])
  lifted[28] = { x: .10, y: .55, visibility: 1 }
  tracker.sample(lifted, 865)
  const landed = pose()
  landed[27] = { x: .90, y: .9, visibility: 1 }
  landed[28] = { x: .10, y: .9, visibility: 1 }
  assert.deepEqual(tracker.sample(landed, 880).steps, [0, 4])
  assert.deepEqual(tracker.sample(landed, 890).steps, [])
  tracker.sample(lifted, 930)
  assert.deepEqual(tracker.sample(landed, 960).steps, [0, 4])
  const sideways = pose()
  sideways[28] = landed[28]
  sideways[27] = { x: .60, y: .85, visibility: 1 }
  assert.deepEqual(tracker.sample(sideways, 1050).steps, [1])
})

test('standing, missing frames and sideways drift do not produce steps', () => {
  const tracker = calibrated()
  const drift = pose()
  drift[27].x = .49
  for (let t = 800; t < 1100; t += 40) assert.deepEqual(tracker.sample(drift, t).steps, [])
  const lifted = pose()
  lifted[27].y = .84
  tracker.sample(lifted, 1150)
  tracker.sample(undefined, 1200)
  tracker.sample(undefined, 1700)
  assert.deepEqual(tracker.sample(pose(), 1750).steps, [])
})

test('a lift and landing inside the same square repeats the note', () => {
  const tracker = calibrated()
  const lifted = pose()
  lifted[27].y = .85
  assert.deepEqual(tracker.sample(lifted, 850).steps, [])
  assert.deepEqual(tracker.sample(pose(), 910).steps, [2])
  assert.deepEqual(tracker.sample(pose(), 950).steps, [])
})

test('challenge advances only on matching notes and finishes all phrases', () => {
  let game = newPiano('challenge')
  game = playNote(game, 4)
  assert.equal(game.index, 0)
  assert.equal(game.played, 0)
  for (const phrase of phrases) for (const note of phrase) game = playNote(game, note)
  assert.equal(game.complete, true)
  assert.equal(game.played, phrases.flat().length)
  assert.equal(playNote(game, 0), game)
  assert.equal(playNote(newPiano('free'), 3).played, 1)
})

test('key sets contain five ascending pitches with correct accidentals and staff positions', () => {
  for (const [index, set] of keySets.entries()) {
    assert.equal(set.pitches.length, 5)
    for (const [i, pitch] of set.pitches.entries()) {
      if (i) assert.ok(pitch.midi > set.pitches[i - 1].midi)
      assert.equal(letterKey(index, pitch.name[0].toLowerCase()), i)
    }
  }
  const sharp = keySets.find(set => set.name === 'D major').pitches[2]
  assert.equal(sharp.name, 'F♯')
  assert.equal(sharp.midi, 66)
  assert.equal(staffY(sharp), 74)
  assert.equal(frequency({ ...sharp, midi: 69 }), 440)
  assert.equal(keySets[0].pitches[0].name, 'C')
})
