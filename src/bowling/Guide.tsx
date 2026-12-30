import { HandGrab, Scan, MoveUpRight, type LucideIcon } from 'lucide-react'

const steps: { title: string; Icon: LucideIcon; detail: string }[] = [
  { title: 'Get in view', Icon: Scan, detail: 'Face the camera and show both shoulders. Leave room for a small arm swing.' },
  { title: 'Grab the ball', Icon: HandGrab, detail: 'Raise one hand to chest height. Close it into a fist and hold until you see Ball held.' },
  { title: 'Aim and roll', Icon: MoveUpRight, detail: 'Lean to move the dotted line, then open the same hand to roll. A faster swing adds power.' }
]

export function BowlingSteps({ current }: { current?: number }) {
  return <ol className={current === undefined ? 'prism-instructions' : 'prism-steps'} aria-label="Camera bowling steps">
    {steps.map(({ title, detail, Icon }, index) => <li key={title} aria-current={current === index ? 'step' : undefined}>
      <Icon size={18} aria-hidden="true"/>
      {current === undefined ? <div><strong>{title}</strong><p>{detail}</p></div> : <span>{title}</span>}
    </li>)}
  </ol>
}
