// Overclock Phase 1 balance sim. Usage: node sim.js [paramsJSON]
const N = 6;
const BASE = {
  GAME: 600, start: 25, growth: 1.15, upMult: 1.8, lvlB: 0.5, MAXLV: 5,
  genB: 0.3, coolB: 0.4, supB: 0.5, mktB: 0.15,
  price: {ore:1, silicon:1, steel:5, chip:5, robot:25},
  cost: {mine:10, quarry:10, gen:30, smelter:40, fab:40, cooler:50, asm:150, market:100},
  rate: {mine:1, quarry:1, smelter:0.5, fab:0.5, asm:0.25},
};
const P = Object.assign({}, BASE, JSON.parse(process.argv[2] || '{}'));
const K = {mine:'ext',quarry:'ext',gen:'boost',cooler:'boost',smelter:'proc',fab:'proc',asm:'proc',market:'sell'};
const OUT = {mine:'ore',quarry:'silicon',smelter:'steel',fab:'chip',asm:'robot'};
const INP = {smelter:{ore:2}, fab:{silicon:2}, asm:{steel:1,chip:1}};
const SUP = {smelter:['mine'], fab:['quarry']};
const RES = ['ore','silicon','steel','chip','robot'];
const TYPES = Object.keys(P.cost);

const nb = i => { const r=i/N|0,c=i%N,o=[]; if(r>0)o.push(i-N); if(r<N-1)o.push(i+N); if(c>0)o.push(i-1); if(c<N-1)o.push(i+1); return o; };
const NB = [...Array(N*N)].map((_,i)=>nb(i));
function adj(S,i,ts){ let n=0; for(const j of NB[i]){ const m=S.grid[j]; if(m&&m.off<=S.t&&ts.includes(m.type)) n++; } return n; }
function spd(S,i){ const m=S.grid[i], k=K[m.type]; if(m.off>S.t) return 0; const L=P.lvlExp?Math.pow(P.lvlExp,m.lvl-1):1+P.lvlB*(m.lvl-1);
  if(k==='ext') return L*(1+P.genB*adj(S,i,['gen']));
  if(k==='proc'){ const n = m.type==='asm'?Math.min(adj(S,i,['smelter']),adj(S,i,['fab'])):adj(S,i,SUP[m.type]); if(!n) return 0;
    return L*(1+P.supB*(n-1))*(1+P.coolB*adj(S,i,['cooler'])); }
  if(k==='sell') return 1+P.mktB*adj(S,i,['smelter','fab','asm']);
  return 0; }
function tick(S,dt){
  S.t+=dt; const g=S.grid;
  for(let i=0;i<36;i++){const m=g[i]; if(m&&K[m.type]==='ext') S.stock[OUT[m.type]]+=P.rate[m.type]*spd(S,i)*dt;}
  for(const t of ['smelter','fab','asm']) for(let i=0;i<36;i++){const m=g[i]; if(!m||m.type!==t) continue; const s=spd(S,i); if(!s) continue;
    let mk=P.rate[t]*s*dt; for(const [r,q] of Object.entries(INP[t])) mk=Math.min(mk,S.stock[r]/q);
    for(const [r,q] of Object.entries(INP[t])) S.stock[r]-=mk*q; S.stock[OUT[t]]+=mk; }
  let best=0; for(let i=0;i<36;i++) if(g[i]&&g[i].type==='market'&&g[i].off<=S.t) best=Math.max(best,spd(S,i));
  // market sells only toggled products (bots sell what nothing downstream uses)
  if(best) for(const r of S.mktSell){ S.cash+=S.stock[r]*P.price[r]*best; S.stock[r]=0; }
  // auto-sell toggles: raw/surplus at base price
  for(const r of S.autoSell){ S.cash+=S.stock[r]*P.price[r]; S.stock[r]=0; }
}
const cnt=(S,t)=>S.grid.filter(m=>m&&m.type===t).length;
const bcost=(S,t)=>Math.round(P.cost[t]*Math.pow(P.growth,cnt(S,t)));
const ucost=m=>Math.round(P.cost[m.type]*Math.pow(P.upMult,m.lvl));
const nw=S=>S.cash+RES.reduce((a,r)=>a+S.stock[r]*P.price[r],0)+0.5*S.grid.reduce((a,m)=>a+(m?m.spent:0),0);
const clone=S=>({...S, log:[], plan:S.plan, stock:{...S.stock}, grid:S.grid.map(m=>m&&{...m}), autoSell:[...S.autoSell], mktSell:[...S.mktSell]});
function fresh(){ return {t:0,cash:P.start,stock:Object.fromEntries(RES.map(r=>[r,0])),grid:Array(36).fill(null),autoSell:[],mktSell:[],log:[]}; }

// sell policy: auto-sell anything no machine consumes; market sells final-ish goods
function policy(S, allowed){
  const has=t=>cnt(S,t)>0;
  const consumed={ore:has('smelter'),silicon:has('fab'),steel:has('asm'),chip:has('asm'),robot:false};
  const mkt=has('market');
  S.autoSell=[]; S.mktSell=[];
  for(const r of RES){ if(consumed[r]) continue; if(mkt&&['steel','chip','robot'].includes(r)) S.mktSell.push(r); else S.autoSell.push(r); }
}
// value rate of a state over H seconds (cash + stock at base)
function valueRate(S,H=20){ const c=clone(S); c.t=Math.max(c.t, ...c.grid.map(m=>m?m.off:0)); policy(c); const v0=c.cash+RES.reduce((a,r)=>a+c.stock[r]*P.price[r],0);
  for(let k=0;k<H;k++) tick(c,1); return (c.cash+RES.reduce((a,r)=>a+c.stock[r]*P.price[r],0)-v0)/H; }

const TPL=Array(36).fill(null); Object.entries({7:'smelter',8:'asm',9:'fab',2:'cooler',14:'market',26:'smelter',27:'asm',28:'fab',33:'cooler',21:'cooler'}).forEach(([i,t])=>TPL[i]=t);
function candidates(S, allowed){

  const out=[];
  for(const t of allowed){ const c=bcost(S,t); if(c>S.cash*4+200) continue;
    let bi=-1, bv=-1e9;
    const ti=S.plan?TPL.findIndex((x,j)=>x===t&&!S.grid[j]):-1; if(S.plan&&ti<0&&['asm','market','cooler'].includes(t)) continue;
    for(let i=0;i<36;i++){ if(S.grid[i]) continue; if(S.plan&&(ti>=0?i!==ti:TPL[i])) continue; const T=clone(S); T.grid[i]={type:t,lvl:1,off:0,spent:c}; const v=valueRate(T,12)+0.001*NB[i].filter(j=>!S.grid[j]).length; if(v>bv){bv=v;bi=i;} }
    if(bi>=0) out.push({kind:'build',t,i:bi,cost:c});
  }
  for(let i=0;i<36;i++){ const m=S.grid[i]; if(!m||m.lvl>=P.MAXLV||!allowed.includes(m.type)) continue; out.push({kind:'up',i,cost:ucost(m)}); }
  return out;
}
function apply(S,a){ if(a.kind==='build') S.grid[a.i]={type:a.t,lvl:1,off:0,spent:a.cost}; else { S.grid[a.i].lvl++; S.grid[a.i].spent+=a.cost; } S.cash-=a.cost; S.log.push([Math.round(S.t),a.kind,a.t||S.grid[a.i].type,a.cost]); }

const STRATS = {
  rawOnly:   ['mine','quarry','gen'],
  steelOnly: ['mine','gen','smelter','cooler','market'],
  fullChain: TYPES,
};
function play(allowed, noUpgrades=false, decideEvery=3, plan=false){
  const S=fresh(); S.plan=plan; let base=valueRate(S);
  const curve=[];
  while(S.t<P.GAME){
    if(Math.round(S.t)%decideEvery===0){
      base=valueRate(S);
      const left=P.GAME-S.t;
      let best=null,bs=0;
      for(const a of candidates(S,allowed)){ if(noUpgrades&&a.kind==='up') continue;
        const T=clone(S); T.log=[]; apply(T,a); const gain=valueRate(T)-base; if(gain<=0) continue;
        if(gain*left<0.5*a.cost) continue;
        const score=gain/a.cost; if(score>bs){bs=score;best=a;} }
      if(best && best.cost<=S.cash) apply(S,best);
    }
    policy(S); tick(S,1);
    if(S.t%60<1) curve.push(Math.round(nw(S)));
    if(!S.fill && S.grid.filter(Boolean).length>=32) S.fill=Math.round(S.t);
  }
  return {nw:Math.round(nw(S)), curve, actions:S.log.length, firstAsm:(S.log.find(l=>l[2]==='asm'&&l[1]==='build')||[null])[0],
    firstMkt:(S.log.find(l=>l[2]==='market')||[null])[0], machines:S.grid.filter(Boolean).length, gaps:gapStats(S.log),
    mix:Object.fromEntries(TYPES.map(t=>[t,cnt(S,t)]).filter(x=>x[1])), fill:S.fill, last:(S.log[S.log.length-1]||[0])[0], maxLv:Math.max(...S.grid.filter(Boolean).map(m=>m.lvl))};
}
function gapStats(log){ const ts=log.map(l=>l[0]); const g=[]; for(let i=1;i<ts.length;i++) g.push(ts[i]-ts[i-1]);
  const by=(a,b)=>ts.filter(t=>t>=a&&t<b).length; return {perMin:[0,1,2,3,4,5,6,7,8,9].map(m=>by(m*60,m*60+60)), maxGap:Math.max(0,...g)}; }

const res={};
for(const [k,a] of Object.entries(STRATS)) res[k]=play(a);
res.noUpgrades=play(TYPES,true);
res.planner=play(TYPES,false,3,true);
const top=Math.max(...Object.values(res).map(r=>r.nw));
for(const [k,r] of Object.entries(res)) console.log(k.padEnd(11), String(r.nw).padStart(7), (r.nw/top).toFixed(2), 'acts/min',r.gaps.perMin.join(','), 'fill',r.fill,'last',r.last,'asm',r.firstAsm,'mkt',r.firstMkt,'maxLv',r.maxLv, JSON.stringify(r.mix));
