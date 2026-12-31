# Kyoto : quatre machiya originales (Blender, textures faites ici : bois procédural, enduit et kawara tirés de Poly Haven).
# Blender : X = largeur sur rue (6,5 m), Y = profondeur (12 m, façade vers -Y, devient +Z en glTF), Z = hauteur.
# Relief allégé dès le départ : faces cachées non créées, treillis (koshi) en texture sur des panneaux en retrait.
import bpy, bmesh, os

TEX = '/home/claude/kyo/tex/'; OUT = os.environ.get('OUT', '/home/claude/kyo/kyo.glb')
W, D, G, F, RISE = 6.5, 12., 3.6, 3.2, 2.4
FY = -D / 2

bpy.ops.wm.read_factory_settings(use_empty=True)

def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple((v / 12.92) if v <= .04045 else (((v + .055) / 1.055) ** 2.4) for v in c)

def mat(name, col=None, tex=None, nor=None, rough=.9):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + tex); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    elif col: b.inputs['Base Color'].default_value = (*col, 1)
    if nor:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + nor); t.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

MATS = {
    'enduit': mat('enduit', tex='enduit_c.jpg', nor='enduit_n.jpg', rough=.95),
    'bois': mat('bois', tex='bois_c.jpg', rough=.85),
    'koshi': mat('koshi', tex='koshi_c.jpg', rough=.85),
    'tuile': mat('tuile', tex='tuile_c.jpg', nor='tuile_n.jpg', rough=.8),
    # couleurs unies (fusionnées en jeu en un seul appel de dessin)
    'noren': mat('noren', col=srgb(0x1f2a44), rough=.95),
    'rouge': mat('lanterne_rouge', col=srgb(0xb8382a), rough=.7),
    'papier': mat('lanterne_papier', col=srgb(0xf2e6c8), rough=.7),
    'sudare': mat('sudare', col=srgb(0xa88a5a), rough=.95),
    'sombre': mat('sombre', col=srgb(0x141210), rough=.95),
}
REP = {'enduit': 3., 'bois': 2., 'koshi': 1., 'tuile': 2.}

def uvize(bm, rep):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for l in f.loops:
            co = l.vert.co
            if not rep: l[uv].uv = (0, 0); continue
            if abs(n.z) > .7: l[uv].uv = (co.x / rep, co.y / rep)
            elif abs(n.x) > .7: l[uv].uv = (co.y / rep, co.z / (rep * (3 if rep == 1. else 1)))
            else: l[uv].uv = (co.x / rep, co.z / (rep * (3 if rep == 1. else 1)))

DIRS = {'back': (1, 1), 'front': (1, -1), 'right': (0, 1), 'left': (0, -1), 'top': (2, 1), 'bottom': (2, -1)}

class Mod:
    def __init__(s, name): s.name = name; s.parts = {k: [] for k in MATS}
    def box(s, m, sx, sy, sz, x, y, z, drop=('back', 'bottom')):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(x, y, z + sz / 2), verts=bm.verts); bm.normal_update()
        kill = [f for f in bm.faces if any(f.normal[a] * sg > .9 for a, sg in (DIRS[d] for d in drop))]
        bmesh.ops.delete(bm, geom=kill, context='FACES'); s.parts[m].append(bm)
    def poly(s, m, pts):
        bm = bmesh.new(); vs = [bm.verts.new(p) for p in pts]; bm.faces.new(vs); bm.normal_update(); bm.faces.ensure_lookup_table(); s.parts[m].append(bm); return bm
    def qfront(s, m, x0, x1, z0, z1, y=FY):   # plan vertical tourné vers la rue (-Y)
        return s.poly(m, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)])
    def qside(s, m, sx, y0, y1, z0, z1):      # plan vertical sur un flanc (sx = -1 gauche, +1 droite)
        x = sx * (W / 2 + .04); p = [(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)]
        return s.poly(m, p if sx > 0 else p[::-1])
    def panel(s, m, x0, x1, z0, z1, rec=.12, y=FY):   # panneau en saillie de rec devant le mur, cadre de bois (le volume d'enduit est plein)
        rec = -abs(rec) * .6 - .02
        s.qfront(m, x0, x1, z0, z1, y + rec)
        for (a, b) in (((x0, z0), (x0, z1)), ((x1, z1), (x1, z0)), ((x0, z1), (x1, z1)), ((x1, z0), (x0, z0))):
            bm = s.poly('bois', [(a[0], y, a[1]), (b[0], y, b[1]), (b[0], y + rec, b[1]), (a[0], y + rec, a[1])])
            c = bm.faces[0].calc_center_median(); cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
            if bm.faces[0].normal.x * (cx - c.x) + bm.faces[0].normal.z * (cz - c.z) < 0: bm.faces[0].normal_flip()
    def fin(s, coll):
        objs = []
        for k, L in s.parts.items():
            if not L: continue
            me = bpy.data.meshes.new(s.name + '_' + k); bm = bmesh.new()
            for b in L:
                t = bpy.data.meshes.new('t'); b.to_mesh(t); bm.from_mesh(t); bpy.data.meshes.remove(t)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); uvize(bm, REP.get(k)); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me)
            o = bpy.data.objects.new(s.name + '_' + k, me); o.data.materials.append(MATS[k]); coll.objects.link(o); objs.append(o)
        return objs

# ---------- éléments communs ----------
def corps(m, h):
    """volume d'enduit (sans le dessous), soubassement et poteaux d'angle en bois"""
    m.box('enduit', W, D, h, 0, 0, 0, drop=('bottom',))
    m.box('bois', W + .02, D + .02, .45, 0, 0, 0, drop=('bottom', 'top'))
    for sx in (-1, 1):
        m.box('bois', .22, .16, h, sx * (W / 2 - .11), FY - .06, 0, drop=('back', 'bottom', 'top'))
    m.box('bois', W, .16, .24, 0, FY - .06, G - .3, drop=('back', 'bottom'))   # poutre de rive du rez-de-chaussée
    # arrière : fenêtres à treillis et colombage ; flancs : poteaux et poutres apparents (pas de grand mur nu)
    yb = -FY + .03
    for x0, x1, z0, z1 in ((-W / 2 + .4, -.4, .6, G - .5), (.4, W / 2 - .4, .6, G - .5), (-W / 4 - .9, -W / 4 + .9, G + .6, h - .7), (W / 4 - .9, W / 4 + .9, G + .6, h - .7)):
        if z1 - z0 > .6: m.poly('koshi', [(x0, yb, z0), (x0, yb, z1), (x1, yb, z1), (x1, yb, z0)])
    m.poly('bois', [(-W / 2, yb + .01, G - .35), (-W / 2, yb + .01, G - .1), (W / 2, yb + .01, G - .1), (W / 2, yb + .01, G - .35)])
    for sx in (-1, 1):
        for zz in (G - .35, h - .3):
            m.qside('bois', sx, -D / 2, D / 2, zz, zz + .25)
        for yy in (-D / 2 + .1, -D / 6, D / 6, D / 2 - .1):
            m.qside('bois', sx, yy - .1, yy + .1, .45, h)

def toit(m, h, rise=RISE, ov=.75, side=.35):
    """toit à deux pans, faîtage parallèle à la rue, kawara gris sombre ; pignons en enduit avec bois"""
    y0, y1, zr = FY - ov, -FY + ov, h + rise
    k = rise / (D / 2)
    ze = h - ov * k   # rive basse prolongée
    xa, xb = -W / 2 - side, W / 2 + side
    for ys in ((y0, 0), (y1, 0)):
        p = [(xa, ys[0], ze), (xb, ys[0], ze), (xb, 0, zr), (xa, 0, zr)]
        bm = m.poly('tuile', p)
        if bm.faces[0].normal.z < 0: bm.faces[0].normal_flip()
        q = [(xa, ys[0], ze - .12), (xa, 0, zr - .12), (xb, 0, zr - .12), (xb, ys[0], ze - .12)]   # sous-face en bois
        bm = m.poly('bois', q)
        if bm.faces[0].normal.z > 0: bm.faces[0].normal_flip()
    m.box('tuile', W + 2 * side + .2, .42, .32, 0, 0, zr - .12, drop=('bottom',))   # faîtage
    for sx in (-1, 1):   # pignons et rives relevées
        x = sx * W / 2; bm = m.poly('enduit', [(x, FY, h), (x, -FY, h), (x, 0, h + rise)][::sx])
        m.box('tuile', .14, (y1 - y0) / 2 + .1, .1, sx * (W / 2 + side), (y0 + 0) / 2, (ze + zr) / 2 - .05, drop=())
        m.box('tuile', .14, (y1 - y0) / 2 + .1, .1, sx * (W / 2 + side), (y1 + 0) / 2, (ze + zr) / 2 - .05, drop=())
        m.box('tuile', .3, .3, .5, sx * (W / 2 + side - .1), 0, zr - .1, drop=('bottom',))   # onigawara stylisé

def hisashi(m, z=G - .05, out=1.1, w=W + .3):
    """auvent de tuiles au-dessus du rez-de-chaussée"""
    p = [(-w / 2, FY, z + .45), (w / 2, FY, z + .45), (w / 2, FY - out, z), (-w / 2, FY - out, z)]
    bm = m.poly('tuile', p)
    if bm.faces[0].normal.z < 0: bm.faces[0].normal_flip()
    bm = m.poly('bois', [(-w / 2, FY, z + .35), (-w / 2, FY - out, z - .1), (w / 2, FY - out, z - .1), (w / 2, FY, z + .35)])
    if bm.faces[0].normal.z > 0: bm.faces[0].normal_flip()
    m.box('bois', w, .06, .16, 0, FY - out - .03, z - .16, drop=('bottom', 'top'))

def noren(m, x, w=1.7, z=2.35):
    """rideau noren en trois lés au-dessus de l'entrée"""
    for i in range(3):
        a = x - w / 2 + i * w / 3 + .02; m.qfront('noren', a, a + w / 3 - .04, z - .85, z, FY - .22)
    m.box('bois', w + .2, .04, .04, x, FY - .22, z, drop=())

def lanterne(m, x, z, mat='papier', r=.22, hgt=.55, y=None):
    y = FY - .45 if y is None else y
    m.box(mat, r * 2, r * 2, hgt, x, y, z, drop=())
    m.box('sombre', r * 1.4, r * 1.4, .06, x, y, z + hgt, drop=('bottom',)); m.box('sombre', r * 1.4, r * 1.4, .06, x, y, z - .06, drop=('top',))

def rez_boutique(m, porte_x=1.7):
    """rez-de-chaussée : grands panneaux de koshi en retrait, porte avec noren"""
    m.panel('koshi', -W / 2 + .25, porte_x - .95, .45, G - .32)
    m.panel('sombre', porte_x - .85, porte_x + .85, 0, G - .32, rec=.02)
    if porte_x + .95 < W / 2 - .3: m.panel('koshi', porte_x + .95, W / 2 - .25, .45, G - .32)
    noren(m, porte_x)

def etage_mushiko(m, z0, hh):
    """étage bas en enduit, fenêtres à barreaux (mushiko-mado) en retrait"""
    for x in (-W / 4 - .2, W / 4 + .2):
        m.panel('koshi', x - .8, x + .8, z0 + .5, z0 + hh - .45, rec=.1)
    m.box('bois', W, .1, .14, 0, FY - .04, z0 + hh - .2, drop=('back', 'bottom'))

def etage_haut(m, z0):
    """étage plein : deux fenêtres à treillis dans un cadre de bois, poteaux"""
    for x in (-W / 4 - .15, W / 4 + .15):
        m.panel('koshi', x - 1.05, x + 1.05, z0 + .7, z0 + 2.6, rec=.1)
        m.box('bois', 2.3, .12, .1, x, FY - .05, z0 + .6, drop=('back', 'bottom'))
    m.box('bois', W, .12, .16, 0, FY - .05, z0 + F - .25, drop=('back', 'bottom'))

def flanc_koshi(m, sx, h2):
    """flanc sur rue (immeuble d'angle) : treillis au rez-de-chaussée, fenêtre à barreaux à l'étage"""
    x = sx * W / 2
    for (y0, y1) in ((-D / 2 + .6, -D / 2 + 3.6), (-D / 2 + 4.4, -D / 2 + 7.4)):
        bm = m.qside('koshi', sx, y0, y1, .5, G - .4); [setattr(v.co, 'x', x + sx * .0) for v in bm.verts]
        m.qside('bois', sx, y0 - .12, y0, .45, G - .3); m.qside('bois', sx, y1, y1 + .12, .45, G - .3)
    for (y0, y1) in ((-D / 2 + 1.2, -D / 2 + 3.2), (-D / 2 + 5.2, -D / 2 + 7.2)):
        m.qside('koshi', sx, y0, y1, G + .6, G + h2 - .6)
    bm = m.poly('tuile', [(x, -D / 2, G + .4), (x, D / 2 * .2, G + .4), (x + sx * 1.0, D / 2 * .2, G), (x + sx * 1.0, -D / 2, G)])
    if bm.faces[0].normal.z < 0: bm.faces[0].normal_flip()

# ---------- les modèles ----------
def kyK1(fl=2):   # machiya de boutique : koshi au rez-de-chaussée, auvent, étage à fenêtres à treillis, noren
    m = Mod('kyK1' if fl == 2 else 'kyK1b'); h = G + fl * F
    corps(m, h); rez_boutique(m, 1.6); hisashi(m)
    if fl == 2: etage_haut(m, G)
    else: etage_mushiko(m, G, F)
    toit(m, h); return m

def kyK2():   # zushi-nikai : étage bas à mushiko-mado, grande lanterne de papier, banc de bois (bancho)
    m = Mod('kyK2'); h = G + F
    corps(m, h); rez_boutique(m, -1.5); hisashi(m, out=1.3)
    etage_mushiko(m, G, F)
    lanterne(m, -1.5 + 1.25, 2.0, 'papier', .3, .8, FY - .4)
    m.box('bois', 2.6, .5, .08, 1.5, FY - .45, .42, drop=('back',)); [m.box('bois', .08, .4, .42, 1.5 + d, FY - .45, 0, drop=('back', 'top', 'bottom')) for d in (-1.1, 1.1)]
    toit(m, h, rise=2.2); return m

def kyK3():   # maison de thé : rez-de-chaussée fermé en koshi, balcon de bois à l'étage, stores sudare, lanterne rouge
    m = Mod('kyK3'); h = G + 2 * F
    corps(m, h); rez_boutique(m, 0.); hisashi(m, out=.9)
    z = G + .35
    m.box('bois', W - .2, .9, .1, 0, FY - .45, z, drop=('back',))                     # plancher du balcon
    m.box('bois', W - .2, .06, .06, 0, FY - .88, z + .9, drop=('back',))              # main courante
    m.qfront('bois', -W / 2 + .1, W / 2 - .1, z + .1, z + .32, FY - .88)                 # bandeau bas
    for i in range(7): x = -W / 2 + .2 + i * (W - .4) / 6; m.box('bois', .06, .06, .9, x, FY - .88, z, drop=('top', 'bottom'))
    for x in (-W / 4 - .1, W / 4 + .1):
        m.qfront('sudare', x - 1.15, x + 1.15, z + 1.0, z + 2.5, FY - .05)
    m.qfront('enduit', -W / 2 + .2, W / 2 - .2, z + .1, z + 1.0, FY - .03)
    m.box('bois', W, .12, .16, 0, FY - .05, h - .25, drop=('back', 'bottom'))
    lanterne(m, 2.4, 2.35, 'rouge', .2, .5)
    toit(m, h); return m

def kyK4(fl=2):   # machiya d'angle : treillis et fenêtres sur les deux flancs, auvent en retour
    m = Mod('kyK4' if fl == 2 else 'kyK4b'); h = G + fl * F
    corps(m, h); rez_boutique(m, 1.6); hisashi(m)
    if fl == 2: etage_haut(m, G)
    else: etage_mushiko(m, G, F)
    for sx in (-1, 1): flanc_koshi(m, sx, F if fl == 2 else F - .2)
    toit(m, h); return m

order = [lambda: kyK1(2), lambda: kyK1(1), kyK2, kyK3, lambda: kyK4(2), lambda: kyK4(1)]
scene0 = bpy.context.scene; tot = 0
for i, fn in enumerate(order):
    m = fn(); sc = scene0 if i == 0 else bpy.data.scenes.new(m.name); sc.name = m.name
    objs = m.fin(sc.collection)
    t = sum(len(o.data.polygons) for o in objs); tot += t; print('MOD', m.name, t)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_active_scene=False, export_apply=True, export_yup=True, export_image_format='JPEG')
print('EXPORT', OUT, os.path.getsize(OUT), 'TRI', tot)
