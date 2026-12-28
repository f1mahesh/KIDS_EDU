import type { Pose } from './pose'
import { fitFrame, Players, project } from './tracking/players.ts'
import { Runner } from './tracking/runner.ts'
import type { Detection, Expression } from './tracking/worker'

type Options = { people: number; mask: boolean; rear: boolean; expressive?:boolean }
type Sample = { poses: (Pose | null)[]; mask: HTMLCanvasElement | null; observed: (Pose | null)[] | null; expression?:Expression; expressionReady?:boolean }

// Keep the union of foreground masks in video space, then apply precisely the
// same mirroring and letterboxing as the preview. Feather uncertain edges.
class Silhouette {
  private readonly source = document.createElement('canvas')
  private readonly output = document.createElement('canvas')
  private rgba?: ImageData

  paint(masks: NonNullable<Detection['masks']>, frame: ReturnType<typeof fitFrame>,
    width: number, height: number, mirror: boolean) {
    const source = this.source, canvas = this.output
    const first = masks[0]
    if (!this.rgba || source.width !== first.width || source.height !== first.height) {
      source.width = first.width
      source.height = first.height
      this.rgba = new ImageData(source.width, source.height)
      this.rgba.data.fill(255)
    }
    const data = this.rgba.data
    for (let i = 0; i < first.pixels.length; i++) {
      let opacity = first.pixels[i]
      for (let m = 1; m < masks.length; m++) opacity = Math.max(opacity, masks[m].pixels[i])
      data[4 * i + 3] = (opacity - .28) * 580
    }
    source.getContext('2d')!.putImageData(this.rgba, 0, 0)
    const scale = Math.min(1, 800 / Math.max(width, height))
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale))
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    const ctx = canvas.getContext('2d')!
    ctx.setTransform((mirror ? -w : w) / width, 0, 0, h / height, mirror ? w : 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.drawImage(source, frame.x, frame.y, frame.width, frame.height)
    return canvas
  }
}

/** One session per camera choice. Only start() asks for permission. */
export class BodyTracker {
  private readonly video: HTMLVideoElement
  private readonly runner = new Runner()
  private stream?: MediaStream
  private status: 'new' | 'opening' | 'ready' | 'closed' | 'interrupted' = 'new'
  private mirrored = true
  private count = 1
  private players = new Players(1)
  private view = ''
  private silhouette?: Silhouette
  private expression?:Expression
  private expressionReady=false
  private mask: HTMLCanvasElement | null = null

  constructor(video: HTMLVideoElement) {
    this.video = video
  }

  private get closed() {
    return this.status === 'closed' || this.status === 'interrupted'
  }

  async start({ people, mask, rear, expressive }: Options) {
    if (this.status !== 'new') throw new Error('This camera session has already been used.')
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access needs HTTPS and a supported browser.')
    this.status = 'opening'
    this.count = Math.min(4, Math.max(1, Math.floor(people)))
    this.players = new Players(this.count)
    this.mirrored = !rear
    try {
      window.addEventListener('pagehide', this.interrupted, { once: true })
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: rear ? { exact: 'environment' } : 'user',
          width: { ideal: this.count > 1 ? 960 : 640 },
          height: { ideal: this.count > 1 ? 540 : 480 },
          frameRate: { ideal: 30 }
        }
      })
      if (this.closed) {
        stream.getTracks().forEach(t => t.stop())
        return
      }
      this.stream = stream
      const track = stream.getVideoTracks()[0]
      if (!track || track.readyState === 'ended') throw new Error('Camera unavailable.')
      track.addEventListener('ended', this.interrupted, { once: true })
      this.video.playsInline = true
      this.video.muted = true
      this.video.srcObject = stream
      await this.video.play()
      if (this.closed) return
      const base = new URL(import.meta.env.BASE_URL + 'vision/', document.baseURI).href
      await this.runner.start({
        base,
        expressive,
        options: {
          baseOptions: { modelAssetPath: base + 'pose_landmarker_lite.task', delegate: 'CPU' },
          runningMode: 'VIDEO', numPoses: this.count, outputSegmentationMasks: mask
        }
      })
      if (!this.closed) this.status = 'ready'
    } catch (error) {
      this.dispose()
      throw error
    }
  }

  private readonly interrupted = () => {
    this.dispose()
    this.status = 'interrupted'
  }

  sample(nowMs: number, width: number, height: number, fit=true): Sample {
    if (this.status === 'interrupted') throw new Error('Camera disconnected.')
    const { videoWidth, videoHeight } = this.video
    if (this.status !== 'ready' || !videoWidth || !videoHeight || width <= 0 || height <= 0) {
      return { poses: Array(this.count).fill(null), mask: null, observed: null }
    }
    const key = [width, height, videoWidth, videoHeight, fit].join('/')
    if (key !== this.view) {
      this.view = key
      this.players = new Players(this.count)
      this.mask = null
    }
    const result = this.runner.read(this.video, nowMs)
    let observed: (Pose | null)[] | null = null
    if (result) {
      const view = fitFrame(videoWidth, videoHeight, width, height, fit)
      const poses = result.landmarks.flatMap((points, i) =>
        points.length === 33 ? [project(points, result.worldLandmarks[i], view, this.mirrored)] : [])
      observed = this.players.update(poses, nowMs, view)
      this.expressionReady=Boolean(result.expressionReady)
      this.expression=result.expression && {...result.expression,hands:result.expression.hands.map(hand=>({...hand,
        x:view.x+(this.mirrored?1-hand.x:hand.x)*view.width,y:view.y+hand.y*view.height}))}
      const masks = result.masks
      this.mask = masks?.length
        ? (this.silhouette ??= new Silhouette()).paint(masks, view, width, height, this.mirrored)
        : null
    }
    const poses = this.players.read(nowMs)
    return { poses, mask: poses.some(Boolean) ? this.mask : null, observed,expression:poses.some(Boolean)?this.expression:undefined,expressionReady:this.expressionReady }
  }

  dispose() {
    if (this.closed) return
    this.status = 'closed'
    window.removeEventListener('pagehide', this.interrupted)
    this.stream?.getTracks().forEach(track => {
      track.removeEventListener('ended', this.interrupted)
      track.stop()
    })
    if (this.video.srcObject === this.stream) this.video.srcObject = null
    this.stream = undefined
    this.runner.dispose()
    this.silhouette = undefined
    this.mask = null
  }
}
