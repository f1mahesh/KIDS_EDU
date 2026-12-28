import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BodyTracker } from '../tracking.ts'

const options = { people: 1, mask: false, rear: true }

function fixture(t, getUserMedia) {
  const track = Object.assign(new EventTarget(), { readyState: 'live', stop() { this.readyState = 'ended' } })
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] }
  const video = { srcObject: null, play: async () => {} }
  globalThis.window = new EventTarget()
  navigator.mediaDevices = { getUserMedia: options => getUserMedia(options, stream) }
  t.after(() => {
    delete navigator.mediaDevices
    delete globalThis.window
  })
  return { track, video, tracker: new BodyTracker(video) }
}

test('camera session requests video only and cleans up a stream granted after leaving', async t => {
  let grant
  const { tracker, track, video } = fixture(t, async (constraints, stream) => {
    assert.equal(constraints.audio, false)
    assert.deepEqual(constraints.video.facingMode, { exact: 'environment' })
    return new Promise(resolve => { grant = () => resolve(stream) })
  })
  const opening = tracker.start(options)
  window.dispatchEvent(new Event('pagehide'))
  grant()
  await opening
  assert.equal(track.readyState, 'ended')
  assert.equal(video.srcObject, null)
  assert.throws(() => tracker.sample(50, 100, 200), /disconnected/)
})

test('a video playback failure releases camera ownership and the session cannot restart', async t => {
  const { tracker, track, video } = fixture(t, async (_, stream) => stream)
  video.play = async () => { throw new Error('playback failed') }
  await assert.rejects(tracker.start(options), /playback failed/)
  assert.equal(track.readyState, 'ended')
  assert.equal(video.srcObject, null)
  assert.deepEqual(tracker.sample(500, 100, 200), { poses: [null], mask: null, observed: null })
  await assert.rejects(tracker.start(options), /already been used/)
})
