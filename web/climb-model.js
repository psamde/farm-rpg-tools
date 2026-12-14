// The noon bonus is calculated on gross production, before either inventory cap.
function antlerCollections(f) {
  const raw=f.antlers||0,cap=f.antlerCap??Infinity;
  const reset=Math.min(raw,cap),noon=Math.min(Math.floor(raw*(f.raptor||0)/100),cap);
  return {reset,noon,total:reset+noon};
}
// Daily reset production plus noon artifact bonuses. Keep ingredient units
// separate from finished consumables, which have their own balance rows.
function farmOutput(s) {
  const f=s.farm||{}, saw=24+1.2*(f.hickory||0);
  function fruit(trees) {
    const reset=Math.floor((trees||0)*(100+(f.forester||0))/100);
    return reset+Math.floor(reset*(f.shaker||0)/100);
  }
  const daily={Lemon:fruit(f.trees),Apple:fruit(f.appleTrees),Orange:fruit(f.orangeTrees),
    Antler:antlerCollections(f).total,
    Wood:saw*(f.wood||0),Board:saw*(f.board||0),Oak:saw*(f.oak||0),
    Steel:24*(f.steel??3*(f.wire||0)),'Steel Wire':24*(f.wire||0),Straw:144*(f.straw||0),
    Stone:144*(f.stone||0),Sandstone:144*(f.stone||0),'Arnold Palmer':f.apDay||0,'Large Net':f.lnDay||0};
  const yieldRate=s.craft;
  const netWood=6*daily.Antler/yieldRate**2;
  return {daily,saw,ap:daily.Lemon*yieldRate**2/120,ln:daily.Antler*yieldRate**2/25,
    netWood,netStraw:2*netWood,netLimited:Math.min(daily.Antler,daily.Wood*yieldRate**2/6,
      daily.Straw*yieldRate**2/12)*yieldRate**2/25};
}
const energyDefaults={enabled:true,cinnamon:true,neigh:false,wanderer:33,
  stamina:0,perDay:0,pieDaily:0,taps:0,ee:1,ciderPrice:12.5,ojPrice:5};

function explorationYields(energy,ee,baseRate) {
  const rolls=Math.round((1000+10*ee)*(energy.cinnamon?1.25:1));
  const cost=1-energy.wanderer/100;
  return {rolls,ciderDrops:rolls*.4,ciderCost:rolls*cost*(energy.neigh?.8:1),
    tapDrops:ee*baseRate,tapCost:ee*cost};
}

// Gross capacity at the selected EE. Drinks and material costs are only
// allocated in the full solve, which can choose a different mix of zones.
function ciderCapacity(e,ee,stamina,drops) {
  const y=explorationYields(e,ee,.4);
  const ciders=Math.min(e.ciders??Infinity,stamina/y.ciderCost);
  return {ciders,rolls:ciders*y.rolls,drops:ciders*y.ciderDrops,ap:ciders*y.ciderDrops/drops};
}

function spendingReport(actions) {
  const names=new Set(['AP','LN','PJ','Apple Cider','Orange Juice']);
  for(const a of actions) if(a.kind==='Purchase') names.add(a.name);
  return [...names].map(name=>{
    const purchase=actions.find(a=>a.kind==='Purchase'&&a.name===name);
    const {q=0,cost=0}=purchase||{};
    return {name,q,gold:q*cost};
  });
}
const exploreMethods=['AP','Cider','Tap'];
const pricedElsewhere=['Large Net','Arnold Palmer','Apple Cider','Orange Juice'];
function marketRate(data,s,name) {
  if(name==='Glass Bottle'||(data.market&&pricedElsewhere.includes(name))||
     (data.market&&!data.market.mailable.includes(name))) return null;
  const quote=data.market?.quotes[name];
  const custom=s.prices?.[name]!=null||s.goldPrices?.[name]!=null;
  const unit=custom?(s.goldPrices?.[name]!=null?'gold':'AP'):quote?.[0]||'AP';
  const price=custom?(s.goldPrices?.[name]??s.prices[name]):quote?.[1];
  return {unit,price,custom,quote,limit:s.buyLimits?.[name]};
}

// Each fruit is a physical item. Eating an apple, crafting Cider and crafting
// OJ compete for the same drops as every other recipe in the climb.
function addExploration(data,s,days,variable,row) {
  const ids=Object.fromEntries(Object.entries(data.items).map(([k,[name]])=>[name,k]));
  const e={...energyDefaults,...s.energy};
  const enabled=e.enabled && ids['Apple Cider'] && ids['Orange Juice'];
  if(enabled) {
    row('stamina',-(e.stamina+(e.perDay+e.pieDaily)*days));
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
        if(data.items[k][0]==='Glass Bottle') continue;
        gathered.add(k);
        if(s.excluded?.[k+'|'+name+' '+kind]) continue;
        flows[k]=rate*count;
      }
      variable(method,name,0.0000001,null,flows,true);
    }
    route(kind,kind==='AP'?s.drops:s.catches,{[kind]:-1});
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
  const e={...energyDefaults,...s.energy};
  let rolls=0,drops=0;
  for(const a of actions) {
    if(a.kind!=='Cider'&&a.kind!=='Tap') continue;
    const ee=s.effectiveness?.[a.name]??e.ee;
    const y=explorationYields(e,ee,data.routes.find(r=>r[0]===a.name&&r[1]==='AP')[3]);
    rolls+=a.q*(a.kind==='Cider'?y.rolls:ee);
    drops+=a.q*(a.kind==='Cider'?y.ciderDrops:y.tapDrops);
  }
  return {ap:route('AP'),cider:route('Cider'),taps:route('Tap'),fruit,
    rolls,drops,apEquivalent:drops/s.drops,
    potentialAP:(fruit.Lemon||0)*s.craft**2/120,
    creekCost:total(creek,spend),staminaUsed:total(actions,spend),
    eaten:use('Eat','Apple'),drunk:use('Drink','Orange Juice'),
    apMade:use('Craft','Arnold Palmer')*s.craft,apBought:use('Purchase','AP')};
}

function petYield(level,hours=24) {
  return level*hours/(level>=6?12:level>=3?8:4);
}
// Starting rates are never overwritten by recommendations. Rate overrides
// are absolute totals for one horizon. Steelworks and Quarry have joint yields.
const climbDays=[60,90,120];
const productionLines=[
  ['oak','Oak','/ hr',1500000],['wood','Wood','/ hr',1000],['board','Board','/ hr',1500],
  ['steel','Steel','/ hr',300000],['straw','Straw','/ 10 min',10000],['stone','Stone','/ 10 min',15000],
  ['trees','Lemon','trees',1000],['appleTrees','Apple','trees',1000],['orangeTrees','Orange','trees',1000],
  ['antlers','Antler','gross / reset',0]
];
function upgradeBill(line,target) {
  const start=Math.ceil(line.start/line.boost);
  const extra=Math.max(0,Math.ceil(target/line.boost)-start);
  return line.slope*extra*(start+(extra+1)/2)/1e12;
}
function prepareFarm(s,days) {
  const current=s.farm||{}, pins=s.targets?.[days]||{};
  const auto=!!s.recommend;
  const farm={...current};
  const hickory=auto?(pins.hickory??current.hickory??24):(current.hickory||0);
  farm.hickory=hickory;
  const steel=current.steel??3*(current.wire||0);
  const wire=current.wire??Math.floor(steel/3);
  const lines=productionLines.map(([key,name,unit,slope])=>{
    const boost=key==='oak'?current.oakBoost||1:1;
    const existing=key==='steel'?steel:current[key]||0;
    const start=Math.ceil(existing/boost)*boost;
    const pinned=auto && pins[key]!=null;
    const target=pinned?Math.ceil(pins[key]/boost)*boost:start;
    farm[key]=target;
    const max=unit==='trees'?Math.max(start,current.treeCap??6000):
      key==='antlers'&&current.antlerCap!=null?Math.max(start,Math.ceil(current.antlerCap*100/(current.raptor||100))):Infinity;
    const step=key==='steel'?3:key==='antlers'?10:unit==='trees'?Math.min(max-start,100):boost;
    return {key,name,unit,slope,start,pinned,target,step,max,boost};
  });
  farm.wire=Math.max(0,wire+Math.floor((farm.steel-steel)/3));
  const fixed=lines.reduce((n,l)=>n+upgradeBill(l,l.target),0);
  const budget=current.budget??(auto?Infinity:0);
  const error=lines.some(l=>l.target>l.max)?'A fixed target exceeds the farm limits.':
    fixed>budget+1e-9?'Fixed targets cost more than the silver budget.':null;
  return {farm,lines,budget,fixed,error,auto,wire};
}

// Interpolate the cumulative silver curve with increasing marginal prices.
// A finite budget pays the conservative segment price. Free capacity above
// present production is never assigned to starting stock.
function addProduction(plan,days,ids,variable,row,rows,integers) {
  const {lines,farm,budget,fixed,auto}=plan;
  if(!budget&&!auto) return;
  const limited=Number.isFinite(budget);
  if(limited) row('silver',-Math.max(0,budget-fixed)*1000);
  const initial=farmOutput({farm,craft:1}).daily;
  for(const l of lines) {
    if(l.pinned || l.max<=l.start || (!budget&&l.slope)) continue;
    if(!auto && (l.unit==='trees'||l.key==='antlers')) continue;
    const {name,key,step,start,max,slope}=l;
    const isFruit=l.unit==='trees';
    const byCollection=key==='antlers'&&Number.isFinite(max);
    const inc={...farm,[key]:isFruit||byCollection?max:start+step};
    if(key==='steel') inc.wire++;
    const next=farmOutput({farm:inc,craft:1}).daily;
    const flows={};
    // Solve for usable output when reset and noon have distinct caps, then
    // recover the minimum gross rate that supplies the requested daily total.
    const byOutput=byCollection||(isFruit&&!limited);
    const count=byOutput?next[name]-initial[name]:Math.floor((max-start)/step);
    if(!count) continue;
    for(const n of Object.keys(initial)) {
      if(next[n]<=initial[n]) continue;
      const increase=isFruit?Math.floor((next[n]-initial[n])*step/(max-start)):next[n]-initial[n];
      flows[ids[n]]=(byOutput?1:increase)*days;
    }
    const v=variable('Upgrade',name,(byOutput?1:step)*0.00001,Number.isFinite(count)?count:null,flows,true);
    l.variable=v;
    if(byOutput) {
      l.initialOutput=initial[name];
      continue;
    }
    if(limited && slope) integers.push(v);
    if(!slope) continue;
    const keyRow='levels'+key;
    row(keyRow,0);
    rows.get(keyRow).terms.push([-1,v]);
    let from=0;
    for(let i=0;from<count;i++) {
      const to=Math.min(count,i===55?Infinity:from+Math.ceil(1.35**i));
      const size=to-from;
      const paidStep=step/l.boost;
      const price=slope*paidStep*(start/l.boost+from*paidStep+((Number.isFinite(size)?size:1)*paidStep+1)/2)/1e9;
      const seg=variable('Cost',name,price/1000,Number.isFinite(size)?size:null,
        limited?{silver:-price}:{});
      rows.get(keyRow).terms.push([1,seg]);
      from=to;
    }
  }
}

function farmTargets(plan,amount) {
  const {farm,lines,wire}=plan;
  const targets={...farm}, upgrades={};
  let silver=0;
  for(const l of lines) {
    if(l.initialOutput!=null) {
      let lo=l.start,hi=l.max;
      const need=l.initialOutput+amount(l.variable)-1e-7;
      while(lo<hi) {
        const mid=Math.floor((lo+hi)/2);
        const output=farmOutput({farm:{...farm,[l.key]:mid},craft:1});
        if(output.daily[l.name]>=need) hi=mid;
        else lo=mid+1;
      }
      l.target=lo;
    } else if(l.variable) l.target=l.start+Math.ceil(amount(l.variable)-1e-7)*l.step;
    targets[l.key]=l.target;
    l.silver=upgradeBill(l,l.target);
    silver+=l.silver;
    if(l.target>l.start) upgrades[l.name]=l.target-l.start;
  }
  targets.wire=Math.max(0,wire+Math.floor((targets.steel-lines.find(l=>l.key==='steel').start)/3));
  const output=farmOutput({farm:targets,craft:1}).daily;
  for(const l of lines) l.daily=output[l.name];
  return {targets,lines,upgrades,silver};
}
function recommendClimb(highs,data,state,days,baseline) {
  const base=baseline??solveClimb(highs,data,{...state,goldFirst:true,recommend:false,
    farm:{...state.farm,budget:0}},days);
  const plan=solveClimb(highs,data,{...state,goldFirst:true,recommend:true},days);
  plan.baseline=base;
  if(!base.infeasible&&!plan.infeasible) plan.saved=base.gold-plan.gold;
  return plan;
}
function addFarm(data,s,days,variable,row,rows,integers,plan) {
  const f=s.farm||{}, {daily}=farmOutput(s);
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
      if(name==='Glass Bottle') continue;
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
  addProduction(plan,days,ids,variable,row,rows,integers);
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

// Attribute the selected plan's actual AP and LN debits. Mastery and physical
// demand overlap, so a unit that earns mastery can also enter a recipe.
function masteryUsage(data,s,plan) {
  const rows=new Map(plan.goals.map(g=>[g.id,{AP:0,LN:0,sources:new Map()}]));
  const items=new Map();
  function item(id) {
    if(!items.has(id)) items.set(id,{id,stock:s.stock[data.items[id]?.[0]]||0,free:0,earned:0,
      output:0,used:0,customers:[],work:0});
    return items.get(id);
  }
  for(const g of plan.goals) item(g.id).work=Math.max(0,g.work-(g.tasteBonus||0))/s.mastery;
  const nodes=[];
  for(const a of plan.actions) {
    const trace=['AP','LN','Trade','Craft','Cider','Tap','Eat','Drink','Use'].includes(a.kind);
    const node={a,outputs:[],shares:[]};
    if(trace) nodes.push(node);
    for(const [id,v] of Object.entries(a.flows)) {
      if(!data.items[id]&&!['AP','LN','stamina'].includes(id)) continue;
      const m=item(id),q=v*a.q;
      if(q>0) {
        if(trace) node.outputs.push(m);
        if(trace&&a.kind!=='Trade') m.output+=q;
        else {
          m.free+=q;
          if(a.earns) m.earned+=q;
        }
      } else if(q<0&&trace) {
        m.used-=q;
        m.customers.push([node,-q]);
      }
    }
  }
  for(const m of items.values()) {
    const own=Math.max(0,m.work-m.earned);
    const reserved=m.customers.find(([n])=>n.a.kind==='Craft'&&n.a.name==='Glass Bottle')?.[1]||0;
    const need=Math.max(own,reserved,m.used-m.stock-m.free);
    m.coverage=m.output?Math.min(1,need/m.output):0;
    m.direct=need>0?own/need:0;
  }
  // Share each stretch of a run among the drops still needed. If one item
  // needs 100% of a route and another needs 20%, they split the first 20%
  // and the first item alone gets the remaining 80%.
  for(const node of nodes) {
    const {outputs,a}=node;
    outputs.sort((x,y)=>x.coverage-y.coverage);
    const end=outputs.at(-1)?.coverage||0;
    let prev=0,share=0;
    outputs.forEach((m,i)=>{
      share+=(m.coverage-prev)/(outputs.length-i);
      prev=m.coverage;
      const fraction=outputs.length===1?1:end?share/end:0;
      if(!fraction) return;
      node.shares.push({m,fraction,direct:a.kind==='Trade'?0:m.direct});
    });
  }
  // Only explored Stone and Glass Orbs can flow to bottle crafting.
  for(const m of items.values()) {
    const bottle=m.customers.find(([n])=>n.a.kind==='Craft'&&n.a.name==='Glass Bottle');
    if(!bottle) continue;
    const others=m.customers.filter(c=>c!==bottle);
    const explored=nodes.filter(n=>exploreMethods.includes(n.a.kind)&&n.outputs.includes(m));
    const qty=explored.reduce((sum,n)=>sum+n.a.q*n.a.flows[m.id],0);
    const reserved=Math.min(1,bottle[1]/qty);
    for(const n of nodes) for(const part of n.shares) if(part.m===m) {
      const share=explored.includes(n)?reserved:0;
      const rest=m.used-bottle[1];
      part.m={...m,used:1,customers:[[bottle[0],share],...others.map(([c,q])=>[c,rest>0?q/rest*(1-share):0])]};
    }
  }
  const unassigned={AP:0,LN:0};
  for(const source of nodes) {
    const {a}=source,unit=a.kind==='LN'?'LN':'AP';
    const debit=-a.flows[unit]*a.q;
    if(!(debit>0)) continue;
    // Follow actual recipe inputs, including supplies spent on drinks and
    // nets. Iterate to handle fruit that funds more exploration in the Creek.
    let left=debit;
    for(const start of source.shares) {
      const origin={unit,kind:a.kind,name:a.name,ingredient:data.items[start.m.id][0]};
      const support={...origin,support:true};
      let pending=new Map([[start,[debit*start.fraction,0]]]);
      for(let i=0;i<200&&pending.size;i++) {
        const next=new Map();
        for(const [{m,direct},[recipe,supplies]] of pending) {
          if(direct) {
            const row=rows.get(m.id),amount=(recipe+supplies)*direct;
            row[unit]+=amount;
            if(recipe) row.sources.set(origin,(row.sources.get(origin)||0)+recipe*direct);
            if(supplies) row.sources.set(support,(row.sources.get(support)||0)+supplies*direct);
            left-=amount;
          }
          if(direct<1) for(const [customer,used] of m.customers) {
            for(const share of customer.shares) {
              const scale=(1-direct)*used/m.used*share.fraction;
              if((recipe+supplies)*scale<=1e-11) continue;
              // Once an ingredient funds a drink or net, keep that part
              // separate even when its resulting drops enter another recipe.
              const pair=next.get(share)||[0,0];
              pair[customer.a.kind==='Craft'?0:1]+=recipe*scale;
              pair[1]+=supplies*scale;
              next.set(share,pair);
            }
          }
        }
        pending=next;
      }
    }
    if(left>1e-6) unassigned[unit]+=left;
  }
  return {rows,unassigned};
}

// Build one inventory ledger for the entire timeline. Credit each mastery
// once, then allocate stock, trades and surplus outputs to their consumers.
function sourceLedger(data,s,plan) {
  const book=new Map(Object.entries(data.items).map(([id,[name]])=>[id,{
    name,used:0,reserve:0,stock:s.stock[name]||0,outputs:[],earned:[],supply:[],bottles:[]
  }]));
  for(const a of plan.actions) for(const [id,v] of Object.entries(a.flows)) {
    const m=book.get(id);
    if(!m) continue;
    if(v>0) m.outputs.push({a,n:a.q*v});
    else {
      m.used-=a.q*v;
      if(a.kind==='Craft'&&a.name==='Glass Bottle') m.reserve-=a.q*v;
    }
  }
  function draw(pool,wanted,result) {
    const available=pool.reduce((n,r)=>n+r.n,0);
    if(available<=0||wanted<=1e-7) return wanted;
    const share=Math.min(1,wanted/available);
    for(const r of pool) {
      const n=r.n*share;
      if(n>1e-7) result.push({a:r.a,n});
      r.n-=n;
    }
    return Math.max(0,wanted-available);
  }
  for(const g of plan.goals) {
    const m=book.get(g.id);
    const earning=m.outputs.filter(r=>r.a.earns);
    let remaining=draw(earning.filter(r=>!exploreMethods.includes(r.a.kind)&&!['LN','Craft'].includes(r.a.kind)),
      Math.max(0,g.work-(g.tasteBonus||0))/s.mastery,m.earned);
    draw(earning,remaining,m.earned);
    const earned=m.earned.reduce((n,r)=>n+r.n,0);
    if(earned) m.outputs.push({a:{kind:'Mastery',name:m.name},n:earned});
  }
  for(const m of book.values()) {
    if(m.reserve) draw(m.outputs.filter(r=>exploreMethods.includes(r.a.kind)),m.reserve,m.bottles);
    let need=m.used-m.reserve;
    need=draw(m.outputs.filter(r=>['Trade','Purchase','Craft'].includes(r.a.kind)),need,m.supply);
    if(m.stock) need=draw([{a:{kind:'Stock',name:m.name},n:m.stock}],need,m.supply);
    draw(m.outputs,need,m.supply);
  }
  return book;
}

function masteryRecipe(data,s,book,goal) {
  const rows=new Map();
  function visit(id,qty,from,depth) {
    const [name,recipe]=data.items[id],m=book?.get(id);
    if(!rows.has(id)) rows.set(id,{id,name,depth,parents:new Set(),sources:new Map(),qty:0,crafts:0});
    const row=rows.get(id);
    row.depth=Math.min(row.depth,depth);
    if(from) row.parents.add(from);
    const bottle=from==='Glass Bottle';
    const pool=!m?[]:!depth?m.earned:bottle?m.bottles:m.supply;
    const total=pool.reduce((n,r)=>n+r.n,0);
    if(!depth) qty=total;
    row.qty+=qty;
    let crafts=0;
    if(total&&qty) for(const {a,n} of pool) {
      const q=qty*n/total;
      row.sources.set(a,(row.sources.get(a)||0)+q);
      if(a.kind==='Craft') crafts+=q/a.flows[id];
    }
    row.crafts+=crafts;
    for(const [child,count] of Object.entries(recipe)) visit(child,crafts*count,name,depth+1);
  }
  visit(goal.id,0,null,0);
  return [...rows.values()].sort((a,b)=>a.depth-b.depth);
}

function solveClimb(highs, data, s, days) {
  const goals = climbGoals(data,s), vars = [], rows = new Map(), integers = [];
  function row(key, min) {
    rows.set(key, {min,terms:[]});
  }
  function variable(kind, name, cost, cap, flows={}, earns=false) {
    const id = 'x'+vars.length;
    vars.push({id,kind,name,cost,cap,flows,earns});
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
  const plant=prepareFarm(s,days);
  if(plant.error) return {days,infeasible:true,error:plant.error};
  addFarm(data,{...s,farm:plant.farm},days,variable,row,rows,integers,plant);
  for(const [k,[name]] of Object.entries(data.items)) {
    const unit={'Arnold Palmer':'AP','Large Net':'LN'}[name];
    if(unit) variable('Use',name,0,null,{[k]:-1,[unit]:1});
  }
  variable('Purchase','AP',s.ap/1000,null,{AP:1});
  variable('Purchase','LN',s.ln/1000,null,{LN:1});
  variable('Purchase','PJ',s.pj,null,{PJ:1});
  const gathered=addExploration(data,s,days,variable,row);
  for (const [k,[name,recipe,type]] of Object.entries(data.items)) {
    if (s.daily[name]&&name!=='Glass Bottle') variable('Passive',name,0,s.daily[name]*days,{[k]:1},true);
    const offer=marketRate(data,s,name);
    if(offer?.price&&offer.limit!==0) {
      if(offer.unit==='gold') variable('Purchase',name,offer.price/1000,offer.limit??null,{[k]:1});
      else variable('Trade',name,s.tu/s.mailbox,offer.limit??null,{[k]:1,AP:-offer.price/1000});
    }
    if (Object.keys(recipe).length) {
      const kitchen=type==='meal';
      const flows = {[k]:kitchen?1:s.craft};
      for (const [i,n] of Object.entries(recipe)) flows[i]=-n;
      const cap=kitchen&&s.limits?.[name]!=null?s.limits[name]*days:null;
      const v=variable('Craft',name,0.000000001,cap,flows,true);
      if(name==='Mushroom Stew'&&rows.has('m'+k)) {
        const bonus=7*(s.farm?.stewTastes??5);
        if(bonus) rows.get('m'+k).terms.push([bonus,v]);
      }
    } else if (!gathered.has(k) && !['Apple','Orange','Lemon','Antler','Glass Bottle'].includes(name)) {
      const limit=s.limits?.[name];
      variable(type==='crop'?'Grow':'Other',name,(s.values[name]||0)/1000+0.00000001,
        limit==null?null:limit*days,{[k]:1},true);
    }
  }
  // Reserve actual explored inputs for every newly crafted bottle. The
  // ordinary balance still consumes them, so they cannot fund a second craft.
  const bottle=vars.find(v=>v.kind==='Craft'&&v.name==='Glass Bottle');
  if(bottle) for(const [id,n] of Object.entries(bottle.flows)) if(n<0) {
    const terms=vars.filter(v=>exploreMethods.includes(v.kind)&&v.flows[id]>0)
      .map(v=>[v.flows[id],v.id]);
    rows.set('bottle'+id,{min:0,terms:[...terms,[n,bottle.id]]});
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
  const purchase=expr(vars.filter(v=>v.kind==='Purchase').map(v=>[v.cost,v.id]));
  const secondary=expr(vars.filter(v=>v.cost&&v.kind!=='Purchase').map(v=>[v.cost,v.id]));
  const lines=['Minimize','obj: '+(s.goldFirst?purchase:purchase+' '+secondary),'Subject To'];
  for (const {terms,min} of rows.values()) {
    if (terms.some(([v])=>v<0)||min>0) lines.push('r'+lines.length+': '+expr(terms)+' >= '+min);
  }
  lines.push('Bounds');
  for (const v of vars) if (v.cap!=null) lines.push('0 <= '+v.id+' <= '+v.cap);
  if (integers.length) lines.push('Generals',integers.join(' '));
  lines.push('End');
  const run=gap=>highs.solve(lines.join('\n'),{output_flag:false,mip_rel_gap:gap,time_limit:12});
  let result=run(s.goldFirst?0.0000001:0.0001);
  if (result.Status==='Infeasible') return {days,infeasible:true};
  if (result.Status!=='Optimal') throw Error(result.Status+' — try a lower PJ limit.');
  const amount=id=>result.Columns[id]?.Primal||0;
  if(s.goldFirst && s.recommend) {
    // Break ties on silver, manual work and trade effort only after minimizing
    // purchases. A hundredth of a gold allows for solver precision.
    const best=vars.filter(v=>v.kind==='Purchase').reduce((n,v)=>n+v.cost*amount(v.id),0);
    lines[1]='obj: '+secondary;
    lines.splice(3,0,'cash: '+purchase+' <= '+Math.min(Math.ceil(best),best+.01));
    const refined=run(.0001);
    if(refined.Status==='Optimal') result=refined;
  }
  for (const g of goals) {
    g.pj=Math.round(g.steps.reduce((n,id)=>n+amount(id),0));
    g.before=juiceThreshold(g.target,g.pj);
    g.work=Math.max(0,g.before-g.current);
    delete g.steps;
  }
  const actions=vars.map(v=>({...v,q:amount(v.id)})).filter(v=>v.q>1e-6 && !['Juice','Cost'].includes(v.kind));
  const sum=(kind,fn)=>actions.filter(a=>a.kind===kind).reduce((n,a)=>n+fn(a),0);
  const stew=goals.find(g=>g.name==='Mushroom Stew');
  if(stew) stew.tasteBonus=sum('Craft',a=>a.name===stew.name?a.q*7*(s.farm?.stewTastes??5):0);
  const spending=spendingReport(actions);
  const gold=spending.reduce((n,a)=>n+a.gold,0);
  const handling=sum('Trade',a=>a.q/s.mailbox);
  const other=['Grow','Other'].reduce((n,k)=>n+sum(k,a=>a.q*(s.values[a.name]||0)/1000),0);
  const production=farmTargets(plant,amount);
  const bucks=sum('Borgen',a=>a.q*s.farm.bagPrice);
  const score=gold+handling*s.tu+other+bucks*(s.farm?.buckGold||0);
  const creek=creekReport(data,s,actions);
  return {days,goals,actions,gold,spending,handling,other,score,...production,bucks,creek,
    cider:sum('Cider',a=>a.q),taps:sum('Tap',a=>a.q),ap:sum('AP',a=>a.q),ln:sum('LN',a=>a.q),
    trade:sum('Trade',a=>-a.flows.AP*a.q),pj:goals.reduce((n,g)=>n+g.pj,0)};
}
if (typeof module!=='undefined') module.exports={climbDays,recommendClimb,prepareFarm,juiceThreshold,climbGoals,solveClimb,farmOutput,oakLedger,petYield,energyDefaults,explorationYields,ciderCapacity,antlerCollections,masteryUsage,marketRate,sourceLedger,masteryRecipe};
