"""Batches where one judge flagged far less than the other: python .judge/lenient.py <set>"""
import json,os,re,sys
for s in sys.argv[1:]:
    for b in json.load(open(f'.judge/{s}/index.json',encoding='utf-8')):
        n={}
        for J in 'AB':
            f=f".judge/{s}/{b['batch']}.{J}.txt"
            if os.path.exists(f): n[J]=sum(bool(re.match(r'\s*(\d+)\.?\s+x\b',l)) and not b['keys'][int(re.match(r'\s*(\d+)',l).group(1))-1].startswith('control') for l in open(f,encoding='utf-8'))
        if len(n)==2 and max(n.values())>=10 and min(n.values())*3<max(n.values()): print(s,b['batch'],b['type'],len(b['keys']),n)
