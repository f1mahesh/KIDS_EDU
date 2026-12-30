import { deck, laneX, type Delivery, type Pin, type Shot } from './lane.ts'

export const palettes = {
  Starlight: { sky: '#241743', shadow: '#100b26', violet: '#56358c', glow: '#a58aff',
    accent: '#81fff0', pink: '#ff83bd', lane: '#ffcf92', ball: '#6238e1' },
  Sunset: { sky: '#49204a', shadow: '#21102c', violet: '#923e69', glow: '#ff9c9a',
    accent: '#ffe197', pink: '#ff986e', lane: '#ffd497', ball: '#bf345d' },
  Lagoon: { sky: '#073f52', shadow: '#072130', violet: '#176675', glow: '#59d8e4',
    accent: '#d4ffab', pink: '#9bdcff', lane: '#edcf9e', ball: '#067d8b' }
} as const
export type Theme = keyof typeof palettes
type Palette = (typeof palettes)[Theme]
export const arenaWidth = 900
export const arenaHeight = 580
type XY = [number, number]

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, w, h, 0, 0, 2 * Math.PI)
  ctx.fill()
}

function shape(ctx: CanvasRenderingContext2D, points: XY[], fill: string | CanvasGradient) {
  ctx.beginPath()
  for (const [i, [x, y]] of points.entries()) i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function gradient(ctx: CanvasRenderingContext2D, top: number, bottom: number, colors: string[]) {
  const fill = ctx.createLinearGradient(0, top, 0, bottom)
  colors.forEach((color, index) => fill.addColorStop(index / (colors.length - 1), color))
  return fill
}

function line(ctx: CanvasRenderingContext2D, a: XY, b: XY, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(...a)
  ctx.lineTo(...b)
  ctx.stroke()
}

function project(x: number, z: number) {
  const scale = 1 / (1 + z * .135)
  return { x: 450 + x * 276 * scale, y: 112 + 398 * scale, scale }
}

function stripe(ctx: CanvasRenderingContext2D, left: number, right: number, fill: string | CanvasGradient) {
  const a = project(left, -1.35), b = project(right, -1.35)
  const c = project(right, 13.1), d = project(left, 13.1)
  shape(ctx, [[a.x, a.y], [b.x, b.y], [c.x, c.y], [d.x, d.y]], fill)
}

export function paintArena(ctx: CanvasRenderingContext2D, colors: Palette, bumpers: boolean) {
  ctx.fillStyle = gradient(ctx, 0, 520, [colors.shadow, colors.sky, colors.shadow])
  ctx.fillRect(0, 0, arenaWidth, arenaHeight)
  const aura = ctx.createRadialGradient(450, 134, 12, 450, 134, 460)
  aura.addColorStop(0, colors.violet)
  aura.addColorStop(1, colors.shadow + '00')
  ctx.fillStyle = aura
  ctx.fillRect(0, 0, arenaWidth, arenaHeight)

  for (const side of [-1, 1]) {
    ctx.save()
    if (side < 0) { ctx.translate(900, 0); ctx.scale(-1, 1) }
    shape(ctx, [[602, 103], [900, 0], [900, 317], [602, 267]], colors.violet + '57')
    shape(ctx, [[602, 173], [900, 131], [900, 234], [602, 232]], colors.shadow + '90')
    line(ctx, [610, 173], [900, 129], colors.glow, 3.5)
    line(ctx, [610, 233], [900, 238], colors.pink + 'aa', 2)
    for (let i = 0; i < 6; i++) {
      const x = 619 + i * i * 11
      const top = 177 - (x - 619) * .13
      line(ctx, [x - 1, top], [x + 9, 231], colors.glow + '48', i > 2 ? 4 : 2)
      ellipse(ctx, x + 14, 253 + i * 3.5, 3 + i * 1.8, 2.5, i % 2 ? colors.pink : colors.accent)
    }
    line(ctx, [597, 105], [820, 11], colors.glow + '76', 3)
    line(ctx, [590, 88], [729, 0], colors.pink + '55', 2)
    line(ctx, [623, 47], [667, 1], colors.accent + 'a8', 3)
    ctx.restore()
  }

  // Backstop, neon portal and lit pin deck.
  ctx.fillStyle = colors.shadow
  ctx.beginPath()
  ctx.roundRect(307, 103, 286, 176, [52, 52, 15, 15])
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = colors.glow + 'aa'
  ctx.stroke()
  ctx.beginPath()
  ctx.roundRect(320, 113, 260, 157, [44, 44, 12, 12])
  ctx.fillStyle = gradient(ctx, 116, 282, [colors.violet, colors.sky, colors.shadow])
  ctx.fill()
  ctx.strokeStyle = colors.glow
  ctx.lineWidth = 5
  ctx.stroke()
  ctx.beginPath()
  ctx.roundRect(338, 151, 224, 110, [24, 24, 6, 6])
  ctx.strokeStyle = colors.pink + 'a0'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.fillStyle = colors.glow + '45'
  ctx.fillRect(325, 200, 250, 39)
  for (let n = 0; n < 5; n++) {
    const x = 450 + (n - 2) * 18
    const y = 136 + Math.abs(n - 2) * 4
    shape(ctx, [[x, y - 8], [x + 5, y], [x, y + 8], [x - 5, y]], n % 2 ? colors.pink : colors.accent)
  }
  line(ctx, [15, 311], [885, 311], colors.glow + '44', 3)
  stripe(ctx, -2.15, 2.15, gradient(ctx, 250, 580, [colors.sky, colors.violet, colors.shadow]))
  stripe(ctx, -1.43, 1.43, colors.shadow)
  stripe(ctx, -1.22, 1.22, gradient(ctx, 253, 570, [colors.violet, colors.shadow]))
  stripe(ctx, -1, 1, gradient(ctx, 253, 580, ['#ba7770', colors.lane, '#e99a70']))
  for (let board = 0; board < 25; board++) {
    const x = -1 + board * .08
    stripe(ctx, x, x + .073, board % 3 ? '#fff1c526' : '#a64d5b13')
    const seam = project(x, 1.5 + ((board * 13) % 18) * .4)
    const end = project(x + .077, 1.5 + ((board * 13) % 18) * .4)
    line(ctx, [seam.x, seam.y], [end.x, end.y], '#ad605b57', 1)
  }
  const foul = project(1, -.52)
  line(ctx, [arenaWidth - foul.x, foul.y], [foul.x, foul.y], colors.shadow + 'b6', 3)
  for (const side of [-1, 1]) {
    stripe(ctx, side * 1.25, side * 1.29, colors.glow)
    stripe(ctx, side * 1.32, side * 1.36, colors.pink + 'a8')
    if (bumpers) {
      stripe(ctx, side * .995, side * 1.055, colors.accent)
      stripe(ctx, side * 1.055, side * 1.085, colors.glow)
    }
  }
  for (let a = -3; a <= 3; a++) {
    const dot = project(a * .22, 2.15 + (3 - Math.abs(a)) * .13)
    shape(ctx, [[dot.x, dot.y - 6], [dot.x + 4.5, dot.y + 3], [dot.x - 4.5, dot.y + 3]], '#9655669c')
  }
}

function paintPin(ctx: CanvasRenderingContext2D, pin: Pin, colors: Palette) {
  const point = project(pin.x, pin.z)
  const scale = point.scale * 1.26
  ctx.save()
  ctx.globalAlpha = 1 - pin.fall * .27
  ellipse(ctx, point.x + 4, point.y + 2, 25 * scale, 7 * scale, '#401c419c')
  ctx.translate(point.x, point.y - Math.sin(pin.fall * Math.PI) * 10)
  ctx.rotate(pin.angle * pin.fall)
  ctx.scale(scale, scale * (1 - .44 * pin.fall))
  const shade = ctx.createLinearGradient(-22, 0, 22, 0)
  shade.addColorStop(0, '#b7a8d6')
  shade.addColorStop(.45, '#fffdf4')
  shade.addColorStop(.73, '#fffdf5')
  shade.addColorStop(1, '#ad9bc9')
  ctx.fillStyle = shade
  ctx.beginPath()
  ctx.moveTo(-15, 0)
  ctx.bezierCurveTo(-28, -10, -25, -28, -14, -39)
  ctx.bezierCurveTo(-6, -48, -7, -54, -10, -64)
  ctx.bezierCurveTo(-17, -85, 17, -85, 10, -64)
  ctx.bezierCurveTo(7, -54, 6, -48, 14, -39)
  ctx.bezierCurveTo(25, -28, 28, -10, 15, 0)
  ctx.closePath()
  ctx.fill()
  ctx.clip()
  ctx.fillStyle = colors.ball
  ctx.fillRect(-25, -58, 50, 5)
  ctx.fillStyle = colors.pink
  ctx.fillRect(-25, -50, 50, 4)
  ctx.restore()
}

function paintBall(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, spin: number, colors: Palette) {
  ellipse(ctx, x + radius * .16, y + radius * .87, radius * 1.12, radius * .27, '#35183180')
  const surface = ctx.createRadialGradient(x - radius * .34, y - radius * .44, radius * .08, x, y, radius)
  surface.addColorStop(0, colors.pink)
  surface.addColorStop(.43, colors.ball)
  surface.addColorStop(.79, colors.ball)
  surface.addColorStop(1, colors.shadow)
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(spin)
  ellipse(ctx, 0, 0, radius, radius, '#201237')
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, 2 * Math.PI)
  ctx.clip()
  // Keep lighting fixed while the seam and finger holes turn with the ball.
  ctx.rotate(-spin)
  ctx.translate(-x, -y)
  ctx.fillStyle = surface
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  ctx.translate(x, y)
  ctx.rotate(spin)
  ctx.strokeStyle = colors.glow + '82'
  ctx.lineWidth = radius * .13
  ctx.beginPath()
  ctx.ellipse(0, 0, radius * 1.2, radius * .69, -.58, Math.PI * .08, Math.PI * 1.12)
  ctx.stroke()
  ellipse(ctx, radius * .08, radius * .23, radius * .115, radius * .105, colors.shadow)
  ellipse(ctx, radius * .25, -radius * .23, radius * .103, radius * .10, colors.shadow)
  ellipse(ctx, radius * .53, -radius * .12, radius * .101, radius * .09, colors.shadow)
  ctx.restore()
  ellipse(ctx, x - radius * .35, y - radius * .46, radius * .29, radius * .091, '#fff9f49e')
}

export function paintPlay(ctx: CanvasRenderingContext2D, colors: Palette, pins: Pin[], shot: Shot,
  roll: Delivery | undefined, bumpers: boolean, guide: boolean, cover = false) {
  if (guide && !roll) {
    for (let z = .95; z < deck + .22; z += .48) {
      const x = laneX(shot, z, bumpers)
      if (Math.abs(x) > 1.06) break
      const pt = project(x, z)
      ellipse(ctx, pt.x, pt.y, 5.5 * pt.scale, 3.1 * pt.scale, colors.shadow + '8a')
      ellipse(ctx, pt.x, pt.y - 1, 3.9 * pt.scale, 2 * pt.scale, colors.accent)
    }
    const end = project(laneX(shot, deck, bumpers), deck)
    if (!bumpers && Math.abs(laneX(shot, deck, false)) > 1.06) {
      ctx.strokeStyle = colors.pink
    } else {
      ctx.strokeStyle = colors.accent
    }
    ctx.beginPath()
    ctx.ellipse(end.x, end.y + 4, 12, 4.6, 0, 0, 2 * Math.PI)
    ctx.lineWidth = 2
    ctx.stroke()
  }
  const z = roll?.z ?? 0
  const ordered = [...pins].sort((a, b) => b.z - a.z)
  for (const pin of ordered.filter(pin => pin.z >= z)) paintPin(ctx, pin, colors)
  if (z < 12.82) {
    const ball = project(roll?.x ?? shot.start, z)
    const radius = (cover ? 63 : 42) * ball.scale
    paintBall(ctx, ball.x, ball.y - radius * (roll?.gutter ? .36 : .87), radius, roll?.spin ?? -.46, colors)
  }
  for (const pin of ordered.filter(pin => pin.z < z)) paintPin(ctx, pin, colors)
}
