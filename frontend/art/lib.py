import bpy,bmesh,math,sys
from mathutils import Vector as V
from math import sin,cos,pi,radians
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
M={}
def mat(name,hexc,rough=.5,sss=0,metal=0,coat=0,trans=0):
    if name in M: return M[name]
    h=hexc.lstrip('#');c=[int(h[i:i+2],16)/255 for i in(0,2,4)];c=[x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in c]
    m=bpy.data.materials.new(name);m.use_nodes=True;b=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED');i=b.inputs
    i['Base Color'].default_value=(*c,1);i['Roughness'].default_value=rough;i['Metallic'].default_value=metal
    i['Subsurface Weight'].default_value=sss;i['Subsurface Radius'].default_value=(1,.35,.2);i['Subsurface Scale'].default_value=.12
    i['Coat Weight'].default_value=coat;i['Coat Roughness'].default_value=.15;i['Transmission Weight'].default_value=trans
    M[name]=m;return m
def _obj(me,m,parent=None):
    o=bpy.data.objects.new('o',me);bpy.context.collection.objects.link(o)
    if m:o.data.materials.append(m)
    if parent:o.parent=parent
    return o
def ell(loc,s,m,rot=(0,0,0),p=None,cut=None,seg=64):
    me=bpy.data.meshes.new('e');bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=seg//2,radius=1)
    if isinstance(s,(int,float)):s=(s,)*3
    for v in bm.verts:v.co=V((v.co.x*s[0],v.co.y*s[1],v.co.z*s[2]))
    if cut:bmesh.ops.delete(bm,geom=[v for v in bm.verts if cut(v.co)],context='VERTS')
    for f in bm.faces:f.smooth=True
    bm.to_mesh(me);o=_obj(me,m,p);o.location=loc;o.rotation_euler=[radians(a) for a in rot];return o
def tube(pts,rad,m,p=None,flat=1,res=16,caps=True):
    cu=bpy.data.curves.new('t','CURVE');cu.dimensions='3D';cu.bevel_depth=1;cu.bevel_resolution=8;cu.resolution_u=res;cu.use_fill_caps=True
    sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(pts)-1)
    if isinstance(rad,(int,float)):rad=[rad]*len(pts)
    for b,q,r in zip(sp.bezier_points,pts,rad):b.co=q;b.radius=r;b.handle_left_type=b.handle_right_type='AUTO'
    o=bpy.data.objects.new('t',cu);bpy.context.collection.objects.link(o);cu.materials.append(m)
    if p:o.parent=p
    if caps:
        for q,r in((pts[0],rad[0]),(pts[-1],rad[-1])):ell(q,r*.995,m,p=p,seg=32)
    return o
def cyl(loc,r,h,m,rot=(0,0,0),p=None,r2=None,bev=.06,seg=64):
    me=bpy.data.meshes.new('c');bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,segments=seg,radius1=r,radius2=r if r2 is None else r2,depth=h)
    for f in bm.faces:f.smooth=True
    bm.to_mesh(me);o=_obj(me,m,p);o.location=loc;o.rotation_euler=[radians(a) for a in rot]
    b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=5;b.limit_method='ANGLE';b.angle_limit=radians(40);return o
def box(loc,s,m,rot=(0,0,0),p=None,bev=.08):
    me=bpy.data.meshes.new('b');bm=bmesh.new();bmesh.ops.create_cube(bm,size=2)
    for v in bm.verts:v.co=V((v.co.x*s[0],v.co.y*s[1],v.co.z*s[2]))
    for f in bm.faces:f.smooth=True
    bm.to_mesh(me);o=_obj(me,m,p);o.location=loc;o.rotation_euler=[radians(a) for a in rot]
    b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=6;return o
def lathe(prof,m,loc=(0,0,0),rot=(0,0,0),p=None,seg=72):
    me=bpy.data.meshes.new('l');n=len(prof);vs=[(r*cos(2*pi*i/seg),r*sin(2*pi*i/seg),z) for i in range(seg) for r,z in prof]
    fs=[(i*n+j,((i+1)%seg)*n+j,((i+1)%seg)*n+j+1,i*n+j+1) for i in range(seg) for j in range(n-1)]
    me.from_pydata(vs,[],fs);me.update()
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    for f in bm.faces:f.smooth=True
    bm.to_mesh(me);o=_obj(me,m,p);o.location=loc;o.rotation_euler=[radians(a) for a in rot]
    s=o.modifiers.new('s','SUBSURF');s.levels=s.render_levels=2;return o
def torus(loc,R,r,m,rot=(0,0,0),p=None):
    bpy.ops.mesh.primitive_torus_add(location=loc,major_radius=R,minor_radius=r,major_segments=64,minor_segments=16,rotation=[radians(a) for a in rot])
    o=bpy.context.object;o.data.materials.append(m)
    for f in o.data.polygons:f.use_smooth=True
    if p:o.parent=p
    return o
def shell(o,t=.1,vox=None):
    s=o.modifiers.new('s','SOLIDIFY');s.thickness=t;s.offset=1
    if vox:clay(o,vox)
    return o
def clay(o,vox=.05,it=8):
    r=o.modifiers.new('r','REMESH');r.mode='VOXEL';r.voxel_size=vox;r.use_smooth_shade=True
    s=o.modifiers.new('m','SMOOTH');s.factor=.5;s.iterations=it;return o
def blend(objs,vox=.05,it=8):
    dg=bpy.context.evaluated_depsgraph_get();dg.update();bm=bmesh.new();m=None;par=objs[0].parent
    for o in objs:
        e=o.evaluated_get(dg);me=e.to_mesh();me.transform(o.matrix_local if par else o.matrix_world);bm.from_mesh(me);e.to_mesh_clear();m=m or o.data.materials[0]
    me=bpy.data.meshes.new('blend');bm.to_mesh(me);n=_obj(me,m,par)
    for o in objs:bpy.data.objects.remove(o)
    return clay(n,vox,it)
def light(loc,target,size,power,col):
    l=bpy.data.lights.new('l','AREA');l.size=size;l.energy=power;l.color=col;o=bpy.data.objects.new('l',l);bpy.context.collection.objects.link(o);o.location=loc
    o.rotation_euler=(V(target)-V(loc)).to_track_quat('-Z','Y').to_euler()
def studio(center,size,res,samples,k=1):
    c=V(center);sc=bpy.context.scene
    light(c+V((-4,-6,5))*k,c,4*k,700*k*k,(1,.93,.85));light(c+V((5,-5,1))*k,c,5*k,230*k*k,(.75,.85,1))
    light(c+V((5,4,3))*k,c,2.5*k,900*k*k,(.35,.55,1));light(c+V((-5,4,2))*k,c,2.5*k,600*k*k,(1,.45,.75))
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True
    bg=next(n for n in w.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(.75,.82,1,1);bg.inputs[1].default_value=.35
    cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);bpy.context.collection.objects.link(co);cam.lens=85;d=size*85/36
    co.location=c+V((0,-d,size*.06));co.rotation_euler=(c-co.location).to_track_quat('-Z','Y').to_euler();sc.camera=co
    r=sc.render;r.engine='CYCLES';r.film_transparent=True;r.resolution_x=r.resolution_y=res;r.image_settings.file_format='PNG';r.image_settings.color_mode='RGBA'
    y=sc.cycles;y.device='CPU';sc.render.threads_mode='FIXED';sc.render.threads=1;y.samples=samples;y.use_denoising=True;y.max_bounces=5;sc.view_settings.view_transform='Filmic';sc.view_settings.look='High Contrast';sc.view_settings.exposure=.1
def render(path):
    bpy.context.scene.render.filepath=path;bpy.ops.render.render(write_still=True)
