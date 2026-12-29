"""Seated joints: overlap volume between each pair of parts. Threads and squeezed seals may touch, bodies may not."""
import cadquery as cq; from parts_pneu import P
g=lambda n:P[n][0]; up=lambda s,z:s.translate((0,0,z))
def rot(s,a): return s.rotate((0,0,0),(0,1,0),a)
fr1=up(rot(up(g('ga_stem'),8),90),10); ow=lambda n:up(rot(up(g(n),8),-90),10)
J={'tank port':[('tank',up(g('tank'),-120)),('ok14',g('ok14')),('ok14_seal',g('ok14_seal')),('reducer',g('reducer'))],
'adapter/distributor':[('reducer',up(g('reducer'),-7.1)),('fr_ring',g('fr_ring')),('fr_seal',g('fr_seal')),('fr',g('fr'))],
'adapter/6mm':[('reducer',up(g('reducer'),-7.1)),('qs_ring',g('qs_ring')),('qs6',g('qs6_body')),('tube',up(g('t6'),-.6)),('rel',g('qs6_rel')),('claw',g('qs6_claw')),('seal',g('qs6_seal'))],
'distributor sides':[('fr',g('fr')),('gauge',fr1),('ow',ow('ow_body')),('ol18',up(rot(up(g('ol18'),8),90),10)),('poppet',ow('ow_poppet'))],
'cylinder':[('cap',up(g('cap'),-13.5)),('qs_ring',g('qs_ring')),('qs6',g('qs6_body'))],
'gauge ring':[('ol18',g('ol18')),('ol18_seal',g('ol18_seal')),('stem',g('ga_stem'))],
'valve':[('valve',g('v_block')),('npt',g('npt_body')),('tape',g('npt_tape')),('rel',g('npt_rel')),('claw',g('npt_claw')),('tube',up(g('t6'),3.4))]}
for j,L in J.items():
    for i in range(len(L)):
        for k in range(i+1,len(L)):
            v=sum(s.Volume() for s in L[i][1].intersect(L[k][1]).vals() if hasattr(s,'Volume')); 
            if v>.05: print(f'{j:22s} {L[i][0]:10s} {L[k][0]:10s} {v:7.2f} mm3')
print('done')
