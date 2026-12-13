import json,os,re,collections,glob
led={}
for f in glob.glob('content/judged/*.json'): led.update(json.load(open(f,encoding='utf-8')))
GEN={'cx','kanjiword','odd','sy','mp','parts','rewrite','spot','typed','m','km','ko','kf','pattern','fill','match','cz'}
rows={}; flagged=set(); strikes=collections.Counter()
for s in os.listdir('.judge'):
    if not os.path.exists(f'.judge/{s}/index.json'): continue
    R={r['key']:r for r in json.load(open(f'.judge/{s}/rows.json',encoding='utf-8'))}
    for k,r in R.items():
        if not k.startswith('control'): rows[k]=r
    for b in json.load(open(f'.judge/{s}/index.json',encoding='utf-8')):
        for f in glob.glob(f".judge/{s}/{b['batch']}.[ABC].txt"):
            for l in open(f,encoding='utf-8'):
                m=re.match(r'(\d+)\.? x',l.strip())
                if m and int(m[1])<=len(b['keys']) and not b['keys'][int(m[1])-1].startswith('control'): flagged.add(b['keys'][int(m[1])-1])
for k in json.load(open('.judge/mine.json',encoding='utf-8')): flagged.add(k)
def alive(k,r):
    if r['type']=='kanjiword':
        i=k.split(':',1)[1]; return ('kr:'+i in led)+('kw:'+i in led)
    if r['type']=='mp':
        return k in led or any(x in led for x in mpk(k))
    return k in led
def mpk(k): i=k.split(':')[-1]; return ['mp:'+i]
t=collections.defaultdict(lambda: collections.Counter())
for k,r in rows.items():
    if r['level']=='all': continue
    a=alive(k,r); T=r['type']
    n=2 if T=='kanjiword' else 1
    t[r['level'],T]['all']+=n; t[r['level'],T]['del']+=n-a
    if k in flagged and a and T in GEN: t[r['level'],T]['fixed']+=1
L=['N5','N4','N3','N2','N1']
print(len([k for k in rows if k.startswith('mp')]),[k for k in led if k.startswith('mp')][:2],[k for k in rows if k.startswith('mp')][:2])
for T in sorted({x[1] for x in t}): print(T,*[f"{l} {t[l,T]['all']}/{t[l,T]['fixed']}/{t[l,T]['del']}" for l in L],sep=' | ')
print('TOTAL',*[f"{l} {sum(v['all'] for (a,_),v in t.items() if a==l)}/{sum(v['fixed'] for (a,_),v in t.items() if a==l)}/{sum(v['del'] for (a,_),v in t.items() if a==l)}" for l in L],sep=' | ')
