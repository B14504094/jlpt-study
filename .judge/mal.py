import json,re
R=[r for s in ['words','kanji'] for r in json.load(open(f'.judge/{s}/rows.json',encoding='utf-8'))]
bad=re.compile(r'[゛゜]|[っッ][らりるれろなにぬねのまみむめもやゆよあいうえおゃゅょん]|^[んっゃゅょー]|っ$|[うくぐすずつぬふぶむゆるあえおかがこごさざそぞただとどなのはばぱほぼぽまもやよらろわをん][ゃゅょ]')
from collections import Counter
c=Counter();ex={}
for r in R:
    for part in ([r['w']] if r['type'] not in('kanjiword',) else [r['w']]):
        for o in part:
            if isinstance(o,str) and bad.search(o):
                c[(r['type'],bad.search(o).group())]+=1; ex.setdefault(bad.search(o).group(),[]).append((r['key'],r['a'],o))
print(sum(c.values()),c.most_common(25))
for k,v in list(ex.items())[:14]: print(k,len(v),v[:3])
