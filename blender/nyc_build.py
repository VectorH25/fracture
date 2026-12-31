# New York : modules de façade par travée et par étage (Blender, textures CC0 faites ici à partir de Poly Haven).
# Blender : X = largeur de la travée, Y = profondeur (façade vers -Y, devient +Z en glTF), Z = hauteur.
# Chaque module est centré en X et en Y ; son dos (Y = +D/2) vient contre le mur du volume existant.
import bpy, bmesh, os

TEX = '/home/claude/nyc/tex/'; OUT = os.environ.get('OUT', '/home/claude/nyc/nyc.glb')
BW, F, G, D = 3.0, 3.2, 3.6, 0.6      # largeur de travée, étage courant, rez-de-chaussée, profondeur du module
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
    'calc': mat('enduit_calc', tex='calc_c.jpg', nor='calc_n.jpg', rough=.9),        # pierre calcaire claire
    'brown': mat('enduit_brown', tex='brown_c.jpg', nor='brown_n.jpg', rough=.9),    # brownstone
    'brique': mat('enduit_brique', tex='brique_c.jpg', nor='brique_n.jpg', rough=.92),
    'verre': mat('verre', col=srgb(0x2c343c), rough=.3),
    'noir': mat('metal_noir', col=srgb(0x232527), rough=.6, metal=.4),
    'gris': mat('metal_gris', col=srgb(0x6c7176), rough=.55, metal=.4),
    'store': mat('store_brut', col=srgb(0xe8e8e8), rough=.95),                        # couleur donnée par instance
}
REP = {'calc': 2., 'brown': 2., 'brique': 1.2, 'verre': 0, 'noir': 0, 'gris': 0, 'store': 0}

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

def window(m, mat_wall, ww, wz0, wh, mull=True):
    m.plate(mat_wall, BW, F, -ww / 2, ww / 2, wz0, wz0 + wh)
    m.quad('verre', -ww / 2, ww / 2, wz0, wz0 + wh, FRONT + .1)
    if mull: m.quad('noir', -.025, .025, wz0, wz0 + wh, FRONT + .08); m.quad('noir', -ww / 2, ww / 2, wz0 + wh * .62 - .025, wz0 + wh * .62 + .025, FRONT + .08)

def nyL():   # tour en pierre calcaire : trumeau en pilastre, fenêtre haute, appui saillant
    m = Mod('nyL'); window(m, 'calc', 1.5, .8, 1.95)
    m.box('calc', 1.9, .1, .12, 0, FRONT - .05, .66, drop=('back', 'bottom', 'left', 'right'))
    m.box('calc', .42, .08, F, -BW / 2 + .21, FRONT - .04, 0, drop=('back', 'top', 'bottom'))
    return m

def nyB():   # brique rouge, linteau et appui de pierre claire
    m = Mod('nyB'); window(m, 'brique', 1.25, .85, 1.85)
    m.box('calc', 1.55, .08, .22, 0, FRONT - .04, 2.7, drop=('back', 'left', 'right'))
    m.box('calc', 1.5, .1, .1, 0, FRONT - .05, .75, drop=('back', 'bottom', 'left', 'right'))
    return m

def nyW():   # brownstone : fenêtre haute à chambranle mouluré et petit fronton plat
    m = Mod('nyW'); window(m, 'brown', 1.15, .7, 2.05)
    for sx in (-1, 1): m.box('brown', .14, .07, 2.05, sx * (1.15 / 2 + .07), FRONT - .035, .7, drop=('back', 'top', 'bottom'))
    m.box('brown', 1.7, .14, .18, 0, FRONT - .07, 2.8, drop=('back',)); m.box('brown', 1.5, .1, .1, 0, FRONT - .05, .6, drop=('back', 'bottom', 'left', 'right'))
    return m

def nyG():   # mur-rideau de verre sombre, meneaux et allège métalliques
    m = Mod('nyG'); y = FRONT + .04
    m.quad('gris', -BW / 2, BW / 2, 0, .9, FRONT); m.quad('verre', -BW / 2, BW / 2, .9, F, y)
    for x in (-BW / 2 + .04, 0): m.box('gris', .08, .1, F, x, FRONT - .02, 0, drop=('back', 'top', 'bottom'))
    m.box('gris', BW, .1, .07, 0, FRONT - .02, .88, drop=('back', 'left', 'right'))
    return m

def nyS():   # rez-de-chaussée commercial : piliers de pierre, bandeau d'enseigne, vitrine, soubassement
    m = Mod('nyS'); h = G
    m.plate('calc', BW, h, -1.15, 1.15, 0, 2.75, z0=0)
    m.quad('verre', -1.15, 1.15, .45, 2.75, FRONT + .1); m.quad('noir', -1.15, 1.15, 0, .45, FRONT + .1)
    m.box('noir', 2.3, .04, .06, 0, FRONT + .08, 2.3, drop=('back', 'left', 'right')); m.box('noir', .06, .04, 1.85, -.4, FRONT + .08, .45, drop=('back', 'top', 'bottom'))
    m.box('noir', 2.5, .1, .55, 0, FRONT - .05, 2.85, drop=('back',))
    return m

def nyA():   # auvent sobre : toile inclinée et lambrequin (couleur par instance)
    m = Mod('nyA'); bm = bmesh.new(); yb, yf, zb, zf = FRONT, FRONT - 1.1, 3.05, 2.6
    vs = [bm.verts.new(v) for v in ((-1.3, yb, zb), (1.3, yb, zb), (1.3, yf, zf), (-1.3, yf, zf))]; bm.faces.new(vs); bm.normal_update()
    bm.faces.ensure_lookup_table()
    if bm.faces[0].normal.z < 0: bm.faces[0].normal_flip()
    m.parts['store'].append(bm); m.box('store', 2.6, .03, .28, 0, yf, zf - .28, drop=('back',))
    return m

def nyF():   # escalier de secours : palier ajouré, garde-corps, volée inclinée vers l'étage inférieur
    m = Mod('nyF'); y0 = FRONT; dp = 1.1; yc = y0 - dp / 2
    m.box('noir', BW - .1, dp, .06, 0, yc, .0, drop=())
    m.box('noir', BW - .1, .04, .04, 0, y0 - dp, 1.0, drop=()); m.quad('noir', -BW / 2 + .05, BW / 2 - .05, .49, .52, y0 - dp)
    for x in (-BW / 2 + .1, BW / 2 - .1): m.box('noir', .04, dp, .04, x, yc, 1.0, drop=())
    for i in range(4): m.quad('noir', -BW / 2 + .1 + i * (BW - .2) / 3 - .015, -BW / 2 + .1 + i * (BW - .2) / 3 + .015, 0, 1.0, y0 - dp)
    bm = bmesh.new(); w = .55; xa, xb = -.9, .9   # volée : plan incliné de l'étage du dessous à ce palier
    vs = [bm.verts.new(v) for v in ((xa, yc - w / 2, -F + .06), (xa, yc + w / 2, -F + .06), (xb, yc + w / 2, 0), (xb, yc - w / 2, 0))]; bm.faces.new(vs)
    vs = [bm.verts.new(v) for v in ((xa, yc - w / 2, -F + .02), (xb, yc - w / 2, -.04), (xb, yc + w / 2, -.04), (xa, yc + w / 2, -F + .02))]; bm.faces.new(vs)
    bm.normal_update(); m.parts['noir'].append(bm)
    m.box('noir', 1.8, .03, .03, 0, yc - w / 2, -F / 2 + .9, drop=())
    return m

def nyC():   # corniche de couronnement en pierre : bandeau, larmier saillant
    m = Mod('nyC'); m.quad('calc', -BW / 2, BW / 2, 0, 1.1, FRONT)
    m.box('calc', BW, .25, .18, 0, FRONT - .12, .25, drop=('back', 'left', 'right'))
    m.box('calc', BW, .5, .22, 0, FRONT - .25, .88, drop=('back', 'left', 'right'))
    return m

def nyK():   # couronnement de tour de verre : bandeau métallique
    m = Mod('nyK'); m.box('gris', BW, .16, 1.2, 0, FRONT - .08, 0, drop=('back', 'left', 'right', 'bottom'))
    return m

order = [nyL, nyB, nyW, nyG, nyS, nyA, nyF, nyC, nyK]
scene0 = bpy.context.scene; tot = 0
for i, fn in enumerate(order):
    sc = scene0 if i == 0 else bpy.data.scenes.new(fn.__name__)
    sc.name = fn.__name__; m = fn(); objs = m.fin(sc.collection)
    t = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs); tot += t; print('MOD', fn.__name__, t)
for o in bpy.data.objects:   # glTF : modificateur nul, juste la triangulation à l'export
    pass
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_active_scene=False, export_apply=True, export_yup=True, export_image_format='JPEG')
print('EXPORT', OUT, os.path.getsize(OUT), 'TRI', tot)
