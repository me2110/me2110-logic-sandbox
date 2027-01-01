"""ME2110 pneumatic circuit parts, CadQuery. Units mm.
Every threaded fitting is drawn on +Z with z = 0 at the face of the port it screws into, seated.
A sealing ring sits from z = 0 up, so the metal shoulder starts above it. The thread runs to -Z.
Dimensions: SolidWorks kit files (tank, distributor, QS and QSK fittings, gauge, cylinder) and the Festo sheets for the
BOM part numbers. Threads are drawn as rings, not helices. The 3V210-08 body and the NPT fitting are representative."""
import cadquery as cq, math
P={}
def put(n,s,k): P[n]=(s if isinstance(s,cq.Workplane) else cq.Workplane(obj=s),k)
def rev(pts): return cq.Workplane('XZ').polyline(pts).close().revolve(360,(0,0,0),(0,1,0))
def cyl(r,z0,z1): return cq.Workplane('XY').workplane(offset=z0).circle(r).extrude(z1-z0)
def tubeS(ro,ri,z0,z1): return cyl(ro,z0,z1).cut(cyl(ri,z0-1,z1+1))
def hexa(af,z0,z1,ch=.6):
    h=cq.Workplane('XY').workplane(offset=z0).polygon(6,af/math.cos(math.pi/6)).extrude(z1-z0)
    r=af/2/math.cos(math.pi/6); return h.intersect(rev([(0,z0),(r-ch,z0),(r+.01,z0+ch*.6),(r+.01,z1-ch*.6),(r-ch,z1),(0,z1)]))
G18=(4.86,4.28,.907); G14=(6.58,5.72,1.337); NPT=(6.80,5.72,1.411); TAPER=1/32
def zig(R,r,p,z0,z1,taper=0,g=0):
    """thread outline from z0 down to z1: list of (radius, z). Crests at z = -k p, the same phase for screw and port."""
    k0=math.ceil(-z0/(p/2)); out=[]; k=k0
    while -k*p/2>=z1-1e-6:
        z=-k*p/2; out.append(((R if k%2==0 else r)+g+taper*z,z)); k+=1
    return out
def male(th,z0,z1,bore,taper=0,ch=.7):
    R,r,p=th; z=zig(R,r,p,z0,z1+ch,taper); last=z[-1][1]
    return rev([(bore,z0),(r+taper*z0,z0)]+z+[(r+taper*last-.15,min(last-.15,z1+.3)),(r-.45+taper*z1,z1),(bore,z1)])
def port(th,depth,taper=0,g=.12,drill=0,db=None):
    """solid to cut: threaded hole from z=0 to -depth, chamfered mouth"""
    R,r,p=th; z=zig(R,r,p,-.45,-depth,taper,g); 
    return rev([(0,.5),(R+.35,.5),(R+.35,0),(z[0][0],-.45)]+z+[(r+g+taper*-depth,-depth-.05),(0,-depth-.05)]).union(cyl(db or r,-depth-drill,-depth+.2) if drill else cyl(.5,-depth,-depth+.1))
# ---- sealing rings
put('ok14',tubeS(9.15,7.75,0,2.1).faces('>Z or <Z').chamfer(.25),'ring_pa'); put('ok14_seal',rev([(6.62,.15),(7.0,0),(7.75,0),(7.75,2.1),(7.0,2.1),(6.62,1.95)]),'seal')
put('ol18',tubeS(6.5,5.75,.25,1.45),'alu'); put('ol18_seal',rev([(5.0,.2),(5.3,0),(5.75,0),(5.75,1.7),(5.3,1.7),(5.0,1.5)]),'seal')
put('fr_ring',tubeS(6.58,5.75,0,1.6),'ring_pa'); put('fr_seal',rev([(4.95,.1),(5.1,0),(5.75,0),(5.75,1.6),(5.1,1.6),(4.95,1.5)]),'seal')
put('qs_ring',rev([(4.92,.15),(5.1,0),(6.2,0),(6.45,.25),(6.45,1.3),(4.92,1.3)]),'seal')
# a worn ring for the condition check: nick out of the lip, flat spot
put('ok14_cut',P['ok14_seal'][0].cut(cq.Workplane('XY').box(3.4,1.1,3).translate((7.2,0,1.6))).cut(cq.Workplane('XY').box(3.4,.8,3).rotate((0,0,0),(0,0,1),35).translate((5.9,4.1,1.9))),'seal')
# ---- brass adapter, NPFC-R-G14-G18-MF: 17 mm hex, 8 mm stem, 13 mm overall
put('reducer',hexa(17,2.1,7.1).union(male(G14,2.1,-5.9,3)).cut(cyl(4.4,-6.5,7.5)).union(tubeS(5.6,4.3,-5.85,2.2)).cut(port(G18,12.9).translate((0,0,7.1))),'brass')
# ---- distributor FR-1/8-A/I: 16 mm cube, male stem, two female ports on the sides
fr=cq.Workplane('XY').box(16,16,16).edges().chamfer(.8).translate((0,0,10)).union(cyl(7,1.6,2.2)).union(male(G18,1.7,-4.8,2)).cut(cyl(2,-6,10))
for s in(90,-90): fr=fr.cut(port(G18,8.2).translate((0,0,8)).rotate((0,0,0),(0,1,0),s).translate((0,0,10)))
put('fr',fr,'blue_alu')
# ---- 6 mm push-in fitting QS-G1/8-6, 13 mm hex, 16.4 mm above the port, tube seats 17 mm deep
def push(rt,top,stem,wall,hx,bore,zs,name,body_r=5.9):
    b=hexa(13,1.3,hx).union(cyl(body_r,hx-.1,top-3.4)).union(male(G18,1.4,stem,bore)); b=b.cut(cyl(bore,stem-1,top)).cut(cyl(rt+.08,zs,top)).cut(cyl(rt+1.15,hx-3.1,hx-1.3)).cut(cyl(rt+1.6,hx-.4,top-4.4)).cut(cyl(rt+1.15,top-4.5,top))
    put(name+'_body',b,'nickel')
    put(name+'_seal',rev([(rt,hx-2.9),(rt+.5,hx-3.05),(rt+1.13,hx-3.05),(rt+1.13,hx-1.35),(rt+.5,hx-1.35),(rt,hx-1.5)]),'seal')
    c=rev([(rt-.05,hx-.1),(rt+.25,hx-.3),(rt+1.5,hx+1.6),(rt+1.5,hx+2.1),(rt+1.2,hx+2.1)])
    for a in(0,45,90,135): c=c.cut(cq.Workplane('XY').box(20,.5,3).translate((0,0,hx-.2)).rotate((0,0,0),(0,0,1),a))
    put(name+'_claw',c,'steel')
    put(name+'_rel',rev([(rt+.12,hx+1.2),(rt+.75,hx+2.3),(rt+1.0,hx+2.6),(rt+1.0,top-1.9),(body_r,top-1.9),(body_r,top-.4),(body_r-.4,top),(rt+.5,top),(rt+.12,top-.4)]),'pom')
push(3,16.4,-4.2,0,6.1,2.5,-.6,'qs6')
# ---- 4 mm one-way fitting, drawn from the QSK-G1/8-4 in the kit CAD. The BOM lists McMaster 5225K452, confirmed BSP
b=hexa(13,1.3,9.7).union(cyl(4.9,9.6,15.4)).union(male(G18,1.4,-5.1,2.8)).cut(cyl(1.6,-6,20)).cut(cyl(2.8,-3.6,4.2)).cut(cyl(2.08,5.6,20)).cut(cyl(3.15,6.7,8.5)).cut(cyl(3.6,9.4,13.6)).cut(cyl(3.15,13.5,20))
put('ow_body',b,'nickel'); put('ow_seal',rev([(2,6.9),(2.5,6.75),(3.13,6.75),(3.13,8.45),(2.5,8.45),(2,8.3)]),'seal')
c=rev([(1.95,9.7),(2.25,9.5),(3.5,11.4),(3.5,11.9),(3.2,11.9)]); 
for a in(0,45,90,135): c=c.cut(cq.Workplane('XY').box(20,.4,3).translate((0,0,9.6)).rotate((0,0,0),(0,0,1),a))
put('ow_claw',c,'steel'); put('ow_rel',rev([(2.1,11),(2.75,12.1),(3,12.4),(3,16.5),(4.9,16.5),(4.9,18),(4.5,18.4),(2.5,18.4),(2.1,18)]),'pom')
put('ow_poppet',cyl(2.2,2.0,3.4).union(cyl(1.15,3.3,5.4)).union(cyl(1.0,-1.5,2.1)),'brass'); put('ow_oring',cq.Workplane('XZ').center(1.95,3.75).circle(.42).revolve(360,(-1.95,0,0),(-1.95,1,0)),'seal')
s=None
for i in range(4): 
    t=cq.Workplane('XZ').center(2.25,-2.9+i*1.25).circle(.25).revolve(360,(-2.25,0,0),(-2.25,1,0)); s=t if s is None else s.union(t)
put('ow_spring',s,'steel')
# ---- gauge MA-40-10-1/8: 14 mm hex, G1/8 stem, 39 mm case
put('ga_stem',hexa(14,1.7,10.8).union(male(G18,1.8,-8.3,1.2)).cut(cyl(1.2,-9,5)),'brass')
put('ga_case',cyl(19.5,10.7,35.7).edges('>Z').chamfer(.6).edges('<Z').fillet(2.2).cut(cyl(17.6,33.6,40)),'black')
d=cyl(17.6,32.6,33.7); put('ga_dial',d,'white')
t=None
for i in range(41):
    a=math.radians(225-270*i/40); maj=i%8==0; L=3.4 if maj else 1.9; w=.55 if maj else .28
    q=cq.Workplane('XY').box(L,w,.12).translate((15.9-L/2,0,33.75)).rotate((0,0,0),(0,0,1),math.degrees(a)); t=q if t is None else t.add(q)
put('ga_ticks',cq.Workplane(obj=cq.Compound.makeCompound(t.vals())),'ink')
put('ga_needle',cq.Workplane('XY').polyline([(-4,-.7),(-4,.7),(0,.9),(13.6,.18),(13.6,-.18),(0,-.9)]).close().extrude(.35).translate((0,0,34.1)).union(cyl(1.7,33.75,34.9)),'red')
# ---- valve port fitting, 1/4 NPT to 6 mm push-in. z=0 is the valve face at wrench tight, about 2 threads stay out
R,r,p=NPT; TG=.3 # valve thread gap, drawn oversize so the tape shows in a section
nb=hexa(14,3.2,9.2).union(cyl(6.4,9.1,17.5)).union(male(NPT,3.3,-8.4,2.5,TAPER)).cut(cyl(2.5,-9,20)).cut(cyl(3.08,3.4,20)).cut(cyl(4.15,6.2,8)).cut(cyl(4.6,8.8,16.4)).cut(cyl(4.15,16.3,20)); put('npt_body',nb,'nickel')
put('npt_seal',rev([(3,6.4),(3.5,6.25),(4.13,6.25),(4.13,7.95),(3.5,7.95),(3,7.8)]),'seal')
c=rev([(2.95,9.1),(3.25,8.9),(4.5,10.8),(4.5,11.3),(4.2,11.3)])
for a in(0,45,90,135): c=c.cut(cq.Workplane('XY').box(20,.5,3).translate((0,0,9)).rotate((0,0,0),(0,0,1),a))
put('npt_claw',c,'steel'); put('npt_rel',rev([(3.12,10.4),(3.75,11.5),(4,11.8),(4,18.6),(6.2,18.6),(6.2,20.1),(5.8,20.5),(3.5,20.5),(3.12,20.1)]),'pom')
zz=zig(R,r,p,2.6,-6.9,TAPER); put('npt_tape',rev([(a+TG-.02,z) for a,z in zz]+[(a+.02,z) for a,z in reversed(zz)]),'tape')
R,r,p=G18; zz=zig(R,r,p,.0,-3.4); put('g_tape',rev([(a+.11,z) for a,z in zz]+[(a+.01,z) for a,z in reversed(zz)]),'tape')
# loose shreds that tape leaves on a parallel thread and across the ring seat
put('g_shred',rev([(4.95,.02),(5.9,.02),(6.4,.45),(5.9,.86),(4.95,.8)]).cut(cq.Workplane('XY').box(20,20,4).translate((-10.8,0,0))),'tape')
# ---- 3V210-08 valve: 67 x 22 x 35 body, 112 long with the coil. A on one side, P and R on the other
vb=cq.Workplane('XY').box(67,22,35).edges('|X').chamfer(.8)
vb=vb.cut(port(NPT,10.2,TAPER,TG,3,4).translate((0,0,17.5)))
for x in(-11.5,11.5): vb=vb.cut(port(NPT,10.2,TAPER,TG,3,4).rotate((0,0,0),(1,0,0),180).translate((x,0,-17.5)))
for x in(-25.5,25.5): vb=vb.cut(cq.Workplane('XZ').center(x,8).circle(2.1).extrude(30,both=True))
put('v_body',vb,'alu')
put('v_end',cq.Workplane('XY').box(6,22,33).edges('|X').chamfer(1).translate((-36.5,0,0)).union(cq.Workplane('XY').box(12,22,33).edges('|X').chamfer(1).translate((39.5,0,0))),'grey')
put('v_coil',cq.Workplane('XY').box(27,22.5,28).edges('|X').fillet(1.5).translate((59,0,2)).union(cq.Workplane('XY').box(20,16,9).edges('|Z').fillet(1.5).translate((59,0,20))),'black')
# the same body cut for the air flow view: a through bore with a sliding spool. Port functions are from the valve literature, the inside is representative.
vf=cq.Workplane('XY').box(67,22,35).edges('|X').chamfer(.8).cut(cq.Workplane('YZ').circle(5.6).extrude(40,both=True))
for x,z,a in((0,17.5,0),(-11.5,-17.5,180),(11.5,-17.5,180)): vf=vf.cut(port(NPT,10.2,TAPER,TG).union(cyl(2,-14,-9)).rotate((0,0,0),(1,0,0),a).translate((x,0,z)))
put('v_flow',vf,'alu')
# spool, drawn in the closed position: the neck joins A (x = 0) to R (x = 11.5). It slides 6.5 mm toward the spring to join P (x = -11.5) to A.
RX90=lambda s:s.rotate((0,0,0),(0,1,0),90)
sp=[(0,-20),(5.5,-20)]; seals=(-18,-8.3,14.8,21)
for z in seals: sp+=[(5.5,z-.7),(4.4,z-.7),(4.4,z+.7),(5.5,z+.7)]
sp=sp[:10]+[(5.5,-7),(2.2,-7),(2.2,13.5),(5.5,13.5)]+sp[10:]+[(5.5,23),(0,23)]
put('v_spool',RX90(rev(sp)),'black')
put('v_sseal',cq.Workplane(obj=cq.Compound.makeCompound([RX90(tubeS(5.6,4.4,z-.68,z+.68)).val() for z in seals])),'seal')
# return spring, 1 mm long per unit so the view can stretch it
put('v_spring',cq.Workplane(obj=cq.Compound.makeCompound([cq.Solid.makeTorus(3.9,.55,cq.Vector(x,0,0),cq.Vector(1,0,.25)) for x in(.8,3.2,5.6,8,10.4,12.8)])),'steel')
# a wedge of the valve for close-ups
put('v_block',cq.Workplane('XY').box(24,22,20).edges('|Z').chamfer(.8).translate((0,0,-10)).cut(port(NPT,10.2,TAPER,TG,8,4)),'alu')
# ---- tank CRVZS-0.4: outline measured from the kit SolidWorks file, G1/4 port in both ends
o=[(9.5,120),(9.5,118),(8.5,117.6),(8.5,109),(9.2,107.1),(10.2,106.3),(11.5,106),(14.85,106),(14.85,100),(15.5,99.8),(15.5,98.6),(16.1,97.6),(17.5,97),(18.7,96.6),(25.9,84.4),(26,83.5)]
i=[(24,83.2),(12.5,97),(12.5,97.5),(5.72,97.6)]
def tank(z0): 
    m=lambda a:[(x,-z) for x,z in reversed(a)]
    return o+(m(o)) , i
ro,_=tank(0); body=rev([(0,120)]+o+[(x,-z) for x,z in reversed(o)]+[(0,-120)])
cav=rev([(0,97.6)]+[(5.72,97.6)]+[(12.5,97.5),(12.5,97),(24,83.2)]+[(24,-83.2),(12.5,-97),(12.5,-97.5),(5.72,-97.6),(0,-97.6)])
tk=body.cut(cav)
for s in(0,180): tk=tk.cut(port(G14,12.2,drill=11,db=5.72).translate((0,0,120)).rotate((0,0,0),(1,0,0),s))
put('tank',tk,'steel_s')
# ---- cylinder cap, a short piece for the close-up. Port face is 13.5 mm from the axis, as in the kit CAD
cap=cq.Workplane('YZ').circle(13.5).extrude(13,both=True).union(cq.Workplane('XY').box(16,16,13.5).translate((0,0,6.75))).cut(cq.Workplane('YZ').circle(10).extrude(14)).cut(port(G18,7.5,drill=5,db=2).translate((0,0,13.5)))
put('cap',cap,'alu')
# ---- tee and tubing
te=cq.Workplane('YZ').circle(5.4).extrude(19,both=True).union(cyl(5.4,0,19)).cut(cq.Workplane('YZ').circle(2.2).extrude(30,both=True)).cut(cyl(2.2,0,30))
rel=[]
for ax,a in(((0,1,0),90),((0,1,0),-90),((0,1,0),0)):
    te=te.cut(cyl(3.08,4.5,30).rotate((0,0,0),ax,a)); rel.append(tubeS(5,3.1,18.9,21).rotate((0,0,0),ax,a).val())
put('tee',te,'black'); put('tee_rel',cq.Compound.makeCompound(rel),'pom')
put('t6',tubeS(3,2,0,40),'tube6'); put('t4',tubeS(2,1.25,0,40),'tube4')
ang=cq.Workplane('XY').box(30,30,20).translate((0,0,-10)).rotate((0,0,0),(0,1,0),24)
put('t6_bad',tubeS(3,2,-3,40).cut(ang),'tube6')
if __name__=='__main__':
    import sys
    bad=0
    for n,(s,k) in P.items():
        v=s.vals(); ns=sum(len(x.Solids()) for x in v); ok=all(x.isValid() for x in v)
        bb=s.combine().val().BoundingBox() if False else v[0].BoundingBox()
        flag='' if ok and (ns==1 or n in('ga_ticks','tee_rel')) else '  <-- CHECK'
        print(f"{n:11s} {k:9s} solids {ns:2d} valid {ok} z {bb.zmin:.1f}..{bb.zmax:.1f} x {bb.xmin:.1f}..{bb.xmax:.1f}{flag}")
