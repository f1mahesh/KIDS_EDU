// Two broken orbits behind the toys. The small marks are painted into the paper.
export function Sky() {
  return <div className="sky" aria-hidden="true">
    <svg className="orbit" viewBox="0 0 1440 840" preserveAspectRatio="none" fill="none">
      <ellipse cx="708" cy="448" rx="814" ry="169" transform="rotate(-8 708 448)" stroke="#dfd8cc" strokeWidth="1.7" strokeDasharray="7 10"/>
      <ellipse cx="696" cy="450" rx="895" ry="190" transform="rotate(10 696 450)" stroke="#e6dfd0" strokeWidth="1.5"/>
    </svg>
    {[[7,24,25,0],[16,32,11,1],[33,39,22,2],[68,32,28,0],[90,28,15,2],[94,54,26,1],[69,69,22,2],[84,80,29,0],[34,72,16,0],[12,71,24,1],[4,48,8,2],[43,31,7,0],[88,61,10,0],[61,76,8,1],[24,22,8,2],[76,20,8,0],[93,74,8,2],[19,85,8,0],[36,58,9,1],[64,47,10,0]].map(([x,y,size,c],i)=>
      <i className={'spark s'+c+(size<12?' pin':'')} key={i}
        style={{left:x+'%',top:y+'%',width:size,height:size}}/>)}
  </div>
}
