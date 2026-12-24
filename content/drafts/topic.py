"""Adds sections and questions to content/topics files in the way they are formatted, and marks questions free."""
import json,re
def fmt(o,ind=0,width=150):
    pad='  '*ind
    flat=lambda x: json.dumps(x,ensure_ascii=False) if not isinstance(x,dict) else '{ '+', '.join(f'{json.dumps(k)}: {flat(v)}' for k,v in x.items())+' }'
    if isinstance(o,dict):
        s=flat(o)
        if set(o)<={'en','zhHant'} and len(s)+2*ind<=width: return s
        return '{\n'+',\n'.join(f'{pad}  {json.dumps(k)}: {fmt(v,ind+1,width)}' for k,v in o.items())+f'\n{pad}}}'
    if isinstance(o,list):
        s='['+', '.join(flat(x) for x in o)+']'
        if len(s)+2*ind<=width and not any(isinstance(x,(dict,list)) and not (isinstance(x,dict) and set(x)<={'en','zhHant'} and False) for x in o): return s
        return '[\n'+',\n'.join(f'{pad}  {fmt(x,ind+1,width)}' for x in o)+f'\n{pad}]'
    return json.dumps(o,ensure_ascii=False)
def load(t,l):
    p=f'content/topics/{t}/{l}.json'; s=open(p,encoding='utf-8',newline='').read(); return p,s.replace('\r\n','\n')
def save(p,s):
    json.loads(s); open(p,'w',encoding='utf-8',newline='').write(s.replace('\n','\r\n'))
def mark(s,qid,value=True):
    """free: true after the answer of a question"""
    i=s.index(f'"id": "{qid}"'); j=s.index('"answer":',i); e=s.index('\n',j)
    assert '"free"' not in s[i:e+40]
    ind=re.search(r'[ ]*$',s[:j]).group(0)
    return s[:e]+f'\n{ind}"free": {"true" if value else "false"},'+s[e:]
def add_quiz(s,section,quizzes):
    """at the end of a section's quiz"""
    d=json.loads(s); q=[x for x in d['sections'] if x['id']==section][0]['quiz']; last=q[-1]['id']
    i=s.index(f'"id": "{last}"'); m=re.compile(r'\n        \}').search(s,i)
    return s[:m.end()]+''.join(',\n        '+fmt(x,4) for x in quizzes)+s[m.end():]
def section_for(s,section,reader):
    i=s.index(f'"id": "{section}"'); e=s.index('\n',s.index('"title"',i))
    if s[e-1]!=',': e=s.index('\n      },',e)+8
    return s[:e]+f'\n      "for": "{reader}",'+s[e:]
def add_section_after(s,section,new):
    d=json.loads(s); ids=[x['id'] for x in d['sections']]; k=ids.index(section)
    i=s.index(f'"id": "{section}"'); m=re.compile(r'\n    \}').search(s,i)
    return s[:m.end()]+',\n    '+fmt(new,2)+s[m.end():]
L=lambda en,zh:{'en':en,'zhHant':zh}
def Q(id,ask=None,ja=None,read=None,options=(),answer=0,translation=None,explain=None,free=None):
    q={'id':id}
    if ask:q['ask']=L(*ask)
    if ja:q['ja']=ja
    if read:q['read']=read
    q['options']=[x if isinstance(x,str) else L(*x) for x in options]; q['answer']=answer
    if translation:q['translation']=L(*translation)
    if free is not None:q['free']=free
    q['explain']=L(*explain); return q
