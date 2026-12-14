"""Build the public climb dataset or a private, self-contained starter report."""
import base64
import csv
import io
import json
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).parent
WEB = ROOT / 'web'


def dataset():
    c = json.loads((ROOT / 'data/catalog.json').read_text('utf8'))
    items = c['items']
    names = {i['name']: k for k, i in items.items()}
    goals = {}
    with (ROOT / 't350.csv').open(encoding='utf-8-sig') as f:
        for row in csv.DictReader(f):
            k = names[row['item']]
            goals.setdefault(k, []).append([int(row['floor']), int(row['target'])])
    assert len(goals) == 114 and sum(map(len, goals.values())) == 130
    needed = set(goals)
    consumables = ['Arnold Palmer','Large Net','Orange Juice','Apple Cider']
    kitchen = {s['item_id']:{str(r['ingredientItem']['id']):r['quantity'] for r in s['details']['recipeItems']}
               for s in c['sources'].values() if s['kind']=='cooking' and
               items[s['item_id']]['name'] in ('Mushroom Stew','Bone Broth')}
    for recipe in kitchen.values():
        needed.update(recipe)
    for k in [*needed,*(names[n] for n in consumables)]:
        needed.update(items[k]['craft_counts'])
        needed.update(items[k]['raw_materials'])
    recipes = {k: [items[k]['name'], kitchen.get(k,items[k]['direct_ingredients']), items[k]['type']]
               for k in sorted(needed, key=int)}
    routes = []
    for key, loc in c['locations'].items():
        if loc['kind'] not in ('explore','fishing') or key in ('explore:11','explore:14','explore:20'):
            continue
        rates = {}
        for s in c['sources'].values():
            if s.get('location_id') != key or s['kind'] != loc['kind']:
                continue
            flags = s['conditions']
            if flags['runecube'] is False or flags['ironDepot'] is False:
                continue
            if loc['kind'] == 'fishing' and (flags['manualFishing'] is not False or flags['frozen']):
                continue
            assert s['item_id'] not in rates
            rates[s['item_id']] = s['drops_per_action']
        total = sum(rates.values())
        assert abs(total - (loc['base_drop_rate'] or 1)) < .001, (key,total)
        drops = {k:v/total for k,v in rates.items() if k in needed}
        # Ignore the catch without redistributing it to other fish.
        if loc['kind']=='fishing':
            drops.pop(names['Glass Bottle'],None)
        if drops:
            # The Swamp snapshot stores normalized item shares. The Library's
            # Zone Drop Rates gives the separate manual discovery rate.
            base = .4 if key=='explore:22' else loc['base_drop_rate']
            routes.append([loc['name'], 'AP' if loc['kind']=='explore' else 'LN',
                           drops,base])
    pets = {}
    for source in c['sources'].values():
        if source['kind']=='pet' and source['item_id'] in needed and source['item_id']!=names['Glass Bottle']:
            info=source['details']
            label=f"{info['pet']['name']} L{info['level']}"
            pets.setdefault(label,[]).append(items[source['item_id']]['name'])
    rewards = [[s['details']['level'],s['item_id'],s['details']['itemQuantity']]
               for s in c['sources'].values() if s['kind']=='tower' and
               300 < s['details']['level'] <= 350 and
               items[s['item_id']]['name'] in [*consumables,"Re'taw",'Apple','Orange','Lemon']]
    market=json.loads((ROOT/'data/climb-market.json').read_text('utf8'))
    market['mailable']=sorted({items[s['item_id']]['name'] for s in c['sources'].values()
                              if s['kind']=='trading' and s['item_id'] in needed and s['details']['mailable']})
    assert set(market['quotes']).issubset(market['mailable'])
    assert all(unit in ('AP','gold') and price>0 and trades>0
               for unit,price,trades in market['quotes'].values())
    return dict(items=recipes, goals=goals, routes=routes, rewards=sorted(rewards),market=market,
                pets={k:sorted(v) for k,v in sorted(pets.items())})


def personal(path, profile=None):
    data = dataset()
    with zipfile.ZipFile(path) as z:
        def read(name):
            return z.read('t350_optimizer/data/' + name).decode('utf-8-sig')
        def rows(name):
            return csv.DictReader(io.StringIO(read(name + '.csv')))
        a = json.loads(read('account.json'))
        progress = {r['item']:int(r['planning_mastery']) for r in rows('mastery_snapshot')
                    if r['progress_status']=='observed'}
        prices = {r['item']:float(r['price']) for r in rows('market_seed') if r['unit']=='AP/1000'}
        gold = {r['item']:float(r['price']) for r in rows('market_seed') if r['unit']=='gold/1000'}
        state = dict(progress=progress, prices=prices, daily={},farm={'oak':a['base_oak_per_hour'],
                     'wire':a['base_steel_wire_per_hour']}, stock=a['starting_inventory'],
                     energy={'ciderPrice':gold['Apple Cider'],'ojPrice':gold['Orange Juice']},
                     ap=a['ap_gold_per_1000'], ln=a['ln_gold_per_1000'], pj=a['pj_gold_each'],
                     craft=a['craft_multiplier'], mastery=a['mastery_multiplier'],
                     drops=a['ap_items_with_chowder'], catches=a['ln_catches_with_sps'],
                     mailbox=a['mailbox_capacity'], date=a['snapshot_date'], floor=a['current_tower'],
                     earlier={r['item']:int(r['observed_mastery']) for r in rows('assumed_pre300')})
    if profile:
        extras=json.loads(Path(profile).read_text('utf-8-sig'))
        for key in ('farm','energy'):
            state[key].update(extras.get(key,{}))
    wasm = base64.b64encode((WEB/'vendor/highs/highs.wasm').read_bytes()).decode()
    payload = json.dumps([data,state,wasm]).replace('<',r'\u003c')
    html = (WEB/'climb.html').read_text('utf8')
    import re
    def inline(m):
        return f'<script data-source="{m[1]}">' + (WEB/m[1]).read_text('utf8') + '</script>'
    html = re.sub(r'<script src="([^"?]+)\?v=[^"]+"></script>',inline,html)
    html = html.replace('<!--private-->', '<script>window.personal='+payload+'</script>')
    directory = ROOT/'cache'
    directory.mkdir(exist_ok=True)
    (directory/'My T350.html').write_text(html,'utf8')
    (directory/'T350-account.json').write_text(json.dumps(state,indent=2),'utf8')


if __name__ == '__main__':
    personal(*sys.argv[1:])
