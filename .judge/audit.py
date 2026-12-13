import json,re,os,random,sys
s,typ,n,seed=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4])
rows={r['key']:r for r in json.load(open(f'.judge/{s}/rows.json',encoding='utf-8'))}
idx=json.load(open(f'.judge/{s}/index.json',encoding='utf-8'))
def rd(b,j):
    p=f'.judge/{s}/{b}.{j}.txt'
    if not os.path.exists(p): return {}
    return {int(m[1]):m[2] for l in open(p,encoding='utf-8') if (m:=re.match(r'\s*(\d+)\.?\s+(ok|x)\b',l))}
ok=[]
for b in idx:
    if b['type']!=typ: continue
    A,B=rd(b['batch'],'A'),rd(b['batch'],'B')
    ok+=[k for i,k in enumerate(b['keys'],1) if A.get(i)=='ok' and B.get(i)=='ok' and not k.startswith('control')]
random.seed(seed)
for k in random.sample(ok,min(n,len(ok))): print(k,rows[k]['line'][:int(sys.argv[5]) if len(sys.argv)>5 else 260])
