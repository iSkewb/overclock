// Multiplayer balance sim for Overclock Phase 2. node mp.js '<overrides json>'
const N=6;
const BASE={
  start:50, growth:1.5, upMult:3, lvlExp:1.8, MAXLV:6, genB:0.3, coolB:0.4, supB:0.5, mktB:0.25,
  price:{ore:1,ice:1,crystal:12,helium:12,plate:5,fuel:5,rocket:40,starship:250},
  cost:{mine:20,quarry:20,gen:90,smelter:120,fab:120,cooler:150,asm:400,market:300,cmine:150,siphon:150,ship:1500},
  rate:{mine:1,quarry:1,cmine:0.4,siphon:0.4,smelter:0.5,fab:0.5,asm:0.3,ship:0.15},
  planetMult:1.5, planetWeak:0.7,
  rareX:{}, players:4, GAME:1200, shipRare:1, rareMaxLv:6, rareMaxCount:99, tradePrice:20, trade:true, holdout:-1, decide:4, seed:1,
};
const P=JSON.parse(JSON.stringify(BASE)); (function merge(a,b){for(const k in b){ if(b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])) merge(a[k],b[k]); else a[k]=b[k]; }})(P,JSON.parse(process.argv[2]||'{}'));
let seed=P.seed; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;

const K={mine:'ext',quarry:'ext',cmine:'ext',siphon:'ext',gen:'boost',cooler:'boost',smelter:'proc',fab:'proc',asm:'proc',ship:'proc',market:'sell'};
const OUT={mine:'ore',quarry:'ice',cmine:'crystal',siphon:'helium',smelter:'plate',fab:'fuel',asm:'rocket',ship:'starship'};
const INP={smelter:{ore:2},fab:{ice:2},asm:{plate:1,fuel:1},ship:null};
const inp=(S,t)=>t==='ship'?(P.crossOnly?{rocket:1,[S.planet==='ferrous'?'helium':'crystal']:P.shipRare}:{rocket:1,crystal:P.shipRare,helium:P.shipRare}):INP[t];
const SUP={smelter:['mine'],fab:['quarry'],ship:['asm']};
const PROCS=['smelter','fab','asm','ship'];
const RES=['ore','ice','crystal','helium','plate','fuel','rocket','starship'];
const PROCESSED=P.shipNoPort?['plate','fuel','rocket']:['plate','fuel','rocket','starship'];
const NB=[...Array(36)].map((_,i)=>{const r=i/N|0,c=i%N,o=[];if(r>0)o.push(i-N);if(r<N-1)o.push(i+N);if(c>0)o.push(i-1);if(c<N-1)o.push(i+1);return o;});

function adj(S,i,ts){let n=0;for(const j of NB[i]){const m=S.grid[j];if(m&&m.off<=S.t&&ts.includes(m.type))n++;}return n;}
function spd(S,i){const m=S.grid[i],k=K[m.type];if(m.off>S.t)return 0;const L=Math.pow(P.lvlExp,m.lvl-1);
  if(k==='ext'){const rx=(m.type==='siphon'?(P.rareX&&P.rareX.siphon)||1:m.type==='cmine'?(P.rareX&&P.rareX.cmine)||1:1);const pm=rx*(m.type==='mine'?(S.planet==='ferrous'?P.planetMult:P.planetWeak):m.type==='quarry'?(S.planet==='glacial'?P.planetMult:P.planetWeak):1); return L*pm*(1+P.genB*adj(S,i,['gen']));}
  if(k==='proc'){const n=m.type==='asm'?Math.min(adj(S,i,['smelter']),adj(S,i,['fab'])):adj(S,i,SUP[m.type]);if(!n)return 0;return L*(1+P.supB*(n-1))*(1+P.coolB*adj(S,i,['cooler']));}
  if(k==='sell')return 1+P.mktB*adj(S,i,PROCS);return 0;}
function mkt(S){let b=1;for(let i=0;i<36;i++){const m=S.grid[i];if(m&&m.type==='market'&&m.off<=S.t)b=Math.max(b,spd(S,i));}return b;}
const native=S=>S.planet==='ferrous'?'crystal':'helium', foreign=S=>S.planet==='ferrous'?'helium':'crystal';
// eval mode: foreign rare is "on tap" at tradePrice (bot anticipates buying it)
function tick(S,dt,evalMode){
  S.t+=dt;const g=S.grid;
  for(let i=0;i<36;i++){const m=g[i];if(m&&K[m.type]==='ext')S.stock[OUT[m.type]]+=P.rate[m.type]*spd(S,i)*dt;}
  for(const t of PROCS)for(let i=0;i<36;i++){const m=g[i];if(!m||m.type!==t)continue;const s=spd(S,i);if(!s)continue;
    let mk=P.rate[t]*s*dt;for(const[r,q]of Object.entries(inp(S,t))){ if(evalMode&&r===foreign(S)&&P.trade) continue; mk=Math.min(mk,S.stock[r]/q);}
    for(const[r,q]of Object.entries(inp(S,t))){ if(evalMode&&r===foreign(S)&&P.trade){ S.cash-=mk*q*P.tradePrice; continue;} S.stock[r]-=mk*q;}
    S.stock[OUT[t]]+=mk;}
  // sell policy: sell what nothing of ours consumes; keep rare buffer if we have ship yards
  const has=t=>S.grid.some(m=>m&&m.type===t), mul=mkt(S);
  const keep={ore:has('smelter'),ice:has('fab'),plate:has('asm'),fuel:has('asm'),rocket:has('ship'),crystal:has('ship')&&(!P.crossOnly||native(S)!=='crystal'),helium:has('ship')&&(!P.crossOnly||native(S)!=='helium'),starship:false};
  for(const r of RES){ if(keep[r]){ if((r==='crystal'||r==='helium')&&S.stock[r]>40){ const x=S.stock[r]-40; S.cash+=x*P.price[r]; S.stock[r]=40; } continue; }
    if((r===native(S))&&!evalMode&&P.trade&&S.id!==P.holdout&&S.stock[r]<30) continue; // hold some to sell to others
    S.cash+=S.stock[r]*P.price[r]*(PROCESSED.includes(r)?mul:1); S.stock[r]=0; }
}
const cnt=(S,t)=>S.grid.filter(m=>m&&m.type===t).length;
const bcost=(S,t)=>Math.round(P.cost[t]*Math.pow(P.growth,cnt(S,t)));
const ucost=m=>Math.round(P.cost[m.type]*Math.pow(P.upMult,m.lvl));
const val=S=>S.cash+RES.reduce((a,r)=>a+S.stock[r]*P.price[r],0);
const nw=S=>val(S)+0.5*S.grid.reduce((a,m)=>a+(m?m.spent:0),0);
const clone=S=>({...S,stock:{...S.stock},grid:S.grid.map(m=>m&&{...m})});
function rate(S,H=8,dt=2){const c=clone(S);c.t=Math.max(c.t,...c.grid.map(m=>m?m.off:0));const v0=val(c);for(let k=0;k<H;k++)tick(c,dt,true);return (val(c)-v0)/(H*dt);}

function allowed(S){ const a=['mine','quarry','gen','smelter','fab','cooler','asm','market',S.planet==='ferrous'?'cmine':'siphon'];
  if(P.trade&&S.id!==P.holdout) a.push('ship'); return a; }
function place(S,acts){const T=clone(S);for(const a of acts){T.grid[a.i]={type:a.t,lvl:1,off:0,spent:a.c};T.cash-=a.c;}return T;}
function candidates(S){
  const out=[], base=rate(S); const budget=S.cash+Math.max(0,base)*30;
  for(const t of allowed(S)){const c=bcost(S,t); if(c>budget) continue; if((t==='cmine'||t==='siphon')&&cnt(S,t)>=P.rareMaxCount) continue;
    let best=null;
    for(let i=0;i<36;i++){ if(S.grid[i]) continue;
      const opts=[[{t,i,c}]];
      if(t==='asm'){ // macro: asm + missing partner
        const hs=NB[i].some(j=>S.grid[j]&&S.grid[j].type==='smelter'), hf=NB[i].some(j=>S.grid[j]&&S.grid[j].type==='fab');
        if(hs!==hf){ const pt=hs?'fab':'smelter', pc=bcost(S,pt); if(c+pc<=budget) for(const j of NB[i]) if(!S.grid[j]) opts.push([{t,i,c},{t:pt,i:j,c:pc}]); }
        if(!hs&&!hf) continue;
      }
      for(const o of opts){ const g=rate(place(S,o))-base; const cost=o.reduce((a,x)=>a+x.c,0); if(!best||g/cost>best.s) best={kind:'build',acts:o,cost,gain:g,s:g/cost}; }
    }
    if(best) out.push(best);
  }
  for(let i=0;i<36;i++){const m=S.grid[i];if(!m||m.lvl>=((m.type==='cmine'||m.type==='siphon')?P.rareMaxLv:P.MAXLV))continue;const c=ucost(m);if(c>budget)continue;
    const T=clone(S);T.grid[i].lvl++;out.push({kind:'up',i,cost:c,gain:rate(T)-base});}
  return out;
}
function decide(S,left){
  let best=null,bs=0;
  for(const a of candidates(S)){ if(a.gain<=0||a.gain*left<0.5*a.cost) continue; const s=a.gain/a.cost; if(s>bs){bs=s;best=a;} }
  if(!best||best.cost>S.cash) return; // save up for it
  if(best.kind==='build'){ for(const x of best.acts){ S.grid[x.i]={type:x.t,lvl:1,off:0,spent:x.c}; S.cash-=x.c; S.log.push([S.t,x.t]); } }
  else { const m=S.grid[best.i]; m.lvl++; m.spent+=best.cost; S.cash-=best.cost; S.log.push([S.t,'up']); }
}
function market(players){ // pro-rata rare market at a fixed street price
  let vol=0;
  for(const r of ['crystal','helium']){
    const buyers=players.filter(b=>P.trade&&b.id!==P.holdout&&foreign(b)===r&&b.grid.some(m=>m&&m.type==='ship'));
    const sellers=players.filter(s=>s.id!==P.holdout&&native(s)===r);
    const need=buyers.map(b=>Math.max(0,Math.min(20-b.stock[r],Math.floor(b.cash/P.tradePrice))));
    const avail=sellers.map(s=>Math.max(0,s.stock[r]-(!P.crossOnly&&s.grid.some(m=>m&&m.type==='ship')?10:0)));
    const D=need.reduce((x,y)=>x+y,0), A=avail.reduce((x,y)=>x+y,0), Q=Math.min(D,A); if(Q<=0) continue;
    buyers.forEach((b,k)=>{ const q=Q*need[k]/D; b.stock[r]+=q; b.cash-=q*P.tradePrice; });
    sellers.forEach((s,k)=>{ const q=Q*avail[k]/A; s.stock[r]-=q; s.cash+=q*P.tradePrice; });
    vol+=Q;
  }
  return vol;
}
function run(){
  const ps=[...Array(P.players)].map((_,id)=>({id,planet:(id%2)^(P.swap?1:0)?'glacial':'ferrous',t:0,cash:P.start,stock:Object.fromEntries(RES.map(r=>[r,0])),grid:Array(36).fill(null),log:[]}));
  let vol=0;
  for(let t=0;t<P.GAME;t++){
    ps.forEach((S,k)=>{ if((t+k)%P.decide===0) decide(S,P.GAME-t); tick(S,1,false); });
    vol+=market(ps);
  }
  return ps.map(S=>({id:S.id,planet:S.planet[0],nw:Math.round(nw(S)),acts:[0,1,2,3].map(q=>S.log.filter(l=>l[0]>=q*P.GAME/4&&l[0]<(q+1)*P.GAME/4).length),
    ship:(S.log.find(l=>l[1]==='ship')||[null])[0], asm:(S.log.find(l=>l[1]==='asm')||[null])[0], ships:cnt(S,'ship'), asms:cnt(S,'asm'),
    fill:S.grid.filter(Boolean).length})).concat([{vol}]);
}
const r=run(); const vol=r.pop().vol;
const avg=a=>Math.round(a.reduce((x,y)=>x+y,0)/a.length);
console.log(`players=${P.players} trade=${P.trade} holdout=${P.holdout} tp=${P.tradePrice} | rare traded=${Math.round(vol)} | avgNW=${avg(r.map(x=>x.nw))} ferrous=${avg(r.filter(x=>x.planet==='f').map(x=>x.nw))} glacial=${avg(r.filter(x=>x.planet==='g').map(x=>x.nw))}`);
for(const x of r) console.log(' ',x.id,x.planet,String(x.nw).padStart(8),'acts/qtr',x.acts.join(','),'asm@',x.asm,'ship@',x.ship,'yards',x.asms,'/',x.ships,'cells',x.fill);
