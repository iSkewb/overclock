// Footprint balance sim: steady-state economy + a greedy bot that places shaped machines.
// node sim/footprint.js '{"N":6,"shapes":true,"upCost":3,"seeds":8}'
// Economy-only (no contracts/auctions/sabotage). Foreign rare is bought at RARE_P, own rare sold at RARE_P,
// which stands in for the cross-planet trade. Use it to compare variants, not for absolute numbers.
const ov = JSON.parse(process.argv[2] || '{}');
const LAND = ov.land!==0; // '{"land":0}' = old fixed 6x6 board; // buyable border strips: 8x8 board, the outer ring starts locked (see index.html LAND_*)
const N = LAND ? 8 : (ov.N || 6), GAME = ov.GAME || 900, START = ov.start || 50, RARE_P = ov.rareP || 18;
const COST_GROWTH = 1.5, UP_COST = ov.upCost || 2.7, LV_MULT = ov.lvMult || 1.8, MAXLV = ov.maxLv || 10, RARE_MAX_LV0 = 3, RARE_MAX_COUNT0 = 3;
const TRAIT = ov.trait || 'none';
const RARE_MAX_LV = TRAIT==='belt'?4:RARE_MAX_LV0, RARE_MAX_COUNT = TRAIT==='belt'?6:RARE_MAX_COUNT0;
const SHIP_RARE = TRAIT==='wright'?1:2, PT_MULT = TRAIT==='hub'?(ov.hubX||1.4):1;
const PRICE = {ore:1, ice:1, plate:5, fuel:5, rocket:40, starship:325};
const BP = ov.bp || []; // blueprints in this match: sat, driver, ring, dome, lab (drones only matter vs sabotage)
const BPX = {satP:90, driverB:0.25, ringB:0.15, domeC:3, labD:0.15, ...(ov.bpx||{})};
const BASE = {sat:500, driver:300, ring:600, dome:500, lab:400, mine:20, quarry:20, gen:90, smelter:120, fab:120, cooler:150, asm:400, market:300, cmine:150, siphon:150, ship:1500, ...(ov.cost||{})};
const UPBASE = {...BASE, ...(ov.upBase||{})};
const SHAPES = ov.shapes === false ? {} : {
  smelter:[[0,0],[0,1]], fab:[[0,0],[0,1]],
  asm:[[0,0],[1,0],[1,1]],
  market:[[0,0],[0,1]],
  ship:[[0,0],[0,1],[1,0],[1,1]],
  sat:[[0,0],[0,1]], ring:[[0,0],[0,1],[1,0],[1,1]], dome:[[0,0],[0,1],[1,0],[1,1]],
  ...(ov.shapeOver||{})
};
const PORT_CAP = ov.portCap || 99;
function rots(t){ const base = SHAPES[t] || [[0,0]]; const out = [], seen = new Set(); let s = base;
  for (let k = 0; k < 4; k++){ const mr = Math.min(...s.map(p=>p[0])), mc = Math.min(...s.map(p=>p[1]));
    const n = s.map(([r,c])=>[r-mr,c-mc]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]); const key = JSON.stringify(n);
    if (!seen.has(key)){ seen.add(key); out.push(n); } s = s.map(([r,c])=>[c,-r]); } return out; }
if (TRAIT==='lowg') SHAPES.asm=[[0,0],[0,1]];
if (TRAIT==='wright') BASE.ship*=(ov.wrightX||1.5);
const ROTS = {}; for (const t of Object.keys(BASE)) ROTS[t] = rots(t);
const nb = i => { const r=i/N|0, c=i%N, o=[]; if(r>0)o.push(i-N); if(r<N-1)o.push(i+N); if(c>0)o.push(i-1); if(c<N-1)o.push(i+1); return o; };
const NB = [...Array(N*N)].map((_,i)=>nb(i));
function seededRand(seed){ let x=seed>>>0||1; return ()=>((x=Math.imul(x^x>>>15,2246822507)^Math.imul(x^x>>>13,3266489909),(x^=x>>>16)>>>0)/4294967296); }
function makeDeposits(seed){ if(LAND) return landDeposits(seed); return makeDeposits0(seed,N); }
function makeDeposits0(seed,N){ const NB=[...Array(N*N)].map((_,i)=>{ const r=i/N|0,c=i%N,o=[]; if(r>0)o.push(i-N); if(r<N-1)o.push(i+N); if(c>0)o.push(i-1); if(c<N-1)o.push(i+1); return o; }); const r=seededRand(seed); const K={vein:3,vent:2,crater:2};
  const mid=[(N/2-1|0)*N+(N/2-1|0)]; const center=[mid[0],mid[0]+1,mid[0]+N,mid[0]+N+1], corners=[0,N-1,N*(N-1),N*N-1];
  for(let tries=0;tries<2000;tries++){ const cells=Array(N*N).fill(null), free=[...Array(N*N).keys()];
    for(const [t,k] of Object.entries(K)) for(let j=0;j<k;j++) cells[free.splice(Math.floor(r()*free.length),1)[0]]=t;
    if(center.some(i=>cells[i]==='crater')) continue; if(corners.some(i=>cells[i]==='vein'||cells[i]==='vent')) continue;
    let ok=true; for(let i=0;i<N*N;i++) if((cells[i]==='vein'||cells[i]==='vent')&&NB[i].filter(j=>cells[j]!=='crater').length<3) ok=false;
    if(ok&&cells.some((t,i)=>t==='vein'&&NB[i].some(j=>cells[j]==='vent'))) return cells; }
  return Array(N*N).fill(null); }

// Land: the 6x6 core sits inside an 8x8 board. Each of the 4 border strips (6 cells) hides one deposit; corners open when both sides are bought.
const STRIPS = LAND ? [[...Array(6)].map((_,j)=>1+j), [...Array(6)].map((_,j)=>56+1+j), [...Array(6)].map((_,j)=>(1+j)*8), [...Array(6)].map((_,j)=>(1+j)*8+7)] : [];
const CORNERS = [[0,0,2],[7,0,3],[56,1,2],[63,1,3]];
const LAND_BASE = ov.landBase || 3000, LAND_X = ov.landX || 4;
function landDeposits(seed){ const core=makeDeposits0(seed,6), out=Array(64).fill('lock'), r=seededRand(seed^0x5eed);
  core.forEach((t,i)=>out[((i/6|0)+1)*8+(i%6)+1]=t);
  const kinds=['vein','vein','vent','crater'].sort(()=>r()-0.5), hid={};
  STRIPS.forEach((st,k)=>{ hid[st[1+Math.floor(r()*4)]]=kinds[k]; });
  out.hid=hid; return out; }
function buyStrip(S,k){ for(const i of STRIPS[k]) S.dep[i]=S.dep.hid[i]||null; S.bought.add(k);
  for(const [c,a,b] of CORNERS) if(S.bought.has(a)&&S.bought.has(b)) S.dep[c]=null; S.log.push([S.t,'land']); }
const landPrice=S=>Math.round(LAND_BASE*Math.pow(LAND_X,S.bought.size));
function maybeLand(S){ if(!LAND||S.bought.size>=4) return false; const free=S.occ.filter((x,i)=>x<0&&!S.dep[i]).length, p=landPrice(S);
  if(free>(ov.landFree??1)||S.cash<p) return false;
  let best=-Infinity,bk=-1; STRIPS.forEach((st,k)=>{ if(S.bought.has(k)) return; const v=st.reduce((a,i)=>a+(S.dep.hid[i]==='vein'?2:S.dep.hid[i]==='vent'?1.5:S.dep.hid[i]==='crater'?-1:0),0)+st.filter(i=>S.occ[i]<0).length*0; if(v>best){best=v;bk=k;} });
  S.cash-=p; S.spent+=p*(ov.landNw??1); buyStrip(S,bk); return true; }
const PL = {ferrous:{mine:1.5, quarry:0.7, native:'cmine'}, glacial:{mine:0.7, quarry:1.5, native:'siphon'}};
// state: ms = [{t,lvl,cells}], occ[cell] = machine index or -1
function occOf(S){ const o = Array(N*N).fill(-1); S.ms.forEach((m,k)=>m.cells.forEach(c=>o[c]=k)); return o; }
function nbrs(S, k){ const m=S.ms[k], set=new Set(); for(const c of m.cells) for(const j of NB[c]){ const q=S.occ[j]; if(q>=0&&q!==k) set.add(q); } return [...set]; }
const hasDep=(S,m,d)=>m.cells.some(c=>S.dep[c]===d);
const DIAG = [...Array(N*N)].map((_,i)=>{ const r=i/N|0,c=i%N,o=[]; for(const [a,b] of [[-1,-1],[-1,1],[1,-1],[1,1]]){ const rr=r+a,cc=c+b; if(rr>=0&&cc>=0&&rr<N&&cc<N) o.push(rr*N+cc); } return o; });
function diagCores(S,k){ const m=S.ms[k], set=new Set(); for(const c of m.cells) for(const j of [...DIAG[c],...NB[c]]){ const q=S.occ[j]; if(q>=0&&q!==k&&S.ms[q].t==='cooler') set.add(q); } return set.size; }
function speeds(S){
  const sp = S.ms.map(()=>0);
  S.ms.forEach((m,k)=>{ const ns = nbrs(S,k).map(q=>S.ms[q].t), cnt = ts=>ns.filter(t=>ts.includes(t)).length, L = Math.pow(LV_MULT, m.lvl-1)*Math.pow(ov.growX||1, m.g||0);
    if (['mine','quarry','cmine','siphon'].includes(m.t)) sp[k] = L*(1+0.3*cnt(['gen']))*(PL[S.pl][m.t]||1)*(hasDep(S,m,'vein')?1.6:1);
    else if (['smelter','fab','asm','ship','sat'].includes(m.t)){
      const n = m.t==='sat'?cnt(['smelter']):m.t==='smelter'?cnt(['mine']):m.t==='fab'?cnt(['quarry']):m.t==='asm'?Math.min(cnt(['smelter']),cnt(['fab'])):cnt(['asm']);
      const cores = TRAIT==='minds'?diagCores(S,k):cnt(['cooler']), sol = (TRAIT==='solar'&&(m.t==='smelter'||m.t==='fab'||(ov.solarAsm&&m.t==='asm')))?1+0.3*cnt(['gen']):1;
      sp[k] = n ? L*(1+0.5*(n-1))*(1+(TRAIT==='minds'?(ov.mindsB||0.3):0.4)*cores)*sol*(hasDep(S,m,'vent')?1.4:1) : 0; }
    else if (m.t==='market') sp[k] = 1+0.25*Math.min(PORT_CAP, cnt(['smelter','fab','asm','ship','sat']));
    else if (m.t==='driver') sp[k] = 1+BPX.driverB*cnt(['mine','quarry']);
    else if (m.t==='dome') sp[k] = L*new Set(ns.filter(t=>t!=='dome')).size; });
  // Orbital Ring: +x to every machine with a cell within 2 (Chebyshev) of a ring cell
  const rings=S.ms.map((m,k)=>m.t==='ring'?k:-1).filter(k=>k>=0);
  if(rings.length) S.ms.forEach((m,k)=>{ if(m.t==='ring'||!sp[k]||['market','driver'].includes(m.t)) return; let n=0;
    for(const q of rings){ if(m.cells.some(c=>S.ms[q].cells.some(d=>Math.max(Math.abs((c/N|0)-(d/N|0)),Math.abs(c%N-d%N))<=2))) n++; } sp[k]*=1+BPX.ringB*n; });
  return sp; }
const RATE = {sat:0.2, mine:1, quarry:1, cmine:0.4, siphon:0.4, smelter:0.5, fab:0.5, asm:0.3, ship:0.15};
function income(S){ // steady-state $/s
  const sp = speeds(S), cap = {}; S.ms.forEach((m,k)=>cap[m.t]=(cap[m.t]||0)+RATE[m.t]*sp[k]||0);
  let port = 1, drv = 1, dome = 0; S.ms.forEach((m,k)=>{ if(m.t==='market') port=Math.max(port,sp[k]); if(m.t==='driver') drv=Math.max(drv,sp[k]); if(m.t==='dome') dome+=sp[k]*BPX.domeC; });
  const ore = cap.mine||0, ice = cap.quarry||0, own = (cap.cmine||0)+(cap.siphon||0);
  const plate = Math.min(cap.smelter||0, ore/2), fuel = Math.min(cap.fab||0, ice/2);
  const rocket = Math.min(cap.asm||0, plate, fuel), ship = Math.min(cap.ship||0, rocket);
  const sat = Math.min(cap.sat||0, (plate-rocket)/2, own);
  return (TRAIT==='hub'&&ov.hubAll?ov.hubAll:1)*(dome + (ore-2*plate)*drv + (ice-2*fuel)*drv + (own-sat)*RARE_P + sat*BPX.satP - 2*sat*5*PT_MULT*port + (plate-rocket)*5*PT_MULT*port + (fuel-rocket)*5*PT_MULT*port + (rocket-ship)*40*port + ship*(325-SHIP_RARE*RARE_P));
}
const count=(S,t)=>S.ms.filter(m=>m.t===t).length;
const buildCost=(S,t)=>Math.round(BASE[t]*Math.pow(COST_GROWTH,count(S,t)));
const upCost=(m,S)=>Math.round(UPBASE[m.t]*Math.pow(UP_COST,m.lvl)*(S?1-BPX.labD*Math.min(2,count(S,'lab')):1));
function placements(S, t, extraOcc){ const out=[];
  for (const sh of ROTS[t]) for (let a=0;a<N*N;a++){ const r0=a/N|0, c0=a%N, cells=[]; let ok=true;
    for (const [dr,dc] of sh){ const r=r0+dr, c=c0+dc; if(r>=N||c>=N){ok=false;break;} const i=r*N+c; if(S.occ[i]>=0||((S.dep[i]==='crater'&&!(TRAIT==='land'&&sh.length===1))||S.dep[i]==='lock')||(extraOcc&&extraOcc.has(i))){ok=false;break;} cells.push(i); }
    if (ok) out.push(cells); } return out; }
const GROW_FROM = ov.growFrom||99; // upgrading past this level needs an empty neighbouring cell, which the machine takes over
function withM(S, adds, upIdx, growCell){ const T={...S, ms:S.ms.map(m=>({...m}))}; for(const a of adds) T.ms.push({t:a.t,lvl:1,cells:a.cells}); if(upIdx!=null){ T.ms[upIdx].lvl++; if(growCell!=null){ T.ms[upIdx].cells=[...T.ms[upIdx].cells,growCell]; T.ms[upIdx].g=(T.ms[upIdx].g||0)+1; } } T.occ=occOf(T); return T; }
const freeNbrs=(S,k)=>{ const set=new Set(); for(const c of S.ms[k].cells) for(const j of NB[c]) if(S.occ[j]<0&&S.dep[j]!=='lock'&&(S.dep[j]!=='crater'||TRAIT==='land')) set.add(j); return [...set]; };
const TYPES = pl => ['mine','quarry','gen','smelter','fab','cooler','asm','market',PL[pl].native,'ship',...BP.filter(b=>b!=='drones'&&!(b==='lab'&&false))];
const SMALL=['mine','quarry','gen','cooler','cmine','siphon'];
function decide(S, left){
  const inc0 = income(S); let best=null; const byKey={};
  const consider=(gain,cost,act)=>{ if(gain<=1e-9||(ov.payback&&gain*left<cost)) return; /* factories count at full value at the end (Grand Launch), so any gain is worth buying */ const sc=gain/cost; const key=act.up!=null?'up'+S.ms[act.up].t:act.adds.map(a=>a.t).join('+');
    if(!byKey[key]||sc>byKey[key].sc) byKey[key]={sc,gain,cost,act}; if(!best||sc>best.sc) best={sc,gain,cost,act}; };
  const small=S.ms.filter(m=>SMALL.includes(m.t)).length;
  for (const t of TYPES(S.pl)){ if((t==='cmine'||t==='siphon')&&count(S,t)>=RARE_MAX_COUNT) continue; if(SMALL.includes(t)&&small>=S.maxSmall) continue; const c=buildCost(S,t);
    for (const cells of placements(S,t)){ const T=withM(S,[{t,cells}]); consider(income(T)-inc0, c, {adds:[{t,cells}]});
      // packages: a yard plus the partner it is missing (the bot can't plan two moves ahead otherwise)
      if (t==='smelter'||t==='fab'||t==='asm'){ const pt = t==='asm'?'ship':'asm', pc=buildCost(T,pt), used=new Set(cells);
        for (const c2 of placements(T,pt)){ if(!c2.some(i=>cells.some(j=>NB[j].includes(i)))) continue;
          const T2=withM(T,[{t:pt,cells:c2}]); consider(income(T2)-inc0, c+pc, {adds:[{t,cells},{t:pt,cells:c2}]}); } } } }
  S.ms.forEach((m,k)=>{ const mx=(m.t==='cmine'||m.t==='siphon')?RARE_MAX_LV:MAXLV; if(m.lvl>=mx) return;
    if(m.lvl>=GROW_FROM){ for(const g of freeNbrs(S,k)){ const T=withM(S,[],k,g); consider(income(T)-inc0, upCost(m,S), {up:k,grow:g}); } if(!ov.growOpt) return; }
    const T=withM(S,[],k); consider(income(T)-inc0, upCost(m,S), {up:k}); });
  if(best) best.alts=Object.values(byKey).sort((a,b)=>b.sc-a.sc).slice(0,LOOK_K); return best; }
const LOOK_K=ov.lookK||3;
function cloneS(S){ return {...S, bought:new Set(S.bought), dep:Object.assign([...S.dep],{hid:S.dep.hid}), ms:S.ms.map(m=>({...m,cells:m.cells})), occ:[...S.occ], log:[]}; }
function run(seed, pl, maxSmall=99){
  const S={bought:new Set(), maxSmall, pl, dep:makeDeposits(seed), ms:[], cash:START, spent:0, t:0, log:[], look:!!ov.look}; S.occ=occOf(S);
  finish(S);
  const nw = S.cash + S.spent;
  const used = S.occ.filter(x=>x>=0).length, free = S.occ.filter((x,i)=>x<0&&S.dep[i]!=='crater'&&S.dep[i]!=='lock').length;
  return {S, nw, used, free, ups:S.log.filter(l=>l[1][0]==='^').length, builds:S.log.filter(l=>l[1][0]!=='^').length,
    order:S.log.slice(0,14).map(l=>l[1]).join(' '), last3:S.log.filter(l=>l[0]>=GAME-180).length,
    yards:count(S,'asm')+'/'+count(S,'ship'), bpUse:BP.map(b=>b+count(S,b)).join(','), port:count(S,'market'), late:S.log.filter(l=>l[0]>=GAME*2/3).map(l=>l[1][0]==='^'?'^':'b').join('')};
}
function finish(S){
  let plan=S.forced||null; S.forced=null;
  while (S.t < GAME){
    if (maybeLand(S)){ S.occ=occOf(S); plan=null; continue; }
    if (!plan){ plan = decide(S, GAME-S.t);
      if (plan && S.look && plan.alts.length>1 && plan.cost>=(ov.lookMin||100)){ let bv=-1, bp=plan; // lookahead: play each alternative out greedily to the end
        for (const alt of plan.alts){ const T=cloneS(S); T.look=false; T.forced=alt; const v=finish(T); if(v>bv){ bv=v; bp=alt; } } plan=bp; } }
    if (plan && S.cash >= plan.cost){ const a=plan.act; S.cash-=plan.cost; S.spent+=plan.cost;
      if (a.up!=null){ if(a.grow!=null&&S.occ[a.grow]>=0){ plan=null; continue; } S.ms[a.up].lvl++; if(a.grow!=null){ S.ms[a.up].cells=[...S.ms[a.up].cells,a.grow]; S.ms[a.up].g=(S.ms[a.up].g||0)+1; } S.log.push([S.t,'^'+S.ms[a.up].t]); } else { for(const x of a.adds){ S.ms.push({t:x.t,lvl:1,cells:x.cells}); S.log.push([S.t,x.t]); } }
      S.occ=occOf(S); plan=null; continue; }
    const dt=2; S.cash += income(S)*dt; S.t += dt; if (S.t % 20 === 0) plan=null; // re-plan now and then
  }
  return S.cash+S.spent;
}
function draw(S){ const ch={mine:'d',quarry:'h',gen:'s',smelter:'F',fab:'E',cooler:'A',asm:'R',market:'P',cmine:'c',siphon:'c',ship:'S'};
  let out=''; for(let r=0;r<N;r++){ let line=''; for(let c=0;c<N;c++){ const i=r*N+c, k=S.occ[i]; line+= k>=0?ch[S.ms[k].t]:S.dep[i]==='lock'?'x':S.dep[i]==='crater'?'#':S.dep[i]==='vein'?'v':S.dep[i]==='vent'?'^':'.'; } out+=line+'\n'; } return out; }
const seeds = ov.seeds || 6, res=[];
if (ov.one){ const [sd,pl]=ov.one; const r=run(sd*7919,pl); console.log(JSON.stringify({s:sd,pl,nw:Math.round(r.nw),yards:r.yards,port:r.port,free:r.free,builds:r.builds,ups:r.ups,order:r.order,grid:draw(r.S)})); process.exit(0); }
for (let s=1; s<=seeds; s++) for (const pl of ['ferrous','glacial']){ let b=null, all=[]; for(const ms of (ov.small||(ov.look?[99]:[6,8,10,12,14,16,18,99]))){ const r=run(s*7919,pl,ms); r.ms=ms; all.push(r.nw); if(!b||r.nw>b.nw) b=r; } b.spread=Math.round(100*(1-Math.min(...all)/b.nw)); res.push({s,pl,...b}); }
const avg=a=>Math.round(a.reduce((x,y)=>x+y,0)/a.length);
console.log(`N=${N} shapes=${ov.shapes!==false} upCost=${UP_COST} | avgNW=${avg(res.map(r=>r.nw))} free cells at end=${(res.reduce((a,r)=>a+r.free,0)/res.length).toFixed(1)} builds=${avg(res.map(r=>r.builds))} upgrades=${avg(res.map(r=>r.ups))} grows=${avg(res.map(r=>r.S.ms.reduce((a,m)=>a+(m.g||0),0)))} buys in last 3 min=${avg(res.map(r=>r.last3))} bestSmall=${res.map(r=>r.ms).join(',')} bp=${res.map(r=>r.bpUse).join(' ')} yards=${res.map(r=>r.yards).join(' ')}`);
const orders=new Set(res.filter(r=>r.pl==='ferrous').map(r=>r.order)); console.log(`distinct Ferrous openings (first 14 buys) across ${seeds} grids: ${orders.size}`);
if (ov.verbose) for (const r of res){ console.log(r.s, r.pl, Math.round(r.nw), 'bestSmall', r.ms, 'worst policy -'+r.spread+'%', 'yards', r.yards, 'ports', r.port, 'free', r.free, '\n  ', r.order, '\n  late:', r.late); if(ov.verbose>1) console.log(draw(r.S)); }
