import os,re,gzip,glob,sys
t=g=c=0
for f in glob.glob('dist/assets/*.js'):
    b=open(f,'rb').read()
    if re.search(rb'"id":"n1-v-\d+","level":"N1"',b[:400]):
        t+=len(b); g+=len(gzip.compress(b)); c+=1
        s=re.sub(rb',"checked":\{.*?\}\}(?=,\{"id"|\]`)',b'}',b,flags=re.S)
        globals().setdefault('p',[0,0]); p[0]+=len(s); p[1]+=len(gzip.compress(s))
print(c,t,g,'without checked',p)
