// Project the stage in a fixed-height space so the three islands line up
// with the answer buttons regardless of the amount of scenery in view.
export const height = 720
export const lanes = [.2, .5, .8]
export const sizeFor = (w: number) => ({
  x: Math.min(214, w * .122),
  z: Math.max(36, Math.min(80, w * .059)),
  hero: Math.min(143, w * .305),
  ledge: Math.min(340, w * .205)
})

export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

type Paint = string | CanvasGradient
type Brush = CanvasRenderingContext2D
function tools(c: Brush) {
  function gradient(top: number, bottom: number, ...colors: string[]) {
    const g = c.createLinearGradient(0, top, 0, bottom)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  function oval(color: Paint, x: number, y: number, rx: number, ry: number) {
    c.fillStyle = color
    c.beginPath()
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    c.fill()
  }
  function polygon(color: Paint, ...points: number[]) {
    c.fillStyle = color
    c.beginPath()
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.closePath()
    c.fill()
  }
  return { gradient, oval, polygon }
}

// The painted distance layer is also used by the non-WebGL version.
export function backdrop(c: Brush, w: number) {
  const { gradient, oval, polygon } = tools(c)
  const random = randomSource(358)
  const sky = gradient(0, 306, '#8676be', '#ea8691', '#ffb681', '#fff0a7')
  c.fillStyle = sky
  c.fillRect(0, 0, w, 310)
  const sun = w * .27
  const glow = c.createRadialGradient(sun, 240, 12, sun, 240, 156)
  glow.addColorStop(0, '#fffac0')
  glow.addColorStop(1, '#ffed8200')
  oval(glow, sun, 240, 156, 156)
  oval('#fffbd2', sun, 240, 44, 44)
  for (let i = 0; i < 21; i++) {
    const x = random() * w, y = random() * 170 + 46, r = 10 + random() * 21
    const tint = '#fff2ce28'
    polygon(tint, x - 3 * r, y, x - r, y - 5, x, y - r * .48, x + 2 * r, y - 4, x + 3 * r, y)
  }
  for (let i = 0; i < 3; i++) {
    for (let x = -96; x <= w + 100;) {
      const y = 208 + i * 30 + random() * 42, r = 27 + random() * 90
      const hue = ['#df7d8c', '#b46688', '#835881'][i]
      polygon(gradient(y, 320, hue, '#f89475'), x-r, 310, x-r*.48,y+16, x,y, x+r,310)
      polygon('#ffcf8b42', x, y, x + r*.43,y+(310-y)*.8, x+r,310)
      x += r * .65
    }
  }
  function volcano(cx: number, y: number, scale: number) {
    c.save()
    c.translate(cx, y)
    c.scale(scale, scale)
    // Sunlit, overlapping puffs inside the rising plume.
    for (let i = 9; i >= 0; i--) {
      const x = -i * 4 + Math.sin(i*.8) * 9, r = 12 + i * 2
      const mist = gradient(-i*12-r, -i*12+r, '#ffcea0', '#ee8e92', '#bb6181')
      oval(mist,x,-i*12,r,r*.8)
      oval(mist,x-r*.7,-i*12+7,r*.64,r*.56)
      oval(mist,x+r*.83,-i*12+3,r*.46,r*.51)
    }
    polygon(gradient(0, 152, '#6c3d67', '#8b4868', '#673d65'),
      -204,158, -110,94, -75,70, -45,18, -35,0, 29,0, 66,56, 87,77, 115,112, 218,158)
    polygon('#ea7359', -204,158, -110,94,-75,70,-45,18,-35,0, -29,4, -63,78, -82,88)
    polygon('#af4c60', -175,158, -63,78,-29,4,-22,10,-51,90)
    polygon('#523760', 24,8, 66,56, 87,77, 115,112, 174,154, 86,130, 46,63)
    polygon('#cd5461', -72,146, -19,13, -8,11, -53,143)
    polygon('#663458', -23,140, -8,10, 13,12, 45,107)
    // Angular lava braids, each with a hot inner stream.
    for (const [tint, r] of [['#ff5528', 9], ['#ffbd39', 5], ['#fff589', 2]] as const) {
      c.strokeStyle = tint
      c.lineWidth = r
      c.lineJoin = 'round'
      for (const stream of [[-18,2,-26,24,-44,51,-53,57,-68,84,-103,108,-119,133],
        [1,6,3,24,-2,39,1,59,-22,120], [18,4,30,35,44,54,51,75,73,98,91,134]]) {
        c.beginPath()
        for(let i = 0; i < stream.length; i+=2)c.lineTo(stream[i],stream[i+1])
        c.stroke()
      }
    }
    oval('#ff7031',-2,3,36,9)
    oval('#ffdb51',-2,1,35,6)
    oval('#fff7b8',-3,0,28,3)
    for(let i=0;i<17;i++)oval('#ffea82', random()*68-35, -random()*54, 1.2, 2)
    c.restore()
  }
  volcano(w*.106,213,.66)
  volcano(w*.84,157,1)
  for(let x=-15;x<w+18;){
    const y=278+random()*22, r=random()*15+6
    polygon('#653858',x-r,308,x-r,y+7,x-3,y,x+r,y+3,x+r,308)
    polygon('#a55062',x-r,y+7,x-3,y,x+r,y+3,x,y+9)
    x+=r*1.1
  }

  c.fillStyle = gradient(304,height,'#ffcb51','#ff812d','#f54721','#a7233b')
  c.fillRect(0,304,w,height-304)
  // Irregular, cooling patches and hot fissures in perspective.
  for(let i=0;i<190;i++){
    const y = 304 + random()**1.7 * 423, x=random()*w, r=(.18+(y-304)/315)*(16+random()*115)
    const d=r*(.07+random()*.15)
    polygon(i%3 ? '#c5293438' : '#ffcc393b', x-r,y, x-r*.42,y-d, x+r*.56,y-d*.6, x+r,y, x+r*.44,y+d, x-r*.58,y+d*.6)
    if(i%5===1)polygon('#ffc538a8',x-r,y, x-r*.42,y-d, x+r*.56,y-d*.6, x-r*.38,y-d*.7)
  }
  for(let i=0;i<430;i++){
    const y = 304+random()**2*413, x=random()*w
    const r = (1+(y-304)/95)*(2+random()*17)
    const d = r*.024 + .6
    polygon(i%4 ? '#ffe95088' : '#fff899cc', x-r,y, x+r*.34,y-d, x+r,y, x-r*.52,y+d)
  }
  const size=sizeFor(w)
  for(const lane of lanes){
    const x=lane*w, y=height*.61+54
    oval('#ffb129',x,y,size.x*1.1,size.z*1.07)
    oval('#ffec69',x,y,size.x*1.055,size.z*1.04)
    oval('#ff7b27',x,y,size.x*1.02,size.z)
  }
}

export function flatIslands(c: Brush, w: number, selected: number, won: boolean) {
  const {oval, gradient, polygon} = tools(c)
  const size = sizeFor(w)
  function stone(x: number,y: number,r: number,d: number,chosen: boolean) {
    const sides = gradient(y+d*.8, y+d+55, '#372047','#542649','#b33038','#ff7130')
    oval(sides,x,y+55,r*.975,d)
    polygon(sides,x-r,y,x+r,y,x+.975*r,y+56,x+.54*r,y+56+d*.8,x-.38*r,y+56+d*.85,x-.975*r,y+55)
    polygon('#ff987122',x-r*.88,y,x-r*.57,y,x-r*.59,y+d*.79+55,x-r*.9,y+d*.4+55)
    polygon('#27194177',x+r*.48,y,x+r*.76,y,x+r*.75,y+d*.63+52,x+r*.5,y+d*.85+53)
    oval('#472449',x,y+10,r,d)
    oval(chosen?'#fffd8e':gradient(y-d,y+d,'#b5809c','#ffd1aa','#a7768d'),x,y,r,d)
    oval(gradient(y-d,y+d,'#624971','#3e365e'),x,y,r*.94,d*.88)
    for(const [dx,dy,scale,tilt] of [[-.7,-.53,.58,-.65],[-.58,-.57,1,-.2],[-.45,-.56,.53,.44],
      [.7,-.38,.54,.4],[.82,-.3,.31,.77]]){
      c.save()
      c.translate(x+r*dx,y+d*dy)
      c.rotate(tilt)
      const s=Math.min(1,r/121)*scale
      c.scale(s,s)
      polygon('#0ba4c9',-14,0,-18,-41,-4,-56,15,-44,12,0)
      polygon('#4eefee',-14,0,-18,-41,-4,-56,-6,-37,-4,0)
      polygon('#abfff6',-18,-41,-4,-56,15,-44,-6,-37)
      c.restore()
      oval('#38243f',x+r*dx,y+d*dy,r*.11*scale,d*.14)
    }
  }
  lanes.forEach((lane,i)=>stone(lane*w,height*.61,size.x,size.z,selected===i))
  stone(w*.5, height*.917, size.ledge, Math.min(92,w*.133), false)
  c.save()
  c.translate(won && selected>=0 ? lanes[selected]*w : w*.5, height*(won ? .56 : .89))
  c.scale(size.hero/100,size.hero/100)
  oval('#291d49',0,0,34,6)
  c.lineCap='round'
  c.strokeStyle='#23ab94'
  c.lineWidth=13
  c.beginPath()
  c.moveTo(8,-17)
  c.quadraticCurveTo(40,-2,48,-26)
  c.stroke()
  oval('#28ba98',0,-26,25,27)
  oval('#fff0b4',0,-20,15,19)
  oval('#ffae35',0,-88,10,11)
  for(const s of [-1,1]){
    oval('#26ca97',22*s,-25,7,12)
    oval('#119d86',16*s,-7,11,7)
    for(const i of [-1,0,1])oval('#fff0b4',16*s+i*5,-3,2.3,2.5)
    oval('#ff9141',20*s,-83,9,11)
    oval('#ff663c',33*s,-73,9,10)
  }
  oval(gradient(-89,-33,'#7efab5','#35dba3','#09ad86'),0,-62,37,30)
  oval('#a0efa1',0,-51,29,17)
  for(const s of [-1,1]){
    oval('#fff',17*s,-64,9,11)
    oval('#261840',16*s,-64,7,10)
    oval('#fffde5',16*s-2,-69,2.5,2.5)
    oval('#fffde5',16*s+2,-61,1,1)
    oval('#ff867c',24*s,-54,5,2.4)
    oval('#129e80',6*s,-59,1.5,2)
    oval('#c8ffdd',8*s,-80,2.2,2.2)
  }
  c.strokeStyle='#281539'
  c.lineWidth=2
  c.beginPath()
  c.moveTo(-8,-51)
  c.quadraticCurveTo(0,-43,8,-51)
  c.stroke()
  c.restore()
}
