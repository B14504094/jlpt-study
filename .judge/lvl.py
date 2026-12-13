import glob,re,collections
t=collections.Counter();c=collections.Counter()
for f in glob.glob('dist/assets/*.js'):
    b=open(f,'rb').read(); m=re.search(rb'"id":"(n\d)-([vgk])-',b[:600])
    if m and b'JSON.parse' in b[:40]: t[m[1],m[2]]+=len(b); c[m[1],m[2]]+=1
print({k:(t[k],c[k]) for k in sorted(t)})
