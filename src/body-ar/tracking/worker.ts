import type { FaceLandmarker, HandLandmarker, FilesetResolver, GestureRecognizer, GestureRecognizerOptions,
  GestureRecognizerResult, PoseLandmarker, PoseLandmarkerOptions } from '@mediapipe/tasks-vision'
import type { Pose } from '../pose'

export type Expression = {smile:number; blink:number; hands:{x:number;y:number;pinch:boolean}[]}
export type Setup = { base: string; options: PoseLandmarkerOptions; expressive?:boolean; gestures?: GestureRecognizerOptions }
export type Detection = {
  landmarks: Pose[]; worldLandmarks: Pose[]
  capturedAt?: number; gestures?: GestureRecognizerResult
  expression?:Expression
  expressionReady?:boolean
  masks?: { width: number; height: number; pixels: Float32Array }[]
}
export type Vision = { FilesetResolver: typeof FilesetResolver; PoseLandmarker: typeof PoseLandmarker;
  FaceLandmarker: typeof FaceLandmarker; HandLandmarker: typeof HandLandmarker; GestureRecognizer: typeof GestureRecognizer }
type Input = Setup | { frame: ImageBitmap; now: number }

// The bundled MediaPipe version loads its WASM glue using importScripts.
// Keep this a classic worker without static runtime imports, including in Vite dev.
const scope = self as unknown as Pick<Worker, 'onmessage' | 'postMessage'>
let detector: PoseLandmarker
let recognizer: GestureRecognizer | undefined
let face: FaceLandmarker | undefined
let hands: HandLandmarker | undefined
let expression: Expression | undefined
let lastExpression = -Infinity
let expressionInterval = 180
let expressionReady = false
scope.onmessage = async ({ data }: MessageEvent<Input>) => {
  try {
    if ('base' in data) {
      const vision: Vision = await import(/* @vite-ignore */ data.base + 'vision_bundle.mjs')
      const wasm = await vision.FilesetResolver.forVisionTasks(data.base + 'wasm')
      detector = await vision.PoseLandmarker.createFromOptions(wasm, {
        ...data.options, canvas: new OffscreenCanvas(1, 1)
      })
      if (data.gestures) recognizer = await vision.GestureRecognizer.createFromOptions(wasm, {
        ...data.gestures, canvas: new OffscreenCanvas(1, 1)
      })
      scope.postMessage('ready')
      if(data.expressive){
        try {
          face=await vision.FaceLandmarker.createFromOptions(wasm,{
            baseOptions:{modelAssetPath:data.base+'face_landmarker.task'},runningMode:'VIDEO',outputFaceBlendshapes:true
          })
          hands=await vision.HandLandmarker.createFromOptions(wasm,{
            baseOptions:{modelAssetPath:data.base+'hand_landmarker.task'},runningMode:'VIDEO',numHands:2
          })
          expressionReady=true
        }catch{
          face?.close();hands?.close();face=hands=undefined
        }
      }
    } else {
      if(face && hands && data.now-lastExpression>=expressionInterval){
        const start=performance.now()
        try{
          const scores=face.detectForVideo(data.frame,data.now).faceBlendshapes[0]?.categories ?? []
          const strength=(name:string)=>scores.find(s=>s.categoryName===name)?.score ?? 0
          expression={smile:(strength('mouthSmileLeft')+strength('mouthSmileRight'))*.5,
            blink:Math.max(strength('eyeBlinkLeft'),strength('eyeBlinkRight')),
            hands:hands.detectForVideo(data.frame,data.now).landmarks.map(points=>{
              const tip=points[8], thumb=points[4], palm=points[9], wrist=points[0]
              const span=Math.hypot(palm.x-wrist.x,palm.y-wrist.y)
              return {x:tip.x,y:tip.y,pinch:span>0 && Math.hypot(tip.x-thumb.x,tip.y-thumb.y)<span*.38}
            })}
        }catch{
          face.close();hands.close();face=hands=expression=undefined;expressionReady=false
        }
        lastExpression=data.now
        expressionInterval=Math.max(180,(performance.now()-start)*5)
      }
      const gestures = recognizer?.recognizeForVideo(data.frame, data.now)
      detector.detectForVideo(data.frame, data.now, ({ landmarks, worldLandmarks, segmentationMasks }) => {
        // Mask memory belongs to WASM and is valid only in the callback.
        const masks = segmentationMasks?.map(m => ({
          width: m.width, height: m.height, pixels: m.getAsFloat32Array().slice()
        }))
        scope.postMessage({ landmarks, worldLandmarks, masks, expression, expressionReady, capturedAt: data.now, gestures },
          masks?.map(m => m.pixels.buffer) ?? [])
      })
    }
  } catch {
    scope.postMessage('failed')
  } finally {
    if ('frame' in data) data.frame.close()
  }
}
