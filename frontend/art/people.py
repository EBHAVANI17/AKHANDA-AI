import sys
from lib import *
who,out,res,smp=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]);yaws=[float(x) for x in sys.argv[5].split(',')]
reset()
skins=dict(gym='#c98a5e',women='#d79a70',senior='#c58c66',youth='#b97a50')
skin=mat('skin',skins[who],.48,.25);dark=mat('dark','#23150f',.12,coat=1);white=mat('white','#f6f3ee',.3,coat=.5)
hairc=mat('hair',dict(gym='#241610',women='#2b1912',senior='#eceae6',youth='#1d1412')[who],.42,coat=.25)
lip=mat('lip',dict(women='#b8404f').get(who,'#8a3d35'),.4)
H=bpy.data.objects.new('H',None);bpy.context.collection.objects.link(H);H.location=(0,0,3.02)
Z=1.28 # head centre above the neck joint
def h(x,y,z):return(x,y,z+Z)
# head
blend([ell(h(0,0,.1),(1.06,1.0,1.08),skin,p=H),ell(h(0,-.12,-.42),(.86,.82,.72),skin,p=H),ell(h(1.04,.05,-.08),(.17,.12,.26),skin,p=H),ell(h(-1.04,.05,-.08),(.17,.12,.26),skin,p=H),
  ell(h(0,-1.03,-.17),(.15,.15,.135),skin,p=H),ell(h(.42,-.6,-.34),(.34,.28,.28),skin,p=H),ell(h(-.42,-.6,-.34),(.34,.28,.28),skin,p=H)],.04,6)
for s in(-1,1):
    ell(h(.37*s,-.93,.08),(.115,.07,.16),dark,rot=(0,0,16*s),p=H);ell(h(.37*s-.035,-1.0,.15),(.035,.02,.042),white,p=H)
    tube([h(.2*s,-1.0,.4),h(.38*s,-.98,.46),h(.56*s,-.87,.4)],[.03,.05,.025],hairc if who!='senior' else white,p=H)
    if who=='women':
        tube([h(.47*s,-.95,.17),h(.53*s,-.9,.24)],[.03,.012],dark,p=H)
if who!='senior':
    # open smile
    ell(h(0,-.885,-.47),(.29,.11,.19),lip,p=H,cut=lambda c:c.z>.03);ell(h(0,-.91,-.475),(.24,.1,.075),white,p=H,cut=lambda c:c.z>.03)
    tube([h(-.31,-.86,-.43),h(0,-.985,-.475),h(.31,-.86,-.43)],[.026,.03,.026],lip,p=H)
else:
    tube([h(-.2,-.9,-.6),h(0,-.95,-.66),h(.2,-.9,-.6)],.03,lip,p=H)
neck=lambda r=.36:tube([(0,.05,2.75),(0,.02,3.9)],[r+.08,r],skin)
def hand(x,y,z,rot=0):
    return ell((x,y,z),(.25,.24,.27),skin)
def grip(x,y,z,s,r=.3):
    """fingers round something upright at x,y"""
    for i in range(4):
        zz=z+.2-i*.135
        tube([(x+s*r*.95,y+.05,zz),(x+s*r*.8,y-r*.75,zz),(x+s*.02,y-r*1.12,zz-.01),(x-s*r*.45,y-r*.98,zz-.01)],.082,skin)
    ell((x+s*r*1.0,y+.1,z),(.17,.24,.3),skin)
def cap(cut,k=1.1,t=.09,z=.1,m=None):
    return shell(ell(h(0,.03,z),(1.06*k,1.0*k,1.08*k),m or hairc,p=H,cut=cut),t,.045)
if who=='gym':
    top=mat('top','#2f6bff',.6);trim=mat('trim','#ffc53d',.5);steel=mat('steel','#c9d2e0',.25,metal=1);rub=mat('rub','#1b2334',.5,coat=.3)
    neck(.42)
    blend([ell((0,.1,1.75),(1.22,.72,1.25),top),ell((.45,-.06,2.25),(.66,.5,.42),top),ell((-.45,-.06,2.25),(.66,.5,.42),top),ell((0,.1,.2),(1.12,.7,3.0),top),tube([(.6,-.4,2.4),(.58,-.28,2.95),(.56,.1,3.22)],[.22,.18,.17],top),tube([(-.6,-.4,2.4),(-.58,-.28,2.95),(-.56,.1,3.22)],[.22,.18,.17],top)],.05,10)
    blend([tube([(-.4,.1,3.02),(-1.2,.1,2.72)],[.4,.46],skin),tube([(.4,.1,3.02),(1.2,.1,2.72)],[.4,.46],skin),
      # flexed arm (viewer left)
      ell((-1.38,.05,2.6),(.5,.46,.5),skin),tube([(-1.4,0,2.55),(-1.85,-.1,1.75)],[.41,.34],skin),ell((-1.75,-.2,2.15),(.36,.36,.42),skin),tube([(-1.85,-.1,1.75),(-2.02,-.55,2.45),(-1.98,-.75,2.95)],[.33,.29,.2],skin),
      ell((1.38,.05,2.6),(.5,.46,.5),skin),tube([(1.4,0,2.55),(1.72,.05,1.5)],[.41,.33],skin),tube([(1.72,.05,1.5),(1.6,-.6,1.45),(1.35,-1.05,1.7)],[.33,.29,.2],skin)],.05,8)
    # dumbbell
    dx,dy,dz=-1.98,-.9,3.2
    cyl((dx,dy,dz),.09,1.5,steel,rot=(0,90,0))
    for s in(-1,1):
        cyl((dx+s*.5,dy,dz),.42,.26,rub,rot=(0,90,0));cyl((dx+s*.74,dy,dz),.34,.2,trim,rot=(0,90,0))
    for i in range(4):
        xx=dx-.23+i*.15;tube([(xx,dy+.16,dz-.12),(xx,dy-.02,dz-.2),(xx,dy-.19,dz-.03),(xx,dy-.1,dz+.15)],.083,skin)
    ell((dx,dy+.12,dz-.12),(.33,.2,.22),skin)
    # shaker
    sx,sy=1.18,-1.22;cup=mat('cup','#dfe9ff',.25,coat=.6)
    cyl((sx,sy,1.75),.27,.95,cup,r2=.33);cyl((sx,sy,2.33),.36,.24,rub);cyl((sx+.12,sy,2.52),.11,.18,trim);torus((sx,sy,2.19),.335,.03,trim)
    grip(sx,sy,1.68,1,.31)
    cap(lambda c:c.z<.34 or(c.y<-.1 and c.z<.62))
    for i in range(9):
        a=-1.1+i*.275;ell(h(sin(a)*.75,-.72+abs(a)*.28,.98-abs(a)*.22),(.24,.3,.24),hairc,p=H)
    tb=shell(ell(h(0,0,.1),(1.09,1.04,1.1),trim,p=H,cut=lambda c:not(.44<c.z<.68)),.1,.03)
if who=='women':
    k=mat('kurta','#e8458c',.65);gold=mat('gold','#f2b531',.25,metal=1);dup=mat('dup','#ffc94a',.7);bowl=mat('bowl','#f4f6ff',.2,coat=1)
    neck(.33)
    blend([ell((0,.1,1.9),(.98,.66,1.15),k),ell((0,.1,.1),(1.1,.75,2.6),k),tube([(-.3,.08,2.8),(-.95,.1,2.5)],[.34,.36],k),tube([(.3,.08,2.8),(.95,.1,2.5)],[.34,.36],k),
      tube([(-1.0,.08,2.45),(-1.42,.0,1.5)],[.35,.32],k),tube([(1.0,.08,2.45),(1.42,.0,1.5)],[.35,.32],k),tube([(-1.42,0,1.5),(-1.18,-.62,1.22)],[.31,.27],k),tube([(1.42,0,1.5),(1.18,-.62,1.22)],[.31,.27],k)],.05,10)
    tube([(-.42,-.36,2.86),(-.2,-.5,2.62),(0,-.56,2.42),(.2,-.5,2.62),(.42,-.36,2.86)],.05,gold)
    # scarf across the shoulder
    for d in(0,.17,.34,.5):
        tube([(.98-d*.3,.35,2.62+d*.35),(.78-d*.45,-.38,2.72+d*.2),(.5-d*.5,-.72,2.2+d*.05),(.55-d*.5,-.78,1.4),(.6-d*.5,-.86,-.6)],[.12,.13,.12,.12,.12],dup)
    for s in(-1,1):
        tube([(s*1.18,-.62,1.22),(s*.86,-1.12,1.2)],[.2,.17],skin);torus((s*1.08,-.8,1.215),.215,.04,gold,rot=(90,0,s*33))
        ell((s*.74,-1.22,1.2),(.24,.2,.17),skin)
        for i in range(4):tube([(s*.72,-1.36-.0*i,1.24-i*.085),(s*(.5-i*.02),-1.62+i*.03,1.17-i*.09)],[.075,.062],skin)
    lathe([(0,.0),(.38,.0),(.62,.2),(.86,.58),(.92,.74),(.86,.74),(.8,.6),(.5,.22),(0,.12)],bowl,(0,-1.18,.92))
    g1=mat('g1','#3fae5a',.45);g2=mat('g2','#86d160',.45);r=mat('tom','#ef4136',.25,coat=.8);o=mat('car','#ff9a2e',.4);y=mat('corn','#ffd84d',.35)
    import random;random.seed(4)
    for i in range(26):
        a=random.random()*6.28;q=random.random()**.5*.66;ell((cos(a)*q,-1.18+sin(a)*q,1.6+(.66-q)*.42+random.random()*.08),(.2,.17,.075),random.choice([g1,g1,g2]),rot=(random.random()*70-35,random.random()*70-35,random.random()*180),seg=32)
    for x,yy,z,m in((-.36,-1.62,1.76,r),(.12,-1.7,1.76,r),(.44,-1.4,1.82,r),(-.06,-1.35,1.98,r),(-.5,-1.25,1.8,o),(.3,-1.62,1.86,y),(-.16,-1.6,1.86,y)):ell((x,yy,z),.135,m,seg=32)
    # hair: centre parting, long at the back, a plait in front
    cap(lambda c:(c.y<-.05 and c.z<.72-abs(c.x)*.95) or(c.y<.15 and c.z<-.35))
    blend([ell(h(0,.42,-.3),(1.0,.68,1.15),hairc,p=H),ell(h(0,.62,-1.1),(.6,.42,.7),hairc,p=H)],.05,8)
    tube([h(-.95,-.1,.0),h(-1.04,.02,-.5),h(-.92,-.12,-.98)],[.2,.22,.18],hairc,p=H)
    for i in range(9):
        t=i/8;ell((-.86+.16*t,-.32-.42*sin(t*1.5)-.05*(i%2),3.12-1.4*t),(.21-.05*t,.19-.04*t,.17),hairc,rot=(0,22*(1 if i%2 else -1),0))
    torus((-.7,-.72,1.72),.13,.05,gold,rot=(0,0,0));ell((-.69,-.73,1.52),(.12,.11,.24),hairc)
    ell(h(0,-1.055,.5),(.07,.025,.07),mat('bindi','#d6153f',.3),p=H)
    for s in(-1,1):ell(h(1.09*s,-.05,-.36),.075,gold,p=H);cyl(h(1.09*s,-.05,-.54),.13,.17,gold,p=H,r2=.02,bev=.02)
if who=='senior':
    sh=mat('shirt','#f3efe6',.7);vest=mat('vest','#3f7f73',.8);wood=mat('wood','#8a5a34',.4,coat=.4);st=mat('st','#d6dbe2',.18,metal=1);gl=mat('gl','#2a2320',.25,coat=1);b=mat('btn','#e9c27a',.4)
    neck(.33)
    blend([ell((0,.1,1.85),(1.08,.72,1.15),vest),ell((0,-.05,1.0),(1.12,.86,1.0),vest),ell((0,.1,.1),(1.16,.82,2.7),vest),tube([(-.35,.08,2.78),(-.8,.1,2.62)],[.33,.34],vest),tube([(.35,.08,2.78),(.8,.1,2.62)],[.33,.34],vest)],.05,10)
    blend([tube([(-.95,.08,2.5),(-1.5,.02,1.55)],[.36,.32],sh),tube([(-1.5,.02,1.55),(-1.25,-.65,1.5),(-1.0,-.95,1.72)],[.32,.28,.24],sh)],.05,8)
    blend([tube([(.95,.08,2.5),(1.55,.02,1.5)],[.36,.32],sh),tube([(1.55,.02,1.5),(1.62,-.55,1.3),(1.6,-.85,1.28)],[.32,.27,.23],sh)],.05,8)
    for s in(-1,1):
        tube([(s*.1,-.62,2.4),(s*.42,-.42,2.92),(s*.4,.1,3.12)],[.09,.12,.12],sh)
    for i in range(4):ell((0,-.79-.06*sin(i),2.1-i*.42),(.07,.04,.07),b)
    # tea
    cx,cy=-.72,-1.22;cyl((cx,cy,1.92),.24,.52,st,r2=.31,bev=.03);torus((cx,cy,2.18),.31,.03,st);cyl((cx,cy,2.15),.28,.05,mat('tea','#b06a35',.25),bev=.01)
    grip(cx,cy,1.88,-1,.29)
    # stick
    tube([(1.62,-1.02,-.8),(1.62,-1.02,1.2),(1.62,-1.02,1.52),(1.48,-1.02,1.74),(1.2,-1.02,1.7)],[.09,.09,.09,.09,.09],wood)
    for i in range(4):tube([(1.76-i*.13,-.9,1.46),(1.74-i*.13,-1.08,1.62),(1.7-i*.13,-1.19,1.42)],.08,skin)
    ell((1.58,-.92,1.42),(.25,.18,.2),skin)
    # hair, moustache, glasses
    for s in(-1,1):
        blend([ell(h(s*.98,.18,.12),(.26,.5,.42),hairc,p=H),ell(h(s*.9,.42,-.2),(.28,.48,.42),hairc,p=H),ell(h(s*1.0,-.12,.3),(.17,.26,.24),hairc,p=H)],.04,6)
        tube([h(0,-1.02,-.36),h(s*.22,-1.0,-.4),h(s*.46,-.86,-.52)],[.1,.125,.04],hairc,p=H)
        torus(h(s*.38,-1.03,.06),.26,.032,gl,rot=(90,0,s*14),p=H);tube([h(s*.63,-.93,.1),h(s*1.0,-.3,.08),h(s*1.08,.05,.05)],.026,gl,p=H)
    ell(h(0,.45,.05),(.98,.66,.72),hairc,p=H)
    tube([h(-.13,-1.09,.08),h(0,-1.13,.12),h(.13,-1.09,.08)],.028,gl,p=H)
    for z,w in((.72,.32),(.86,.24)):tube([h(-w,-.78+(z-.7)*.9,z),h(0,-.84+(z-.7)*.9,z+.03),h(w,-.78+(z-.7)*.9,z)],.012,mat('line','#a8734f',.6),p=H)
if who=='youth':
    hd=mat('hood','#ffc22e',.75);inn=mat('inn','#ef9f12',.8);hp=mat('hp','#8b5cff',.3,coat=.8);pad=mat('pad','#241b3d',.5);ph=mat('ph','#141826',.2,coat=1);bag=mat('bag','#ff5a5f',.35,coat=.7);bl=mat('bl','#fff3d6',.4)
    neck(.33)
    blend([ell((0,.1,1.8),(1.1,.75,1.2),hd),ell((0,.1,.1),(1.18,.82,2.9),hd),tube([(-.35,.08,2.75),(-1.0,.1,2.5)],[.36,.4],hd),tube([(.35,.08,2.75),(1.0,.1,2.5)],[.36,.4],hd)],.05,10)
    blend([tube([(-1.05,.08,2.45),(-1.62,.0,1.6)],[.4,.37],hd),tube([(-1.62,0,1.6),(-1.55,-.6,1.85),(-1.38,-.95,2.3)],[.36,.31,.25],hd)],.05,8)
    blend([tube([(1.05,.08,2.45),(1.62,.0,1.5)],[.4,.37],hd),tube([(1.62,0,1.5),(1.45,-.6,1.45),(1.15,-1.0,1.6)],[.36,.31,.25],hd)],.05,8)
    blend([torus((0,.12,2.86),.66,.24,inn,rot=(16,0,0)),ell((0,.62,2.95),(.75,.4,.5),inn)],.05,8)
    for s in(-1,1):tube([(s*.24,-.56,2.75),(s*.27,-.78,2.35),(s*.25,-.8,1.95)],.035,white);ell((s*.25,-.8,1.92),(.05,.05,.09),white)
    # phone scanning a snack pack
    px,py,pz=-1.28,-1.22,2.72
    box((px,py,pz),(.36,.05,.66),ph,rot=(0,12,14),bev=.05);box((px+.012,py+.05,pz),(.32,.012,.6),hp,rot=(0,12,14),bev=.01)
    for q in((-.16,.44),(-.16,.26)):cyl((px+q[0]+.09,py-.03,pz+q[1]),.075,.05,pad,rot=(90,0,14),bev=.015);torus((px+q[0]+.09,py-.065,pz+q[1]),.075,.012,hp,rot=(90,0,14))
    for i in range(4):tube([(px-.42,py+.04,pz-.02-i*.15),(px-.36,py-.09,pz-.02-i*.15),(px-.14,py-.11,pz-.0-i*.15)],.075,skin)
    ell((px-.3,py+.12,pz-.3),(.2,.18,.32),skin);tube([(px+.38,py+.06,pz-.4),(px+.36,py-.06,pz-.2)],.08,skin)
    bx,by,bz=.86,-1.3,1.78
    p=ell((bx,by,bz),(.5,.2,.64),bag,rot=(0,-10,-6));p.modifiers.new('d','CAST').cast_type='CUBOID';p.modifiers['d'].factor=.75
    for s in(-1,1):box((bx+s*.115,by,bz+s*.63),(.44,.035,.07),bag,rot=(0,-10,-6),bev=.02)
    cyl((bx,by-.24,bz+.06),.26,.05,bl,rot=(90,0,-6),bev=.02);ell((bx,by-.28,bz+.06),(.17,.03,.12),mat('chip','#f0a63a',.4),rot=(0,20,0))
    for i in range(4):tube([(bx+.5,by+.02,bz-.12-i*.14),(bx+.42,by-.2,bz-.12-i*.14),(bx+.2,by-.29,bz-.1-i*.14)],.075,skin)
    ell((bx+.44,by+.14,bz-.32),(.18,.2,.3),skin)
    # curly hair and headphones
    cap(lambda c:c.z<.05 or(c.y<-.1 and c.z<.66))
    import random;random.seed(7);L=[]
    for i in range(70):
        a=random.random()*6.28;e=random.uniform(.42,1.5);c=(1.1*cos(a)*cos(e),.04+1.05*sin(a)*cos(e),.1+1.16*sin(e))
        if c[1]<-.2 and c[2]<.72:continue
        L.append(ell(h(*c),random.uniform(.19,.27),hairc,p=H,seg=24))
    blend(L,.04,3)
    tube([h(-1.16,.05,.0),h(-1.12,.08,.75),h(-.62,.08,1.32),h(0,.08,1.48),h(.62,.08,1.32),h(1.12,.08,.75),h(1.16,.05,.0)],.085,hp,p=H)
    for s in(-1,1):cyl(h(s*1.17,.02,-.08),.36,.24,hp,rot=(0,90,0),p=H,bev=.09);cyl(h(s*1.05,.02,-.08),.32,.16,pad,rot=(0,90,0),p=H,bev=.06)
studio((0,0,2.86),6.3,res,smp)
for i,y in enumerate(yaws):
    H.rotation_euler=(0,radians(y*.12),radians(y));render(f'{out}/{who}_{i}.png')
