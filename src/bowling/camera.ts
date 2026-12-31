import { openBodyCamera } from '../body-ar/tracking/openBodyCamera'
import { Runner } from '../body-ar/tracking/runner'
import { bodyLinks, visible, type Hand, type Point } from './motion'
import { standLine } from './standing'

export class BowlCamera {
  private readonly runner = new Runner()
  private stream?: MediaStream
  private closed = false
  private readonly crop = document.createElement('canvas')
  private zoom = 1
  private zoomAt = -Infinity
  private cropTime = -1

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
          runningMode: 'VIDEO', numPoses: 4
        },
        gestures: {
          baseOptions: { modelAssetPath: base + 'gesture_recognizer.task', delegate: 'CPU' },
          runningMode: 'VIDEO', numHands: 4
        }
      })
    } catch (error) {
      this.dispose()
      throw error
    }
  }

  get preview() { return this.zoom === 1 ? this.video : this.crop }

  read(now: number, zoom: number) {
    if (zoom !== this.zoom) {
      this.zoom = zoom
      this.zoomAt = now
      this.cropTime = -1
    }
    const { videoWidth: width, videoHeight: height, currentTime } = this.video
    if (zoom > 1 && width && height && this.video.readyState >= 2 && currentTime !== this.cropTime) {
      if (this.crop.width !== width || this.crop.height !== height) {
        this.crop.width = width
        this.crop.height = height
      }
      const w = width / zoom, h = height / zoom
      this.crop.getContext('2d')?.drawImage(this.video, (width - w) / 2, (height - h) / 2, w, h, 0, 0, width, height)
      this.cropTime = currentTime
    }
    const detection = this.runner.read(this.video, now, this.preview)
    return detection && (detection.capturedAt ?? -Infinity) >= this.zoomAt ? detection : undefined
  }

  dispose() {
    if (this.closed) return
    this.closed = true
    this.runner.dispose()
    this.stream?.getVideoTracks().forEach(track => track.removeEventListener('ended', this.ended))
    this.stream?.getTracks().forEach(track => track.stop())
    this.video.srcObject = null
  }
}

export function showPose(canvas: HTMLCanvasElement, source: HTMLVideoElement | HTMLCanvasElement, points: Point[],
  hand?: Hand, held = false) {
  const width = source instanceof HTMLVideoElement ? source.videoWidth : source.width
  const height = source instanceof HTMLVideoElement ? source.videoHeight : source.height
  if (!width || !height) return
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.drawImage(source, 0, 0, width, height)
  const tracked = points.length > 0
  const lineY = standLine.y * height
  const left = (.5 - standLine.halfWidth) * width
  const right = (.5 + standLine.halfWidth) * width
  ctx.strokeStyle = tracked ? '#a9ffcb' : '#ffe194'
  ctx.lineCap = 'round'
  ctx.lineWidth = 5 * width / 640
  ctx.beginPath()
  ctx.moveTo(left, lineY)
  ctx.lineTo(right, lineY)
  for (const x of [left, .5 * width, right]) {
    ctx.moveTo(x, lineY - .017 * height)
    ctx.lineTo(x, lineY + .017 * height)
  }
  ctx.stroke()
  ctx.strokeStyle = '#fbfaff88'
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
