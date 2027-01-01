# Adria : modules de façade portuaire par travée et par étage (Blender, textures CC0 Poly Haven retravaillées ici).
# Blender : X = largeur de la travée, Y = profondeur (façade vers -Y, devient +Z en glTF), Z = hauteur.
# Chaque module est centré en X et en Y ; son dos (Y = +D/2) vient contre le mur du volume existant.
import bpy, bmesh, os

TEX = '/home/claude/adr/tex/'; OUT = os.environ.get('OUT', '/home/claude/adr/adr.glb')
BW, F, G, D = 2.65, 3.7, 4.4, 0.6      # largeur de travée, étage courant, rez-de-chaussée, profondeur du module
BACK = D / 2; FRONT = BACK - .12      # plan de façade du module : 12 cm devant le mur existant

bpy.ops.wm.read_factory_settings(use_empty=True)

def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple((v / 12.92) if v <= .04045 else (((v + .055) / 1.055) ** 2.4) for v in c)

def mat(name, col=None, tex=None, nor=None, rough=.92, metal=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + tex); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    elif col: b.inputs['Base Color'].default_value = (*col, 1)
    if nor:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + nor); t.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

MATS = {
    'enduit': mat('enduit', tex='enduit_c.jpg', nor='enduit_n.jpg', rough=.93),          # teinte de l'immeuble par instance
    'pierre': mat('pierre', tex='pierre_c.jpg', nor='pierre_n.jpg', rough=.9),
    'volet': mat('volet_brut', tex='volet_c.jpg', rough=.8),                               # vert ou gris, par instance
    'store': mat('store_brut', tex='store_c.jpg', rough=.95),                              # couleur de toile par instance
    'verre': mat('verre', col=srgb(0x2a3038), rough=.3),
    'fer': mat('metal_fer', col=srgb(0x1f1f20), rough=.6, metal=.4),
    'bois': mat('porte_bois', col=srgb(0x3a2a1c), rough=.8),
}
REP = {'enduit': 3., 'pierre': 2., 'volet': .8, 'store': 1.6, 'verre': 0, 'fer': 0, 'bois': 0}

def uvize(bm, rep):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for l in f.loops:
            co = l.vert.co
            if not rep: l[uv].uv = (0, 0); continue
            if abs(n.z) > .7: l[uv].uv = (co.x / rep, co.y / rep)
            elif abs(n.x) > .7: l[uv].uv = (co.y / rep, co.z / rep)
            else: l[uv].uv = (co.x / rep, co.z / rep)

def keep(bm, drop):
    """retire les faces cachées : drop = ensemble de 'back','front','top','bottom','left','right'"""
    dirs = {'back': (1, 1), 'front': (1, -1), 'right': (0, 1), 'left': (0, -1), 'top': (2, 1), 'bottom': (2, -1)}
    kill = [f for f in bm.faces if any(f.normal[a] * s > .9 for a, s in (dirs[d] for d in drop))]
    bmesh.ops.delete(bm, geom=kill, context='FACES')

class Mod:
    def __init__(s, name): s.name = name; s.parts = {k: [] for k in MATS}
    def box(s, m, sx, sy, sz, x, y, z, drop=('back',)):
        """boîte sx,sy,sz ; centre x,y ; base z"""
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(x, y, z + sz / 2), verts=bm.verts); bm.normal_update(); keep(bm, drop); s.parts[m].append(bm)
    def quad(s, m, x0, x1, z0, z1, y):
        bm = bmesh.new(); vs = [bm.verts.new(v) for v in ((x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))]; bm.faces.new(vs); bm.normal_update(); s.parts[m].append(bm)
    def plate(s, m, w, h, hx0, hx1, hz0, hz1, reveal=.1, z0=0.):
        """plaque de façade de w×h percée d'une baie, avec tableaux (retour vers l'intérieur)"""
        y = FRONT; X0, X1 = -w / 2, w / 2
        for (a, b, c, d) in ((X0, hx0, z0, z0 + h), (hx1, X1, z0, z0 + h), (hx0, hx1, z0, hz0), (hx0, hx1, hz1, z0 + h)):
            if b - a > 1e-3 and d - c > 1e-3: s.quad(m, a, b, c, d, y)
        bm = bmesh.new(); yy = y + reveal   # tableaux
        for (p, q) in (((hx0, hz0), (hx0, hz1)), ((hx1, hz1), (hx1, hz0)), ((hx0, hz1), (hx1, hz1)), ((hx1, hz0), (hx0, hz0))):
            vs = [bm.verts.new(v) for v in ((p[0], y, p[1]), (q[0], y, q[1]), (q[0], yy, q[1]), (p[0], yy, p[1]))]; bm.faces.new(vs)
        bm.normal_update()
        for f in bm.faces:   # tableaux tournés vers la baie
            c = f.calc_center_median(); cx, cz = (hx0 + hx1) / 2, (hz0 + hz1) / 2
            if (f.normal.x * (cx - c.x) + f.normal.z * (cz - c.z)) < 0: f.normal_flip()
        s.parts[m].append(bm)
    def fin(s, coll):
        objs = []
        for k, L in s.parts.items():
            if not L: continue
            me = bpy.data.meshes.new(s.name + '_' + k); bm = bmesh.new()
            for b in L:
                t = bpy.data.meshes.new('t'); b.to_mesh(t); bm.from_mesh(t); bpy.data.meshes.remove(t)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); uvize(bm, REP[k]); bm.to_mesh(me)
            o = bpy.data.objects.new(s.name + '_' + k, me); o.data.materials.append(MATS[k]); coll.objects.link(o); objs.append(o)
        return objs

import math
def arc(m, mt, cx, z0, r, t, y, seg=6, dep=.14):
    for i in range(seg):
        a0, a1 = math.pi * i / seg, math.pi * (i + 1) / seg
        q = [(cx + r * math.cos(a0), z0 + r * math.sin(a0)), (cx + (r + t) * math.cos(a0), z0 + (r + t) * math.sin(a0)),
             (cx + (r + t) * math.cos(a1), z0 + (r + t) * math.sin(a1)), (cx + r * math.cos(a1), z0 + r * math.sin(a1))]
        bm = bmesh.new(); vs = [bm.verts.new((p[0], y - dep, p[1])) for p in q]; bm.faces.new(vs); bm.normal_update(); bm.faces.ensure_lookup_table()
        if bm.faces[0].normal.y > 0: bm.faces[0].normal_flip()
        m.parts[mt].append(bm)

def fenetre(m, ww=1.1, wz=.6, wh=2.2, volets=True):
    """fenêtre haute à la vénitienne : vitre en retrait, appui et linteau de pierre, volets persiennés ouverts"""
    m.plate('enduit', BW, F, -ww / 2, ww / 2, wz, wz + wh)
    m.quad('verre', -ww / 2, ww / 2, wz, wz + wh, FRONT + .1)
    m.quad('fer', -.025, .025, wz, wz + wh, FRONT + .08)
    m.box('pierre', ww + .34, .12, .1, 0, FRONT - .06, wz - .1, drop=('back', 'bottom', 'left', 'right'))
    m.box('pierre', ww + .3, .08, .2, 0, FRONT - .04, wz + wh, drop=('back', 'left', 'right'))
    if volets:
        for sx in (-1, 1): m.quad('volet', sx * (ww / 2 + .06) - (.55 if sx < 0 else 0), sx * (ww / 2 + .06) + (.55 if sx > 0 else 0), wz + .02, wz + wh - .02, FRONT - .03)

def aV():   # étage : fenêtre à volets
    m = Mod('aV'); fenetre(m); return m

def aB():   # étage : porte-fenêtre sur balcon filant (dalle de pierre et garde-corps en ferronnerie, travée par travée)
    m = Mod('aB'); fenetre(m, ww=1.1, wz=.12, wh=2.6)
    dp = .75; m.box('pierre', BW, dp, .14, 0, FRONT - dp / 2, .02, drop=('back',))
    y = FRONT - dp + .03
    m.quad('fer', -BW / 2, BW / 2, 1.08, 1.13, y)
    for i in range(6): x = -BW / 2 + .2 + i * (BW - .4) / 5; m.quad('fer', x - .015, x + .015, .16, 1.1, y)
    m.quad('fer', -BW / 2, BW / 2, .2, .24, y)
    return m

def aP():   # rez-de-chaussée portuaire : arcade de pierre, vitrine et porte de bois
    m = Mod('aP'); r = .95
    m.plate('pierre', BW, G, -r, r, 0, 2.6)
    m.quad('verre', -r, r, .5, 2.6, FRONT + .1); m.quad('bois', -r, r, 0, .5, FRONT + .1)
    m.quad('bois', -.08, .08, .5, 2.6, FRONT + .09)
    # tympan cintré vitré et archivolte
    bm = bmesh.new(); pts = [(r * math.cos(math.pi * i / 6), FRONT + .1, 2.6 + r * math.sin(math.pi * i / 6)) for i in range(7)]
    vs = [bm.verts.new(p) for p in pts]; bm.faces.new(vs); bm.normal_update(); bm.faces.ensure_lookup_table()
    if bm.faces[0].normal.y > 0: bm.faces[0].normal_flip()
    m.parts['verre'].append(bm)
    arc(m, 'pierre', 0, 2.6, r, .24, FRONT, seg=6, dep=.12)
    m.box('pierre', BW, .3, .26, 0, FRONT - .15, G - .3, drop=('back',))
    return m

def aD():   # rez-de-chaussée : porte d'immeuble à deux vantaux et imposte
    m = Mod('aD'); m.plate('pierre', BW, G, -.8, .8, 0, 3.0)
    m.quad('bois', -.8, .8, 0, 2.5, FRONT + .1); m.quad('verre', -.8, .8, 2.55, 3.0, FRONT + .1); m.quad('pierre', -.8, .8, 2.5, 2.55, FRONT + .09)
    m.quad('fer', -.02, .02, 0, 2.5, FRONT + .08)
    m.box('pierre', 2.0, .16, .34, 0, FRONT - .08, 3.0, drop=('back',))
    m.box('pierre', BW, .3, .26, 0, FRONT - .15, G - .3, drop=('back',))
    return m

def aS():   # store de toile rayée au-dessus d'une arcade
    m = Mod('aS'); bm = bmesh.new(); yb, yf, zb, zf = FRONT, FRONT - 1.3, 3.55, 2.95
    vs = [bm.verts.new(v) for v in ((-1.15, yb, zb), (1.15, yb, zb), (1.15, yf, zf), (-1.15, yf, zf))]; bm.faces.new(vs); bm.normal_update(); bm.faces.ensure_lookup_table()
    if bm.faces[0].normal.z < 0: bm.faces[0].normal_flip()
    m.parts['store'].append(bm); m.quad('store', -1.15, 1.15, zf - .3, zf, yf)
    for sx in (-1, 1): m.box('fer', .03, 1.3, .03, sx * 1.1, (yb + yf) / 2, (zb + zf) / 2 - .02, drop=())
    return m

def aC():   # corniche à modillons sous le toit
    m = Mod('aC'); m.quad('enduit', -BW / 2, BW / 2, 0, 1.0, FRONT)
    m.box('pierre', BW, .3, .16, 0, FRONT - .15, .3, drop=('back', 'left', 'right'))
    for x in (-BW / 3, 0, BW / 3): m.box('pierre', .16, .32, .22, x, FRONT - .16, .46, drop=('back', 'top'))
    m.box('pierre', BW, .62, .2, 0, FRONT - .31, .7, drop=('back', 'left', 'right'))
    return m

def aQ():   # chaînage d'angle en pierre (un étage)
    m = Mod('aQ')
    for z in (0, 1.24, 2.48): m.box('pierre', .75, .1, .56, 0, FRONT - .05, z + .02, drop=('back',)); m.box('pierre', .5, .1, .56, 0, FRONT - .05, z + .64, drop=('back',))
    return m

order = [aV, aB, aP, aD, aS, aC, aQ]
scene0 = bpy.context.scene; tot = 0
for i, fn in enumerate(order):
    sc = scene0 if i == 0 else bpy.data.scenes.new(fn.__name__)
    sc.name = fn.__name__; m = fn(); objs = m.fin(sc.collection)
    t = sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons); tot += t; print('MOD', fn.__name__, t)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_active_scene=False, export_apply=True, export_yup=True, export_image_format='JPEG')
print('EXPORT', OUT, os.path.getsize(OUT), 'TRI', tot)
