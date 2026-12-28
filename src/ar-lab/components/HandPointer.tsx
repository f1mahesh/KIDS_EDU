import { useEffect, useRef, type RefObject } from 'react'
import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { cameraCrop } from '../../components/handTracking'
import type { SpaceScene } from '../scene/SpaceScene'

export type HandState = 'off' | 'loading' | 'ready' | 'unavailable'
interface Props {
  video: HTMLVideoElement
  scene: SpaceScene
  action: RefObject<(id:string) => void>
  disabled: boolean
  change: (state: HandState) => void
}

// Reuse the active webcam and the Playroom's local model. No second stream or
// camera permission. Only load the detector after the player opts in.
async function openDetector() {
  const base = new URL('./vision/',document.baseURI)
  const bundle = new URL('vision_bundle.mjs',base).href
  const vision: typeof import('@mediapipe/tasks-vision') = await import(/* @vite-ignore */ bundle)
  const files = await vision.FilesetResolver.forVisionTasks(new URL('wasm',base).href)
  return vision.HandLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:new URL('hand_landmarker.task',base).href,delegate:'CPU'},
    runningMode:'VIDEO',numHands:1
  })
}

export function HandPointer({video,scene,action,disabled,change}: Props) {
  const cursor = useRef<HTMLDivElement>(null)
  const blocked = useRef(disabled)
  useEffect(() => {blocked.current = disabled},[disabled])

  useEffect(() => {
    const ring = cursor.current!
    let detector: HandLandmarker | undefined
    let stopped = false, frame = 0, previous = -1, last = 0
    let target: string | undefined, since = 0, selected = false
    const clear = () => {
      target = undefined
      ring.hidden = true
    }
    function sample(now: number) {
      if (stopped || !detector) return
      frame = requestAnimationFrame(sample)
      if (blocked.current || !video.videoWidth || video.readyState < 2) return clear()
      if (now-last < 55 || video.currentTime === previous) {
        if (now-last > 300) clear()
        return
      }
      previous = video.currentTime
      last = now
      try {
        const tip = detector.detectForVideo(video,now).landmarks[0]?.[8]
        if (!tip) return clear()
        // The preview is object-fit: cover. Map the uncropped camera point
        // into that same visible area, then reflect only the horizontal axis.
        const rect = video.getBoundingClientRect()
        const crop = cameraCrop(video.videoWidth,video.videoHeight,rect.width,rect.height,1)
        const u = (tip.x*video.videoWidth-crop.x)/crop.width
        const v = (tip.y*video.videoHeight-crop.y)/crop.height
        if (u<0 || u>1 || v<0 || v>1) return clear()
        const x = rect.left + rect.width*(video.classList.contains('mirrored') ? 1-u : u)
        const y = rect.top + rect.height*v
        const id = scene.pick(x,y)
        if (id !== target) {
          target = id
          since = now
          selected = false
        }
        const progress = target ? Math.min(1,(now-since)/850) : 0
        ring.hidden = false
        ring.style.transform = 'translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)'
        ring.style.setProperty('--fill',progress*360+'deg')
        if (target && !selected && progress===1) {
          selected = true
          action.current(target)
        }
      } catch {
        change('unavailable')
      }
    }

    void openDetector().then(model => {
      if (stopped) return model.close()
      detector = model
      change('ready')
      frame = requestAnimationFrame(sample)
    }).catch(() => { if (!stopped) change('unavailable') })
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      detector?.close()
    }
  },[video,scene,change,action])

  return <div className="fingertip" aria-hidden="true" ref={cursor} hidden/>
}
