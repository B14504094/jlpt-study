import json,re
R={r['key']:r for r in json.load(open('.judge/derived/rows.json',encoding='utf-8'))}
for b in json.load(open('.judge/derived/index.json',encoding='utf-8')):
    if b['type']!='typed': continue
    V=[]
    for J in 'AB':
        d={}
        for l in open(f".judge/derived/{b['batch']}.{J}.txt",encoding='utf-8'):
            m=re.match(r'(\d+)\.? x ?(.*)',l.strip())
            if m: d[int(m[1])]=m[2]
        V.append(d)
    for i in sorted(set(V[0])|set(V[1])):
        k=b['keys'][i-1]
        if not k.startswith('control'): print(k[:26],R[k]['line'][:125],'\n     A',V[0].get(i,'-')[:90],'| B',V[1].get(i,'-')[:90])
