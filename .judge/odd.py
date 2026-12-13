import json,re
from collections import Counter
R={r['key']:r for r in json.load(open('.judge/words/rows.json',encoding='utf-8'))}
V={v['id']:v['word'] for l in '12345' for v in json.load(open(f'src/data/vocab/n{l}.json',encoding='utf-8'))}
tot=Counter(); ok=Counter(); tags=Counter()
for b in json.load(open('.judge/words/index.json',encoding='utf-8')):
    if b['type']!='odd': continue
    P=[{int(re.match(r'\s*(\d+)',l)[1]):l for l in open(f".judge/words/{b['batch']}.{J}.txt",encoding='utf-8') if l.strip()} for J in 'AB']
    for i,k in enumerate(b['keys'],1):
        if k.startswith('control'): continue
        bad=set()
        for p in P:
            m=re.match(r'\s*\d+\.?\s+x\s+([^|]*)',p[i]); bad|=set(re.sub('[^a-e v-z]','',m[1])) if m else set()
        d=R[k]['data']; lv=R[k]['level']; tot[lv]+=1
        ins=sum(c not in bad for c in 'bcde'[:len(d['in'])]); outs=sum(c not in bad for c in 'vwxyz'[:len(d['out'])])
        good='a' not in bad and ins>=3 and outs>=1
        ok[lv]+=good; tags[d['tag'],good]+=1
print(dict(tot),dict(ok)); print(sorted(tags.items()))
