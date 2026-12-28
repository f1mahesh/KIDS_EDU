import { CanvasTexture, SRGBColorSpace } from 'three'
import type { Friend } from '../config/quests'

type Brush = CanvasRenderingContext2D
function brush(width = 1024) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = width / 2
  const g = canvas.getContext('2d')!
  g.translate(width / 2, width / 4)
  // Work in longitude and latitude, prime meridian facing the player.
  g.scale(width / (Math.PI * 2), width / (Math.PI * 2))
  return g
}

function oval(g: Brush, x: number, y: number, w: number, h: number, color: string | CanvasGradient, angle = 0) {
  g.fillStyle = color
  g.beginPath()
  g.ellipse(x, y, w, h, angle, 0, Math.PI * 2)
  g.fill()
}

function fill(g: Brush, colors: string[], top = -1.3, bottom = 1.2) {
  const gradient = g.createLinearGradient(0, top, 0, bottom)
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color))
  return gradient
}

function continents(g: Brush, relief: Brush) {
  const land = [
    'M-2 -1.17 Q-1.5 -1.39 -1.04 -1.05 Q-.74 -1.18 -.42 -1.02 Q-.22 -.9 -.36 -.78 Q-.46 -.69 -.23 -.68 C-.07 -.68 -.05 -.5 -.21 -.46 Q-.45 -.43 -.48 -.27 Q-.5 -.19 -.64 -.22 C-.9 -.29 -.83 -.01 -.6 .06 Q-.53 .15 -.66 .15 Q-.93 .03 -1.02 -.14 C-1.21 -.38 -1.62 -.17 -1.67 -.6Z',
    'M-.75 .12 C-.59 .11 -.57 .23 -.42 .24 S-.16 .35 -.28 .48 Q-.31 .63 -.48 .7 Q-.61 .79 -.65 1.01 C-.82 1.26 -.86 .9 -.83 .73 Q-.78 .6 -.97 .52 C-1.12 .35 -.97 .15 -.75 .12',
    'M.15 -.76 Q.29 -.95 .54 -.91 C.55 -1.03 .74 -1.05 .86 -.98 Q1.38 -1.2 1.88 -.88 L2.55 -.91 2.85 -.27 Q2.13 -.32 1.83 .16 Q1.58 .36 1.45 -.04 C1.24 -.27 1.19 -.04 1.08 .04 Q.96 .14 .88 -.08 C.84 -.21 .65 -.18 .61 -.36 Q.58 -.46 .41 -.4 Q.21 -.37 .38 -.55 C.6 -.73 .11 -.53 .15 -.76',
    'M.63 -.28 Q.92 -.32 1.02 -.1 Q1.06 .04 1.26 .09 Q1.35 .17 1.15 .28 C1.01 .39 1.12 .59 .87 .7 Q.7 .77 .75 .52 C.81 .32 .57 .34 .61 .19 Q.65 .06 .54 -.02 C.49 -.12 .5 -.24 .63 -.28',
    'M1.74 .61 C2.09 .49 2.05 .28 2.28 .41 Q2.77 .76 2.26 .86 Q2 .76 1.76 .85Z',
    'M-3.2 1.37 Q-2.54 1.07 -2 1.26 T-.99 1.27 T.24 1.27 T1.6 1.31 T3.2 1.37 V1.7 H-3.2Z'
  ]
  const greens = fill(g, ['#cbed83', '#8cdd70', '#47be83', '#6ecf76'])
  for (const d of land) {
    const shape = new Path2D(d)
    g.save()
    g.translate(.014, .042)
    g.fillStyle = '#087f9d88'
    g.fill(shape)
    g.restore()
    g.fillStyle = greens
    g.fill(shape)
    g.save()
    g.clip(shape)
    g.translate(0, .018)
    g.lineWidth = .028
    g.strokeStyle = '#e0ff9985'
    g.stroke(shape)
    g.restore()
    relief.fillStyle = 'white'
    relief.fill(shape)
  }
  for (const [x, y, size] of [[-.16,-.99,.066],[.07,-.51,.05],[.13,-.48,.024],[1.33,.6,.085],[-.1,.47,.038],[-.18,.53,.021],[-.44,.094,.026]]) {
    oval(g, x, y, size * .79, size, greens, .5)
    oval(relief, x, y, size * .79, size, 'white', .5)
  }
  for (const [x,y,size] of [[-.74,-.68,.21],[.5,-.83,.19],[.9,.32,.17],[-.31,.89,.27],[-1.37,-.02,.17],[1.6,-.44,.24],[-2.2,.42,.26]]) {
    g.save()
    g.translate(x, y)
    g.scale(size, size)
    const cloud = new Path2D('M-.78 .2 C-1.11 .2 -1.12 -.24 -.57 -.24 C-.57 -.73 .3 -.73 .32 -.3 Q.78 -.42 .77 -.09 C1.23 -.09 1.12 .2 .76 .2Z')
    g.fillStyle = '#08568440'
    g.fill(cloud)
    g.translate(0,-.16)
    g.fillStyle = '#fffefa'
    g.fill(cloud)
    g.restore()
  }
}

function rock(g: Brush, relief: Brush, red: boolean) {
  if (red) {
    for (const d of [
      'M-1.9 -.73 Q-1.35 -.55 -.74 -.75 C-.24 -.94 -.32 -.32 .04 -.47 C.56 -.75 .54 -.29 1.8 -.59 V-1.63 H-1.9Z',
      'M-1.84 .41 Q-.83 .23 -.53 .58 Q-.43 .67 -.11 .61 C.42 .43 .28 .68 .71 .34 Q1 .14 1.8 .09 V1.7 H-1.84Z'
    ]) {
      g.fillStyle = '#db453b50'
      g.fill(new Path2D(d))
    }
  }
  const craters = [
    [-.77,-.53,.154],[.44,-.78,.097],[.92,-.3,.193],[.67,-.12,.052],
    [-.51,-.45,.048],[-.92,.14,.075],[-.56,.57,.116],[.48,.66,.16],
    [.82,.48,.06],[-.19,-1.01,.055],[-.17,.96,.073],[1.54,.24,.14],
    [-1.44,-.19,.13],[-1.2,.58,.12],[2.42,-.51,.22],[-2.1,.38,.27]
  ]
  for (const [x,y,r] of craters) {
    const w = r / Math.cos(y)
    oval(g, x, y+.018, w, r, red ? '#ffb27095' : '#ffffff70')
    oval(g, x, y, w, r, fill(g,red ? ['#c24632','#ed6247','#fb7d56'] : ['#372a3666','#5141571a'],y-r,y+r))
    oval(relief, x, y, w, r, '#303030')
  }
}

export function paint(friend: Friend, id: string) {
  const g = brush(), relief = brush(512)
  const { color, style } = friend
  relief.fillStyle = '#888'
  relief.fillRect(-4,-2,8,4)
  g.fillStyle = style === 'earth' ? fill(g, ['#62d9ff','#339ff1','#2376e5']) :
    style === 'sun' ? fill(g, ['#fff187','#ffcf3e','#ff9226']) :
    id === 'mars' ? fill(g, ['#ffad76','#ff7853','#f0553c']) : color
  g.fillRect(-4,-2,8,4)
  if (style === 'earth') continents(g, relief)
  if (style === 'rock') rock(g, relief, id === 'mars')
  if (style === 'sun') {
    for (const [x,y,r] of [[-.82,-.41,.075],[-.62,-.47,.037],[.89,.12,.052],[.52,.63,.07],[.71,.56,.04],[-.43,.69,.034],[.6,-.79,.053]]) {
      oval(g, x,y,r,r,'#ff9a2d70')
    }
  }
  if (style === 'bands' || style === 'rings') {
    for (let i = 0; i < 15; i++) {
      const y = -1.52 + i * .21
      g.beginPath()
      for (let x = -3.2; x <= 3.3; x += .04) g.lineTo(x, y + .038 * Math.sin(x*6+i) + .02*Math.cos(x*10))
      g.strokeStyle = i % 3 ? '#fff8da66' : '#44204438'
      g.lineWidth = i % 2 ? .066 : .157
      g.stroke()
    }
    if (id === 'jupiter') {
      oval(g,.6,.39,.37,.18,'#ffecd2')
      oval(g,.59,.4,.28,.13,'#c35026')
    }
  }
  for (const x of [-.465,.465]) oval(g,x,.172,.109,.063,style === 'sun' ? '#ff8c60' : '#ff998b')
  // Deterministic fine grain gives the painted clay a little surface texture.
  const pixels = g.getImageData(0,0,g.canvas.width,g.canvas.height)
  let seed = 7
  for (let i=0; i<pixels.data.length; i+=4) {
    seed = (seed * 16807) % 2147483647
    const noise = 9 * (seed / 2147483647 - .5)
    for (let j=i; j<i+3; j++) pixels.data[j] += noise
  }
  g.putImageData(pixels,0,0)
  const map = new CanvasTexture(g.canvas)
  map.colorSpace = SRGBColorSpace
  return { map, bumpMap: new CanvasTexture(relief.canvas), bumpScale: .012 }
}
