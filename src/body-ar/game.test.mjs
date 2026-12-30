import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roundActivities, defaultSettings, planets, words} from './activities.ts'
import {Round,videoRect} from './game.ts'
import {balletMoves, basicMoves, mannequin, matches} from './pose.ts'
import {levels,crossing,dancePatterns,IslandInput} from './lessons.ts'

const frame={x:0,y:0,w:680,h:510}
const pose=move=>mannequin(340,255,500,move)
const setup=id=>defaultSettings(roundActivities.find(a=>a.id===id))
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
test('All pose and target rounds reject a wrong attempt, advance on the right action, and restart independently',()=>{
  assert.equal(roundActivities.length,12)
  for(const {id} of roundActivities){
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
      } else if(g.question) {
        g.choose(g.choices().find(n=>n!==g.answer))
        assert.ok(!g.showing)
        g.choose(g.answer)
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
test('Magic Wings conceals the last beat, preserves retries and supports a fresh dance',()=>{
  const g=new Round(setup('wings'))
  assert.deepEqual(g.pattern.slice(0,2),['up','wide'])
  assert.equal(g.answer,'Arms wide')
  assert.notDeepEqual(dancePatterns(1),g.patterns)
  assert.equal(new Set(g.options.routine).size,3)
  assert.ok(g.options.routine.every((m,i,row)=>m!==row[i-1]))
  for(let i=0;i<5;i++){
    const row=g.pattern, length=i<2?2:3
    assert.equal(g.move,row.at(-1))
    for(let j=length;j<row.length;j++)assert.equal(row[j],row[j-length])
    assert.equal(g.message,'What move comes next?')
    g.chooseMove(0,g.move==='wide'?'hug':'wide')
    assert.ok(g.retrying)
    assert.ok(!g.message.includes(g.answer))
    assert.equal(g.index,i)
    g.replayDance()
    assert.equal(g.demoBeat,0)
    g.chooseMove(0,g.move)
    assert.ok(g.showing)
    g.next()
  }
  assert.equal(g.result,'You grew five flowers!')
  const guided=new Round({...setup('wings'),dance:'routine',routine:['wave']})
  assert.equal(guided.move,'wave')
  const free=new Round({...setup('wings'),dance:'free'})
  free.chooseMove(0,'wide')
  assert.equal(free.actions[0],'wide')
  assert.ok(!free.waiting)
})
test('A demonstration or repeated wrong pose never spends more attempts',()=>{
  const g=new Round({...setup('wings'),camera:true})
  const hold=(move,n)=>{for(let i=0;i<n;i++)g.tick(100,[pose(move)],frame)}
  hold('up',40)
  assert.equal(g.sequence,0)
  hold('up',14)
  assert.equal(g.sequence,1)
  assert.ok(g.retrying)
  hold('wide',4)
  for(let i=0;i<5;i++)g.tick(100,[pose('wide')],frame,null)
  hold('wide',3)
  assert.ok(!g.showing)
  hold('wide',5)
  assert.ok(g.showing)
})
test('Every island level has three distinct choices and one mathematical answer',()=>{
  for(let variant=0;variant<12;variant++){
    for(let level=0;level<levels.length;level++){
      const g=new Round({...setup('lava'),level,variant})
      for(let i=0;i<5;i++){
        const q=crossing(level,i,variant)
        assert.deepEqual(g.question,q)
        assert.equal(new Set(q.numbers).size,3)
        assert.ok(q.numbers.includes(q.answer))
        assert.ok(q.numbers.every(n=>n>=0 && Number.isInteger(n)))
        const numbers=q.puzzle.match(/\d+/g)?.map(Number)??[]
        const [a,b,c]=numbers
        if(level===0)assert.equal(q.answer,q.stars)
        if(level===1 || level===3)assert.equal(q.answer,2*b-a)
        if(level===2)assert.deepEqual(q.numbers.filter(n=>n%2===Number(q.prompt.includes('odd'))),[q.answer])
        if(level===4)assert.equal(q.answer,q.puzzle.includes('+')?a+b:a-b)
        if(level===5)assert.equal(q.answer,a*b)
        if(level===6)assert.equal(q.answer,a+c-b)
        g.choose(String(q.numbers.find(n=>n!==q.answer)))
        assert.equal(g.message,q.hint)
        assert.equal(g.index,i)
        g.choose(g.answer)
        assert.equal(g.message,q.fact)
        g.next()
      }
      assert.ok(g.finished)
    }
  }
})
test('Islands require a stable lane and a fresh raise after tracking loss or a crossing',()=>{
  const input=new IslandInput()
  const sample=(move,dx=0,seated=false)=>input.sample(pose(move).map(p=>({...p,x:p.x+dx})),100,seated)
  sample('rest')
  assert.equal(input.lane,1)
  sample('rest',-80)
  assert.equal(input.lane,0)
  for(let i=0;i<3;i++)assert.equal(sample('up',-80),-1)
  input.sample(null,100,false)
  for(let i=0;i<12;i++)assert.equal(sample('up',-80),-1)
  sample('rest',-80)
  for(let i=0;i<4;i++)assert.equal(sample('up',-80),-1)
  assert.equal(sample('up',-80),0)
  for(let i=0;i<12;i++)assert.equal(sample('up',80),-1)
  input.reset()
  sample('rest',0,true)
  sample('rest',34,true)
  assert.equal(input.lane,2)
  const g=new Round({...setup('lava'),camera:true})
  for(let i=0;i<5;i++)g.tick(100,[pose('rest')],frame)
  for(let i=0;i<7;i++)g.tick(100,[pose('up')],frame)
  assert.ok(g.showing)
  g.next()
  for(let i=0;i<12;i++)g.tick(100,[pose('up')],frame)
  assert.equal(g.sequence,1)
})
