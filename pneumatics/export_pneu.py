"""Tessellate parts_pneu.py plus the kit meshes and pack them for pneumatics3d.js. Usage: export_pneu.py KIT.PKL COMPS.PKL OUTDIR"""
import sys,json,base64,pickle,os,numpy as np,cadquery as cq
from parts_pneu import P
kit=pickle.load(open(sys.argv[1],'rb')); comps=pickle.load(open(sys.argv[2],'rb')); out=sys.argv[3]
FINE={'tank':.22,'ga_case':.2,'ga_dial':.2,'ow_spring':.8,'v_spring':.9}
def tess(s,ang=.3,tol=.04):
    V=[];N=[];T=[];E=[];off=0; sh=cq.Compound.makeCompound(s.vals())
    for f in sh.Faces():
        vs,ts=f.tessellate(tol,ang)
        if not ts: continue
        vv=np.array([v.toTuple() for v in vs]);tt=np.array(ts);nn=np.zeros_like(vv);a,b,c=vv[tt[:,0]],vv[tt[:,1]],vv[tt[:,2]];fn=np.cross(b-a,c-a)
        for j in range(3): np.add.at(nn,tt[:,j],fn)
        l=np.linalg.norm(nn,axis=1);l[l==0]=1;V.append(vv);N.append(nn/l[:,None]);T.append(tt+off);off+=len(vv)
    # feature edges: shared by two faces that meet at an angle. Seams are dropped.
    for e in sh.Edges():
        g=e.geomType()
        fs=e.ancestors(sh,'Face').Faces() if hasattr(e,'ancestors') else []
        if len(fs)==1: continue
        m=2 if g=='LINE' else min(64,max(6,int(np.ceil(e.Length()/max(.6,ang*(e.radius() if g=='CIRCLE' else 3))))+1))
        ps=np.array([p.toTuple() for p in e.positions(np.linspace(0,1,m))]);E+=[np.r_[ps[i],ps[i+1]] for i in range(m-1)]
    return np.vstack(V),np.vstack(N),np.vstack(T),np.array(E).reshape(-1,6)
A={}
os.makedirs(out+'/step',exist_ok=True)
for n,(s,k) in P.items():
    A[n]=(k,)+tess(s,FINE.get(n,.36)); cq.exporters.export(s if len(s.vals())==1 else cq.Workplane(obj=cq.Compound.makeCompound(s.vals())),f'{out}/step/{n}.step')
for n,k in(('cyl_body','steel_s'),('cyl_rod','steel'),('cyl_nut','steel')): _,_,_,_,V,N,T,E=kit[n]; A[n]=(k,V,N,T,E)
tk=[c for t in comps.values() for c in t if '(KL)' in c[0]][0]; import trimesh
tm=trimesh.Trimesh(tk[1],tk[2],process=True); tm.fix_normals()
fn=tm.face_normals;vn=tm.vertex_normals;c=vn[tm.faces];nn=np.where((c*fn[:,None]).sum(2,keepdims=True)>.8,c,fn[:,None]).reshape(-1,3)
pts=np.c_[tm.triangles.reshape(-1,3).round(3),nn.round(2)];u,i=np.unique(pts,axis=0,return_inverse=True);e=tm.face_adjacency_edges[tm.face_adjacency_angles>.6]
A['clip']=('steel',u[:,:3],u[:,3:],i.reshape(-1,3),np.c_[tm.vertices[e[:,0]],tm.vertices[e[:,1]]])
b=lambda a:base64.b64encode(a.tobytes()).decode(); J={}; nt=0
for n,(k,V,N,T,E) in A.items():
    lo=V.min(0);sc=max((V.max(0)-lo).max(),1e-6)/65000;q=lambda X:np.round((X-lo)/sc).clip(0,65535).astype('<u2');assert len(V)<65536,n
    l=np.linalg.norm(N,axis=1,keepdims=True);l[l==0]=1
    J[n]=dict(k=k,o=[round(float(x),4) for x in lo],s=float(f'{sc:.6g}'),v=b(q(V)),n=b(np.round(N/l*127).astype('i1')),i=b(T.astype('<u2')),e=b(q(E.reshape(-1,3))));nt+=len(T)
json.dump(J,open(out+'/src/parts.json','w'),separators=(',',':'));print(len(J),'parts',nt,'tris',os.path.getsize(out+'/src/parts.json')//1024,'KB')
top=sorted(((len(json.dumps(v))//1024,k) for k,v in J.items()),reverse=True)[:10];print(top)
