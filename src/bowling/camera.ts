import { openBodyCamera } from '../body-ar/tracking/openBodyCamera'
import { interruptedFrame, Runner } from '../body-ar/tracking/runner'
import { bodyLinks, visible, type Hand, type Point } from './motion'
import { standingBox } from './standing'

export class BowlCamera {
  private readonly runner = new Runner()
  private stream?: MediaStream
  private closed = false
  private readonly input = document.createElement('canvas')
  private readonly inputContext = this.input.getContext('2d')

  constructor(private video: HTMLVideoElement, private ended: () => void, private recovery: boolean) {}

  async start(rear: boolean) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost.')
    try {
      const stream = await openBodyCamera(rear, 1, !this.recovery)
      if (this.closed) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      this.stream = stream
      const track = stream.getVideoTracks()[0]
      if (track?.readyState !== 'live') throw new Error('No live camera was found.')
      // Widen an adjustable front camera without changing the phone's rear lens.
      try {
        const capabilities = track.getCapabilities() as MediaTrackCapabilities & { zoom?: { min: number; max: number } }
        const settings = track.getSettings() as MediaTrackSettings & { zoom?: number }
        if (!rear && capabilities.zoom && settings.zoom !== undefined && settings.zoom > capabilities.zoom.min) {
          await track.applyConstraints({ advanced: [{ zoom: capabilities.zoom.min } as MediaTrackConstraintSet] })
        }
      } catch {
        // Fixed-focus webcams often do not expose adjustable zoom.
      }
      if (this.closed) return
      track.addEventListener('ended', this.ended, { once: true })
      this.video.srcObject = stream
      await this.video.play()
      if (this.closed) return
      const base = new URL(import.meta.env.BASE_URL + 'vision/', document.baseURI).href
      await this.runner.start({
        base,
        options: {
          baseOptions: { modelAssetPath: base + 'pose_landmarker_lite.task', delegate: 'CPU' },
          runningMode: 'VIDEO', numPoses: this.recovery ? 2 : 3
        },
        gestures: {
          baseOptions: { modelAssetPath: base + 'gesture_recognizer.task', delegate: 'CPU' },
          runningMode: 'VIDEO', numHands: this.recovery ? 2 : 3
        }
      })
    } catch (error) {
      this.dispose()
      throw error
    }
  }

  read(now: number) {
    return this.runner.read(this.video, now, () => {
      const { videoWidth: width, videoHeight: height } = this.video
      if (!width || !height) return
      const scale = (this.recovery ? 640 : 800) / Math.max(width, height)
      if (scale >= 1 || !this.inputContext) return this.video
      const w = Math.round(width * scale), h = Math.round(height * scale)
      if (this.input.width !== w || this.input.height !== h) {
        this.input.width = w
        this.input.height = h
      }
      try {
        this.inputContext.drawImage(this.video, 0, 0, w, h)
      } catch (error) {
        if (interruptedFrame(error)) return
        throw error
      }
      return this.input
    })
  }

  dispose() {
    if (this.closed) return
    this.closed = true
    this.stream?.getVideoTracks().forEach(track => track.removeEventListener('ended', this.ended))
    this.stream?.getTracks().forEach(track => track.stop())
    if (this.video.srcObject === this.stream) this.video.srcObject = null
    this.stream = undefined
    this.input.width = this.input.height = 1
    this.runner.dispose()
  }
}

export function showPose(canvas: HTMLCanvasElement, source: HTMLVideoElement, points: Point[],
  hand?: Hand, held = false, zoom = 1, close = false) {
  const scale = Math.min(1, 640 / Math.max(source.videoWidth, source.videoHeight))
  const width = Math.round(source.videoWidth * scale)
  const height = Math.round(source.videoHeight * scale)
  if (!width || !height) return
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  // Zoom the preview and its overlays together. Models always see the uncropped frame.
  ctx.setTransform(zoom, 0, 0, zoom, width * (1 - zoom) / 2, height * (1 - zoom) / 2)
  try {
    ctx.drawImage(source, 0, 0, width, height)
  } catch (error) {
    if (interruptedFrame(error)) return
    throw error
  }
  const tracked = points.length > 0
  const box = standingBox(width, height, close)
  ctx.strokeStyle = tracked ? '#a9ffcb' : '#ffe194'
  ctx.lineCap = 'round'
  ctx.lineWidth = 5 * width / 640
  ctx.fillStyle = tracked ? '#a9ffcb10' : '#ffe19410'
  ctx.fillRect(box.x, box.y, box.size, box.size)
  ctx.strokeRect(box.x, box.y, box.size, box.size)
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
