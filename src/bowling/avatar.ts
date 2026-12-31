import { oval, star } from '../body-ar/art'
import { mannequin, type Pose } from '../body-ar/pose'
import { clamp } from './lane'
import { visible, type Hand, type Point } from './motion'

export const bowlerLooks = ['Prism', 'Man', 'Woman', 'Boy', 'Girl'] as const
export type BowlerLook = typeof bowlerLooks[number]

const outfits = {
  Prism: { shirt: '#9c74ef', trim: '#e1d4ff', hair: 'short', child: false },
  Man: { shirt: '#378dbe', trim: '#c5f4ff', hair: 'swept', child: false },
  Woman: { shirt: '#ae5fc4', trim: '#ffe0ff', hair: 'bob', child: false },
  Boy: { shirt: '#208d79', trim: '#dbff9f', hair: 'short', child: true },
  Girl: { shirt: '#d06473', trim: '#fff0a2', hair: 'puffs', child: true }
} as const

export class BowlerAvatar {
  private pose: Pose | undefined
  private holding?: number

  read(points: Point[], hand: Hand | undefined, held: boolean, aspect: number) {
    if (!visible(points[11]) || !visible(points[12])) {
      this.pose = undefined
      this.holding = undefined
      return
    }
    const chestX = (points[11].x + points[12].x) / 2
    const chestY = (points[11].y + points[12].y) / 2
    const size = visible(points[23]) && visible(points[24])
      ? clamp((points[23].y + points[24].y) / 2 - chestY, .15, .44)
      : clamp(Math.abs(points[11].x - points[12].x) * aspect * .88, .15, .42)
    const lean = clamp((.5 - chestX) * 145, -27, 27)
    const neutral = mannequin(lean, 36, 176, 'rest')
    const previous = this.pose
    const nearLeft = hand && (hand.wrist.x >= chestX) === (points[11].x >= chestX)
    const activeWrist = hand?.arm ?? (hand?.side === 'Left' ? 15 : hand?.side === 'Right' ? 16 : nearLeft ? 15 : 16)
    this.holding = hand && held ? activeWrist : undefined
    this.pose = neutral.map((idle, index) => {
      const tracked = hand && index === activeWrist ? hand.wrist : points[index]
      const point = visible(tracked) ? {
        x: lean + clamp((chestX - tracked.x) * aspect / size, -1.85, 1.85) * 42,
        y: 2 + clamp((tracked.y - chestY) / size, -1.65, 3.12) * 48,
        z: 0,
        visibility: 1
      } : idle
      if (!previous) return point
      return { ...point, x: previous[index].x * .25 + point.x * .75, y: previous[index].y * .25 + point.y * .75 }
    })
  }

  clear() {
    this.pose = undefined
    this.holding = undefined
  }

  paint(ctx: CanvasRenderingContext2D, look: BowlerLook, ball: string) {
    const p = this.pose
    if (!p) return
    const style = outfits[look]
    const skin = '#c88461', hair = '#332044', trousers = '#26233f'
    ctx.save()
    ctx.translate(125, 343)
    const scale = style.child ? .96 : 1.08
    ctx.scale(scale, scale)
    oval(ctx, 0, 155, 48, 9, '#10091e7a')
    function limb(a: number, b: number, width: number, color: string) {
      ctx.beginPath()
      ctx.lineCap = 'round'
      ctx.strokeStyle = color
      ctx.lineWidth = width
      ctx.moveTo(p![a].x, p![a].y)
      ctx.lineTo(p![b].x, p![b].y)
      ctx.stroke()
    }
    for (const side of [0, 1]) {
      limb(23 + side, 25 + side, 16, trousers)
      limb(25 + side, 27 + side, 14, trousers)
      oval(ctx, p[27 + side].x, p[27 + side].y + 4, 12, 6, style.trim)
      limb(11 + side, 13 + side, 14, style.shirt)
    }
    ctx.strokeStyle = skin
    ctx.lineCap = 'round'
    ctx.lineWidth = 9
    ctx.beginPath()
    ctx.moveTo(p[0].x, p[0].y + 7)
    ctx.lineTo((p[11].x + p[12].x) / 2, (p[11].y + p[12].y) / 2 + 1)
    ctx.stroke()
    ctx.fillStyle = style.shirt
    ctx.beginPath()
    ctx.moveTo(p[11].x, p[11].y - 5)
    ctx.lineTo(p[12].x, p[12].y - 5)
    ctx.lineTo(p[24].x, p[24].y + 8)
    ctx.lineTo(p[23].x, p[23].y + 8)
    ctx.closePath()
    ctx.fill()
    star(ctx, (p[11].x + p[12].x) / 2, (p[11].y + p[12].y) / 2 + 21, 7, style.trim)
    for (const side of [0, 1]) {
      const wrist = p[15 + side]
      limb(13 + side, 15 + side, 10, skin)
      oval(ctx, wrist.x, wrist.y, 8, 8, skin)
    }
    const x = p[0].x, y = p[0].y - 7, r = style.child ? 22 : 20
    if (style.hair === 'bob') oval(ctx, x, y + 6, r + 2, r + 8, hair)
    if (style.hair === 'puffs') {
      oval(ctx, x - r, y - r * .59, 10, 11, hair)
      oval(ctx, x + r, y - r * .59, 10, 11, hair)
    }
    oval(ctx, x, y, r, r * 1.1, skin)
    oval(ctx, x - 1, y - r * .67, r + 1, style.hair === 'swept' ? 10 : 8, hair, -.16)
    for (const side of [-1, 1]) oval(ctx, x + side * r * .35, y, 2.5, 3.5, '#2a1939')
    ctx.lineWidth = 2.2
    ctx.strokeStyle = '#68343d'
    ctx.beginPath()
    ctx.moveTo(x - 4.5, y + 8)
    ctx.quadraticCurveTo(x, y + 13, x + 4.5, y + 8)
    ctx.stroke()
    if (this.holding !== undefined) {
      const wrist = p[this.holding]
      oval(ctx, wrist.x, wrist.y - 6, 11, 11, style.trim)
      oval(ctx, wrist.x, wrist.y - 6, 9, 9, ball)
      oval(ctx, wrist.x - 3, wrist.y - 10, 3, 1.4, '#ffffffaa')
    }
    ctx.restore()
  }
}
