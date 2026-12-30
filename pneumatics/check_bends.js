// Every tube in every step must keep a 1 in (25.4 mm) bend radius at the inside of the bend. Usage: node pneumatics/check_bends.js
const fs=require('fs'),p=require('path'),R=f=>fs.readFileSync(p.join(__dirname,f),'utf8');
const {VIEWS,Frame,BEND}=new Function(R('viewer.js')+'\n'+R('views.js')+'\nreturn {VIEWS,Frame,BEND};')();
const V=(a,b)=>a.map((x,i)=>x-b[i]),L=a=>Math.hypot(...a);
let n=0,bad=0,min=1e9,where='';
for(const v of VIEWS)v.steps.forEach((s,si)=>{for(const u of [0,.25,.5,.75,1])for(const explode of s.explode?[0,.25,.5,.75,1]:[1]){const f=new Frame();s.pose(u,f,{t:0,explode,W:800,H:560});
  for(const it of f.items)if(it.tube){n++;const q=it.tube;for(let i=1;i+1<q.length;i++){const a=V(q[i],q[i-1]),b=V(q[i+1],q[i]),t=Math.acos(Math.min(1,a.reduce((s,x,k)=>s+x*b[k],0)/L(a)/L(b)));if(t<1e-4)continue;
    // a turn is spread over short segments, so one large turn at a point is a kink
    const r=t>.15?0:Math.min(L(a),L(b))/2/Math.tan(t/2)-it.r;if(r<min){min=r;where=`${v.id} ${si+1} ${it.id}`;}if(!(r>=BEND)){bad++;if(bad<9)console.log(`FAIL ${v.id} step ${si+1} u ${u} e ${explode} ${it.id}: ${r.toFixed(1)} mm at ${q[i].map(x=>x.toFixed(0))}`);}}}}});
console.log(`${bad?'FAIL':'ok  '} ${n} tube paths, tightest inside bend radius ${min.toFixed(1)} mm (${where}), limit ${BEND} mm`);process.exit(bad||!n?1:0);
