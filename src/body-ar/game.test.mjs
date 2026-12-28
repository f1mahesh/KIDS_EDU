import {test} from 'node:test'
import assert from 'node:assert/strict'
import {activities, defaultSettings, planets, words} from './activities.ts'
import {Round,videoRect} from './game.ts'
import {balletMoves, basicMoves, mannequin, matches} from './pose.ts'

const frame={x:0,y:0,w:680,h:510}
const pose=move=>mannequin(340,255,500,move)
const setup=id=>defaultSettings(activities.find(a=>a.id===id))
test('Each icon demonstrates its move in both camera directions, with distinct arm cues',()=>{
  for(const m of basicMoves){
    const body=pose(m)
    assert.ok(matches(body,m))
    // A knee lift can be done with the arms in any position.
    if(m!=='knee')for(const other of basicMoves)assert.equal(matches(body,other),m===other,m+' and '+other)
    assert.ok(matches(body.map(p=>({...p,x:680-p.x})),m))
    body[11].visibility=.1
    assert.ok(!matches(body,m))
  }
})
test('All eleven activities reject a wrong attempt, advance on the right action, and restart independently',()=>{
  assert.equal(activities.length,11)
  for(const {id} of activities){
    const options=setup(id), g=new Round(options)
    for(let i=0;i<g.total;i++){
      g.tick(40,[pose('rest')],frame)
      assert.equal(g.index,i)
      assert.ok(!g.waiting)
      if(g.move){
        g.chooseMove(0,g.move==='rest'?'wave':'rest')
        assert.ok(!g.showing)
        for(let j=0;j<options.players;j++){
          assert.ok(!g.showing)
          g.chooseMove(j,g.move)
        }
      } else {
        if(g.id!=='football')g.choose(g.targets.find(t=>t.label!==g.answer).label)
        assert.ok(!g.showing)
        g.choose(g.targets.find(t=>t.label===g.answer).label)
      }
      assert.ok(g.showing)
      g.next()
    }
    assert.ok(g.finished && g.result)
    assert.equal(new Round(options).index,0)
  }
})
test('Each ballet demonstration matches from either camera direction',()=>{
  for(const move of balletMoves){
    const body=pose(move)
    assert.ok(matches(body,move),move)
    assert.ok(matches(body.map(p=>({...p,x:680-p.x})),move))
  }
  assert.equal(matches(pose('lowOval'),'plie'),false)
  assert.equal(matches(pose('up'),'highOval'),false)
})
test('Ballet holds require fresh frames for a second and wait for Next',()=>{
  const round=new Round({...setup('ballet'),camera:true})
  const body=pose('lowOval')
  for(let i=0;i<7;i++)round.tick(100,[body],frame)
  for(let i=0;i<10;i++)round.tick(60,[body],frame,null)
  assert.ok(!round.showing)
  for(let i=0;i<11;i++)round.tick(100,[body],frame)
  assert.ok(round.showing)
  round.tick(5000,[body],frame)
  assert.equal(round.index,0)
  round.next()
  assert.equal(round.move,'frontOval')
  const seated=new Round({...setup('ballet'),seated:true})
  assert.equal(seated.total,4)
  assert.ok(!seated.options.routine.includes('plie'))
})
test('All target combinations have exactly one right choice',()=>{
  for(const word of words){
    const g=new Round({...setup('letters'),word})
    for(const letter of word){
      assert.equal(g.answer,letter)
      assert.equal(new Set(g.choices()).size,3)
      assert.ok(g.choices().includes(letter))
      g.choose(letter);g.next()
    }
  }
  const g=new Round(setup('planets'))
  for(const [planet,fact] of planets){
    assert.equal(g.answer,planet)
    assert.ok(g.choices().includes(planet))
    g.choose(planet);assert.equal(g.fact,fact);g.next()
  }
})
test('Family play scores only during fresh observations with all four players present',()=>{
  const g=new Round({...setup('family'),camera:true,players:4})
  const p=pose('wave')
  for(let i=0;i<8;i++)g.tick(80,[p,p,p,null],frame)
  assert.deepEqual(g.done,[false,false,false,false])
  for(let i=0;i<8;i++)g.tick(80,[null,null,null,p],frame)
  assert.ok(!g.showing)
  for(let i=0;i<8;i++)g.tick(80,[p,p,p,p],frame)
  assert.ok(g.showing)
  g.next()
  assert.ok(g.held.every(v=>v===0))
})
test('A held foot can catch a letter. Low confidence joints cannot score',()=>{
  const g=new Round({...setup('letters'),camera:true})
  const p=pose('rest')
  g.tick(10,[p],frame)
  const target=g.targets.find(t=>t.label==='C')
  Object.assign(p[31],target,{visibility:.1})
  g.tick(220,[p],frame)
  assert.ok(!g.showing)
  p[31].visibility=1
  g.tick(32,[p],frame)
  for(let i=0;i<10;i++)g.tick(16,[p],frame,null)
  assert.ok(!g.showing,'Cached poses cannot score')
  for(let i=0;i<10;i++)g.tick(32,[p],frame)
  assert.ok(g.showing)
})
test('Football needs motion through the target, not standing still or jitter',()=>{
  const g=new Round({...setup('football'),camera:true})
  for(let i=0;i<10;i++) {
    const p=pose('rest')
    p[31].x+=i%2?3:0
    g.tick(66,[p],frame)
    assert.ok(!g.showing)
  }
  const next=pose('rest')
  Object.assign(next[31],g.targets[0])
  g.tick(66,[next],frame)
  assert.ok(g.showing)
})
test('Identical camera cues require a release before they can score again',()=>{
  const g=new Round({...setup('dino'),camera:true,routine:['rest','rest']})
  const rest=pose('rest')
  for(let i=0;i<8;i++)g.tick(80,[rest],frame)
  assert.ok(g.showing)
  g.next()
  for(let i=0;i<8;i++)g.tick(80,[rest],frame)
  assert.ok(!g.showing)
  g.tick(80,[pose('wide')],frame)
  for(let i=0;i<8;i++)g.tick(80,[rest],frame)
  assert.ok(g.showing)
})
test('Seated play substitutes a reachable pose for knee lifts',()=>{
  const g=new Round({...setup('dino'),camera:true,seated:true,routine:['knee']})
  const seated=pose('wave')
  seated[23].visibility=seated[24].visibility=0
  for(let i=0;i<8;i++)g.tick(80,[seated],frame)
  assert.ok(g.showing)
})
test('Letterboxing is included when placing game targets',()=>{
  const g=new Round({...setup('planets'),camera:true})
  const area=videoRect(380,720,640,480)
  g.tick(40,[pose('rest')],area)
  for(const t of g.targets){
    assert.ok(t.x-t.radius>=area.x && t.y-t.radius>=area.y)
    assert.ok(t.x+t.radius<=area.x+area.w && t.y+t.radius<=area.y+area.h)
  }
})
