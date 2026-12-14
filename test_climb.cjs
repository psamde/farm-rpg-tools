const assert = require('node:assert/strict');
const {juiceThreshold,climbGoals,solveClimb,farmOutput,petYield,oakLedger}=require('./web/climb-model');
const data=require('./web/climb-data.json');
const base={progress:{},stock:{},daily:{},values:{},prices:{},ownedAP:0,ownedLN:0,ownedPJ:0,
  cap:126,mastery:1.1,craft:1.45,drops:550,catches:550,ap:40,ln:6.88,pj:240,tu:.1,mailbox:1250};
const goals=climbGoals(data,base);
const farm={oak:4000,hickory:24,trees:6000,forester:30,shaker:10,antlers:10000,
  raptor:10,wood:5000,board:1000,straw:1000,wire:1300,steel:3900};
const prod=farmOutput({...base,farm});
assert.equal(prod.daily.Oak,211200);
assert.equal(prod.daily['Steel Wire'],31200);
assert.equal(prod.daily.Lemon,8580);
assert.equal(prod.daily.Antler,11000);
assert(Math.abs(prod.ap-8580*1.45**2/120)<1e-6);
assert.equal(prod.ln,prod.netLimited);
assert.equal(prod.netStraw,2*prod.netWood);
assert.equal(farmOutput({...base,farm:{...farm,straw:0}}).netLimited,0);
assert.deepEqual([1,2,3,4,5,6,7,10].map(n=>petYield(n)),[6,12,9,12,15,12,14,20]);
assert(data.rewards.some(([f,id,q])=>f===318&&data.items[id][0]==="Re'taw"&&q===3180));
assert.equal(goals.length,114);
assert.equal(goals.flatMap(g=>g.levels).length,130);
assert.equal(new Set(goals.flatMap(g=>g.levels.map(l=>l[0]))).size,50);
assert.deepEqual(goals.find(g=>g.name==='Propeller Hat').levels,[[327,100000],[349,1000000]]);
for(const target of [100000,1000000]) for(let n=0;n<=126;n++) {
  const minimum=juiceThreshold(target,n);
  let a=minimum,b=a-1;
  for(let i=0;i<n;i++) {a+=Math.floor((a+5)/10);b+=Math.floor((b+5)/10);}
  assert(a>=target && b<target);
}
(async()=>{
  const highs=await require('./web/vendor/highs/highs.js')();
  const tiny={items:{1:['A',{},'crop'],2:['B',{'1':2},'item'],3:['C',{},'item']},
    goals:{1:[[301,100]],2:[[302,100]],3:[[303,100]]},routes:[['Lake','LN',{1:.5,3:.5}]]};
  const run=(s,d=30)=>solveClimb(highs,tiny,{...base,mastery:1,craft:1,catches:2,cap:0,...s},d);
  assert.equal(run({}).ln,200);
  assert.equal(run({stock:{A:100,B:100,C:100}}).ln,100);
  assert.equal(run({daily:{A:10},prices:{B:1}}).ln,100);
  assert.equal(run({prices:{A:1},tu:0}).ln,100);
  assert.equal(run({disabled:{'Lake LN':true},limits:{C:2}}).infeasible,true);
  assert.equal(run({disabled:{'Lake LN':true},limits:{C:2}},60).gold,0);
  const p=run({cap:10,ownedPJ:1});
  assert.equal(p.pj,1);
  assert.equal(p.ln,182);
  const full=solveClimb(highs,data,base,60);
  for(const g of full.goals) {
    const earned=full.actions.filter(a=>['Craft','Grow','Other','AP','LN'].includes(a.kind))
      .reduce((n,a)=>n+Math.max(0,a.flows[g.id]||0)*a.q*base.mastery,0);
    assert(earned+1e-3>=g.work,g.name);
  }
  for(const [k,[name]] of Object.entries(data.items)) {
    assert(full.actions.reduce((n,a)=>n+(a.flows[k]||0)*a.q,0)>-0.01,name);
  }
  const scenario={...base,farm:{...farm,claimed:300,budget:5,bucks:15,bagPrice:2,bagYield:500,
    rs3:4000,rs5:5000,wishes:40,grab:100},levels:{Seal:10,'Blue Dragon':8,Fox:7},
    noJuice:['Canoe']};
  const alt=solveClimb(highs,data,scenario,60);
  assert(alt.silver<=5.00001 && alt.silver>0);
  assert.equal(alt.goals.find(g=>g.name==='Canoe').pj,0);
  assert(alt.bucks<=14 && alt.bucks%2===0);
  const total=(kind,name)=>alt.actions.filter(a=>a.kind===kind&&(!name||name===a.name)).reduce((n,a)=>n+a.q,0);
  assert(total('Wish')<=2400.0001);
  assert(total('Points','Seal')<=4);
  assert.equal(total('Points','Blue Dragon'),2);
  assert.equal(total('Tower','T318'),3180);
  assert(alt.actions.some(a=>a.kind==='Pet'&&a.name.includes('Frost Snapper Shell')));
  assert(alt.actions.some(a=>a.kind==='Craft'&&a.name==='Large Net'));
  assert(alt.actions.some(a=>a.kind==='Craft'&&a.name==='Arnold Palmer'));
  assert( oakLedger(data,scenario,alt).reduce((n,[,v])=>n+v,0)>-.001);
  console.log('T350 thresholds, shared supply, limits and all mastery balances passed');
})();
