'use strict';
const el=id=>document.getElementById(id);
const fmt=n=>(Math.ceil(n-1e-6)||0).toLocaleString('en-US');
const safe=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const farmSections=[
  ['Tower rewards','Includes AP, Large Nets and the 3,180 Re’taw from T318 in the aggregate plan. Reserve these for after unlocking their floors. Set 350 to exclude all future rewards.',
    {claimed:'Collected through floor'}],
  ['Existing buildings',
   'These optional starting rates determine upgrade cost and savings. Blank Steel estimates 3 × Wire. Other missing starting rates count as zero. Hickory gives 20% extra every 10 minutes. Blank assumes no meal in your baseline and up to 24 h/day in recommendations.',
   {oak:'Effective Oak / hr',oakBoost:'Oak Boost perks',wood:'Wood / hr',board:'Board / hr',hickory:'Hickory hours / day',steel:'Steel / hr',wire:'Steel Wire / hr',straw:'Straw / 10 min',stone:'Stone / 10 min'}],
  ['Orchard & Raptor Pen',
   'Use gross antler production before inventory limits. The T160 bonus uses gross output too. Each collection assumes the same free space. Forester adds up to 30% and Tree Shaker adds 10% at noon. Enter only extra finished drinks and nets here.',
   {trees:'Lemon trees',appleTrees:'Apple trees',orangeTrees:'Orange trees',treeCap:'Max trees per fruit',forester:'Forester %',shaker:'Tree Shaker %',antlers:'Gross reset antlers',antlerCap:'Space per collection',raptor:'Noon antlers %',apDay:'Extra AP / day',lnDay:'Extra LN / day'}],
  ["Re’taw Pail · Borgen Mercantile",
   "Use spendable Bucks and the current price of one Bag of Re’taw. Leave the price blank to disable buying. The catalog range is 10–3,000 per bag. The default uses the minimum. Enter an observed average if known. Each Frozen Chest 01 contributes 10.",
   {bucks:'Bucks available',bagPrice:'Bucks / bag',bagYield:'Re’taw / bag',buckGold:'Gold value / Buck',frozen:'Frozen Chests to open'}],
  ['Runestone 04 · bags & Wishing Well',
   'Use totals reserved separately from Supplies. The well shares daily wishes across Runestone 03 (⅓), 05 (¼) and Spoons for Canoes (⅓). Grab Bag 04 gives 1–2 per bag. Add dragon levels below. The T343 Runestone reward comes too late for T331.',
   {grab:'Grab Bag 04 count',grabYield:'RS04 / bag',presents:'Bag of Presents 01',wishes:'Wishes / day',rs3:'RS03 available',rs5:'RS05 available',spoons:'Spoons reserved'}]
];
const farmDefaults={claimed:300,forester:30,shaker:10,raptor:10,bagYield:10,grabYield:1,treeCap:6000,oakBoost:4};
const maxima={claimed:350,forester:30,shaker:10,raptor:10,hickory:24,bagYield:3000,grabYield:2,cap:126,wanderer:33,treeCap:6000};
const energyFlags={enabled:'Allow stamina routes',cinnamon:'Cinnamon Sticks',neigh:'Neigh'};
const energyFields={ee:'Base EE for all zones',wanderer:'Wanderer %',stamina:'Stamina on hand',pieDaily:'Pie stamina / day',perDay:'Other stamina / day',
  taps:'Max manual taps / day',ciders:'Max Ciders / day',ojPrice:'Gold / 1k OJ',ciderPrice:'Gold / 1k Ciders'};
const precise=n=>n.toLocaleString('en-US',{maximumFractionDigits:2});
function setupEnergy(raw,next) {
  const e=next.energy={...energyDefaults,...raw.energy};
  for(const id of Object.keys(energyFields)) {
    if(id==='ciders'&&e[id]==null) continue;
    if(!Number.isFinite(e[id])||e[id]<0||e[id]>(maxima[id]??1e12)) throw Error('Invalid '+id);
  }
  for(const n of [e.ee,...Object.values(next.effectiveness)]) {
    if(!Number.isInteger(n)||n<1) throw Error('EE must be a positive whole number.');
  }
  el('energyFlags').innerHTML=Object.entries(energyFlags).map(([id,label])=>
    '<label><input type="checkbox" data-group="flag" data-id="'+id+'" '+(e[id]?'checked':'')+'> '+label+'</label>').join('');
  el('energyFields').innerHTML=Object.entries(energyFields).map(([id,label])=>
    '<label>'+label+field(id,e[id],'energy')+'</label>').join('')+
    ['Apple Cider','Orange Juice'].map(name=>'<label>Extra '+name+' / day'+field(name,next.daily[name],'daily')+'</label>').join('');
  el('zoneFields').innerHTML=data.routes.filter(([,kind,,rate])=>kind==='AP'&&rate).map(([name])=>
    '<label>'+safe(name)+field(name,next.effectiveness[name],'effectiveness')+'</label>').join('');
}
function previewEnergy() {
  for(const input of el('energyFields').querySelectorAll('[data-group="daily"]')) input.value=state.daily[input.dataset.id]??'';
  const [name,,rates,base]=data.routes.find(r=>r[0]==='Whispering Creek');
  const e=state.energy, ee=state.effectiveness[name]??e.ee;
  const y=explorationYields(e,ee,base);
  const batch=Object.fromEntries(Object.entries(rates).map(([id,v])=>[data.items[id][0],v*state.drops*1000]));
  const lemonade=batch.Lemon*state.craft/6;
  const potential=ciderCapacity(e,ee,e.pieDaily,state.drops);
  el('energyPreview').innerHTML=(e.enabled&&e.pieDaily?'<h2>Daily pie stamina at Creek EE '+ee+'</h2><p>With '+fmt(potential.ciders)+
    ' Ciders available and your daily limit, expect <b>'+fmt(potential.rolls)+' rolls</b> and '+fmt(potential.drops)+' drops, equivalent to '+
    precise(potential.ap)+' AP. Every 1,000 OJ adds 100,000 stamina, worth up to '+precise(100000/y.ciderCost*y.ciderDrops/state.drops)+
    ' AP if you have enough extra Cider capacity.</p>':'')+'<h2>Expected fruit from 1,000 AP in the Creek</h2><p>'+
    fmt(batch.Lemon)+' lemons → '+fmt(lemonade)+' Lemonade → up to <b>'+precise(lemonade*state.craft/20)+' AP</b> with bottles and tea. '+
    fmt(batch.Apple)+' apples and '+fmt(batch.Orange)+' oranges could supply <b>'+fmt(batch.Apple*15+batch.Orange*state.craft/6*100)+
    ' stamina</b> if all apples are eaten and all oranges become OJ. Fruit used for Cider reduces that amount.</p>'+
    (e.enabled?'<p>Creek EE '+ee+' · '+y.rolls+' stamina needed to start a Cider. After savings, expect '+precise(y.ciderCost)+' stamina per Cider for '+precise(y.ciderDrops)+' drops. One manual tap averages '+precise(y.tapCost)+' stamina and '+precise(y.tapDrops)+' drops.</p>':'<p>AP only. Stamina routes are off.</p>');
}
function setupFarm(raw,next) {
  next.farm={...farmDefaults,...raw.farm};
  if(![1,2,4].includes(next.farm.oakBoost)) throw Error('Invalid Oak Boost multiplier.');
  next.targets={};
  for(const days of climbDays) {
    const pins=next.targets[days]={...raw.targets?.[days]};
    for(const [id,n] of Object.entries(pins)) {
      if(!Number.isFinite(n)||n<0||n>(maxima[id]??1e12)||(!Number.isInteger(n)&&id!=='hickory')) throw Error('Invalid production target '+id);
    }
  }
  // Legacy snapshots stored the two known hourly buildings as daily amounts.
  if(!raw.farm) for(const [name,k] of [['Oak','oak'],['Steel Wire','wire']]) {
    next.farm[k]=(next.daily[name]||0)/24;
    delete next.daily[name];
  }
  for(const [id,n] of Object.entries(next.farm)) {
    if(!Number.isFinite(n)||n<0||n>(maxima[id]??1e12)) throw Error('Invalid '+id);
  }
  el('budget').value=next.farm.budget??'';
  const boosts='<select data-group="farm" data-id="oakBoost">'+[1,2,4].map(n=>
    '<option value="'+n+'" '+(n===next.farm.oakBoost?'selected':'')+'>'+n+'×</option>').join('')+'</select>';
  el('farmFields').innerHTML=farmSections.map(([title,note,fields])=>'<h2>'+title+'</h2><small>'+note+'</small><div class="grid">'+
    Object.entries(fields).map(([id,label])=>'<label>'+label+(id==='oakBoost'?boosts:field(id,next.farm[id],'farm'))+'</label>').join('')+'</div>').join('');
  const priority=['Seal L6','Blue Dragon L1','Green Dragon L1','Fox L3','Hummingbird L6'];
  const pets=[...new Set([...priority,...Object.keys(data.pets)])];
  const owned=[...new Set(pets.map(p=>p.replace(/ L\d+$/,'')))];
  el('petLevels').innerHTML='<div class="grid">'+owned.map(p=>'<div><b>'+safe(p)+'</b><label>Level'+field(p,next.levels[p],'levels')+'</label><label>Treats'+field(p,next.treats[p],'treats')+'</label></div>').join('')+'</div>';
  el('petFields').innerHTML=pets.filter(p=>data.pets[p]).map(p=>'<b>'+safe(p)+'</b><div class="grid">'+data.pets[p].map(name=>{
    const key=p+'|'+name;
    return '<label>'+safe(name)+field(key,next.pets[key],'pets')+'</label>';
  }).join('')+'</div>').join('');
}
function previewFarm() {
  const {daily,ap,ln,netWood,netStraw,netLimited}=farmOutput(state);
  const a=antlerCollections(state.farm);
  el('farmPreview').innerHTML=['Oak','Wood','Board','Steel','Steel Wire','Straw','Lemon','Apple','Orange','Antler'].map(name=>
    '<span>'+name+' <b>'+fmt(daily[name])+'</b>/day</span>').join('')+
    '<small>'+fmt((state.farm.oak||0)/state.farm.oakBoost)+' paid Oak levels × '+state.farm.oakBoost+' before Hickory. Antlers · '+fmt(a.reset)+' reset + '+fmt(a.noon)+' noon = '+fmt(a.total)+'/day before exploring.</small>'+
    '<small>Daily ingredient ceilings before other uses · '+Math.floor(ap)+' AP from lemons · '+Math.floor(ln)+' LN from antlers, requiring '+fmt(netWood)+' Wood and '+fmt(netStraw)+' Straw. Own Wood and Straw cover '+Math.floor(netLimited)+' LN. Other ingredients and shared drops enter the full solve.</small>';
  el('audit').hidden=true;
  el('compareResult').innerHTML='';
  el('recommendations').innerHTML='';
  el('comparison').hidden=true;
}
function savings(plan) {
  if(plan.saved==null) return plan.infeasible?'Check limits':'Baseline infeasible';
  const n=Math.round(plan.saved);
  return fmt(Math.abs(n))+' gold '+(n<0?'extra':'saved');
}
function silverText(t) {
  if(!t) return '—';
  return t>=1?precise(t)+'T':t>=.001?precise(t*1000)+'B':precise(t*1e6)+'M';
}
function showTargets(p) {
  const panel=el('recommendations'), pins=state.targets[p.days];
  const lines=p.lines||prepareFarm({...state,recommend:true},p.days).lines;
  const control=(key,label)=>'<input aria-label="'+safe(label+' override for '+p.days+' days')+'" type="number" min="0" max="'+(maxima[key]??1e12)+'" step="'+(key==='hickory'?'any':1)+'" data-pin="'+key+'" value="'+(pins[key]??'')+'" placeholder="Auto" class="'+(pins[key]!=null?'pinned':'')+'">';
  const row=(key,name,unit,start,target,daily,cost,detail='')=>'<tr><td>'+name+' <small>'+unit+'</small></td><td><b>'+
    (p.infeasible?'—':precise(target))+'</b>'+(!p.infeasible&&detail?'<small>'+detail+'</small>':'')+'</td><td>'+control(key,name)+
    '</td><td>'+precise(start)+'</td><td>'+(daily!=null?fmt(daily):'—')+'</td><td>'+silverText(cost)+'</td></tr>';
  const a=antlerCollections(p.targets||state.farm);
  const entries=lines.map(l=>row(l.key,l.name,l.unit,l.start,l.target,l.daily,l.silver,
    l.key==='oak'?fmt(l.target/l.boost)+' paid × '+l.boost:
    l.key==='antlers'?fmt(a.reset)+' reset + '+fmt(a.noon)+' noon':
    l.key==='steel'?'Wire '+fmt(p.targets?.wire||0)+'/hr':l.key==='stone'?'Plus equal Sandstone':'')).join('');
  const opened=panel.querySelector('details')?.open||p.infeasible;
  let headline='Check limits';
  let summary='<p class="warn">'+(p.error||'No plan fits these limits. Adjust your manual limits or overrides.')+'</p>';
  if(!p.infeasible) {
    const ln=p.actions.find(a=>a.kind==='Craft'&&a.name==='Large Net');
    headline=(p.silver?silverText(p.silver):'0')+' silver · craft '+fmt(p.creek.apMade/p.days)+' AP and '+fmt((ln?.q||0)*state.craft/p.days)+' LN/day';
    summary='<p>'+(p.baseline.infeasible?'Recorded farm exceeds limits.':'Recorded farm costs '+fmt(p.baseline.gold)+' gold.')+
      ' Assumes upgrades on day one and '+precise(p.targets.hickory)+' h/day of Hickory.</p>';
    if(p.targets.antlers>(state.farm.antlers||0)) summary+='<p class="warn">This plan needs '+fmt(p.targets.antlers)+' gross antlers at reset, about '+fmt(p.targets.antlers/10)+' combined raptor levels. The silver estimate excludes raptor capacity.</p>';
  }
  const recorded=lines.find(l=>l.key==='antlers').start;
  panel.innerHTML='<details'+(opened?' open':'')+'><summary>Production targets &amp; overrides <small>'+headline+'</small></summary>'+summary+
    '<small>Overrides apply to '+p.days+' days. Oak includes perks before Hickory and rounds up to a paid level. Each three Steel add one Wire.</small>'+
    '<div class="wrap"><table><thead><tr><th>Production</th><th>Target</th><th>Override</th><th>Starting</th><th>Output / day</th><th>Silver</th></tr></thead><tbody>'+
    entries+row('hickory','Hickory','hours / day',state.farm.hickory||0,p.targets?.hickory,null,0)+
    '</tbody></table></div><section style="margin-top:14px"><button class="active" data-apply="apply">Apply to '+p.days+' days</button>'+
    '<button data-apply="antlers">Keep recorded antlers ('+fmt(recorded)+')</button>'+
    '<button data-apply="clear">Reset this timeline</button></section><small id="pinStatus" role="status"></small></details>';
}
function readTargets() {
  const pins={};
  for(const input of el('recommendations').querySelectorAll('[data-pin]')) {
    if(!input.reportValidity()) return null;
    if(input.value!=='') pins[input.dataset.pin]=+input.value;
  }
  return pins;
}
function saveAccount() {
  try {localStorage.setItem(key,JSON.stringify(state));}
  catch {el('status').textContent='Storage unavailable. Export your account to keep your changes.';}
}
el('recommendations').addEventListener('input',()=>{
  el('pinStatus').textContent='Apply or calculate before switching timelines to keep these overrides.';
});
el('recommendations').addEventListener('click',async event=>{
  const mode=event.target.dataset.apply;
  if(!mode||!plans.length) return;
  const index=chosen, prior=plans[index],days=prior.days;
  const pins=mode==='clear'?{}:readTargets();
  if(!pins) return;
  if(mode==='antlers') pins.antlers=state.farm.antlers||0;
  const next={...state,targets:{...state.targets,[days]:pins}};
  const snapshot=state;
  el('pinStatus').textContent='Optimizing '+days+' days…';
  el('recommendations').querySelectorAll('button').forEach(button=>button.disabled=true);
  try {
    const result=await requestPlan(next,days,prior.baseline);
    if(snapshot!==state||!plans.length) return;
    state=next;
    plans[index]=result;
    cards();
    saveAccount();
  } catch(e) {el('status').textContent='Could not apply overrides. '+e.message;}
  finally {el('recommendations').querySelectorAll('button').forEach(button=>button.disabled=false);}
});
function upgradeText(p) {
  return p.lines.filter(l=>l.target>l.start).map(l=>l.name+' +'+fmt(l.target-l.start)+' '+l.unit).join(', ')||'None';
}
// The same model runs from local inline scripts or hosted assets. A worker
// keeps horizon changes and the progress indicator responsive while solving.
function workerMain() {
  let solver, dataset;
  self.onmessage=async({data:msg})=>{
    if(msg.init) {
      dataset=msg.data;
      solver=Module({locateFile:()=>msg.wasm});
      return;
    }
    try {
      const plan=recommendClimb(await solver,dataset,msg.state,msg.days,msg.baseline);
      self.postMessage({id:msg.id,plan});
    } catch(e) {self.postMessage({id:msg.id,error:e.message});}
  };
}
let worker,jobId=0;
const pending=new Map();
function startWorker() {
  const scripts=['vendor/highs/highs.js','climb-model.js'].map(name=>{
    if(window.personal) return document.querySelector('script[data-source="'+name+'"]').textContent;
    return 'importScripts('+JSON.stringify(document.querySelector('script[src^="'+name+'?"]').src)+');';
  });
  const url=URL.createObjectURL(new Blob([scripts.join('\n')+'\n('+workerMain.toString()+')();'],{type:'text/javascript'}));
  try {worker=new Worker(url);} finally {URL.revokeObjectURL(url);}
  worker.onmessage=({data:{id,plan,error}})=>{
    const request=pending.get(id);
    pending.delete(id);
    if(error) request.reject(Error(error));
    else request.resolve(plan);
  };
  worker.onerror=e=>{
    for(const request of pending.values()) request.reject(Error(e.message||'Solver worker failed to load.'));
    pending.clear();
    worker.terminate();
    worker=null;
  };
  worker.postMessage({init:true,data,wasm:window.personal?'data:application/wasm;base64,'+personal[2]:new URL('vendor/highs/highs.wasm',location.href).href});
}
function requestPlan(state,days,baseline) {
  if(!worker) startWorker();
  return new Promise((resolve,reject)=>{
    const id=++jobId;
    pending.set(id,{resolve,reject});
    worker.postMessage({id,state,days,baseline});
  });
}
async function compareFarm(energyMode=false) {
  const base=plans[chosen], snapshot=state, slot=chosen;
  if(!base) return;
  const target=el('compareResult');
  el('compare').disabled=el('compareEnergy').disabled=true;
  const options=energyMode?[
    ['Selected',{}],['Selected · 0 PJ Canoe',{noJuice:['Canoe']}],
    ...[['AP only',{enabled:false}],['EE 80 + Neigh',{enabled:true,ee:80,neigh:true,cinnamon:true}],
      ['EE 160 + Neigh',{enabled:true,ee:160,neigh:true,cinnamon:true}]].flatMap(([label,energy])=>
      [[label,{energy}],[label+' · 0 PJ Canoe',{energy,noJuice:['Canoe']}]])
  ]:[['Selected',{}],['0 PJ Canoe',{noJuice:['Canoe']}],
    ['0 PJ both',{noJuice:['Canoe','Oak Table']}],
    ['No Hickory',{hickory:0}],['24 h Hickory',{hickory:24}],
    ...[0,1,10,100,500].map(budget=>[budget+'T · 24 h',{budget,hickory:24}]),
    ['500T · 24 h · 0 PJ Canoe',{budget:500,hickory:24,noJuice:['Canoe']}]];
  const cache=new Map(),rows=[];
  try {
    for(const [label,{noJuice=[],energy,...farm}] of options) {
      const config={...state,farm:{...state.farm,...farm},noJuice,
        energy:{...state.energy,...energy},effectiveness:energy?.ee?{}:state.effectiveness};
      if(farm.hickory!=null) config.targets={...state.targets,[base.days]:{...state.targets[base.days],hickory:farm.hickory}};
      const key=JSON.stringify([config.targets[base.days].hickory??config.farm.hickory??24,config.farm.budget,noJuice,config.energy,config.effectiveness]);
      if(cache.has(key)) continue;
      target.textContent='Calculating '+label+'…';
      await new Promise(resolve=>setTimeout(resolve,25));
      if(snapshot!==state||slot!==chosen) return;
      const p=rows.length?await requestPlan(config,base.days,base.baseline):base;
      if(snapshot!==state||slot!==chosen) return;
      cache.set(key,p);
      const pj=name=>p.goals.find(g=>g.name===name).pj;
      rows.push(p.infeasible?[label,'Over limits']:[label,fmt(p.gold),fmt(p.score),pj('Canoe'),pj('Oak Table'),
        fmt(p.creek.apBought),fmt(p.creek.apMade),fmt(p.creek.ap),fmt(p.creek.cider),fmt(p.creek.taps),
        ...(energyMode?[fmt(p.cider),fmt(p.creek.staminaUsed)]:[p.silver.toFixed(2),upgradeText(p)])]);
    }
    const canoe=base.goals?.find(g=>g.name==='Canoe');
    const crafts=canoe?canoe.gap/state.mastery/state.craft:0;
    const total=crafts*100;
    const headers=['Scenario · '+base.days+'d','Gold','Score','Canoe PJ','Table PJ','All AP bought','All AP made','Creek AP','Creek Cider','Creek taps',
      ...(energyMode?['All Cider','Stamina spent']:['Silver T','Base production upgrades'])];
    target.innerHTML='<div class="wrap"><table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
      rows.map(row=>'<tr>'+row.map(v=>'<td>'+safe(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'+
      (canoe?'<p>Before pet credit, 0 PJ for Canoe takes '+fmt(crafts)+' crafts, '+fmt(total)+' Oak and '+fmt(crafts*10)+' Blue Gel. Sawmill alone would need '+fmt(total/base.days/farmOutput({...state,farm:base.targets}).saw)+' effective Oak/hr before Hickory for Canoe alone. Other recipes also use Oak.</p>':'')+
      (energyMode?'<small>EE examples apply the same effectiveness everywhere with Cinnamon Sticks and Neigh. Your tap and Cider limits still apply. The model can spend Creek fruit in other zones. Equal-cost routes can split AP and Cider differently.</small>':
      '<small>24 h assumes continuous Hickory without a meal cost. Scroll right for proposed upgrades. Compare the selected plan’s ingredient flows under Oak & Gel.</small>');
  } catch(e) {target.textContent=e.message;}
  finally {el('compare').disabled=el('compareEnergy').disabled=false;}
}
el('compare').onclick=()=>compareFarm();
el('compareEnergy').onclick=()=>compareFarm(true);
el('farmSolve').onclick=el('energySolve').onclick=calculate;

const defaults={
  ap:['Gold / 1k AP',40],ln:['Gold / 1k LN',6.88],pj:['Gold / PJ',240],cap:['PJ limit per item',126],
  ownedAP:['AP on hand',0],ownedLN:['LN on hand',0],ownedPJ:['PJ on hand',0],
  craft:['Craft yield',1.45],mastery:['Mastery ×',1.1],drops:['Items / AP',550],catches:['Fish / LN',550],
  mailbox:['Mailbox size',1250],tu:['Gold / TU',0.1]
};
const key=window.personal?'t350-private-'+personal[1].date:'t350-account';
let data,state,plans=[],chosen=1,tab='Masteries',tableRows;
function field(id,value,group='settings') {
  const min=id==='mailbox'||id==='ee'||group==='effectiveness'?1:['craft','mastery','drops','catches','pj','ap','ln'].includes(id)?0.001:0;
  const step=['cap','ownedPJ','ownedAP','ownedLN','mailbox','claimed','ee','treeCap','trees','appleTrees','orangeTrees'].includes(id)||['progress','earlier','levels','treats','itemCaps','effectiveness'].includes(group)?1:'any';
  const required=group==='settings'||(group==='energy'&&id!=='ciders');
  return '<input type="number" aria-label="'+safe(id+' '+group)+'" data-group="'+group+'" data-id="'+safe(id)+'" min="'+min+'" max="'+(maxima[id]??1e12)+'" step="'+step+'" value="'+safe(value??'')+'" placeholder="—" '+(required?'required':'')+'>';
}
function configure(raw) {
  // Carry the private profile corrections into an older local save once.
  // An existing daily stamina entry equal to the pie ration already includes it.
  const profile=window.personal?.[1];
  if(profile?.farm?.oakBoost&&raw.date===profile.date&&raw.farm?.oakBoost==null) {
    const {oakBoost,antlers,antlerCap,raptor}=profile.farm;
    const farm={...raw.farm,oakBoost};
    if(antlers!=null) farm.antlers=Math.max(farm.antlers||0,antlers);
    if(antlerCap!=null) farm.antlerCap=antlerCap;
    if(raptor!=null) farm.raptor=raptor;
    const energy={...raw.energy};
    if(energy.pieDaily==null&&profile.energy?.pieDaily) {
      energy.pieDaily=profile.energy.pieDaily;
      if(energy.perDay===energy.pieDaily) energy.perDay=0;
    }
    raw={...raw,farm,energy};
  }
  const next={};
  for(const [id,[,value]] of Object.entries(defaults)) {
    const n=raw[id]??value;
    if(!Number.isFinite(n)||n<0||n>1e12||(id==='cap'&&n>126)||
      (['ap','ln','pj','mastery','craft','drops','catches','mailbox'].includes(id)&&n<=0)||
      (['cap','ownedPJ','ownedAP','ownedLN','mailbox'].includes(id)&&!Number.isInteger(n))) throw Error('Invalid '+id);
    next[id]=n;
  }
  for(const group of ['progress','earlier','daily','stock','prices','values','limits','pets','levels','treats','itemCaps','effectiveness']) {
    next[group]={...raw[group]};
    if(Object.values(next[group]).some(v=>!Number.isFinite(v)||v<0||v>1e12)) throw Error('Invalid '+group);
  }
  setupEnergy(raw,next);
  setupFarm(raw,next);
  state={...next,disabled:{...raw.disabled},date:raw.date,floor:raw.floor};
  el('settings').innerHTML=Object.entries(defaults).map(([id,[label]])=>'<label>'+label+field(id,state[id])+'</label>').join('');
  el('locations').innerHTML=data.routes.map(([name,kind])=>{
    const loc=name+' '+kind;
    return '<label><input type="checkbox" data-group="disabled" data-id="'+safe(loc)+'" '+(state.disabled[loc]?'':'checked')+'> '+safe(name)+' '+(kind==='AP'?'exploration':'LN')+'</label> ';
  }).join('');
  el('earlier').innerHTML=Object.keys(state.earlier).length?'<h2>Before T300 · assumed complete for this plan</h2><div class="grid">'+
    Object.entries(state.earlier).map(([name,n])=>'<label>'+safe(name)+' / 1M'+field(name,n,'earlier')+'</label>').join('')+'</div>':'';
  el('source').textContent=state.date?'Snapshot from '+state.date+' at T'+state.floor+' · planning from T300':'Enter mastery counts below or import a saved account.';
  invalidate();
}
function invalidate() {
  plans=[];
  el('scenarios').innerHTML='';
  el('status').textContent='Recalculate after editing. Blank mastery counts are treated as zero.';
  saveAccount();
  previewFarm();
  previewEnergy();
  summary();
  render();
}
function summary() {
  const goals=climbGoals(data,state), todo=goals.filter(g=>g.gap);
  const missing=goals.filter(g=>state.progress[g.name]==null).length;
  const levels=todo.flatMap(g=>g.levels.filter(([,t])=>t>g.current).map(([f,t])=>({f,t,...g}))).sort((a,b)=>a.f-b.f);
  el('summary').textContent=todo.length+' of '+goals.length+' masteries remaining · '+
    fmt(todo.reduce((a,g)=>a+g.gap,0))+' mastery to earn'+(missing?' · '+missing+' missing counts':'');
  const prior=Object.entries(state.earlier).filter(([,n])=>n<1e6);
  el('next').innerHTML=(prior.length?'<small class="warn">'+prior.length+' pre-T300 masteries still assumed complete · review in Account</small>':'')+
    (levels.length?'Next · T'+levels[0].f+' · '+levels.filter(l=>l.f===levels[0].f).map(l=>safe(l.name)+' <b>+'+fmt(l.t-l.current)+'</b> '+(state.progress[l.name]==null?'(check count)':'')).join(' &nbsp; · &nbsp; '):'All listed mastery gates met.');
}
function table(headers,rows) {
  const cell=v=>typeof v==='object'?v.html:safe(v);
  tableRows=[headers,...rows.map(row=>row.map(v=>typeof v==='object'?v.value:v))];
  el('results').innerHTML='<table><thead><tr>'+headers.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(row=>'<tr>'+row.map(v=>'<td>'+cell(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'+(rows.length?'':'<p>No matching entries.</p>');
}
function edit(name,group) {
  const value=state[group][name]??'';
  return {value,html:field(name,value,group)};
}
const usageCache=new WeakMap();
let masterySort='floor',descending=true;
function planUsage(plan) {
  if(!usageCache.has(plan)) usageCache.set(plan,masteryUsage(data,state,plan));
  return usageCache.get(plan);
}
function usageText(n) {
  if(n>0&&n<.01) return '&lt;0.01';
  return n>=100?Math.round(n).toLocaleString('en-US'):precise(n);
}
function masteryTable(plan,goals,matches) {
  const usage=plan&&planUsage(plan),filter=el('filter').selectedIndex;
  const visible=goals.filter(g=>matches(g.name)&&[g.gap,true,state.progress[g.name]==null,g.pj][filter]);
  const value=(g,unit)=>usage.rows.get(g.id)[unit];
  if(plan&&masterySort!=='floor') {
    visible.sort((a,b)=>(value(a,masterySort)-value(b,masterySort))*(descending?-1:1));
  }
  const total=unit=>visible.reduce((n,g)=>n+value(g,unit),0);
  const peak=unit=>Math.max(0,...goals.map(g=>value(g,unit)));
  const maxima=plan?{AP:peak('AP'),LN:peak('LN')}:{};
  function header(key,label) {
    if(!plan) return '<th>'+label+'</th>';
    const active=key===masterySort;
    const order=key==='floor'?'ascending':descending?'descending':'ascending';
    const icon=key==='floor'?'':active?(descending?' ↓':' ↑'):' ↕';
    return '<th aria-sort="'+(active?order:'none')+'"><button class="sort '+key.toLowerCase()+(active?' selected':'')+
      '" data-sort="'+key+'" title="'+(key==='floor'?'Restore floor order':'Sort by '+label)+'">'+label+icon+'</button></th>';
  }
  function amount(g,unit) {
    if(!plan) return '—';
    const n=value(g,unit);
    if(!n) return '<span class="zero">0</span>';
    return '<button class="usage '+unit.toLowerCase()+'" data-usage="'+unit+'" data-goal="'+g.id+
      '" style="--fill:'+100*n/maxima[unit]+'%" aria-label="'+safe(g.name)+' · '+precise(n)+' '+unit+
      ' · show sources">'+usageText(n)+'</button>';
  }
  tableRows=[['Item','Gate(s)','Expected AP','Expected LN','Current','Gap','Work before PJ','Reach total','PJ','Item cap']];
  const body=visible.map(g=>{
    const gates=g.levels.map(([f,t])=>'T'+f+' '+(t===1e5?'GM':'MM')).join(' · ');
    const exported=unit=>plan?Number(value(g,unit).toFixed(6)):'';
    const current=edit(g.name,'progress'),cap=edit(g.name,'itemCaps');
    tableRows.push([g.name,gates,exported('AP'),exported('LN'),current.value,g.gap,g.work??'',g.before??'',g.pj??'',cap.value]);
    return '<tr><td>'+safe(g.name)+'<small>'+gates+'</small></td><td>'+amount(g,'AP')+'</td><td>'+amount(g,'LN')+
      '</td><td>'+current.html+'</td><td>'+fmt(g.gap)+'</td><td>'+(plan?fmt(g.before)+(g.pj?'<small>+'+fmt(g.work)+' to earn</small>':''):'—')+
      '</td><td>'+(g.pj??'—')+'</td><td>'+cap.html+'</td></tr>';
  }).join('');
  const footer=plan&&visible.length?'<tfoot><tr><td>'+visible.length+' shown</td><td class="ap">'+usageText(total('AP'))+
    '</td><td class="ln">'+usageText(total('LN'))+'</td><td colspan="3"></td><td>'+visible.reduce((n,g)=>n+g.pj,0)+'</td><td></td></tr></tfoot>':'';
  el('results').innerHTML='<table class="masteries"><thead><tr>'+header('floor','Item / floor')+
    header('AP','Expected AP')+header('LN','Expected LN')+
    '<th>Current</th><th>Gap</th><th title="Reach this mastery before applying the planned juice">Before PJ</th>'+
    '<th>PJ</th><th title="Blank uses the global limit. Zero disables juice for this item.">PJ cap</th></tr></thead><tbody>'+
    body+'</tbody>'+footer+'</table>'+(body?'':'<p>No matching masteries.</p>');
  el('note').textContent=plan?plan.days+' days · Total use includes AP trades. Shared drops count once. Sort by AP or LN and select an amount for sources.':
    'Calculate to see expected use. Leave PJ cap blank for the global limit or set it to 0 to skip juice.';
  if(plan&&(usage.unassigned.AP||usage.unassigned.LN)) {
    el('flowNote').innerHTML='<small class="warn">Outside mastery rows · '+usageText(usage.unassigned.AP)+' AP and '+usageText(usage.unassigned.LN)+' LN.</small>';
  }
}
function showUsage(plan,id,unit) {
  const g=plan.goals.find(g=>g.id===id),row=planUsage(plan).rows.get(id);
  const sources=[...row.sources].filter(([source])=>source.unit===unit).sort((a,b)=>b[1]-a[1]);
  const budget=unit==='AP'?plan.ap+plan.trade:plan.ln;
  el('usageTitle').textContent=g.name+' · '+unit;
  const recipe=sources.filter(([o])=>!o.support),supplies=sources.filter(([o])=>o.support);
  const sum=list=>list.reduce((n,[,q])=>n+q,0);
  function breakdown(list) {
    const lines=list.filter(([,q])=>q>=.01);
    const small=sum(list.slice(lines.length));
    return '<div class="wrap"><table><thead><tr><th>Source</th><th>Ingredient</th><th>'+unit+'</th></tr></thead><tbody>'+
      lines.map(([source,q])=>'<tr><td>'+safe(source.kind==='Trade'?'Trade':source.name)+'</td><td>'+safe(source.ingredient)+
        '</td><td>'+precise(q)+'</td></tr>').join('')+
      (small?'<tr><td colspan="2">Smaller shares</td><td>'+usageText(small)+'</td></tr>':'')+'</tbody></table></div>';
  }
  el('usageBody').innerHTML='<p><b>'+usageText(row[unit])+' '+unit+'</b> over '+plan.days+' days · '+usageText(row[unit]/plan.days)+
    '/day · '+usageText(row[unit]*100/budget)+'% of all '+unit+' used</p>'+
    (recipe.length?'<b>Mastery &amp; ingredients · '+usageText(sum(recipe))+' '+unit+'</b>'+breakdown(recipe):'')+
    (supplies.length?'<details'+(recipe.length?'':' open')+'><summary>Drinks &amp; nets · '+usageText(sum(supplies))+' '+unit+
      '</summary>'+breakdown(supplies)+'</details>':'')+
    '<small>Each run is split among drops still needed. Drinks and nets include the supplies used to gather those drops. Removing a goal can change the best routes.</small>';
  el('usageDetail').showModal();
}
el('results').addEventListener('click',event=>{
  const {sort,usage,goal}=event.target.dataset;
  if(tab!=='Masteries'||!plans[chosen]) return;
  if(sort) {
    descending=sort===masterySort?!descending:true;
    masterySort=sort;
    render();
    el('results').scrollTop=0;
    el('results').querySelector('[data-sort="'+sort+'"]').focus({preventScroll:true});
  } else if(usage) showUsage(plans[chosen],goal,usage);
});
function energyTable(plan,matches) {
  const c=plan.creek;
  const supplied=c.eaten*15+c.drunk*100;
  const initial=Math.max(0,c.staminaUsed-supplied);
  el('note').textContent='Creek drops feed the whole climb. The solver allocates each fruit once. AP bought includes trade payments. Other supply includes farm, pets, rewards, trades and drops from other zones.';
  const stats=[['Creek AP spent',c.ap],['Creek Cider spent',c.cider],['Creek taps',c.taps],
    ['All AP crafted',c.apMade],['All AP bought',c.apBought],['All stamina spent',c.staminaUsed]];
  el('flowNote').innerHTML='<div class="grid">'+stats.map(([label,n])=>'<div><small>'+label+'</small><strong>'+fmt(n)+'</strong></div>').join('')+'</div>'+
    '<p>Creek lemons could make up to <b>'+precise(c.potentialAP)+' AP</b> with bottles and tea. This potential is already part of the shared supply.</p>'+
    '<small>Stamina across all zones · '+fmt(c.eaten)+' apples eaten × 15 + '+fmt(c.drunk)+' OJ consumed × 100 + '+fmt(initial)+' from reserves and daily income. Creek used '+fmt(c.creekCost)+'. The plan assumes you have enough to start each Cider and can collect returns between batches.</small>';
  const rows=[];
  for(const name of ['Lemon','Lemonade','Iced Tea','Arnold Palmer','Apple','Orange','Orange Juice','Apple Cider','Glass Bottle','Oak','Blue Gel']) {
    if(!matches(name)) continue;
    const id=Object.keys(data.items).find(k=>data.items[k][0]===name);
    const ap=name==='Arnold Palmer';
    const stock=(state.stock[name]||0)+(ap?state.ownedAP:0);
    let creek=0,other=0,crafted=0,bought=0,used=0;
    for(const a of plan.actions) {
      const n=a.q*((a.flows[id]||0)+(ap?a.flows.AP||0:0));
      if(n<0) used-=n;
      else if(a.name==='Whispering Creek') creek+=n;
      else if(a.kind==='Craft') crafted+=n;
      else if(a.kind==='Purchase') bought+=n;
      else other+=n;
    }
    rows.push([name,...[creek,stock,other,crafted,bought,used,Math.max(0,stock+creek+other+crafted+bought-used)].map(fmt)]);
  }
  table(['Item','Creek drops','On hand','Other supply','Crafted','Gold purchases','Used','Left'],rows);
}
function render() {
  const plan=plans[chosen]?.infeasible?null:plans[chosen], goals=plan?.goals||climbGoals(data,state);
  const matches=name=>name.toLowerCase().includes(el('search').value.toLowerCase());
  el('flowNote').innerHTML='';
  el('tabs').innerHTML=['Masteries','Floors','Farm','Creek & stamina','Oak & Gel','Supplies','Daily work','Routes','Crafts','Shopping'].map(t=>'<button class="'+(tab===t?'active':'')+'">'+t+'</button>').join('');
  el('filter').hidden=tab!=='Masteries';
  el('csv').hidden=false;
  const note=t=>el('note').textContent=t;
  if(tab==='Masteries') return masteryTable(plan,goals,matches);
  if(tab==='Floors') {
    note('Each gate uses actual counts. The same item can appear twice. Only its highest target contributes to the total gap.');
    return table(['Floor','Item','Tier','Current','Still needed'],goals.flatMap(g=>g.levels.map(([f,t])=>['T'+f,g.name,t===1e5?'GM':'MM',state.progress[g.name]==null?'Unknown':fmt(g.current),fmt(Math.max(0,t-g.current))])).filter(r=>matches(r.join(' '))).sort((a,b)=>a[0].localeCompare(b[0])));
  }
  if(tab==='Supplies') {
    note('Daily supply adds new production beyond Farm and Pets. Do not duplicate those amounts or AP/LN on hand. Enter AP per 1,000 to allow a trade. Manual prices and limits apply only to Grow and Other work.');
    return table(['Item','Stock','Daily supply','AP / 1k','Manual gold / 1k','Manual limit / day'],Object.entries(data.items).sort((a,b)=>a[1][0].localeCompare(b[1][0])).filter(([,i])=>matches(i[0])).map(([id,[n,recipe]])=>{
      const manual=!Object.keys(recipe).length&&!['Apple','Orange','Lemon','Antler'].includes(n)&&!data.routes.some(([name,kind,rates])=>!state.disabled[name+' '+kind]&&rates[id]);
      return [n,...['stock','daily','prices'].map(k=>edit(n,k)),...['values','limits'].map(k=>manual?edit(n,k):'—')];
    }));
  }
  if(!plan) {
    el('csv').hidden=true;
    el('results').innerHTML='';
    return note(plans[chosen]?.infeasible?'This horizon exceeds your limits. Check Supplies or select a longer horizon.':'Calculate the climb to see this plan.');
  }
  const {actions,days}=plan;
  if(tab==='Creek & stamina') return energyTable(plan,matches);
  const list=kinds=>actions.filter(a=>kinds.includes(a.kind)&&matches(a.name)).sort((a,b)=>b.q-a.q);
  if(tab==='Farm') {
    note('Estimated upgrade spend '+plan.silver.toFixed(3)+'T silver · '+upgradeText(plan)+'. Borgen Bucks used '+fmt(plan.bucks)+'. Amounts show planned use from available sources. Workshop AP and LN include gathered ingredients.');
    const rows=[];
    for(const a of actions) {
      if(a.kind==='Craft'&&!['Arnold Palmer','Large Net','Orange Juice','Apple Cider','Lemonade'].includes(a.name)) continue;
      if(!['Farm','Pet','Points','Tower','Passive','Upgrade','Borgen','Open','Wish','Craft','Purchase'].includes(a.kind)) continue;
      for(const [k,v] of Object.entries(a.flows)) if(v>0) {
        const name=data.items[k]?.[0]||k;
        const source=a.kind==='Points'?a.name+' +'+fmt(a.q)+' pts':['Tower','Pet','Borgen','Wish','Open'].includes(a.kind)?a.name.split(' · ')[0]:a.kind;
        if(!matches(source+' '+name)) continue;
        const match=rows.find(r=>r[0]===name&&r[1]===source);
        if(match) match[2]+=v*a.q;
        else rows.push([name,source,v*a.q,a.cap==null||a.kind==='Upgrade'?null:v*a.cap,a.q]);
      }
    }
    return table(['Item','Source','Per day','Total','Available','Bags / wishes'],rows.map(([name,source,total,cap,q])=>
      [name,source,fmt(total/days),fmt(total),cap==null?'—':fmt(cap),/Bag|Chest|Runestone|Spoon/.test(source)?fmt(q):'—']));
  }
  if(tab==='Oak & Gel') {
    note('All sources and uses in the selected plan. Use the comparison above to see how zero juice changes Creek AP and total cost.');
    const rows=[];
    for(const name of ['Oak','Blue Gel']) {
      const entries=oakLedger(data,state,plan,name);
      const totals=new Map();
      for(const [label,n] of entries) totals.set(label,(totals.get(label)||0)+n);
      for(const [label,n] of totals) if(matches(name+' '+label)) rows.push([name,label,n>0?fmt(n):'—',n<0?fmt(-n):'—',fmt(Math.abs(n)/days)]);
    }
    return table(['Item','Activity','Supply','Used','Per day'],rows);
  }
  if(tab==='Daily work') {
    note('Average pace over '+days+' days. Grow and Other are quantities to source separately. Unpriced tasks are excluded from cost, and may change the best juice choices.');
    return table(['Task','Source','Per day','Total','Valuation'],list(['Grow','Other','Passive','AP','LN','Tap','Cider','Eat','Drink']).map(a=>[a.name,a.kind,fmt(a.q/days),fmt(a.q),['Grow','Other'].includes(a.kind)?(state.values[a.name]?fmt(state.values[a.name]*a.q/1000)+' g':'Unpriced'):'—']));
  }
  if(tab==='Routes') {
    note('Each row produces the listed drops together. Tap means manual exploration. Stamina is the average cost after perks. Cider uses a 40% drop rate. Manual exploration uses the zone rate.');
    return table(['Location','Use','Total','Per day','Stamina','Expected drops'],list(['AP','LN','Cider','Tap']).map(a=>[a.name,a.kind,fmt(a.q),fmt(a.q/days),fmt(-(a.flows.stamina||0)*a.q),{html:'<div style="white-space:normal;min-width:260px;text-align:left">'+safe(drops(a))+'</div>',value:drops(a)}]));
  }
  function drops(a) {return Object.entries(a.flows).filter(([,v])=>v>0).map(([k,v])=>data.items[k][0]+' '+fmt(v*a.q)).join(', ');}
  if(tab==='Crafts') {
    note('Workshop actions include intermediate recipes. Output includes bonus crafts. Inputs show total quantities consumed.');
    return table(['Item','Actions','Per day','Output','Ingredients'],list(['Craft']).map(a=>[a.name,fmt(a.q),fmt(a.q/days),fmt(a.q*state.craft),Object.entries(a.flows).filter(([,v])=>v<0).map(([k,v])=>data.items[k][0]+' '+fmt(-v*a.q)).join(', ')]));
  }
  note('AP purchases include trade payments. Handling estimate '+fmt(plan.handling)+' TU. Manual work value '+fmt(plan.other)+' gold. Both affect allocation separately from purchase gold.');
  table(['Item','Source','Quantity','Payment'],list(['Purchase','Trade']).map(a=>[a.name,a.kind,fmt(a.q),a.kind==='Purchase'?fmt(a.q*a.cost)+' gold':fmt(-a.flows.AP*a.q)+' AP']));
}
const pieComparisons=new WeakMap();
async function comparePies(plan) {
  const result=el('pieEffect'),days=plan.days;
  result.textContent='';
  if(!state.energy.enabled||!state.energy.pieDaily) return;
  const rerun={...state,energy:{...state.energy,pieDaily:0}};
  result.textContent='Recalculating this timeline without pie stamina…';
  try {
    if(!pieComparisons.has(plan)) pieComparisons.set(plan,requestPlan(rerun,days,plan.baseline));
    const without=await pieComparisons.get(plan);
    if(plans[chosen]!==plan) return;
    if(without.infeasible) {
      result.textContent='Without pie stamina this timeline exceeds your limits.';
      return;
    }
    const delta=(n,positive,negative)=>precise(Math.abs(n))+' '+(n>=0?positive:negative);
    const extra=(plan.creek.rolls-without.creek.rolls)/days;
    const apples=(plan.creek.eaten-without.creek.eaten)/days;
    const oj=(plan.creek.drunk-without.creek.drunk)/days;
    const fruit=apples*15+oj*100;
    const drinks=[Math.round(apples)&&delta(Math.round(apples),'more apples eaten','fewer apples eaten'),
      Math.round(oj)&&delta(Math.round(oj),'more OJ consumed','fewer OJ consumed')].filter(Boolean).join(' and ');
    const change=drinks&&Math.abs(fruit)>=1?'<small>Daily change · '+drinks+' → '+
      delta(Math.round(fruit),'more stamina from fruit','less stamina from fruit')+'.</small>':'';
    result.innerHTML='<b>With '+fmt(state.energy.pieDaily)+' pie stamina/day</b> · '+
      delta(Math.round(extra),'more rolls/day','fewer rolls/day')+' · '+
      delta(Math.round(without.creek.apBought-plan.creek.apBought),'fewer AP bought','more AP bought')+' · <b>'+
      delta(without.gold-plan.gold,'gold saved','extra gold')+'</b>'+change+
      '<small>Without pies · '+fmt(without.creek.apBought)+' AP bought for a total plan cost of '+precise(without.gold)+
      ' gold. Both plans optimize farm targets, fruit use and routes under the same overrides. Assumes pies are already available.</small>';
  } catch(e) {
    pieComparisons.delete(plan);
    if(plans[chosen]===plan) result.textContent='Pie comparison unavailable. '+e.message;
  }
}
function showAudit(plan) {
  el('audit').hidden=!!plan.infeasible;
  if(plan.infeasible) return;
  const {spending,days,creek:c}=plan;
  const rates=[state.ap,state.ln,state.pj,state.energy.ciderPrice,state.energy.ojPrice];
  const labels=['Arnold Palmer','Large Net','Pumpkin Juice','Apple Cider','Orange Juice'];
  el('auditSummary').innerHTML='Gold &amp; exploration <small>'+
    spending.filter((a,i)=>i<3||a.gold).map(a=>a.name+' '+precise(a.gold)+' g').join(' · ')+'</small>';
  const rows=spending.map(({q,gold},i)=>'<tr><td>'+labels[i]+'</td><td>'+precise(q)+'</td><td>'+
    precise(q/days)+'</td><td>'+(rates[i]?precise(rates[i])+(i===2?' each':' / 1k'):'Off')+
    '</td><td>'+precise(gold)+'</td><td>'+precise(gold/days)+'</td></tr>').join('');
  const largest=plan.actions.filter(a=>a.kind==='AP'||a.kind==='Trade').map(a=>({name:a.name,q:-a.flows.AP*a.q}))
    .sort((a,b)=>b.q-a.q).slice(0,4).map(a=>safe(a.name)+' '+fmt(a.q)).join(' · ');
  const daily=n=>precise(n/days);
  el('auditBody').innerHTML='<div class="wrap"><table><thead><tr><th>Purchase</th><th>Bought</th><th>Units/day</th><th>Gold rate</th><th>Gold</th><th>Gold/day</th></tr></thead><tbody>'+
    rows+'</tbody><tfoot><tr><td colspan="4">Total purchase gold</td><td>'+precise(plan.gold)+'</td><td>'+daily(plan.gold)+'</td></tr></tfoot></table></div>'+
    '<small>Estimates use fractional quantities before rounding. Only purchases cost gold here. AP paid in trades counts once.</small>'+
    '<p><b>AP use</b> · '+precise(plan.ap)+' exploring + '+precise(plan.trade)+' trading − '+precise(plan.ap+plan.trade-c.apBought)+
    ' covered by your own supplies = <b>'+precise(c.apBought)+' to buy</b>.</p>'+
    (largest?'<small>Largest AP uses · '+largest+'</small>':'')+
    (state.energy.enabled?'<p><b>Daily stamina exploration</b> · '+daily(plan.cider)+' Ciders and '+daily(plan.taps)+' taps use '+fmt(c.staminaUsed/days)+
    ' stamina. The plan drinks '+daily(c.drunk)+' OJ and eats '+daily(c.eaten)+' apples per day.</p>'+
    '<small>'+fmt(c.rolls/days)+' rolls/day → '+fmt(c.drops/days)+' expected drops/day, equivalent to '+daily(c.apEquivalent)+
    ' AP/day. This includes all stamina routes. See Creek &amp; stamina below for fruit and drink sources.</small>':'<p>Stamina routes are off.</p>');
  comparePies(plan);
}
function cards() {
  showTargets(plans[chosen]);
  showAudit(plans[chosen]);
  el('comparison').hidden=false;
  el('compareResult').innerHTML='';
  el('scenarios').innerHTML=plans.map((p,i)=>'<button data-idx="'+i+'" class="'+(chosen===i?'active':'')+'">'+p.days+' days'+
    (p.infeasible?'<strong>Over limits</strong>':'<strong>'+fmt(p.gold)+' gold</strong><b>'+savings(p)+' vs current farm</b>')+'</button>').join('');
  render();
}
async function calculate() {
  const invalid=document.querySelector('input:invalid');
  if(invalid) {for(let node=invalid.parentElement;node;node=node.parentElement) if(node.tagName==='DETAILS') node.open=true;invalid.reportValidity();return;}
  if(plans.length) {
    const days=plans[chosen].days;
    state={...state,targets:{...state.targets,[days]:readTargets()}};
    saveAccount();
  }
  el('solve').disabled=true;
  el('farmSolve').disabled=el('energySolve').disabled=true;
  try {
    const snapshot=state, results=[];
    for(const days of climbDays) {
      el('status').textContent='Optimizing farm production for '+days+' days · '+(results.length+1)+' of '+climbDays.length+'…';
      results.push(await requestPlan(snapshot,days));
      if(snapshot!==state) return;
    }
    plans=results;
    if(plans[chosen].infeasible) chosen=Math.max(0,plans.findIndex(p=>!p.infeasible));
    el('status').textContent='';
    cards();
  } catch(e) {el('status').textContent='Calculation failed. '+e.message;}
  finally {el('solve').disabled=el('farmSolve').disabled=el('energySolve').disabled=false;}
}
function download(name,text,type) {
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
document.addEventListener('change',e=>{
  const input=e.target,{group,id}=input.dataset;
  if(!group) return;
  if(!input.reportValidity()) {render();return;}
  state={...state};
  if(group==='settings') state[id]=+input.value;
  else if(group==='flag') state.energy[id]=input.checked;
  else if(group==='disabled') state.disabled[id]=!input.checked;
  else if(input.value==='') delete state[group][id];
  else state[group][id]=+input.value;
  const scroll=el('results').scrollTop;
  invalidate();
  el('results').scrollTop=scroll;
});
el('solve').onclick=calculate;
el('tabs').onclick=e=>{if(e.target.tagName==='BUTTON'){tab=e.target.textContent;el('search').value='';render();el('results').scrollTop=0;}};
el('scenarios').onclick=e=>{const b=e.target.closest('button');if(b){chosen=+b.dataset.idx;cards();}};
el('search').oninput=el('filter').onchange=render;
el('save').onclick=()=>download('T350-account.json',JSON.stringify(state,null,2),'application/json');
el('csv').onclick=()=>download('T350-'+tab+'.csv',tableRows.map(r=>r.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv');
el('load').onchange=async e=>{
  try {configure(JSON.parse(await e.target.files[0].text()));await calculate();}
  catch(err){el('status').textContent='Cannot import account. '+err.message;}
  e.target.value='';
};
(async()=>{
  if(window.personal) el('back').hidden=true;
  data=window.personal?.[0]||await (await fetch('climb-data.json')).json();
  let saved;
  try {saved=JSON.parse(localStorage.getItem(key));} catch {}
  configure(saved||window.personal?.[1]||{});
  if(saved||window.personal) await calculate();
})().catch(err=>el('status').textContent='Unable to load planner. '+err.message);
