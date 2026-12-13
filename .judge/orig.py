import json,re
B={}
for l in '54321':
    for v in json.load(open(f'src/data/vocab/n{l}.json',encoding='utf-8')): B[v['id']]=v
G=[set('これ それ あれ どれ'.split()),set('この その あの どの'.split()),set('ここ そこ あそこ どこ'.split()),set('こちら そちら あちら どちら こっち そっち あっち どっち'.split())]
bad=0
for l in '54321':
    d=json.load(open(f'src/data/checked/n{l}.json',encoding='utf-8'))['vocab']
    for i,x in d.items():
        v=B[i]; cx=x.get('cx')
        if not cx: 
            if v['example']['ja'] in('あれは日本の車です。','お母さんはお元気ですか。'): print('NO BLANK',v['word'],v['example']['ja'])
            continue
        W=[B[o]['word'] for o in cx]
        if re.search('日本の車です|お元気ですか',v['example']['ja']): print(v['word'],v['example']['ja'],W)
        for g in G:
            if v['word'] in g and g&set(W): bad+=1; print('BAD',v['word'],W)
        ppl=[w for w in W if re.search('友達|お母|お父|先生|兄|姉|妹|弟|[^空]人$|彼|私|学生',w)]
        if ppl: print('person?',v['word'],v['example']['ja'],ppl)
print('bad',bad)
