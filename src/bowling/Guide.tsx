import { HandGrab, Scan, MoveUpRight, type LucideIcon } from 'lucide-react'

const steps: { title: string; Icon: LucideIcon; detail: string }[] = [
  { title: 'Stand in the square', Icon: Scan, detail: 'Keep your head and feet in view, or choose Upper body for a nearby laptop. Other players can stand outside the square.' },
  { title: 'Grab the ball', Icon: HandGrab, detail: 'Raise either hand in view beside your body. Close your fist briefly until you see Ball held.' },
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
