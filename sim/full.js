// Full-match Overclock sim: economy + trading (mp.js core) + contracts + auctions + sabotage.
// node full.js '<overrides>'  e.g. '{"players":6,"CT":{"pen":0.7},"SB":{"immune":45}}'
const fs=require('fs');
const ov=JSON.parse(process.argv[2]||'{}');
// v3 economy (matches index.html)
const v3={crossOnly:true,rareMaxLv:3,rareMaxCount:3,shipRare:2,MAXLV:7,shipNoPort:true,price:{starship:325},GAME:ov.GAME||900,players:ov.players||4};
process.argv[2]=JSON.stringify(v3);
let src=fs.readFileSync(__dirname+'/mp.js','utf8').split('function run(')[0];
src=src.replace("S.stock[OUT[m.type]]+=P.rate[m.type]*spd(S,i)*dt;","S.stock[OUT[m.type]]+=P.rate[m.type]*spd(S,i)*dt*prodF(S,evalMode);");
src=src.replace("let mk=P.rate[t]*s*dt;","let mk=P.rate[t]*s*dt*prodF(S,evalMode);");
src=src.replace("  // sell policy:","  if(!evalMode&&global.preSell) preSell(S);\n  // sell policy:");
src=src.replace("S.cash+=S.stock[r]*P.price[r]*(PROCESSED.includes(r)?mul:1); S.stock[r]=0; }","S.cash+=S.stock[r]*P.price[r]*(PROCESSED.includes(r)?mul:1)*(S.saleBonus||1); S.stock[r]=0; }");
src=src.replace("const buyers=players.filter(b=>P.trade&&b.id!==P.holdout&&","const buyers=players.filter(b=>P.trade&&b.id!==P.holdout&&!(b.embargoUntil>b.t)&&");
src=src.replace("const sellers=players.filter(s=>s.id!==P.holdout&&","const sellers=players.filter(s=>s.id!==P.holdout&&!(s.embargoUntil>s.t)&&");
src=src.replace("if(a.gain<=0||a.gain*left<0.5*a.cost) continue;","if(a.gain<=0||(!(LAUNCH.on&&P.GAME-S.t<=LAUNCH.secs)&&a.gain*left<0.5*a.cost)) continue;");
src=src.replace("*(S.saleBonus||1); S.stock[r]=0; }","*(S.saleBonus||1)*((LAUNCH.on&&S.t>P.GAME-LAUNCH.secs&&(r==='rocket'||r==='starship'))?LAUNCH.mult:1); S.stock[r]=0; }");
const LAUNCH={on:!!ov.launch,secs:(ov.launch&&ov.launch.secs)||90,mult:(ov.launch&&ov.launch.mult)||1.5};
const body=fs.readFileSync(__dirname+'/fullbody.js','utf8');
eval("const LAUNCH_="+JSON.stringify(0)+";\n"+src+"\nconst prodF=(S,ev)=>(S.gm||1)*((!ev&&S.penUntil>S.t)?CT.pen:1);\n"+body);
