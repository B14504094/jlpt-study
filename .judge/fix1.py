# -*- coding: utf-8 -*-
"""Fixes for authored questions that failed the two judges. Each call rewrites one question in content/ in place."""
import io,json,re,glob
P=lambda s: re.sub(r'\{([^|}]*)\|[^}]*\}',r'\1',s)
files={}
def load(f):
    if f not in files:
        s=io.open(f,encoding='utf-8',newline='').read(); files[f]=[s.replace('\r\n','\n'),'\r\n' in s]
    return files[f]
ALL=glob.glob('content/grammar/*/lesson-*.json')+glob.glob('content/topics/*/*.json')+glob.glob('content/checkpoint/*.json')+glob.glob('content/listening/*/*.json')+glob.glob('content/reading/*/*.json')
for f in ALL: load(f)
D=json.JSONDecoder()
def idspan(i):
    for f,(s,_) in files.items():
        m=s.find('"id": "%s"'%i)
        if m>=0:
            st=s.rfind('{',0,m); o,e=D.raw_decode(s[st:]); return f,st,st+e,o
    raise KeyError(i)
def objspan(s,st,en,key,n):
    """the n-th object of the array `key` inside s[st:en]"""
    m=re.compile('"%s": \\['%key).search(s,st,en); p=m.end()
    for k in range(n+1):
        p=s.index('{',p); o,e=D.raw_decode(s[p:]); 
        if k==n: return p,p+e,o
        p+=e
J=lambda v: json.dumps(v,ensure_ascii=False)
def put(f,a,b,old,new):
    blk=files[f][0][a:b]
    assert blk.count(J(old))==1,(f,old,blk.count(J(old)))
    files[f][0]=files[f][0][:a]+blk.replace(J(old),J(new))+files[f][0][b:]
def change(where,o,opts=None,ans=None,**kw):
    """opts: {old option (plain) : new option}; kw: ja, en, zhHant, ask, translation, explain: new values"""
    def span(): return where()
    for old,new in (opts or {}).items():
        f,a,b,o=span(); raw=[x for x in o['options'] if isinstance(x,str) and P(x)==old]
        assert len(raw)==1,(old,o['options']); put(f,a,b,raw[0],new)
    for k,v in kw.items():
        f,a,b,o=span()
        if isinstance(v,tuple):
            for l,x in zip(('en','zhHant'),v):
                if x is None: continue
                f,a,b,o=span(); put(f,a,b,o[k][l],x)
        else: put(f,a,b,o[k],v)
    if ans is not None:
        f,a,b,o=span(); blk=files[f][0][a:b]; assert blk.count('"answer": %d'%o['answer'])==1
        files[f][0]=files[f][0][:a]+blk.replace('"answer": %d'%o['answer'],'"answer": %d'%ans)+files[f][0][b:]
def q(i,opts=None,**kw): change(lambda: idspan(i),None,opts,**kw)
def sub(i,key,n,opts=None,**kw):
    def w():
        f,a,b,o=idspan(i); p,e,x=objspan(files[f][0],a,b,key,n); return f,p,e,x
    if 'furigana' in kw: kw={'ja':P(kw['furigana']),**kw}
    change(w,None,opts,**kw)
def fill(i,n,opts=None,**kw): sub(i,'fill',n,opts,**kw)
def order(i,n,block):
    f,a,b,o=idspan(i); p,e,x=objspan(files[f][0],a,b,'order',n)
    files[f][0]=files[f][0][:p]+block+files[f][0][e:]
def blank(i,n,opts,explain=None): sub(i,'blanks',n,opts,**({'explain':explain} if explain else {}))
def delete(i):
    f,a,b,o=idspan(i); s=files[f][0]
    m=re.compile(r'\s*,').match(s,b)
    if m: 
        ws=re.compile(r'\s*').match(s,m.end()).end(); files[f][0]=s[:a]+s[ws:]
    else:
        c=s.rindex(',',0,a); assert s[c+1:a].strip()=='' ,i; files[f][0]=s[:c]+s[b:]
def save():
    for f,(s,crlf) in files.items():
        json.loads(s); t=s.replace('\n','\r\n') if crlf else s
        if io.open(f,encoding='utf-8',newline='').read()!=t: io.open(f,'w',encoding='utf-8',newline='').write(t); print('wrote',f)
