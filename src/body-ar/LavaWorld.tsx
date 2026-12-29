import { useEffect, useRef } from 'react'
import * as T from 'three'
import { backdrop, flatIslands, height, lanes, randomSource, sizeFor } from './lavaWorldBackdrop'
import { basalt, hatchling, island } from './lavaWorldModels'

type Props = { selected: number; won: boolean; step: number; reduced: boolean; paused: boolean }

function makeWorld(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { antialias:true, alpha:true })
  if(!context)return
  const renderer = new T.WebGLRenderer({ canvas, context, antialias:true, alpha:true })
  const camera = new T.OrthographicCamera(-1,1,height/2,-height/2,.1,10000)
  camera.position.z = 5000
  const scene = new T.Scene()
  const key = new T.DirectionalLight('#fff6da',2.05)
  key.position.set(-4,6,5)
  const edge = new T.DirectionalLight('#ffd18a',2.75)
  edge.position.set(4,2,-4)
  scene.add(key,edge,new T.HemisphereLight('#fffbff','#ffb589',2.13))
  const rocks = lanes.map((_,i)=>island(42+i))
  const start = island(78)
  const tilt = .56
  const bridge = [basalt(66),basalt(74)]
  const dino = hatchling()
  const shadow = new T.Mesh(new T.CircleGeometry(1,32),
    new T.MeshBasicMaterial({color:'#130c39',opacity:.48,transparent:true,depthWrite:false}))
  scene.add(dino.root,shadow,...bridge)
  for(const rock of [...rocks,start]){
    rock.group.rotation.x = tilt
    scene.add(rock.group)
  }
  const random = randomSource(457)
  // Crystalline columns frame both banks. The central route stays clear.
  const banks = Array.from({length:24},(_,i)=>{
    const column = basalt(i+3,'outcrop')
    column.rotation.x=.39
    scene.add(column)
    return {
      column, side:i%2?1:-1,
      x:random(), y:random(), radius:random()*.6+.55, far:i<14
    }
  })
  // Batch small glints and rising sparks to keep the phone draw count low.
  const flecks = Array.from({length:104},(_,i)=>({
    x:random(), y:random(), drift:random()*30, speed:.16+random()*.18,
    size:random()*.7+.3, ripple:i%2===0
  }))
  const embers = new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({color:'#fff399'}),flecks.length)
  embers.frustumCulled=false
  scene.add(embers)
  const matrix = new T.Matrix4()
  let w = 1
  let size = sizeFor(w)
  function resize(width:number, h:number, ratio:number) {
    renderer.setPixelRatio(ratio)
    renderer.setSize(width,h,false)
    w = width*height/h
    size = sizeFor(w)
    camera.left=-w/2
    camera.right=w/2
    camera.updateProjectionMatrix()
    rocks.forEach(({group,gems},i)=>{
      group.position.set((lanes[i]-.5)*w,-.11*height,0)
      group.scale.set(size.x,54/Math.cos(tilt),size.z/Math.sin(tilt))
      gems.scale.y=Math.min(1,size.x/113+.18)
    })
    start.group.position.set(0,-height*.423,850)
    start.group.scale.set(size.ledge,90,Math.min(186,w*.265))
    start.gems.scale.y=Math.min(1,w/1050)
    start.halo.visible=false
    banks.forEach(({column,side,x,y,radius,far})=>{
      const r = radius * Math.min(w*.067,90) * (far ? .45 : 1.38)
      const py = far ? 301 + y*43-r*.9 : 548+y*185
      column.position.set(side*(.5*w-x*r*1.1),height*.5-py,far?-550+y*160:480+y*200)
      column.scale.set(r,r*(far?1.7:2.7),r)
    })
  }
  function draw(props:Props, time:number, elapsed:number) {
    const {selected,won,reduced}=props
    const choose = won && selected>=0
    const dx = selected>=0 ? lanes[selected]-.5 : 0
    const win = choose ? reduced ? 2 : elapsed : 0
    const progress = T.MathUtils.clamp((win-.12)/1.03,0,1)
    const ease = progress*progress*(3-2*progress)
    rocks.forEach(({halo,stone,gems},i)=>{
      const active=i===selected
      halo.visible=active
      halo.material.color.set(choose?'#93ffbe':'#fff77b')
      stone.material.color.setScalar(active?1.43:1)
      gems.position.y=active?Math.sin(time*4)*.04+.045:0
    })
    bridge.forEach((b,i)=>{
      b.visible = choose
      const rise = Math.min(1,Math.max(0,win*6-i*.7))
      const fraction = (i+1)/3
      const r = size.x*(i?.39:.46)
      b.position.set(dx*w*fraction, height*(-.365+fraction*.241) - (1-rise)*32,650-i*240)
      b.rotation.x=tilt
      b.scale.set(r*rise,55*rise,Math.min(46,r)*rise)
    })
    // Feet remain planted at both ends of the arc. Only the body leaves
    // the ground; the projected contact shadow contracts as the jump rises.
    const hop = Math.sin(progress*Math.PI)
    const x = dx*w*ease
    const y = height*(-.395+.335*ease)
    const squash = win>1.15 && win<1.39 ? Math.sin((win-1.15)*Math.PI/.24) : 0
    const scale = size.hero/100
    shadow.position.set(x,y,1300)
    shadow.scale.set(size.hero*(.38-hop*.17),size.hero*.075,1)
    shadow.material.opacity=.49-hop*.35
    dino.root.position.set(x,y+hop*78,1600)
    dino.root.rotation.z=-dx*hop*.68
    dino.root.rotation.y=dx*(1-ease)*.82
    dino.root.scale.setScalar(scale)
    dino.root.scale.y*=1+hop*.05-squash*.12
    dino.animate(time,hop,dx*(1-ease)*1.8)
    flecks.forEach(({x,y,speed,drift,size,ripple},i)=>{
      const t=(time*speed+x)%1
      const s=size*Math.sin(t*Math.PI)
      if(ripple){
        matrix.makeScale(44*s,.56+s,1)
        matrix.setPosition((x-.5)*w+drift*t,54-y*404,-300)
      }else{
        matrix.makeScale(s*2.6,s*4.1,1)
        matrix.setPosition((x-.5)*w+drift*Math.sin(t*5),48-y*385+t*132,190)
      }
      embers.setMatrixAt(i,matrix)
    })
    embers.instanceMatrix.needsUpdate=true
    renderer.render(scene,camera)
  }
  function dispose() {
    const buffers = new Set<T.BufferGeometry>()
    const materials = new Set<T.Material>()
    scene.traverse(node=>{
      if(node instanceof T.Mesh){
        buffers.add(node.geometry)
        materials.add(node.material)
      }
    })
    embers.dispose()
    buffers.forEach(geometry=>geometry.dispose())
    materials.forEach(material=>material.dispose())
    renderer.dispose()
  }
  return {resize,draw,dispose}
}

export default function LavaWorld(props:Props) {
  const scenery = useRef<HTMLCanvasElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const update = useRef<(state:Props)=>void>(()=>{})
  useEffect(()=>{
    const paper=scenery.current!, gl=canvas.current!
    const ctx=paper.getContext('2d')!
    let world: ReturnType<typeof makeWorld>
    try {
      world = makeWorld(gl)
    } catch {
      // Some devices advertise WebGL 2 but cannot allocate a renderer.
      gl.hidden = true
    }
    let current=props, width=1, frame=0, time=0, winStart=0, last=0
    function paint() {
      if(world)world.draw(current,current.reduced?0:time,time-winStart)
      else {
        backdrop(ctx,width)
        flatIslands(ctx,width,current.selected,current.won)
      }
    }
    function loop(now:number) {
      if(now-last>=32) {
        time+=Math.min((now-last)*.001,.1)
        last=now
        paint()
      }
      frame=requestAnimationFrame(loop)
    }
    function resize() {
      const w = paper.clientWidth, h = paper.clientHeight
      if(!w||!h)return
      const ratio=Math.min(devicePixelRatio,1.5)
      width=w*height/h
      paper.width=Math.round(w*ratio)
      paper.height=Math.round(h*ratio)
      ctx.setTransform(paper.width/width,0,0,paper.height/height,0,0)
      if(world)backdrop(ctx,width)
      world?.resize(w,h,ratio)
      paint()
    }
    update.current=next=>{
      if(!current.won || next.step!==current.step)winStart=time
      current=next
      cancelAnimationFrame(frame)
      paint()
      if(world && !current.reduced && !current.paused) {
        last=performance.now()
        frame=requestAnimationFrame(loop)
      }
    }
    const observer = new ResizeObserver(resize)
    observer.observe(paper)
    resize()
    return ()=>{
      observer.disconnect()
      cancelAnimationFrame(frame)
      world?.dispose()
    }
  },[])
  useEffect(()=>update.current(props),[props.selected,props.won,props.step,props.reduced,props.paused])
  const style = {position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'} as const
  return <>
    <canvas aria-hidden="true" style={style} ref={scenery}/>
    <canvas aria-hidden="true" style={style} ref={canvas}/>
  </>
}
