"""Outline rule shared with Mechanical concepts: draw an edge only where the surfaces beside it meet at more than 28 degrees.
Open edges are cut lines, so they get one too. Tangent edges, where a flat face runs into a rounded corner, get no line. Rewrites the "e" lists in parts.json. Run it after export_pneu.py."""
import json,base64,math,os,numpy as np
F=os.path.join(os.path.dirname(os.path.abspath(__file__)),'parts.json'); P=json.load(open(F)); B=lambda s,t:np.frombuffer(base64.b64decode(s),t); C=math.cos(math.radians(28))
for n,p in P.items():
    v=B(p['v'],'<u2').reshape(-1,3); N=B(p['n'],'i1').reshape(-1,3).astype(float); N/=np.linalg.norm(N,axis=1,keepdims=True).clip(1); t=B(p['i'],'<u2').reshape(-1,3); old=len(B(p['e'],'<u2'))//6
    _,w=np.unique(v,axis=0,return_inverse=True); w=w.ravel(); D={}
    for a,b in ((0,1),(1,2),(2,0)):
        for i,j in zip(t[:,a],t[:,b]):
            x,y=w[i],w[j]
            if x!=y: D.setdefault((x,y) if x<y else (y,x),[]).append((i,j) if x<y else (j,i))
    out,one=[],0
    for L in D.values():
        if len(L)==1: one+=1; out.append([*v[L[0][0]],*v[L[0][1]]]); continue
        if min(max(N[L[0][k]]@N[m[k]] for k in (0,1)) for m in L[1:])<C: out.append([*v[L[0][0]],*v[L[0][1]]])
    if n in ('cyl_body','cyl_rod'):  # the barrel wall is 0.7 mm thick, so bore and piston edges bled through it. Move them 0.8 mm inward.
        q=np.array(out,float).reshape(-1,3)*p['s']+p['o']; r=np.hypot(q[:,1],q[:,2]); k=(q[:,0]>-106)&(q[:,0]<-50)&(r>9.9)&(r<10.1); q[k,1:]*=.92; out=np.rint((q-p['o'])/p['s']).clip(0,65535).reshape(-1,6)
    p['e']=base64.b64encode(np.array(out,'<u2').tobytes()).decode(); print(f'{n:10} outlines {old:5} to {len(out):5}, open edges {one}')
json.dump(P,open(F,'w'),separators=(',',':'))
