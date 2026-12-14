const assert = require('node:assert/strict');
const {juiceThreshold,climbGoals,solveClimb}=require('./web/climb-model');
const data=require('./web/climb-data.json');
const base={progress:{},stock:{},daily:{},values:{},prices:{},ownedAP:0,ownedLN:0,ownedPJ:0,
  cap:126,mastery:1.1,craft:1.45,drops:550,catches:550,ap:40,ln:6.88,pj:240,tu:.1,mailbox:1250};
const goals=climbGoals(data,base);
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
  console.log('T350 thresholds, shared supply, limits and all mastery balances passed');
})();
