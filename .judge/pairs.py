import re,json
from collections import Counter
tot=Counter()
for n in range(161,183):
    b=f'batch-{n}'; Q={}
    for l in open(f'.judge/words/{b}.txt',encoding='utf-8'):
        m=re.match(r'(\d+)\. (.*)',l)
        if m: Q[int(m[1])]={int(x):w for x,w in re.findall(r'(\d+)=(\S+)',m[2])}
    P={}
    for J in 'AB':
        try: f=open(f'.judge/words/{b}.{J}.txt',encoding='utf-8')
        except FileNotFoundError: continue
        P[J]=set()
        for l in f:
            m=re.match(r'\s*(\d+)\.?\s+(ok|x)\b\s*([^|]*)',l)
            if not m or m[2]=='ok': continue
            for a,c in re.findall(r'(\d+)-(\d+)',m[3]):
                q=int(m[1]); a,c=int(a),int(c)
                if a not in Q[q] or c not in Q[q] or a==c: tot[J,'invalid']+=1; print('INVALID',b,J,l.strip()[:120])
                P[J].add((q,min(a,c),max(a,c)))
    if len(P)==2: print(b,'A',len(P['A']),'B',len(P['B']),'both',len(P['A']&P['B']))
print(tot)
import sys
if len(sys.argv)>1:
    for n in map(int,sys.argv[1:]):
        b=f'batch-{n}'; Q={}
        for l in open(f'.judge/words/{b}.txt',encoding='utf-8'):
            m=re.match(r'(\d+)\. (.*)',l)
            if m: Q[int(m[1])]={int(x.split('=')[0]):x for x in m[2].split(' ｜ ')}
        P={}
        for J in 'AB':
            P[J]=set()
            for l in open(f'.judge/words/{b}.{J}.txt',encoding='utf-8'):
                m=re.match(r'\s*(\d+)\.?\s+x\s+([^|]*)',l)
                if m: P[J]|={(int(m[1]),*sorted(map(int,p))) for p in re.findall(r'(\d+)-(\d+)',m[2])}
        for J,o in ('AB','BA'):
            for q,a,c in sorted(P[J]-P[o]): print(n,'only',J,'|',Q[q][a][:60],'<>',Q[q][c][:60])
