//__BODY__
const FX={ // feature defaults (match index.html)
  contracts:true, auctions:true, sabotage:true,
  CT:{first:150,every:120,dur:90,size:25,reward:1.4,refund:0.5,pen:0.8,penSecs:60},
  AU:{first:90,every:120,sealed:1/3,avg:false,mult:12,f:{fusion:1.0,core:1.0,exchange:1.2,chip:0.9,cache:0.5,rights:0.6}},
  SB:{open:180,immune:30,block:20,b4:0.07,heist:0.04,heistPct:0.08,firewall:0.05,leadRatio:1.25,botCooldown:45},
};
for(const k in ov) if(FX[k]&&typeof FX[k]==='object') Object.assign(FX[k],ov[k]); else if(k in FX) FX[k]=ov[k];
const CT=FX.CT, AU=FX.AU, SB=FX.SB;
const PRICE=P.price;
// ---------- run ----------
function runFull(){
  const ps=[...Array(P.players)].map((_,id)=>({id,planet:id%2?'glacial':'ferrous',t:0,cash:P.start,stock:Object.fromEntries(RES.map(r=>[r,0])),grid:Array(36).fill(null),log:[],
    gm:1,saleBonus:1,penUntil:0,immuneUntil:0,firewall:0,lastTarget:-1,lastAttack:-999,coop:0.3+rnd()*0.7,aggr:0.5+rnd()*0.5,embargoUntil:0,income:0,attacksOn:0,lossOn:0,spentSab:0,auWins:0,auSpent:0,ctGiven:0}));
  const stats={ct:{made:0,done:0,fail:0},au:{sold:0,nosale:0,byLeader:0,price:[],val:[]},sb:{attacks:0,onLeader:0,blocked:0},rankAt8:null};
  let contract=null, rights=-1;
  const val=S=>S.cash+RES.reduce((a,r)=>a+S.stock[r]*PRICE[r],0);
  const lobbyInc=()=>ps.reduce((a,S)=>a+Math.max(0,S.income),0);
  // contribution hook (runs inside tick before selling)
  global.preSell=S=>{ const c=contract; if(!c||c.status!=='open') return;
    if(c.exclusive>=0&&c.exclusive!==S.id) return;
    const left=c.deadline-S.t; if(c.accept){} const prog=c.accept?0:Object.keys(c.need).reduce((a,r)=>a+Math.min(1,c.got[r]/c.need[r]),0)/Object.keys(c.need).length;
    const mul=mkt(S)*(S.saleBonus||1);
    if(c.accept){ for(const r of c.accept){ const remV=c.needV-c.gotV; if(remV<=0||S.stock[r]<=0) continue;
        const sellP=PRICE[r]*(PROCESSED.includes(r)?mul:1), payP=PRICE[r]*CT.reward;
        const progV=c.gotV/c.needV, worth=payP>=sellP*(1.1-0.3*S.coop)||(left<35&&progV<0.9&&rnd()<S.coop)||c.exclusive===S.id;
        if(!worth) continue; const q=Math.min(S.stock[r],remV/PRICE[r]); S.stock[r]-=q; c.gotV+=q*PRICE[r]; c.by[S.id]=(c.by[S.id]||0)+q*PRICE[r]; S.ctGiven+=q*PRICE[r]; }
      if(c.gotV>=c.needV-0.01){ c.status='done'; stats.ct.done++; if(ov.dbg) console.log('DONE t',S.t,c.accept.join('+'),Math.round(c.needV));
        const tot=Object.values(c.by).reduce((a,b)=>a+b,0); for(const [id,v] of Object.entries(c.by)) ps[id].cash+=c.reward*v/tot; }
      return; }
    for(const r in c.need){ const rem=c.need[r]-c.got[r]; if(rem<=0||S.stock[r]<=0) continue;
      const sellP=PRICE[r]*(PROCESSED.includes(r)?mul:1), payP=PRICE[r]*CT.reward;
      const worth=payP>=sellP*(1.1-0.3*S.coop) || (left<35&&prog<0.9&&rnd()<S.coop) || c.exclusive===S.id;
      if(!worth) continue;
      const q=Math.min(rem,S.stock[r]); S.stock[r]-=q; c.got[r]+=q; c.by[S.id]=(c.by[S.id]||0)+q*PRICE[r]; S.ctGiven+=q*PRICE[r]; }
    if(Object.keys(c.need).every(r=>c.got[r]>=c.need[r])){ c.status='done'; stats.ct.done++; if(ov.dbg) console.log('DONE t',S.t,JSON.stringify(c.need));
      const tot=Object.values(c.by).reduce((a,b)=>a+b,0); for(const [id,v] of Object.entries(c.by)) ps[id].cash+=c.reward*v/tot; }
  };
  const lastInc=ps.map(()=>0), lastVal=ps.map(()=>P.start);
  for(let t=0;t<P.GAME;t++){
    // income estimate (value growth per second, smoothed)
    if(t%5===0) ps.forEach((S,k)=>{ const v=val(S); S.income=0.7*S.income+0.3*Math.max(0,(v-lastVal[k])/5); lastVal[k]=v; });
    ps.forEach((S,k)=>{ if((t+k)%P.decide===0) decide(S,P.GAME-t); tick(S,1,false); });
    // market (embargo blocks)
    const emb=ps.filter(S=>S.embargoUntil>t); emb.forEach(S=>S._h=P.holdout);
    const saveHold=P.holdout; if(emb.length){ const keep=ps.map(S=>S.id); } vol=market(ps.map(S=>S.embargoUntil>t?Object.assign(Object.create(S),{id:-99}):S)); P.holdout=saveHold;
    // ---- contracts ----
    if(FX.contracts){
      if(contract&&contract.status==='open'&&t>contract.deadline){ contract.status='fail'; stats.ct.fail++; if(ov.dbg) console.log('FAIL t',t,contract.accept?contract.accept.join('+')+' '+Math.round(contract.gotV)+'/'+Math.round(contract.needV):JSON.stringify(contract.need),JSON.stringify(Object.fromEntries(Object.entries(contract.got||{}).map(([k,v])=>[k,Math.round(v)]))),'contrib',Object.keys(contract.by).length);
        for(const [id,v] of Object.entries(contract.by)) ps[id].cash+=v*CT.refund; // refund half (as value)
        const who=contract.exclusive; ps.forEach(S=>{ if(who<0||S.id===who) S.penUntil=t+CT.penSecs; }); }
      if(t>=CT.first&&(t-CT.first)%CT.every===0&&t+CT.dur<=P.GAME-5&&!(contract&&contract.status==='open')){
        const f=t/P.GAME, V=Math.max(150,lobbyInc()*CT.size);
        const tiers=CT.tiers==='v2'?(f<0.3?[['plate'],['fuel'],['plate','fuel'],['ore','ice']]:f<0.6?[['rocket'],['rocket'],['rocket','starship']]:[['rocket'],['starship'],['rocket','starship']]):(f<0.35?[['plate'],['fuel'],['plate','fuel'],['ore','ice']]:f<0.7?[['rocket'],['rocket','plate'],['rocket','fuel']]:[['rocket'],['starship'],['rocket','starship']]);
        const pick=tiers[Math.floor(rnd()*tiers.length)], need={}, got={}; pick.forEach(r=>{need[r]=Math.max(1,Math.ceil(V/pick.length/PRICE[r])); got[r]=0;});
        if(CT.tiers==='value'){ const acc=f<0.3?['ore','ice','plate','fuel']:f<0.6?['plate','rocket','starship']:['rocket','starship'];
          contract={accept:acc,needV:V,gotV:0,by:{},reward:V*CT.reward,deadline:t+CT.dur,status:'open',exclusive:rights}; } else
        contract={need,got,by:{},reward:Object.entries(need).reduce((a,[r,q])=>a+q*PRICE[r],0)*CT.reward,deadline:t+CT.dur,status:'open',exclusive:rights}; rights=-1; stats.ct.made++;
        // keep produced goods instead of auto-selling during contract: bots temporarily hold needed goods (handled by preSell each tick)
      }
    }
    // ---- auctions (resolved instantly from bot valuations) ----
    if(FX.auctions&&t>=AU.first&&(t-AU.first)%AU.every===0&&t+30<P.GAME){
      const pool=Object.keys(AU.f).filter(l=>!((l==='fusion'||l==='core')&&stats.au['sold_'+l])); const lot=pool[Math.floor(rnd()*pool.length)];
      const inc=Math.max(5,lobbyInc()), start=Math.max(50,Math.round(AU.f[lot]*(AU.avg?inc/P.players:inc)*AU.mult)), left=P.GAME-t;
      const value=S=>{ const I=Math.max(1,S.income), n=Math.max(6,S.grid.filter(Boolean).length);
        return lot==='chip'?0.15*I*left*0.6: lot==='exchange'?0.3*I*left*0.6: lot==='fusion'?I*1.8/n*left*0.6: lot==='core'?(4*3)*left*0.6:
               lot==='cache'?Math.max(10,Math.ceil(inc*6/12))*2*12: 0.35*lobbyInc()*CT.size*CT.reward; };
      stats.auN=(stats.auN||0)+1; const bids=ps.filter(S=>!(AU.cooldown&&S.auSitOut===stats.auN)).map(S=>({S,v:Math.min(S.cash*0.85,value(S)*(0.6+0.4*S.aggr))})).sort((a,b)=>b.v-a.v);
      const sealed=rnd()<AU.sealed, top=bids[0];
      if(!top||top.v<start){ stats.au.nosale++; }
      else { const price=sealed?Math.max(start,top.v*0.8):Math.max(start,Math.min(top.v,(bids[1]?bids[1].v:start)*1.1));
        const W=top.S; W.cash-=price; W.auWins++; W.auSitOut=stats.auN+1; W.auSpent+=price; stats.au.sold++; stats.au.price.push(price); stats.au.val.push(value(W));
        const leader=ps.reduce((a,b)=>nw(a)>nw(b)?a:b); if(leader===W) stats.au.byLeader++;
        if(lot==='fusion'||lot==='core') stats.au['sold_'+lot]=1;
        if(lot==='chip') W.gm*=1.15; else if(lot==='exchange') W.saleBonus*=1.3;
        else if(lot==='fusion') W.gm*=1+1.8/Math.max(6,W.grid.filter(Boolean).length);
        else if(lot==='core') W.coreBonus=(W.coreBonus||0)+1;
        else if(lot==='cache'){ const q=Math.max(10,Math.ceil(inc*6/12)); W.stock.crystal+=q; W.stock.helium+=q; }
        else if(lot==='rights') rights=W.id; }
    }
    ps.forEach(S=>{ if(S.coreBonus){ S.stock.ore+=2*S.coreBonus; S.stock.ice+=2*S.coreBonus; } });
    // ---- sabotage ----
    if(FX.sabotage&&t>=SB.open){
      const order=ps.map(S=>({S,n:nw(S)})).sort((a,b)=>b.n-a.n);
      for(const S of ps){
        if(t-S.lastAttack<SB.botCooldown) continue;
        const me=nw(S), tgt=order.map(o=>o.S).find(T=>T!==S&&T.immuneUntil<=t&&!(ps.length>=3&&T.id===S.lastTarget));
        if(!tgt) continue; const tn=nw(tgt);
        if(tn<me*SB.leadRatio) continue;
        const heist=rnd()<0.3, price=Math.max(50,Math.round((heist?SB.heist:SB.b4)*tn));
        if(S.cash<price*2*(1.5-S.aggr)) continue;
        S.cash-=price; S.spentSab+=price; S.lastAttack=t; S.lastTarget=tgt.id; stats.sb.attacks++;
        if(tgt===order[0].S) stats.sb.onLeader++;
        tgt.immuneUntil=t+SB.immune; tgt.attacksOn++;
        if(tgt.firewall>0){ tgt.firewall--; stats.sb.blocked++; continue; }
        if(heist){ let best=null,bv=0; for(const r of RES){ const v=tgt.stock[r]*PRICE[r]; if(v>bv){bv=v;best=r;} } if(best){ const q=tgt.stock[best]*SB.heistPct; tgt.stock[best]-=q; S.stock[best]+=q; tgt.lossOn+=q*PRICE[best]; } }
        else { // 2x2 blockade aimed at the target's densest 2x2 (attackers learn layouts over time); 50% aim randomly
          let bestC=0,bestH=-1; for(let r=0;r<5;r++) for(let c=0;c<5;c++){ const cells=[r*6+c,r*6+c+1,r*6+c+6,r*6+c+7]; const h=cells.filter(i=>tgt.grid[i]).length+(rnd()<0.5?rnd()*4:0); if(h>bestH){bestH=h;bestC=r*6+c;} }
          const inc0=tgt.income; for(const i of [bestC,bestC+1,bestC+6,bestC+7]){ const m=tgt.grid[i]; if(m) m.off=Math.max(m.off,tgt.t+SB.block); }
          tgt.lossOn+=inc0*SB.block*0.3; }
        // leader reacts: firewall if repeatedly hit
        if(tgt.attacksOn>=2&&tgt.firewall===0&&tgt.cash>SB.firewall*nw(tgt)*2){ tgt.cash-=SB.firewall*nw(tgt); tgt.firewall=1; }
      }
    }
    if(t===Math.round(P.GAME*0.55)) stats.rankAt8=ps.map(S=>({id:S.id,n:nw(S)})).sort((a,b)=>b.n-a.n).map(o=>o.id);
  }
  return {ps,stats};
}
let vol=0;
const R=[]; const seeds=+(ov.runs||6);
const agg={spread:[],top2med:[],comeback:0,ct:{made:0,done:0},au:{sold:0,ns:0,byL:0,ratio:[]},sb:{att:0,onL:0},sabSpendShare:[],ctShareLeader:[],winnerAuWins:[]};
for(let s=1;s<=seeds;s++){
  seed=s*7919; P.seed=seed;
  const {ps,stats}=runFull(); const fin=ps.map(S=>({id:S.id,n:nw(S),S})).sort((a,b)=>b.n-a.n);
  const med=fin[Math.floor(fin.length/2)].n;
  agg.spread.push(fin[0].n/fin[fin.length-1].n); agg.top2med.push(fin[0].n/med);
  if(stats.rankAt8&&stats.rankAt8[0]!==fin[0].id) agg.comeback++;
  agg.ct.made+=stats.ct.made; agg.ct.done+=stats.ct.done;
  agg.au.sold+=stats.au.sold; agg.au.ns+=stats.au.nosale; agg.au.byL+=stats.au.byLeader;
  stats.au.price.forEach((p,i)=>agg.au.ratio.push(p/Math.max(1,stats.au.val[i])));
  agg.sb.att+=stats.sb.attacks; agg.sb.onL+=stats.sb.onLeader;
  const totG=ps.reduce((a,S)=>a+S.ctGiven,0); agg.ctShareLeader.push(totG?fin[0].S.ctGiven/totG:0);
  agg.sabSpendShare.push(ps.reduce((a,S)=>a+S.spentSab,0)/ps.reduce((a,S)=>a+nw(S),0));
  agg.winnerAuWins.push(fin[0].S.auWins); agg.late=(agg.late||[]); agg.late.push(ps.reduce((a,S)=>a+S.log.filter(l=>l[0]>P.GAME-180).length,0)/ps.length);
}
const avg=a=>a.reduce((x,y)=>x+y,0)/Math.max(1,a.length), f2=x=>x.toFixed(2);
console.log(`${JSON.stringify(ov)}\n  buys per player in last 3 min=${f2(avg(agg.late))}\n  first/last=${f2(avg(agg.spread))} first/median=${f2(avg(agg.top2med))} comebacks=${agg.comeback}/${seeds} | contracts filled ${agg.ct.done}/${agg.ct.made}, winner's share of deliveries ${f2(avg(agg.ctShareLeader))} (fair=${f2(1/P.players)}) | auctions sold ${agg.au.sold} no-sale ${agg.au.ns}, won by leader ${agg.au.byL}, price/value ${f2(avg(agg.au.ratio))}, winner's auction wins ${f2(avg(agg.winnerAuWins))} | sabotage ${agg.sb.att} attacks, ${f2(agg.sb.onL/Math.max(1,agg.sb.att))} on leader, spend ${(100*avg(agg.sabSpendShare)).toFixed(1)}% of NW`);
