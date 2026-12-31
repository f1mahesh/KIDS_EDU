import { HandGrab, Scan, MoveUpRight, type LucideIcon } from 'lucide-react'

const steps: { title: string; Icon: LucideIcon; detail: string }[] = [
  { title: 'Stand on the line', Icon: Scan, detail: 'Center both feet near the line in the camera preview. Keep your whole body in view and let the other players stand off the line.' },
  { title: 'Grab the ball', Icon: HandGrab, detail: 'Raise one hand to chest height. Close it into a fist and hold until you see Ball held.' },
  { title: 'Aim and roll', Icon: MoveUpRight, detail: 'Lean to aim. Swing with your fist closed, then open the same palm toward the camera. A faster swing adds power.' }
]

export function BowlingSteps({ current }: { current?: number }) {
  return <ol className={current === undefined ? 'prism-instructions' : 'prism-steps'} aria-label="Camera bowling steps">
    {steps.map(({ title, detail, Icon }, index) => <li key={title} aria-current={current === index ? 'step' : undefined}>
      <Icon size={18} aria-hidden="true"/>
      {current === undefined ? <div><strong>{title}</strong><p>{detail}</p></div> : <span>{title}</span>}
    </li>)}
  </ol>
}
