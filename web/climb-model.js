// Daily reset production plus noon artifact bonuses. Keep ingredient units
// separate from finished consumables, which have their own balance rows.
function farmOutput(s) {
  const f=s.farm||{}, saw=24+1.2*(f.hickory||0);
  function fruit(trees) {
    const reset=Math.floor((trees||0)*(1+(f.forester||0)/100));
    return reset+Math.floor(reset*(f.shaker||0)/100);
  }
  const antlers=f.antlers||0;
  const daily={Lemon:fruit(f.trees),Apple:fruit(f.appleTrees),Orange:fruit(f.orangeTrees),
    Antler:antlers+Math.floor(antlers*(f.raptor||0)/100),
    Wood:saw*(f.wood||0),Board:saw*(f.board||0),Oak:saw*(f.oak||0),
    Steel:24*(f.steel??3*(f.wire||0)),'Steel Wire':24*(f.wire||0),Straw:144*(f.straw||0),
    Stone:144*(f.stone||0),'Arnold Palmer':f.apDay||0,'Large Net':f.lnDay||0};
  const yieldRate=s.craft;
  const netWood=6*daily.Antler/yieldRate**2;
  return {daily,saw,ap:daily.Lemon*yieldRate**2/120,ln:daily.Antler*yieldRate**2/25,
    netWood,netStraw:2*netWood,netLimited:Math.min(daily.Antler,daily.Wood*yieldRate**2/6,
      daily.Straw*yieldRate**2/12)*yieldRate**2/25};
}
const energyDefaults={enabled:true,cinnamon:true,neigh:false,wanderer:33,
  stamina:0,perDay:0,taps:0,ee:1,ciderPrice:12.5,ojPrice:5};

function explorationYields(energy,ee,baseRate) {
  const rolls=Math.round((1000+10*ee)*(energy.cinnamon?1.25:1));
  const cost=1-energy.wanderer/100;
  return {rolls,ciderDrops:rolls*.4,ciderCost:rolls*cost*(energy.neigh?.8:1),
    tapDrops:ee*baseRate,tapCost:ee*cost};
}

// Each fruit is a physical item. Eating an apple, crafting Cider and crafting
// OJ compete for the same drops as every other recipe in the climb.
function addExploration(data,s,days,variable,row) {
  const ids=Object.fromEntries(Object.entries(data.items).map(([k,[name]])=>[name,k]));
  const e={...energyDefaults,...s.energy};
  const enabled=e.enabled && ids['Apple Cider'] && ids['Orange Juice'];
  if(enabled) {
    row('stamina',-(e.stamina+e.perDay*days));
    if(e.taps) row('taps',-e.taps*days);
    if(e.ciders!=null) row('ciders',-e.ciders*days);
    variable('Eat','Apple',0,null,{[ids.Apple]:-1,stamina:15});
    variable('Drink','Orange Juice',0,null,{[ids['Orange Juice']]:-1,stamina:100});
    if(e.ojPrice) variable('Purchase','Orange Juice',e.ojPrice/1000,null,{[ids['Orange Juice']]:1});
    if(e.ciderPrice) variable('Purchase','Apple Cider',e.ciderPrice/1000,null,{[ids['Apple Cider']]:1});
  }
  const gathered=new Set();
  for (const [name,kind,rates,baseRate] of data.routes) {
    if (s.disabled?.[name+' '+kind]) continue;
    function route(method,count,flows) {
      for (const [k,rate] of Object.entries(rates)) {
        gathered.add(k);
        flows[k]=rate*count;
      }
      variable(method,name,0.0000001,null,flows,true);
    }
    route(kind,kind==='AP'?s.drops:s.catches,{[kind]:-1});
    // Swamp has no standard drop rate in the catalog.
    if(!enabled || kind!=='AP' || !baseRate) continue;
    const y=explorationYields(e,s.effectiveness?.[name]??e.ee,baseRate);
    if(e.ciders!==0) route('Cider',y.ciderDrops,{[ids['Apple Cider']]:-1,
      stamina:-y.ciderCost,...(e.ciders!=null?{ciders:-1}:{})});
    if(e.taps) route('Tap',y.tapDrops,{stamina:-y.tapCost,taps:-1});
  }
  return gathered;
}

function creekReport(data,s,actions) {
  const creek=actions.filter(a=>a.name==='Whispering Creek');
  const total=(list,fn)=>list.reduce((n,a)=>n+a.q*fn(a),0);
  const use=(kind,name)=>total(actions,a=>a.kind===kind&&a.name===name?1:0);
  const route=kind=>use(kind,'Whispering Creek');
  const fruit={};
  for(const [id,[name]] of Object.entries(data.items)) {
    if(['Apple','Orange','Lemon'].includes(name)) fruit[name]=total(creek,a=>a.flows[id]||0);
  }
  const spend=a=>Math.max(0,-(a.flows.stamina||0));
  return {ap:route('AP'),cider:route('Cider'),taps:route('Tap'),fruit,
    potentialAP:(fruit.Lemon||0)*s.craft**2/120,
    creekCost:total(creek,spend),staminaUsed:total(actions,spend),
    eaten:use('Eat','Apple'),drunk:use('Drink','Orange Juice'),
    apMade:use('Craft','Arnold Palmer')*s.craft,apBought:use('Purchase','AP')};
}

function petYield(level,hours=24) {
  return level*hours/(level>=6?12:level>=3?8:4);
}
function addFarm(data,s,days,variable,row,rows,integers) {
  const f=s.farm||{}, {daily,saw}=farmOutput(s);
  const ids=Object.fromEntries(Object.entries(data.items).map(([k,[name]])=>[name,k]));
  if(!ids.Oak) return;
  for(const [name,n] of Object.entries(daily)) {
    if(n) variable('Farm',name,0,n*days,{[ids[name]]:1},true);
  }
  for(const [floor,k,q] of data.rewards||[]) {
    if(floor>(f.claimed||300)) variable('Tower','T'+floor,0,q,{[k]:1},true);
  }
  for(const [tier,names] of Object.entries(data.pets)) {
    const [pet,unlock]=tier.split(/ L(?=\d+$)/);
    const level=s.levels?.[pet]||0, key='points'+pet;
    const rate=level>=Number(unlock)?petYield(level,24*days+(s.treats?.[pet]||0)):0;
    if(level>6&&!rows.has(key)) row(key,6-level);
    for(const name of names) {
      const override=s.pets?.[tier+'|'+name];
      const supply=override==null?rate:override*days;
      if(supply) variable('Pet',tier+' · '+name,0,supply,{[ids[name]]:1},true);
      if(level>6 && rate && override==null) {
        const id=variable('Points',pet,.0001,level-6,{[key]:-1,[ids[name]]:rate},true);
        integers.push(id);
      }
    }
  }
  const bags=Math.floor((f.bucks||0)/(f.bagPrice||Infinity));
  if(bags && f.bagYield) {
    const v=variable('Borgen',"Bag of Re'taw",f.bagPrice*(f.buckGold||0)+.0001,bags,
      {[ids["Re'taw"]]:f.bagYield},true);
    integers.push(v);
  }
  if(f.frozen) variable('Open','Frozen Chest 01',0,f.frozen,{[ids["Re'taw"]]:10},true);
  if(f.grab) variable('Open','Grab Bag 04',0,f.grab,{[ids['Runestone 04']]:f.grabYield||1},true);
  if(f.presents) variable('Open','Bag of Presents 01',0,f.presents,{[ids['Runestone 04']]:1},true);
  if(f.wishes) {
    row('wish',-f.wishes*days);
    if(f.spoons) variable('Wish','Spoon',0,f.spoons,{wish:-1,[ids.Canoe]:1/3},true);
    for(const [key,name,rate] of [['rs3','Runestone 03',1/3],['rs5','Runestone 05',1/4]]) {
      if(f[key]) variable('Wish',name,0,f[key],{wish:-1,[ids['Runestone 04']]:rate},true);
    }
  }
  if(!f.budget) return;
  // Each block costs the sum of an arithmetic progression in billions.
  // Increasing marginal costs make earlier blocks dominate later blocks.
  row('silver',-f.budget*1000);
  const lines=[
    ['Oak',f.oak,1500000,50,{Oak:saw}],
    ['Wood',f.wood,1000,500,{Wood:saw}],
    ['Board',f.board,1500,500,{Board:saw}],
    ['Straw',f.straw,10000,100,{Straw:144}],
    ['Steel',Math.max(f.steel||0,3*(f.wire||0)),300000,150,{Steel:24,'Steel Wire':8}]
  ];
  for (const [name,start,slope,step,outputs] of lines) {
    let used=0,previous;
    for(let i=0;i<100;i++) {
      const size=step*(i<20?1:i<40?5:i<60?20:100);
      const cost=slope*size*((start||0)+used+(size+1)/2)/1e9;
      if(cost>1000*f.budget) break;
      const flows={silver:-cost};
      for(const [n,rate] of Object.entries(outputs)) flows[ids[n]]=rate*days*size;
      const id=variable('Upgrade',name,cost*.00001,1,flows,true);
      if(previous) rows.set('block'+id,{min:0,terms:[[1,previous],[-1,id]]});
      previous=id;
      integers.push(id);
      used+=size;
    }
  }
}
function oakLedger(data,s,plan,name='Oak') {
  const id=Object.keys(data.items).find(k=>data.items[k][0]===name);
  const log=[];
  for(const a of plan.actions) if(a.flows[id]) log.push([a.kind+' · '+a.name,a.flows[id]*a.q]);
  if(s.stock[name]) log.push(['Starting stock',s.stock[name]]);
  return log;
}
// Physical supply and gross mastery have separate rows in the same model.
function juiceThreshold(target, count) {
  while (count-- > 0) target = Math.ceil((10 * target - 5) / 11);
  return target;
}

function climbGoals(data, state) {
  return Object.entries(data.goals).map(([id, levels]) => {
    const name = data.items[id][0], current = state.progress[name] ?? 0;
    const target = Math.max(...levels.map(l => l[1]));
    return {id, name, current, levels, target, gap:Math.max(0,target-current)};
  }).sort((a,b) => a.levels[0][0]-b.levels[0][0]);
}

function solveClimb(highs, data, s, days) {
  const goals = climbGoals(data,s), vars = [], rows = new Map(), integers = [];
  function row(key, min) {
    rows.set(key, {min,terms:[]});
  }
  function variable(kind, name, cost, cap, flows={}, earns=false) {
    const id = 'x'+vars.length;
    vars.push({id,kind,name,cost,cap,flows});
    for (const [k,v] of Object.entries(flows)) {
      rows.get(k).terms.push([v,id]);
      if (earns && v>0 && rows.has('m'+k)) rows.get('m'+k).terms.push([v*s.mastery,id]);
    }
    return id;
  }
  for (const [k,[name]] of Object.entries(data.items)) row(k,-(s.stock[name]||0));
  for (const g of goals) if (g.gap) row('m'+g.id,g.gap);
  row('AP',-s.ownedAP);
  row('LN',-s.ownedLN);
  row('PJ',-s.ownedPJ);
  addFarm(data,s,days,variable,row,rows,integers);
  for(const [k,[name]] of Object.entries(data.items)) {
    const unit={'Arnold Palmer':'AP','Large Net':'LN'}[name];
    if(unit) variable('Use',name,0,null,{[k]:-1,[unit]:1});
  }
  variable('Purchase','AP',s.ap/1000,null,{AP:1});
  variable('Purchase','LN',s.ln/1000,null,{LN:1});
  variable('Purchase','PJ',s.pj,null,{PJ:1});
  const gathered=addExploration(data,s,days,variable,row);
  for (const [k,[name,recipe,type]] of Object.entries(data.items)) {
    if (s.daily[name]) variable('Passive',name,0,s.daily[name]*days,{[k]:1},true);
    if (s.prices[name]) variable('Trade',name,s.tu/s.mailbox,null,{[k]:1,AP:-s.prices[name]/1000});
    if (Object.keys(recipe).length) {
      const flows = {[k]:s.craft};
      for (const [i,n] of Object.entries(recipe)) flows[i]=-n;
      variable('Craft',name,0.000000001,null,flows,true);
    } else if (!gathered.has(k) && !['Apple','Orange','Lemon','Antler'].includes(name)) {
      const limit=s.limits?.[name];
      variable(type==='crop'?'Grow':'Other',name,(s.values[name]||0)/1000+0.00000001,
        limit==null?null:limit*days,{[k]:1},true);
    }
  }
  // For diminishing savings the upper envelope of the linear segments is
  // exact at every integer PJ count. Fall back to ordered steps for rounding ties.
  for (const g of goals) {
    let remaining=g.gap;
    const savings=[];
    g.steps=[];
    const cap=s.noJuice?.includes(g.name)?0:Math.min(s.cap,s.itemCaps?.[g.name]??s.cap);
    for (let i=1;i<=cap && remaining>0;i++) {
      const next=Math.max(0,juiceThreshold(g.target,i)-g.current);
      if (next===remaining) break;
      savings.push(remaining-next);
      remaining=next;
    }
    if (!savings.length) continue;
    const key='m'+g.id, mastery=rows.get(key);
    if (savings.every((v,i)=>!i||v<=savings[i-1])) {
      const id=variable('Juice',g.name,0.00001,savings.length,{PJ:-1});
      g.steps.push(id);
      rows.delete(key);
      let gap=g.gap;
      savings.forEach((v,i)=>{
        rows.set(key+'_'+i,{terms:[...mastery.terms,[v,id]],min:gap+i*v});
        gap-=v;
      });
    } else {
      for (const v of savings) {
        const id=variable('Juice',g.name,0.00001,1,{PJ:-1});
        mastery.terms.push([v,id]);
        const last=g.steps.at(-1);
        if (last) rows.set(id,{terms:[[1,last],[-1,id]],min:0});
        g.steps.push(id);
      }
    }
    integers.push(...g.steps);
  }
  function expr(terms) {
    return terms.map(([v,id])=>(v<0?'- ':'+ ')+Math.abs(v)+' '+id).join(' ');
  }
  const lines=['Minimize','obj: '+expr(vars.filter(v=>v.cost).map(v=>[v.cost,v.id])),'Subject To'];
  for (const {terms,min} of rows.values()) {
    if (terms.some(([v])=>v<0)||min>0) lines.push('r'+lines.length+': '+expr(terms)+' >= '+min);
  }
  lines.push('Bounds');
  for (const v of vars) if (v.cap!=null) lines.push('0 <= '+v.id+' <= '+v.cap);
  if (integers.length) lines.push('Generals',integers.join(' '));
  lines.push('End');
  const result=highs.solve(lines.join('\n'),{output_flag:false,mip_rel_gap:0.0001,time_limit:12});
  if (result.Status==='Infeasible') return {days,infeasible:true};
  if (result.Status!=='Optimal') throw Error(result.Status+' — try a lower PJ limit.');
  const amount=id=>result.Columns[id]?.Primal||0;
  for (const g of goals) {
    g.pj=Math.round(g.steps.reduce((n,id)=>n+amount(id),0));
    g.before=juiceThreshold(g.target,g.pj);
    g.work=Math.max(0,g.before-g.current);
    delete g.steps;
  }
  const actions=vars.map(v=>({...v,q:amount(v.id)})).filter(v=>v.q>1e-6 && v.kind!=='Juice');
  const sum=(kind,fn)=>actions.filter(a=>a.kind===kind).reduce((n,a)=>n+fn(a),0);
  const gold=sum('Purchase',a=>a.cost*a.q);
  const handling=sum('Trade',a=>a.q/s.mailbox);
  const other=['Grow','Other'].reduce((n,k)=>n+sum(k,a=>a.q*(s.values[a.name]||0)/1000),0);
  const upgrades={};
  for(const a of actions.filter(a=>a.kind==='Upgrade')) {
    const key=Object.keys(a.flows).find(k=>data.items[k]?.[0]===a.name);
    const hours=['Wood','Board','Oak'].includes(a.name)?farmOutput(s).saw:a.name==='Straw'?144:24;
    upgrades[a.name]=(upgrades[a.name]||0)+Math.round(a.q*a.flows[key]/days/hours);
  }
  const silver=sum('Upgrade',a=>-a.flows.silver*a.q)/1000;
  const bucks=sum('Borgen',a=>a.q*s.farm.bagPrice);
  const score=gold+handling*s.tu+other+bucks*(s.farm?.buckGold||0);
  const creek=creekReport(data,s,actions);
  return {days,goals,actions,gold,handling,other,score,upgrades,silver,bucks,creek,
    cider:sum('Cider',a=>a.q),taps:sum('Tap',a=>a.q),ap:sum('AP',a=>a.q),ln:sum('LN',a=>a.q),
    trade:sum('Trade',a=>-a.flows.AP*a.q),pj:goals.reduce((n,g)=>n+g.pj,0)};
}
if (typeof module!=='undefined') module.exports={juiceThreshold,climbGoals,solveClimb,farmOutput,oakLedger,petYield,energyDefaults,explorationYields};
