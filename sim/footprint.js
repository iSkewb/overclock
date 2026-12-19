// Footprint balance sim: steady-state economy + a greedy bot that places shaped machines.
// node sim/footprint.js '{"N":6,"shapes":true,"upCost":3,"seeds":8}'
// Economy-only (no contracts/auctions/sabotage). Foreign rare is bought at RARE_P, own rare sold at RARE_P,
// which stands in for the cross-planet trade. Use it to compare variants, not for absolute numbers.
const ov = JSON.parse(process.argv[2] || '{}');
const N = ov.N || 6, GAME = ov.GAME || 900, START = 50, RARE_P = ov.rareP || 18;
const COST_GROWTH = 1.5, UP_COST = ov.upCost || 3, LV_MULT = ov.lvMult || 1.8, MAXLV = 7, RARE_MAX_LV = 3, RARE_MAX_COUNT = 3;
const PRICE = {ore:1, ice:1, plate:5, fuel:5, rocket:40, starship:325};
const BASE = {mine:20, quarry:20, gen:90, smelter:120, fab:120, cooler:150, asm:400, market:300, cmine:150, siphon:150, ship:1500, ...(ov.cost||{})};
const UPBASE = {...BASE, ...(ov.upBase||{})};
const SHAPES = ov.shapes === false ? {} : {
  smelter:[[0,0],[0,1]], fab:[[0,0],[0,1]],
  asm:[[0,0],[1,0],[1,1]],
  market:[[0,0],[0,1],[0,2],[1,1]],
  ship:[[0,0],[0,1],[1,0],[1,1]],
  ...(ov.shapeOver||{})
};
const PORT_CAP = ov.portCap || 99;
function rots(t){ const base = SHAPES[t] || [[0,0]]; const out = [], seen = new Set(); let s = base;
  for (let k = 0; k < 4; k++){ const mr = Math.min(...s.map(p=>p[0])), mc = Math.min(...s.map(p=>p[1]));
    const n = s.map(([r,c])=>[r-mr,c-mc]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]); const key = JSON.stringify(n);
    if (!seen.has(key)){ seen.add(key); out.push(n); } s = s.map(([r,c])=>[c,-r]); } return out; }
const ROTS = {}; for (const t of Object.keys(BASE)) ROTS[t] = rots(t);
const nb = i => { const r=i/N|0, c=i%N, o=[]; if(r>0)o.push(i-N); if(r<N-1)o.push(i+N); if(c>0)o.push(i-1); if(c<N-1)o.push(i+1); return o; };
const NB = [...Array(N*N)].map((_,i)=>nb(i));
function seededRand(seed){ let x=seed>>>0||1; return ()=>((x=Math.imul(x^x>>>15,2246822507)^Math.imul(x^x>>>13,3266489909),(x^=x>>>16)>>>0)/4294967296); }
function makeDeposits(seed){ const r=seededRand(seed); const K={vein:3,vent:2,crater:2};
  const mid=[(N/2-1|0)*N+(N/2-1|0)]; const center=[mid[0],mid[0]+1,mid[0]+N,mid[0]+N+1], corners=[0,N-1,N*(N-1),N*N-1];
  for(let tries=0;tries<2000;tries++){ const cells=Array(N*N).fill(null), free=[...Array(N*N).keys()];
    for(const [t,k] of Object.entries(K)) for(let j=0;j<k;j++) cells[free.splice(Math.floor(r()*free.length),1)[0]]=t;
    if(center.some(i=>cells[i]==='crater')) continue; if(corners.some(i=>cells[i]==='vein'||cells[i]==='vent')) continue;
    let ok=true; for(let i=0;i<N*N;i++) if((cells[i]==='vein'||cells[i]==='vent')&&NB[i].filter(j=>cells[j]!=='crater').length<3) ok=false;
    if(ok&&cells.some((t,i)=>t==='vein'&&NB[i].some(j=>cells[j]==='vent'))) return cells; }
  return Array(N*N).fill(null); }

const PL = {ferrous:{mine:1.5, quarry:0.7, native:'cmine'}, glacial:{mine:0.7, quarry:1.5, native:'siphon'}};
// state: ms = [{t,lvl,cells}], occ[cell] = machine index or -1
function occOf(S){ const o = Array(N*N).fill(-1); S.ms.forEach((m,k)=>m.cells.forEach(c=>o[c]=k)); return o; }
function nbrs(S, k){ const m=S.ms[k], set=new Set(); for(const c of m.cells) for(const j of NB[c]){ const q=S.occ[j]; if(q>=0&&q!==k) set.add(q); } return [...set]; }
const hasDep=(S,m,d)=>m.cells.some(c=>S.dep[c]===d);
function speeds(S){
  const sp = S.ms.map(()=>0);
  S.ms.forEach((m,k)=>{ const ns = nbrs(S,k).map(q=>S.ms[q].t), cnt = ts=>ns.filter(t=>ts.includes(t)).length, L = Math.pow(LV_MULT, m.lvl-1);
    if (['mine','quarry','cmine','siphon'].includes(m.t)) sp[k] = L*(1+0.3*cnt(['gen']))*(PL[S.pl][m.t]||1)*(hasDep(S,m,'vein')?1.6:1);
    else if (['smelter','fab','asm','ship'].includes(m.t)){
      const n = m.t==='smelter'?cnt(['mine']):m.t==='fab'?cnt(['quarry']):m.t==='asm'?Math.min(cnt(['smelter']),cnt(['fab'])):cnt(['asm']);
      sp[k] = n ? L*(1+0.5*(n-1))*(1+0.4*cnt(['cooler']))*(hasDep(S,m,'vent')?1.4:1) : 0; }
    else if (m.t==='market') sp[k] = 1+0.25*Math.min(PORT_CAP, cnt(['smelter','fab','asm','ship'])); });
  return sp; }
const RATE = {mine:1, quarry:1, cmine:0.4, siphon:0.4, smelter:0.5, fab:0.5, asm:0.3, ship:0.15};
function income(S){ // steady-state $/s
  const sp = speeds(S), cap = {}; S.ms.forEach((m,k)=>cap[m.t]=(cap[m.t]||0)+RATE[m.t]*sp[k]||0);
  let port = 1; S.ms.forEach((m,k)=>{ if(m.t==='market') port=Math.max(port,sp[k]); });
  const ore = cap.mine||0, ice = cap.quarry||0, own = (cap.cmine||0)+(cap.siphon||0);
  const plate = Math.min(cap.smelter||0, ore/2), fuel = Math.min(cap.fab||0, ice/2);
  const rocket = Math.min(cap.asm||0, plate, fuel), ship = Math.min(cap.ship||0, rocket);
  return (ore-2*plate)*1 + (ice-2*fuel)*1 + own*RARE_P + (plate-rocket)*5*port + (fuel-rocket)*5*port + (rocket-ship)*40*port + ship*(325-2*RARE_P);
}
const count=(S,t)=>S.ms.filter(m=>m.t===t).length;
const buildCost=(S,t)=>Math.round(BASE[t]*Math.pow(COST_GROWTH,count(S,t)));
const upCost=m=>Math.round(UPBASE[m.t]*Math.pow(UP_COST,m.lvl));
function placements(S, t, extraOcc){ const out=[];
  for (const sh of ROTS[t]) for (let a=0;a<N*N;a++){ const r0=a/N|0, c0=a%N, cells=[]; let ok=true;
    for (const [dr,dc] of sh){ const r=r0+dr, c=c0+dc; if(r>=N||c>=N){ok=false;break;} const i=r*N+c; if(S.occ[i]>=0||S.dep[i]==='crater'||(extraOcc&&extraOcc.has(i))){ok=false;break;} cells.push(i); }
    if (ok) out.push(cells); } return out; }
function withM(S, adds, upIdx){ const T={...S, ms:S.ms.map(m=>({...m}))}; for(const a of adds) T.ms.push({t:a.t,lvl:1,cells:a.cells}); if(upIdx!=null) T.ms[upIdx].lvl++; T.occ=occOf(T); return T; }
const TYPES = pl => ['mine','quarry','gen','smelter','fab','cooler','asm','market',PL[pl].native,'ship'];
const SMALL=['mine','quarry','gen','cooler','cmine','siphon'];
function decide(S, left){
  const inc0 = income(S); let best=null; const byKey={};
  const consider=(gain,cost,act)=>{ if(gain<=1e-9||gain*left<cost) return; const sc=gain/cost; const key=act.up!=null?'up'+S.ms[act.up].t:act.adds.map(a=>a.t).join('+');
    if(!byKey[key]||sc>byKey[key].sc) byKey[key]={sc,gain,cost,act}; if(!best||sc>best.sc) best={sc,gain,cost,act}; };
  const small=S.ms.filter(m=>SMALL.includes(m.t)).length;
  for (const t of TYPES(S.pl)){ if((t==='cmine'||t==='siphon')&&count(S,t)>=RARE_MAX_COUNT) continue; if(SMALL.includes(t)&&small>=S.maxSmall) continue; const c=buildCost(S,t);
    for (const cells of placements(S,t)){ const T=withM(S,[{t,cells}]); consider(income(T)-inc0, c, {adds:[{t,cells}]});
      // packages: a yard plus the partner it is missing (the bot can't plan two moves ahead otherwise)
      if (t==='smelter'||t==='fab'||t==='asm'){ const pt = t==='asm'?'ship':'asm', pc=buildCost(T,pt), used=new Set(cells);
        for (const c2 of placements(T,pt)){ if(!c2.some(i=>cells.some(j=>NB[j].includes(i)))) continue;
          const T2=withM(T,[{t:pt,cells:c2}]); consider(income(T2)-inc0, c+pc, {adds:[{t,cells},{t:pt,cells:c2}]}); } } } }
  S.ms.forEach((m,k)=>{ const mx=(m.t==='cmine'||m.t==='siphon')?RARE_MAX_LV:MAXLV; if(m.lvl>=mx) return; const T=withM(S,[],k); consider(income(T)-inc0, upCost(m), {up:k}); });
  if(best) best.alts=Object.values(byKey).sort((a,b)=>b.sc-a.sc).slice(0,LOOK_K); return best; }
const LOOK_K=ov.lookK||3;
function cloneS(S){ return {...S, ms:S.ms.map(m=>({...m,cells:m.cells})), occ:[...S.occ], log:[]}; }
function run(seed, pl, maxSmall=99){
  const S={maxSmall, pl, dep:makeDeposits(seed), ms:[], cash:START, spent:0, t:0, log:[], look:!!ov.look}; S.occ=occOf(S);
  finish(S);
  const nw = S.cash + S.spent;
  const used = S.occ.filter(x=>x>=0).length, free = S.occ.filter((x,i)=>x<0&&S.dep[i]!=='crater').length;
  return {S, nw, used, free, ups:S.log.filter(l=>l[1][0]==='^').length, builds:S.log.filter(l=>l[1][0]!=='^').length,
    order:S.log.slice(0,14).map(l=>l[1]).join(' '), last3:S.log.filter(l=>l[0]>=GAME-180).length,
    yards:count(S,'asm')+'/'+count(S,'ship'), port:count(S,'market'), late:S.log.filter(l=>l[0]>=GAME*2/3).map(l=>l[1][0]==='^'?'^':'b').join('')};
}
function finish(S){
  let plan=S.forced||null; S.forced=null;
  while (S.t < GAME){
    if (!plan){ plan = decide(S, GAME-S.t);
      if (plan && S.look && plan.alts.length>1 && plan.cost>=(ov.lookMin||100)){ let bv=-1, bp=plan; // lookahead: play each alternative out greedily to the end
        for (const alt of plan.alts){ const T=cloneS(S); T.look=false; T.forced=alt; const v=finish(T); if(v>bv){ bv=v; bp=alt; } } plan=bp; } }
    if (plan && S.cash >= plan.cost){ const a=plan.act; S.cash-=plan.cost; S.spent+=plan.cost;
      if (a.up!=null){ S.ms[a.up].lvl++; S.log.push([S.t,'^'+S.ms[a.up].t]); } else { for(const x of a.adds){ S.ms.push({t:x.t,lvl:1,cells:x.cells}); S.log.push([S.t,x.t]); } }
      S.occ=occOf(S); plan=null; continue; }
    const dt=2; S.cash += income(S)*dt; S.t += dt; if (S.t % 20 === 0) plan=null; // re-plan now and then
  }
  return S.cash+S.spent;
}
function draw(S){ const ch={mine:'d',quarry:'h',gen:'s',smelter:'F',fab:'E',cooler:'A',asm:'R',market:'P',cmine:'c',siphon:'c',ship:'S'};
  let out=''; for(let r=0;r<N;r++){ let line=''; for(let c=0;c<N;c++){ const i=r*N+c, k=S.occ[i]; line+= k>=0?ch[S.ms[k].t]:S.dep[i]==='crater'?'#':S.dep[i]==='vein'?'v':S.dep[i]==='vent'?'^':'.'; } out+=line+'\n'; } return out; }
const seeds = ov.seeds || 6, res=[];
if (ov.one){ const [sd,pl]=ov.one; const r=run(sd*7919,pl); console.log(JSON.stringify({s:sd,pl,nw:Math.round(r.nw),yards:r.yards,port:r.port,free:r.free,builds:r.builds,ups:r.ups,order:r.order,grid:draw(r.S)})); process.exit(0); }
for (let s=1; s<=seeds; s++) for (const pl of ['ferrous','glacial']){ let b=null, all=[]; for(const ms of (ov.small||(ov.look?[99]:[6,8,10,12,14,16,18,99]))){ const r=run(s*7919,pl,ms); r.ms=ms; all.push(r.nw); if(!b||r.nw>b.nw) b=r; } b.spread=Math.round(100*(1-Math.min(...all)/b.nw)); res.push({s,pl,...b}); }
const avg=a=>Math.round(a.reduce((x,y)=>x+y,0)/a.length);
console.log(`N=${N} shapes=${ov.shapes!==false} upCost=${UP_COST} | avgNW=${avg(res.map(r=>r.nw))} free cells at end=${(res.reduce((a,r)=>a+r.free,0)/res.length).toFixed(1)} builds=${avg(res.map(r=>r.builds))} upgrades=${avg(res.map(r=>r.ups))} buys in last 3 min=${avg(res.map(r=>r.last3))} bestSmall=${res.map(r=>r.ms).join(',')} yards=${res.map(r=>r.yards).join(' ')}`);
const orders=new Set(res.filter(r=>r.pl==='ferrous').map(r=>r.order)); console.log(`distinct Ferrous openings (first 14 buys) across ${seeds} grids: ${orders.size}`);
if (ov.verbose) for (const r of res){ console.log(r.s, r.pl, Math.round(r.nw), 'bestSmall', r.ms, 'worst policy -'+r.spread+'%', 'yards', r.yards, 'ports', r.port, 'free', r.free, '\n  ', r.order, '\n  late:', r.late); if(ov.verbose>1) console.log(draw(r.S)); }
