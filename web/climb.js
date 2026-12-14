'use strict';
const el=id=>document.getElementById(id);
const fmt=n=>Math.ceil(n-1e-6).toLocaleString('en-US');
const safe=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const defaults={
  ap:['Gold / 1k AP',40],ln:['Gold / 1k LN',6.88],pj:['Gold / PJ',240],cap:['PJ limit per item',126],
  ownedAP:['AP on hand',0],ownedLN:['LN on hand',0],ownedPJ:['PJ on hand',0],
  craft:['Craft yield',1.45],mastery:['Mastery ×',1.1],drops:['Items / AP',550],catches:['Fish / LN',550],
  mailbox:['Mailbox size',1250],tu:['Gold / TU',0.1]
};
const key=window.personal?'t350-private-'+personal[1].date:'t350-account';
let data,state,highs,plans=[],chosen=1,tab='Masteries',tableRows;
function field(id,value,group='settings') {
  const min=id==='mailbox'?1:['craft','mastery','drops','catches','mailbox','pj','ap','ln'].includes(id)?0.001:0;
  const step=['cap','ownedPJ','ownedAP','ownedLN','mailbox'].includes(id)||group==='progress'||group==='earlier'?1:'any';
  return '<input type="number" aria-label="'+safe(id+' '+group)+'" data-group="'+group+'" data-id="'+safe(id)+'" min="'+min+'" max="'+(id==='cap'?126:1e12)+'" step="'+step+'" value="'+safe(value??'')+'" placeholder="—" '+(group==='settings'?'required':'')+'>';
}
function configure(raw) {
  const next={};
  for(const [id,[,value]] of Object.entries(defaults)) {
    const n=raw[id]??value;
    if(!Number.isFinite(n)||n<0||n>1e12||(id==='cap'&&n>126)||
      (['ap','ln','pj','mastery','craft','drops','catches','mailbox'].includes(id)&&n<=0)||
      (['cap','ownedPJ','ownedAP','ownedLN','mailbox'].includes(id)&&!Number.isInteger(n))) throw Error('Invalid '+id);
    next[id]=n;
  }
  for(const group of ['progress','earlier','daily','stock','prices','values','limits']) {
    next[group]={...raw[group]};
    if(Object.values(next[group]).some(v=>!Number.isFinite(v)||v<0||v>1e12)) throw Error('Invalid '+group);
  }
  state={...next,disabled:{...raw.disabled},date:raw.date,floor:raw.floor};
  el('settings').innerHTML=Object.entries(defaults).map(([id,[label]])=>'<label>'+label+field(id,state[id])+'</label>').join('');
  el('locations').innerHTML=data.routes.map(([name,kind])=>{
    const loc=name+' '+kind;
    return '<label><input type="checkbox" data-group="disabled" data-id="'+safe(loc)+'" '+(state.disabled[loc]?'':'checked')+'> '+safe(loc)+'</label> ';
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
  try {localStorage.setItem(key,JSON.stringify(state));} catch {el('status').textContent='Browser storage unavailable. Export your edits to keep them.';}
  summary();
  render();
}
function summary() {
  const goals=climbGoals(data,state), todo=goals.filter(g=>g.gap);
  const missing=goals.filter(g=>state.progress[g.name]==null).length;
  const levels=todo.flatMap(g=>g.levels.filter(([,t])=>t>g.current).map(([f,t])=>({f,t,...g}))).sort((a,b)=>a.f-b.f);
  el('summary').innerHTML=[['Masteries left',todo.length+' / '+goals.length],['Mastery remaining',fmt(todo.reduce((a,g)=>a+g.gap,0))],['Missing counts',missing],['Floors with gaps',new Set(levels.map(l=>l.f)).size+' / 50']].map(([label,v])=>'<div><small>'+label+'</small><strong>'+v+'</strong></div>').join('');
  const prior=Object.entries(state.earlier).filter(([,n])=>n<1e6);
  el('next').innerHTML=(prior.length?'<small class="warn">'+prior.length+' pre-T300 masteries still assumed complete · review in Account</small>':'')+
    (levels.length?'<h2>Next mastery gate · T'+levels[0].f+'</h2>'+levels.filter(l=>l.f===levels[0].f).map(l=>safe(l.name)+' <b>+'+fmt(l.t-l.current)+'</b> '+(state.progress[l.name]==null?'(check count)':'')).join(' &nbsp; · &nbsp; '):'All listed mastery gates met.');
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
function render() {
  const plan=plans[chosen]?.infeasible?null:plans[chosen], goals=plan?.goals||climbGoals(data,state);
  const matches=name=>name.toLowerCase().includes(el('search').value.toLowerCase());
  el('tabs').innerHTML=['Masteries','Floors','Supplies','Daily work','Routes','Crafts','Shopping'].map(t=>'<button class="'+(tab===t?'active':'')+'">'+t+'</button>').join('');
  el('filter').hidden=tab!=='Masteries';
  el('csv').hidden=false;
  const note=t=>el('note').textContent=t;
  if(tab==='Masteries') {
    note('Edit current mastery. Reach the listed total before using the full PJ allocation. Earlier gates appear under Floors.');
    const filter=el('filter').selectedIndex;
    return table(['Item','Gate(s)','Current','Gap','Work before PJ','Reach total','PJ'],goals.filter(g=>matches(g.name)&&[g.gap,true,state.progress[g.name]==null,g.pj][filter]).map(g=>[
      g.name,g.levels.map(([f,t])=>'T'+f+' '+(t===1e5?'GM':'MM')).join(' · '),edit(g.name,'progress'),fmt(g.gap),plan?fmt(g.work):'—',plan?fmt(g.before):'—',g.pj??'—']));
  }
  if(tab==='Floors') {
    note('Each gate uses actual counts. The same item can appear twice. Only its highest target contributes to the total gap.');
    return table(['Floor','Item','Tier','Current','Still needed'],goals.flatMap(g=>g.levels.map(([f,t])=>['T'+f,g.name,t===1e5?'GM':'MM',state.progress[g.name]==null?'Unknown':fmt(g.current),fmt(Math.max(0,t-g.current))])).filter(r=>matches(r.join(' '))).sort((a,b)=>a[0].localeCompare(b[0])));
  }
  if(tab==='Supplies') {
    note('Daily supply is passive. Enter AP per 1,000 to allow a trade, blank to disable. Manual prices and daily limits apply only to Grow and Other work. Blank limits are unlimited. Starter prices include provisional offers.');
    return table(['Item','Stock','Daily supply','AP / 1k','Manual gold / 1k','Manual limit / day'],Object.entries(data.items).sort((a,b)=>a[1][0].localeCompare(b[1][0])).filter(([,i])=>matches(i[0])).map(([id,[n,recipe]])=>{
      const manual=!Object.keys(recipe).length&&!data.routes.some(([name,kind,rates])=>!state.disabled[name+' '+kind]&&rates[id]);
      return [n,...['stock','daily','prices'].map(k=>edit(n,k)),...['values','limits'].map(k=>manual?edit(n,k):'—')];
    }));
  }
  if(!plan) {
    el('csv').hidden=true;
    el('results').innerHTML='';
    return note(plans[chosen]?.infeasible?'This horizon exceeds your limits. Check Supplies or select a longer horizon.':'Calculate the climb to see this plan.');
  }
  const {actions,days}=plan;
  const list=kinds=>actions.filter(a=>kinds.includes(a.kind)&&matches(a.name)).sort((a,b)=>b.q-a.q);
  if(tab==='Daily work') {
    note('Average pace over '+days+' days. Grow and Other are quantities to source separately. Unpriced tasks are excluded from cost, and may change the best juice choices.');
    return table(['Task','Source','Per day','Total','Valuation'],list(['Grow','Other','Passive','AP','LN']).map(a=>[a.name,a.kind,fmt(a.q/days),fmt(a.q),['Grow','Other'].includes(a.kind)?(state.values[a.name]?fmt(state.values[a.name]*a.q/1000)+' g':'Unpriced'):'—']));
  }
  if(tab==='Routes') {
    note('Each AP or LN produces all listed expected drops together. Only items in the climb recipe tree are shown.');
    return table(['Location','Use','Total','Per day','Expected drops'],list(['AP','LN']).map(a=>[a.name,a.kind,fmt(a.q),fmt(a.q/days),{html:'<div style="white-space:normal;min-width:260px;text-align:left">'+safe(drops(a))+'</div>',value:drops(a)}]));
  }
  function drops(a) {return Object.entries(a.flows).filter(([,v])=>v>0).map(([k,v])=>data.items[k][0]+' '+fmt(v*a.q)).join(', ');}
  if(tab==='Crafts') {
    note('Workshop actions include intermediate recipes. Output includes bonus crafts. Inputs show total quantities consumed.');
    return table(['Item','Actions','Per day','Output','Ingredients'],list(['Craft']).map(a=>[a.name,fmt(a.q),fmt(a.q/days),fmt(a.q*state.craft),Object.entries(a.flows).filter(([,v])=>v<0).map(([k,v])=>data.items[k][0]+' '+fmt(-v*a.q)).join(', ')]));
  }
  note('AP purchases include trade payments. Handling estimate '+fmt(plan.handling)+' TU. Manual work value '+fmt(plan.other)+' gold. Both affect allocation separately from purchase gold.');
  table(['Item','Source','Quantity','Payment'],list(['Purchase','Trade']).map(a=>[a.name,a.kind,fmt(a.q),a.kind==='Purchase'?fmt(a.q*a.cost)+' gold':fmt(-a.flows.AP*a.q)+' AP']));
}
function cards() {
  el('scenarios').innerHTML=plans.map((p,i)=>'<button data-idx="'+i+'" class="'+(chosen===i?'active':'')+'">'+p.days+' days'+
    (p.infeasible?'<strong>Over limits</strong><small>Check daily supply limits</small>':'<strong>'+fmt(p.gold)+' gold</strong><small>'+fmt(p.ap+p.trade)+' AP incl. trades · '+fmt(p.ln)+' LN · '+p.pj+' PJ</small>')+'</button>').join('');
  render();
}
async function calculate() {
  const invalid=document.querySelector('input:invalid');
  if(invalid) {el('settings').parentElement.open=true;invalid.reportValidity();return;}
  el('solve').disabled=true;
  try {
    highs ||= await Module(window.personal?{locateFile:()=> 'data:application/wasm;base64,'+personal[2]}:{locateFile:n=>'vendor/highs/'+n});
    const snapshot=state, results=[];
    for(const days of [30,60,90]) {
      el('status').textContent='Calculating '+days+' days…';
      await new Promise(resolve=>setTimeout(resolve,30));
      if(snapshot!==state) return;
      results.push(solveClimb(highs,data,state,days));
    }
    plans=results;
    if(plans[chosen].infeasible) chosen=Math.max(0,plans.findIndex(p=>!p.infeasible));
    el('status').textContent='Estimated purchases only. Unpriced work is unlimited until you set limits in Supplies. Select a horizon for details.';
    cards();
  } catch(e) {el('status').textContent='Calculation failed. '+e.message;}
  finally {el('solve').disabled=false;}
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
