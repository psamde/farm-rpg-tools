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
  variable('Purchase','AP',s.ap/1000,null,{AP:1});
  variable('Purchase','LN',s.ln/1000,null,{LN:1});
  variable('Purchase','PJ',s.pj,null,{PJ:1});
  const gathered = new Set();
  for (const [name,kind,rates] of data.routes) {
    if (s.disabled?.[name+' '+kind]) continue;
    const flows = {[kind]:-1};
    for (const [k,rate] of Object.entries(rates)) {
      gathered.add(k);
      flows[k] = rate*(kind==='AP'?s.drops:s.catches);
    }
    variable(kind,name,0.0000001,null,flows,true);
  }
  for (const [k,[name,recipe,type]] of Object.entries(data.items)) {
    if (s.daily[name]) variable('Passive',name,0,s.daily[name]*days,{[k]:1});
    if (s.prices[name]) variable('Trade',name,s.tu/s.mailbox,null,{[k]:1,AP:-s.prices[name]/1000});
    if (Object.keys(recipe).length) {
      const flows = {[k]:s.craft};
      for (const [i,n] of Object.entries(recipe)) flows[i]=-n;
      variable('Craft',name,0.000000001,null,flows,true);
    } else if (!gathered.has(k)) {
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
    for (let i=1;i<=s.cap && remaining>0;i++) {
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
  return {days,goals,actions,gold,handling,other,ap:sum('AP',a=>a.q),ln:sum('LN',a=>a.q),
    trade:sum('Trade',a=>-a.flows.AP*a.q),pj:goals.reduce((n,g)=>n+g.pj,0)};
}
if (typeof module!=='undefined') module.exports={juiceThreshold,climbGoals,solveClimb};
