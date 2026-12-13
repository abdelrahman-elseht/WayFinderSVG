import sys,json
def edit(path, pairs):
    s=open(path,'rb').read().decode('utf-8')
    crlf='\r\n' in s
    for old,new in pairs:
        if crlf: old=old.replace('\n','\r\n'); new=new.replace('\n','\r\n')
        n=s.count(old)
        if n!=1: raise SystemExit(f'{path}: expected 1 match, got {n} for: {old[:80]!r}')
        s=s.replace(old,new)
    open(path,'wb').write(s.encode('utf-8'))
