import { openBodyCamera } from '../body-ar/tracking/openBodyCamera'
import { Runner } from '../body-ar/tracking/runner'
import { bodyLinks, visible, type Hand, type Point } from './motion'

export class BowlCamera {
  private readonly runner = new Runner()
  private stream?: MediaStream
  private closed = false

  constructor(private video: HTMLVideoElement, private ended: () => void) {}

  async start(rear: boolean) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost.')
    try {
      const stream = await openBodyCamera(rear)
      if (this.closed) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      this.stream = stream
      const track = stream.getVideoTracks()[0]
      if (track?.readyState !== 'live') throw new Error('No live camera was found.')
      track.addEventListener('ended', this.ended, { once: true })
      this.video.srcObject = stream
      await this.video.play()
      if (this.closed) return
      const base = new URL(import.meta.env.BASE_URL + 'vision/', document.baseURI).href
      await this.runner.start({
        base,
        options: {
          baseOptions: { modelAssetPath: base + 'pose_landmarker_lite.task', delegate: 'CPU' },
          runningMode: 'VIDEO', numPoses: 1
        },
        gestures: {
          baseOptions: { modelAssetPath: base + 'gesture_recognizer.task', delegate: 'CPU' },
          runningMode: 'VIDEO', numHands: 2
        }
      })
    } catch (error) {
      this.dispose()
      throw error
    }
  }

  read(now: number) { return this.runner.read(this.video, now) }

  dispose() {
    if (this.closed) return
    this.closed = true
    this.runner.dispose()
    this.stream?.getVideoTracks().forEach(track => track.removeEventListener('ended', this.ended))
    this.stream?.getTracks().forEach(track => track.stop())
    this.video.srcObject = null
  }
}

export function showPose(canvas: HTMLCanvasElement, video: HTMLVideoElement, points: Point[], tracked: boolean,
  hand?: Hand, held = false) {
  const { videoWidth: width, videoHeight: height } = video
  if (!width || !height) return
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, width, height)
  ctx.strokeStyle = '#fbfaffcc'
  ctx.lineWidth = width / 270
  ctx.strokeRect(width * .12, height * .07, width * .76, height * .86)
  ctx.strokeStyle = ctx.fillStyle = tracked ? '#a9ffcb' : '#ffe194'
  ctx.lineWidth = width / 115
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const [start, end] of bodyLinks) {
    if (!visible(points[start]) || !visible(points[end])) continue
    ctx.moveTo(points[start].x * width, points[start].y * height)
    ctx.lineTo(points[end].x * width, points[end].y * height)
  }
  ctx.stroke()
  for (const index of [0, 11, 12, 23, 24, 27, 28, 15, 16]) {
    if (!visible(points[index])) continue
    ctx.beginPath()
    ctx.arc(points[index].x * width, points[index].y * height, width / 115, 0, 2 * Math.PI)
    ctx.fill()
  }
  if (hand) {
    const palm = hand.points?.[9] ?? hand.wrist
    ctx.strokeStyle = held ? '#fff4ac' : '#8df7ff'
    ctx.lineWidth = width / 150
    ctx.beginPath()
    for (const start of [1, 5, 9, 13, 17]) {
      ctx.moveTo(hand.wrist.x * width, hand.wrist.y * height)
      for (const point of hand.points?.slice(start, start + 4) ?? []) ctx.lineTo(point.x * width, point.y * height)
    }
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(palm.x * width, palm.y * height, width * .035, 0, Math.PI * 2)
    ctx.stroke()
  }
}
