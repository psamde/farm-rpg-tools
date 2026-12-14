const assert = require('node:assert/strict');
const {juiceThreshold,climbGoals,solveClimb,farmOutput,petYield,oakLedger,explorationYields,energyDefaults,
  climbDays,recommendClimb,antlerCollections,ciderCapacity,masteryUsage,sourceLedger,masteryRecipe,marketRate}=require('./web/climb-model');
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
const orchard=farmOutput({...base,farm:{...farm,appleTrees:6000,orangeTrees:6000}});
assert.equal(orchard.daily.Apple,8580);
assert.equal(orchard.daily.Orange,8580);
assert.equal(explorationYields(energyDefaults,1,4/15).rolls,1263);
const fast=explorationYields({...energyDefaults,neigh:true},80,4/15);
assert.equal(fast.ciderDrops,900);
assert(Math.abs(fast.ciderCost-1206)<1e-8);
assert(Math.abs(fast.tapCost-53.6)<1e-8);
assert.equal(fast.tapDrops,80*4/15);
assert.equal(prod.daily.Antler,11000);
const pen={antlers:350000,antlerCap:35000,raptor:10};
assert.deepEqual(antlerCollections(pen),{reset:35000,noon:35000,total:70000});
assert.equal(antlerCollections({...pen,antlers:100000}).total,45000);
assert.equal(antlerCollections({...pen,antlers:500000}).total,70000);
assert.equal(antlerCollections({...pen,raptor:0}).total,35000);
assert.equal(farmOutput({...base,farm:pen}).daily.Antler,70000);
const pies=ciderCapacity(energyDefaults,1,1e6,550);
assert.equal(Math.round(pies.rolls),1492537);
assert.equal(Math.round(pies.drops),597015);
assert.equal(Math.round(pies.ap*90),97693);
assert.equal(ciderCapacity({...energyDefaults,ciders:10},1,1e6,550).ciders,10);
assert.equal(data.routes.find(r=>r[0]==='Sinking Swamp Exploring')[3],.4);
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
  assert.equal(p.spending.find(a=>a.name==='PJ').gold,0);
  assert(Math.abs(p.spending.find(a=>a.name==='LN').gold-182*base.ln/1000)<1e-8);
  const full=solveClimb(highs,data,base,60);
  function checkUsage(dataset,settings,plan) {
    const {rows,unassigned}=masteryUsage(dataset,settings,plan);
    assert.deepEqual(unassigned,{AP:0,LN:0});
    for(const unit of ['AP','LN']) {
      let total=0;
      for(const g of plan.goals) {
        const row=rows.get(g.id);
        const fromSources=[...row.sources].reduce((n,[origin,q])=>n+(origin.unit===unit?q:0),0);
        assert(Math.abs(fromSources-row[unit])<1e-6);
        assert(row[unit]>=0);
        if(!g.work) assert.equal(row[unit],0);
        total+=row[unit];
      }
      assert(Math.abs(total-(unit==='AP'?plan.ap+plan.trade:plan.ln))<1e-5);
    }
    return rows;
  }
  checkUsage(data,base,full);
  // A shared lake trip catches both items for the first 20 nets. The
  // remaining 80 nets contribute exclusively to the larger requirement.
  const lake={items:{1:['A',{},'item'],2:['B',{},'item']},goals:{1:[[301,100]],2:[[302,20]]},
    routes:[['Lake','LN',{1:.5,2:.5}]]};
  const rates={...base,craft:1,mastery:1,cap:0,catches:2,drops:1,ownedLN:100};
  const shared=checkUsage(lake,rates,solveClimb(highs,lake,rates,90));
  assert.equal(shared.get('1').LN,90);
  assert.equal(shared.get('2').LN,10);
  const done={...rates,progress:{B:20}};
  assert.equal(checkUsage(lake,done,solveClimb(highs,lake,done,90)).get('1').LN,100);
  // A earns mastery for the first 100 units. Only additional exploration
  // and AP traded for ingredients flow through the recipe for B.
  const inputs={...rates,prices:{C:500},daily:{A:10},stock:{A:5}};
  const chain={items:{1:['A',{},'item'],2:['B',{1:2,3:1},'item'],3:['C',{},'item']},
    goals:{1:[[301,100]],2:[[302,100]]},routes:[['Woods','AP',{1:1}],['Cave','AP',{3:1}]]};
  const rolled=checkUsage(chain,inputs,solveClimb(highs,chain,inputs,1));
  assert.equal(rolled.get('1').AP,90);
  assert.equal(rolled.get('2').AP,145);
  assert([...rolled.get('2').sources].some(([o,q])=>o.kind==='Trade'&&o.ingredient==='C'&&q===50));
  const quoted={...chain,market:{mailable:['C'],quotes:{C:['AP',500,23]}}};
  const capped={...rates,buyLimits:{C:35}};
  const bought=solveClimb(highs,quoted,capped,1);
  assert.equal(bought.trade,17.5);
  assert.equal(bought.ap,265);
  const breakdown=masteryRecipe(quoted,capped,sourceLedger(quoted,capped,bought),bought.goals[1]);
  const ingredient=breakdown.find(r=>r.name==='C');
  assert.equal(ingredient.qty,100);
  assert([...ingredient.sources].some(([a,n])=>a.kind==='Trade'&&n===35));
  assert([...ingredient.sources].some(([a,n])=>a.kind==='AP'&&n===65));
  assert.equal(solveClimb(highs,quoted,{...rates,prices:{C:0}},1).trade,0);
  const cash=solveClimb(highs,quoted,{...rates,goldPrices:{C:10}},1);
  assert.equal(cash.trade,0);
  assert.equal(cash.spending.find(a=>a.name==='C').gold,1);
  assert.equal(cash.gold,9);
  assert.equal(marketRate(data,{prices:{'Frost Shield':1}},'Frost Shield'),null);
  assert.equal(marketRate(data,base,'Spider').price,23.75);
  assert.equal(marketRate(data,base,'Orange').unit,'gold');
  assert.equal(marketRate(data,base,'Stone').price,undefined);
  // Even a free fishing byproduct and cheap trades cannot pay for bottles.
  const bottles={items:{1:['Glass Bottle',{2:1,3:1},'item'],2:['Stone',{},'item'],3:['Glass Orb',{},'item'],
    4:['Tonic',{1:1},'item'],5:['Fish',{},'item']},goals:{4:[[301,100]],5:[[302,100]]},
    routes:[['Lake','LN',{1:.5,5:.5}],['Lagoon','AP',{2:.5,3:.5}]]};
  const glassSettings={...rates,drops:2,prices:{'Glass Orb':.1,'Glass Bottle':.1},daily:{Stone:200,'Glass Bottle':200}};
  const glass=solveClimb(highs,bottles,glassSettings,1);
  assert.equal(glass.ap,100);
  assert.equal(glass.ln,100);
  assert.equal(glass.trade,0);
  assert(!glass.actions.some(a=>a.kind==='LN'&&a.flows[1]));
  assert.equal(solveClimb(highs,bottles,{...glassSettings,excluded:{'3|Lagoon AP':true}},1).infeasible,true);
  const recipe=masteryRecipe(bottles,glassSettings,sourceLedger(bottles,glassSettings,glass),glass.goals[0]);
  assert(recipe.filter(r=>r.depth===2).every(r=>[...r.sources.keys()].every(a=>a.kind==='AP')));
  assert(!data.routes.some(([,kind,drops])=>kind==='LN'&&drops['117']));
  assert.deepEqual(full.spending.slice(0,5).map(a=>a.name),['AP','LN','PJ','Apple Cider','Orange Juice']);
  const cost=full.actions.filter(a=>a.kind==='Purchase').reduce((n,a)=>n+a.q*a.cost,0);
  assert(Math.abs(cost-full.gold)<1e-6);
  const book=sourceLedger(data,base,full);
  for(const g of full.goals) {
    const earned=full.actions.filter(a=>['Craft','Grow','Other','AP','LN','Tap','Cider'].includes(a.kind))
      .reduce((n,a)=>n+Math.max(0,a.flows[g.id]||0)*a.q*base.mastery,0);
    assert(earned+(g.tasteBonus||0)+1e-3>=g.work,g.name);
    const rows=masteryRecipe(data,base,book,g);
    assert(Math.abs(rows[0].qty*base.mastery+(g.tasteBonus||0)-g.work)<.01,g.name);
    for(const r of rows) assert(Math.abs([...r.sources.values()].reduce((a,b)=>a+b,0)-r.qty)<.01,r.name);
    if(g.name==='Mushroom Stew') {
      assert(g.tasteBonus>0);
      assert(rows.some(r=>r.name==='Cooking Pot'&&r.qty>0));
      assert(rows.some(r=>r.name==='Bone Broth'&&r.crafts>0));
    }
  }
  for(const [k,[name]] of Object.entries(data.items)) {
    assert(full.actions.reduce((n,a)=>n+(a.flows[k]||0)*a.q,0)>-0.01,name);
  }
  // Only 40 apples available. Cider uses all 40, so it cannot also
  // fund the 1,010 stamina needed to consume it.
  const mini={
    items:{1:['Goal',{},'item'],2:['Apple',{},'item'],3:['Orange',{},'item'],
      4:['Apple Cider',{2:40,3:1},'item'],5:['Orange Juice',{3:6},'item']},
    goals:{1:[[301,404]]},routes:[['Whispering Creek','AP',{1:1},4/15]]
  };
  function staminaRun(energy={},stock={Apple:40,Orange:1}) {
    return solveClimb(highs,mini,{...base,mastery:1,craft:1,drops:404,cap:0,stock,
      energy:{wanderer:0,cinnamon:false,ciderPrice:0,ojPrice:0,...energy}},1);
  }
  const half=staminaRun({stamina:505});
  // Fractional batch averages also allow the remaining orange to go to OJ.
  assert(Math.abs(half.cider-(1105+100/6)/(1610+100/6))<1e-6);
  assert(Math.abs(half.creek.eaten+40*half.cider-40)<1e-6);
  assert(Math.abs(half.creek.drunk*6+half.cider-1)<1e-6);
  assert.equal(staminaRun({stamina:1010}).ap,0);
  assert.equal(staminaRun({stamina:1010,enabled:false}).ap,1);
  assert.equal(staminaRun({stamina:1010,ciders:0}).ap,1);
  const taps=staminaRun({stamina:1000,taps:10,ee:5,ciders:0});
  assert.equal(taps.taps,10);
  assert.equal(taps.creek.staminaUsed,50);
  const oj=staminaRun({stamina:10},{'Apple Cider':1,Orange:60});
  assert.equal(oj.creek.drunk,10);
  assert.equal(oj.ap,0);
  const daily=staminaRun({pieDaily:10},{'Apple Cider':1,'Orange Juice':10});
  assert.equal(daily.creek.rolls,1010);
  assert.equal(daily.creek.apEquivalent,1);
  assert.equal(daily.creek.drops,404);
  assert.equal(daily.gold,0);
  const ciderTrade={...rates,drops:404,prices:{'Apple Cider':500},
    energy:{wanderer:0,cinnamon:false,ciderPrice:0,ojPrice:0,stamina:1010}};
  const indirect=checkUsage(mini,ciderTrade,solveClimb(highs,mini,ciderTrade,1)).get('1');
  assert.equal(indirect.AP,.5);
  assert([...indirect.sources].some(([o,q])=>o.ingredient==='Apple Cider'&&o.support&&q===.5));
  const paid=staminaRun({pieDaily:10,ciderPrice:5,ojPrice:1},{});
  assert.equal(paid.spending.find(a=>a.name==='Apple Cider').gold,.005);
  assert.equal(paid.spending.find(a=>a.name==='Orange Juice').gold,.01);
  assert.equal(paid.gold,.015);
  const creek=data.routes.find(r=>r[0]==='Whispering Creek');
  assert.equal(creek[3],4/15);
  for(const name of ['Apple','Orange','Lemon','Oak','Blue Gel']) {
    assert(Object.keys(creek[2]).some(k=>data.items[k][0]===name));
  }
  assert(full.creek.staminaUsed>0);
  assert(full.creek.staminaUsed<=full.creek.eaten*15+full.creek.drunk*100+.01);
  const scenario={...base,farm:{...farm,claimed:300,budget:5,bucks:15,bagPrice:2,bagYield:500,
    rs3:4000,rs5:5000,wishes:40,grab:100},levels:{Seal:10,'Blue Dragon':8,Fox:7},
    noJuice:['Canoe']};
  const alt=solveClimb(highs,data,scenario,60);
  checkUsage(data,scenario,alt);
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
  assert.deepEqual(climbDays,[60,90,120]);
  // Isolate the choice between silver upgrades and AP while keeping the
  // normal production graph. A 90-day override must leave other plans alone.
  const simple={...data,goals:{303:[[301,2400000]]},routes:[['Forest','AP',{303:1}]],rewards:[]};
  const user={...base,mastery:1,cap:0,drops:100,energy:{enabled:false},farm:{oak:100,hickory:0,treeCap:0},
    targets:{90:{oak:400,antlers:0}}};
  const original=JSON.stringify(user);
  const recommendations=climbDays.map(days=>recommendClimb(highs,simple,user,days));
  assert.equal(JSON.stringify(user),original);
  const [short,pinned,long]=recommendations;
  assert.equal(pinned.targets.oak,400);
  assert.equal(pinned.targets.antlers,0);
  assert(pinned.gold>0 && pinned.saved>0);
  for(const plan of [short,long]) {
    assert(plan.targets.oak>=Math.ceil(2400000/(24*plan.days)));
    assert(plan.targets.oak<=Math.ceil(2400000/(24*plan.days))+1);
    assert(plan.gold<.02 && plan.saved>0);
    assert.equal(plan.saved,plan.baseline.gold-plan.gold);
  }
  const constrained=recommendClimb(highs,simple,{...user,farm:{...user.farm,budget:.1}},60);
  assert(constrained.silver<=.1 && constrained.silver>.05);
  assert(constrained.gold>short.gold && constrained.gold<constrained.baseline.gold);
  assert(recommendClimb(highs,simple,{...user,farm:{...user.farm,budget:.001}},90).infeasible);
  const boosted={...user,farm:{...user.farm,...pen,oak:4000,oakBoost:4,budget:2.25075},targets:{90:{oak:8000}}};
  const mill=recommendClimb(highs,simple,boosted,90);
  assert.equal(mill.silver,2.25075);
  assert.equal(mill.lines.find(l=>l.key==='oak').daily,8000*24);
  assert.equal(mill.lines.find(l=>l.key==='antlers').daily,70000);
  assert(recommendClimb(highs,simple,{...boosted,farm:{...boosted.farm,budget:2.25}},90).infeasible);
  const limited=recommendClimb(highs,simple,{...user,farm:{...user.farm,oakBoost:4,budget:.1}},60);
  assert(limited.silver<=.1&&limited.targets.oak%4===0&&limited.targets.oak>constrained.targets.oak);
  const auto=recommendClimb(highs,data,{...base,farm:{antlerCap:10000,treeCap:500}},120);
  assert(auto.targets.antlers<=10000 && auto.targets.trees<=500);
  assert(auto.gold<=auto.baseline.gold+.02);
  assert.equal(auto.targets.wire,Math.floor(auto.targets.steel/3));
  assert(auto.lines.every(l=>l.daily>=0&&l.silver>=0));
  const fixed=solveClimb(highs,data,{...base,goldFirst:true,farm:{...auto.targets,budget:0}},120);
  assert(fixed.gold<=auto.gold+.02,'Recommended totals must support the modeled plan');
  console.log('T350 thresholds, shared supply, limits, balances, gold savings and production targets passed');
})();
